import { test } from "node:test";
import assert from "node:assert/strict";
import { decalage, pas, structures, type Structure } from "./disposition.ts";
import * as W from "./wgsl.ts";
import * as T from "./tampons.ts";

/* ───── Les règles du langage ───── */

test("disposition : vec3f suivi d'un f32 se loge dans les 16 octets", () => {
  const s = structures("struct A { a: vec3f, b: f32 };").get("A")!;
  assert.equal(decalage(s, "b"), 12);
  assert.equal(s.taille, 16);
  assert.equal(s.alignement, 16);
});

test("disposition : un tableau de vec3f a un pas de 16", () => {
  const s = structures("struct B { a: array<vec3f, 2>, c: f32 }").get("B")!;
  assert.equal(decalage(s, "c"), 32);
  assert.equal(s.taille, 48);
  assert.equal(pas("vec3f", new Map()), 16);
});

test("disposition : vec2f aligné sur 8, f32 puis vec4f aligné sur 16", () => {
  const s = structures("struct C { a: f32, b: vec2f, c: f32, d: vec4<f32> }").get("C")!;
  assert.deepEqual(
    s.champs.map((c) => c.decalage),
    [0, 8, 16, 32],
  );
  assert.equal(s.taille, 48);
});

test("disposition : matrices, structures imbriquées, attributs, tableau dynamique", () => {
  const m = structures(`
    struct In { a: vec3f, b: f32 };
    // Un commentaire avec struct Faux { x: f32 } ne compte pas.
    struct D {
      m3: mat3x3f,   /* 3 colonnes de 16 octets */
      m4: mat4x4<f32>,
      x: f32,
      s: In,
      @align(16) y: f32,
      @size(32) z: vec2f,
      u: atomic<u32>,
      r: array<In>,
    };
  `);
  assert.equal(m.has("Faux"), false);
  const d = m.get("D")!;
  const at = (n: string) => decalage(d, n);
  assert.equal(at("m3"), 0);
  assert.equal(at("m4"), 48);
  assert.equal(at("x"), 112);
  assert.equal(at("s"), 128);
  assert.equal(at("y"), 144);
  assert.equal(at("z"), 152);
  assert.equal(at("u"), 184);
  assert.equal(at("r"), 192);
  assert.equal(d.taille, 208);
});

test("disposition : un type inconnu lève une erreur", () => {
  assert.throws(() => structures("struct E { a: vec5f };"), /inconnu/);
});

/* ───── L'accord avec le moteur ───── */

/** Les sources WGSL exportées par wgsl.ts (toute chaîne qui déclare une structure). */
const SOURCES: [string, string][] = Object.entries(W as Record<string, unknown>).flatMap(([n, s]) =>
  typeof s === "string" && /\bstruct\s/.test(s) ? [[n, s] as [string, string]] : [],
);

/** Les structures en mémoire de toutes les sources ; une structure déclarée deux fois doit avoir la même disposition. */
function lire(sources: [string, string][]) {
  const toutes = new Map<string, Structure & { source: string }>();
  for (const [source, wgsl] of sources) {
    for (const s of structures(wgsl).values()) {
      if (s.champs.some((c) => c.decalage < 0)) continue; // entrées et sorties d'étape
      const deja = toutes.get(s.nom);
      if (deja) assert.deepEqual({ taille: s.taille, champs: s.champs }, { taille: deja.taille, champs: deja.champs }, `${s.nom} diffère entre ${deja.source} et ${source}`);
      else toutes.set(s.nom, { ...s, source });
    }
  }
  return toutes;
}

/** Les désaccords entre la table du moteur et le WGSL : vide si tout concorde. */
function ecarts(sources: [string, string][]) {
  const s = lire(sources);
  const out: string[] = [];
  for (const [nom, taille] of Object.entries(T.TAILLES)) {
    const st = s.get(nom);
    if (!st) out.push(`${nom} : structure absente du WGSL`);
    else if (st.taille !== taille) out.push(`${nom} : ${taille} octets dans le moteur, ${st.taille} dans le WGSL`);
  }
  const post = s.get("Post");
  const frame = s.get("Frame");
  if (frame && decalage(frame, "viewport") / 4 + 3 !== T.HEURE.Frame) out.push("Frame : l'heure n'est plus à HEURE.Frame");
  if (post) {
    if (decalage(post, "res") / 4 + 3 !== T.HEURE.Post) out.push("Post : l'heure n'est plus à HEURE.Post");
    const champs: [string, number][] = [
      ["print", T.PRINT_AT],
      ["a11y", T.A11Y_AT],
      ["casse", T.CASSE_AT],
      ["matter", T.MATTER_AT],
      ["screen", T.SCREEN_AT],
      ["crease", T.CREASE_AT],
      ["lensm", T.LENSM_AT],
      ["tear", T.TEAR_AT],
      ["grid", T.GRID_AT],
      ["cui", T.CUI_AT],
      ["pfk", T.PFK_AT],
      ["pfx", T.PFX_AT],
    ];
    for (const [champ, at] of champs) {
      const d = decalage(post, champ) / 4;
      if (d !== at) out.push(`Post.${champ} : écrit à ${at}, déclaré à ${d} (flottants)`);
    }
  }
  return out;
}

test("tampons : chaque taille du moteur est celle de sa structure WGSL", () => {
  assert.ok(SOURCES.length >= 10, "sources WGSL introuvables");
  assert.deepEqual(ecarts(SOURCES), []);
});

test("tampons : un champ ajouté au WGSL sans toucher au moteur fait échouer la vérification", () => {
  const ajout = (s: string) => s.replace("struct Frame {", "struct Frame {\n  extra: vec4f,");
  const modifiees = SOURCES.map(([n, s]) => [n, ajout(s)] as [string, string]);
  const e = ecarts(modifiees);
  assert.ok(e.some((x) => x.startsWith("Frame : 80 octets dans le moteur, 96 dans le WGSL")), e.join("\n"));
  assert.ok(e.includes("Frame : l'heure n'est plus à HEURE.Frame"), e.join("\n"));
  // Un champ inséré au milieu de Post décale tout ce qui suit.
  const post = SOURCES.map(([n, s]) => [n, s.replace(/(\n\s*a11y: vec4f,)/, "\n  nouveau: vec4f,$1")] as [string, string]);
  const ep = ecarts(post);
  assert.ok(ep.some((x) => x.startsWith("Post.a11y : écrit à")), ep.join("\n"));
  assert.ok(ep.some((x) => x.startsWith("Post : ")), ep.join("\n"));
});

test("tampons : le pas des tampons à décalage dynamique contient chaque structure et respecte l'alignement", () => {
  for (const nom of ["Plane", "Sheet", "Fire", "Proc"] as const) assert.ok(T.TAILLES[nom] <= T.PLANE_STRIDE, nom);
  assert.equal(T.PLANE_STRIDE % 256, 0);
});

test("tampons : les tampons uniformes ont une taille multiple de 16", () => {
  for (const [nom, taille] of Object.entries(T.TAILLES)) if (!["Glyph", "Elem", "Body", "Drop", "Box"].includes(nom)) assert.equal(taille % 16, 0, nom);
});
