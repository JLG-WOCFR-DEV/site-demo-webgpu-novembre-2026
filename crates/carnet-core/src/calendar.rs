//! Résultat de la lecture d'un fichier iCalendar et application au document local.
use crate::{notebook::Error, Day, Every, Kind, NewEntry, Notebook, Place, Repeat, Scope};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use yrs::{Map, Out};
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct Slot {
    pub day: Day,
    pub time: Option<String>,
    /// Identité de l'occurrence d'origine, même si elle est déplacée.
    pub token: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

#[derive(Default, Debug, Serialize)]
pub struct CalendarReport {
    pub added: usize,
    pub series: usize,
    pub cancelled: usize,
    pub already: usize,
    pub skipped: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub enum CalendarItem {
    Event {
        uid: String,
        text: String,
        slot: Slot,
    },
    Series {
        uid: String,
        rule: Repeat,
    },
    Cancel(String),
    CancelDates {
        id: String,
        tokens: BTreeSet<i64>,
    },
}
#[derive(Default, Debug, Serialize, Deserialize)]
pub struct CalendarImport {
    pub items: Vec<CalendarItem>,
    pub skipped: usize,
}
impl Notebook {
    pub fn apply_calendar(&mut self, plan: CalendarImport) -> Result<CalendarReport, Error> {
        let mut existing: HashMap<_, _> = self
            .repeats()
            .into_iter()
            .map(|r| (r.id.clone(), r))
            .collect();
        let mut report = CalendarReport {
            skipped: plan.skipped,
            ..Default::default()
        };
        for item in plan.items {
            match item {
                CalendarItem::Cancel(id) => {
                    if existing.remove(&id).is_some() {
                        self.drop_repeat(&id)?;
                        report.cancelled += 1;
                    } else {
                        report.skipped += 1;
                    }
                }
                CalendarItem::CancelDates { id, tokens } => {
                    let Some(rule) = existing.get_mut(&id) else {
                        report.skipped += tokens.len();
                        continue;
                    };
                    let removed: BTreeSet<_> = rule
                        .dates
                        .iter()
                        .map(|s| s.token)
                        .filter(|token| tokens.contains(token))
                        .collect();
                    if !removed.is_empty() {
                        self.write(|txn, _, meta| {
                            let Some(Out::YMap(all)) = meta.get(txn, "repeats") else {
                                return Err(Error::NotFound(id.clone()));
                            };
                            for token in &removed {
                                all.insert(txn, format!("{id}:{token}"), true);
                            }
                            Ok(())
                        })?;
                        rule.dates.retain(|s| !removed.contains(&s.token));
                    }
                    report.cancelled += removed.len();
                    report.skipped += tokens.len() - removed.len();
                }
                CalendarItem::Event { uid, text, slot } => {
                    let key = format!("ics:{uid}:{}", slot.day);
                    if self.is_dismissed(&key) {
                        report.already += 1;
                        continue;
                    }
                    self.add_occurrence(
                        &key,
                        Place {
                            scope: Scope::Month(slot.day.month()),
                            day: Some(slot.day),
                        },
                        NewEntry {
                            kind: Some(Kind::Event),
                            text,
                            time: slot.time,
                            ..Default::default()
                        },
                    )?;
                    self.dismiss(&key)?;
                    report.added += 1;
                }
                CalendarItem::Series { uid, mut rule } => {
                    if rule.every != Every::Calendar {
                        return Err(Error::Invalid("Série d’agenda invalide".into()));
                    }
                    let id = rule.id.clone();
                    let original = rule.dates.len();
                    rule.dates
                        .retain(|d| !self.is_dismissed(&format!("ics:{uid}:{}", d.day)));
                    if rule.dates.is_empty() && !existing.contains_key(&id) {
                        if original > 0 {
                            report.already += 1
                        } else {
                            report.skipped += 1
                        }
                        continue;
                    }
                    if existing.get(&id) == Some(&rule) || self.is_dismissed(&format!("off:{id}")) {
                        report.already += 1;
                        continue;
                    }
                    if !existing.contains_key(&id) && existing.len() >= crate::REPEATS_MAX {
                        report.skipped += 1;
                        continue;
                    }
                    self.save_repeat(&rule)?;
                    existing.insert(id, rule);
                    report.series += 1;
                }
            }
        }
        Ok(report)
    }
}
