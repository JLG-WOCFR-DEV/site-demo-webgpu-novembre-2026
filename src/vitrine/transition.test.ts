import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  choisirProprietaireTransition,
  creerControleurTransition,
  evaluerCinqInstants,
  evaluerScenarioMaison,
  INSTANTS_SCENARIO_MAISON,
  interpolerCadreSansEtirement,
} from "./transition.ts";

describe("vitrine/transition — transition partagée Maison (Lot 15)", () => {
  it("choisit un seul propriétaire et laisse toujours le lien direct au clavier, modificateurs et mouvement réduit", () => {
    const base = {
      declencheur: "pointeur" as const,
      mouvementReduit: false,
      transitionNativeDisponible: true,
      deuxExtremitesPretes: true,
      geometrieSure: true,
      modificateur: false,
      bouton: 0,
      memeOrigine: true,
    };

    assert.equal(choisirProprietaireTransition(base), "natif");
    assert.equal(choisirProprietaireTransition({ ...base, transitionNativeDisponible: false }), "vol-js");
    assert.equal(choisirProprietaireTransition({ ...base, deuxExtremitesPretes: false }), "vol-js");
    assert.equal(
      choisirProprietaireTransition({ ...base, transitionNativeDisponible: false, geometrieSure: false }),
      "lien",
    );

    // Jamais d'animation déclenchée par le clavier, les clics modifiés, le bouton milieu ou le mouvement réduit.
    assert.equal(choisirProprietaireTransition({ ...base, declencheur: "clavier" }), "lien");
    assert.equal(choisirProprietaireTransition({ ...base, declencheur: "programme" }), "lien");
    assert.equal(choisirProprietaireTransition({ ...base, mouvementReduit: true }), "lien");
    assert.equal(choisirProprietaireTransition({ ...base, modificateur: true }), "lien");
    assert.equal(choisirProprietaireTransition({ ...base, bouton: 1 }), "lien");
    assert.equal(choisirProprietaireTransition({ ...base, memeOrigine: false }), "lien");
  });

  it("interpole le cadre sans jamais modifier le ratio naturel (photo verticale et horizontale)", () => {
    const depart = { x: 40, y: 120, largeur: 240, hauteur: 320 }; // portrait 3:4
    const arrivee = { x: 80, y: 60, largeur: 640, hauteur: 560 }; // quasi carré

    for (const ratioNaturel of [0.75, 1.5]) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const etat = interpolerCadreSansEtirement(depart, arrivee, t, ratioNaturel, { x: 0.5, y: 0.3 });
        assert.ok(
          Math.abs(etat.ratioEffectif - ratioNaturel) < 1e-9,
          `ratio altéré à t=${t} : ${etat.ratioEffectif} vs ${ratioNaturel}`,
        );
        // Aucune bande découverte : le média couvre intégralement le cadre.
        assert.ok(etat.mediaLargeur + 1e-6 >= etat.cadre.largeur);
        assert.ok(etat.mediaHauteur + 1e-6 >= etat.cadre.hauteur);
        assert.ok(etat.decalageX <= 1e-6 && etat.decalageY <= 1e-6);
      }
    }
  });

  it("respecte les 4 phases du scénarimage à 0, 25, 50, 75 et 100 % et retire la copie en fin de course", () => {
    const s0 = evaluerScenarioMaison(0);
    const s25 = evaluerScenarioMaison(0.25);
    const s50 = evaluerScenarioMaison(0.5);
    const s75 = evaluerScenarioMaison(0.75);
    const s100 = evaluerScenarioMaison(1);

    assert.equal(s0.opaciteVoisines, 1);
    assert.equal(s0.cadreProgression, 0);
    assert.equal(s0.copieActive, true);

    assert.equal(s25.opaciteVoisines, 0);
    assert.ok(s25.cadreProgression > 0 && s25.cadreProgression < 1);
    assert.equal(s25.lumiereLaterale, 0);

    assert.ok(s50.cadreProgression > s25.cadreProgression);
    assert.ok(s50.titreProgression > 0);

    assert.equal(s75.cadreProgression, 1);
    assert.ok(s75.lumiereLaterale > 0 && s75.detailsOpacite > 0);

    assert.equal(s100.lumiereLaterale, 1);
    assert.equal(s100.detailsOpacite, 1);
    assert.equal(s100.copieActive, false);
  });

  it("gère Retour à 20 / 50 / 90 %, double clic et disparition d'une carte après filtrage sans voile résiduel", () => {
    const ctrl = creerControleurTransition();
    const decision = {
      declencheur: "pointeur" as const,
      mouvementReduit: false,
      transitionNativeDisponible: true,
      deuxExtremitesPretes: true,
      geometrieSure: true,
    };

    // Double clic : la première navigation est interrompue sans laisser de voile.
    const nav1 = ctrl.demarrer("/produits/alba/", decision);
    assert.equal(nav1.statut, "en-cours");
    const nav2 = ctrl.demarrer("/produits/nacre/", decision);
    assert.equal(nav2.id, 2);
    assert.equal(ctrl.historique()[0]!.statut, "interrompue");
    assert.equal(ctrl.historique()[0]!.voileActif, false);
    assert.equal(ctrl.historique()[0]!.copieActive, false);

    // Retour à 20 %, 50 % puis 90 % avec carte encore visible.
    for (const jalon of [0.2, 0.5, 0.9]) {
      ctrl.demarrer("/produits/alba/", decision);
      ctrl.avancer(jalon);
      const ret = ctrl.retour("/collections/hauts/", { carteVisible: true, transitionNativeDisponible: true });
      assert.equal(ret.direction, "retour");
      assert.equal(ret.proprietaire, "natif");
      const fin = ctrl.avancer(1)!;
      assert.equal(fin.statut, "terminee");
      assert.equal(fin.voileActif, false);
      assert.equal(fin.copieActive, false);
    }

    // Disparition de la carte après filtrage : retour immédiat en lien simple, zéro voile résiduel.
    ctrl.demarrer("/produits/alba/", decision);
    ctrl.avancer(0.5);
    const retFiltree = ctrl.retour("/collections/hauts/", { carteVisible: false });
    assert.equal(retFiltree.proprietaire, "lien");
    assert.equal(retFiltree.statut, "terminee");
    assert.equal(retFiltree.voileActif, false);
    assert.equal(retFiltree.copieActive, false);
    assert.deepEqual(ctrl.obligationsActives(), []);
  });

  it("évalue les 5 instants en sens aller et retour et libère toutes les obligations linéaires", () => {
    const aller = evaluerCinqInstants("aller");
    const retour = evaluerCinqInstants("retour");
    assert.equal(aller.length, INSTANTS_SCENARIO_MAISON.length);
    assert.equal(retour.length, 5);
    assert.equal(aller[0]!.cadreProgression, 0);
    assert.equal(aller[4]!.cadreProgression, 1);
    assert.equal(aller[4]!.copieActive, false);
    assert.equal(retour[0]!.cadreProgression, 1);
    assert.equal(retour[4]!.cadreProgression, 0);
    assert.equal(retour[4]!.copieActive, false);

    const ctrl = creerControleurTransition();
    ctrl.demarrer("/produits/alba/", {
      declencheur: "pointeur",
      mouvementReduit: false,
      transitionNativeDisponible: false,
      deuxExtremitesPretes: true,
      geometrieSure: true,
    });
    assert.deepEqual(ctrl.obligationsActives(), ["copie-volante", "voile"]);
    ctrl.avancer(0.5);
    ctrl.interrompre("echap");
    assert.deepEqual(ctrl.obligationsActives(), []);
    assert.equal(ctrl.etat()?.statut, "interrompue");
    assert.ok(ctrl.traceObligations().length >= 4);
  });
});
