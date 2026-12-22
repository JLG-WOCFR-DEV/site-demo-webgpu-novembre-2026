import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { Ressort, REGLAGES } from "../presse/gesture.ts";
import { estimerOctetsVerreHdr, niveauxGivre, niveauxPourRayon, REDUIRE, VERRE_HDR } from "./verre-hdr.ts";

describe("gpu/verre-hdr et geste — Lots 26a, 26b et 26c", () => {
  it("26a/26b : le verre calcule exactement les niveaux que son shader lit, à tout rayon et à toute taille", async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0.01, max: 200, noNaN: true }), fc.integer({ min: 1, max: 8192 }), fc.integer({ min: 1, max: 8192 }), (rayon, l, h) => {
        const disponibles = niveauxGivre(l, h) - 1;
        const calcules = niveauxPourRayon(rayon, disponibles);
        // Le calcul du shader, avec la vue limitée aux niveaux calculés.
        const lod = Math.min(Math.max(Math.log2(Math.max(rayon, 1)) - 1, 0), calcules);
        const dispersion = Math.min(lod + 1, calcules);
        assert.ok(Math.ceil(dispersion) <= calcules, "aucun niveau périmé lu");
        // La limite ne change le rendu que si la texture n'a pas plus de niveaux.
        if (calcules < disponibles) assert.equal(dispersion, Math.max(Math.log2(Math.max(rayon, 1)) - 1, 0) + 1);
        // Et aucun niveau n'est calculé pour rien.
        assert.ok(calcules === 0 || calcules - 1 < dispersion);
      }),
    );
    assert.equal(niveauxPourRayon(0, 6), 0);
    assert.ok(estimerOctetsVerreHdr(1280, 800, 7, 3, 8) < 1280 * 800 * 8 * 1.34 + 1000, "les niveaux réduits ajoutent un tiers");

    // Les deux shaders WGSL de verre-hdr.ts sont exportés pour la vérification Dawn.
    assert.match(VERRE_HDR, /@fragment fn fs/);
    assert.match(REDUIRE, /@fragment fn fs/);
  });

  it("26c : simulation à 165 Hz identique à 60 Hz pour la physique du geste (Ressort exact)", () => {
    const simuler = (hz: number) => {
      const r = new Ressort(0, REGLAGES.lacher, "espace");
      r.lacher(1000, 320);
      const dt = 1 / hz;
      const pas = Math.round(0.25 * hz);
      for (let i = 0; i < pas; i++) r.pas(dt);
      return { x: r.x, v: r.v };
    };
    const r60 = simuler(60);
    const r165 = simuler(165);
    assert.ok(Math.abs(r165.x - r60.x) < 1.5, `écart position 165 Hz vs 60 Hz trop élevé : ${Math.abs(r165.x - r60.x)}`);
  });
});
