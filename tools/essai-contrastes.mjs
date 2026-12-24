#!/usr/bin/env node
/**
 * Presse — le contraste réel des textes, sur toutes les pages de dist/, dans Chrome avec WebGPU.
 *
 *   npm run build && npm run essai:contrastes [-- boutique.html,studio.html] [--dossier dist] [--tout]
 *
 * La page défile écran par écran, à 1280 et 390 px. On relève la couleur de chaque ligne de texte (opacité des parents
 * comprise), on photographie la page texte caché, et on compare aux pixels qui étaient derrière : canvas, photo et verre
 * compris. Refuse moins de 4,5:1 (3:1 pour un grand texte : 24 px, ou 18,66 px en gras), seuils AA de WCAG 2.2.
 * Hors du relevé, comme dans WCAG : commandes désactivées, décor (`aria-hidden`), texte recouvert ou caché.
 * `--tout` affiche aussi les textes à moins de 5:1 ; `--vues dossier` y range une vignette de chaque constat, avec le texte puis sans.
 */
import fs from "node:fs";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const d = process.argv.indexOf("--dossier");
const dossier = d < 0 ? "dist" : process.argv[d + 1];
const choix = process.argv[2]?.endsWith(".html") ? process.argv[2].split(",") : null;
const tout = process.argv.includes("--tout");
const pages = fs.readdirSync(dossier).filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
/** Les listes qui tournent avec le défilement : un mot n'est lu que lorsqu'il arrive au centre (`is-on`), les autres passent. */
const EN_ROUTE = ".df-wheel-names li:not(.is-on), .df-roller-words li:not([style*='--ink']), .df-drum-words li";
/** Au plus tant d'écrans par page : au-delà, on les espace. */
const ECRANS = 14;
const srv = await demarrerServeurStatique(dossier, "/");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const constats = new Map();
let mesures = 0;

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

/** Les lignes de l'écran affiché qui n'atteignent pas leur seuil. */
async function mesurer(page, cdp) {
  const photo = async () => PNG.sync.read(Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data, "base64"));
  const cle = (l) => `${l.nom} ${l.texte} ${l.r.map(Math.round)}`;
  const avant = await page.evaluate(relever, EN_ROUTE);
  const image = vues && (await photo());
  const cache = await page.addStyleTag({ content: CACHER });
  await page.waitForTimeout(80);
  const png = await photo();
  await cache.evaluate((s) => s.remove());
  // Un texte qui a bougé pendant la photo n'était plus devant ce fond.
  const apres = new Set((await page.evaluate(relever, EN_ROUTE)).map(cle));
  const lignes = avant.filter((l) => apres.has(cle(l)));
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
    if (pire.r < (tout && !l.grand ? 5 : seuil)) faibles.push({ ...l, ...pire, a, seuil });
  }
  return { faibles, lues: lignes.length, image, png };
}

/** La ligne avec son texte, puis sans. */
function ranger(nom, l, { image, png }) {
  const [x0, y0, x1, y1] = l.r;
  const [w, h] = [Math.min(image.width, Math.max(260, Math.ceil(x1 - x0) + 60)), Math.min(image.height, Math.max(70, Math.ceil(y1 - y0) + 40))];
  const [gx, gy] = [Math.max(0, Math.min(image.width - w, Math.round((x0 + x1 - w) / 2))), Math.max(0, Math.min(image.height - h, Math.round((y0 + y1 - h) / 2)))];
  const vue = new PNG({ width: w, height: 2 * h });
  PNG.bitblt(image, vue, gx, gy, w, h, 0, 0);
  PNG.bitblt(png, vue, gx, gy, w, h, 0, h);
  fs.mkdirSync(vues, { recursive: true });
  fs.writeFileSync(`${vues}/${nom.replace(/[^\w.-]+/g, "_")}.png`, PNG.sync.write(vue));
}

async function visiter(fichier, largeur) {
  const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  try {
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    await page.addStyleTag({ content: "*,*::before,*::after,*::placeholder{transition:none!important}" });
    await page.waitForTimeout(1800);
    // Une page qui tient dans l'écran (overflow: hidden) ne défile pas pour le visiteur.
    const course = await page.evaluate(() => ([document.documentElement, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowY)) ? 0 : document.documentElement.scrollHeight - innerHeight));
    const n = Math.min(ECRANS, Math.ceil(Math.max(0, course) / 700) + 1);
    for (let k = 0; k < n; k++) {
      const haut = Math.round((course * k) / Math.max(1, n - 1));
      if (k) {
        await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), haut);
        await page.waitForTimeout(500);
      }
      let m = await mesurer(page, cdp);
      mesures += m.lues;
      if (!m.faibles.length) continue;
      // Une photo en route au moment de la mesure ne compte pas : le défaut doit se voir deux fois.
      const vus = new Set(m.faibles.map((l) => l.nom + l.texte));
      await page.waitForTimeout(700);
      m = await mesurer(page, cdp);
      for (const l of m.faibles.filter((x) => vus.has(x.nom + x.texte))) {
        const cle = `${fichier} | ${l.nom}`;
        const deja = constats.get(cle);
        if (deja && deja.r <= l.r) {
          deja.n++;
          continue;
        }
        constats.set(cle, { r: l.r, seuil: l.seuil, texte: l.texte, largeur, y: haut, fond: l.fond, encre: l.c.slice(0, 3), a: l.a, n: (deja?.n ?? 0) + 1 });
        if (vues) ranger(cle, l, m);
      }
    }
  } catch (e) {
    constats.set(`${fichier} | ${e.message.split("\n")[0]}`, { r: 0, seuil: 1, texte: "", largeur, y: 0, fond: [], encre: [], a: 1, n: 1 });
  } finally {
    await ctx.close();
  }
}

try {
  const file = pages.flatMap((f) => [[f, 1280], [f, 390]]);
  await Promise.all(Array.from({ length: 12 }, async () => { while (file.length) await visiter(...file.shift()); }));
  if (!choix && mesures < 5000) constats.set("relevé", { r: 0, seuil: 1, texte: `${mesures} lignes seulement : le relevé ne regarde plus rien`, largeur: 0, y: 0, fond: [], encre: [], a: 1, n: 1 });
} finally {
  await browser.close();
  await srv.fermer();
}
const lignes = [...constats].sort(([a], [b]) => a.localeCompare(b)).map(([cle, c]) => `${cle} « ${c.texte} » : ${c.r.toFixed(2)}:1 (${c.seuil} au moins) @${c.largeur} y=${c.y}, encre ${c.encre.join(",")}${c.a < 0.99 ? ` à ${Math.round(c.a * 100)} %` : ""} sur ${c.fond.join(",")}${c.n > 1 ? ` ×${c.n}` : ""}`);
if (lignes.length) console.error(lignes.join("\n"));
if ([...constats.values()].some((c) => c.r < c.seuil)) process.exit(1);
console.log(`OK contrastes : ${pages.length} pages, ${mesures} lignes de texte, à 1280 et 390 px.`);
