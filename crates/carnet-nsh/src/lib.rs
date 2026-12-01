//! Carnet — vue de lecture (mois / jour) écrite une fois en Rust avec Native Shell (NSH) :
//! AppKit sur macOS, HTML/CSS + WebAssembly dans le navigateur. Les données et les vues viennent
//! de `carnet-core` (voir `model`).

pub mod model;

use carnet_core::Day;
use nsh_base::{button, theme};
use nsh_core::element::desktop::window as app_window;
use nsh_core::prelude::*;
use nsh_core::{AccessibilityCurrent, AccessibilityState, WebElement, platform::SizeClass};

use model::{DayRow, LineRow};

#[native_module("carnet/native")]
fn native(registry: &mut Registry) {
    registry.register::<App>();
}

/// La racine : la fenêtre sur les bureaux, la page sur le web.
#[component]
pub fn App() -> impl IntoElement {
    let selected = signal(model::initial_day());
    // Clavier (bureaux et navigateur) : ← → jour écrit voisin, Page ↑ / Page ↓ mois.
    on_key("left", move |_| {
        selected.update(|d| *d = model::shift_day(*d, false))
    });
    on_key("right", move |_| {
        selected.update(|d| *d = model::shift_day(*d, true))
    });
    on_key("pageup", move |_| {
        selected.update(|d| *d = model::shift_month(*d, false))
    });
    on_key("pagedown", move |_| {
        selected.update(|d| *d = model::shift_month(*d, true))
    });
    app_window().id("main").content(move || reader(selected))
}

fn reader(selected: Signal<Day>) -> impl IntoElement {
    let month = computed(move || selected.get().month());
    view()
        .flex_1()
        .bg(move || theme().background)
        .text_color(move || theme().foreground)
        .child(header(selected, month))
        .child(
            view()
                .web_element(WebElement::Main)
                .flex_1()
                .flex_row()
                // Téléphone (moins de 600 pt) : la liste des jours au-dessus de la page.
                .style_when(compact, |s| s.flex_col())
                .child(calendar(selected, month))
                .child(day_page(selected)),
        )
}

fn compact() -> bool {
    horizontal_size_class() == SizeClass::Compact
}

fn nav_button(
    label: &'static str,
    glyph: &'static str,
    on_press: impl Fn() + 'static,
) -> impl IntoElement {
    button()
        .accessibility_label(label)
        .on_press(on_press)
        .px_3()
        .py_1()
        .rounded(move || theme().radius)
        .border_1()
        .border_color(move || theme().border)
        .active(|s| s.opacity(0.6))
        .hover(|s| s.bg(move || theme().muted))
        .focus_visible(|s| s.outline(px(2.0)).outline_color(move || theme().ring))
        .child(text(glyph).text_color(move || theme().foreground))
}

fn header(selected: Signal<Day>, month: Memo<carnet_core::Month>) -> impl IntoElement {
    view()
        .web_element(WebElement::Header)
        .flex_row()
        .items_center()
        .gap_3()
        .px_4()
        .py_3()
        .border_b_1()
        .border_b_color(move || theme().border)
        .child(
            text("Carnet")
                .role(AccessibilityRole::Header)
                .accessibility_level(1_u32)
                .font_weight(FontWeight::SEMIBOLD)
                .text_lg()
                .flex_1(),
        )
        .child(nav_button("Mois précédent", "‹", move || {
            selected.update(|d| *d = model::shift_month(*d, false))
        }))
        .child(
            text(move || model::month_title(month.get()))
                .role(AccessibilityRole::Header)
                .accessibility_level(2_u32)
                .font_weight(FontWeight::MEDIUM)
                .w(px(170.0))
                .text_center(),
        )
        .child(nav_button("Mois suivant", "›", move || {
            selected.update(|d| *d = model::shift_month(*d, true))
        }))
}

fn calendar(selected: Signal<Day>, month: Memo<carnet_core::Month>) -> impl IntoElement {
    scroll()
        .w(px(300.0))
        .border_r_1()
        .border_r_color(move || theme().border)
        .style_when(compact, |s| {
            s.w_full()
                .max_h(px(220.0))
                .border_r(px(0.0))
                .border_b_1()
                .border_b_color(move || theme().border)
        })
        .child(
            view()
                .web_element(WebElement::Nav)
                .label("Jours écrits")
                .p_3()
                .gap_1()
                .child(view().web_element(WebElement::Ul).gap_1().child(each(
                    move || model::written_days(month.get()),
                    |r: &DayRow| r.day,
                    move |r, _| day_button(r, selected),
                )))
                .child(when(
                    move || model::written_days(month.get()).is_empty(),
                    || {
                        text("Aucune entrée ce mois-ci.")
                            .text_color(move || theme().muted_foreground)
                    },
                )),
        )
}

fn day_button(r: ReadSignal<DayRow>, selected: Signal<Day>) -> impl IntoElement {
    let is_current = move || selected.get() == r.get().day;
    view().web_element(WebElement::Li).child(
        // Un `view` pressable plutôt que `nsh_base::button()` : celui-ci n'a que `selected`, rendu en
        // `aria-selected` sur `role=button` sur le web (interdit, signalé par axe). Ici `aria-current="date"`.
        view()
            .role(AccessibilityRole::Button)
            .test_id("jour")
            .accessibility_state(move || AccessibilityState {
                current: is_current().then_some(AccessibilityCurrent::Date),
                ..Default::default()
            })
            .on_press(move || selected.set(r.get_untracked().day))
            .px_3()
            .py_2()
            .gap(px(2.0))
            .rounded(move || theme().radius)
            .hover(|s| s.bg(move || theme().muted))
            .style_when(is_current, |s| s.bg(move || theme().accent))
            .active(|s| s.opacity(0.7))
            .focus_visible(|s| s.outline(px(2.0)).outline_color(move || theme().ring))
            .child(text(move || r.get().title).font_weight(FontWeight::MEDIUM))
            .child(
                text(move || r.get().summary)
                    .text_sm()
                    .number_of_lines(1)
                    .text_color(move || theme().muted_foreground),
            ),
    )
}

fn day_page(selected: Signal<Day>) -> impl IntoElement {
    scroll().flex_1().child(
        view()
            .web_element(WebElement::Article)
            .p_5()
            .gap_3()
            .child(
                text(move || model::day_title(selected.get()))
                    .role(AccessibilityRole::Header)
                    .accessibility_level(2_u32)
                    .text_xl()
                    .font_weight(FontWeight::SEMIBOLD),
            )
            .child(lines(move || model::day_lines(selected.get())))
            .child(when(
                move || model::day_lines(selected.get()).is_empty(),
                || text("Rien d'écrit ce jour-là.").text_color(move || theme().muted_foreground),
            ))
            .child(when(
                move || !model::week_notes(selected.get()).is_empty(),
                move || {
                    view()
                        .web_element(WebElement::Section)
                        .gap_2()
                        .pt_4()
                        .child(
                            text("Notes de la semaine")
                                .role(AccessibilityRole::Header)
                                .accessibility_level(3_u32)
                                .font_weight(FontWeight::MEDIUM),
                        )
                        .child(lines(move || model::week_notes(selected.get())))
                },
            )),
    )
}

fn lines(rows: impl Fn() -> Vec<LineRow> + 'static) -> impl IntoElement {
    view().web_element(WebElement::Ul).gap_2().child(each(
        rows,
        |l: &LineRow| l.key.clone(),
        |l, _| line_row(l),
    ))
}

fn line_row(l: ReadSignal<LineRow>) -> impl IntoElement {
    let muted = move || {
        if l.get().muted {
            theme().muted_foreground
        } else {
            theme().foreground
        }
    };
    view()
        .web_element(WebElement::Li)
        .flex_row()
        .items_start()
        .gap_3()
        .child(
            // Le signe est décoratif : l'état est dit en mots juste après.
            text(move || l.get().glyph)
                .accessibility_elements_hidden(true)
                .w(px(14.0))
                .text_center()
                .font_weight(FontWeight::BOLD)
                .text_color(muted),
        )
        .child(when(
            move || l.get().time.is_some(),
            move || {
                text(move || l.get().time.unwrap_or_default())
                    .text_sm()
                    .text_color(move || theme().muted_foreground)
            },
        ))
        .child(
            text(move || {
                let l = l.get();
                if l.priority {
                    format!("{} !", l.text)
                } else {
                    l.text
                }
            })
            .flex_1()
            .text_color(muted)
            .style_when(move || l.get().struck, |s| s.line_through()),
        )
        .child(when(
            move || !l.get().status.is_empty(),
            move || {
                text(move || l.get().status)
                    .text_sm()
                    .italic()
                    .text_color(move || theme().muted_foreground)
            },
        ))
}
