#!/usr/bin/env node
/**
 * Presse — les trois éditeurs (sites, diaporamas, boutiques) au clavier : le focus survit à chaque redessin.
 *
 *   npm run build && npm run essai:createur [-- --dossier dist]
 *
 * Chaque modification réécrit le HTML des listes. Après chaque geste, le focus doit être sur l'élément attendu, jamais
 * sur <body>. Une liste n'a qu'un arrêt de Tab pour ses lignes, et une option de liste ne contient aucun bouton.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

const i = process.argv.indexOf("--dossier");
const srv = await demarrerServeurStatique(i < 0 ? "dist" : process.argv[i + 1], "/");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const echecs = [];

async function ouvrir(adresse) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => echecs.push(`erreur de page : ${e.message}`));
  page.on("dialog", (d) => d.accept());
  await page.goto(srv.url + adresse);
  const touche = (k) => () => page.keyboard.press(k);
  const sur = (selecteur) => async () => {
    await page.locator(selecteur).first().focus();
    await page.keyboard.press("Enter");
  };
  return { page, touche, sur };
}
/** Joue les gestes `[nom, geste, focus attendu]` ; `ou()` dit où est le focus. */
async function jouer(titre, gestes, ou) {
  for (const [nom, geste, attendu] of gestes) {
    let erreur = "";
    await geste().catch((e) => (erreur = ` (${e.message.split("\n")[0]})`));
    const vu = await ou();
    if (vu !== attendu || erreur) echecs.push(`${titre}, ${nom} : focus sur « ${vu} », attendu « ${attendu} »${erreur}`);
  }
  return gestes.length;
}

async function sites() {
  const { page, touche, sur } = await ouvrir("createur.html");
  await page.waitForFunction(() => window.__createur);
  const calque = (n) => page.locator("[data-layer]").nth(n);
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
  const total = await jouer("sites", gestes, ou);
  const liste = page.locator("[data-cr-layers]");
  const arrets = await liste.evaluate((l) => [...l.querySelectorAll("*")].filter((e) => e.tabIndex >= 0).length);
  if (arrets !== 1) echecs.push(`les calques ont ${arrets} arrêts de Tab, un seul attendu`);
  if (await liste.locator("button, a, input").count()) echecs.push("un calque contient un bouton : les lecteurs d'écran ne le voient pas dans une option");
  return total;
}

async function diaporamas() {
  const { page, touche, sur } = await ouvrir("diapo-createur.html?doc=diapo-demos.html");
  const diapo = (i) => page.locator("[data-dc-slides] .dc-slide").nth(i - 1);
  await diapo(1).waitFor();
  const choisir = (i) => diapo(i).locator("small").click();
  const element = (i) => page.locator("[data-dc-els-panel] button").nth(i);
  /** `diapo 3/16` (la choisie : `*`), `diapo … > down`, `section > fold`, sinon l'élément ou l'outil. */
  const ou = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      const op = a.dataset.op ? ` > ${a.dataset.op}` : "";
      if (a.closest(".dc-section")) return `section${op}`;
      const li = a.closest(".dc-slide");
      if (li) return `diapo ${Number(li.dataset.i) + 1}/${li.parentElement.querySelectorAll(".dc-slide").length}${li.getAttribute("aria-current") === "true" ? "*" : ""}${op}`;
      if (a.closest("[data-dc-els-panel]")) return `élément${a.getAttribute("aria-current") === "true" ? "*" : ""}`;
      return a.dataset.t ?? a.dataset.dcChamp ?? (a.hasAttribute("data-dc-redo") ? "rétablir" : a.tagName.toLowerCase());
    });
  const n = await page.locator("[data-dc-slides] .dc-slide").count();
  const total = await jouer(
    "diaporamas",
    [
      ["clic sur une diapo", () => choisir(3), `diapo 3/${n}*`],
      ["bas depuis une autre diapo", async () => (await diapo(6).focus(), await page.keyboard.press("ArrowDown")), `diapo 7/${n}*`],
      ["Alt + haut", touche("Alt+ArrowUp"), `diapo 6/${n}*`],
      ["Ctrl + D", touche("Control+d"), `diapo 7/${n + 1}*`],
      ["Suppr", touche("Delete"), `diapo 7/${n}*`],
      ["bouton Descendre", sur("[data-dc-slides] [aria-current=true] [data-op=down]"), `diapo 8/${n}* > down`],
      ["bouton Dupliquer", sur("[data-dc-slides] [aria-current=true] [data-op=dup]"), `diapo 9/${n + 1}* > dup`],
      ["Ctrl + Z", touche("Control+z"), `diapo 8/${n}* > dup`],
      ["commencer une section", async () => (await choisir(4), await sur("[data-dc-slides] [aria-current=true] [data-op=section]")()), "section > rename"],
      ["la nommer", touche("Enter"), "section > rename"],
      ["la replier", sur("[data-dc-slides] [data-op=fold]"), "section > fold"],
      ["la déplier", touche("Enter"), "section > fold"],
      ["renommer, puis cliquer ailleurs", async () => (await page.locator("[data-dc-slides] .dc-sec-name").first().dblclick(), await page.keyboard.type("Autre"), await choisir(2)), `diapo 2/${n}*`],
      ["écrire, puis cliquer un élément", async () => (await element(0).click(), await page.locator("[data-dc-champ=html]").click(), await page.keyboard.type("x"), await element(1).click()), "élément*"],
      ["le placer avant (le premier)", sur("[data-t=up]"), "down"],
      ["changer son départ", async () => (await page.locator("[data-t=step]").selectOption("monte"), await page.locator("[data-dc-champ=depart]").focus(), await page.locator("[data-dc-champ=depart]").selectOption("avec")), "depart"],
      ["le supprimer", sur("[data-t=del]"), "élément"],
      ["tout annuler", async () => (await page.locator("[data-dc-undo]").focus(), await page.evaluate(() => { for (const u = document.querySelector("[data-dc-undo]"); !u.disabled; ) u.click(); })), "rétablir"],
      ["quitter la trieuse", async () => (await sur("[data-dc-sorter]")(), await page.keyboard.press("Home"), await page.keyboard.press("Escape")), `diapo 7/${n}*`],
    ],
    ou,
  );
  const arrets = await page.locator("[data-dc-slides]").evaluate((l) => [...l.querySelectorAll(".dc-slide")].filter((e) => e.tabIndex >= 0).length);
  if (arrets !== 1) echecs.push(`les diapos ont ${arrets} arrêts de Tab, un seul attendu`);
  return total;
}

async function boutiques() {
  const { page, touche, sur } = await ouvrir("vitrine.html");
  await page.waitForFunction(() => window.editeur);
  const section = (i) => page.locator("#ve-liste [data-cle]").nth(i);
  const cliquer = (type) => page.locator("#ve-liste [data-action=choisir]", { hasText: type }).first().click();
  /** `section 4/10` (la choisie : `*`), `section … > masquer`, `volet 1/3 > bas` (`+` : ouvert), sinon l'id. */
  const ou = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      const li = a.closest("#ve-liste [data-cle]");
      if (li) return `section ${[...li.parentElement.children].indexOf(li)}/${li.parentElement.children.length}${li.getAttribute("aria-current") === "true" ? "*" : ""}${a === li ? "" : ` > ${a.dataset.action}`}`;
      const v = a.closest(".ins-element");
      if (v) return `volet ${v.dataset.rang}/${v.parentElement.querySelectorAll(".ins-element").length}${v.open ? "+" : ""}${a.dataset.listeAction ? ` > ${a.dataset.listeAction}` : ""}`;
      return a.id || a.dataset.prereglage || (a.matches(".ins-groupe > summary") ? "groupe" : a.tagName.toLowerCase());
    });
  const n = await page.locator("#ve-liste [data-cle]").count();
  const volet = (rang, action) => sur(`#ve-champs .ins-element[data-rang="${rang}"] [data-liste-action=${action}]`);
  const total = await jouer(
    "boutiques",
    [
      ["clic sur une section", () => cliquer("Nouveautés"), `section 4/${n}*`],
      ["Alt + bas", touche("Alt+ArrowDown"), `section 5/${n}*`],
      ["flèche bas", touche("ArrowDown"), `section 6/${n}`],
      ["M : masquer", touche("m"), `section 6/${n}`],
      ["Ctrl + D", touche("Control+d"), `section 7/${n + 1}*`],
      ["Suppr", touche("Delete"), `section 7/${n}*`],
      ["bouton Masquer", sur("#ve-liste [aria-current=true] [data-action=masquer]"), `section 7/${n}* > masquer`],
      ["descendre un élément ouvert", async () => (await cliquer("Services et réassurance"), await page.locator("#ve-champs .ins-element > summary").first().click(), await volet(0, "bas")()), "volet 1/4+ > bas"],
      ["le monter jusqu'en haut", async () => (await volet(1, "haut")()), "volet 0/4+ > bas"],
      ["le retirer", volet(0, "supprimer"), "volet 0/3"],
      ["réinitialiser un groupe", sur("#ve-champs .ins-reset-groupe"), "groupe"],
      ["tirer une direction", async () => (await page.click("#ve-onglet-style"), await sur("#ve-tirer")()), "ve-tirer"],
      ["changer de préréglage", sur("[data-prereglage=district]"), "district"],
      ["tout annuler", async () => (await page.locator("#ve-annuler").focus(), await page.evaluate(() => { for (const u = document.querySelector("#ve-annuler"); !u.disabled; ) u.click(); })), "ve-retablir"],
    ],
    ou,
  );
  await section(0).waitFor();
  const arrets = await page.locator("#ve-liste").evaluate((l) => [...l.querySelectorAll("*")].filter((e) => e.tabIndex >= 0).length);
  if (arrets > 4) echecs.push(`les sections ont ${arrets} arrêts de Tab, quatre au plus attendus`);
  return total;
}

try {
  const totaux = await Promise.all([sites(), diaporamas(), boutiques()]);
  console.log(echecs.length ? `✗ Éditeurs au clavier\n  ${echecs.join("\n  ")}` : `✓ Éditeurs au clavier : ${totaux.reduce((a, b) => a + b)} gestes, le focus suit`);
} finally {
  await browser.close();
  await srv.fermer();
}
process.exit(echecs.length ? 1 : 0);
