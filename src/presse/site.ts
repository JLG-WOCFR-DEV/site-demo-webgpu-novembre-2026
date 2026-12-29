/**
 * Presse — l'entrée d'un site fait de sections (le kit du Créateur).
 *
 *   <html data-presse-look="papier" data-presse-transition="buvard" data-presse-effects="loupe bloom grain"
 *         data-presse-scroll="doux" data-presse-cursor data-ps-type="didone">
 *   <body class="ps"> … sections .ps-sec … <script type="module" src="/src/presse/site.ts"></script>
 *
 * Le même démarrage que les pages de la démo, sans leur menu : jetons de mouvement, direction artistique, rideau,
 * défilement, curseur, puis le moteur (qui monte aussi les composants <x-…> déroulés à la construction).
 */
import "./sections.css";
import "./recit.css";
import { initCursor } from "./cursor.ts";
import { presseFromHtml, type Presse } from "./index.ts";
import { initIntro } from "./intro.ts";
import { initLook } from "./look.ts";
import { initScroll } from "./scroll.ts";
import { initAnim } from "./timeline.ts";
import { initTokens } from "./tokens.ts";

export function startSite(): Promise<Presse> {
  initTokens();
  initLook();
  initIntro();
  initScroll();
  initAnim();
  initCursor();
  // Le logo (bloc du Créateur) : Paper Shaders en WebGL2, chargé seulement si la page en a un.
  if (document.querySelector("[data-logo]")) void import("./logo.ts").then((m) => m.initLogo());
  // Les fonds animés des sections, chargés seulement si la page en a un.
  if (document.querySelector("[data-fond]")) void import("./fond.ts").then((m) => m.initFond());
  // Les récits (blocs du Créateur) : la scène s'arme à côté du moteur, sa section se lit sans elle.
  if (document.querySelector("[data-recit]")) void import("./recit.ts").then((m) => m.initRecit());
  // Le couloir (bloc du Créateur) : un module DOM, chargé seulement si la page en a un, et posé avant le moteur, qui
  // mesure la page. S'il manque, la page garde ses images en liste.
  if (!document.querySelector("[data-couloir]")) return presseFromHtml();
  return import("./couloir.ts").then((m) => void m.initCouloir()).catch((e) => console.warn("[presse] couloir indisponible", e)).then(() => presseFromHtml());
}

// Importé seul (une page de site), il démarre ; importé par le Créateur (data-presse-manuel), il attend qu'on l'appelle.
if (document.documentElement.dataset.presseManuel === undefined) void startSite();
