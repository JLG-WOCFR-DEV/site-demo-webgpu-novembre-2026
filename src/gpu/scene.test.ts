import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  creerCacheRessources,
  estimerOctetsRessource,
  planifierScene,
  sceneMaisonLumiere,
  type DescripteurRessource,
  type EtapeScene,
} from "./scene.ts";

describe("gpu/scene — description de scène et partage de ressources (Lots 13b et 13c)", () => {
  it("construit un plan déterministe (image, masque, lumière) respectant le composite fusionné", () => {
    const a = sceneMaisonLumiere(1200, 1600, false);
    const b = sceneMaisonLumiere(1200, 1600, false);
    assert.equal(a.empreinte, b.empreinte);
    assert.deepEqual(
      a.ordre.map((e) => e.id),
      ["etape-masque", "etape-lumiere", "composite-final"],
    );
    assert.equal(a.ordre.at(-1)!.fusionnee, true);
    assert.deepEqual(a.consommateurs.get("masque"), ["etape-lumiere"]);
  });

  it("détecte entrée manquante, producteur en double, dépendance circulaire et retour temporel non déclaré", () => {
    const baseRes: DescripteurRessource[] = [
      { id: "img", format: "rgba8unorm", largeur: 640, hauteur: 480, usages: ["texture"], externe: true },
      { id: "a", format: "rgba8unorm", largeur: 640, hauteur: 480, usages: ["cible", "texture"] },
      { id: "b", format: "rgba8unorm", largeur: 640, hauteur: 480, usages: ["cible", "texture"] },
    ];

    // Entrée manquante
    assert.throws(
      () =>
        planifierScene(baseRes, [
          { id: "e1", libelle: "e1", entrees: ["absente"], sortie: "a", cause: "signal" },
        ]),
      /Entrée manquante/,
    );

    // Deux producteurs incompatibles pour la même sortie
    assert.throws(
      () =>
        planifierScene(baseRes, [
          { id: "e1", libelle: "e1", entrees: ["img"], sortie: "a", cause: "signal" },
          { id: "e2", libelle: "e2", entrees: ["img"], sortie: "a", cause: "signal" },
        ]),
      /producteurs incompatibles/,
    );

    // Dépendance circulaire
    const cycle: EtapeScene[] = [
      { id: "e1", libelle: "e1", entrees: ["b"], sortie: "a", cause: "signal" },
      { id: "e2", libelle: "e2", entrees: ["a"], sortie: "b", cause: "signal" },
    ];
    assert.throws(() => planifierScene(baseRes, cycle), /Dépendance circulaire/);

    // Retour temporel interdit sur une ressource non marquée temporelle: true
    assert.throws(
      () =>
        planifierScene(baseRes, [
          { id: "e1", libelle: "e1", entrees: ["img"], entreesPrecedentes: ["a"], sortie: "a", cause: "toujours" },
        ]),
      /Retour temporel interdit/,
    );

    // Retour temporel autorisé lorsque la ressource est explicitement marquée temporelle: true
    const resTemp: DescripteurRessource[] = [
      baseRes[0]!,
      { ...baseRes[1]!, temporelle: true },
    ];
    const planTemp = planifierScene(resTemp, [
      { id: "e1", libelle: "e1", entrees: ["img"], entreesPrecedentes: ["a"], sortie: "a", cause: "toujours" },
    ]);
    assert.equal(planTemp.ordre.length, 1);
  });

  it("partage un masque entre deux consommateurs, économise une allocation et interdit toute réutilisation après perte GPU", () => {
    const plan = sceneMaisonLumiere(800, 1000, true);
    assert.deepEqual(plan.consommateurs.get("masque"), ["etape-lumiere", "etape-lisere"]);

    let compteur = 0;
    const detruits: string[] = [];
    const cache = creerCacheRessources<{ tag: string; appareil: string }>({
      appareilId: "gpu-1",
      creer(desc, appareilId) {
        compteur++;
        return { tag: `${desc.id}#${compteur}@${desc.largeur}x${desc.hauteur}`, appareil: appareilId };
      },
      detruire(val) {
        detruits.push(val.tag);
      },
    });

    const descMasque = plan.ressources.get("masque")!;
    // Les deux consommateurs demandent le même masque : 1 seule allocation, 1 réponse cache.
    const ref1 = cache.obtenir(descMasque);
    const ref2 = cache.obtenir(descMasque);
    assert.equal(ref1, ref2);
    assert.equal(cache.stats().allocations, 1);
    assert.equal(cache.stats().reponsesCache, 1);
    assert.equal(cache.stats().octetsActifs, estimerOctetsRessource(descMasque));

    // Redimensionnement : l'ancienne texture est détruite, une nouvelle est allouée.
    const descRedim: DescripteurRessource = { ...descMasque, largeur: 1600, hauteur: 2000 };
    const refRedim = cache.obtenir(descRedim);
    assert.notEqual(refRedim, ref1);
    assert.ok(detruits.includes(ref1.tag));

    // Perte et reprise d'appareil GPU : impossible de réutiliser une texture de gpu-1.
    const liberees = cache.changerAppareil("gpu-2");
    assert.equal(liberees, 1);
    assert.equal(cache.stats().actives, 0);
    const refApresPerte = cache.obtenir(descRedim);
    assert.equal(refApresPerte.appareil, "gpu-2");
    assert.notEqual(refApresPerte, refRedim);

    // 10 cycles de redimensionnement + démontage : zéro fuite (actives === 0).
    for (let i = 1; i <= 10; i++) {
      cache.obtenir({ ...descMasque, largeur: 400 + i * 10, hauteur: 600 + i * 10 });
    }
    cache.libererTout();
    assert.equal(cache.stats().actives, 0);
    assert.equal(cache.stats().allocations, cache.stats().liberees);
  });
});
