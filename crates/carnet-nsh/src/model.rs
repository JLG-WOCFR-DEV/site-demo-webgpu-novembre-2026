//! Ce que la vue montre, tiré de `carnet-core` : aucune règle du carnet n'est réécrite ici.
//!
//! Le core fournit le carnet (import v0, CRDT), les vues `month_view` / `day_view` / `week_view`,
//! l'ordre des lignes et les lignes « > » des entrées reportées. Ce module ne fait que la mise en
//! mots (titres en français, signes) : la même chose que `src/carnet/view.ts` côté web.

use std::cell::RefCell;

use carnet_core::{Day, Env, Kind, Line, Month, Notebook, Place, Scope, State};

/// Les données d'exemple, au format du stockage v0 du carnet web (`localStorage` `carnet.v0`).
pub const EXEMPLE: &str = include_str!("../data/carnet-exemple.json");

/// Horloge et aléa déterministes : la vue est en lecture seule, l'import n'a besoin que d'identifiants
/// de client stables.
struct ReadEnv {
    clock: f64,
    state: u128,
}

impl Env for ReadEnv {
    fn now_ms(&mut self) -> f64 {
        self.clock += 1.0;
        self.clock
    }
    fn random(&mut self) -> u128 {
        let mut x = self.state;
        x ^= x << 35;
        x ^= x >> 59;
        x ^= x << 23;
        self.state = x;
        x
    }
}

thread_local! {
    // Le carnet vit sur le fil du moteur NSH (un par surface, un par test headless).
    static CARNET: RefCell<Option<Notebook>> = const { RefCell::new(None) };
}

fn with_carnet<R>(f: impl FnOnce(&Notebook) -> R) -> R {
    CARNET.with(|c| {
        let mut c = c.borrow_mut();
        let nb = c.get_or_insert_with(|| {
            let mut nb = Notebook::new(
                7,
                Box::new(ReadEnv {
                    clock: 0.0,
                    state: 0x9E37_79B9_7F4A_7C15_F39C_C060_5CED_C834,
                }),
            );
            nb.import_v0(EXEMPLE).expect("données d'exemple lisibles");
            nb
        });
        f(nb)
    })
}

/// « Aujourd'hui » pour les suggestions du core (non montrées ici) : une date fixe garde la vue
/// déterministe d'un appareil à l'autre et dans les tests.
fn today() -> Day {
    Day::new(2026, 12, 1).expect("date valide")
}

const MOIS: [&str; 12] = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
];
const JOURS: [&str; 7] = [
    "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche",
];

fn cap(s: &str) -> String {
    let mut c = s.chars();
    c.next()
        .map(|f| f.to_uppercase().chain(c).collect())
        .unwrap_or_default()
}

pub fn month_title(m: Month) -> String {
    cap(&format!("{} {}", MOIS[(m.m - 1) as usize], m.y))
}

pub fn day_title(d: Day) -> String {
    cap(&format!(
        "{} {} {}",
        JOURS[d.weekday() as usize],
        d.d,
        MOIS[(d.m - 1) as usize]
    ))
}

fn short_place(p: &Place) -> String {
    match (&p.scope, p.day) {
        (_, Some(d)) => format!("{} {}", d.d, MOIS[(d.m - 1) as usize]),
        (Scope::Week(monday), None) => format!("semaine du {}", monday.d),
        (Scope::Month(m), None) => month_title(*m),
        _ => "une collection".to_owned(),
    }
}

/// Le signe d'une ligne, comme `glyphOf` dans `src/carnet/view.ts`.
pub fn glyph(l: &Line) -> &'static str {
    if l.departed_to.is_some() {
        return if l.scheduled { "<" } else { ">" };
    }
    match (l.entry.kind, l.entry.state) {
        (Kind::Event, _) => "○",
        (Kind::Note, _) => "–",
        (Kind::Task, State::Done) => "×",
        (Kind::Task, _) => "•",
    }
}

fn kind_label(k: Kind) -> &'static str {
    match k {
        Kind::Task => "tâche",
        Kind::Event => "événement",
        Kind::Note => "note",
    }
}

/// Une ligne prête à montrer.
#[derive(Clone, Debug, PartialEq)]
pub struct LineRow {
    pub key: String,
    pub glyph: &'static str,
    pub time: Option<String>,
    pub text: String,
    /// État dit en mots (« faite », « reportée au 5 nov. ») ; vide pour une ligne ouverte.
    pub status: String,
    pub struck: bool,
    pub muted: bool,
    pub priority: bool,
    /// Ce qu'un lecteur d'écran annonce pour la ligne entière.
    pub spoken: String,
}

fn row(l: &Line) -> LineRow {
    let e = &l.entry;
    let status = match (&l.departed_to, e.state) {
        (Some(to), _) => format!("reportée au {}", short_place(to)),
        (None, State::Done) if e.kind == Kind::Task => "faite".to_owned(),
        (None, State::Cancelled) => "annulée".to_owned(),
        _ => String::new(),
    };
    let mut spoken = kind_label(e.kind).to_owned();
    if e.priority {
        spoken.push_str(" prioritaire");
    }
    if let Some(t) = &e.time {
        spoken.push_str(&format!(", {t}"));
    }
    spoken.push_str(&format!(" : {}", e.text));
    if !status.is_empty() {
        spoken.push_str(&format!(" ({status})"));
    }
    LineRow {
        key: format!(
            "{}{}",
            if l.departed_to.is_some() {
                "parti:"
            } else {
                ""
            },
            e.id
        ),
        glyph: glyph(l),
        time: e.time.clone(),
        text: e.text.clone(),
        struck: e.state == State::Cancelled,
        muted: l.departed_to.is_some() || e.state != State::Open,
        priority: e.priority,
        status,
        spoken,
    }
}

/// Un jour écrit du mois, pour la liste de gauche.
#[derive(Clone, Debug, PartialEq)]
pub struct DayRow {
    pub day: Day,
    pub title: String,
    pub summary: String,
}

/// Les jours écrits d'un mois, d'après le calendrier de `month_view`.
pub fn written_days(m: Month) -> Vec<DayRow> {
    with_carnet(|nb| {
        nb.month_view(m, today())
            .calendar
            .into_iter()
            .filter(|c| c.count > 0)
            .map(|c| DayRow {
                day: c.day,
                title: day_title(c.day),
                summary: format!(
                    "{} {}{}",
                    c.count,
                    if c.count > 1 { "entrées" } else { "entrée" },
                    c.headline.map(|h| format!(" · {h}")).unwrap_or_default()
                ),
            })
            .collect()
    })
}

/// La page d'un jour : ses lignes, puis celles qui en sont parties (« > »).
pub fn day_lines(d: Day) -> Vec<LineRow> {
    with_carnet(|nb| {
        let v = nb.day_view(d, today(), 0);
        v.lines.iter().chain(v.departed.iter()).map(row).collect()
    })
}

/// Les notes de la semaine du jour.
pub fn week_notes(d: Day) -> Vec<LineRow> {
    with_carnet(|nb| nb.week_view(d, today()).notes.iter().map(row).collect())
}

/// Le jour montré au démarrage : le premier jour écrit du dernier mois écrit.
pub fn initial_day() -> Day {
    let last = with_carnet(|nb| {
        nb.all()
            .into_iter()
            .filter(|e| e.deleted_at.is_none())
            .filter_map(|e| e.place.day)
            .max()
    })
    .unwrap_or_else(today);
    first_written_or_first(last.month())
}

fn first_written_or_first(m: Month) -> Day {
    written_days(m).first().map(|r| r.day).unwrap_or(m.first())
}

/// Le mois d'avant / d'après : son premier jour écrit, sinon son premier jour.
pub fn shift_month(d: Day, forward: bool) -> Day {
    let m = d.month();
    first_written_or_first(if forward { m.next() } else { m.prev() })
}

/// Le jour écrit voisin dans le mois, ou le même jour au bord.
pub fn shift_day(d: Day, forward: bool) -> Day {
    let days = written_days(d.month());
    let next = if forward {
        days.iter().find(|r| r.day > d)
    } else {
        days.iter().rev().find(|r| r.day < d)
    };
    next.map(|r| r.day).unwrap_or(d)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Day {
        s.parse().unwrap()
    }

    #[test]
    fn titles_are_french() {
        assert_eq!(month_title(d("2026-11-05").month()), "Novembre 2026");
        assert_eq!(day_title(d("2026-11-05")), "Jeudi 5 novembre");
    }

    #[test]
    fn the_core_merges_the_migration_chain() {
        // a1 → a2 → a3 : une seule entrée, partie du 3 et du 4.
        let nov3 = day_lines(d("2026-11-03"));
        let parti = nov3
            .iter()
            .find(|l| l.text == "Rappeler le plombier")
            .unwrap();
        assert_eq!(parti.glyph, ">");
        assert_eq!(parti.status, "reportée au 5 novembre");
        let nov5 = day_lines(d("2026-11-05"));
        assert_eq!(
            nov5[0].time.as_deref(),
            Some("07:45"),
            "heure d'abord (ordre du core)"
        );
        assert!(nov5.iter().any(|l| l.glyph == "•" && l.priority));
        assert!(nov5.iter().any(|l| l.struck && l.status == "annulée"));
    }

    #[test]
    fn navigation_follows_written_days() {
        let start = initial_day();
        assert_eq!(start, d("2026-12-01"));
        assert_eq!(shift_month(start, false), d("2026-11-03"));
        assert_eq!(shift_day(d("2026-11-05"), true), d("2026-11-12"));
        assert_eq!(shift_day(d("2026-11-03"), false), d("2026-11-03"));
        assert_eq!(
            week_notes(d("2026-11-05"))[0].text,
            "Garder le jeudi soir libre"
        );
    }
}
