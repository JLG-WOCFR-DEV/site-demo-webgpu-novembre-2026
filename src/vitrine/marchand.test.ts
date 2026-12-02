import { test } from "node:test";
import assert from "node:assert/strict";
import { prixCatalogue, prixVariante, PRODUITS, type ProduitVitrine } from "./donnees.ts";
import { totalCentimes, type EtatPanier } from "../presse/panier.ts";
import { correspondAuxVariantes, rechercheCatalogue, selectionCollection, stockVariante } from "./marchand-collection.ts";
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

test("le panier utilise le prix de chaque référence, avec le prix produit pour les variantes sans tarif", () => {
  const p: ProduitVitrine = {
    ...PRODUITS[0]!, prix: 30.15, variantes: [
      { id: "bleu-s", taille: "S", couleur: "Bleu", stock: 3, prix: 28.75 },
      { id: "bleu-m", taille: "M", couleur: "Bleu", stock: 3, prix: 46.99 },
      { id: "bleu-l", taille: "L", couleur: "Bleu", stock: 3 },
    ],
  };
  const etat: EtatPanier = { lignes: [
    { id: p.id, taille: "M", couleur: "Bleu", qte: 2 },
    { id: p.id, taille: "L", couleur: "Bleu", qte: 1 },
  ], favoris: [] };
  assert.equal(prixCatalogue(p), 28.75);
  assert.equal(prixVariante(p, "L", "Bleu"), 30.15);
  assert.equal(prixVariante({ ...p, variantes: undefined }, "L", "Bleu"), 30.15);
  const montant = totalCentimes(etat, (_id, l) => prixVariante(p, l.taille, l.couleur));
  assert.equal(montant, 12413);
  assert.deepEqual(calculCommande(montant, { remise: true, cadeau: false, livraison: "standard" }), {
    articles: 11172, remise: 1241, livraison: 600, cadeau: 0, total: 11772,
  });
});

test("les résultats utilisent exclusivement les pièces du catalogue actif", () => {
  const ps = [PRODUITS[0]!];
  assert.deepEqual(selectionCollection(ps,"tout"),ps);
  assert.deepEqual(selectionCollection(ps,"categorie:"+ps[0]!.categorie),ps);
  assert.deepEqual(rechercheCatalogue(ps,ps[0]!.nom.toUpperCase()),ps);
  assert.deepEqual(rechercheCatalogue(ps,"inexistant"),[]);
});

test("les filtres taille et couleur s’appliquent à une même référence du catalogue", () => {
  const p: ProduitVitrine = {
    ...PRODUITS[0]!,
    tailles: ["S", "M", "L"],
    couleurs: [{ nom: "Bleu", hex: "#123456" }, { nom: "Vert", hex: "#345612" }],
    variantes: [
      { id: "bleu-s", taille: "S", couleur: "Bleu", stock: 2 },
      { id: "vert-m", taille: "M", couleur: "Vert", stock: 0 },
    ],
  };
  assert.equal(correspondAuxVariantes(p, ["M"], ["Bleu"], false), false);
  assert.equal(correspondAuxVariantes(p, ["L"], [], false), false);
  assert.equal(correspondAuxVariantes(p, ["M"], ["Vert"], false), true);
  assert.equal(correspondAuxVariantes(p, ["M"], ["Vert"], true), false);
  assert.equal(correspondAuxVariantes(p, ["S", "M"], ["Bleu"], true), true);
  assert.equal(correspondAuxVariantes({ ...p, variantes: undefined }, ["M"], ["Bleu"], false), true);
});
