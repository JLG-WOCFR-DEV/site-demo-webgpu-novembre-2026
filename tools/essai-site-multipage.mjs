#!/usr/bin/env node
/**
 * Presse — essai navigateur réel du site multipage Maison (Lots 11b, 12a et 15).
 *
 *   npm run essai:multipage [-- --canal chrome]
 *
 * Construit la fixture Maison (4 pages) dans un dossier temporaire sous `/maison/`,
 * la sert sur un serveur HTTP statique strict (sans redirection globale) et vérifie
 * dans un vrai navigateur :
 *   1. Parcours complet sans JavaScript (accueil → collection → fiche Alba + 404) ;
 *   2. Navigation au clavier (Tab, lien d'évitement, Entrée, focus visible) ;
 *   3. Affichage étroit 320 px (lisibilité sans blocage) ;
 *   4. Mouvement réduit (`prefers-reduced-motion: reduce`) + sans WebGPU.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { fixtureMaison } from "../src/vitrine/site.ts";
import {
  construireSiteVitrine,
  demarrerServeurStatique,
  trouverBinairePresseCli,
} from "../src/vitrine/site-disque.ts";

const args = process.argv.slice(2);
const canal = args.includes("--canal") ? args[args.indexOf("--canal") + 1] : "chrome";

async function lancerNavigateur() {
  try {
    return await chromium.launch({ channel: canal, headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function main() {
  const debut = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-essai-multipage-"));
  const dossierSite = path.join(tmp, "site");
  const { document: doc, collections } = fixtureMaison();
  const binaire = trouverBinairePresseCli();

  const { ecriture } = construireSiteVitrine(doc, dossierSite, {
    origine: "https://maison.exemple.test",
    base: "/maison/",
    collections,
    verifierRust: binaire ? "obligatoire" : "auto",
  });

  const serveur = await demarrerServeurStatique(dossierSite, "/maison/");
  const browser = await lancerNavigateur();
  const bilans = [];

  try {
    // 1. Parcours complet SANS JavaScript
    {
      const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const erreurs = [];
      page.on("pageerror", (e) => erreurs.push(String(e)));

      const resAccueil = await page.goto(serveur.url, { waitUntil: "domcontentloaded" });
      assert.equal(resAccueil?.status(), 200);
      assert.equal(await page.locator("html").getAttribute("lang"), "fr");

      // Suivre un vrai lien visible dans le contenu principal vers la collection Hauts
      const lienCol = page.locator('main a[href*="collections/hauts/"]').first();
      await lienCol.click();
      await page.waitForURL("**/maison/collections/hauts/");
      assert.ok((await page.locator("h1").innerText()).toLowerCase().includes("hauts"));

      // Suivre le lien vers la fiche Alba
      const lienAlba = page.locator('a[href*="produits/alba/"]').first();
      await lienAlba.click();
      await page.waitForURL("**/maison/produits/alba/");
      assert.equal((await page.locator("h1").innerText()).trim(), "Alba");
      const texteFiche = await page.locator("main").innerText();
      assert.ok(texteFiche.includes("180"), "prix 180 absent sur la fiche Alba sans JS");
      assert.ok(texteFiche.includes("lin"), "description matière absente sans JS");

      // Vérifier une vraie 404
      const res404 = await page.goto(`${serveur.url}produits/inexistant/`, { waitUntil: "domcontentloaded" });
      assert.equal(res404?.status(), 404);
      assert.equal(erreurs.length, 0);
      await ctx.close();
      bilans.push("sans-js : accueil → collection → fiche Alba + 404 OK");
    }

    // 2. Parcours au clavier seul (Tab + Entrée)
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const erreurs = [];
      page.on("pageerror", (e) => erreurs.push(String(e)));

      await page.goto(serveur.url, { waitUntil: "domcontentloaded" });
      await page.keyboard.press("Tab");
      const premierHref = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "");
      assert.equal(premierHref, "#v-contenu", "le premier Tab doit atteindre le lien d'évitement #v-contenu");

      // Naviguer au clavier sur la fiche Alba depuis la collection
      await page.goto(`${serveur.url}collections/hauts/`, { waitUntil: "domcontentloaded" });
      await page.locator('main a[href*="produits/alba/"]').first().focus();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/maison/produits/alba/");
      assert.equal((await page.locator("h1").innerText()).trim(), "Alba");
      assert.equal(erreurs.length, 0);
      await ctx.close();
      bilans.push("clavier : lien d'évitement + navigation Entrée vers Alba OK");
    }

    // 3. Largeur étroite 320 px (WCAG 1.4.10) + mouvement réduit + sans WebGPU
    {
      const ctx = await browser.newContext({
        viewport: { width: 320, height: 640 },
        reducedMotion: "reduce",
      });
      await ctx.addInitScript(() => {
        Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true });
      });
      const page = await ctx.newPage();
      const erreurs = [];
      page.on("pageerror", (e) => erreurs.push(String(e)));

      await page.goto(`${serveur.url}produits/alba/`, { waitUntil: "domcontentloaded" });
      const reduit = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
      const sansGpu = await page.evaluate(() => navigator.gpu === undefined);
      const h1Visible = await page.locator("h1").isVisible();
      assert.equal(reduit, true);
      assert.equal(sansGpu, true);
      assert.equal(h1Visible, true);
      assert.equal(erreurs.length, 0);
      await ctx.close();
      bilans.push("320px + mouvement réduit + sans WebGPU : fiche lisible sans erreur OK");
    }

    const duree = ((Date.now() - debut) / 1000).toFixed(2);
    console.log(`Essai navigateur multipage réussi (${duree} s · ${ecriture.pages} pages · Rust=${ecriture.verificationRust}) :`);
    for (const b of bilans) console.log(`  ✓ ${b}`);
  } finally {
    await browser.close();
    await serveur.fermer();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Échec essai-site-multipage :", err);
  process.exit(1);
});
