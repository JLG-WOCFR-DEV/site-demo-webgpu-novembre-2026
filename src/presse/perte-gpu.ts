/**
 * Perte de l'appareil GPU du moteur de page (D11) : pilote réinitialisé, GPU repris par le système, onglet longtemps
 * en arrière-plan sur mobile.
 *
 * Le moteur repeint le texte et les images que le DOM ne peint plus (html.gl-on) : un canvas mort laisserait la page
 * vide. La page revient donc aussitôt à son HTML (`replier`), puis le moteur est relancé une fois la page visible
 * (`relancer`). Au-delà de `tentatives` pertes, la page reste au HTML (`abandonner`).
 *
 * Module sans DOM ni GPU, pour être testé sous node : l'horloge et la visibilité de la page s'injectent.
 */
export type ReglesReprise = {
  /** Rend la page à son HTML (retire gl-on, détruit le moteur perdu). Appelé à chaque perte. */
  replier: () => void;
  /** Relance le moteur. */
  relancer: () => void;
  /** La page reste au HTML : plus de tentative. */
  abandonner: (raison: string) => void;
  /** Nombre de relances permises (1 par défaut, comme la démo principale). */
  tentatives?: number;
  /** Attente avant de relancer, en millisecondes. */
  delai?: number;
  plusTard?: (fn: () => void, ms: number) => void;
  /** La page est-elle masquée (onglet en arrière-plan) ? */
  masquee?: () => boolean;
  /** Rappelle `fn` quand la page redevient visible. */
  quandVisible?: (fn: () => void) => void;
};

export function repriseApresPerte(r: ReglesReprise) {
  let restantes = r.tentatives ?? 1;
  let arrete = false;
  const plusTard = r.plusTard ?? ((fn, ms) => void setTimeout(fn, ms));
  const masquee = r.masquee ?? (() => document.hidden);
  const quandVisible = r.quandVisible ?? ((fn) => document.addEventListener("visibilitychange", fn, { once: true }));
  const reprendre = () => {
    if (arrete) return;
    if (masquee()) return quandVisible(reprendre);
    r.relancer();
  };
  return {
    /** À brancher sur `onLost` du moteur. */
    perdu(raison: string) {
      if (arrete) return;
      r.replier();
      if (restantes <= 0) return r.abandonner(raison);
      restantes--;
      plusTard(reprendre, r.delai ?? 400);
    },
    arreter() {
      arrete = true;
    },
  };
}
