use crate::{
    archive::{report, save_bytes},
    store::Store,
};
use anyhow::{Result, ensure};
use gpui::{
    component::{
        button::Button,
        input::{Input, InputEvent, InputState},
    },
    prelude::*,
    *,
};
use std::{io::Cursor, path::PathBuf, sync::Arc};
pub enum Job {
    Import(Vec<u8>),
    Export(PathBuf),
}
struct Prompt {
    store: Entity<Store>,
    job: Arc<Job>,
    field: Entity<InputState>,
    report: Option<Box<dyn FnOnce(String, &mut App)>>,
    message: String,
    busy: bool,
}
pub(crate) struct Random;
impl carnet_sync::keys::Rng for Random {
    fn fill(&mut self, out: &mut [u8]) {
        rand::RngCore::fill_bytes(&mut rand::rng(), out)
    }
}
pub fn encrypt(bytes: &[u8], phrase: &str) -> Result<Vec<u8>> {
    ensure!(
        carnet_sync::keys::phrase_bits(phrase) >= 60.,
        "Choisis une phrase secrète plus longue."
    );
    Ok(carnet_sync::vault::seal_p1(bytes, phrase, &mut Random)?)
}
pub fn open(
    store: Entity<Store>,
    job: Job,
    report: impl FnOnce(String, &mut App) + 'static,
    cx: &mut App,
) -> Result<()> {
    gpui::open_window(WindowOptions::default(), cx, move |w, cx| {
        cx.new(|cx| {
            let field = cx.new(|cx| InputState::new(w, cx).masked(true));
            cx.subscribe_in(&field, w, |this: &mut Prompt, _, e, w, cx| {
                if matches!(e, InputEvent::PressEnter { .. }) {
                    this.submit(w, cx)
                }
            })
            .detach();
            field.update(cx, |s, cx| s.focus(w, cx));
            Prompt {
                store,
                job: Arc::new(job),
                field,
                report: Some(Box::new(report)),
                message: String::new(),
                busy: false,
            }
        })
    })?;
    Ok(())
}
impl Prompt {
    fn submit(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.busy {
            return;
        }
        let phrase = self.field.read(cx).value().to_string();
        let (data, missing) = match &*self.job {
            Job::Import(_) => (Vec::new(), 0),
            Job::Export(_) => {
                if carnet_sync::keys::phrase_bits(&phrase) < 60. {
                    self.message = "Choisis une phrase secrète plus longue.".into();
                    cx.notify();
                    return;
                }
                match self.store.update(cx, |s, _| s.archive_bytes()) {
                    Ok(b) => b,
                    Err(e) => {
                        self.message = e.to_string();
                        cx.notify();
                        return;
                    }
                }
            }
        };
        self.busy = true;
        self.message = "Traitement en cours…".into();
        cx.notify();
        let job = self.job.clone();
        let task = cx.background_executor().spawn(async move {
            match &*job {
                Job::Import(bytes) => Ok(Some(carnet_sync::vault::open(bytes, &phrase)?)),
                Job::Export(path) => {
                    let sealed = encrypt(&data, &phrase)?;
                    save_bytes(path, &sealed)?;
                    Ok::<_, anyhow::Error>(None)
                }
            }
        });
        cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| {
                let result = result.and_then(|plain| {
                    if let Some(bytes) = plain {
                        ensure!(
                            v.store.read(cx).book.writable(),
                            "Carnet de version plus récente"
                        );
                        let missing = v.store.update(cx, |s, cx| {
                            let missing = s.merge_zip(Cursor::new(bytes))?;
                            cx.notify();
                            Ok::<_, anyhow::Error>(missing)
                        })?;
                        return Ok(report("Sauvegarde fusionnée", missing));
                    }
                    Ok(report("Carnet exporté", missing))
                });
                match result {
                    Ok(message) => {
                        if let Some(report) = v.report.take() {
                            report(message, cx);
                        }
                        w.remove_window()
                    }
                    Err(e) => {
                        v.busy = false;
                        v.message = e.to_string();
                        cx.notify()
                    }
                }
            });
        })
        .detach();
    }
}
impl Render for Prompt {
    fn render(&mut self, w: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let label = match &*self.job {
            Job::Export(_) => "Chiffrer la sauvegarde",
            Job::Import(_) => "Ouvrir la sauvegarde chiffrée",
        };
        w.set_window_title(label);
        div()
            .p_4()
            .flex()
            .flex_col()
            .gap_3()
            .child(label)
            .child(Input::new(&self.field).aria_label("Phrase secrète"))
            .child(
                Button::new("valider")
                    .label(label)
                    .on_click(cx.listener(|v, _, w, cx| v.submit(w, cx))),
            )
            .child(self.message.clone())
    }
}
