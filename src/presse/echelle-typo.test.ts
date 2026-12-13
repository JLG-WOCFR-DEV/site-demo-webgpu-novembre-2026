import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clampRole,
  COMPOSITIONS_TYPO,
  cssEchelleTypo,
  ROLES_TYPO,
  tailleEffectivePx,
} from "./echelle-typo.ts";

describe("presse/echelle-typo — échelle typographique éditoriale (Lot 17)", () => {
  it("définit les 5 rôles pour 3 compositions distinctes, lisibles à 320 px et réactives au zoom 200 %", () => {
    const cssSet = new Set<string>();
    for (const comp of Object.values(COMPOSITIONS_TYPO)) {
      const css = cssEchelleTypo(comp);
      cssSet.add(css);

      for (const role of ROLES_TYPO) {
        const spec = comp.roles[role];
        assert.match(clampRole(spec), /^clamp\([0-9.]+rem, [0-9.]+rem \+ [0-9.]+vw, [0-9.]+rem\)$/);

        const t320 = tailleEffectivePx(spec, 320, 1);
        const t1440 = tailleEffectivePx(spec, 1440, 1);
        const tZoom = tailleEffectivePx(spec, 1280, 2);

        assert.ok(t320 >= spec.minPx - 1e-6 && t320 <= spec.maxPx + 1e-6);
        assert.ok(t1440 >= t320, `l'échelle doit être monotone pour ${comp.id}/${role}`);
        // WCAG 1.4.4 : le zoom texte 200 % doit réellement agrandir le texte (utilise rem, pas seulement vw).
        assert.ok(tZoom >= t320 * 1.6, `zoom 200 % insuffisant pour ${comp.id}/${role}`);
        assert.ok(spec.interlignage >= 1.05);
      }

      // Hiérarchie claire : titre > introduction > surtitre à 320 px comme à 1440 px.
      for (const w of [320, 1440]) {
        assert.ok(tailleEffectivePx(comp.roles.titre, w) > tailleEffectivePx(comp.roles.introduction, w));
        assert.ok(tailleEffectivePx(comp.roles.introduction, w) > tailleEffectivePx(comp.roles.surtitre, w));
      }
    }
    assert.equal(cssSet.size, 3, "les 3 compositions doivent être distinctes");
  });
});
