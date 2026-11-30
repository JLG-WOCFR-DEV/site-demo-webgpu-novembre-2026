//! Essai P12 isolé. L’hôte fournit les cellules d’une vue Tableau et reçoit les modifications.
#![cfg(target_arch = "wasm32")]
use gpui_kit::{
    component::input::{Input, InputEvent, InputState},
    prelude::*,
    *,
};
use serde::Deserialize;
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
struct Column {
    id: String,
    name: String,
}
#[derive(Deserialize)]
struct Row {
    id: String,
    cells: Vec<String>,
}
#[derive(Deserialize)]
struct Data {
    columns: Vec<Column>,
    rows: Vec<Row>,
}
struct Table {
    data: Data,
    visible: BTreeMap<(usize, usize), Entity<InputState>>,
    change: js_sys::Function,
}
impl Render for Table {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let header = div().flex().children(
            self.data
                .columns
                .iter()
                .map(|col| div().w(px(230.)).child(col.name.clone())),
        );
        let rows = uniform_list(
            "lignes",
            self.data.rows.len(),
            cx.processor(|this, range: std::ops::Range<usize>, w, cx| {
                this.visible.retain(|(row, _), _| range.contains(row));
                range
                    .map(|i| {
                        let mut row = div().flex().h(px(38.));
                        for (j, col) in this.data.columns.iter().enumerate() {
                            let state = this.visible.entry((i, j)).or_insert_with(|| {
                                let state = cx.new(|cx| {
                                    InputState::new(w, cx)
                                        .default_value(this.data.rows[i].cells[j].clone())
                                });
                                cx.subscribe(&state, move |view, cell, event: &InputEvent, cx| {
                                    if matches!(event, InputEvent::Change) {
                                        let value = cell.read(cx).value().to_string();
                                        view.data.rows[i].cells[j] = value.clone();
                                        let _ = view.change.call3(
                                            &JsValue::NULL,
                                            &view.data.rows[i].id.clone().into(),
                                            &view.data.columns[j].id.clone().into(),
                                            &value.into(),
                                        );
                                    }
                                })
                                .detach();
                                state
                            });
                            row = row.child(
                                Input::new(state)
                                    .aria_label(format!("{} · ligne {}", col.name, i + 1))
                                    .w(px(230.)),
                            );
                        }
                        row
                    })
                    .collect::<Vec<_>>()
            }),
        )
        .flex_1();
        div()
            .size_full()
            .flex()
            .flex_col()
            .child(header)
            .child(rows)
    }
}
#[wasm_bindgen]
pub fn ouvrir(tableau: &str, police: Vec<u8>, change: js_sys::Function) -> Result<(), JsError> {
    let data: Data = serde_json::from_str(tableau)?;
    if data.columns.is_empty()
        || data
            .rows
            .iter()
            .any(|r| r.cells.len() != data.columns.len())
    {
        return Err(JsError::new("Tableau incomplet"));
    }
    gpui_platform::web_init();
    gpui_platform::single_threaded_web().run(move |cx| {
        cx.text_system()
            .add_fonts(vec![police.into()])
            .expect("police du tableau");
        gpui_kit::init(cx);
        gpui_kit::component::Theme::global_mut(cx).font_family = "Noto Sans".into();
        gpui_kit::open_window(WindowOptions::default(), cx, move |_, cx| {
            cx.new(|_| Table {
                data,
                visible: BTreeMap::new(),
                change,
            })
        })
        .expect("fenêtre de l’essai Tableau");
    });
    Ok(())
}
