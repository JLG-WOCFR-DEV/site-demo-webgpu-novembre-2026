import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { creerSondeCout, percentile } from "./mesures.ts";

describe("gpu/mesures — sonde de coût réel (Lot 14a)", () => {
  it("sépare intervalle, temps JS et temps GPU (null si indisponible) et compte les images > 1,5 période", () => {
    const sonde = creerSondeCout(1000 / 60);
    // 18 images fluides (16,7 ms) + 2 images lentes (32 ms > 25 ms) sans mesure GPU disponible.
    for (let i = 0; i < 18; i++) {
      sonde.enregistrerImage({ intervalleMs: 16.67, tempsJsMs: 2.1, tempsGpuMs: null, soumissionGpu: true });
    }
    for (let i = 0; i < 2; i++) {
      sonde.enregistrerImage({ intervalleMs: 32, tempsJsMs: 4.5, tempsGpuMs: null, soumissionGpu: true });
    }
    // 5 secondes au repos sans soumission GPU.
    for (let i = 0; i < 5; i++) {
      sonde.enregistrerImage({ intervalleMs: 16.67, tempsJsMs: 0.1, auRepos: true, soumissionGpu: false });
    }

    const r = sonde.resumer();
    assert.equal(r.images, 25);
    assert.equal(r.imagesManquees, 2);
    assert.equal(r.tempsGpuDisponible, false);
    assert.equal(r.medianeGpuMs, null);
    assert.equal(r.p95GpuMs, null);
    assert.equal(r.soumissionsAuRepos, 0);
    assert.ok(r.p95IntervalleMs >= 32);
    assert.ok(r.medianeJsMs <= 2.1);
  });

  it("enregistre le temps GPU réel quand disponible et suit le pic mémoire des textures", () => {
    const sonde = creerSondeCout(1000 / 120);
    sonde.enregistrerTexture("scene", 1000, 1000, "rgba16float"); // 8 Mo
    sonde.enregistrerTexture("masque", 1000, 1000, "r8unorm"); // 1 Mo
    sonde.enregistrerImage({ intervalleMs: 8.33, tempsJsMs: 1.2, tempsGpuMs: 3.4, soumissionGpu: true });
    sonde.enregistrerImage({ intervalleMs: 8.33, tempsJsMs: 1.4, tempsGpuMs: 4.1, soumissionGpu: true });
    sonde.libererTexture("masque");

    const r = sonde.resumer();
    assert.equal(r.tempsGpuDisponible, true);
    assert.equal(r.medianeGpuMs, 3.4);
    assert.equal(r.p95GpuMs, 4.1);
    assert.equal(r.texturesActives, 1);
    assert.equal(r.octetsTexturesActifs, 8_000_000);
    assert.equal(r.picOctetsTextures, 9_000_000);
    assert.equal(percentile([10, 20, 30, 40], 50), 20);
  });
});
