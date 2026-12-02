#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
extern crate gpui_kit as gpui;
mod archive;
mod devices_ui;
mod files;
mod ink;
mod join;
mod journal_sync;
mod pairing;
mod pairing_ui;
mod passphrase;
mod rotation;
pub mod store;
mod sync;
mod ui;
#[cfg(windows)]
mod windows_pen;
use anyhow::{Context as _, Result};
use gpui::{AppContext as _, KeyBinding, Menu, MenuItem, WindowOptions};
use std::path::PathBuf;
use store::Store;

gpui::actions!(carnet, [NewWindow, ImportFile, ExportFile, Quit]);
fn database_path() -> Result<PathBuf> {
    if let Some(path) = std::env::var_os("CARNET_DESKTOP_DB") {
        return Ok(path.into());
    }
    let dir = dirs::data_local_dir()
        .context("Dossier des données introuvable")?
        .join("Carnet");
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("journal.sqlite3"))
}
#[cfg(target_os = "macos")]
fn request_accessibility_tree() {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSAccessibility, NSApplication};
    let app = NSApplication::sharedApplication(MainThreadMarker::new().expect("thread AppKit"));
    for window in app.windows().iter() {
        if let Some(view) = window.contentView() {
            let _ = view.accessibilityChildren();
        }
    }
}

fn main() -> Result<()> {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    if let [op] = args.as_slice() {
        let op = op.to_str().unwrap_or_default();
        if matches!(op, "--sync-pair-offer" | "--sync-pair-join") {
            return pairing::command(&database_path()?, op == "--sync-pair-offer");
        }
        if op == "--sync-name" {
            let mut name = String::new();
            std::io::stdin().read_line(&mut name)?;
            return sync::rename_device(
                &database_path()?,
                None,
                name.trim_end_matches(['\r', '\n']),
            );
        }
        if matches!(
            op,
            "--sync-rotate" | "--sync-resume-rotation" | "--sync-unlock" | "--sync-unlock-recover"
        ) {
            use rotation::Operation;
            let mut secret = zeroize::Zeroizing::new(String::new());
            std::io::stdin().read_line(&mut secret)?;
            let secret = secret.trim_end_matches(['\r', '\n']);
            let mut phrase = zeroize::Zeroizing::new(String::new());
            let operation = match op {
                "--sync-rotate" => {
                    std::io::stdin().read_line(&mut phrase)?;
                    Operation::Rotate {
                        recovery: secret,
                        phrase: phrase.trim_end_matches(['\r', '\n']),
                    }
                }
                "--sync-resume-rotation" => Operation::Resume { recovery: secret },
                _ => Operation::Reopen {
                    secret,
                    recover: op == "--sync-unlock-recover",
                },
            };
            rotation::apply(&database_path()?, None, operation)?;
            println!(
                "Coffre courant ouvert. Relance la synchronisation pour envoyer les écritures locales."
            );
            return Ok(());
        }
    }
    if let [op] = args.as_slice()
        && op == "--sync-migrate"
    {
        let mut recovery = String::new();
        std::io::stdin().read_line(&mut recovery)?;
        sync::migrate(&database_path()?, recovery.trim_end_matches(['\r', '\n']))?;
        println!("Archives figées. Les clients à jour utiliseront le journal au prochain échange.");
        return Ok(());
    }
    if let [op] = args.as_slice()
        && (op == "--sync-journal" || op == "--sync-snapshot")
    {
        let snapshot = op == "--sync-snapshot";
        let (sent, received) = journal_sync::run(&database_path()?, snapshot)?;
        println!("{sent} lot(s) envoyé(s), {received} lot(s) reçu(s)");
        if snapshot {
            println!("Instantané publié.");
        }
        return Ok(());
    }
    let smoke = matches!(args.as_slice(), [op] if op == "--smoke");
    let temp = if smoke {
        Some(tempfile::tempdir()?)
    } else {
        None
    };
    let mut store = Store::open(&match &temp {
        Some(d) => d.path().join("test.sqlite3"),
        None => database_path()?,
    })?;
    if let [op] = args.as_slice()
        && op == "--sync"
    {
        println!(
            "{} version(s) distante(s) reçue(s)",
            sync::run(&database_path()?)?
        );
        return Ok(());
    }
    if let [op, origin, id] = args.as_slice()
        && (op == "--sync-join" || op == "--sync-recover")
    {
        let mut secret = String::new();
        std::io::stdin().read_line(&mut secret)?;
        sync::join(
            &database_path()?,
            &origin.to_string_lossy(),
            &id.to_string_lossy(),
            secret.trim_end_matches(['\r', '\n']),
            op == "--sync-recover",
        )?;
        sync::run(&database_path()?)?;
        return Ok(());
    }
    if let [op, path, flag] = args.as_slice()
        && flag == "--phrase-stdin"
        && (op == "--import" || op == "--export")
    {
        let mut line = String::new();
        std::io::stdin().read_line(&mut line)?;
        let phrase = line.trim_end_matches(['\r', '\n']);
        if op == "--export" {
            let (archive, missing) = store.archive_bytes()?;
            let bytes = passphrase::encrypt(&archive, phrase)?;
            archive::save_bytes(path.as_ref(), &bytes)?;
            if missing > 0 {
                eprintln!("{}", archive::missing_photos(missing));
            }
            return Ok(());
        }
        let bytes =
            archive::sealed_payload(path.as_ref())?.context("Sauvegarde chiffrée attendue")?;
        let plain = carnet_sync::vault::open(&bytes, phrase)?;
        let missing = store.merge_zip(std::io::Cursor::new(plain))?;
        if missing > 0 {
            eprintln!("{}", archive::missing_photos(missing));
        }
        return Ok(());
    }
    if let [op, path] = args.as_slice() {
        if op == "--import" {
            println!("{}", files::import(&mut store, path.as_ref(), ui::today())?);
            return Ok(());
        }
        if op == "--export" {
            let missing = store.export_archive(path.as_ref())?;
            if missing > 0 {
                eprintln!("{}", archive::missing_photos(missing));
            }
            return Ok(());
        }
    }
    anyhow::ensure!(
        args.is_empty() || smoke,
        "Utilisation : carnet-desktop [--import fichier.carnet | --export fichier.carnet] [--phrase-stdin]"
    );
    gpui::application().run(move |cx| {
        gpui::init(cx);
        let store = cx.new(|_| store);
        let [new, open, save, quit] = if cfg!(target_os = "macos") {
            ["cmd-n", "cmd-o", "cmd-shift-s", "cmd-q"]
        } else {
            ["ctrl-n", "ctrl-o", "ctrl-shift-s", "ctrl-q"]
        };
        cx.bind_keys([
            KeyBinding::new(new, NewWindow, None),
            KeyBinding::new(open, ImportFile, None),
            KeyBinding::new(save, ExportFile, None),
            KeyBinding::new(quit, Quit, None),
        ]);
        cx.set_menus([
            Menu::new("Carnet").items([MenuItem::action("Quitter Carnet", Quit)]),
            Menu::new("Fichier").items([
                MenuItem::action("Nouvelle fenêtre", NewWindow),
                MenuItem::action("Importer…", ImportFile),
                MenuItem::action("Exporter le carnet…", ExportFile),
            ]),
        ]);
        cx.on_action(|_: &Quit, cx| cx.quit());
        let target = store.clone();
        cx.on_action(move |_: &NewWindow, cx| {
            ui::open(target.clone(), None, WindowOptions::default(), cx)
                .expect("ouverture de la fenêtre");
        });
        let options = WindowOptions {
            show: !smoke,
            focus: !smoke,
            ..Default::default()
        };
        let (handle, view) =
            ui::open(store.clone(), None, options, cx).expect("ouverture du carnet");
        if !smoke {
            let notebook = store.clone();
            let primary = view.downgrade();
            let executor = cx.background_executor().clone();
            cx.spawn(async move |cx| {
                loop {
                    executor.timer(std::time::Duration::from_secs(60)).await;
                    let connected = notebook.read_with(cx, |s, _| sync::linked(s));
                    if !connected {
                        continue;
                    }
                    let result = executor.spawn(async { sync::run(&database_path()?) }).await;
                    let received = !matches!(result, Ok(0));
                    // Une fiche peut rendre le carnet non modifiable sans apporter de document.
                    notebook.update(cx, |s, cx| {
                        let changed = if received { s.refresh().is_ok() } else { s.refresh_schema().unwrap_or(false) };
                        if changed { cx.notify(); }
                    });
                    if received {
                        let message = match result {
                            Ok(n) => format!("Synchronisé · {n} version(s) distante(s) reçue(s)"),
                            Err(e) => format!("Synchronisation en attente · {e}"),
                        };
                        let _ = primary.update(cx, |v, cx| {
                            v.message = message;
                            cx.notify();
                        });
                    }
                }
            })
            .detach();
        }
        if smoke {
            // Les deux fenêtres passent par le même circuit d'édition et par le vrai peintre Metal.
            let (other, second) = ui::open(
                store.clone(),
                None,
                WindowOptions {
                    show: false,
                    focus: false,
                    ..Default::default()
                },
                cx,
            )
            .expect("seconde fenêtre");
            #[cfg(target_os = "macos")]
            request_accessibility_tree();
            handle
                .update(cx, |_, w, cx| {
                    view.update(cx, |v, cx| v.smoke(w, cx));
                    w.draw(cx).clear(cx);
                    #[cfg(target_os = "macos")]
                    assert!(
                        w.debug_a11y_tree_json()
                            .is_some_and(|tree| tree.contains("Nouvelle tâche"))
                    );
                })
                .unwrap();
            other
                .update(cx, |_, w, cx| {
                    assert_eq!(store.read(cx).book.all().len(), 1);
                    second.update(cx, |v, cx| v.smoke_base(w, cx));
                    w.draw(cx).clear(cx);
                    #[cfg(target_os = "macos")]
                    assert!(
                        w.debug_a11y_tree_json()
                            .is_some_and(|tree| tree.contains("Humeur · "))
                    );
                })
                .unwrap();
            pairing_ui::smoke(store.clone(), cx).expect("recette d’appairage");
            devices_ui::smoke(store.clone(), cx).expect("recette des appareils reliés");
            cx.quit();
        }
    });
    Ok(())
}
