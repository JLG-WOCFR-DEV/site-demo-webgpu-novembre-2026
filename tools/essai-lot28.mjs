#!/usr/bin/env node
/**
 * Presse — essai navigateur réel du Lot 28 (les six sites + sommaire public, avec et sans WebGPU).
 *
 *   node tools/essai-lot28.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { construireSelectionPublique, ORDRE_SIX_SITES } from "../src/createur/selection-publique.ts";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-lot28-"));
let srv;
let browser;

try {
  const rapport = construireSelectionPublique({ origine: "http://127.0.0.1", base: "/" });
  assert.equal(rapport.sitesInclus.length, 6, "6 sites attendus");
  assert.equal(rapport.mesureSelection.respectePlafond, true, "plafond 511 fichiers respecté");

  // Écrire tous les fichiers texte générés.
  for (const [rel, contenu] of Object.entries(rapport.fichiers)) {
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, contenu, "utf8");
  }

  // Copier les médias locaux référencés dans chaque site où ils sont attendus.
  for (const site of rapport.sitesInclus) {
    for (const rel of site.ressources) {
      const src = path.join(RACINE, "public", rel);
      if (fs.existsSync(src)) {
        const dest = path.join(tmp, site.id, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
      }
    }
  }

  srv = await demarrerServeurStatique(tmp, "/");
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
  } catch {
    browser = await chromium.launch({ headless: true });
  }

  async function testerParcours(sansGpu) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    if (sansGpu) {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true });
      });
    }
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(e.message));

    const respAccueil = await page.goto(srv.url, { waitUntil: "load" });
    assert.equal(respAccueil?.status(), 200, "sommaire HTTP 200");

    // Vérifier chaque lien du menu global et la deuxième page de chacun des 6 sites.
    for (const site of rapport.sitesInclus) {
      const r1 = await page.goto(`${srv.url}${site.cheminAccueil}`, { waitUntil: "load" });
      assert.equal(r1?.status(), 200, `${site.id} accueil 200 (${sansGpu ? "sans GPU" : "avec GPU"})`);
      const h1Accueil = await page.locator("h1").first().textContent();
      assert.ok((h1Accueil ?? "").trim().length > 0, `${site.id} accueil h1 lisible`);

      const r2 = await page.goto(`${srv.url}${site.cheminDeuxiemePage}`, { waitUntil: "load" });
      assert.equal(r2?.status(), 200, `${site.id} 2e page 200 (${sansGpu ? "sans GPU" : "avec GPU"})`);
      const h1Deuxieme = await page.locator("h1").first().textContent();
      assert.ok((h1Deuxieme ?? "").trim().length > 0, `${site.id} 2e page h1 lisible`);
    }

    assert.deepEqual(erreurs, [], `Erreurs JS (${sansGpu ? "sans GPU" : "avec GPU"}) : ${erreurs.join(" | ")}`);
    await ctx.close();
  }

  await testerParcours(false);
  await testerParcours(true);

  console.log(
    JSON.stringify(
      {
        sites: ORDRE_SIX_SITES,
        mesureComplete: rapport.mesureComplete,
        mesureSelection: rapport.mesureSelection,
        constats: rapport.constats,
        navigateur: "PASS (6 sites × 2 pages, avec GPU et sans GPU)",
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close().catch(() => {});
  await srv?.fermer().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
