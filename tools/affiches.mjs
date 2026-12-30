#!/usr/bin/env node
/**
 * Presse — les affiches des scènes 3D : l'image fixe qui tient la place d'une scène pendant qu'elle se prépare, et la
 * remplace sans WebGPU. Chacune est lue dans la toile de la vraie page, à l'image même que le GPU dessine en premier.
 *
 * Les sites du Créateur n'en ont pas besoin : leur export prend les leurs (src/createur/affiches-site.ts). Orbital, site
 * de référence écrit sans navigateur, garde la sienne ici.
 *
 *   npm run build && npm run affiches                 écrit public/affiches/*.webp
 *   npm run build && npm run affiches -- --verifier   compare sans écrire ; code retour 1 si une scène a changé
 *   npm run affiches -- fluide matieres-phase         celles-là seulement
 *
 * À relancer quand une de ces scènes change. Il faut un GPU et le Chrome installé.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { siteReferenceParId } from "../src/createur/sites-reference.ts";
import { construireSiteCreateur, demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const SORTIE = "public/affiches";
/** Écart moyen toléré (0 à 255) entre une affiche et sa scène, vues en 64 × 36. */
const TOLERANCE = 6;
const verifier = process.argv.includes("--verifier");
const noms = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const REGARDS = ["monet", "lavis", "popup", "cyano", "temps", "nuit", "maquette", "points"];

/**
 * `ecran` : largeur, hauteur, densité. `toile` : le sélecteur de la toile. `clic` : ce qu'on choisit d'abord, en
 * mouvement réduit (la scène posée, sans entrée en scène). `rogne` : la part utile, centrée ; `carre` la réduit à un
 * carré de la hauteur, aux bords fondus dans le papier (objets), `contenu` à ce qui n'est pas transparent (galerie). `attente` : le temps (ms) laissé à une scène qui se forme. `tolerance` : plus large pour ce qui n'est jamais deux fois pareil ; `reprises` : le nombre de photos de plus qu'on laisse à une scène au hasard ; `image` : une scène qui se déforme sans cesse se photographie à ce numéro de dessin, à l'heure de 30 dessins par seconde ; la vitesse de la machine n'y change rien. `site` : la page est celle d'un site de référence, écrit pour l'occasion.
 */
const AFFICHES = [
  { nom: "theatre-rideau", page: "kerguehennec.html", toile: "#k-gl", ecran: [1920, 1080, 1], qualite: 0.6 },
  ...[1, 2, 3, 4, 5].map((n) => ({ nom: `theatre-${n}`, page: "kerguehennec.html", toile: "#k-gl", ecran: [1920, 1080, 1], clic: `[data-scene="${n - 1}"]`, qualite: 0.35 })),
  ...REGARDS.map((id, i) => ({ nom: `regard-${id}`, page: "kerguehennec-styles.html", toile: "#k-gl", ecran: [1920, 1080, 1], clic: i ? `[data-style="${i}"]` : null, qualite: id === "temps" ? 0.35 : 0.7 })),
  { nom: "atelier-ascii", page: "atelier.html", toile: ".ob-gl", ecran: [1280, 800, 1.5], rogne: "carre", qualite: 0.8 },
  { nom: "vase-encre", page: "presse.html", toile: ".ob-gl", ecran: [1280, 800, 1.5], rogne: "carre", qualite: 0.8 },
  { nom: "galerie-tonneau", page: "galerie.html", toile: ".gx-gl", ecran: [1280, 800, 1.5], rogne: "contenu", qualite: 0.75 },
  { nom: "matieres-paillettes", page: "matieres.html", toile: "[data-mt=paillettes] .mt-gl", ecran: [1440, 900, 1], attente: 1500, qualite: 0.25 },
  { nom: "matieres-phase", page: "matieres.html", toile: "[data-mt=phase] .mt-gl", ecran: [1440, 900, 1], image: 48, qualite: 0.7 },
  { nom: "matieres-eau", page: "matieres.html", toile: "[data-kind=eau] .mx-gl", ecran: [1440, 900, 1.5], attente: 1500, qualite: 0.92, tolerance: 12 },
  { nom: "matieres-eclair", page: "matieres.html", toile: "[data-kind=eclair] .mx-gl", ecran: [1440, 900, 1.5], attente: 1500, qualite: 0.92, tolerance: 15, reprises: 12 },
  { nom: "matieres-feu", page: "matieres.html", toile: "[data-kind=feu] .mx-gl", ecran: [1440, 900, 1.5], attente: 2500, qualite: 0.85, tolerance: 25 },
  { nom: "fluide", page: "fluide.html", toile: ".fl-gl", ecran: [1440, 900, 1], image: 150, qualite: 0.35, tolerance: 12 },
  { nom: "orbital-vase", site: "orbital", page: "index.html", toile: ".ob-gl", ecran: [1280, 1000, 1.5], qualite: 0.8 },
];

/** Dans la page : lit la toile voulue dans l'image même où elle vient d'être dessinée. */
function guetter([selecteur, image]) {
  let dessinee = null;
  let dessins = 0;
  if (image) performance.now = () => (dessins * 1000) / 30;
  const texture = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    if (this.canvas.isConnected && this.canvas.matches(selecteur)) dessinee = this.canvas;
    return texture.call(this);
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) =>
    raf((t) => {
      dessinee = null;
      f(t);
      if (dessinee && ++dessins >= (image ?? 0) && !window.__affiche) window.__affiche = dessinee.toDataURL("image/png");
    });
}

/** Dans une page vide : rogne, encode en WebP, et rend une vignette pour comparer. */
async function preparer({ png, rogne, qualite, ancienne }) {
  const ouvrir = async (src) => createImageBitmap(await (await fetch(src)).blob());
  const toile = (l, h) => new OffscreenCanvas(l, h).getContext("2d", { willReadFrequently: true });
  const im = await ouvrir(png);
  let [l, h] = [im.width, im.height];
  if (rogne === "carre") l = h = Math.min(l, h);
  if (rogne === "contenu") {
    const c = toile(im.width, im.height);
    c.drawImage(im, 0, 0);
    const px = c.getImageData(0, 0, im.width, im.height).data;
    let [dx, dy] = [0, 0];
    for (let y = 0; y < im.height; y++)
      for (let x = 0; x < im.width; x++)
        if (px[(y * im.width + x) * 4 + 3] > 2) {
          dx = Math.max(dx, Math.abs(x + 0.5 - im.width / 2));
          dy = Math.max(dy, Math.abs(y + 0.5 - im.height / 2));
        }
    [l, h] = [Math.ceil(dx + 1) * 2, Math.ceil(dy + 1) * 2];
  }
  const c = toile(l, h);
  c.drawImage(im, (l - im.width) / 2, (h - im.height) / 2);
  if (rogne === "carre") {
    // Le papier de la scène a du grain : une coupe nette se verrait sur le fond uni de la figure.
    const fondu = c.createLinearGradient(0, 0, l, 0);
    for (const [ou, alpha] of [[0, 0], [0.08, 1], [0.92, 1], [1, 0]]) fondu.addColorStop(ou, `rgb(0 0 0 / ${alpha})`);
    c.globalCompositeOperation = "destination-in";
    c.fillStyle = fondu;
    c.fillRect(0, 0, l, h);
  }
  const vignette = (source) => {
    const v = toile(64, 36);
    v.fillStyle = "#808080";
    v.fillRect(0, 0, 64, 36);
    v.imageSmoothingQuality = "high";
    v.drawImage(source, 0, 0, 64, 36);
    return v.getImageData(0, 0, 64, 36).data;
  };
  const actuelle = vignette(c.canvas);
  const clarte = actuelle.reduce((s, v) => s + v, 0);
  let ecart = null;
  if (ancienne) {
    const [a, b] = [vignette(await ouvrir(ancienne)), actuelle];
    ecart = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / ((a.length * 3) / 4);
  }
  const lecteur = new FileReader();
  const blob = await c.canvas.convertToBlob({ type: "image/webp", quality: qualite });
  await new Promise((ok) => ((lecteur.onload = ok), lecteur.readAsDataURL(blob)));
  return { l, h, ecart, clarte, webp: lecteur.result.split(",")[1] };
}

const srv = await demarrerServeurStatique("dist", "/");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-affiches-"));
const sites = new Map();
for (const id of new Set(AFFICHES.map((a) => a.site).filter(Boolean))) {
  const site = siteReferenceParId(id).construire();
  for (const b of site.pages.flatMap((p) => p.blocks)) delete b.props.affiche;
  await construireSiteCreateur(site, path.join(tmp, id), { origine: "https://affiches.exemple.test", base: "/" });
  sites.set(id, await demarrerServeurStatique(path.join(tmp, id), "/"));
}
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const defauts = [];
try {
  fs.mkdirSync(SORTIE, { recursive: true });
  const labo = await browser.newPage();
  const file = AFFICHES.filter((a) => !noms.length || noms.includes(a.nom));
  const ouvrier = async () => {
    for (let a = file.shift(); a; a = file.shift()) {
      const [width, height, deviceScaleFactor] = a.ecran;
      const contexte = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion: a.clic ? "reduce" : "no-preference" });
      const page = await contexte.newPage();
      await page.addInitScript(guetter, [a.toile, a.image]);
      await page.goto(new URL(a.page, (sites.get(a.site) ?? srv).url).href);
      await page.locator(a.toile).first().scrollIntoViewIfNeeded();
      const lire = () => page.waitForFunction(() => window.__affiche, null, { timeout: 20000, polling: 50 }).then((v) => v.jsonValue());
      let png = await lire();
      if (a.clic || a.attente) {
        if (a.clic) await page.click(a.clic);
        await page.waitForTimeout(a.attente ?? 500);
        await page.evaluate(() => (window.__affiche = ""));
        png = await lire();
      }
      const fichier = `${SORTIE}/${a.nom}.webp`;
      const ancienne = verifier && fs.existsSync(fichier) ? `data:image/webp;base64,${fs.readFileSync(fichier, "base64")}` : null;
      const mesurer = () => labo.evaluate(preparer, { png, rogne: a.rogne, qualite: a.qualite, ancienne });
      let r = await mesurer();
      // Une scène au hasard (la foudre) n'est jamais deux fois la même. On garde la photo de clarté médiane, jamais un flash ;
      // à la vérification, une photo qui ressemble suffit.
      const photos = [r];
      while (photos.length <= (a.reprises ?? 0) && !(r.ecart !== null && r.ecart <= a.tolerance)) {
        await page.waitForTimeout(250);
        await page.evaluate(() => (window.__affiche = ""));
        png = await lire();
        photos.push((r = await mesurer()));
      }
      if (!verifier) r = photos.sort((x, y) => x.clarte - y.clarte)[photos.length >> 1];
      await contexte.close();
      if (!verifier) fs.writeFileSync(fichier, Buffer.from(r.webp, "base64"));
      else if (r.ecart === null || r.ecart > (a.tolerance ?? TOLERANCE)) defauts.push(`${a.nom} : ${r.ecart === null ? "affiche absente" : `écart ${r.ecart.toFixed(1)}`}`);
      console.log(`${a.nom.padEnd(18)} ${r.l} × ${r.h}  ${Math.round((r.webp.length * 0.75) / 1024)} ko${r.ecart === null ? "" : `  écart ${r.ecart.toFixed(1)}`}`);
    }
  };
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
} finally {
  await browser.close();
  await Promise.all([srv, ...sites.values()].map((s) => s.fermer()));
  fs.rmSync(tmp, { recursive: true, force: true });
}
if (defauts.length) {
  console.error(`Affiches à refaire (npm run affiches) :\n  ${defauts.join("\n  ")}`);
  process.exit(1);
}
process.exit(0);
