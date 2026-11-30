#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
extern crate gpui_kit as gpui;
mod archive;
mod files;
mod ink;
mod passphrase;
mod store;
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
    if let [op, path, flag] = args.as_slice()
        && flag == "--phrase-stdin"
        && (op == "--import" || op == "--export")
    {
        let mut line = String::new();
        std::io::stdin().read_line(&mut line)?;
        let phrase = line.trim_end_matches(['\r', '\n']);
        if op == "--export" {
            let bytes = passphrase::encrypt(&store.archive_bytes()?, phrase)?;
            return archive::save_bytes(path.as_ref(), &bytes);
        }
        let bytes =
            archive::sealed_payload(path.as_ref())?.context("Sauvegarde chiffrée attendue")?;
        let plain = carnet_sync::vault::open(&bytes, phrase)?;
        return store.merge_zip(std::io::Cursor::new(plain));
    }
    if let [op, path] = args.as_slice() {
        if op == "--import" {
            files::import(&mut store, path.as_ref(), ui::today())?;
            return Ok(());
        }
        if op == "--export" {
            return store.export_archive(path.as_ref());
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
            cx.quit();
        }
    });
    Ok(())
}
