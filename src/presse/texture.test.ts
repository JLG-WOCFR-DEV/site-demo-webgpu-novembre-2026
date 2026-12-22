import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  empaqueterUniformesTexture,
  fondRepliTexture,
  lireReglagesTexture,
  PRESETS_TEXTURE,
  presetTextureDe,
  tailleRendu,
  TEXTURE_WGSL,
  FLOTTANTS_UNIFORMES,
} from "./texture.ts";

describe("presse/texture — surfaces procédurales WGSL (8 familles)", () => {
  it("expose 8 familles distinctes avec préréglages cohérents et shader WGSL valide", () => {
    const noms = Object.keys(PRESETS_TEXTURE);
    assert.equal(noms.length, 8);
    const ids = new Set(Object.values(PRESETS_TEXTURE).map((p) => p.id));
    assert.equal(ids.size, 8);
    assert.match(TEXTURE_WGSL, /@fragment fn fs/);
    assert.match(TEXTURE_WGSL, /@vertex fn vs/);
  });

  it("lit et borne les attributs data-texture* en mode fail-closed", () => {
    const map = new Map<string, string>([
      ["data-texture", "marbre"],
      ["data-texture-echelle", "2.5"],
      ["data-texture-rugosite", "99"],
      ["data-texture-relief", "-5"],
      ["data-texture-rotation", "45"],
      ["data-texture-graine", "1337"],
      ["data-texture-lumiere", "nuit"],
      ["data-texture-couleur", "#123456"],
      ["data-texture-accent", "invalide"],
    ]);
    const r = lireReglagesTexture((k) => map.get(k) ?? null);
    assert.equal(r.preset, "marbre");
    assert.equal(r.echelle, 2.5);
    assert.equal(r.rugosite, 1);
    assert.equal(r.relief, 0);
    assert.equal(r.rotation, 45);
    assert.equal(r.graine, 1337);
    assert.equal(r.lumiere, "nuit");
    assert.equal(r.couleur, "#123456");
    assert.equal(r.accent, PRESETS_TEXTURE.marbre.accent);

    assert.equal(presetTextureDe("inconnu"), "papier");
  });

  it("produit un repli CSS et un tampon d'uniformes déterministes", () => {
    const r = lireReglagesTexture((k) => (k === "data-texture" ? "carbone" : null));
    assert.match(fondRepliTexture(r), /^linear-gradient\(/);
    const u = empaqueterUniformesTexture(r, { largeur: 800, hauteur: 600 });
    assert.equal(u.length, FLOTTANTS_UNIFORMES);
    assert.deepEqual([...u.slice(0, 2)], [800, 600]);
    assert.equal(u[7], PRESETS_TEXTURE.carbone.id);
    // Autant de flottants que `struct Params` en compte : quatre par vec4f.
    const params = /struct Params \{([\s\S]*?)\};/.exec(TEXTURE_WGSL)![1]!;
    assert.equal(params.match(/vec4f/g)!.length * 4, FLOTTANTS_UNIFORMES);
  });

  it("une tuile ne tourne que par quarts de tour, sinon ses bords ne se raccordent plus", () => {
    const r = { ...lireReglagesTexture(() => null), rotation: 55 };
    assert.ok(Math.abs(empaqueterUniformesTexture(r, { largeur: 64, hauteur: 64, tuile: true })[3]! - Math.PI / 2) < 1e-6);
    assert.ok(Math.abs(empaqueterUniformesTexture(r, { largeur: 64, hauteur: 64 })[3]! - (55 * Math.PI) / 180) < 1e-6);
  });

  it("borne la taille du rendu à la carte et à quatre millions de pixels, sans déformer", () => {
    assert.deepEqual(tailleRendu(400, 300, 2, 8192), { largeur: 800, hauteur: 600, densite: 2 });
    for (const [l, h] of [[1280, 9000], [3840, 2160], [200, 40000]] as const) {
      const v = tailleRendu(l, h, 2, 8192);
      assert.ok(v.largeur <= 8192 && v.hauteur <= 8192, `${l} × ${h}`);
      assert.ok(v.largeur * v.hauteur <= 4_194_304 * 1.01, `${l} × ${h}`);
      assert.ok(Math.abs(v.largeur / v.hauteur - l / h) < 0.02 * (l / h) + 1 / v.hauteur, `${l} × ${h} : proportions`);
    }
  });
});
