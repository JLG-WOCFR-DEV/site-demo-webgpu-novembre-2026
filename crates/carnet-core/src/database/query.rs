use super::{invalid, DbField, DbRow, DbSpec, FieldKind};
use crate::{Entry, Error, Scope};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Filter {
    All {
        all: Vec<Filter>,
    },
    Any {
        any: Vec<Filter>,
    },
    Test {
        field: String,
        op: String,
        #[serde(default)]
        value: Value,
    },
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Sort {
    pub field: String,
    #[serde(default)]
    pub desc: bool,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DbQuery {
    pub filter: Option<Filter>,
    pub sorts: Vec<Sort>,
    pub group: String,
    pub aggregate: String,
}
impl DbQuery {
    pub(super) fn retain_fields(&mut self, known: &impl Fn(&str) -> bool) {
        fn keep(filter: &mut Filter, known: &impl Fn(&str) -> bool) -> bool {
            match filter {
                Filter::Test { field, .. } => known(field),
                Filter::All { all: children } | Filter::Any { any: children } => {
                    let was_empty = children.is_empty();
                    children.retain_mut(|f| keep(f, known));
                    was_empty || !children.is_empty()
                }
            }
        }
        if self.filter.as_mut().is_some_and(|f| !keep(f, known)) {
            self.filter = None;
        }
        self.sorts.retain(|s| known(&s.field));
        if !known(&self.group) {
            self.group.clear();
        }
        if !known(&self.aggregate) {
            self.aggregate.clear();
        }
    }
    pub(super) fn validate(&self, spec: &DbSpec) -> Result<(), Error> {
        let known = |k: &str| k == "title" || spec.fields.iter().any(|f| f.id == k);
        fn check(f: &Filter, known: &impl Fn(&str) -> bool, depth: usize) -> bool {
            if depth > 12 {
                return false;
            }
            match f {
                Filter::All { all: a } | Filter::Any { any: a } => {
                    a.len() <= 64 && a.iter().all(|f| check(f, known, depth + 1))
                }
                Filter::Test { field, op, .. } => {
                    known(field)
                        && matches!(
                            op.as_str(),
                            "eq" | "ne" | "contains" | "gt" | "lt" | "empty" | "gte" | "lte"
                        )
                }
            }
        }
        if self.sorts.len() > 12
            || !self.sorts.iter().all(|s| known(&s.field))
            || (!self.group.is_empty() && !known(&self.group))
            || (!self.aggregate.is_empty() && !known(&self.aggregate))
            || !self.filter.as_ref().is_none_or(|f| check(f, &known, 0))
        {
            return Err(invalid());
        }
        Ok(())
    }
}
#[derive(Clone, Default, Serialize)]
pub struct Group {
    pub key: String,
    pub count: usize,
    pub sum: f64,
    pub checked: usize,
}
#[derive(Serialize)]
pub struct DbResult {
    pub total: usize,
    pub rows: Vec<DbRow>,
    pub groups: Vec<Group>,
}
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
enum Key {
    Empty,
    Bool(bool),
    Number(u64),
    Text(String),
}
impl Key {
    fn new(v: &Value) -> Self {
        match v {
            Value::Bool(b) => Self::Bool(*b),
            Value::Number(n) => {
                let n = n.as_f64().unwrap_or(0.);
                let b = if n == 0. { 0 } else { n.to_bits() };
                Self::Number(if b >> 63 == 1 { !b } else { b ^ (1 << 63) })
            }
            Value::String(s) => Self::Text(s.clone()),
            Value::Object(_) => Self::new(&v["start"]),
            Value::Array(_) => Self::Text(v.to_string()),
            Value::Null => Self::Empty,
        }
    }
}
fn derived(f: &DbField, row: &DbRow) -> Value {
    match f.kind {
        FieldKind::Created => row.values.get("$created").cloned().unwrap_or_default(),
        FieldKind::Modified => row.values.get("$modified").cloned().unwrap_or_default(),
        FieldKind::Formula => {
            let vals = f
                .sources
                .iter()
                .map(|k| row.values.get(k).unwrap_or(&Value::Null));
            match f.operation.as_str() {
                "sum" => json!(vals.filter_map(Value::as_f64).sum::<f64>()),
                "count" => json!(vals.filter(|v| !v.is_null()).count()),
                "percent" => json!(
                    100. * vals.filter(|v| v.as_bool() == Some(true)).count() as f64
                        / f.sources.len().max(1) as f64
                ),
                _ => Value::Null,
            }
        }
        _ => Value::Null,
    }
}
fn value<'a>(row: &'a DbRow, k: &str) -> &'a Value {
    row.values.get(k).unwrap_or(&Value::Null)
}
fn matches(row: &DbRow, f: &Filter) -> bool {
    match f {
        Filter::All { all } => all.iter().all(|x| matches(row, x)),
        Filter::Any { any } => any.iter().any(|x| matches(row, x)),
        Filter::Test {
            field,
            op,
            value: rhs,
        } => {
            let lhs = value(row, field);
            match op.as_str() {
                "eq" => Key::new(lhs) == Key::new(rhs),
                "ne" => Key::new(lhs) != Key::new(rhs),
                "empty" => {
                    lhs.is_null()
                        || lhs.as_str() == Some("")
                        || lhs.as_array().is_some_and(Vec::is_empty)
                }
                "contains" => lhs.as_array().map(|a| a.contains(rhs)).unwrap_or_else(|| {
                    lhs.as_str()
                        .zip(rhs.as_str())
                        .is_some_and(|(a, b)| a.to_lowercase().contains(&b.to_lowercase()))
                }),
                "gt" => Key::new(lhs) > Key::new(rhs),
                "lt" => !lhs.is_null() && Key::new(lhs) < Key::new(rhs),
                "gte" => Key::new(lhs) >= Key::new(rhs),
                "lte" => !lhs.is_null() && Key::new(lhs) <= Key::new(rhs),
                _ => false,
            }
        }
    }
}
fn grouped(row: &DbRow, group: &str) -> String {
    match value(row, group) {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        v if v.is_object() => v["start"].as_str().unwrap_or("").into(),
        v => v.to_string(),
    }
}
// L’ordre d’une vue est indépendant de son filtre. Les colonnes ordonnées donnent
// un rang entier à chaque valeur : aucun texte à allouer/comparer pendant le tri.
struct OrderPlan {
    signature: String,
    ids: Vec<String>,
    ranks: HashMap<String, usize>,
}
#[derive(Default)]
pub(crate) struct Base {
    rows: HashMap<String, DbRow>,
    columns: HashMap<String, BTreeMap<Key, BTreeSet<String>>>,
    cached: Option<(String, Vec<usize>, Vec<Group>)>,
    ordering: Option<OrderPlan>,
    computed: String,
}
impl Base {
    fn remove(&mut self, id: &str) {
        let Some(old) = self.rows.remove(id) else {
            return;
        };
        for (field, v) in &old.values {
            if let Some(col) = self.columns.get_mut(field) {
                let key = Key::new(v);
                if let Some(set) = col.get_mut(&key) {
                    set.remove(id);
                    if set.is_empty() {
                        col.remove(&key);
                    }
                }
            }
        }
        self.cached = None;
        self.ordering = None;
    }
    pub(super) fn insert(&mut self, mut row: DbRow) {
        row.values.insert("title".into(), json!(row.title));
        for (k, v) in &row.values {
            self.columns
                .entry(k.clone())
                .or_default()
                .entry(Key::new(v))
                .or_default()
                .insert(row.id.clone());
        }
        self.rows.insert(row.id.clone(), row);
        self.cached = None;
        self.ordering = None;
    }
    fn candidate<'a>(&'a self, f: &Filter) -> Option<&'a BTreeSet<String>> {
        match f {
            Filter::All { all } => all
                .iter()
                .filter_map(|f| self.candidate(f))
                .min_by_key(|s| s.len()),
            Filter::Test { field, op, value } if op == "eq" && !value.is_null() => {
                self.columns.get(field)?.get(&Key::new(value))
            }
            _ => None,
        }
    }
    // Les formules dépendent du schéma. Après sa modification, reconstruire uniquement les
    // colonnes calculées ; une édition ordinaire ne recalcule que la ligne touchée.
    fn calculate(&mut self, fields: &[&DbField]) {
        let signature = serde_json::to_string(fields).unwrap();
        if self.computed == signature {
            return;
        }
        let ids: Vec<_> = self.rows.keys().cloned().collect();
        for id in ids {
            let mut row = self.rows[&id].clone();
            self.remove(&id);
            for f in fields {
                row.values.insert(f.id.clone(), derived(f, &row));
            }
            self.insert(row);
        }
        self.computed = signature;
    }
    pub(super) fn query(
        &mut self,
        spec: &DbSpec,
        q: &DbQuery,
        offset: usize,
        limit: usize,
    ) -> DbResult {
        let fields: Vec<_> = spec
            .fields
            .iter()
            .filter(|f| {
                matches!(
                    f.kind,
                    FieldKind::Formula | FieldKind::Created | FieldKind::Modified
                )
            })
            .collect();
        if !fields.is_empty() {
            self.calculate(&fields);
        }
        let sig = serde_json::to_string(q).unwrap();
        if self.cached.as_ref().is_none_or(|c| c.0 != sig) {
            let signature = serde_json::to_string(&(&q.group, &q.sorts)).unwrap();
            if self
                .ordering
                .as_ref()
                .is_none_or(|o| o.signature != signature)
            {
                let sort_fields: Vec<_> = std::iter::once((&q.group, false))
                    .filter(|(k, _)| !k.is_empty())
                    .chain(q.sorts.iter().map(|s| (&s.field, s.desc)))
                    .collect();
                let mut ids: Vec<_> = self.rows.keys().cloned().collect();
                // L'identifiant ordonne les égalités, même entre appareils.
                ids.sort_unstable();
                let positions: HashMap<_, _> = ids
                    .iter()
                    .enumerate()
                    .map(|(i, id)| (id.as_str(), i))
                    .collect();
                let mut order: Vec<usize> = (0..ids.len()).collect();
                for (field, desc) in sort_fields.into_iter().rev() {
                    let mut ranks = vec![0usize; ids.len()];
                    if let Some(col) = self.columns.get(field) {
                        for (rank, (_, items)) in col.iter().enumerate() {
                            for id in items {
                                ranks[positions[id.as_str()]] = rank + 1;
                            }
                        }
                    }
                    order.sort_by_key(|i| {
                        if desc {
                            usize::MAX - ranks[*i]
                        } else {
                            ranks[*i]
                        }
                    });
                }
                let keys: Vec<_> = order
                    .into_iter()
                    .map(|i| std::mem::take(&mut ids[i]))
                    .collect();
                let ranks = keys
                    .iter()
                    .enumerate()
                    .map(|(i, id)| (id.clone(), i))
                    .collect();
                self.ordering = Some(OrderPlan {
                    signature,
                    ids: keys,
                    ranks,
                });
            }
            let order = self.ordering.as_ref().unwrap();
            let candidates = q.filter.as_ref().and_then(|f| self.candidate(f));
            let keep = |id: &String| q.filter.as_ref().is_none_or(|f| matches(&self.rows[id], f));
            let selected: Vec<usize> = if let Some(set) = candidates {
                let mut ranks: Vec<_> = set
                    .iter()
                    .filter(|id| keep(id))
                    .map(|id| order.ranks[id])
                    .collect();
                ranks.sort_unstable();
                ranks
            } else {
                order
                    .ids
                    .iter()
                    .enumerate()
                    .filter(|(_, id)| keep(id))
                    .map(|(i, _)| i)
                    .collect()
            };
            let mut groups = BTreeMap::<String, Group>::new();
            for i in &selected {
                let row = &self.rows[&order.ids[*i]];
                let key = grouped(row, &q.group);
                let g = groups.entry(key.clone()).or_insert_with(|| Group {
                    key,
                    ..Default::default()
                });
                g.count += 1;
                let v = value(row, &q.aggregate);
                g.sum += v.as_f64().unwrap_or(0.);
                g.checked += usize::from(v.as_bool() == Some(true));
            }
            self.cached = Some((sig, selected, groups.into_values().collect()));
        }
        let (_, ids, groups) = self.cached.as_ref().unwrap();
        DbResult {
            total: ids.len(),
            rows: ids
                .iter()
                .skip(offset)
                .take(limit.min(10000))
                .map(|i| self.rows[&self.ordering.as_ref().unwrap().ids[*i]].clone())
                .collect(),
            groups: groups.clone(),
        }
    }
}
#[derive(Default)]
pub(crate) struct DatabaseIndex {
    pub(super) bases: HashMap<String, Base>,
}
impl DatabaseIndex {
    pub(crate) fn replace(&mut self, old: Option<&Entry>, new: Option<(&Entry, DbRow)>) {
        if let Some(e) = old {
            if let Scope::Collection(id) = &e.place.scope {
                if let Some(base) = self.bases.get_mut(id) {
                    base.remove(&e.id);
                }
            }
        }
        if let Some((e, mut row)) = new {
            if let Scope::Collection(id) = &e.place.scope {
                let base = self.bases.entry(id.clone()).or_default();
                if !base.computed.is_empty() {
                    let fields: Vec<DbField> =
                        serde_json::from_str(&base.computed).unwrap_or_default();
                    for f in fields {
                        row.values.insert(f.id.clone(), derived(&f, &row));
                    }
                }
                base.insert(row);
            }
        }
    }
}
