#!/usr/bin/env node
/**
 * Presse — essai navigateur réel du Lot 25 (transition Maison réversible, barre d'achat collante,
 * geste tactile direct sur le tiroir de navigation, loupe suivie au doigt).
 *
 *   node tools/essai-lot25.mjs
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { fixtureMaison } from "../src/vitrine/site.ts";
import {
  compilerScriptBoutique,
  construireSiteVitrine,
  demarrerServeurStatique,
} from "../src/vitrine/site-disque.ts";

async function lancerNavigateur() {
  const args = ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"];
  try {
    return await chromium.launch({ channel: "chrome", headless: true, args });
  } catch {
    return await chromium.launch({ headless: true, args });
  }
}

/**
 * La loupe sous un vrai toucher (Input.dispatchTouchEvent) : un PointerEvent fabriqué ne passe pas par le défilement
 * du navigateur, donc ne verrait pas celui-ci reprendre le geste. Rend false sans carte graphique.
 */
async function essayerLoupe(browser, url, viewport, erreurs) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(url, { waitUntil: "networkidle" });
  await p.waitForSelector(".vitrine[data-v-prete]");
  if (!(await p.evaluate(async () => !!(await navigator.gpu?.requestAdapter())))) {
    await ctx.close();
    return false;
  }
  await p.locator("[data-vm-zoom]").tap();
  await p.waitForSelector("[data-vm-loupe] .vm-loupe");
  const mesure = () => p.evaluate(() => {
    const d = document.querySelector(".vm-zoom"), i = d.querySelector("img").getBoundingClientRect(), l = d.querySelector(".vm-loupe").getBoundingClientRect();
    return { image: { x: i.x, y: i.y, l: i.width, h: i.height }, x: l.x + l.width / 2, y: l.y + l.height / 2, deborde: d.scrollHeight - d.clientHeight };
  });
  const { image, deborde } = await mesure();
  const nom = `${viewport.width} × ${viewport.height}`;
  assert.ok(deborde <= 1, `${nom} : la photo tient dans la fenêtre, puisque le doigt n'y fait plus défiler (${deborde} px de trop)`);
  assert.ok(Math.abs(image.l / image.h - 3 / 4) < 0.02, `${nom} : proportions de la photo gardées (${image.l} × ${image.h})`);

  const cdp = await ctx.newCDPSession(p);
  const toucher = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  const enX = (t) => image.x + image.l * t, enY = (t) => image.y + image.h * t;
  for (const [sens, de, a] of [["vertical", [0.5, 0.3], [0.5, 0.7]], ["horizontal", [0.3, 0.5], [0.7, 0.5]]]) {
    await toucher("touchStart", enX(de[0]), enY(de[1]));
    for (let i = 1; i <= 16; i++) {
      await toucher("touchMove", enX(de[0] + ((a[0] - de[0]) * i) / 16), enY(de[1] + ((a[1] - de[1]) * i) / 16));
      await p.waitForTimeout(16);
    }
    await toucher("touchEnd");
    await p.waitForTimeout(100);
    const fin = await mesure();
    // La loupe reste dans la photo : sur une petite photo, son centre s'arrête avant le bord.
    const ecart = sens === "vertical" ? fin.y - enY(a[1]) : fin.x - enX(a[0]);
    assert.ok(Math.abs(ecart) <= 4, `${nom} : la loupe suit le doigt jusqu'au bout, geste ${sens} (écart ${Math.round(ecart)} px)`);
  }
  await ctx.close();
  return true;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "presse-lot25-"));
let srv;
let browser;

try {
  const script = await compilerScriptBoutique();
  const siteDir = path.join(tmp, "maison");
  const { document: docMaison, collections } = fixtureMaison();
  construireSiteVitrine(docMaison, siteDir, {
    origine: "http://127.0.0.1",
    base: "/maison/",
    collections,
    script,
  });

  srv = await demarrerServeurStatique(siteDir, "/maison/");
  browser = await lancerNavigateur();

  /* ── 1. Lot 25a : transition multipage réversible + interruption + barre collante ── */
  const ctxDesk = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctxDesk.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));

  await page.goto(`${srv.url}collections/hauts/`, { waitUntil: "networkidle" });
  await page.waitForSelector(".vitrine[data-v-prete]");

  // Attendre que la photo de la première carte soit décodée.
  const lienAlba = page.locator('.v-carte a[href*="/produits/alba/"]').first();
  await lienAlba.waitFor({ state: "visible" });
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll(".v-carte img")) {
      if (!img.complete) await img.decode().catch(() => {});
    }
  });

  // Clic pointeur → transition vers la vraie URL /produits/alba/
  await lienAlba.click();
  await page.waitForURL("**/produits/alba/");
  await page.waitForFunction(() => document.querySelector(".vitrine")?.dataset.vTransitionEtat === "repos");

  const etatFiche = await page.evaluate(() => {
    const h1 = document.querySelector("main h1")?.textContent?.trim();
    const copies = document.querySelectorAll("[data-v-copie-volante]").length;
    const actif = document.activeElement?.tagName;
    const collant = document.querySelector(".vm-achat-collant");
    const bouton = document.querySelector('form[data-v-achat] [type="submit"]');
    const boutonRect = bouton?.getBoundingClientRect();
    const boutonVisible = Boolean(boutonRect && boutonRect.top >= 0 && boutonRect.bottom <= window.innerHeight);
    const collantMasquee = collant?.hasAttribute("data-vm-masquee") ?? false;
    return { h1, copies, actif, boutonVisible, collantMasquee };
  });
  assert.match(etatFiche.h1 ?? "", /Alba/i, "Titre fiche Alba attendu");
  assert.equal(etatFiche.copies, 0, "Aucune copie volante résiduelle après aller");
  assert.equal(etatFiche.actif, "H1", "Focus posé sur H1 après aller");
  if (etatFiche.boutonVisible) {
    assert.equal(etatFiche.collantMasquee, true, "Barre collante masquée tant que le bouton principal est visible");
  }

  // Défilement en bas de fiche → la barre collante devient visible dès que le bouton principal sort de l'écran.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(120);
  const collantApresScroll = await page.evaluate(() => {
    const bouton = document.querySelector('form[data-v-achat] [type="submit"]');
    const r = bouton?.getBoundingClientRect();
    const visible = Boolean(r && r.bottom > 0 && r.top < window.innerHeight);
    const masquee = document.querySelector(".vm-achat-collant")?.hasAttribute("data-vm-masquee") ?? false;
    return { visible, masquee };
  });
  if (!collantApresScroll.visible) {
    assert.equal(collantApresScroll.masquee, false, "Barre collante visible quand le bouton principal est hors écran");
  }

  // Retour arrière → retour sur /collections/hauts/, zéro copie résiduelle.
  await page.goBack();
  await page.waitForURL("**/collections/hauts/");
  await page.waitForFunction(() => document.querySelector(".vitrine")?.dataset.vTransitionEtat === "repos");
  const etatRetour = await page.evaluate(() => ({
    copies: document.querySelectorAll("[data-v-copie-volante]").length,
    page: document.querySelector(".vitrine")?.dataset.vPage,
  }));
  assert.equal(etatRetour.copies, 0, "Aucune copie volante résiduelle après Retour");
  assert.equal(etatRetour.page, "collection");

  // Interruption en plein vol (clic puis Échap immédiat) → zéro copie résiduelle.
  await lienAlba.click();
  await page.waitForTimeout(80);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector(".vitrine")?.dataset.vTransitionEtat === "repos");
  const copiesApresEchap = await page.evaluate(() => document.querySelectorAll("[data-v-copie-volante]").length);
  assert.equal(copiesApresEchap, 0, "Aucune copie volante résiduelle après interruption Échap");

  await ctxDesk.close();

  /* ── 2. Lot 25b : geste tactile direct sur le tiroir de navigation (390 × 844) ── */
  const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const mob = await ctxMob.newPage();
  mob.on("pageerror", (e) => erreurs.push(e.message));

  await mob.goto(srv.url, { waitUntil: "networkidle" });
  await mob.waitForSelector(".vitrine[data-v-prete]");

  const burger = mob.locator("[data-v-ouvrir-tiroir]").first();
  await burger.click();
  await mob.waitForSelector("dialog[data-v-tiroir][open]");

  // Geste vertical dans le tiroir → doit préserver le défilement et ne pas fermer.
  await mob.evaluate(() => {
    const d = document.querySelector("dialog[data-v-tiroir]");
    const opts = (x, y) => ({ pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true });
    d.dispatchEvent(new PointerEvent("pointerdown", opts(150, 200)));
    d.dispatchEvent(new PointerEvent("pointermove", opts(152, 260)));
    d.dispatchEvent(new PointerEvent("pointermove", opts(154, 340)));
    d.dispatchEvent(new PointerEvent("pointerup", opts(154, 340)));
  });
  await mob.waitForTimeout(100);
  assert.equal(await mob.evaluate(() => document.querySelector("dialog[data-v-tiroir]")?.open), true, "Glisser vertical ne ferme pas le tiroir");

  // pointercancel en cours de geste horizontal → tiroir reste ouvert, aucun style résiduel.
  const apresCancel = await mob.evaluate(() => {
    const d = document.querySelector("dialog[data-v-tiroir]");
    const opts = (x, y) => ({ pointerId: 2, button: 0, clientX: x, clientY: y, bubbles: true });
    d.dispatchEvent(new PointerEvent("pointerdown", opts(260, 200)));
    d.dispatchEvent(new PointerEvent("pointermove", opts(180, 202)));
    d.dispatchEvent(new PointerEvent("pointercancel", opts(180, 202)));
    return { open: d.open, transform: d.style.transform, geste: d.dataset.vGeste ?? "" };
  });
  assert.equal(apresCancel.open, true, "pointercancel garde le tiroir ouvert");
  assert.equal(apresCancel.transform, "", "Aucun transform résiduel après pointercancel");
  assert.equal(apresCancel.geste, "", "Aucun data-v-geste résiduel après pointercancel");

  // Lancer court rapide vers la gauche → ferme le tiroir et rend le focus au burger.
  await mob.evaluate(() => {
    const d = document.querySelector("dialog[data-v-tiroir]");
    const opts = (x, y) => ({ pointerId: 3, button: 0, clientX: x, clientY: y, bubbles: true });
    d.dispatchEvent(new PointerEvent("pointerdown", opts(260, 200)));
    d.dispatchEvent(new PointerEvent("pointermove", opts(220, 200)));
    d.dispatchEvent(new PointerEvent("pointermove", opts(130, 200)));
    d.dispatchEvent(new PointerEvent("pointerup", opts(60, 200)));
  });
  await mob.waitForFunction(() => !document.querySelector("dialog[data-v-tiroir]")?.open, { timeout: 2500 });
  const focusApresLancer = await mob.evaluate(() => document.activeElement?.hasAttribute("data-v-ouvrir-tiroir") ?? false);
  assert.equal(focusApresLancer, true, "Focus restitué au bouton menu après fermeture au geste");

  // Réouverture puis fermeture par Échap → focus restitué.
  await burger.click();
  await mob.waitForSelector("dialog[data-v-tiroir][open]");
  await mob.keyboard.press("Escape");
  await mob.waitForFunction(() => !document.querySelector("dialog[data-v-tiroir]")?.open);
  const focusApresEchap = await mob.evaluate(() => document.activeElement?.hasAttribute("data-v-ouvrir-tiroir") ?? false);
  assert.equal(focusApresEchap, true, "Focus restitué au bouton menu après Échap");

  await ctxMob.close();

  /* ── 3. La loupe de la fiche suit le doigt, téléphone droit puis couché ── */
  const loupes = await Promise.all(
    [{ width: 390, height: 844 }, { width: 844, height: 390 }].map((v) => essayerLoupe(browser, `${srv.url}produits/alba/`, v, erreurs)),
  );
  assert.deepEqual(erreurs, [], `Erreurs JS inattendues : ${erreurs.join(" | ")}`);
  console.log("PASS Lot 25 (25a transition multipage + interruption + barre collante, 25b geste tiroir + pointercancel + Échap + focus)");
  console.log(loupes.every(Boolean) ? "PASS Loupe au doigt, téléphone droit et couché" : "NON VÉRIFIÉ Loupe au doigt : pas de WebGPU ici");
} finally {
  await browser?.close().catch(() => {});
  await srv?.fermer().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
