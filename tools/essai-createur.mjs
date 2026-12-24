#!/usr/bin/env node
/**
 * Presse — le Créateur au clavier : le focus survit à chaque redessin (calques, inspecteur, pages).
 *
 *   npm run build && npm run essai:createur [-- --dossier dist]
 *
 * Chaque modification réécrit le HTML des listes. Après chaque geste, le focus doit être sur l'élément attendu, jamais
 * sur <body>. Les calques n'ont qu'un arrêt de Tab et aucun bouton dans leurs options.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const i = process.argv.indexOf("--dossier");
const srv = await demarrerServeurStatique(i < 0 ? "dist" : process.argv[i + 1], "/");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const echecs = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => echecs.push(`erreur de page : ${e.message}`));
  await page.goto(`${srv.url}createur.html`);
  await page.waitForFunction(() => window.__createur);

  const calque = (n) => page.locator("[data-layer]").nth(n);
  const touche = (...t) => async () => {
    for (const k of t) await page.keyboard.press(k);
  };
  const sur = (selecteur) => async () => {
    await page.locator(selecteur).first().focus();
    await page.keyboard.press("Enter");
  };
  /** Où est le focus : `calque 2/11 choisi`, `élément 1/3`, sinon le bouton. */
  const ou = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      const rang = (q) => `${[...document.querySelectorAll(q)].indexOf(a.closest(q))}/${document.querySelectorAll(q).length}`;
      if (a.matches("[data-layer]")) return `calque ${rang("[data-layer]")}${a.getAttribute("aria-selected") === "true" ? " choisi" : ""}${/masqué/.test(a.textContent) ? " masqué" : ""}`;
      if (a.matches(".cr-item")) return `élément ${rang(".cr-item")}`;
      const { bop, iop, page: p, crRtab } = a.dataset;
      return (bop && `bloc:${bop}`) || (iop && `${iop} ${rang(".cr-item")}`) || (p && `page ${rang("[data-page]")}`) || (crRtab && `onglet ${crRtab}`) || a.tagName.toLowerCase() + (a.hasAttribute("data-new") ? ":bibliothèque" : "");
    });

  const n = await calque(0).evaluate((e) => e.parentElement.children.length);
  const gestes = [
    ["clic sur un calque", () => calque(2).click(), `calque 2/${n} choisi`],
    ["flèche bas", touche("ArrowDown"), `calque 3/${n} choisi`],
    ["Alt + haut", touche("Alt+ArrowUp"), `calque 2/${n} choisi`],
    ["M : masquer", touche("m"), `calque 2/${n} choisi masqué`],
    ["M : afficher", touche("m"), `calque 2/${n} choisi`],
    ["Ctrl + D", touche("Control+d"), `calque 3/${n + 1} choisi`],
    ["Suppr", touche("Delete"), `calque 3/${n} choisi`],
    ["Ctrl + Z", touche("Control+z"), `calque 4/${n + 1} choisi`],
    ["Échap", touche("Escape"), `calque 4/${n + 1}`],
    ["masquer dans l'inspecteur", async () => (await calque(1).click(), await sur("[data-bop=oeil]")()), "bloc:oeil"],
    ["+ Ajouter un bloc", sur("[data-cr-tab-go]"), "button:bibliothèque"],
    ["choisir un bloc", touche("Enter"), `calque 2/${n + 2} choisi`],
    ["descendre un lien", async () => (await calque(0).click(), await sur("[data-item='0'] [data-iop=down]")()), "down 1/3"],
    ["Suppr sur un lien", touche("Delete"), "élément 1/2"],
    ["ajouter un lien", sur("[data-iadd]"), "élément 2/3"],
    ["changer de page", async () => (await page.click("[data-cr-addpage]"), await sur("[data-page]")()), "page 0/2"],
    ["supprimer une page", async () => (await page.locator("[data-page]").nth(1).click(), await sur("[data-pop=del]")()), "onglet block"],
  ];
  for (const [nom, geste, attendu] of gestes) {
    try {
      await geste();
      assert.equal(await ou(), attendu);
    } catch (e) {
      echecs.push(`${nom} : focus sur « ${await ou()} », attendu « ${attendu} »${e.code === "ERR_ASSERTION" ? "" : ` (${e.message.split("\n")[0]})`}`);
    }
  }
  const liste = page.locator("[data-cr-layers]");
  const arrets = await liste.evaluate((l) => [...l.querySelectorAll("*")].filter((e) => e.tabIndex >= 0).length);
  if (arrets !== 1) echecs.push(`les calques ont ${arrets} arrêts de Tab, un seul attendu`);
  if (await liste.locator("button, a, input").count()) echecs.push("un calque contient un bouton : les lecteurs d'écran ne le voient pas dans une option");
  console.log(echecs.length ? `✗ Créateur au clavier\n  ${echecs.join("\n  ")}` : `✓ Créateur au clavier : ${gestes.length} gestes, le focus suit`);
} finally {
  await browser.close();
  await srv.fermer();
}
process.exit(echecs.length ? 1 : 0);
