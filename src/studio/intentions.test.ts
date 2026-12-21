import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EFFETS } from "../registre/effets.ts";
import {
  ajusterPiste,
  bilanVerificationEffet,
  chercherParIntention,
  comparerContextesSequence,
  creerSequenceTroisPistes,
  BUDGETS_SEQUENCE,
  dureeTotaleSequenceMs,
  evaluerSequence,
  INTENTIONS_STUDIO,
  jugerSequence,
  lireSequence,
  resoudreLectureSequence,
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

  it("juge la chorégraphie de la séquence : meneur, budget du contexte, cascade irrégulière, une seule famille de courbes", () => {
    const depart = creerSequenceTroisPistes();
    // Le défaut est une entrée de vitrine correcte, mais trop longue et trop étalée pour un geste d'interface.
    assert.deepEqual(jugerSequence(depart, "vitrine"), []);
    assert.deepEqual(jugerSequence(depart, "interface").map((r) => r.code), ["fin", "ecart"]);

    // Une entrée d'interface qui tient dans 300 ms avec des décalages de 60 puis 40 ms : rien à redire.
    let ui = ajusterPiste(depart, "photo", { dureeMs: 220 });
    ui = ajusterPiste(ui, "titre", { debutMs: 60, dureeMs: 200 });
    ui = ajusterPiste(ui, "action", { debutMs: 100, dureeMs: 180, courbe: "out" });
    assert.deepEqual(jugerSequence(ui, "interface"), []);

    // Le titre part avant la photo : elle ne mène plus.
    const meneur = jugerSequence(ajusterPiste(depart, "titre", { debutMs: 0, dureeMs: 500 }));
    assert.deepEqual(meneur.find((r) => r.code === "meneur")?.pistes, ["titre"]);

    // Deux décalages égaux (100 puis 100 ms) : métronome.
    const metronome = ajusterPiste(ajusterPiste(depart, "titre", { debutMs: 100 }), "action", { debutMs: 200 });
    assert.ok(jugerSequence(metronome).some((r) => r.code === "uniforme"));

    // Une piste en aller-retour au milieu de sorties : deux familles.
    const famille = jugerSequence(ajusterPiste(depart, "action", { courbe: "in-out" }));
    assert.deepEqual(famille.find((r) => r.code === "famille")?.pistes, ["action"]);
    assert.deepEqual(BUDGETS_SEQUENCE.interface, { ecartMin: 30, ecartMax: 80, finMax: 300 });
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

  it("compare la même séquence en contexte vitrine (900 ms) et interface (300 ms), avec accès direct clavier (Lot 25c)", () => {
    const seq = creerSequenceTroisPistes(); // 500 ms par défaut
    const cmp = comparerContextesSequence(seq);
    assert.equal(cmp.dureeTotaleMs, 500);
    assert.equal(cmp.vitrine.budgetFinMs, 900);
    assert.equal(cmp.vitrine.dansBudgetFin, true);
    assert.equal(cmp.interface.budgetFinMs, 300);
    assert.equal(cmp.interface.dansBudgetFin, false);
    assert.ok(cmp.interface.avis.some((a) => a.code === "fin"));

    const clavier = resoudreLectureSequence(seq, "clavier");
    assert.equal(clavier.immediat, true);
    assert.equal(clavier.dureeEffectiveMs, 0);
    assert.deepEqual(clavier.etat, { photo: 1, titre: 1, action: 1 });

    const pointeur = resoudreLectureSequence(seq, "pointeur");
    assert.equal(pointeur.immediat, false);
    assert.equal(pointeur.dureeEffectiveMs, 500);
  });
});
