#!/usr/bin/env node
/**
 * Presse — toutes les pages de dist/ dans le moteur de Safari (WebKit, taille d'un téléphone) et dans Firefox, sans fenêtre.
 *
 *   npx playwright install webkit firefox      (une fois)
 *   npm run build && npm run essai:navigateurs [-- webkit,firefox] [--dossier dist]
 *
 * Refuse : un chargement qui ne finit pas, une erreur de script, une ressource absente, un débordement, un contenu caché ;
 * et, au toucher : le menu, le panier, un film qui ne joue pas, un verre ou un logo qui fige la page en se compilant, une photo ou une carte que le navigateur emporte à la place
 * de la page, des vignettes de logo absentes.
 * Une erreur de script ou une ressource absente échoue tout de suite. Le reste peut venir d'une machine occupée : la page
 * est alors revue une fois, seule, et le résultat le dit.
 * Ces deux moteurs n'ont pas WebGPU sans fenêtre : on voit ici le repli. Les shaders se vérifient avec gpu:verifier (Naga,
 * le compilateur de Firefox) et les effets sur un appareil réel (docs/ESSAI-APPAREILS.md).
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import * as playwright from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const d = process.argv.indexOf("--dossier");
const dossier = d < 0 ? "dist" : process.argv[d + 1];
const moteurs = (process.argv.slice(2, d < 0 ? undefined : d)[0] ?? "webkit,firefox").split(",");
const pages = fs.readdirSync(dossier).filter((f) => f.endsWith(".html"));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
/** Des cadres d'aperçu, remplis par leur éditeur : presque pas de texte seuls. */
const CADRES = /apercu|createur-site/;
const ECRANS = { webkit: { viewport: { width: 390, height: 844 }, hasTouch: true }, firefox: { viewport: { width: 1280, height: 800 } } };
const BUREAU = { viewport: { width: 1280, height: 800 } };
const srv = await demarrerServeurStatique(dossier, "/");
const constats = [];
/** Les pages et gestes à revoir seuls : [nom, page ou geste, écran, essai, refus]. */
const reprises = [];
/** Au-delà, ce n'est plus la charge : tout est refusé sans être revu. */
const REPRISES_MAX = 8;
/** De quoi finir sur une machine occupée ; une page bloquée, elle, ne finit jamais. */
const PATIENCE = 20000;

const releve = () => {
  const corps = document.querySelector("main") ?? document.body;
  return {
    texte: document.body.innerText.trim().length,
    cache: !corps.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cassees: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc.split("/").pop()),
  };
};

/** Tire d'un point vers un autre, sans sortir de la fenêtre. */
async function tirer(p, x, y, dx) {
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + dx, y, { steps: 4 });
  await p.waitForTimeout(120);
  await p.mouse.up();
}
const centre = async (p, sel) => {
  const b = await p.locator(sel).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2, b.width];
};
/** Le film joue : assez d'images, et l'heure avance. */
const joue = (p, sel) => p.waitForFunction((s) => { const v = document.querySelector(s); return v.readyState >= 3 && v.currentTime > 0.2; }, sel);

/** Recharge la page et attend `pret` : interroger un programme de plus de `taille` caractères dans la tâche qui le lance fige la page. */
async function sansFiger(p, taille, pret) {
  await p.addInitScript((taille) => {
    const GL = WebGL2RenderingContext.prototype;
    const { shaderSource, linkProgram, getProgramParameter } = GL;
    const gros = new WeakSet();
    const lances = new WeakSet();
    window.__lies = 0;
    GL.shaderSource = function (s, source) { if (source.length > taille) gros.add(this); return shaderSource.call(this, s, source); };
    GL.linkProgram = function (prog) { if (gros.has(this)) { window.__lies++; lances.add(prog); setTimeout(() => lances.delete(prog)); } return linkProgram.call(this, prog); };
    GL.getProgramParameter = function (prog, quoi) { if (quoi === this.LINK_STATUS && lances.has(prog)) window.__fige = true; return getProgramParameter.call(this, prog, quoi); };
  }, taille);
  await p.reload();
  await p.waitForFunction(pret);
  assert.notEqual(await p.evaluate(() => window.__lies), 0, "aucun programme lancé : l'essai ne prouve rien");
  assert.notEqual(await p.evaluate(() => window.__fige), true, "un programme est interrogé dès son lancement");
}
const vignettesPretes = () => {
  const v = [...document.querySelectorAll("button[data-cle] img")];
  return v.length >= 10 && v.every((i) => !i.hidden && i.naturalWidth);
};

const gestes = {
  async "goo.html : le menu Pages s'ouvre"(p) {
    await p.locator(".pages-pill").click();
    await p.locator("#pages-pop a:visible").first().waitFor();
  },
  async "boutique.html : sans JavaScript, chaque pièce est là, ouvre sa fiche, et le retour y ramène"(p) {
    const cartes = p.locator("#boutique .carte-ouvrir");
    assert.equal(await cartes.count(), parseInt(await p.locator("#resultat").textContent()), "des pièces manquent");
    const lien = cartes.last();
    await lien.click();
    await p.locator(".ss-fiche:target h4").waitFor();
    await p.locator(".ss-fiche:target a").click();
    await lien.waitFor();
    assert.ok(await lien.evaluate((a) => document.activeElement === a), "le retour ne ramène pas à la pièce");
  },
  async "diapo-demos.html : sans JavaScript, les diapos se lisent l'une sous l'autre"(p) {
    const boites = await p.locator("[data-diapo-slide]").evaluateAll((l) => l.map((s) => [s.offsetTop, s.offsetHeight]));
    assert.ok(boites.length > 1 && boites.every(([y, h], i) => h > 100 && (!i || y >= boites[i - 1][0] + boites[i - 1][1])), "des diapos manquent ou se superposent");
    assert.equal(await p.locator("[data-compte]").first().innerText(), "87", "les nombres restent à zéro");
  },
  async "vitrine-tribus.html : sans JavaScript, une fiche s'ouvre, et le fil ramène à l'accueil"(p) {
    await p.locator("#v-contenu .v-carte-lien").first().click();
    await p.locator(".vm-vue:target h1").waitFor();
    assert.equal(await p.locator("#v-contenu > section").first().isVisible(), false, "l'accueil reste sous la fiche");
    await p.locator(".vm-vue:target .vm-fil a").first().click();
    await p.locator("#v-contenu > section").first().waitFor();
  },
  async "boutique.html : le panier s'ouvre"(p) {
    await p.locator(".intro-passer").click({ timeout: 3000 }).catch(() => {});
    await p.locator('[data-ouvrir="panier"]').click();
    await p.locator("dialog[open], [role=dialog]").first().waitFor();
  },
  async "espace.html : la liste reste lisible sans WebGPU"(p) {
    await p.locator("main img").first().waitFor();
  },
  async "grille.html : sans WebGPU, une photo de la planche s'ouvre, et le retour y ramène"(p) {
    const lien = p.locator(".gr-index a").last();
    await lien.locator("img").click();
    await p.locator(".gr-hero-img").waitFor();
    await p.locator("[data-gr-back]").click();
    await p.waitForFunction((a) => document.activeElement === a && a.querySelector("img").naturalWidth > 0, await lien.elementHandle());
  },
  async "grille.html : sans JavaScript, une photo ouvre sa fiche, et le retour y ramène"(p) {
    const lien = p.locator(".gr-index li > a").last();
    await lien.locator("img").click();
    const fiche = p.locator(".gr-fiche:target");
    await fiche.locator(".gr-body").waitFor();
    // Sans JavaScript, une promesse de la page ne répond jamais : on redemande.
    for (const fin = Date.now() + PATIENCE; !(await fiche.locator("img").evaluate((i) => i.naturalWidth)); await p.waitForTimeout(50)) assert.ok(Date.now() < fin, "la photo ne se charge pas");
    await fiche.locator(".gr-back").click();
    await lien.waitFor();
    assert.ok(await lien.evaluate((a) => document.activeElement === a), "le retour ne ramène pas à la photo");
  },
  async "galerie.html : sans JavaScript, une photo ouvre sa fiche, et le retour y ramène"(p) {
    const lien = p.locator(".gx-lien").nth(8);
    await lien.click();
    const fiche = p.locator(".gx-fiche:target");
    for (const fin = Date.now() + PATIENCE; !(await fiche.locator("img").evaluate((i) => i.naturalWidth)); await p.waitForTimeout(50)) assert.ok(Date.now() < fin, "la photo ne se charge pas");
    await fiche.locator(".gx-close").click();
    await lien.waitFor();
    assert.ok(await lien.evaluate((a) => document.activeElement === a), "le retour ne ramène pas à la photo");
  },
  async "galerie.html : sans WebGPU, une photo ouverte se voit, et Échap y ramène"(p) {
    const bouton = p.locator(".gx-btn").nth(2);
    await bouton.click();
    await p.waitForFunction(() => {
      const im = document.querySelector(".gx-detail-media img");
      return im?.naturalWidth && im.checkVisibility({ opacityProperty: true });
    });
    await p.keyboard.press("Escape");
    await p.waitForFunction((b) => document.activeElement === b, await bouton.elementHandle());
  },
  async "defilement.html : sans WebGPU, les images au bruit se croisent en fondu"(p) {
    await p.evaluate(() => document.getElementById("bruit").scrollIntoView());
    await p.waitForFunction(() => [...document.querySelectorAll(".df-noise-imgs img")].some((im) => im.naturalWidth && Number(im.style.opacity) > 0.9 && im.checkVisibility()));
  },
  async "experiences.html : le film joue"(p) {
    await p.locator("#ex-essai-verre").click();
    await joue(p, "#ex-video");
  },
  async "verre-optique.html : le film joue"(p) {
    await p.locator("#video").evaluate((v) => void v.play());
    await joue(p, "#video");
  },
  async "verre-optique.html : le verre liquide se compile sans figer la page"(p) {
    await sansFiger(p, 20000, () => [...document.querySelectorAll("[data-glass-host] > canvas")].some((c) => c.width > 1 && c.style.width !== "0px"));
  },
  async "cimaise.html : tirer trois fois change trois fois de photo"(p) {
    await p.waitForSelector("#figures.cimaise-prete .cimaise-la");
    const [x, y, l] = await centre(p, "#figures .cimaise-scene");
    for (const photo of [11, 10, 9]) {
      await tirer(p, x, y, -l * 0.55);
      await p.waitForFunction((v) => { const e = window.__cimaises.get("figures").etat(); return e.pose && e.photo === v; }, photo);
    }
  },
  async "liquide.html : la main emporte la carte, pas l'image"(p) {
    await p.evaluate(() => addEventListener("dragstart", (e) => { window.__emporte = !e.defaultPrevented; }));
    const [x, y] = await centre(p, ".lq-card .lq-img");
    await tirer(p, x, y, 120);
    assert.notEqual(await p.evaluate(() => window.__emporte), true, "le navigateur emporte l'image");
  },
  async "logos.html : une vignette par matière, compilée sans figer la page"(p) {
    await sansFiger(p, 0, vignettesPretes);
  },
};

async function essayer(nom, aFaire) {
  const nav = await playwright[nom].launch({ headless: true });
  /** `seule` : la deuxième visite, dont les refus comptent. */
  async function ouvrir(fichier, ecran, faire, seule = false) {
    const ctx = await nav.newContext(ecran);
    const p = await ctx.newPage();
    p.setDefaultTimeout(PATIENCE);
    const dire = (m) => constats.push(`${nom} ${fichier} : ${m}`);
    const refus = [];
    p.on("pageerror", (e) => dire(`erreur ${e.message.slice(0, 160)}`));
    p.on("response", (r) => r.status() >= 400 && dire(`${r.status()} ${r.url().replace(srv.url, "")}`));
    p.on("console", (m) => {
      if (m.type() !== "error" || /Failed to load resource/.test(m.text())) return;
      const texte = `console ${m.text().slice(0, 160)}`;
      // La carte graphique reprise par le système : si la page en est la cause, cela reviendra quand elle sera seule.
      if (/context lost/i.test(texte)) refus.push(texte);
      else dire(texte);
    });
    try {
      await p.goto(srv.url + fichier.split(" ")[0], { waitUntil: "load", timeout: 2 * PATIENCE });
      // `evaluate` n'a pas de limite de temps : sans celle-ci, une page muette bloquerait tout l'essai.
      let minuteur;
      const trop = new Promise((_, ko) => { minuteur = setTimeout(() => ko(new Error("l'essai ne finit pas")), 4 * PATIENCE); });
      await Promise.race([faire(p, (m) => refus.push(m)), trop]).finally(() => clearTimeout(minuteur));
    } catch (e) {
      refus.push(e.message.split("\n")[0]);
    } finally {
      await ctx.close();
    }
    if (seule) refus.forEach(dire);
    else if (refus.length) reprises.push([nom, fichier, ecran, faire, refus]);
  }
  if (aFaire) {
    for (const r of aFaire) await ouvrir(...r, true);
    return nav.close();
  }
  const deFront = (file) => Promise.all(Array.from({ length: 4 }, async () => { while (file.length) await file.shift()(); }));
  await deFront(
    pages.map((f) => () => ouvrir(f, ECRANS[nom], async (p, dire) => {
      await p.waitForTimeout(1200);
      const r = await p.evaluate(releve);
      if (r.texte < 60 && !CADRES.test(f)) dire(`${r.texte} caractères de texte`);
      if (r.cache) dire("contenu caché");
      if (r.deborde > 1) dire(`déborde de ${r.deborde} px`);
      if (r.cassees.length) dire(`images illisibles : ${r.cassees.slice(0, 3).join(", ")}`);
    })),
  );
  // Les gestes ensuite, l'un après l'autre : ils attendent des images, que les autres pages prendraient au processeur.
  for (const [titre, faire] of Object.entries(gestes)) await ouvrir(titre, { ...BUREAU, javaScriptEnabled: !titre.includes("sans JavaScript") }, faire);
  await nav.close();
}

try {
  await Promise.all(moteurs.map((nom) => essayer(nom)));
  if (reprises.length > REPRISES_MAX) constats.push(...reprises.flatMap(([nom, f, , , refus]) => refus.map((m) => `${nom} ${f} : ${m}`)));
  else for (const nom of moteurs) {
    const siennes = reprises.filter((r) => r[0] === nom).map((r) => r.slice(1, 4));
    if (siennes.length) await essayer(nom, siennes);
  }
} finally {
  await srv.fermer();
}
if (constats.length) {
  console.error(constats.sort().join("\n"));
  process.exit(1);
}
console.log(`OK navigateurs (${moteurs.join(", ")}) : ${pages.length} pages et ${Object.keys(gestes).length} gestes dans chacun.${reprises.length ? ` Revus seuls : ${reprises.map(([nom, f]) => `${nom} ${f}`).join(", ")}.` : ""}`);
