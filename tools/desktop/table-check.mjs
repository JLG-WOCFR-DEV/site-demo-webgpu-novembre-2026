import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { createCore } from "../../src/carnet/core.ts";

const core = await createCore(
  await readFile(
    new URL("../../src/carnet/wasm/carnet_bg.wasm", import.meta.url),
  ),
);
const base = core.createCollection("Essai GPUI");
core.enableDatabase(base);
const field = "0000000000000000000000000B";
core.dbField(base, { id: field, name: "Statut", kind: "text" });
for (let n = 0; n < 1000; n++) {
  const id = core.add(
    { scope: "collection:" + base, day: null },
    { text: "Entrée " + n },
  );
  core.dbCell(base, id, field, "À lire");
}
// Une vue P10 est paginée. Alimenter le tableau virtuel avec toutes ses pages.
const rows = [];
for (let offset = 0; offset < 1000; offset += 40) {
  rows.push(
    ...core
      .dbQuery(base, {}, "2026-11", offset, 40)
      .rows.map((r) => ({ id: r.id, cells: [r.title, r.values[field]] })),
  );
}
assert.equal(rows.length, 1000);
const data = JSON.stringify({
  columns: [
    { id: "title", name: "Titre" },
    { id: field, name: "Statut" },
  ],
  rows,
});
const assets = new URL("../../target/table-web/", import.meta.url);
const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Essai Tableau GPUI</title>
<style>html,body{height:100%;margin:0}</style><body><script type="module">
import init,{ouvrir} from "./tableau.js";await init();const font=new Uint8Array(await (await fetch("./NotoSans-Regular.ttf")).arrayBuffer());ouvrir(await (await fetch("./data")).text(),font,(id,key,value)=>window.writeCell(id,key,value));</script></body></html>`;
const server = createServer(async (req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  try {
    if (req.url === "/favicon.ico") return res.writeHead(204).end();
    if (req.url === "/") {
      res.setHeader("Content-Type", "text/html");
      return res.end(html);
    }
    if (req.url === "/data") {
      res.setHeader("Content-Type", "application/json");
      return res.end(data);
    }
    if (req.url === "/NotoSans-Regular.ttf") {
      res.setHeader("Content-Type", "font/ttf");
      return res.end(await readFile(new URL("NotoSans-Regular.ttf", assets)));
    }
    if (["/tableau.js", "/tableau_bg.wasm"].includes(req.url)) {
      res.setHeader(
        "Content-Type",
        req.url.endsWith(".js") ? "text/javascript" : "application/wasm",
      );
      return res.end(await readFile(new URL(req.url.slice(1), assets)));
    }
    res.writeHead(404).end();
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    channel: "chrome",
    args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
  });
  const p = await browser.newPage({ viewport: { width: 800, height: 640 } });
  p.on("pageerror", (err) => console.error(err.message.slice(0, 400)));
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 320));
  });
  let changed;
  await p.exposeFunction("writeCell", (id, key, text) => {
    if (key === "title") core.dbRenameRow(base, id, text);
    else core.dbCell(base, id, key, text);
    changed = { id, key, text };
  });
  await p.goto("http://127.0.0.1:" + server.address().port);
  const surface = p.locator("canvas");
  await surface.waitFor({ state: "visible", timeout: 60000 });
  // Sur cette mire, la première cellule suit l’en-tête et mesure 230 × 38 px.
  await p.waitForFunction(() => document.querySelector("canvas")?.width >= 640);
  const mirror = p.locator("textarea");
  await mirror.waitFor({ state: "attached" });
  // La fenêtre initialise son canvas avant son premier rendu. Attendre que le
  // miroir IME contienne la valeur affichée par la cellule avant de la modifier.
  await p.waitForFunction(
    () => document.querySelector("canvas").clientWidth > 0,
  );
  for (let attempt = 0; attempt < 15; attempt++) {
    await surface.click({ position: { x: 80, y: 40 } });
    if (await mirror.evaluate((el) => el.value.startsWith("Entrée "))) break;
    await p.waitForTimeout(150);
  }
  assert.match(await mirror.inputValue(), /^Entrée /);
  await p.keyboard.press("ControlOrMeta+a");
  await p.keyboard.insertText("Carnet GPUI");
  await p.waitForFunction(
    () => document.querySelector("textarea").value === "Carnet GPUI",
  );
  assert.ok(
    changed && changed.text === "Carnet GPUI",
    "La cellule doit écrire dans la base P10",
  );
  assert.equal(core.get(changed.id).text, "Carnet GPUI");
  console.log(
    "OK  Tableau GPUI sur 1 000 lignes, cellule éditée dans carnet-core",
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  core.free();
}
