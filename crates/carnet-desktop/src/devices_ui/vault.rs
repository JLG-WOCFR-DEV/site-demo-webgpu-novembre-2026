use super::{Devices, database_path, rotation, sync};
use carnet_sync::keys;
use gpui::{
    component::{
        Disableable,
        button::{Button, ButtonVariants},
        input::{Input, InputEvent, InputState},
    },
    prelude::*,
    *,
};
use zeroize::Zeroizing;

use rotation::{Action, Control, Operation};

enum State {
    Checking,
    Available(Option<Control>),
    Unavailable(String),
}

pub(super) struct Vault {
    state: State,
    pub(super) form: Option<Form>,
    pub(super) working: bool,
    trigger: FocusHandle,
    check: Option<Task<()>>,
}

pub(super) struct Form {
    control: Control,
    secret: Entity<InputState>,
    phrase: Option<(Entity<InputState>, Entity<InputState>)>,
    recover: bool,
    message: String,
}

impl Vault {
    pub(super) fn new(cx: &mut App) -> Self {
        Self {
            state: State::Checking,
            form: None,
            working: false,
            trigger: cx.focus_handle(),
            check: None,
        }
    }
}

impl Action {
    fn title(self) -> &'static str {
        match self {
            Self::Rotate => "Renouveler la clé",
            Self::Resume => "Reprendre la rotation",
            Self::Reopen => "Rouvrir le coffre",
        }
    }

    fn description(self) -> &'static str {
        match self {
            Self::Rotate => {
                "Le renouvellement coupe tous les anciens accès. Garde la nouvelle phrase et transmets-la seulement aux personnes qui doivent retrouver l’accès au carnet."
            }
            Self::Resume => {
                "Les anciens accès sont déjà coupés. La clé de récupération permet de terminer la publication et de reprendre la synchronisation."
            }
            Self::Reopen => {
                "La clé du carnet a changé. Saisis la nouvelle phrase ou la clé de récupération pour reprendre la synchronisation."
            }
        }
    }
}

impl Devices {
    pub(super) fn check_vault(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        self.vault.check = None;
        let store = self.store.read(cx);
        let link = sync::load(store)
            .ok()
            .filter(|link| (link.nb, link.device_id()) == self.identity);
        let Some(link) = link else {
            self.vault.state =
                State::Unavailable("Le carnet relié a changé. Rouvre Appareils reliés.".into());
            self.cancel_vault(w, cx);
            return;
        };
        let writable = store.book.writable();
        self.vault.state = State::Checking;
        cx.notify();
        let task = cx
            .background_executor()
            .spawn(async move { Control::discover(&link, writable) });
        self.vault.check = Some(cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| {
                v.vault.state = match result {
                    Ok(control) => State::Available(control),
                    Err(_) => State::Unavailable(
                        "Impossible de vérifier l’état du coffre. Vérifie la connexion au relais."
                            .into(),
                    ),
                };
                if let State::Available(next) = &v.vault.state
                    && v.vault
                        .form
                        .as_ref()
                        .is_some_and(|form| next.as_ref() != Some(&form.control))
                {
                    v.cancel_vault(w, cx);
                }
                cx.notify();
            });
        }));
    }

    fn open_vault(&mut self, control: Control, w: &mut Window, cx: &mut Context<Self>) {
        self.status.clear();
        let field = |w: &mut Window, cx: &mut Context<Self>| {
            cx.new(|cx| InputState::new(w, cx).masked(true))
        };
        let secret = field(w, cx);
        let phrase = (control.action == Action::Rotate).then(|| (field(w, cx), field(w, cx)));
        let submit = phrase
            .as_ref()
            .map_or(&secret, |(_, confirmation)| confirmation);
        cx.subscribe_in(submit, w, |v, _, ev, w, cx| {
            if matches!(ev, InputEvent::PressEnter { .. }) {
                v.submit_vault(w, cx);
            }
        })
        .detach();
        secret.read(cx).focus_handle(cx).focus(w, cx);
        self.vault.form = Some(Form {
            recover: control.action != Action::Reopen,
            control,
            secret,
            phrase,
            message: String::new(),
        });
        cx.notify();
    }

    pub(super) fn cancel_vault(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.vault.working {
            return;
        }
        self.vault.form = None;
        match self.vault.state {
            State::Available(Some(_)) => self.vault.trigger.focus(w, cx),
            _ => self.input.read(cx).focus_handle(cx).focus(w, cx),
        }
        cx.notify();
    }

    fn submit_vault(&mut self, w: &mut Window, cx: &mut Context<Self>) {
        if self.vault.working {
            return;
        }
        let Some(form) = &mut self.vault.form else {
            return;
        };
        let secret = Zeroizing::new(form.secret.read(cx).value().to_string());
        if secret.trim().is_empty() {
            form.invalid(
                &form.secret.clone(),
                if form.recover {
                    "Saisis la clé de récupération."
                } else {
                    "Saisis la nouvelle phrase."
                },
                w,
                cx,
            );
            return;
        }
        let mut next = Zeroizing::new(String::new());
        if let Some((phrase, confirmation)) = form.phrase.clone() {
            next = Zeroizing::new(phrase.read(cx).value().to_string());
            if keys::phrase_bits(&next) < 60. {
                form.invalid(
                    &phrase,
                    "Choisis une nouvelle phrase secrète plus longue.",
                    w,
                    cx,
                );
                return;
            }
            if confirmation.read(cx).value().as_ref() != next.as_str() {
                form.invalid(&confirmation, "Les deux phrases diffèrent.", w, cx);
                return;
            }
            phrase.update(cx, |state, cx| state.set_value("", w, cx));
            confirmation.update(cx, |state, cx| state.set_value("", w, cx));
        }
        let control = form.control.clone();
        let recover = form.recover;
        form.secret
            .update(cx, |state, cx| state.set_value("", w, cx));
        form.message = match control.action {
            Action::Reopen => "Ouverture du coffre…",
            _ => "Vérification et publication en cours…",
        }
        .into();
        self.vault.working = true;
        cx.notify();
        let action = control.action;
        let task = cx.background_executor().spawn(async move {
            let path = database_path()?;
            let operation = match action {
                Action::Rotate => Operation::Rotate {
                    recovery: &secret,
                    phrase: &next,
                },
                Action::Resume => Operation::Resume { recovery: &secret },
                Action::Reopen => Operation::Reopen {
                    secret: &secret,
                    recover,
                },
            };
            rotation::apply(&path, Some(&control), operation)?;
            drop((secret, next));
            Ok::<_, anyhow::Error>(sync::run(&path))
        });
        cx.spawn_in(w, async move |this, cx| {
            let result = task.await;
            let _ = this.update_in(cx, |v, w, cx| {
                v.vault.working = false;
                let refresh = v.store.update(cx, |s, cx| {
                    s.refresh()?;
                    cx.notify();
                    Ok::<_, anyhow::Error>(())
                });
                match result {
                    Ok(sync) => {
                        v.vault.form = None;
                        v.input.read(cx).focus_handle(cx).focus(w, cx);
                        v.status = match sync.map(|_| ()).and(refresh) {
                            Ok(()) if action == Action::Rotate => {
                                "Clé renouvelée. Carnet synchronisé.".into()
                            }
                            Ok(()) => "Coffre ouvert. Carnet synchronisé.".into(),
                            Err(e) => format!("Coffre ouvert. Synchronisation en attente · {e}"),
                        };
                        v.refresh(w, cx);
                    }
                    Err(e) => {
                        v.status = e.to_string();
                        if let Some(form) = &mut v.vault.form {
                            form.invalid(&form.secret.clone(), &v.status, w, cx);
                        }
                    }
                }
                v.check_vault(w, cx);
            });
        })
        .detach();
    }

    pub(super) fn vault_controls(&self, cx: &mut Context<Self>) -> Div {
        let section = div().flex().flex_col().gap_1();
        match &self.vault.state {
            State::Checking => section.child("Vérification de l’état du coffre…"),
            State::Available(Some(control)) => {
                let control = control.clone();
                section.child(
                    Button::new("ouvrir-gestion-coffre")
                        .label(format!("{}…", control.action.title()))
                        .track_focus(&self.vault.trigger)
                        .disabled(self.busy)
                        .on_click(
                            cx.listener(move |v, _, w, cx| v.open_vault(control.clone(), w, cx)),
                        ),
                )
            }
            State::Available(None) => section,
            State::Unavailable(message) => section.child(message.clone()).child(
                Button::new("verifier-etat-coffre")
                    .label("Vérifier l’état du coffre")
                    .on_click(cx.listener(|v, _, w, cx| v.check_vault(w, cx))),
            ),
        }
    }

    pub(super) fn vault_form(&self, cx: &mut Context<Self>) -> Div {
        let form = self.vault.form.as_ref().expect("formulaire du coffre");
        let action = form.control.action;
        let busy = self.vault.working;
        let field = |state: &Entity<InputState>, label| {
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(label)
                .child(Input::new(state).aria_label(label).disabled(busy))
        };
        let submit = Button::new("confirmer-coffre")
            .disabled(busy)
            .on_click(cx.listener(|v, _, w, cx| v.submit_vault(w, cx)));
        let submit = if action == Action::Rotate {
            submit.label("Couper les anciens accès").danger()
        } else {
            submit.label(action.title()).primary()
        };
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .id("titre-coffre")
                    .role(Role::Heading)
                    .aria_level(2)
                    .aria_label(action.title())
                    .aria_description(action.description())
                    .text_xl()
                    .font_weight(FontWeight::SEMIBOLD)
                    .child(action.title()),
            )
            .child(action.description())
            .child(field(
                &form.secret,
                if form.recover {
                    "Clé de récupération"
                } else {
                    "Nouvelle phrase"
                },
            ))
            .when_some(form.phrase.as_ref(), |root, (phrase, confirmation)| {
                root.child(field(phrase, "Nouvelle phrase"))
                    .child(field(confirmation, "Confirmer la nouvelle phrase"))
            })
            .when(action == Action::Reopen, |root| {
                root.child(
                    Button::new("methode-coffre")
                        .label(if form.recover {
                            "Utiliser la nouvelle phrase"
                        } else {
                            "Utiliser la clé de récupération"
                        })
                        .disabled(busy)
                        .on_click(cx.listener(|v, _, w, cx| {
                            if let Some(form) = &mut v.vault.form {
                                form.recover = !form.recover;
                                form.message.clear();
                                form.secret.update(cx, |s, cx| {
                                    s.set_value("", w, cx);
                                    s.focus(w, cx);
                                });
                                cx.notify();
                            }
                        })),
                )
            })
            .when(!form.message.is_empty(), |root| {
                root.child(
                    div()
                        .id("etat-coffre")
                        .role(if busy { Role::Status } else { Role::Alert })
                        .aria_label(form.message.clone())
                        .child(form.message.clone()),
                )
            })
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_2()
                    .child(
                        Button::new("annuler-coffre")
                            .label("Annuler")
                            .disabled(busy)
                            .on_click(cx.listener(|v, _, w, cx| v.cancel_vault(w, cx))),
                    )
                    .child(submit),
            )
    }
}

impl Form {
    fn invalid(
        &mut self,
        field: &Entity<InputState>,
        message: &str,
        w: &mut Window,
        cx: &mut Context<Devices>,
    ) {
        self.message = message.into();
        field.read(cx).focus_handle(cx).focus(w, cx);
        cx.notify();
    }
}

pub(super) fn smoke(view: &Entity<Devices>, w: &mut Window, cx: &mut App) {
    for action in [Action::Rotate, Action::Resume, Action::Reopen] {
        view.update(cx, |v, cx| {
            let control = Control {
                action,
                identity: v.identity,
                generation: "0000000000000001".into(),
            };
            v.vault.state = State::Available(Some(control.clone()));
            v.open_vault(control, w, cx);
            v.submit_vault(w, cx);
        });
        let form = view.read(cx).vault.form.as_ref().unwrap();
        let focus = form.secret.read(cx).focus_handle(cx);
        assert_eq!(w.focused(cx), Some(focus));
        assert!(!form.message.is_empty());
        w.draw(cx).clear(cx);
        #[cfg(target_os = "macos")]
        {
            let tree = w
                .debug_a11y_tree_json()
                .expect("arbre accessible du coffre");
            let heading = tree.contains(action.title());
            let secret = tree.contains(if action == Action::Reopen {
                "Nouvelle phrase"
            } else {
                "Clé de récupération"
            });
            let cancel = tree.contains("Annuler");
            assert!(
                heading && secret && cancel,
                "{action:?} · titre {heading}, secret {secret}, annulation {cancel}"
            );
        }
        if let Some((phrase, confirmation)) = &view.read(cx).vault.form.as_ref().unwrap().phrase {
            let phrase = phrase.read(cx).focus_handle(cx);
            let confirmation = confirmation.read(cx).focus_handle(cx);
            w.dispatch_keystroke(Keystroke::parse("tab").unwrap(), cx);
            assert_eq!(w.focused(cx), Some(phrase));
            w.dispatch_keystroke(Keystroke::parse("tab").unwrap(), cx);
            assert_eq!(w.focused(cx), Some(confirmation));
        }
        w.dispatch_keystroke(Keystroke::parse("escape").unwrap(), cx);
        assert!(view.read(cx).vault.form.is_none());
        assert_eq!(w.focused(cx), Some(view.read(cx).vault.trigger.clone()));
    }
}
