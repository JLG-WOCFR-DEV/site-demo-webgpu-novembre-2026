//! Rotation P6. Le relais fige le journal avant la relecture et publie le corps et la fiche ensemble.

use crate::{
    journal_sync::{read_rotation_base, run_locked},
    passphrase::Random,
    store::Store,
    sync::{Link, fetch, http_with_status, load, prepare_journal, sync_lock},
};
use anyhow::{Context, Result, ensure};
use carnet_sync::{
    codec::Covers,
    device::{Device, hex, unhex, unseq, verify_snapshot_documents},
    keys::{self, Id, KDF_P1, Keybox, RootKey},
};
use serde::Deserialize;
use serde_json::json;
use std::path::Path;

#[derive(Deserialize)]
pub(crate) struct Rotation {
    pub(crate) generation: String,
    pub(crate) version: u32,
    phase: Phase,
    snapshot: Option<String>,
}

impl Rotation {
    pub(crate) fn ready(&self) -> bool {
        self.phase == Phase::Ready
    }
}

#[derive(Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Pending,
    Ready,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Action {
    Rotate,
    Resume,
    Reopen,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Control {
    pub(crate) action: Action,
    pub(crate) identity: (Id, Id),
    pub(crate) generation: String,
}

impl Control {
    fn for_state(link: &Link, state: &Rotation, writable: bool) -> Option<Self> {
        let current = link.data_key().version;
        let action = if state.version > current {
            if state.ready() {
                Action::Reopen
            } else {
                Action::Resume
            }
        } else if link.journal && writable && state.ready() && state.version == current {
            Action::Rotate
        } else {
            return None;
        };
        Some(Self {
            action,
            identity: (link.nb, link.device_id()),
            generation: state.generation.clone(),
        })
    }

    pub(crate) fn discover(link: &Link, writable: bool) -> Result<Option<Self>> {
        Ok(Self::for_state(link, &discover(&link.base())?, writable))
    }
}

pub(crate) enum Operation<'a> {
    Rotate { recovery: &'a str, phrase: &'a str },
    Resume { recovery: &'a str },
    Reopen { secret: &'a str, recover: bool },
}

impl Operation<'_> {
    fn action(&self) -> Action {
        match self {
            Self::Rotate { .. } => Action::Rotate,
            Self::Resume { .. } => Action::Resume,
            Self::Reopen { .. } => Action::Reopen,
        }
    }
}

pub(crate) fn apply(
    path: &Path,
    control: Option<&Control>,
    operation: Operation<'_>,
) -> Result<()> {
    let _lock = sync_lock(path)?;
    let mut store = Store::open(path)?;
    let mut link = load(&store)?;
    if let Some(expected) = control {
        ensure!(
            expected.identity == (link.nb, link.device_id()),
            "Le carnet relié a changé."
        );
    }
    let state = discover(&link.base())?;
    if let Some(expected) = control {
        ensure!(
            expected.action == operation.action()
                && Control::for_state(&link, &state, store.book.writable()).as_ref()
                    == Some(expected),
            "L’état du coffre a changé. Vérifie l’action proposée."
        );
    }
    match operation {
        Operation::Rotate { recovery, phrase } => start(path, store, link, state, recovery, phrase),
        Operation::Resume { recovery } => complete(path, recovery, link, state),
        Operation::Reopen { secret, recover } => {
            ensure!(
                state.ready(),
                "La rotation est en cours. Reprends-la avec la clé de récupération."
            );
            let ring = open_keybox(&link.base(), &link.nb, &state, secret, recover)?.1;
            install(&mut store, &mut link, &state, ring)
        }
    }
}

pub(crate) fn discover(base: &str) -> Result<Rotation> {
    let mut reply = http_with_status(false)
        .get(format!("{base}/rotation"))
        .call()?;
    // Compatibilité avec un relais P13 ou P6 antérieur à la rotation.
    if matches!(reply.status().as_u16(), 400 | 404) {
        return Ok(Rotation {
            generation: "0000000000000001".into(),
            version: 1,
            phase: Phase::Ready,
            snapshot: None,
        });
    }
    ensure!(
        reply.status() == 200,
        "État de rotation indisponible ({})",
        reply.status()
    );
    let bytes = reply.body_mut().with_config().limit(4096).read_to_vec()?;
    let state: Rotation = serde_json::from_slice(&bytes)?;
    let generation = unseq(&state.generation).context("Génération du coffre invalide")?;
    ensure!(
        generation >= u64::from(state.version) && state.version > 0,
        "Version du coffre invalide"
    );
    match (state.version, &state.phase, &state.snapshot) {
        (1, Phase::Ready, None) => {}
        (2.., Phase::Pending, None) => {}
        (2.., Phase::Ready, Some(path)) if address(path).is_some() => {}
        _ => anyhow::bail!("État de rotation incomplet"),
    }
    Ok(state)
}

fn address(path: &str) -> Option<(Id, u64)> {
    let (stream, n) = path.split_once('/')?;
    Some((unhex(stream)?, unseq(n)?))
}

fn check_link(link: &Link, ring: &[RootKey]) -> Result<()> {
    let known = link.data_key();
    ensure!(
        ring.iter()
            .any(|key| key.version == known.version && key.bytes() == known.bytes()),
        "Le coffre ne correspond pas à ce carnet"
    );
    Ok(())
}

pub(crate) fn open_keybox(
    base: &str,
    nb: &Id,
    state: &Rotation,
    secret: &str,
    recover: bool,
) -> Result<(Keybox, Vec<RootKey>)> {
    let recovery = recover.then(|| keys::recovery_parse(secret)).transpose()?;
    let token = if let Some(recovery) = &recovery {
        keys::admin_token(nb, recovery)
    } else {
        let params = fetch(&format!("{base}/keyparams/{}", state.generation), None)?;
        let (profile, salt) = Keybox::decode_params(&params)?;
        ensure!(profile == KDF_P1.id, "Profil inconnu");
        keys::derive_phrase(KDF_P1, secret, &salt)?.1
    };
    let raw = fetch(
        &format!("{base}/keybox/{}", state.generation),
        Some(&hex(&token)),
    )?;
    let box_ = Keybox::decode(&raw)?;
    ensure!(
        box_.nb == *nb
            && box_.kdf == KDF_P1.id
            && Some(box_.r#gen) == unseq(&state.generation)
            && box_
                .versions
                .iter()
                .map(|v| v.version)
                .eq(1..=state.version),
        "Coffre incompatible"
    );
    let opened = match recovery {
        Some(code) => box_.open_with_recovery(&code)?,
        None => box_.open_with_phrase(secret)?,
    };
    Ok((box_, opened.keys))
}

pub(crate) fn install(
    store: &mut Store,
    link: &mut Link,
    state: &Rotation,
    keys: Vec<RootKey>,
) -> Result<()> {
    ensure!(
        state.phase == Phase::Ready,
        "La rotation est en cours. Reprends-la avec la clé de récupération."
    );
    let first = keys.first().context("Coffre vide")?;
    let old = link.data_key();
    ensure!(
        state.version >= old.version,
        "Le relais annonce une ancienne version de clé"
    );
    check_link(link, &keys)?;
    if old.version == state.version {
        return Ok(());
    }
    let token = hex(&first.relay_token());
    let path = state
        .snapshot
        .as_deref()
        .context("Instantané de rotation absent")?;
    let (stream, n) = address(path).context("Adresse d'instantané invalide")?;
    let base = link.base();
    let mut device = Device::new(link.nb, keys, &mut Random);
    let meta = device.open_meta(
        &stream,
        n,
        &fetch(&format!("{base}/meta/{path}"), Some(&token))?,
    )?;
    ensure!(
        meta.key_version == state.version && meta.bound.is_some(),
        "Borne de rotation invalide"
    );
    let cipher = fetch(&format!("{base}/snap/{path}"), Some(&token))?;
    let docs = device.open_body(&meta, &cipher)?;
    verify_snapshot_documents(&docs)?;
    device.adopt(&meta.covers);
    link.adopt_keys(&device.keys);
    store.install_rotation(device, &docs, &serde_json::to_vec(link)?, meta.schema)
}

fn rotation_packet(
    link: &Link,
    admin: &str,
    ring: &[RootKey],
    generation: &str,
) -> Result<(Covers, Vec<u8>)> {
    let previous = ring.iter().skip(1).cloned().collect();
    let (stable, schema, docs) = read_rotation_base(link, admin, previous)?;
    let covers = stable.covers();
    let mut next = Device::new(link.nb, ring.to_vec(), &mut Random);
    next.adopt(&covers);
    let now = chrono::Utc::now().timestamp_millis().max(0) as u64;
    let [(snap_path, snap), (_, meta)] =
        next.verified_rotation_snapshot(&docs, schema, now, ring[0].version - 1, &mut Random)?;
    ensure!(
        snap.len() <= 64 * 1024 * 1024 && meta.len() <= 1024 * 1024,
        "L'instantané de rotation dépasse la taille maximale du relais"
    );
    let address = snap_path
        .strip_prefix(&format!("{}snap/", next.paths().root()))
        .context("Adresse locale d'instantané invalide")?;
    let mut payload = format!("{generation}\n{address}\n{}\n\n", meta.len()).into_bytes();
    payload.extend(meta);
    payload.extend(snap);
    Ok((covers, payload))
}

fn complete(path: &Path, recovery: &str, mut link: Link, state: Rotation) -> Result<()> {
    ensure!(
        state.version > 1,
        "Aucune rotation de clé n'est annoncée par le relais"
    );
    let base = link.base();
    let opened = open_keybox(&base, &link.nb, &state, recovery, true)?.1;
    check_link(&link, &opened)?;
    if state.phase == Phase::Pending {
        let admin = hex(&keys::admin_token(
            &link.nb,
            &keys::recovery_parse(recovery)?,
        ));
        let (_, payload) = rotation_packet(&link, &admin, &opened, &state.generation)?;
        let reply = http_with_status(false)
            .put(format!("{base}/rotation"))
            .header("Authorization", format!("Bearer {admin}"))
            .header("Content-Type", "application/octet-stream")
            .send(payload)?;
        ensure!(
            matches!(reply.status().as_u16(), 204 | 409),
            "Publication de la rotation refusée ({})",
            reply.status()
        );
        let published = discover(&base)?;
        ensure!(
            published.phase == Phase::Ready && published.generation == state.generation,
            "La rotation attend toujours une publication"
        );
        install(&mut Store::open(path)?, &mut link, &published, opened)?;
    } else {
        install(&mut Store::open(path)?, &mut link, &state, opened)?;
    }
    Ok(())
}

fn start(
    path: &Path,
    mut store: Store,
    mut link: Link,
    state: Rotation,
    recovery: &str,
    phrase: &str,
) -> Result<()> {
    ensure!(
        keys::phrase_bits(phrase) >= 60.,
        "Choisis une phrase secrète plus longue"
    );
    ensure!(
        store.book.writable(),
        "Le carnet demande une version plus récente de Carnet"
    );
    let base = link.base();
    ensure!(
        state.phase == Phase::Ready,
        "Reprends la rotation en cours avec --sync-resume-rotation"
    );
    ensure!(
        state.version == link.data_key().version,
        "Rouvre le coffre courant avant de demander une rotation"
    );
    let (mut current, ring) = open_keybox(&base, &link.nb, &state, recovery, true)?;
    check_link(&link, &ring)?;
    ensure!(
        current.open_with_phrase(phrase).is_err(),
        "Choisis une phrase différente de celle du coffre courant"
    );
    let code = keys::recovery_parse(recovery)?;
    let admin = hex(&keys::admin_token(&link.nb, &code));
    ensure!(
        prepare_journal(&mut store, &mut link)?.is_some(),
        "Bascule d’abord ce carnet vers P6 avec --sync-migrate"
    );
    run_locked(store, link, false)?;
    let store = Store::open(path)?;
    ensure!(
        store.book.writable(),
        "Le carnet demande une version plus récente de Carnet"
    );
    let link = load(&store)?;
    let (next, box_token) = current.rotate(&ring, phrase, &code, None, &mut Random)?;
    let generation = format!("{:016x}", current.r#gen);
    // Vérifier la lisibilité et la taille avant de retirer l'ancien accès. Le relais compare les
    // têtes dans la transaction de coupure, puis l'opérateur refait une lecture après la barrière.
    let (covers, packet) = rotation_packet(&link, &admin, &next, &generation)?;
    let reserve = packet.len();
    drop(packet);
    let cutoff: Vec<_> = covers
        .iter()
        .filter(|(_, n)| **n > 0)
        .map(|(stream, n)| (hex(stream), format!("{n:016x}")))
        .collect();
    let operation = json!({
        "expected": state.generation, "generation": generation, "version": next[0].version,
        "data": hex(&next[0].relay_verifier()), "box": hex(&keys::token_verifier(&box_token)),
        "params": hex(&current.encode_params()), "keybox": hex(&current.encode()),
        "cutoff": cutoff, "reserve": reserve,
    });
    let reply = http_with_status(false)
        .post(format!("{base}/rotation"))
        .header("Authorization", format!("Bearer {admin}"))
        .header("Content-Type", "application/json")
        .send(serde_json::to_vec(&operation)?)?;
    ensure!(
        reply.status() == 204,
        "Barrière de rotation refusée ({})",
        reply.status()
    );
    let pending = discover(&base)?;
    ensure!(
        pending.generation == generation,
        "Le coffre a changé avant la publication de la rotation"
    );
    complete(path, recovery, link, pending)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{BufRead, BufReader, Write},
        net::TcpListener,
        thread,
        time::Duration,
    };

    #[test]
    fn a_stale_dialog_cannot_rotate_the_new_generation() -> Result<()> {
        let relay = TcpListener::bind("127.0.0.1:0")?;
        let data = tempfile::tempdir()?;
        let path = data.path().join("test.sqlite3");
        let store = Store::open(&path)?;
        let link = json!({
            "origin": format!("http://{}", relay.local_addr()?),
            "nb": vec![0; 16], "root": vec![1; 32], "stream": vec![2; 16],
            "journal": true, "fingerprint": "", "seen": {},
        });
        store.db.execute(
            "INSERT INTO device_link VALUES (1, ?)",
            [serde_json::to_vec(&link)?],
        )?;
        let link = load(&store)?;
        let initial = Rotation {
            generation: "0000000000000001".into(),
            version: 1,
            phase: Phase::Ready,
            snapshot: None,
        };
        let control = Control::for_state(&link, &initial, true).unwrap();
        let pending = Rotation {
            generation: "0000000000000002".into(),
            version: 2,
            phase: Phase::Pending,
            snapshot: None,
        };
        assert_eq!(
            Control::for_state(&link, &pending, true).unwrap().action,
            Action::Resume
        );
        assert!(Control::for_state(&link, &initial, false).is_none());
        drop(store);

        let worker = thread::spawn(move || {
            let (mut client, _) = relay.accept().unwrap();
            client
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            let mut first = String::new();
            BufReader::new(&client).read_line(&mut first).unwrap();
            let state = r#"{"generation":"0000000000000002","version":2,"phase":"ready","snapshot":"00000000000000000000000000000001/0000000000000001"}"#;
            write!(client, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{state}", state.len()).unwrap();
            first
        });
        let result = apply(
            &path,
            Some(&control),
            Operation::Rotate {
                recovery: "",
                phrase: "",
            },
        );
        let request = worker.join().unwrap();
        assert!(request.starts_with("GET /sync/") && request.ends_with("/rotation HTTP/1.1\r\n"));
        assert!(
            result
                .unwrap_err()
                .to_string()
                .contains("L’état du coffre a changé")
        );
        Ok(())
    }
}
