/**
 * Vitrine — une page dont les commandes ne peuvent pas marcher (JavaScript absent, script bloqué ou en échec) n'en
 * montre aucune : restent le contenu, les prix, les tailles et les couleurs à lire, les liens et les menus natifs.
 *
 * Les mêmes règles servent deux cas : `@media (scripting: none)` et `<html data-v-inerte>` (posé au rendu quand le site
 * n'a pas de script, ou par la page si le script échoue).
 */
const REGLES = `
  & :is(
    [data-v-ouvrir-panier], [data-v-ouvrir-favoris], [data-v-ouvrir-recherche], [data-v-ouvrir-tiroir], .v-pays,
    [data-favori], [data-v-rapide], .v-pastilles, [data-v-point], .v-presse-logos,
    .v-carrousel-ctrl, .v-diapo-ctrl, .v-video-ctrl, .v-rotatif > button, .v-annonce-pause, .v-annonce-fermer,
    .v-pied-nl, .v-annonce--newsletter, [data-v-type="newsletter"],
    .vm-outils, .vm-actifs, .vm-compte, .vm-vues, .v-achat [type="submit"], .v-achat-collant, [data-vm-stock]
  ) { display: none !important; }
  & .v-achat { pointer-events: none; }
  & .v-achat input { display: none; }
  & .v-sans-script { display: block; }
  & .v-presse-q[hidden] { display: block; }
  & .v-rotatif { grid-template-columns: 1fr; }
  & .v-defile-piste { animation: none; flex-wrap: wrap; width: auto; justify-content: center; }
  & .v-defile-groupe[aria-hidden="true"] { display: none; }
  & .v-defile { mask-image: none; }
  /* L'en-tête ne reprend son fond qu'au défilement, par script : sans lui, il ne se pose pas sur l'image. */
  & .v-entete.v-entete--sur-hero { transition: none; margin-bottom: 0; background: var(--presse-papier); color: var(--presse-encre); border-color: var(--presse-filet); --v-encre: var(--presse-encre); --v-papier: var(--presse-papier); }
  & .v-entete.v-entete--sur-hero::before { content: none; }
  /* Le menu du tiroir se déplie sous l'en-tête : c'est le seul chemin vers les collections sur un petit écran. */
  & .v-tiroir--large { display: block; }
  @media (max-width: 1023px) {
    & .v-tiroir { display: block; }
    & .v-entete--collant { position: static; }
  }
  & .v-tiroir { position: static; width: auto; height: auto; animation: none; }
  & :is(.v-tiroir-tete, .v-tiroir-secondaire, .v-tiroir-visuel) { display: none; }
  & .v-tiroir-liste { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 24px; padding-block: 4px; }
  & .v-tiroir-lien { min-height: 44px; font-size: var(--v-t-1); border: 0; gap: 4px; }
`;

/** La hauteur de l'en-tête avant que le script ne la mesure : le hero posé dessous ne bouge pas au montage. */
export const CSS_ENTETE_AVANT_SCRIPT = `.vitrine { --v-entete-hauteur: 77px; }
@media (max-width: 1023px) { .vitrine { --v-entete-hauteur: 61px; } }`;

export const CSS_SANS_SCRIPT = `.v-sans-script { display: none; }
html[data-v-inerte] {${REGLES}}
@media (scripting: none) { html {${REGLES}} }`;
