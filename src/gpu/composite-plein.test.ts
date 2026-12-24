import { test } from "node:test";
import assert from "node:assert/strict";
import { CUI, FILTRES, groupeDuType, IMPRESSION, KINDS_AT, LOURDS, MATIERES, masqueComposition, meilleureComposition, PAPER, PETITS, RARES, STAGES_AT, TOUS, TRAME, TRAME_AT } from "./composite-plein.ts";
import { decalage, structures } from "./disposition.ts";
import { A11Y_AT, CREASE_AT, CUI_AT, GRID_AT, MATTER_AT, PRINT_AT, TAILLES, TEAR_AT } from "./tampons.ts";
import { composite, COMPOSITE, elaguer, GROUPES, MAX_STAGES } from "./wgsl.ts";

test("composition : les décalages des plaques sont ceux de la structure Post", () => {
  const post = structures(COMPOSITE).get("Post")!;
  assert.equal(decalage(post, "stages") / 4, STAGES_AT);
  assert.equal(decalage(post, "kinds") / 4, KINDS_AT);
  assert.equal(decalage(post, "chain") / 4 + 2, TRAME_AT);
});

test("composition : un groupe absent du masque n'est pas écrit, un groupe présent l'est", () => {
  assert.equal(Object.values(GROUPES).reduce<number>((a, b) => a | b, 0), TOUS);
  assert.equal(LOURDS | PETITS, TOUS);
  const fs = (masque: number) => composite(masque).split("fn fs(")[1]!.split("\nfn ")[0]!;
  for (const [groupe, appels] of [
    [FILTRES, ["image_filter("]],
    [PAPER, ["paper_filter("]],
    [MATIERES, ["matter("]],
    [CUI, ["cui_offset(", "cui_color("]],
    [IMPRESSION, ["sort_pull(", "printed(", "print_shade"]],
    [TRAME, ["halftone("]],
    [RARES, ["m_dust(", "crease_grad(", "tear_edge(", "screen_warp(", "screen_finish(", "simulate_vision(", "grid_overlay("]],
  ] as const) {
    for (const a of appels) {
      assert.ok(!fs(TOUS & ~groupe).includes(a), `${a} écrit sans son groupe`);
      assert.ok(fs(groupe).includes(a), `${a} absent de son groupe`);
    }
  }
});

test("composition : les fonctions jamais appelées partent, même du texte sans sauts de ligne de la construction", () => {
  const compact = "struct V{a:f32}@fragment fn fs()->f32{if(true){return un(1.0);}return 0.0;}fn un(x:f32)->f32{return deux(x);}fn trois()->f32{return un(2.0);}const K=1.0;fn deux(x:f32)->f32{return x*K;}";
  const rendu = elaguer(compact, ["fs"]);
  assert.deepEqual([...rendu.matchAll(/\bfn (\w+)/g)].map((m) => m[1]), ["fs", "un", "deux"]);
  assert.ok(rendu.includes("struct V{a:f32}") && rendu.includes("const K=1.0;"));
});

test("composition : le groupe de chaque type de plaque", () => {
  // engine.ts, STAGE_KIND : 1 ouverture, 2 trame, 3 filtre, 4…9 matières, 10 lentille, 11 poussière, 12 Paper.
  const attendu: Record<number, number> = { 0: 0, 1: TRAME, 2: TRAME, 3: FILTRES, 4: MATIERES, 5: MATIERES, 6: MATIERES, 7: MATIERES, 8: MATIERES, 9: MATIERES, 10: 0, 11: RARES, 12: PAPER };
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
  assert.equal(masqueComposition(post), 0, "ouverture sans trame, poussière au repos : rien");
  plaque(2, 100, 5 + 16 * 3);
  assert.equal(masqueComposition(post), MATIERES, "une matière porte sa couche de traces (type + 16 × couche)");
  plaque(3, 0, 12);
  assert.equal(masqueComposition(post), MATIERES, "une plaque sans largeur ne compte pas");
  plaque(MAX_STAGES - 1, 80, 12);
  assert.equal(masqueComposition(post), MATIERES | PAPER);
  post[CUI_AT] = 3;
  assert.equal(masqueComposition(post), MATIERES | PAPER | CUI);
});

test("composition : les petits groupes, aux conditions du shader", () => {
  const image = (o: Record<number, number>) => {
    const post = new Float32Array(TAILLES.Post / 4);
    for (const [i, v] of Object.entries(o)) post[+i] = v;
    return masqueComposition(post);
  };
  const plaque = (type: number) => ({ [STAGES_AT + 2]: 100, [KINDS_AT]: type });
  assert.equal(image(plaque(1)), 0, "trame éteinte");
  assert.equal(image({ ...plaque(1), [TRAME_AT]: 1 }), TRAME);
  assert.equal(image({ ...plaque(11), [MATTER_AT + 3]: 0.5 }), RARES);
  assert.equal(image({ [PRINT_AT + 2]: 1 }), 0, "aucun chapitre à l'écran");
  assert.equal(image({ [PRINT_AT]: 2, [PRINT_AT + 2]: 1 }), IMPRESSION);
  for (const i of [MATTER_AT + 2, CREASE_AT, TEAR_AT, A11Y_AT, GRID_AT]) assert.equal(image({ [i]: 1 }), RARES, `décalage ${i}`);
});

test("composition : la meilleure pipeline prête", () => {
  assert.equal(meilleureComposition([0], 0), 0);
  assert.equal(meilleureComposition([0], FILTRES), 0, "rien d'autre de prêt : la légère");
  assert.equal(meilleureComposition([0, FILTRES | MATIERES, TOUS], FILTRES), FILTRES | MATIERES, "la plus petite qui couvre");
  assert.equal(meilleureComposition([0, FILTRES, PAPER], FILTRES | PAPER | MATIERES), FILTRES, "aucune ne couvre : celle qui couvre le plus");
  assert.equal(meilleureComposition([0, PAPER, FILTRES | MATIERES], FILTRES | PAPER | MATIERES), FILTRES | MATIERES);
  assert.equal(meilleureComposition([0, TOUS], CUI), TOUS);
  assert.equal(meilleureComposition([IMPRESSION], CUI), IMPRESSION, "la première prête, à défaut");
});
