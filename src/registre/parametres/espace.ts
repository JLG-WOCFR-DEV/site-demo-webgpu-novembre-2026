/**
 * Fiche Studio de l'espace (src/presse/espace.ts). Lus par `lireReglages()` du module, défauts vérifiés contre lui
 * (espace.test.ts). `data-espace-annee` et `-grand` sont des données de chaque photo, pas des réglages.
 */
import type { FicheParametres } from "./types.ts";

const photo = (nom: string, annee: number, l: number, h: number, titre: string, texte: string) =>
  `    <li data-espace-annee="${annee}"><figure><img src="espace/${nom}-640.webp" width="${l}" height="${h}" alt="${titre}" /><figcaption><h2>${titre}</h2><p>${annee}. ${texte}</p></figcaption></figure></li>`;

export default {
  rendu: "Les photos sont dessinées en WebGPU ; sans carte graphique, la démo montre la liste telle qu'elle est écrite.",
  parametres: [
    { cle: "mode", type: "selecteur", libelle: "Parcours", groupe: "Parcours", affichage: "segments", options: [{ valeur: "libre", libelle: "Sans fin" }, { valeur: "annees", libelle: "Par année" }], defaut: "libre", attribut: "data-espace" },
    { cle: "ouvre", type: "selecteur", libelle: "Au clic", groupe: "Parcours", affichage: "segments", options: [{ valeur: "non", libelle: "Rien" }, { valeur: "fiche", libelle: "La fiche" }], defaut: "non", attribut: "data-espace-ouvre" },
    { cle: "densite", type: "curseur", libelle: "Densité", groupe: "Volume", min: 0.4, max: 2, pas: 0.1, defaut: 1, attribut: "data-espace-densite", si: { champ: "mode", valeurs: ["libre"] }, aide: "Le nombre de photos dans le même volume." },
    { cle: "profondeur", type: "curseur", libelle: "Profondeur", groupe: "Volume", min: 6, max: 24, pas: 1, defaut: 14, attribut: "data-espace-profondeur", aide: "Jusqu'où l'on voit avant que les photos se fondent dans la page." },
    { cle: "vitesse", type: "curseur", libelle: "Vitesse", groupe: "Geste", min: 0.3, max: 3, pas: 0.1, defaut: 1, attribut: "data-espace-vitesse", aide: "Ce que donne un cran de molette." },
    { cle: "inertie", type: "curseur", libelle: "Inertie", groupe: "Geste", min: 0, max: 1, pas: 0.05, defaut: 0.5, attribut: "data-espace-inertie" },
  ],
  demo: {
    racine: "[data-espace]",
    fond: "#e3e6e1",
    consigne: "Glissez pour vous déplacer, molette pour avancer et reculer.",
    html: `<div class="demo-espace" data-espace="libre" tabindex="0" role="group" aria-label="Huit peintures dans un volume">
  <ul>
@@
  </ul>
</div>`.replace("@@", [
      photo("turner-1835", 1835, 640, 475, "L'Incendie du Parlement", "Turner, la Tamise en feu."),
      photo("church-1860", 1860, 640, 400, "Crépuscule dans la nature sauvage", "Church, un couchant du Maine."),
      photo("monet-1864", 1864, 487, 640, "Fleurs de printemps", "Monet à vingt-trois ans."),
      photo("morisot-1873", 1873, 640, 409, "La Lecture", "Morisot peint sa sœur Edma."),
      photo("caillebotte-1884", 1884, 640, 518, "Villas à Trouville", "Caillebotte, la mer vue d'en haut."),
      photo("gogh-1890", 1890, 640, 638, "Adeline Ravoux", "Van Gogh, à Auvers."),
      photo("sargent-1898", 1898, 302, 640, "Lisa Colt Curtis", "Sargent, un portrait mondain."),
      photo("vallotton-1900", 1900, 640, 363, "Champs de blé", "Vallotton, des aplats."),
    ].join("\n")),
    css: `.demo-espace { min-height: 100vh; color: #171a17; font: 400 16px/1.5 system-ui, sans-serif; }
.demo-espace.espace-pret { height: 100vh; }
.demo-espace ul { columns: 200px; margin: 0; padding: 24px; list-style: none; }
.demo-espace figure { margin: 0 0 24px; break-inside: avoid; }
.demo-espace img { width: 100%; height: auto; }
.demo-espace .espace-an { font: 600 30vw/1 Georgia, serif; }`,
  },
} satisfies FicheParametres;
