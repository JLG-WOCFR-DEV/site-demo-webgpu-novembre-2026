use anyhow::{Context, Result, ensure};
use carnet_core::{Env, Notebook, Page, SCHEMA};
use carnet_sync::{
    codec::Docs,
    device::{Device, hex, rotation_delta},
};
use percent_encoding::percent_decode_str;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use std::path::Path;

pub const BOOK: &str = "notebook.yrs";
pub(crate) fn put_media(db: &Connection, sha: &str, bytes: &[u8]) -> Result<()> {
    db.execute(
        "INSERT INTO media(sha,bytes) VALUES(?,?) ON CONFLICT(sha) DO UPDATE SET bytes=excluded.bytes
         WHERE media.bytes<>excluded.bytes",
        params![sha, bytes],
    )?;
    Ok(())
}
pub(crate) type SnapshotPacket = [(String, Vec<u8>); 2];

pub struct SyncState {
    pub revision: String,
    pub bytes: Vec<u8>,
}

pub struct SyncRead {
    pub state: Option<SyncState>,
    pub outgoing: Vec<(i64, String, Vec<u8>)>,
    pub pending: Vec<String>,
}

pub struct SyncCommit<'a> {
    pub expected: Option<&'a str>,
    pub bytes: &'a [u8],
    pub received: &'a [(String, Docs)],
    pub confirmed: &'a [String],
    pub sent: &'a [i64],
}

fn sync_enabled(db: &Connection) -> Result<bool> {
    Ok(db.query_row("SELECT EXISTS(SELECT 1 FROM sync_state)", [], |r| r.get(0))?)
}

fn snapshot_ready(db: &Connection) -> Result<bool> {
    Ok(db.query_row(
        "SELECT NOT EXISTS(SELECT 1 FROM sync_outbox) AND NOT EXISTS(
        SELECT 1 FROM sync_received WHERE id NOT GLOB 'archive/*' AND id != 'transport')",
        [],
        |r| r.get(0),
    )?)
}

fn complete_documents(db: &Connection) -> Result<Option<(u32, Docs)>> {
    let book = load_book(db)?;
    if book.has_pending() {
        return Ok(None);
    }
    let mut docs = vec![("notebook".into(), book.encode_state())];
    let mut schema = book.schema();
    let mut pages = db.prepare("SELECT DISTINCT doc FROM journal WHERE doc!=? ORDER BY doc")?;
    for key in pages.query_map([BOOK], |r| r.get::<_, String>(0))? {
        let key = key?;
        let page = load_page(db, &key)?;
        if page.has_pending() {
            return Ok(None);
        }
        schema = schema.max(page.schema());
        docs.push((journal_doc(&key)?.into_owned(), page.encode_state()));
    }
    Ok(Some((schema, docs)))
}

pub(crate) fn remember_schema(db: &Connection, version: u32) -> Result<()> {
    if version > SCHEMA {
        db.execute("INSERT INTO carnet_schema VALUES(1,?) ON CONFLICT(id) DO UPDATE SET version=max(version,excluded.version)", [version])?;
    }
    Ok(())
}

fn remembered_schema(db: &Connection) -> Result<u32> {
    Ok(db.query_row("SELECT version FROM carnet_schema WHERE id=1", [], |r| r.get(0)).optional()?.unwrap_or_default())
}

struct Clock;
impl Env for Clock {
    fn now_ms(&mut self) -> f64 {
        chrono::Utc::now().timestamp_millis() as f64
    }
    fn random(&mut self) -> u128 {
        rand::random()
    }
}
pub fn fresh_book() -> Notebook {
    Notebook::new(rand::random(), Box::new(Clock))
}
pub fn fresh_page() -> Page {
    Page::new(rand::random(), Box::new(Clock))
}

fn replay(
    db: &Connection,
    key: &str,
    mut apply: impl FnMut(&[u8]) -> Result<(), carnet_core::Error>,
) -> Result<()> {
    let mut stmt = db.prepare("SELECT bytes FROM journal WHERE doc=? ORDER BY seq")?;
    let mut rows = stmt.query([key])?;
    while let Some(row) = rows.next()? {
        apply(row.get_ref(0)?.as_blob()?)?;
    }
    Ok(())
}
pub fn load_book(db: &Connection) -> Result<Notebook> {
    read_book_as(db, rand::random())
}
fn read_book_as(db: &Connection, client: u64) -> Result<Notebook> {
    let mut book = Notebook::new(client, Box::new(Clock));
    replay(db, BOOK, |b| book.apply_update(b))?;
    book.observe_schema(remembered_schema(db)?);
    ensure!(
        !book.has_pending() || sync_enabled(db)?,
        "Journal incomplet"
    );
    Ok(book)
}
pub fn load_page(db: &Connection, key: &str) -> Result<Page> {
    read_page_as(db, key, rand::random())
}
fn read_page_as(db: &Connection, key: &str, client: u64) -> Result<Page> {
    let mut page = Page::new(client, Box::new(Clock));
    replay(db, key, |b| page.apply_update(b))?;
    ensure!(!page.has_pending() || sync_enabled(db)?, "Page incomplète");
    Ok(page)
}
pub fn checkpoint(db: &Connection, key: &str, bytes: Vec<u8>) -> Result<()> {
    db.execute("DELETE FROM journal WHERE doc=?", [key])?;
    append(db, key, &bytes)
}
pub(crate) fn append(db: &Connection, key: &str, bytes: &[u8]) -> Result<()> {
    db.execute(
        "INSERT INTO journal(doc,bytes) VALUES(?,?)",
        params![key, bytes],
    )?;
    Ok(())
}
pub(crate) fn queue_local(db: &Connection, key: &str, updates: &[Vec<u8>]) -> Result<()> {
    if updates.is_empty() || !sync_enabled(db)? {
        return Ok(());
    }
    let doc = journal_doc(key)?;
    let mut add = db.prepare("INSERT INTO sync_outbox(doc,bytes) VALUES(?,?)")?;
    for bytes in updates {
        add.execute(params![doc, bytes])?;
    }
    Ok(())
}

fn journal_doc(key: &str) -> Result<std::borrow::Cow<'_, str>> {
    if key == BOOK {
        return Ok("notebook".into());
    }
    let encoded = key
        .strip_prefix("pages/")
        .and_then(|name| name.strip_suffix(".yrs"))
        .ok_or_else(|| anyhow::anyhow!("Nom de page invalide"))?;
    Ok(percent_decode_str(encoded).decode_utf8()?)
}

fn persist(
    db: &Connection,
    key: &str,
    updates: Vec<Vec<u8>>,
    snapshot: impl FnOnce() -> Option<Vec<u8>>,
) -> Result<()> {
    if updates.is_empty() {
        return Ok(());
    }
    queue_local(db, key, &updates)?;
    let count: i64 = db.query_row("SELECT count(*) FROM journal WHERE doc=?", [key], |r| {
        r.get(0)
    })?;
    if count + updates.len() as i64 >= 64
        && let Some(bytes) = snapshot()
    {
        return checkpoint(db, key, bytes);
    }
    for bytes in updates {
        append(db, key, &bytes)?;
    }
    Ok(())
}

pub struct Store {
    client: u64,
    pub db: Connection,
    pub book: Notebook,
}
impl Store {
    pub(crate) fn refresh(&mut self) -> Result<()> {
        self.book = read_book_as(&self.db, self.client)?;
        Ok(())
    }

    pub(crate) fn refresh_schema(&mut self) -> Result<bool> {
        let version = remembered_schema(&self.db)?;
        let changed = version > self.book.schema();
        self.book.observe_schema(version);
        Ok(changed)
    }

    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path)?;
        db.busy_timeout(std::time::Duration::from_secs(5))?;
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
            CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY,doc TEXT NOT NULL,bytes BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS carnet_schema(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS device_link(id INTEGER PRIMARY KEY,state BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS sync_state(id INTEGER PRIMARY KEY CHECK(id=1),revision TEXT NOT NULL,bytes BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,doc TEXT NOT NULL,bytes BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS sync_received(id TEXT PRIMARY KEY NOT NULL);
            CREATE TABLE IF NOT EXISTS sync_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), deadline INTEGER,
                body_path TEXT, body BLOB, meta_path TEXT, meta BLOB, verified_path TEXT);
            CREATE INDEX IF NOT EXISTS doc_seq ON journal(doc,seq);
            CREATE TABLE IF NOT EXISTS media(sha TEXT PRIMARY KEY,bytes BLOB NOT NULL);")?;
        let mut store = Self {
            client: rand::random(),
            book: load_book(&db)?,
            db,
        };
        if store.book.writable() {
            store.edit(|book| Ok(book.migrate_databases()?))?;
        }
        Ok(store)
    }
    pub fn edit<T>(&mut self, f: impl FnOnce(&mut Notebook) -> Result<T>) -> Result<T> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let mut book = read_book_as(&tx, self.client)?;
        ensure!(
            book.writable(),
            "Ce carnet a été écrit par une version plus récente"
        );
        let value = f(&mut book)?;
        persist(&tx, BOOK, book.take_updates(), || {
            (!book.has_pending()).then(|| book.encode_state())
        })?;
        tx.commit()?;
        self.book = book;
        Ok(value)
    }
    pub fn edit_page(
        &mut self,
        key: &str,
        f: impl FnOnce(&mut Page, &Connection) -> Result<()>,
    ) -> Result<()> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        ensure!(
            load_book(&tx)?.writable(),
            "Ce carnet a été écrit par une version plus récente"
        );
        let mut page = read_page_as(&tx, key, self.client)?;
        page.require_writable()?;
        f(&mut page, &tx)?;
        persist(&tx, key, page.take_updates(), || {
            (!page.has_pending()).then(|| page.encode_state())
        })?;
        tx.commit()?;
        Ok(())
    }

    pub(crate) fn observe_schema(&mut self, version: u32) -> Result<()> {
        remember_schema(&self.db, version)?;
        if version > SCHEMA { self.book.observe_schema(version); }
        Ok(())
    }

    pub fn read_sync(&mut self) -> Result<SyncRead> {
        let tx = self.db.transaction()?;
        let state = tx
            .query_row(
                "SELECT revision,bytes FROM sync_state WHERE id=1",
                [],
                |r| {
                    Ok(SyncState {
                        revision: r.get(0)?,
                        bytes: r.get(1)?,
                    })
                },
            )
            .optional()?;
        let outgoing = tx
            .prepare("SELECT id,doc,bytes FROM sync_outbox ORDER BY id")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<rusqlite::Result<_>>()?;
        let pending = tx
            .prepare("SELECT id FROM sync_received WHERE id NOT GLOB 'archive/*' AND id != 'transport' ORDER BY id")?
            .query_map([], |r| r.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        tx.commit()?;
        Ok(SyncRead {
            state,
            outgoing,
            pending,
        })
    }

    pub(crate) fn migration_received(&self, receipt: &str) -> Result<bool> {
        Ok(self.db.query_row(
            "SELECT EXISTS(SELECT 1 FROM sync_received WHERE id=?)",
            [receipt],
            |r| r.get(0),
        )?)
    }

    pub(crate) fn finish_migration(&self) -> Result<()> {
        self.db.execute(
            "INSERT OR IGNORE INTO sync_received VALUES('transport')",
            [],
        )?;
        Ok(())
    }

    pub(crate) fn snapshot_deadline(&self) -> Result<Option<u64>> {
        Ok(self
            .db
            .query_row("SELECT deadline FROM sync_snapshot WHERE id=1", [], |r| {
                r.get::<_, Option<i64>>(0)
            })
            .optional()?
            .flatten()
            .map(u64::try_from)
            .transpose()?)
    }

    pub(crate) fn set_snapshot_deadline(&self, deadline: Option<u64>) -> Result<()> {
        self.db.execute("INSERT INTO sync_snapshot(id,deadline) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET deadline=excluded.deadline", [deadline.map(i64::try_from).transpose()?])?;
        Ok(())
    }

    pub(crate) fn pending_snapshot(&self) -> Result<Option<SnapshotPacket>> {
        Ok(self.db.query_row(
            "SELECT body_path,body,meta_path,meta FROM sync_snapshot WHERE id=1 AND body_path IS NOT NULL", [],
            |r| Ok([(r.get(0)?,r.get(1)?),(r.get(2)?,r.get(3)?)]),
        ).optional()?)
    }

    pub(crate) fn clear_snapshot(&self) -> Result<()> {
        self.db
            .execute("UPDATE sync_snapshot SET deadline=NULL,body_path=NULL,body=NULL,meta_path=NULL,meta=NULL WHERE id=1", [])?;
        Ok(())
    }

    pub(crate) fn snapshot_baseline(&self) -> Result<Option<String>> {
        Ok(self
            .db
            .query_row(
                "SELECT verified_path FROM sync_snapshot WHERE id=1",
                [],
                |r| r.get(0),
            )
            .optional()?
            .flatten())
    }

    pub(crate) fn set_snapshot_baseline(&self, path: &str) -> Result<()> {
        self.db.execute("INSERT INTO sync_snapshot(id,verified_path) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET verified_path=excluded.verified_path", [path])?;
        Ok(())
    }

    pub(crate) fn snapshot_material(&self) -> Result<Option<(u32, Docs)>> {
        let tx = self.db.unchecked_transaction()?;
        if !snapshot_ready(&tx)? {
            return Ok(None);
        }
        Ok(complete_documents(&tx)?.filter(|(schema, _)| *schema <= SCHEMA))
    }

    /// La base de rotation, le nouveau flux et sa différence sont durables ensemble.
    pub(crate) fn install_rotation(
        &mut self,
        mut device: Device,
        base: &Docs,
        link: &[u8],
        schema: u32,
    ) -> Result<()> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        // Active la lecture de dépendances en attente lors de l'amorçage d'un appareil neuf.
        write_sync_state(&tx, &device.encode())?;
        for (doc, bytes) in base {
            if doc == "notebook" {
                append(&tx, BOOK, bytes)?;
            } else {
                append(&tx, &crate::archive::page_name(doc), bytes)?;
            }
        }
        let (version, merged) = complete_documents(&tx)?
            .context("La copie locale attend des mises à jour absentes de la base de rotation")?;
        remember_schema(&tx, schema.max(version))?;
        for (doc, diff) in rotation_delta(base, &merged)? {
            device.queue(&doc, diff);
        }
        write_sync_state(&tx, &device.encode())?;
        tx.execute_batch(
            "DELETE FROM sync_outbox; DELETE FROM sync_snapshot; DELETE FROM sync_received;
            INSERT INTO sync_received VALUES('transport');",
        )?;
        tx.execute("INSERT OR REPLACE INTO device_link VALUES(1,?)", [link])?;
        let book = read_book_as(&tx, self.client)?;
        tx.commit()?;
        self.book = book;
        Ok(())
    }

    /// Écrit les deux enveloppes et réserve leur numéro dans la même transaction.
    pub(crate) fn freeze_snapshot(
        &mut self,
        expected: &str,
        device: &Device,
        p: &SnapshotPacket,
    ) -> Result<bool> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let actual: String =
            tx.query_row("SELECT revision FROM sync_state WHERE id=1", [], |r| {
                r.get(0)
            })?;
        if actual != expected || !snapshot_ready(&tx)? {
            return Ok(false);
        }
        tx.execute(
            "INSERT INTO sync_snapshot(id,body_path,body,meta_path,meta) VALUES(1,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET deadline=NULL,body_path=excluded.body_path,body=excluded.body,
                meta_path=excluded.meta_path,meta=excluded.meta",
            params![p[0].0, p[0].1, p[1].0, p[1].1],
        )?;
        write_sync_state(&tx, &device.encode())?;
        tx.commit()?;
        Ok(true)
    }

    /// L'amorce et l'activation partagent un verrou SQLite avec les écritures locales.
    pub(crate) fn begin_sync(&mut self, mut device: Device) -> Result<()> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        ensure!(
            !sync_enabled(&tx)?,
            "Synchronisation incrémentale déjà préparée"
        );
        let (schema, docs) = complete_documents(&tx)?.context("La copie locale attend des mises à jour")?;
        for (doc, bytes) in docs { device.queue(&doc, bytes); }
        remember_schema(&tx, schema)?;
        write_sync_state(&tx, &device.encode())?;
        tx.commit()?;
        if schema > SCHEMA { self.book.observe_schema(schema); }
        Ok(())
    }

    /// Applique un tour déjà vérifié. None indique que la révision lue a changé.
    pub fn commit_sync(&mut self, change: SyncCommit<'_>) -> Result<Option<String>> {
        self.commit_sync_schema(change, 0)
    }

    pub(crate) fn commit_sync_schema(&mut self, change: SyncCommit<'_>, schema: u32) -> Result<Option<String>> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let revision: Option<String> = tx
            .query_row("SELECT revision FROM sync_state WHERE id=1", [], |r| {
                r.get(0)
            })
            .optional()?;
        if revision.as_deref() != change.expected {
            return Ok(None);
        }
        let revision = write_sync_state(&tx, change.bytes)?;
        remember_schema(&tx, schema)?;
        let mut book_changed = false;
        for (id, updates) in change.received {
            if tx.execute("INSERT OR IGNORE INTO sync_received VALUES(?)", [id])? == 0 {
                continue;
            }
            for (doc, bytes) in updates {
                if doc == "notebook" {
                    append(&tx, BOOK, bytes)?;
                    book_changed = true;
                } else {
                    append(&tx, &crate::archive::page_name(doc), bytes)?;
                }
            }
        }
        for id in change.confirmed {
            tx.execute("DELETE FROM sync_received WHERE id=?", [id])?;
        }
        for id in change.sent {
            tx.execute("DELETE FROM sync_outbox WHERE id=?", [id])?;
        }
        let book = book_changed
            .then(|| read_book_as(&tx, self.client))
            .transpose()?;
        tx.commit()?;
        if let Some(book) = book {
            self.book = book;
        }
        if schema > SCHEMA { self.book.observe_schema(schema); }
        Ok(Some(revision))
    }
}

fn write_sync_state(db: &Connection, bytes: &[u8]) -> Result<String> {
    let revision = hex(&rand::random::<[u8; 16]>());
    db.execute(
        "INSERT INTO sync_state VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,bytes=excluded.bytes",
        params![revision, bytes],
    )?;
    Ok(revision)
}

#[cfg(test)]
mod tests {
    use super::*;
    use carnet_core::{NewEntry, Place};

    #[test]
    fn fiche_future_suspend_les_editions_apres_reouverture() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("carnet.sqlite3");
        let mut store = Store::open(&path)?;
        let key = crate::archive::page_name("day:2026-12-01");
        store.edit_page(&key, |page, _| {
            page.add_sticker("pomme", "", carnet_core::Anchor { x: 1., y: 1., w: 200. }, 0., 1.)?;
            Ok(())
        })?;
        store.observe_schema(SCHEMA + 1)?;
        drop(store);
        let mut reader = Store::open(&path)?;
        assert_eq!(reader.book.schema(), SCHEMA + 1);
        assert_eq!(load_page(&reader.db, &key)?.items().len(), 1);
        assert!(reader.edit_page(&key, |_, _| panic!("écriture en lecture seule")).is_err());
        assert!(reader.edit::<()>(|_| panic!("écriture en lecture seule")).is_err());
        Ok(())
    }

    #[test]
    fn p6_retient_les_dependances_et_la_file_a_la_reouverture() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("carnet.sqlite3");
        let mut store = Store::open(&path)?;
        let start = store
            .commit_sync(SyncCommit {
                expected: None,
                bytes: b"0",
                received: &[],
                confirmed: &[],
                sent: &[],
            })?
            .unwrap();
        let day = Place::day("2026-11-30".parse()?);
        store.edit(|book| {
            Ok(book.add(
                day.clone(),
                NewEntry {
                    text: "Locale".into(),
                    ..Default::default()
                },
            )?)
        })?;
        let page = "day:2026-11-30";
        let path_page = crate::archive::page_name(page);
        store.edit_page(&path_page, |p, _| {
            p.add_sticker(
                "lune",
                "automne",
                carnet_core::Anchor {
                    x: 10.0,
                    y: 10.0,
                    w: 320.0,
                },
                0.0,
                1.0,
            )?;
            Ok(())
        })?;
        let before = store.read_sync()?;
        assert!(before.outgoing.iter().any(|u| u.1 == "notebook"));
        assert!(before.outgoing.iter().any(|u| u.1 == page));

        let mut remote = fresh_book();
        let id = remote.add(
            day.clone(),
            NewEntry {
                text: "À corriger".into(),
                ..Default::default()
            },
        )?;
        let base = remote
            .take_updates()
            .into_iter()
            .map(|u| ("notebook".to_string(), u))
            .collect();
        remote.set_text(&id, "Corrigée à distance")?;
        let mut next: Docs = remote
            .take_updates()
            .into_iter()
            .map(|u| ("notebook".to_string(), u))
            .collect();
        let remote_page = "day:2026-12-01";
        let mut remote_art = fresh_page();
        remote_art.add_sticker(
            "feuille",
            "automne",
            carnet_core::Anchor {
                x: 10.0,
                y: 10.0,
                w: 320.0,
            },
            0.0,
            1.0,
        )?;
        next.extend(
            remote_art
                .take_updates()
                .into_iter()
                .map(|u| (remote_page.to_string(), u)),
        );
        let batch = [("flux:2".to_string(), next)];
        let parked = store
            .commit_sync(SyncCommit {
                expected: Some(&start),
                bytes: b"1",
                received: &batch,
                confirmed: &[],
                sent: &[],
            })?
            .unwrap();
        assert!(store.book.has_pending());
        let rows = |db: &Connection| {
            db.query_row("SELECT count(*) FROM journal WHERE doc=?", [BOOK], |r| {
                r.get::<_, i64>(0)
            })
        };
        let count = rows(&store.db)?;
        let replayed = store
            .commit_sync(SyncCommit {
                expected: Some(&parked),
                bytes: b"1",
                received: &batch,
                confirmed: &[],
                sent: &[],
            })?
            .unwrap();
        assert_eq!(rows(&store.db)?, count);

        // Dépasser le seuil de compaction sans effacer le préfixe qui attend une dépendance.
        for i in 0..64 {
            store.edit(|book| {
                Ok(book.add(
                    day.clone(),
                    NewEntry {
                        text: format!("Locale {i}"),
                        ..Default::default()
                    },
                )?)
            })?;
        }
        assert!(rows(&store.db)? > 64);
        drop(store);

        let mut store = Store::open(&path)?;
        let saved = store.read_sync()?;
        assert!(store.book.has_pending());
        assert_eq!(saved.state.as_ref().unwrap().revision, replayed);
        assert_eq!(saved.state.as_ref().unwrap().bytes, b"1");
        assert_eq!(saved.pending, ["flux:2"]);
        assert!(saved.outgoing.starts_with(&before.outgoing));
        assert_eq!(
            load_page(&store.db, &crate::archive::page_name(remote_page))?.items(),
            remote_art.items()
        );
        let sent: Vec<i64> = before.outgoing.iter().map(|u| u.0).collect();
        let received = [("flux:1".to_string(), base)];
        assert!(
            store
                .commit_sync(SyncCommit {
                    expected: Some(&replayed),
                    bytes: b"2",
                    received: &received,
                    confirmed: &["flux:1".to_string(), "flux:2".to_string()],
                    sent: &sent,
                })?
                .is_some()
        );
        assert_eq!(store.book.get(&id).unwrap().text, "Corrigée à distance");
        assert!(!store.book.has_pending());
        store.edit(|book| Ok(book.set_text(&id, "Corrigée puis relue")?))?;
        assert_eq!(rows(&store.db)?, 1);
        let synced = store.read_sync()?;
        assert_eq!(synced.state.unwrap().bytes, b"2");
        assert!(synced.pending.is_empty());
        assert!(synced.outgoing.iter().all(|u| u.0 > *sent.last().unwrap()));
        Ok(())
    }

    #[test]
    fn p6_transaction_annulee_et_revision_perimee() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("carnet.sqlite3");
        let mut one = Store::open(&path)?;
        let mut two = Store::open(&path)?;
        let start = one
            .commit_sync(SyncCommit {
                expected: None,
                bytes: b"0",
                received: &[],
                confirmed: &[],
                sent: &[],
            })?
            .unwrap();
        let day = Place::day("2026-11-30".parse()?);
        one.edit(|book| {
            Ok(book.add(
                day.clone(),
                NewEntry {
                    text: "Locale".into(),
                    ..Default::default()
                },
            )?)
        })?;
        let original = two.read_sync()?.outgoing;
        let sent: Vec<i64> = original.iter().map(|u| u.0).collect();
        let mut remote = fresh_book();
        let id = remote.add(
            day,
            NewEntry {
                text: "Distante".into(),
                ..Default::default()
            },
        )?;
        let batch = [(
            "flux:1".to_string(),
            remote
                .take_updates()
                .into_iter()
                .map(|u| ("notebook".to_string(), u))
                .collect(),
        )];
        two.db.execute_batch("CREATE TEMP TRIGGER refusal BEFORE DELETE ON sync_outbox BEGIN SELECT RAISE(ABORT, 'interruption'); END;")?;
        let change = || SyncCommit {
            expected: Some(start.as_str()),
            bytes: b"1",
            received: &batch,
            confirmed: &[],
            sent: &sent,
        };
        assert!(two.commit_sync(change()).is_err());
        two.db.execute_batch("DROP TRIGGER refusal")?;
        let saved = one.read_sync()?;
        assert_eq!(saved.state.unwrap().revision, start);
        assert_eq!(saved.outgoing, original);
        assert!(saved.pending.is_empty());
        assert!(load_book(&one.db)?.get(&id).is_none());
        let next = two.commit_sync(change())?.unwrap();
        assert!(one.commit_sync(change())?.is_none());
        let stored = one.read_sync()?;
        assert_eq!(stored.state.unwrap().revision, next);
        assert!(stored.outgoing.is_empty());
        assert_eq!(load_book(&one.db)?.get(&id).unwrap().text, "Distante");
        Ok(())
    }

    #[test]
    fn deux_processus_compaction_et_reprise() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("carnet.sqlite3");
        let mut a = Store::open(&path)?;
        let mut b = Store::open(&path)?;
        let place = Place::day("2026-11-30".parse()?);
        let id = a.edit(|n| {
            Ok(n.add(
                place.clone(),
                NewEntry {
                    text: "Avant".into(),
                    ..Default::default()
                },
            )?)
        })?;
        for i in 0..68 {
            b.edit(|n| Ok(n.set_text(&id, &format!("Version {i}"))?))?;
        }
        let failed: Result<()> = a.edit(|n| {
            n.add(place.clone(), NewEntry::default())?;
            anyhow::bail!("interruption")
        });
        assert!(failed.is_err());
        a.edit(|n| {
            Ok(n.add(
                place,
                NewEntry {
                    text: "Après".into(),
                    ..Default::default()
                },
            )?)
        })?;
        drop(a);
        drop(b);
        let again = Store::open(&path)?;
        assert_eq!(again.book.all().len(), 2);
        assert_eq!(again.book.get(&id).unwrap().text, "Version 67");
        Ok(())
    }
}
