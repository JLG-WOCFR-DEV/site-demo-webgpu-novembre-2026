#!/usr/bin/env node
/**
 * Presse — le contraste réel des textes, sur toutes les pages de dist/, dans Chrome avec WebGPU.
 *
 *   npm run build && npm run essai:contrastes [-- boutique.html,studio.html] [--dossier dist] [--tout]
 *
 * Deux relevés, à 1280 et 390 px : la page défile écran par écran (`--defile` : lui seul) ; puis on descend les panneaux
 * internes et on ouvre ce qui est fermé, une chose à la fois : onglets, volets, menus, dialogues, palette Ctrl+K
 * (`--ouverts` : lui seul). Un écran dont les couleurs suivent le thème du système est relu en sombre.
 *
 * `--sites` : non plus dist/, mais les sites exportés (quatre boutiques, cinq sites du Créateur, leur sommaire).
 * `--recursif` : les pages des sous-dossiers aussi (avec `--dossier` ; essai-modeles.mjs s'en sert).
 * `--sans-gpu`, `--sans-script` : ce que voit un visiteur sans WebGPU, ou sans JavaScript.
 *
 * On relève la couleur de chaque ligne de texte (opacité des parents comprise), on photographie la page texte caché, et on
 * compare aux pixels qui étaient derrière : canvas, photo et verre compris. Refuse moins de 4,5:1 (3:1 pour un
 * grand texte : 24 px, ou 18,66 px en gras), seuils AA de WCAG 2.2.
 * Hors du relevé, comme dans WCAG : commandes désactivées, décor (`aria-hidden`), texte recouvert ou caché.
 * `--tout` affiche aussi les textes à moins de 5:1 ; `--vues dossier` y range une vignette de chaque constat, avec le texte puis sans.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const d = process.argv.indexOf("--dossier");
const sites = process.argv.includes("--sites");
const recursif = sites || process.argv.includes("--recursif");
const sansGpu = process.argv.includes("--sans-gpu");
const sansScript = process.argv.includes("--sans-script");
const dossier = sites ? await ecrireSites() : d < 0 ? "dist" : process.argv[d + 1];
const choix = process.argv[2]?.endsWith(".html") ? process.argv[2].split(",") : null;
const tout = process.argv.includes("--tout");
const pages = fs.readdirSync(dossier, { recursive: recursif }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
// Les fiches et les collections d'une boutique partagent leur modèle : deux de chaque suffisent.
for (const f of [...pages]) if (/\/(produits|collections)\//.test(f) && pages.filter((x) => x.split("/", 2).join("/") === f.split("/", 2).join("/")).length > 2) pages.splice(pages.lastIndexOf(f), 1);
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
/** Les sites exportés, écrits dans un dossier temporaire : la sélection publique (la boutique Maison, les cinq sites du Créateur, leur sommaire) et les trois autres boutiques. */
async function ecrireSites() {
  const [{ ecrireSelectionPublique }, { compilerScriptBoutique, construireSiteVitrine }, { PREREGLAGES }, { documentDe }] = await Promise.all(
    ["createur/selection-disque", "vitrine/site-disque", "vitrine/prereglages", "vitrine/modele"].map((m) => import(`../src/${m}.ts`)),
  );
  const cible = fs.mkdtempSync(path.join(os.tmpdir(), "presse-contrastes-"));
  process.on("exit", () => fs.rmSync(cible, { recursive: true, force: true }));
  const origine = "https://sites.exemple.test";
  await ecrireSelectionPublique(cible, { origine });
  const script = await compilerScriptBoutique();
  for (const p of PREREGLAGES) if (p.id !== "maison") construireSiteVitrine(documentDe(p.plan, p.jetons, p.id), path.join(cible, p.id), { origine, base: `/${p.id}/`, script });
  return cible;
}

/** Les listes qui tournent avec le défilement : un mot n'est lu que lorsqu'il arrive au centre (`is-on`), les autres passent. */
const EN_ROUTE = ".df-wheel-names li:not(.is-on), .df-roller-words li:not([style*='--ink']), .df-drum-words li";
/** Au plus tant d'écrans par page : au-delà, on les espace. */
const ECRANS = 14;
/** Au plus tant de crans pour descendre un panneau. */
const CRANS = 4;
/** Ce qu'un bouton ordinaire n'ouvre pas : une touche, un clic (« > » : l'un après l'autre), une adresse, ou `montrer` ce que la page garde pour un choix précis. Chaque geste part d'une page neuve. */
const GESTES = {
  "boutique.html": ["clic .carte-ouvrir > clic #fiche .tailles :is(input, button) > clic #fiche-ajouter", "clic .carte-ouvrir > clic #fiche .tailles :is(input, button) > clic #fiche-ajouter > clic #fiche [data-fermer] > clic [data-ouvrir=panier]", "clic .carte-ouvrir > clic #fiche .tailles :is(input, button) > clic #fiche-ajouter > clic #fiche [data-fermer] > clic [data-ouvrir=panier] > clic #commander", "montrer #vide"],
  "bris-de-verre.html": ["touche e", "touche ?"],
  "cimaise.html": ["clic [data-salle=paysages]", "clic [data-salle=lumiere]", "clic [data-salle=modernes]"],
  "conference.html": ["touche e", "touche ?"],
  "couloir.html": ["clic #ouvrir-reglages"],
  "createur.html": ["clic [data-cr-open=templates]", "clic [data-cr-open=export]"],
  "diapo-demos.html": ["touche e", "touche ?"],
  "espace.html": ["clic [data-vue=regarder] > attendre 2500 > focus #champ > touche Enter", "clic [data-vue=annees] > attendre 2500"],
  "galerie.html": ["focus .gx-btn > touche ArrowRight > touche Enter"],
  "grille.html": ["pointe 0.5 0.55"],
  "lave.html": ["montrer .lv-empty"],
  "matieres.html": ["montrer .mt-ranges"],
  "sampler.html": ["montrer [data-sp-form]", "adresse #matiere-enveloppe", "adresse #plan-calques", "adresse #texte-atlas", "adresse #texte-ressorts", "adresse #calcul-encre"],
  "studio-effet.html": ["touche b"],
  "variations.html": ["clic [data-vr-garder] > clic .vr-inst-b", "montrer .vr-champ"],
  "vitrine.html": ["clic #ve-exporter"],
};
const parties = ["defile", "ouverts"].filter((p) => !process.argv.some((a) => a === "--defile" || a === "--ouverts") || process.argv.includes(`--${p}`));
const srv = await demarrerServeurStatique(dossier, "/");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const constats = new Map();
let mesures = 0, ouvertures = 0, sombres = 0;

const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const rapport = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Dans la page : les lignes de texte visibles, leur couleur et leur taille. */
function relever(EN_ROUTE) {
  const px = (window.__px ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true }));
  const rgba = (couleur) => {
    px.clearRect(0, 0, 1, 1);
    px.fillStyle = couleur;
    px.fillRect(0, 0, 1, 1);
    const c = px.getImageData(0, 0, 1, 1).data;
    return [c[0], c[1], c[2], c[3] / 255];
  };
  const nom = (e) => {
    const un = (x) => x.tagName.toLowerCase() + (x.id ? `#${x.id}` : typeof x.className === "string" && x.className.trim() ? `.${x.className.trim().split(/\s+/)[0]}` : "");
    return e.parentElement && e.parentElement !== document.body ? `${un(e.parentElement)} > ${un(e)}` : un(e);
  };
  const sortie = [];
  const noter = (e, rects, couleur, texte) => {
    if (e.closest("[aria-hidden=true], svg, canvas, [disabled], [aria-disabled=true], [inert], fieldset:disabled, option, label:has(:disabled)")) return;
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true })) return;
    const cs = getComputedStyle(e);
    let opacite = 1;
    // Ce qui rogne la ligne : les parents qui défilent ou découpent.
    const cadre = [0, 0, innerWidth, innerHeight];
    let position = cs.position;
    for (let x = e; x; x = x.parentElement) {
      const s = x === e ? cs : getComputedStyle(x);
      opacite *= Number(s.opacity);
      // Fusionné avec ce qui est derrière, ou passé dans un filtre : la couleur affichée n'est pas celle du style.
      if (s.mixBlendMode !== "normal" || /url|brightness|contrast|saturate|sepia|hue|invert|grayscale/.test(s.filter)) return;
      if (x !== e && s.overflowX !== "visible" && x !== document.body && x !== document.documentElement && position !== "fixed" && !(position === "absolute" && s.position === "static")) {
        const q = x.getBoundingClientRect();
        cadre[0] = Math.max(cadre[0], q.left);
        cadre[1] = Math.max(cadre[1], q.top);
        cadre[2] = Math.min(cadre[2], q.right);
        cadre[3] = Math.min(cadre[3], q.bottom);
      }
      if (s.position !== "static") position = s.position;
      // Texte réservé aux lecteurs d'écran : rogné.
      if ((s.clipPath !== "none" && x.clientWidth <= 2) || (s.position === "absolute" && s.clip !== "auto")) return;
    }
    const c = rgba(couleur);
    // Texte transparent : dessiné par un canvas ou par un dégradé (background-clip), on ne le lit pas ici.
    if (c[3] < 0.05 || opacite < 0.05) return;
    for (const r of rects) {
      if (r.width < 4 || r.height < 4) continue;
      const x0 = Math.max(cadre[0], r.left), y0 = Math.max(cadre[1], r.top), x1 = Math.min(cadre[2], r.right), y1 = Math.min(cadre[3], r.bottom);
      if (x1 - x0 < 4 || y1 - y0 < Math.min(8, r.height * 0.7)) continue;
      // Les seize colonnes de la ligne où rien ne la recouvre (une pastille fixe, un panneau) ni ne la rogne.
      const xs = [];
      for (let i = 0; i < 16; i++) {
        const x = x0 + ((i + 0.5) / 16) * (x1 - x0);
        const libre = [y0 + 1, (y0 + y1) / 2, y1 - 1].every((y) => {
          const pile = document.elementsFromPoint(x, y);
          const rang = pile.findIndex((q) => q === e || e.contains(q) || q.contains(e));
          return rang < 0 ? cs.pointerEvents === "none" : pile.slice(0, rang).every((q) => q.closest("[aria-hidden=true], canvas"));
        });
        if (libre) xs.push(x);
      }
      if (xs.length < 4) continue;
      const taille = parseFloat(cs.fontSize);
      sortie.push({ nom: nom(e), texte: texte.trim().replace(/\s+/g, " ").slice(0, 36), r: [x0, y0, x1, y1], xs, repeint: !!e.closest("[data-gl-text]"), c, opacite, grand: taille >= 24 || (taille >= 18.66 && Number(cs.fontWeight) >= 700) });
    }
  };
  const textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const plage = document.createRange();
  while (textes.nextNode()) {
    const n = textes.currentNode;
    const e = n.parentElement;
    if (e?.closest(EN_ROUTE)) continue;
    if (n.data.trim().length < 2 || !e || e.closest("script, style, noscript, textarea, select")) continue;
    plage.selectNodeContents(n);
    const cs = getComputedStyle(e);
    noter(e, plage.getClientRects(), cs.webkitTextFillColor || cs.color, n.data);
  }
  for (const e of document.querySelectorAll("input:not([type=range], [type=color], [type=checkbox], [type=radio], [type=file], [type=hidden]), textarea, select")) {
    const vide = !e.value && e.placeholder;
    const texte = e.tagName === "SELECT" ? (e.selectedOptions[0]?.text ?? "") : e.value || e.placeholder || "";
    if (texte.trim()) noter(e, [e.getBoundingClientRect()], getComputedStyle(e, vide ? "::placeholder" : null).color, texte);
  }
  return sortie;
}

/** Le remplissage seul : `color` reste, un fond ou un filet peut s'en servir (`currentColor`). */
const CACHER = "*,*::before,*::after,*::placeholder{-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;caret-color:transparent!important}";
const v = process.argv.indexOf("--vues");
const vues = v < 0 ? null : process.argv[v + 1];

/** Le décodage des photos, sur quatre fils : sur un seul, toutes les pages l'attendaient. */
const fils = Array.from({ length: 4 }, () => new Worker(`const { parentPort } = require("node:worker_threads"); const { PNG } = require("pngjs");
parentPort.on("message", ({ n, b64 }) => { const p = PNG.sync.read(Buffer.from(b64, "base64")); parentPort.postMessage({ n, width: p.width, height: p.height, data: p.data }); });`, { eval: true }));
const attentes = new Map();
let photos = 0;
for (const f of fils) {
  f.on("message", ({ n, width, height, data }) => {
    const png = new PNG({ width, height });
    png.data = Buffer.from(data.buffer, data.byteOffset, data.length);
    attentes.get(n)(png);
    attentes.delete(n);
  });
}
const decoder = (b64) => new Promise((suite) => {
  const n = photos++;
  attentes.set(n, suite);
  fils[n % fils.length].postMessage({ n, b64 });
});

const cle = (l) => `${l.nom} ${l.texte} ${l.r.map(Math.round)}`;

/** Ajoute une feuille (`addStyleTag` attend un événement qui ne vient pas quand JavaScript est coupé). */
const styler = (page, css) => page.evaluateHandle((css) => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css })), css);

/** Les lignes de l'écran affiché qui n'atteignent pas leur seuil. `dessous` : celles qui étaient là avant qu'un panneau s'ouvre, à présent dans son ombre. */
async function mesurer(page, cdp, dessous) {
  const photo = async () => decoder((await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data);
  const avant = await page.evaluate(relever, EN_ROUTE);
  const image = vues && (await photo());
  const cache = await styler(page, CACHER);
  await page.waitForTimeout(80);
  const png = await photo();
  await cache.evaluate((s) => s.remove());
  // Un texte qui a bougé pendant la photo n'était plus devant ce fond.
  const apres = new Set((await page.evaluate(relever, EN_ROUTE)).map(cle));
  const lignes = avant.filter((l) => apres.has(cle(l)) && !dessous?.has(cle(l)));
  const faibles = [];
  for (const l of lignes) {
    const [, y0, , y1] = l.r;
    const a = l.c[3] * l.opacite;
    const points = [];
    for (let j = 0; j < 6; j++)
      for (const xl of l.xs) {
        const x = Math.min(png.width - 1, Math.round(xl));
        const y = Math.min(png.height - 1, Math.round(y0 + ((j + 0.5) / 6) * (y1 - y0)));
        const o = (y * png.width + x) * 4;
        const fond = [png.data[o], png.data[o + 1], png.data[o + 2]];
        points.push({ fond, r: rapport(lum(fond.map((v, i) => l.c[i] * a + v * (1 - a))), lum(fond)) });
      }
    points.sort((p, q) => p.r - q.r);
    // Le quart le moins lisible de la ligne : une photo claire sous la moitié d'un titre compte. Un texte que le GPU repeint
    // (data-gl-text) reste sur la photo : son fond est la couleur la plus présente.
    const pire = points[Math.floor(points.length * (l.repeint ? 0.6 : 0.25))];
    const seuil = l.grand ? 3 : 4.5;
    if (pire.r < (tout && !l.grand ? 5 : seuil)) faibles.push({ ...l, ...pire, boite: l.r, a, seuil });
  }
  return { faibles, lues: lignes.length, image, png };
}

/** La ligne avec son texte, puis sans. */
function ranger(nom, l, { image, png }) {
  const [x0, y0, x1, y1] = l.boite;
  const [w, h] = [Math.min(image.width, Math.max(260, Math.ceil(x1 - x0) + 60)), Math.min(image.height, Math.max(70, Math.ceil(y1 - y0) + 40))];
  const [gx, gy] = [Math.max(0, Math.min(image.width - w, Math.round((x0 + x1 - w) / 2))), Math.max(0, Math.min(image.height - h, Math.round((y0 + y1 - h) / 2)))];
  const vue = new PNG({ width: w, height: 2 * h });
  PNG.bitblt(image, vue, gx, gy, w, h, 0, 0);
  PNG.bitblt(png, vue, gx, gy, w, h, 0, h);
  fs.mkdirSync(vues, { recursive: true });
  fs.writeFileSync(`${vues}/${nom.replace(/[^\w.-]+/g, "_")}.png`, PNG.sync.write(vue));
}

/** L'aspect des éléments visibles : change-t-il avec le thème du système ? */
const aspect = () => {
  let s = "";
  for (const e of document.querySelectorAll("body, body *")) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const c = getComputedStyle(e);
    s += c.color + c.backgroundColor + c.borderTopColor;
  }
  return s;
};

/** Mesure l'écran affiché, en clair, puis en sombre si l'aspect change. */
async function regarder(v, etat) {
  const { page } = v;
  const clair = await page.evaluate(aspect);
  await comparer(v, etat);
  await page.emulateMedia({ colorScheme: "dark" });
  if ((await page.evaluate(aspect)) !== clair) {
    sombres++;
    await comparer(v, `${etat} sombre`);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

async function comparer({ page, cdp, fichier, largeur, dessous }, etat) {
  let m = await mesurer(page, cdp, dessous);
  mesures += m.lues;
  const cleDe = (l) => `${fichier}${etat.endsWith("sombre") ? " (sombre)" : ""} | ${l.nom}`;
  if (!m.faibles.some((l) => !(constats.get(cleDe(l))?.r <= l.r))) return;
  // Une photo en route au moment de la mesure ne compte pas : le défaut doit se voir deux fois.
  const vus = new Set(m.faibles.map((l) => l.nom + l.texte));
  await page.waitForTimeout(700);
  m = await mesurer(page, cdp, dessous);
  for (const l of m.faibles.filter((x) => vus.has(x.nom + x.texte))) {
    const cle = cleDe(l);
    const deja = constats.get(cle);
    if (deja && deja.r <= l.r) {
      deja.n++;
      continue;
    }
    constats.set(cle, { r: l.r, seuil: l.seuil, texte: l.texte, largeur, etat, fond: l.fond, encre: l.c.slice(0, 3), a: l.a, n: (deja?.n ?? 0) + 1 });
    if (vues) ranger(cle, l, m);
  }
}

/** Les panneaux qui défilent dans leur propre cadre : on les descend, puis on les remonte. */
async function panneaux(v, etat) {
  const n = await v.page.evaluate(() => {
    window.__panneaux = [...document.querySelectorAll("body *")].filter((e) => {
      if (e.scrollHeight < e.clientHeight + 40 || e.clientHeight < 120 || e.clientWidth < 120 || !/auto|scroll/.test(getComputedStyle(e).overflowY)) return false;
      const r = e.getBoundingClientRect();
      const [x, y] = [(Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2];
      return e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.contains(document.elementFromPoint(x, y));
    });
    return Math.max(0, ...window.__panneaux.map((e) => Math.ceil((e.scrollHeight - e.clientHeight) / (e.clientHeight * 0.85))));
  });
  for (let k = 1; k <= Math.min(n, CRANS); k++) {
    await v.page.evaluate(([k, n]) => window.__panneaux.forEach((e) => (e.scrollTop = ((e.scrollHeight - e.clientHeight) * k) / n)), [k, Math.min(n, CRANS)]);
    await v.page.waitForTimeout(150);
    await regarder(v, `${etat}, panneau ${k}`);
  }
  await v.page.evaluate(() => window.__panneaux.forEach((e) => (e.scrollTop = 0)));
}

/** Ce que la page tient fermé, chaque élément marqué `data-essai` : onglets, volets, boutons qui ouvrent, dialogues. */
function reperer() {
  const sortie = [];
  const familles = (window.__familles ??= new Map());
  const visible = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 0;
  const marquer = (genre, e, famille, max) => {
    const n = familles.get(famille) ?? 0;
    if (n >= max || e.dataset.essai || e.matches(":disabled, [aria-disabled=true]") || e.closest("[aria-hidden=true], [inert]")) return;
    familles.set(famille, n + 1);
    e.dataset.essai = String((window.__essai = (window.__essai ?? 0) + 1));
    sortie.push({ genre, id: e.dataset.essai, nom: `${genre} ${e.id || e.getAttribute("aria-label") || e.textContent.trim().replace(/\s+/g, " ").slice(0, 24) || e.className}` });
  };
  for (const e of document.querySelectorAll("[role=tab][aria-selected=false]")) if (visible(e)) marquer("onglet", e, ...(e.closest(".pages-pop") && !location.pathname.endsWith("/sampler-presse.html") ? ["onglet du menu Pages", 1] : ["onglet", 8]));
  for (const e of document.querySelectorAll("details:not([open]) > summary")) if (visible(e)) marquer("volet", e, `volet ${e.className}`, 5);
  const boutons = [...document.querySelectorAll("button[aria-expanded=false], button[aria-haspopup], button[popovertarget], [role=button][aria-expanded=false]")].filter(visible);
  const famille = (e) => `${e.className} ${(e.getAttribute("aria-controls") ?? "").replace(/\d+/g, "")}`;
  for (const e of boutons) marquer("bouton", e, famille(e), boutons.filter((b) => famille(b) === famille(e)).length > 4 ? 1 : 4);
  return sortie;
}

/** Ouvre une à une les choses fermées de l'écran, les mesure, les referme. */
async function ouvrir(v, prefixe = "") {
  const { page } = v;
  for (const { genre, id, nom } of await page.evaluate(reperer)) {
    const etat = prefixe + nom;
    const la = await page.evaluate(([id, genre]) => {
      const e = document.querySelector(`[data-essai="${id}"]`);
      if (!e?.checkVisibility()) return false;
      e.scrollIntoView({ block: "center", behavior: "instant" });
      window.__avant = genre === "onglet" ? e.closest("[role=tablist]")?.querySelector("[aria-selected=true]") : null;
      return true;
    }, [id, genre]);
    if (!la) continue;
    const dehors = v.dessous;
    if (genre === "bouton" && !dehors) v.dessous = new Set((await page.evaluate(relever, EN_ROUTE)).map(cle));
    await page.evaluate((id) => {
      const e = document.querySelector(`[data-essai="${id}"]`);
      e.focus({ preventScroll: true });
      e.click();
    }, id);
    await page.waitForTimeout(450);
    ouvertures++;
    await regarder(v, etat);
    await panneaux(v, etat);
    // Les onglets, volets et menus de ce qui vient de s'ouvrir : un niveau de plus.
    if (!prefixe) await ouvrir(v, `${nom} > `);
    if (genre === "onglet") await page.evaluate(() => window.__avant?.isConnected && window.__avant.click());
    else await refermer(page, id, genre);
    v.dessous = dehors;
    await page.waitForTimeout(80);
  }
}

async function refermer(page, id, genre) {
  if (genre === "bouton") await page.keyboard.press("Escape");
  await page.waitForTimeout(80);
  await page.evaluate(([id, genre]) => {
    const e = document.querySelector(`[data-essai="${id}"]`);
    if (genre === "volet") {
      if (e?.parentElement?.open) e.click();
      return;
    }
    const boite = e?.closest("dialog, [popover]");
    for (const d of document.querySelectorAll("dialog[open]")) if (d !== boite) d.close();
    for (const p of document.querySelectorAll("[popover]")) if (p !== boite && p.matches(":popover-open")) p.hidePopover();
    if (e?.getAttribute("aria-expanded") === "true") e.click();
  }, [id, genre]);
}

/** Un geste de `GESTES` : les étapes, puis la mesure de ce qui a paru. */
async function gester(v, geste) {
  const { page } = v;
  if (!/^(montrer|adresse)/.test(geste)) v.dessous = new Set((await page.evaluate(relever, EN_ROUTE)).map(cle));
  for (const etape of geste.split(" > ")) {
    const [, verbe, cible] = etape.match(/^(\S+) (.+)$/);
    if (verbe === "touche") await page.keyboard.press(cible);
    else if (verbe === "attendre") await page.waitForTimeout(Number(cible));
    else if (verbe === "adresse") {
      await page.goto("about:blank");
      await page.goto(srv.url + v.fichier + cible, { waitUntil: "load" });
      await page.waitForTimeout(1200);
    }
    else if (verbe === "pointe") {
      const [x, y] = cible.split(" ").map(Number);
      await page.mouse.click(x * v.largeur, y * 800);
    } else {
      const n = await page.evaluate(([verbe, cible]) => {
        const tous = [...document.querySelectorAll(cible)];
        if (verbe === "montrer") {
          for (const e of tous) e.hidden = false;
          tous[0]?.scrollIntoView({ block: "start", behavior: "instant" });
          return tous.length;
        }
        const e = tous.find((x) => x.checkVisibility()) ?? tous[0];
        if (verbe === "focus") e?.focus();
        else e?.click();
        return e ? 1 : 0;
      }, [verbe, cible]);
      if (!n) throw new Error(`« ${cible} » introuvable (geste ${geste})`);
    }
    await page.waitForTimeout(600);
  }
  ouvertures++;
  const etat = `geste ${geste.split(" > ").at(-1)}`;
  await regarder(v, etat);
  await panneaux(v, etat);
}

async function visiter(partie, fichier, largeur, geste) {
  const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 }, reducedMotion: "reduce", colorScheme: "light", javaScriptEnabled: !sansScript });
  if (sansGpu) await ctx.addInitScript(() => delete Navigator.prototype.gpu);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const v = { page, cdp, fichier, largeur };
  try {
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    await styler(page, "*,*::before,*::after,*::placeholder{transition:none!important}");
    await page.waitForTimeout(1800);
    if (partie === "defile") await defiler(v);
    else if (geste) await gester(v, geste);
    else {
      await panneaux(v, "page");
      await ouvrir(v);
      // La palette de commandes, vide puis avec une recherche.
      v.dessous = new Set((await page.evaluate(relever, EN_ROUTE)).map(cle));
      await page.keyboard.press("Control+k");
      if (await page.waitForSelector(".pal[open]", { timeout: 1500 }).catch(() => null)) {
        ouvertures++;
        await page.waitForTimeout(200);
        await regarder(v, "palette");
        await page.keyboard.type("verre");
        await page.waitForTimeout(300);
        await regarder(v, "palette, recherche");
      }
    }
  } catch (e) {
    constats.set(`${fichier} | ${e.message.split("\n")[0]}`, { r: 0, seuil: 1, texte: "", largeur, etat: partie, fond: [], encre: [], a: 1, n: 1 });
  } finally {
    await ctx.close();
  }
}

async function defiler(v) {
  const { page } = v;
  // Une page qui tient dans l'écran (overflow: hidden) ne défile pas pour le visiteur.
  const course = await page.evaluate(() => ([document.documentElement, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowY)) ? 0 : document.documentElement.scrollHeight - innerHeight));
  const n = Math.min(ECRANS, Math.ceil(Math.max(0, course) / 700) + 1);
  for (let k = 0; k < n; k++) {
    const haut = Math.round((course * k) / Math.max(1, n - 1));
    if (k) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), haut);
      await page.waitForTimeout(500);
    }
    await regarder(v, `y=${haut}`);
  }
}

try {
  // Les plus longues d'abord (variations, vitrines, studio, sampler : la fin de l'alphabet), les courtes comblent.
  const file = parties.flatMap((p) => pages.flatMap((f) => [undefined, ...(p === "ouverts" ? (GESTES[f] ?? []) : [])].flatMap((g) => [[p, f, 1280, g], [p, f, 390, g]])).reverse());
  await Promise.all(Array.from({ length: 20 }, async () => { while (file.length) await visiter(...file.shift()); }));
  if (!choix && !recursif && parties.includes("ouverts") && ouvertures < 400) constats.set("ouvertures", { r: 0, seuil: 1, texte: `${ouvertures} seulement : les menus ne s'ouvrent plus`, largeur: 0, etat: "", fond: [], encre: [], a: 1, n: 1 });
  if (!choix && mesures < (recursif ? 1000 : 5000)) constats.set("relevé", { r: 0, seuil: 1, texte: `${mesures} lignes seulement : le relevé ne regarde plus rien`, largeur: 0, etat: "", fond: [], encre: [], a: 1, n: 1 });
} finally {
  await browser.close();
  await Promise.all(fils.map((f) => f.terminate()));
  await srv.fermer();
}
const lignes = [...constats].sort(([a], [b]) => a.localeCompare(b)).map(([cle, c]) => `${cle} « ${c.texte} » : ${c.r.toFixed(2)}:1 (${c.seuil} au moins) @${c.largeur} ${c.etat}, encre ${c.encre.join(",")}${c.a < 0.99 ? ` à ${Math.round(c.a * 100)} %` : ""} sur ${c.fond.join(",")}${c.n > 1 ? ` ×${c.n}` : ""}`);
if (lignes.length) console.error(lignes.join("\n"));
if ([...constats.values()].some((c) => c.r < c.seuil)) process.exit(1);
console.log(`OK contrastes : ${pages.length} pages, ${mesures} lignes de texte, à 1280 et 390 px ; ${ouvertures} ouvertures, ${sombres} écrans relus en sombre.`);
