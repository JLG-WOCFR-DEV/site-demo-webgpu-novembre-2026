import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EFFETS } from "../registre/effets.ts";
import {
  ajusterPiste,
  bilanVerificationEffet,
  chercherParIntention,
  creerSequenceTroisPistes,
  dureeTotaleSequenceMs,
  evaluerSequence,
  INTENTIONS_STUDIO,
  lireSequence,
  serialiserSequence,
} from "./intentions.ts";

describe("studio/intentions — recherche par intention, séquence 3 pistes et vérification (Lot 20)", () => {
  it("référence uniquement de vrais effets du registre et trouve le vol pour « ouvrir une fiche »", () => {
    const idsConnus = new Set(EFFETS.map((e) => e.id));
    for (const intent of INTENTIONS_STUDIO) {
      assert.ok(intent.effets.length > 0);
      for (const id of intent.effets) {
        assert.ok(idsConnus.has(id), `effet inconnu dans INTENTIONS_STUDIO : ${id}`);
      }
    }

    const res = chercherParIntention("ouvrir une fiche");
    assert.ok(res.length > 0);
    assert.equal(res[0]!.intention.id, "ouvrir-fiche");
    assert.ok(res[0]!.effets.some((e) => e.id === "folio"));

    const effetsSeuls = chercherParIntention("", EFFETS, "effet-seul");
    assert.ok(effetsSeuls.every((r) => r.intention.portee === "effet-seul"));
  });

  it("pilote la séquence 3 pistes par champs numériques/boutons et la rétablit fidèlement depuis un lien", () => {
    const depart = creerSequenceTroisPistes();
    assert.equal(dureeTotaleSequenceMs(depart), 500);

    const modifiee = ajusterPiste(depart, "titre", { deltaDebutMs: 50, dureeMs: 400, courbe: "in-out" });
    assert.equal(modifiee.pistes[1].debutMs, 140);
    assert.equal(modifiee.pistes[1].dureeMs, 400);

    // Aller-retour URL partageable dans un profil vierge.
    const urlParam = serialiserSequence(modifiee);
    const relue = lireSequence(urlParam);
    assert.deepEqual(relue, modifiee);

    // Un paramètre malformé ne plante jamais et retombe proprement sur les défauts.
    assert.deepEqual(lireSequence("invalide:foo"), depart);

    const ev0 = evaluerSequence(modifiee, 0);
    const evFin = evaluerSequence(modifiee, dureeTotaleSequenceMs(modifiee));
    assert.equal(ev0.photo, 0);
    assert.equal(ev0.titre, 0);
    assert.equal(evFin.photo, 1);
    assert.equal(evFin.titre, 1);
    assert.equal(evFin.action, 1);
  });

  it("produit un bilan de vérification honnête et un extrait minimal exportable vers le bac à sable", () => {
    const effetGpu = EFFETS.find((e) => e.rendu.includes("WebGPU"))!;
    const bilan = bilanVerificationEffet(effetGpu, 14.2);
    assert.equal(bilan.id, effetGpu.id);
    assert.equal(bilan.poidsJsKo, 14.2);
    assert.ok(bilan.scenariosATester.some((s) => s.includes("clavier")));
    assert.ok(bilan.scenariosATester.some((s) => s.includes("WebGPU")));
    assert.ok(bilan.extraitBacASable.includes("<section"));
  });
});
