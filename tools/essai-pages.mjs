#!/usr/bin/env node
/**
 * Presse — toutes les pages de dist/, ouvertes dans Chrome avec WebGPU, à 1280 et à 360 px.
 *
 *   npm run build && npm run essai:pages [-- goo.html,tissu.html] [--dossier dist]
 *
 * Refuse : une erreur de script, une ressource absente, un débordement horizontal, un titre ou un texte recouvert par les
 * boutons flottants (« Pages », « Studio », recherche, débogage), une API HTML-in-Canvas présente mais qui échoue, et deux
 * façons de figer la page : une photo du site décodée sur le fil principal (`createImageBitmap(img)`, voir
 * src/gpu/decoder.ts), et plus de deux shaders compilés d'affilée sans `Async`.
 */
import fs from "node:fs";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

/** L'affiche plein écran passe exprès sous les boutons. */
const RECOUVREMENT_VOULU = new Set(["rouleau.html"]);

const d = process.argv.indexOf("--dossier");
const dossier = d < 0 ? "dist" : process.argv[d + 1];
const choix = process.argv.slice(2, d < 0 ? undefined : d)[0]?.split(",");
const pages = fs.readdirSync(dossier).filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
const srv = await demarrerServeurStatique(dossier, "/");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const constats = [];

/** Dans la page : débordement, et textes sous un bouton flottant. */
function relever() {
  const fixe = (e) => {
    for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === "fixed") return true;
    return false;
  };
  const boutons = [...document.querySelectorAll(".pages-pill, .presse-studio-flottant, .dbg-pill, body > a, body > button, body > div > button")]
    .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && fixe(e))
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width && r.top < 80 && r.left < 330);
  const recouverts = new Set();
  const textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const plage = document.createRange();
  while (textes.nextNode()) {
    const n = textes.currentNode;
    const parent = n.parentElement;
    if (!n.data.trim() || parent.closest("script, style") || !parent.checkVisibility({ visibilityProperty: true }) || fixe(parent)) continue;
    // Texte réservé aux lecteurs d'écran : une boîte d'un pixel, rogné.
    if (parent.clientWidth <= 1 && parent.clientHeight <= 1 && getComputedStyle(parent).overflow !== "visible") continue;
    plage.selectNodeContents(n);
    for (const r of plage.getClientRects())
      for (const b of boutons)
        if (r.width > 3 && r.height > 3 && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 3 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 3) recouverts.add(n.data.trim().slice(0, 40));
  }
  return { boutons: boutons.length, deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth, recouverts: [...recouverts] };
}

/** Posée avant tout script : ce qui se fait sur le fil principal et le fige. */
function sonde() {
  const vu = (window.__fige = { photos: [], shaders: 0 });
  const decoder = window.createImageBitmap;
  window.createImageBitmap = function (source, ...reste) {
    if (source instanceof HTMLImageElement && new URL(source.currentSrc || source.src, location.href).origin === location.origin && !/\.svg|^blob:|^data:/.test(source.currentSrc)) vu.photos.push(source.currentSrc.split("/").pop());
    return decoder.call(this, source, ...reste);
  };
  if (!window.GPUDevice) return;
  for (const nom of ["createRenderPipeline", "createComputePipeline"]) {
    const creer = GPUDevice.prototype[nom];
    GPUDevice.prototype[nom] = function (desc) {
      vu.shaders++;
      return creer.call(this, desc);
    };
  }
}

let boutonsVus = 0;
async function visiter(fichier, largeur) {
  const page = await browser.newPage({ viewport: { width: largeur, height: 740 } });
  const dire = (m) => constats.push(`${fichier} @${largeur} : ${m}`);
  page.on("pageerror", (e) => dire(`erreur ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && dire(`${r.status()} ${r.url().replace(srv.url, "")}`));
  page.on("console", (m) => {
    if (/HTML-in-Canvas indisponible|html-in-canvas\]/.test(m.text())) dire(m.text().slice(0, 160));
    else if (m.type() === "error" && !/Failed to load resource/.test(m.text())) dire(`console ${m.text().slice(0, 160)}`);
  });
  await page.addInitScript(sonde);
  try {
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(relever);
    boutonsVus += r.boutons;
    const fige = await page.evaluate(() => window.__fige);
    if (fige.photos.length) dire(`${fige.photos.length} photo(s) décodée(s) sur le fil principal : ${[...new Set(fige.photos)].slice(0, 3).join(", ")}`);
    if (fige.shaders > 2) dire(`${fige.shaders} shaders compilés sans Async`);
    if (r.deborde > 1) dire(`déborde de ${r.deborde} px`);
    if (r.recouverts.length && !RECOUVREMENT_VOULU.has(fichier)) dire(`sous les boutons flottants : ${r.recouverts.join(" ; ")}`);
  } catch (e) {
    dire(e.message.split("\n")[0]);
  } finally {
    await page.close();
  }
}

try {
  const file = pages.flatMap((f) => [[f, 1280], [f, 360]]);
  await Promise.all(Array.from({ length: 6 }, async () => { while (file.length) await visiter(...file.shift()); }));
  if (!choix && boutonsVus < pages.length) constats.push(`boutons flottants introuvables (${boutonsVus}) : le relevé ne regarde plus rien`);
} finally {
  await browser.close();
  await srv.fermer();
}
if (constats.length) {
  console.error(constats.sort().join("\n"));
  process.exit(1);
}
console.log(`OK pages : ${pages.length} pages, à 1280 et 360 px.`);
