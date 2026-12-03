# Presse — feuille de route Web-first + Outillage Rust

Rédigée le 2026-12-02, recadrée le 2026-12-03 sur l'**Option A (Web-first + Rust pour l'outillage)**.

## Décision d'architecture (pourquoi Web-first plutôt qu'une UI desktop GPUI / NSH)

Après analyse des contre-indications, la réécriture de l'interface du Studio en application desktop native (GPUI Fast + GPUI Kit + NSH) a été **écartée** au profit d'une architecture **100 % Web pour l'interface** adossée à des **outils natifs en Rust** :

- **L'objet édité est une page web réelle** (DOM, CSS, polices navigateur, `data-gl-text`, WebGPU navigateur, SVG/WebGL2). Un aperçu fidèle dans une app native imposerait une WebView centrale, annulant le gain mémoire tout en ajoutant les frictions d'airspace, de focus et d'IPC.
- **Compatibilité WebGPU et partage par lien** : Chrome desktop reste le meilleur environnement WebGPU ; les liens partageables (`vitrine.html#v=…`, `studio-effet.html?effet=…`, `variations.html`) sans installation sont un atout produit majeur.
- **Une seule UI, zéro double maintenance** : le Studio partage directement ses modules avec les pages exportées, avec un build complet en ~1,5 s et toute la chaîne Playwright / accessibilité / validateur intacte.
- **Rust là où il apporte 100 % de gain sans dette** : contrats de schémas (`presse-schema`), validation et réflexion WGSL instantanées via `naga` (`presse-wgsl`, sans Dawn ni pilote Vulkan), et binaire d'outillage natif (`presse-cli`).

## Règles communes

- `AGENTS.md` s'applique aussi au code Rust : français partout, jamais le mot interdit de la règle 3 (dire « étapes » ou « effets »), `src/vendor/` et `public/legacy/` intouchés.
- Après chaque lot : `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, ainsi que `npx tsc --noEmit -p .`, `npm test`, `npm run valider`, `npm run build`.

## Vue d'ensemble des lots (Option A)

| Lot | Quoi | Crates / dossiers | Critère de sortie | État |
|---|---|---|---|---|
| **A0** | Workspace Cargo, contrats de schémas (`presse-schema`), socle WGSL (`presse-wgsl` + `naga`), export JSON du registre TS | `Cargo.toml`, `crates/presse-schema`, `crates/presse-wgsl`, `tools/export-schema-rust.mjs` | `cargo test` valide 100 % du vrai registre TS (21 effets, 4 schémas de coque) + réflexion WGSL `naga` ; zéro régression web | fait (2026-12-02) |
| **A1** | Binaire natif `presse-cli` : validation WGSL + contrôle des 17 `TAILLES` de `src/gpu/tampons.ts` via `naga` sur les vrais shaders de `src/gpu/wgsl.ts`, plus vérification du registre | `crates/presse-cli`, `tools/verifier-wgsl-rust.mjs` | Tous les modules de `src/gpu/wgsl.ts` compilent et les 17 tailles de tampons concordent dans `naga` sans pilote GPU (14 modules, 38 points d'entrée, 17/17 structures) | fait (2026-12-03) |
| **A2** | Accès disque local dans le navigateur (File System Access API avec repli import/téléchargement) pour ouvrir et sauvegarder de vrais fichiers projets dans Créateur, Vitrine et Diapo-créateur | `src/presse/disque.ts`, éditeurs | Ouverture / ré-enregistrement direct sur disque (`Ctrl/⌘ S`) sans limite `localStorage`, repli intact sur Firefox/Safari (`disque.test.ts`) | fait (2026-12-03) |
| **A3** | Hub Studio unifié Web : relier les 7 ateliers (Créateur, Vitrine, Diapo-créateur, Catalogue, Studio d'effet, Variations, Courbes) par un sélecteur `popover` natif commun | `src/studio/hub.ts`, ateliers Studio | Passage fluide entre ateliers en 1 clic, navigation clavier (↑/↓/Échap), liens partageables et hauteurs d'aperçu intacts (`hub.test.ts`) | fait (2026-12-03) |
| **A4** | Extension de `presse-cli` : commandes registre (`effets`, `effet`, `chercher`), validateur HTML natif (`valider-html`) et serveur MCP natif JSON-RPC 2.0 (`mcp`) | `crates/presse-cli` | Validation des 45 pages HTML en `< 50 ms`, tests unitaires validateur + MCP + `clippy -D warnings` | fait (2026-12-03) |

## Architecture du workspace Rust

```text
Cargo.toml
crates/
├── presse-schema/     # Registre, fiches, coque, Site, Vitrine, protocole IPC (serde, pur)
├── presse-wgsl/       # Analyse, validation et tailles de tampons WGSL via naga
└── presse-cli/        # Binaire natif : verifier-wgsl, verifier-registre (puis valider/MCP)
```
