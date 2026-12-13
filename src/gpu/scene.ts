/**
 * Description déclarative de scène GPU et partage de ressources compatibles (Lots 13b et 13c).
 *
 * Pur et testable hors navigateur :
 * - Construit un plan d'exécution déterministe en respectant les étapes déjà fusionnées
 *   dans `composite-plein.ts` ;
 * - Détecte les entrées manquantes, les dépendances circulaires, les producteurs incompatibles
 *   et les retours temporels non déclarés ;
 * - Partage les ressources intermédiaires compatibles par appareil, format, dimensions, usages
 *   et durée de vie, et interdit toute réutilisation après perte/changement d'appareil.
 */

export type CauseRecalcul = "toujours" | "signal" | "redimensionnement" | "entree" | "jamais";
export type FormatRessource = "rgba8unorm" | "rgba16float" | "r8unorm" | "bgra8unorm";
export type UsageRessource = "texture" | "cible" | "stockage" | "copie";
export type DureeDeVieRessource = "image" | "persistante";

export interface DescripteurRessource {
  readonly id: string;
  readonly format: FormatRessource;
  readonly largeur: number;
  readonly hauteur: number;
  readonly usages: readonly UsageRessource[];
  /** Vrai si la ressource peut être lue comme état de l'image précédente (retour temporel explicite). */
  readonly temporelle?: boolean;
  /** Vrai si la ressource est fournie hors graphe (ex. image décodée, surface écran). */
  readonly externe?: boolean;
  /** Durée de vie attendue (défaut `"persistante"` si `temporelle`, sinon `"image"`). */
  readonly dureeDeVie?: DureeDeVieRessource;
}

export interface EtapeScene {
  readonly id: string;
  readonly libelle: string;
  readonly entrees: readonly string[];
  readonly sortie: string;
  /** Ressources explicitement conservées de l'image précédente (nécessite `temporelle: true`). */
  readonly entreesPrecedentes?: readonly string[];
  readonly cause: CauseRecalcul;
  /** Vrai si l'étape est déjà fusionnée dans le compositeur plein (sans aller-retour mémoire). */
  readonly fusionnee?: boolean;
}

export interface PlanScene {
  readonly ordre: readonly EtapeScene[];
  readonly ressources: ReadonlyMap<string, DescripteurRessource>;
  readonly producteurs: ReadonlyMap<string, string>;
  readonly consommateurs: ReadonlyMap<string, readonly string[]>;
  readonly empreinte: string;
}

/** Octets par pixel pour estimer l'empreinte mémoire d'une texture. */
export function octetsParPixel(format: FormatRessource): number {
  switch (format) {
    case "r8unorm":
      return 1;
    case "rgba8unorm":
    case "bgra8unorm":
      return 4;
    case "rgba16float":
      return 8;
  }
}

export function estimerOctetsRessource(r: Pick<DescripteurRessource, "format" | "largeur" | "hauteur">): number {
  return Math.max(0, Math.round(r.largeur)) * Math.max(0, Math.round(r.hauteur)) * octetsParPixel(r.format);
}

/**
 * Valide et ordonne les étapes d'une scène de manière déterministe.
 * Lève une erreur explicite en cas d'entrée manquante, producteur en double,
 * retour temporel non déclaré ou dépendance circulaire.
 */
export function planifierScene(
  ressources: readonly DescripteurRessource[],
  etapes: readonly EtapeScene[],
): PlanScene {
  const carteRessources = new Map<string, DescripteurRessource>();
  for (const r of ressources) {
    if (carteRessources.has(r.id)) {
      throw new Error(`Ressource déclarée deux fois : « ${r.id} »`);
    }
    if (!(r.largeur > 0 && r.hauteur > 0)) {
      throw new Error(`Dimensions invalides pour la ressource « ${r.id} » (${r.largeur}×${r.hauteur})`);
    }
    carteRessources.set(r.id, r);
  }

  const producteurs = new Map<string, string>();
  const parId = new Map<string, EtapeScene>();
  for (const etape of etapes) {
    if (parId.has(etape.id)) {
      throw new Error(`Étape déclarée deux fois : « ${etape.id} »`);
    }
    parId.set(etape.id, etape);

    const sortie = carteRessources.get(etape.sortie);
    if (!sortie) {
      throw new Error(`Sortie inconnue « ${etape.sortie} » pour l'étape « ${etape.id} »`);
    }
    if (sortie.externe) {
      throw new Error(`L'étape « ${etape.id} » ne peut pas produire la ressource externe « ${etape.sortie} »`);
    }
    const existant = producteurs.get(etape.sortie);
    if (existant) {
      throw new Error(
        `Deux producteurs incompatibles pour « ${etape.sortie} » : « ${existant} » et « ${etape.id} »`,
      );
    }
    producteurs.set(etape.sortie, etape.id);
  }

  // Vérifier les entrées courantes, les retours temporels et recenser les consommateurs.
  const consommateursMap = new Map<string, string[]>();
  const dependances = new Map<string, Set<string>>();
  const dependants = new Map<string, string[]>();
  const rangDeclaratif = new Map<string, number>();

  etapes.forEach((e, i) => {
    rangDeclaratif.set(e.id, i);
    dependances.set(e.id, new Set());
    dependants.set(e.id, []);
  });

  for (const etape of etapes) {
    for (const entree of etape.entrees) {
      const res = carteRessources.get(entree);
      if (!res) {
        throw new Error(`Entrée manquante « ${entree} » pour l'étape « ${etape.id} »`);
      }
      const prod = producteurs.get(entree);
      if (!res.externe && !prod) {
        throw new Error(`Aucun producteur pour l'entrée « ${entree} » requise par « ${etape.id} »`);
      }
      const liste = consommateursMap.get(entree) ?? [];
      if (!liste.includes(etape.id)) liste.push(etape.id);
      consommateursMap.set(entree, liste);

      if (prod) {
        if (prod === etape.id) {
          throw new Error(`Dépendance circulaire : « ${etape.id} » lit sa propre sortie « ${entree} »`);
        }
        dependances.get(etape.id)!.add(prod);
        dependants.get(prod)!.push(etape.id);
      }
    }

    for (const prec of etape.entreesPrecedentes ?? []) {
      const res = carteRessources.get(prec);
      if (!res) {
        throw new Error(`Entrée temporelle manquante « ${prec} » pour l'étape « ${etape.id} »`);
      }
      if (!res.temporelle) {
        throw new Error(
          `Retour temporel interdit sur « ${prec} » dans « ${etape.id} » : marquer la ressource temporelle: true`,
        );
      }
      const liste = consommateursMap.get(prec) ?? [];
      if (!liste.includes(etape.id)) liste.push(etape.id);
      consommateursMap.set(prec, liste);
    }
  }

  // Tri topologique déterministe (Kahn) départagé par l'ordre déclaratif.
  const degre = new Map<string, number>();
  const prets: string[] = [];
  for (const e of etapes) {
    const d = dependances.get(e.id)!.size;
    degre.set(e.id, d);
    if (d === 0) prets.push(e.id);
  }
  prets.sort((a, b) => rangDeclaratif.get(a)! - rangDeclaratif.get(b)!);

  const ordre: EtapeScene[] = [];
  while (prets.length > 0) {
    const id = prets.shift()!;
    ordre.push(parId.get(id)!);
    for (const suivant of dependants.get(id)!) {
      const d = degre.get(suivant)! - 1;
      degre.set(suivant, d);
      if (d === 0) {
        prets.push(suivant);
        prets.sort((a, b) => rangDeclaratif.get(a)! - rangDeclaratif.get(b)!);
      }
    }
  }

  if (ordre.length !== etapes.length) {
    const restants = etapes.filter((e) => !ordre.some((o) => o.id === e.id)).map((e) => e.id);
    throw new Error(`Dépendance circulaire détectée entre les étapes : ${restants.join(" → ")}`);
  }

  const empreinte = ordre
    .map((e) => `${e.id}:${e.entrees.join(",")}->${e.sortie}:${e.cause}${e.fusionnee ? ":F" : ""}`)
    .join("|");

  return {
    ordre,
    ressources: carteRessources,
    producteurs,
    consommateurs: consommateursMap,
    empreinte,
  };
}

/** Clé de compatibilité stricte pour le partage de ressources GPU (Lot 13c). */
export function cleCompatibilite(appareilId: string, r: DescripteurRessource): string {
  const usages = [...r.usages].sort().join("+");
  const vie: DureeDeVieRessource = r.dureeDeVie ?? (r.temporelle ? "persistante" : "image");
  return `${appareilId}|${r.id}|${r.format}|${r.largeur}x${r.hauteur}|${usages}|${vie}`;
}

export interface StatsCacheRessources {
  readonly appareilId: string;
  readonly actives: number;
  readonly allocations: number;
  readonly liberees: number;
  readonly reponsesCache: number;
  readonly octetsActifs: number;
}

export interface CacheRessources<T> {
  /** Obtient ou alloue une ressource compatible pour l'appareil courant. */
  obtenir(desc: DescripteurRessource): T;
  /** Redimensionne la scène : libère les ressources dont la taille ne correspond plus. */
  invaliderDimensions(valide: (desc: DescripteurRessource) => boolean): number;
  /** Changement ou perte d'appareil : détruit tout ce qui appartenait à l'ancien appareil. */
  changerAppareil(nouvelAppareilId: string): number;
  /** Libère toutes les ressources actives (démontage). */
  libererTout(): number;
  /** Statistiques cumulées et instantanées. */
  stats(): StatsCacheRessources;
}

/**
 * Cache de ressources GPU indexé par compatibilité stricte (appareil, id, format, dimensions, usages, durée de vie).
 * Garantit qu'aucune texture d'un appareil perdu ne peut jamais être réutilisée.
 */
export function creerCacheRessources<T>(options: {
  appareilId: string;
  creer: (desc: DescripteurRessource, appareilId: string) => T;
  detruire: (ressource: T, desc: DescripteurRessource) => void;
}): CacheRessources<T> {
  let appareilCourant = options.appareilId;
  const entrees = new Map<string, { valeur: T; desc: DescripteurRessource; appareilId: string }>();
  let allocations = 0;
  let liberees = 0;
  let reponsesCache = 0;

  function supprimerCle(cle: string): void {
    const e = entrees.get(cle);
    if (!e) return;
    entrees.delete(cle);
    liberees++;
    options.detruire(e.valeur, e.desc);
  }

  return {
    obtenir(desc: DescripteurRessource): T {
      const cle = cleCompatibilite(appareilCourant, desc);
      const existant = entrees.get(cle);
      if (existant && existant.appareilId === appareilCourant) {
        reponsesCache++;
        return existant.valeur;
      }
      // Si une ancienne version de la même ressource (taille/format différent) traîne, on la libère.
      for (const [k, v] of [...entrees.entries()]) {
        if (v.desc.id === desc.id) supprimerCle(k);
      }
      const valeur = options.creer(desc, appareilCourant);
      allocations++;
      entrees.set(cle, { valeur, desc, appareilId: appareilCourant });
      return valeur;
    },

    invaliderDimensions(valide: (desc: DescripteurRessource) => boolean): number {
      let n = 0;
      for (const [k, v] of [...entrees.entries()]) {
        if (!valide(v.desc)) {
          supprimerCle(k);
          n++;
        }
      }
      return n;
    },

    changerAppareil(nouvelAppareilId: string): number {
      const n = this.libererTout();
      appareilCourant = nouvelAppareilId;
      return n;
    },

    libererTout(): number {
      const n = entrees.size;
      for (const k of [...entrees.keys()]) supprimerCle(k);
      return n;
    },

    stats(): StatsCacheRessources {
      let octetsActifs = 0;
      for (const v of entrees.values()) octetsActifs += estimerOctetsRessource(v.desc);
      return {
        appareilId: appareilCourant,
        actives: entrees.size,
        allocations,
        liberees,
        reponsesCache,
        octetsActifs,
      };
    },
  };
}

/**
 * Scène témoin des Lots 13b et 13c : une photo, un masque partagé, une lumière latérale
 * et, en option, un deuxième consommateur du même masque (contour lumineux), tous deux
 * fusionnés vers le composite final.
 */
export function sceneMaisonLumiere(
  largeur: number,
  hauteur: number,
  deuxiemeConsommateur = false,
): PlanScene {
  const ressources: DescripteurRessource[] = [
    { id: "photo", format: "rgba8unorm", largeur, hauteur, usages: ["texture"], externe: true },
    { id: "masque", format: "r8unorm", largeur, hauteur, usages: ["cible", "texture"] },
    { id: "lumiere", format: "rgba16float", largeur, hauteur, usages: ["cible", "texture"] },
    ...(deuxiemeConsommateur
      ? [{ id: "lisere", format: "rgba8unorm" as const, largeur, hauteur, usages: ["cible" as const, "texture" as const] }]
      : []),
    { id: "sortie", format: "bgra8unorm", largeur, hauteur, usages: ["cible"] },
  ];

  const etapes: EtapeScene[] = [
    {
      id: "etape-masque",
      libelle: "Masque de silhouette de la pièce",
      entrees: ["photo"],
      sortie: "masque",
      cause: "redimensionnement",
    },
    {
      id: "etape-lumiere",
      libelle: "Lumière latérale pilotée par le signal",
      entrees: ["photo", "masque"],
      sortie: "lumiere",
      cause: "signal",
    },
    ...(deuxiemeConsommateur
      ? [
          {
            id: "etape-lisere",
            libelle: "Liseré sur le même masque partagé",
            entrees: ["masque"],
            sortie: "lisere",
            cause: "signal" as const,
          },
        ]
      : []),
    {
      id: "composite-final",
      libelle: "Composite fusionné",
      entrees: deuxiemeConsommateur ? ["photo", "lumiere", "lisere"] : ["photo", "lumiere"],
      sortie: "sortie",
      cause: "signal",
      fusionnee: true,
    },
  ];

  return planifierScene(ressources, etapes);
}
