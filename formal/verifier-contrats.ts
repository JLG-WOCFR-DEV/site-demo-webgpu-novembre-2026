/**
 * Les contrats Rattle face au code livré. Trois niveaux :
 *   1. la compilation refuse un appel littéral hors contrat (`@ts-expect-error`) ;
 *   2. l'exécution refuse un appel dynamique hors contrat ;
 *   3. chaque contrat est comparé à la vraie fonction du moteur, sur toutes ses entrées utiles (toutes les structures
 *      des shaders, tous les papiers, tous les rayons).
 * Ce n'est pas une preuve du moteur entier : la preuve formelle (AnTT) n'est pas installée sur ce poste.
 */
import assert from "node:assert/strict";
import { decalage_suivant, niveaux_lus, seuil_halo, taille_tableau, taille_vecteur } from "./contrats.rt";
import { dispositionDe, pas, structures } from "../src/gpu/disposition.ts";
import { PLANCHER_HALO, seuilHalo } from "../src/gpu/seuil-halo.ts";
import { niveauxPourRayon } from "../src/gpu/verre-hdr.ts";
import * as shaders from "../src/gpu/wgsl.ts";

assert.equal(taille_vecteur(3, 4), 12);
assert.equal(decalage_suivant(12, 12, 16), 16);
assert.equal(taille_tableau(4, 16), 64);

export function _rejetsCompilation(): void {
  // @ts-expect-error précondition violée : 2 <= n
  taille_vecteur(1, 4);
  // @ts-expect-error précondition violée : reste < alignement
  decalage_suivant(12, 16, 16);
  // @ts-expect-error précondition violée : 0 < nombre
  taille_tableau(0, 16);
  // @ts-expect-error précondition violée : 0 < marge
  seuil_halo(10, 209, 0);
}

/** Les mêmes fonctions, appelées avec des valeurs que la compilation ne connaît pas. */
type Libre = (...n: number[]) => number;
const vecteur = taille_vecteur as unknown as Libre;
const suivant = decalage_suivant as unknown as Libre;
const tableau = taille_tableau as unknown as Libre;
const halo = seuil_halo as unknown as Libre;
const lus = niveaux_lus as unknown as Libre;

assert.throws(() => vecteur(5, 4));
assert.throws(() => suivant(64, 4, 4));
assert.throws(() => tableau(0, 16));
assert.throws(() => halo(256, 209, 8));
assert.throws(() => lus(33, 4));

const vide = new Map();
for (const n of [2, 3, 4]) {
  assert.equal(dispositionDe(`vec${n}f`, vide).taille, vecteur(n, 4));
  assert.equal(dispositionDe(`vec${n}h`, vide).taille, vecteur(n, 2));
}

// Chaque champ de chaque structure de chaque shader du moteur.
let champs = 0;
for (const source of Object.values(shaders)) {
  if (typeof source !== "string") continue;
  const structs = structures(source);
  for (const s of structs.values()) {
    if (s.champs.some((c) => c.decalage < 0)) continue; // entrées et sorties d'étape : pas de mémoire
    let fin = 0;
    for (const c of s.champs) {
      assert.equal(c.decalage, suivant(fin, fin % c.alignement, c.alignement), `${s.nom}.${c.nom}`);
      const t = /^array<(.+),\s*(\d+)>$/.exec(c.type);
      if (t) assert.equal(c.taille, tableau(Number(t[2]), pas(t[1]!, structs)), `${s.nom}.${c.nom}`);
      fin = c.decalage + c.taille;
      champs++;
    }
    assert.equal(s.taille, suivant(fin, fin % s.alignement, s.alignement), s.nom);
  }
}
assert.ok(champs > 100, `${champs} champs seulement : les shaders ne sont plus lus`);

// Tous les papiers gris, puis chaque canal seul : le halo ne regarde pas que le rouge.
const plancher = Math.round(PLANCHER_HALO * 255);
for (let v = 0; v <= 255; v++) {
  for (const papier of [[v, v, v], [v, 0, 0], [0, v, 0], [0, 0, v]]) {
    const [seuil] = seuilHalo(papier.map((x) => x / 255), 8 / 255);
    assert.ok(Math.abs(seuil * 255 - halo(v, plancher, 8)) < 0.5, `papier ${papier}`);
  }
}

for (let disponibles = 0; disponibles <= 7; disponibles++) {
  for (let rayon = 1; rayon <= 512; rayon++) {
    assert.equal(niveauxPourRayon(rayon, disponibles), lus(niveauxPourRayon(rayon, 32), disponibles), `rayon ${rayon}, ${disponibles} niveaux`);
  }
}

console.log(`Contrats Rattle OK : 5 contrats, comparés au moteur sur ${champs} champs WGSL, 1 024 papiers et 4 096 rayons.`);
