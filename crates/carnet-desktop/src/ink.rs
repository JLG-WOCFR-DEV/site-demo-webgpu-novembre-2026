use crate::{
    files::photo_format,
    store::{Store, load_page},
    ui::Desk,
};
use anyhow::Result;
use carnet_core::{Anchor, Item};
use gpui::{prelude::*, *};
use rusqlite::OptionalExtension;
use std::{cell::Cell, rc::Rc, sync::Arc};

#[derive(Clone)]
struct Stroke {
    mesh: Vec<f32>,
    anchor: Anchor,
    color: Rgba,
}
#[derive(Default)]
pub struct Ink {
    bounds: Rc<Cell<Bounds<Pixels>>>,
    strokes: Rc<Vec<Stroke>>,
    photos: Vec<Arc<Image>>,
    points: Vec<f32>,
    width: f32,
    pressure: f32,
}
impl Ink {
    pub fn cancel(&mut self) {
        self.points.clear();
        self.pressure = 0.5;
    }
    pub fn load(&mut self, store: &Store, key: &str) -> Result<()> {
        self.photos.clear();
        let mut strokes = Vec::new();
        for item in load_page(&store.db, key)?.items() {
            match item {
                Item::Stroke {
                    tool,
                    color,
                    width,
                    anchor,
                    points,
                    ..
                } => {
                    let tool = match tool.as_str() {
                        "crayon" => 1,
                        "surligneur" => 2,
                        _ => 0,
                    };
                    let mut color = Rgba::try_from(color.as_str()).unwrap_or(rgb(0x1d2840));
                    color.a *= match tool {
                        1 => 0.72,
                        2 => 0.32,
                        _ => 1.,
                    };
                    strokes.push(Stroke {
                        mesh: presse_rs::mesh::stroke(&points, width as f32, tool),
                        anchor,
                        color,
                    });
                }
                Item::Photo { sha, .. } => {
                    let bytes: Option<Vec<u8>> = store
                        .db
                        .query_row("SELECT bytes FROM media WHERE sha=?", [sha], |r| r.get(0))
                        .optional()?;
                    if let Some((bytes, format)) =
                        bytes.and_then(|b| photo_format(&b).map(|f| (b, f)))
                    {
                        self.photos.push(Arc::new(Image::from_bytes(format, bytes)));
                    }
                }
                _ => {}
            }
        }
        self.strokes = Rc::new(strokes);
        Ok(())
    }
    fn sample(&mut self, pos: Point<Pixels>, w: &Window) {
        let bounds = self.bounds.get();
        let scale = self.width / f32::from(bounds.size.width).max(1.);
        let xy = pos - bounds.origin;
        self.points.extend_from_slice(&[
            f32::from(xy.x) * scale,
            f32::from(xy.y) * scale,
            tablet_pressure(w).unwrap_or(self.pressure),
        ]);
    }
}
#[cfg(target_os = "macos")]
fn tablet_pressure(_w: &Window) -> Option<f32> {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSApplication, NSEventSubtype, NSEventType};
    let ev = NSApplication::sharedApplication(MainThreadMarker::new()?).currentEvent()?;
    if ev.r#type() == NSEventType::TabletPoint || ev.subtype() == NSEventSubtype::TabletPoint {
        Some(ev.pressure().clamp(0., 1.))
    } else {
        None
    }
}
#[cfg(windows)]
use crate::windows_pen::pressure as tablet_pressure;
#[cfg(not(any(windows, target_os = "macos")))]
fn tablet_pressure(_w: &Window) -> Option<f32> {
    None
}
fn paint(stroke: &Stroke, bounds: Bounds<Pixels>, w: &mut Window) {
    if stroke.mesh.is_empty() || stroke.anchor.w <= 0. {
        return;
    }
    let scale = f32::from(bounds.size.width) / stroke.anchor.w as f32;
    let xy = |x: f32, y: f32| {
        bounds.origin
            + point(
                px((x + stroke.anchor.x as f32) * scale),
                px((y + stroke.anchor.y as f32) * scale),
            )
    };
    let mut path = gpui::Path::new(xy(stroke.mesh[0], stroke.mesh[1]));
    let uv = point(0., 1.);
    for [x1, y1, x2, y2, x3, y3] in stroke.mesh.as_chunks::<6>().0 {
        path.push_triangle((xy(*x1, *y1), xy(*x2, *y2), xy(*x3, *y3)), (uv, uv, uv));
    }
    w.paint_path(path, stroke.color);
}
impl Desk {
    fn finish_stroke(&mut self, cx: &mut Context<Self>) {
        let points = std::mem::take(&mut self.ink.points);
        if points.is_empty() {
            return;
        }
        let width = self.ink.width as f64;
        let key = self.page_key();
        let r = self.store.update(cx, |s, cx| {
            s.edit_page(&key, |p, _| {
                p.add_stroke(
                    "encre",
                    "#1d2840",
                    2.,
                    Anchor {
                        x: 0.,
                        y: 0.,
                        w: width,
                    },
                    &points,
                )?;
                Ok(())
            })?;
            cx.notify();
            Ok::<_, anyhow::Error>(())
        });
        if let Err(e) = r {
            self.message = e.to_string()
        }
        cx.notify();
    }
    pub fn drawing(&self, cx: &Context<Self>) -> Div {
        let bounds = self.ink.bounds.clone();
        let strokes = self.ink.strokes.clone();
        let current = Stroke {
            mesh: presse_rs::mesh::stroke(&self.ink.points, 2., 0),
            anchor: Anchor {
                x: 0.,
                y: 0.,
                w: self.ink.width as f64,
            },
            color: rgb(0x1d2840),
        };
        let pad = div()
            .id("dessin")
            .relative()
            .overflow_hidden()
            .h(px(230.))
            .border_1()
            .border_color(rgb(0xd6d2c8))
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(|v, ev: &MouseDownEvent, w, cx| {
                    v.ink.cancel();
                    v.ink.width = f32::from(v.ink.bounds.get().size.width).max(1.);
                    v.ink.sample(ev.position, w);
                    cx.notify()
                }),
            )
            .on_mouse_pressure(cx.listener(|v, ev: &MousePressureEvent, _, _| {
                v.ink.pressure = ev.pressure.clamp(0., 1.)
            }))
            .on_mouse_move(cx.listener(|v, ev: &MouseMoveEvent, w, cx| {
                if ev.dragging() && !v.ink.points.is_empty() {
                    v.ink.sample(ev.position, w);
                    cx.notify()
                }
            }))
            .on_mouse_up(
                MouseButton::Left,
                cx.listener(|v, _, _, cx| v.finish_stroke(cx)),
            )
            .on_mouse_up_out(
                MouseButton::Left,
                cx.listener(|v, _, _, cx| v.finish_stroke(cx)),
            )
            .child(
                canvas(
                    move |b, _, _| bounds.set(b),
                    move |b, (), w, _| {
                        for stroke in strokes.iter() {
                            paint(stroke, b, w)
                        }
                        paint(&current, b, w)
                    },
                )
                .size_full(),
            );
        div()
            .mt_4()
            .flex()
            .flex_col()
            .gap_2()
            .child("Dessin du jour")
            .child(pad)
            .children(self.ink.photos.iter().map(|p| {
                img(p.clone())
                    .w(px(144.))
                    .h(px(108.))
                    .object_fit(ObjectFit::Contain)
            }))
    }
}
