// Vérifie la sortie web de `nsh package --target web`, sans serveur : Playwright headless sert le
// dossier par interception de requêtes. Usage : node crates/carnet-nsh/web-check.mjs <dossier> [page.html]
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const dir = resolve(process.argv[2] ?? ".nsh/out/Carnet lecture");
const entry = process.argv[3] ?? "index.html";
const ORIGIN = "http://carnet.test";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".css": "text/css", ".bin": "application/octet-stream", ".woff2": "font/woff2", ".ttf": "font/ttf" };

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
let bytes = 0;
const served = [];
const missing = [];
await page.route(`${ORIGIN}/**`, (route) => {
  const path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\//, "") || entry;
  const file = join(dir, path);
  if (!existsSync(file) || statSync(file).isDirectory()) {
    missing.push(path);
    return route.fulfill({ status: 404, body: "" });
  }
  served.push(path);
  const body = readFileSync(file);
  bytes += body.length;
  return route.fulfill({ status: 200, body, headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" } });
});

const t0 = Date.now();
await page.goto(`${ORIGIN}/${entry}`);
await page.getByText("Décembre 2026").first().waitFor({ timeout: 30000 });
check("rendu : premier écran", true, `${Date.now() - t0} ms, ${(bytes / 1e6).toFixed(2)} MB servis (non compressés)`);

// Le texte est du vrai DOM.
const bodyText = await page.evaluate(() => document.body.innerText);
check("texte dans le DOM (innerText)", bodyText.includes("Atelier reliure") && bodyText.includes("Préparer le calendrier"));
const sel = await page.evaluate(() => {
  const el = [...document.querySelectorAll("body *")].find((n) => n.childElementCount === 0 && n.textContent === "Atelier reliure");
  if (!el) return null;
  const r = document.createRange();
  r.selectNodeContents(el);
  getSelection().removeAllRanges();
  getSelection().addRange(r);
  return { text: getSelection().toString(), userSelect: getComputedStyle(el).userSelect, tag: el.tagName };
});
check("texte sélectionnable", sel && sel.text === "Atelier reliure" && sel.userSelect !== "none", JSON.stringify(sel));

// Structure et noms accessibles.
const landmarks = await page.evaluate(() => ["header", "main", "nav", "article", "ul", "li", "section"].map((t) => `${t}:${document.querySelectorAll(t).length}`).join(" "));
check("éléments HTML sémantiques", /main:1/.test(landmarks) && /nav:1/.test(landmarks), landmarks);
const h = await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4,[role=heading]")].map((e) => `${e.tagName}${e.getAttribute("aria-level") ? "/" + e.getAttribute("aria-level") : ""}:${e.textContent}`));
check("titres", h.some((x) => x.includes("Mardi 1 décembre")), h.join(" | "));
check("bouton nommé « Mois précédent »", await page.getByRole("button", { name: "Mois précédent" }).count() === 1);
check("titre (heading) « Mardi 1 décembre »", await page.getByRole("heading", { name: "Mardi 1 décembre" }).count() === 1);
const pressed = await page.getByRole("button", { name: /Mardi 1 décembre/ }).evaluate((b) => [b.tagName, b.getAttribute("aria-selected"), b.getAttribute("aria-pressed"), b.getAttribute("aria-current")].join(","));
check("état sélectionné exposé", /true|date/.test(pressed), pressed);

// Clavier.
await page.keyboard.press("PageUp");
await page.getByRole("heading", { name: "Mardi 3 novembre" }).waitFor({ timeout: 5000 }).then(() => check("clavier : Page ↑ → mois précédent", true), (e) => check("clavier : Page ↑ → mois précédent", false, e.message.split("\n")[0]));
await page.keyboard.press("ArrowRight");
await page.getByRole("heading", { name: "Mercredi 4 novembre" }).waitFor({ timeout: 5000 }).then(() => check("clavier : → jour écrit suivant", true), (e) => check("clavier : → jour écrit suivant", false, e.message.split("\n")[0]));
const tabs = [];
for (let i = 0; i < 6; i++) {
  await page.keyboard.press("Tab");
  tabs.push(await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}[${a.getAttribute("aria-label") ?? a.textContent.slice(0, 22)}]` : "∅"; }));
}
check("Tab parcourt les boutons", tabs.filter((t) => !t.startsWith("BODY")).length >= 4, tabs.join(" → "));
// Atteindre « Jeudi 5 novembre » au clavier puis Entrée.
let reached = false;
for (let i = 0; i < 12 && !reached; i++) {
  reached = await page.evaluate(() => (document.activeElement?.textContent ?? "").startsWith("Jeudi 5 novembre"));
  if (!reached) await page.keyboard.press("Tab");
}
await page.keyboard.press("Enter");
await page.getByRole("heading", { name: "Jeudi 5 novembre" }).waitFor({ timeout: 5000 }).then(() => check("clavier : Tab + Entrée ouvre un jour", reached), (e) => check("clavier : Tab + Entrée ouvre un jour", false, e.message.split("\n")[0]));

// axe-core.
await page.addScriptTag({ content: readFileSync(require.resolve("axe-core/axe.min.js"), "utf8") });
const axe = await page.evaluate(async () => {
  const r = await window.axe.run(document, { resultTypes: ["violations"] });
  return r.violations.map((v) => `${v.impact}:${v.id}(${v.nodes.length})`);
});
check("axe-core : aucune violation", axe.length === 0, axe.join(" ") || "0");
check("fichiers chargés", missing.length === 0, `${served.length} : ${served.join(", ")}${missing.length ? " — 404 : " + missing.join(", ") : ""}`);
check("aucune erreur console", errors.length === 0, errors.slice(0, 3).join(" | "));

await page.screenshot({ path: process.env.SHOT ?? join(dir, "..", "carnet-nsh-web.png") }).catch(() => {});
await browser.close();
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  — " + r.detail : ""}`);
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
