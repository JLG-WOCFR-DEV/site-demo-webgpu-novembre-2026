//! Une collection garde ses entrées. Chaque propriété occupe sa propre clé dans leur Y.Map,
//! même lors de la première modification simultanée d'une ancienne ligne sur deux appareils.
mod query;
use crate::{Day, Entry, Error, Month, Notebook, Scope};
pub(crate) use query::DatabaseIndex;
pub use query::{DbQuery, DbResult, Filter, Sort};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use yrs::{Any, Map, MapRef, Out, ReadTxn};

pub const TRACKERS: &str = "00000000000000000000000001";
pub const MOODS: &str = "00000000000000000000000002";
const DEFAULT_VIEW: &str = "00000000000000000000000003";
fn invalid() -> Error {
    Error::Invalid("configuration de base invalide".into())
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FieldKind {
    Text,
    Number,
    Checkbox,
    Date,
    Choice,
    MultiChoice,
    Person,
    Page,
    Relation,
    Formula,
    Created,
    Modified,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbField {
    pub id: String,
    pub name: String,
    pub kind: FieldKind,
    #[serde(default)]
    pub choices: Vec<String>,
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub operation: String,
    #[serde(default)]
    pub sources: Vec<String>,
}
fn field(id: &str, name: &str, kind: FieldKind) -> DbField {
    DbField {
        id: id.into(),
        name: name.into(),
        kind,
        choices: vec![],
        target: String::new(),
        operation: String::new(),
        sources: vec![],
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbView {
    pub id: String,
    pub name: String,
    pub layout: String,
    #[serde(default)]
    pub query: DbQuery,
    #[serde(default)]
    pub visible: Vec<String>,
    #[serde(default)]
    pub widths: BTreeMap<String, u32>,
    #[serde(default)]
    pub date: String,
}
#[derive(Serialize)]
pub struct DbSpec {
    pub fields: Vec<DbField>,
    pub views: Vec<DbView>,
}
#[derive(Clone, Debug, Serialize)]
pub struct DbRow {
    pub id: String,
    pub title: String,
    pub values: BTreeMap<String, Value>,
}
fn default_view() -> DbView {
    DbView {
        id: DEFAULT_VIEW.into(),
        name: "Tableau".into(),
        layout: "table".into(),
        query: Default::default(),
        visible: vec![],
        widths: Default::default(),
        date: String::new(),
    }
}
fn system(id: &str) -> bool {
    matches!(id, TRACKERS | MOODS)
}
fn collection(meta: &MapRef, t: &impl ReadTxn, id: &str) -> Option<MapRef> {
    let Out::YMap(all) = meta.get(t, "collections")? else {
        return None;
    };
    let Out::YMap(m) = all.get(t, id)? else {
        return None;
    };
    (!m.contains_key(t, "deletedAt")).then_some(m)
}
fn definitions<T: serde::de::DeserializeOwned>(
    m: &MapRef,
    t: &impl ReadTxn,
    prefix: &str,
) -> Vec<T> {
    let mut pairs: Vec<_> = m.iter(t).filter(|(k, _)| k.starts_with(prefix)).collect();
    pairs.sort_by(|a, b| a.0.cmp(b.0));
    pairs
        .into_iter()
        .filter_map(|(_, v)| match v {
            Out::Any(Any::String(s)) => serde_json::from_str(&s).ok(),
            _ => None,
        })
        .collect()
}
fn storage(meta: &MapRef, t: &impl ReadTxn, id: &str) -> Result<(MapRef, String), Error> {
    if system(id) {
        Ok((meta.clone(), format!("db:{id}:")))
    } else {
        Ok((collection(meta, t, id).ok_or_else(invalid)?, "db:".into()))
    }
}
fn uid(s: &str) -> bool {
    s.len() == 26
        && s.bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
}
fn stamp(meta: &MapRef, t: &mut yrs::TransactionMut) {
    crate::schema::stamp(meta, t, 3);
}
impl Notebook {
    pub fn migrate_databases(&mut self) -> Result<(), Error> {
        if self.schema() >= 3 {
            return Ok(());
        }
        // Les deux bases système réutilisent leurs colonnes Y.Map historiques, déjà indexées par jour.
        // Un ancien checkpoint ou une mise à jour tardive n'a donc pas besoin d'être recopié.
        self.write(|t, _, meta| {
            for id in [TRACKERS, MOODS] {
                let key = format!("db:{id}:view:{DEFAULT_VIEW}");
                if !meta.contains_key(t, &key) {
                    meta.insert(t, key, serde_json::to_string(&default_view()).unwrap());
                }
            }
            stamp(meta, t);
            Ok(())
        })
    }
    pub fn enable_database(&mut self, id: &str) -> Result<(), Error> {
        self.write(|t, _, meta| {
            let (m, p) = storage(meta, t, id)?;
            m.insert(t, format!("{p}enabled"), true);
            stamp(meta, t);
            Ok(())
        })
    }
    pub fn db_spec(&self, id: &str) -> Option<DbSpec> {
        let t = self.read_txn();
        let (m, p) = storage(self.meta_ref(), &t, id).ok()?;
        if !system(id) && !m.contains_key(&t, &format!("{p}enabled")) {
            return None;
        }
        let mut fields: Vec<DbField> = definitions(&m, &t, &format!("{p}field:"));
        if system(id) {
            fields.insert(0, field("day", "Date", FieldKind::Date));
            if id == MOODS {
                fields.push(field("mood", "Humeur", FieldKind::Number))
            } else {
                fields.extend(
                    self.tracker_columns()
                        .into_iter()
                        .map(|(id, name)| field(&id, &name, FieldKind::Checkbox)),
                )
            }
        }
        let mut views: Vec<DbView> = definitions(&m, &t, &format!("{p}view:"));
        if !views.iter().any(|v| v.id == DEFAULT_VIEW) {
            views.insert(0, default_view())
        }
        // Un suivi peut être mis à la corbeille sur une autre réplique. Sa vue reste
        // ouvrable. Restaurer le suivi réactive ses critères enregistrés dans le CRDT.
        if id == TRACKERS {
            let known = |key: &str| key == "title" || fields.iter().any(|f| f.id == key);
            for view in &mut views {
                view.query.retain_fields(&known);
                view.widths.retain(|key, _| known(key));
                view.visible.retain(|key| known(key));
            }
        }
        Some(DbSpec { fields, views })
    }
    pub fn db_field(&mut self, base: &str, mut f: DbField) -> Result<(), Error> {
        let spec = self.db_spec(base).ok_or_else(invalid)?;
        if system(base)
            || !uid(&f.id)
            || f.name.trim().is_empty()
            || f.name.len() > 256
            || f.choices.len() > 200
            || f.choices
                .iter()
                .any(|c| c.trim().is_empty() || c.len() > 256)
        {
            return Err(invalid());
        }
        f.name = f.name.trim().into();
        if spec.fields.iter().any(|p| p.id == f.id && p.kind != f.kind) {
            return Err(invalid());
        }
        if f.kind == FieldKind::Relation && self.db_spec(&f.target).is_none() {
            return Err(invalid());
        }
        if f.kind == FieldKind::Formula
            && (!matches!(f.operation.as_str(), "sum" | "count" | "percent")
                || f.sources.is_empty()
                || !f.sources.iter().all(|s| {
                    spec.fields.iter().any(|p| {
                        &p.id == s
                            && match f.operation.as_str() {
                                "sum" => p.kind == FieldKind::Number,
                                "percent" => p.kind == FieldKind::Checkbox,
                                _ => p.kind != FieldKind::Formula,
                            }
                    })
                }))
        {
            return Err(invalid());
        }
        self.write(|t, _, meta| {
            let (m, p) = storage(meta, t, base)?;
            m.insert(
                t,
                format!("{p}field:{}", f.id),
                serde_json::to_string(&f).unwrap(),
            );
            stamp(meta, t);
            Ok(())
        })
    }
    pub fn db_view(&mut self, base: &str, v: DbView) -> Result<(), Error> {
        let spec = self.db_spec(base).ok_or_else(invalid)?;
        let known = |id: &str| id == "title" || spec.fields.iter().any(|f| f.id == id);
        if !uid(&v.id)
            || !v.visible.iter().all(|id| known(id))
            || !v.widths.keys().all(|id| known(id))
            || (!v.date.is_empty()
                && !spec
                    .fields
                    .iter()
                    .any(|f| f.id == v.date && f.kind == FieldKind::Date))
            || v.name.trim().is_empty()
            || v.name.len() > 256
            || !matches!(
                v.layout.as_str(),
                "table" | "board" | "month" | "week" | "gallery" | "list" | "timeline"
            )
            || v.widths.values().any(|w| !(64..=800).contains(w))
        {
            return Err(invalid());
        }
        v.query.validate(&spec)?;
        self.write(|t, _, meta| {
            let (m, p) = storage(meta, t, base)?;
            m.insert(
                t,
                format!("{p}view:{}", v.id),
                serde_json::to_string(&v).unwrap(),
            );
            stamp(meta, t);
            Ok(())
        })
    }
    pub fn db_cell(&mut self, base: &str, row: &str, key: &str, v: Value) -> Result<(), Error> {
        let spec = self.db_spec(base).ok_or_else(invalid)?;
        let f = spec
            .fields
            .iter()
            .find(|f| f.id == key)
            .ok_or_else(invalid)?;
        if system(base) {
            let day = row.parse::<Day>().map_err(|_| invalid())?;
            return if base == MOODS && key == "mood" {
                let n = if v.is_null() {
                    0
                } else {
                    v.as_u64().filter(|v| *v <= 5).ok_or_else(invalid)? as u8
                };
                self.set_mood(day, n).map(|_| ())
            } else if base == TRACKERS && key != "day" {
                self.set_tracker_day(key, day, v.as_bool().ok_or_else(invalid)?)
            } else {
                Err(invalid())
            };
        }
        if matches!(
            f.kind,
            FieldKind::Formula | FieldKind::Created | FieldKind::Modified | FieldKind::Person
        ) {
            return Err(invalid());
        }
        if !v.is_null() {
            let ok = match f.kind {
                FieldKind::Text => v.is_string(),
                FieldKind::Checkbox => v.is_boolean(),
                FieldKind::Number => v.is_number(),
                FieldKind::Choice => v.as_str().is_some_and(|s| f.choices.iter().any(|x| x == s)),
                FieldKind::MultiChoice => v.as_array().is_some_and(|a| {
                    a.iter()
                        .all(|x| x.as_str().is_some_and(|s| f.choices.iter().any(|x| x == s)))
                }),
                FieldKind::Date => valid_date(&v),
                FieldKind::Page => v.as_str().is_some_and(|id| {
                    system(id) || collection(self.meta_ref(), &self.read_txn(), id).is_some()
                }),
                FieldKind::Relation => v.as_str().is_some_and(|id| {
                    if system(&f.target) {
                        id.parse::<Day>().is_ok()
                    } else {
                        self.get(id).is_some_and(|e| {
                            e.deleted_at.is_none()
                                && e.place.scope == Scope::Collection(f.target.clone())
                        })
                    }
                }),
                _ => false,
            };
            if !ok {
                return Err(invalid());
            }
        }
        let now = self.env_now();
        self.write(|t, entries, _| {
            let m = Self::live_map(entries, t, row)?;
            if m.get(t, "scope").map(|s| s.to_string(t)).as_deref()
                != Some(&format!("collection:{base}"))
            {
                return Err(invalid());
            }
            let k = format!("cell:{key}");
            if v.is_null() {
                m.remove(t, &k);
            } else {
                m.insert(t, k, v.to_string());
            }
            m.insert(t, "dbModified", now);
            Ok(())
        })
    }
    pub fn db_rename_row(&mut self, base: &str, row: &str, title: &str) -> Result<(), Error> {
        if title.trim().is_empty()
            || !self.get(row).is_some_and(|e| {
                e.place.scope == Scope::Collection(base.into()) && e.deleted_at.is_none()
            })
        {
            return Err(invalid());
        }
        self.set_text(row, title)
    }
    pub fn db_query(
        &self,
        base: &str,
        q: &DbQuery,
        month: Month,
        offset: usize,
        limit: usize,
    ) -> Result<DbResult, Error> {
        let spec = self.db_spec(base).ok_or_else(invalid)?;
        q.validate(&spec)?;
        if system(base) {
            let mut index = query::Base::default();
            let trackers = if base == TRACKERS {
                self.trackers(month)
            } else {
                vec![]
            };
            let moods: BTreeMap<_, _> = if base == MOODS {
                self.moods(
                    month.first(),
                    Day {
                        y: month.y,
                        m: month.m,
                        d: month.days(),
                    },
                )
                .into_iter()
                .collect()
            } else {
                BTreeMap::new()
            };
            for d in 1..=month.days() {
                let day = Day {
                    y: month.y,
                    m: month.m,
                    d,
                };
                let id = day.to_string();
                let mut values = BTreeMap::from([("day".into(), json!({"start":id}))]);
                if let Some(n) = moods.get(&day) {
                    values.insert("mood".into(), json!(n));
                }
                for tr in &trackers {
                    values.insert(tr.id.clone(), json!(tr.days[d as usize - 1]));
                }
                index.insert(DbRow {
                    id: id.clone(),
                    title: id,
                    values,
                });
            }
            return Ok(index.query(&spec, q, offset, limit));
        }
        self.refresh();
        let mut index = self.databases.borrow_mut();
        Ok(index
            .bases
            .entry(base.into())
            .or_default()
            .query(&spec, q, offset, limit))
    }
}
fn valid_date(v: &Value) -> bool {
    fn valid(s: &str) -> bool {
        let Some((day, time)) = s.split_once('T') else {
            return s.parse::<Day>().is_ok();
        };
        day.parse::<Day>().is_ok() && time.len() == 5 && crate::date::parse_time(time).is_some()
    }
    let Some(start) = v.get("start").and_then(Value::as_str) else {
        return false;
    };
    valid(start)
        && v.get("end")
            .is_none_or(|end| end.as_str().is_some_and(|s| valid(s) && s >= start))
}
pub(crate) fn read_row(e: &Entry, m: &MapRef, t: &impl ReadTxn) -> DbRow {
    let mut values: BTreeMap<_, _> = m
        .iter(t)
        .filter_map(|(k, v)| {
            let key = k.strip_prefix("cell:")?;
            let Out::Any(Any::String(s)) = v else {
                return None;
            };
            Some((key.into(), serde_json::from_str(&s).ok()?))
        })
        .collect();
    values.insert("$created".into(), json!(e.created_at));
    let modified = match m.get(t, "dbModified") {
        Some(Out::Any(Any::Number(v))) => v.as_f64().unwrap_or(e.created_at),
        _ => e.created_at,
    };
    values.insert("$modified".into(), json!(modified));
    if let Some(image) = e.options.get("image") {
        values.insert("$image".into(), json!(image));
    }
    if let Some(icon) = e.options.get("icon") {
        values.insert("$icon".into(), json!(icon));
    }
    if let Some(cover) = e.options.get("cover") {
        if let Some(image) = cover.strip_prefix("photo:") {
            values.insert("$image".into(), json!(image));
        }
        if let Some(icon) = cover.strip_prefix("sticker:") {
            values.remove("$image");
            values.insert("$icon".into(), json!(icon));
        }
    }
    DbRow {
        id: e.id.clone(),
        title: e.text.clone(),
        values,
    }
}
