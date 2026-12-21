import assert from "node:assert/strict";
import { fin_champ, taille_tableau, taille_vecteur } from "./contrats.rt";

// Appels littéraux vérifiés à la compilation par TypeScript 7.1 + contentMapper Rattle :
assert.equal(taille_vecteur(3, 4), 12);
assert.equal(taille_vecteur(4, 4), 16);
assert.equal(fin_champ(16, 12, 64), 28);
assert.equal(taille_tableau(4, 16), 64);

// Preuve que le compilateur TS 7.1 rejette statiquement les appels invalides :
export function _rejetsCompilation(): void {
  // @ts-expect-error précondition violée : 2 <= n
  taille_vecteur(1, 4);
  // @ts-expect-error précondition violée : n <= 4
  taille_vecteur(5, 4);
  // @ts-expect-error précondition violée : decalage < capacite
  fin_champ(64, 4, 64);
  // @ts-expect-error précondition violée : 0 < nombre
  taille_tableau(0, 16);
}

// Vérification à l'exécution que les violations dynamiques sont rejetées :
const mauvaisVec = (n: number, s: number) => (taille_vecteur as (a: number, b: number) => number)(n, s);
const mauvaiseFin = (d: number, t: number, c: number) =>
  (fin_champ as (a: number, b: number, c: number) => number)(d, t, c);
const mauvaisTab = (n: number, p: number) => (taille_tableau as (a: number, b: number) => number)(n, p);

assert.throws(() => mauvaisVec(1, 4));
assert.throws(() => mauvaisVec(5, 4));
assert.throws(() => mauvaiseFin(64, 4, 64));
assert.throws(() => mauvaisTab(0, 16));

console.log("Contrats Rattle OK (compilation + exécution) : taille_vecteur, fin_champ, taille_tableau");
