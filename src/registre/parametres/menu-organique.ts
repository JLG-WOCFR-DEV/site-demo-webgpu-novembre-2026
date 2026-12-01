import type { FicheParametres } from "./types.ts";

export default {
  minimale: "Le mode configure la disposition. Les liens, le verre et les éventuelles pièces Goo appartiennent au HTML du menu.",
  rendu: "Le dock utilise les pièces Goo quand elles sont présentes. Les commandes et les deux listes restent en HTML.",
  parametres: [{
    cle: "mode",
    type: "selecteur",
    libelle: "Disposition",
    groupe: "Menu",
    defaut: "radial",
    attribut: "data-menu-organique",
    options: [
      { valeur: "dock", libelle: "Dock" },
      { valeur: "radial", libelle: "Radial" },
      { valeur: "tiroir", libelle: "Tiroir" },
    ],
  }],
  demo: {
    racine: "[data-menu-organique]",
    fond: "#f7f4ec",
    html: `<details data-menu-organique="radial">
      <summary>Explorer</summary>
      <ul><li><a href="#collection">Collection</a></li><li><a href="#atelier">Atelier</a></li><li><a href="#guide">Guide</a></li></ul>
    </details>`,
    css: `[data-menu-organique] { margin: 18px; }`,
  },
} satisfies FicheParametres;
