/**
 * Masque partagé entre deux consommateurs réels (Lot 26c, bâti sur `src/gpu/scene.ts`).
 *
 * Deux usages distincts — `lumiere-laterale` et `lisere-contour` — consomment la même texture
 * `r8unorm` produite une seule fois par image ou par redimensionnement. Le cache strict par
 * appareil interdit toute réutilisation après perte du GPU et libère immédiatement les anciennes
 * dimensions lors des cycles de redimensionnement.
 */
import { creerCacheRessources, sceneMaisonLumiere, type DescripteurRessource, type StatsCacheRessources } from "./scene.ts";

export type ConsommateurMasque = "lumiere-laterale" | "lisere-contour";

export interface TextureMasque {
  readonly id: string;
  readonly appareilId: string;
  readonly largeur: number;
  readonly hauteur: number;
  detruite: boolean;
  destroy(): void;
}

export interface BilanMasquePartage {
  readonly appareilId: string;
  readonly largeur: number;
  readonly hauteur: number;
  readonly calculsMasque: number;
  readonly lecturesConsommateurs: Readonly<Record<ConsommateurMasque, number>>;
  readonly recalculsEvites: number;
  readonly etapesPlan: readonly string[];
  readonly statsCache: StatsCacheRessources;
}

export interface MasquePartage<T extends { destroy(): void }> {
  /** Lit le masque partagé pour un consommateur donné (ne le calcule qu'une seule fois par image/taille). */
  lirePour(consommateur: ConsommateurMasque, largeur: number, hauteur: number, imageId: number): T;
  /** Signale une perte ou un changement d'appareil GPU : détruit toutes les textures de l'ancien appareil. */
  changerAppareil(nouvelAppareilId: string, nouveauCreateur?: (desc: DescripteurRessource, appareilId: string) => T): number;
  /** Libère toutes les textures (démontage). */
  detruire(): number;
  /** Bilan chiffré des calculs, réutilisations et allocations. */
  bilan(): BilanMasquePartage;
}

export function creerMasquePartage<T extends { destroy(): void }>(options: {
  appareilId: string;
  creerTexture: (desc: DescripteurRessource, appareilId: string) => T;
  calculerMasque?: (texture: T, desc: DescripteurRessource) => void;
}): MasquePartage<T> {
  let creerTexture = options.creerTexture;
  let largeurCourante = 0;
  let hauteurCourante = 0;
  let derniereImageCalculee = -1;
  let calculsMasque = 0;
  let recalculsEvites = 0;
  const lectures: Record<ConsommateurMasque, number> = {
    "lumiere-laterale": 0,
    "lisere-contour": 0,
  };

  const cache = creerCacheRessources<T>({
    appareilId: options.appareilId,
    creer: (desc, id) => creerTexture(desc, id),
    detruire: (tex) => tex.destroy(),
  });

  function descripteur(largeur: number, hauteur: number): DescripteurRessource {
    return {
      id: "masque",
      format: "r8unorm",
      largeur: Math.max(1, Math.round(largeur)),
      hauteur: Math.max(1, Math.round(hauteur)),
      usages: ["cible", "texture"],
      dureeDeVie: "image",
    };
  }

  return {
    lirePour(consommateur, largeur, hauteur, imageId) {
      const desc = descripteur(largeur, hauteur);
      const tailleChangee = desc.largeur !== largeurCourante || desc.hauteur !== hauteurCourante;
      if (tailleChangee) {
        cache.invaliderDimensions((d) => d.largeur === desc.largeur && d.hauteur === desc.hauteur);
        largeurCourante = desc.largeur;
        hauteurCourante = desc.hauteur;
        derniereImageCalculee = -1;
      }

      const texture = cache.obtenir(desc);
      lectures[consommateur]++;

      if (derniereImageCalculee !== imageId) {
        derniereImageCalculee = imageId;
        calculsMasque++;
        options.calculerMasque?.(texture, desc);
      } else {
        recalculsEvites++;
      }
      return texture;
    },

    changerAppareil(nouvelAppareilId, nouveauCreateur) {
      if (nouveauCreateur) creerTexture = nouveauCreateur;
      derniereImageCalculee = -1;
      return cache.changerAppareil(nouvelAppareilId);
    },

    detruire() {
      derniereImageCalculee = -1;
      return cache.libererTout();
    },

    bilan() {
      const plan = sceneMaisonLumiere(Math.max(1, largeurCourante), Math.max(1, hauteurCourante), true);
      const stats = cache.stats();
      return {
        appareilId: stats.appareilId,
        largeur: largeurCourante,
        hauteur: hauteurCourante,
        calculsMasque,
        lecturesConsommateurs: { ...lectures },
        recalculsEvites,
        etapesPlan: plan.ordre.map((e) => e.id),
        statsCache: stats,
      };
    },
  };
}
