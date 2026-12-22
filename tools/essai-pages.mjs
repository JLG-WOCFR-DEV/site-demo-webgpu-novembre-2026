#!/usr/bin/env node
/**
 * Presse — toutes les pages de dist/, ouvertes dans Chrome avec WebGPU, à 1280 et à 360 px.
 *
 *   npm run build && npm run essai:pages [-- goo.html,tissu.html]
 *
 * Refuse : une erreur de script, une ressource absente (hors `ABSENTS`), un débordement horizontal, un titre ou un texte
 * recouvert par les boutons flottants (« Pages », « Studio », recherche, débogage), une API HTML-in-Canvas présente mais
 * qui échoue.
 */
import fs from "node:fs";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

/** Visuels de la conférence, absents du dépôt : la page cherche chaque extension, puis se lit sans eux. */
const ABSENTS = /\/conference\/[\w-]+\.(webp|jpg|png|mp4)$/;
/** L'affiche plein écran passe exprès sous les boutons. */
const RECOUVREMENT_VOULU = new Set(["rouleau.html"]);

const choix = process.argv[2]?.split(",");
const pages = fs.readdirSync("dist").filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
const srv = await demarrerServeurStatique("dist", "/");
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

let boutonsVus = 0;
async function visiter(fichier, largeur) {
  const page = await browser.newPage({ viewport: { width: largeur, height: 740 } });
  const dire = (m) => constats.push(`${fichier} @${largeur} : ${m}`);
  page.on("pageerror", (e) => dire(`erreur ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && !ABSENTS.test(r.url()) && dire(`${r.status()} ${r.url().replace(srv.url, "")}`));
  page.on("console", (m) => {
    if (/HTML-in-Canvas indisponible|html-in-canvas\]/.test(m.text())) dire(m.text().slice(0, 160));
    else if (m.type() === "error" && !/Failed to load resource/.test(m.text())) dire(`console ${m.text().slice(0, 160)}`);
  });
  try {
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(relever);
    boutonsVus += r.boutons;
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
