/**
 * Cycle de vie du moteur de page : démarrer, survivre à une perte du GPU (perte-gpu.ts), être détruit.
 *
 * La destruction peut tomber à tout moment, y compris pendant un démarrage ou une relance (createEngine est
 * asynchrone) : un moteur qui arrive après coup est détruit aussitôt, sans rallumer la page. `detruire()` s'appelle
 * deux fois sans effet.
 *
 * Module sans DOM ni GPU, pour être testé sous node : la création et l'allumage s'injectent.
 */
import { repriseApresPerte, type ReglesReprise } from "./perte-gpu.ts";

export type ReglesCycle<E> = Pick<ReglesReprise, "tentatives" | "delai" | "plusTard" | "masquee" | "quandVisible"> & {
  /** Crée un moteur ; `perdu` est à brancher sur son `onLost`. */
  creer: (perdu: (raison: string) => void) => Promise<E>;
  /** Le moteur prend la page (html.gl-on). */
  allumer: (moteur: E) => void;
  /** La page revient à son HTML. */
  eteindre: () => void;
  /** Un démarrage a échoué, ou la page reste au HTML après des pertes. */
  signaler?: (message: string, detail?: unknown) => void;
};

export function cycleMoteur<E extends { destroy(): void }>(r: ReglesCycle<E>) {
  let courant: E | null = null;
  let detruit = false;
  const signaler = r.signaler ?? ((m, d) => console.warn("[presse]", m, d ?? ""));
  const lacher = () => {
    const e = courant;
    courant = null;
    r.eteindre();
    e?.destroy();
  };
  const reprise = repriseApresPerte({
    ...r,
    replier: lacher,
    relancer: () => void demarrer().catch((e) => signaler("relance après perte du GPU", e)),
    abandonner: (raison) => signaler("GPU perdu, la page reste au HTML :", raison),
  });
  /** Démarre un moteur ; null si le cycle a été détruit entre-temps. Rejette si la création échoue. */
  async function demarrer(): Promise<E | null> {
    if (detruit) return null;
    let e: E | null = null;
    // Une perte pendant la création (avant que le moteur ne soit rendu) est traitée dès qu'il l'est.
    let perteTot: string | null = null;
    const cree = await r.creer((raison) => {
      if (e === null) perteTot ??= raison;
      // Une perte ne compte que pour le moteur courant (pas pour un moteur déjà lâché).
      else if (e === courant) reprise.perdu(raison);
    });
    e = cree;
    if (detruit) {
      cree.destroy();
      return null;
    }
    courant = cree;
    r.allumer(cree);
    if (perteTot !== null) reprise.perdu(perteTot);
    return cree;
  }
  return {
    demarrer,
    get moteur() {
      return courant;
    },
    get detruit() {
      return detruit;
    },
    detruire() {
      if (detruit) return;
      detruit = true;
      reprise.arreter();
      lacher();
    },
  };
}
