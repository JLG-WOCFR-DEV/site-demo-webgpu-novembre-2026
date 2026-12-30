#!/usr/bin/env node
/**
 * Presse — lot 4c : --p et --in de data-scroll tenus par le CSS (animation-timeline: view()), essayés dans le vrai
 * Chrome installé.
 *
 *   npm run build && node tools/essai-defilement-vue.mjs [--canal chrome] [--fenetre] [--json sortie.json]
 *
 * Page : presse.html (section épinglée .pd-pin, data-scroll="pin"), plus des témoins posés après le chargement :
 *   cover    un bloc data-scroll de 300 px ;
 *   reveal   un bloc data-scroll="reveal" (--p par le CSS, la classe .is-in par le script, une fois) ;
 *   boite    un bloc data-scroll dans un ancêtre overflow: hidden (view() suivrait l'ancêtre) → repli attendu ;
 *   anime    un bloc data-scroll qui porte une animation de la page → repli attendu.
 * Cas (chacun dans un contexte neuf) :
 *   support  à neuf positions puis en sens inverse, --p et --in calculés par le navigateur = la formule d'avant (à 0,01
 *            près) ; ni écriture de --p dans l'attribut style ni lecture du rectangle par le module pour les éléments
 *            tenus par le CSS (pas de double calcul), exactement deux animations à timeline de vue chacun ; repli des
 *            deux témoins, sans animation de vue.
 *   repli    navigateur sans timelines de défilement, simulé (Chrome 158 ne permet plus de couper la fonction) :
 *            CSS.supports répond non et le bloc @supports du module porte une condition inconnue ; le calcul d'avant
 *            écrit --p, aucune animation de vue.
 *   réduit   prefers-reduced-motion : mêmes valeurs qu'avant (la page décide quoi en faire), aucune régression.
 *   clavier  80 tabulations, puis PageDown : aucun élément focalisé caché sous un data-scroll, aucune animation au
 *            temps lancée dans la section ; --p suit la position.
 *   recharge recharge au milieu de la section : la position est restaurée, --p juste dès la première image.
 * Sortie : 0 si tout passe, 1 sinon.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
if (!existsSync(path.join(racine, "presse.html"))) throw new Error("dist/presse.html absent : npm run build d'abord");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".wgsl": "text/plain", ".bin": "application/octet-stream", ".ktx2": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm" };
const serveur = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(racine, p);
  if (!f.startsWith(racine) || !existsSync(f)) return void res.writeHead(404).end();
  const corps = await readFile(f);
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream", "content-length": corps.length });
  res.end(corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${serveur.address().port}/presse.html`;

const ARGS = ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"];
const lancer = (extra = []) => chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre"), args: [...ARGS, ...extra] });

/** Posé avant tout script : compte les écritures de --p / --in dans l'attribut style des [data-scroll]. */
const SONDE = () => {
  const w = window;
  w.__ecritures = new Map();
  // Les lectures du rectangle d'un [data-scroll] (hors relevés de l'essai) : le calcul par image d'avant.
  w.__lectures = new Map();
  w.__releve = false;
  const gbcr = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    if (!w.__releve && this.hasAttribute?.("data-scroll")) {
      w.__lectures.set(this, (w.__lectures.get(this) ?? 0) + 1);
      (w.__piles ??= []).push(new Error().stack.split(String.fromCharCode(10)).slice(2, 4).join(" | "));
    }
    return gbcr.call(this);
  };
  w.__erreurs = [];
  addEventListener("error", (x) => !/ResizeObserver loop/.test(x.message) && w.__erreurs.push(String(x.message)));
  new MutationObserver((ms) => {
    for (const m of ms) {
      const el = m.target;
      if (!(el instanceof HTMLElement) || !el.hasAttribute("data-scroll")) continue;
      if (/--(p|in):/.test(el.getAttribute("style") ?? "")) w.__ecritures.set(el, (w.__ecritures.get(el) ?? 0) + 1);
    }
  }).observe(document, { attributes: true, attributeFilter: ["style"], subtree: true });
};

/** Les témoins, posés après le chargement (le module les relève par son MutationObserver). */
const TEMOINS = () => {
  const main = document.querySelector(".pd-pin").parentElement;
  const bloc = (id, attrs, style = "") => {
    const d = document.createElement("div");
    d.id = id;
    for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
    d.style.cssText = `height: 300px; margin: 40px 0; background: #8883; ${style}`;
    d.textContent = id;
    return d;
  };
  const ancre = document.querySelector(".pd-pin").nextElementSibling;
  const boite = document.createElement("div");
  boite.style.cssText = "overflow: hidden; height: 400px;";
  boite.append(bloc("t-boite", { "data-scroll": "" }));
  const st = document.createElement("style");
  st.textContent = "@keyframes essai-page { from { outline-color: red } to { outline-color: blue } } #t-anime { animation: essai-page 1s infinite; }";
  document.head.append(st);
  main.insertBefore(bloc("t-cover", { "data-scroll": "" }), ancre);
  main.insertBefore(bloc("t-reveal", { "data-scroll": "reveal" }), ancre);
  main.insertBefore(boite, ancre);
  main.insertBefore(bloc("t-anime", { "data-scroll": "" }), ancre);
};

/** Ce que voit la page à l'instant : pour chaque élément, valeurs calculées et valeurs attendues (formule d'avant). */
const RELEVE = () => {
  window.__releve = true;
  const H = innerHeight;
  const c01 = (x) => Math.max(0, Math.min(1, x));
  const out = { y: scrollY, els: {} };
  for (const el of document.querySelectorAll("[data-scroll]")) {
    const r = el.getBoundingClientRect();
    const kind = el.dataset.scroll ?? "";
    const p = kind === "pin" ? c01(-r.top / Math.max(1, r.height - H)) : c01((H - r.top) / Math.max(1, H + r.height));
    const pin = c01((H - r.top) / (H * 0.66));
    const cs = getComputedStyle(el);
    const anims = el.getAnimations().filter((x) => x.timeline && x.timeline.constructor.name === "ViewTimeline");
    out.els[el.id || el.className.split(" ")[0]] = {
      kind,
      repli: el.hasAttribute("data-scroll-repli"),
      p: Number(cs.getPropertyValue("--p")),
      in: Number(cs.getPropertyValue("--in")),
      attenduP: p,
      attenduIn: pin,
      vues: anims.map((x) => x.animationName),
      ecritures: window.__ecritures.get(el) ?? 0,
      lectures: window.__lectures.get(el) ?? 0,
      isIn: el.classList.contains("is-in"),
    };
  }
  // Hérité par la jauge de la section : la valeur que la page lit vraiment.
  const jauge = document.querySelector(".pd-pin-meter span");
  out.jauge = jauge ? getComputedStyle(jauge).scale : null;
  window.__releve = false;
  return out;
};

const images = (page, n = 3) => page.evaluate((n) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }), n);
const aller = async (page, y) => {
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await images(page);
  return page.evaluate(RELEVE);
};

const resultats = [];
const verifier = (cas, ok, detail) => {
  resultats.push({ cas, ok: !!ok, detail });
  console.log(`${ok ? "passe" : "ÉCHEC"}  ${cas}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
};
const proche = (x, y) => Math.abs(x - y) <= 0.01;

async function ouvrir(nav, { reduit = false, temoins = true } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: reduit ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  await page.addInitScript(SONDE);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector(".pd-pin");
  if (temoins) await page.evaluate(TEMOINS);
  await images(page, 4);
  return { ctx, page };
}

/** Les positions : avant la section, son entrée, l'épinglage à 0, 25, 50, 75, 100 %, après ; puis en sens inverse. */
async function positions(page) {
  const { haut, h, H } = await page.evaluate(() => {
    window.__releve = true;
    const r = document.querySelector(".pd-pin").getBoundingClientRect();
    window.__releve = false;
    return { haut: r.top + scrollY, h: r.height, H: innerHeight };
  });
  const ys = [haut - H - 200, haut - H * 0.5, haut, haut + (h - H) * 0.25, haut + (h - H) * 0.5, haut + (h - H) * 0.75, haut + (h - H), haut + h + 300, haut + h + 1400].map(Math.round);
  return [...ys, ...[...ys].reverse().slice(1)];
}

async function suivi(cas, page, { attenduCss }) {
  const releves = [];
  for (const y of await positions(page)) releves.push(await aller(page, y));
  let ecarts = [];
  for (const r of releves)
    for (const [id, e] of Object.entries(r.els)) {
      if (!proche(e.p, e.attenduP) || !proche(e.in, e.attenduIn)) ecarts.push({ y: r.y, id, p: e.p, attenduP: +e.attenduP.toFixed(4), in: e.in, attenduIn: +e.attenduIn.toFixed(4) });
    }
  const vus = new Set(releves.map((r) => r.els["pd-pin"]?.p.toFixed(2)));
  verifier(`${cas} : --p et --in = la formule d'avant, ${releves.length} positions (aller puis retour)`, ecarts.length === 0 && vus.size >= 5, ecarts.length ? ecarts.slice(0, 4) : `${vus.size} valeurs distinctes de --p sur la section`);
  const fin = releves.at(-1).els;
  for (const [id, e] of Object.entries(fin)) {
    const css = attenduCss(id);
    // Tenu par le CSS : ni écriture, ni lecture du rectangle par le module (reveal : quelques lectures jusqu'à sa classe).
    const lecturesOk = e.kind === "reveal" ? e.lectures <= 3 : e.lectures === 0;
    if (css) verifier(`${cas} : ${id} tenu par le CSS, une seule fois`, !e.repli && e.ecritures === 0 && lecturesOk && e.vues.length === 2 && e.vues.includes("presse-vue-p") && e.vues.includes("presse-vue-in"), { repli: e.repli, ecritures: e.ecritures, lectures: e.lectures, vues: e.vues });
    else verifier(`${cas} : ${id} au calcul d'avant, sans animation de vue`, e.ecritures > 0 && e.lectures > 0 && e.vues.length === 0, { repli: e.repli, ecritures: e.ecritures, lectures: e.lectures, vues: e.vues });
  }
  if (fin["t-reveal"]) verifier(`${cas} : reveal garde sa classe .is-in, une fois`, fin["t-reveal"].isIn);
  return releves;
}

const nav = await lancer();
const version = nav.version();
console.log(`Chrome ${version}`);

/* support */
{
  const { ctx, page } = await ouvrir(nav);
  verifier("support : CSS.supports(VUE_SUPPORTS)", await page.evaluate(() => CSS.supports("(animation-timeline: view()) and (animation-range: cover 0% cover 66vh)")));
  await suivi("support", page, { attenduCss: (id) => id === "pd-pin" || id === "t-cover" || id === "t-reveal" });
  const rep = await page.evaluate(() => ({ boite: document.querySelector("#t-boite").hasAttribute("data-scroll-repli"), anime: document.querySelector("#t-anime").hasAttribute("data-scroll-repli") }));
  verifier("support : repli marqué sur l'ancêtre qui défile et sur l'animation de la page", rep.boite && rep.anime, rep);
  await page.evaluate(() => {
    const pin = document.createElement("section");
    pin.id = "t-pin-court";
    pin.dataset.scroll = "pin";
    pin.style.height = "120vh";
    document.querySelector(".pd-pin").after(pin);
  });
  await page.waitForFunction(() => document.getElementById("t-pin-court").getAnimations().length === 2);
  await page.evaluate(() => { document.getElementById("t-pin-court").style.height = "25vh"; });
  await page.waitForFunction(() => document.getElementById("t-pin-court").dataset.scrollRepli === "hauteur");
  const pinCourt = await page.evaluate(() => {
    const el = document.getElementById("t-pin-court");
    return Math.round(el.getBoundingClientRect().top + scrollY + 10);
  });
  const testCourt = (await aller(page, pinCourt)).els["t-pin-court"];
  verifier("support : un pin raccourci retrouve la formule d'avant", testCourt.repli && testCourt.vues.length === 0 && testCourt.p === 1, testCourt);
  verifier("support : aucune erreur", (await page.evaluate(() => window.__erreurs)).length === 0, await page.evaluate(() => window.__erreurs));
  await ctx.close();
}

/* réduit */
{
  const { ctx, page } = await ouvrir(nav, { reduit: true });
  await suivi("réduit", page, { attenduCss: (id) => id === "pd-pin" || id === "t-cover" || id === "t-reveal" });
  const skew = await page.evaluate(() => getComputedStyle(document.querySelector(".pd-pin-words")).transform);
  verifier("réduit : la page garde son régime réduit (mots sans penchée)", skew === "none", skew);
  await ctx.close();
}

/* clavier */
{
  const { ctx, page } = await ouvrir(nav, { temoins: false });
  await page.evaluate(() => {
    window.__animsTemps = [];
    const pin = document.querySelector(".pd-pin");
    document.addEventListener("animationstart", (e) => pin.contains(e.target) && window.__animsTemps.push(e.animationName), true);
    document.addEventListener("transitionrun", (e) => pin.contains(e.target) && window.__animsTemps.push(`transition ${e.propertyName}`), true);
  });
  const focusablesSection = await page.evaluate(() => document.querySelectorAll(".pd-pin :is(a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1']), [contenteditable])").length);
  verifier("clavier : aucun élément focalisable dans la section (rien d'interactif à cacher)", focusablesSection === 0, `${focusablesSection}`);
  const caches = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const v = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return { nom: el.tagName + (el.id ? `#${el.id}` : ""), dansSuivi: !!el.closest("[data-scroll]"), visible: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) };
    });
    if (v && !v.visible) caches.push(v);
  }
  const caches4c = caches.filter((c) => c.dansSuivi);
  verifier("clavier : 80 tabulations, aucun élément focalisé caché sous un data-scroll", caches4c.length === 0, { sousDataScroll: caches4c.length, ailleurs: caches.map((c) => c.nom) });
  await page.evaluate(() => scrollTo({ top: document.querySelector(".pd-pin").getBoundingClientRect().top + scrollY - 200, behavior: "instant" }));
  await page.evaluate(() => document.activeElement?.blur());
  await images(page);
  const avant = await page.evaluate(() => Number(getComputedStyle(document.querySelector(".pd-pin")).getPropertyValue("--p")));
  for (let i = 0; i < 3; i++) await page.keyboard.press("PageDown");
  await page.waitForTimeout(900);
  const apres = await page.evaluate(RELEVE);
  const e = apres.els["pd-pin"];
  verifier("clavier : PageDown, --p suit la position (même valeur que la formule)", proche(e.p, e.attenduP) && e.p !== avant, { avant, apres: e.p, attendu: +e.attenduP.toFixed(4) });
  // Les animations de vue émettent animationstart en entrant dans leur plage : ce ne sont pas des animations au temps.
  const temps = await page.evaluate(() => ({
    evenements: window.__animsTemps.filter((n) => !/^presse-vue-/.test(n)),
    enCours: document.querySelector(".pd-pin").getAnimations({ subtree: true }).filter((x) => x.timeline instanceof DocumentTimeline && x.playState === "running").map((x) => x.animationName ?? x.transitionProperty),
  }));
  verifier("clavier : aucune animation au temps ni transition lancée dans la section", temps.evenements.length === 0 && temps.enCours.length === 0, temps);
  await ctx.close();
}

/* recharge à mi-section */
{
  const { ctx, page } = await ouvrir(nav, { temoins: false });
  const y = await page.evaluate(() => {
    // Pas offsetTop : il change de repère quand le moteur s'allume.
    const r = document.querySelector(".pd-pin").getBoundingClientRect();
    return Math.round(r.top + scrollY + (r.height - innerHeight) * 0.5);
  });
  await aller(page, y);
  await page.addInitScript(() => {
    // Le premier relevé, à la première image où la section existe.
    // Les deux premières images : le navigateur fige la position des timelines au début de l'image ; si la
    // restauration du défilement tombe au milieu de la première, la valeur juste arrive à la suivante.
    window.__premieres = [];
    const f = () => {
      const s = document.querySelector(".pd-pin");
      if (!s) return requestAnimationFrame(f);
      window.__releve = true;
      const r = s.getBoundingClientRect();
      window.__releve = false;
      window.__premieres.push({ y: scrollY, p: Number(getComputedStyle(s).getPropertyValue("--p")), attendu: Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight))) });
      if (window.__premieres.length < 2) requestAnimationFrame(f);
    };
    addEventListener("load", () => requestAnimationFrame(f));
  });
  await page.reload({ waitUntil: "load" });
  await images(page, 2);
  await images(page, 2);
  const prems = await page.evaluate(() => window.__premieres);
  const prem = prems[1];
  const ensuite = await page.evaluate(RELEVE);
  verifier("recharge : position restaurée au milieu de la section", Math.abs(ensuite.y - y) < 4, { avant: y, apres: ensuite.y });
  verifier("recharge : --p juste dès la deuxième image après le chargement (la première : relevée)", prem && proche(prem.p, prem.attendu) && prem.p > 0.3 && prem.p < 0.7, prems);
  await ctx.close();
}
await nav.close();

/* repli : un navigateur sans timelines de défilement, simulé (Chrome 158 ne permet plus de couper la fonction) : CSS.supports
   répond non à la condition, et le bloc @supports de la feuille du module porte une condition qu'aucun navigateur ne tient. */
const SANS_VUE = () => {
  const vrai = CSS.supports.bind(CSS);
  CSS.supports = (...x) => (x.join(" ").includes("animation-timeline") ? false : vrai(...x));
  new MutationObserver((ms) => {
    for (const m of ms)
      for (const n of m.addedNodes)
        if (n instanceof HTMLStyleElement && n.hasAttribute("data-presse-scroll")) n.textContent = n.textContent.replace("@supports (animation-timeline: view())", "@supports (animation-timeline: inexistante())");
  }).observe(document, { childList: true, subtree: true });
};
{
  const nav2 = await lancer();
  const ctx0 = await nav2.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx0.addInitScript(SANS_VUE);
  const ouvrirSans = async () => {
    const page = await ctx0.newPage();
    await page.addInitScript(SONDE);
    await page.goto(url, { waitUntil: "load" });
    await page.waitForSelector(".pd-pin");
    await page.evaluate(TEMOINS);
    await images(page, 4);
    return { ctx: ctx0, page };
  };
  const { ctx, page } = await ouvrirSans();
  const sup = await page.evaluate(() => CSS.supports("(animation-timeline: view()) and (animation-range: cover 0% cover 66vh)"));
  verifier("repli : CSS.supports faux sans la fonction", !sup, `${sup}`);
  if (!sup) await suivi("repli", page, { attenduCss: () => false });
  await ctx.close();
  await nav2.close();
}

serveur.close();
const echecs = resultats.filter((r) => !r.ok);
console.log(`\n${resultats.length - echecs.length}/${resultats.length} passent (Chrome ${version})`);
const j = opt("json");
if (j) await writeFile(j, JSON.stringify({ version, resultats }, null, 2));
process.exit(echecs.length ? 1 : 0);
