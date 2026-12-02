//! `carnet-core` : le modèle, les règles et les vues de Carnet, sans E/S.
//!
//! Voir `ROADMAP_CARNET.md`, § 3.2 (modèle de données) et § 4.3 (tests de convergence).

pub mod calendar;
mod collection;
pub mod database;
pub mod date;
mod devices;
mod find;
pub mod id;
mod import;
mod mood;
pub mod notebook;
pub mod page;
mod prefs;
mod recurrence;
mod schema;
mod tracker;
pub mod view;
mod weather;

pub use collection::{Collection, CollectionView};
pub use date::{Day, Month};
pub use devices::{DeviceInfo, DeviceStream};
pub use find::{SearchFilter, SearchHit, YearMonth, YearView};
pub use import::ImportReport;
pub use notebook::{
    text_splice, Departure, Entry, Env, Error, Kind, NewEntry, Notebook, Place, Scope, State,
    SCHEMA, TRASH_MS,
};
pub use page::{Anchor, Item, Page};
pub use recurrence::{Every, Repeat, REPEATS_MAX};
pub use tracker::TrackerRow;
pub use view::{CalendarDay, DayView, Line, MonthView, Suggestion, SuggestionKind, WeekView};
pub use weather::Weather;
