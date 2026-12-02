mod vault;

use crate::{database_path, rotation, store::Store, sync};
use anyhow::Result;
use carnet_core::DeviceInfo;
use carnet_sync::{device::hex, keys::Id};
use chrono::{Local, TimeZone};
use gpui::{
    component::{
        ActiveTheme, Disableable,
        button::Button,
        input::{Input, InputState},
    },
    prelude::*,
    *,
};
use std::collections::BTreeMap;

struct Devices {
    store: Entity<Store>,
    input: Entity<InputState>,
    identity: (Id, Id),
    activity: BTreeMap<String, i64>,
    status: String,
    busy: bool,
    vault: vault::Vault,
    _observe: Subscription,
}

pub(crate) fn open(store: Entity<Store>, cx: &mut App) -> Result<()> {
    let link = sync::load(store.read(cx))?;
    let identity = (link.nb, link.device_id());
    let name = store
        .read(cx)
        .book
        .devices(&hex(&identity.0))
        .into_iter()
        .find(|device| device.id == hex(&identity.1))
        .and_then(|device| device.name);
    let options = WindowOptions {
        window_bounds: Some(WindowBounds::Windowed(Bounds::centered(
            None,
            size(px(500.), px(480.)),
            cx,
        ))),
        ..WindowOptions::default()
    };
    open_window(store, identity, name, options, cx)?;
    Ok(())
}

fn open_window(
    store: Entity<Store>,
    identity: (Id, Id),
    name: Option<String>,
    options: WindowOptions,
    cx: &mut App,
) -> Result<(AnyWindowHandle, Entity<Devices>)> {
    let update_activity = options.show;
    gpui::open_window(options, cx, move |w, cx| {
        let view = cx.new(|cx| {
            let input = cx.new(|cx| InputState::new(w, cx).default_value(name.unwrap_or_default()));
            input.read(cx).focus_handle(cx).focus(w, cx);
            let observer = cx.observe(&store, |_, _, cx| cx.notify());
            Devices {
                store,
                input,
                identity,
                activity: BTreeMap::new(),
                status: String::new(),
                busy: false,
                vault: vault::Vault::new(cx),
                _observe: observer,
            }
        });
        if update_activity {
            view.update(cx, |v, cx| {
                v.refresh(w, cx);
                v.check_vault(w, cx);
            });
        }
        let weak = view.downgrade();
        w.on_window_should_close(cx, move |_, cx| {
            weak.upgrade().is_none_or(|v| !v.read(cx).vault.working)
        });
        view
    })
}

pub(crate) fn smoke(store: Entity<Store>, cx: &mut App) -> Result<()> {
    let options = WindowOptions {
        show: false,
        focus: false,
        ..Default::default()
    };
    let (window, view) = open_window(
        store,
        ([0; 16], [1; 16]),
        Some("Bureau".into()),
        options,
        cx,
    )?;
    #[cfg(target_os = "macos")]
    crate::request_accessibility_tree();
    window.update(cx, |_, w, cx| {
        assert_eq!(
            w.focused(cx),
            Some(view.read(cx).input.read(cx).focus_handle(cx))
        );
        w.draw(cx).clear(cx);
        #[cfg(target_os = "macos")]
        assert!(w.debug_a11y_tree_json().is_some_and(
            |tree| tree.contains("Nom de cet appareil") && tree.contains("Enregistrer le nom")
        ));
        vault::smoke(&view, w, cx);
        w.remove_window();
    })?;
    Ok(())
}

impl Devices {
    fn refresh(&self, w: &mut Window, cx: &mut Context<Self>) {
        let Ok(link) = sync::load(self.store.read(cx)) else {
            return;
        };
        if (link.nb, link.device_id()) != self.identity {
            return;
        }
        let task = cx
            .background_executor()
            .spawn(async move { sync::device_activity(&link) });
        cx.spawn_in(w, async move |this, cx| {
            if let Ok(activity) = task.await {
                let _ = this.update_in(cx, |v, _, cx| {
                    v.activity = activity;
                    cx.notify();
                });
            }
        })
        .detach();
    }

    fn save(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let name = self.input.read(cx).value().trim().to_owned();
        let identity = self.identity;
        self.busy = true;
        self.status.clear();
        cx.notify();
        let task = cx
            .background_executor()
            .spawn(async move { sync::rename_device(&database_path()?, Some(identity), &name) });
        cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| {
                v.busy = false;
                let result = result.and_then(|()| {
                    v.store.update(cx, |s, cx| {
                        s.refresh()?;
                        cx.notify();
                        Ok(())
                    })
                });
                match result {
                    Ok(()) => {
                        v.status = "Nom enregistré.".into();
                        let task = cx
                            .background_executor()
                            .spawn(async { sync::run(&database_path()?) });
                        cx.spawn_in(w, async move |this, cx| {
                            if task.await.is_ok() {
                                let _ = this.update_in(cx, |v, w, cx| {
                                    v.store.update(cx, |s, cx| {
                                        let _ = s.refresh();
                                        cx.notify();
                                    });
                                    v.refresh(w, cx);
                                });
                            }
                        })
                        .detach();
                    }
                    Err(error) => v.status = error.to_string(),
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn row(&self, mut device: DeviceInfo, local: bool, cx: &Context<Self>) -> Div {
        let name = device.name.take().unwrap_or_else(|| {
            if local {
                "Cet appareil".into()
            } else {
                format!("Appareil {}", device.id[..6].to_uppercase())
            }
        });
        let last = device
            .streams
            .iter()
            .filter_map(|s| self.activity.get(&s.id))
            .max()
            .and_then(|&time| Local.timestamp_millis_opt(time).single());
        let date = last.map_or_else(
            || "Date d’écriture inconnue".to_owned(),
            |d| format!("Dernière écriture · {}", d.format("%d/%m/%Y · %H:%M")),
        );
        div()
            .flex()
            .flex_col()
            .gap_1()
            .py_2()
            .border_b_1()
            .border_color(cx.theme().border)
            .child(div().font_weight(FontWeight::SEMIBOLD).child(name.clone()))
            .when(local && name != "Cet appareil", |row| {
                row.child("Cet appareil")
            })
            .child(
                div()
                    .text_sm()
                    .text_color(cx.theme().muted_foreground)
                    .child(date),
            )
    }
}

impl Render for Devices {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        w.set_window_title("Appareils reliés · Carnet");
        let root = div()
            .id("appareils-relies")
            .size_full()
            .p_4()
            .overflow_y_scroll()
            .flex()
            .flex_col()
            .gap_3()
            .bg(cx.theme().background)
            .text_color(cx.theme().foreground)
            .on_key_down(cx.listener(|v, key: &KeyDownEvent, w, cx| {
                if key.keystroke.key == "escape" {
                    cx.stop_propagation();
                    if v.vault.form.is_some() {
                        v.cancel_vault(w, cx);
                    } else {
                        w.remove_window();
                    }
                }
            }));
        if self.vault.form.is_some() {
            return root.child(self.vault_form(cx));
        }
        let id = hex(&self.identity.1);
        let mut devices = self.store.read(cx).book.devices(&hex(&self.identity.0));
        if !devices.iter().any(|device| device.id == id) {
            devices.push(DeviceInfo {
                id: id.clone(),
                ..DeviceInfo::default()
            });
        }
        devices.sort_by_key(|device| device.id != id);
        let list = devices
            .into_iter()
            .map(|device| {
                let local = device.id == id;
                self.row(device, local, cx)
            })
            .collect::<Vec<_>>();
        root
            .child(
                div()
                    .text_xl()
                    .font_weight(FontWeight::SEMIBOLD)
                    .child("Appareils reliés"),
            )
            .child(div().flex().flex_col().children(list))
            .child("Nom de cet appareil")
            .child(
                Input::new(&self.input)
                    .aria_label("Nom de cet appareil")
                    .disabled(self.busy),
            )
            .child(
                Button::new("nom-appareil")
                    .label("Enregistrer le nom")
                    .disabled(self.busy)
                    .on_click(cx.listener(|v, _, w, cx| v.save(w, cx))),
            )
            .when(!self.status.is_empty(), |root| {
                root.child(self.status.clone())
            })
            .child(self.vault_controls(cx))
            .child(
                Button::new("fermer-appareils")
                    .label("Fermer")
                    .on_click(|_, w, _| w.remove_window()),
            )
    }
}
