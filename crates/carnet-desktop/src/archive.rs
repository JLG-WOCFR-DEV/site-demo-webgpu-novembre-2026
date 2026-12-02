use crate::store::{
    BOOK, Store, append, checkpoint, fresh_book, fresh_page, load_book, load_page, put_media,
    queue_local, remember_schema,
};
use anyhow::{Context, Result, ensure};
use carnet_core::Entry;
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, percent_decode_str, utf8_percent_encode};
use rusqlite::TransactionBehavior;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::File,
    io::{Cursor, Read, Seek, Write},
    path::Path,
};
use tempfile::NamedTempFile;
use zip::{ZipArchive, ZipWriter, write::SimpleFileOptions};

// Même alphabet que encodeURIComponent, utilisé par la PWA.
const COMPONENT: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'!')
    .remove(b'~')
    .remove(b'*')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')');
pub fn page_name(key: &str) -> String {
    format!("pages/{}.yrs", utf8_percent_encode(key, COMPONENT))
}
pub fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

pub(crate) fn book_media(entries: &[Entry]) -> BTreeSet<String> {
    let mut hashes = BTreeSet::new();
    for entry in entries {
        if let Some(sha) = entry.options.get("image") {
            hashes.insert(sha.clone());
        }
        if let Some(sha) = entry
            .options
            .get("cover")
            .and_then(|cover| cover.strip_prefix("photo:"))
        {
            hashes.insert(sha.to_owned());
        }
    }
    hashes
}

pub(crate) fn missing_photos(count: usize) -> String {
    if count == 1 {
        "1 photo manquante dans cette copie.".into()
    } else {
        format!("{count} photos manquantes dans cette copie.")
    }
}

pub(crate) fn report(message: &str, missing: usize) -> String {
    if missing == 0 {
        message.into()
    } else {
        format!("{message}. {}", missing_photos(missing))
    }
}

fn zero(value: &usize) -> bool {
    *value == 0
}

#[derive(Deserialize, Serialize)]
struct Record {
    size: u64,
    sha256: String,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    format: String,
    version: u32,
    created_at: String,
    app: String,
    entries: usize,
    #[serde(default, skip_serializing_if = "zero")]
    missing_media: usize,
    files: BTreeMap<String, Record>,
}
const FILE_LIMIT: u64 = 512 * 1024 * 1024;
fn read_file<R: Read + Seek>(zip: &mut ZipArchive<R>, key: &str, size: u64) -> Result<Vec<u8>> {
    let mut entry = zip.by_name(key)?;
    ensure!(entry.size() <= size, "Fichier trop volumineux : {key}");
    let mut bytes = Vec::new();
    (&mut entry).take(size + 1).read_to_end(&mut bytes)?;
    ensure!(bytes.len() as u64 <= size, "Taille invalide : {key}");
    Ok(bytes)
}
impl Store {
    pub fn import_archive(&mut self, path: &Path) -> Result<usize> {
        self.merge_zip(File::open(path)?)
    }
    pub fn merge_zip(&mut self, reader: impl Read + Seek) -> Result<usize> {
        self.merge_zip_origin(reader, true, None)
    }
    pub fn merge_remote_zip(&mut self, reader: impl Read + Seek) -> Result<()> {
        self.merge_zip_origin(reader, false, None).map(drop)
    }
    pub(crate) fn merge_migration_zip(
        &mut self,
        reader: impl Read + Seek,
        receipt: &str,
    ) -> Result<()> {
        self.merge_zip_origin(reader, true, Some(receipt)).map(drop)
    }
    fn merge_zip_origin(
        &mut self,
        reader: impl Read + Seek,
        local: bool,
        receipt: Option<&str>,
    ) -> Result<usize> {
        let mut zip = ZipArchive::new(reader)?;
        let m: Manifest =
            serde_json::from_slice(&read_file(&mut zip, "manifest.json", 8 * 1024 * 1024)?)?;
        ensure!(
            m.format == "carnet" && (1..=3).contains(&m.version),
            "Version d’archive inconnue"
        );
        ensure!(m.files.contains_key(BOOK), "Document du carnet absent");
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if let Some(id) = receipt
            && tx.execute("INSERT OR IGNORE INTO sync_received VALUES(?)", [id])? == 0
        {
            return Ok(0);
        }
        let mut book = load_book(&tx)?;
        ensure!(book.writable() || !local || receipt.is_some(), "Carnet local de version plus récente");
        let mut book_update = None;
        let mut outgoing = Vec::new();
        for (name, meta) in m.files {
            ensure!(meta.size <= FILE_LIMIT, "Fichier trop volumineux : {name}");
            let bytes = read_file(&mut zip, &name, meta.size)?;
            ensure!(
                bytes.len() as u64 == meta.size && digest(&bytes) == meta.sha256,
                "Empreinte invalide : {name}"
            );
            if name == BOOK {
                let mut incoming = fresh_book();
                incoming.apply_update(&bytes)?;
                ensure!(
                    !incoming.has_pending(),
                    "Document incompatible ou incomplet"
                );
                book.apply_update(&bytes)?;
                if local {
                    outgoing.push((BOOK.to_owned(), bytes.clone()));
                }
                book_update = Some(bytes);
            } else if let Some(encoded) = name
                .strip_prefix("pages/")
                .and_then(|p| p.strip_suffix(".yrs"))
            {
                let key = page_name(&percent_decode_str(encoded).decode_utf8()?);
                let mut incoming = fresh_page();
                incoming.apply_update(&bytes)?;
                ensure!(!incoming.has_pending(), "Page incomplète");
                let mut page = load_page(&tx, &key)?;
                page.apply_update(&bytes)?;
                book.observe_schema(page.schema());
                if local {
                    outgoing.push((key.clone(), bytes.clone()));
                }
                if page.has_pending() {
                    append(&tx, &key, &bytes)?;
                } else {
                    checkpoint(&tx, &key, page.encode_state())?;
                }
            } else if let Some(sha) = name.strip_prefix("media/") {
                ensure!(sha == meta.sha256, "Nom de média incohérent");
                put_media(&tx, sha, &bytes)?;
            } else {
                anyhow::bail!("Fichier inattendu : {name}");
            }
        }
        remember_schema(&tx, book.schema())?;
        if book.writable() {
            for (key, bytes) in outgoing { queue_local(&tx, &key, &[bytes])?; }
            book.migrate_databases()?;
        }
        let migrated = book.take_updates();
        queue_local(&tx, BOOK, &migrated)?;
        if book.has_pending() {
            if let Some(update) = book_update {
                append(&tx, BOOK, &update)?;
            }
            for update in migrated {
                append(&tx, BOOK, &update)?;
            }
        } else {
            checkpoint(&tx, BOOK, book.encode_state())?;
        }
        tx.commit()?;
        self.book = book;
        Ok(m.missing_media)
    }
    pub fn export_archive(&mut self, path: &Path) -> Result<usize> {
        let (temp, missing) = self.write_zip(temp_at(path)?)?;
        finish(temp, path)?;
        Ok(missing)
    }
    pub fn archive_bytes(&mut self) -> Result<(Vec<u8>, usize)> {
        let (cursor, missing) = self.write_zip(Cursor::new(Vec::new()))?;
        Ok((cursor.into_inner(), missing))
    }
    fn write_zip<W: Write + Seek>(&mut self, out: W) -> Result<(W, usize)> {
        let mut zip = ZipWriter::new(out);
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        let tx = self.db.transaction()?;
        let book = load_book(&tx)?;
        let entries = book.all();
        let mut missing = book_media(&entries);
        let mut m = Manifest {
            format: "carnet".into(),
            version: 3,
            created_at: chrono::Utc::now().to_rfc3339(),
            app: "carnet-desktop".into(),
            entries: entries.len(),
            missing_media: 0,
            files: BTreeMap::new(),
        };
        drop(entries);
        let mut put = |key: String, bytes: Vec<u8>| -> Result<()> {
            zip.start_file(&key, options)?;
            zip.write_all(&bytes)?;
            m.files.insert(
                key,
                Record {
                    size: bytes.len() as u64,
                    sha256: digest(&bytes),
                },
            );
            Ok(())
        };
        put(BOOK.into(), book.encode_state())?;
        for key in tx
            .prepare("SELECT DISTINCT doc FROM journal WHERE doc!=? ORDER BY doc")?
            .query_map([BOOK], |r| r.get::<_, String>(0))?
        {
            let key = key?;
            let page = load_page(&tx, &key)?;
            missing.extend(page.media());
            put(key, page.encode_state())?;
        }
        for row in tx
            .prepare("SELECT sha,bytes FROM media ORDER BY sha")?
            .query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, Vec<u8>>(1)?))
            })?
        {
            let (sha, bytes) = row?;
            if digest(&bytes) != sha {
                continue;
            }
            missing.remove(&sha);
            put(format!("media/{sha}"), bytes)?;
        }
        m.missing_media = missing.len();
        tx.commit()?;
        zip.start_file("manifest.json", options)?;
        serde_json::to_writer(&mut zip, &m)?;
        Ok((zip.finish()?, m.missing_media))
    }
}
fn temp_at(path: &Path) -> Result<NamedTempFile> {
    Ok(NamedTempFile::new_in(
        path.parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or(Path::new(".")),
    )?)
}
fn finish(temp: NamedTempFile, path: &Path) -> Result<()> {
    temp.as_file().sync_all()?;
    temp.persist(path)
        .context("Enregistrement du fichier .carnet")?;
    Ok(())
}
pub fn save_bytes(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut temp = temp_at(path)?;
    temp.write_all(bytes)?;
    finish(temp, path)
}
/// Un export de l’artefact peut envelopper le fichier chiffré dans un ZIP.
pub fn sealed_payload(path: &Path) -> Result<Option<Vec<u8>>> {
    let mut file = File::open(path)?;
    let mut magic = [0; 3];
    if file.read(&mut magic)? == 3 && &magic == carnet_sync::vault::MAGIC {
        file.rewind()?;
        let mut data = Vec::new();
        file.read_to_end(&mut data)?;
        return Ok(Some(data));
    }
    if magic.starts_with(b"PK") {
        file.rewind()?;
        let mut zip = ZipArchive::new(file)?;
        if zip.len() == 1 {
            let name = zip
                .file_names()
                .next()
                .context("Archive vide")??
                .into_owned();
            if name.ends_with(".carnet") {
                let bytes = read_file(&mut zip, &name, FILE_LIMIT)?;
                if carnet_sync::vault::is_sealed(&bytes) {
                    return Ok(Some(bytes));
                }
            }
        }
    }
    Ok(None)
}
