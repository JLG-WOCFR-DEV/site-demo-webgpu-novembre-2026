//! Répétitions : une ligne qui revient d'elle-même, proposée au crayon.
//!
//! Une répétition naît d'une ligne d'un jour (« chaque semaine », « chaque mois »…). Elle n'écrit rien
//! toute seule : le jour venu, elle propose sa ligne au crayon, comme une tâche reportée. « Garder »
//! en fait une vraie ligne, « Écarter » la passe pour cette fois. Une occurrence manquée ne s'accumule
//! pas : un jour passé ne la montre plus. Les jours à venir montrent d'avance les rythmes espacés (semaine,
//! quinzaine, mois, année) ; un rythme quotidien ne se propose que le jour même.
//!
//! `meta.repeats` : identifiant → règle en JSON. Ajout pur au document, comme `meta.prefs` : les carnets
//! d'avant n'en ont pas, le schéma ne change pas. La dernière écriture gagne (CRDT).

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use yrs::{Any, Map, MapPrelim, MapRef, Out, TransactionMut};

use crate::date::{days_in_month, Day};
use crate::id::Ulid;
use crate::notebook::{Error, Kind, Notebook, Scope};

/// Le texte d'une règle : la première ligne de l'entrée, bornée.
const TEXT_MAX: usize = 300;
/// Assez pour une vie réglée, assez peu pour qu'une page ne devienne pas une liste de corvées.
pub const REPEATS_MAX: usize = 60;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Every {
    Day,
    /// Du lundi au vendredi.
    Weekday,
    Week,
    TwoWeeks,
    /// Le même quantième ; un mois plus court prend son dernier jour.
    Month,
    /// La même date ; un 29 février revient le 28 les années ordinaires.
    Year,
    Calendar,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Repeat {
    pub id: String,
    pub text: String,
    pub kind: Kind,
    pub time: Option<String>,
    pub every: Every,
    /// Le jour de la ligne d'origine : la première occurrence proposée est la suivante.
    pub start: Day,
    /// La ligne d'origine, pour retrouver la règle depuis son menu.
    pub entry: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dates: Vec<crate::calendar::Slot>,
}

impl Repeat {
    /// Vrai si la règle tombe ce jour-là (le jour d'origine, déjà écrit, n'en fait pas partie).
    pub fn occurs(&self, d: Day) -> bool {
        if d <= self.start {
            return false;
        }
        let gap = d.to_days() - self.start.to_days();
        match self.every {
            Every::Calendar => false, // Les créneaux importés ont chacun leur propre heure et identité.
            Every::Day => true,
            Every::Weekday => d.weekday() < 5,
            Every::Week => gap % 7 == 0,
            Every::TwoWeeks => gap % 14 == 0,
            Every::Month => d.d == self.start.d.min(days_in_month(d.y, d.m)),
            Every::Year => d.m == self.start.m && d.d == self.start.d.min(days_in_month(d.y, d.m)),
        }
    }

    pub(crate) fn suggestions(&self, day: Day) -> Vec<crate::Suggestion> {
        let make = |key: String, text: &str, time: Option<String>| crate::Suggestion {
            key,
            kind: crate::SuggestionKind::Repeat,
            entry_id: self.id.clone(),
            text: text.to_owned(),
            entry_kind: self.kind,
            time,
            from: crate::Place::day(day),
        };
        if self.every == Every::Calendar {
            let i = self.dates.partition_point(|s| s.day < day);
            return self.dates[i..]
                .iter()
                .take_while(|s| s.day == day)
                .map(|s| {
                    make(
                        format!("rec:{}:{}", self.id, s.token),
                        s.title.as_deref().unwrap_or(&self.text),
                        s.time.clone(),
                    )
                })
                .collect();
        }
        if self.occurs(day) {
            vec![make(self.key(day), &self.text, self.time.clone())]
        } else {
            Vec::new()
        }
    }

    pub fn key(&self, d: Day) -> String {
        format!("rec:{}:{d}", self.id)
    }
}

fn first_line(text: &str) -> String {
    text.lines()
        .next()
        .unwrap_or("")
        .trim()
        .chars()
        .take(TEXT_MAX)
        .collect()
}

impl Notebook {
    /// Les répétitions du carnet, dans l'ordre de leur création.
    pub fn repeats(&self) -> Vec<Repeat> {
        let t = self.read_txn();
        let Some(Out::YMap(all)) = self.meta_ref().get(&t, "repeats") else {
            return Vec::new();
        };
        // Les avis isolés ont chacun leur clé : deux appareils peuvent annuler deux séances hors ligne.
        let mut cancelled: HashMap<&str, HashSet<i64>> = HashMap::new();
        for key in all.keys(&t) {
            if let Some((id, token)) = key.split_once(':') {
                if let Ok(token) = token.parse() {
                    cancelled.entry(id).or_default().insert(token);
                }
            }
        }
        let mut v: Vec<Repeat> = all
            .iter(&t)
            .filter_map(|(k, v)| match v {
                // Une règle illisible (version plus récente, valeur abîmée) est ignorée, pas effacée.
                Out::Any(Any::String(s)) => serde_json::from_str::<Repeat>(&s)
                    .ok()
                    .filter(|r| r.id == k && !r.text.is_empty()),
                _ => None,
            })
            .collect();
        for rule in &mut v {
            if let Some(tokens) = cancelled.get(rule.id.as_str()) {
                rule.dates.retain(|d| !tokens.contains(&d.token));
            }
        }
        v.sort_by(|a, b| a.id.cmp(&b.id));
        v
    }

    /// La règle née de cette ligne, ou celle dont cette ligne est une occurrence gardée.
    pub fn repeat_of(&self, entry_id: &str) -> Option<Repeat> {
        let e = self.get(entry_id)?;
        let rules = self.repeats();
        let text = first_line(&e.text);
        rules
            .iter()
            .find(|r| r.entry.as_deref() == Some(entry_id))
            .or_else(|| {
                let day = e.place.day.filter(|_| e.place.scope == Scope::Day)?;
                rules
                    .iter()
                    .find(|r| r.kind == e.kind && r.text == text && r.occurs(day))
            })
            .cloned()
    }

    /// Fait revenir une ligne d'un jour. Une ligne déjà réglée change seulement de rythme.
    pub fn repeat_entry(&mut self, entry_id: &str, every: Every) -> Result<String, Error> {
        if every == Every::Calendar {
            return Err(Error::Invalid("Rythme réservé aux imports".into()));
        }
        let e = self
            .get(entry_id)
            .filter(|e| e.deleted_at.is_none())
            .ok_or_else(|| Error::NotFound(entry_id.to_string()))?;
        let start = match (&e.place.scope, e.place.day) {
            (Scope::Day, Some(d)) => d,
            _ => {
                return Err(Error::Invalid(
                    "seule une ligne d'un jour peut se répéter".into(),
                ))
            }
        };
        let text = first_line(&e.text);
        if text.is_empty() {
            return Err(Error::Invalid(
                "une ligne vide ne peut pas se répéter".into(),
            ));
        }
        let old = self.repeat_of(entry_id);
        if old.is_none() && self.repeats().len() >= REPEATS_MAX {
            return Err(Error::Invalid(format!(
                "pas plus de {REPEATS_MAX} répétitions : retires-en une dans les Réglages"
            )));
        }
        // Une règle par ligne d'origine : deux appareils qui règlent la même ligne écrivent la même clé.
        let id = match &old {
            Some(r) => r.id.clone(),
            None if entry_id.bytes().all(|b| b.is_ascii_alphanumeric()) => entry_id.to_lowercase(),
            None => {
                let now = self.env_now();
                Ulid::new(now as u64, self.env_random())
                    .to_string()
                    .to_lowercase()
            }
        };
        let rule = Repeat {
            id: id.clone(),
            text,
            kind: e.kind,
            time: e.time.clone(),
            every,
            start,
            entry: Some(entry_id.to_string()),
            dates: Vec::new(),
        };
        self.save_repeat(&rule)?;
        Ok(id)
    }
    pub(crate) fn save_repeat(&mut self, rule: &Repeat) -> Result<(), Error> {
        let id = &rule.id;
        let json = serde_json::to_string(rule).map_err(|e| Error::Invalid(e.to_string()))?;
        self.write(|txn, _, meta| {
            let all = match meta.get(txn, "repeats") {
                Some(Out::YMap(m)) => m,
                _ => meta.insert(txn, "repeats", MapPrelim::default()),
            };
            if rule.every == Every::Calendar {
                clear_calendar_notices(txn, &all, id);
            }
            all.insert(txn, id.as_str(), Any::from(json.as_str()));
            Ok(())
        })
    }

    /// Retire une répétition. Les lignes déjà gardées restent. Rend vrai si elle existait.
    pub fn remove_repeat(&mut self, id: &str) -> Result<bool, Error> {
        if id.starts_with("ics-") {
            self.dismiss(&format!("off:{id}"))?;
        }
        self.drop_repeat(id)
    }
    pub(crate) fn drop_repeat(&mut self, id: &str) -> Result<bool, Error> {
        self.write(|txn, _, meta| match meta.get(txn, "repeats") {
            Some(Out::YMap(all)) => {
                if id.starts_with("ics-") {
                    clear_calendar_notices(txn, &all, id);
                }
                Ok(all.remove(txn, id).is_some())
            }
            _ => Ok(false),
        })
    }
}

fn clear_calendar_notices(txn: &mut TransactionMut, all: &MapRef, id: &str) {
    let prefix = format!("{id}:");
    let keys: Vec<String> = all
        .keys(txn)
        .filter(|k| k.starts_with(&prefix))
        .map(str::to_owned)
        .collect();
    for key in keys {
        all.remove(txn, &key);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notebook::{Env, NewEntry, Place};
    use crate::view::SuggestionKind;

    struct E(f64, u128);
    impl Env for E {
        fn now_ms(&mut self) -> f64 {
            self.0 += 1.0;
            self.0
        }
        fn random(&mut self) -> u128 {
            self.1 = self
                .1
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            self.1
        }
    }
    fn nb(client: u64) -> Notebook {
        Notebook::new(client, Box::new(E(1_000.0, client as u128 * 977)))
    }
    fn d(s: &str) -> Day {
        s.parse().unwrap()
    }
    fn rule(every: Every, start: &str) -> Repeat {
        Repeat {
            id: "r".into(),
            text: "x".into(),
            kind: Kind::Task,
            time: None,
            every,
            start: d(start),
            entry: None,
            dates: Vec::new(),
        }
    }
    fn task(n: &mut Notebook, day: &str, text: &str) -> String {
        n.add(
            Place::day(d(day)),
            NewEntry {
                kind: Some(Kind::Task),
                text: text.into(),
                ..Default::default()
            },
        )
        .unwrap()
    }

    #[test]
    fn rythmes() {
        // Le 1er décembre 2026 est un mardi.
        let w = rule(Every::Week, "2026-12-01");
        assert!(
            !w.occurs(d("2026-12-01")),
            "le jour d'origine est déjà écrit"
        );
        assert!(!w.occurs(d("2026-11-24")), "rien avant l'origine");
        assert!(w.occurs(d("2026-12-08")) && w.occurs(d("2027-01-05")));
        assert!(!w.occurs(d("2026-12-09")));
        let two = rule(Every::TwoWeeks, "2026-12-01");
        assert!(!two.occurs(d("2026-12-08")) && two.occurs(d("2026-12-15")));
        let wd = rule(Every::Weekday, "2026-12-01");
        assert!(wd.occurs(d("2026-12-04")), "vendredi");
        assert!(
            !wd.occurs(d("2026-12-05")) && !wd.occurs(d("2026-12-06")),
            "week-end"
        );
        assert!(wd.occurs(d("2026-12-07")));
        assert!(rule(Every::Day, "2026-12-01").occurs(d("2026-12-06")));
    }

    #[test]
    fn fin_de_mois_et_29_fevrier() {
        let m = rule(Every::Month, "2026-01-31");
        assert!(m.occurs(d("2026-02-28")), "février prend son dernier jour");
        assert!(!m.occurs(d("2026-02-27")));
        assert!(m.occurs(d("2026-03-31")) && !m.occurs(d("2026-03-30")));
        assert!(m.occurs(d("2026-04-30")));
        assert!(m.occurs(d("2028-02-29")) && !m.occurs(d("2028-02-28")));
        let y = rule(Every::Year, "2024-02-29");
        assert!(y.occurs(d("2025-02-28")), "année ordinaire : le 28");
        assert!(y.occurs(d("2028-02-29")) && !y.occurs(d("2028-02-28")));
        assert!(!y.occurs(d("2025-03-01")));
        let n = rule(Every::Year, "2026-12-01");
        assert!(n.occurs(d("2027-12-01")) && !n.occurs(d("2027-11-01")));
    }

    #[test]
    fn proposer_garder_ecarter() {
        let mut n = nb(1);
        let id = task(&mut n, "2026-12-01", "Sortir les poubelles\nla jaune");
        let r = n.repeat_entry(&id, Every::Week).unwrap();
        assert_eq!(n.repeats()[0].text, "Sortir les poubelles");
        let today = d("2026-12-08");
        // Aujourd'hui et les jours à venir la montrent ; un jour passé non.
        // La tâche d'origine, restée ouverte, n'est pas proposée une seconde fois comme « reportée ».
        let v = n.day_view(today, today, 9);
        assert_eq!(v.suggestions.len(), 1);
        let eve = d("2026-12-07");
        let carried = n.day_view(eve, eve, 9).suggestions;
        assert_eq!(carried.len(), 1, "hors du rythme, elle reste reportée");
        assert_eq!(carried[0].kind, SuggestionKind::Carry);
        let s = &v.suggestions[0];
        assert_eq!(s.kind, SuggestionKind::Repeat);
        assert_eq!(s.key, format!("rec:{r}:2026-12-08"));
        assert_eq!(n.day_view(d("2026-12-15"), today, 9).suggestions.len(), 1);
        let late = d("2026-12-10");
        assert!(
            n.day_view(today, late, 9)
                .suggestions
                .iter()
                .all(|s| s.kind != SuggestionKind::Repeat),
            "une occurrence manquée ne s'accumule pas"
        );
        // Garder : une vraie ligne, la suggestion ne revient pas.
        let key = s.key.clone();
        let kept = n.keep(&key, today).unwrap();
        let e = n.get(&kept).unwrap();
        assert_eq!(
            (e.text.as_str(), e.kind),
            ("Sortir les poubelles", Kind::Task)
        );
        assert_eq!(e.place, Place::day(today));
        assert!(n.day_view(today, today, 9).suggestions.is_empty());
        assert_eq!(n.repeat_of(&kept).map(|x| x.id), Some(r.clone()));
        // Écarter : seulement cette fois.
        n.dismiss(&format!("rec:{r}:2026-12-15")).unwrap();
        assert!(n.day_view(d("2026-12-15"), today, 9).suggestions.is_empty());
        assert_eq!(n.day_view(d("2026-12-22"), today, 9).suggestions.len(), 1);
        // Retirer : plus rien, la ligne gardée reste.
        assert!(n.remove_repeat(&r).unwrap());
        assert!(!n.remove_repeat(&r).unwrap());
        assert!(n.day_view(d("2026-12-22"), today, 9).suggestions.is_empty());
        assert!(n.get(&kept).is_some());
    }

    #[test]
    fn un_rythme_quotidien_ne_remplit_pas_la_semaine() {
        let mut n = nb(1);
        let id = n
            .add(
                Place::day(d("2026-12-01")),
                NewEntry {
                    kind: Some(Kind::Note),
                    text: "Écrire trois lignes".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        n.repeat_entry(&id, Every::Day).unwrap();
        let today = d("2026-12-02");
        assert_eq!(n.day_view(today, today, 9).suggestions.len(), 1);
        assert!(n.day_view(d("2026-12-03"), today, 9).suggestions.is_empty());
        n.repeat_entry(&id, Every::Week).unwrap();
        assert_eq!(
            n.day_view(d("2026-12-08"), today, 9).suggestions.len(),
            1,
            "un rendez-vous de la semaine se voit d'avance"
        );
    }

    #[test]
    fn changer_de_rythme_garde_la_regle() {
        let mut n = nb(1);
        let id = task(&mut n, "2026-12-01", "Arroser");
        let a = n.repeat_entry(&id, Every::Week).unwrap();
        let b = n.repeat_entry(&id, Every::Day).unwrap();
        assert_eq!(a, b);
        assert_eq!(n.repeats().len(), 1);
        assert_eq!(n.repeats()[0].every, Every::Day);
    }

    #[test]
    fn refus() {
        let mut n = nb(1);
        assert!(matches!(
            n.repeat_entry("absente", Every::Day),
            Err(Error::NotFound(_))
        ));
        let vide = task(&mut n, "2026-12-01", "   ");
        assert!(n.repeat_entry(&vide, Every::Day).is_err());
        let mois = n
            .add(
                Place {
                    scope: Scope::Month(d("2026-12-01").month()),
                    day: None,
                },
                NewEntry {
                    text: "Loyer".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        assert!(n.repeat_entry(&mois, Every::Month).is_err());
        assert!(n.keep("rec:inconnue:2026-12-08", d("2026-12-08")).is_err());
    }

    #[test]
    fn heure_et_nature_suivent() {
        let mut n = nb(1);
        let id = n
            .add(
                Place::day(d("2026-12-01")),
                NewEntry {
                    kind: Some(Kind::Event),
                    text: "Cours de yoga".into(),
                    time: Some("18:30".into()),
                    ..Default::default()
                },
            )
            .unwrap();
        n.repeat_entry(&id, Every::Week).unwrap();
        let today = d("2026-12-08");
        let s = n.day_view(today, today, 9).suggestions.remove(0);
        assert_eq!(s.time.as_deref(), Some("18:30"));
        let kept = n.keep(&s.key, today).unwrap();
        let e = n.get(&kept).unwrap();
        assert_eq!((e.kind, e.time.as_deref()), (Kind::Event, Some("18:30")));
    }

    #[test]
    fn deux_appareils_convergent() {
        let mut a = nb(1);
        let id = task(&mut a, "2026-12-01", "Arroser");
        let mut b = nb(2);
        for u in a.take_updates() {
            b.apply_update(&u).unwrap();
        }
        a.repeat_entry(&id, Every::Week).unwrap();
        b.repeat_entry(&id, Every::Month).unwrap();
        let (ua, ub) = (a.take_updates(), b.take_updates());
        for u in &ub {
            a.apply_update(u).unwrap();
        }
        for u in &ua {
            b.apply_update(u).unwrap();
        }
        assert_eq!(a.repeats(), b.repeats());
        assert_eq!(a.repeats().len(), 1, "une seule règle pour la même ligne");
    }
}
