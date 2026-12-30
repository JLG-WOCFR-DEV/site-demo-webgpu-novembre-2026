#!/usr/bin/env node
/**
 * Presse — toutes les pages de dist/, ouvertes dans Chrome avec WebGPU, à 1280 et à 360 px.
 *
 *   npm run build && npm run essai:pages [-- goo.html,tissu.html] [--dossier dist]
 *
 * Refuse : une erreur de script, une ressource absente, un débordement horizontal, un titre ou un texte recouvert par les
 * boutons flottants (« Pages », « Studio », recherche, débogage), une API HTML-in-Canvas présente mais qui échoue, et quatre
 * façons de figer la page : une photo du site décodée sur le fil principal (`createImageBitmap(img)`, voir
 * src/gpu/decoder.ts), plus de deux shaders compilés d'affilée sans `Async`, un gros programme WebGL lié sans avoir été
 * préparé (src/gpu/prechauffe-webgl.ts), et une vidéo relue sur le fil principal (src/gpu/lire-image.ts). Refuse aussi une
 * photo téléchargée dans son fichier d'origine alors que `npm run images` en a préparé des versions légères.
 */
import "./carte.mjs"; // prend son tour : gpu essai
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
/** Les photos qui ont des versions légères : « plates/x.jpg », « conference/x.jpg ». */
const allegees = new Set(Object.keys(JSON.parse(fs.readFileSync(`${dossier}/img/manifest.json`, "utf8"))));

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
  const vu = (window.__fige = { photos: [], shaders: [], programmes: [], videos: 0 });
  const decoder = window.createImageBitmap;
  window.createImageBitmap = function (source, ...reste) {
    if (source instanceof HTMLImageElement && new URL(source.currentSrc || source.src, location.href).origin === location.origin && !/\.svg|^blob:|^data:/.test(source.currentSrc)) vu.photos.push(source.currentSrc.split("/").pop());
    return decoder.call(this, source, ...reste);
  };
  // Les sources confiées à un Worker : le même programme, lié ensuite par la page, est déjà prêt.
  const prets = new Set();
  const poster = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, ...reste) {
    if (m?.fragments) prets.add(m.fragments);
    return poster.call(this, m, ...reste);
  };
  const GL = WebGL2RenderingContext.prototype;
  const lier = GL.linkProgram;
  GL.linkProgram = function (p) {
    const source = this.getShaderSource(this.getAttachedShaders(p).find((x) => this.getShaderParameter(x, this.SHADER_TYPE) === this.FRAGMENT_SHADER)) ?? "";
    if (source.length > 4000 && !prets.has(source)) vu.programmes.push(source.length);
    return lier.call(this, p);
  };
  const lire = CanvasRenderingContext2D.prototype.getImageData;
  const dessiner = CanvasRenderingContext2D.prototype.drawImage;
  const avecVideo = new WeakSet();
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...reste) {
    if (source instanceof HTMLVideoElement) avecVideo.add(this);
    return dessiner.call(this, source, ...reste);
  };
  CanvasRenderingContext2D.prototype.getImageData = function (...a) {
    if (avecVideo.has(this)) vu.videos++;
    return lire.apply(this, a);
  };
  if (!window.GPUDevice) return;
  for (const nom of ["createRenderPipeline", "createComputePipeline"]) {
    const creer = GPUDevice.prototype[nom];
    GPUDevice.prototype[nom] = function (desc) {
      vu.shaders.push(`${desc.label || (desc.fragment ?? desc.compute)?.module.label || new Error().stack.split("\n")[2]?.split("/").pop()} à ${Math.round(performance.now())} ms`);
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
  const lourdes = new Set();
  page.on("request", (q) => {
    const chemin = decodeURI(new URL(q.url()).pathname).slice(1);
    if (allegees.has(chemin)) lourdes.add(chemin);
  });
  await page.addInitScript(sonde);
  try {
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(relever);
    boutonsVus += r.boutons;
    const fige = await page.evaluate(() => window.__fige);
    if (fige.photos.length) dire(`${fige.photos.length} photo(s) décodée(s) sur le fil principal : ${[...new Set(fige.photos)].slice(0, 3).join(", ")}`);
    if (fige.shaders.length > 2) dire(`${fige.shaders.length} shaders compilés sans Async : ${fige.shaders.join(", ")}`);
    if (fige.programmes.length) dire(`${fige.programmes.length} programme(s) WebGL lié(s) sans préparation : ${fige.programmes.join(", ")} caractères`);
    if (fige.videos) dire(`vidéo relue ${fige.videos} fois sur le fil principal`);
    if (lourdes.size) dire(`photo(s) d'origine téléchargée(s) au lieu de leur version légère : ${[...lourdes].join(", ")}`);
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
