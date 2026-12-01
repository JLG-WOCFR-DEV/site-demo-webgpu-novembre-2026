import { test } from "node:test";
import assert from "node:assert/strict";
import { constantesComposition, CUI, FILTRES, groupeDuType, KINDS_AT, MATIERES, masqueComposition, meilleureComposition, PAPER, STAGES_AT, TOUS } from "./composite-plein.ts";
import { decalage, structures } from "./disposition.ts";
import { CUI_AT, TAILLES } from "./tampons.ts";
import { COMPOSITE, COMPOSITE_GROUPES, MAX_STAGES } from "./wgsl.ts";

test("composition : les décalages des plaques sont ceux de la structure Post", () => {
  const post = structures(COMPOSITE).get("Post")!;
  assert.equal(decalage(post, "stages") / 4, STAGES_AT);
  assert.equal(decalage(post, "kinds") / 4, KINDS_AT);
});

test("composition : chaque groupe est une constante surchargeable, vraie par défaut, qui garde un appel", () => {
  assert.equal(COMPOSITE_GROUPES.length, 4);
  for (const nom of COMPOSITE_GROUPES) {
    assert.match(COMPOSITE, new RegExp(`override ${nom}: bool = true;`), nom);
    assert.match(COMPOSITE, new RegExp(`if \\(${nom}\\b`), `${nom} ne garde aucun appel`);
  }
  // Les appels coûteux ne passent que par leur constante.
  for (const [appel, nom] of [
    ["image_filter(px, stage)", "COMPOSITE_FILTRES"],
    ["paper_filter(px, stage, stageIdx)", "COMPOSITE_PAPER"],
    ["matter(kind, px, stage)", "COMPOSITE_MATIERES"],
    ["cui_offset(px);", "COMPOSITE_CUI"],
    ["cui_color(px, col, lens)", "COMPOSITE_CUI"],
  ] as const) {
    // L'appel est sur la ligne de sa condition, ou sur celle d'après.
    const lignes = COMPOSITE.slice(COMPOSITE.indexOf("fn fs(")).split("\n");
    const i = lignes.findIndex((l) => l.includes(appel));
    assert.ok(i > 0 && (lignes[i]!.includes(nom) || lignes[i - 1]!.includes(nom)), `${appel} hors de ${nom}`);
  }
});

test("composition : le groupe de chaque type de plaque", () => {
  // engine.ts, STAGE_KIND : 1 ouverture, 2 trame, 3 filtre, 4…9 matières, 10 lentille, 11 poussière, 12 Paper.
  const attendu: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: FILTRES, 4: MATIERES, 5: MATIERES, 6: MATIERES, 7: MATIERES, 8: MATIERES, 9: MATIERES, 10: 0, 11: 0, 12: PAPER };
  for (const [k, g] of Object.entries(attendu)) assert.equal(groupeDuType(+k), g, `type ${k}`);
});

test("composition : le masque d'une image se lit dans ses uniformes", () => {
  const post = new Float32Array(TAILLES.Post / 4);
  assert.equal(masqueComposition(post), 0);
  const plaque = (i: number, w: number, type: number) => {
    post.set([10, 10, w, 50], STAGES_AT + i * 4);
    post[KINDS_AT + i] = type;
  };
  plaque(0, 100, 1);
  plaque(1, 100, 11);
  assert.equal(masqueComposition(post), 0, "ouverture et poussière : la légère suffit");
  plaque(2, 100, 5 + 16 * 3);
  assert.equal(masqueComposition(post), MATIERES, "une matière porte sa couche de traces (type + 16 × couche)");
  plaque(3, 0, 12);
  assert.equal(masqueComposition(post), MATIERES, "une plaque sans largeur ne compte pas");
  plaque(MAX_STAGES - 1, 80, 12);
  assert.equal(masqueComposition(post), MATIERES | PAPER);
  post[CUI_AT] = 3;
  assert.equal(masqueComposition(post), MATIERES | PAPER | CUI);
});

test("composition : constantes d'un masque", () => {
  assert.deepEqual(Object.values(constantesComposition(0)), [0, 0, 0, 0]);
  assert.deepEqual(Object.values(constantesComposition(TOUS)), [1, 1, 1, 1]);
  assert.deepEqual(constantesComposition(PAPER | CUI), { COMPOSITE_FILTRES: 0, COMPOSITE_PAPER: 1, COMPOSITE_MATIERES: 0, COMPOSITE_CUI: 1 });
});

test("composition : la meilleure pipeline prête", () => {
  assert.equal(meilleureComposition([0], 0), 0);
  assert.equal(meilleureComposition([0], FILTRES), 0, "rien d'autre de prêt : la légère");
  assert.equal(meilleureComposition([0, FILTRES | MATIERES, TOUS], FILTRES), FILTRES | MATIERES, "la plus petite qui couvre");
  assert.equal(meilleureComposition([0, FILTRES, PAPER], FILTRES | PAPER | MATIERES), FILTRES, "aucune ne couvre : celle qui couvre le plus");
  assert.equal(meilleureComposition([0, PAPER, FILTRES | MATIERES], FILTRES | PAPER | MATIERES), FILTRES | MATIERES);
  assert.equal(meilleureComposition([0, TOUS], CUI), TOUS);
});
