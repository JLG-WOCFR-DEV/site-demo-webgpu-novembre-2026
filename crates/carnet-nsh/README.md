# carnet-nsh — pilote Native Shell (NSH 0.7.2)

Vue de lecture mois / jour du carnet, écrite une fois en Rust avec [NSH](https://nsh.dev) :
AppKit sur macOS, HTML/CSS + WebAssembly dans le navigateur. Les données (import v0, CRDT yrs)
et les vues (`month_view`, `day_view`, `week_view`, lignes « > » des reports) viennent de
`carnet-core` sans copie ; `src/model.rs` ne fait que la mise en mots (titres français, signes).
L'app web existante n'est pas touchée (espace de travail Cargo à part).

```sh
cargo test                     # 3 tests du modèle + 5 tests headless (moteur NSH réel, dont un avec CoreText)
cargo run                      # fenêtre AppKit (non lancée pendant le pilote)
./build-web.sh                 # nsh package --target web + page unique + vérifs Playwright/axe headless
```

Prérequis du web : CLI `nsh` 0.7.2, `rustup target add wasm32-unknown-unknown`, LLVM Homebrew
(`brew install llvm`, pour `CC_wasm32_unknown_unknown`). `.cargo/config.toml` remplace getrandom 0.4.3
par son commit amont corrigé : NSH impose `--cfg getrandom_backend="custom"` en wasm, et yrs → fastrand
active `wasm_js`, combinaison qui ne compile pas dans la version publiée.

Mesures (Mac chargé par d'autres builds, 1er décembre 2026) :

| | |
|---|---|
| Premier build natif (≈340 crates) | 5 min 16 s ; incrémental ≈ 9 s |
| Binaire macOS release | 11,5 Mo (arm64, AppKit + CoreText), 4 min 14 s |
| Premier `nsh package --target web` | 6 min ; ensuite ≈ 1 min 30 s – 2 min 10 s |
| Chargé par la page | `nsh.wasm` 5,76 Mo (2,12 Mo gzip, 1,48 Mo brotli) + JS 222 Ko (61 Ko brotli) + CSS 1,5 Ko |
| Dossier publié | 13,8 Mo (modules annexes à la demande et copies .br/.gz compris) |
| Page unique (`single-file.mjs`) | 7,9 Mo (wasm en base64), 2,9 Mo gzip ; marche en `file://` |
