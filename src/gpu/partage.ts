/**
 * Une valeur coûteuse, plusieurs usages : la même photo dans deux cadres n'est décodée, envoyée et gardée qu'une fois.
 *
 * `prendre(cle)` rend la valeur de cette clé, en la créant au premier appel ; chaque `prendre` réussi se solde par un
 * `rendre(cle)`. La valeur est libérée quand son dernier usage la rend, même si elle était encore en création. Un échec
 * (null ou exception) n'est pas retenu et n'a rien à rendre : l'appel suivant réessaie.
 */
export interface Partage<T> {
  prendre(cle: string): Promise<T | null>;
  rendre(cle: string): void;
  /** Nombre de valeurs tenues ou en création. */
  readonly taille: number;
}

export function creerPartage<T>(creer: (cle: string) => Promise<T | null>, liberer: (valeur: T) => void): Partage<T> {
  const prises = new Map<string, { usages: number; valeur: Promise<T | null> }>();
  return {
    async prendre(cle) {
      let prise = prises.get(cle);
      if (!prise) {
        prise = { usages: 0, valeur: creer(cle).catch(() => null) };
        prises.set(cle, prise);
      }
      prise.usages++;
      const valeur = await prise.valeur;
      if (valeur === null && prises.get(cle) === prise) prises.delete(cle);
      return valeur;
    },
    rendre(cle) {
      const prise = prises.get(cle);
      if (!prise || --prise.usages > 0) return;
      prises.delete(cle);
      void prise.valeur.then((v) => v !== null && liberer(v));
    },
    get taille() {
      return prises.size;
    },
  };
}
