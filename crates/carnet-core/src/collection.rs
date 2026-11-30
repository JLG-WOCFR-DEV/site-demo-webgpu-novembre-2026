//! Collections (roadmap P4a) : des pages libres nommées — livres, films et séries, recettes, idées.
//!
//! Métadonnées dans `meta.collections` (ULID → `Y.Map` : `name`, `createdAt`, `deletedAt`) ; les
//! entrées vivent dans `entries` avec la portée `collection:<ulid>`, comme toutes les autres : une
//! tâche de collection se migre vers un jour (et inversement) sans changer d'identité.
//! Supprimer une collection la met à la corbeille ; ses entrées restent, invisibles avec elle.

use serde::Serialize;
use yrs::{Any, Map, MapPrelim, MapRef, Out};

use crate::id::Ulid;
use crate::notebook::{Error, Notebook, Place, Scope};
use crate::view::Line;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Collection {
    pub id: String,
    pub name: String,
    pub created_at: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cover: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub intention: Option<String>,
    #[serde(skip)]
    rank: String,
    /// Entrées vivantes, et tâches encore ouvertes parmi elles.
    pub count: usize,
    pub open: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionView {
    pub collection: Collection,
    pub lines: Vec<Line>,
    pub departed: Vec<Line>,
}

fn num(m: &MapRef, t: &impl yrs::ReadTxn, k: &str) -> Option<f64> {
    match m.get(t, k) {
        Some(Out::Any(Any::Number(n))) => n.as_f64(),
        _ => None,
    }
}
fn text(m: &MapRef, t: &impl yrs::ReadTxn, k: &str) -> Option<String> {
    match m.get(t, k) {
        Some(Out::Any(Any::String(s))) => Some(s.to_string()),
        _ => None,
    }
}

fn clean(name: &str) -> Result<String, Error> {
    let n = name.trim();
    if n.is_empty() {
        return Err(Error::Invalid("une collection a un nom".into()));
    }
    Ok(n.chars().take(80).collect())
}

impl Notebook {
    fn collections_map(meta: &MapRef, txn: &mut yrs::TransactionMut) -> MapRef {
        match meta.get(txn, "collections") {
            Some(Out::YMap(m)) => m,
            _ => meta.insert(txn, "collections", MapPrelim::default()),
        }
    }

    /// Crée une collection ; rend son identifiant.
    pub fn create_collection(&mut self, name: &str) -> Result<String, Error> {
        let name = clean(name)?;
        let now = self.env_now();
        let id = Ulid::new(now as u64, self.env_random()).to_string();
        let id2 = id.clone();
        self.write(move |txn, _, meta| {
            let cols = Self::collections_map(meta, txn);
            let c = cols.insert(txn, id2.as_str(), MapPrelim::default());
            c.insert(txn, "name", name);
            c.insert(txn, "createdAt", now);
            Ok(())
        })?;
        Ok(id)
    }

    pub fn rename_collection(&mut self, id: &str, name: &str) -> Result<(), Error> {
        let name = clean(name)?;
        self.write(|txn, _, meta| {
            let cols = Self::collections_map(meta, txn);
            let Some(Out::YMap(c)) = cols.get(txn, id) else {
                return Err(Error::NotFound(id.to_string()));
            };
            c.insert(txn, "name", name);
            Ok(())
        })
    }

    /// À la corbeille (règle des 30 jours, comme les entrées) ; `restore_collection` la rend.
    pub fn delete_collection(&mut self, id: &str) -> Result<(), Error> {
        let now = self.env_now();
        self.write(|txn, _, meta| {
            let cols = Self::collections_map(meta, txn);
            let Some(Out::YMap(c)) = cols.get(txn, id) else {
                return Err(Error::NotFound(id.to_string()));
            };
            c.insert(txn, "deletedAt", now);
            Ok(())
        })
    }

    pub fn restore_collection(&mut self, id: &str) -> Result<(), Error> {
        self.write(|txn, _, meta| {
            let cols = Self::collections_map(meta, txn);
            let Some(Out::YMap(c)) = cols.get(txn, id) else {
                return Err(Error::NotFound(id.to_string()));
            };
            c.remove(txn, "deletedAt");
            Ok(())
        })
    }

    pub(crate) fn archived_collections(&self) -> std::collections::HashSet<String> {
        let t = self.read_txn();
        let Some(Out::YMap(cols)) = self.meta_ref().get(&t, "collections") else {
            return Default::default();
        };
        cols.iter(&t)
            .filter_map(|(id, v)| match v {
                Out::YMap(c) if num(&c, &t, "deletedAt").is_some() => Some(id.to_string()),
                _ => None,
            })
            .collect()
    }

    /// Parents avant enfants. Une ancienne collection est à la racine dans son ordre de création.
    pub fn collections(&self) -> Vec<Collection> {
        use crate::notebook::tree::{cut_cycles, Position};
        use std::collections::HashMap;
        self.refresh();
        let idx = self.index.borrow();
        let t = self.read_txn();
        let Some(Out::YMap(cols)) = self.meta_ref().get(&t, "collections") else {
            return Vec::new();
        };
        let mut rows: Vec<_> = cols
            .iter(&t)
            .filter_map(|(id, v)| {
                let Out::YMap(c) = v else { return None };
                if num(&c, &t, "deletedAt").is_some() {
                    return None;
                }
                let pos = text(&c, &t, "position")
                    .and_then(|p| serde_json::from_str::<Position>(&p).ok());
                let created_at = num(&c, &t, "createdAt").unwrap_or_default();
                let (count, open) = idx.counts.get(id).copied().unwrap_or_default();
                Some(Collection {
                    id: id.to_owned(),
                    name: text(&c, &t, "name").unwrap_or_default(),
                    created_at,
                    count,
                    open,
                    icon: text(&c, &t, "icon"),
                    intention: text(&c, &t, "intention"),
                    cover: text(&c, &t, "cover").and_then(|s| s.parse().ok()),
                    parent: pos.as_ref().and_then(|p| p.parent.clone()),
                    rank: pos.map(|p| p.rank).unwrap_or_else(|| {
                        format!(
                            "{:016x}{}8",
                            created_at as u64,
                            id.as_bytes()
                                .iter()
                                .map(|b| format!("{b:02x}"))
                                .collect::<String>()
                        )
                    }),
                })
            })
            .collect();
        rows.sort_by(|a, b| a.rank.cmp(&b.rank).then_with(|| a.id.cmp(&b.id)));
        let ids: HashMap<_, _> = rows
            .iter()
            .enumerate()
            .map(|(i, p)| (p.id.as_str(), i))
            .collect();
        let mut parents: Vec<_> = rows
            .iter()
            .map(|p| {
                p.parent
                    .as_ref()
                    .and_then(|id| ids.get(id.as_str()).copied())
            })
            .collect();
        cut_cycles(&mut parents, |i| rows[i].id.as_str());
        let mut children: HashMap<Option<usize>, Vec<usize>> = HashMap::new();
        for (i, parent) in parents.iter().enumerate().rev() {
            children.entry(*parent).or_default().push(i);
        }
        let mut pending = children.remove(&None).unwrap_or_default();
        let mut out = Vec::with_capacity(rows.len());
        while let Some(i) = pending.pop() {
            let mut p = rows[i].clone();
            p.parent = parents[i].map(|j| rows[j].id.clone());
            out.push(p);
            if let Some(kids) = children.remove(&Some(i)) {
                pending.extend(kids);
            }
        }
        out
    }

    fn page_field(&mut self, id: &str, key: &str, value: Option<&str>) -> Result<(), Error> {
        self.write(|txn, _, meta| {
            let cols = Self::collections_map(meta, txn);
            let Some(Out::YMap(c)) = cols.get(txn, id) else {
                return Err(Error::NotFound(id.into()));
            };
            if num(&c, txn, "deletedAt").is_some() {
                return Err(Error::Deleted(id.into()));
            }
            if let Some(value) = value {
                c.insert(txn, key, value);
            } else {
                c.remove(txn, key);
            }
            Ok(())
        })
    }
    pub fn set_page_detail(&mut self, id: &str, key: &str, value: &str) -> Result<(), Error> {
        let value = value.trim();
        let valid = match key {
            "icon" => value.chars().count() <= 12,
            "intention" => value.chars().count() <= 500,
            "cover" => value.is_empty() || value.parse::<u8>().is_ok_and(|n| (1..=12).contains(&n)),
            _ => false,
        };
        if !valid {
            return Err(Error::Invalid("détail de page invalide".into()));
        }
        self.page_field(id, key, (!value.is_empty()).then_some(value))
    }

    pub fn move_page(
        &mut self,
        id: &str,
        parent: Option<&str>,
        before: Option<&str>,
    ) -> Result<(), Error> {
        use crate::notebook::tree::{between, Position};
        let rows = self.collections();
        let invalid = || Error::Invalid("destination de page invalide".into());
        let mut at = parent;
        while let Some(p) = at {
            if p == id {
                return Err(invalid());
            }
            at = rows
                .iter()
                .find(|r| r.id == p)
                .ok_or_else(invalid)?
                .parent
                .as_deref();
        }
        let siblings: Vec<_> = rows
            .iter()
            .filter(|p| p.id != id && p.parent.as_deref() == parent)
            .collect();
        let i = match before {
            None => siblings.len(),
            Some(b) => siblings
                .iter()
                .position(|p| p.id == b)
                .ok_or_else(invalid)?,
        };
        let left = i
            .checked_sub(1)
            .map(|j| siblings[j].rank.as_str())
            .unwrap_or("");
        let rank = between(left, siblings.get(i).map(|p| p.rank.as_str()), id);
        let pos = Position {
            parent: parent.map(str::to_owned),
            rank,
        };
        self.page_field(id, "position", Some(&serde_json::to_string(&pos).unwrap()))
    }

    /// Une collection et ses lignes : tâches ouvertes d'abord, puis par création.
    pub fn collection_view(&self, id: &str) -> Option<CollectionView> {
        let collection = self.collections().into_iter().find(|c| c.id == id)?;
        let here = Place {
            scope: Scope::Collection(id.to_string()),
            day: None,
        };
        let live: Vec<_> = self
            .raw_entries()
            .into_iter()
            .filter(|e| e.deleted_at.is_none())
            .collect();
        let mut mine: Vec<_> = live
            .iter()
            .filter(|e| e.place.scope == here.scope)
            .cloned()
            .collect();
        mine.sort_by(|a, b| {
            let done =
                |e: &crate::Entry| e.kind == crate::Kind::Task && e.state != crate::State::Open;
            done(a)
                .cmp(&done(b))
                .then_with(|| a.created_at.total_cmp(&b.created_at))
                .then_with(|| a.id.cmp(&b.id))
        });
        crate::notebook::tree::arrange(&mut mine);
        Some(CollectionView {
            collection,
            lines: mine
                .into_iter()
                .map(|entry| Line {
                    entry,
                    departed_to: None,
                    scheduled: false,
                })
                .collect(),
            departed: crate::view::departed_from(&live, &here),
        })
    }
}
