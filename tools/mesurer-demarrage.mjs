#!/usr/bin/env node
/**
 * Presse — lot 7a : que coûte le démarrage d'une page, du premier octet à la première image GPU visible ?
 *
 *   npm run build && npm run mesurer:demarrage -- [--n 10] [--pages index.html,presse.html,diapo-demos.html]
 *                                                [--cas froid,tiede,chaud] [--latence 0] [--canal chrome] [--fenetre]
 *                                                [--verifier] [--lisible] [--preuves dossier] [--dist dossier]
 *                                                [--json sortie.json]
 *
 * Sert dist/ comme tools/mesurer-prechargement.mjs (petit serveur, « cache-control: max-age=600 » et compression gzip
 * comme un hébergeur statique, latence ajoutée au choix, journal des requêtes et de leurs octets), dans le Chrome installé (le Chromium
 * fourni n'a pas WebGPU sous Windows), adaptateur matériel demandé. L'adaptateur obtenu est relevé à chaque tour : un
 * adaptateur logiciel (SwiftShader, « fallback ») est signalé et rend la série fausse.
 *
 * Aucune instrumentation n'est ajoutée au code des pages : une sonde posée avant tout script (addInitScript) enveloppe
 * les appels WebGPU et lit les entrées de performance. Toutes les heures sont en ms depuis le début de la navigation
 * (performance.timeOrigin) :
 *   html        document reçu (responseEnd de l'entrée navigation)
 *   peinture    première peinture avec contenu (FCP) : le HTML est lisible
 *   modules     dernier fichier .js arrivé avant la demande d'adaptateur du moteur (code nécessaire au démarrage) ;
 *               dcl : DOMContentLoaded (les modules d'entrée ont été exécutés)
 *   polices     dernière fonte (.woff2) arrivée, ou dernier document.fonts.load() tenu, avant la demande d'adaptateur
 *               (ce que la page attend avant le GPU) ; polices tardives : fontes arrivées ensuite, avant l'image
 *   adaptateur  navigator.gpu.requestAdapter() du moteur (powerPreference « high-performance ») : début, fin
 *   device      adapter.requestDevice() du moteur : début, fin
 *   WGSL        du premier createShaderModule() du moteur au dernier getCompilationInfo() tenu
 *   pipelines   du premier create*Pipeline* du device du moteur à la dernière promesse tenue (avant l'image visible),
 *               et la durée de chacune par étiquette
 *   atlas       atlas précalculé (sdf/text.*, msdf/*) demandé, puis reçu ; texte : fin de la première mise en page
 *               du texte (mesure « presse:text-layout » de src/gpu/text.ts, qui dessine les glyphes manquants)
 *   gl-on       la classe html.gl-on posée : le canvas paraît, le DOM ne peint plus ce que le GPU peint
 *   image GPU   première image GPU réellement visible : rappel requestAnimationFrame qui suit le premier
 *               getCurrentTexture() du canvas du moteur une fois gl-on posé (le canvas est affiché, l'image est
 *               présentée à cette image-là)
 *
 * Trois cas :
 *   froid  un Chrome lancé pour le tour, profil neuf : cache HTTP vide, processus GPU neuf, cache de shaders de Chrome
 *          vide (le cache de shaders du pilote, propre au système, reste : voir les limites dans la feuille de route)
 *   tiede  Chrome déjà lancé et échauffé (chaque page visitée une fois, non comptée) ; contexte neuf : cache HTTP vide,
 *          processus GPU et caches de shaders chauds
 *   chaud  la même page rechargée dans le contexte du tour tiède : cache HTTP plein, tout est chaud
 * Ordre : les pages alternent à chaque tour ; froid d'abord, puis tiède et chaud.
 *
 * --verifier : une visite tiède de plus par page, avec des captures d'écran 0, 250, 500, 1000 et 2000 ms après l'image
 * GPU relevée, comparées à une capture où le canvas est masqué (gl-on gardé : le DOM ne peint plus ce que le GPU
 * peint) : la part de pixels que le canvas ajoute dit si l'image relevée montre déjà le contenu. Une capture prend
 * elle-même quelques dizaines de ms : « 0 ms » est approché.
 *
 * --lisible (lot 7b) : quand le contenu est-il réellement lisible, et le reste-t-il au relais DOM → GPU ? Une visite
 * de référence sans WebGPU (navigator.gpu retiré : la page reste son HTML) donne l'encre du premier écran (pixels
 * loin du fond, le ton le plus fréquent). Puis, pour chaque cas demandé, des visites filmées (screencast de Chrome,
 * chaque image horodatée) : pour chaque image, la part de cette encre présente à l'écran (à un pixel près). On en tire
 *   lisible      première image où au moins 80 % de l'encre est là (le HTML, puis le GPU)
 *   creux        part minimale de l'encre entre gl-on et la fin du film (100 % : aucun blanc au relais)
 *   sous 50 %    durée cumulée, après la première image lisible, où moins de la moitié de l'encre est à l'écran
 *   stable       heure à partir de laquelle l'encre reste au-dessus de 80 % jusqu'à la fin du film
 * Le film dure jusqu'à 3 s après l'image GPU relevée. --preuves dossier : les images du film autour du relais (la
 * dernière avant gl-on, la première après, +250 ms, la dernière), en PNG, pour les regarder.
 * --dist dossier : sert ce dossier au lieu de dist/ (comparer deux constructions sur la même machine).
 */
import "./carte.mjs"; // prend son tour : gpu mesure
import { chromium } from "playwright";
import http from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { preparerCorpsHttp } from "../src/vitrine/site-disque.ts";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const N = +opt("n", 10);
const PAGES = String(opt("pages", "index.html,presse.html,diapo-demos.html")).split(",");
const CAS = String(opt("cas", "froid,tiede,chaud")).split(",");
const LATENCE = +opt("latence", 0);
const DELAI = 20000;
const racine = path.resolve(opt("dist", path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist")));
for (const p of PAGES) if (!existsSync(path.join(racine, p))) throw new Error(`dist/${p} absent : npm run build d'abord`);

// ——— Le serveur (comme mesurer-prechargement.mjs) ———
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".wgsl": "text/plain", ".bin": "application/octet-stream", ".ktx2": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm" };
const journal = [];
const cacheGzip = new Map();
const serveur = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith("/")) p += "index.html";
  const ligne = { chemin: u.pathname, octets: 0, statut: 200 };
  journal.push(ligne);
  if (LATENCE) await new Promise((r) => setTimeout(r, LATENCE));
  const f = path.join(racine, p);
  if (!f.startsWith(racine) || !existsSync(f)) {
    ligne.statut = 404;
    res.writeHead(404).end();
    return;
  }
  const brut = await readFile(f);
  const ext = path.extname(p).toLowerCase();
  const pret = preparerCorpsHttp(ext, brut, req.headers["accept-encoding"], cacheGzip, f);
  ligne.octets = pret.corps.length;
  res.writeHead(200, { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": "max-age=600", "content-length": pret.corps.length, ...pret.entetes });
  res.end(pret.corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${serveur.address().port}/`;

// ——— La sonde, posée avant tout script de la page ———
const SONDE = () => {
  const w = window;
  const now = () => performance.now();
  const d = (w.__dem = { adaptateurs: [], devices: 0, wgsl: [], pipelines: [], polices: [], glOn: null, premiereTexture: null, image: null, info: null, erreursGpu: [] });
  const moteurCanvas = (c) => c instanceof HTMLCanvasElement && (c.id === "gl" || c.classList.contains("presse-canvas"));
  const glOn = () => document.documentElement?.classList.contains("gl-on");
  new MutationObserver(() => {
    if (d.glOn === null && glOn()) d.glOn = now();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  if (!w.GPU) return;
  const MOTEUR = Symbol("moteur");
  const ra = GPU.prototype.requestAdapter;
  GPU.prototype.requestAdapter = function (o) {
    const r = { debut: now(), fin: null, moteur: o?.powerPreference === "high-performance" };
    d.adaptateurs.push(r);
    return ra.call(this, o).then((ad) => {
      r.fin = now();
      if (ad && r.moteur) {
        ad[MOTEUR] = r;
        const i = ad.info ?? {};
        d.info ??= { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description, fallback: !!(i.isFallbackAdapter ?? ad.isFallbackAdapter) };
      }
      return ad;
    });
  };
  const rd = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function (o) {
    const r = this[MOTEUR];
    if (r) r.device = { debut: now(), fin: null };
    d.devices++;
    return rd.call(this, o).then((dev) => {
      if (r) {
        r.device.fin = now();
        dev[MOTEUR] = true;
        dev.addEventListener("uncapturederror", (e) => d.erreursGpu.push(String(e.error?.message ?? e).slice(0, 160)));
      }
      return dev;
    });
  };
  // Modules WGSL du moteur : création, puis getCompilationInfo() attendu par le moteur avant ses pipelines.
  const csm = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function (desc) {
    const m = csm.call(this, desc);
    if (this[MOTEUR]) {
      d.wgsl.push({ debut: now(), fin: null, etiquette: desc?.label ?? "" });
      m[MOTEUR] = d.wgsl.at(-1);
    }
    return m;
  };
  const gci = GPUShaderModule.prototype.getCompilationInfo;
  GPUShaderModule.prototype.getCompilationInfo = function () {
    const r = this[MOTEUR];
    return gci.call(this).then((i) => (r && (r.fin = now()), i));
  };
  for (const nom of ["createRenderPipelineAsync", "createComputePipelineAsync"]) {
    const f = GPUDevice.prototype[nom];
    GPUDevice.prototype[nom] = function (desc) {
      if (!this[MOTEUR]) return f.call(this, desc);
      const r = { asynchrone: true, debut: now(), fin: null, etiquette: desc?.label ?? "" };
      d.pipelines.push(r);
      return f.call(this, desc).then((p) => ((r.fin = now()), p));
    };
  }
  for (const nom of ["createRenderPipeline", "createComputePipeline"]) {
    const f = GPUDevice.prototype[nom];
    GPUDevice.prototype[nom] = function (desc) {
      if (!this[MOTEUR]) return f.call(this, desc);
      const r = { asynchrone: false, debut: now(), fin: null, etiquette: desc?.label ?? "" };
      d.pipelines.push(r);
      const p = f.call(this, desc);
      r.fin = now();
      return p;
    };
  }
  const ld = FontFaceSet.prototype.load;
  FontFaceSet.prototype.load = function (...x) {
    const r = { debut: now(), fin: null };
    d.polices.push(r);
    return ld.apply(this, x).finally(() => (r.fin = now()));
  };
  const gct = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    if (d.image === null && moteurCanvas(this.canvas)) {
      d.premiereTexture ??= now();
      if (glOn() && !d.attente) {
        d.glOn ??= now();
        d.attente = true;
        requestAnimationFrame(() => (d.image = now()));
      }
    }
    return gct.call(this);
  };
};

/** Lu dans la page à la fin du tour. */
const RELEVE = () => {
  const d = window.__dem;
  const n = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
  const fin = d.image ?? Infinity;
  const res = performance.getEntriesByType("resource");
  const mot = d.adaptateurs.find((x) => x.moteur) ?? null;
  const avantAdaptateur = mot ? mot.debut : fin;
  const js = res.filter((r) => /\.js(\?|$)/.test(r.name) && r.startTime < fin);
  const jsAvant = js.filter((r) => r.startTime < avantAdaptateur);
  const fontes = res.filter((r) => /\.woff2?(\?|$)/.test(r.name) && r.startTime < fin);
  const atlas = res.filter((r) => /\/(sdf\/text|msdf\/[\w-]+)\./.test(r.name) && r.startTime < fin);
  const texte = performance.getEntriesByName("presse:text-layout").filter((m) => m.startTime < fin);
  const pip = d.pipelines.filter((p) => p.debut < fin);
  const max = (xs) => (xs.length ? Math.max(...xs) : null);
  const min = (xs) => (xs.length ? Math.min(...xs) : null);
  return {
    livraison: n.deliveryType ?? "",
    html: n.responseEnd,
    dcl: n.domContentLoadedEventEnd,
    peinture: fcp,
    modules: max(jsAvant.map((r) => r.responseEnd)),
    jsAvant: jsAvant.length,
    jsTotal: js.length,
    jsOctets: js.reduce((s, r) => s + (r.transferSize || 0), 0),
    // Polices attendues avant le moteur (la page les attend avant de demander l'adaptateur), puis la dernière arrivée.
    polices: max([...fontes.filter((r) => r.responseEnd <= avantAdaptateur).map((r) => r.responseEnd), ...d.polices.filter((p) => p.fin !== null && p.fin <= avantAdaptateur).map((p) => p.fin)]),
    policesTard: max(fontes.filter((r) => r.responseEnd > avantAdaptateur).map((r) => r.responseEnd)),
    fontes: fontes.length,
    adaptateurDebut: mot?.debut ?? null,
    adaptateurFin: mot?.fin ?? null,
    deviceDebut: mot?.device?.debut ?? null,
    deviceFin: mot?.device?.fin ?? null,
    adaptateursDemandes: d.adaptateurs.length,
    devices: d.devices,
    wgslDebut: min(d.wgsl.filter((x) => x.debut < fin).map((x) => x.debut)),
    wgslFin: max(d.wgsl.filter((x) => x.debut < fin && x.fin !== null).map((x) => x.fin)),
    pipelinesDebut: min(pip.map((p) => p.debut)),
    pipelinesListe: pip.map((p) => ({ e: p.etiquette, debut: p.debut, ms: (p.fin ?? Infinity) - p.debut })),
    pipelinesFin: max(pip.map((p) => p.fin ?? Infinity)),
    pipelinesN: pip.length,
    pipelinesSync: pip.filter((p) => !p.asynchrone).length,
    pipelinesSyncMs: pip.filter((p) => !p.asynchrone).reduce((s, p) => s + (p.fin - p.debut), 0),
    atlasDemande: min(atlas.map((r) => r.startTime)),
    atlas: max(atlas.map((r) => r.responseEnd)),
    texte: texte.length ? texte[0].startTime + texte[0].duration : null,
    texteMs: texte.reduce((s, m) => s + m.duration, 0),
    premiereTexture: d.premiereTexture,
    glOn: d.glOn,
    image: d.image,
    info: d.info,
    erreursGpu: d.erreursGpu,
  };
};

const ARGS = ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"];
const lancer = () => chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre"), args: ARGS });
const nouveauContexte = async (nav) => {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(SONDE);
  return ctx;
};

/** Une visite : navigue, attend l'image GPU visible (ou l'échéance), relève. */
async function visite(p, page) {
  const erreurs = [];
  const surErreur = (e) => erreurs.push(`page : ${e.message.slice(0, 160)}`);
  const surConsole = (m) => m.type() === "error" && erreurs.push(`console : ${m.text().slice(0, 160)}`);
  p.on("pageerror", surErreur);
  p.on("console", surConsole);
  const debutJournal = journal.length;
  await p.goto(base + page, { waitUntil: "commit" });
  const vue = await p.waitForFunction(() => window.__dem?.image !== null, null, { timeout: DELAI }).then(() => true, () => false);
  // Les entrées tardives (FCP, ressources) ont le temps d'arriver.
  await p.waitForTimeout(300);
  const m = await p.evaluate(RELEVE);
  p.off("pageerror", surErreur);
  p.off("console", surConsole);
  const req = journal.slice(debutJournal);
  m.requetes = req.length;
  m.octetsServis = req.reduce((s, r) => s + r.octets, 0);
  m.echecsServeur = req.filter((r) => r.statut !== 200).map((r) => `${r.statut} ${r.chemin}`);
  m.erreurs = [...erreurs, ...m.erreursGpu.map((e) => `gpu : ${e}`), ...m.echecsServeur.map((e) => `serveur : ${e}`)];
  if (!vue) m.erreurs.push(m.glOn === null ? "pas d'image GPU dans les 20 s (gl-on jamais posé)" : "gl-on posé, pas d'image dans les 20 s");
  if (m.info?.fallback) m.erreurs.push("adaptateur logiciel (fallback)");
  return m;
}

const resultats = { date: new Date().toISOString(), n: N, latence: LATENCE, pages: PAGES, cas: {}, adaptateur: null, chrome: "" };
for (const c of CAS) resultats.cas[c] = Object.fromEntries(PAGES.map((p) => [p, []]));
const ordre = (i) => PAGES.map((_, k) => PAGES[(k + i) % PAGES.length]);
const garder = (m) => {
  resultats.adaptateur ??= m.info;
  return m;
};

if (CAS.includes("froid")) {
  for (let i = 0; i < N; i++) {
    for (const page of ordre(i)) {
      const nav = await lancer();
      resultats.chrome ||= nav.version();
      const ctx = await nouveauContexte(nav);
      const p = await ctx.newPage();
      resultats.cas.froid[page].push(garder(await visite(p, page)));
      await nav.close();
    }
    process.stdout.write(`froid ${i + 1}/${N}\r`);
  }
}
if (CAS.includes("tiede") || CAS.includes("chaud")) {
  const nav = await lancer();
  resultats.chrome ||= nav.version();
  // Échauffement : chaque page une fois (processus GPU, caches de shaders), non compté.
  {
    const ctx = await nouveauContexte(nav);
    const p = await ctx.newPage();
    for (const page of PAGES) await visite(p, page);
    await ctx.close();
  }
  for (let i = 0; i < N; i++) {
    for (const page of ordre(i)) {
      const ctx = await nouveauContexte(nav);
      const p = await ctx.newPage();
      const t = garder(await visite(p, page));
      if (CAS.includes("tiede")) resultats.cas.tiede[page].push(t);
      // Une page sans moteur de page (ou en échec) ne se recharge pas plus vite : on la recharge quand même.
      if (CAS.includes("chaud")) resultats.cas.chaud[page].push(garder(await visite(p, page)));
      await ctx.close();
    }
    process.stdout.write(`tiède/chaud ${i + 1}/${N}\r`);
  }
  await nav.close();
}

// ——— Vérification par captures : l'image relevée montre-t-elle déjà le contenu peint par le GPU ? ———
if (a.includes("--verifier")) {
  const ecart = (x, y) => {
    const p = PNG.sync.read(x);
    const q = PNG.sync.read(y);
    let n = 0;
    for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) > 30) n++;
    return n / (p.width * p.height);
  };
  const nav = await lancer();
  resultats.verification = {};
  console.log("\nVérification : part des pixels que le canvas ajoute (capture comparée au canvas masqué)");
  for (const page of PAGES) {
    const ctx = await nouveauContexte(nav);
    const p = await ctx.newPage();
    await p.goto(base + page, { waitUntil: "commit" });
    await p.waitForFunction(() => window.__dem?.image !== null, null, { timeout: DELAI });
    const t0 = await p.evaluate(() => window.__dem.image);
    const captures = [];
    for (const t of [0, 250, 500, 1000, 2000]) {
      const maintenant = await p.evaluate(() => performance.now());
      if (t0 + t > maintenant) await p.waitForTimeout(t0 + t - maintenant);
      captures.push([t, await p.screenshot()]);
    }
    await p.addStyleTag({ content: "#gl, .presse-canvas { visibility: hidden !important; }" });
    const sansCanvas = await p.screenshot();
    const v = (resultats.verification[page] = Object.fromEntries(captures.map(([t, c]) => [t, ecart(c, sansCanvas)])));
    console.log(`  ${page.padEnd(18)} ${Object.entries(v).map(([t, x]) => `+${t} ms ${(x * 100).toFixed(1)} %`).join(" · ")}`);
    await ctx.close();
  }
  await nav.close();
}
// ——— Lisibilité (lot 7b) : l'encre du premier écran est-elle à l'écran, avant, pendant et après le relais ? ———
if (a.includes("--lisible")) {
  const N_LIS = +opt("n-lisible", 3);
  const PREUVES = opt("preuves", "");
  if (PREUVES) await mkdir(PREUVES, { recursive: true });
  // Luminance d'une image PNG décodée, et le fond : le ton le plus fréquent.
  const lum = (png) => {
    const l = new Uint8Array(png.width * png.height);
    for (let i = 0, j = 0; j < l.length; i += 4, j++) l[j] = (png.data[i] * 54 + png.data[i + 1] * 183 + png.data[i + 2] * 19) >> 8;
    return l;
  };
  const fondDe = (l) => {
    const h = new Uint32Array(256);
    for (const v of l) h[v]++;
    return h.indexOf(Math.max(...h));
  };
  const SEUIL = 60;
  /** Part de l'encre de référence présente dans l'image (un pixel d'encre, à un pixel près). */
  const part = (ref, img) => {
    const { l: lr, fond, w, h, n } = ref;
    const li = lum(img);
    let vus = 0;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        if (Math.abs(lr[k] - fond) <= SEUIL) continue;
        let ok = false;
        for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) ok = Math.abs(li[k + dy * w + dx] - fond) > SEUIL;
        if (ok) vus++;
      }
    return n ? vus / n : NaN;
  };
  const SANS_GPU = () => Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });
  /** Une visite filmée : chaque image du screencast, horodatée en ms depuis le début de la navigation. */
  async function filmer(ctx, page, ref, etiquette) {
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    const brutes = [];
    cdp.on("Page.screencastFrame", (f) => {
      brutes.push({ ts: f.metadata.timestamp * 1000, data: f.data });
      cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => undefined);
    });
    await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 1440, maxHeight: 900 });
    await p.goto(base + page, { waitUntil: "commit" });
    const vue = await p.waitForFunction(() => window.__dem?.image !== null, null, { timeout: DELAI }).then(() => true, () => false);
    await p.waitForTimeout(3000);
    const { origine, glOn, image, fcp } = await p.evaluate(() => ({ origine: performance.timeOrigin, glOn: window.__dem.glOn, image: window.__dem.image, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null }));
    await cdp.send("Page.stopScreencast").catch(() => undefined);
    await p.close();
    const film = brutes.map((f) => ({ t: f.ts - origine, png: PNG.sync.read(Buffer.from(f.data, "base64")) })).filter((f) => f.t >= 0);
    for (const f of film) f.part = f.png.width === ref.w && f.png.height === ref.h ? part(ref, f.png) : NaN;
    const SEUIL_LISIBLE = 0.8;
    const lisible = film.find((f) => f.part >= SEUIL_LISIBLE)?.t ?? null;
    const apres = film.filter((f) => glOn !== null && f.t >= glOn);
    const creux = apres.length ? Math.min(...apres.map((f) => f.part)) : NaN;
    let sous50 = 0;
    for (let i = 0; i < film.length - 1; i++) if (lisible !== null && film[i].t >= lisible && film[i].part < 0.5) sous50 += film[i + 1].t - film[i].t;
    let stable = null;
    for (let i = film.length - 1; i >= 0 && film[i].part >= SEUIL_LISIBLE; i--) stable = film[i].t;
    if (PREUVES && film.length) {
      const avant = film.filter((f) => glOn !== null && f.t < glOn).at(-1);
      const premiere = apres[0];
      const plus250 = apres.find((f) => f.t >= (premiere?.t ?? 0) + 250);
      for (const [nom, f] of [["1-avant-gl-on", avant], ["2-premiere-apres", premiere], ["3-plus-250ms", plus250], ["4-fin", film.at(-1)]]) {
        if (f) await writeFile(path.join(PREUVES, `${etiquette}-${nom}-${Math.round(f.t)}ms-${Math.round(f.part * 100)}pc.png`), PNG.sync.write(f.png));
      }
    }
    return { vue, fcp, glOn, image, lisible, creux, sous50, stable, images: film.length, courbe: film.map((f) => [Math.round(f.t), Math.round(f.part * 1000) / 1000]) };
  }
  resultats.lisibilite = {};
  console.log("\nLisibilité : part de l'encre du premier écran HTML présente à l'écran (screencast)");
  for (const page of PAGES) {
    // Référence : la page sans WebGPU, fontes chargées, au repos.
    const navRef = await lancer();
    const ctxRef = await navRef.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctxRef.addInitScript(SANS_GPU);
    const pr = await ctxRef.newPage();
    await pr.goto(base + page, { waitUntil: "load" });
    await pr.evaluate(() => document.fonts.ready);
    await pr.waitForTimeout(1500);
    const pngRef = PNG.sync.read(await pr.screenshot());
    await navRef.close();
    const lr = lum(pngRef);
    const fond = fondDe(lr);
    let n = 0;
    for (const v of lr) if (Math.abs(v - fond) > SEUIL) n++;
    const ref = { l: lr, fond, w: pngRef.width, h: pngRef.height, n };
    if (PREUVES) await writeFile(path.join(PREUVES, `${page}-0-reference-html.png`), PNG.sync.write(pngRef));
    const r = (resultats.lisibilite[page] = { encreReference: n / (ref.w * ref.h), fond, cas: {} });
    for (const c of CAS.filter((x) => x !== "chaud")) {
      const visites = (r.cas[c] = []);
      let nav = c === "tiede" ? await lancer() : null;
      if (nav) {
        const ctx = await nouveauContexte(nav);
        await (await ctx.newPage()).goto(base + page).catch(() => undefined);
        await new Promise((res) => setTimeout(res, 4000));
        await ctx.close();
      }
      for (let i = 0; i < N_LIS; i++) {
        const nv = nav ?? (await lancer());
        const ctx = await nouveauContexte(nv);
        visites.push(await filmer(ctx, page, ref, `${page}-${c}-${i + 1}`));
        await ctx.close();
        if (!nav) await nv.close();
      }
      if (nav) await nav.close();
      const q = (g) => quantile(visites.map(g), 0.5);
      const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : "—");
      console.log(`  ${page.padEnd(18)} ${c.padEnd(6)} FCP ${f0(q((v) => v.fcp))} · lisible ${f0(q((v) => v.lisible))} · gl-on ${f0(q((v) => v.glOn))} · creux ${(q((v) => v.creux) * 100).toFixed(0)} % · sous 50 % ${f0(q((v) => v.sous50))} ms · stable ${f0(q((v) => v.stable))} (médianes, ${visites.length} visites, ${f0(q((v) => v.images))} images filmées)`);
    }
  }
}
serveur.close();

// ——— Statistiques ———
function quantile(xs, q) {
  const v = xs.filter((x) => Number.isFinite(x)).sort((p, r) => p - r);
  if (!v.length) return NaN;
  const i = (v.length - 1) * q;
  return v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i - Math.floor(i));
}
const JALONS = [
  ["html", (m) => m.html],
  ["peinture (FCP)", (m) => m.peinture],
  ["dcl", (m) => m.dcl],
  ["modules", (m) => m.modules],
  ["polices", (m) => m.polices],
  ["polices tardives", (m) => m.policesTard],
  ["adaptateur début", (m) => m.adaptateurDebut],
  ["adaptateur (durée)", (m) => m.adaptateurFin - m.adaptateurDebut],
  ["device (durée)", (m) => m.deviceFin - m.deviceDebut],
  ["WGSL compilé (durée)", (m) => m.wgslFin - m.wgslDebut],
  ["pipelines début", (m) => m.pipelinesDebut],
  ["pipelines (durée)", (m) => m.pipelinesFin - m.pipelinesDebut],
  ["atlas demandé", (m) => m.atlasDemande],
  ["atlas reçu", (m) => m.atlas],
  ["texte mis en page", (m) => m.texte],
  ["texte (durée)", (m) => m.texteMs],
  ["gl-on", (m) => m.glOn],
  ["image GPU visible", (m) => m.image],
  ["FCP → image GPU", (m) => m.image - m.peinture],
];
const f = (x) => (Number.isFinite(x) ? x.toFixed(0) : "—");
resultats.resume = {};
console.log(`\nChrome ${resultats.chrome} · adaptateur : ${JSON.stringify(resultats.adaptateur)} · ${N} tours par cas · latence ${LATENCE} ms`);
for (const c of CAS) {
  resultats.resume[c] = {};
  for (const page of PAGES) {
    const ms = resultats.cas[c][page];
    const ok = ms.filter((m) => Number.isFinite(m.image));
    const r = (resultats.resume[c][page] = { n: ms.length, visibles: ok.length, erreurs: ms.flatMap((m) => m.erreurs), jalons: {} });
    console.log(`\n${c} · ${page} : image GPU ${ok.length}/${ms.length}, erreurs ${r.erreurs.length}`);
    console.log("                        médiane      p90      min      max");
    for (const [nom, g] of JALONS) {
      const v = ms.map(g);
      const s = (r.jalons[nom] = { mediane: quantile(v, 0.5), p90: quantile(v, 0.9), min: quantile(v, 0), max: quantile(v, 1) });
      console.log(`  ${nom.padEnd(20)} ${f(s.mediane).padStart(7)} ${f(s.p90).padStart(8)} ${f(s.min).padStart(8)} ${f(s.max).padStart(8)}`);
    }
    const m0 = ms[0];
    if (m0) {
      const med = (g) => f(quantile(ms.map(g), 0.5));
      console.log(`  comptes (médiane) : js avant adaptateur ${med((m) => m.jsAvant)}, js avant image ${med((m) => m.jsTotal)} (${med((m) => m.jsOctets / 1024)} Kio transférés), pipelines ${med((m) => m.pipelinesN)} (dont synchrones ${med((m) => m.pipelinesSync)}, ${med((m) => m.pipelinesSyncMs)} ms), adaptateurs demandés ${med((m) => m.adaptateursDemandes)}, devices ${med((m) => m.devices)}, requêtes ${med((m) => m.requetes)} (${med((m) => m.octetsServis / 1024)} Kio servis)`);
    }
    // Les pipelines les plus longues (médiane par étiquette).
    const parEtiquette = {};
    for (const m of ms) for (const p of m.pipelinesListe) (parEtiquette[p.e] ??= []).push(p.ms);
    r.pipelines = Object.fromEntries(Object.entries(parEtiquette).map(([e, v]) => [e, quantile(v, 0.5)]).sort((x, y) => y[1] - x[1]));
    console.log(`  pipelines les plus longues (médiane) : ${Object.entries(r.pipelines).slice(0, 5).map(([e, v]) => `${e || "?"} ${f(v)}`).join(", ")}`);
    for (const e of [...new Set(r.erreurs)].slice(0, 6)) console.log(`  ! ${e} (×${r.erreurs.filter((x) => x === e).length})`);
  }
}
if (opt("json", "")) await writeFile(opt("json", ""), JSON.stringify(resultats, null, 2));
