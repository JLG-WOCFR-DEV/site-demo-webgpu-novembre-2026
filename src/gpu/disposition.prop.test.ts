import assert from "node:assert/strict";
import test from "node:test";
import * as fc from "fast-check";
import { dispositionDe, pas, structures } from "./disposition.ts";

const TYPES_WGSL = [
  "f32",
  "u32",
  "i32",
  "f16",
  "vec2f",
  "vec3f",
  "vec4f",
  "vec2u",
  "vec4i",
  "mat2x2f",
  "mat3x3f",
  "mat4x4f",
  "array<f32, 4>",
  "array<vec4f, 2>",
] as const;

const arbType = fc.constantFrom(...TYPES_WGSL);

test("disposition WGSL (fast-check) : alignement, non-chevauchement et taille multiple de l'alignement", async () => {
  await fc.assert(
    fc.property(fc.array(arbType, { minLength: 1, maxLength: 10 }), (types) => {
      const lignes = types.map((t, i) => `  c${i}: ${t},`).join("\n");
      const src = `struct S {\n${lignes}\n};`;
      const map = structures(src);
      const s = map.get("S");
      assert.ok(s, "structure S attendue");

      // Alignement puissance de 2 dans [2, 16]
      assert.ok(s.alignement >= 2 && s.alignement <= 16);
      assert.equal(s.alignement & (s.alignement - 1), 0);
      assert.equal(s.taille % s.alignement, 0);

      let finPrec = 0;
      for (const ch of s.champs) {
        assert.equal(ch.decalage % ch.alignement, 0);
        assert.ok(ch.decalage >= finPrec);
        assert.ok(ch.taille > 0);
        finPrec = ch.decalage + ch.taille;
      }
      assert.ok(s.taille >= finPrec);
      assert.ok(s.taille < finPrec + s.alignement);
    }),
    { numRuns: 300 },
  );
});

test("pas d'un tableau WGSL (fast-check) : toujours multiple de l'alignement et >= taille", async () => {
  const vide = new Map();
  await fc.assert(
    fc.property(arbType, (t) => {
      const d = dispositionDe(t, vide);
      const p = pas(t, vide);
      assert.ok(p >= d.taille);
      assert.equal(p % d.alignement, 0);
      assert.ok(p < d.taille + d.alignement);
    }),
    { numRuns: 100 },
  );
});
