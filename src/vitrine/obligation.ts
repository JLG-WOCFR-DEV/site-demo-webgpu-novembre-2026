/**
 * Registre d'obligations linéaires (inspiré du modèle linéaire de Rattle / AnTT).
 *
 * Chaque ressource acquise (copie volante, voile, écouteur, capture de pointeur, requête en vol)
 * doit être libérée exactement une fois sur tous les chemins de sortie : fin normale, interruption,
 * erreur ou démontage. Pur et sans DOM : testable directement sous Node.
 */

/** Un journal sert au diagnostic : sans limite, il grossirait pendant toute la visite. */
export const JOURNAL_MAX = 200;

export interface EvenementObligation<Nom extends string = string> {
  readonly type: "acquerir" | "liberer";
  readonly ressource: Nom;
  readonly raison?: string;
}

export interface RegistreObligations<Nom extends string = string> {
  /** Enregistre une ressource linéaire et sa fonction de libération. Échoue (fail-closed) si déjà active. */
  acquerir(ressource: Nom, liberer: () => void, raison?: string): void;
  /** Libère une ressource si elle est active ; retourne `true` si elle l'était. */
  liberer(ressource: Nom, raison?: string): boolean;
  /** Libère toutes les ressources encore actives en ordre inverse (LIFO), même si l'une lève une erreur. */
  toutLiberer(raison?: string): number;
  /** Indique si la ressource est actuellement active. */
  estActive(ressource: Nom): boolean;
  /** Liste des ressources encore actives (invariant : vide à l'issue de tout cycle). */
  actives(): readonly Nom[];
  /** Trace des `JOURNAL_MAX` dernières acquisitions et libérations dans l'ordre chronologique. */
  trace(): readonly EvenementObligation<Nom>[];
}

export function creerRegistreObligations<Nom extends string = string>(): RegistreObligations<Nom> {
  const enCours = new Map<Nom, () => void>();
  const journal: EvenementObligation<Nom>[] = [];

  function noter(evenement: EvenementObligation<Nom>) {
    journal.push(evenement);
    if (journal.length > JOURNAL_MAX) journal.shift();
  }

  function acquerir(ressource: Nom, nettoyer: () => void, raison?: string) {
    if (enCours.has(ressource)) {
      throw new Error(`Obligation linéaire déjà active : "${ressource}" (libération préalable requise).`);
    }
    enCours.set(ressource, nettoyer);
    noter(raison ? { type: "acquerir", ressource, raison } : { type: "acquerir", ressource });
  }

  function liberer(ressource: Nom, raison?: string): boolean {
    const nettoyer = enCours.get(ressource);
    if (!nettoyer) return false;
    enCours.delete(ressource);
    noter(raison ? { type: "liberer", ressource, raison } : { type: "liberer", ressource });
    nettoyer();
    return true;
  }

  function toutLiberer(raison?: string): number {
    const noms = [...enCours.keys()].reverse();
    let premiereErreur: unknown = undefined;
    let aErreur = false;
    let compte = 0;
    for (const nom of noms) {
      const nettoyer = enCours.get(nom);
      if (!nettoyer) continue;
      enCours.delete(nom);
      noter(raison ? { type: "liberer", ressource: nom, raison } : { type: "liberer", ressource: nom });
      compte++;
      try {
        nettoyer();
      } catch (err) {
        if (!aErreur) {
          aErreur = true;
          premiereErreur = err;
        }
      }
    }
    if (aErreur) throw premiereErreur;
    return compte;
  }

  return {
    acquerir,
    liberer,
    toutLiberer,
    estActive: (ressource) => enCours.has(ressource),
    actives: () => [...enCours.keys()],
    trace: () => journal.slice(),
  };
}
