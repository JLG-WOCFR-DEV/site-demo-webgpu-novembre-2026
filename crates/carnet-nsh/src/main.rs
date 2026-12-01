//! Lance la vue de lecture sur le backend natif (AppKit sur macOS) : `cargo run`.

#[cfg(target_os = "macos")]
fn main() -> impl std::process::Termination {
    use nsh_platform_macos as platform;
    env_logger::init();
    platform::run_app(
        platform::AppSource::Rust(platform::Root::of::<carnet_nsh::App>()),
        platform::AppOptions {
            title: "Carnet — lecture".to_owned(),
            size: (960, 680),
            ..Default::default()
        },
    )
}

#[cfg(not(target_os = "macos"))]
fn main() {
    eprintln!(
        "Pilote : seul le backend macOS est câblé ; le web passe par `nsh package --target web`."
    );
}
