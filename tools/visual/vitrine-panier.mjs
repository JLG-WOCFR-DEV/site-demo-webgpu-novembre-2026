/** node tools/visual/vitrine-panier.mjs (PW_CHROMIUM peut désigner Chrome). */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { PRODUITS } from "../../src/vitrine/donnees.ts";
import { stockVariante } from "../../src/vitrine/marchand-collection.ts";

const lignes = PRODUITS.flatMap(p => p.tailles.flatMap(taille => p.couleurs
  .map(({ nom: couleur }) => ({ id: p.id, taille, couleur, stock: stockVariante(p, taille, couleur) }))
  .filter(l => l.stock >= 2 && l.stock <= 9))).slice(0, 3);
assert.equal(lignes.length, 3);
const cles = lignes.map(l => `${l.id}|${l.taille}|${l.couleur}`);
const serveur = await createServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
let navigateur;
try {
  await serveur.listen();
  navigateur = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  for (const tiroir of [false, true]) {
    const page = await navigateur.newPage({ reducedMotion: "reduce" });
    await page.addInitScript(lignes => {
      localStorage.setItem("vitrine:panier", JSON.stringify({ lignes, favoris: [] }));
    }, lignes.map(({ stock, ...l }, i) => ({ ...l, qte: i === 1 ? stock - 1 : 1 })));
    await page.goto(`http://127.0.0.1:${serveur.httpServer.address().port}/vitrine-tribus.html${tiroir ? "" : "#panier"}`);
    const declencheur = page.getByRole("button", { name: /^Panier,/ }).filter({ visible: true }).first();
    if (tiroir) await declencheur.press("Enter");
    const portee = page.locator(tiroir ? ".v-panneau[open] .v-panneau-corps" : "[data-vm-panier]");
    const ligne = i => portee.locator(`[data-cle=${JSON.stringify(cles[i])}]`);
    const bouton = (i, action) => ligne(i).locator(`[data-action="${action}"]`);
    const verifierFocus = async (cible, cas) =>
      assert.ok(await cible.evaluate(el => el === document.activeElement), `${tiroir ? "Tiroir" : "Page"} : ${cas}`);

    await bouton(1, "plus").press("Enter");
    assert.ok(await bouton(1, "plus").isDisabled());
    await verifierFocus(bouton(1, "moins"), "le plafond de stock conserve le focus sur la même ligne");
    await page.keyboard.press("Enter");
    assert.equal(await ligne(1).locator("output").textContent(), String(lignes[1].stock - 1));
    await verifierFocus(bouton(1, "moins"), "la modification de quantité conserve le bouton utilisé");

    await bouton(1, "retirer").press("Enter");
    await verifierFocus(bouton(2, "retirer"), "le retrait oriente le focus vers la ligne suivante");
    await page.keyboard.press("Enter");
    await verifierFocus(bouton(0, "retirer"), "le retrait de la dernière ligne visible oriente le focus vers la précédente");
    await bouton(0, "moins").press("Enter");
    await verifierFocus(portee.getByRole("link", { name: "Découvrir la collection" }), "le panier vidé propose la collection");
    if (tiroir) {
      await page.keyboard.press("Escape");
      await verifierFocus(declencheur, "Échap rend le focus au bouton qui a ouvert le tiroir");
    }
    await page.close();
  }
  console.log("Panier Vitrine : parcours clavier vérifié sur la page et dans le tiroir.");
} finally {
  await navigateur?.close();
  await serveur.close();
}
