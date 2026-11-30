//! Données de la page Bilan, lues seulement à son ouverture. Une entrée déplacée
//! appartient à sa place actuelle et les jours sans humeur restent sans mesure.
use super::*;

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthActivity {
    done: usize,
    open: usize,
    events: usize,
    written_days: usize,
    moods: [u8; 5],
    texts: Vec<String>,
}

impl Notebook {
    pub fn month_activity(&self, month: Month) -> MonthActivity {
        self.refresh();
        let mut activity = MonthActivity::default();
        let mut days = HashSet::new();
        for entry in self.cache.borrow().values() {
            if entry.deleted_at.is_some() || entry.place.month() != Some(month) {
                continue;
            }
            match (entry.kind, entry.state) {
                (Kind::Task, State::Open) => activity.open += 1,
                (Kind::Task, State::Done) => activity.done += 1,
                (Kind::Event, _) => activity.events += 1,
                _ => {}
            }
            if let Some(day) = entry.place.day {
                days.insert(day);
            }
            activity.texts.push(entry.text.clone());
        }
        activity.written_days = days.len();
        for (_, level) in self.moods(month.first(), month.next().first().add_days(-1)) {
            activity.moods[usize::from(level - 1)] += 1;
        }
        activity
    }
}
