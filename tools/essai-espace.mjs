#!/usr/bin/env node
/**
 * Presse — l'espace (espace.html) dans Chrome : les trois vues, au pointeur, au doigt, au clavier, en mouvement réduit et
 * sans carte graphique.
 *
 *   npm run build && npm run essai:espace [-- --dossier dist]
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const i = process.argv.indexOf("--dossier");
const srv = await demarrerServeurStatique(i < 0 ? "dist" : process.argv[i + 1], "/");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const echecs = [];

async function ouvrir(nom, vue, options = {}, avant) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => echecs.push(`${nom} : ${e.message}`));
  page.on("console", (m) => /WebGPU|GPUValidation|\[presse\]/i.test(m.text()) && m.type() !== "info" && !avant && echecs.push(`${nom} : ${m.text().slice(0, 200)}`));
  await page.addInitScript(() => {
    window.__envois = 0;
    if (!globalThis.GPUQueue) return;
    const f = GPUQueue.prototype.submit;
    GPUQueue.prototype.submit = function (...a) { window.__envois++; return f.apply(this, a); };
  });
  if (avant) await page.addInitScript(avant);
  await page.goto(`${srv.url}espace.html${vue}`);
  if (!avant) {
    await page.waitForSelector(".espace-pret");
    // Toutes les photos sont arrivées et posées.
    await page.waitForFunction(() => window.__espace.etat()?.vues.filter((v) => v.opacite > 0.5).length > 0);
  }
  return page;
}
const etat = (p) => p.evaluate(() => window.__espace.etat());
/** Attend que la caméra soit posée. */
async function pose(p) {
  for (let avant = "", n = 0; n < 80; n++) {
    const { camera, posee } = await etat(p);
    const e = JSON.stringify(camera);
    if (posee && e === avant) return camera;
    avant = e;
    await p.waitForTimeout(70);
  }
  throw new Error("la caméra ne se pose pas");
}
const annee = (p) => p.locator(".espace-an").textContent().then(Number);
/** Un point où une photo est bien visible, loin des bords et du menu. */
async function surPhoto(p, essai = 0) {
  const e = await etat(p);
  const { width: l, height: h } = p.viewportSize();
  for (let y = h * 0.25; y < h * 0.75; y += 20) for (let x = l * 0.15; x < l * 0.85; x += 20) {
    const v = e.vues.findLast((w) => w.opacite > 0.25 && x > w.cadre.x && x < w.cadre.x + w.cadre.l && y > w.cadre.y && y < w.cadre.y + w.cadre.h);
    if (v && v.opacite > 0.8) return { x, y, photo: v.photo };
  }
  // Les photos arrivent une à une.
  if (essai > 40) throw new Error("aucune photo à toucher");
  await p.waitForTimeout(100);
  return surPhoto(p, essai + 1);
}

const essais = {
  async "flâner : glisser, avancer, revenir au même endroit, dormir"(nom) {
    const p = await ouvrir(nom, "");
    const depart = await pose(p);
    const vues = (e) => e.vues.map((v) => v.photo).join();
    const avant = vues(await etat(p));
    await p.mouse.move(640, 400);
    await p.mouse.down();
    await p.mouse.move(340, 300, { steps: 12 });
    await p.waitForTimeout(160);
    await p.mouse.up();
    const a = await pose(p);
    assert.ok(a.x > depart.x + 0.8 && a.y > depart.y + 0.2, `le glisser déplace (${a.x}, ${a.y})`);
    for (let k = 0; k < 6; k++) await p.mouse.wheel(0, 100);
    const b = await pose(p);
    assert.ok(b.z > a.z + 3, `la molette avance (${b.z})`);
    for (let k = 0; k < 6; k++) await p.mouse.wheel(0, -100);
    const c = await pose(p);
    assert.ok(Math.abs(c.z - a.z) < 0.01, `et recule d'autant (${c.z - a.z})`);
    // Loin, très loin : il y a toujours des photos.
    for (let k = 0; k < 40; k++) await p.mouse.wheel(0, 400);
    assert.ok((await pose(p)).z > 100);
    assert.ok((await etat(p)).vues.length > 20, "le champ n'a pas de fin");
    const q = await surPhoto(p);
    await p.mouse.click(q.x, q.y);
    assert.equal(await p.locator(".espace-fiche[open]").count(), 0, "flâner n'ouvre rien");
    await p.reload();
    await p.waitForFunction(() => window.__espace?.etat()?.vues.length > 0);
    await pose(p);
    assert.equal(vues(await etat(p)), avant, "les mêmes photos au même endroit");
    await p.waitForTimeout(1800);
    const e0 = await p.evaluate(() => window.__envois);
    await p.waitForTimeout(1500);
    assert.equal(await p.evaluate(() => window.__envois), e0, "au repos, rien n'est envoyé à la carte graphique");
  },
  async "regarder : la photo touchée, sa description, la suite, le retour"(nom) {
    const p = await ouvrir(nom, "#regarder");
    await pose(p);
    const q = await surPhoto(p);
    const legendes = await p.evaluate(() => [...document.querySelectorAll("#champ figcaption")].map((f) => f.querySelector("h2").textContent));
    await p.mouse.click(q.x, q.y);
    const titre = p.locator(".espace-fiche[open] h2");
    assert.equal(await titre.textContent(), legendes[q.photo], "la fiche est celle de la photo touchée");
    await p.waitForSelector(".espace-fiche img.espace-la");
    const m = await p.evaluate(() => {
      const i = document.querySelector(".espace-fiche img"), b = i.getBoundingClientRect(), t = document.querySelector(".espace-fiche-texte").getBoundingClientRect();
      return { ecart: Math.abs(b.width / b.height - i.naturalWidth / i.naturalHeight), dedans: b.left >= 0 && b.top >= 0 && b.right <= t.left && b.bottom <= innerHeight, alt: i.alt };
    });
    assert.ok(m.ecart < 0.02 && m.dedans && m.alt, `la photo entière, à côté du texte (${JSON.stringify(m)})`);
    await p.click("[aria-label='Photo suivante']");
    assert.equal(await titre.textContent(), legendes[(q.photo + 1) % legendes.length]);
    await p.keyboard.press("ArrowLeft");
    await p.keyboard.press("ArrowLeft");
    assert.equal(await titre.textContent(), legendes[(q.photo - 1 + legendes.length) % legendes.length], "les flèches changent de photo");
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".espace-fiche[open]").count(), 0, "Échap ferme");
    assert.equal(await p.evaluate(() => document.activeElement?.id), "champ", "le focus revient au champ");
    // Au clavier seul : Entrée ouvre, sans vol.
    await p.keyboard.press("Enter");
    assert.equal(await titre.count(), 1, "Entrée ouvre la photo du centre");
    await p.keyboard.press("Escape");
    // Rouverte aussitôt fermée, la fiche reste ouverte : l'événement « close » de la première arrive après.
    await p.evaluate(() => { const c = window.__espace; c.ouvrir(0); c.fermer(); c.ouvrir(1); });
    await p.waitForTimeout(200);
    assert.equal(await titre.count(), 1, "la fiche rouverte aussitôt reste ouverte");
    await p.keyboard.press("Escape");
    // Ouvrir et fermer très vite ne laisse rien derrière.
    for (let k = 0; k < 3; k++) {
      await p.mouse.click(q.x, q.y);
      await p.click(".espace-fiche [aria-label='Fermer']");
    }
    await p.waitForTimeout(900);
    assert.equal(await p.locator(".espace-fiche[open]").count(), 0);
  },
  async "années : la molette avance et recule, la réglette, le clavier, la fiche"(nom) {
    const p = await ouvrir(nom, "#annees");
    await p.mouse.move(640, 300);
    assert.equal(await annee(p), 1800);
    for (let k = 0; k < 10; k++) await p.mouse.wheel(0, 200);
    await p.waitForTimeout(400);
    await pose(p);
    const loin = await annee(p);
    assert.ok(loin > 1830, `avancer mène plus tard (${loin})`);
    const datees = await p.evaluate(() => [...document.querySelectorAll("[data-espace-annee]")].map((l) => Number(l.dataset.espaceAnnee)));
    assert.ok(datees.includes(loin), `la course finit sur une œuvre (${loin})`);
    for (let k = 0; k < 4; k++) await p.mouse.wheel(0, -200);
    await p.waitForTimeout(400);
    await pose(p);
    assert.ok((await annee(p)) < loin, "reculer ramène plus tôt");
    for (let k = 0; k < 80; k++) await p.mouse.wheel(0, 400);
    await p.waitForTimeout(400);
    await pose(p);
    assert.equal(await annee(p), Math.max(...datees), "le temps s'arrête à la dernière œuvre");
    // La réglette : un appui au milieu, puis les flèches, œuvre par œuvre.
    const b = await p.locator(".espace-temps").boundingBox();
    await p.mouse.click(b.x + b.width / 2, b.y + 30);
    await pose(p);
    const milieu = await annee(p);
    assert.ok(Math.abs(milieu - 1863) < 8, `la réglette va droit au milieu (${milieu})`);
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(120);
    const apres = await annee(p);
    assert.ok(apres >= milieu && datees.includes(apres), `flèche : l'œuvre suivante (${apres})`);
    assert.match(await p.locator(".espace-temps input").getAttribute("aria-valuetext"), new RegExp(`^${apres}, .+`), "l'année et le titre sont annoncés");
    await p.keyboard.press("Home");
    await p.waitForTimeout(120);
    assert.equal(await annee(p), 1800);
    const q = await surPhoto(p);
    await p.mouse.click(q.x, q.y);
    await p.click("[aria-label='Photo suivante']");
    assert.match(await p.locator(".espace-fiche .date").textContent(), /1803/);
    await p.keyboard.press("Escape");
    await pose(p);
    assert.equal(await annee(p), 1803, "la fiche fermée, on est à l'année de l'œuvre");
    // Changer de vue par le menu, puis Retour.
    await p.click("[data-vue='flaner']");
    await p.waitForFunction(() => !document.querySelector(".espace-temps"));
    await p.goBack();
    await p.waitForSelector(".espace-temps");
  },
  async "au doigt, sur un téléphone"(nom) {
    const p = await ouvrir(nom, "#annees", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const cdp = await p.context().newCDPSession(p);
    const doigts = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const glisser = async (de, a, n = 12) => {
      await doigts("touchStart", de);
      for (let k = 1; k <= n; k++) {
        await doigts("touchMove", de.map(([x, y], j) => [x + ((a[j][0] - x) * k) / n, y + ((a[j][1] - y) * k) / n]));
        await p.waitForTimeout(16);
      }
      await doigts("touchEnd", []);
    };
    await glisser([[200, 600]], [[200, 200]]);
    await pose(p);
    assert.ok((await annee(p)) > 1800, "glisser vers le haut avance dans le temps");
    await p.locator("[data-vue='regarder']").tap();
    await p.waitForFunction(() => !document.querySelector(".espace-temps"));
    const a = await pose(p);
    await glisser([[180, 420], [210, 420]], [[80, 420], [310, 420]]);
    const b = await pose(p);
    assert.ok(b.z > a.z + 2, `écarter deux doigts avance (${b.z - a.z})`);
    const q = await surPhoto(p);
    await p.touchscreen.tap(q.x, q.y);
    await p.waitForSelector(".espace-fiche img.espace-la");
    const m = await p.evaluate(() => {
      const i = document.querySelector(".espace-fiche img").getBoundingClientRect(), o = document.querySelector(".espace-fiche-outils").getBoundingClientRect(), t = document.querySelector(".espace-fiche-texte").getBoundingClientRect();
      return i.bottom <= o.top && o.bottom <= t.top && t.top < innerHeight - 80 && document.documentElement.scrollWidth <= innerWidth;
    });
    assert.ok(m, "la photo, les boutons puis le texte, sans se couvrir");
    const titre = await p.locator(".espace-fiche h2").textContent();
    await glisser([[300, 250]], [[90, 255]], 6);
    await p.waitForFunction((t) => document.querySelector(".espace-fiche h2")?.textContent !== t, titre);
  },
  async "fiche : pincer agrandit la page, et on en revient"(nom) {
    const p = await ouvrir(nom, "#regarder", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const cdp = await p.context().newCDPSession(p);
    const doigts = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const glisser = async (de, a) => {
      await doigts("touchStart", de.slice(0, 1));
      if (de[1]) await doigts("touchStart", de);
      for (let k = 1; k <= 10; k++) {
        await doigts("touchMove", de.map(([x, y], j) => [x + ((a[j][0] - x) * k) / 10, y + ((a[j][1] - y) * k) / 10]));
        await p.waitForTimeout(16);
      }
      await doigts("touchEnd", []);
      await p.waitForTimeout(250);
    };
    const page = () => p.evaluate(() => [visualViewport.scale, visualViewport.offsetLeft, visualViewport.offsetTop]);
    await pose(p);
    const q = await surPhoto(p);
    await p.touchscreen.tap(q.x, q.y);
    await p.waitForSelector(".espace-fiche img.espace-la");
    const titre = p.locator(".espace-fiche[open] h2"), t = await titre.textContent();
    await glisser([[165, 200], [225, 200]], [[105, 200], [285, 200]]);
    const a = await page();
    assert.equal(await titre.textContent(), t, "pincer garde la peinture");
    assert.ok(a[0] > 1.5, `la page s'agrandit (${a[0]})`);
    await glisser([[260, 250]], [[120, 180]]);
    assert.equal(await titre.textContent(), t, "agrandie, le doigt ne change pas de peinture");
    assert.notDeepEqual(await page(), a, "agrandie, le doigt déplace la page");
    // Fermée page agrandie : la scène laisse le doigt à la page, pour pouvoir la réduire.
    await p.keyboard.press("Escape");
    const avant = await pose(p), b = await page();
    await glisser([[120, 300]], [[260, 420]]);
    assert.deepEqual(await pose(p), avant, "agrandie, la scène ne bouge pas");
    assert.notDeepEqual(await page(), b, "agrandie, le doigt déplace la page sur la scène");
    await glisser([[60, 400], [330, 400]], [[180, 400], [210, 400]]);
    assert.ok((await page())[0] < 1.01, "rapprocher les doigts rend la page entière");
    await glisser([[180, 420]], [[80, 420]]);
    assert.notDeepEqual(await pose(p), avant, "la scène reprend la main");
  },
  async "mouvement réduit : œuvre par œuvre, fiche sans vol"(nom) {
    const p = await ouvrir(nom, "#annees", { reducedMotion: "reduce" });
    await p.mouse.move(640, 300);
    await p.mouse.wheel(0, 120);
    await p.waitForTimeout(200);
    assert.equal(await annee(p), 1803, "un cran, une œuvre");
    const q = await surPhoto(p);
    await p.mouse.click(q.x, q.y);
    await p.waitForSelector(".espace-fiche img.espace-la");
  },
  async "sans carte graphique : la liste et ses légendes"(nom) {
    const p = await ouvrir(nom, "#annees", {}, () => Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined }));
    await p.waitForSelector(".espace-sans");
    const m = await p.evaluate(() => {
      const f = document.querySelector("#champ figure").getBoundingClientRect();
      return { l: f.width, defile: document.documentElement.scrollHeight > innerHeight * 3, toile: document.querySelectorAll(".espace-toile, .espace-temps").length, menu: document.querySelector(".vues").checkVisibility() };
    });
    assert.ok(m.l > 200 && m.defile && !m.toile && !m.menu, JSON.stringify(m));
  },
};

try {
  const debut = performance.now();
  await Promise.all(Object.entries(essais).map(async ([nom, f]) => {
    try {
      await f(nom);
      console.log(`  ✓ ${nom}`);
    } catch (e) {
      echecs.push(`${nom} : ${e.message.split("\n")[0]}`);
    }
  }));
  if (echecs.length) {
    console.error(`ÉCHEC espace (${echecs.length})\n${echecs.map((e) => `- ${e}`).join("\n")}`);
    process.exitCode = 1;
  } else console.log(`OK espace : ${Object.keys(essais).length} parcours en ${Math.round((performance.now() - debut) / 1000)} s.`);
} finally {
  await browser.close();
  await srv.fermer();
}
