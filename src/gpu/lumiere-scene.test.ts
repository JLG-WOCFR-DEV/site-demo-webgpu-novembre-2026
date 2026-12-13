import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculerReponseMatiere, PROFILS_LUMIERE, type FamilleMatiere, type ProfilEclairage } from "./lumiere-scene.ts";

describe("gpu/lumiere-scene — cohérence matière et lumière multi-surfaces (Lot 19)", () => {
  it("normalise les directions lumineuses et différencie les 4 matières sous les 3 profils", () => {
    for (const profil of Object.values(PROFILS_LUMIERE)) {
      const norme = Math.hypot(profil.direction.x, profil.direction.y, profil.direction.z);
      assert.ok(Math.abs(norme - 1) < 1e-6, `direction non unitaire pour ${profil.id}`);
    }

    const matieres: FamilleMatiere[] = ["papier", "verre", "textile", "metal"];
    const profils: ProfilEclairage[] = ["jour", "atelier", "nuit"];
    for (const p of profils) {
      const encreHex = p === "nuit" ? "#f4f1ea" : "#1c1a17";
      const reponses = matieres.map((m) => calculerReponseMatiere(m, p, { encreHex, gpuDisponible: true }));
      // Le métal et le verre réfléchissent plus que le papier mat.
      assert.ok(reponses[3]!.amplitudeLumiere > reponses[0]!.amplitudeLumiere);
      assert.ok(reponses[1]!.speculaire > reponses[2]!.speculaire);
      for (const r of reponses) {
        assert.ok(r.contrasteTexteGaranti >= 4.5);
      }
    }
  });

  it("active un voile de protection si le contraste direct échoue et ramène l'amplitude à 0 sans GPU", () => {
    const mauvaisContraste = calculerReponseMatiere("verre", "jour", {
      encreHex: "#e8e5df",
      fondSurfaceHex: "#f5f2eb",
      gpuDisponible: true,
    });
    assert.ok(mauvaisContraste.voileProtectionOpacite > 0);
    assert.ok(mauvaisContraste.contrasteTexteGaranti >= 4.5);

    const sansGpu = calculerReponseMatiere("metal", "atelier", {
      encreHex: "#1c1a17",
      gpuDisponible: false,
    });
    assert.equal(sansGpu.amplitudeLumiere, 0);
  });
});
