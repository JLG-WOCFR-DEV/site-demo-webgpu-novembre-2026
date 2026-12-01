/**
 * Presse — essai du lot 4b (docs/ROADMAP-FRAMEWORK.md) : le vol de la photo porté par les transitions natives entre
 * documents (`@view-transition { navigation: auto }`, `view-transition-name`), là où le navigateur les a.
 *
 * Portée : les liens `data-flight` placés sous `[data-flight-natif]`, vers une page entière qui est cette photo
 * (`<html data-flight-fill="id">`, ex. l'orbite → une application). C'est le seul trajet dont la place d'arrivée est
 * connue avant le premier dessin (tout l'écran) : la grille ou la galerie ne savent où poser la photo qu'une fois
 * leur composant monté, trop tard pour la capture du navigateur.
 *
 *   Départ   Au clic, `flight.ts` note la photo comme d'habitude, avec `n: 1`. On n'ajoute la règle
 *            `@view-transition` à la page qu'à ce moment-là : les autres liens ne changent pas. L'image est décodée
 *            d'avance ; à `pageswap`, posée là où est la photo et nommée `presse-vol`, elle est capturée.
 *   Arrivée  Le script en ligne (presse/build/flight.ts) n'ouvre la transition que si la page est bien celle de la
 *            photo ; à `pagereveal`, l'image plein écran, nommée pareil, est la capture d'arrivée. Le navigateur fait
 *            le vol ; à la fin, l'image s'efface sur la page.
 *   Repli    Navigateur sans l'API, page d'arrivée qui n'est pas celle de la photo, image pas encore prête d'un côté
 *            ou de l'autre : la transition est sautée (`skipTransition`) et le vol JavaScript de `flight.ts` joue,
 *            quand la capture native est sautée. Sans l’API, le balayage joue aussi.
 *
 * Mouvement réduit : pas d'essai (le vol JavaScript pose l'image sans voler). Au clavier (le Gate de PRESSE.md),
 * un lien de la portée part sans vol ni balayage.
 */

const STYLE = "data-presse-vol-natif";
export const NOM_VOL = "presse-vol";

const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Le navigateur sait faire une transition entre documents (règle `@view-transition`, événement `pagereveal`). */
export const natifDisponible = () => typeof window !== "undefined" && "CSSViewTransitionRule" in window && "onpagereveal" in window;

/** Le lien est dans la portée de l'essai. */
export const dansPortee = (a: Element) => !!a.closest("[data-flight-natif]");

/* La dernière action : clavier ou pointeur. Un clic de script (l'orbite clique son lien après la plongée) hérite de
   l'action qui l'a lancé ; `event.detail === 0` ne suffit donc pas. */
let clavier = false;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (e) => {
    if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) clavier = true;
  }, true);
  document.addEventListener("pointerdown", () => (clavier = false), true);
}
export const parClavier = () => clavier;

/**
 * Ce lien de la portée part-il sans balayage ? Au clavier (aucune animation), ou quand la transition native doit
 * porter le vol (pas deux animations à la fois). Sans l'API, le balayage reste le repli.
 */
export const sansBalayage = (a: Element) => dansPortee(a) && (parClavier() || (natifDisponible() && !reduit()));

/** Ce lien de la portée tente-t-il la transition native ? */
export const tenteNatif = (a: Element) => dansPortee(a) && !parClavier() && natifDisponible() && !reduit();

type Arme = { to: string; img: HTMLImageElement; rect: { x: number; y: number; w: number; h: number }; r: number };
let arme: Arme | null = null;

const memeAdresse = (a: string, b: string) => {
  const u = new URL(a, location.href);
  const v = new URL(b, location.href);
  return u.origin === v.origin && u.pathname === v.pathname && u.search === v.search;
};

/** Au clic : la page accepte une transition pour cette navigation, et l'image est décodée d'avance. */
export function armerNatif(d: { src: string; x: number; y: number; w: number; h: number; r: number; to: string | null }) {
  if (!d.to) return;
  const img = new Image();
  img.src = d.src;
  img.alt = "";
  img.decoding = "sync";
  img.setAttribute("aria-hidden", "true");
  img.className = "presse-flight presse-vol-natif";
  void img.decode().catch(() => undefined);
  arme = { to: d.to, img, rect: { x: d.x, y: d.y, w: d.w, h: d.h }, r: d.r };
  if (!document.querySelector(`style[${STYLE}]`)) {
    const s = document.createElement("style");
    s.setAttribute(STYLE, "");
    s.textContent = "@view-transition{navigation:auto}";
    document.head.append(s);
  }
  // Le navigateur lit l'accord de la page à son dernier calcul des styles : le forcer ici, avant que la navigation
  // parte (mesuré dans Chrome 158 : sans ce calcul, une règle posée au clic n'est pas vue).
  void getComputedStyle(document.documentElement).color;
}

/**
 * `pageswap` avec une transition : la nôtre (la photo armée, vers l'adresse notée, image prête) est préparée ;
 * toute autre est sautée. Rend vrai si la transition native porte le vol.
 */
export function departNatif(vt: { skipTransition(): void }, activation: { navigationType: string; entry: { url: string } | null } | null) {
  const a = arme;
  const url = activation?.entry?.url;
  const ok = !!a && !!url && activation!.navigationType !== "traverse" && activation!.navigationType !== "reload" && memeAdresse(url, a.to) && a.img.complete && a.img.naturalWidth > 0;
  if (!ok) {
    vt.skipTransition();
    return false;
  }
  const { img, rect: r } = a;
  img.style.cssText = `position:fixed;z-index:2147483000;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;object-fit:cover;border-radius:${a.r}px;pointer-events:none;margin:0;max-width:none;view-transition-name:${NOM_VOL}`;
  document.documentElement.append(img);
  return true;
}

/** Page revenue du cache arrière : ni règle ni image laissées par le départ. */
export function nettoyerNatif() {
  arme?.img.remove();
  arme = null;
  document.querySelector(`style[${STYLE}]`)?.remove();
}
