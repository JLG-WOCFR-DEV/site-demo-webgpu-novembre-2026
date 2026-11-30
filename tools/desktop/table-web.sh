#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
export RUSTFLAGS='-C target-feature=+atomics,+bulk-memory,+mutable-globals -C link-arg=--shared-memory -C link-arg=--max-memory=2147483648 -C link-arg=--import-memory -C link-arg=--export=__wasm_init_tls -C link-arg=--export=__tls_size -C link-arg=--export=__tls_align -C link-arg=--export=__tls_base --cfg getrandom_backend="wasm_js"'
cargo +nightly-2026-10-18 build --locked -p carnet-table-web --release --target wasm32-unknown-unknown -Zbuild-std=std,panic_abort
out=target/table-web
mkdir -p "$out"
# La plateforme web ne dispose pas des polices du système. Utiliser la police
# de test déjà distribuée avec la dépendance cosmic-text verrouillée.
font=$(cargo +nightly-2026-10-18 metadata --format-version 1 --locked --filter-platform wasm32-unknown-unknown | python3 -c 'import json,sys,pathlib; p=next(x for x in json.load(sys.stdin)["packages"] if x["name"]=="cosmic-text" and x["version"]=="0.19.0"); print(pathlib.Path(p["manifest_path"]).parent/"fonts"/"NotoSans-Regular.ttf")')
cp "$font" "$out/NotoSans-Regular.ttf"
wasm-bindgen --target web --out-dir "$out" --out-name tableau target/wasm32-unknown-unknown/release/carnet_table_web.wasm
wasm-opt -Oz --enable-threads --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-reference-types --enable-multivalue --enable-simd "$out/tableau_bg.wasm" -o "$out/tableau_opt.wasm"
mv "$out/tableau_opt.wasm" "$out/tableau_bg.wasm"
for asset in tableau_bg.wasm tableau.js NotoSans-Regular.ttf; do
    size=$(gzip -n -9 -c "$out/$asset" | wc -c)
    printf '%s %d octets gzip\n' "$asset" "$size"
done
