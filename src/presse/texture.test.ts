import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  empaqueterUniformesTexture,
  fondRepliTexture,
  lireReglagesTexture,
  PRESETS_TEXTURE,
  presetTextureDe,
  TEXTURE_WGSL,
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
    const u = empaqueterUniformesTexture(r, 800, 600);
    assert.equal(u.length, 16);
    assert.equal(u[0], 800);
    assert.equal(u[1], 600);
    assert.equal(u[7], PRESETS_TEXTURE.carbone.id);
  });
});
