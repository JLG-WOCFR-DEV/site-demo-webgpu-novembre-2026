#!/usr/bin/env node
/**
 * Presse — le poids et le démarrage des sites du Créateur, dans Chrome avec WebGPU.
 *
 *   npm run build && npm run essai:demarrage [-- --visites 10]
 *
 * L'accueil de chaque site ne dépasse pas son plafond et ne reçoit que les planches de ses titres. Ce qui se charge à la
 * demande arrive bien quand on le demande : la planche d'une graisse nouvelle, le couloir, le fabricant de vidéos. Le ZIP du
 * Créateur, déballé, s'ouvre au complet.
 * `--visites n` ajoute le délai médian avant le moteur, sur n visites sans cache à 10 Mbit/s.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, inflateRawSync } from "node:zlib";
import { chromium } from "playwright";
import { ecrireSelectionPublique } from "../src/createur/selection-disque.ts";
import { DEFAULT_PAGE, makeBlock, makePage } from "../src/createur/model.ts";
import { TEMPLATES } from "../src/createur/templates.ts";
import { construireSiteCreateur, demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

/** Ko reçus sur le fil par l'accueil à 1280 px (gzip, en-têtes non comptés). Orbital porte un modèle 3D de 363 ko. */
const PLAFONDS = { abysses: 580, forma: 640, chromatic: 550, memoire: 680, orbital: 930 };
const i = process.argv.indexOf("--visites");
const visites = i < 0 ? 0 : Number(process.argv[i + 1]);

/** Écrit les fichiers d'une archive ZIP, lue par son répertoire central ; refuse un contenu abîmé ou un chemin qui sort. */
function deballer(zip, dossier) {
  const fin = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  for (let n = zip.readUInt16LE(fin + 10), p = zip.readUInt32LE(fin + 16); n > 0; n--) {
    const [longNom, longExtra, longNote] = [28, 30, 32].map((d) => zip.readUInt16LE(p + d));
    const nom = zip.toString("utf8", p + 46, p + 46 + longNom);
    const local = zip.readUInt32LE(p + 42);
    const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const brut = zip.subarray(debut, debut + zip.readUInt32LE(p + 20));
    const octets = zip.readUInt16LE(p + 10) === 8 ? inflateRawSync(brut) : brut;
    assert.equal(crc32(octets), zip.readUInt32LE(p + 16), `archive ZIP : ${nom} abîmé`);
    const cible = path.join(dossier, nom);
    assert.ok(cible.startsWith(dossier + path.sep), `archive ZIP : ${nom} sort du dossier`);
    fs.mkdirSync(path.dirname(cible), { recursive: true });
    fs.writeFileSync(cible, octets);
    p += 46 + longNom + longExtra + longNote;
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-demarrage-"));
const serveurs = [];
const servir = async (dossier) => (serveurs.push(await demarrerServeurStatique(dossier, "/")), serveurs.at(-1).url);
let browser;
try {
  const expo = TEMPLATES.find((t) => t.id === "exposition").make();
  const [selection] = await Promise.all([
    ecrireSelectionPublique(path.join(tmp, "s"), { origine: "https://selection.exemple.test", base: "/" }),
    construireSiteCreateur(expo, path.join(tmp, "expo"), { origine: "https://expo.exemple.test", base: "/" }),
  ]);
  const [urlSel, urlExpo, urlDist] = await Promise.all([selection.dossier, path.join(tmp, "expo"), "dist"].map(servir));
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
  const echecs = [];

  async function ouvrir(url, nom) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const recus = new Map();
    page.on("pageerror", (e) => echecs.push(`${nom} : ${e.message}`));
    page.on("console", (m) => /\[(pli|presse)\]|GPUValidation/.test(m.text()) && ["warning", "error"].includes(m.type()) && echecs.push(`${nom} : ${m.text()}`));
    page.on("response", async (r) => {
      if (r.status() >= 400) echecs.push(`${nom} : ${r.status()} ${r.url()}`);
      const chemin = new URL(r.url()).pathname;
      const clBrut = r.headers()["content-length"];
      const cl = clBrut ? Number(clBrut) : NaN;
      const octets = Number.isFinite(cl) ? cl : (await r.body().catch(() => "")).length;
      recus.set(chemin, octets);
      if (/\.(?:html|css|js|json)$/.test(chemin) && octets >= 512 && r.headers()["content-encoding"] !== "gzip") {
        echecs.push(`${nom} : ${chemin} reçu sans compression gzip`);
      }
    });
    await page.goto(url, { waitUntil: "load" });
    await page.waitForSelector("html.gl-on", { state: "attached", timeout: 20000 }).catch(() => echecs.push(`${nom} : le moteur ne s'allume pas`));
    const planches = () => [...recus.keys()].filter((f) => /\/msdf\/[\w-]+\.webp$/.test(f)).map((f) => path.basename(f, ".webp"));
    return { page, recus, planches };
  }
  const jusqua = async (quoi, vrai) => {
    for (const fin = Date.now() + 20000; Date.now() < fin; await new Promise((r) => setTimeout(r, 100))) if (vrai()) return;
    echecs.push(quoi);
  };

  const poids = [];
  async function peser(id) {
    const { page, recus, planches } = await ouvrir(`${urlSel}${id}/`, id);
    await page.waitForLoadState("networkidle");
    if (id === "orbital") await jusqua("orbital : le modèle 3D n'arrive pas", () => [...recus.keys()].some((f) => f.endsWith(".glb")));
    const ko = Math.round([...recus.values()].reduce((a, b) => a + b, 0) / 1024);
    poids.push(`${id} ${ko}`);
    if (ko > PLAFONDS[id]) echecs.push(`${id} : ${ko} ko reçus, plafond ${PLAFONDS[id]}`);
    // Orbital et Forma titrent en Archivo 900 ; les autres en Bodoni, que l'atlas n'a pas.
    const attendues = id === "orbital" || id === "forma" ? "900-125" : "";
    if (planches().join() !== attendues) echecs.push(`${id} : planches reçues « ${planches()} », attendues « ${attendues} »`);
    if (id === "abysses") {
      // Un titre qui passe en Archivo 800 après le départ doit faire venir sa planche.
      await page.evaluate(() => {
        const h = document.querySelector("h1");
        h.style.cssText += ";font-family:Archivo;font-weight:800;font-style:normal;font-variation-settings:'wdth' 112";
        for (const e of h.querySelectorAll("*")) e.style.cssText += ";font:inherit";
        h.append(" "); // le moteur relit la page quand son contenu change
      });
      await jusqua("abysses : la planche 800-112 n'arrive pas après le changement de graisse", () => planches().includes("800-112"));
    }
    await page.close();
  }
  async function couloir() {
    const { page } = await ouvrir(urlExpo, "couloir");
    const pret = await page.waitForSelector("[data-couloir] .couloir-contenu", { state: "attached", timeout: 20000 }).then(() => true, () => false);
    if (!pret) echecs.push("couloir : le module à la demande ne monte pas la galerie");
    await page.close();
  }
  async function video() {
    const { page } = await ouvrir(`${urlDist}index.html`, "vidéo");
    await page.evaluate(() => {
      document.querySelector("[data-dbg-sec]").innerHTML = '<option value="0.5" selected>0,5 s</option>';
      document.querySelector("[data-dbg-go]").click();
    });
    const v = await page
      .waitForFunction(() => { const s = document.querySelector("[data-dbg-status]").textContent; return /impossible/.test(s) ? { s } : !document.querySelector("[data-dbg-link]").hidden && { s }; }, null, { timeout: 40000 })
      .then((h) => h.jsonValue());
    const lue = await page.evaluate(async () => {
      const el = document.createElement("video");
      el.muted = true;
      el.src = document.querySelector("[data-dbg-link]").href;
      await new Promise((ok, non) => { el.onloadeddata = ok; el.onerror = () => non(new Error("vidéo illisible")); });
      return { duree: el.duration, largeur: el.videoWidth };
    }).catch((e) => ({ erreur: e.message }));
    if (!(lue.largeur > 0 && Math.abs(lue.duree - 0.5) < 0.1)) echecs.push(`vidéo : ${v.s} ${JSON.stringify(lue)}`);
    await page.close();
  }
  /** Le ZIP du Créateur, déballé puis ouvert : le moteur s'allume, rien ne manque, les photos viennent en AVIF. */
  async function archive() {
    const createur = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await createur.goto(`${urlDist}createur.html`, { waitUntil: "load" });
    await createur.waitForFunction(() => window.__createur?.zip, null, { timeout: 20000 });
    const b64 = await createur.evaluate(() => window.__createur.zip());
    await createur.close();
    const dossier = path.join(tmp, "zip");
    deballer(Buffer.from(b64, "base64"), dossier);
    const { page, recus } = await ouvrir(`${await servir(dossier)}index.html`, "archive ZIP");
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
    await page.waitForLoadState("networkidle");
    const absentes = await page.evaluate(() => [...document.images].filter((x) => x.complete && !x.naturalWidth && x.currentSrc).map((x) => x.currentSrc));
    if (absentes.length) echecs.push(`archive ZIP : photos absentes ${absentes}`);
    await jusqua("archive ZIP : aucune photo en AVIF", () => [...recus.keys()].some((f) => f.endsWith(".avif")));
    // L'objet 3D et la matière ont leur image fixe, prise à l'export. Celle de la matière ne se charge que sans WebGPU : on la demande.
    const fixes = await page.evaluate(() =>
      Promise.all([".x-objet", ".x-matiere"].map((s) => {
        const image = Object.assign(new Image(), { src: document.querySelector(`${s} img[class$=-affiche]`)?.src ?? "" });
        return image.decode().then(() => image.naturalWidth, () => 0);
      })),
    );
    if (fixes.some((l) => l < 200)) echecs.push(`archive ZIP : image fixe de l'objet 3D ou de la matière absente (${fixes})`);
    await page.close();
  }
  /** Les quatre récits dans l'aperçu du Créateur : armés, réécrits sur place, réarmés quand leur source change ; puis dans le ZIP. */
  async function recits() {
    const createur = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    createur.on("pageerror", (e) => echecs.push(`récits, Créateur : ${e.message}`));
    const blocs = ["plan", "teintes", "descente", "fonds"].map((t) => makeBlock(t, { anchor: t }));
    const site = { v: 2, name: "Récits", page: { ...DEFAULT_PAGE }, pages: [makePage("Récits", "index", blocs)] };
    await createur.addInitScript((s) => localStorage.setItem("presse-createur:v1", s), JSON.stringify(site));
    await createur.goto(`${urlDist}createur.html`, { waitUntil: "load" });
    let apercu;
    await jusqua("récits : l'aperçu ne s'ouvre pas", () => (apercu = createur.frames().find((f) => f.url().includes("createur-apercu"))));
    if (!apercu) return;
    const voir = (quoi, f, arg) => apercu.waitForFunction(f, arg, { timeout: 20000 }).catch(() => echecs.push(`récits, aperçu : ${quoi}`));
    const armes = () => ["plan.est-plan", "teintes.est-rail", "fonds.est-suivi"].every((c) => { const [n, k] = c.split("."); return document.querySelector(`[data-recit="${n}"]`)?.classList.contains(k); });
    await voir("une scène n'est pas armée", armes);
    // Une donnée change : la section est refaite et réarmée, une seule fois.
    await createur.evaluate(() => {
      const c = window.__createur;
      c.change((s) => {
        const [plan, , , fonds] = s.pages[0].blocks;
        plan.items[0].title = "Le grand salon";
        fonds.items.pop();
      });
    });
    await voir("une donnée changée n'est pas reprise", () => /Le grand salon/.test(document.querySelector('[data-recit="plan"]')?.textContent) && document.querySelectorAll("[data-recit-annee]").length === 5);
    await voir("une scène refaite n'est pas réarmée", armes);
    if ((await apercu.evaluate(() => document.querySelectorAll("[data-recit]").length)) !== 4) echecs.push("récits, aperçu : une section en trop ou en moins");
    const b64 = await createur.evaluate(() => window.__createur.zip());
    await createur.close();
    const dossier = path.join(tmp, "zip-recits");
    deballer(Buffer.from(b64, "base64"), dossier);
    const { page } = await ouvrir(`${await servir(dossier)}index.html`, "récits, archive ZIP");
    await page.waitForFunction(armes, null, { timeout: 20000 }).catch(() => echecs.push("récits, archive ZIP : une scène n'est pas armée"));
    await page.evaluate(() => document.querySelector('[data-recit="descente"]').scrollIntoView({ behavior: "instant" }));
    await page.waitForSelector('[data-recit="descente"].est-gpu canvas', { timeout: 20000 }).catch(() => echecs.push("récits, archive ZIP : l'eau n'est pas dessinée"));
    await page.close();
  }
  await Promise.all([archive(), recits(), ...Object.keys(PLAFONDS).map(peser), couloir(), video()]);

  let delai = "";
  if (visites) {
    const ms = [];
    for (let k = 0; k < visites; k++) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 1.25e6, uploadThroughput: 1.25e6 });
      await page.goto(`${urlSel}abysses/`, { waitUntil: "commit" });
      await page.waitForSelector("html.gl-on", { state: "attached", timeout: 20000 });
      ms.push(await page.evaluate(() => performance.now()));
      await ctx.close();
    }
    ms.sort((a, b) => a - b);
    delai = ` ; moteur d'Abysses allumé en ${Math.round(ms[ms.length >> 1])} ms (médiane de ${visites} visites, 10 Mbit/s)`;
  }
  assert.deepEqual(echecs, []);
  console.log(`OK démarrage : ko reçus à l'accueil ${poids.sort().join(", ")} ; planche tardive, couloir et vidéo à la demande ; archive ZIP complète, récits armés dans l'aperçu et le ZIP${delai}.`);
} finally {
  await browser?.close().catch(() => {});
  await Promise.all(serveurs.map((s) => s.fermer().catch(() => {})));
  fs.rmSync(tmp, { recursive: true, force: true });
}
