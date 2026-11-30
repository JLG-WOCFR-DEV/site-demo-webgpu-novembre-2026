/** Sur le build : node tools/visual/folio-interactions.mjs (PW_CHROMIUM peut désigner Chrome). */
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";

const serveur = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let navigateur;
try {
  navigateur = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  const page = await navigateur.newPage({ viewport: { width: 900, height: 900 } });
  const erreurs = [];
  page.on("pageerror", e => erreurs.push(e.message));
  await page.goto(`http://127.0.0.1:${serveur.httpServer.address().port}/folio.html`);
  const folio = page.locator(".folio-pret");
  await folio.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const bouton = nom => folio.getByRole("button", { name: nom, exact: true });
  const piste = folio.locator("[data-folio-piste]");
  const compteur = folio.locator("output");

  // Un deuxième filtre arrive exactement au milieu de l'entrée d'un tirage.
  await bouton("Grille").click();
  await bouton("Baie").click();
  const reprise = await folio.evaluate(el => {
    const cliquer = nom => [...el.querySelectorAll(".folio-filtres button")].find(b => b.textContent === nom)
      .dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    cliquer("Tout");
    const carte = el.querySelector('figure[data-folio-famille="Reliefs"]');
    const entree = carte.getAnimations()[0];
    entree.pause();
    entree.currentTime = 55;
    const avant = carte.getBoundingClientRect(), opacite = Number(getComputedStyle(carte).opacity);
    cliquer("Reliefs");
    const suite = carte.getAnimations()[0];
    suite.pause();
    suite.currentTime = 0;
    const apres = carte.getBoundingClientRect();
    return { opacite, reprise: Number(getComputedStyle(carte).opacity), dx: apres.left - avant.left, dy: apres.top - avant.top };
  });
  assert.ok(reprise.opacite > 0 && reprise.opacite < 1);
  assert.ok(Math.abs(reprise.opacite - reprise.reprise) < 0.01);
  assert.ok(Math.abs(reprise.dx) < 1 && Math.abs(reprise.dy) < 1);
  assert.equal(await piste.locator("figure:visible").count(), 3);
  await bouton("Tout").click();

  // Une pression pendant le lancer arrête le rail. Un clic ultérieur ouvre toujours l'image.
  await bouton("Bande").click();
  await bouton("Image suivante").focus();
  await page.keyboard.press("Home");
  const cadre = await piste.boundingBox();
  const y = cadre.y + 50;
  await page.mouse.move(cadre.x + cadre.width * .85, y);
  await page.mouse.down();
  await page.mouse.move(cadre.x + cadre.width * .4, y, { steps: 6 });
  await page.mouse.up();
  await page.mouse.down();
  const avantAppui = await piste.evaluate(el => el.scrollLeft);
  await page.waitForTimeout(90);
  assert.equal(await piste.evaluate(el => el.scrollLeft), avantAppui);
  await page.mouse.up();
  assert.equal(await folio.getAttribute("data-folio"), "bande");
  assert.equal(await piste.evaluate(el => el.scrollLeft), avantAppui);
  await page.mouse.click(cadre.x + cadre.width * .4, y);
  assert.equal(await folio.getAttribute("data-folio"), "album");

  // Deux feuilletages rapides gardent la transparence déjà peinte de la photo intermédiaire.
  await bouton("Le pont rouge").focus();
  await page.keyboard.press("Enter");
  const fondu = await folio.evaluate(el => {
    const suivant = el.querySelector(".folio-navigation button:last-child");
    const avancer = () => suivant.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    avancer();
    const photo = el.querySelector("figure:not([hidden]) img");
    const animation = photo.getAnimations()[0];
    animation.pause();
    animation.currentTime = 45;
    const avant = Number(getComputedStyle(photo).opacity);
    avancer();
    const copies = el.querySelectorAll(".folio-sortante");
    return { avant, apres: Number(copies[0].getAnimations()[0].effect.getKeyframes()[0].opacity), nombre: copies.length };
  });
  assert.equal(fondu.nombre, 2);
  assert.ok(fondu.avant > 0 && fondu.avant < 1 && Math.abs(fondu.avant - fondu.apres) < 0.01);
  await page.waitForFunction(() => !document.querySelector(".folio-sortante"));

  await bouton("Yosemite").focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "L’île");
  assert.equal(await compteur.innerText(), "04 / 06");
  assert.equal(await folio.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await page.keyboard.press("Enter");
  assert.equal(await compteur.innerText(), "04 / 06");
  await bouton("Reliefs").click();
  assert.equal(await piste.locator("figure:visible h2").innerText(), "La ligne d’eau");
  await bouton("Image suivante").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Image précédente");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await compteur.innerText(), "02 / 03");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await bouton("Grille").click();
  await bouton("Tout").click();
  assert.ok(await folio.evaluate(el => el.getAnimations({ subtree: true }).every(a =>
    a.effect.getKeyframes().every(k => !k.transform || k.transform === "none"))));
  assert.deepEqual(erreurs, []);
  console.log("Folio : filtres interrompus, reprise du lancer, feuilletage rapide, focus et mouvement réduit vérifiés.");
} finally {
  await navigateur?.close();
  await serveur.close();
}
