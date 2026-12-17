/**
 * Vitrine — les données extrêmes (d'après le skill `break-ui` d'Emil Kowalski) : des valeurs qu'un vrai marchand peut
 * saisir et qui cassent une mise en page pensée avec « Alba, 180 € ». Nom de trois lignes, mot composé de 40 lettres
 * sans espace, balise tapée dans un nom (elle doit s'afficher telle quelle), nom d'une lettre, diacritiques empilés,
 * prix à huit chiffres et prix nul, cinquante variantes, douze couleurs, zéro et 1 284 avis, description de
 * 2 000 caractères ou vide, et une collection sans aucune pièce.
 *
 * Utilisé par les tests (`extremes.test.ts` : rien ne plante, rien ne s'affiche en « NaN » ou « undefined », tout est
 * échappé), par l'essai navigateur (`npm run essai:multipage` : aucune page ne déborde à 320 px) et par le bouton
 * « Données extrêmes » de l'éditeur Vitrine (l'aperçu les prend le temps de vérifier, le document n'est pas touché).
 * Pur, déterministe.
 */
import { PRODUITS, type ProduitVitrine, type VarianteVitrine } from "./donnees.ts";
import { documentDe } from "./modele.ts";
import { prereglage } from "./prereglages.ts";
import type { DocumentVitrine } from "./types.ts";

const COULEURS = [
  ["Écru", "#efebe1"], ["Encre", "#1c1a17"], ["Bleu de Prusse délavé", "#2c4a6b"], ["Vert bouteille", "#24453a"],
  ["Terre de Sienne brûlée", "#8a4b2a"], ["Gris perle", "#c9c7c2"], ["Moutarde", "#c99a2e"], ["Rouge garance", "#9e2b25"],
  ["Lavande grise", "#9a95b0"], ["Sable", "#d8ccb8"], ["Noir de vigne", "#111111"], ["Blanc optique", "#ffffff"],
] as const;
const TAILLES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "38/40 longue"] as const;

/** 2 000 caractères de description, en phrases (un texte collé depuis un tableur). */
const LONGUE = (() => {
  const phrase = "Lin lavé à la pierre, tissé serré, coupé dans le droit-fil et cousu en coutures anglaises ; il se patine au lavage. ";
  return phrase.repeat(Math.ceil(2000 / phrase.length)).slice(0, 2000).trim();
})();

const base = (id: string, i: number): Omit<ProduitVitrine, "nom"> => ({
  id,
  categorie: "hauts",
  nomCategorie: "Hauts",
  prix: 180,
  couleurs: [{ nom: "Écru", hex: "#efebe1" }],
  tailles: ["M"],
  photo: PRODUITS[i % PRODUITS.length]!.photo,
  badges: [],
  stock: 4,
  matiere: "100 % lin lavé",
  idMatiere: "lin",
  description: "Une pièce d'essai.",
  note: 4.5,
  avis: 3,
});

/** Les pièces extrêmes, chacune avec ce qu'elle met à l'épreuve. */
export function produitsExtremes(): ProduitVitrine[] {
  const couleurs = COULEURS.map(([nom, hex]) => ({ nom, hex }));
  const variantes: VarianteVitrine[] = [];
  for (const t of TAILLES) for (const c of couleurs.slice(0, 5)) variantes.push({ id: `x01-${variantes.length}`, taille: t, couleur: c.nom, stock: variantes.length % 7, prix: 12_345_678.9 });
  return [
    {
      // Nom de trois lignes, prix à huit chiffres et remise, tous les badges, 12 couleurs, 10 tailles, 50 variantes.
      ...base("x01", 0),
      nom: "Surchemise oversize en lin lavé, col officier, poches plaquées et boutons de nacre, édition atelier numérotée",
      nomCategorie: "Hauts, chemises et surchemises de travail",
      prix: 12_345_678.9,
      prixAvant: 15_000_000,
      remise: 18,
      couleurs,
      tailles: [...TAILLES],
      variantes,
      badges: ["nouveau", "promo", "meilleure-vente", "bientot-epuise"],
      stock: 1284,
      matiere: "62 % lin lavé à la pierre, 30 % coton biologique peigné, 8 % élasthanne recyclé",
      description: LONGUE,
      note: 4.96,
      avis: 1284,
    },
    {
      // Un mot de 41 lettres sans espace (rien où couper), prix nul, épuisé, aucun avis, description vide.
      ...base("x02", 1),
      nom: "Benachrichtigungseinstellungsmantelkragen",
      prix: 0,
      stock: 0,
      description: "",
      note: 0,
      avis: 0,
    },
    {
      // Une balise et des caractères spéciaux tapés dans le nom : à afficher tels quels.
      ...base("x03", 2),
      nom: `<script>alert(1)</script> & « guillemets » "doubles"`,
      prix: 1,
      stock: 1,
      avis: 1,
      note: 5,
    },
    {
      // Une lettre.
      ...base("x04", 3),
      nom: "J",
      prix: 9.99,
    },
    {
      // Diacritiques empilés (rognés par un line-height serré et overflow: hidden).
      ...base("x05", 4),
      nom: "Đặng Thị Ngọc — Ölçü Ærøskøbing",
      prix: 1_284,
    },
  ];
}

/**
 * Le document Maison avec le catalogue extrême : une collection pleine (« hauts ») et une vide (« bijoux »).
 */
export function fixtureExtremes(): { document: DocumentVitrine; collections: readonly string[] } {
  const p = prereglage("maison")!;
  const doc = documentDe(p.plan, p.jetons, "maison");
  doc.catalogue = produitsExtremes();
  return { document: doc, collections: ["categorie:hauts", "categorie:bijoux"] };
}
