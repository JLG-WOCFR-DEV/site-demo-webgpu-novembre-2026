use crate::{archive::digest, store::Store};
use anyhow::{Context, Result, ensure};
use carnet_sync::{
    device::{hex, unhex, unseq},
    envelope::{self, Kind},
    keys::{self, Id, KDF_P1, Keybox, RootKey},
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, io::Cursor, path::Path, time::Duration};
use url::Url;

#[derive(Serialize, Deserialize)]
pub(crate) struct Link {
    pub(crate) origin: String,
    pub(crate) nb: Id,
    pub(crate) root: [u8; 32],
    stream: Id,
    seen: BTreeMap<String, String>,
    fingerprint: String,
}
fn http() -> ureq::Agent {
    http_with_status(true)
}
pub(crate) fn http_with_status(status_as_error: bool) -> ureq::Agent {
    ureq::Agent::config_builder()
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(30)))
        .http_status_as_error(status_as_error)
        .build()
        .into()
}
fn origin(input: &str) -> Result<String> {
    let url = Url::parse(input)?;
    ensure!(
        url.scheme() == "https"
            || (url.scheme() == "http"
                && matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"))),
        "Le relais doit utiliser HTTPS"
    );
    ensure!(
        url.path() == "/"
            && url.username().is_empty()
            && url.password().is_none()
            && url.fragment().is_none()
            && url.query().is_none(),
        "Indique l’origine HTTPS du relais"
    );
    Ok(url.origin().ascii_serialization())
}
pub(crate) fn fetch(url: &str, token: Option<&str>) -> Result<Vec<u8>> {
    let a = http();
    let mut r = a.get(url);
    if let Some(t) = token {
        r = r.header("Authorization", format!("Bearer {t}"));
    }
    Ok(r.call()?
        .body_mut()
        .with_config()
        .limit(64 * 1024 * 1024)
        .read_to_vec()?)
}
pub(crate) fn load(s: &Store) -> Result<Link> {
    Ok(serde_json::from_slice(
        &s.db
            .query_row("SELECT state FROM device_link WHERE id=1", [], |row| {
                row.get::<_, Vec<u8>>(0)
            })
            .context("Relie d’abord cet appareil au carnet")?,
    )?)
}
fn save(s: &Store, l: &Link) -> Result<()> {
    s.db.execute(
        "INSERT OR REPLACE INTO device_link VALUES(1,?)",
        [serde_json::to_vec(l)?],
    )?;
    Ok(())
}
pub fn join(s: &Store, address: &str, id: &str, secret: &str, recover: bool) -> Result<()> {
    ensure!(
        !s.db
            .query_row("SELECT EXISTS(SELECT 1 FROM device_link)", [], |r| r
                .get::<_, bool>(0))?,
        "Un carnet est déjà relié"
    );
    let origin = origin(address)?;
    let nb = unhex(id).context("Code du carnet invalide")?;
    let base = format!("{origin}/sync/{id}");
    let recovery = if recover {
        Some(keys::recovery_parse(secret)?)
    } else {
        None
    };
    let t = if let Some(r) = &recovery {
        keys::admin_token(&nb, r)
    } else {
        let (p, salt) =
            Keybox::decode_params(&fetch(&format!("{base}/keyparams/0000000000000001"), None)?)?;
        ensure!(p == KDF_P1.id, "Profil inconnu");
        keys::derive_phrase(KDF_P1, secret, &salt)?.1
    };
    let b = Keybox::decode(&fetch(
        &format!("{base}/keybox/0000000000000001"),
        Some(&hex(&t)),
    )?)?;
    ensure!(
        b.nb == nb && b.kdf == KDF_P1.id && b.r#gen == 1,
        "Coffre incompatible"
    );
    let k = if let Some(r) = recovery {
        b.open_with_recovery(&r)?
    } else {
        b.open_with_phrase(secret)?
    };
    let link = Link {
        origin,
        nb,
        root: *k.keys.first().context("Coffre vide")?.bytes(),
        stream: rand::random(),
        seen: BTreeMap::new(),
        fingerprint: String::new(),
    };
    s.db.execute(
        "INSERT INTO device_link VALUES(1,?)",
        [serde_json::to_vec(&link)?],
    )?;
    Ok(())
}
pub(crate) fn names(base: &str, prefix: &str, token: &str) -> Result<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    loop {
        let mut u = Url::parse(base)?;
        u.query_pairs_mut()
            .append_pair("prefix", prefix)
            .append_pair("after", out.last().map(String::as_str).unwrap_or(""));
        let page: Vec<String> = serde_json::from_slice(&fetch(u.as_str(), Some(token))?)?;
        ensure!(page.len() <= 256, "Liste invalide");
        let end = page.len() < 256;
        for n in page {
            ensure!(
                out.last().is_none_or(|last| last < &n)
                    && if matches!(prefix, "archive/" | "log/" | "meta/" | "media/") {
                        unhex(&n).is_some()
                    } else {
                        unseq(&n).is_some()
                    },
                "Liste invalide"
            );
            out.push(n);
        }
        if end {
            return Ok(out);
        }
    }
}
pub(crate) fn sync_lock(path: &Path) -> Result<std::fs::File> {
    let file = std::fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(path.with_added_extension("sync-lock"))?;
    file.try_lock().context("Synchronisation déjà en cours")?;
    Ok(file)
}
pub fn linked(store: &Store) -> bool {
    store
        .db
        .query_row("SELECT EXISTS(SELECT 1 FROM device_link)", [], |r| {
            r.get::<_, bool>(0)
        })
        .unwrap_or(false)
}
pub fn disconnect(path: &Path, store: &Store) -> Result<()> {
    let _lock = sync_lock(path)?;
    store.db.execute("DELETE FROM device_link", [])?;
    Ok(())
}
pub fn run(path: &Path) -> Result<usize> {
    let _lock = sync_lock(path)?;
    let mut s = Store::open(path)?;
    let mut l = load(&s)?;
    let base = format!("{}/sync/{}", l.origin, hex(&l.nb));
    let root = RootKey::from_bytes(&l.nb, 1, l.root);
    let token = hex(&root.relay_token());
    let streams = names(&base, "archive/", &token)?;
    ensure!(
        l.seen.keys().all(|id| streams.contains(id)),
        "Flux absent du relais"
    );
    let mut count = 0;
    for stream in streams {
        let prefix = format!("archive/{stream}/");
        let heads = names(&base, &prefix, &token)?;
        let head = heads.last().context("Flux incomplet")?;
        if let Some(old) = l.seen.get(&stream) {
            ensure!(head >= old, "Retour arrière du relais");
            if head == old {
                continue;
            }
        }
        let key = format!("{prefix}{head}");
        let bytes = fetch(&format!("{base}/{key}"), Some(&token))?;
        let plain = envelope::open(
            std::slice::from_ref(&root),
            Kind::Snapshot,
            &l.nb,
            format!("carnet/archive/v1/{key}").as_bytes(),
            &bytes,
        )?;
        s.merge_remote_zip(Cursor::new(plain))?;
        if stream == hex(&l.stream) {
            l.stream = rand::random();
        }
        l.seen.insert(stream, head.clone());
        save(&s, &l)?;
        count += 1;
    }
    let bytes = s.archive_bytes()?;
    let mut zip = zip::ZipArchive::new(Cursor::new(&bytes))?;
    let m: serde_json::Value = serde_json::from_reader(zip.by_name("manifest.json")?)?;
    let fp = digest(&serde_json::to_vec(&m["files"])?);
    if fp != l.fingerprint {
        let stream = hex(&l.stream);
        let seq = l
            .seen
            .get(&stream)
            .and_then(|s| unseq(s))
            .unwrap_or(0)
            .checked_add(1)
            .context("Flux complet")?;
        let key = format!("archive/{stream}/{seq:016x}");
        let env = envelope::seal(
            &root,
            Kind::Snapshot,
            &l.nb,
            format!("carnet/archive/v1/{key}").as_bytes(),
            &bytes,
            &mut crate::passphrase::Random,
        );
        http()
            .put(format!("{base}/{key}"))
            .header("Authorization", format!("Bearer {token}"))
            .header("If-None-Match", "*")
            .send(&env)?;
        l.seen.insert(stream, format!("{seq:016x}"));
        l.fingerprint = fp;
        save(&s, &l)?;
    }
    Ok(count)
}
