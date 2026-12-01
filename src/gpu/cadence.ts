/**
 * La cadence du moteur de page au repos (mesure : tools/mesurer-repos.mjs).
 *
 * Le moteur rendait une image à chaque rappel requestAnimationFrame, même quand rien ne bougeait. Désormais :
 *   - en mouvement (une entrée, un défilement, une mutation, une simulation, un téléversement, des données qui
 *     changent d'une image à l'autre) : chaque image, comme avant ;
 *   - au calme (GRACE après la dernière entrée, et CALME images aux données identiques, l'heure mise à part) :
 *       · si l'heure compte (mouvement permis : grain, vague, plaques procédurales, effets Canvas UI…), cadence film :
 *         une image par 24e de seconde, calée sur les tranches du grain (`floor(t × 24)` dans le shader) — le grain
 *         est identique, les autres animations de fond passent à 24 images par seconde ;
 *       · sinon (mouvement réduit : l'heure vaut 0 dans les shaders), le moteur dort : plus aucun rappel, jusqu'au
 *         réveil (une entrée, une relance) ou au passage de contrôle (une image toutes les CONTROLE_MS).
 *
 * L'empreinte des données (`Empreinte`) suit les envois de l'image au GPU. Une donnée qui changerait sans être vue ici
 * laisserait le moteur au calme : c'est pourquoi tout ce qui échappe à l'empreinte (simulations, textures) compte
 * comme mouvement. Ce qui change ailleurs que dans les données, et sans entrée, est rattrapé à la tranche suivante
 * (film) ou au contrôle (sommeil).
 *
 * Au calme, une image du film peut de plus garder sa scène (`garderScene`) : seul l'effet final est rejoué. Et
 * l'image qui suit une scène gardée peut être légère (`imageLegere`) : sans relire le DOM, l'heure seule avance.
 *
 * Module sans DOM ni GPU : testé sous node.
 */
export const FILM = 24;
export const GRACE_MS = 1000;
export const CALME = 30;
export const CONTROLE_MS = 3000;

export type Decision = "rendre" | "sauter" | "dormir";

/** Marge (ms) : une minuterie échue un rien trop tôt laisserait l'image dans la même tranche, un rappel pour rien. */
const MARGE_MS = 2;
/**
 * Le temps (ms, à l'horloge des animations) jusqu'à la tranche suivante du film, à l'heure `t` (s), marge comprise.
 * Une boucle au calme l'attend sur une minuterie plutôt que de se réveiller à chaque image de l'écran pour rien.
 */
export function jusquALaTranche(t: number, film = FILM) {
  return Math.max(0, ((Math.floor(t * film) + 1) / film - t) * 1000) + MARGE_MS;
}

/**
 * Empreinte FNV-1a des envois d'une image. Les flottants sont quantifiés au 1/256 : une inertie qui s'éteint en
 * exponentielle déplace encore les choses d'un milliardième de pixel pendant des secondes (voir sommeil.ts).
 */
export class Empreinte {
  private h = 2166136261;
  debut() {
    this.h = 2166136261;
  }
  private mot(v: number) {
    this.h = Math.imul(this.h ^ (v | 0), 16777619);
  }
  /**
   * Ajoute un envoi : `cible` distingue les tampons, `masque` est l'indice d'un flottant à ignorer (l'heure), en
   * éléments depuis le début de `data`.
   */
  ajouter(cible: number, decalage: number, data: ArrayBufferLike | ArrayBufferView, debut = 0, taille?: number, masque = -1) {
    this.mot(cible);
    this.mot(decalage);
    if (data instanceof Float32Array || data instanceof Float64Array) {
      const fin = taille === undefined ? data.length : debut + taille;
      for (let i = debut; i < fin; i++) this.mot(i === masque ? 0 : Math.round(data[i]! * 256));
      return;
    }
    const octets = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data as ArrayBufferLike);
    const e = ArrayBuffer.isView(data) && "BYTES_PER_ELEMENT" in data ? (data as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT : 1;
    const a = debut * e;
    const b = taille === undefined ? octets.length : a + taille * e;
    for (let i = a; i < b; i++) this.mot(octets[i]!);
  }
  get valeur() {
    return this.h >>> 0;
  }
}

export type EtatDebut = {
  /** Rendre quoi qu'il arrive (taille changée, mise en page, capture, instantané). */
  force: boolean;
  /** L'heure compte-t-elle pour l'image (mouvement permis) ? */
  temps: boolean;
  /** L'heure de l'image, en secondes (celle que lisent les shaders). */
  t: number;
};

/**
 * La scène gardée : au calme, quand la scène n'a pas changé et ne lit pas l'heure, le moteur ne rejoue que l'effet
 * final (« composite ») sur les textures `scene` et du bloom laissées par l'image précédente. Le grain et les autres
 * effets de l'effet final, qui lisent leur propre heure, continuent de bouger.
 */
export type SceneRendue = {
  /** Taille de la scène : largeur et hauteur (px), densité de pixels. */
  w: number;
  h: number;
  dpr: number;
  /** L'empreinte des envois de l'image juste avant l'encodage de la scène. */
  empreinte: number;
};

export type EtatScene = SceneRendue & {
  /** Une lecture de l'heure joue dans la scène de l'image (plans en onde, lettres en vague, feu, plaques procédurales). */
  animee: boolean;
  /** Une simulation tourne (lettres de l'ouverture, encre, fluide). */
  simule: boolean;
  /** Les traces (matières, froissé) avancent d'un pas. */
  traces: boolean;
  /** Une texture a été téléversée pendant l'image. */
  televerse: boolean;
  /** La mise en page est refaite dans l'image. */
  miseEnPage: boolean;
  /** Une capture (vidéo, instantané) est en cours. */
  capture: boolean;
  /** Le sommaire est ouvert. */
  sommaire: boolean;
  /** La cadence est au calme (`cadence().calme`). */
  calme: boolean;
  /** Le rendu de la scène est forcé (débogage : `?presse-scene=rendue`). */
  forcee: boolean;
};

/**
 * Garder la scène de l'image précédente (`prec` : la dernière scène rendue, null s'il n'y en a pas) ? Vrai seulement
 * si rien de ce qui la dessine n'a pu changer ; au moindre doute, elle est rendue.
 */
export function garderScene(prec: SceneRendue | null, e: EtatScene): boolean {
  if (!prec || e.forcee) return false;
  if (prec.w !== e.w || prec.h !== e.h || prec.dpr !== e.dpr || prec.empreinte !== e.empreinte) return false;
  if (e.animee || e.simule || e.traces || e.televerse || e.miseEnPage || e.capture || e.sommaire) return false;
  return e.calme;
}

/**
 * Image légère : au calme, quand l'image complète précédente a gardé sa scène, les suivantes ne relisent plus le DOM
 * (ni collecte, ni mesure) : l'heure de l'effet final avance, l'effet final est rejoué. Une image complète au moins
 * toutes les CONTROLE_FILM_MS vérifie que rien n'a bougé sans prévenir (une position changée par une police chargée).
 */
export const CONTROLE_FILM_MS = 250;
/**
 * Au plus tant d'images légères entre deux complètes : la sixième tranche du film est complète (6 / 24 s = 250 ms).
 * Compté en images plutôt qu'en temps seul, le contrôle ne glisse pas d'une tranche quand un rappel arrive en retard.
 */
export const LEGERES_MAX = Math.round((CONTROLE_FILM_MS * FILM) / 1000) - 1;

export type EtatLeger = {
  /** La dernière image complète a gardé sa scène, et rien ne s'est passé depuis (entrée, mutation, transition CSS). */
  permis: boolean;
  /** Temps depuis le début de la dernière image complète (ms). */
  depuisComplete: number;
  /** Images légères depuis la dernière image complète. */
  legeresDepuis: number;
  /** Mise en page à refaire, ou taille du canevas changée. */
  miseEnPage: boolean;
  /** Une capture (vidéo, instantané) est en cours. */
  capture: boolean;
  /** Mouvement réduit : l'heure ne compte pas, le moteur dort au lieu de tourner au film. */
  reduit: boolean;
  /** Une transition de diapo est demandée ou en cours. */
  transition: boolean;
  /** Le sommaire est ouvert. */
  sommaire: boolean;
  /** La cadence est au calme. */
  calme: boolean;
  /** Le rendu complet est forcé (débogage : `?presse-scene=rendue`). */
  forcee: boolean;
};

/** L'image peut-elle être légère ? Au moindre doute, elle est complète. */
export function imageLegere(e: EtatLeger): boolean {
  if (!e.permis || e.forcee || !e.calme) return false;
  if (e.miseEnPage || e.capture || e.reduit || e.transition || e.sommaire) return false;
  return e.legeresDepuis < LEGERES_MAX && e.depuisComplete < CONTROLE_FILM_MS;
}

export function cadence(o: { film?: number; grace?: number; calme?: number } = {}) {
  const film = o.film ?? FILM;
  const grace = o.grace ?? GRACE_MS;
  const seuil = o.calme ?? CALME;
  let mouvement = Number.NEGATIVE_INFINITY;
  let memes = 0;
  let sig = -1;
  let tranche = Number.NaN;
  let controle = false;
  return {
    /** Une entrée ou une demande : retour à chaque image, pour GRACE au moins. */
    reveiller(now: number) {
      mouvement = now;
      memes = 0;
    },
    /** Le passage de contrôle : la prochaine image est rendue, sans quitter le calme. */
    controler() {
      controle = true;
    },
    /** En tête d'image : rendre, sauter ce rappel (cadence film), ou dormir (plus de rappel). */
    debut(now: number, e: EtatDebut): Decision {
      if (e.force || controle) {
        controle = false;
        return "rendre";
      }
      if (now - mouvement < grace || memes < seuil) return "rendre";
      if (!e.temps) return "dormir";
      return Math.floor(e.t * film) === tranche ? "sauter" : "rendre";
    },
    /**
     * Après une image rendue (et `fin`) : la suivante peut-elle attendre la tranche du film ? Vrai quand `debut`
     * sauterait les rappels jusque-là — le moteur s'épargne alors le rappel qui ne ferait que lancer l'attente.
     */
    attendre(now: number, temps: boolean) {
      return temps && !controle && now - mouvement >= grace && memes >= seuil;
    },
    /** Après l'envoi d'une image : son empreinte, et si elle a bougé autrement (simulation, texture). */
    fin(empreinte: number, e: { agite: boolean; t: number }) {
      tranche = Math.floor(e.t * film);
      if (e.agite || empreinte !== sig) memes = 0;
      else memes++;
      sig = empreinte;
    },
    get calme() {
      return memes >= seuil;
    },
  };
}
