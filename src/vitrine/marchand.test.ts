import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUITS, type ProduitVitrine } from "./donnees.ts";
import { rechercheCatalogue, selectionCollection, stockVariante } from "./marchand-collection.ts";
import { calculCommande, margeVariante } from "./marchand-panier.ts";

test("le stock fictif se répartit exactement entre les variantes, y compris les ruptures", () => {
  for (const p of PRODUITS) {
    const total = p.tailles.flatMap(t => p.couleurs.map(c => stockVariante(p,t,c.nom))).reduce((a,b) => a+b,0);
    assert.equal(total,p.stock);
    assert.equal(stockVariante(p,"inconnue","inconnue"),0);
  }
  const p: ProduitVitrine = { ...PRODUITS[0]!, stock: 2, variantes: [{ id: "bleu-s", taille: "S", couleur: "Bleu", stock: 2 }] };
  assert.equal(stockVariante(p,"M","Bleu"),0);
  assert.equal(margeVariante({ lignes: [{ id:p.id,taille:"S",couleur:"Bleu",qte:1 }], favoris:[] },p,"S","Bleu"),1);
});

test("les conditions du panier se calculent en centimes après la remise", () => {
  const options = { remise: false, cadeau: false, livraison: "standard" } as const;
  assert.equal(calculCommande(12000,options).total,12000);
  assert.deepEqual(calculCommande(12000,{ ...options, remise:true, cadeau:true }),{ articles:10800, remise:1200, livraison:600, cadeau:400, total:11800 });
  assert.equal(calculCommande(5000,{ ...options, livraison:"relais" }).total,5300);
  assert.equal(calculCommande(20000,{ ...options, livraison:"express" }).total,21200);
  assert.equal(calculCommande(0,{ ...options, cadeau:true }).total,0);
});

test("les résultats utilisent exclusivement les pièces du catalogue actif", () => {
  const ps = [PRODUITS[0]!];
  assert.deepEqual(selectionCollection(ps,"tout"),ps);
  assert.deepEqual(selectionCollection(ps,"categorie:"+ps[0]!.categorie),ps);
  assert.deepEqual(rechercheCatalogue(ps,ps[0]!.nom.toUpperCase()),ps);
  assert.deepEqual(rechercheCatalogue(ps,"inexistant"),[]);
});
