// Essai : une page HTML autonome (artefact Claude, GPT Sites) depuis la sortie de
// `nsh package --target web`. Le CSS est inliné, le runtime JS devient une URL blob:, le .wasm est
// embarqué en base64 et remis à la page comme si `nsh-prefetch.js` l'avait déjà téléchargé.
// Les modules annexes `onDemand` (éditeur, plot…) ne sont pas embarqués : cette vue n'en charge aucun.
// Usage : node crates/carnet-nsh/single-file.mjs "<dossier de sortie>" <page.html>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, out] = process.argv.slice(2);
const html = readFileSync(join(dir, "index.html"), "utf8");
const pick = (re) => html.match(re)?.[1] ?? (() => { throw new Error(`absent de index.html : ${re}`); })();
const app = JSON.parse(pick(/<script type="application\/json" id="nsh-app">([\s\S]*?)<\/script>/));
const css = readFileSync(join(dir, pick(/<link rel="stylesheet" href="([^"]+)">/)), "utf8");
const start = readFileSync(join(dir, pick(/<script type="module" src="([^"]+)"><\/script>/)), "utf8");
const runtime = readFileSync(join(dir, app.runtime), "utf8");
const wasm = readFileSync(join(dir, app.wasm)).toString("base64");
const title = pick(/<title>([^<]*)<\/title>/);

const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const page = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="color-scheme" content="light dark">
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<div id="status" role="status" aria-live="polite"><div class="spinner" aria-label="Chargement"></div></div>
<noscript><div id="nojs">${title} a besoin de JavaScript.</div></noscript>
<script type="application/json" id="nsh-app">${json({ ...app, runtime: "nsh-runtime.js", sides: {} })}</script>
<script type="text/plain" id="nsh-runtime">${runtime.replace(/<\/script/gi, "<\\/script")}</script>
<script type="text/plain" id="nsh-wasm">${wasm}</script>
<script>
// Ce que nsh-prefetch.js aurait téléchargé, servi depuis la page.
const fetches = new Map();
{
  const b64 = document.getElementById("nsh-wasm").textContent;
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const wasmURL = new URL(${json(app.wasm)}, document.baseURI).href;
  fetches.set(wasmURL, Promise.resolve(new Response(bytes, { headers: { "content-type": "application/wasm" } })));
  const runtimeURL = URL.createObjectURL(new Blob([document.getElementById("nsh-runtime").textContent], { type: "text/javascript" }));
  const app = document.getElementById("nsh-app");
  app.textContent = app.textContent.replace('"nsh-runtime.js"', JSON.stringify(runtimeURL));
}
</script>
<script type="module">${start.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`;
writeFileSync(out, page);
console.log(`${out} : ${(page.length / 1e6).toFixed(2)} MB (wasm ${(wasm.length / 1e6).toFixed(2)} MB en base64)`);
