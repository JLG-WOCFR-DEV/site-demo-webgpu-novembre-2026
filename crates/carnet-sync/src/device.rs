//! Un appareil (§ 5, § 6) : file d'envoi, flux, curseurs, instantanés, troncature. Sans entrées-sorties.
//!
//! L'hôte fait les requêtes et garde l'état ([`Device::encode`]) dans la même transaction IndexedDB que
//! son journal local (§ 5.1). Le pilote synchrone [`sync`] fixe l'ordre des opérations ; l'hôte web le
//! reproduit avec des requêtes asynchrones. Un seul envoyeur par origine (verrou `carnet:sync`, § 5.1).

use crate::codec::{
    decode_batch, decode_covers, decode_docs, encode_batch, encode_covers, encode_docs, Batch,
    Covers, Docs, Reader,
};
use crate::envelope::{self, ctx_stream, Kind};
use crate::keys::{Id, Rng, RootKey};
use crate::store::{Put, Store};
use crate::Error;
use sha2::{Digest, Sha256};
use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet};

pub const STATE_FORMAT: u8 = 1;
pub const SNAPSHOT_FORMAT: u8 = 1;
pub const SNAPSHOT_MIN_AGE_MS: u64 = 7 * 24 * 60 * 60 * 1000;
pub const SNAPSHOT_ENTRIES: u64 = 256;
pub const SNAPSHOT_BYTES: u64 = 1024 * 1024;
pub const SNAPSHOT_DELAY_MS: u64 = 10 * 60 * 1000;

pub fn journal_tips(listing: &[(Id, Vec<u64>)]) -> Covers {
    listing
        .iter()
        .filter_map(|(stream, seqs)| seqs.iter().max().map(|n| (*stream, *n)))
        .collect()
}

pub fn snapshot_ranges(listed: &Covers, baseline: &Covers) -> Vec<(String, String)> {
    listed
        .iter()
        .filter_map(|(id, seq)| {
            let after = baseline.get(id).copied().unwrap_or(0);
            (*seq > after).then(|| (hex(id), seq_name(after)))
        })
        .collect()
}

/* ───── Noms canoniques (hexadécimal minuscule, longueur fixe ; le reste est ignoré) ───── */

pub fn hex(id: &[u8]) -> String {
    id.iter().map(|b| format!("{b:02x}")).collect()
}
fn is_lower_hex(s: &str) -> bool {
    s.bytes()
        .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
pub fn unhex(s: &str) -> Option<Id> {
    if s.len() != 32 || !is_lower_hex(s) {
        return None;
    }
    let mut out = [0u8; 16];
    for (i, o) in out.iter_mut().enumerate() {
        *o = u8::from_str_radix(&s[2 * i..2 * i + 2], 16).ok()?;
    }
    Some(out)
}
fn seq_name(n: u64) -> String {
    format!("{n:016x}")
}
pub fn unseq(s: &str) -> Option<u64> {
    (s.len() == 16 && is_lower_hex(s))
        .then(|| u64::from_str_radix(s, 16).ok())
        .flatten()
}

/// Chemins (§ 8.1).
pub struct Paths<'a>(pub &'a Id);
impl Paths<'_> {
    pub fn root(&self) -> String {
        format!("nb/{}/", hex(self.0))
    }
    pub fn keyparams(&self, gen: u64) -> String {
        format!("{}keyparams/{}", self.root(), seq_name(gen))
    }
    pub fn keybox(&self, gen: u64) -> String {
        format!("{}keybox/{}", self.root(), seq_name(gen))
    }
    pub fn logs(&self) -> String {
        format!("{}log/", self.root())
    }
    pub fn log_stream(&self, st: &Id) -> String {
        format!("{}log/{}/", self.root(), hex(st))
    }
    pub fn log(&self, st: &Id, seq: u64) -> String {
        format!("{}{}", self.log_stream(st), seq_name(seq))
    }
    pub fn metas(&self) -> String {
        format!("{}meta/", self.root())
    }
    pub fn meta(&self, st: &Id, n: u64) -> String {
        format!("{}meta/{}/{}", self.root(), hex(st), seq_name(n))
    }
    pub fn snap(&self, st: &Id, n: u64) -> String {
        format!("{}snap/{}/{}", self.root(), hex(st), seq_name(n))
    }
    pub fn media(&self, id: &Id) -> String {
        format!("{}media/{}", self.root(), hex(id))
    }
}

/// `a` couvre-t-il tout ce que couvre `b` ?
pub fn dominates(a: &Covers, b: &Covers) -> bool {
    b.iter()
        .all(|(st, n)| a.get(st).copied().unwrap_or(0) >= *n)
}

/// Une entrée envoyée, pas encore confirmée : figée (texte clair et enveloppe) pour être renvoyée à l'identique.
#[derive(Clone, Debug, PartialEq)]
pub struct Inflight {
    pub seq: u64,
    pub batch: Batch,
    pub env: Vec<u8>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Ack {
    /// Écrite (ou déjà écrite par nous : accusé de réception perdu).
    Done,
    /// Place prise par un autre contenu : nouveau flux, lot remis en file (§ 5.4).
    Forked,
}

/// Fiche d'un instantané (§ 6.1), petite : on choisit sans télécharger les corps.
#[derive(Debug, Clone, PartialEq)]
pub struct Meta {
    pub st: Id,
    pub n: u64,
    pub key_version: u32,
    pub schema: u32,
    pub created_ms: u64,
    pub body_sha256: [u8; 32],
    pub covers: Covers,
    /// Instantané de rotation : la borne figée de la version précédente (§ 3.4).
    pub bound: Option<(u32, Covers)>,
}

pub fn snapshot_rank(meta: &Meta) -> (u128, Id, u64) {
    let total = meta.covers.values().map(|&n| u128::from(n)).sum();
    (total, meta.st, meta.n)
}

/// Ce qu'il faut tirer.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Plan {
    pub fetch: Vec<(Id, u64)>,
    /// Numéros absents alors qu'un suivant existe (stockage en retard, troncature, ou retenue).
    pub gaps: Vec<(Id, u64)>,
    /// Un numéro manque dans un flux. Un instantané peut le couvrir.
    pub needs_snapshot: bool,
}

pub struct Device {
    pub nb: Id,
    /// Trousseau, version courante d'abord.
    pub keys: Vec<RootKey>,
    pub stream: Id,
    pub next_seq: u64,
    pub next_snap: u64,
    pub cursors: Covers,
    /// Mises à jour **locales** en attente (jamais celles reçues d'ailleurs : § 5.1, pas d'écho).
    pub pending: Vec<(String, Vec<Vec<u8>>)>,
    pub inflight: Option<Inflight>,
    /// Flux abandonnés par fourche : on les lit comme ceux des autres.
    pub retired: Vec<Id>,
    /// Plus grande version de clé vue dans une enveloppe : on n'écrit jamais sous une version inférieure.
    pub max_version_seen: u32,
    /// Bornes figées des anciennes versions (instantanés de rotation) : au-delà, une enveloppe sous
    /// une ancienne clé est refusée (§ 3.4, appareil retiré).
    pub bounds: BTreeMap<u32, Covers>,
}

impl Device {
    pub fn new(nb: Id, keys: Vec<RootKey>, rng: &mut dyn Rng) -> Device {
        let mut stream = [0u8; 16];
        rng.fill(&mut stream);
        let v = keys[0].version;
        Device {
            nb,
            keys,
            stream,
            next_seq: 1,
            next_snap: 1,
            cursors: Covers::new(),
            pending: Vec::new(),
            inflight: None,
            retired: Vec::new(),
            max_version_seen: v,
            bounds: BTreeMap::new(),
        }
    }

    pub fn paths(&self) -> Paths<'_> {
        Paths(&self.nb)
    }
    fn key(&self) -> &RootKey {
        &self.keys[0]
    }

    /* ───── Écrire (§ 5.1) ───── */

    /// Une mise à jour **locale** à envoyer (dans la transaction qui l'écrit au journal local).
    pub fn queue(&mut self, doc: &str, update: Vec<u8>) {
        match self.pending.iter_mut().find(|(k, _)| k == doc) {
            Some((_, v)) => v.push(update),
            None => self.pending.push((doc.to_string(), vec![update])),
        }
    }

    pub fn has_outgoing(&self) -> bool {
        self.inflight.is_some() || !self.pending.is_empty()
    }

    /// Ce que couvre l'état de cet appareil : tout ce qu'il a appliqué, et tout ce qu'il a écrit.
    pub fn covers(&self) -> Covers {
        let mut c = self.cursors.clone();
        if self.next_seq > 1 {
            c.insert(self.stream, self.next_seq - 1);
        }
        c
    }

    /// Vérifier la clé avant une écriture du journal ou de ses médias.
    pub fn check_outgoing_key(&self) -> Result<(), Error> {
        if self.key().version < self.max_version_seen {
            return Err(Error::Unsupported(
                "une clé plus récente existe : rouvre le coffre",
            ));
        }
        if let Some(inflight) = &self.inflight {
            if envelope::peek(&inflight.env)?.1 != self.key().version {
                return Err(Error::Stale); // La reprise après rotation doit recalculer la différence.
            }
        }
        Ok(())
    }

    /// L'entrée à écrire : celle en vol (à l'identique), sinon un nouveau lot, figé. L'hôte garde l'état avant d'envoyer.
    pub fn outgoing(&mut self, rng: &mut dyn Rng) -> Result<Option<(String, Vec<u8>)>, Error> {
        self.check_outgoing_key()?;
        if self.inflight.is_none() && !self.pending.is_empty() {
            let mut docs: Docs = Vec::new();
            for (k, ups) in &self.pending {
                let merged = if let [update] = ups.as_slice() {
                    update.clone()
                } else {
                    yrs::merge_updates_v1(ups).map_err(|e| Error::Core(e.to_string()))?
                };
                docs.push((k.clone(), merged));
            }
            let batch = Batch {
                seen: self.covers(),
                docs,
            };
            let env = envelope::seal(
                self.key(),
                Kind::Entry,
                &self.nb,
                &ctx_stream(&self.stream, self.next_seq),
                &encode_batch(&batch),
                rng,
            );
            self.inflight = Some(Inflight {
                seq: self.next_seq,
                batch,
                env,
            });
            self.pending.clear();
        }
        Ok(self
            .inflight
            .as_ref()
            .map(|f| (self.paths().log(&self.stream, f.seq), f.env.clone())))
    }

    /// Avant d'écrire : un numéro au-delà du nôtre sous notre flux veut dire que quelqu'un d'autre l'utilise
    /// (profil cloné, base restaurée), y compris quand la place visée a été libérée par une troncature (§ 5.4).
    pub fn own_conflict(&self, own: &[u64]) -> bool {
        let next = self
            .inflight
            .as_ref()
            .map(|f| f.seq)
            .unwrap_or(self.next_seq);
        own.iter().any(|&s| s > next) || (own.contains(&next) && self.inflight.is_none())
    }

    /// Vérifier le flux à partir de sa liste distante avant de préparer un envoi.
    pub fn reconcile_stream(&mut self, own: &[u64], rng: &mut dyn Rng) -> Result<bool, Error> {
        self.check_outgoing_key()?;
        if self.own_conflict(own) {
            self.fork(rng);
            return Ok(true);
        }
        Ok(false)
    }

    /// Vérifier un conflit avant de changer de flux. Une réponse vide ou invalide laisse le lot en vol.
    pub fn ack_verified(&mut self, put: Put, rng: &mut dyn Rng) -> Result<Ack, Error> {
        if let (Put::Exists(existing), Some(f)) = (&put, &self.inflight) {
            if existing != &f.env {
                let plain = envelope::open(
                    &self.keys,
                    Kind::Entry,
                    &self.nb,
                    &ctx_stream(&self.stream, f.seq),
                    existing,
                )?;
                decode_batch(&plain)?;
            }
        }
        Ok(self.ack(put, rng))
    }

    /// Réponse du stockage à [`outgoing`](Self::outgoing).
    pub fn ack(&mut self, put: Put, rng: &mut dyn Rng) -> Ack {
        let Some(f) = self.inflight.as_ref() else {
            return Ack::Done;
        };
        let ours = match &put {
            Put::Created => true,
            Put::Exists(bytes) => *bytes == f.env,
        };
        if ours {
            self.next_seq = f.seq + 1;
            self.inflight = None;
            return Ack::Done;
        }
        self.fork(rng);
        Ack::Forked
    }

    /// Fourche : quelqu'un d'autre écrit sous ce flux. Ce qui précède était à nous ; la suite est à lire.
    pub fn fork(&mut self, rng: &mut dyn Rng) {
        self.retired.push(self.stream);
        self.cursors.insert(self.stream, self.next_seq - 1);
        rng.fill(&mut self.stream);
        self.next_seq = 1;
        let mut again: Vec<(String, Vec<Vec<u8>>)> = match self.inflight.take() {
            Some(f) => f
                .batch
                .docs
                .into_iter()
                .map(|(k, u)| (k, vec![u]))
                .collect(),
            None => Vec::new(),
        };
        for (k, ups) in std::mem::take(&mut self.pending) {
            match again.iter_mut().find(|(kk, _)| *kk == k) {
                Some((_, v)) => v.extend(ups),
                None => again.push((k, ups)),
            }
        }
        self.pending = again;
    }

    /* ───── Lire (§ 5.2) ───── */

    /// D'après la liste des flux et de leurs numéros, ce qu'il faut lire, dans l'ordre de chaque flux.
    pub fn plan(&self, listing: &[(Id, Vec<u64>)]) -> Plan {
        let mut p = Plan::default();
        for (st, seqs) in listing {
            if *st == self.stream {
                continue;
            }
            let cur = self.cursors.get(st).copied().unwrap_or(0);
            let mut ahead: Vec<u64> = seqs.iter().copied().filter(|&s| s > cur).collect();
            ahead.sort_unstable();
            let Some(&first) = ahead.first() else {
                continue;
            };
            if first > cur + 1 {
                p.needs_snapshot = true;
                p.gaps.push((*st, cur + 1));
                continue;
            }
            for (want, s) in (cur + 1..).zip(ahead) {
                if s != want {
                    p.needs_snapshot = true;
                    p.gaps.push((*st, want));
                    break;
                }
                p.fetch.push((*st, s));
            }
        }
        p
    }

    /// Une entrée lue : déchiffrée et vérifiée. Le curseur n'avance qu'à [`commit`](Self::commit), quand
    /// l'hôte l'a appliquée sans qu'elle reste en attente de dépendances (§ 5.2).
    pub fn receive(&mut self, st: &Id, seq: u64, env: &[u8]) -> Result<Option<Batch>, Error> {
        let cur = self.cursors.get(st).copied().unwrap_or(0);
        self.receive_after(st, seq, env, cur)
    }

    fn receive_after(
        &mut self,
        st: &Id,
        seq: u64,
        env: &[u8],
        after: u64,
    ) -> Result<Option<Batch>, Error> {
        if seq <= after {
            return Ok(None); // rejeu : déjà lu
        }
        if seq != after + 1 {
            return Err(Error::Format("entrée hors d'ordre"));
        }
        let (_, v) = envelope::peek(env)?;
        if v < self.key().version {
            // Ancienne clé : seulement sous la borne figée par la rotation (sinon : appareil retiré, ou en retard).
            let ok = self
                .bounds
                .get(&v)
                .is_some_and(|b| b.get(st).copied().unwrap_or(0) >= seq);
            if !ok {
                return Err(Error::Stale);
            }
        }
        let plain = envelope::open(&self.keys, Kind::Entry, &self.nb, &ctx_stream(st, seq), env)?;
        self.max_version_seen = self.max_version_seen.max(v);
        Ok(Some(decode_batch(&plain)?))
    }

    pub fn commit(&mut self, st: &Id, seq: u64) {
        let c = self.cursors.entry(*st).or_insert(0);
        *c = (*c).max(seq);
    }

    /* ───── Instantanés (§ 6) ───── */

    /// Un profil cloné ou restauré peut être derrière les corps déjà déposés.
    pub fn reconcile_snapshot_number(&mut self, latest: Option<u64>) -> Result<(), Error> {
        if let Some(last) = latest.filter(|&last| last >= self.next_snap) {
            self.next_snap = last
                .checked_add(1)
                .ok_or(Error::Format("flux d'instantanés complet"))?;
        }
        Ok(())
    }

    /// Un instantané : corps (`snap/…`) puis fiche (`meta/…`), à écrire **dans cet ordre**, en création seule.
    /// `docs` : l'état complet de **chaque** document connu, vides compris.
    pub fn snapshot(
        &mut self,
        docs: &Docs,
        schema: u32,
        now_ms: u64,
        bound: Option<(u32, Covers)>,
        rng: &mut dyn Rng,
    ) -> [(String, Vec<u8>); 2] {
        let n = self.next_snap;
        self.next_snap += 1;
        let ctx = ctx_stream(&self.stream, n);
        let mut body = vec![SNAPSHOT_FORMAT];
        encode_docs(&mut body, docs);
        let body_env = envelope::seal(self.key(), Kind::Snapshot, &self.nb, &ctx, &body, rng);
        let mut m = vec![SNAPSHOT_FORMAT];
        m.extend_from_slice(&schema.to_le_bytes());
        m.extend_from_slice(&now_ms.to_le_bytes());
        m.extend_from_slice(&Sha256::digest(&body_env));
        encode_covers(&mut m, &self.covers());
        match &bound {
            None => m.push(0),
            Some((v, c)) => {
                m.push(1);
                m.extend_from_slice(&v.to_le_bytes());
                encode_covers(&mut m, c);
            }
        }
        let meta_env = envelope::seal(self.key(), Kind::SnapMeta, &self.nb, &ctx, &m, rng);
        [
            (self.paths().snap(&self.stream, n), body_env),
            (self.paths().meta(&self.stream, n), meta_env),
        ]
    }

    /// Vérifier les enveloppes produites et recharger chaque document dans un cœur vierge.
    pub fn verified_snapshot(
        &mut self,
        docs: &Docs,
        schema: u32,
        now_ms: u64,
        rng: &mut dyn Rng,
    ) -> Result<[(String, Vec<u8>); 2], Error> {
        self.verified_snapshot_with_bound(docs, schema, now_ms, None, rng)
    }

    /// Écrit une borne après que l'hôte a relu le journal figé sous la clé précédente.
    pub fn verified_rotation_snapshot(
        &mut self,
        docs: &Docs,
        schema: u32,
        now_ms: u64,
        previous_version: u32,
        rng: &mut dyn Rng,
    ) -> Result<[(String, Vec<u8>); 2], Error> {
        if previous_version.checked_add(1) != Some(self.key().version) || self.has_outgoing() {
            return Err(Error::Format("borne de rotation invalide"));
        }
        self.verified_snapshot_with_bound(
            docs,
            schema,
            now_ms,
            Some((previous_version, self.covers())),
            rng,
        )
    }

    fn verified_snapshot_with_bound(
        &mut self,
        docs: &Docs,
        schema: u32,
        now_ms: u64,
        bound: Option<(u32, Covers)>,
        rng: &mut dyn Rng,
    ) -> Result<[(String, Vec<u8>); 2], Error> {
        self.check_outgoing_key()?;
        if self.next_snap == u64::MAX {
            return Err(Error::Format("flux d'instantanés complet"));
        }
        // Yrs réunit certaines structures adjacentes au chargement.
        let (canonical, observed) = reload_snapshot_documents(docs, true)?;
        let schema = schema.max(observed);
        if schema > carnet_core::SCHEMA {
            return Err(Error::Unsupported("schéma d’instantané plus récent"));
        }
        let pair = self.snapshot(&canonical, schema, now_ms, bound, rng);
        let stream = self.stream;
        let meta = self.open_meta(&stream, self.next_snap - 1, &pair[1].1)?;
        let decoded = self.open_body(&meta, &pair[0].1)?;
        if decoded != canonical || reload_snapshot_documents(&decoded, true)?.0 != canonical {
            return Err(Error::Format("instantané non conforme à l'état local"));
        }
        Ok(pair)
    }

    pub fn open_meta(&mut self, st: &Id, n: u64, env: &[u8]) -> Result<Meta, Error> {
        let (_, key_version) = envelope::peek(env)?;
        let plain = envelope::open(
            &self.keys,
            Kind::SnapMeta,
            &self.nb,
            &ctx_stream(st, n),
            env,
        )?;
        let mut r = Reader(&plain);
        if r.u8()? != SNAPSHOT_FORMAT {
            return Err(Error::Unsupported("format d'instantané inconnu"));
        }
        let schema = r.u32()?;
        let created_ms = r.u64()?;
        let body_sha256 = r.take(32)?.try_into().unwrap();
        let covers = decode_covers(&mut r)?;
        let bound = match r.u8()? {
            0 => None,
            1 => {
                let v = r.u32()?;
                let bound = decode_covers(&mut r)?;
                if v.checked_add(1) != Some(key_version) || !dominates(&covers, &bound) {
                    return Err(Error::Format("borne de rotation invalide"));
                }
                Some((v, bound))
            }
            _ => return Err(Error::Format("marqueur de rotation inconnu")),
        };
        if !r.0.is_empty() {
            return Err(Error::Format("fiche d'instantané mal formée"));
        }
        let m = Meta {
            st: *st,
            n,
            key_version,
            schema,
            created_ms,
            body_sha256,
            covers,
            bound,
        };
        if let Some((v, c)) = m
            .bound
            .as_ref()
            .filter(|_| key_version == self.key().version.max(self.max_version_seen))
        {
            if self.bounds.get(v).is_some_and(|known| known != c) {
                return Err(Error::Format("borne de rotation contradictoire"));
            }
            self.bounds.insert(*v, c.clone());
        }
        self.max_version_seen = self.max_version_seen.max(key_version);
        Ok(m)
    }

    /// Corps d'un instantané, vérifié contre sa fiche.
    pub fn open_body(&self, meta: &Meta, env: &[u8]) -> Result<Docs, Error> {
        if Sha256::digest(env).as_slice() != meta.body_sha256 {
            return Err(Error::Decrypt);
        }
        let (_, version) = envelope::peek(env)?;
        if version != meta.key_version {
            return Err(Error::Format(
                "versions du corps et de la fiche différentes",
            ));
        }
        // La couverture d'un instantané ne dit pas quelles écritures composent son état.
        // Seuls les corps sous la clé courante peuvent faire avancer les curseurs.
        if version < self.key().version.max(self.max_version_seen) {
            return Err(Error::Stale);
        }
        let plain = envelope::open(
            &self.keys,
            Kind::Snapshot,
            &self.nb,
            &ctx_stream(&meta.st, meta.n),
            env,
        )?;
        let mut r = Reader(&plain);
        if r.u8()? != SNAPSHOT_FORMAT {
            return Err(Error::Unsupported("format d'instantané inconnu"));
        }
        let docs = decode_docs(&mut r)?;
        if !r.0.is_empty() {
            return Err(Error::Format("instantané mal formé"));
        }
        Ok(docs)
    }

    /// Après avoir appliqué un instantané (par-dessus l'état local) : les curseurs avancent jusqu'à lui.
    pub fn adopt(&mut self, covers: &Covers) {
        for (st, n) in covers {
            if *st == self.stream {
                continue;
            }
            let c = self.cursors.entry(*st).or_insert(0);
            *c = (*c).max(*n);
        }
    }

    /* ───── État gardé par l'hôte ───── */

    pub fn encode(&self) -> Vec<u8> {
        let mut o = vec![STATE_FORMAT];
        o.extend_from_slice(&self.nb);
        o.extend_from_slice(&self.stream);
        o.extend_from_slice(&self.next_seq.to_le_bytes());
        o.extend_from_slice(&self.next_snap.to_le_bytes());
        o.extend_from_slice(&self.max_version_seen.to_le_bytes());
        encode_covers(&mut o, &self.cursors);
        o.extend_from_slice(&(self.retired.len() as u32).to_le_bytes());
        for st in &self.retired {
            o.extend_from_slice(st);
        }
        o.extend_from_slice(&(self.bounds.len() as u32).to_le_bytes());
        for (v, c) in &self.bounds {
            o.extend_from_slice(&v.to_le_bytes());
            encode_covers(&mut o, c);
        }
        o.extend_from_slice(&(self.pending.len() as u32).to_le_bytes());
        for (k, ups) in &self.pending {
            o.extend_from_slice(&(k.len() as u16).to_le_bytes());
            o.extend_from_slice(k.as_bytes());
            o.extend_from_slice(&(ups.len() as u32).to_le_bytes());
            for u in ups {
                o.extend_from_slice(&(u.len() as u32).to_le_bytes());
                o.extend_from_slice(u);
            }
        }
        match &self.inflight {
            None => o.push(0),
            Some(f) => {
                o.push(1);
                o.extend_from_slice(&f.seq.to_le_bytes());
                let b = encode_batch(&f.batch);
                o.extend_from_slice(&(b.len() as u32).to_le_bytes());
                o.extend_from_slice(&b);
                o.extend_from_slice(&(f.env.len() as u32).to_le_bytes());
                o.extend_from_slice(&f.env);
            }
        }
        o
    }

    pub fn decode(bytes: &[u8], keys: Vec<RootKey>) -> Result<Device, Error> {
        let mut r = Reader(bytes);
        if r.u8()? != STATE_FORMAT {
            return Err(Error::Unsupported("état de synchro d'une autre version"));
        }
        let nb: Id = r.take(16)?.try_into().unwrap();
        let stream: Id = r.take(16)?.try_into().unwrap();
        let next_seq = r.u64()?;
        let next_snap = r.u64()?;
        let max_version_seen = r.u32()?;
        let cursors = decode_covers(&mut r)?;
        let mut retired = Vec::new();
        for _ in 0..r.u32()? {
            retired.push(r.take(16)?.try_into().unwrap());
        }
        let mut bounds = BTreeMap::new();
        for _ in 0..r.u32()? {
            let v = r.u32()?;
            bounds.insert(v, decode_covers(&mut r)?);
        }
        let mut pending = Vec::new();
        for _ in 0..r.u32()? {
            let kl = r.u16()? as usize;
            let k = String::from_utf8(r.take(kl)?.to_vec())
                .map_err(|_| Error::Format("clé de document"))?;
            let mut ups = Vec::new();
            for _ in 0..r.u32()? {
                let l = r.u32()? as usize;
                ups.push(r.take(l)?.to_vec());
            }
            pending.push((k, ups));
        }
        let inflight = match r.u8()? {
            0 => None,
            _ => {
                let seq = r.u64()?;
                let bl = r.u32()? as usize;
                let batch = decode_batch(r.take(bl)?)?;
                let el = r.u32()? as usize;
                Some(Inflight {
                    seq,
                    batch,
                    env: r.take(el)?.to_vec(),
                })
            }
        };
        if !r.0.is_empty() {
            return Err(Error::Format("état de synchro mal formé"));
        }
        Ok(Device {
            nb,
            keys,
            stream,
            next_seq,
            next_snap,
            cursors,
            pending,
            inflight,
            retired,
            max_version_seen,
            bounds,
        })
    }
}

/// Vérifie que le corps contient des documents complets et relisibles indépendamment.
pub fn verify_snapshot_documents(docs: &Docs) -> Result<(), Error> {
    reload_snapshot_documents(docs, false).map(|_| ())
}

/// Différence entre les documents fusionnés localement et le point de départ de la nouvelle clé.
pub fn rotation_delta(base: &Docs, merged: &Docs) -> Result<Docs, Error> {
    use yrs::{updates::decoder::Decode, Doc, ReadTxn, StateVector, Transact, Update};
    let vectors = base
        .iter()
        .map(|(name, bytes)| {
            let update = Update::decode_v1(bytes).map_err(|e| Error::Core(e.to_string()))?;
            let doc = Doc::with_client_id(0);
            doc.transact_mut()
                .apply_update(update)
                .map_err(|e| Error::Core(e.to_string()))?;
            let vector = doc.transact().state_vector();
            Ok((name, vector))
        })
        .collect::<Result<BTreeMap<_, _>, Error>>()?;
    let empty = StateVector::default();
    let mut out = Docs::new();
    for (name, bytes) in merged {
        let update = Update::decode_v1(bytes).map_err(|e| Error::Core(e.to_string()))?;
        let doc = Doc::with_client_id(0);
        doc.transact_mut()
            .apply_update(update)
            .map_err(|e| Error::Core(e.to_string()))?;
        let diff = doc
            .transact()
            .encode_diff_v1(vectors.get(name).unwrap_or(&empty));
        if diff != [0, 0] {
            out.push((name.clone(), diff));
        }
    }
    Ok(out)
}

fn reload_snapshot_documents(docs: &Docs, reencode: bool) -> Result<(Docs, u32), Error> {
    struct Replay;
    impl carnet_core::Env for Replay {
        fn now_ms(&mut self) -> f64 {
            0.
        }
        fn random(&mut self) -> u128 {
            0
        }
    }
    let mut keys = BTreeSet::new();
    let mut canonical = Vec::new();
    let mut schema = 0;
    for (doc, bytes) in docs {
        if doc.is_empty() || doc.len() > u16::MAX as usize || !keys.insert(doc.as_str()) {
            return Err(Error::Format("clé de document d'instantané invalide"));
        }
        let err = |e: carnet_core::Error| Error::Core(e.to_string());
        let (pending, reencoded) = if doc == "notebook" {
            let mut book = carnet_core::Notebook::new(0, Box::new(Replay));
            book.apply_update(bytes).map_err(err)?;
            schema = schema.max(book.schema());
            (book.has_pending(), reencode.then(|| book.encode_state()))
        } else {
            let mut page = carnet_core::Page::new(0, Box::new(Replay));
            page.apply_update(bytes).map_err(err)?;
            schema = schema.max(page.schema());
            (page.has_pending(), reencode.then(|| page.encode_state()))
        };
        if pending {
            return Err(Error::Format("document d'instantané incomplet"));
        }
        if let Some(update) = reencoded {
            canonical.push((doc.clone(), update));
        }
    }
    if !keys.contains("notebook") {
        return Err(Error::Format("document du carnet absent de l'instantané"));
    }
    Ok((canonical, schema))
}

/* ───── Pilote synchrone (tests, outils) ───── */

/// Ce que la synchro demande à l'état local.
pub trait Replica {
    /// Applique une mise à jour **venue d'ailleurs** (l'hôte l'écrit au journal local, pas à la file d'envoi).
    fn apply(&mut self, doc: &str, update: &[u8]) -> Result<(), Error>;
    /// L'état complet de chaque document connu, vides compris.
    fn states(&self) -> Docs;
    /// Mises à jour reçues en attente de leurs dépendances (tous documents).
    fn pending_count(&self) -> usize;
    /// Ce document attend-il des dépendances ? Sans suivi par document, retenir le curseur
    /// tant qu'il reste une attente quelconque.
    fn has_pending(&self, _doc: &str) -> bool {
        self.has_pending_updates()
    }
    /// Au moins un document attend-il encore des dépendances ?
    fn has_pending_updates(&self) -> bool {
        self.pending_count() != 0
    }
    /// Faux si le carnet est d'un schéma plus récent que ce code : ni instantané ni troncature.
    fn writable(&self) -> bool {
        true
    }
    fn schema(&self) -> u32 {
        1
    }
}

/// Lecture d'un tour, indépendante du transport. L'hôte doit appliquer chaque lot retourné
/// avant de confirmer et persister le nouveau curseur avec ces lots.
#[derive(Default)]
pub struct JournalRead {
    entries: BTreeMap<Id, Vec<(u64, Vec<String>)>>,
}

impl JournalRead {
    pub fn next(
        &mut self,
        dev: &mut Device,
        st: &Id,
        seq: u64,
        env: &[u8],
    ) -> Result<Option<Batch>, Error> {
        let entries = self.entries.entry(*st).or_default();
        let batch = match entries.last() {
            Some((after, _)) => dev.receive_after(st, seq, env, *after)?,
            None => dev.receive(st, seq, env)?,
        };
        if let Some(batch) = &batch {
            entries.push((seq, batch.docs.iter().map(|(doc, _)| doc.clone()).collect()));
        }
        Ok(batch)
    }

    pub fn confirm(
        self,
        dev: &mut Device,
        mut has_pending: impl FnMut(&str) -> bool,
    ) -> (Vec<(Id, u64)>, usize) {
        let mut confirmed = Vec::new();
        let mut parked = 0;
        for (st, entries) in self.entries {
            for (i, (seq, docs)) in entries.iter().enumerate() {
                if docs.iter().any(|doc| has_pending(doc)) {
                    parked += entries.len() - i;
                    break;
                }
                dev.commit(&st, *seq);
                confirmed.push((st, *seq));
            }
        }
        (confirmed, parked)
    }
}

/// Liste `{ flux → numéros }` sous un préfixe (`log/`, `meta/`), noms canoniques seulement.
pub fn listing(store: &dyn Store, prefix: &str) -> Vec<(Id, Vec<u64>)> {
    store
        .list(prefix)
        .into_iter()
        .filter_map(|s| {
            unhex(&s).map(|st| {
                (
                    st,
                    store
                        .list(&format!("{prefix}{s}/"))
                        .iter()
                        .filter_map(|n| unseq(n))
                        .collect(),
                )
            })
        })
        .collect()
}

/// Ce qu'a fait un tour de synchro.
#[derive(Debug, Default)]
pub struct Report {
    pub sent: usize,
    pub received: usize,
    pub forked: bool,
    pub gaps: Vec<(Id, u64)>,
    pub snapshots_applied: usize,
    /// Entrées lues au-delà du préfixe confirmé, à relire au prochain tour.
    pub parked: usize,
    /// Un auteur avait vu `(flux, numéro)` que le stockage ne liste pas : retenue, ou stockage en retard.
    pub withheld: Vec<(Id, u64)>,
    /// Enveloppes rejetées (falsifiées, déplacées, ancienne clé hors borne) : le flux s'arrête à elles.
    pub rejected: Vec<(Id, u64, Error)>,
}

/// Fiches lisibles, toutes.
pub fn read_metas(dev: &mut Device, store: &dyn Store) -> Vec<Meta> {
    let mut out = Vec::new();
    for (st, ns) in listing(store, &dev.paths().metas()) {
        for n in ns {
            let Some(env) = store.get(&dev.paths().meta(&st, n)) else {
                continue;
            };
            if let Ok(m) = dev.open_meta(&st, n, &env) {
                out.push(m);
            }
        }
    }
    out
}

/// Repartir des instantanés (§ 6.3). Seul un corps vérifié et appliqué peut écarter une couverture.
pub fn join_from_snapshots(
    dev: &mut Device,
    store: &dyn Store,
    replica: &mut dyn Replica,
) -> Result<usize, Error> {
    let metas = read_metas(dev, store);
    apply_snapshots(dev, store, replica, metas)
}

fn apply_snapshots(
    dev: &mut Device,
    store: &dyn Store,
    replica: &mut dyn Replica,
    mut metas: Vec<Meta>,
) -> Result<usize, Error> {
    // Toute couverture strictement dominante a une somme supérieure. La parcourir d'abord évite de
    // télécharger les corps qu'elle remplace, tout en gardant un repli si son corps est indisponible.
    metas.sort_unstable_by_key(|m| Reverse(snapshot_rank(m)));
    let mut applied = 0;
    let mut covered = dev.covers();
    for m in &metas {
        if dominates(&covered, &m.covers) {
            continue; // rien de neuf pour nous
        }
        let Some(env) = store.get(&dev.paths().snap(&m.st, m.n)) else {
            continue;
        };
        let Ok(docs) = dev.open_body(m, &env) else {
            continue;
        };
        if verify_snapshot_documents(&docs).is_err() {
            continue;
        }
        for (k, state) in &docs {
            replica.apply(k, state)?;
        }
        dev.adopt(&m.covers);
        covered = dev.covers();
        applied += 1;
    }
    Ok(applied)
}

/// Un tour complet : envoyer, puis tirer (instantanés si besoin).
pub fn sync(
    dev: &mut Device,
    store: &mut dyn Store,
    replica: &mut dyn Replica,
    rng: &mut dyn Rng,
) -> Result<Report, Error> {
    let mut rep = Report::default();
    // Fiches d'abord : elles apprennent les bornes des anciennes clés et les versions récentes.
    let metas = read_metas(dev, store);
    // Envoyer, après avoir vérifié que notre flux est bien à nous.
    if dev.has_outgoing() {
        let own: Vec<u64> = store
            .list(&dev.paths().log_stream(&dev.stream))
            .iter()
            .filter_map(|n| unseq(n))
            .collect();
        rep.forked = dev.reconcile_stream(&own, rng)?;
    }
    while let Some((path, env)) = dev.outgoing(rng)? {
        let put = store.put_new(&path, &env);
        if dev.ack(put, rng) == Ack::Forked {
            rep.forked = true;
        } else {
            rep.sent += 1;
        }
    }
    // Tirer.
    let mut list = listing(store, &dev.paths().logs());
    let mut plan = dev.plan(&list);
    let covers = dev.covers();
    let needs_rotation_base = metas.iter().any(|m| {
        m.key_version == dev.key().version && m.bound.is_some() && !dominates(&covers, &m.covers)
    });
    if plan.needs_snapshot || needs_rotation_base {
        rep.snapshots_applied = apply_snapshots(dev, store, replica, metas)?;
        list = listing(store, &dev.paths().logs());
        plan = dev.plan(&list);
    }
    rep.gaps = plan.gaps;
    let listed: BTreeMap<Id, u64> = list
        .iter()
        .map(|(st, s)| (*st, s.iter().copied().max().unwrap_or(0)))
        .collect();
    let mut stopped: BTreeSet<Id> = BTreeSet::new();
    let mut reading = JournalRead::default();
    for (st, seq) in plan.fetch {
        if stopped.contains(&st) {
            continue;
        }
        let Some(env) = store.get(&dev.paths().log(&st, seq)) else {
            stopped.insert(st);
            continue;
        };
        match reading.next(dev, &st, seq, &env) {
            Ok(None) => {}
            Ok(Some(batch)) => {
                for (k, u) in &batch.docs {
                    replica.apply(k, u)?;
                }
                for (s, n) in &batch.seen {
                    if *s != dev.stream
                        && !dev.retired.contains(s)
                        && listed.get(s).copied().unwrap_or(0) < *n
                    {
                        rep.withheld.push((*s, *n));
                    }
                }
                rep.received += 1;
            }
            Err(e) => {
                rep.rejected.push((st, seq, e));
                stopped.insert(st);
            }
        }
    }
    rep.parked = reading.confirm(dev, |doc| replica.has_pending(doc)).1;
    rep.withheld.sort();
    rep.withheld.dedup();
    Ok(rep)
}

/// Instantané (si l'appareil est à jour, sans attente ni envoi en cours, et du bon schéma), puis
/// troncature (§ 6.2) :
/// - une entrée est supprimée si **deux** instantanés distincts, vérifiés ici et assez anciens, la couvrent,
///   sauf la dernière couverte de chaque flux (borne : un flux vidé deviendrait invisible) ;
/// - un instantané est supprimé s'il est dominé par deux autres encore présents.
///
/// Rend le nombre d'entrées supprimées.
pub fn snapshot_and_truncate(
    dev: &mut Device,
    store: &mut dyn Store,
    replica: &dyn Replica,
    now_ms: u64,
    min_age_ms: u64,
    rng: &mut dyn Rng,
) -> Result<usize, Error> {
    if dev.has_outgoing() || replica.has_pending_updates() || !replica.writable() {
        return Ok(0);
    }
    let covers = dev.covers();
    if listing(store, &dev.paths().logs())
        .iter()
        .any(|(st, seqs)| {
            seqs.iter()
                .max()
                .is_some_and(|&seq| covers.get(st).copied().unwrap_or(0) < seq)
        })
    {
        return Ok(0);
    }
    let latest = read_metas(dev, store);
    if dev.key().version < dev.max_version_seen
        || latest
            .iter()
            .any(|m| m.key_version == dev.key().version && m.schema > replica.schema())
    {
        return Ok(0);
    }
    let [(bp, be), (mp, me)] =
        dev.verified_snapshot(&replica.states(), replica.schema(), now_ms, rng)?;
    if store.put_new(&bp, &be) != Put::Created || store.put_new(&mp, &me) != Put::Created {
        return Ok(0);
    }
    // Instantanés vérifiés par cet appareil (fiche et corps).
    let mut verified: Vec<Meta> = Vec::new();
    for m in read_metas(dev, store) {
        if let Some(env) = store.get(&dev.paths().snap(&m.st, m.n)) {
            if dev
                .open_body(&m, &env)
                .and_then(|docs| verify_snapshot_documents(&docs))
                .is_ok()
            {
                verified.push(m);
            }
        }
    }
    let plan = plan_truncation(
        verified,
        &listing(store, &dev.paths().logs()),
        now_ms,
        min_age_ms,
    );
    for (stream, seq) in &plan.logs {
        store.delete(&dev.paths().log(stream, *seq));
    }
    for (stream, seq) in &plan.snapshots {
        store.delete(&dev.paths().meta(stream, *seq));
        store.delete(&dev.paths().snap(stream, *seq));
    }
    Ok(plan.logs.len())
}

#[derive(Default)]
pub struct Truncation {
    /// La liste des fiches à conserver, avec leurs corps, pendant le retrait.
    pub witnesses: Vec<(Id, u64)>,
    pub snapshots: Vec<(Id, u64)>,
    pub logs: Vec<(Id, u64)>,
}

/// Planifier un retrait avec des fiches et corps déjà vérifiés par l'appelant.
pub fn plan_truncation(
    verified: Vec<Meta>,
    listing: &[(Id, Vec<u64>)],
    now_ms: u64,
    min_age_ms: u64,
) -> Truncation {
    let mut plan = Truncation::default();
    let mut alive: Vec<_> = verified
        .into_iter()
        .filter(|m| {
            now_ms
                .checked_sub(m.created_ms)
                .is_some_and(|age| age >= min_age_ms)
        })
        .collect();
    // Garder les anciennes preuves même si un instantané plus récent les domine déjà.
    alive.sort_unstable_by_key(snapshot_rank);
    alive.dedup_by_key(|m| (m.st, m.n));
    let mut i = 0;
    while i < alive.len() {
        let m = &alive[i];
        let by = alive
            .iter()
            .filter(|o| {
                dominates(&o.covers, &m.covers)
                    && (!dominates(&m.covers, &o.covers) || (o.st, o.n) > (m.st, m.n))
            })
            .count();
        if by >= 2 && m.bound.is_none() {
            plan.snapshots.push((m.st, m.n));
            alive.remove(i);
        } else {
            i += 1;
        }
    }
    plan.witnesses = alive.iter().map(|m| (m.st, m.n)).collect();
    for (stream, seqs) in listing {
        let mut covered: Vec<u64> = alive
            .iter()
            .filter_map(|m| m.covers.get(stream).copied())
            .collect();
        covered.sort_unstable_by_key(|&n| Reverse(n));
        if let Some(&boundary) = covered.get(1) {
            plan.logs.extend(
                seqs.iter()
                    .filter(|&&seq| seq < boundary)
                    .map(|&seq| (*stream, seq)),
            );
        }
    }
    plan
}
