#!/usr/bin/env node
/**
 * Presse — lot 7b : les pipelines de composition à la demande gardent-elles l'image et la fluidité ?
 *
 *   npm run build && node tools/essai-composition.mjs [--avant dossier] [--apres dist] [--preuves dossier] [--json f]
 *
 * Rejoue, dans le Chrome installé (adaptateur matériel), des scénarios où la composition demande un groupe d'effets
 * coûteux (src/gpu/composite-plein.ts) : une plaque atteinte en défilant (filtre de Paper, matière, filtres d'image),
 * un effet Canvas UI choisi après le démarrage, un effet déjà visible au premier écran. Pour chacun :
 *   délai     ms entre l'action et la première image qui a son effet (moteur().composition.manque faux et la pipeline
 *             prête) ; 0 : la pipeline était déjà là
 *   saccade   le plus long intervalle entre deux rappels requestAnimationFrame dans les 3 s qui suivent l'action
 *   écart     part des pixels qui diffèrent (somme des écarts RVB > 30) de la même vue rendue par la construction de
 *             --avant (avant le lot 7b), 4 s après l'action, mouvement réduit (l'heure du shader est figée)
 *   erreurs   erreurs de page, de console et GPU
 * Deux passages : mouvement réduit (comparaison au pixel), puis mouvement ordinaire (délai, saccade, erreurs).
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import http from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const ici = path.dirname(fileURLToPath(import.meta.url));
const APRES = path.resolve(opt("apres", path.join(ici, "../dist")));
const AVANT = opt("avant", "") && path.resolve(opt("avant", ""));
const PREUVES = opt("preuves", "");
if (PREUVES) await mkdir(PREUVES, { recursive: true });

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".bin": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm" };
async function servir(racine) {
  const s = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(racine, p);
    if (!f.startsWith(racine) || !existsSync(f)) return void res.writeHead(404).end();
    const corps = await readFile(f);
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream", "content-length": corps.length });
    res.end(corps);
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { s, base: `http://127.0.0.1:${s.address().port}/` };
}

/** Rappels requestAnimationFrame relevés dans la page (pour la saccade). */
const SONDE = () => {
  const w = window;
  w.__raf = [];
  const tic = (t) => {
    w.__raf.push(t);
    if (w.__raf.length > 4000) w.__raf.splice(0, 2000);
    requestAnimationFrame(tic);
  };
  requestAnimationFrame(tic);
};

const versStage = (sel) => async (p) =>
  p.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: "center", behavior: "instant" }), sel);
const SCENARIOS = [
  { nom: "index-filtre-paper", page: "index.html", action: versStage('[data-gl-stage="filtre"]') },
  {
    nom: "index-filtre-image",
    page: "index.html",
    avant: versStage('[data-gl-stage="filtre"]'),
    action: (p) => p.click('input[name="kind"][value="4"]', { force: true }),
  },
  { nom: "index-matiere-flammes", page: "index.html", action: versStage('[data-gl-stage="flammes"]') },
  { nom: "presse-filtres-paper", page: "presse.html", action: versStage("[data-gl-filter]") },
  { nom: "presse-givre", page: "presse.html", action: versStage('[data-gl-material="givre"]') },
  { nom: "sampler-cui-active", page: "sampler.html", action: (p) => p.evaluate(() => document.querySelector('[data-sample="cui-vhs"]')?.click()) },
  { nom: "sampler-cui-premier-ecran", page: "sampler.html#cui-ondes", action: async () => {} },
];

const ecart = (x, y) => {
  if (x.width !== y.width || x.height !== y.height) return 1;
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 30) n++;
  return n / (x.width * x.height);
};

async function jouer(base, sc, reduit, etiquette) {
  const nav = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: reduit ? "reduce" : "no-preference" });
  await ctx.addInitScript(SONDE);
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(`page : ${e.message.slice(0, 160)}`));
  p.on("console", (m) => m.type() === "error" && erreurs.push(`console : ${m.text().slice(0, 160)}`));
  await p.goto(base + sc.page);
  const allume = await p.waitForFunction(() => document.documentElement.classList.contains("gl-on"), null, { timeout: 20000 }).then(() => true, () => false);
  if (!allume) erreurs.push("gl-on jamais posé");
  await p.waitForTimeout(2500);
  if (sc.avant) {
    await sc.avant(p);
    await p.waitForTimeout(3000);
  }
  const t0 = await p.evaluate(() => performance.now());
  await sc.action(p);
  // Deux images : le moteur a lu l'action (sa demande de composition, son « manque ») avant qu'on interroge.
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // Délai : la première image où la composition ne manque plus de rien (construction du lot 7b seulement).
  const delai = await p
    .waitForFunction(
      () => {
        const c = window.__presse?.moteur?.().composition;
        if (!c) return -1;
        return !c.manque ? performance.now() : 0;
      },
      null,
      { timeout: 8000, polling: "raf" },
    )
    .then((h) => h.jsonValue(), () => NaN)
    .then((v) => (v === -1 ? null : v - t0));
  await p.waitForTimeout(Math.max(0, 4000 - (await p.evaluate((t) => performance.now() - t, t0))));
  const saccade = await p.evaluate((t) => {
    const r = window.__raf.filter((x) => x >= t && x <= t + 3000);
    let m = 0;
    for (let i = 1; i < r.length; i++) m = Math.max(m, r[i] - r[i - 1]);
    return m;
  }, t0);
  const composition = await p.evaluate(() => window.__presse?.moteur?.().composition ?? null);
  const png = await p.screenshot();
  if (PREUVES) await writeFile(path.join(PREUVES, `${sc.nom}-${etiquette}${reduit ? "-reduit" : ""}.png`), png);
  await nav.close();
  return { delai, saccade, composition, png: PNG.sync.read(png), erreurs };
}

const apres = await servir(APRES);
const avant = AVANT ? await servir(AVANT) : null;
const sortie = [];
for (const reduit of [true, false]) {
  console.log(`\n${reduit ? "Mouvement réduit" : "Mouvement ordinaire"}`);
  for (const sc of SCENARIOS) {
    const x = await jouer(apres.base, sc, reduit, "apres");
    const y = avant ? await jouer(avant.base, sc, reduit, "avant") : null;
    const e = y ? ecart(x.png, y.png) : NaN;
    const f = (v) => (Number.isFinite(v) ? v.toFixed(0) : "—");
    console.log(
      `  ${sc.nom.padEnd(26)} délai ${f(x.delai).padStart(5)} ms · saccade ${f(x.saccade).padStart(4)} ms${y ? ` (avant ${f(y.saccade)} ms)` : ""} · écart ${Number.isFinite(e) ? (e * 100).toFixed(2) + " %" : "—"} · pipelines ${JSON.stringify(x.composition?.pretes ?? [])} · erreurs ${x.erreurs.length}${y ? ` (avant ${y.erreurs.length})` : ""}`,
    );
    for (const er of x.erreurs) console.log(`    ! ${er}`);
    sortie.push({ scenario: sc.nom, reduit, delai: x.delai, saccade: x.saccade, saccadeAvant: y?.saccade ?? null, ecart: e, composition: x.composition, erreurs: x.erreurs, erreursAvant: y?.erreurs ?? null });
  }
}
apres.s.close();
avant?.s.close();
if (opt("json", "")) await writeFile(opt("json", ""), JSON.stringify(sortie, null, 2));
