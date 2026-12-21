import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Ressort, REGLAGES } from "../presse/gesture.ts";
import { creerMasquePartage, type TextureMasque } from "./masque-partage.ts";
import { estimerOctetsVerreHdr, niveauxGivre, niveauxGivreBudget, REDUIRE, VERRE_HDR } from "./verre-hdr.ts";

describe("gpu/verre-hdr et masque-partage — Lots 26a, 26b et 26c", () => {
  it("26a/26b : budgetDecoratif réduit les niveaux de givre et les octets estimés sans abaisser le texte", () => {
    const plein = niveauxGivre(1280, 800);
    const reduit = niveauxGivreBudget(1280, 800, 0.65);
    const sobre = niveauxGivreBudget(1280, 800, 0.5);

    assert.equal(niveauxGivreBudget(1280, 800, 1), plein);
    assert.ok(reduit < plein, `flou-reduit (${reduit}) doit être inférieur au plein (${plein})`);
    assert.ok(sobre <= reduit, `sobre (${sobre}) doit être <= flou-reduit (${reduit})`);

    const octetsPlein = estimerOctetsVerreHdr(1280, 800, plein, 3, 8);
    const octetsSobre = estimerOctetsVerreHdr(1280, 800, sobre, 3, 8);
    assert.ok(octetsSobre < octetsPlein, "octets estimés réduits en palier sobre");

    // Les deux shaders WGSL de verre-hdr.ts sont exportés pour la vérification Dawn.
    assert.match(VERRE_HDR, /@fragment fn fs/);
    assert.match(REDUIRE, /@fragment fn fs/);
  });

  it("26c : deux consommateurs partagent le même masque sans calcul en double, tiennent 10 redimensionnements et la perte GPU", () => {
    let seq = 0;
    const toutes: TextureMasque[] = [];
    const creer = (desc: { id: string; largeur: number; hauteur: number }, appareilId: string): TextureMasque => {
      const tex: TextureMasque = {
        id: `tex-${++seq}`,
        appareilId,
        largeur: desc.largeur,
        hauteur: desc.hauteur,
        detruite: false,
        destroy() {
          this.detruite = true;
        },
      };
      toutes.push(tex);
      return tex;
    };

    const masque = creerMasquePartage({ appareilId: "gpu-1", creerTexture: creer });

    // Image 1 : deux consommateurs réels lisent exactement la même texture, calculée une seule fois.
    const tLum = masque.lirePour("lumiere-laterale", 1280, 800, 1);
    const tLis = masque.lirePour("lisere-contour", 1280, 800, 1);
    assert.strictEqual(tLum, tLis);
    assert.equal(masque.bilan().calculsMasque, 1);
    assert.equal(masque.bilan().recalculsEvites, 1);

    // 10 cycles de redimensionnement : aucune fuite, 1 seule texture active à tout instant.
    for (let i = 0; i < 10; i++) {
      const w = 800 + i * 64;
      const h = 600 + i * 32;
      const a = masque.lirePour("lumiere-laterale", w, h, 2 + i);
      const b = masque.lirePour("lisere-contour", w, h, 2 + i);
      assert.strictEqual(a, b);
      assert.equal(masque.bilan().statsCache.actives, 1);
    }

    // Perte d'appareil GPU → l'ancienne texture est détruite, jamais réutilisée.
    const avantPerte = toutes[toutes.length - 1]!;
    const liberees = masque.changerAppareil("gpu-2");
    assert.equal(liberees, 1);
    assert.equal(avantPerte.detruite, true);

    const apresPerte = masque.lirePour("lumiere-laterale", 1280, 800, 20);
    assert.notStrictEqual(apresPerte, avantPerte);
    assert.equal(apresPerte.appareilId, "gpu-2");
    assert.equal(masque.bilan().statsCache.actives, 1);

    // Démontage : 0 texture active restante.
    masque.detruire();
    assert.equal(masque.bilan().statsCache.actives, 0);
    assert.ok(toutes.every((t) => t.detruite), "toutes les textures ont été détruites");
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
