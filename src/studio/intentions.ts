/**
 * Studio — recherche par intention, vue temporelle 3 pistes et bilan de vérification (Lot 20).
 *
 * Pur et sans DOM :
 * - 20a : entrée par intention naturelle sur le même registre `EFFETS` (ex. « ouvrir une fiche »
 *   trouve `folio` et `lightbox` sans connaître le moteur graphique).
 * - 20b : distingue explicitement « effet seul », « composition » et « site complet ».
 * - 20c : séquence temporelle à 3 pistes (`photo`, `titre`, `action`) pilotable par champs numériques
 *   et boutons accessibles (pas de glissement obligatoire), sérialisable en paramètre d'URL.
 * - 20d : bilan de vérification (poids JS mesuré, coût GPU estimé, scénarios restant à tester,
 *   exemple HTML minimal pour le bac à sable).
 */
import { EFFETS, type Manifeste } from "../registre/effets.ts";
import { COURBES_MAISON } from "../registre/mouvement/courbes.ts";
import { sansAccents } from "./filtres.ts";

export type PorteeDemo = "effet-seul" | "composition" | "site-complet";

export interface IntentionStudio {
  readonly id: string;
  readonly libelle: string;
  readonly motsCles: readonly string[];
  readonly portee: PorteeDemo;
  /** Identifiants d'effets du registre (`src/registre/effets.ts`) répondant à cette intention. */
  readonly effets: readonly string[];
}

export const INTENTIONS_STUDIO: readonly IntentionStudio[] = [
  {
    id: "ouvrir-fiche",
    libelle: "Ouvrir une fiche depuis une grille",
    motsCles: ["ouvrir", "fiche", "produit", "carte", "vol", "transition", "zoom", "lightbox", "galerie"],
    portee: "composition",
    effets: ["folio", "lightbox"],
  },
  {
    id: "verre-navigation",
    libelle: "Poser du verre sur une photo ou un menu",
    motsCles: ["verre", "lentille", "menu", "navigation", "organique", "refraction", "flou", "vitre"],
    portee: "effet-seul",
    effets: ["verre", "menu-organique", "goo"],
  },
  {
    id: "animer-titre",
    libelle: "Animer un titre éditorial ou une accroche",
    motsCles: ["titre", "typo", "typographie", "lettres", "mot", "lecture", "editorial", "cinetique"],
    portee: "effet-seul",
    effets: ["cinetique", "typo", "voix"],
  },
  {
    id: "profondeur-defilement",
    libelle: "Donner de la profondeur au défilement",
    motsCles: ["defilement", "scroll", "profondeur", "parallaxe", "rail", "rouleau", "couloir", "ruban"],
    portee: "composition",
    effets: ["rail", "rouleau", "couloir", "ruban"],
  },
  {
    id: "matiere-surface",
    libelle: "Habiller une surface de métal, papier ou onde",
    motsCles: ["matiere", "metal", "papier", "dechirure", "vague", "onde", "lumiere", "autocollant"],
    portee: "effet-seul",
    effets: ["metal", "dechirure", "vague", "autocollant"],
  },
  {
    id: "site-boutique",
    libelle: "Construire un site complet ou une boutique multipage",
    motsCles: ["site", "boutique", "vitrine", "maison", "complet", "multipage", "systeme", "theme"],
    portee: "site-complet",
    effets: ["systeme", "douceur", "folio"],
  },
];

export interface ResultatIntention {
  readonly intention: IntentionStudio;
  readonly score: number;
  readonly effets: readonly Manifeste[];
}

/**
 * Recherche complémentaire par intention naturelle (Lot 20a) sur le registre `EFFETS`.
 * Permet de trouver un effet à partir d'un besoin utilisateur sans connaître le nom technique.
 */
export function chercherParIntention(
  requete: string,
  effets: readonly Manifeste[] = EFFETS,
  portee?: PorteeDemo,
): ResultatIntention[] {
  const parId = new Map(effets.map((e) => [e.id, e]));
  const mots = sansAccents(requete).split(/\s+/).filter((m) => m.length >= 2);
  const candidats = portee ? INTENTIONS_STUDIO.filter((i) => i.portee === portee) : INTENTIONS_STUDIO;

  const resultats: ResultatIntention[] = [];
  for (const intention of candidats) {
    const corpus = sansAccents([intention.libelle, ...intention.motsCles, ...intention.effets].join(" "));
    let score = 0;
    if (mots.length === 0) {
      score = 1;
    } else {
      for (const m of mots) {
        if (intention.motsCles.some((k) => sansAccents(k) === m)) score += 3;
        else if (corpus.includes(m)) score += 1;
      }
    }
    if (score > 0) {
      const resolus = intention.effets.map((id) => parId.get(id)).filter((e): e is Manifeste => Boolean(e));
      resultats.push({ intention, score, effets: resolus });
    }
  }
  return resultats.sort((a, b) => b.score - a.score);
}

/* ───────── 20c · Vue temporelle à trois pistes (photo, titre, action) ───────── */

export type IdPiste = "photo" | "titre" | "action";
export type NomCourbeSimple = "out" | "in-out" | "expo" | "lineaire";

export interface PisteTemporelle {
  readonly id: IdPiste;
  readonly libelle: string;
  /** Début en millisecondes (≥ 0). */
  readonly debutMs: number;
  /** Durée en millisecondes (≥ 50). */
  readonly dureeMs: number;
  readonly courbe: NomCourbeSimple;
}

export interface SequenceTroisPistes {
  readonly version: 1;
  readonly pistes: readonly [PisteTemporelle, PisteTemporelle, PisteTemporelle];
}

export function creerSequenceTroisPistes(): SequenceTroisPistes {
  return {
    version: 1,
    pistes: [
      { id: "photo", libelle: "Photo principale", debutMs: 0, dureeMs: 420, courbe: "out" },
      { id: "titre", libelle: "Titre de la pièce", debutMs: 90, dureeMs: 360, courbe: "out" },
      { id: "action", libelle: "Prix et action", debutMs: 220, dureeMs: 280, courbe: "expo" },
    ],
  };
}

/** Déplace ou redimensionne une piste par champs numériques / boutons accessibles (sans glissement). */
export function ajusterPiste(
  seq: SequenceTroisPistes,
  id: IdPiste,
  changement: { debutMs?: number; dureeMs?: number; deltaDebutMs?: number; courbe?: NomCourbeSimple },
): SequenceTroisPistes {
  const maj = seq.pistes.map((p) => {
    if (p.id !== id) return p;
    const debutBrut =
      changement.debutMs !== undefined
        ? changement.debutMs
        : p.debutMs + (changement.deltaDebutMs ?? 0);
    const debutMs = Math.max(0, Math.min(5000, Math.round(debutBrut)));
    const dureeMs = Math.max(50, Math.min(3000, Math.round(changement.dureeMs ?? p.dureeMs)));
    const courbe = changement.courbe ?? p.courbe;
    return { ...p, debutMs, dureeMs, courbe };
  }) as [PisteTemporelle, PisteTemporelle, PisteTemporelle];
  return { version: 1, pistes: maj };
}

export function dureeTotaleSequenceMs(seq: SequenceTroisPistes): number {
  return Math.max(...seq.pistes.map((p) => p.debutMs + p.dureeMs));
}

export function evaluerSequence(seq: SequenceTroisPistes, tempsMs: number): Record<IdPiste, number> {
  const out = {} as Record<IdPiste, number>;
  for (const p of seq.pistes) {
    const brut = (tempsMs - p.debutMs) / p.dureeMs;
    const t = brut <= 0 ? 0 : brut >= 1 ? 1 : brut;
    out[p.id] = COURBES_MAISON[p.courbe](t);
  }
  return out;
}

/**
 * Le contexte d'une séquence, d'après le skill `choreograph` d'Emil Kowalski : `vitrine`, une entrée vue une fois par
 * visite (accueil, fiche produit), a plus de place ; `interface`, un geste répété dans la journée, doit avoir fini en
 * ~300 ms.
 */
export type ContexteSequence = "vitrine" | "interface";
export const CONTEXTES_SEQUENCE: readonly ContexteSequence[] = ["vitrine", "interface"];

/** Les budgets de chaque contexte : écart entre deux départs et fin de la séquence (ms). */
export const BUDGETS_SEQUENCE: Readonly<Record<ContexteSequence, { ecartMin: number; ecartMax: number; finMax: number }>> = {
  interface: { ecartMin: 30, ecartMax: 80, finMax: 300 },
  vitrine: { ecartMin: 30, ecartMax: 150, finMax: 900 },
};

export type RemarqueSequence = {
  /** `fin` : trop longue ; `ecart` : décalage hors budget ; `uniforme` : cascade de métronome ; `meneur` : la photo
   *  ne mène pas ; `famille` : courbes de familles différentes. */
  readonly code: "fin" | "ecart" | "uniforme" | "meneur" | "famille";
  readonly pistes: readonly IdPiste[];
  readonly message: string;
};

const FAMILLE: Readonly<Record<NomCourbeSimple, string>> = { out: "sortie", expo: "sortie", "in-out": "aller-retour", lineaire: "lineaire" };

/**
 * Juge une séquence selon les règles de chorégraphie (skill `choreograph`) : la photo mène (part la première, reste le
 * plus longtemps), les deux autres suivent avec un décalage dans le budget du contexte, sans écarts égaux (une
 * cascade régulière bat comme un métronome), dans une même famille de courbes, et l'ensemble finit dans le budget.
 * Des conseils, pas des erreurs : la séquence reste jouable. Pure, testée.
 */
export function jugerSequence(seq: SequenceTroisPistes, contexte: ContexteSequence = "vitrine"): RemarqueSequence[] {
  const b = BUDGETS_SEQUENCE[contexte];
  const out: RemarqueSequence[] = [];
  const [meneur, ...suivants] = seq.pistes;
  const fin = dureeTotaleSequenceMs(seq);
  if (fin > b.finMax) {
    out.push({ code: "fin", pistes: [], message: `La séquence finit à ${fin} ms : au-delà de ${b.finMax} ms en contexte ${contexte}, on attend l'interface.` });
  }
  if (suivants.some((p) => p.debutMs < meneur.debutMs || p.dureeMs > meneur.dureeMs)) {
    const fautifs = suivants.filter((p) => p.debutMs < meneur.debutMs || p.dureeMs > meneur.dureeMs).map((p) => p.id);
    out.push({ code: "meneur", pistes: fautifs, message: `${meneur.libelle} mène : elle part la première et reste le plus longtemps.` });
  }
  const departs = [...seq.pistes].sort((a, b) => a.debutMs - b.debutMs);
  const ecarts = departs.slice(1).map((p, i) => ({ piste: p.id, ms: p.debutMs - departs[i]!.debutMs }));
  const horsBudget = ecarts.filter((e) => e.ms > 0 && (e.ms < b.ecartMin || e.ms > b.ecartMax));
  if (horsBudget.length) {
    out.push({
      code: "ecart",
      pistes: horsBudget.map((e) => e.piste),
      message: `Décalage de ${horsBudget.map((e) => `${e.ms} ms`).join(" et ")} : de ${b.ecartMin} à ${b.ecartMax} ms entre deux départs en contexte ${contexte}.`,
    });
  }
  if (ecarts.length === 2 && ecarts[0]!.ms > 0 && Math.abs(ecarts[0]!.ms - ecarts[1]!.ms) < 10) {
    out.push({ code: "uniforme", pistes: ecarts.map((e) => e.piste), message: "Deux décalages égaux : la cascade bat comme un métronome. Resserrer le second, par exemple." });
  }
  const familles = new Set(seq.pistes.map((p) => FAMILLE[p.courbe]));
  if (familles.size > 1) {
    out.push({ code: "famille", pistes: seq.pistes.filter((p) => FAMILLE[p.courbe] !== FAMILLE[meneur.courbe]).map((p) => p.id), message: "Les pistes mêlent des familles de courbes : l'ensemble ne se lit plus comme un seul mouvement." });
  }
  return out;
}

export interface BilanContexteSequence {
  readonly contexte: ContexteSequence;
  readonly budgetFinMs: number;
  readonly dansBudgetFin: boolean;
  readonly avis: readonly RemarqueSequence[];
}

export interface ComparaisonContextesSequence {
  readonly dureeTotaleMs: number;
  readonly vitrine: BilanContexteSequence;
  readonly interface: BilanContexteSequence;
}

/**
 * Compare la même séquence simultanément en contexte vitrine (900 ms) et interface (300 ms) (Lot 25c).
 * Les seuils restent des conseils non bloquants.
 */
export function comparerContextesSequence(seq: SequenceTroisPistes): ComparaisonContextesSequence {
  const dureeTotaleMs = dureeTotaleSequenceMs(seq);
  const evaluer = (contexte: ContexteSequence): BilanContexteSequence => {
    const budgetFinMs = BUDGETS_SEQUENCE[contexte].finMax;
    return {
      contexte,
      budgetFinMs,
      dansBudgetFin: dureeTotaleMs <= budgetFinMs,
      avis: jugerSequence(seq, contexte),
    };
  };
  return {
    dureeTotaleMs,
    vitrine: evaluer("vitrine"),
    interface: evaluer("interface"),
  };
}

/**
 * Résout l'état initial d'une lecture selon le déclencheur (Lot 25c) :
 * au clavier, on accède directement à l'état final (0 ms, aucune animation déclenchée par une touche).
 */
export function resoudreLectureSequence(
  seq: SequenceTroisPistes,
  declencheur: "pointeur" | "clavier",
  mouvementReduit = false,
): { immediat: boolean; dureeEffectiveMs: number; etat: Record<IdPiste, number> } {
  if (declencheur === "clavier" || mouvementReduit) {
    return {
      immediat: true,
      dureeEffectiveMs: 0,
      etat: { photo: 1, titre: 1, action: 1 },
    };
  }
  return {
    immediat: false,
    dureeEffectiveMs: dureeTotaleSequenceMs(seq),
    etat: evaluerSequence(seq, 0),
  };
}

/** Sérialise la séquence en chaîne courte compatible paramètre d'URL (`photo:0-420-out,...`). */
export function serialiserSequence(seq: SequenceTroisPistes): string {
  return seq.pistes.map((p) => `${p.id}:${p.debutMs}-${p.dureeMs}-${p.courbe}`).join(",");
}

export function lireSequence(brut: string | null | undefined): SequenceTroisPistes {
  let seq = creerSequenceTroisPistes();
  if (!brut) return seq;
  for (const morceau of brut.split(",")) {
    const m = /^(photo|titre|action):(\d+)-(\d+)-(out|in-out|expo|lineaire)$/.exec(morceau.trim());
    if (!m) continue;
    seq = ajusterPiste(seq, m[1] as IdPiste, {
      debutMs: Number(m[2]),
      dureeMs: Number(m[3]),
      courbe: m[4] as NomCourbeSimple,
    });
  }
  return seq;
}

/* ───────── 20d · Bilan de vérification et extrait minimal bac à sable ───────── */

export interface BilanVerificationEffet {
  readonly id: string;
  readonly nom: string;
  readonly rendu: Manifeste["rendu"];
  readonly coutGpuEstime: string;
  readonly poidsJsKo: number | null;
  readonly mesuresDisponibles: readonly string[];
  readonly scenariosATester: readonly string[];
  readonly extraitBacASable: string;
}

export function bilanVerificationEffet(
  effet: Manifeste,
  poidsJsKo: number | null = effet.cout.js,
): BilanVerificationEffet {
  const mesuresDisponibles: string[] = [];
  if (poidsJsKo !== null) mesuresDisponibles.push(`Poids JS gzip mesuré (${poidsJsKo} ko)`);
  if (effet.cout.differe !== null && effet.cout.differe > 0) {
    mesuresDisponibles.push(`Chargement différé mesuré (+${effet.cout.differe} ko)`);
  }
  mesuresDisponibles.push(`Coût GPU estimé (${effet.cout.gpu})`);

  const scenariosATester = [
    "Lecture et liens sans JavaScript",
    "Navigation complète au clavier (aucune animation déclenchée par une touche)",
    "Mouvement réduit (prefers-reduced-motion: reduce)",
    ...(effet.rendu.includes("WebGPU")
      ? ["Repli sans WebGPU et reprise après perte d'appareil"]
      : []),
  ];

  const premierAttribut = effet.attributs[0] ?? `data-${effet.id}`;
  const extraitBacASable = `<section ${premierAttribut}>\n  <h2>${effet.nom}</h2>\n  <p>${effet.resume}</p>\n</section>`;

  return {
    id: effet.id,
    nom: effet.nom,
    rendu: effet.rendu,
    coutGpuEstime: effet.cout.gpu,
    poidsJsKo,
    mesuresDisponibles,
    scenariosATester,
    extraitBacASable,
  };
}
