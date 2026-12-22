/**
 * Studio — composition partageable (photo + titre) et quatre exemples séparés 16–19 (Lot 27).
 *
 * Pur et sans DOM :
 * - Compare au même instant l'original, l'effet seul et la composition ;
 * - Fait varier un paramètre à la fois, réinitialise un groupe seul (`photo` ou `titre`) et
 *   sérialise/relit l'état complet par URL (décodeur fail-closed : toute valeur invalide retombe
 *   au défaut sans corrompre la page) ;
 * - Rend visibles la cause du repli, les avertissements de chorégraphie et le coût mesuré ;
 * - Expose quatre exemples indépendants (lentille de menu, typographie, caméra, lumière), chacun
 *   doté d'un réglage significatif, d'une réinitialisation et d'un repli démontrable.
 */
import { calculerReponseMatiere, PROFILS_LUMIERE, type ProfilEclairage } from "../gpu/lumiere-scene.ts";
import { evaluerCameraPlans } from "../presse/camera-plans.ts";
import { COMPOSITIONS_TYPO, tailleEffectivePx, type CompositionTypo } from "../presse/echelle-typo.ts";
import { resoudreSurfaceVerre } from "../presse/lentille-nav.ts";
import {
  ajusterPiste,
  creerSequenceTroisPistes,
  jugerSequence,
  type ContexteSequence,
  type RemarqueSequence,
} from "./intentions.ts";

export type ModeVueComposition = "original" | "effet-seul" | "composition";
export const MODES_COMPOSITION: readonly ModeVueComposition[] = ["original", "effet-seul", "composition"];

export type CauseRepliComposition = "aucun" | "sans-webgpu" | "mouvement-reduit" | "couleurs-forcees";
export type GroupeComposition = "photo" | "titre";

export interface CoutMesureComposition {
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly octetsEstimes: number;
  readonly adaptateur: string;
}

export interface EtatCompositionPartagee {
  readonly version: 1;
  readonly mode: ModeVueComposition;
  readonly photo: {
    /** Intensité de lumière latérale `[0, 1]`. */
    readonly lumiere: number;
    /** Contraste photo `[0.5, 1.5]`. */
    readonly contraste: number;
  };
  readonly titre: {
    /** Taille du titre en px `[24, 72]`. */
    readonly taillePx: number;
    /** Approche en em `[-0.04, 0.12]`. */
    readonly approcheEm: number;
    /** Décalage d'entrée du titre en ms `[0, 600]`. */
    readonly decalageMs: number;
  };
  readonly contexteSequence: ContexteSequence;
  readonly causeRepli: CauseRepliComposition;
  readonly coutMesure?: CoutMesureComposition;
}

const DEFAUT_PHOTO: EtatCompositionPartagee["photo"] = { lumiere: 0.65, contraste: 1 };
const DEFAUT_TITRE: EtatCompositionPartagee["titre"] = { taillePx: 44, approcheEm: -0.01, decalageMs: 90 };

function borner(v: number, min: number, max: number, defaut: number): number {
  if (!Number.isFinite(v)) return defaut;
  return Math.min(max, Math.max(min, v));
}

export function creerCompositionDefaut(): EtatCompositionPartagee {
  return {
    version: 1,
    mode: "composition",
    photo: { ...DEFAUT_PHOTO },
    titre: { ...DEFAUT_TITRE },
    contexteSequence: "vitrine",
    causeRepli: "aucun",
  };
}

/** Modifie un seul paramètre d'un groupe sans toucher aux autres groupes. */
export function modifierParametreComposition<G extends GroupeComposition, K extends keyof EtatCompositionPartagee[G]>(
  etat: EtatCompositionPartagee,
  groupe: G,
  cle: K,
  valeur: EtatCompositionPartagee[G][K],
): EtatCompositionPartagee {
  if (groupe === "photo") {
    const brut = Number(valeur);
    const photo = {
      ...etat.photo,
      [cle]:
        cle === "lumiere"
          ? Math.round(borner(brut, 0, 1, DEFAUT_PHOTO.lumiere) * 100) / 100
          : Math.round(borner(brut, 0.5, 1.5, DEFAUT_PHOTO.contraste) * 100) / 100,
    };
    return { ...etat, photo };
  }
  const brut = Number(valeur);
  const titre = {
    ...etat.titre,
    [cle]:
      cle === "taillePx"
        ? Math.round(borner(brut, 24, 72, DEFAUT_TITRE.taillePx))
        : cle === "approcheEm"
          ? Math.round(borner(brut, -0.04, 0.12, DEFAUT_TITRE.approcheEm) * 1000) / 1000
          : Math.round(borner(brut, 0, 600, DEFAUT_TITRE.decalageMs)),
  };
  return { ...etat, titre };
}

/** Réinitialise un seul groupe (`photo` ou `titre`) en préservant intégralement le reste. */
export function reinitialiserGroupeComposition(
  etat: EtatCompositionPartagee,
  groupe: GroupeComposition,
): EtatCompositionPartagee {
  return groupe === "photo"
    ? { ...etat, photo: { ...DEFAUT_PHOTO } }
    : { ...etat, titre: { ...DEFAUT_TITRE } };
}

/** Sérialise la composition en paramètre d'URL déterministe pour un profil vierge. */
export function serialiserComposition(etat: EtatCompositionPartagee): string {
  const p = new URLSearchParams();
  p.set("m", etat.mode);
  p.set("pl", String(etat.photo.lumiere));
  p.set("pc", String(etat.photo.contraste));
  p.set("tt", String(etat.titre.taillePx));
  p.set("ta", String(etat.titre.approcheEm));
  p.set("td", String(etat.titre.decalageMs));
  p.set("cx", etat.contexteSequence);
  if (etat.causeRepli !== "aucun") p.set("rp", etat.causeRepli);
  return p.toString();
}

/** Relit une composition depuis un paramètre d'URL (fail-closed : toute valeur inconnue revient au défaut). */
export function lireComposition(brut: string | null | undefined): EtatCompositionPartagee {
  let etat = creerCompositionDefaut();
  if (!brut) return etat;
  const p = new URLSearchParams(brut);
  const mode = p.get("m");
  if (mode && (MODES_COMPOSITION as readonly string[]).includes(mode)) {
    etat = { ...etat, mode: mode as ModeVueComposition };
  }
  if (p.has("pl")) etat = modifierParametreComposition(etat, "photo", "lumiere", Number(p.get("pl")));
  if (p.has("pc")) etat = modifierParametreComposition(etat, "photo", "contraste", Number(p.get("pc")));
  if (p.has("tt")) etat = modifierParametreComposition(etat, "titre", "taillePx", Number(p.get("tt")));
  if (p.has("ta")) etat = modifierParametreComposition(etat, "titre", "approcheEm", Number(p.get("ta")));
  if (p.has("td")) etat = modifierParametreComposition(etat, "titre", "decalageMs", Number(p.get("td")));
  const cx = p.get("cx");
  if (cx === "vitrine" || cx === "interface") etat = { ...etat, contexteSequence: cx };
  const rp = p.get("rp");
  if (rp === "sans-webgpu" || rp === "mouvement-reduit" || rp === "couleurs-forcees") {
    etat = { ...etat, causeRepli: rp };
  }
  return etat;
}

export interface DiagnosticComposition {
  readonly avisChoregraphie: readonly RemarqueSequence[];
  readonly libelleRepli: string;
  readonly libelleCout: string;
}

const LIBELLES_REPLI: Readonly<Record<CauseRepliComposition, string>> = {
  aucun: "Aucun repli",
  "sans-webgpu": "Repli HTML/CSS : WebGPU indisponible",
  "mouvement-reduit": "Repli doux : préférence mouvement réduit",
  "couleurs-forcees": "Repli contraste garanti : couleurs forcées",
};

/** Calcule les diagnostics visibles dans le Studio, le bac à sable et l'export. */
export function diagnostiquerComposition(etat: EtatCompositionPartagee): DiagnosticComposition {
  const seq = ajusterPiste(creerSequenceTroisPistes(), "titre", { debutMs: etat.titre.decalageMs });
  const avisChoregraphie = jugerSequence(seq, etat.contexteSequence);
  const libelleCout = etat.coutMesure
    ? `p50 ${etat.coutMesure.p50Ms} ms · p95 ${etat.coutMesure.p95Ms} ms · ${(etat.coutMesure.octetsEstimes / 1_048_576).toFixed(2)} Mo (${etat.coutMesure.adaptateur})`
    : "Coût GPU non mesuré";
  return {
    avisChoregraphie,
    libelleRepli: LIBELLES_REPLI[etat.causeRepli],
    libelleCout,
  };
}

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface OptionsHtmlComposition {
  readonly titre?: string;
  readonly action?: string;
  readonly photo?: { readonly src: string; readonly alt: string };
}

/**
 * Rendu HTML déterministe de la paire photo + titre, le même dans le Studio et dans une page exportée. Les trois pistes de
 * la séquence y sont marquées (`data-comp-piste`). Le titre se mesure pour une colonne de 640 px : la figure entière se
 * réduit avec sa colonne. « Effet seul » garde le titre par défaut, « original » ne montre aucun réglage.
 */
export function htmlCompositionPartagee(etat: EtatCompositionPartagee, options: OptionsHtmlComposition = {}): string {
  const photo = options.photo ?? { src: "./boutique/bordeaux-600.jpg", alt: "" };
  const lumiere = etat.mode === "original" || etat.causeRepli === "sans-webgpu" ? 0 : etat.photo.lumiere;
  const contraste = etat.mode === "original" ? 1 : etat.photo.contraste;
  const titre = etat.mode === "composition" ? etat.titre : DEFAUT_TITRE;
  return `<figure class="pr-comp" data-comp-mode="${etat.mode}" data-comp-repli="${etat.causeRepli}" style="--comp-lumiere:${lumiere};--comp-contraste:${contraste};--comp-titre:${titre.taillePx};--comp-approche:${titre.approcheEm}em">
  <div class="pr-comp-photo" data-comp-piste="photo"><img src="${echapper(photo.src)}" alt="${echapper(photo.alt)}"></div>
  <figcaption><p class="pr-comp-titre" data-comp-piste="titre">${echapper(options.titre ?? "Alba · Maison Brume")}</p><p class="pr-comp-action" data-comp-piste="action">${echapper(options.action ?? "180 €")}</p></figcaption>
</figure>`;
}

/* ───────── Quatre exemples séparés (sections 16 à 19) ───────── */

export type IdExemple16_19 = "lentille-menu" | "typographie" | "camera" | "lumiere";

export interface SpecExemple16_19 {
  readonly id: IdExemple16_19;
  readonly section: 16 | 17 | 18 | 19;
  readonly titre: string;
  readonly nomReglage: string;
  readonly valeurDefaut: number | string;
  readonly reglage: { readonly min: number; readonly max: number; readonly pas: number } | { readonly choix: readonly string[] };
  readonly libelleRepli: string;
}

export const EXEMPLES_COMPOSITION_16_19: readonly SpecExemple16_19[] = [
  {
    id: "lentille-menu",
    section: 16,
    titre: "Lentille de menu",
    nomReglage: "Épaisseur optique (px)",
    valeurDefaut: 6,
    reglage: { min: 1, max: 16, pas: 1 },
    libelleRepli: "Sans WebGPU ou couleurs forcées : fond opaque ≥ 4,5:1",
  },
  {
    id: "typographie",
    section: 17,
    titre: "Typographie éditoriale",
    nomReglage: "Composition",
    valeurDefaut: "maison",
    reglage: { choix: ["maison", "district", "tribus"] },
    libelleRepli: "Largeur 320 px : échelle fluide sans rognage ni débordement",
  },
  {
    id: "camera",
    section: 18,
    titre: "Caméra à trois plans",
    nomReglage: "Progression",
    valeurDefaut: 0.5,
    reglage: { min: 0, max: 1, pas: 0.05 },
    libelleRepli: "Mouvement réduit : amplitude atténuée, aucun bord découvert",
  },
  {
    id: "lumiere",
    section: 19,
    titre: "Lumière cohérente multi-surfaces",
    nomReglage: "Profil d'éclairage",
    valeurDefaut: "atelier",
    reglage: { choix: ["jour", "atelier", "nuit"] },
    libelleRepli: "Sans WebGPU : amplitude 0 et contraste texte ≥ 4,5:1",
  },
];

export interface ResultatExemple16_19 {
  readonly id: IdExemple16_19;
  readonly valeur: number | string;
  readonly repliActif: boolean;
  readonly resume: string;
  readonly valide: boolean;
}

/** Évalue un des quatre exemples séparés (16–19) en mode nominal ou en mode repli démontrable. */
export function evaluerExemple16_19(
  id: IdExemple16_19,
  valeur?: number | string,
  options: { repli?: boolean } = {},
): ResultatExemple16_19 {
  const repli = Boolean(options.repli);
  switch (id) {
    case "lentille-menu": {
      const epaisseur = typeof valeur === "number" && Number.isFinite(valeur) ? valeur : 6;
      const surf = resoudreSurfaceVerre({
        fondArriere: repli ? null : "#20242a",
        encre: "#ffffff",
        epaisseur,
        gpuDisponible: !repli,
        couleursForcees: false,
      });
      return {
        id,
        valeur: surf.epaisseurPx,
        repliActif: surf.mode !== "optique",
        resume: `Mode ${surf.mode}, épaisseur ${surf.epaisseurPx} px, contraste ${surf.contrasteMinimum.toFixed(1)}:1`,
        valide: surf.contrasteMinimum >= 4.5,
      };
    }
    case "typographie": {
      const cle = (valeur === "maison" || valeur === "district" || valeur === "tribus" ? valeur : "maison") as CompositionTypo["id"];
      const comp = COMPOSITIONS_TYPO[cle];
      const titre = comp.roles.titre;
      const largeur = repli ? 320 : 1280;
      const taille = Math.min(titre.maxPx, Math.max(titre.minPx, titre.decalagePx + (largeur * titre.fluideVw) / 100));
      return {
        id,
        valeur: cle,
        repliActif: repli,
        resume: `${comp.nom} — titre ${Math.round(taille)} px à ${largeur} px`,
        valide: taille >= titre.minPx && taille <= titre.maxPx,
      };
    }
    case "camera": {
      const p = typeof valeur === "number" && Number.isFinite(valeur) ? Math.min(1, Math.max(0, valeur)) : 0.5;
      const plans = evaluerCameraPlans(p, { largeurCadre: 1280, hauteurCadre: 800, mouvementReduit: repli });
      const sansBord = plans.every((pl) => Math.abs(pl.translationXPx) <= pl.margeXPx + 0.01 && Math.abs(pl.translationYPx) <= pl.margeYPx + 0.01);
      return {
        id,
        valeur: p,
        repliActif: repli,
        resume: `Progression ${Math.round(p * 100)} %, ${repli ? "mouvement réduit" : "nominal"}, 3 plans couverts`,
        valide: sansBord,
      };
    }
    case "lumiere": {
      const profil = (valeur === "jour" || valeur === "atelier" || valeur === "nuit" ? valeur : "atelier") as ProfilEclairage;
      const rep = calculerReponseMatiere("verre", profil, {
        encreHex: profil === "nuit" ? "#f5f2eb" : "#141311",
        gpuDisponible: !repli,
      });
      return {
        id,
        valeur: profil,
        repliActif: rep.amplitudeLumiere === 0,
        resume: `Profil ${profil}, amplitude ${rep.amplitudeLumiere}, contraste ${rep.contrasteTexteGaranti.toFixed(1)}:1`,
        valide: rep.contrasteTexteGaranti >= 4.5 && (!repli || rep.amplitudeLumiere === 0),
      };
    }
  }
}

/** Ce que l'exemple donne à voir, en HTML et CSS : les mêmes valeurs que `evaluerExemple16_19`, dessinées. */
export function htmlExemple16_19(id: IdExemple16_19, valeur: number | string, options: { repli?: boolean } = {}): string {
  const r = evaluerExemple16_19(id, valeur, options);
  switch (id) {
    case "lentille-menu":
      return `<div class="pr-ex pr-ex-lentille"${r.repliActif ? " data-repli" : ""} style="--ex-epaisseur:${r.valeur}px"><span>Nouveautés</span><span>Atelier</span></div>`;
    case "typographie": {
      const { titre } = COMPOSITIONS_TYPO[r.valeur as CompositionTypo["id"]].roles;
      const largeur = r.repliActif ? 320 : 1280;
      return `<div class="pr-ex pr-ex-typo" style="--ex-titre:${(tailleEffectivePx(titre, largeur) / largeur) * 100}cqi;--ex-graisse:${titre.graisse};--ex-approche:${titre.approcheEm}em;--ex-ligne:${titre.interlignage}"><p>Le lin lavé, une matière qui garde la lumière</p></div>`;
    }
    case "camera": {
      const plans = evaluerCameraPlans(Number(r.valeur), { largeurCadre: 1280, hauteurCadre: 800, mouvementReduit: r.repliActif });
      // Les translations sont pour un cadre de 1280 × 800 : en pour cent, elles suivent la taille de l'aperçu.
      return `<div class="pr-ex pr-ex-camera">${plans
        .map((p) => `<i data-plan="${p.nom}" style="transform:translate(${((p.translationXPx / 1280) * 100).toFixed(3)}%,${((p.translationYPx / 800) * 100).toFixed(3)}%) scale(${p.echelle.toFixed(4)})"></i>`)
        .join("")}</div>`;
    }
    case "lumiere": {
      const profil = r.valeur as ProfilEclairage;
      const { direction, fondSceneHex } = PROFILS_LUMIERE[profil];
      const { amplitudeLumiere } = calculerReponseMatiere("verre", profil, { encreHex: "#141311", gpuDisponible: !r.repliActif });
      return `<div class="pr-ex pr-ex-lumiere" style="--ex-fond:${fondSceneHex};--ex-encre:${profil === "nuit" ? "#f5f2eb" : "#141311"};--ex-amplitude:${amplitudeLumiere};--ex-x:${Math.round(50 + direction.x * 50)}%;--ex-y:${Math.round(50 + direction.y * 50)}%"><span>Papier</span><span>Verre</span><span>Métal</span></div>`;
    }
  }
}

export function reinitialiserExemple16_19(id: IdExemple16_19): ResultatExemple16_19 {
  const spec = EXEMPLES_COMPOSITION_16_19.find((e) => e.id === id)!;
  return evaluerExemple16_19(id, spec.valeurDefaut, { repli: false });
}
