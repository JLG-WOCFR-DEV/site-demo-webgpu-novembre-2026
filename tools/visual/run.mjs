// Presse — régression visuelle (D11). Chaque page est rendue dans le Chromium de Playwright, avec WebGPU, le temps et le
// hasard figés : horloge factice de Playwright (Date, performance.now, requestAnimationFrame, minuteries) avancée image
// par image, Math.random à graine. Les captures sont comparées aux références de tests/visual/baseline (pixelmatch) ;
// un écart au-delà du seuil fait échouer, l'image des différences est écrite dans test-results/visual. Les références
// sont faites sous Windows (RTX 4080, D3D12) : ailleurs, les polices et la carte donnent d'autres images, il faut les
// refaire (--update) avant de comparer.
//
//   node tools/visual/run.mjs                 compare (le serveur de prévisualisation doit tourner : npm run preview)
//   node tools/visual/run.mjs --update        réécrit les références (une page à la fois)
//   node tools/visual/run.mjs --only=matieres,orbite
//   node tools/visual/run.mjs --files=1       une page à la fois (4 par défaut)
// Chaque page est aussi rendue sans WebGPU (`nogpu`) : c'est ce que voient Firefox (hors Windows) et Safari avant 26.
// Variables : PORT (4173), PW_CHROMIUM (binaire), VISUAL_THRESHOLD (part de pixels différents tolérée, 0,004).
import "../carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import fs from "node:fs";
import path from "node:path";
import { SHOTS } from "./shots.mjs";

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? true]));
const UPDATE = args.has("update");
const ONLY = args.get("only") ? String(args.get("only")).split(",") : null;
const PORT = process.env.PORT ?? "4173";
const THRESHOLD = Number(process.env.VISUAL_THRESHOLD ?? 0.004);
const BASE = "tests/visual/baseline";
const OUT = "test-results/visual";
fs.mkdirSync(BASE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const LEGACY = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
// Sous Windows, le Chromium de Playwright rend avec la carte graphique (D3D12) : SwiftShader n'y offre pas WebGPU en mode
// réduit. `channel: "chromium"` demande le vrai Chromium, fenêtre cachée.
const browser = await chromium.launch(process.platform === "win32" ? {
  headless: true,
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : { channel: "chromium" }),
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
} : {
  executablePath: process.env.PW_CHROMIUM || (fs.existsSync(LEGACY) ? LEGACY : undefined),
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=swiftshader", "--use-vulkan=swiftshader", "--use-webgpu-adapter=swiftshader"],
});

/** Math.random à graine (mulberry32) : étincelles, éclairs, semis… tirent la même suite à chaque fois. */
const SEED = () => {
  let a = 0;
  window.__semer = () => (a = 0x9e3779b9);
  window.__semer();
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Suivi du travail GPU : chaque `queue.submit` compte jusqu'à son `onSubmittedWorkDone`. On n'avance l'horloge factice
 * que GPU au repos — sinon, sur SwiftShader, les pages lourdes empilent des minutes de travail GPU en quelques images
 * factices et le compositeur ne livre plus aucune image (capture bloquée). C'est aussi plus fidèle : une vraie page
 * est cadencée par son GPU. Demander une carte et compiler un shader comptent aussi : sinon une scène serait prête à une
 * image qui dépend de la charge, ou pas du tout.
 */
const GPU_TRACK = () => {
  if (typeof GPUQueue === "undefined") return;
  let pending = 0;
  const orig = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (cbs) {
    orig.call(this, cbs);
    pending++;
    this.onSubmittedWorkDone().then(() => pending--, () => pending--);
  };
  const suivre = (proto, nom) => {
    const f = proto[nom];
    proto[nom] = function (...a) {
      const p = f.apply(this, a);
      pending++;
      p.then(() => pending--, () => pending--);
      return p;
    };
  };
  suivre(GPU.prototype, "requestAdapter");
  suivre(GPUAdapter.prototype, "requestDevice");
  suivre(GPUShaderModule.prototype, "getCompilationInfo");
  suivre(GPUDevice.prototype, "createRenderPipelineAsync");
  suivre(GPUDevice.prototype, "createComputePipelineAsync");
  Object.defineProperty(window, "__gpuPending", { get: () => pending, configurable: true });
};

/**
 * `unParUn` (sélecteur) : ces scènes partagent la suite de Math.random et compilent en temps réel ; laissées à elles-mêmes,
 * elles démarrent dans un ordre qui dépend de la charge, et l'image change. Elles restent donc hors de la page, puis
 * entrent une à une, chacune quand la précédente est prête (`.is-gl`), horloge arrêtée et suite remise à son début.
 */
const RETENIR = (sel) => {
  const s = new CSSStyleSheet();
  s.replaceSync(`:is(${sel}):not([data-entree]) { display: none !important; }`);
  document.adoptedStyleSheets.push(s);
};
async function entrer(page, sel) {
  await page.evaluate(() => window.__semer());
  for (let i = 0, n = await page.locator(sel).count(); i < n; i++) {
    const scene = page.locator(sel).nth(i);
    await scene.evaluate((e) => { e.dataset.entree = ""; e.scrollIntoView({ block: "center" }); });
    await page.waitForFunction(([s, k]) => document.querySelectorAll(s)[k].classList.contains("is-gl"), [sel, i], { timeout: 120_000, polling: 50 });
  }
}

/** L'heure factice (ms) où commence chaque capture. */
const DEPART = 50;
const results = [];
const t0 = Date.now();
const aFaire = SHOTS.filter((s) => !ONLY || ONLY.includes(s.page));
const nomDe = (s) => `${s.page}${s.name ? `-${s.name}` : ""}.png`;
const ordre = new Map(aFaire.map((s, i) => [nomDe(s), i]));
async function capturer(shot) {
  const ctx = await browser.newContext({ viewport: shot.viewport ?? { width: 960, height: 600 }, deviceScaleFactor: 1, reducedMotion: shot.reducedMotion ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  // Les téléchargements en cours, et leur heure : au-delà de 5 s (un flux), on n'attend plus.
  const enRoute = new Map();
  page.on("request", (r) => enRoute.set(r, Date.now()));
  for (const fin of ["requestfinished", "requestfailed"]) page.on(fin, (r) => enRoute.delete(r));
  const charge = () => [...enRoute.values()].some((t) => Date.now() - t < 5000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(SEED);
  await page.addInitScript(GPU_TRACK);
  if (shot.unParUn) await page.addInitScript(RETENIR, shot.unParUn);
  // Sans WebGPU (Firefox sous Linux et macOS, Safari avant 26, vieux appareils) : la page doit rester complète, en HTML.
  if (shot.nogpu) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true }));
  // Installée une seconde plus tôt : l'horloge court jusqu'à la pause, et refuse de revenir en arrière.
  await page.clock.install({ time: new Date("2026-11-01T11:59:59Z") });
  await page.clock.pauseAt(new Date("2026-11-01T12:00:00Z"));
  await page.goto(`http://localhost:${PORT}/${shot.page}.html${shot.query ?? ""}`, { waitUntil: "load" });
  // L'heure de départ dépend de quelques millisecondes réelles ; le nombre d'images par pas en dépendrait aussi. Une page
  // très en retard part une ou plusieurs images (16 ms) plus loin.
  const heure = await page.evaluate(() => performance.now());
  await page.clock.runFor(DEPART + 16 * Math.ceil(Math.max(0, heure - DEPART) / 16) - heure);
  // Laisser vivre la page : des pas de 1/60 s d'horloge factice, entrecoupés d'un vrai répit (le GPU, les fontes,
  // les promesses de compilation avancent en temps réel).
  const idle = async () => {
    const t = Date.now();
    while (Date.now() - t < 90_000 && ((await page.evaluate(() => window.__gpuPending ?? 0)) > 0 || charge())) await page.waitForTimeout(20);
  };
  const step = async (frames) => {
    for (let k = 0; k < frames; k++) {
      await page.clock.runFor(1000 / 60);
      await idle();
      if (k % 10 === 0) await page.waitForTimeout(10); // promesses non GPU (fontes, décodage d'images)
    }
  };
  await page.waitForTimeout(1500); // compilation des pipelines (asynchrone, temps réel)
  await idle();
  await step(shot.frames ?? 120);
  if (shot.unParUn) await entrer(page, shot.unParUn);
  if (shot.before) await page.evaluate(shot.before);
  // Ce qui se monte à l'approche de l'écran compile ses pipelines en temps réel : `settle` (ms) leur en laisse le temps,
  // horloge arrêtée ; `ready` (sélecteur) attend qu'ils soient prêts.
  if (shot.settle) await page.waitForTimeout(shot.settle);
  if (shot.ready) await page.waitForFunction((sel) => document.querySelectorAll(sel).length > 0, shot.ready, { timeout: 120_000, polling: 250 }).catch(() => errors.push(`pas prêt : ${shot.ready}`));
  await step(shot.after ?? 30);
  await idle();
  const file = nomDe(shot);
  console.error(`… ${file} (${Math.round((Date.now() - t0) / 1000)} s)`);
  // La capture attend une image du compositeur : l'horloge factice continue d'avancer pendant ce temps, sinon une
  // page qui dessine dans requestAnimationFrame ne livrerait jamais l'image demandée.
  // GPU au repos, horloge arrêtée : la capture est celle de l'état atteint, à l'image près.
  let buf = await page.screenshot({ timeout: 60_000, animations: "disabled", caret: "hide" }).catch(() => null);
  if (!buf) {
    // Repli : capture directe par le protocole DevTools (n'attend pas d'image d'animation de la page).
    const cdp = await ctx.newCDPSession(page);
    buf = await cdp.send("Page.captureScreenshot", { format: "png" }).then((r) => Buffer.from(r.data, "base64"), (e) => (errors.push(`capture : ${String(e).slice(0, 100)}`), null));
  }
  await ctx.close();
  if (!buf) {
    results.push({ file, status: "ÉCHEC (capture)", errors });
    return;
  }
  const ref = path.join(BASE, file);
  if (UPDATE || !fs.existsSync(ref)) {
    fs.writeFileSync(ref, buf);
    results.push({ file, status: UPDATE ? "référence écrite" : "nouvelle référence", errors });
    return;
  }
  const a = PNG.sync.read(fs.readFileSync(ref));
  const b = PNG.sync.read(buf);
  if (a.width !== b.width || a.height !== b.height) {
    results.push({ file, status: "ÉCHEC (taille)", errors });
    return;
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.12 });
  const part = n / (a.width * a.height);
  const ok = part <= (shot.threshold ?? THRESHOLD);
  if (!ok) {
    fs.writeFileSync(path.join(OUT, file.replace(".png", "-diff.png")), PNG.sync.write(diff));
    fs.writeFileSync(path.join(OUT, file.replace(".png", "-actual.png")), buf);
  }
  results.push({ file, status: ok ? "ok" : "ÉCHEC", diff: `${(part * 100).toFixed(2)} %`, errors });
}
// Une capture qui diffère est reprise seule, une fois, et le résultat le dit (« reprise 1 ») : une vraie régression échoue
// encore, une capture instable se voit.
const restant = [...aFaire];
await Promise.all(Array.from({ length: UPDATE ? 1 : Math.max(1, Number(args.get("files")) || 4) }, async () => {
  for (let shot; (shot = restant.shift()); ) await capturer(shot);
}));
for (let essai = 1; essai <= 1 && !UPDATE; essai++) {
  for (const shot of aFaire) {
    const i = results.findIndex((r) => r.file === nomDe(shot) && r.status.startsWith("ÉCHEC"));
    if (i < 0) continue;
    results.splice(i, 1);
    await capturer(shot);
    results.at(-1).reprises = essai;
  }
}
await browser.close();
results.sort((a, b) => ordre.get(a.file) - ordre.get(b.file));
let failed = 0;
for (const r of results) {
  const bad = r.status.startsWith("ÉCHEC") || r.errors.length;
  failed += bad ? 1 : 0;
  console.log(`${bad ? "✗" : "✓"} ${r.file.padEnd(34)} ${r.status}${r.diff ? ` · ${r.diff}` : ""}${r.reprises ? ` · reprise ${r.reprises}` : ""}${r.errors.length ? ` · ${r.errors.length} erreur(s) : ${r.errors[0].slice(0, 120)}` : ""}`);
}
console.log(`${results.length - failed}/${results.length} captures conformes`);
process.exitCode = failed ? 1 : 0;
