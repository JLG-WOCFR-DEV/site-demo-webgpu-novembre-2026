#!/usr/bin/env node
/**
 * Presse — la navigation entre pages d'une boutique exportée, sous des suites d'actions tirées au hasard.
 *
 *   npm run essai:navigation [-- --graine 7] [--suites 8] [--pas 14]
 *
 * Clics, doubles clics sur deux cartes, Retour, Avancer, Échap, défilement et lien d'évitement s'enchaînent sans attendre
 * la fin des transitions, sur un réseau aux délais inégaux. Une fois la page au repos, quoi qu'il se soit passé :
 *   - l'adresse, l'en-tête du document et le contenu désignent la même page ;
 *   - aucun lien de l'en-tête, du menu ou du pied ne mène à une page absente ;
 *   - il ne reste ni copie volante, ni photo cachée, ni titre transparent.
 * S'ajoutent des cas dirigés : Retour hors ligne, arrivée du vol sur la photo, double clic, accueil → fiche, filtres retrouvés.
 * Une suite en échec affiche sa graine : la relancer avec `--graine` rejoue la même.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { fixtureMaison } from "../src/vitrine/site.ts";
import { compilerScriptBoutique, construireSiteVitrine, demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const option = (nom, defaut) => {
  const i = process.argv.indexOf(`--${nom}`);
  return i < 0 ? defaut : Number(process.argv[i + 1]);
};
const suites = option("suites", 8);
const pas = option("pas", 14);
const graine = option("graine", 1);

/** Mulberry32 : la même graine rejoue la même suite. */
function hasard(g) {
  return () => {
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-navigation-"));
let srv;
let browser;

/** Attend que plus rien ne bouge : transition au repos et même page pendant 250 ms. */
async function auRepos(page) {
  let depuis = 0;
  let avant = "";
  for (const fin = Date.now() + 9000; Date.now() < fin; ) {
    const etat = await page
      .evaluate(() => {
        const v = document.querySelector(".vitrine[data-v-prete]");
        return document.readyState === "complete" && v?.dataset.vTransitionEtat === "repos" ? `${location.pathname}|${v.dataset.vPage}|${v.dataset.vId}` : "";
      })
      .catch(() => "");
    if (!etat || etat !== avant) depuis = Date.now();
    avant = etat;
    if (etat && Date.now() - depuis > 250) return;
    await page.waitForTimeout(40);
  }
  throw new Error(`la page ne se pose pas : ${page.url()}`);
}

async function verifier(page, pages) {
  const e = await page.evaluate(async () => {
    const attendu = new DOMParser().parseFromString(await (await fetch(location.href, { cache: "no-store" })).text(), "text/html");
    const v = document.querySelector(".vitrine");
    const w = attendu.querySelector(".vitrine");
    const chemin = (d) => new URL(d.querySelector("link[rel=canonical]")?.href ?? "x:").pathname;
    const caches = [...document.querySelectorAll("main img, main h1, main .vm-fiche-texte, main .vm-grille")].filter((x) => x.style.visibility || x.style.opacity || x.style.transform);
    return {
      page: [v.dataset.vPage, v.dataset.vId, document.title, chemin(document), document.querySelector("main h1")?.textContent.trim()],
      attendu: [w.dataset.vPage, w.dataset.vId, attendu.title, chemin(attendu), attendu.querySelector("main h1")?.textContent.trim()],
      copies: document.querySelectorAll("[data-v-copie-volante]").length,
      caches: caches.map((x) => x.outerHTML.slice(0, 80)),
      liens: [...document.querySelectorAll(".v-entete a[href], .v-pied a[href], main a[href]")].map((a) => new URL(a.href)).filter((u) => u.origin === location.origin).map((u) => u.pathname),
    };
  });
  assert.deepEqual(e.page, e.attendu, "l'adresse et le contenu désignent la même page");
  assert.equal(e.copies, 0, "copie volante oubliée");
  assert.deepEqual(e.caches, [], "élément resté caché ou déplacé");
  // Une photo de fiche mène à son fichier : ce n'est pas une page.
  const morts = [...new Set(e.liens)].filter((l) => !/\.(jpe?g|png|webp|avif|svg)$/.test(l) && !pages.has(l.replace(/index\.html$/, "")));
  assert.deepEqual(morts, [], "liens morts");
}

const actions = {
  carte: async (page, r, timeout = 300) => {
    const cartes = page.locator("main .v-carte a.v-carte-lien:visible");
    const n = await cartes.count();
    if (!n) return;
    const carte = cartes.nth(Math.floor(r() * n));
    await carte.evaluate((c) => c.scrollIntoView({ block: "nearest", behavior: "instant" }), null, { timeout });
    const boite = await carte.boundingBox({ timeout });
    if (boite) await page.mouse.click(boite.x + boite.width / 2, boite.y + Math.min(15, boite.height / 2));
  },
  deuxCartes: async (page, r) => {
    await actions.carte(page, r);
    await page.waitForTimeout(r() * 60);
    await actions.carte(page, r);
  },
  retour: (page) => page.evaluate(() => history.back()),
  retourDouble: (page) => page.evaluate(() => (history.back(), setTimeout(() => history.back(), 30))),
  avancer: (page) => page.evaluate(() => history.forward()),
  echap: (page) => page.keyboard.press("Escape"),
  defiler: (page, r) => page.evaluate((y) => scrollTo(0, y), Math.round(r() * 900)),
  evitement: (page) => page.evaluate(() => document.querySelector('a[href="#contenu"], .v-evitement, a[href^="#"]')?.click()),
};

try {
  const { document: doc, collections } = fixtureMaison();
  const dossier = path.join(tmp, "maison");
  construireSiteVitrine(doc, dossier, { origine: "http://127.0.0.1", base: "/maison/", collections, script: await compilerScriptBoutique() });
  srv = await demarrerServeurStatique(dossier, "/maison/");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const racine = new URL(srv.url).pathname;
  const manifeste = JSON.parse(fs.readFileSync(path.join(dossier, "manifeste.json"), "utf8"));
  const pages = new Set(manifeste.pages.map((p) => racine + p.chemin));
  const depart = `${srv.url}collections/hauts/`;
  const echecs = [];
  const nouvelle = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => echecs.push(`erreur de page : ${e.message}`));
    return page;
  };

  async function suite(g) {
    const r = hasard(g);
    const page = await nouvelle();
    // Des réponses qui se doublent : la dernière demandée n'est pas toujours la dernière reçue.
    await page.route(/\/(produits|collections)\/[^.]*$/, async (route) => {
      await new Promise((ok) => setTimeout(ok, r() < 0.3 ? 0 : r() * 350));
      await route.continue().catch(() => {});
    });
    const faites = [];
    const revenir = async () => !page.url().startsWith(srv.url) && (await page.goto(depart, { waitUntil: "load" }), true);
    try {
      await page.goto(depart, { waitUntil: "load" });
      await auRepos(page);
      for (let i = 0; i < pas; i++) {
        const x = r();
        const nom = x < 0.32 ? "carte" : x < 0.44 ? "deuxCartes" : x < 0.62 ? "retour" : x < 0.68 ? "retourDouble" : x < 0.77 ? "avancer" : x < 0.86 ? "echap" : x < 0.95 ? "defiler" : "evitement";
        faites.push(nom);
        // Une page remplacée pendant l'action (navigation du navigateur) n'est pas un échec.
        await actions[nom](page, r).catch(() => {});
        await page.waitForTimeout(r() < 0.5 ? r() * 120 : r() * 600);
        await revenir();
        if (i % 5 === 4) {
          await auRepos(page).catch(async (e) => {
            // Un Retour lent a quitté le site après le contrôle ci-dessus : on y revient, et tout recommence de là.
            if (!(await revenir())) throw e;
            await auRepos(page);
          });
          await verifier(page, pages);
        }
      }
      await auRepos(page);
      await verifier(page, pages);
    } catch (err) {
      echecs.push(`graine ${g}, après ${faites.join(" → ")} (${page.url().replace(srv.url, "")}) : ${err.message}`);
    } finally {
      await page.context().close();
    }
  }

  const cas = {
    async "Retour hors ligne"(page) {
      await page.goto(depart, { waitUntil: "networkidle" });
      await actions.carte(page, () => 0, 6000);
      await page.waitForURL("**/produits/**");
      await auRepos(page);
      await page.context().setOffline(true);
      await page.evaluate(() => history.back());
      await page.waitForURL("**/collections/hauts/");
      await auRepos(page);
      assert.equal(await page.evaluate(() => document.querySelector(".vitrine").dataset.vPage), "collection");
    },
    async "arrivée du vol sur la photo"(page) {
      await page.goto(depart, { waitUntil: "networkidle" });
      await page.evaluate(() => {
        window.__vol = [];
        const suivre = () => {
          const c = document.querySelector("[data-v-copie-volante]")?.getBoundingClientRect();
          if (c) window.__vol.push([c.x, c.y, c.width, c.height]);
          requestAnimationFrame(suivre);
        };
        suivre();
      });
      await actions.carte(page, () => 0, 6000);
      await page.waitForURL("**/produits/**");
      await auRepos(page);
      const { vol, photo } = await page.evaluate(() => {
        const i = document.querySelector(".vm-photo img");
        const b = i.getBoundingClientRect();
        const k = Math.min(b.width / i.naturalWidth, b.height / i.naturalHeight);
        const [w, h] = getComputedStyle(i).objectFit === "contain" ? [i.naturalWidth * k, i.naturalHeight * k] : [b.width, b.height];
        return { vol: window.__vol, photo: [b.x + (b.width - w) / 2, b.y + (b.height - h) / 2, w, h] };
      });
      assert.ok(vol.length > 2, `le vol a lieu (${vol.length} images)`);
      vol.at(-1).forEach((v, i) => assert.ok(Math.abs(v - photo[i]) < 2, `la copie finit sur la photo : ${vol.at(-1).map(Math.round)} / ${photo.map(Math.round)}`));
    },
    async "double clic : la fiche s'ouvre, pas sa photo"(page) {
      await page.goto(depart, { waitUntil: "networkidle" });
      const lien = page.locator("main .v-carte a.v-carte-lien").first();
      await lien.scrollIntoViewIfNeeded();
      const carte = await lien.boundingBox();
      const [x, y] = [carte.x + carte.width / 2, carte.y + Math.min(150, carte.height / 2)];
      await page.mouse.click(x, y);
      await page.waitForURL("**/produits/**");
      await page.mouse.down({ clickCount: 2 });
      await page.mouse.up({ clickCount: 2 });
      const zoom = () => page.evaluate(() => {
        const d = document.querySelector("dialog.vm-zoom");
        const i = d.querySelector("img");
        return d.open ? `ouvert, photo ${getComputedStyle(i).visibility}` : "fermé";
      });
      assert.equal(await zoom(), "fermé");
      // Un clic voulu, lui, agrandit la photo : même pendant son vol, où elle est cachée dans la page.
      await page.locator("[data-vm-zoom]").evaluate((a) => a.click());
      assert.equal(await zoom(), "ouvert, photo visible");
      await page.keyboard.press("Escape");
      await auRepos(page);
      await verifier(page, pages);
    },
    async "accueil → fiche"(page) {
      await page.goto(srv.url, { waitUntil: "networkidle" });
      const lien = page.locator("main .v-carte a.v-carte-lien").first();
      await lien.scrollIntoViewIfNeeded();
      await lien.click();
      await page.waitForURL("**/produits/**");
      await auRepos(page);
      await verifier(page, pages);
      assert.equal(await page.locator(".v-entete--sur-hero").count(), 0, "l'en-tête transparent reste sur l'accueil");
    },
    async "clavier et mouvement réduit suivent le lien"(page) {
      await page.goto(depart, { waitUntil: "networkidle" });
      await page.evaluate(() => (window.__meme = true));
      await page.locator("main .v-carte a.v-carte-lien").first().focus();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/produits/**");
      await auRepos(page);
      assert.equal(await page.evaluate(() => window.__meme), undefined, "une vraie navigation au clavier");
      await verifier(page, pages);
    },
    async "tri et défilement retrouvés"(page) {
      await page.goto(depart, { waitUntil: "networkidle" });
      const ordre = () => page.evaluate(() => [...document.querySelectorAll("main .v-carte")].map((c) => c.dataset.vProduit).join());
      const tri = page.locator("main select:visible").first();
      const avant = await ordre();
      const valeurs = await tri.locator("option").evaluateAll((os) => os.map((o) => o.value));
      for (const v of valeurs) {
        await tri.selectOption(v);
        if ((await ordre()) !== avant) break;
      }
      const trie = await ordre();
      assert.notEqual(trie, avant, "un tri change l'ordre");
      await page.evaluate(() => addEventListener("click", () => (window.__y = scrollY), true));
      await actions.carte(page, () => 0.7, 6000);
      await page.waitForURL("**/produits/**");
      await auRepos(page);
      await page.evaluate(() => history.back());
      await page.waitForURL("**/collections/hauts/");
      await auRepos(page);
      assert.equal(await ordre(), trie, "le tri est retrouvé");
      const [y, quitte] = await page.evaluate(() => [scrollY, window.__y]);
      assert.ok(quitte > 10 && Math.abs(y - quitte) < 3, `le défilement est retrouvé (${y} pour ${quitte})`);
    },
  };

  await Promise.all(
    Object.entries(cas).map(async ([nom, jouer]) => {
      const page = await nouvelle();
      await jouer(page).catch((e) => echecs.push(`${nom} : ${e.message}`));
      await page.context().close();
    }),
  );
  // Quatre suites à la fois : assez pour finir vite, sans affamer les minuteries de la page.
  const file = Array.from({ length: suites }, (_, i) => graine + i);
  await Promise.all(Array.from({ length: 4 }, async () => { while (file.length) await suite(file.shift()); }));

  if (echecs.length) {
    console.error(`ÉCHEC navigation (${echecs.length})\n- ${echecs.join("\n- ")}`);
    process.exitCode = 1;
  } else console.log(`OK navigation : ${Object.keys(cas).length} cas dirigés, ${suites} suites de ${pas} actions (graines ${graine} à ${graine + suites - 1}).`);
} finally {
  await browser?.close().catch(() => {});
  await srv?.fermer().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
