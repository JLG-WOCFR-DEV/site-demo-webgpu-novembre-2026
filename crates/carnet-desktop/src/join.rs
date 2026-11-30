use crate::{database_path, store::Store, sync};
use anyhow::Result;
use gpui::{
    component::{
        button::Button,
        input::{Input, InputState},
    },
    prelude::*,
    *,
};

struct Join {
    store: Entity<Store>,
    address: Entity<InputState>,
    code: Entity<InputState>,
    secret: Entity<InputState>,
    busy: bool,
    status: String,
}
pub fn open(store: Entity<Store>, cx: &mut App) -> Result<()> {
    gpui::open_window(WindowOptions::default(), cx, move |w, cx| {
        cx.new(|cx| Join {
            store,
            address: cx.new(|cx| InputState::new(w, cx).placeholder("https://carnet.example")),
            code: cx.new(|cx| InputState::new(w, cx).placeholder("Code du carnet")),
            secret: cx.new(|cx| {
                InputState::new(w, cx)
                    .masked(true)
                    .placeholder("Phrase ou clé de récupération")
            }),
            busy: false,
            status: String::new(),
        })
    })?;
    Ok(())
}
impl Join {
    fn join(&mut self, recover: bool, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        self.busy = true;
        self.status = "Connexion au relais…".into();
        cx.notify();
        let address = self.address.read(cx).value().trim().to_owned();
        let code = self.code.read(cx).value().trim().to_owned();
        let secret = self.secret.read(cx).value().to_string();
        let task = cx.background_executor().spawn(async move {
            let path = database_path()?;
            sync::join(&Store::open(&path)?, &address, &code, &secret, recover)?;
            sync::run(&path)
        });
        cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| {
                let refresh = v.store.update(cx, |s, cx| {
                    cx.notify();
                    s.edit(|_| Ok(()))
                });
                match result.and(refresh) {
                    Ok(()) => w.remove_window(),
                    Err(e) => {
                        v.status = e.to_string();
                        v.busy = false;
                        cx.notify();
                    }
                }
            });
        })
        .detach();
    }
}
impl Render for Join {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        w.set_window_title("Relier cet appareil · Carnet");
        div()
            .p_4()
            .flex()
            .flex_col()
            .gap_3()
            .child("Rejoindre un carnet et fusionner les deux copies")
            .child(Input::new(&self.address).aria_label("Adresse du relais"))
            .child(Input::new(&self.code).aria_label("Code du carnet"))
            .child(Input::new(&self.secret).aria_label("Phrase ou clé de récupération"))
            .child(
                Button::new("phrase")
                    .label("Relier avec la phrase")
                    .on_click(cx.listener(|v, _, w, cx| v.join(false, w, cx))),
            )
            .child(
                Button::new("recovery")
                    .label("Relier avec la clé de récupération")
                    .on_click(cx.listener(|v, _, w, cx| v.join(true, w, cx))),
            )
            .child(self.status.clone())
    }
}
