import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluerCameraPlans } from "./camera-plans.ts";

describe("presse/camera-plans — profondeur et caméra trois plans (Lot 18)", () => {
  it("ne découvre jamais aucun bord aux extrêmes p=0 et p=1 sur écran étroit comme large", () => {
    for (const [largeurCadre, hauteurCadre] of [
      [320, 480],
      [1440, 900],
      [1920, 600],
    ] as const) {
      for (const p of [0, 0.25, 0.5, 0.75, 1]) {
        const plans = evaluerCameraPlans(p, { largeurCadre, hauteurCadre });
        assert.equal(plans.length, 3);
        for (const pl of plans) {
          assert.ok(
            Math.abs(pl.translationXPx) <= pl.margeXPx + 1e-9,
            `bord X découvert sur ${pl.nom} à p=${p} (${largeurCadre}×${hauteurCadre})`,
          );
          assert.ok(
            Math.abs(pl.translationYPx) <= pl.margeYPx + 1e-9,
            `bord Y découvert sur ${pl.nom} à p=${p} (${largeurCadre}×${hauteurCadre})`,
          );
        }
      }
    }
  });

  it("réduit proprement l'amplitude en mouvement réduit tout en conservant le point d'intérêt", () => {
    const plein = evaluerCameraPlans(1, { largeurCadre: 1200, hauteurCadre: 800, pointInteret: { x: 0.35, y: 0.4 } });
    const reduit = evaluerCameraPlans(1, {
      largeurCadre: 1200,
      hauteurCadre: 800,
      pointInteret: { x: 0.35, y: 0.4 },
      mouvementReduit: true,
    });

    assert.ok(Math.abs(reduit[2]!.translationYPx) < Math.abs(plein[2]!.translationYPx));
    assert.equal(reduit[1]!.origineX, 0.35);
    assert.equal(reduit[1]!.origineY, 0.4);
  });
});
