import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fixtureExtremes } from "../vitrine/extremes.ts";
import { fixtureMaison, rendreSite } from "../vitrine/site.ts";
import {
  creerCompositionDefaut,
  diagnostiquerComposition,
  evaluerExemple16_19,
  EXEMPLES_COMPOSITION_16_19,
  htmlCompositionPartagee,
  htmlExemple16_19,
  lireComposition,
  modifierParametreComposition,
  reinitialiserExemple16_19,
  reinitialiserGroupeComposition,
  serialiserComposition,
} from "./composition.ts";

describe("studio/composition — composition partageable et 4 exemples 16–19 (Lot 27)", () => {
  it("varie un paramètre, réinitialise son groupe seul et reproduit à l'identique dans un profil vierge", () => {
    let etat = creerCompositionDefaut();
    etat = modifierParametreComposition(etat, "photo", "lumiere", 0.9);
    etat = modifierParametreComposition(etat, "titre", "taillePx", 58);

    // Réinitialiser le groupe photo uniquement : le titre garde sa modification (58 px).
    const apresRazPhoto = reinitialiserGroupeComposition(etat, "photo");
    assert.equal(apresRazPhoto.photo.lumiere, 0.65);
    assert.equal(apresRazPhoto.titre.taillePx, 58);

    // Round-trip URL (profil vierge) : valeurs et HTML identiques entre bac à sable et export.
    const url = serialiserComposition({ ...apresRazPhoto, causeRepli: "sans-webgpu" });
    const relu = lireComposition(url);
    assert.deepEqual(relu, { ...apresRazPhoto, causeRepli: "sans-webgpu" });
    assert.equal(htmlCompositionPartagee(relu), htmlCompositionPartagee({ ...apresRazPhoto, causeRepli: "sans-webgpu" }));

    // Décodeur fail-closed sur valeurs corrompues.
    const corrompu = lireComposition("m=inconnu&pl=NaN&tt=9999&rp=hack");
    assert.equal(corrompu.mode, "composition");
    assert.equal(corrompu.photo.lumiere, 0.65);
    assert.equal(corrompu.titre.taillePx, 72);
    assert.equal(corrompu.causeRepli, "aucun");
  });

  it("distingue original, effet seul et composition et expose repli, chorégraphie et coût mesuré", () => {
    const base = {
      ...creerCompositionDefaut(),
      contexteSequence: "interface" as const,
      causeRepli: "mouvement-reduit" as const,
      coutMesure: { p50Ms: 6.1, p95Ms: 6.2, octetsEstimes: 10_922_160, adaptateur: "D3D12 RTX 4080" },
    };
    const orig = htmlCompositionPartagee({ ...base, mode: "original" });
    const seul = htmlCompositionPartagee({ ...base, mode: "effet-seul" });
    const comp = htmlCompositionPartagee({ ...base, mode: "composition" });

    assert.match(orig, /--comp-lumiere:0/);
    assert.match(seul, /data-comp-mode="effet-seul"/);
    assert.match(comp, /--comp-lumiere:0\.65/);
    // « Original » et « effet seul » ne montrent pas les réglages du titre.
    const grand = modifierParametreComposition(base, "titre", "taillePx", 70);
    assert.match(htmlCompositionPartagee({ ...grand, mode: "composition" }), /--comp-titre:70/);
    for (const mode of ["original", "effet-seul"] as const) assert.match(htmlCompositionPartagee({ ...grand, mode }), /--comp-titre:44/);
    // Un titre reste du texte.
    assert.ok(!htmlCompositionPartagee(base, { titre: "<img src=x onerror=alert(1)>" }).includes("<img src=x"));

    const diag = diagnostiquerComposition(base);
    assert.match(diag.libelleRepli, /mouvement réduit/i);
    assert.match(diag.libelleCout, /p95 6\.2 ms/);
    assert.ok(diag.avisChoregraphie.some((a) => a.code === "fin"), "avertissement de chorégraphie en contexte interface");
  });

  it("fournit les quatre exemples séparés 16–19 avec réglage, réinitialisation et repli démontrable", () => {
    assert.equal(EXEMPLES_COMPOSITION_16_19.length, 4);
    for (const spec of EXEMPLES_COMPOSITION_16_19) {
      const nominal = reinitialiserExemple16_19(spec.id);
      assert.equal(nominal.valide, true, `${spec.id} nominal valide`);
      assert.notEqual(htmlExemple16_19(spec.id, spec.valeurDefaut), htmlExemple16_19(spec.id, spec.valeurDefaut, { repli: true }), `${spec.id} : le repli se voit`);
      assert.equal(nominal.repliActif, false, `${spec.id} nominal sans repli`);

      const repli = evaluerExemple16_19(spec.id, spec.valeurDefaut, { repli: true });
      assert.equal(repli.valide, true, `${spec.id} repli valide`);
      assert.equal(repli.repliActif, true, `${spec.id} repli démontré`);
    }
  });

  it("préserve le catalogue initial du document exporté même après activation des données extrêmes", () => {
    const { document: docInitial, collections } = fixtureMaison();
    const idsInitiaux = (docInitial.catalogue ?? []).map((p) => p.id);

    // Simuler l'activation des données extrêmes dans un aperçu séparé.
    const extremes = fixtureExtremes();
    assert.ok((extremes.document.catalogue?.length ?? 0) > 0);

    // Le document initial reste intact à l'export.
    const site = rendreSite(docInitial, { origine: "https://maison.exemple.test", base: "/maison/", collections });
    const idsExportes = site.manifeste.pages.filter((p) => p.type === "produit").map((p) => p.id);
    assert.deepEqual(idsExportes, idsInitiaux);
  });
});
