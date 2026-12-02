use crate::{
    database_path, join,
    pairing::{Approve, Claim, Offer, Session},
    store::Store,
    sync,
};
use anyhow::{Context as _, Result};
use gpui::{
    component::{
        ActiveTheme, Disableable,
        button::Button,
        input::{Input, InputState},
    },
    prelude::*,
    *,
};
use qrcode::{Color, QrCode};
use std::sync::Arc;
use zeroize::Zeroizing;

enum Decision {
    Send(Arc<Approve>),
    Receive(Arc<Claim>),
}

impl Decision {
    fn code(&self) -> &str {
        match self {
            Self::Send(approve) => approve.code(),
            Self::Receive(claim) => claim.code(),
        }
    }
}

struct Sharing {
    link: Zeroizing<String>,
    qr: Arc<QrCode>,
}

impl Sharing {
    fn new(link: String) -> Result<Self> {
        let link = Zeroizing::new(link);
        let qr = Arc::new(
            QrCode::new(link.as_bytes()).context("Impossible de tracer le QR de l’invitation")?,
        );
        Ok(Self { link, qr })
    }

    fn qr(&self) -> impl IntoElement {
        let qr = self.qr.clone();
        let unit = 5.0;
        let side = px((qr.width() + 8) as f32 * unit);
        canvas(
            |_, _, _| {},
            move |bounds, (), window, _| {
                window.paint_quad(fill(bounds, white()));
                for y in 0..qr.width() {
                    for x in 0..qr.width() {
                        if qr[(x, y)] == Color::Dark {
                            let at = bounds.origin
                                + point(px((x + 4) as f32 * unit), px((y + 4) as f32 * unit));
                            window.paint_quad(fill(
                                Bounds::new(at, size(px(unit), px(unit))),
                                black(),
                            ));
                        }
                    }
                }
            },
        )
        .w(side)
        .h(side)
        .flex_shrink_0()
    }
}

struct Pairing {
    store: Entity<Store>,
    input: Entity<InputState>,
    focus: FocusHandle,
    executor: BackgroundExecutor,
    session: Arc<Session>,
    offering: bool,
    share: Option<Sharing>,
    decision: Option<Decision>,
    busy: bool,
    committing: bool,
    done: bool,
    status: String,
}

pub(crate) fn open(store: Entity<Store>, offering: bool, cx: &mut App) -> Result<()> {
    let options = WindowOptions {
        window_bounds: Some(WindowBounds::Windowed(Bounds::centered(
            None,
            size(px(520.), px(570.)),
            cx,
        ))),
        ..WindowOptions::default()
    };
    open_window(store, offering, options, cx)?;
    Ok(())
}

fn open_window(
    store: Entity<Store>,
    offering: bool,
    options: WindowOptions,
    cx: &mut App,
) -> Result<(AnyWindowHandle, Entity<Pairing>)> {
    gpui::open_window(options, cx, move |w, cx| {
        let view = cx.new(|cx| Pairing {
            store,
            input: cx.new(|cx| InputState::new(w, cx).placeholder("Lien d’invitation")),
            focus: cx.focus_handle(),
            executor: cx.background_executor().clone(),
            session: Arc::new(Session::default()),
            offering,
            share: None,
            decision: None,
            busy: false,
            committing: false,
            done: false,
            status: String::new(),
        });
        let weak = view.downgrade();
        w.on_window_should_close(cx, move |_, cx| {
            weak.upgrade().is_none_or(|v| !v.read(cx).committing)
        });
        view.update(cx, |v, cx| {
            if offering {
                v.focus.focus(w, cx);
                v.offer(w, cx);
            } else {
                v.input.read(cx).focus_handle(cx).focus(w, cx);
            }
        });
        view
    })
}

pub(crate) fn smoke(store: Entity<Store>, cx: &mut App) -> Result<()> {
    let (handle, view) = open_window(
        store,
        false,
        WindowOptions {
            show: false,
            focus: false,
            ..Default::default()
        },
        cx,
    )?;
    #[cfg(target_os = "macos")]
    crate::request_accessibility_tree();
    handle.update(cx, |_, w, cx| {
        assert_eq!(
            w.focused(cx),
            Some(view.read(cx).input.read(cx).focus_handle(cx))
        );
        w.draw(cx).clear(cx);
        #[cfg(target_os = "macos")]
        assert!(w.debug_a11y_tree_json().is_some_and(
            |tree| tree.contains("Lien d’invitation") && tree.contains("Ouvrir l’invitation")
        ));
        view.update(cx, |v, cx| {
            v.offering = true;
            v.share = Some(
                Sharing::new("https://carnet.example/carnet.html#invitation-test".into())
                    .expect("QR de recette"),
            );
            cx.notify();
        });
        w.draw(cx).clear(cx);
        #[cfg(target_os = "macos")]
        assert!(
            w.debug_a11y_tree_json()
                .is_some_and(|tree| tree.contains("Copier le lien"))
        );
        w.remove_window();
    })?;
    Ok(())
}

impl Drop for Pairing {
    fn drop(&mut self) {
        self.abort();
    }
}

impl Pairing {
    fn abort(&self) {
        self.session.stop();
        let session = self.session.clone();
        self.executor
            .spawn(async move {
                session.cleanup();
            })
            .detach();
    }

    fn begin(&mut self, message: &str, cx: &mut Context<Self>) {
        self.abort();
        self.session = Arc::new(Session::default());
        self.busy = true;
        self.status = message.into();
        cx.notify();
    }

    fn failed(&mut self, error: anyhow::Error, cx: &mut Context<Self>) {
        self.busy = false;
        self.committing = false;
        self.status = error.to_string();
        cx.notify();
    }

    fn compare(&mut self, choice: Decision, w: &mut Window, cx: &mut Context<Self>) {
        self.share = None;
        self.decision = Some(choice);
        self.status.clear();
        self.busy = false;
        self.focus.focus(w, cx);
        cx.notify();
    }

    fn offer(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        self.begin("Préparation de l’invitation…", cx);
        let session = self.session.clone();
        let executor = self.executor.clone();
        let prepare = executor.spawn({
            let session = session.clone();
            async move {
                let offer = Offer::start(&database_path()?, &session)?;
                let share = Sharing::new(offer.link())?;
                Ok::<_, anyhow::Error>((offer, share))
            }
        });
        cx.spawn_in(w, async move |this, cx| {
            let (offer, share) = match prepare.await {
                Ok(value) => value,
                Err(e) => {
                    let _ = this.update_in(cx, |v, _, cx| {
                        v.abort();
                        v.failed(e, cx);
                    });
                    return;
                }
            };
            if this
                .update_in(cx, |v, _, cx| {
                    v.share = Some(share);
                    v.status = "En attente de l’autre appareil…".into();
                    cx.notify();
                })
                .is_err()
            {
                return;
            }
            let result = executor.spawn(async move { offer.compare(&session) }).await;
            let _ = this.update_in(cx, |v, w, cx| match result {
                Ok(approve) => v.compare(Decision::Send(Arc::new(approve)), w, cx),
                Err(e) => {
                    v.share = None;
                    v.abort();
                    v.failed(e, cx);
                }
            });
        })
        .detach();
    }

    fn claim(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let link = Zeroizing::new(self.input.read(cx).value().trim().to_owned());
        self.begin("Ouverture de l’invitation…", cx);
        let session = self.session.clone();
        let task = self
            .executor
            .spawn(async move { Claim::start(&database_path()?, &link, &session) });
        cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| match result {
                Ok(claim) => {
                    v.input = cx.new(|cx| InputState::new(w, cx).placeholder("Lien d’invitation"));
                    v.compare(Decision::Receive(Arc::new(claim)), w, cx);
                }
                Err(e) => {
                    v.abort();
                    v.failed(e, cx);
                }
            });
        })
        .detach();
    }

    fn confirm(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let Some(decision) = &self.decision else {
            return;
        };
        self.busy = true;
        let session = self.session.clone();
        let executor = self.executor.clone();
        match decision {
            Decision::Send(approve) => {
                self.status = "Envoi des clés du carnet…".into();
                self.committing = true;
                let approve = approve.clone();
                let task = executor.spawn(async move { approve.send(&database_path()?, &session) });
                cx.spawn_in(w, async move |this, cx| {
                    let result = task.await;
                    let _ = this.update_in(cx, |v, _, cx| match result {
                        Ok(()) => v.complete("Les clés du carnet ont été envoyées.".into(), cx),
                        Err(e) => v.failed(e, cx),
                    });
                })
                .detach();
            }
            Decision::Receive(claim) => {
                self.status = "En attente de l’autre appareil…".into();
                let claim = claim.clone();
                let task = executor.spawn({
                    let claim = claim.clone();
                    let session = session.clone();
                    async move { claim.receive(&session) }
                });
                cx.spawn_in(w, async move |this, cx| {
                    let keys = match task.await {
                        Ok(keys) => keys,
                        Err(e) => {
                            let _ = this.update_in(cx, |v, _, cx| v.failed(e, cx));
                            return;
                        }
                    };
                    if this
                        .update_in(cx, |v, _, cx| {
                            v.committing = true;
                            v.status = "Liaison au carnet…".into();
                            cx.notify();
                        })
                        .is_err()
                    {
                        return;
                    }
                    let result = executor
                        .spawn(async move {
                            let path = database_path()?;
                            claim.install(&path, keys, &session)?;
                            Ok::<_, anyhow::Error>(sync::run(&path))
                        })
                        .await;
                    let _ = this.update_in(cx, |v, _, cx| match result {
                        Ok(sync_result) => {
                            let refresh = v.store.update(cx, |store, cx| {
                                let result = store.edit(|_| Ok(()));
                                cx.notify();
                                result
                            });
                            let status = match sync_result.map(|_| ()).and(refresh) {
                                Ok(_) => "Cet appareil est maintenant relié au carnet.".into(),
                                Err(e) => format!(
                                    "Cet appareil est relié. Synchronisation à reprendre. {e}"
                                ),
                            };
                            v.complete(status, cx);
                        }
                        Err(e) => v.failed(e, cx),
                    });
                })
                .detach();
            }
        }
        cx.notify();
    }

    fn complete(&mut self, status: String, cx: &mut Context<Self>) {
        self.busy = false;
        self.committing = false;
        self.done = true;
        self.decision = None;
        self.status = status;
        cx.notify();
    }
}

impl Render for Pairing {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let title = if self.offering {
            "Relier un autre appareil"
        } else {
            "Rejoindre par invitation"
        };
        w.set_window_title(&format!("{title} · Carnet"));
        let mut content = div().flex().flex_col().gap_3();
        if let Some(share) = &self.share {
            content = content
                .child("Scanne le QR avec l’appareil à relier ou copie le lien. L’invitation expire après cinq minutes.")
                .child(div().flex().justify_center().child(share.qr()))
                .child(Button::new("copier").label("Copier le lien").on_click(cx.listener(|v, _, _, cx| {
                    if let Some(share) = &v.share {
                        cx.write_to_clipboard(ClipboardItem::new_string(share.link.to_string()));
                        v.status = "Lien copié. En attente de l’autre appareil…".into();
                        cx.notify();
                    }
                })));
        } else if let Some(decision) = &self.decision {
            content = content
                .child("Compare ce code avec celui de l’autre appareil. Si les codes correspondent, confirme sur les deux appareils.")
                .child(div().flex().flex_col().items_center().gap_1().p_3().border_y_1().border_color(cx.theme().border)
                    .child("Code de vérification")
                    .child(div().text_3xl().font_weight(FontWeight::SEMIBOLD).child(decision.code().to_owned())))
                .child(Button::new("confirmer").label("Les codes correspondent").disabled(self.busy)
                    .on_click(cx.listener(|v, _, w, cx| v.confirm(w, cx))));
        } else if !self.done && !self.offering {
            content = content
                .child("Colle le lien affiché sur l’appareil déjà relié au carnet.")
                .child(
                    Input::new(&self.input)
                        .aria_label("Lien d’invitation")
                        .disabled(self.busy),
                )
                .child(
                    Button::new("ouvrir")
                        .label("Ouvrir l’invitation")
                        .disabled(self.busy)
                        .on_click(cx.listener(|v, _, w, cx| v.claim(w, cx))),
                )
                .child(
                    Button::new("phrase")
                        .label("Utiliser une phrase ou une clé de récupération…")
                        .disabled(self.busy)
                        .on_click(cx.listener(|v, _, w, cx| {
                            match join::open(v.store.clone(), cx) {
                                Ok(()) => w.remove_window(),
                                Err(e) => v.failed(e, cx),
                            }
                        })),
                );
        } else if !self.done && !self.busy {
            content = content.child(
                Button::new("renouveler")
                    .label("Créer une invitation")
                    .on_click(cx.listener(|v, _, w, cx| v.offer(w, cx))),
            );
        }
        div()
            .id("appairage")
            .track_focus(&self.focus)
            .size_full()
            .p_4()
            .overflow_y_scroll()
            .flex()
            .flex_col()
            .gap_4()
            .bg(cx.theme().background)
            .text_color(cx.theme().foreground)
            .on_key_down(cx.listener(|v, key: &KeyDownEvent, w, cx| {
                if key.keystroke.key == "escape" && !v.committing {
                    cx.stop_propagation();
                    w.remove_window();
                }
            }))
            .child(
                div()
                    .text_xl()
                    .font_weight(FontWeight::SEMIBOLD)
                    .child(title),
            )
            .child(content)
            .when(!self.status.is_empty(), |root| {
                root.child(self.status.clone())
            })
            .child(
                Button::new("fermer")
                    .label(if self.done { "Fermer" } else { "Annuler" })
                    .disabled(self.committing)
                    .on_click(|_, w, _| w.remove_window()),
            )
    }
}
