//! Revue mensuelle. La décision et son effet sont écrits dans la même transaction.
//! Une clé par mois et par tâche permet à deux onglets de traiter des lignes différentes.
use super::*;

#[derive(Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Decision {
    Carry,
    Schedule(Day),
    Done,
    Cancel,
}

#[derive(Serialize, Deserialize)]
struct Receipt {
    decision: Decision,
    order: u64,
    from: Place,
    to: Place,
    token: String,
    previous: Option<String>,
    trail_len: usize,
}

impl Receipt {
    fn current(&self, e: &Entry, token: Option<&str>) -> bool {
        token == Some(self.token.as_str())
            && e.place == self.to
            && e.state == self.decision.state()
            && e.trail.len() == self.trail_len
    }
}

impl Decision {
    fn state(self) -> State {
        match self {
            Self::Done => State::Done,
            Self::Cancel => State::Cancelled,
            _ => State::Open,
        }
    }
}

#[derive(Serialize)]
pub struct ReviewTask {
    id: String,
    text: String,
    place: Place,
}

#[derive(Default, Serialize)]
pub struct Review {
    tasks: Vec<ReviewTask>,
    carried: usize,
    scheduled: usize,
    done: usize,
    cancelled: usize,
    undo: Option<Undo>,
}

#[derive(Serialize)]
pub struct Undo {
    id: String,
    token: String,
    #[serde(skip)]
    order: u64,
    text: String,
}

fn belongs(e: &Entry, month: Month) -> bool {
    e.kind == Kind::Task
        && e.state == State::Open
        && e.deleted_at.is_none()
        && match &e.place.scope {
            Scope::Day => e.place.day.is_some_and(|d| d.month() == month),
            Scope::Week(monday) => monday.month() == month,
            Scope::Month(m) => *m == month,
            Scope::Collection(_) => false,
        }
}

fn receipt<T: ReadTxn>(meta: &MapRef, txn: &T, key: &str) -> Option<Receipt> {
    serde_json::from_str(&get_str(meta, txn, key)?).ok()
}

impl Notebook {
    pub fn month_review(&self, month: Month) -> Review {
        self.refresh();
        let cache = self.cache.borrow();
        let txn = self.doc.transact();
        let mut view = Review::default();
        let prefix = format!("review:{month}:");
        let mut handled = HashSet::new();
        for (key, value) in self.meta.iter(&txn) {
            let Some(id) = key.strip_prefix(&prefix) else {
                continue;
            };
            let Some(e) = cache.get(id).filter(|e| e.deleted_at.is_none()) else {
                continue;
            };
            let Out::Any(Any::String(json)) = value else {
                continue;
            };
            let Ok(r) = serde_json::from_str::<Receipt>(&json) else {
                continue;
            };
            let token = Self::entry_map(&self.entries, &txn, id)
                .ok()
                .and_then(|m| get_str(&m, &txn, "reviewToken"));
            if r.current(e, token.as_deref()) {
                handled.insert(id.to_string());
                if view
                    .undo
                    .as_ref()
                    .is_none_or(|u| (u.order, &u.token) < (r.order, &r.token))
                {
                    view.undo = Some(Undo {
                        id: id.into(),
                        order: r.order,
                        token: r.token.clone(),
                        text: e.text.clone(),
                    });
                }
            } else if belongs(e, month) {
                continue;
            }
            match r.decision {
                Decision::Carry => view.carried += 1,
                Decision::Schedule(_) => view.scheduled += 1,
                Decision::Done => view.done += 1,
                Decision::Cancel => view.cancelled += 1,
            }
        }
        view.tasks = cache
            .values()
            .filter(|e| belongs(e, month) && !handled.contains(&e.id))
            .map(|e| ReviewTask {
                id: e.id.clone(),
                place: e.place.clone(),
                text: e.text.clone(),
            })
            .collect();
        view.tasks.sort_by(|a, b| a.id.cmp(&b.id));
        view
    }

    pub fn review_task(&mut self, month: Month, id: &str, decision: Decision) -> Result<(), Error> {
        let at = self.env.now_ms();
        let token = Ulid::new(at as u64, self.env.random()).to_string();
        let key = format!("review:{month}:{id}");
        self.write(|txn, entries, meta| {
            let m = Self::live_map(entries, txn, id)?;
            let e = read_entry(id, &m, txn).ok_or_else(|| Error::NotFound(id.into()))?;
            let previous = get_str(&m, txn, "reviewToken");
            if !belongs(&e, month)
                || receipt(meta, txn, &key).is_some_and(|r| r.current(&e, previous.as_deref()))
            {
                return Err(Error::Invalid(
                    "Cette tâche a déjà changé. Rouvre le point du mois.".into(),
                ));
            }
            let to = match decision {
                Decision::Carry => Place {
                    scope: Scope::Month(month.next()),
                    day: None,
                },
                Decision::Schedule(day) => Place::day(day),
                _ => e.place.clone(),
            };
            // Ordre causal même si deux décisions ont le même horodatage ou si l’horloge recule.
            let order = get_num(meta, txn, "reviewOrder").unwrap_or(0.0) as u64 + 1;
            let r = Receipt {
                order,
                decision,
                trail_len: e.trail.len() + usize::from(to != e.place),
                from: e.place,
                to,
                token,
                previous,
            };
            let json = serde_json::to_string(&r).map_err(|e| Error::Invalid(e.to_string()))?;
            match decision {
                Decision::Done => {
                    m.insert(txn, "state", "done");
                }
                Decision::Cancel => {
                    m.insert(txn, "state", "cancelled");
                }
                _ => move_in(
                    txn,
                    &m,
                    &r.from,
                    &r.to,
                    matches!(decision, Decision::Schedule(_)),
                    at,
                ),
            }
            meta.insert(txn, "reviewOrder", order as f64);
            m.insert(txn, "reviewToken", r.token);
            meta.insert(txn, key.as_str(), json);
            Ok(())
        })
    }

    pub fn undo_review(&mut self, month: Month, id: &str, token: &str) -> Result<(), Error> {
        let key = format!("review:{month}:{id}");
        let changed = || Error::Invalid("La tâche a changé depuis cette décision.".into());
        self.write(|txn, entries, meta| {
            let m = Self::live_map(entries, txn, id)?;
            let e = read_entry(id, &m, txn).ok_or_else(changed)?;
            let r = receipt(meta, txn, &key).ok_or_else(changed)?;
            if r.token != token || !r.current(&e, get_str(&m, txn, "reviewToken").as_deref()) {
                return Err(changed());
            }
            if r.from != r.to {
                let Some(Out::YArray(trail)) = m.get(txn, "trail") else {
                    return Err(changed());
                };
                if !e
                    .trail
                    .last()
                    .is_some_and(|d| d.from == r.from && d.to.as_ref() == Some(&r.to))
                {
                    return Err(changed());
                }
                trail.remove(txn, trail.len(txn) - 1);
                put_place(txn, &m, &r.from);
            }
            m.insert(txn, "state", "open");
            if let Some(previous) = r.previous {
                m.insert(txn, "reviewToken", previous);
            } else {
                m.remove(txn, "reviewToken");
            }
            meta.remove(txn, key.as_str());
            Ok(())
        })
    }
}
