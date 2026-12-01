use crate::{
    archive::{digest, page_name},
    store::Store,
};
use anyhow::{Result, bail, ensure};
use carnet_core::{Anchor, Day, Kind, NewEntry, Place};
use chrono::Local;
use rusqlite::params;
use std::{fs, path::Path};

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
            let zone = iana_time_zone::get_timezone()?;
            let today = Local::now().date_naive().to_string().parse()?;
            let plan = carnet_ical::parse(&text, today, &zone)?;
            store.edit(|b| {
                let r = b.apply_calendar(plan)?;
                Ok(format!(
                    "{} rendez-vous importé(s), {} série(s) au crayon, {} annulation(s) appliquée(s), {} déjà là, {} écarté(s)",
                    r.added, r.series, r.cancelled, r.already, r.skipped
                ))
            })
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
