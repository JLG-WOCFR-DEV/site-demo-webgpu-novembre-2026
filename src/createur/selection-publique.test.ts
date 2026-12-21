import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  construireSelectionPublique,
  ORDRE_SIX_SITES,
  PLAFOND_FICHIERS_DEFAUT,
} from "./selection-publique.ts";

describe("createur/selection-publique — les six sites et la sélection partageable (Lot 28)", () => {
  it("construit les six sites dans l'ordre du lot 21, avec 2e page, sommaire exact et plafond <= 511 fichiers", () => {
    const rapport = construireSelectionPublique({
      origine: "https://selection.exemple.test",
      base: "/",
      plafondFichiers: PLAFOND_FICHIERS_DEFAUT,
    });

    assert.deepEqual(
      rapport.sitesInclus.map((s) => s.id),
      [...ORDRE_SIX_SITES],
    );
    assert.equal(rapport.mesureComplete.respectePlafond, true);
    assert.equal(rapport.mesureSelection.respectePlafond, true);
    assert.ok(rapport.mesureSelection.totalFichiers <= 511);

    // Chaque site a une scène distinctive et une vraie deuxième page présente dans les fichiers.
    const sommaire = rapport.fichiers["index.html"]!;
    for (const s of rapport.sitesInclus) {
      assert.ok(s.sceneCentrale.length > 10);
      assert.notEqual(s.cheminDeuxiemePage, s.cheminAccueil, `${s.id} doit avoir une deuxième page`);
      assert.ok(s.cheminAccueil in rapport.fichiers, `${s.cheminAccueil} manquant`);
      assert.ok(s.cheminDeuxiemePage in rapport.fichiers, `${s.cheminDeuxiemePage} manquant`);
      assert.ok(sommaire.includes(`href="./${s.cheminAccueil}"`), `lien accueil manquant au sommaire pour ${s.id}`);
      assert.ok(sommaire.includes(`href="./${s.cheminDeuxiemePage}"`), `lien 2e page manquant au sommaire pour ${s.id}`);
    }

    // Les trois niveaux de constat restent distincts.
    assert.equal(rapport.constats.verificationLocale, "reussie");
    assert.equal(rapport.constats.deploiement, "non-effectue");
    assert.equal(rapport.constats.accesPublic, "non-verifie");
  });

  it("signale les substitutions de formats non acceptés, exclut les démos inutilisables et respecte un plafond réduit", () => {
    const rapport = construireSelectionPublique({
      origine: "https://selection.exemple.test",
      base: "/demo/",
      plafondFichiers: 30,
      formatsAutorises: [".html", ".css", ".js", ".json", ".xml", ".png"], // refuse .jpg → substitution signalée
      sitesSupplementaires: [{ id: "brouillon", nom: "Brouillon", utilisable: false, raison: "image manquante" }],
    });

    assert.ok(rapport.mesureSelection.respectePlafond, "le plafond réduit de 30 fichiers est respecté");
    assert.ok(rapport.mesureSelection.totalFichiers <= 30);
    assert.ok(rapport.exclusions.some((e) => e.site === "brouillon"), "démo inutilisable exclue");
    assert.ok(rapport.exclusions.length >= 2, "les sites dépassant le plafond sont exclus proprement");
    assert.ok(rapport.substitutions.length > 0, "les substitutions de format sont signalées");

    // Le sommaire ne liste QUE les sites réellement inclus.
    const sommaire = rapport.fichiers["index.html"]!;
    for (const ex of rapport.exclusions) {
      assert.ok(!sommaire.includes(`href="./${ex.site}/index.html"`), `site exclu ${ex.site} ne doit pas figurer dans les liens du sommaire`);
    }
  });
});
