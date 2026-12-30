#!/usr/bin/env node
/**
 * Presse — essai navigateur réel du site multipage, des 4 boutiques et du Studio (Lots 11b, 12a, 15, 20).
 *
 *   npm run essai:multipage [-- --canal chrome]
 *
 * Construit les sites multipages dans un dossier temporaire, les valide via `presse-cli verifier-site`,
 * les sert sur des serveurs HTTP statiques stricts (sans redirection globale) et vérifie dans Chrome :
 *   0. Médias (Lot 23a) : chaque site copié ailleurs puis servi seul, sous / et sous /maison/, à 320 px (densité 2)
 *      et 1280 px (densité 1) : toutes les images se décodent, aucune ressource locale ne répond autre chose que 200 ;
 *   1. Maison sans JavaScript (accueil → collection → fiche Alba → Retour arrière ×2 + 404) ;
 *   2. Maison au clavier seul (Tab → #v-contenu, Entrée → Alba, double clic sans erreur) ;
 *   3. Maison en 320 px + mouvement réduit + sans WebGPU ;
 *   4. District, Tribus et Atelier multipages (accueil + collection + fiche sans JS + 404) ;
 *   4 bis. Maison avec les données extrêmes (src/vitrine/extremes.ts, skill break-ui) à 320 px, avec et sans
 *      JavaScript : aucune page ne déborde, aucun texte n'est rogné hors de l'écran, la collection vide le dit ;
 *   5. Si dist/ est construit : Sampler Studio (« ouvrir une fiche » → Folio) et Studio d'effet
 *      (panneau Séquence 3 pistes + Vérification, modification au clavier +50 ms).
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { rendreSiteCreateur } from "../src/createur/site.ts";
import { SITES_REFERENCE } from "../src/createur/sites-reference.ts";
import { documentDe } from "../src/vitrine/modele.ts";
import { PREREGLAGES } from "../src/vitrine/prereglages.ts";
import { fixtureExtremes } from "../src/vitrine/extremes.ts";
import { fixtureMaison } from "../src/vitrine/site.ts";
import {
  compilerScriptBoutique,
  construireSiteVitrine,
  demarrerServeurStatique,
  ecrireSiteAtomique,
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

/**
 * Ouvre chaque page d'un site et charge tout ce qu'elle peut demander : images (paresseuses comprises) et affiches
 * décodées, candidats de `srcset` non choisis et fichiers du manifeste demandés au serveur. Rend un bilan chiffré.
 */
async function controlerMedias(browser, dossier, base, manifeste) {
  const srv = await demarrerServeurStatique(dossier, base);
  const bilan = { images: 0, polices: 0, ressources: new Set(), fautes: [] };
  try {
    await Promise.all([{ width: 320, height: 800, dsf: 2 }, { width: 1280, height: 800, dsf: 1 }].map(async (vue) => {
      const ctx = await browser.newContext({ viewport: { width: vue.width, height: vue.height }, deviceScaleFactor: vue.dsf });
      const page = await ctx.newPage();
      let ici = "";
      page.on("response", (r) => { if (r.status() >= 400) bilan.fautes.push(`${ici} à ${vue.width} px : ${r.status()} ${r.url()}`); });
      page.on("requestfailed", (r) => {
        // Une vidéo interrompue par la navigation suivante n'est pas un échec.
        if (r.failure()?.errorText !== "net::ERR_ABORTED") bilan.fautes.push(`${ici} : ${r.failure()?.errorText} ${r.url()}`);
      });
      for (const p of manifeste.pages) {
        ici = p.chemin || "accueil";
        await page.goto(`${srv.url}${p.chemin}`, { waitUntil: "load" });
        const etat = await page.evaluate(async () => {
          const images = [...document.images];
          for (const i of images) i.loading = "eager";
          const affiches = [...document.querySelectorAll("video[poster]")].map((v) => Object.assign(new Image(), { src: v.poster }));
          const cassees = [];
          for (const i of [...images, ...affiches]) {
            try { await i.decode(); } catch { /* jugé sur naturalWidth */ }
            if (!i.naturalWidth) cassees.push(i.currentSrc || i.src);
          }
          await document.fonts.ready;
          const chargees = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")));
          return { n: images.length + affiches.length, cassees, chargees: [...chargees] };
        });
        bilan.images += etat.n;
        bilan.polices = Math.max(bilan.polices, etat.chargees.length);
        for (const c of etat.cassees) bilan.fautes.push(`${ici} à ${vue.width} px : image illisible ${c}`);
        for (const f of p.ressources.filter((x) => !/^(https?:)?\/\//.test(x))) bilan.ressources.add(f);
      }
      await ctx.close();
    }));
    for (const f of bilan.ressources) {
      const rep = await fetch(srv.url + f.split("/").map(encodeURIComponent).join("/"));
      const octets = (await rep.arrayBuffer()).byteLength;
      if (rep.status !== 200 || !octets) bilan.fautes.push(`${f} : ${rep.status}, ${octets} octets`);
      if (/octet-stream/.test(rep.headers.get("content-type") ?? "")) bilan.fautes.push(`${f} : type MIME inconnu`);
    }
  } finally {
    await srv.fermer();
  }
  return bilan;
}

/**
 * La boutique exportée marche (Lot 23b) : variante, rupture, zoom, un seul ajout, panier et focus, recherche, filtres ;
 * rien ne bouge au montage, même en retard ; et script bloqué, les commandes s'effacent et les liens restent.
 */
async function controlerBoutique(browser, url) {
  const ouvrir = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...o });
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    return { ctx, page, erreurs };
  };
  const pret = (page) => page.waitForFunction(() => document.querySelector(".vitrine")?.dataset.vPrete !== undefined);
  const nombre = (page) => page.locator(".v-entete [data-panier-nombre]").first().textContent().then(Number);
  const fiche = `${url}produits/alba/`;

  // Achat : tailles en rupture selon le coloris, refus sans taille, un clic = un article, le focus revient.
  {
    const { ctx, page, erreurs } = await ouvrir();
    await page.goto(fiche, { waitUntil: "load" });
    await pret(page);
    const taille = (t) => page.locator(`.vm-fiche-texte input[name=taille][value="${t}"]`);
    const valider = page.locator(".vm-fiche-texte .v-achat [type=submit]");
    assert.deepEqual([await taille("M").isDisabled(), await taille("L").isDisabled()], [false, true], "Alba en écru : L est épuisé");
    await page.locator('.vm-fiche-texte label[title="Encre"]').click();
    assert.equal(await valider.isDisabled(), true, "Alba en encre est épuisée : on ne peut pas l'acheter");
    await page.locator('.vm-fiche-texte label[title="Écru"]').click();
    await valider.click();
    assert.match(await page.locator(".v-achat-message").innerText(), /Choisissez une taille/);
    assert.equal(await nombre(page), 0);
    await page.locator(".vm-fiche-texte .v-taille", { hasText: "M" }).click();
    await valider.click();
    assert.equal(await nombre(page), 1, "un clic ajoute exactement un article");
    assert.equal(new URL(page.url()).search, "", "le formulaire n'est pas envoyé au serveur");

    const bouton = page.locator(".v-entete [data-v-ouvrir-panier]").first();
    await bouton.click();
    const panier = page.locator("dialog.v-panneau[open]");
    assert.match(await panier.innerText(), /Alba[\s\S]*Écru · M/);
    await page.keyboard.press("Escape");
    await panier.waitFor({ state: "detached" }).catch(() => {});
    assert.equal(await page.locator("dialog.v-panneau[open]").count(), 0);
    assert.equal(await bouton.evaluate((b) => b === document.activeElement), true, "le focus revient au bouton du panier");

    // Zoom, puis le clic modifié laissé au navigateur (la photo est un lien).
    await page.locator("[data-vm-zoom]").click();
    assert.equal(await page.locator(".vm-zoom[open] img").count(), 1);
    await page.locator("[data-vm-fermer-zoom]").click();
    assert.equal(await page.locator(".vm-zoom[open]").count(), 0);
    assert.equal(page.url(), fiche);

    // Le panier survit à la navigation et à la recharge directe ; l'accessoire et « Découvrir » mènent à de vraies pages.
    await page.reload({ waitUntil: "load" });
    await pret(page);
    assert.equal(await nombre(page), 1);
    assert.equal((await page.locator("h1").first().innerText()).trim(), "Alba");
    await page.locator("[data-v-ouvrir-recherche]").first().click();
    await page.keyboard.type("nacre");
    await page.locator('[role=option][data-produit="p02"]').click();
    await page.waitForURL("**/produits/nacre/");
    await page.goBack({ waitUntil: "load" });
    assert.equal(page.url(), fiche);

    // Collection : les filtres répondent, une carte mène à sa fiche.
    await page.goto(`${url}collections/hauts/`, { waitUntil: "load" });
    await pret(page);
    await page.locator(".vm-filtres summary").click();
    await page.locator('.vm-facettes input[name=taille][value="L"]').check();
    assert.deepEqual(await page.locator(".vm-grille > li").evaluateAll((ls) => ls.map((l) => l.dataset.vProduit)), ["p01"]);
    assert.deepEqual(erreurs, []);
    await ctx.close();
  }

  // Script en retard : le titre et la photo principale sont les mêmes nœuds avant et après, à la même place ; sur la
  // fiche, l'en-tête ne recouvre pas le fil d'Ariane.
  for (const [chemin, photo] of [["produits/alba/", ".vm-photo img"], ["", ".v-contenu img, .v-contenu video"]]) {
    const { ctx, page, erreurs } = await ouvrir();
    let lacher;
    const attente = new Promise((ok) => { lacher = ok; });
    await page.route("**/scripts/boutique.js", async (route) => { await attente; await route.continue(); });
    await page.goto(url + chemin, { waitUntil: "commit" });
    await page.locator(photo).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const mesurer = () => page.evaluate((selecteur) => {
      const r = (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
      const lire = () => [document.querySelector("h1"), document.querySelector(selecteur)];
      window.__noeuds ??= lire();
      const fil = document.querySelector(".vm-fil");
      return {
        memes: lire().every((n, i) => n === window.__noeuds[i]), cadres: window.__noeuds.map(r),
        recouvert: fil ? document.querySelector(".v-entete").getBoundingClientRect().bottom > fil.getBoundingClientRect().top + 1 : false,
        pret: document.querySelector(".vitrine").dataset.vPrete !== undefined,
      };
    }, photo);
    const avant = await mesurer();
    assert.equal(avant.pret, false);
    assert.equal(avant.recouvert, false, "l'en-tête recouvre le fil d'Ariane");
    lacher();
    await pret(page);
    const apres = await mesurer();
    assert.equal(apres.memes, true, `${chemin || "accueil"} : le montage a reconstruit le titre ou la photo`);
    assert.deepEqual(apres.cadres, avant.cadres, `${chemin || "accueil"} : le montage déplace le titre ou la photo`);
    assert.deepEqual(erreurs, []);
    await ctx.close();
  }

  // Sans JavaScript, script introuvable, données introuvables : même page, sans commande morte, liens intacts.
  const cas = [
    ["sans JavaScript", { javaScriptEnabled: false }, null],
    ["script introuvable", {}, "**/scripts/boutique.js"],
    ["données introuvables", {}, "**/scripts/donnees.js"],
  ];
  await Promise.all(cas.map(async ([nom, options, bloquer]) => {
    for (const width of [320, 1280]) {
      const { ctx, page } = await ouvrir({ ...options, viewport: { width, height: 800 } });
      if (bloquer) await page.route(bloquer, (route) => route.abort());
      for (const chemin of ["", "collections/hauts/", "produits/alba/"]) {
        await page.goto(url + chemin, { waitUntil: "load" });
        if (bloquer) await page.waitForFunction(() => document.documentElement.dataset.vInerte !== undefined);
        const visibles = await page.locator("button, select, input, textarea").evaluateAll((els) => els.filter((b) => b.checkVisibility({ visibilityProperty: true }) && !b.closest(".v-mega-item, .v-nav-item--mega")).map((b) => b.outerHTML.slice(0, 90)));
        assert.deepEqual(visibles, [], `${nom}, ${chemin || "accueil"} à ${width} px : commande sans effet visible`);
        const menu = await page.locator('.v-entete a[href*="collections/"]').evaluateAll((els) => els.filter((a) => a.checkVisibility({ visibilityProperty: true })).length);
        assert.ok(menu > 0, `${nom}, ${chemin || "accueil"} à ${width} px : aucun chemin vers une collection`);
        const pose = await page.evaluate(() => {
          const entete = document.querySelector(".v-entete");
          const titre = document.querySelector("main h1").getBoundingClientRect();
          return { dessus: Math.round(document.querySelector("main").getBoundingClientRect().top - entete.getBoundingClientRect().bottom), fond: getComputedStyle(entete).backgroundColor, marge: Math.round(titre.left) };
        });
        assert.ok(pose.dessus >= -1, `${nom}, ${chemin || "accueil"} à ${width} px : l'en-tête passe sous le contenu (${pose.dessus} px)`);
        assert.doesNotMatch(pose.fond, /, 0\)$/, `${nom}, ${chemin || "accueil"} à ${width} px : en-tête sans fond`);
        assert.ok(pose.marge >= 16, `${nom}, ${chemin || "accueil"} à ${width} px : titre à ${pose.marge} px du bord`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${nom}, ${chemin || "accueil"} à ${width} px : déborde`);
      }
      assert.match(await page.locator(".vm-fiche-texte").innerText(), /Alba[\s\S]*180[\s\S]*lin lavé/);
      assert.equal(await page.locator(".v-sans-script").isVisible(), true);
      await page.locator(".vm-photo").click();
      await page.waitForURL("**/boutique/*.jpg");
      await ctx.close();
    }
  }));
}

async function main() {
  const debut = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-essai-multipage-"));
  const binaire = trouverBinairePresseCli();
  const [browser, script] = await Promise.all([lancerNavigateur(), compilerScriptBoutique()]);
  const bilans = [];

  try {
    // Les parties ne partagent que le navigateur et le dossier temporaire : elles tournent en même temps.
    let ecriture;
    // ── A. Fixture Maison 4 pages ─────────────────────────────────────────────
    const partieMaison = async () => {
      const dossierMaison = path.join(tmp, "maison");
      const { document: docMaison, collections } = fixtureMaison();
      ({ ecriture } = construireSiteVitrine(docMaison, dossierMaison, {
        origine: "https://maison.exemple.test",
        base: "/maison/",
        collections,
        verifierRust: binaire ? "obligatoire" : "auto",
        script,
      }));

      // 0. Le dossier se suffit : copié ailleurs, servi seul, sous deux bases.
      {
        const construits = [["/maison/", path.join(tmp, "maison")], ["/", path.join(tmp, "maison-racine")]];
        construireSiteVitrine(docMaison, construits[1][1], { origine: "https://maison.exemple.test", base: "/", collections, verifierRust: binaire ? "obligatoire" : "auto", script });
        await Promise.all(construits.map(async ([base, source]) => {
          const copie = path.join(tmp, "ailleurs", base === "/" ? "racine" : "maison");
          fs.cpSync(source, copie, { recursive: true });
          const manifeste = JSON.parse(fs.readFileSync(path.join(copie, "manifeste.json"), "utf8"));
          const m = await controlerMedias(browser, copie, base, manifeste);
          assert.deepEqual(m.fautes, []);
          assert.ok(m.images >= 80 && m.polices >= 2, `${m.images} images, ${m.polices} polices`);
          // Témoin : sans une image, le contrôle doit se plaindre (sinon il ne prouve rien).
          fs.rmSync(path.join(copie, "boutique/campagne-1000.jpg"));
          fs.rmSync(path.join(copie, "boutique/campagne.jpg"));
          assert.ok((await controlerMedias(browser, copie, base, manifeste)).fautes.some((f) => f.includes("campagne")));
          bilans.push(`maison copiée ailleurs, sous ${base} : ${m.images} images décodées (320 et 1280 px), ${m.ressources.size} ressources en 200, ${m.polices} polices OK`);
        }));
      }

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

        // 4. La boutique activée, et ses replis.
        await controlerBoutique(browser, srvMaison.url);
        bilans.push("boutique activée : variantes, rupture, un seul ajout, focus rendu, zoom, recherche, filtres ; script en retard sans rien déplacer ; sans script, script ou données absents : aucune commande morte OK");
      } finally {
        await srvMaison.fermer();
      }
    };

    // ── A bis. Données extrêmes à 320 px (avec et sans JavaScript) ───────────────
    const partieExtremes = async () => {
      {
        const dossier = path.join(tmp, "extremes");
        const { document: docX, collections: colsX } = fixtureExtremes();
        const { site } = construireSiteVitrine(docX, dossier, {
          origine: "https://maison.exemple.test",
          base: "/extremes/",
          collections: colsX,
          script,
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
        const m = await controlerMedias(browser, dossier, "/extremes/", site.manifeste);
        assert.deepEqual(m.fautes, []);
        bilans.push(`données extrêmes à 320 px, avec et sans JS : ${site.manifeste.pages.length} pages sans débordement, collection vide annoncée OK`);
      }
    };

    // ── B. District, Tribus et Atelier multipages sans JS ─────────────────────
    const partieBoutiques = async () => {
      await Promise.all(["maison", "district", "tribus", "atelier"].map(async (id) => {
        const pr = PREREGLAGES.find((x) => x.id === id);
        assert.ok(pr);
        const dossier = path.join(tmp, `boutique-${id}`);
        const { site, ecriture: ecrit } = construireSiteVitrine(documentDe(pr.plan, pr.jetons, pr.id), dossier, {
          origine: "https://vitrine.exemple.test",
          base: `/${id}/`,
          script,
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
          const m = await controlerMedias(browser, dossier, `/${id}/`, site.manifeste);
          assert.deepEqual(m.fautes, [], id);
          bilans.push(`${id} : ${site.manifeste.pages.length} pages, ${m.images} images décodées, ${ecrit.fichiers} fichiers, ${(ecrit.octets / 1048576).toFixed(1)} Mo`);
          const r404 = await page.goto(`${srv.url}route-inexistante/`, { waitUntil: "domcontentloaded" });
          assert.equal(r404?.status(), 404);
          await ctx.close();
        } finally {
          await srv.fermer();
        }
      }));
      bilans.push("maison / district / tribus / atelier sans-js : accueil, collection, fiche + 404 OK");
    };

    // ── B bis. Les cinq sites du Créateur : leurs images, sous leur base ────────
    const partieCreateur = async () => {
      await Promise.all(SITES_REFERENCE.map(async (modele) => {
        const dossier = path.join(tmp, `createur-${modele.id}`);
        const rendu = rendreSiteCreateur(modele.construire(), { origine: "https://creation.exemple.test", base: `/${modele.id}/` });
        ecrireSiteAtomique(rendu, dossier, { verifierRust: binaire ? "obligatoire" : "auto" });
        assert.deepEqual((await controlerMedias(browser, dossier, `/${modele.id}/`, rendu.manifeste)).fautes, [], modele.id);
      }));
      bilans.push(`Créateur : ${SITES_REFERENCE.length} sites, toutes les images décodées OK`);
    };

    // ── C. Studio construit (Sampler intentions + Séquence 3 pistes + Vérification)
    const partieStudio = async () => {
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
    };

    await Promise.all([partieMaison(), partieExtremes(), partieBoutiques(), partieCreateur(), partieStudio()]);

    const duree = ((Date.now() - debut) / 1000).toFixed(2);
    console.log(`Essai navigateur multipage réussi (${duree} s · Maison ${ecriture.pages} pages + 4 boutiques + 5 sites + Studio · Rust=${ecriture.verificationRust}) :`);
    for (const b of bilans.sort((x, y) => x.localeCompare(y, "fr"))) console.log(`  ✓ ${b}`);
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Échec essai-site-multipage :", err);
  process.exit(1);
});
