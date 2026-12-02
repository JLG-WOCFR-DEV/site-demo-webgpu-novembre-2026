//! Modèles de vue (jour, semaine, mois) et suggestions au crayon.
//!
//! Une entrée a une seule identité ; les vues la placent. Un jour quitté par migration montre la
//! ligne « > » à partir de `trail` (le rituel du bullet journal), avec le texte vivant de l'entrée.

use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::date::{Day, Month};
use crate::notebook::{Entry, Error, Kind, NewEntry, Notebook, Place, Scope, State};
use crate::recurrence::Every;
use crate::weather::Weather;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    #[serde(flatten)]
    pub entry: Entry,
    /// Pour une ligne « > » : la place actuelle de l'entrée.
    pub departed_to: Option<Place>,
    pub scheduled: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SuggestionKind {
    /// Tâche ouverte d'un jour passé (14 jours au plus).
    Carry,
    /// Entrée de la page du mois datée de ce jour.
    Plan,
    /// Il y a un an.
    YearAgo,
    /// Tâche ouverte de la page du mois précédent.
    MonthCarry,
    /// Occurrence d'une répétition (aujourd'hui ou à venir).
    Repeat,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    pub key: String,
    pub kind: SuggestionKind,
    pub entry_id: String,
    pub text: String,
    pub entry_kind: Kind,
    pub time: Option<String>,
    pub from: Place,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayMemory {
    pub day: Day,
    pub years_ago: u8,
    pub mood: u8,
    pub weather: Option<Weather>,
    pub suggestions: Vec<Suggestion>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DayView {
    pub day: Day,
    pub suggestion_count: usize,
    pub lines: Vec<Line>,
    pub departed: Vec<Line>,
    pub suggestions: Vec<Suggestion>,
    pub memories: Vec<DayMemory>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekView {
    pub monday: Day,
    pub days: Vec<DayView>,
    pub notes: Vec<Line>,
    pub departed_notes: Vec<Line>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarDay {
    pub day: Day,
    pub count: usize,
    /// La ligne à montrer dans le calendrier : priorité, sinon événement, sinon la première.
    pub headline: Option<String>,
    pub previews: Vec<CalendarPreview>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarPreview {
    pub entry_id: Option<String>,
    pub time: Option<String>,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthView {
    pub month: Month,
    pub calendar: Vec<CalendarDay>,
    pub lines: Vec<Line>,
    pub departed: Vec<Line>,
    pub suggestions: Vec<Suggestion>,
}

fn line(e: &Entry) -> Line {
    Line {
        entry: e.clone(),
        departed_to: None,
        scheduled: false,
    }
}

/// Ordre d'une journée : les entrées à heure d'abord, par heure ; puis par création ; l'identifiant
/// départage (ordre total, identique sur tous les appareils).
fn by_time(a: &Entry, b: &Entry) -> std::cmp::Ordering {
    a.time
        .is_none()
        .cmp(&b.time.is_none())
        .then_with(|| a.time.cmp(&b.time))
        .then_with(|| a.created_at.total_cmp(&b.created_at))
        .then_with(|| a.id.cmp(&b.id))
}

fn sort_day(v: &mut [Entry]) {
    v.sort_by(by_time);
    crate::notebook::tree::arrange(v);
}

fn sort_month(v: &mut [Entry]) {
    v.sort_by(|a, b| {
        a.place
            .day
            .is_none()
            .cmp(&b.place.day.is_none())
            .then_with(|| a.place.day.cmp(&b.place.day))
            .then_with(|| a.time.is_none().cmp(&b.time.is_none()))
            .then_with(|| a.time.cmp(&b.time))
            .then_with(|| a.created_at.total_cmp(&b.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    crate::notebook::tree::arrange(v);
}

pub(crate) fn departed_from(live: &[Entry], here: &Place) -> Vec<Line> {
    departed(live, here)
}

fn departed(live: &[Entry], here: &Place) -> Vec<Line> {
    let on_page =
        |p: &Place| p == here || (matches!(here.scope, Scope::Month(_)) && p.scope == here.scope);
    let mut lines: Vec<_> = live
        .iter()
        .filter(|e| !on_page(&e.place))
        .filter_map(|e| {
            let d = e.trail.iter().rev().find(|d| on_page(&d.from))?;
            Some(Line {
                departed_to: Some(d.to.clone().unwrap_or_else(|| e.place.clone())),
                scheduled: d.scheduled,
                entry: e.clone(),
            })
        })
        .collect();
    lines.sort_by(|a, b| by_time(&a.entry, &b.entry));
    lines
}

impl Notebook {
    fn live(&self) -> Vec<Entry> {
        self.raw_entries()
            .into_iter()
            .filter(|e| e.deleted_at.is_none())
            .collect()
    }

    fn suggestions_for(
        &self,
        live: &[Entry],
        d: Day,
        today: Day,
        dismissed: &HashSet<String>,
    ) -> Vec<Suggestion> {
        let mut out = Vec::new();
        let mk = |key: String, kind: SuggestionKind, e: &Entry| Suggestion {
            key,
            kind,
            entry_id: e.id.clone(),
            text: e.text.clone(),
            entry_kind: e.kind,
            time: e.time.clone(),
            from: e.place.clone(),
        };
        // Prévu ce mois, daté de ce jour.
        let mut plans: Vec<&Entry> = live
            .iter()
            .filter(|e| e.place.scope == Scope::Month(d.month()) && e.place.day == Some(d))
            .filter(|e| !(e.kind == Kind::Task && e.state != State::Open))
            .collect();
        plans.sort_by(|a, b| by_time(a, b));
        out.extend(
            plans
                .into_iter()
                .map(|e| mk(format!("plan:{}", e.id), SuggestionKind::Plan, e)),
        );
        // Répétitions : aujourd'hui et après. Une occurrence manquée ne revient pas.
        let mut repeated: Vec<(Kind, String)> = Vec::new();
        if d >= today {
            let due: Vec<_> = self
                .repeats()
                .into_iter()
                .filter(|r| d == today || !matches!(r.every, Every::Day | Every::Weekday))
                .flat_map(|r| r.suggestions(d))
                .collect();
            repeated = due.iter().map(|s| (s.entry_kind, s.text.clone())).collect();
            out.extend(due);
            // Rendez-vous isolés et récurrents se lisent ensemble dans la journée.
            out.sort_by(|a, b| {
                a.time
                    .is_none()
                    .cmp(&b.time.is_none())
                    .then_with(|| a.time.cmp(&b.time))
            });
        }
        // Reportées : seulement aujourd'hui.
        if d == today {
            let from = today.add_days(-14);
            let mut carry: Vec<&Entry> = live
                .iter()
                .filter(|e| {
                    e.place.scope == Scope::Day && e.kind == Kind::Task && e.state == State::Open
                })
                .filter(|e| e.place.day.is_some_and(|x| x < today && x >= from))
                // La même ligne revient déjà aujourd'hui par sa répétition : une seule proposition.
                .filter(|e| {
                    let line = e.text.lines().next().unwrap_or("").trim();
                    !repeated.iter().any(|(k, t)| *k == e.kind && t == line)
                })
                .collect();
            carry.sort_by(|a, b| a.place.day.cmp(&b.place.day).then_with(|| by_time(a, b)));
            out.extend(
                carry
                    .into_iter()
                    .map(|e| mk(format!("carry:{}", e.id), SuggestionKind::Carry, e)),
            );
        }
        out.retain(|s| !dismissed.contains(&s.key));
        out
    }

    fn memories_for(
        &self,
        live: &[Entry],
        d: Day,
        today: Day,
        dismissed: &HashSet<String>,
    ) -> Vec<DayMemory> {
        let mut out = Vec::new();
        for years in 1..=3 {
            for day in d.years_ago(years).into_iter().filter(|day| *day <= today) {
                let mut entries: Vec<_> = live
                    .iter()
                    .filter(|e| e.place == Place::day(day) && e.kind != Kind::Task)
                    .collect();
                entries.sort_by(|a, b| by_time(a, b));
                let suggestions = entries
                    .into_iter()
                    .filter_map(|e| {
                        let key = format!("otd:{}:{d}", e.id);
                        (!dismissed.contains(&key)).then(|| Suggestion {
                            key,
                            kind: SuggestionKind::YearAgo,
                            entry_id: e.id.clone(),
                            text: e.text.clone(),
                            entry_kind: e.kind,
                            time: e.time.clone(),
                            from: e.place.clone(),
                        })
                    })
                    .collect::<Vec<_>>();
                let mood = self.mood(day);
                let weather = self.weather_on(day);
                if mood != 0 || weather.is_some() || !suggestions.is_empty() {
                    out.push(DayMemory {
                        day,
                        years_ago: years,
                        mood,
                        weather,
                        suggestions,
                    });
                }
            }
        }
        out
    }

    pub fn day_view(&self, d: Day, today: Day, limit: usize) -> DayView {
        self.day_view_in(&self.live(), d, today, limit)
    }

    fn day_view_in(&self, live: &[Entry], d: Day, today: Day, limit: usize) -> DayView {
        let here = Place::day(d);
        let mut v: Vec<Entry> = live.iter().filter(|e| e.place == here).cloned().collect();
        sort_day(&mut v);
        let dismissed = self.dismissed().into_iter().collect();
        let mut suggestions = self.suggestions_for(live, d, today, &dismissed);
        let suggestion_count = suggestions.len();
        suggestions.truncate(limit);
        DayView {
            day: d,
            suggestion_count,
            lines: v.iter().map(line).collect(),
            departed: departed(live, &here),
            suggestions,
            memories: self.memories_for(live, d, today, &dismissed),
        }
    }

    /// Semaine : sept jours (3 suggestions au plus par jour) et notes de la semaine.
    pub fn week_view(&self, any_day: Day, today: Day) -> WeekView {
        let live = self.live();
        let monday = any_day.monday();
        let here = Place {
            scope: Scope::Week(monday),
            day: None,
        };
        let mut notes: Vec<Entry> = live.iter().filter(|e| e.place == here).cloned().collect();
        notes.sort_by(|a, b| {
            a.created_at
                .total_cmp(&b.created_at)
                .then_with(|| a.id.cmp(&b.id))
        });
        crate::notebook::tree::arrange(&mut notes);
        WeekView {
            monday,
            days: (0..7)
                .map(|i| self.day_view_in(&live, monday.add_days(i), today, 3))
                .collect(),
            notes: notes.iter().map(line).collect(),
            departed_notes: departed(&live, &here),
        }
    }

    pub fn month_view(&self, m: Month, today: Day) -> MonthView {
        let live = self.live();
        let mut v: Vec<Entry> = live
            .iter()
            .filter(|e| e.place.scope == Scope::Month(m))
            .cloned()
            .collect();
        sort_month(&mut v);
        let imported: Vec<_> = self
            .repeats()
            .into_iter()
            .filter(|r| r.every == Every::Calendar)
            .collect();
        let hidden: HashSet<_> = self.dismissed().into_iter().collect();
        let mut dated: HashMap<Day, Vec<Entry>> = HashMap::new();
        for e in &live {
            if let Some(day) = e.place.day.filter(|day| day.month() == m) {
                if matches!(e.place.scope, Scope::Day | Scope::Month(_)) {
                    dated.entry(day).or_default().push(e.clone());
                }
            }
        }
        let calendar = (1..=m.days())
            .map(|i| {
                let d = Day {
                    y: m.y,
                    m: m.m,
                    d: i,
                };
                let mut those = dated.remove(&d).unwrap_or_default();
                sort_day(&mut those);
                let pencil: Vec<_> = imported
                    .iter()
                    .filter(|_| d >= today)
                    .flat_map(|r| r.suggestions(d))
                    .filter(|s| !hidden.contains(&s.key))
                    .collect();
                let mut ranked = those
                    .iter()
                    .map(|e| {
                        let rank = if e.priority {
                            0
                        } else if e.kind == Kind::Event {
                            1
                        } else {
                            2
                        };
                        (rank, &e.time, &e.text, Some(&e.id))
                    })
                    .chain(pencil.iter().map(|s| (1, &s.time, &s.text, None)))
                    .collect::<Vec<_>>();
                // L'ordre de la page tranche entre les priorités et les notes. Les rendez-vous
                // au crayon et à l'encre se placent ensemble par heure.
                ranked.sort_by_key(|(rank, time, ..)| {
                    (*rank, *rank == 1 && time.is_none(), (*rank == 1).then_some(*time))
                });
                let previews: Vec<_> = ranked
                    .into_iter()
                    .take(3)
                    .map(|(_, time, text, id)| CalendarPreview {
                        entry_id: id.cloned(),
                        time: time.clone(),
                        text: text.clone(),
                    })
                    .collect();
                CalendarDay {
                    day: d,
                    count: those.len() + pencil.len(),
                    headline: previews.first().map(|e| e.text.clone()),
                    previews,
                }
            })
            .collect();
        // Migration mensuelle : tâches ouvertes de la page du mois précédent.
        let prev = m.prev();
        let mut carry: Vec<&Entry> = live
            .iter()
            .filter(|e| {
                e.place.scope == Scope::Month(prev)
                    && e.kind == Kind::Task
                    && e.state == State::Open
            })
            .collect();
        carry.sort_by(|a, b| {
            a.created_at
                .total_cmp(&b.created_at)
                .then_with(|| a.id.cmp(&b.id))
        });
        let suggestions = carry
            .into_iter()
            .map(|e| Suggestion {
                key: format!("mcarry:{}:{m}", e.id),
                kind: SuggestionKind::MonthCarry,
                entry_id: e.id.clone(),
                text: e.text.clone(),
                entry_kind: e.kind,
                time: e.time.clone(),
                from: e.place.clone(),
            })
            .filter(|s| !hidden.contains(&s.key))
            .take(5)
            .collect();
        MonthView {
            month: m,
            calendar,
            lines: v.iter().map(line).collect(),
            departed: departed(
                &live,
                &Place {
                    scope: Scope::Month(m),
                    day: None,
                },
            ),
            suggestions,
        }
    }

    /// Garder une suggestion. Renvoie l'identifiant de l'entrée qui porte désormais la ligne.
    ///
    /// - reportée, prévue ce mois : migration vers `day` (même entrée, place quittée dans `trail`) ;
    /// - il y a un an : une note nouvelle « Il y a un an : … » ;
    /// - mois précédent : migration vers la page du mois ;
    /// - répétition : une ligne nouvelle, ce jour-là.
    pub fn keep(&mut self, key: &str, day: Day) -> Result<String, Error> {
        let mut parts = key.splitn(3, ':');
        let (kind, id) = (
            parts.next().unwrap_or(""),
            parts.next().unwrap_or("").to_string(),
        );
        if kind == "rec" {
            let rule = self
                .repeats()
                .into_iter()
                .find(|r| r.id == id)
                .ok_or_else(|| Error::NotFound(id.clone()))?;
            let item = rule
                .suggestions(day)
                .into_iter()
                .find(|s| s.key == key && !self.is_dismissed(key))
                .ok_or_else(|| Error::Invalid("Occurrence indisponible".into()))?;
            let out = self.add_occurrence(
                key,
                Place::day(day),
                NewEntry {
                    kind: Some(item.entry_kind),
                    text: item.text,
                    time: item.time,
                    ..Default::default()
                },
            )?;
            self.dismiss(key)?;
            return Ok(out);
        }
        let e = self.get(&id).ok_or_else(|| Error::NotFound(id.clone()))?;
        let out = match kind {
            "carry" | "plan" => {
                self.migrate(&id, Place::day(day))?;
                id
            }
            "otd" => {
                let years = (1..=3).find(|years| {
                    e.place.scope == Scope::Day
                        && e.kind != Kind::Task
                        && e.deleted_at.is_none()
                        && e.place
                            .day
                            .is_some_and(|from| day.years_ago(*years).contains(&from))
                });
                let Some(years) =
                    years.filter(|_| parts.next().is_some_and(|value| value.parse() == Ok(day)))
                else {
                    return Err(Error::Invalid("Souvenir indisponible".into()));
                };
                if self.is_dismissed(key) {
                    return Err(Error::Invalid("Souvenir indisponible".into()));
                }
                let age = if years == 1 {
                    "un an".to_string()
                } else {
                    format!("{years} ans")
                };
                self.add_occurrence(
                    key,
                    Place::day(day),
                    NewEntry {
                        kind: Some(Kind::Note),
                        text: format!("Il y a {age} : {}", e.text),
                        ..Default::default()
                    },
                )?
            }
            "mcarry" => {
                let m: Month = parts
                    .next()
                    .unwrap_or("")
                    .parse()
                    .map_err(|_| Error::Invalid(key.to_string()))?;
                self.migrate(
                    &id,
                    Place {
                        scope: Scope::Month(m),
                        day: None,
                    },
                )?;
                id
            }
            _ => return Err(Error::Invalid(format!("suggestion inconnue : {key}"))),
        };
        self.dismiss(key)?;
        Ok(out)
    }
}
