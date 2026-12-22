import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { PLANCHER_HALO, partHalo, seuilHalo } from "./seuil-halo.ts";
import { settings } from "../state.ts";
import { BLOOM } from "./wgsl.ts";

const c = fc.double({ min: 0, max: 1, noNaN: true });
const couleur = fc.tuple(c, c, c);
const MARGE = settings.light.threshold;

test("le papier ne rayonne jamais, quelle que soit sa couleur", async () => {
  await fc.assert(fc.property(couleur, (papier) => {
    const [t, k] = seuilHalo(papier, MARGE);
    assert.equal(partHalo(papier, t, k), 0);
  }), { numRuns: 2000 });
});

test("sur n'importe quel papier, une couleur sous le plancher ne s'ajoute pas à elle-même", async () => {
  await fc.assert(fc.property(couleur, couleur, (papier, photo) => {
    const [t, k] = seuilHalo(papier, MARGE);
    const part = partHalo(photo, t, k);
    if (Math.max(...photo) <= PLANCHER_HALO) assert.equal(part, 0);
    // Une couleur affichable (≤ 1) ne donne au halo que ce qui dépasse le plancher.
    assert.ok(part * Math.max(...photo) <= 1 - PLANCHER_HALO + 1e-9);
  }), { numRuns: 2000 });
});

test("les pages claires gardent leur seuil : papier + marge", () => {
  const [t] = seuilHalo([0.957, 0.945, 0.918], MARGE);
  assert.ok(Math.abs(t - (0.957 + MARGE)) < 1e-9);
});

test("partHalo suit la formule du shader", () => {
  for (const ligne of ["var soft = clamp(b - t + k, 0.0, 2.0 * k);", "soft = soft * soft / (4.0 * k);", "let w = max(soft, b - t) / max(b, 1e-4);"]) {
    assert.ok(BLOOM.includes(ligne), ligne);
  }
});
