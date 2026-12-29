import { test } from "node:test";
import assert from "node:assert/strict";
import { contraste, lireReglagesFond, lisible, paletteDePage, rvbDeHex, tournerTeinte, uniformesFond, FLOTTANTS_FOND } from "./fond.ts";
import { PALETTES } from "../createur/model.ts";

const lire = (o: Record<string, string>) => lireReglagesFond((n) => o[n] ?? null);

test("fond : une valeur absente ou invalide rend le défaut, un nombre est borné", () => {
  const vide = lire({});
  assert.deepEqual([vide.style, vide.forme, vide.origine, vide.force, vide.grain, vide.vitesse], ["degrade", "vague", "haut", 0.6, 0, 1]);
  assert.equal(lire({ "data-fond": "grain" }).grain, 0.3);
  const r = lire({ "data-fond": "plasma", "data-fond-origine": "toString", "data-fond-force": "9", "data-fond-vitesse": "-2", "data-fond-couleurs": "#ff0000, rouge #00ff00", "data-fond-base": "noir" });
  assert.deepEqual([r.style, r.origine, r.force, r.vitesse, r.base], ["degrade", "haut", 1, 0, null]);
  assert.deepEqual(r.couleurs, ["#ff0000", "#00ff00"]);
});

test("fond : la palette tirée de la page garde le texte lisible, en clair comme en sombre", () => {
  for (const [nom, p] of Object.entries(PALETTES)) {
    if (!p.paper) continue;
    const [base, texte, accent] = [p.paper, p.ink, p.spot].map(rvbDeHex) as [ReturnType<typeof rvbDeHex>, ReturnType<typeof rvbDeHex>, ReturnType<typeof rvbDeHex>];
    const { couleurs } = paletteDePage(base, texte, accent);
    assert.equal(couleurs.length, 4);
    for (const c of couleurs) assert.ok(contraste(c, texte) >= 6.99, `${nom} : ${contraste(c, texte).toFixed(2)}`);
    // Et ce n'est pas le fond uni : au moins une couleur s'en écarte franchement.
    assert.ok(couleurs.some((c) => Math.max(...c.map((v, i) => Math.abs(v - base[i]!))) > 0.12), `${nom} : palette trop pâle`);
  }
  // Un fond déjà illisible n'est pas aggravé.
  assert.deepEqual(lisible([1, 0, 0], [0.5, 0.5, 0.5], [0.6, 0.6, 0.6]), [0.6, 0.6, 0.6]);
});

test("fond : tourner une teinte garde un gris, et 360° ramènent la couleur", () => {
  assert.deepEqual(tournerTeinte([0.4, 0.4, 0.4], 90), [0.4, 0.4, 0.4]);
  tournerTeinte([0.8, 0.2, 0.1], 360).forEach((v, i) => assert.ok(Math.abs(v - [0.8, 0.2, 0.1][i]!) < 1e-6));
});

test("fond : cinq couleurs tiennent dans les uniformes", () => {
  const r = lire({ "data-fond-couleurs": "#111111 #222222 #333333 #444444 #ff0000 #555555" });
  const d = uniformesFond(r, { base: [0, 0, 0], couleurs: r.couleurs.map(rvbDeHex) }, { largeur: 10, hauteur: 20, densite: 1, temps: 3 });
  assert.equal(d.length, FLOTTANTS_FOND);
  assert.equal(d[7], 5);
  assert.deepEqual([...d.slice(32, 36)], [1, 0, 0, 1]);
});
