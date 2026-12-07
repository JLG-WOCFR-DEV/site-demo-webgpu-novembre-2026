import test from "node:test";
import assert from "node:assert/strict";
import { EFFETS } from "../registre/effets.ts";
import { decoderEtat, detecterEffetsHtml, encoderEtat, nettoyerHtml, RECETTES, recetteParId } from "./recettes.ts";

test("bac à sable : chaque recette référence un effet existant du registre", () => {
  const ids = new Set(EFFETS.map((e) => e.id));
  assert.ok(RECETTES.length >= 5);
  for (const r of RECETTES) {
    assert.ok(ids.has(r.effetStudio), `effet inconnu : ${r.effetStudio}`);
    assert.ok(r.html.trim().length > 0, `HTML vide pour ${r.id}`);
    const detectes = detecterEffetsHtml(r.html, EFFETS);
    assert.ok(detectes.includes(r.effetStudio), `la recette ${r.id} doit déclencher ${r.effetStudio} (trouvés : ${detectes.join(", ")})`);
  }
  assert.equal(recetteParId("inconnu").id, RECETTES[0]!.id);
});

test("bac à sable : nettoyerHtml retire scripts et attributs on*", () => {
  const sale = `<button data-verre onclick="alert(1)" onmouseover='x()'>Ok</button><script>evil()</script>`;
  const propre = nettoyerHtml(sale);
  assert.ok(!propre.includes("<script"));
  assert.ok(!propre.includes("onclick"));
  assert.ok(!propre.includes("onmouseover"));
  assert.ok(propre.includes("data-verre"));
});

test("bac à sable : encodage et décodage de fragment partageable", () => {
  const etat = { recette: "verre", html: "<button data-verre>Été</button>", css: "button { color: red; }" };
  const hash = encoderEtat(etat);
  assert.ok(hash.startsWith("#code="));
  assert.deepEqual(decoderEtat(hash), etat);
  assert.equal(decoderEtat("#autre"), null);
  assert.equal(decoderEtat("#code=!!!"), null);
});
