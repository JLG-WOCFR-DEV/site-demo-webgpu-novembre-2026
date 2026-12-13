import { choisirProprietaireTransition } from "./transition.ts";

/** Transition de la carte vers sa fiche. Les deux photos partagent un nom pendant la seule navigation au pointeur. */
export function ouvrirAvecVol(racine: HTMLElement, depart: HTMLImageElement, clic: MouseEvent, ouvrir: () => void) {
  const proprietaire = choisirProprietaireTransition({
    declencheur: clic.detail ? "pointeur" : "clavier",
    mouvementReduit: matchMedia("(prefers-reduced-motion: reduce)").matches,
    transitionNativeDisponible: typeof document.startViewTransition === "function",
    deuxExtremitesPretes: depart.isConnected,
    geometrieSure: false,
    modificateur: clic.ctrlKey || clic.metaKey || clic.shiftKey || clic.altKey,
    bouton: clic.button,
    memeOrigine: true,
  });
  if (proprietaire !== "natif") {
    ouvrir();
    return;
  }
  depart.style.viewTransitionName = "vitrine-piece";
  let arrivee: HTMLImageElement | null = null;
  const transition = document.startViewTransition(() => {
    depart.style.removeProperty("view-transition-name");
    ouvrir();
    arrivee = racine.querySelector<HTMLImageElement>(".vm-photo img");
    if (arrivee) arrivee.style.viewTransitionName = "vitrine-piece";
  });
  void transition.finished.then(() => {
    depart.style.removeProperty("view-transition-name");
    arrivee?.style.removeProperty("view-transition-name");
    if (!arrivee?.isConnected || !racine.querySelector('[data-verre-etat="optique"], [data-verre-etat="refracte"], [data-verre-etat="liquide"]')) return;
    if (!CSS.supports("backdrop-filter", "url(#onde)")) return;
    const onde = document.createElement("div");
    onde.setAttribute("aria-hidden","true");
    onde.className = "vm-onde";
    const id = "vm-onde-" + Math.random().toString(36).slice(2);
    onde.innerHTML = `<svg width="0" height="0"><filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence baseFrequency=".025" numOctaves="1" result="relief"/><feDisplacementMap in="SourceGraphic" in2="relief" scale="10" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
    onde.style.backdropFilter = `url(#${id})`;
    onde.style.left = `${clic.clientX}px`;
    onde.style.top = `${clic.clientY}px`;
    racine.append(onde);
    const animation = onde.animate([{scale:.2,opacity:.65},{scale:1,opacity:0}],{duration:280,easing:"cubic-bezier(.23,1,.32,1)"});
    void animation.finished.finally(() => onde.remove()).catch(() => {});
  }).catch(() => { depart.style.removeProperty("view-transition-name"); });
}
