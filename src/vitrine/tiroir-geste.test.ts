import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Vitesse } from "../presse/gesture.ts";
import { deciderFermetureTiroir, evaluerDeplacementTiroir } from "./tiroir-geste.ts";

describe("vitrine/tiroir-geste — geste direct et décision au relâchement (Lot 25b)", () => {
  const LARGEUR = 360;

  it("ferme sur un lancer court rapide vers la gauche (projection)", () => {
    const d = deciderFermetureTiroir({ deplacementX: -48, vitesseX: -1200, largeur: LARGEUR });
    assert.equal(d.fermer, true);
    assert.equal(d.raison, "projection");
    assert.ok(d.projection >= LARGEUR * 0.4);
  });

  it("distingue un déplacement lent court (reste ouvert) d'un déplacement lent profond (ferme)", () => {
    const court = deciderFermetureTiroir({ deplacementX: -90, vitesseX: -40, largeur: LARGEUR });
    assert.equal(court.fermer, false);
    assert.equal(court.raison, "retour");

    const profond = deciderFermetureTiroir({ deplacementX: -180, vitesseX: -30, largeur: LARGEUR });
    assert.equal(profond.fermer, true);
    assert.equal(profond.raison, "distance");
  });

  it("annule la vitesse après un arrêt > 40 ms avant de lâcher (décision par distance seule)", () => {
    const v = new Vitesse();
    v.add(0, 300);
    v.add(16, 260);
    v.add(32, 220);
    // Pause de 60 ms avant le lâcher : l'estimateur retourne 0.
    const vx = v.get(92);
    assert.equal(vx, 0);

    const d = deciderFermetureTiroir({ deplacementX: -80, vitesseX: vx, largeur: LARGEUR });
    assert.equal(d.fermer, false);
    assert.equal(d.raison, "retour");
  });

  it("reste ouvert sur un changement de direction vers l'ouverture même au-delà de la moitié", () => {
    const d = deciderFermetureTiroir({ deplacementX: -220, vitesseX: 350, largeur: LARGEUR });
    assert.equal(d.fermer, false);
    assert.equal(d.raison, "direction");
  });

  it("applique l'élastique au-delà du bord ouvert et borne au bord fermé", () => {
    const auDela = evaluerDeplacementTiroir(120, LARGEUR, "gauche");
    assert.ok(auDela > 0 && auDela < 120, `élastique attendu, obtenu ${auDela}`);

    assert.equal(evaluerDeplacementTiroir(-500, LARGEUR, "gauche"), -LARGEUR);
    assert.equal(evaluerDeplacementTiroir(-100, LARGEUR, "gauche"), -100);
  });
});
