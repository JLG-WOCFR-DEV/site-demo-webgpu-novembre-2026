//! Import ponctuel iCalendar. Les dates de la série sont calculées dans son fuseau,
//! puis figées dans celui du carnet au moment de l'import.
use carnet_core::{
    calendar::{CalendarImport, CalendarItem, Slot},
    notebook::Error,
    Day, Every, Kind, Repeat,
};
use chrono::{DateTime, NaiveDate, NaiveDateTime, TimeZone, Utc};
use ical::{property::Property, IcalParser};
use rrule::{RRule, RRuleSet, Tz, Unvalidated};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
struct Event {
    props: Vec<Property>,
    cancelled: bool,
}
fn prop<'a>(p: &'a [Property], name: &str) -> Option<&'a Property> {
    p.iter().find(|x| x.name.eq_ignore_ascii_case(name))
}
fn value<'a>(p: &'a [Property], name: &str) -> Option<&'a str> {
    prop(p, name)?.value.as_deref()
}
fn param<'a>(p: &'a Property, name: &str) -> Option<&'a str> {
    p.params
        .as_ref()?
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(name))?
        .1
        .first()
        .map(String::as_str)
}
fn text(s: &str) -> String {
    let mut result = String::new();
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        result.push(if c == '\\' {
            match chars.next() {
                Some('n' | 'N') => ' ',
                Some(c) => c,
                None => '\\',
            }
        } else {
            c
        });
    }
    result.trim().to_owned()
}
fn title(p: &[Property], parent: &[Property]) -> String {
    let field = |key| {
        value(p, key)
            .or_else(|| value(parent, key))
            .map(text)
            .filter(|s| !s.is_empty())
    };
    let name = field("SUMMARY").unwrap_or_else(|| "Rendez-vous".into());
    field("LOCATION").map_or(name.clone(), |loc| format!("{name} — {loc}"))
}
#[derive(Clone, Copy)]
struct Stamp {
    at: DateTime<Tz>,
    all_day: bool,
}
fn stamp(p: &Property, raw: &str, default: Tz) -> Option<Stamp> {
    let raw = raw.trim();
    let all_day = raw.len() == 8;
    let tz = if all_day || raw.ends_with('Z') {
        Tz::UTC
    } else if let Some(zone) = param(p, "TZID") {
        zone.parse::<chrono_tz::Tz>().ok()?.into()
    } else {
        default
    };
    let date = if all_day {
        NaiveDate::parse_from_str(raw, "%Y%m%d")
            .ok()?
            .and_hms_opt(0, 0, 0)?
    } else {
        let raw = raw.trim_end_matches('Z');
        let fmt = if raw.len() == 13 {
            "%Y%m%dT%H%M"
        } else {
            "%Y%m%dT%H%M%S"
        };
        NaiveDateTime::parse_from_str(raw, fmt).ok()?
    };
    Some(Stamp {
        at: tz.from_local_datetime(&date).earliest()?,
        all_day,
    })
}
impl Stamp {
    fn slot(self, device: Tz, token: i64, title: Option<String>) -> Option<Slot> {
        let local = self
            .at
            .with_timezone(&if self.all_day { Tz::UTC } else { device });
        Some(Slot {
            day: local.date_naive().to_string().parse().ok()?,
            time: (!self.all_day).then(|| local.format("%H:%M").to_string()),
            token,
            title,
        })
    }
}
fn start(p: &[Property], key: &str, tz: Tz) -> Option<Stamp> {
    let x = prop(p, key)?;
    stamp(x, x.value.as_deref()?, tz)
}
fn cancelled(p: &[Property]) -> bool {
    value(p, "STATUS").is_some_and(|s| s.eq_ignore_ascii_case("CANCELLED"))
}

fn slots(
    master: &[Property],
    exceptions: &[Event],
    first: Stamp,
    device: Tz,
    from: Day,
    to: Day,
) -> Option<Vec<Slot>> {
    let zone = first.at.timezone();
    let mut set = RRuleSet::new(first.at).rdate(first.at);
    for rule in master
        .iter()
        .filter(|x| x.name.eq_ignore_ascii_case("RRULE"))
    {
        let mut parts = Vec::new();
        let raw = rule.value.as_deref()?.to_ascii_uppercase();
        for part in raw.split(';') {
            let (key, val) = part.split_once('=')?;
            if (key == "FREQ" && !matches!(val, "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"))
                || matches!(key, "BYHOUR" | "BYMINUTE" | "BYSECOND")
            {
                return None;
            }
            if key == "UNTIL" {
                let end = stamp(rule, val, zone)?;
                parts.push(format!(
                    "UNTIL={}",
                    end.at.with_timezone(&Utc).format("%Y%m%dT%H%M%SZ")
                ));
            } else {
                parts.push(part.to_string());
            }
        }
        let rule = parts
            .join(";")
            .parse::<RRule<Unvalidated>>()
            .ok()?
            .validate(first.at)
            .ok()?;
        set = set.rrule(rule);
    }
    for p in master {
        let ex = p.name.eq_ignore_ascii_case("EXDATE");
        if !ex && !p.name.eq_ignore_ascii_case("RDATE") {
            continue;
        }
        for v in p.value.as_deref()?.split(',') {
            let when = stamp(p, v, zone)?.at;
            set = if ex {
                set.exdate(when)
            } else {
                set.rdate(when)
            };
        }
    }
    let bound = |day: Day| -> Option<DateTime<Tz>> {
        Tz::UTC
            .from_utc_datetime(
                &NaiveDate::parse_from_str(&day.to_string(), "%Y-%m-%d")
                    .ok()?
                    .and_hms_opt(0, 0, 0)?,
            )
            .into()
    };
    let instances = set
        .after(bound(from.add_days(-2))?)
        .before(bound(to.add_days(2))?)
        .all(1024);
    if instances.limited {
        return None;
    }
    let mut result = BTreeMap::new();
    // Une heure flottante conserve son identité quand le même fichier voyage entre appareils.
    let dtstart = prop(master, "DTSTART")?;
    let floating = !first.all_day
        && param(dtstart, "TZID").is_none()
        && !dtstart.value.as_deref()?.ends_with('Z');
    let identity = |at: DateTime<Tz>| {
        if floating {
            at.with_timezone(&zone).naive_local().and_utc().timestamp()
        } else {
            at.timestamp()
        }
    };
    for at in instances.dates {
        let token = identity(at);
        result.insert(
            token,
            Stamp {
                at,
                all_day: first.all_day,
            }
            .slot(device, token, None)?,
        );
    }
    for event in exceptions {
        let p = &event.props;
        let rid = prop(p, "RECURRENCE-ID")?;
        if param(rid, "RANGE").is_some() {
            return None;
        }
        let token = identity(start(p, "RECURRENCE-ID", zone)?.at);
        result.remove(&token);
        if !event.cancelled {
            let changed = start(p, "DTSTART", zone)?;
            let name = title(p, master);
            result.insert(token, changed.slot(device, token, Some(name))?);
        }
    }
    let mut result: Vec<_> = result
        .into_values()
        .filter(|s| s.day >= from && s.day <= to)
        .collect();
    result.sort_by_key(|s| (s.day, s.time.clone(), s.token));
    Some(result)
}

pub fn parse(input: &str, today: Day, timezone: &str) -> Result<CalendarImport, Error> {
    let device: Tz = timezone
        .parse::<chrono_tz::Tz>()
        .map_err(|_| Error::Invalid("Fuseau de l’appareil inconnu".into()))?
        .into();
    let mut groups: BTreeMap<String, Vec<Event>> = BTreeMap::new();
    let mut parsed = false;
    let mut result = CalendarImport::default();
    for calendar in IcalParser::new(input.trim_start_matches('\u{feff}').as_bytes()) {
        let calendar = calendar.map_err(|e| Error::Invalid(e.to_string()))?;
        parsed = true;
        let cancellation =
            value(&calendar.properties, "METHOD").is_some_and(|s| s.eq_ignore_ascii_case("CANCEL"));
        for ev in calendar.events {
            let p = ev.properties;
            let cancelled = cancellation || cancelled(&p);
            if cancelled && value(&p, "UID").is_none_or(str::is_empty) {
                result.skipped += 1;
                continue;
            }
            let uid = value(&p, "UID")
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
                .unwrap_or_else(|| {
                    format!(
                        "{}@{}",
                        value(&p, "SUMMARY").unwrap_or(""),
                        value(&p, "DTSTART").unwrap_or("")
                    )
                });
            groups.entry(uid).or_default().push(Event {
                cancelled,
                props: p,
            });
        }
    }
    if !parsed {
        return Err(Error::Invalid("Calendrier iCalendar absent".into()));
    }
    let from = today.add_days(-30);
    let to = Day::new(today.y + 1, today.m, today.d).unwrap_or_else(|_| Day {
        y: today.y + 1,
        m: 3,
        d: 1,
    });
    for (uid, events) in groups {
        let (mut masters, exceptions): (Vec<_>, Vec<_>) = events
            .into_iter()
            .partition(|ev| prop(&ev.props, "RECURRENCE-ID").is_none());
        let id = format!("ics-{:x}", Sha256::digest(uid.as_bytes()));
        if masters.is_empty() {
            let mut tokens = BTreeSet::new();
            for ev in exceptions {
                let rid = prop(&ev.props, "RECURRENCE-ID").unwrap();
                // Une identité flottante est enregistrée en heure civile, même en voyage.
                if ev.cancelled && param(rid, "RANGE").is_none() {
                    if let Some(stamp) = start(&ev.props, "RECURRENCE-ID", Tz::UTC) {
                        tokens.insert(stamp.at.timestamp());
                        continue;
                    }
                }
                result.skipped += 1;
            }
            if !tokens.is_empty() {
                result.items.push(CalendarItem::CancelDates { id, tokens });
            }
            continue;
        }
        if masters.len() != 1 {
            result.skipped += 1;
            continue;
        }
        let master = masters.pop().unwrap();
        if master.cancelled {
            result.items.push(CalendarItem::Cancel(id));
            continue;
        }
        let master = master.props;
        let Some(first) = start(&master, "DTSTART", device) else {
            result.skipped += 1;
            continue;
        };
        let name = title(&master, &[]);
        if prop(&master, "EXRULE").is_some() {
            result.skipped += 1;
            continue;
        }
        if prop(&master, "RRULE").is_none()
            && prop(&master, "RDATE").is_none()
            && prop(&master, "EXDATE").is_none()
            && exceptions.is_empty()
        {
            let Some(slot) = first.slot(device, first.at.timestamp(), None) else {
                result.skipped += 1;
                continue;
            };
            result.items.push(CalendarItem::Event {
                uid,
                text: name,
                slot,
            });
            continue;
        }
        let Some(dates) = slots(&master, &exceptions, first, device, from, to) else {
            result.skipped += 1;
            continue;
        };
        let rule = Repeat {
            id,
            entry: None,
            text: name,
            kind: Kind::Event,
            start: first.slot(device, first.at.timestamp(), None).unwrap().day,
            time: None,
            every: Every::Calendar,
            dates,
        };
        result.items.push(CalendarItem::Series { uid, rule });
    }
    Ok(result)
}
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(js_name=parseCalendar)]
pub fn parse_calendar(input: &str, today: &str, zone: &str) -> Result<String, JsError> {
    let plan = parse(input, today.parse()?, zone)?;
    Ok(serde_json::to_string(&plan)?)
}
