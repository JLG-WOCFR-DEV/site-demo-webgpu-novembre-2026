#!/usr/bin/env node
/**
 * Presse — une photo montrée dans plusieurs cadres n'est envoyée qu'une fois à la carte graphique, dans Chrome.
 *
 *   npm run build && npm run essai:photos [-- --dossier dist] [--pages index.html,presse.html]
 *
 * Sur chaque page : aucune photo du moteur envoyée deux fois. Sur la première : un cadre retiré, l'autre garde sa
 * texture ; les deux retirés, elle est détruite ; remis, elle revient. Sur presse.html, le liquide, la grille et la
 * galerie rangent leurs photos dans une seule planche, une couche par photo ; après une perte de la carte graphique,
 * l'ancienne est libérée et une neuve la remplace, au complet. Jamais d'erreur WebGPU.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const opt = (nom, defaut) => { const i = process.argv.indexOf(`--${nom}`); return i < 0 ? defaut : process.argv[i + 1]; };
const PAGES = opt("pages", "index.html,presse.html,conference.html,diapo-demos.html,sampler.html").split(",");

/** Posée avant tout script : retient les photos à mipmaps envoyées (celles du moteur), leur contenu et leur fin. */
function sonde() {
  const photos = (window.__photos = []);
  // Les tableaux de photos des composants : une couche par photo, reconnue à son premier niveau.
  const planches = (window.__planches = []);
  const creer = GPUDevice.prototype.createTexture;
  GPUDevice.prototype.createTexture = function (d) {
    const texture = creer.call(this, d);
    const [l, h, couches] = Array.isArray(d.size) ? d.size : [];
    if (l === 768 && h === 512) planches.push({ texture, couches, octets: Math.round(l * h * 4 * couches * 1.328), detruite: false });
    return texture;
  };
  const petit = document.createElement("canvas");
  petit.width = petit.height = 48;
  const g = petit.getContext("2d", { willReadFrequently: true });
  const envoyer = GPUQueue.prototype.copyExternalImageToTexture;
  GPUQueue.prototype.copyExternalImageToTexture = function (s, d, t) {
    // Une texture entière, à une couche et à chaîne de mipmaps complète : une photo de page.
    const x = d.texture;
    if (x.width === 768 && x.height === 512 && !d.mipLevel) {
      g.clearRect(0, 0, 48, 48);
      g.drawImage(s.source, 0, 0, 768, 512, 0, 0, 48, 48);
      let h = 2166136261;
      for (const v of g.getImageData(0, 0, 48, 48).data) h = Math.imul(h ^ v, 16777619);
      (window.__envois ??= []).push(h >>> 0);
    }
    if (s.source instanceof ImageBitmap && x.depthOrArrayLayers === 1 && x.mipLevelCount > 5 && !d.mipLevel) {
      g.clearRect(0, 0, 48, 48);
      g.drawImage(s.source, 0, 0, 48, 48);
      let h = 2166136261;
      for (const v of g.getImageData(0, 0, 48, 48).data) h = Math.imul(h ^ v, 16777619);
      photos.push({ cle: `${x.width}x${x.height}:${h >>> 0}`, nom: x.label, octets: Math.round(x.width * x.height * 4 * (4 / 3)), texture: x, detruite: false });
    }
    return envoyer.call(this, s, d, t);
  };
  const detruire = GPUTexture.prototype.destroy;
  GPUTexture.prototype.destroy = function () {
    for (const p of [...photos, ...planches]) if (p.texture === this) p.detruite = true;
    return detruire.call(this);
  };
}

const srv = await demarrerServeurStatique(opt("dossier", "dist"), "/");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const echecs = [], chiffres = [];
try {
  async function ouvrir(nom) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("pageerror", (e) => echecs.push(`${nom} : ${e.message}`));
    page.on("console", (m) => /GPUValidation|destroyed texture|Invalid (Texture|BindGroup|CommandBuffer)/i.test(m.text()) && echecs.push(`${nom} : ${m.text().slice(0, 200)}`));
    await page.addInitScript(sonde);
    await page.goto(srv.url + nom, { waitUntil: "load" });
    await page.waitForSelector("html.gl-on", { state: "attached", timeout: 15000 });
    // Toutes les photos décodables sont arrivées quand le compte ne bouge plus.
    for (let n = -1, stable = 0; stable < 3; ) {
      await page.waitForTimeout(300);
      const v = await page.evaluate(() => window.__photos.length);
      stable = v === n && v > 0 ? stable + 1 : 0;
      n = v;
    }
    return page;
  }
  async function compter(nom) {
    const page = await ouvrir(nom);
    const e = await page.evaluate(() => {
      const vus = new Map();
      for (const p of window.__photos) vus.set(p.cle, [...(vus.get(p.cle) ?? []), p]);
      const total = (l) => l.reduce((s, p) => s + p.octets, 0);
      return { envois: window.__photos.length, octets: total(window.__photos), trop: [...vus.values()].filter((l) => l.length > 1).map((l) => `${l.length}× ${l[0].nom || l[0].cle}`) };
    });
    chiffres.push(`${nom} ${e.envois} photos, ${(e.octets / 1048576).toFixed(1)} Mo`);
    if (e.trop.length) echecs.push(`${nom} : photos envoyées plusieurs fois : ${e.trop.join(", ")}`);
    await page.close();
  }
  async function retirer(nom) {
    const page = await ouvrir(nom);
    const relayout = () => page.evaluate(async () => { dispatchEvent(new Event("pli:relayout")); await new Promise((r) => setTimeout(r, 600)); });
    const paire = await page.evaluate(() => {
      const par = new Map();
      for (const i of document.querySelectorAll("img[data-gl-img]")) if (i.currentSrc) par.set(i.currentSrc, [...(par.get(i.currentSrc) ?? []), i]);
      const [src, l] = [...par].find(([, l]) => l.length > 1) ?? [];
      if (!l) return null;
      window.__cadres = l.map((i) => ({ i, parent: i.parentNode, apres: i.nextSibling }));
      return { fichier: src.split("/").pop(), n: l.length };
    });
    if (!paire) return void echecs.push(`${nom} : aucune photo montrée deux fois, l'essai ne prouve rien`);
    const etat = () => page.evaluate((f) => window.__photos.filter((p) => p.nom === f).map((p) => (p.detruite ? "détruite" : "vivante")).join(), paire.fichier);
    const attendre = async (quoi, attendu) => { let e; for (const fin = Date.now() + 6000; (e = await etat()) !== attendu && Date.now() < fin; ) await page.waitForTimeout(100); if (e !== attendu) echecs.push(`${nom}, ${paire.fichier} : ${quoi} : « ${e} » au lieu de « ${attendu} »`); };
    await attendre(`${paire.n} cadres`, "vivante");
    await page.evaluate(() => window.__cadres[0].i.remove());
    await relayout();
    await attendre("un cadre retiré", "vivante");
    await page.evaluate(() => window.__cadres.slice(1).forEach((c) => c.i.remove()));
    await relayout();
    await attendre("tous les cadres retirés", "détruite");
    await page.evaluate(() => window.__cadres.forEach((c) => c.parent.insertBefore(c.i, c.apres?.parentNode === c.parent ? c.apres : null)));
    await relayout();
    await attendre("cadres remis", "détruite,vivante");
    await page.close();
  }
  async function planche(nom) {
    const page = await ouvrir(nom);
    // Un composant se monte à son approche : la page est parcourue une fois, comme par un lecteur.
    for (const c of ["liquide", "grille", "galerie"]) {
      await page.evaluate((c) => document.querySelector(`[data-presse-component="${c}"]`).scrollIntoView({ block: "center", behavior: "instant" }), c);
      await page.waitForTimeout(1200);
    }
    const bilan = async (quoi, depuis) => {
      await page.waitForFunction(([n, depuis]) => document.querySelectorAll(".is-gl[data-presse-component], .gr-gl[data-presse-component]").length >= n && window.__planches.length > depuis, [3, depuis], { timeout: 12000 }).catch(() => echecs.push(`${nom}, ${quoi} : les trois composants ne s'allument pas`));
      // Les envois sont finis quand leur nombre ne bouge plus.
      for (let n = -1, v = 0; n !== v; ) {
        n = v;
        await page.waitForTimeout(500);
        v = await page.evaluate(() => window.__envois.length);
      }
      return page.evaluate(() => {
        const vives = window.__planches.filter((p) => !p.detruite);
        const cle = (i) => new URL(i.dataset.glMips ?? i.src, location.href).href;
        const photos = new Set([...document.querySelectorAll('[data-presse-component="liquide"] img, [data-presse-component="grille"] img, [data-presse-component="galerie"] img')].map(cle));
        return { vives: vives.length, couches: vives.reduce((s, p) => s + p.couches, 0), octets: vives.reduce((s, p) => s + p.octets, 0), photos: photos.size, envois: window.__envois.length, distincts: new Set(window.__envois).size, total: window.__planches.length };
      });
    };
    const juger = (quoi, e) => (e.vives !== 1 || e.couches !== e.photos || e.envois !== e.photos || e.distincts !== e.photos) && echecs.push(`${nom}, ${quoi} : ${e.vives} planche(s), ${e.couches} couches et ${e.envois} envois pour ${e.photos} photos`);
    const avant = await bilan("au départ", 0);
    chiffres.push(`composants de ${nom} ${avant.couches} couches pour ${avant.photos} photos, ${(avant.octets / 1048576).toFixed(1)} Mo`);
    juger("au départ", avant);
    await page.evaluate(() => { window.__envois = []; return window.__presse.loseDevice(); });
    juger("après une perte de la carte graphique", await bilan("après une perte", avant.total));
    await page.close();
  }
  await Promise.all([retirer(PAGES[0]), ...(PAGES.includes("presse.html") ? [planche("presse.html")] : []), ...PAGES.map(compter)]);
  assert.deepEqual(echecs, []);
  console.log(`OK photos partagées : ${chiffres.sort().join(" ; ")} ; cadres retirés et remis sans erreur.`);
} catch (e) {
  console.log(chiffres.sort().join(" ; "));
  throw e;
} finally {
  await browser.close();
  await srv.fermer();
}
