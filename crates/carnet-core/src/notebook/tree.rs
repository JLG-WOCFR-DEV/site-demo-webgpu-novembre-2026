//! La position et le parent forment un registre atomique. Les liens sont résolus à la lecture,
//! y compris lorsqu'une suppression ou deux déplacements arrivent dans un ordre différent.
use super::*;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Position {
    pub parent: Option<String>,
    pub rank: String,
}

fn default_rank(e: &Entry) -> String {
    let group = match e.place.scope {
        Scope::Collection(_) => u8::from(e.kind == Kind::Task && e.state != State::Open),
        _ => 0,
    };
    let time = match e.place.scope {
        Scope::Day | Scope::Month(_) => e
            .time
            .as_deref()
            .and_then(|t| t.replace(':', "").parse::<u16>().ok())
            .unwrap_or(0xffff),
        _ => 0,
    };
    format!(
        "{group:x}{time:04x}{:016x}{}8",
        e.created_at as u64,
        hex_id(&e.id)
    )
}

fn hex_id(id: &str) -> String {
    id.as_bytes().iter().map(|b| format!("{b:02x}")).collect()
}

fn rank(e: &Entry) -> String {
    e.position
        .as_ref()
        .map(|p| p.rank.clone())
        .unwrap_or_else(|| default_rank(e))
}

// Entre deux clés hexadécimales qui ne finissent jamais par zéro. Le suffixe identifie le bloc
// même si deux appareils choisissent simultanément le même intervalle.
pub(crate) fn between(left: &str, right: Option<&str>, id: &str) -> String {
    let mut result = String::new();
    let mut upper = right;
    for i in 0.. {
        let digit = |s: &str| s.as_bytes().get(i).and_then(|&c| (c as char).to_digit(16));
        let l = digit(left).unwrap_or(0);
        let r = upper.and_then(digit).unwrap_or(15);
        if r > l + 1 {
            result.push(char::from_digit((l + r) / 2, 16).unwrap());
            break;
        }
        result.push(char::from_digit(l, 16).unwrap());
        if l < r {
            upper = None;
        }
    }
    result + &hex_id(id) + "8"
}

pub(crate) fn cut_cycles<'a>(parents: &mut [Option<usize>], id: impl Fn(usize) -> &'a str) {
    let mut visited = vec![false; parents.len()];
    for start in 0..parents.len() {
        let mut path = Vec::new();
        let mut in_path = HashMap::new();
        let mut at = Some(start);
        while let Some(i) = at {
            if visited[i] {
                break;
            }
            if let Some(&begin) = in_path.get(&i) {
                let root = *path[begin..]
                    .iter()
                    .min_by_key(|&&j: &&usize| id(j))
                    .unwrap();
                parents[root] = None;
                break;
            }
            in_path.insert(i, path.len());
            path.push(i);
            at = parents[i];
        }
        for i in path {
            visited[i] = true;
        }
    }
}

pub(crate) fn arrange(rows: &mut [Entry]) {
    if !rows.iter().any(|e| e.position.is_some()) {
        return;
    }
    let index: HashMap<_, _> = rows
        .iter()
        .enumerate()
        .map(|(i, e)| (e.id.as_str(), i))
        .collect();
    let mut parents: Vec<_> = rows
        .iter()
        .map(|e| {
            e.position
                .as_ref()
                .and_then(|p| index.get(p.parent.as_deref()?).copied())
                .filter(|&j| {
                    rows[j].place == e.place
                        && rows[j].deleted_at.is_none()
                        && e.deleted_at.is_none()
                })
        })
        .collect();
    cut_cycles(&mut parents, |j| rows[j].id.as_str());
    let mut children: HashMap<Option<usize>, Vec<usize>> = HashMap::new();
    for (i, parent) in parents.iter().enumerate() {
        children.entry(*parent).or_default().push(i);
    }
    for siblings in children.values_mut() {
        siblings.sort_by_cached_key(|&i| {
            (
                rows[i].place.day.is_none(),
                rows[i].place.day,
                rank(&rows[i]),
                rows[i].id.clone(),
            )
        });
    }
    let mut pending: Vec<_> = children
        .remove(&None)
        .unwrap_or_default()
        .into_iter()
        .rev()
        .map(|i| (i, 0))
        .collect();
    let mut ordered = Vec::with_capacity(rows.len());
    while let Some((i, depth)) = pending.pop() {
        let mut e = rows[i].clone();
        e.parent = parents[i].map(|j| rows[j].id.clone());
        e.depth = depth;
        ordered.push(e);
        if let Some(nested) = children.remove(&Some(i)) {
            pending.extend(nested.into_iter().rev().map(|j| (j, depth + 1)));
        }
    }
    rows.clone_from_slice(&ordered);
}

/// Pour une lecture ponctuelle (notamment à chaque frappe), seules les ascendances
/// du bloc peuvent influencer sa profondeur ou la résolution d'un cycle concurrent.
pub(super) fn projected_entry(entries: &HashMap<String, Entry>, id: &str) -> Option<Entry> {
    let first = entries.get(id)?;
    let parent = |e: &Entry| {
        e.position
            .as_ref()
            .and_then(|p| p.parent.as_ref())
            .and_then(|p| entries.get(p))
    };
    if first.deleted_at.is_some() || parent(first).is_none() {
        return Some(first.clone());
    }
    let mut chain = Vec::new();
    let mut seen = HashSet::new();
    let mut at = Some(first);
    while let Some(e) = at {
        if e.place != first.place || e.deleted_at.is_some() || !seen.insert(&e.id) {
            break;
        }
        chain.push(e.clone());
        at = parent(e);
    }
    arrange(&mut chain);
    chain.into_iter().find(|e| e.id == id)
}

impl Notebook {
    pub fn move_block(
        &mut self,
        id: &str,
        parent: Option<&str>,
        before: Option<&str>,
    ) -> Result<(), Error> {
        let target = self
            .get(id)
            .filter(|e| e.deleted_at.is_none())
            .ok_or_else(|| Error::NotFound(id.into()))?;
        let mut rows: Vec<_> = self
            .raw_entries()
            .into_iter()
            .filter(|e| e.place == target.place && e.deleted_at.is_none())
            .collect();
        arrange(&mut rows);
        let invalid = || Error::Invalid("destination de bloc invalide".into());
        if id == before.unwrap_or("") {
            return Err(invalid());
        }
        let mut ancestor = parent;
        while let Some(key) = ancestor {
            if key == id {
                return Err(invalid());
            }
            ancestor = rows
                .iter()
                .find(|e| e.id == key)
                .ok_or_else(invalid)?
                .parent
                .as_deref();
        }
        let mut siblings: Vec<_> = rows
            .iter()
            .filter(|e| e.id != id && e.parent.as_deref() == parent)
            .collect();
        siblings.sort_by_cached_key(|e| (rank(e), e.id.clone()));
        let index = match before {
            Some(next) => siblings
                .iter()
                .position(|e| e.id == next)
                .ok_or_else(invalid)?,
            None => siblings.len(),
        };
        let left = index
            .checked_sub(1)
            .map(|i| rank(siblings[i]))
            .unwrap_or_default();
        let right = siblings.get(index).map(|e| rank(e));
        let position = Position {
            parent: parent.map(str::to_owned),
            rank: between(&left, right.as_deref(), id),
        };
        self.edit(|txn, entries, meta| {
            let m = Self::live_map(entries, txn, id)?;
            if super::get_num(meta, txn, "schema").unwrap_or(0.) < 2. {
                crate::schema::stamp(meta, txn, 2);
            }
            m.insert(txn, "position", serde_json::to_string(&position).unwrap());
            Ok(())
        })
    }
}
