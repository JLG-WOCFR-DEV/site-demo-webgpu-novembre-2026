//! Recherche dans le carnet, et vue de l'année (le « future log » du bullet journal).

use serde::{Deserialize, Serialize};
use std::{
    cmp::Reverse,
    collections::{BTreeSet, HashMap, HashSet},
    rc::Rc,
};

use crate::date::{Day, Month};
use crate::notebook::{Entry, Kind, Notebook, Scope, State};
use crate::view::Line;

/* ───── Recherche ───── */

/// Une lettre repliée : minuscule, sans accent (œ → oe). Couvre le français et les langues latines courantes.
fn fold_char(c: char) -> &'static str {
    match c {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'À' | 'Á' | 'Â' | 'Ã' | 'Ä' | 'Å' => "a",
        'ç' | 'Ç' => "c",
        'è' | 'é' | 'ê' | 'ë' | 'È' | 'É' | 'Ê' | 'Ë' => "e",
        'ì' | 'í' | 'î' | 'ï' | 'Ì' | 'Í' | 'Î' | 'Ï' => "i",
        'ñ' | 'Ñ' => "n",
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'Ò' | 'Ó' | 'Ô' | 'Õ' | 'Ö' | 'Ø' => "o",
        'ù' | 'ú' | 'û' | 'ü' | 'Ù' | 'Ú' | 'Û' | 'Ü' => "u",
        'ý' | 'ÿ' | 'Ý' | 'Ÿ' => "y",
        'œ' | 'Œ' => "oe",
        'æ' | 'Æ' => "ae",
        'ß' => "ss",
        '’' | '‘' | '`' => "'",
        _ => "",
    }
}

/// Texte replié, et pour chaque octet replié la position UTF-16 de la lettre d'origine (début, fin).
fn fold(s: &str) -> (String, Vec<(u32, u32)>) {
    let mut out = String::with_capacity(s.len());
    let mut map = Vec::with_capacity(s.len());
    let mut u16pos = 0u32;
    for c in s.chars() {
        let w = c.len_utf16() as u32;
        if ('\u{0300}'..='\u{036f}').contains(&c) {
            for (_, end) in map.iter_mut().rev().take_while(|(_, end)| *end == u16pos) {
                *end += w;
            }
            u16pos += w;
            continue;
        }
        let f = fold_char(c);
        let start = out.len();
        if !f.is_empty() {
            out.push_str(f);
        } else {
            out.extend(c.to_lowercase());
        }
        for _ in start..out.len() {
            map.push((u16pos, u16pos + w));
        }
        u16pos += w;
    }
    (out, map)
}

/// Les mots d'une requête, repliés ; les guillemets gardent une expression entière.
fn terms(q: &str) -> Vec<String> {
    let mut out = Vec::new();
    for (i, part) in q.split('"').enumerate() {
        if i % 2 == 1 {
            let t = fold(part.trim()).0;
            if !t.is_empty() {
                out.push(t);
            }
        } else {
            out.extend(
                part.split_whitespace()
                    .map(|w| fold(w).0)
                    .filter(|w| !w.is_empty()),
            );
        }
    }
    out
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    #[serde(flatten)]
    pub entry: Entry,
    /// Passages trouvés dans le texte, en positions UTF-16 `[début, fin)` (pour les surligner).
    pub ranges: Vec<(u32, u32)>,
    pub sort_time: i64,
}

#[derive(Clone, Default, Deserialize)]
pub struct SearchFilter {
    pub kind: Option<Kind>,
    pub page: Option<String>,
    pub from: Option<Day>,
    pub to: Option<Day>,
    pub state: Option<State>,
    #[serde(default)]
    pub priority: bool,
    /// Dernier résultat lu dans cet ordre, même si sa ligne a été supprimée depuis.
    pub after: Option<(i64, String)>,
}

// Un octet sentinelle conserve la longueur du fragment, y compris pour le texte UTF-8.
fn gram(bytes: &[u8]) -> u32 {
    bytes
        .iter()
        .fold(1, |value, &byte| value << 8 | byte as u32)
}
fn grams(text: &str) -> HashSet<u32> {
    (1..=3)
        .flat_map(|n| text.as_bytes().windows(n).map(gram))
        .collect()
}

type Order = (Reverse<i64>, Rc<str>);
struct IndexedText {
    key: Order,
    folded: String,
    offsets: Vec<(u32, u32)>,
    links: HashSet<String>,
}
#[derive(Default)]
pub(crate) struct Index {
    docs: HashMap<Rc<str>, IndexedText>,
    postings: HashMap<u32, BTreeSet<Order>>,
    incoming: HashMap<String, BTreeSet<Order>>,
    by_page: HashMap<String, BTreeSet<Order>>,
    by_date: BTreeSet<Order>,
    order: BTreeSet<Order>,
    pub(crate) counts: HashMap<String, (usize, usize)>,
}

fn remove<K: std::hash::Hash + Eq>(map: &mut HashMap<K, BTreeSet<Order>>, k: &K, key: &Order) {
    if let Some(set) = map.get_mut(k) {
        set.remove(key);
        if set.is_empty() {
            map.remove(k);
        }
    }
}

// Pour une période non datée, le filtre porte sur la page du journal.
fn period_key(e: &Entry, key: &Order) -> Order {
    let day = e.place.day.or(match e.place.scope {
        Scope::Week(d) => Some(d),
        Scope::Month(m) => Some(m.first()),
        _ => None,
    });
    (
        Reverse(day.map(|d| d.to_days() * 86_400_000).unwrap_or(key.0 .0)),
        key.1.clone(),
    )
}

impl Index {
    pub(crate) fn replace(&mut self, old: Option<&Entry>, new: Option<&Entry>) {
        if let Some(e) = old.filter(|e| e.deleted_at.is_none()) {
            if let Some(doc) = self.docs.remove(e.id.as_str()) {
                for g in grams(&doc.folded) {
                    remove(&mut self.postings, &g, &doc.key);
                }
                for link in doc.links {
                    remove(&mut self.incoming, &link, &doc.key);
                }
                self.by_date.remove(&period_key(e, &doc.key));
                self.order.remove(&doc.key);
                if let Scope::Collection(id) = &e.place.scope {
                    remove(&mut self.by_page, id, &doc.key);
                    if let Some(n) = self.counts.get_mut(id) {
                        n.0 -= 1;
                        n.1 -= usize::from(e.kind == Kind::Task && e.state == State::Open);
                    }
                }
            }
        }
        let Some(e) = new.filter(|e| e.deleted_at.is_none()) else {
            return;
        };
        let when = e
            .place
            .day
            .map(|d| d.to_days() * 86_400_000)
            .unwrap_or(e.created_at as i64);
        let key = (Reverse(when), Rc::<str>::from(e.id.as_str()));
        let (folded, offsets) = fold(&e.text);
        for g in grams(&folded) {
            self.postings.entry(g).or_default().insert(key.clone());
        }
        let mut links = HashSet::new();
        for span in &e.spans {
            for k in ["page", "date"] {
                if let Some(target) = span.marks.get(k) {
                    links.insert(target.clone());
                }
            }
        }
        if e.block == Some(crate::notebook::blocks::BlockType::PageLink) {
            if let Some(target) = e.options.get("page") {
                links.insert(target.clone());
            }
        }
        for target in &links {
            self.incoming
                .entry(target.clone())
                .or_default()
                .insert(key.clone());
        }
        if let Scope::Collection(id) = &e.place.scope {
            self.by_page
                .entry(id.clone())
                .or_default()
                .insert(key.clone());
            let n = self.counts.entry(id.clone()).or_default();
            n.0 += 1;
            n.1 += usize::from(e.kind == Kind::Task && e.state == State::Open);
        }
        self.by_date.insert(period_key(e, &key));
        self.order.insert(key.clone());
        self.docs.insert(
            key.1.clone(),
            IndexedText {
                key,
                folded,
                offsets,
                links,
            },
        );
    }
}
impl Notebook {
    pub fn search(&self, query: &str, limit: usize) -> Vec<SearchHit> {
        self.search_filtered(query, &SearchFilter::default(), limit)
    }
    pub fn search_filtered(&self, query: &str, f: &SearchFilter, limit: usize) -> Vec<SearchHit> {
        let terms = terms(query);
        if limit == 0
            || (terms.is_empty()
                && !f.priority
                && f.kind.is_none()
                && f.page.is_none()
                && f.from.is_none()
                && f.to.is_none()
                && f.state.is_none())
        {
            return Vec::new();
        }
        self.refresh();
        let idx = self.index.borrow();
        let mut candidates = match &f.page {
            Some(id) => match idx.by_page.get(id) {
                Some(set) => set,
                None => return Vec::new(),
            },
            None => &idx.order,
        };
        for term in &terms {
            for g in term.as_bytes().windows(3.min(term.len())).map(gram) {
                let Some(set) = idx.postings.get(&g) else {
                    return Vec::new();
                };
                if set.len() < candidates.len() {
                    candidates = set;
                }
            }
        }
        let cache = self.cache.borrow();
        let archived = self.archived_collections();
        if f.from.zip(f.to).is_some_and(|(a, b)| a > b) {
            return Vec::new();
        }
        let restrict_date = f.from.is_some() || f.to.is_some();
        use std::ops::Bound::{Excluded, Included, Unbounded};
        let newest = f.to.map(|d| (d.to_days() + 1) * 86_400_000 - 1);
        let oldest = f.from.map(|d| d.to_days() * 86_400_000);
        let mut start = newest.map_or(Unbounded, |ms| Included((Reverse(ms), Rc::from(""))));
        let end = oldest.map_or(Unbounded, |ms| Excluded((Reverse(ms - 1), Rc::from(""))));
        if let Some((ms, id)) = &f.after {
            if oldest.is_some_and(|min| *ms < min) {
                return Vec::new();
            }
            if newest.is_none_or(|max| *ms <= max) {
                start = Excluded((Reverse(*ms), Rc::from(id.as_str())));
            }
        }
        let ordered = if restrict_date {
            &idx.by_date
        } else {
            candidates
        };
        ordered
            .range((start, end))
            .filter_map(|(Reverse(time), id)| {
                let e = cache.get(id.as_ref())?;
                if matches!(&e.place.scope,Scope::Collection(p) if archived.contains(p))
                    || (f.priority && !e.priority)
                    || f.kind.is_some_and(|k| k != e.kind)
                    || f.state
                        .is_some_and(|s| e.kind != Kind::Task || s != e.state)
                    || f.page
                        .as_ref()
                        .is_some_and(|p| !matches!(&e.place.scope,Scope::Collection(id) if id==p))
                {
                    return None;
                }
                let doc = idx.docs.get(id)?;
                let mut ranges = Vec::new();
                for term in &terms {
                    let mut found = false;
                    for (at, _) in doc.folded.match_indices(term) {
                        found = true;
                        ranges.push((doc.offsets[at].0, doc.offsets[at + term.len() - 1].1));
                    }
                    if !found {
                        return None;
                    }
                }
                ranges.sort_unstable();
                let mut merged: Vec<(u32, u32)> = Vec::new();
                for r in ranges {
                    if let Some(p) = merged.last_mut().filter(|p| p.1 >= r.0) {
                        p.1 = p.1.max(r.1);
                    } else {
                        merged.push(r);
                    }
                }
                Some(SearchHit {
                    entry: e.clone(),
                    ranges: merged,
                    sort_time: *time,
                })
            })
            .take(limit)
            .collect()
    }
    pub fn backlinks(&self, target: &str) -> Vec<Entry> {
        self.refresh();
        let archived = self.archived_collections();
        let cache = self.cache.borrow();
        self.index
            .borrow()
            .incoming
            .get(target)
            .into_iter()
            .flatten()
            .filter_map(|(_, id)| cache.get(id.as_ref()))
            .filter(|e| !matches!(&e.place.scope,Scope::Collection(p) if archived.contains(p)))
            .cloned()
            .collect()
    }
    /// L'année : pour chaque mois, la page du mois (future log) et l'activité de chaque jour.
    pub fn year_view(&self, year: i32, today: Day) -> YearView {
        let live: Vec<Entry> = self
            .all()
            .into_iter()
            .filter(|e| e.deleted_at.is_none())
            .collect();
        let months = (1..=12)
            .map(|m| {
                let mo = Month { y: year, m };
                let mut page: Vec<&Entry> = live
                    .iter()
                    .filter(|e| e.place.scope == Scope::Month(mo))
                    .collect();
                page.sort_by(|a, b| {
                    a.place
                        .day
                        .is_none()
                        .cmp(&b.place.day.is_none())
                        .then_with(|| a.place.day.cmp(&b.place.day))
                        .then_with(|| a.time.cmp(&b.time))
                        .then_with(|| a.created_at.total_cmp(&b.created_at))
                        .then_with(|| a.id.cmp(&b.id))
                });
                let mut days = vec![0u32; mo.days() as usize];
                let mut events = 0;
                for e in &live {
                    if let Some(d) = e.place.day {
                        if d.y == year
                            && d.m == m
                            && matches!(e.place.scope, Scope::Day | Scope::Month(_))
                        {
                            days[(d.d - 1) as usize] += 1;
                            if e.kind == Kind::Event {
                                events += 1;
                            }
                        }
                    }
                }
                let mut moods = vec![0u8; mo.days() as usize];
                for (d, l) in self.moods(
                    mo.first(),
                    Day {
                        y: year,
                        m,
                        d: mo.days(),
                    },
                ) {
                    moods[(d.d - 1) as usize] = l;
                }
                let open = page
                    .iter()
                    .filter(|e| e.kind == Kind::Task && e.state == State::Open)
                    .count();
                YearMonth {
                    month: mo,
                    lines: page
                        .into_iter()
                        .map(|e| Line {
                            entry: e.clone(),
                            departed_to: None,
                            scheduled: false,
                        })
                        .collect(),
                    days,
                    moods,
                    events,
                    open,
                    past: (year, m) < (today.y, today.m),
                    current: (year, m) == (today.y, today.m),
                }
            })
            .collect();
        YearView { year, months }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YearMonth {
    pub month: Month,
    /// La page du mois : rendez-vous datés d'abord, puis le reste.
    pub lines: Vec<Line>,
    /// Entrées par jour (log du jour et rendez-vous datés).
    pub days: Vec<u32>,
    /// Humeur de chaque jour (0 : pas notée, 1 … 5).
    pub moods: Vec<u8>,
    pub events: usize,
    /// Tâches encore ouvertes sur la page du mois.
    pub open: usize,
    pub past: bool,
    pub current: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YearView {
    pub year: i32,
    pub months: Vec<YearMonth>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repli_et_positions() {
        let (f, map) = fold("Œuf à Noël");
        assert_eq!(f, "oeuf a noel");
        // « oe » vient tout entier du « Œ » (UTF-16 0..1).
        assert_eq!(map[0], (0, 1));
        assert_eq!(map[1], (0, 1));
        assert_eq!(
            terms("  Noël \"rendez vous\" "),
            vec!["noel", "rendez vous"]
        );
    }
}
