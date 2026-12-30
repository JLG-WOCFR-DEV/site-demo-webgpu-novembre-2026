#!/usr/bin/env node
/**
 * Presse — aucune page de dist/ ne saute pendant qu'elle s'ouvre, dans Chrome avec WebGPU, sur ordinateur et téléphone.
 *
 *   npm run build && npm run essai:sauts [-- goo.html,presse.html] [--tout]
 *
 * Les polices arrivent 600 ms après le reste, comme sur un réseau moyen. Le saut est la mesure du navigateur
 * (layout-shift, le « CLS » des Core Web Vitals) : au-delà de 0,1, la page est refusée, avec ce qui a bougé. D'habitude :
 * un bloc que le script remplit et dont la place n'est pas réservée, ou une police sans repli à sa taille
 * (src/presse/police-repli.ts). `--tout` affiche chaque page.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import fs from "node:fs";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const SEUIL = 0.1;
const A_LA_FOIS = 8;
const POLICE_MS = 600;
const POSE_MS = 2500;

const choix = process.argv[2]?.endsWith(".html") ? process.argv[2].split(",") : null;
const pages = fs.readdirSync("dist").filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
const srv = await demarrerServeurStatique("dist", "/");
const base = srv.url.replace(/\/$/, "");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const vues = [];

/** Posée avant tout script : garde chaque saut et ce qui a bougé. */
function sonde() {
  window.__sauts = [];
  const nomDe = (n) => {
    const e = n?.nodeType === 3 ? n.parentElement : n;
    return e ? e.nodeName.toLowerCase() + (e.id ? `#${e.id}` : [...(e.classList ?? [])].slice(0, 2).map((c) => `.${c}`).join("")) : "?";
  };
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (e.hadRecentInput) continue;
      const quoi = e.sources.slice(0, 3).map((s) => `${nomDe(s.node)} y ${Math.round(s.previousRect.y)} → ${Math.round(s.currentRect.y)}`);
      window.__sauts.push({ ms: Math.round(e.startTime), valeur: e.value, quoi });
    }
  }).observe({ type: "layout-shift", buffered: true });
}

async function mesurer(nom, largeur) {
  const mobile = largeur < 500;
  const ctx = await browser.newContext({ viewport: { width: largeur, height: 800 }, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  await page.route(/\.woff2?(\?|$)/, async (r) => {
    await new Promise((fin) => setTimeout(fin, POLICE_MS));
    await r.continue().catch(() => {});
  });
  await page.addInitScript(sonde);
  await page.goto(`${base}/${nom}`, { waitUntil: "load" });
  await page.waitForTimeout(POSE_MS);
  const sauts = await page.evaluate(() => window.__sauts);
  vues.push({ nom, largeur, total: sauts.reduce((s, e) => s + e.valeur, 0), pire: sauts.sort((a, b) => b.valeur - a.valeur)[0] });
  await ctx.close();
}

const file = pages.flatMap((p) => [[p, 1280], [p, 390]]);
await Promise.all(
  Array.from({ length: A_LA_FOIS }, async () => {
    for (let v = file.shift(); v; v = file.shift()) await mesurer(...v);
  }),
);
await browser.close();
await srv.fermer();

vues.sort((a, b) => b.total - a.total);
const ligne = (v) => `${v.total.toFixed(3)} ${v.nom} à ${v.largeur} px${v.pire ? ` : ${v.pire.valeur.toFixed(3)} à ${v.pire.ms} ms, ${v.pire.quoi.join(" ; ")}` : ""}`;
const refusees = vues.filter((v) => v.total > SEUIL);
if (process.argv.includes("--tout")) console.log(vues.map(ligne).join("\n"));
if (refusees.length) {
  console.error(`${refusees.length} vue(s) sautent à l'ouverture (plus de ${SEUIL}) :\n${refusees.map(ligne).join("\n")}`);
  process.exit(1);
}
console.log(`OK sauts : ${vues.length} vues de ${pages.length} pages, la pire à ${vues[0].total.toFixed(3)} (${vues[0].nom}, ${vues[0].largeur} px).`);
