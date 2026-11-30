use crate::{
    archive::{digest, page_name},
    store::Store,
};
use anyhow::{Context, Result, bail, ensure};
use carnet_core::{Anchor, Day, Kind, NewEntry, Place, Scope};
use chrono::{Local, NaiveDateTime, TimeZone, Utc};
use rusqlite::params;
use std::{collections::BTreeMap, fs, path::Path};

fn text_value(s: &str) -> String {
    let mut out = String::new();
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            match chars.next() {
                Some('n' | 'N') => out.push('\n'),
                Some(c) => out.push(c),
                None => out.push('\\'),
            }
        } else {
            out.push(c)
        }
    }
    out
}
fn when(prop: &str, value: &str) -> Result<(Day, Option<String>)> {
    if value.len() == 8 {
        let d = chrono::NaiveDate::parse_from_str(value, "%Y%m%d")?;
        return Ok((d.to_string().parse()?, None));
    }
    let raw = value.trim_end_matches('Z');
    let t = NaiveDateTime::parse_from_str(raw, "%Y%m%dT%H%M%S")?;
    let tz = prop
        .split(';')
        .filter_map(|s| s.split_once('='))
        .find(|(k, _)| k.eq_ignore_ascii_case("TZID"));
    let wall = if value.ends_with('Z') {
        Utc.from_utc_datetime(&t)
            .with_timezone(&Local)
            .naive_local()
    } else if let Some((_, zone)) = tz {
        let zone = zone.trim_matches('"').parse::<chrono_tz::Tz>()?;
        zone.from_local_datetime(&t)
            .earliest()
            .context("Heure locale inexistante")?
            .with_timezone(&Local)
            .naive_local()
    } else {
        t
    };
    Ok((
        wall.date().to_string().parse()?,
        Some(wall.format("%H:%M").to_string()),
    ))
}
fn calendar(book: &mut carnet_core::Notebook, text: &str) -> Result<String> {
    ensure!(
        text.contains("BEGIN:VCALENDAR"),
        "Calendrier iCalendar absent"
    );
    let unfolded = text
        .replace("\r\n", "\n")
        .replace("\n ", "")
        .replace("\n\t", "");
    let mut props = BTreeMap::new();
    let (mut count, mut skipped, mut inside, mut nested) = (0, 0, false, 0);
    for line in unfolded.lines() {
        if line == "BEGIN:VEVENT" {
            props.clear();
            inside = true;
            nested = 0;
            continue;
        }
        if !inside {
            continue;
        }
        if line.starts_with("BEGIN:") {
            nested += 1;
            continue;
        }
        if nested > 0 {
            if line.starts_with("END:") {
                nested -= 1
            }
            continue;
        }
        if line == "END:VEVENT" {
            inside = false;
            if props.contains_key("RRULE")
                || props.contains_key("RECURRENCE-ID")
                || props.contains_key("RDATE")
            {
                skipped += 1;
                continue;
            }
            let Some(&(prop, raw)) = props.get("DTSTART") else {
                skipped += 1;
                continue;
            };
            let (day, time) = when(prop, raw)?;
            let title = props
                .get("SUMMARY")
                .map(|(_, v)| text_value(v))
                .unwrap_or_else(|| "Rendez-vous".into());
            let uid = props.get("UID").map(|(_, v)| *v).unwrap_or(&title);
            let key = format!("ics:{uid}:{day}");
            if book.is_dismissed(&key) {
                continue;
            }
            let text = match props.get("LOCATION") {
                Some((_, loc)) => format!("{title} — {}", text_value(loc)),
                None => title,
            };
            book.add(
                Place {
                    scope: Scope::Month(day.month()),
                    day: Some(day),
                },
                NewEntry {
                    kind: Some(Kind::Event),
                    text,
                    time,
                    ..Default::default()
                },
            )?;
            book.dismiss(&key)?;
            count += 1;
        } else if let Some((prop, raw)) = line.split_once(':') {
            props.insert(
                prop.split(';').next().unwrap().to_ascii_uppercase(),
                (prop, raw),
            );
        }
    }
    ensure!(!inside, "Événement incomplet");
    Ok(format!(
        "{count} rendez-vous importé(s), {skipped} événement(s) non pris en charge"
    ))
}
pub fn photo_format(bytes: &[u8]) -> Option<gpui_kit::ImageFormat> {
    use gpui_kit::ImageFormat as F;
    match imagesize::image_type(bytes).ok()? {
        imagesize::ImageType::Png => Some(F::Png),
        imagesize::ImageType::Jpeg => Some(F::Jpeg),
        imagesize::ImageType::Webp => Some(F::Webp),
        imagesize::ImageType::Gif => Some(F::Gif),
        _ => None,
    }
}
pub fn import(store: &mut Store, path: &Path, day: Day) -> Result<String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "carnet" | "zip" => {
            store.import_archive(path)?;
            Ok("Sauvegarde fusionnée".into())
        }
        "md" | "markdown" => {
            let text = fs::read_to_string(path)?;
            ensure!(!text.trim().is_empty(), "Document vide");
            store.edit(|b| {
                Ok(b.add(
                    Place::day(day),
                    NewEntry {
                        kind: Some(Kind::Note),
                        text,
                        ..Default::default()
                    },
                )?)
            })?;
            Ok("Note ajoutée".into())
        }
        "ics" => {
            let text = fs::read_to_string(path)?;
            store.edit(|b| calendar(b, &text))
        }
        "png" | "jpg" | "jpeg" | "gif" | "webp" => {
            let bytes = fs::read(path)?;
            ensure!(photo_format(&bytes).is_some(), "Format de photo inconnu");
            let size = imagesize::blob_size(&bytes)?;
            ensure!(size.width > 0 && size.height > 0, "Dimensions invalides");
            let sha = digest(&bytes);
            store.edit_page(&page_name(&format!("day:{day}")), |p, db| {
                db.execute(
                    "INSERT OR IGNORE INTO media VALUES(?,?)",
                    params![sha, bytes],
                )?;
                p.add_photo(
                    &sha,
                    size.width as f64 / size.height as f64,
                    true,
                    Anchor {
                        x: 80.,
                        y: 65.,
                        w: 640.,
                    },
                    0.,
                    1.,
                )?;
                Ok(())
            })?;
            Ok("Photo ajoutée au jour".into())
        }
        _ => bail!("Format de fichier non pris en charge : {ext}"),
    }
}
