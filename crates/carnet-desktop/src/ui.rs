use crate::{ExportFile, ImportFile, archive::page_name, files, ink::Ink, store::Store};
use anyhow::{Context as _, Result, ensure};
use carnet_core::{
    Day, Kind, NewEntry, Place, Scope, State,
    database::{DbField, FieldKind, MOODS, TRACKERS},
};
use carnet_theme::tokens;
use gpui::{
    component::{
        button::Button,
        input::{Input, InputEvent, InputState},
    },
    prelude::*,
    *,
};
use serde_json::Value;
use std::path::Path;
pub fn today() -> Day {
    chrono::Local::now()
        .date_naive()
        .to_string()
        .parse()
        .expect("date locale")
}
fn color(c: [f32; 4]) -> Rgba {
    Rgba {
        r: c[0],
        g: c[1],
        b: c[2],
        a: c[3],
    }
}
#[derive(Clone)]
enum Edit {
    New(Kind),
    Line(String),
    NewBase,
    NewField(FieldKind),
    Cell(String, String, FieldKind),
}
pub struct Desk {
    pub(crate) store: Entity<Store>,
    day: Day,
    base: Option<String>,
    offset: usize,
    all_suggestions: bool,
    editor: Entity<InputState>,
    edit: Edit,
    pub(crate) message: String,
    pub(crate) ink: Ink,
}
pub fn open(
    store: Entity<Store>,
    base: Option<String>,
    options: WindowOptions,
    cx: &mut App,
) -> Result<(AnyWindowHandle, Entity<Desk>)> {
    gpui::open_window(options, cx, |w, cx| {
        cx.new(|cx| Desk::new(store, base, w, cx))
    })
}
impl Desk {
    fn new(
        store: Entity<Store>,
        base: Option<String>,
        w: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        #[cfg(windows)]
        crate::windows_pen::attach(w);
        let editor = cx.new(|cx| InputState::new(w, cx));
        cx.subscribe_in(&editor, w, |this, _, ev, w, cx| {
            if matches!(ev, InputEvent::PressEnter { .. }) {
                this.submit(w, cx)
            }
        })
        .detach();
        cx.observe(&store, |this, _, cx| {
            this.refresh_art(cx);
            cx.notify()
        })
        .detach();
        let mut v = Self {
            store,
            day: today(),
            base,
            offset: 0,
            all_suggestions: false,
            editor,
            edit: Edit::New(Kind::Task),
            message: String::new(),
            ink: Ink::default(),
        };
        v.refresh_art(cx);
        v.editor.update(cx, |e, cx| e.focus(w, cx));
        v
    }
    fn refresh_art(&mut self, cx: &App) {
        if self.base.is_none()
            && let Err(e) = self.ink.load(self.store.read(cx), &self.page_key())
        {
            self.message = e.to_string()
        }
    }
    pub(crate) fn page_key(&self) -> String {
        page_name(&format!("day:{}", self.day))
    }
    fn change(&mut self, w: &mut Window, cx: &mut Context<Self>, edit: Edit, value: String) {
        self.edit = edit;
        self.editor.update(cx, |e, cx| {
            e.set_value(value, w, cx);
            e.focus(w, cx)
        });
        cx.notify();
    }
    fn can_leave(&mut self, cx: &mut Context<Self>) -> bool {
        if self.editor.read(cx).value().trim().is_empty() {
            return true;
        }
        self.message = "Enregistre ou annule la saisie en cours.".into();
        cx.notify();
        false
    }
    fn submit(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        let text = self.editor.read(cx).value().to_string();
        let day = self.day;
        let base = self.base.clone();
        let edit = self.edit.clone();
        let res = self.store.update(cx, |store, cx| {
            let res = store.edit(|b| {
                ensure!(
                    !text.trim().is_empty() || matches!(edit, Edit::Cell(..)),
                    "Saisis un texte"
                );
                match edit {
                    Edit::NewField(kind) => {
                        let id = carnet_core::id::Ulid::new(
                            chrono::Utc::now().timestamp_millis() as u64,
                            rand::random(),
                        )
                        .to_string();
                        b.db_field(
                            &base.context("Aucune base")?,
                            DbField {
                                id,
                                name: text,
                                kind,
                                choices: Vec::new(),
                                sources: Vec::new(),
                                target: String::new(),
                                operation: String::new(),
                            },
                        )?;
                    }
                    Edit::NewBase => {
                        let id = b.create_collection(text.trim())?;
                        b.enable_database(&id)?;
                        return Ok(Some(id));
                    }
                    Edit::New(kind) => {
                        ensure!(
                            !matches!(base.as_deref(), Some(MOODS | TRACKERS)),
                            "Choisis une cellule dans la base"
                        );
                        let place = base
                            .map(|id| Place {
                                scope: Scope::Collection(id),
                                day: None,
                            })
                            .unwrap_or(Place::day(day));
                        b.add(
                            place,
                            NewEntry {
                                kind: Some(kind),
                                text,
                                ..Default::default()
                            },
                        )?;
                    }
                    Edit::Line(id) => b.set_text(&id, &text)?,
                    Edit::Cell(row, key, kind) => {
                        let base = base.context("Aucune base")?;
                        let v = if text.trim().is_empty() {
                            Value::Null
                        } else {
                            match kind {
                                FieldKind::Number => serde_json::from_str(&text.replace(',', "."))?,
                                FieldKind::Date => {
                                    let (start, end) =
                                        text.split_once(" / ").unwrap_or((&text, ""));
                                    let mut date = serde_json::json!({"start":start.trim()});
                                    if !end.is_empty() {
                                        date["end"] = end.trim().into();
                                    }
                                    date
                                }
                                FieldKind::MultiChoice => Value::Array(
                                    text.split(',').map(|s| Value::from(s.trim())).collect(),
                                ),
                                _ => Value::String(text),
                            }
                        };
                        b.db_cell(&base, &row, &key, v)?;
                    }
                }
                Ok(None)
            });
            if res.is_ok() {
                cx.notify()
            }
            res
        });
        match res {
            Ok(new_base) => {
                self.message.clear();
                self.change(w, cx, Edit::New(Kind::Task), String::new());
                if let Some(id) = new_base {
                    self.open_base(id, cx)
                }
            }
            Err(e) => self.message = e.to_string(),
        }
        cx.notify();
    }
    fn open_base(&mut self, id: String, cx: &mut Context<Self>) {
        if let Err(e) = open(self.store.clone(), Some(id), WindowOptions::default(), cx) {
            self.message = e.to_string();
            cx.notify()
        }
    }
    fn navigate(&mut self, n: i64, w: &mut Window, cx: &mut Context<Self>) {
        if !self.can_leave(cx) {
            return;
        }
        self.ink.cancel();
        self.all_suggestions = false;
        self.day = if n == 0 {
            today()
        } else {
            self.day.add_days(n)
        };
        self.offset = 0;
        self.change(w, cx, Edit::New(Kind::Task), String::new());
        self.refresh_art(cx);
        cx.notify()
    }
    fn open_passphrase(&self, job: crate::passphrase::Job, cx: &mut Context<Self>) -> Result<()> {
        let host = cx.weak_entity();
        crate::passphrase::open(
            self.store.clone(),
            job,
            move |message, cx| {
                let _ = host.update(cx, |v, cx| v.report(Ok(Some(message)), cx));
            },
            cx,
        )
    }

    fn read_file(&mut self, path: &Path, cx: &mut Context<Self>) -> Result<String> {
        if matches!(
            path.extension()
                .and_then(|s| s.to_str())
                .map(str::to_ascii_lowercase)
                .as_deref(),
            Some("carnet" | "zip")
        ) && let Some(bytes) = crate::archive::sealed_payload(path)?
        {
            self.open_passphrase(crate::passphrase::Job::Import(bytes), cx)?;
            return Ok(String::new());
        }
        self.store.update(cx, |s, cx| {
            let msg = files::import(s, path, self.day)?;
            cx.notify();
            Ok(msg)
        })
    }
    fn choose(&mut self, export: bool, sealed: bool, cx: &mut Context<Self>) {
        if export {
            let picker = cx.prompt_for_new_path(
                &dirs::document_dir().unwrap_or_default(),
                Some(&format!(
                    "carnet-{}{}.carnet",
                    self.day,
                    if sealed { ".chiffree" } else { "" }
                )),
            );
            cx.spawn(async move |this, cx| {
                let result = async {
                    if let Some(mut path) = picker.await?? {
                        if path.extension().is_none() {
                            path.set_extension("carnet");
                        }
                        if sealed {
                            this.update(cx, |v, cx| {
                                v.open_passphrase(crate::passphrase::Job::Export(path), cx)
                            })??;
                            return Ok(None);
                        }
                        let missing = this.update(cx, |v, cx| {
                            v.store.update(cx, |s, _| s.export_archive(&path))
                        })??;
                        Ok::<_, anyhow::Error>(Some(crate::archive::report(
                            "Carnet exporté",
                            missing,
                        )))
                    } else {
                        Ok(None)
                    }
                }
                .await;
                let _ = this.update(cx, |v, cx| v.report(result, cx));
            })
            .detach();
        } else {
            let picker = cx.prompt_for_paths(PathPromptOptions {
                files: true,
                directories: false,
                multiple: false,
                prompt: Some("Importer dans Carnet".into()),
            });
            cx.spawn(async move |this, cx| {
                let result = async {
                    if let Some(path) = picker.await??.and_then(|v| v.into_iter().next()) {
                        Ok::<_, anyhow::Error>(Some(
                            this.update(cx, |v, cx| v.read_file(&path, cx))??,
                        ))
                    } else {
                        Ok(None)
                    }
                }
                .await;
                let _ = this.update(cx, |v, cx| v.report(result, cx));
            })
            .detach();
        }
    }
    fn report(&mut self, r: Result<Option<String>>, cx: &mut Context<Self>) {
        match r {
            Ok(Some(msg)) => self.message = msg,
            Err(e) => self.message = e.to_string(),
            Ok(None) => return,
        }
        cx.notify()
    }
    fn button(
        &self,
        id: impl Into<ElementId>,
        label: impl Into<SharedString>,
        cx: &Context<Self>,
        act: impl Fn(&mut Self, &mut Window, &mut Context<Self>) + 'static,
    ) -> Button {
        Button::new(id)
            .label(label)
            .on_click(cx.listener(move |v, _, w, cx| act(v, w, cx)))
    }
    fn day_rows(&self, cx: &Context<Self>) -> Div {
        let book = &self.store.read(cx).book;
        let mut list = div().flex().flex_col().gap_1();
        const PREVIEW: usize = 12;
        let limit = if self.all_suggestions {
            usize::MAX
        } else {
            PREVIEW
        };
        let view = book.day_view(self.day, today(), limit);
        for line in view.lines {
            let e = line.entry;
            let id = e.id.clone();
            let text = e.text.clone();
            let toggle = match (e.kind, e.state) {
                (_, State::Done) => "✓",
                (_, State::Cancelled) => "×",
                (Kind::Task, _) => "•",
                (Kind::Note, _) => "–",
                (Kind::Event, _) => "○",
            };
            let action = self
                .button(format!("etat-{id}"), toggle, cx, move |v, _, cx| {
                    let r = v.store.update(cx, |s, cx| {
                        s.edit(|b| {
                            let old = b.get(&id).context("Entrée absente")?;
                            Ok(b.set_state(
                                &id,
                                if old.state == State::Done {
                                    State::Open
                                } else {
                                    State::Done
                                },
                            )?)
                        })?;
                        cx.notify();
                        Ok(None)
                    });
                    v.report(r, cx)
                })
                .accessibility_label(format!("Changer l’état de {}", e.text));
            list = list.child(div().flex().items_center().gap_2().child(action).child(
                self.button(e.id.clone(), e.text, cx, move |v, w, cx| {
                    if v.can_leave(cx) {
                        v.change(w, cx, Edit::Line(e.id.clone()), text.clone())
                    }
                }),
            ));
        }
        let memories = view.memories.into_iter().flat_map(|memory| memory.suggestions);
        for suggestion in view.suggestions.into_iter().chain(memories) {
            let label = match &suggestion.time {
                Some(t) => format!("○  {t} · {}", suggestion.text),
                None => format!("○  {}", suggestion.text),
            };
            let mut row = div()
                .flex()
                .items_center()
                .gap_2()
                .child(div().text_color(color(tokens::PENCIL_LIGHT)).child(label));
            for (keep, action) in [(true, "Garder"), (false, "Écarter")] {
                let key = suggestion.key.clone();
                let day = self.day;
                row = row.child(
                    self.button(format!("{action}-{key}"), action, cx, move |v, _, cx| {
                        let r = v.store.update(cx, |s, cx| {
                            s.edit(|b| {
                                if keep {
                                    b.keep(&key, day)?;
                                } else {
                                    b.dismiss(&key)?;
                                }
                                Ok(())
                            })?;
                            cx.notify();
                            Ok(None)
                        });
                        v.report(r, cx)
                    })
                    .accessibility_label(format!("{action} {}", suggestion.text)),
                );
            }
            list = list.child(row);
        }
        if view.suggestion_count > PREVIEW {
            let count = view.suggestion_count - PREVIEW;
            let label = if self.all_suggestions {
                "Replier les propositions".into()
            } else if count == 1 {
                "Afficher une autre proposition".into()
            } else {
                format!("Afficher les {count} autres propositions")
            };
            list = list.child(self.button("suggestions-du-jour", label, cx, |v, _, cx| {
                v.all_suggestions = !v.all_suggestions;
                cx.notify();
            }));
        }
        list
    }
    fn table(&self, id: &str, cx: &Context<Self>) -> Div {
        let book = &self.store.read(cx).book;
        let mut list = div().flex().flex_col().gap_1();
        let Some(spec) = book.db_spec(id) else {
            return list.child("Base introuvable");
        };
        let q = spec
            .views
            .first()
            .map(|v| v.query.clone())
            .unwrap_or_default();
        let Ok(page) = book.db_query(id, &q, self.day.month(), self.offset, 40) else {
            return list.child("Vue indisponible");
        };
        let mut header = div().flex().gap_2().child(div().w(px(200.)).child("Titre"));
        for f in &spec.fields {
            header = header.child(div().w(px(145.)).child(f.name.clone()));
        }
        list = list.child(header);
        for row in page.rows {
            let rowid = row.id.clone();
            let title = row.title.clone();
            let mut cells = div().flex().gap_2().child(div().w(px(200.)).child(
                if matches!(id, MOODS | TRACKERS) {
                    div().child(title.clone()).into_any_element()
                } else {
                    self.button(
                        format!("titre-{rowid}"),
                        title.clone(),
                        cx,
                        move |v, w, cx| {
                            if v.can_leave(cx) {
                                v.change(w, cx, Edit::Line(rowid.clone()), title.clone())
                            }
                        },
                    )
                    .into_any_element()
                },
            ));
            for f in &spec.fields {
                let value = row.values.get(&f.id).cloned().unwrap_or(Value::Null);
                let label = match &value {
                    Value::Null => String::new(),
                    Value::String(s) => s.clone(),
                    v if f.kind == FieldKind::Date => {
                        let start = v["start"].as_str().unwrap_or("");
                        v["end"]
                            .as_str()
                            .map_or_else(|| start.into(), |end| format!("{start} / {end}"))
                    }
                    Value::Array(v) => v
                        .iter()
                        .filter_map(Value::as_str)
                        .collect::<Vec<_>>()
                        .join(", "),
                    v => v.to_string(),
                };
                let kind = f.kind.clone();
                let key = f.id.clone();
                let row = row.id.clone();
                let base = id.to_string();
                let editable = !matches!(
                    kind,
                    FieldKind::Created
                        | FieldKind::Modified
                        | FieldKind::Formula
                        | FieldKind::Person
                ) && !(matches!(id, MOODS | TRACKERS) && key == "day");
                let cell_name = format!("{} · {}", f.name, row);
                let field = if editable {
                    self.button(
                        format!("cell-{row}-{key}"),
                        if label.is_empty() {
                            "—".into()
                        } else {
                            label.clone()
                        },
                        cx,
                        move |v, w, cx| {
                            if kind == FieldKind::Checkbox {
                                let r = v.store.update(cx, |s, cx| {
                                    s.edit(|b| {
                                        Ok(b.db_cell(
                                            &base,
                                            &row,
                                            &key,
                                            Value::Bool(!value.as_bool().unwrap_or(false)),
                                        )?)
                                    })?;
                                    cx.notify();
                                    Ok(None)
                                });
                                v.report(r, cx);
                            } else if v.can_leave(cx) {
                                v.change(
                                    w,
                                    cx,
                                    Edit::Cell(row.clone(), key.clone(), kind.clone()),
                                    label.clone(),
                                )
                            }
                        },
                    )
                    .accessibility_label(cell_name)
                    .into_any_element()
                } else {
                    div().child(label).into_any_element()
                };
                cells = cells.child(div().w(px(145.)).child(field));
            }
            list = list.child(cells);
        }
        let mut pager = div().flex().gap_2();
        if self.offset > 0 {
            pager = pager.child(self.button("avant", "Lignes précédentes", cx, |v, _, cx| {
                v.offset = v.offset.saturating_sub(40);
                cx.notify()
            }))
        }
        if self.offset + 40 < page.total {
            pager = pager.child(self.button("apres", "Lignes suivantes", cx, |v, _, cx| {
                v.offset += 40;
                cx.notify()
            }))
        }
        list.child(pager)
    }
    pub fn smoke(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        self.editor
            .update(cx, |e, cx| e.set_value("Essai de Carnet", w, cx));
        self.submit(w, cx);
        assert!(self.message.is_empty(), "{}", self.message);
    }
    pub fn smoke_base(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        self.base = Some(MOODS.into());
        self.change(
            w,
            cx,
            Edit::Cell(self.day.to_string(), "mood".into(), FieldKind::Number),
            "4".into(),
        );
        self.submit(w, cx);
        assert!(self.message.is_empty(), "{}", self.message);
        assert_eq!(self.store.read(cx).book.mood(self.day), 4);
        cx.notify()
    }
}
impl Render for Desk {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let mut side = div()
            .w(px(196.))
            .flex_shrink_0()
            .p_3()
            .flex()
            .flex_col()
            .gap_2()
            .border_r_1()
            .border_color(color(tokens::LINE_LIGHT))
            .child(div().text_size(px(26.)).child("Carnet"))
            .child(self.button("nouveau", "Nouvelle fenêtre", cx, |v, _, cx| {
                if let Err(e) = open(v.store.clone(), None, Default::default(), cx) {
                    v.report(Err(e), cx)
                }
            }))
            .child(div().mt_4().child("Bases de données"));
        let mut names = vec![
            (TRACKERS.to_string(), "Suivis".to_string()),
            (MOODS.into(), "Humeur".into()),
        ];
        let book = &self.store.read(cx).book;
        names.extend(
            book.collections()
                .into_iter()
                .filter(|c| book.db_spec(&c.id).is_some())
                .map(|c| (c.id, c.name)),
        );
        let title = self
            .base
            .as_ref()
            .and_then(|b| names.iter().find(|(id, _)| id == b))
            .map(|(_, n)| n.clone())
            .unwrap_or_else(|| {
                let jours = [
                    "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche",
                ];
                let mois = [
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
                format!(
                    "{} {} {} {}",
                    jours[self.day.weekday() as usize],
                    self.day.d,
                    mois[self.day.m as usize - 1],
                    self.day.y
                )
            });
        for (id, name) in names {
            side = side.child(self.button(id.clone(), name, cx, move |v, _, cx| {
                v.open_base(id.clone(), cx)
            }))
        }
        side = side
            .child(self.button("creer", "Créer une base", cx, |v, w, cx| {
                if v.can_leave(cx) {
                    v.change(w, cx, Edit::NewBase, String::new())
                }
            }))
            .child(div().mt_4())
            .child(self.button("import", "Importer…", cx, |v, _, cx| {
                v.choose(false, false, cx)
            }))
            .child(self.button("export", "Exporter…", cx, |v, _, cx| {
                v.choose(true, false, cx)
            }));
        if crate::sync::linked(self.store.read(cx)) {
            side = side.child(self.button("appareils", "Appareils reliés…", cx, |v, _, cx| {
                if let Err(e) = crate::devices_ui::open(v.store.clone(), cx) {
                    v.report(Err(e), cx)
                }
            }));
            side = side.child(self.button(
                "inviter",
                "Relier un autre appareil…",
                cx,
                |v, _, cx| {
                    if let Err(e) = crate::pairing_ui::open(v.store.clone(), true, cx) {
                        v.report(Err(e), cx)
                    }
                },
            ));
            side = side.child(
                self.button("synchro", "Synchroniser maintenant", cx, |v, _, cx| {
                    v.message = "Synchronisation en cours…".into();
                    cx.notify();
                    let task = cx
                        .background_executor()
                        .spawn(async { crate::sync::run(&crate::database_path()?) });
                    cx.spawn(async move |this, cx| {
                        let result = task.await;
                        let _ = this.update(cx, |v, cx| {
                            let r = result.and_then(|n| {
                                v.store.update(cx, |s, cx| {
                                    s.refresh()?;
                                    cx.notify();
                                    Ok::<_, anyhow::Error>(())
                                })?;
                                Ok(Some(format!(
                                    "Synchronisé · {n} version(s) distante(s) reçue(s)"
                                )))
                            });
                            v.report(r, cx);
                        });
                    })
                    .detach();
                }),
            );
            side = side.child(self.button(
                "deconnecter",
                "Déconnecter cet appareil",
                cx,
                |v, _, cx| {
                    let r = v.store.update(cx, |s, cx| {
                        crate::sync::disconnect(&crate::database_path()?, s)?;
                        cx.notify();
                        Ok(Some(
                            "Appareil déconnecté. Le carnet reste disponible ici.".into(),
                        ))
                    });
                    v.report(r, cx);
                },
            ));
        } else {
            side = side.child(
                self.button("relier", "Relier cet appareil…", cx, |v, _, cx| {
                    if let Err(e) = crate::pairing_ui::open(v.store.clone(), false, cx) {
                        v.report(Err(e), cx)
                    }
                }),
            );
        }
        side = side.child(
            self.button("export-scelle", "Exporter chiffré…", cx, |v, _, cx| {
                v.choose(true, true, cx)
            }),
        );
        w.set_window_title(&format!("{title} · Carnet"));
        let mut content = div().p_4().flex_1().min_w_0().flex().flex_col().gap_3();
        let mut nav = div().flex().gap_2().items_center();
        if self.base.is_none() {
            nav = nav
                .child(
                    self.button("veille", "‹", cx, |v, w, cx| v.navigate(-1, w, cx))
                        .accessibility_label("Jour précédent"),
                )
                .child(self.button("auj", "Aujourd’hui", cx, |v, w, cx| v.navigate(0, w, cx)))
                .child(
                    self.button("demain", "›", cx, |v, w, cx| v.navigate(1, w, cx))
                        .accessibility_label("Jour suivant"),
                );
        }
        content = content.child(nav).child(
            div()
                .text_size(px(tokens::TEXT_TITLE_PX as f32))
                .child(title),
        );
        let label = match self.edit {
            Edit::NewField(_) => "Nom de la colonne",
            Edit::NewBase => "Nom de la base",
            Edit::Line(_) => "Modifier l’entrée",
            Edit::Cell(..) => "Valeur de la cellule",
            Edit::New(Kind::Note) => "Nouvelle note",
            Edit::New(Kind::Event) => "Nouvel événement",
            Edit::New(Kind::Task) => "Nouvelle tâche",
        };
        if self
            .base
            .as_deref()
            .is_some_and(|id| !matches!(id, MOODS | TRACKERS))
        {
            let mut fields = div().flex().gap_2();
            for (kind, name) in [
                (FieldKind::Text, "Colonne texte"),
                (FieldKind::Number, "Colonne nombre"),
                (FieldKind::Checkbox, "Colonne à cocher"),
            ] {
                fields = fields.child(self.button(name, name, cx, move |v, w, cx| {
                    if v.can_leave(cx) {
                        v.change(w, cx, Edit::NewField(kind.clone()), String::new())
                    }
                }));
            }
            content = content.child(fields);
        }
        if self.base.is_none() && matches!(self.edit, Edit::New(_)) {
            let mut kinds = div().flex().gap_2();
            for (k, name) in [
                (Kind::Task, "Tâche"),
                (Kind::Note, "Note"),
                (Kind::Event, "Événement"),
            ] {
                kinds = kinds.child(self.button(name, name, cx, move |v, _, cx| {
                    v.edit = Edit::New(k);
                    cx.notify()
                }));
            }
            content = content.child(kinds);
        }
        if !matches!(self.base.as_deref(), Some(MOODS | TRACKERS))
            || !matches!(self.edit, Edit::New(_))
        {
            content = content.child(div().text_sm().child(label)).child(
                div()
                    .flex()
                    .gap_2()
                    .child(Input::new(&self.editor).aria_label(label).flex_1())
                    .child(self.button("sauver", "Enregistrer", cx, |v, w, cx| v.submit(w, cx)))
                    .child(self.button("annuler", "Annuler", cx, |v, w, cx| {
                        v.change(w, cx, Edit::New(Kind::Task), String::new())
                    })),
            );
        }
        if !self.message.is_empty() {
            content = content.child(div().text_sm().child(self.message.clone()));
        }
        if !self.store.read(cx).book.writable() {
            content = content.child(div().text_sm().child("Carnet en lecture seule. Ce schéma demande une version plus récente de Carnet."));
        }
        let mut body = div().id("contenu").overflow_scroll().flex_1();
        body = if let Some(id) = &self.base {
            body.child(self.table(id, cx))
        } else {
            body.child(self.day_rows(cx)).child(self.drawing(cx))
        };
        div()
            .size_full()
            .flex()
            .bg(color(tokens::PAPER_LIGHT))
            .text_color(color(tokens::INK_LIGHT))
            .text_size(px(tokens::TEXT_BODY_PX as f32))
            .on_action(cx.listener(|v, _: &ImportFile, _, cx| v.choose(false, false, cx)))
            .on_action(cx.listener(|v, _: &ExportFile, _, cx| v.choose(true, false, cx)))
            .on_drop(cx.listener(|v, paths: &ExternalPaths, _, cx| {
                let mut reports = vec![];
                for p in paths.paths() {
                    reports.push(
                        v.read_file(p, cx)
                            .unwrap_or_else(|e| format!("{} · {e}", p.display())),
                    )
                }
                v.message = reports.join("\n");
                cx.notify()
            }))
            .child(div().id("navigation").overflow_y_scroll().child(side))
            .child(content.child(body))
    }
}
