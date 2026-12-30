#!/usr/bin/env node
/**
 * Presse — ce que reçoit un visiteur des sites du Créateur : chaque modèle de départ, exporté par le vrai export, puis lu.
 *
 *   npm run build && npm run essai:modeles
 *
 * Trois familles de sites : les modèles tels quels ; un site qui aligne tous les blocs ; un site par palette, qui met
 * chaque matière et chaque fond animé sous du texte. Chacun est exporté (l'archive du bouton « Exporter »), déballé et
 * servi seul. Partout : aucun fichier manquant, aucune erreur, le moteur allumé, rien qui déborde à 320, 360, 768 et
 * 1280 px, avec WebGPU, sans WebGPU et sans JavaScript. Puis `essai-contrastes.mjs` relève le contraste de chaque texte sur les pixels réels.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { BLOCK_LIST, DEFAULT_PAGE, makeBlock, normalize, PALETTES } from "../src/createur/model.ts";
import { TEMPLATES } from "../src/createur/templates.ts";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const LARGEURS = [320, 360, 768, 1280];
/** Ces récits prennent chacun plusieurs écrans et ont leur propre essai (essai-scenes.mjs). */
const RECITS = new Set(["plan", "teintes", "descente", "fonds"]);

const nu = (title, page, blocks) => {
  const s = normalize({});
  s.name = title;
  s.page = { ...DEFAULT_PAGE, title, ...page };
  s.pages[0].blocks = blocks;
  return s;
};
const choix = (type, cle) => BLOCK_LIST.find((b) => b.type === type).fields.find((f) => f.key === cle).choices.map(([v]) => v).filter(Boolean);
const matieres = BLOCK_LIST.find((b) => b.type === "cartes").items.fields.find((f) => f.key === "material").choices.map(([v]) => v);
const tableau = (palette) =>
  nu(`Matières, ${palette}`, { palette }, [
    ...choix("hero", "stage").map((stage) => makeBlock("hero", { stage, height: "auto", size: "l" })),
    makeBlock("cartes", {}, matieres.map((material, i) => ({ kicker: `0${i + 1} · Surtitre`, title: "Titre de carte", text: "Un texte court, sur deux lignes à peu près, qui explique la carte.", material, src: "" }))),
    ...choix("texte", "fond").flatMap((fond) => [makeBlock("texte", { fond }), makeBlock("chiffres", { fond }), makeBlock("citation", { fond })]),
    makeBlock("appel", { stage: "toile" }),
  ]);
const sites = new Map([
  ...TEMPLATES.map((t) => [t.id, t.make()]),
  ["tous-les-blocs", nu("Tous les blocs", {}, BLOCK_LIST.filter((b) => !RECITS.has(b.type)).map((b) => makeBlock(b.type)))],
  ...Object.entries(PALETTES).filter(([, p]) => p.paper).map(([id]) => [`matieres-${id}`, tableau(id)]),
]);

/** L'archive du Créateur est « stockée », sans compression (src/createur/zip.ts) : les fichiers s'y lisent bout à bout. */
function deballer(zip, dossier) {
  const noms = [];
  for (let o = 0; zip.readUInt32LE(o) === 0x04034b50; ) {
    const taille = zip.readUInt32LE(o + 18);
    const debut = o + 30 + zip.readUInt16LE(o + 26) + zip.readUInt16LE(o + 28);
    const nom = zip.toString("utf8", o + 30, o + 30 + zip.readUInt16LE(o + 26));
    const cible = path.join(dossier, nom);
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.writeFileSync(cible, zip.subarray(debut, debut + taille));
    noms.push(nom);
    o = debut + taille;
  }
  return noms;
}

const echecs = [];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-modeles-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
/** `travail` sur chaque élément, `n` à la fois. */
const parLots = async (elements, n, travail) => {
  const file = [...elements];
  await Promise.all(Array.from({ length: n }, async () => { while (file.length) await travail(file.shift()); }));
};
const outil = await demarrerServeurStatique("dist", "/");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
let srv;
let vues = 0;
try {
  await parLots(sites, 4, async ([id, site]) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    try {
      await page.goto(`${outil.url}createur.html`);
      await page.waitForFunction(() => window.__createur);
      const zip = await page.evaluate((s) => (window.__createur.change((x) => Object.assign(x, s)), window.__createur.zip()), site);
      const noms = deballer(Buffer.from(zip, "base64"), path.join(tmp, id));
      if (!noms.includes("index.html")) echecs.push(`${id} : l'archive n'a pas d'index.html`);
      if (noms.includes("MANQUANTS.txt")) echecs.push(`${id} : ${fs.readFileSync(path.join(tmp, id, "MANQUANTS.txt"), "utf8").trim().replaceAll("\n", " ")}`);
    } catch (e) {
      echecs.push(`${id} : export impossible, ${e.message.split("\n")[0]}`);
    } finally {
      await page.context().close();
    }
  });

  srv = await demarrerServeurStatique(tmp, "/");
  const pages = [...sites.keys()].flatMap((id) => (fs.existsSync(path.join(tmp, id)) ? fs.readdirSync(path.join(tmp, id)).filter((f) => f.endsWith(".html")).map((f) => `${id}/${f}`) : []));
  await parLots(pages.flatMap((p) => [[p, ""], [p, "sans WebGPU"], [p, "sans JavaScript"]]), 8, async ([adresse, sans]) => {
    const ctx = await browser.newContext({ viewport: { width: LARGEURS[0], height: 760 }, javaScriptEnabled: sans !== "sans JavaScript" });
    if (sans === "sans WebGPU") await ctx.addInitScript(() => delete Navigator.prototype.gpu);
    const page = await ctx.newPage();
    const dire = (m) => echecs.push(`${adresse}${sans && ` (${sans})`} : ${m}`);
    page.on("pageerror", (e) => dire(`erreur ${e.message.split("\n")[0]}`));
    page.on("response", (r) => r.status() >= 400 && dire(`${r.status()} ${r.url().replace(srv.url, "")}`));
    try {
      await page.goto(srv.url + adresse, { waitUntil: "load" });
      if (!sans) await page.waitForSelector("html.gl-on", { state: "attached", timeout: 20000 }).catch(() => dire("le moteur WebGPU ne s'allume pas"));
      for (const width of LARGEURS) {
        await page.setViewportSize({ width, height: 760 });
        await page.waitForTimeout(250);
        const large = await page.evaluate(() => {
          const e = document.documentElement;
          if (e.scrollWidth <= e.clientWidth) return null;
          // Ce qui dépasse sans qu'aucun parent ne le rogne.
          const libre = (x) => { for (let p = x.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return false; return true; };
          const qui = [...document.querySelectorAll("body *")].filter((x) => x.getBoundingClientRect().right > e.clientWidth + 1 && libre(x)).slice(0, 3);
          return `${e.scrollWidth} px (${qui.map((x) => x.tagName.toLowerCase() + (x.classList[0] ? `.${x.classList[0]}` : "")).join(", ")})`;
        });
        if (large) dire(`déborde à ${width} px : ${large}`);
        vues++;
      }
    } catch (e) {
      dire(e.message.split("\n")[0]);
    } finally {
      await ctx.close();
    }
  });
} finally {
  await browser.close();
  await outil.fermer();
  await srv?.fermer();
}

// Les contrastes, par l'essai qui les mesure déjà pour dist/ et pour les sites publics.
const code = await new Promise((fin) =>
  spawn(process.execPath, ["--experimental-strip-types", "--no-warnings=ExperimentalWarning", "tools/essai-contrastes.mjs", "--dossier", tmp, "--recursif", "--defile"], { stdio: "inherit" }).on("close", (c) => fin(c ?? 1)),
);
if (echecs.length) console.error([...new Set(echecs)].join("\n"));
if (code || echecs.length) process.exit(echecs.length ? 1 : code);
console.log(`OK modèles : ${sites.size} sites exportés, ${vues} vues sans débordement ni erreur.`);
