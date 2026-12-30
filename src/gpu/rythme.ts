/**
 * Le rythme d'une boucle de dessin quand personne ne touche à la page.
 *
 *   const frame = (t) => { …dessiner…; annuler = demanderImage(frame, "lent"); };   // au lieu de requestAnimationFrame
 *
 * Tant qu'une entrée date de moins de GRACE_MS, chaque image de l'écran, quel que soit le rythme demandé. Ensuite :
 *   plein    chaque image de l'écran (un geste, une transition, une capture)
 *   fluide   un mouvement continu qu'on suit des yeux (défilement, rotation) : jamais sous 60 images par seconde, mais
 *            pas les 120, 144 ou 165 d'un écran rapide
 *   lent     une matière qui vit sur place (lave, métal, bougies) : une trentaine d'images par seconde
 *   repos    plus rien ne bouge : aucune image jusqu'à la prochaine entrée, ou jusqu'à `reveiller()`
 *
 * Une image espacée exprès ne dit rien de la vitesse de la carte graphique : le gouverneur l'ignore (`imageEspacee`).
 * Pour une boucle qui peut comparer deux images et s'endormir seule, voir sommeil.ts.
 */
export type Rythme = "plein" | "fluide" | "lent" | "repos";
export const GRACE_MS = 3000;
/**
 * L'attente (ms) avant de demander l'image suivante de l'écran. Un peu moins que l'écart voulu, pour tomber juste sur
 * les écrans courants. 8 : 60 images à 60 et 120 Hz, 72 à 144, 82 à 165. 26 : 30 à 60 et 120 Hz, 33 à 165.
 */
export const ATTENTE = { plein: 0, fluide: 8, lent: 26 } as const;

const ENTREES = ["pointerdown", "pointermove", "pointerup", "click", "input", "change", "wheel", "scroll", "touchmove", "keydown", "focusin", "resize", "dragover", "drop", "popstate"];
let entree = typeof performance === "undefined" ? 0 : performance.now();
let espacee = -1;
const endormies = new Set<() => void>();

/** La page a bougé sans entrée (une image arrivée, un état posé par script) : toutes les boucles repartent. */
export function reveiller() {
  entree = performance.now();
  for (const repartir of [...endormies]) repartir();
}
if (typeof addEventListener === "function" && typeof document !== "undefined") {
  for (const e of ENTREES) addEventListener(e, reveiller, { capture: true, passive: true });
  document.addEventListener("visibilitychange", reveiller);
  if (typeof matchMedia === "function") matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", reveiller);
}

/** Le temps (ms) depuis la dernière entrée. */
export const depuisEntree = () => performance.now() - entree;
/** L'image datée `t` (l'heure donnée par requestAnimationFrame) vient-elle d'une attente voulue ? */
export const imageEspacee = (t: number) => t === espacee;
export const marquerEspacee = (t: number) => void (espacee = t);
/** L'attente à appliquer maintenant pour ce rythme (0 : l'image suivante de l'écran). */
export const attenteDe = (r: Exclude<Rythme, "repos">) => (depuisEntree() < GRACE_MS ? 0 : ATTENTE[r]);

/** Demande l'image suivante au rythme donné ; renvoie de quoi l'annuler. */
export function demanderImage(image: (t: number) => void, rythme: Rythme = "plein"): () => void {
  let raf = 0;
  let minuterie: ReturnType<typeof setTimeout> | 0 = 0;
  let annulee = false;
  const executer = (t: number) => {
    if (annulee) return;
    image(t);
  };
  const repartir = () => {
    if (annulee) return;
    endormies.delete(repartir);
    raf = requestAnimationFrame(executer);
  };
  if (rythme === "repos" && depuisEntree() >= GRACE_MS) endormies.add(repartir);
  else {
    const ms = rythme === "repos" ? 0 : attenteDe(rythme);
    if (!ms) raf = requestAnimationFrame(executer);
    else
      minuterie = setTimeout(() => {
        if (annulee) return;
        raf = requestAnimationFrame((t) => {
          if (annulee) return;
          marquerEspacee(t);
          image(t);
        });
      }, ms);
  }
  return () => {
    annulee = true;
    endormies.delete(repartir);
    clearTimeout(minuterie);
    cancelAnimationFrame(raf);
  };
}

/**
 * Une simulation à pas fixe (`pas`, en secondes) avance du temps écoulé, pas d'un nombre de pas par image : sinon elle
 * court 2,75 fois plus vite sur un écran à 165 Hz. Rend le nombre de pas à faire, `max` au plus par image.
 */
export function pasFixes(pas: number, max: number) {
  let reste = 0;
  return (dt: number) => {
    reste = Math.min(reste + dt, pas * max);
    const n = Math.round(reste / pas);
    reste -= n * pas;
    return n;
  };
}
