use anyhow::{Result, ensure};
use carnet_core::{Env, Notebook, Page};
use rusqlite::{Connection, TransactionBehavior, params};
use std::path::Path;

pub const BOOK: &str = "notebook.yrs";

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
    ensure!(!book.has_pending(), "Journal incomplet");
    Ok(book)
}
pub fn load_page(db: &Connection, key: &str) -> Result<Page> {
    read_page_as(db, key, rand::random())
}
fn read_page_as(db: &Connection, key: &str, client: u64) -> Result<Page> {
    let mut page = Page::new(client, Box::new(Clock));
    replay(db, key, |b| page.apply_update(b))?;
    ensure!(!page.has_pending(), "Page incomplète");
    Ok(page)
}
pub fn checkpoint(db: &Connection, key: &str, bytes: Vec<u8>) -> Result<()> {
    db.execute("DELETE FROM journal WHERE doc=?", [key])?;
    append(db, key, bytes)
}
fn append(db: &Connection, key: &str, bytes: Vec<u8>) -> Result<()> {
    db.execute(
        "INSERT INTO journal(doc,bytes) VALUES(?,?)",
        params![key, bytes],
    )?;
    Ok(())
}
fn persist(
    db: &Connection,
    key: &str,
    updates: Vec<Vec<u8>>,
    snapshot: impl FnOnce() -> Vec<u8>,
) -> Result<()> {
    if updates.is_empty() {
        return Ok(());
    }
    let count: i64 = db.query_row("SELECT count(*) FROM journal WHERE doc=?", [key], |r| {
        r.get(0)
    })?;
    if count + updates.len() as i64 >= 64 {
        return checkpoint(db, key, snapshot());
    }
    for bytes in updates {
        append(db, key, bytes)?;
    }
    Ok(())
}

pub struct Store {
    client: u64,
    pub db: Connection,
    pub book: Notebook,
}
impl Store {
    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path)?;
        db.busy_timeout(std::time::Duration::from_secs(5))?;
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
            CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY,doc TEXT NOT NULL,bytes BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS device_link(id INTEGER PRIMARY KEY,state BLOB NOT NULL);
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
        persist(&tx, BOOK, book.take_updates(), || book.encode_state())?;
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
        f(&mut page, &tx)?;
        persist(&tx, key, page.take_updates(), || page.encode_state())?;
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use carnet_core::{NewEntry, Place};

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
