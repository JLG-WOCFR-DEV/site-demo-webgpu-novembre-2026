#!/usr/bin/env bash
# Construit la vue de lecture pour le web avec NSH, la vérifie en headless, et en tire une page autonome.
#   Prérequis : la CLI `nsh` 0.7.2 sur le PATH (https://nsh.dev/docs/installation),
#               rustup target add wasm32-unknown-unknown, LLVM Homebrew (`brew install llvm`, keg-only),
#               npm ci à la racine du dépôt (Playwright + axe-core).
#   Sortie : .nsh/out/Carnet lecture/ (site statique) et .nsh/out/carnet-lecture.html (page unique).
set -euo pipefail
cd "$(dirname "$0")"
LLVM="${LLVM:-$(brew --prefix llvm 2>/dev/null || echo /opt/homebrew/opt/llvm)}"
export CC_wasm32_unknown_unknown="$LLVM/bin/clang" AR_wasm32_unknown_unknown="$LLVM/bin/llvm-ar"
time nsh package --target web
OUT=".nsh/out/Carnet lecture"
# La page générée dit `lang="en"` et une app Rust n'a pas d'API pour le changer (seul `<Head lang>` en TSX).
sed -i '' 's/<html lang="en">/<html lang="fr">/' "$OUT/index.html"
rm -f "$OUT/index.html.br" "$OUT/index.html.gz"
node single-file.mjs "$OUT" .nsh/out/carnet-lecture.html
cd ../..
node crates/carnet-nsh/web-check.mjs "crates/carnet-nsh/$OUT"
node crates/carnet-nsh/web-check.mjs crates/carnet-nsh/.nsh/out carnet-lecture.html
