import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceFichier, validerCatalogue } from "./source-catalogue.ts";

test("catalogue CSV : séparateur, champ cité et variantes simples", async () => {
  const csv = new File(['id;nom;prix;stock;couleurs;tailles\r\ncol;"Coton; écru";21.5;2;Blanc|Noir;S|M'], "produits.csv");
  const [p] = await sourceFichier(csv).charger();
  assert.equal(p!.nom, "Coton; écru");
  assert.equal(p!.prix, 21.5);
  assert.deepEqual(p!.tailles, ["S", "M"]);
  assert.deepEqual(p!.couleurs.map((c) => c.nom), ["Blanc", "Noir"]);
});

test("catalogue JSON : stock par variante, adresses HTTPS et ordre préservé", () => {
  const p = validerCatalogue([{ id: "coton", nom: "Coton", prix: 32, photoUrl: "javascript:alert(1)", variantes: [
    { id: "m-bleu", taille: "M", couleur: "Bleu", stock: 5, photoUrl: "https://example.com/coton.webp" },
  ] }])[0]!;
  assert.equal(p.stock, 5);
  assert.equal(p.photoUrl, undefined);
  assert.deepEqual(p.variantes?.map((v) => v.id), ["m-bleu"]);
  assert.equal(p.variantes?.[0]?.photoUrl, "https://example.com/coton.webp");
  assert.throws(() => validerCatalogue([p, p]), /identifiant unique/);
});
