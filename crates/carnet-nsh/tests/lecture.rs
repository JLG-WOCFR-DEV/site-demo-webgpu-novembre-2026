//! La vue de lecture, sur le vrai moteur NSH, sans fenêtre (`nsh_testing::Headless`).

use nsh_core::{Size, platform::Os, prelude::px};
use nsh_engine::{EngineConfig, Root};
use nsh_testing::Headless;

fn start() -> Headless {
    let mut config = EngineConfig {
        viewport: Size::new(px(1100.0), px(760.0)),
        ..EngineConfig::new(Root::of::<carnet_nsh::App>())
    };
    // Un bureau : les raccourcis clavier y sont actifs.
    config.environment.os = Os::MacOs;
    let mut app = Headless::start(config).unwrap();
    app.wait_for("Décembre 2026").unwrap();
    app
}

#[test]
fn opens_on_the_last_written_month() -> Result<(), String> {
    let mut app = start();
    app.wait_for("role:header[Mardi 1 décembre]")?;
    assert!(app.screen().shows("Atelier reliure"));
    assert!(app.screen().shows("Préparer le calendrier de l'Avent"));
    assert_eq!(
        app.screen().count("id:jour")?,
        2,
        "{:?}",
        app.screen().texts()
    );
    let state = app
        .screen()
        .accessibility_state("role:button[Mardi 1 décembre 2 entrées · Atelier reliure]")?;
    assert_eq!(state.current, Some(nsh_core::AccessibilityCurrent::Date));
    Ok(())
}

#[test]
fn month_and_day_navigation_by_press() -> Result<(), String> {
    let mut app = start();
    app.press("label:Mois précédent")?;
    app.wait_for("Novembre 2026")?;
    app.wait_for("role:header[Mardi 3 novembre]")?;
    // La chaîne de copies v0 (3 → 4 → 5) est une seule entrée, partie du 3 : ligne « > ».
    assert!(app.screen().shows("reportée au 5 novembre"));
    app.press("text:Jeudi 5 novembre")?;
    app.wait_for("role:header[Jeudi 5 novembre]")?;
    assert!(app.screen().shows("Rappeler le plombier !"));
    assert!(app.screen().shows("annulée"));
    // Les notes de la semaine viennent de `week_view` du core.
    assert!(app.screen().shows("Garder le jeudi soir libre"));
    Ok(())
}

#[test]
fn keyboard_moves_between_written_days_and_months() -> Result<(), String> {
    let mut app = start();
    app.press_key("pageup")?;
    app.wait_for("role:header[Mardi 3 novembre]")?;
    app.press_key("right")?;
    app.wait_for("role:header[Mercredi 4 novembre]")?;
    app.press_key("right")?;
    app.wait_for("role:header[Jeudi 5 novembre]")?;
    app.press_key("left")?;
    app.wait_for("role:header[Mercredi 4 novembre]")?;
    app.press_key("pagedown")?;
    app.wait_for("role:header[Mardi 1 décembre]")?;
    Ok(())
}

#[test]
fn an_empty_month_says_so() -> Result<(), String> {
    let mut app = start();
    app.press("label:Mois suivant")?;
    app.wait_for("Janvier 2027")?;
    app.wait_for("Aucune entrée ce mois-ci.")?;
    assert!(app.screen().shows("Rien d'écrit ce jour-là."));
    Ok(())
}

/// Mise en page avec le moteur de texte de macOS (CoreText), toujours sans fenêtre : aucun texte ne
/// déborde de sa boîte, au bureau comme à la largeur d'un téléphone (liste des jours au-dessus).
#[cfg(target_os = "macos")]
#[test]
fn core_text_layout_fits_on_desktop_and_phone() -> Result<(), String> {
    use nsh_platform_macos::CoreTextEngine;
    for (w, h) in [(1100.0, 760.0), (390.0, 844.0)] {
        let mut config = EngineConfig {
            viewport: Size::new(px(w), px(h)),
            ..EngineConfig::new(Root::of::<carnet_nsh::App>())
        };
        config.environment.os = Os::MacOs;
        let mut app = Headless::start_with_text_engine(config, CoreTextEngine::default).unwrap();
        app.wait_for("Décembre 2026")?;
        app.press_key("pageup")?;
        app.wait_for("role:header[Mardi 3 novembre]")?;
        let nodes = app.screen().layout_nodes();
        let texts: Vec<_> = nodes
            .iter()
            .filter_map(|n| n.text.as_ref().map(|t| (n, t)))
            .collect();
        assert!(texts.len() > 10, "{w}: {} textes", texts.len());
        for (n, t) in &texts {
            let (content, boxed) = (t.content.size.width.0, n.bounds.size.width.0);
            assert!(
                content <= boxed + 0.5,
                "{w} pt : « {} » {content} > {boxed}",
                t.text.text
            );
        }
        // Le titre du jour tient sur une ligne (pas une lettre par ligne comme avec une colonne fixe).
        let title = texts
            .iter()
            .find(|(_, t)| t.text.text == "Mardi 3 novembre" && t.content.size.width.0 > 0.0)
            .unwrap();
        assert!(
            title.1.content.size.height.0 < 40.0,
            "{w} pt : titre sur {} pt de haut",
            title.1.content.size.height.0
        );
    }
    Ok(())
}
