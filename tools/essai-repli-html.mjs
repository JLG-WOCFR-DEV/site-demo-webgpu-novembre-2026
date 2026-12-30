#!/usr/bin/env node
/**
 * Presse — lot 8 : la page reste-t-elle lisible et utilisable sans WebGPU, et le rendu revient-il après une perte ?
 *
 *   npm run build && npm run essai:repli [-- --pages index.html,presse.html] [--scenarios perte,echec-pipeline]
 *                                        [--canal chrome] [--fenetre] [--preuves dossier] [--json fichier] [--crash-gpu]
 *
 * Sert dist/ et rejoue chaque scénario dans le Chrome installé (adaptateur matériel ; jamais le Chromium fourni, sans
 * WebGPU sous Windows). Code de sortie 1 dès qu'un contrôle échoue : c'est la commande à relancer après un changement
 * du moteur, de son cycle (src/presse/cycle-moteur.ts, perte-gpu.ts), de src/main.ts ou du relais HTML ⇄ GPU.
 *
 * Ce qui est provoqué (une sonde posée avant tout script, `addInitScript`) :
 *   sans-webgpu       navigator.gpu retiré : la page ne voit jamais WebGPU
 *   adaptateur-nul    requestAdapter() rend null (GPU sur liste noire, pilote absent)
 *   echec-pipeline    la pipeline de composition légère du moteur est refusée (GPUPipelineError) : le démarrage
 *                     échoue après l'obtention du device, pendant la compilation asynchrone (lot 7b)
 *   echec-groupe      les pipelines de composition des groupes d'effets (filtres, Paper, matières, Canvas UI) sont
 *                     refusées : le moteur doit garder l'image légère, sans erreur ni boucle de recompilation
 *   perte-init        le device du moteur est perdu 30 ms après sa première pipeline demandée (pendant la compilation)
 *   perte             après la première image : tous les devices de la page (moteur et composants) sont perdus ; la
 *                     relance du moteur est retenue le temps des contrôles HTML, puis relâchée ; une seconde perte
 *                     ensuite doit laisser la page à son HTML (une seule relance permise)
 * Une perte simulée : la promesse `device.lost` de la page est tenue avec { reason: "unknown" } (ce que donne un
 * pilote réinitialisé), puis le vrai device est détruit — il ne rend plus rien, comme un device réellement perdu.
 * `--crash-gpu` ajoute une perte réelle, dans un Chrome à part pour chaque page : le protocole DevTools tue le
 * processus GPU (`Browser.crashGpuProcess`) ; chaque device de la page est perdu, et le moteur doit revenir.
 *
 * Contrôles, selon l'état attendu (mouvement réduit : l'heure des shaders est figée, les images se comparent) :
 *   HTML        pas de html.gl-on, canvas du moteur non affiché ; encre du premier écran ≥ 90 % de celle de la page
 *               sans WebGPU (même capture, à un pixel près) ; images du premier écran chargées et visibles ; un lien
 *               (ou un bouton) au premier écran atteignable au pointeur ; Tab : même ordre de focus que sans WebGPU,
 *               élément focalisé visible et non recouvert ; navigation (un lien interne suivi, ou la diapo suivante
 *               au clavier) dans les états définitifs
 *   GPU         html.gl-on, canvas affiché ; encre ≥ 80 % ; le canvas ajoute des pixels (≥ 1 % de l'écran) ; le
 *               moteur rend encore après un mouvement du pointeur ; mêmes contrôles de focus
 *   perte       gl-on retirée deux images après la perte ; à la reprise, encre ≥ 80 % dès la première image (relais
 *               sans blanc) et image à moins de 3 % de pixels de celle d'avant la perte
 *   ressources  un seul device du moteur vivant ; aucune image rendue sur un device perdu ou détruit (une étape de
 *               rendu sur la texture du canvas : double boucle) ; écouteurs de window/document/<html>/document.fonts,
 *               intervalles, observateurs (hors `veille` et `vigie`, intermittents) et canvas revenus à leur nombre
 *               d'avant la perte (pas d'effet monté deux fois) ; aucune erreur de page ni promesse rejetée non tenue
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import http from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const ici = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(opt("dist", path.join(ici, "../dist")));
const PAGES = opt("pages", "index.html,presse.html,diapo-demos.html").split(",");
const SCENARIOS = opt("scenarios", "sans-webgpu,adaptateur-nul,echec-pipeline,echec-groupe,perte-init,perte").split(",");
const PREUVES = opt("preuves", "");
if (PREUVES) await mkdir(PREUVES, { recursive: true });
if (!existsSync(path.join(DIST, "index.html"))) {
  console.error(`Pas de construction dans ${DIST} : npm run build d'abord.`);
  process.exit(2);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".woff": "font/woff", ".bin": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const serveur = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !existsSync(f)) return void res.writeHead(404).end();
  const corps = await readFile(f);
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream", "content-length": corps.length });
  res.end(corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${serveur.address().port}/`;

/* ───── La sonde : posée avant tout script de la page ───── */
const SONDE = (regles) => {
  const w = window;
  const now = () => performance.now();
  const E = (w.__essai = { devices: [], erreurs: [], ecouteurs: new Map(), intervalles: new Set(), observateurs: new Set(), textures: 0, derniereTexture: null, glOn: null, image: null, refus: 0, retenus: [] });
  addEventListener("unhandledrejection", (e) => E.erreurs.push(`promesse rejetée : ${String(e.reason?.message ?? e.reason).slice(0, 160)}`));
  addEventListener("error", (e) => E.erreurs.push(`erreur : ${String(e.message).slice(0, 160)}`));
  if (regles.sansGpu) Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });

  // Écouteurs de window, document et <html> (et document.fonts) : leur nombre dit si un moteur détruit en a laissé.
  const ids = new WeakMap();
  let n = 0;
  const id = (o) => (ids.has(o) || ids.set(o, ++n), ids.get(o));
  const suivi = (t) => t === w || t === document || t === document.documentElement || t === document.fonts;
  const cle = (t, type, fn, o) => `${id(t)}|${type}|${id(fn)}|${typeof o === "boolean" ? o : !!o?.capture}`;
  const ael = EventTarget.prototype.addEventListener;
  const rel = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (fn && suivi(this)) {
      const k = cle(this, type, fn, o);
      E.ecouteurs.set(k, type);
      if (o?.once) {
        const f = fn;
        ael.call(this, type, () => E.ecouteurs.delete(k), { once: true, capture: typeof o === "boolean" ? o : !!o?.capture });
        void f;
      }
      if (o?.signal) o.signal.addEventListener("abort", () => E.ecouteurs.delete(k));
    }
    return ael.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    if (fn && suivi(this)) E.ecouteurs.delete(cle(this, type, fn, o));
    return rel.call(this, type, fn, o);
  };
  const si = w.setInterval;
  const ci = w.clearInterval;
  w.setInterval = function (...x) {
    const h = si.apply(this, x);
    E.intervalles.add(h);
    return h;
  };
  w.clearInterval = function (h) {
    E.intervalles.delete(h);
    return ci.call(this, h);
  };
  for (const O of [MutationObserver, ResizeObserver, IntersectionObserver]) {
    const ob = O.prototype.observe;
    const dc = O.prototype.disconnect;
    O.prototype.observe = function (...x) {
      // Les deux observateurs intermittents du moteur (`veille` pendant le sommeil, `vigie` des images légères :
      // tout <body>, attributs compris) se branchent selon l'état de la cadence : hors du compte.
      if (!(this instanceof MutationObserver && x[0] === document.body && x[1]?.attributes && x[1]?.subtree)) E.observateurs.add(this);
      return ob.apply(this, x);
    };
    O.prototype.disconnect = function () {
      E.observateurs.delete(this);
      return dc.call(this);
    };
  }
  const moteurCanvas = (c) => c instanceof HTMLCanvasElement && (c.id === "gl" || c.classList.contains("presse-canvas"));
  const glOn = () => document.documentElement?.classList.contains("gl-on");
  new MutationObserver(() => {
    if (E.glOn === null && glOn()) E.glOn = now();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  if (!w.GPU || regles.sansGpu) return;

  const ROLE = Symbol("role");
  const ra = GPU.prototype.requestAdapter;
  let perteProvoquee = false;
  let retenir = !!regles.retenir;
  E.relacher = () => {
    retenir = false;
    for (const f of E.retenus.splice(0)) f();
  };
  GPU.prototype.requestAdapter = function (o) {
    const role = o?.powerPreference === "high-performance" ? "moteur" : "composants";
    if (regles.adaptateurNul) return Promise.resolve(null);
    const demande = () =>
      ra.call(this, o).then((ad) => {
        if (!ad) return ad;
        ad[ROLE] = role;
        E.adaptateur ??= `${ad.info?.vendor ?? "?"} ${ad.info?.architecture ?? ""}${ad.info?.isFallbackAdapter ? " (logiciel)" : ""}`;
        return ad;
      });
    // La relance du moteur après une perte attend `relacher()` : le temps de contrôler la page au HTML.
    if (perteProvoquee && retenir) return new Promise((ok) => E.retenus.push(() => ok(demande())));
    return demande();
  };
  const lostReel = Object.getOwnPropertyDescriptor(GPUDevice.prototype, "lost").get;
  const pertes = new WeakMap();
  Object.defineProperty(GPUDevice.prototype, "lost", {
    configurable: true,
    get() {
      let p = pertes.get(this);
      if (!p) {
        let tenir;
        const promesse = new Promise((ok) => (tenir = ok));
        lostReel.call(this).then((i) => tenir(i));
        pertes.set(this, (p = { promesse, tenir }));
      }
      return p.promesse;
    },
  });
  const detruireReel = GPUDevice.prototype.destroy;
  const fiches = new WeakMap();
  const rd = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function (o) {
    const role = this[ROLE] ?? "autre";
    return rd.call(this, o).then((dev) => {
      const f = { n: E.devices.length + 1, role, cree: now(), perdu: null, detruit: null, soumissions: 0, soumissionsMortes: 0, pipelines: 0 };
      E.devices.push(f);
      fiches.set(dev, f);
      fiches.set(dev.queue, f);
      f.dev = dev;
      // La promesse `lost` est créée tout de suite : une perte simulée la tient avant la vraie (« destroyed »).
      void dev.lost;
      // Une vraie perte (processus GPU tué, --crash-gpu) : relevée comme une perte simulée.
      lostReel.call(dev).then((i) => {
        if (i.reason !== "destroyed" && f.perdu === null) f.perdu = now();
        f.perte = i.message || String(i.reason);
      });
      return dev;
    });
  };
  // L'appareil partagé peut avoir été demandé par un composant avant le moteur. Son usage se constate sur le canvas.
  const contextes = new WeakMap();
  const configurer = GPUCanvasContext.prototype.configure;
  GPUCanvasContext.prototype.configure = function (desc) {
    const resultat = configurer.call(this, desc);
    const f = fiches.get(desc.device);
    if (f) {
      contextes.set(this, f);
      if (moteurCanvas(this.canvas)) {
        f.role = "moteur";
        f.attache = true;
      } else {
        // Un composant, ou un module qui dessine lui-même (métal, voix) : l'appareil partagé doit lui rester.
        f.composants = true;
      }
    }
    return resultat;
  };
  const detacher = GPUCanvasContext.prototype.unconfigure;
  GPUCanvasContext.prototype.unconfigure = function () {
    const f = contextes.get(this);
    if (f && moteurCanvas(this.canvas)) f.attache = false;
    return detacher.call(this);
  };
  GPUDevice.prototype.destroy = function () {
    const f = fiches.get(this);
    if (f && f.detruit === null) f.detruit = now();
    return detruireReel.call(this);
  };
  /** Perd les devices vivants (d'un rôle, ou tous) comme un pilote réinitialisé. */
  E.perdre = (role) => {
    perteProvoquee = true;
    let k = 0;
    for (const f of E.devices) {
      if (f.perdu !== null || f.detruit !== null || (role && f.role !== role)) continue;
      f.perdu = now();
      if (!pertes.get(f.dev)) void f.dev.lost;
      pertes.get(f.dev).tenir({ reason: "unknown", message: "perte simulée (essai lot 8)" });
      detruireReel.call(f.dev);
      k++;
    }
    return k;
  };
  const sub = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (x) {
    const f = fiches.get(this);
    if (f) {
      f.soumissions++;
      if (f.perdu !== null || f.detruit !== null) f.soumissionsMortes++;
    }
    return sub.call(this, x);
  };
  for (const nom of ["createRenderPipelineAsync", "createComputePipelineAsync"]) {
    const fn = GPUDevice.prototype[nom];
    GPUDevice.prototype[nom] = function (desc) {
      const f = fiches.get(this);
      if (f?.role === "moteur") {
        f.pipelines++;
        if (regles.perteInit && f.n === E.devices.find((d) => d.role === "moteur")?.n && f.pipelines === 1) setTimeout(() => E.perdre("moteur"), 30);
        if (regles.refuser && new RegExp(regles.refuser).test(desc?.label ?? "")) {
          E.refus++;
          const err = typeof GPUPipelineError === "function" ? new GPUPipelineError("refus simulé (essai lot 8)", { reason: "internal" }) : new Error("refus simulé");
          return Promise.reject(err);
        }
      }
      return fn.call(this, desc);
    };
  }
  // Images d'une boucle de rendu : une étape de rendu dont la cible est (une vue de) la texture du canvas du moteur.
  // Comptées par device : sur un device perdu ou détruit, c'est l'image d'un moteur mort (double boucle). Les autres
  // soumissions tardives (téléversements d'images ou d'atlas en cours au moment de la perte) sont relevées à part.
  const ecran = new WeakSet();
  const encodeurs = new WeakMap();
  const cv = GPUTexture.prototype.createView;
  GPUTexture.prototype.createView = function (...x) {
    const v = cv.apply(this, x);
    if (ecran.has(this)) ecran.add(v);
    return v;
  };
  const cce = GPUDevice.prototype.createCommandEncoder;
  GPUDevice.prototype.createCommandEncoder = function (...x) {
    const enc = cce.apply(this, x);
    const f = fiches.get(this);
    if (f) encodeurs.set(enc, f);
    return enc;
  };
  const brp = GPUCommandEncoder.prototype.beginRenderPass;
  GPUCommandEncoder.prototype.beginRenderPass = function (desc) {
    const f = encodeurs.get(this);
    if (f && desc?.colorAttachments?.some((c) => c && ecran.has(c.view))) {
      f.images = (f.images ?? 0) + 1;
      if (f.perdu !== null || f.detruit !== null) {
        f.imagesMortes = (f.imagesMortes ?? 0) + 1;
        f.pile ??= new Error().stack?.split("\n").slice(2, 6).join(" | ");
      }
    }
    return brp.call(this, desc);
  };
  const gct = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    if (moteurCanvas(this.canvas)) {
      const t = gct.call(this);
      ecran.add(t);
      E.textures++;
      E.derniereTexture = now();
      if (E.image === null && glOn() && !E.attente) {
        E.attente = true;
        requestAnimationFrame(() => (E.image = now()));
      }
      return t;
    }
    return gct.call(this);
  };
};

/* ───── Lecture de la page ───── */
const ETAT = () => {
  const E = window.__essai;
  const cvs = [...document.querySelectorAll("canvas#gl, canvas.presse-canvas")];
  const cs = cvs[0] && getComputedStyle(cvs[0]);
  const t = performance.now();
  const types = {};
  for (const v of E.ecouteurs.values()) types[v] = (types[v] ?? 0) + 1;
  return {
    t,
    glOn: document.documentElement.classList.contains("gl-on"),
    canvasMoteur: cvs.length,
    canvasAffiche: !!cs && cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0,
    canvas: document.querySelectorAll("canvas").length,
    ecouteurs: E.ecouteurs.size,
    types,
    intervalles: E.intervalles.size,
    observateurs: E.observateurs.size,
    textures: E.textures,
    image: E.image,
    erreurs: [...E.erreurs],
    refus: E.refus,
    composants: window.__presse?.mounted?.() ?? null,
    devices: E.devices.map(({ dev, ...f }) => f),
  };
};

/** Témoins HTML du premier écran : images chargées et visibles, un lien ou bouton atteignable au pointeur. */
const TEMOINS = () => {
  const H = innerHeight;
  const opacite = (el) => {
    let o = 1;
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === "hidden" || s.display === "none") return 0;
      o *= Number(s.opacity);
    }
    return o;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < innerWidth;
  };
  const images = [...document.querySelectorAll("img")].filter(visible).map((img) => ({
    src: img.getAttribute("src"),
    charge: img.complete && img.naturalWidth > 0,
    opacite: Math.round(opacite(img) * 100) / 100,
  }));
  // Un élément qui ne prend pas le pointeur à cet instant (le menu du diaporama qui se retire) n'est pas une cible.
  const cible = [...document.querySelectorAll("a[href], button")].find((el) => visible(el) && opacite(el) > 0.5 && getComputedStyle(el).pointerEvents !== "none" && !el.closest("[inert], [aria-hidden=true]"));
  let atteint = null;
  if (cible) {
    const r = cible.getBoundingClientRect();
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width / 2, 12)));
    const y = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(x, y);
    atteint = { quoi: `${cible.tagName.toLowerCase()} « ${(cible.textContent ?? "").trim().slice(0, 30)} »`, ok: !!hit && (hit === cible || cible.contains(hit) || hit.contains(cible)) };
  }
  return { images, atteint };
};

/** Tab, n fois depuis le début du document : l'ordre de focus et la visibilité de chaque élément focalisé. */
async function focusClavier(p, n = 8) {
  // Point de départ fixe : un élément focalisable posé en tête de <body>, hors du flux (sans lui, Tab repart de
  // l'élément quitté au contrôle précédent).
  await p.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
    const d = document.createElement("span");
    d.tabIndex = -1;
    d.id = "essai-depart";
    d.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
    document.body.prepend(d);
    d.focus({ preventScroll: true });
  });
  const vus = [];
  for (let i = 0; i < n; i++) {
    await p.keyboard.press("Tab");
    vus.push(
      await p.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        let o = 1;
        for (let x = el; x; x = x.parentElement) {
          const s = getComputedStyle(x);
          if (s.visibility === "hidden" || s.display === "none") o = 0;
          o *= Number(s.opacity);
        }
        const r = el.getBoundingClientRect();
        const cx = Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width / 2, 12)));
        const cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const hit = document.elementFromPoint(cx, cy);
        const nom = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.getAttribute("href") ? "[" + el.getAttribute("href") + "]" : ""} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}`;
        return {
          nom,
          visible: o > 0.5 && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight,
          // Un élément focalisé sous un autre (un rideau, une barre) ne se voit pas ; recouvert par lui-même ou un de
          // ses enfants, si.
          libre: !!hit && (hit === el || el.contains(hit) || hit.contains(el) || getComputedStyle(hit).pointerEvents === "none"),
          anneau: el.matches(":focus-visible"),
        };
      }),
    );
  }
  await p.evaluate(() => {
    document.activeElement?.blur?.();
    document.getElementById("essai-depart")?.remove();
    window.scrollTo(0, 0);
  });
  await p.waitForTimeout(150);
  return vus.filter(Boolean);
}

/* ───── Pixels ───── */
const lum = (png) => {
  const l = new Uint8Array(png.width * png.height);
  for (let i = 0, j = 0; j < l.length; i += 4, j++) l[j] = (png.data[i] * 54 + png.data[i + 1] * 183 + png.data[i + 2] * 19) >> 8;
  return l;
};
const SEUIL = 60;
function reference(png) {
  const l = lum(png);
  const h = new Uint32Array(256);
  for (const v of l) h[v]++;
  const fond = h.indexOf(Math.max(...h));
  let n = 0;
  for (let y = 1; y < png.height - 1; y++) for (let x = 1; x < png.width - 1; x++) if (Math.abs(l[y * png.width + x] - fond) > SEUIL) n++;
  return { l, fond, w: png.width, h: png.height, n };
}
/** Part de l'encre de référence présente dans l'image, à un pixel près (comme --lisible de mesurer-demarrage). */
function encre(ref, png) {
  if (png.width !== ref.w || png.height !== ref.h) return NaN;
  const { l: lr, fond, w, h, n } = ref;
  const li = lum(png);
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
}
const ecart = (x, y) => {
  if (x.width !== y.width || x.height !== y.height) return 1;
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 30) n++;
  return n / (x.width * x.height);
};
const capture = async (p, nom) => {
  const b = await p.screenshot();
  if (PREUVES && nom) await writeFile(path.join(PREUVES, `${nom}.png`), b);
  return PNG.sync.read(b);
};
/** Part des pixels que le canvas du moteur ajoute à l'écran (le canvas masqué un instant). */
async function apportCanvas(p) {
  const avec = await capture(p);
  await p.addStyleTag({ content: "canvas#gl, canvas.presse-canvas { visibility: hidden !important }" }).then((h) => h.evaluate((s) => s.setAttribute("data-essai", "")));
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const sans = await capture(p);
  await p.evaluate(() => document.querySelector("style[data-essai]")?.remove());
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return ecart(avec, sans);
}

/* ───── Un navigateur par scénario et par page ───── */
const ARGS = ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"];
const lancer = () => chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre"), args: ARGS });

async function ouvrir(nav, page, regles) {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await ctx.addInitScript(SONDE, regles);
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(`page : ${e.message.slice(0, 160)}${a.includes("--piles") ? `\n${e.stack}` : ""}`));
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erreurs.push(`console : ${m.text().slice(0, 160)}`);
  });
  await p.goto(BASE + page, { waitUntil: "load" });
  return { ctx, p, erreurs };
}

/** Attend la première image GPU (gl-on posé, puis une texture du canvas présentée). */
const imageGpu = (p, ms = 20000) =>
  p.waitForFunction(() => window.__essai?.image !== null && document.documentElement.classList.contains("gl-on"), null, { timeout: ms }).then(() => true, () => false);
const glOnDe = (p, ms) => p.waitForFunction(() => document.documentElement.classList.contains("gl-on"), null, { timeout: ms }).then(() => true, () => false);
/**
 * Attend qu'une condition de la page soit vraie, puis rend si elle l'est. Une machine chargée met plus longtemps ; une
 * page en défaut n'y arrive jamais : le délai est large, et seul un vrai défaut le consomme.
 */
const PATIENCE = 15000;
const jusqua = (p, f, arg = null) => p.waitForFunction(f, arg, { timeout: PATIENCE, polling: 50 }).then(() => true, () => false);
const deuxImages = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Les références d'une page, prises sans WebGPU : encre du premier écran, ordre de focus. */
const refs = {};
async function referenceDe(nav, page) {
  if (refs[page]) return refs[page];
  const { ctx, p } = await ouvrir(nav, page, { sansGpu: true });
  // 3 s sans bouger le pointeur : l'interface qui ne paraît qu'au mouvement (menu du diaporama, 2 s) s'est retirée.
  // La référence est l'état le plus sobre ; une interface affichée ensuite ajoute de l'encre, elle n'en retire pas.
  await p.waitForTimeout(3000);
  const png = await capture(p, PREUVES && `${slug(page)}-reference`);
  const focus = await focusClavier(p);
  await ctx.close();
  return (refs[page] = { ref: reference(png), focus });
}
const slug = (page) => page.replace(/\.html$/, "").replace(/[^a-z0-9]+/gi, "-");

/** Contrôles d'un état (HTML ou GPU) ; chaque échec est ajouté à `ko`. */
async function controler(p, page, attendu, ko, nom, { naviguer = false } = {}) {
  const R = refs[page];
  const e = await p.evaluate(ETAT);
  const png = await capture(p, PREUVES && `${slug(page)}-${nom}`);
  const part = encre(R.ref, png);
  const t = await p.evaluate(TEMOINS);
  const dit = (m) => ko.push(`${nom} : ${m}`);
  const mesure = { etat: attendu, encre: part };
  if (attendu === "html") {
    if (e.glOn) dit("html.gl-on encore posée");
    if (e.canvasAffiche) dit("canvas du moteur encore affiché");
    if (!(part >= 0.9)) dit(`encre du premier écran ${(part * 100).toFixed(1)} % (< 90 %)`);
    for (const img of t.images) if (!img.charge || img.opacite < 0.5) dit(`image ${img.src} ${img.charge ? "" : "non chargée "}opacité ${img.opacite}`);
  } else {
    if (!e.glOn) dit("html.gl-on absente");
    if (!e.canvasAffiche) dit("canvas du moteur non affiché");
    if (!(part >= 0.8)) dit(`encre du premier écran ${(part * 100).toFixed(1)} % (< 80 %)`);
    const t0 = e.textures;
    await p.mouse.move(700, 450);
    await p.mouse.move(760, 480, { steps: 4 });
    if (!(await jusqua(p, (n) => window.__essai.textures > n, t0))) dit("le moteur ne rend plus (aucune texture du canvas demandée après un mouvement du pointeur)");
    mesure.apport = await apportCanvas(p);
    if (!(mesure.apport >= 0.01)) dit(`le canvas n'ajoute que ${(mesure.apport * 100).toFixed(2)} % de pixels`);
  }
  mesure.images = t.images.length;
  if (t.atteint && !t.atteint.ok) dit(`${t.atteint.quoi} recouvert au pointeur`);
  mesure.pointeur = t.atteint;
  const f = await focusClavier(p);
  mesure.focus = f.length;
  // L'ordre jusqu'au premier élément revu : une page qui n'a que trois éléments focalisables boucle (via la barre
  // d'adresse), et le nombre de tours en huit appuis ne dit rien.
  const ordre = (xs) => {
    const vus = [];
    for (const x of xs) {
      if (vus.includes(x.nom)) break;
      vus.push(x.nom);
    }
    return vus.join(" → ");
  };
  if (ordre(f) !== ordre(R.focus)) dit(`ordre de focus changé :\n        ${ordre(f)}\n      au lieu de\n        ${ordre(R.focus)}`);
  for (const x of f) if (!x.visible || !x.libre) dit(`focus sur ${x.nom} ${x.visible ? "" : "invisible "}${x.libre ? "" : "recouvert"}`);
  if (naviguer) mesure.navigation = await navigation(p, page, ko, nom);
  return mesure;
}

/** Navigation : un lien interne suivi puis retour ; sur un diaporama, la diapo suivante au clavier. */
async function navigation(p, page, ko, nom) {
  const diapo = await p.evaluate(() => !!document.querySelector("[data-diapo-slide]"));
  if (diapo) {
    const avant = await p.evaluate(() => [...document.querySelectorAll("[data-diapo-slide]")].findIndex((s) => s.classList.contains("is-active")));
    await p.keyboard.press("ArrowRight");
    const ok = await jusqua(p, (i) => [...document.querySelectorAll("[data-diapo-slide]")].findIndex((s) => s.classList.contains("is-active")) !== i, avant);
    if (!ok) ko.push(`${nom} : → ne change pas de diapo`);
    await p.keyboard.press("ArrowLeft");
    await p.waitForTimeout(600);
    return ok ? "diapo suivante" : "échec";
  }
  const href = await p.evaluate(() => {
    const a = [...document.querySelectorAll("a[href]")].find((x) => {
      const u = new URL(x.href, location.href);
      const r = x.getBoundingClientRect();
      return u.origin === location.origin && u.pathname !== location.pathname && /\.html$|\/$/.test(u.pathname) && r.width > 0 && !x.target;
    });
    if (!a) return null;
    a.scrollIntoView({ block: "center", behavior: "instant" });
    a.setAttribute("data-essai-lien", "");
    return a.getAttribute("href");
  });
  if (!href) return "aucun lien interne";
  const depart = p.url();
  // Ce qui compte est la page suivante, dès qu'elle remplace celle-ci. `click` ne rend la main que plus tard : deux à
  // quatre secondes quand d'autres Chrome occupent la carte graphique, alors que le visiteur est déjà ailleurs.
  const parti = p.waitForURL((u) => u.href !== depart, { timeout: PATIENCE, waitUntil: "commit" }).then(() => true, () => false);
  const refus = p.click("[data-essai-lien]", { timeout: PATIENCE - 1000 }).then(() => null, (e) => e.message);
  const ok = await parti;
  if (!ok) {
    const m = stripVTControlCharacters((await refus) ?? "");
    // La raison est dans le journal du clic : lien recouvert (et par quoi), invisible, ou qui bouge.
    const raison = m && (/^.*(?:intercepts pointer events|is not (?:visible|stable|enabled)|outside of the viewport).*$/m.exec(m)?.[0] ?? m.split("\n")[0]).replace(/^[\s-]+/, "");
    ko.push(raison ? `${nom} : lien ${href} non cliquable (${raison})` : `${nom} : le lien ${href}, cliqué, ne mène nulle part`);
  }
  return ok ? `lien ${href}` : "échec";
}

/** Bilan des ressources : un seul moteur vivant, rien de soumis sur un device mort, rien d'installé deux fois. */
function ressources(e, base, ko, nom, { moteursVivants }) {
  const vivants = e.devices.filter((d) => d.role === "moteur" && d.perdu === null && d.detruit === null && (d.attache || !d.composants)).length;
  const actifs = e.devices.filter(d => d.perdu === null && d.detruit === null && (d.attache || d.composants));
  if (actifs.length > 1) ko.push(`${nom} : moteur et composants utilisent ${actifs.length} appareils vivants`);
  if (vivants !== moteursVivants) ko.push(`${nom} : ${vivants} device(s) du moteur vivant(s), ${moteursVivants} attendu(s)`);
  const morts = e.devices.reduce((s, d) => s + (d.imagesMortes ?? 0), 0);
  if (morts) ko.push(`${nom} : ${morts} image(s) rendue(s) sur un device perdu ou détruit (double boucle) : ${e.devices.find((d) => d.pile)?.pile ?? ""}`);
  if (base) {
    for (const k of ["ecouteurs", "intervalles", "observateurs", "canvas", "canvasMoteur"]) {
      if (e[k] !== base[k]) {
        const diff = k === "ecouteurs" ? ` ; par type : ${Object.entries(e.types).filter(([t, n]) => n !== (base.types[t] ?? 0)).map(([t, n]) => `${t} ${base.types[t] ?? 0}→${n}`).join(", ")}` : "";
        ko.push(`${nom} : ${k} ${base[k]} → ${e[k]}${diff}`);
      }
    }
    if (base.composants !== null && e.composants !== base.composants) ko.push(`${nom} : composants montés ${base.composants} → ${e.composants}`);
  }
}

/* ───── Scénarios ───── */
async function scenario(nav, page, nom) {
  const ko = [];
  const r = { page, scenario: nom, mesures: {} };
  const M = r.mesures;
  const regles = {
    "sans-webgpu": { sansGpu: true },
    "adaptateur-nul": { adaptateurNul: true },
    "echec-pipeline": { refuser: "^composite-leger$" },
    "echec-groupe": { refuser: "^composite-\\d+$" },
    "perte-init": { perteInit: true },
    perte: { retenir: true },
  }[nom];
  const { ctx, p, erreurs } = await ouvrir(nav, page, regles);
  try {
    if (nom === "sans-webgpu" || nom === "adaptateur-nul" || nom === "echec-pipeline") {
      // Le moteur ne prend jamais la main : la page reste son HTML, entièrement utilisable.
      if (nom === "echec-pipeline") await jusqua(p, () => window.__essai.refus > 0);
      await p.waitForTimeout(2000);
      const e = await p.evaluate(ETAT);
      if (nom === "echec-pipeline" && !e.refus) ko.push("aucune pipeline refusée : la sonde n'a pas pris (étiquette changée ?)");
      if (e.glOn || e.image !== null) ko.push("le moteur a pris la main malgré l'échec");
      M.html = await controler(p, page, "html", ko, `${nom}·html`, { naviguer: true });
      ressources(e, null, ko, nom, { moteursVivants: 0 });
    } else if (nom === "echec-groupe") {
      if (!(await imageGpu(p))) ko.push("pas d'image GPU");
      // Un groupe d'effets demandé : faire défiler jusqu'à la première plaque qui en a un, puis revenir.
      const plaque = await p.evaluate(() => {
        const el = ['[data-gl-stage="filtre"]', "[data-gl-filter]", '[data-gl-material="givre"]', "[data-gl-material]"].map((s) => document.querySelector(s)).find(Boolean);
        el?.scrollIntoView({ block: "center", behavior: "instant" });
        return !!el;
      });
      if (plaque) await jusqua(p, () => window.__essai.refus > 0);
      // Le temps qu'une boucle de recompilation, s'il y en a une, se voie.
      await p.waitForTimeout(1500);
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.waitForTimeout(800);
      const e = await p.evaluate(ETAT);
      M.refus = e.refus;
      if (plaque && !e.refus) ko.push("aucune pipeline de groupe demandée en atteignant une plaque à effet (sonde ou étiquette changée ?)");
      // Une pipeline refusée n'est demandée qu'une fois par masque : pas de boucle de recompilation.
      if (e.refus > 4) ko.push(`${e.refus} pipelines refusées : la composition redemande en boucle`);
      M.gpu = await controler(p, page, "gpu", ko, `${nom}·gpu`);
      ressources(e, null, ko, nom, { moteursVivants: 1 });
    } else if (nom === "perte-init") {
      // Perdu pendant la compilation : une relance, puis une seule boucle sur un device neuf.
      if (!(await imageGpu(p, 25000))) ko.push("pas d'image GPU après la relance");
      await p.waitForTimeout(2500);
      const e = await p.evaluate(ETAT);
      M.devicesMoteur = e.devices.filter((d) => d.role === "moteur").length;
      if (!e.devices.some((d) => d.role === "moteur" && d.perdu !== null)) ko.push("la perte n'a pas eu lieu (sonde)");
      M.gpu = await controler(p, page, "gpu", ko, `${nom}·gpu`);
      ressources(await p.evaluate(ETAT), null, ko, nom, { moteursVivants: 1 });
    } else if (nom === "perte") {
      if (!(await imageGpu(p))) ko.push("pas d'image GPU");
      M.adaptateur = await p.evaluate(() => window.__essai.adaptateur ?? null);
      if (/logiciel/.test(M.adaptateur ?? "")) ko.push(`adaptateur logiciel (${M.adaptateur}) : la mesure n'a pas de sens`);
      await p.waitForTimeout(1500);
      M.avant = await controler(p, page, "gpu", ko, "avant-perte·gpu");
      const imgAvant = await capture(p);
      const base = await p.evaluate(ETAT);
      // 1. Perte de tous les devices de la page : le HTML revient tout de suite.
      const tPerte = await p.evaluate(() => (window.__essai.perdu = performance.now(), window.__essai.perdre()));
      M.devicesPerdus = tPerte;
      await deuxImages(p);
      const e1 = await p.evaluate(ETAT);
      M.html = await controler(p, page, "html", ko, "apres-perte·html");
      if (e1.glOn) ko.push("après-perte : gl-on encore posée deux images après la perte");
      // 2. La relance est relâchée : le rendu revient, sans blanc au relais.
      const t0 = await p.evaluate(() => performance.now());
      await p.evaluate(() => window.__essai.relacher());
      const revenu = await glOnDe(p, 20000);
      if (!revenu) ko.push("reprise : gl-on jamais reposée (le rendu ne revient pas)");
      else {
        M.reprise = Math.round((await p.evaluate(() => window.__essai.glOnRepris ?? performance.now())) - t0);
        await deuxImages(p);
        const relais = await capture(p, PREUVES && `${slug(page)}-relais`);
        M.encreRelais = encre(refs[page].ref, relais);
        if (!(M.encreRelais >= 0.8)) ko.push(`reprise : encre ${(M.encreRelais * 100).toFixed(1)} % à la première image (blanc au relais)`);
        // Les composants (presse.html) se remontent sur l’appareil partagé : on leur laisse le temps.
        if (base.composants !== null) await jusqua(p, (n) => window.__presse?.mounted?.() === n, base.composants);
        await p.waitForTimeout(2500);
        M.apres = await controler(p, page, "gpu", ko, "reprise·gpu");
        const imgApres = await capture(p);
        M.ecartAvantApres = ecart(imgAvant, imgApres);
        if (M.ecartAvantApres > 0.03) ko.push(`reprise : l'image diffère de celle d'avant la perte sur ${(M.ecartAvantApres * 100).toFixed(1)} % des pixels`);
        const e2 = await p.evaluate(ETAT);
        ressources(e2, base, ko, "reprise", { moteursVivants: 1 });
        // 3. Seconde perte : plus de relance, la page reste au HTML.
        await p.evaluate(() => window.__essai.perdre("moteur"));
        await p.waitForTimeout(3000);
        const e3 = await p.evaluate(ETAT);
        M.seconde = await controler(p, page, "html", ko, "seconde-perte·html", { naviguer: true });
        ressources(e3, null, ko, "seconde-perte", { moteursVivants: 0 });
        M.devicesMoteur = e3.devices.filter((d) => d.role === "moteur").length;
        if (M.devicesMoteur > 2) ko.push(`seconde-perte : ${M.devicesMoteur} devices du moteur demandés (une seule relance permise)`);
      }
    }
    const e = await p.evaluate(() => window.__essai?.erreurs ?? []).catch(() => []);
    for (const x of [...new Set([...erreurs, ...e])]) if (!/perte simulée|refus simulé|composition indisponible/.test(x)) ko.push(`erreur : ${x}`);
  } catch (err) {
    ko.push(`exception de l'essai : ${err.message.split("\n")[0]}`);
  } finally {
    await ctx.close();
  }
  r.ko = ko;
  return r;
}

/** Perte réelle : chrome://gpucrash tue le processus GPU (toutes les pages, tous les devices). */
async function crashGpu(page) {
  const ko = [];
  // Un Chrome à lui : après quelques plantages du processus GPU, Chrome coupe l'accélération pour toute la session.
  const nav = await lancer();
  const { ctx, p, erreurs } = await ouvrir(nav, page, {});
  const M = {};
  try {
    if (!(await imageGpu(p))) ko.push("pas d'image GPU");
    await p.waitForTimeout(1500);
    const base = await p.evaluate(ETAT);
    // Le protocole DevTools tue le processus GPU de Chrome (Browser.crashGpuProcess) ; chrome://gpucrash n'est pas
    // ouvrable depuis Playwright (net::ERR_ABORTED).
    const cdp = await nav.newBrowserCDPSession();
    await cdp.send("Browser.crashGpuProcess").catch((e) => (M.crash = e.message.split("\n")[0]));
    const perdu = await p.waitForFunction(() => window.__essai.devices.some((d) => d.role === "moteur" && d.perdu !== null), null, { timeout: 8000 }).then(() => true, () => false);
    M.perte = await p.evaluate(() => window.__essai.devices.filter((d) => d.perte).map((d) => `${d.role} : ${d.perte}`));
    M.perteVue = perdu;
    if (!perdu) {
      ko.push("processus GPU tué, mais le device du moteur n’a pas été perdu");
    } else {
      const revenu = await p.waitForFunction(() => document.documentElement.classList.contains("gl-on"), null, { timeout: 20000 }).then(() => true, () => false);
      M.revenu = revenu;
      await p.waitForTimeout(2500);
      M.etat = await controler(p, page, revenu ? "gpu" : "html", ko, `crash·${revenu ? "gpu" : "html"}`);
      ressources(await p.evaluate(ETAT), revenu ? base : null, ko, "crash", { moteursVivants: revenu ? 1 : 0 });
    }
    const n = new Map();
    for (const x of erreurs) n.set(x, (n.get(x) ?? 0) + 1);
    for (const [x, k] of n) ko.push(`erreur${k > 1 ? ` (×${k})` : ""} : ${x}`);
  } finally {
    await ctx.close();
    await nav.close();
  }
  return { page, scenario: "crash-gpu", mesures: M, ko };
}

const resultats = [];
let echecs = 0;
/** Tous les scénarios d'une page, dans un navigateur à elle ; son compte rendu s'écrit d'un bloc. */
async function essayer(page) {
  const nav = await lancer();
  const lignes = [];
  const dire = (l) => lignes.push(l);
  await referenceDe(nav, page);
  dire(`\n${page} · Chrome ${nav.version()} · référence sans WebGPU : encre ${(refs[page].ref.n / (refs[page].ref.w * refs[page].ref.h) * 100).toFixed(1)} % de l'écran, ${refs[page].focus.length} focus au clavier`);
  for (const sc of SCENARIOS) {
    const r = await scenario(nav, page, sc);
    resultats.push(r);
    echecs += r.ko.length;
    const m = r.mesures;
    const pc = (v) => (Number.isFinite(v) ? `${(v * 100).toFixed(1)} %` : "—");
    const resume = [m.html && `HTML encre ${pc(m.html.encre)}`, m.gpu && `GPU encre ${pc(m.gpu.encre)} canvas +${pc(m.gpu.apport)}`, m.avant && `avant ${pc(m.avant.encre)}`, m.html && m.avant && `après perte ${pc(m.html.encre)}`, m.encreRelais !== undefined && `relais ${pc(m.encreRelais)}`, m.apres && `reprise ${pc(m.apres.encre)} canvas +${pc(m.apres.apport)}`, m.ecartAvantApres !== undefined && `écart avant/après ${pc(m.ecartAvantApres)}`, m.seconde && `seconde perte ${pc(m.seconde.encre)}`, m.refus !== undefined && `${m.refus} refus`, m.devicesMoteur !== undefined && `${m.devicesMoteur} devices moteur`]
      .filter(Boolean)
      .join(" · ");
    dire(`  ${r.ko.length ? "ÉCHEC" : "ok   "} ${sc.padEnd(15)} ${resume}${m.adaptateur ? ` · adaptateur ${m.adaptateur}` : ""}`);
    for (const k of r.ko) dire(`        ! ${k}`);
  }
  if (a.includes("--crash-gpu")) {
    const r = await crashGpu(page);
    resultats.push(r);
    const m = r.mesures;
    const etat = m.etat ? `${m.revenu ? "GPU revenu" : "resté au HTML"} · encre ${(m.etat.encre * 100).toFixed(1)} %${m.etat.apport !== undefined ? ` · canvas +${(m.etat.apport * 100).toFixed(1)} %` : ""}` : "";
    dire(`  ${r.ko.length ? "ÉCHEC" : "ok   "} crash-gpu       devices perdus : ${(m.perte ?? []).join(" ; ") || "aucun"} · ${etat}`);
    for (const k of r.ko) dire(`        ! ${k}`);
    echecs += r.ko.length;
  }
  await nav.close();
  console.log(lignes.join("\n"));
}
// Les pages ensemble : rien ici ne mesure une vitesse, et chaque attente guette un événement.
await Promise.all(PAGES.map(essayer));
serveur.close();
if (opt("json", "")) await writeFile(opt("json", ""), JSON.stringify(resultats, null, 2));
console.log(echecs ? `\n${echecs} contrôle(s) en échec.` : "\nTous les contrôles tiennent.");
process.exit(echecs ? 1 : 0);
