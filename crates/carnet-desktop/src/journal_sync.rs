//! Transport incrémental P6 pour le bureau, sous le même verrou que P13.

mod maintenance;
mod media;

use crate::{
    archive::page_name,
    passphrase::Random,
    store::{Store, SyncCommit, fresh_book, load_book, load_page},
    sync::{fetch, http_with_status, load, names, sync_lock},
};
use anyhow::{Context, Result, bail, ensure};
use carnet_core::{Notebook, Page, SCHEMA};
use carnet_sync::{
    Error,
    codec::Docs,
    device::{
        Ack, Device, JournalRead, Paths, Replica, dominates, hex, join_from_snapshots,
        journal_tips, read_metas, snapshot_rank, unhex, unseq, verify_snapshot_documents,
    },
    keys::{Id, RootKey},
    store::{MemStore, Put, Store as _},
};
use rusqlite::Connection;
use std::{
    cmp::Reverse,
    collections::{BTreeMap, BTreeSet},
    path::Path,
};

struct Relay {
    base: String,
    token: String,
    prefix: String,
}

impl Relay {
    fn get(&self, path: &str) -> Result<Option<Vec<u8>>> {
        let relative = self.relative(path)?;
        match fetch(&format!("{}/{relative}", self.base), Some(&self.token)) {
            Ok(bytes) => Ok(Some(bytes)),
            Err(error)
                if matches!(
                    error.downcast_ref::<ureq::Error>(),
                    Some(ureq::Error::StatusCode(404))
                ) =>
            {
                Ok(None)
            }
            Err(error) => Err(error),
        }
    }

    fn relative<'a>(&self, path: &'a str) -> Result<&'a str> {
        path.strip_prefix(&self.prefix)
            .context("Chemin de journal invalide")
    }

    fn streams(&self, prefix: &str) -> Result<Vec<(Id, Vec<u64>)>> {
        names(&self.base, prefix, &self.token)?
            .into_iter()
            .map(|name| {
                Ok((
                    unhex(&name).context("Flux invalide")?,
                    self.sequences(&format!("{prefix}{name}/"))?,
                ))
            })
            .collect()
    }

    fn sequences(&self, prefix: &str) -> Result<Vec<u64>> {
        names(&self.base, prefix, &self.token)?
            .into_iter()
            .map(|seq| unseq(&seq).context("Numéro de journal invalide"))
            .collect()
    }

    fn put(&self, path: &str, bytes: &[u8]) -> Result<Put> {
        let relative = self.relative(path)?;
        let mut reply = http_with_status(false)
            .put(format!("{}/{relative}", self.base))
            .header("Authorization", format!("Bearer {}", self.token))
            .header("If-None-Match", "*")
            .send(bytes)?;
        match reply.status().as_u16() {
            201 => Ok(Put::Created),
            412 => Ok(Put::Exists(
                reply
                    .body_mut()
                    .with_config()
                    .limit(64 * 1024 * 1024)
                    .read_to_vec()?,
            )),
            status => bail!("Envoi du journal refusé ({status})"),
        }
    }
}

struct Staged<'a> {
    db: &'a Connection,
    book: Notebook,
    pages: BTreeMap<String, Page>,
    updates: Docs,
}

impl<'a> Staged<'a> {
    fn new(db: &'a Connection) -> Result<Self> {
        Ok(Self {
            db,
            book: load_book(db)?,
            pages: BTreeMap::new(),
            updates: Vec::new(),
        })
    }

    fn schema(&self) -> u32 {
        self.pages.values().map(Page::schema).max().unwrap_or_default().max(self.book.schema())
    }
}

impl Replica for Staged<'_> {
    fn apply(&mut self, doc: &str, bytes: &[u8]) -> Result<(), Error> {
        let err = |error: carnet_core::Error| Error::Core(error.to_string());
        if doc == "notebook" {
            self.book.apply_update(bytes).map_err(err)?;
        } else {
            if !self.pages.contains_key(doc) {
                let page = load_page(self.db, &page_name(doc))
                    .map_err(|error| Error::Core(error.to_string()))?;
                self.pages.insert(doc.to_string(), page);
            }
            self.pages
                .get_mut(doc)
                .unwrap()
                .apply_update(bytes)
                .map_err(err)?;
        }
        self.updates.push((doc.to_string(), bytes.to_vec()));
        Ok(())
    }

    fn states(&self) -> Docs {
        std::iter::once(("notebook".to_string(), self.book.encode_state()))
            .chain(
                self.pages
                    .iter()
                    .map(|(key, page)| (key.clone(), page.encode_state())),
            )
            .collect()
    }

    fn pending_count(&self) -> usize {
        self.book.pending_count() + self.pages.values().map(Page::pending_count).sum::<usize>()
    }

    fn has_pending(&self, doc: &str) -> bool {
        if doc == "notebook" {
            self.book.has_pending()
        } else {
            self.pages.get(doc).is_some_and(Page::has_pending)
        }
    }
}

fn save(store: &mut Store, revision: &str, dev: &Device, sent: &[i64]) -> Result<String> {
    store
        .commit_sync(SyncCommit {
            expected: Some(revision),
            bytes: &dev.encode(),
            received: &[],
            confirmed: &[],
            sent,
        })?
        .context("L'état du journal a changé")
}

pub fn run(path: &Path, publish_snapshot: bool) -> Result<(usize, usize)> {
    let _lock = sync_lock(path)?;
    let mut store = Store::open(path)?;
    let mut link = load(&store)?;
    let archives = crate::sync::prepare_journal(&mut store, &mut link)?.unwrap_or(0);
    let (sent, received) = run_locked(store, link, publish_snapshot)?;
    Ok((sent, archives + received))
}

pub(crate) fn run_locked(
    mut store: Store,
    link: crate::sync::Link,
    publish_snapshot: bool,
) -> Result<(usize, usize)> {
    let keys = link.keys();
    let root = &keys[0];
    let version = root.version;
    let relay = Relay {
        base: format!("{}/sync/{}", link.origin, hex(&link.nb)),
        token: hex(&root.relay_token()),
        prefix: Paths(&link.nb).root(),
    };
    if store.read_sync()?.state.is_none() {
        store.begin_sync(Device::new(link.nb, keys.clone(), &mut Random))?;
    }
    let mut saved = store.read_sync()?;
    let state = saved.state.take().context("État du journal absent")?;
    let mut dev = Device::decode(&state.bytes, keys)?;
    ensure!(dev.nb == link.nb, "Le journal appartient à un autre carnet");
    let mut revision = state.revision;

    let mut snapshots = MemStore::new();
    for (st, ns) in relay.streams("meta/")? {
        for n in ns {
            let path = dev.paths().meta(&st, n);
            if let Some(bytes) = relay.get(&path)? {
                snapshots.put(&path, &bytes);
            }
        }
    }
    let metas = read_metas(&mut dev, &snapshots);
    store.observe_schema(metas.iter().map(|m| m.schema).max().unwrap_or_default())?;
    let writable = store.book.writable();
    let register = |store: &mut Store, device: &Device| -> Result<bool> {
        if !link.journal {
            return Ok(false);
        }
        let book_id = hex(&link.nb);
        let device_id = hex(&link.device_id());
        let stream = hex(&device.stream);
        if store.book.devices(&book_id).iter().any(|entry| {
            entry.id == device_id
                && entry
                    .streams
                    .iter()
                    .any(|s| s.id == stream && s.version == version)
        }) {
            return Ok(false);
        }
        store.edit(|book| Ok(book.register_device_stream(&book_id, &device_id, &stream, version)?))
    };
    if writable && register(&mut store, &dev)? {
        saved = store.read_sync()?;
    }
    let media_error = if writable {
        media::push(&relay, &dev, &store.db).err()
    } else {
        None
    };
    let mut sent = 0;
    if writable && (dev.has_outgoing() || !saved.outgoing.is_empty()) {
        let prefix = format!("log/{}/", hex(&dev.stream));
        if dev.reconcile_stream(&relay.sequences(&prefix)?, &mut Random)?
            && register(&mut store, &dev)?
        {
            saved = store.read_sync()?;
        }
        let queue = |dev: &mut Device, rows: Vec<(i64, String, Vec<u8>)>| {
            rows.into_iter()
                .map(|(id, doc, bytes)| {
                    dev.queue(&doc, bytes);
                    id
                })
                .collect::<Vec<_>>()
        };
        let mut transferred = queue(&mut dev, saved.outgoing);
        while let Some((path, bytes)) = dev.outgoing(&mut Random)? {
            // Persister le lot figé et le transfert de la file avant toute demande réseau.
            revision = save(&mut store, &revision, &dev, &transferred)?;
            transferred.clear();
            let put = relay.put(&path, &bytes)?;
            let ack = dev
                .ack_verified(put, &mut Random)
                .context("Conflit de journal illisible. Le lot reste en attente.")?;
            if ack == Ack::Done {
                sent += 1;
            }
            revision = save(&mut store, &revision, &dev, &[])?;
            if ack == Ack::Forked && register(&mut store, &dev)? {
                transferred = queue(&mut dev, store.read_sync()?.outgoing);
            }
        }
    }

    let listing = relay.streams("log/")?;
    let mut plan = dev.plan(&listing);
    let mut accepted = Vec::new();
    let mut confirmed = Vec::new();
    let mut staged = Staged::new(&store.db)?;
    if plan.needs_snapshot {
        for meta in &metas {
            let path = dev.paths().snap(&meta.st, meta.n);
            if let Some(bytes) = relay.get(&path)? {
                snapshots.put(&path, &bytes);
            }
        }
        if join_from_snapshots(&mut dev, &snapshots, &mut staged)? > 0 {
            let id = format!("snap:{revision}");
            confirmed.push(id.clone());
            accepted.push((id, std::mem::take(&mut staged.updates)));
            plan = dev.plan(&listing);
            let covers = dev.covers();
            confirmed.extend(
                saved
                    .pending
                    .iter()
                    .filter(|id| {
                        id.split_once('/')
                            .and_then(|(stream, seq)| Some((unhex(stream)?, unseq(seq)?)))
                            .is_some_and(|(stream, seq)| {
                                covers.get(&stream).copied().unwrap_or(0) >= seq
                            })
                    })
                    .cloned(),
            );
        }
    }
    let listed: BTreeMap<_, _> = listing
        .iter()
        .map(|(st, ns)| (*st, ns.last().copied().unwrap_or(0)))
        .collect();
    let mut reading = JournalRead::default();
    let mut stopped = BTreeSet::new();
    let mut problem =
        (!plan.gaps.is_empty()).then_some("Le journal distant présente un trou".to_string());
    for (st, seq) in plan.fetch {
        if stopped.contains(&st) {
            continue;
        }
        let Some(bytes) = relay.get(&dev.paths().log(&st, seq))? else {
            stopped.insert(st);
            problem.get_or_insert_with(|| "Un lot du journal a disparu".to_string());
            continue;
        };
        match reading.next(&mut dev, &st, seq, &bytes) {
            Ok(Some(batch)) => {
                for (doc, update) in &batch.docs {
                    staged.apply(doc, update)?;
                }
                if batch.seen.iter().any(|(s, n)| {
                    *s != dev.stream
                        && !dev.retired.contains(s)
                        && listed.get(s).copied().unwrap_or(0) < *n
                }) {
                    problem.get_or_insert_with(|| {
                        "Des entrées attendues manquent sur le relais".to_string()
                    });
                }
                accepted.push((
                    format!("{}/{seq:016x}", hex(&st)),
                    std::mem::take(&mut staged.updates),
                ));
            }
            Ok(None) => {}
            Err(error) => {
                stopped.insert(st);
                problem.get_or_insert_with(|| error.to_string());
            }
        }
    }
    confirmed.extend(
        reading
            .confirm(&mut dev, |doc| staged.has_pending(doc))
            .0
            .into_iter()
            .map(|(st, seq)| format!("{}/{seq:016x}", hex(&st))),
    );
    let observed = staged.schema();
    drop(staged);
    let received = accepted
        .iter()
        .filter(|(id, _)| !saved.pending.contains(id))
        .count();
    if !accepted.is_empty() || (sent == 0 && dev.encode() != state.bytes) {
        store
            .commit_sync_schema(SyncCommit {
                expected: Some(&revision),
                bytes: &dev.encode(),
                received: &accepted,
                confirmed: &confirmed,
                sent: &[],
            }, observed)?
            .context("L'état du journal a changé")?;
    }
    let download = media::pull(&relay, &dev, &store.db);
    if let Some(problem) = problem {
        bail!(problem);
    }
    if let Some(error) = media_error {
        return Err(error.context("Des médias locaux restent à envoyer"));
    }
    download?;
    if writable && store.book.writable() && dev.check_outgoing_key().is_ok() {
        maintenance::run(&relay, &mut store, &mut dev, metas, publish_snapshot)?;
    } else if publish_snapshot {
        bail!("Le carnet ou sa clé a besoin d'une mise à jour avant de produire un instantané");
    }
    Ok((sent, received))
}

/// Relit la coupure dans un carnet vierge, sans inclure les écritures locales de l'opérateur.
pub(crate) fn read_rotation_base(
    link: &crate::sync::Link,
    token: &str,
    previous: Vec<RootKey>,
) -> Result<(Device, u32, Docs)> {
    let relay = Relay {
        base: link.base(),
        token: token.to_string(),
        prefix: Paths(&link.nb).root(),
    };
    let mut device = Device::new(link.nb, previous, &mut Random);
    let listing = relay.streams("log/")?;
    let tips = journal_tips(&listing);
    let mut metas = Vec::new();
    for (stream, numbers) in relay.streams("meta/")? {
        for n in numbers {
            if let Some(raw) = relay.get(&device.paths().meta(&stream, n))?
                && let Ok(meta) = device.open_meta(&stream, n, &raw)
            {
                metas.push(meta);
            }
        }
    }
    metas.sort_unstable_by_key(|meta| Reverse(snapshot_rank(meta)));
    let db = Connection::open_in_memory()?;
    let mut staged = Staged {
        db: &db,
        book: fresh_book(),
        pages: BTreeMap::new(),
        updates: Vec::new(),
    };
    // On part d'une page vierge. load_page pourra y ouvrir chaque clé de dessin à la demande.
    db.execute_batch(
        "CREATE TABLE journal(seq INTEGER PRIMARY KEY,doc TEXT NOT NULL,bytes BLOB NOT NULL);",
    )?;
    for meta in &metas {
        if dominates(&device.covers(), &meta.covers) || !dominates(&tips, &meta.covers) {
            continue;
        }
        let Some(raw) = relay.get(&device.paths().snap(&meta.st, meta.n))? else {
            continue;
        };
        let Ok(docs) = device.open_body(meta, &raw) else {
            continue;
        };
        if verify_snapshot_documents(&docs).is_err() {
            continue;
        }
        for (doc, data) in docs {
            staged.apply(&doc, &data)?;
        }
        staged.updates.clear();
        device.adopt(&meta.covers);
    }
    let plan = device.plan(&listing);
    ensure!(plan.gaps.is_empty(), "Le journal figé comporte un trou");
    let mut reading = JournalRead::default();
    for (stream, seq) in plan.fetch {
        let raw = relay
            .get(&device.paths().log(&stream, seq))?
            .context("Lot absent du journal figé")?;
        if let Some(batch) = reading.next(&mut device, &stream, seq, &raw)? {
            ensure!(
                dominates(&tips, &batch.seen),
                "Des lots attendus manquent au journal figé"
            );
            for (doc, bytes) in batch.docs {
                staged.apply(&doc, &bytes)?;
            }
            staged.updates.clear();
        }
    }
    reading.confirm(&mut device, |doc| staged.has_pending(doc));
    ensure!(
        staged.schema() <= SCHEMA
            && metas.iter().all(|meta| meta.schema <= SCHEMA)
            && !staged.book.has_pending()
            && !staged.pages.values().any(Page::has_pending)
            && dominates(&device.covers(), &tips),
        "Le journal figé est incomplet ou utilise un schéma plus récent"
    );
    Ok((device, staged.schema(), staged.states()))
}
