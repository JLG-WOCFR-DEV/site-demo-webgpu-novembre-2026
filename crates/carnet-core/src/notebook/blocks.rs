//! Les marques vivent sur le texte partagé. Les blocs ordinaires restent au schéma 1.
use super::*;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU64, Ordering};
use yrs::types::{text::YChange, Attrs};

const LOCAL: &str = "carnet-editor";

pub(super) struct History {
    manager: yrs::UndoManager,
    clock: Arc<AtomicU64>,
}

impl History {
    pub(super) fn new(doc: &Doc, entries: &MapRef) -> Self {
        let clock = Arc::new(AtomicU64::new(1));
        let now = clock.clone();
        let mut manager = yrs::UndoManager::with_options(yrs::undo::Options {
            capture_timeout_millis: 500,
            capture_transaction: None,
            tracked_origins: HashSet::from([LOCAL.into()]),
            timestamp: Arc::new(move || now.load(Ordering::Relaxed)),
            init_undo_stack: Vec::new(),
            init_redo_stack: Vec::new(),
        });
        manager.expand_scope(doc, entries);
        Self { manager, clock }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Copy, Eq)]
#[serde(rename_all = "camelCase")]
pub enum BlockType {
    Paragraph,
    Heading1,
    Heading2,
    Heading3,
    BulletList,
    NumberedList,
    Quote,
    Callout,
    Divider,
    Toggle,
    Code,
    Image,
    Table,
    PageLink,
    DatabaseView,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Span {
    pub start: u32,
    pub len: u32,
    pub marks: BTreeMap<String, String>,
}

pub(super) fn valid_mark(key: &str, value: Option<&str>) -> bool {
    let known = matches!(
        key,
        "bold" | "italic" | "strike" | "code" | "highlight" | "link" | "date" | "page"
    );
    let Some(v) = value else { return known };
    match key {
        "bold" | "italic" | "strike" | "code" => v == "1",
        "highlight" => matches!(v, "yellow" | "green" | "blue" | "pink" | "purple"),
        "link" => {
            v.len() <= 4096
                && (v.starts_with("https://") || v.starts_with("http://"))
                && !v.chars().any(char::is_whitespace)
        }
        "date" => v.parse::<Day>().is_ok(),
        "page" => {
            v.len() == 26
                && v.bytes()
                    .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
        }
        _ => false,
    }
}

pub(super) fn read_spans<T: ReadTxn>(text: &yrs::TextRef, txn: &T) -> Vec<Span> {
    let mut start = 0;
    let mut spans = Vec::new();
    for run in text.diff(txn, YChange::identity) {
        let Out::Any(Any::String(s)) = run.insert else {
            continue;
        };
        let len = s.encode_utf16().count() as u32;
        if let Some(attrs) = run.attributes {
            let marks: BTreeMap<_, _> = attrs
                .iter()
                .filter_map(|(k, v)| match v {
                    Any::String(s) if valid_mark(k, Some(s)) => {
                        Some((k.to_string(), s.to_string()))
                    }
                    _ => None,
                })
                .collect();
            if !marks.is_empty() {
                spans.push(Span { start, len, marks });
            }
        }
        start += len;
    }
    spans
}

pub(super) fn check_range(text: &str, start: u32, len: u32) -> Result<(), Error> {
    let end = start
        .checked_add(len)
        .ok_or_else(|| Error::Invalid("plage de texte invalide".into()))?;
    let mut i = 0;
    let mut valid_start = false;
    for c in text.chars() {
        valid_start |= i == start;
        if i >= end {
            break;
        }
        i += c.len_utf16() as u32;
    }
    if i == end && (valid_start || start == end) {
        Ok(())
    } else {
        Err(Error::Invalid("plage de texte invalide".into()))
    }
}

impl Notebook {
    pub(super) fn edit<R>(
        &mut self,
        f: impl FnOnce(&mut TransactionMut, &MapRef, &MapRef) -> Result<R, Error>,
    ) -> Result<R, Error> {
        self.history
            .clock
            .fetch_max(self.env.now_ms() as u64, Ordering::Relaxed);
        self.write_origin(Some(LOCAL), f)
    }

    pub fn format_text(
        &mut self,
        id: &str,
        start: u32,
        len: u32,
        key: &str,
        value: Option<&str>,
    ) -> Result<(), Error> {
        if !valid_mark(key, value) {
            return Err(Error::Invalid("marque de texte invalide".into()));
        }
        self.edit(|txn, entries, _| {
            let m = Self::live_map(entries, txn, id)?;
            let Some(Out::YText(text)) = m.get(txn, "text") else {
                return Err(Error::Invalid("texte absent".into()));
            };
            check_range(&text.get_string(txn), start, len)?;
            if len > 0 {
                text.format(
                    txn,
                    start,
                    len,
                    Attrs::from([(key.into(), value.map(Any::from).unwrap_or(Any::Null))]),
                );
            }
            Ok(())
        })
    }

    pub fn make_task(&mut self, id: &str) -> Result<(), Error> {
        self.edit(|txn, entries, _| {
            let m = Self::live_map(entries, txn, id)?;
            m.insert(txn, "kind", "task");
            Ok(())
        })
    }
    pub fn set_block_type(&mut self, id: &str, kind: BlockType) -> Result<(), Error> {
        self.edit(|txn, entries, meta| {
            let m = Self::live_map(entries, txn, id)?;
            if kind == BlockType::Paragraph {
                m.remove(txn, "block");
            } else {
                if get_num(meta, txn, "schema").unwrap_or(0.) < 2. {
                    crate::schema::stamp(meta, txn, 2);
                }
                let name = serde_json::to_value(kind).expect("enum");
                m.insert(txn, "block", name.as_str().expect("string"));
            }
            Ok(())
        })
    }

    pub fn set_block_option(
        &mut self,
        id: &str,
        key: &str,
        value: Option<&str>,
    ) -> Result<(), Error> {
        let valid = match (key, value) {
            ("icon" | "color" | "image" | "page" | "folded" | "view" | "cover", None) => true,
            ("icon", Some(s)) => !s.is_empty() && s.chars().count() <= 12,
            ("cover", Some(s)) => {
                s.strip_prefix("photo:")
                    .is_some_and(|id| id.len() == 64 && id.bytes().all(|b| b.is_ascii_hexdigit()))
                    || s.strip_prefix("sticker:").is_some_and(|id| {
                        !id.is_empty()
                            && id.len() <= 64
                            && id.bytes().all(|b| {
                                b.is_ascii_alphanumeric() || matches!(b, b'/' | b'-' | b'_')
                            })
                    })
            }
            ("color", v) => valid_mark("highlight", v),
            ("image", Some(s)) => s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()),
            ("page" | "view", v) => valid_mark("page", v),
            ("folded", Some(s)) => s == "1",
            _ => false,
        };
        if !valid {
            return Err(Error::Invalid("option de bloc invalide".into()));
        }
        let now = self.env_now();
        self.edit(|txn, entries, meta| {
            let m = Self::live_map(entries, txn, id)?;
            if super::get_str(&m, txn, key).as_deref() == value {
                return Ok(());
            }
            m.insert(txn, "dbModified", now);
            if let Some(s) = value {
                if super::get_num(meta, txn, "schema").unwrap_or(0.) < 2. {
                    crate::schema::stamp(meta, txn, 2);
                }
                m.insert(txn, key, s);
            } else {
                m.remove(txn, key);
            }
            Ok(())
        })
    }
    pub fn clear_history(&mut self) {
        self.history.manager.clear_all();
    }
    pub fn break_history(&mut self) {
        self.history.manager.reset();
    }
    pub fn history_state(&self) -> [bool; 2] {
        [
            self.history.manager.can_undo(),
            self.history.manager.can_redo(),
        ]
    }
    pub fn undo_edit(&mut self, redo: bool) -> Result<bool, Error> {
        if !self.writable() {
            return Err(Error::NewerSchema(self.schema()));
        }
        // L'UndoManager ouvre sa propre transaction. Transmettre exactement son delta à IndexedDB.
        let buffer = Arc::new(Mutex::new(Vec::new()));
        let updates = buffer.clone();
        self.doc
            .observe_update_v1("carnet-undo-out", move |_, ev| {
                updates.lock().unwrap().push(ev.update.clone())
            })
            .expect("exclusive notebook");
        let changed = if redo {
            self.history.manager.redo_blocking()
        } else {
            self.history.manager.undo_blocking()
        };
        self.doc
            .unobserve_update_v1("carnet-undo-out")
            .expect("exclusive notebook");
        self.outbox.append(&mut buffer.lock().unwrap());
        Ok(changed)
    }
}
