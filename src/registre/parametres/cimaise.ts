/**
 * Fiche Studio de la cimaise (src/presse/cimaise.ts). Lus par `lireReglages()` du module, défauts vérifiés contre lui
 * (cimaise.test.ts). `data-cimaise-grand` est une donnée de chaque photo, pas un réglage.
 */
import type { FicheParametres } from "./types.ts";

const photo = (nom: string, annee: string, l: number, h: number, titre: string, auteur: string, texte: string) =>
  `    <li><figure><img src="espace/${nom}-640.webp" width="${l}" height="${h}" alt="${titre}, par ${auteur}" data-cimaise-grand="espace/${nom}.webp" /><figcaption><h2>${titre}</h2><p>${auteur}, ${annee}</p><p>${texte}</p></figcaption></figure></li>`;

const segments = <T extends string>(...o: (readonly [T, string])[]) => o.map(([valeur, libelle]) => ({ valeur, libelle }));

export default {
  parametres: [
    { cle: "effet", type: "selecteur", libelle: "Passage", groupe: "Mouvement", options: segments(["glisse", "Glisse"], ["rideau", "Rideau"], ["profondeur", "Profondeur"], ["fondu", "Fondu"]), defaut: "glisse", attribut: "data-cimaise" },
    { cle: "sens", type: "selecteur", libelle: "Sens", groupe: "Mouvement", options: segments(["gauche-droite", "De gauche à droite"], ["droite-gauche", "De droite à gauche"], ["haut-bas", "De haut en bas"], ["bas-haut", "De bas en haut"]), defaut: "gauche-droite", attribut: "data-cimaise-sens", aide: "Où vont les photos quand on avance ; en reculant, elles reviennent." },
    { cle: "duree", type: "curseur", libelle: "Durée", groupe: "Mouvement", min: 0.2, max: 3, pas: 0.1, unite: "s", defaut: 0.9, attribut: "data-cimaise-duree" },
    { cle: "flou", type: "curseur", libelle: "Flou d'arrivée", groupe: "Mouvement", min: 0, max: 40, pas: 1, unite: "px", defaut: 14, attribut: "data-cimaise-flou" },
    { cle: "menu", type: "selecteur", libelle: "Place", groupe: "Vignettes", options: segments(["gauche", "Gauche"], ["droite", "Droite"], ["haut", "Haut"], ["bas", "Bas"]), defaut: "gauche", attribut: "data-cimaise-menu" },
    { cle: "vignette", type: "curseur", libelle: "Taille", groupe: "Vignettes", min: 40, max: 160, pas: 4, unite: "px", defaut: 56, attribut: "data-cimaise-vignette" },
    { cle: "rangs", type: "curseur", libelle: "Rangs", groupe: "Vignettes", min: 1, max: 4, pas: 1, defaut: 1, attribut: "data-cimaise-rangs" },
    { cle: "texte", type: "selecteur", libelle: "Place", groupe: "Description", affichage: "segments", options: segments(["gauche", "Gauche"], ["droite", "Droite"], ["bas", "Bas"]), defaut: "droite", attribut: "data-cimaise-texte" },
    { cle: "largeur", type: "curseur", libelle: "Largeur", groupe: "Description", min: 200, max: 640, pas: 10, unite: "px", defaut: 360, attribut: "data-cimaise-largeur", si: { champ: "texte", valeurs: ["gauche", "droite"] } },
    { cle: "cadre", type: "selecteur", libelle: "Photo", groupe: "Scène", affichage: "segments", options: segments(["contenir", "Entière"], ["couvrir", "Plein cadre"]), defaut: "contenir", attribut: "data-cimaise-cadre" },
    { cle: "marge", type: "curseur", libelle: "Marge", groupe: "Scène", min: 0, max: 160, pas: 4, unite: "px", defaut: 0, attribut: "data-cimaise-marge" },
  ],
  demo: {
    racine: "[data-cimaise]",
    fond: "#ffffff",
    consigne: "Choisissez une vignette, glissez la photo ou tournez la molette.",
    html: `<section class="demo-cimaise" data-cimaise="glisse" aria-label="Huit peintures">
  <ul>
@@
  </ul>
</section>`.replace("@@", [
      photo("goya-1819", "1819", 469, 640, "Don Juan Antonio Cuervo", "Francisco de Goya", "L'architecte pose avec le plan d'une église de Madrid."),
      photo("turner-1835", "1835", 640, 475, "L'Incendie du Parlement", "Turner", "La foule regarde brûler Westminster depuis la Tamise."),
      photo("homer-1864", "1864", 567, 640, "La Pipe de bruyère", "Winslow Homer", "Deux volontaires de l'Union au repos."),
      photo("morisot-1873", "1873", 640, 409, "La Lecture", "Berthe Morisot", "Morisot peint sa sœur Edma."),
      photo("gogh-1890", "1890", 640, 638, "Adeline Ravoux", "Vincent van Gogh", "La fille de l'aubergiste d'Auvers."),
      photo("sargent-1898", "1898", 302, 640, "Lisa Colt Curtis", "John Singer Sargent", "Une parente de la famille Colt, peinte peu après son mariage."),
      photo("modigliani-1918", "vers 1917-1918", 475, 640, "Portrait de femme", "Amedeo Modigliani", "Le visage simplifié jusqu'à devenir un signe."),
      photo("mondrian-1927", "1927", 633, 640, "Composition avec rouge, jaune et bleu", "Piet Mondrian", "Des lignes droites et trois couleurs."),
    ].join("\n")),
    css: `.demo-cimaise { color: #111; font: 400 16px/1.5 system-ui, sans-serif; }
.demo-cimaise.cimaise-prete { height: 100vh; height: 100dvh; --cimaise-panneau: #000; --cimaise-encre: #f2f2f2; }
.demo-cimaise ul { margin: 0; padding: 0; list-style: none; }
.demo-cimaise h2 { margin: 0 0 8px; font: 500 30px/1.1 Georgia, serif; }`,
  },
} satisfies FicheParametres;
