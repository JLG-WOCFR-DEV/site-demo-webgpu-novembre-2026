/**
 * Un long travail, par petites tranches : la page peint et répond entre deux. Pour ce qui n'est pas encore à l'écran :
 * le visible se fait d'abord, d'un coup.
 */

/** Rend la main au navigateur, puis reprend avant les autres tâches quand il sait le faire. */
export const souffler = (): Promise<void> => {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return s?.yield ? s.yield() : new Promise((ok) => setTimeout(ok, 0));
};

/** Applique `faire` à chaque élément, en rendant la main toutes les `budget` millisecondes. `continuer` arrête la suite. */
export async function parTranches<T>(liste: Iterable<T>, faire: (x: T) => void, continuer: () => boolean = () => true, budget = 12): Promise<void> {
  await souffler();
  let debut = performance.now();
  for (const x of liste) {
    if (performance.now() - debut >= budget) {
      await souffler();
      debut = performance.now();
    }
    if (!continuer()) return;
    faire(x);
  }
}
