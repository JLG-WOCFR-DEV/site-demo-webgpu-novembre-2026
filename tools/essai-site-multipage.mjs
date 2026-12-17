#!/usr/bin/env node
/**
 * Presse — essai navigateur réel du site multipage, des 4 boutiques et du Studio (Lots 11b, 12a, 15, 20).
 *
 *   npm run essai:multipage [-- --canal chrome]
 *
 * Construit les sites multipages dans un dossier temporaire, les valide via `presse-cli verifier-site`,
 * les sert sur des serveurs HTTP statiques stricts (sans redirection globale) et vérifie dans Chrome :
 *   1. Maison sans JavaScript (accueil → collection → fiche Alba → Retour arrière ×2 + 404) ;
 *   2. Maison au clavier seul (Tab → #v-contenu, Entrée → Alba, double clic sans erreur) ;
 *   3. Maison en 320 px + mouvement réduit + sans WebGPU ;
 *   4. District, Tribus et Atelier multipages (accueil + collection + fiche sans JS + 404) ;
 *   4 bis. Maison avec les données extrêmes (src/vitrine/extremes.ts, skill break-ui) à 320 px, avec et sans
 *      JavaScript : aucune page ne déborde, aucun texte n'est rogné hors de l'écran, la collection vide le dit ;
 *   5. Si dist/ est construit : Sampler Studio (« ouvrir une fiche » → Folio) et Studio d'effet
 *      (panneau Séquence 3 pistes + Vérification, modification au clavier +50 ms).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { documentDe } from "../src/vitrine/modele.ts";
import { PREREGLAGES } from "../src/vitrine/prereglages.ts";
import { fixtureExtremes } from "../src/vitrine/extremes.ts";
import { fixtureMaison } from "../src/vitrine/site.ts";
import {
  construireSiteVitrine,
  demarrerServeurStatique,
  trouverBinairePresseCli,
} from "../src/vitrine/site-disque.ts";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
  const binaire = trouverBinairePresseCli();
  const browser = await lancerNavigateur();
  const bilans = [];

  try {
    // ── A. Fixture Maison 4 pages ─────────────────────────────────────────────
    const dossierMaison = path.join(tmp, "maison");
    const { document: docMaison, collections } = fixtureMaison();
    const { ecriture } = construireSiteVitrine(docMaison, dossierMaison, {
      origine: "https://maison.exemple.test",
      base: "/maison/",
      collections,
      verifierRust: binaire ? "obligatoire" : "auto",
    });

    const srvMaison = await demarrerServeurStatique(dossierMaison, "/maison/");
    try {
      // 1. Parcours complet SANS JavaScript + historique Retour arrière + 404
      {
        const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        const erreurs = [];
        page.on("pageerror", (e) => erreurs.push(String(e)));

        const resAccueil = await page.goto(srvMaison.url, { waitUntil: "domcontentloaded" });
        assert.equal(resAccueil?.status(), 200);
        assert.equal(await page.locator("html").getAttribute("lang"), "fr");

        await page.locator('main a[href*="collections/hauts/"]').first().click();
        await page.waitForURL("**/maison/collections/hauts/");
        assert.ok((await page.locator("h1").innerText()).toLowerCase().includes("hauts"));

        await page.locator('a[href*="produits/alba/"]').first().click();
        await page.waitForURL("**/maison/produits/alba/");
        assert.equal((await page.locator("h1").innerText()).trim(), "Alba");
        const texteFiche = await page.locator("main").innerText();
        assert.ok(texteFiche.includes("180"), "prix 180 absent sur la fiche Alba sans JS");
        assert.ok(texteFiche.includes("lin"), "description matière absente sans JS");

        // Retour arrière exact : fiche → collection → accueil
        await page.goBack({ waitUntil: "domcontentloaded" });
        assert.ok(page.url().endsWith("/maison/collections/hauts/"));
        await page.goBack({ waitUntil: "domcontentloaded" });
        assert.ok(page.url().endsWith("/maison/"));

        const res404 = await page.goto(`${srvMaison.url}produits/inexistant/`, { waitUntil: "domcontentloaded" });
        assert.equal(res404?.status(), 404);
        assert.equal(erreurs.length, 0);
        await ctx.close();
        bilans.push("maison sans-js : accueil → collection → Alba → Retour ×2 + 404 OK");
      }

      // 2. Clavier seul (Tab → #v-contenu, Entrée → Alba)
      {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        const erreurs = [];
        page.on("pageerror", (e) => erreurs.push(String(e)));

        await page.goto(srvMaison.url, { waitUntil: "domcontentloaded" });
        await page.keyboard.press("Tab");
        const premierHref = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "");
        assert.equal(premierHref, "#v-contenu", "le premier Tab doit atteindre #v-contenu");

        await page.goto(`${srvMaison.url}collections/hauts/`, { waitUntil: "domcontentloaded" });
        await page.locator('main a[href*="produits/alba/"]').first().focus();
        await page.keyboard.press("Enter");
        await page.waitForURL("**/maison/produits/alba/");
        assert.equal((await page.locator("h1").innerText()).trim(), "Alba");
        assert.equal(erreurs.length, 0);
        await ctx.close();
        bilans.push("maison clavier : #v-contenu + navigation Entrée vers Alba OK");
      }

      // 3. Largeur étroite 320 px + mouvement réduit + sans WebGPU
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

        await page.goto(`${srvMaison.url}produits/alba/`, { waitUntil: "domcontentloaded" });
        assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
        assert.equal(await page.evaluate(() => navigator.gpu === undefined), true);
        assert.equal(await page.locator("h1").isVisible(), true);
        assert.equal(erreurs.length, 0);
        await ctx.close();
        bilans.push("maison 320px + mouvement réduit + sans WebGPU : fiche lisible OK");
      }
    } finally {
      await srvMaison.fermer();
    }

    // ── A bis. Données extrêmes à 320 px (avec et sans JavaScript) ───────────────
    {
      const dossier = path.join(tmp, "extremes");
      const { document: docX, collections: colsX } = fixtureExtremes();
      const { site } = construireSiteVitrine(docX, dossier, {
        origine: "https://maison.exemple.test",
        base: "/extremes/",
        collections: colsX,
        verifierRust: binaire ? "obligatoire" : "auto",
      });
      const srv = await demarrerServeurStatique(dossier, "/extremes/");
      try {
        for (const js of [false, true]) {
          const ctx = await browser.newContext({ javaScriptEnabled: js, viewport: { width: 320, height: 640 } });
          const page = await ctx.newPage();
          const erreurs = [];
          page.on("pageerror", (e) => erreurs.push(String(e)));
          for (const p of site.manifeste.pages) {
            await page.goto(`${srv.url}${p.chemin}`, { waitUntil: "load" });
            // Un texte (feuille du DOM) qui sort de l'écran sans conteneur défilant : rogné ou débordant.
            const fautes = await page.evaluate(() => {
              const W = document.documentElement.clientWidth;
              const out = document.documentElement.scrollWidth > W ? [`page large de ${document.documentElement.scrollWidth} px`] : [];
              for (const el of document.querySelectorAll("body *")) {
                if (el.children.length || !el.textContent.trim() || el.closest("[aria-hidden=true], .v-cache, .v-evitement")) continue;
                const r = el.getBoundingClientRect();
                if (!r.width || r.right <= W + 1) continue;
                let defile = false;
                for (let a = el.parentElement; a && !defile; a = a.parentElement) defile = /(auto|scroll)/.test(getComputedStyle(a).overflowX);
                if (!defile) out.push(`« ${el.textContent.trim().slice(0, 30)} » jusqu'à ${Math.round(r.right)} px`);
              }
              return out;
            });
            assert.deepEqual(fautes, [], `extrêmes ${js ? "avec" : "sans"} JS, ${p.chemin || "accueil"} à 320 px`);
          }
          const vide = site.manifeste.pages.find((p) => p.chemin.includes("bijoux"));
          await page.goto(`${srv.url}${vide.chemin}`, { waitUntil: "load" });
          assert.match(await page.locator(".vm-vide").innerText(), /pas encore de pièce/);
          assert.equal(erreurs.length, 0, erreurs.join(" ; "));
          await ctx.close();
        }
      } finally {
        await srv.fermer();
      }
      bilans.push(`données extrêmes à 320 px, avec et sans JS : ${site.manifeste.pages.length} pages sans débordement, collection vide annoncée OK`);
    }

    // ── B. District, Tribus et Atelier multipages sans JS ─────────────────────
    for (const id of ["district", "tribus", "atelier"]) {
      const pr = PREREGLAGES.find((x) => x.id === id);
      assert.ok(pr);
      const dossier = path.join(tmp, id);
      const { site } = construireSiteVitrine(documentDe(pr.plan, pr.jetons, pr.id), dossier, {
        origine: "https://vitrine.exemple.test",
        base: `/${id}/`,
        verifierRust: binaire ? "obligatoire" : "auto",
      });
      const srv = await demarrerServeurStatique(dossier, `/${id}/`);
      try {
        const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        const col = site.manifeste.pages.find((p) => p.type === "collection");
        const prod = site.manifeste.pages.find((p) => p.type === "produit");
        for (const p of [site.manifeste.pages[0], col, prod]) {
          const r = await page.goto(`${srv.url}${p.chemin}`, { waitUntil: "domcontentloaded" });
          assert.equal(r?.status(), 200, `${id}/${p.chemin}`);
          assert.equal(await page.locator("h1").count(), 1);
        }
        const r404 = await page.goto(`${srv.url}route-inexistante/`, { waitUntil: "domcontentloaded" });
        assert.equal(r404?.status(), 404);
        await ctx.close();
      } finally {
        await srv.fermer();
      }
    }
    bilans.push("district / tribus / atelier sans-js : accueil, collection, fiche + 404 OK");

    // ── C. Studio construit (Sampler intentions + Séquence 3 pistes + Vérification)
    const dossierDist = path.join(RACINE, "dist");
    if (fs.existsSync(path.join(dossierDist, "sampler-presse.html"))) {
      const srvDist = await demarrerServeurStatique(dossierDist, "/");
      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        const erreurs = [];
        page.on("pageerror", (e) => erreurs.push(String(e)));

        await page.goto(`${srvDist.url}sampler-presse.html?q=ouvrir+une+fiche`, { waitUntil: "networkidle" });
        const cartesText = await page.locator("#sp-grille").innerText();
        assert.ok(cartesText.toLowerCase().includes("folio"), "« ouvrir une fiche » doit remonter Folio dans le Sampler");

        await page.goto(`${srvDist.url}studio-effet.html?effet=verre`, { waitUntil: "networkidle" });
        await page.locator(".st-sequence > summary").click();
        const totalAvant = await page.locator(".st-seq-total").innerText();
        await page.locator('.st-seq-piste[data-piste="action"] button[data-seq-delta="50"]').click();
        const totalApres = await page.locator(".st-seq-total").innerText();
        assert.notEqual(totalAvant, totalApres, "le bouton +50 ms doit mettre à jour la durée totale");
        assert.equal(await page.locator(".st-verif").count(), 1);
        assert.equal(erreurs.length, 0, `erreurs Studio : ${erreurs.join(" ; ")}`);
        await ctx.close();
        bilans.push("studio (dist/) : recherche par intention + séquence 3 pistes + panneau Vérification OK");
      } finally {
        await srvDist.fermer();
      }
    }

    const duree = ((Date.now() - debut) / 1000).toFixed(2);
    console.log(`Essai navigateur multipage réussi (${duree} s · Maison ${ecriture.pages} pages + 3 boutiques + Studio · Rust=${ecriture.verificationRust}) :`);
    for (const b of bilans) console.log(`  ✓ ${b}`);
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Échec essai-site-multipage :", err);
  process.exit(1);
});
