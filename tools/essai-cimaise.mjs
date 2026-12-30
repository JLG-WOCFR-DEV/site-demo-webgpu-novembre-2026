#!/usr/bin/env node
/**
 * Presse — la cimaise (cimaise.html) dans Chrome : vignettes, main, molette, clavier, doigt, pincement, mouvement réduit, et
 * chaque réglage appliqué en direct.
 *
 *   npm run build && npm run essai:cimaise [-- --dossier dist]
 */
import "./carte.mjs"; // prend son tour : gpu essai
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const i = process.argv.indexOf("--dossier");
const srv = await demarrerServeurStatique(i < 0 ? "dist" : process.argv[i + 1], "/");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const echecs = [];

async function ouvrir(nom, salle, options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => echecs.push(`${nom} : ${e.message}`));
  await page.goto(`${srv.url}cimaise.html#${salle}`);
  await page.waitForSelector(`#${salle}.cimaise-prete .cimaise-la`);
  return page;
}
const etat = (p, s) => p.evaluate((s) => window.__cimaises.get(s).etat(), s);
/** Attend la photo voulue, si on la dit, et le repos ; rend la photo choisie. Elle seule est visible, entière et nette. */
async function pose(p, s, voulue) {
  await p.waitForFunction(([s, v]) => { const e = window.__cimaises.get(s).etat(); return e.pose && (v === undefined || e.photo === v); }, [s, voulue], { timeout: 4000 }).catch(async () => assert.fail(`la photo ${voulue ?? ""} n'arrive pas (${JSON.stringify(await etat(p, s))})`));
  const e = await etat(p, s);
  const vues = await p.evaluate((s) => [...document.querySelectorAll(`#${s} .cimaise-photo`)].flatMap((im, k) => (getComputedStyle(im).visibility === "visible" ? [[k, im.style.transform + im.style.filter + im.style.clipPath + im.style.opacity]] : [])), s);
  assert.deepEqual(vues, [[e.photo, ""]], "une seule photo, à sa place");
  const m = await p.evaluate((s) => ({
    legende: [...document.querySelectorAll(`#${s} figcaption`)].findIndex((f) => f.classList.contains("cimaise-la")),
    vignette: [...document.querySelectorAll(`#${s} .cimaise-menu button`)].findIndex((b) => b.hasAttribute("aria-current")),
  }), s);
  assert.deepEqual(m, { legende: e.photo, vignette: e.photo }, "la légende et la vignette de la photo");
  return e.photo;
}
/** Le décalage horizontal ou vertical (%) de la photo k, dès qu'elle bouge. */
const decalage = (p, s, k) => p.waitForFunction(([s, k]) => Number.parseFloat(document.querySelectorAll(`#${s} .cimaise-photo`)[k].style.transform.split("(")[1] ?? "0"), [s, k], { polling: "raf" }).then((h) => h.jsonValue());
const vignette = (p, s, k) => p.locator(`#${s} .cimaise-menu button`).nth(k);
const milieu = async (p, s) => {
  const b = await p.locator(`#${s} .cimaise-scene`).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2, b.width, b.height];
};

const essais = {
  async "vignettes : de gauche à droite, retour, et changer d'avis en route"(nom) {
    const s = "figures", p = await ouvrir(nom, s);
    assert.equal(await pose(p, s), 0);
    await vignette(p, s, 4).click();
    assert.ok((await decalage(p, s, 4)) < 0, "la photo choisie entre par la gauche");
    assert.ok((await decalage(p, s, 0)) > 0, "l'ancienne sort par la droite");
    assert.equal(await pose(p, s), 4);
    await vignette(p, s, 1).click();
    assert.ok((await decalage(p, s, 1)) > 0, "en arrière, elle entre par la droite");
    for (const k of [6, 2, 9, 3, 3, 0]) {
      await vignette(p, s, k).click();
      await p.waitForTimeout(60);
    }
    assert.equal(await pose(p, s), 0, "le dernier choix gagne");
    await p.waitForFunction(() => /cogniet-1817\.webp$/.test(document.querySelector("#figures .cimaise-photo").src), null, { timeout: 4000 });
  },
  async "main et molette : tirer, relâcher trop tôt, un cran une photo"(nom) {
    const s = "figures", p = await ouvrir(nom, s);
    await pose(p, s);
    const [x, y, l] = await milieu(p, s);
    const tirer = async (dx, lent) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y, { steps: 10 });
      if (lent) await p.waitForTimeout(120);
      await p.mouse.up();
      return pose(p, s);
    };
    assert.equal(await tirer(l * 0.2, true), 0, "relâchée trop tôt, elle revient");
    assert.equal(await tirer(l * 0.7, true), 1, "tirée à droite : la suivante");
    assert.equal(await tirer(-l * 0.7, true), 0, "tirée à gauche : la précédente");
    assert.equal(await tirer(-l * 0.7, true), 11, "avant la première : la dernière");
    await p.mouse.move(x, y);
    await p.mouse.wheel(0, 100);
    await pose(p, s, 0);
    await p.waitForTimeout(250);
    await p.mouse.wheel(0, -100);
    await pose(p, s, 11);
  },
  async "clavier : flèches sans animation, focus, une seule étape de tabulation"(nom) {
    const s = "modernes", p = await ouvrir(nom, s);
    await pose(p, s);
    await vignette(p, s, 0).focus();
    await p.keyboard.press("ArrowRight");
    assert.deepEqual(await etat(p, s), { photo: 1, pose: true }, "tout de suite");
    await p.keyboard.press("ArrowDown");
    assert.equal(await pose(p, s), 3, "deux rangs : une ligne plus bas");
    await p.keyboard.press("End");
    assert.equal(await pose(p, s), 9);
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute("aria-label")), "Ruine au bord de la mer");
    await p.keyboard.press("Tab");
    assert.equal(await p.evaluate(() => document.activeElement.closest("figcaption")?.querySelector("h3").textContent), "Ruine au bord de la mer", "puis le lien de la légende");
  },
  async "chaque réglage : rien ne déborde, la photo reste dans sa case"(nom) {
    const s = "figures", p = await ouvrir(nom, s);
    await pose(p, s);
    const fautes = await p.evaluate(async () => {
      const el = document.querySelector("#figures"), c = window.__cimaises.get("figures"), r = [];
      for (const menu of ["gauche", "droite", "haut", "bas"]) for (const texte of ["gauche", "droite", "bas"]) for (const rangs of ["1", "3"]) for (const cadre of ["contenir", "couvrir"]) {
        Object.assign(el.dataset, { cimaiseMenu: menu, cimaiseTexte: texte, cimaiseRangs: rangs, cimaiseCadre: cadre });
        c.regler();
        const q = (x) => el.querySelector(x).getBoundingClientRect();
        const boite = el.getBoundingClientRect(), S = q(".cimaise-scene"), M = q(".cimaise-menu"), T = q(".cimaise-la"), P = q(".cimaise-photo[style]");
        const couvre = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        const dedans = [S, M, T].every((b) => b.left >= boite.left - 1 && b.top >= boite.top - 1 && b.right <= boite.right + 1 && b.bottom <= boite.bottom + 1);
        if (!dedans || couvre(S, M) || couvre(S, T) || couvre(M, T) || S.width < 300 || S.height < 200 || Math.abs(P.width - S.width) > 1 || Math.abs(P.height - S.height) > 1) r.push([menu, texte, rangs, cadre].join(" "));
      }
      return r;
    });
    assert.deepEqual(fautes, []);
    for (const effet of ["glisse", "rideau", "profondeur", "fondu"]) for (const sens of ["gauche-droite", "bas-haut"]) {
      await p.evaluate(([effet, sens]) => {
        const el = document.querySelector("#figures"), c = window.__cimaises.get("figures");
        Object.assign(el.dataset, { cimaise: effet, cimaiseSens: sens, cimaiseDuree: "0.3" });
        c.regler();
        c.avancer(1, true);
      }, [effet, sens]);
      await pose(p, s);
    }
  },
  async "au doigt, sur un téléphone"(nom) {
    const s = "figures", p = await ouvrir(nom, s, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await pose(p, s);
    // Avant le glissé : après des touches envoyées par CDP, Chrome ne rend plus de « click » (même à un bouton nu).
    await vignette(p, s, 3).tap();
    await pose(p, s, 3);
    const cdp = await p.context().newCDPSession(p);
    const [x, y] = await milieu(p, s);
    const doigt = (type, px) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: px === undefined ? [] : [{ x: px, y }] });
    await doigt("touchStart", x - 80);
    for (let k = 1; k <= 8; k++) await doigt("touchMove", x - 80 + k * 20);
    await doigt("touchEnd");
    await pose(p, s, 4); // un coup de doigt vers la droite avance
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  },
  async "pincer agrandit la page, sans changer de photo"(nom) {
    for (const s of ["figures", "modernes"]) {
      const p = await ouvrir(nom, s, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const cdp = await p.context().newCDPSession(p);
      const [x, y] = await milieu(p, s);
      const doigts = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) });
      const echelle = () => p.evaluate(() => visualViewport.scale);
      // Le premier doigt se pose et bouge un peu avant le second.
      await doigts("touchStart", [[x - 30, y - 30]]);
      await doigts("touchMove", [[x - 34, y - 34]]);
      await doigts("touchStart", [[x - 34, y - 34], [x + 30, y + 30]]);
      for (let k = 1; k <= 10; k++) await doigts("touchMove", [[x - 34 - k * 5, y - 34 - k * 5], [x + 30 + k * 5, y + 30 + k * 5]]);
      await doigts("touchEnd", []);
      assert.ok((await echelle()) > 1.5, `${s} : la page s'agrandit (${await echelle()})`);
      assert.equal(await pose(p, s), 0, "pincer garde la photo");
      // Page agrandie : un doigt la déplace, il ne tourne pas les photos.
      const lieu = () => p.evaluate(() => [visualViewport.offsetLeft, visualViewport.offsetTop]);
      const avant = await lieu();
      await doigts("touchStart", [[250, 400]]);
      for (let k = 1; k <= 10; k++) await doigts("touchMove", [[250 - k * 12, 400 - k * 12]]);
      await doigts("touchEnd", []);
      assert.equal(await pose(p, s), 0, "agrandie, le doigt ne tourne pas les photos");
      assert.notDeepEqual(await lieu(), avant, "agrandie, le doigt déplace la page");
    }
  },
  async "téléphone couché : toute la légende s'atteint"(nom) {
    for (const s of ["figures", "paysages", "lumiere", "modernes"]) {
      const p = await ouvrir(nom, s, { viewport: { width: 844, height: 360 }, hasTouch: true, isMobile: true });
      const cachees = await p.evaluate((s) => [...document.querySelectorAll(`#${s} .cimaise-legende`)].flatMap((l) => {
        l.scrollTop = 0;
        const haut = l.getBoundingClientRect().top;
        return [...l.children].some((e) => e.getBoundingClientRect().top < haut) ? [l.querySelector("h3").textContent] : [];
      }), s);
      assert.deepEqual(cachees, [], `${s} : rien au-dessus du début`);
    }
  },
  async "mouvement réduit : un fondu, sans glisser ni flou"(nom) {
    const s = "figures", p = await ouvrir(nom, s, { reducedMotion: "reduce" });
    await vignette(p, s, 2).click();
    await p.waitForTimeout(50);
    const styles = await p.evaluate(() => [...document.querySelectorAll("#figures .cimaise-photo[style]")].map((e) => e.style.transform + e.style.filter));
    assert.ok(styles.every((v) => !/blur/.test(v) && (!v || /\(0%\) scale\(1\)/.test(v))), styles.join(" | "));
    assert.equal(await pose(p, s), 2);
  },
  async "salles : le menu, Retour, et le bouton Studio mène à l'effet"(nom) {
    const p = await ouvrir(nom, "figures");
    await p.click("[data-salle='lumiere']");
    await vignette(p, "lumiere", 5).click();
    assert.equal(await pose(p, "lumiere"), 5);
    await p.goBack();
    await p.waitForSelector("#figures:not([hidden])");
    assert.equal(await p.locator(".salle:visible").count(), 1);
    assert.match(await p.locator(".presse-dock a").getAttribute("href"), /effet=cimaise$/);
    assert.equal(await p.locator(".presse-studio-flottant").count(), 0);
  },
};

try {
  const debut = performance.now();
  await Promise.all(Object.entries(essais).map(async ([nom, f]) => {
    try {
      await f(nom);
      console.log(`  ✓ ${nom}`);
    } catch (e) {
      echecs.push(`${nom} : ${e.message.split("\n").slice(0, 3).join(" ")}`);
    }
  }));
  if (echecs.length) {
    console.error(`ÉCHEC cimaise (${echecs.length})\n${echecs.map((e) => `- ${e}`).join("\n")}`);
    process.exitCode = 1;
  } else console.log(`OK cimaise : ${Object.keys(essais).length} parcours en ${Math.round((performance.now() - debut) / 1000)} s.`);
} finally {
  await browser.close();
  await srv.fermer();
}
