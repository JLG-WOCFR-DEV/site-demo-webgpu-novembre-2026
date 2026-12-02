use crate::{archive::digest, store::Store};
use anyhow::{Context, Result, ensure};
use carnet_sync::{
    device::{hex, unhex, unseq},
    envelope::{self, Kind},
    keys::{self, Id, RootKey},
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, io::Cursor, path::Path, time::Duration};
use url::Url;

#[derive(Serialize, Deserialize)]
pub(crate) struct Link {
    pub(crate) origin: String,
    pub(crate) nb: Id,
    pub(crate) root: [u8; 32],
    pub(crate) stream: Id,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    device: Option<Id>,
    seen: BTreeMap<String, String>,
    fingerprint: String,
    #[serde(default)]
    pub(crate) journal: bool,
    #[serde(default)]
    keyring: Vec<(u32, [u8; 32])>,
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
pub(crate) fn origin(input: &str) -> Result<String> {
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
pub fn join(path: &Path, address: &str, id: &str, secret: &str, recover: bool) -> Result<()> {
    let _lock = sync_lock(path)?;
    let mut s = Store::open(path)?;
    check_unlinked(&s)?;
    let origin = origin(address)?;
    let nb = unhex(id).context("Code du carnet invalide")?;
    let base = format!("{origin}/sync/{id}");
    let rotation = crate::rotation::discover(&base)?;
    let keys = crate::rotation::open_keybox(&base, &nb, &rotation, secret, recover)?.1;
    install_join(&mut s, origin, nb, &rotation, keys)
}

pub(crate) fn join_pair(
    path: &Path,
    origin: String,
    nb: Id,
    generation: &str,
    keys: Vec<RootKey>,
) -> Result<()> {
    let _lock = sync_lock(path)?;
    let mut store = Store::open(path)?;
    check_unlinked(&store)?;
    let base = format!("{origin}/sync/{}", hex(&nb));
    let rotation = crate::rotation::discover(&base)?;
    let current = keys.first().context("Coffre vide")?;
    ensure!(
        rotation.ready()
            && rotation.generation == generation
            && rotation.version == current.version,
        "La clé du carnet a changé. Demande une nouvelle invitation."
    );
    fetch(
        &format!("{base}?prefix=log%2F"),
        Some(&hex(&current.relay_token())),
    )?;
    install_join(&mut store, origin, nb, &rotation, keys)
}

fn install_join(
    store: &mut Store,
    origin: String,
    nb: Id,
    rotation: &crate::rotation::Rotation,
    keys: Vec<RootKey>,
) -> Result<()> {
    let mut link = Link {
        origin,
        nb,
        root: *keys.last().context("Coffre vide")?.bytes(),
        stream: rand::random(),
        device: None,
        seen: BTreeMap::new(),
        fingerprint: String::new(),
        journal: false,
        keyring: Vec::new(),
    };
    if rotation.version > 1 {
        return crate::rotation::install(store, &mut link, rotation, keys);
    }
    store.db.execute(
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
    has_link(store).unwrap_or(false)
}
fn has_link(store: &Store) -> rusqlite::Result<bool> {
    store
        .db
        .query_row("SELECT EXISTS(SELECT 1 FROM device_link)", [], |r| r.get(0))
}
pub(crate) fn check_unlinked(store: &Store) -> Result<()> {
    ensure!(!has_link(store)?, "Un carnet est déjà relié");
    Ok(())
}

pub(crate) fn rename_device(path: &Path, expected: Option<(Id, Id)>, name: &str) -> Result<()> {
    let _lock = sync_lock(path)?;
    let mut store = Store::open(path)?;
    let link = load(&store)?;
    let identity = (link.nb, link.device_id());
    ensure!(
        expected.is_none_or(|value| value == identity),
        "Le carnet relié a changé."
    );
    store.edit(|book| {
        book.rename_device(&hex(&identity.0), &hex(&identity.1), name)?;
        Ok(())
    })
}

pub(crate) fn device_activity(link: &Link) -> Result<BTreeMap<String, i64>> {
    let token = hex(&link.data_key().relay_token());
    let base = link.base();
    let agent = http_with_status(false);
    let mut rows = BTreeMap::new();
    let mut after = String::new();
    loop {
        let mut reply = agent
            .get(format!("{base}/activity?after={after}"))
            .header("Authorization", format!("Bearer {token}"))
            .call()?;
        match reply.status().as_u16() {
            400 | 403 | 404 => return Ok(BTreeMap::new()),
            200 => {}
            other => anyhow::bail!("Activité des appareils indisponible ({other})"),
        }
        let payload = reply
            .body_mut()
            .with_config()
            .limit(32 * 1024)
            .read_to_vec()?;
        let page: Vec<(String, i64)> = serde_json::from_slice(&payload)?;
        ensure!(page.len() <= 256, "Activité des appareils invalide");
        let done = page.len() < 256;
        for (stream, time) in page {
            ensure!(
                stream > after
                    && unhex(&stream).is_some()
                    && (0..=8_640_000_000_000_000).contains(&time),
                "Activité des appareils invalide"
            );
            after = stream.clone();
            rows.insert(stream, time);
        }
        if done {
            return Ok(rows);
        }
    }
}
pub fn disconnect(path: &Path, store: &Store) -> Result<()> {
    let _lock = sync_lock(path)?;
    let tx = store.db.unchecked_transaction()?;
    tx.execute_batch("DELETE FROM device_link; DELETE FROM sync_state; DELETE FROM sync_outbox; DELETE FROM sync_received; DELETE FROM sync_snapshot;")?;
    tx.commit()?;
    Ok(())
}

impl Link {
    pub(crate) fn device_id(&self) -> Id {
        self.device.unwrap_or(self.stream)
    }
    pub(crate) fn base(&self) -> String {
        format!("{}/sync/{}", self.origin, hex(&self.nb))
    }
    pub(crate) fn data_key(&self) -> RootKey {
        if let Some((version, bytes)) = self.keyring.first() {
            return RootKey::from_bytes(&self.nb, *version, *bytes);
        }
        RootKey::from_bytes(&self.nb, 1, self.root)
    }
    pub(crate) fn keys(&self) -> Vec<RootKey> {
        if self.keyring.is_empty() {
            return vec![self.data_key()];
        }
        self.keyring
            .iter()
            .map(|(version, bytes)| RootKey::from_bytes(&self.nb, *version, *bytes))
            .collect()
    }
    pub(crate) fn adopt_keys(&mut self, keys: &[RootKey]) {
        self.keyring = keys.iter().map(|key| (key.version, *key.bytes())).collect();
        self.journal = true;
    }
}

pub fn migrate(path: &Path, recovery: &str) -> Result<()> {
    let _lock = sync_lock(path)?;
    let store = Store::open(path)?;
    let link = load(&store)?;
    let token = hex(&keys::admin_token(
        &link.nb,
        &keys::recovery_parse(recovery)?,
    ));
    let reply = http()
        .post(format!("{}/transport", link.base()))
        .header("Authorization", format!("Bearer {token}"))
        .send(b"".as_slice())?;
    ensure!(
        reply.status() == 204,
        "Relais incompatible avec la migration vers le journal"
    );
    Ok(())
}

/// Rattrape chaque tête P13 stable avant d'utiliser le journal. Le verrou est déjà tenu.
pub(crate) fn prepare_journal(s: &mut Store, l: &mut Link) -> Result<Option<usize>> {
    let base = l.base();
    let root = RootKey::from_bytes(&l.nb, 1, l.root);
    let token = hex(&l.data_key().relay_token());
    let reply = http_with_status(false)
        .get(format!("{base}/transport"))
        .header("Authorization", format!("Bearer {token}"))
        .call()?;
    match reply.status().as_u16() {
        204 => {}
        400 | 404 if !l.journal => return Ok(None),
        400 | 404 => anyhow::bail!("La migration vers le journal a disparu du relais"),
        403 if crate::rotation::discover(&base).is_ok_and(|r| r.version > l.data_key().version) => {
            anyhow::bail!("La clé du carnet a changé. Ouvre « Appareils reliés » pour vérifier l’état du coffre.")
        }
        status => anyhow::bail!("État de migration illisible ({status})"),
    }
    if !l.journal {
        l.journal = true;
        save(s, l)?;
    }
    if s.migration_received("transport")? {
        return Ok(Some(0));
    }
    let count = pull_archives(s, l, &base, &root, &token, true)?;
    s.finish_migration()?;
    Ok(Some(count))
}

fn pull_archives(
    s: &mut Store,
    l: &mut Link,
    base: &str,
    root: &RootKey,
    token: &str,
    migration: bool,
) -> Result<usize> {
    let streams = names(base, "archive/", token)?;
    ensure!(
        l.seen.keys().all(|id| streams.contains(id)),
        "Flux absent du relais"
    );
    let mut count = 0;
    for stream in streams {
        let prefix = format!("archive/{stream}/");
        let heads = names(base, &prefix, token)?;
        let head = heads.last().context("Flux incomplet")?;
        if let Some(old) = l.seen.get(&stream) {
            ensure!(head >= old, "Retour arrière du relais");
            if !migration && head == old {
                continue;
            }
        }
        let key = format!("{prefix}{head}");
        if migration && s.migration_received(&key)? {
            continue;
        }
        let bytes = fetch(&format!("{base}/{key}"), Some(token))?;
        let plain = envelope::open(
            std::slice::from_ref(root),
            Kind::Snapshot,
            &l.nb,
            format!("carnet/archive/v1/{key}").as_bytes(),
            &bytes,
        )?;
        if migration {
            s.merge_migration_zip(Cursor::new(plain), &key)?;
        } else {
            s.merge_remote_zip(Cursor::new(plain))?;
            if stream == hex(&l.stream) {
                l.device.get_or_insert(l.stream);
                l.stream = rand::random();
            }
            l.seen.insert(stream, head.clone());
            save(s, l)?;
        }
        count += 1;
    }
    Ok(count)
}

pub fn run(path: &Path) -> Result<usize> {
    let _lock = sync_lock(path)?;
    let mut s = Store::open(path)?;
    let mut l = load(&s)?;
    if let Some(archives) = prepare_journal(&mut s, &mut l)? {
        return Ok(archives + crate::journal_sync::run_locked(s, l, false)?.1);
    }
    let base = l.base();
    let root = l.data_key();
    let token = hex(&root.relay_token());
    let count = pull_archives(&mut s, &mut l, &base, &root, &token, false)?;
    if !s.book.writable() { return Ok(count); }
    let (bytes, missing) = s.archive_bytes()?;
    anyhow::ensure!(missing == 0, "{}", crate::archive::missing_photos(missing));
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
