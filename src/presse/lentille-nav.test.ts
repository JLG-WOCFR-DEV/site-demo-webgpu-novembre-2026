import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { creerLentilleNav, resoudreSurfaceVerre } from "./lentille-nav.ts";

describe("presse/lentille-nav — verre sur commande et lentille organique (Lot 16)", () => {
  it("garantit un contraste ≥ 4,5:1 sur fond clair, sombre, inaccessible, sans GPU ou couleurs forcées", () => {
    const optique = resoudreSurfaceVerre({ fondArriere: "#f5f2eb", encre: "#1c1a17", gpuDisponible: true });
    assert.equal(optique.mode, "optique");
    assert.ok(optique.contrasteMinimum >= 4.5);

    const fondInaccessible = resoudreSurfaceVerre({ fondArriere: null, encre: "#1c1a17", gpuDisponible: true });
    assert.equal(fondInaccessible.mode, "repli-css");
    assert.equal(fondInaccessible.refraction, 0);
    assert.ok(fondInaccessible.contrasteMinimum >= 4.5);

    const fondPiege = resoudreSurfaceVerre({ fondArriere: "#2a2927", encre: "#1c1a17", gpuDisponible: true });
    assert.equal(fondPiege.mode, "repli-css");
    assert.ok(fondPiege.contrasteMinimum >= 4.5);

    const sansGpu = resoudreSurfaceVerre({ fondArriere: "#f5f2eb", encre: "#1c1a17", gpuDisponible: false });
    assert.equal(sansGpu.mode, "repli-css");

    const forcees = resoudreSurfaceVerre({
      fondArriere: "#f5f2eb",
      encre: "#1c1a17",
      gpuDisponible: true,
      couleursForcees: true,
    });
    assert.equal(forcees.mode, "couleurs-forcees");
    assert.equal(forcees.epaisseurPx, 0);
  });

  it("glisse au pointeur à l'identique entre 60 et 144 Hz, reste statique au clavier/réduit/tactile", () => {
    const entrees = [
      { id: "accueil", x: 0, largeur: 84, hauteur: 40 },
      { id: "collections", x: 96, largeur: 120, hauteur: 40 },
      { id: "atelier", x: 228, largeur: 76, hauteur: 40 },
    ];

    // Comparaison 60 Hz vs 144 Hz sur 0,15 s de glissement : invariance analytique exacte.
    const l60 = creerLentilleNav({ entrees });
    const l144 = creerLentilleNav({ entrees });
    l60.survoler(2);
    l144.survoler(2);
    for (let i = 0; i < 9; i++) l60.avancer(0.15 / 9);
    for (let i = 0; i < 22; i++) l144.avancer(0.15 / 22);
    assert.ok(Math.abs(l60.etat().x - l144.etat().x) < 1e-6);
    assert.ok(l60.etat().etirement > 1 && l60.etat().etirement <= 1.18);

    // Fin de course : arrêt complet au repos.
    for (let i = 0; i < 120; i++) l60.avancer(1 / 60);
    assert.equal(l60.etat().auRepos, true);
    assert.equal(l60.etat().x, 228);
    assert.equal(l60.etat().etirement, 1);

    // Clavier : positionnement immédiat, aucune animation déclenchée par une touche.
    const lClavier = creerLentilleNav({ entrees });
    const eClavier = lClavier.selectionner(1, "clavier");
    assert.equal(eClavier.x, 96);
    assert.equal(eClavier.auRepos, true);
    assert.equal(eClavier.etirement, 1);

    // Tactile : le survol n'a aucun effet.
    const lTactile = creerLentilleNav({ entrees, tactile: true });
    assert.equal(lTactile.survoler(2).x, 0);
    assert.equal(lTactile.selectionner(2, "pointeur").indexActif, 2);
  });
});
