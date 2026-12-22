#!/usr/bin/env node
/**
 * Presse — la sélection publique des six sites, écrite puis parcourue dans Chrome.
 *
 *   npm run essai:selection [-- --captures <dossier>]
 *
 * L'accueil et une deuxième page de chaque site, avec WebGPU, sans WebGPU, sans JavaScript et à 360 px. Partout : aucune
 * réponse en erreur, la feuille de style appliquée, un titre lisible, les photos vues décodées, rien qui déborde. Avec
 * WebGPU, le moteur des sites du Créateur doit s'allumer ; sans lui, rester éteint. Enfin, la grande photo d'une page de
 * chaque site du Créateur, vue avec et sans WebGPU : l'effet ne doit pas la brûler (le halo des pages sombres l'a fait).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { ecrireSelectionPublique } from "../src/createur/selection-disque.ts";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const i = process.argv.indexOf("--captures");
const captures = i < 0 ? null : path.resolve(process.argv[i + 1]);
if (captures) fs.mkdirSync(captures, { recursive: true });

const CAS = {
  gpu: {},
  "sans-gpu": {},
  "sans-js": { javaScriptEnabled: false },
  "360px": { viewport: { width: 360, height: 740 } },
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-selection-"));
let srv;
let browser;
try {
  const rapport = await ecrireSelectionPublique(path.join(tmp, "s"), { origine: "https://selection.exemple.test", base: "/demo/" });
  assert.deepEqual(rapport.exclusions, [], "les six sites tiennent sous le plafond");
  assert.equal(rapport.sites.length, 6);
  srv = await demarrerServeurStatique(rapport.dossier, "/demo/");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });

  const echecs = [];
  let vues = 0;
  async function visiter(nomCas, chemin, createur) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...CAS[nomCas] });
    if (nomCas === "sans-gpu") await ctx.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true }));
    const page = await ctx.newPage();
    const dire = (m) => echecs.push(`${chemin || "sommaire"} (${nomCas}) : ${m}`);
    page.on("pageerror", (e) => dire(`erreur ${e.message}`));
    page.on("response", (r) => r.status() >= 400 && dire(`${r.status()} ${r.url().replace(srv.url, "")}`));
    try {
      await page.goto(srv.url + chemin, { waitUntil: "load" });
      if (createur && (nomCas === "gpu" || nomCas === "360px")) await page.waitForSelector("html.gl-on", { state: "attached", timeout: 12000 }).catch(() => dire("le moteur WebGPU ne s'allume pas"));
      const e = await page.evaluate(async () => {
        const h1 = document.querySelector("h1");
        const vues = [...document.images].filter((x) => x.checkVisibility() && x.getBoundingClientRect().top < innerHeight);
        await Promise.all(vues.map((x) => x.decode().catch(() => {})));
        return {
          titre: h1?.textContent.trim() ?? "",
          taille: h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0,
          police: h1 ? getComputedStyle(h1).fontFamily : "",
          photos: vues.filter((x) => !x.naturalWidth).map((x) => x.currentSrc || x.src),
          deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          moteur: document.documentElement.classList.contains("gl-on"),
        };
      });
      if (!e.titre || e.taille < 20) dire(`titre illisible (« ${e.titre} », ${e.taille} px)`);
      if (/^("?Times|$)/.test(e.police)) dire("aucune feuille de style");
      if (e.photos.length) dire(`photos absentes : ${e.photos.join(", ")}`);
      if (e.deborde > 1) dire(`déborde de ${e.deborde} px`);
      if (e.moteur && nomCas === "sans-gpu") dire("moteur allumé sans WebGPU");
      if (captures) await page.screenshot({ path: path.join(captures, `${(chemin || "sommaire").replace(/[^\w-]+/g, "_")}.${nomCas}.png`) });
      vues++;
    } catch (err) {
      dire(err.message.split("\n")[0]);
    } finally {
      await ctx.close();
    }
  }

  /** Part de l'écran presque blanche, une fois la première grande photo entrée. */
  async function partBlanche(chemin, gpu) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
    if (!gpu) await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true }));
    await page.goto(srv.url + chemin, { waitUntil: "load" });
    if (gpu) await page.waitForSelector("html.gl-on", { state: "attached", timeout: 12000 });
    const trouvee = await page.evaluate(() => {
      const photo = [...document.querySelectorAll("main img")].find((x) => x.getBoundingClientRect().width > 500);
      photo?.scrollIntoView({ block: "center", behavior: "instant" });
      return !!photo;
    });
    await page.waitForTimeout(gpu ? 3000 : 800);
    const { data } = PNG.sync.read(await page.screenshot({ scale: "css" }));
    await page.close();
    let blancs = 0;
    for (let k = 0; k < data.length; k += 4) if (Math.min(data[k], data[k + 1], data[k + 2]) > 238) blancs++;
    return trouvee ? blancs / (data.length / 4) : null;
  }
  async function comparerPhoto(chemin) {
    const [avec, sans] = await Promise.all([partBlanche(chemin, true), partBlanche(chemin, false)]);
    if (avec === null) return;
    photos.push(`${chemin.split("/")[0]} ${(avec * 100).toFixed(0)} %/${(sans * 100).toFixed(0)} %`);
    if (avec > sans + 0.12) echecs.push(`${chemin} : photo brûlée par WebGPU (${(avec * 100).toFixed(0)} % de blanc, ${(sans * 100).toFixed(0)} % sans)`);
  }

  const photos = [];
  const file = Object.keys(CAS).flatMap((cas) => [[cas, "", false], ...rapport.sites.flatMap((s) => s.pages.slice(0, 2).map((p) => [cas, `${s.id}/${p}`, s.id !== "maison"]))]);
  await Promise.all(Array.from({ length: 5 }, async () => { while (file.length) await visiter(...file.shift()); }));
  await Promise.all(rapport.sites.filter((s) => s.id !== "maison").map((s) => comparerPhoto(`${s.id}/${s.pages[1]}`)));
  assert.deepEqual(echecs, []);
  console.log(`OK sélection : ${vues} pages vues (${Object.keys(CAS).join(", ")}) ; ${rapport.fichiers} fichiers sur ${rapport.plafondFichiers}, ${(rapport.octets / 1048576).toFixed(1)} Mo ; blanc avec/sans GPU : ${photos.join(", ")}.`);
} finally {
  await browser?.close().catch(() => {});
  await srv?.fermer().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
