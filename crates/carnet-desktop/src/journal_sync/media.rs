use super::Relay;
use crate::{
    archive::digest,
    passphrase::Random,
    store::{BOOK, load_book, load_page},
    sync::names,
};
use anyhow::{Context, Result, ensure};
use carnet_sync::{
    device::{Device, hex},
    envelope::{self, Kind},
    keys::{Id, media_id},
    store::Put,
};
use rusqlite::{Connection, OptionalExtension, params};
use std::collections::{BTreeMap, BTreeSet};

const LIMIT: usize = 16 * 1024 * 1024;

fn references(db: &Connection, dev: &Device) -> Result<BTreeMap<String, Id>> {
    let mut hashes: BTreeSet<_> = load_book(db)?
        .all()
        .into_iter()
        .filter_map(|mut entry| entry.options.remove("image"))
        .collect();
    let mut pages = db.prepare("SELECT DISTINCT doc FROM journal WHERE doc!=?")?;
    for key in pages.query_map([BOOK], |r| r.get::<_, String>(0))? {
        hashes.extend(load_page(db, &key?)?.media());
    }
    Ok(hashes
        .into_iter()
        .filter_map(|hash| {
            if hash.len() != 64
                || !hash
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
            {
                return None;
            }
            let mut bytes = [0; 32];
            for (i, byte) in bytes.iter_mut().enumerate() {
                *byte = u8::from_str_radix(&hash[i * 2..i * 2 + 2], 16).ok()?;
            }
            Some((hash, media_id(&dev.keys, &bytes)))
        })
        .collect())
}

fn remote(relay: &Relay) -> Result<BTreeSet<String>> {
    Ok(names(&relay.base, "media/", &relay.token)?
        .into_iter()
        .collect())
}

fn verify(sha: &str, bytes: &[u8]) -> Result<()> {
    ensure!(
        bytes.len() <= LIMIT && digest(bytes) == sha,
        "Média du journal invalide"
    );
    Ok(())
}

pub(super) fn push(relay: &Relay, dev: &Device, db: &Connection) -> Result<()> {
    dev.check_outgoing_key()?;
    let refs = references(db, dev)?;
    if refs.is_empty() {
        return Ok(());
    }
    let available = remote(relay)?;
    let mut read = db.prepare("SELECT bytes FROM media WHERE sha=?")?;
    let mut failure = None;
    for (sha, id) in refs {
        if available.contains(&hex(&id)) {
            continue;
        }
        let Some(bytes): Option<Vec<u8>> = read.query_row([&sha], |r| r.get(0)).optional()? else {
            continue;
        };
        let upload = (|| {
            verify(&sha, &bytes)?;
            let sealed =
                envelope::seal(&dev.keys[0], Kind::Media, &dev.nb, &id, &bytes, &mut Random);
            if let Put::Exists(existing) = relay.put(&dev.paths().media(&id), &sealed)? {
                verify(
                    &sha,
                    &envelope::open(&dev.keys, Kind::Media, &dev.nb, &id, &existing)?,
                )?;
            }
            Ok(())
        })();
        if let Err(error) = upload {
            failure.get_or_insert(error);
        }
    }
    failure.map_or(Ok(()), Err)
}

pub(super) fn pull(relay: &Relay, dev: &Device, db: &Connection) -> Result<()> {
    let refs = references(db, dev)?;
    if refs.is_empty() {
        return Ok(());
    }
    let available = remote(relay)?;
    let mut has = db.prepare("SELECT EXISTS(SELECT 1 FROM media WHERE sha=?)")?;
    let mut failure = None;
    for (sha, id) in refs {
        if !available.contains(&hex(&id)) || has.query_row([&sha], |r| r.get::<_, bool>(0))? {
            continue;
        }
        let download = (|| {
            let envelope = relay
                .get(&dev.paths().media(&id))?
                .context("Média distant introuvable")?;
            let bytes = envelope::open(&dev.keys, Kind::Media, &dev.nb, &id, &envelope)?;
            verify(&sha, &bytes)?;
            db.execute(
                "INSERT OR IGNORE INTO media VALUES(?,?)",
                params![sha, bytes],
            )?;
            Ok(())
        })();
        if let Err(error) = download {
            failure.get_or_insert(error);
        }
    }
    failure.map_or(Ok(()), Err)
}
