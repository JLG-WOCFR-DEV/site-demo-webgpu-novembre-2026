/**
 * Presse — lot 10 : la partie OBSERVÉE de `presse doctor <page> --navigateur` (la partie statique : doctor.ts).
 *
 * Chargé seulement avec `--navigateur` : Playwright n'est pas requis pour l'analyse statique. La recette, la même que
 * tools/mesurer-demarrage.mjs et tools/essai-repli-html.mjs, en plus court :
 *   - dist/ servi par un petit serveur local (127.0.0.1, port libre), compressé en gzip et sans cache ; toute requête hors
 *     de ce serveur est bloquée et rapportée (le diagnostic reste local, rien ne part sur le réseau) ;
 *   - Chrome installé par défaut (`--canal chrome` : le Chromium fourni n'a pas WebGPU sous Windows ; `--canal
 *     chromium` pour lui), adaptateur matériel demandé ; un contexte neuf par visite (cache vide) ;
 *   - une sonde posée avant tout script (addInitScript), sans rien changer au code des pages : demande d'adaptateur,
 *     adaptateur obtenu (logiciel ou non), erreurs WebGPU non capturées, première image GPU présentée (rappel
 *     requestAnimationFrame qui suit le premier getCurrentTexture() de n'importe quel canvas WebGPU : moteur de page
 *     ou effet en composant), pose de html.gl-on et image du moteur de page (même règle sur canvas#gl, une fois
 *     gl-on posé : tools/mesurer-demarrage.mjs) ; FCP, DOMContentLoaded, load par les entrées de performance ;
 *   - visites : `gpu` (WebGPU tel que le navigateur le donne) et `repli` (navigator.gpu retiré : la machine sans
 *     matériel) ; `--visites gpu` ou `--visites repli` pour une seule.
 * Octets transférés : ceux du navigateur (Request.sizes() : en-têtes + corps reçus, compressés en gzip pour les types texte).
 * Le budget JS gzip, lui, est recalculé en gzip -9 sur les fichiers servis depuis dist/ (doctor.ts).
 *
 * Erreurs : Playwright absent, navigateur introuvable, page absente de dist/ → ErreurPresse « absent » (code 3).
 */
import http from "node:http";
import fs from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ErreurPresse } from "./coeur.ts";
import { genreRessource } from "./doctor.ts";
import { preparerCorpsHttp } from "../../src/vitrine/site-disque.ts";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".wgsl": "text/plain", ".bin": "application/octet-stream", ".ktx2": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".txt": "text/plain" };

/** Un serveur statique de `dist` sur 127.0.0.1 (port libre). */
async function servir(dist) {
  const base = path.resolve(dist);
  const cacheGzip = new Map();
  const serveur = http.createServer(async (req, res) => {
    let p;
    try {
      p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      return void res.writeHead(400).end();
    }
    if (p.endsWith("/")) p += "index.html";
    const f = path.resolve(base, `.${p}`);
    if (!f.startsWith(base + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return void res.writeHead(404).end();
    const brut = await readFile(f).catch(() => null);
    if (!brut) return void res.writeHead(500).end();
    const ext = path.extname(f).toLowerCase();
    const pret = preparerCorpsHttp(ext, brut, req.headers["accept-encoding"], cacheGzip, f);
    res.writeHead(200, { "content-type": TYPES[ext] ?? "application/octet-stream", "content-length": pret.corps.length, "cache-control": "no-store", ...pret.entetes });
    res.end(pret.corps);
  });
  await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
  return { serveur, origine: `http://127.0.0.1:${serveur.address().port}` };
}

/** La sonde, posée avant tout script de la page (sérialisée par Playwright : JavaScript seul). */
const SONDE = (sansGpu) => {
  if (sansGpu) Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });
  const now = () => performance.now();
  const d = (window.__doctor = { webgpu: !!navigator.gpu, adaptateurDemande: null, adaptateurNul: false, info: null, glOn: null, image: null, imageMoteur: null, attente: false, attenteMoteur: false, erreursGpu: [] });
  const glOn = () => document.documentElement?.classList.contains("gl-on");
  new MutationObserver(() => {
    if (d.glOn === null && glOn()) d.glOn = now();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  if (sansGpu || !window.GPU) return;
  const ra = GPU.prototype.requestAdapter;
  GPU.prototype.requestAdapter = function (o) {
    d.adaptateurDemande ??= now();
    return ra.call(this, o).then((ad) => {
      if (!ad) d.adaptateurNul = true;
      else if (!d.info) {
        const i = ad.info ?? {};
        d.info = { vendor: i.vendor ?? "", architecture: i.architecture ?? "", description: i.description ?? "", logiciel: !!(i.isFallbackAdapter ?? ad.isFallbackAdapter) };
      }
      return ad;
    });
  };
  const rd = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function (o) {
    return rd.call(this, o).then((dev) => {
      dev.addEventListener("uncapturederror", (e) => d.erreursGpu.length < 20 && d.erreursGpu.push(String(e.error?.message ?? e).slice(0, 200)));
      return dev;
    });
  };
  const gct = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const texture = gct.call(this);
    const c = this.canvas;
    // Indice de démarrage : acquisition réussie de la texture, puis rappel de rendu.
    if (d.image === null && !d.attente) {
      d.attente = true;
      requestAnimationFrame(() => (d.image = now()));
    }
    // Celle du moteur de page : une fois html.gl-on posé, le canvas est affiché.
    const moteur = c instanceof HTMLCanvasElement && (c.id === "gl" || c.classList.contains("presse-canvas"));
    if (d.imageMoteur === null && moteur && glOn() && !d.attenteMoteur) {
      d.glOn ??= now();
      d.attenteMoteur = true;
      requestAnimationFrame(() => (d.imageMoteur = now()));
    }
    return texture;
  };
};

/** Lu dans la page à la fin de la visite. */
const RELEVE = () => {
  const d = window.__doctor;
  const n = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
  const pos = (x) => (typeof x === "number" && x > 0 ? x : null);
  return {
    html: pos(n?.responseEnd),
    dcl: pos(n?.domContentLoadedEventEnd),
    load: pos(n?.loadEventEnd),
    fcp,
    webgpu: d.webgpu,
    adaptateur: d.adaptateurDemande,
    adaptateurNul: d.adaptateurNul,
    info: d.info,
    glOn: d.glOn,
    image: d.image,
    imageMoteur: d.imageMoteur,
    moteur: !!document.querySelector("canvas#gl, canvas.presse-canvas"),
    erreursGpu: d.erreursGpu,
    texteVisible: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().length,
  };
};

async function chargerPlaywright() {
  try {
    return await import("playwright");
  } catch {
    throw new ErreurPresse("absent", "Playwright introuvable (devDependency) : npm install — l'analyse statique, elle, s'en passe (sans --navigateur)");
  }
}

/**
 * Observe `page` (chemin relatif, construite dans `racine`/dist) dans un navigateur local.
 * @param {{ racine: string, page: string, canal?: string, visites?: string[], delaiMs?: number, defiler?: boolean, fenetre?: boolean }} o
 */
export async function observer(o) {
  const dist = path.join(o.racine, "dist");
  if (!fs.existsSync(path.join(dist, ".vite/manifest.json"))) throw new ErreurPresse("absent", "pas de build (dist/.vite/manifest.json) : npm run build d'abord — le mode --navigateur sert dist/");
  if (!fs.existsSync(path.join(dist, o.page))) throw new ErreurPresse("absent", `dist/${o.page} absent : la page n'est pas dans le dernier build (vite.config.ts, puis npm run build)`);
  const visites = o.visites ?? ["gpu", "repli"];
  const canal = o.canal ?? "chrome";
  const delai = o.delaiMs ?? 15000;
  const { chromium } = await chargerPlaywright();
  let nav;
  try {
    nav = await chromium.launch({ channel: canal === "chromium" ? undefined : canal, headless: !o.fenetre, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"] });
  } catch (e) {
    throw new ErreurPresse("absent", `navigateur « ${canal} » introuvable ou impossible à lancer (${String(e?.message ?? e).split("\n")[0].slice(0, 160)}) — installer Chrome, ou --canal chromium après npx playwright install chromium`);
  }
  const { serveur, origine } = await servir(dist);
  try {
    const out = [];
    for (const nom of visites) out.push(await visite(nav, origine, o.page, nom, delai, !!o.defiler));
    return { navigateur: { canal, version: nav.version(), headless: !o.fenetre }, defilement: !!o.defiler, visites: out };
  } finally {
    await nav.close().catch(() => {});
    await new Promise((r) => serveur.close(r));
  }
}

async function visite(nav, origine, page, nom, delai, defiler) {
  const sansGpu = nom === "repli";
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" });
  await ctx.addInitScript(SONDE, sansGpu);
  const requetes = [];
  const enCours = [];
  const local = (u) => u.startsWith(origine + "/") || u === origine;
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    if (local(u) || /^(data|blob):/.test(u)) return route.continue();
    requetes.push({ chemin: u, genre: genreRessource(new URL(u).pathname, route.request().resourceType()), statut: null, octets: null, externe: true, bloquee: true, echec: null });
    return route.abort("blockedbyclient");
  });
  const p = await ctx.newPage();
  const erreursPage = [];
  const erreursConsole = [];
  p.on("pageerror", (e) => erreursPage.length < 20 && erreursPage.push(String(e.message).split("\n")[0].slice(0, 200)));
  // « Failed to load resource » : déjà rapporté par la requête elle-même (statut, échec ou blocage).
  p.on("console", (m) => m.type() === "error" && !/^Failed to load resource/.test(m.text()) && erreursConsole.length < 20 && erreursConsole.push(m.text().slice(0, 200)));
  const chemin = (u) => (local(u) ? u.slice(origine.length) : u);
  p.on("requestfinished", (req) => {
    if (!local(req.url())) return;
    enCours.push(
      (async () => {
        const rep = await req.response().catch(() => null);
        const t = await req.sizes().catch(() => null);
        requetes.push({ chemin: chemin(req.url()), genre: genreRessource(new URL(req.url()).pathname, req.resourceType()), statut: rep?.status() ?? null, octets: t ? t.responseBodySize + t.responseHeadersSize : null, externe: false, bloquee: false, echec: null });
      })(),
    );
  });
  p.on("requestfailed", (req) => {
    if (!local(req.url())) return;
    const echec = req.failure()?.errorText ?? "échec";
    // Une vidéo ou un média interrompu par la fin de la visite n'est pas un échec de la page.
    if (/ERR_ABORTED/.test(echec) && ["media", "fetch"].includes(req.resourceType())) return;
    requetes.push({ chemin: chemin(req.url()), genre: genreRessource(new URL(req.url()).pathname, req.resourceType()), statut: null, octets: null, externe: false, bloquee: false, echec });
  });
  const indisponibles = [];
  try {
    await p.goto(`${origine}/${page}`, { waitUntil: "load", timeout: delai });
  } catch (e) {
    erreursPage.push(`chargement non terminé en ${delai} ms (${String(e?.message ?? e).split("\n")[0].slice(0, 120)})`);
  }
  await p.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  if (!sansGpu) {
    // L'image GPU : attendue seulement si la page a obtenu un adaptateur.
    const aAdaptateur = await p.evaluate(() => !!window.__doctor?.info).catch(() => false);
    if (aAdaptateur) {
      await p.waitForFunction(() => window.__doctor.image !== null, null, { timeout: delai }).catch(() => {});
      // Le moteur de page, s'il y en a un, présente sa première image après gl-on.
      if (await p.evaluate(() => !!document.querySelector("canvas#gl, canvas.presse-canvas")).catch(() => false)) await p.waitForFunction(() => window.__doctor.imageMoteur !== null, null, { timeout: delai }).catch(() => {});
    }
  }
  if (defiler) {
    await p
      .evaluate(async () => {
        const pas = innerHeight * 0.8;
        for (let y = 0; y < document.documentElement.scrollHeight && y < 40 * innerHeight; y += pas) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
      })
      .catch(() => {});
    await p.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  }
  await p.waitForTimeout(400);
  const m = await p.evaluate(RELEVE).catch((e) => {
    erreursPage.push(`relevé impossible : ${String(e?.message ?? e).slice(0, 120)}`);
    return null;
  });
  await Promise.all(enCours);
  await ctx.close();

  const mesures = { html: m?.html ?? null, fcp: m?.fcp ?? null, dcl: m?.dcl ?? null, load: m?.load ?? null, adaptateur: m?.adaptateur ?? null, imageGpu: m?.image ?? null, glOn: m?.glOn ?? null, imageMoteur: m?.imageMoteur ?? null };
  const etat = sansGpu ? "retire" : !m?.webgpu ? "absent" : m.info ? "obtenu" : m.adaptateurNul ? "adaptateur-nul" : "non-demande";
  if (mesures.fcp === null) indisponibles.push({ mesure: "FCP", raison: "aucune entrée first-contentful-paint (rien de peint, ou navigateur qui ne l'expose pas)" });
  if (mesures.load === null) indisponibles.push({ mesure: "load", raison: `événement load non atteint dans le délai (${delai} ms)` });
  if (!sansGpu) {
    const raison = { absent: "WebGPU absent de ce navigateur (navigator.gpu)", "adaptateur-nul": "requestAdapter() a rendu null : pas de GPU utilisable", "non-demande": "la page n'a pas demandé d'adaptateur (aucun effet WebGPU armé pendant la visite)" }[etat];
    if (raison) indisponibles.push({ mesure: "démarrage WebGPU (adaptateur, première image GPU, gl-on)", raison });
    else {
      if (mesures.imageGpu === null) indisponibles.push({ mesure: "première image GPU", raison: `aucune acquisition de texture suivie d’un rappel dans le délai (${delai} ms)` });
      if (!m.moteur) indisponibles.push({ mesure: "gl-on et image du moteur de page", raison: "pas de moteur de page (canvas#gl) : les effets WebGPU de la page ont leur propre canvas" });
      else if (mesures.imageMoteur === null) indisponibles.push({ mesure: "image du moteur de page", raison: `gl-on ${mesures.glOn === null ? "jamais posé" : "posé"}, pas d'image du moteur dans le délai (${delai} ms)` });
    }
  }
  return { nom: sansGpu ? "repli" : "gpu", webgpu: { etat, adaptateur: m?.info ?? null }, moteurDePage: !!m?.moteur, mesures, indisponibles, requetes: requetes.sort((a, b) => a.chemin.localeCompare(b.chemin)), texteVisible: m?.texteVisible ?? 0, erreursPage, erreursConsole, erreursGpu: m?.erreursGpu ?? [] };
}
