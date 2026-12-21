/**
 * Fiche Studio des textures procédurales (src/presse/texture.ts) : 8 surfaces éditoriales et architecturales
 * générées en WebGPU sans fichier image (papier, béton, marbre, bois, lin, cuir, métal brossé, carbone).
 */
import type { FicheParametres } from "./types.ts";

export default {
  rendu: "Les surfaces sont calculées en WebGPU (hauteur procédurale, normale dérivée, éclairage lié au pointeur) ; sans WebGPU, un dégradé CSS statique reprend les teintes de la matière.",
  parametres: [
    {
      cle: "preset",
      type: "selecteur",
      libelle: "Surface",
      groupe: "Matière",
      affichage: "liste",
      options: [
        { valeur: "papier", libelle: "Papier artisanal" },
        { valeur: "beton", libelle: "Béton brut" },
        { valeur: "marbre", libelle: "Marbre clair" },
        { valeur: "bois", libelle: "Chêne" },
        { valeur: "lin", libelle: "Tissu lin" },
        { valeur: "cuir", libelle: "Cuir grainé" },
        { valeur: "metal-brosse", libelle: "Métal brossé" },
        { valeur: "carbone", libelle: "Fibre de carbone" },
      ],
      defaut: "papier",
      attribut: "data-texture",
    },
    { cle: "echelle", type: "curseur", libelle: "Échelle", groupe: "Matière", min: 0.25, max: 4, pas: 0.05, defaut: 1, attribut: "data-texture-echelle" },
    { cle: "rugosite", type: "curseur", libelle: "Rugosité", groupe: "Matière", min: 0, max: 1, pas: 0.02, defaut: 0.9, attribut: "data-texture-rugosite" },
    { cle: "relief", type: "curseur", libelle: "Relief", groupe: "Matière", min: 0, max: 1, pas: 0.05, defaut: 0.55, attribut: "data-texture-relief" },
    { cle: "rotation", type: "curseur", libelle: "Rotation", groupe: "Matière", min: 0, max: 360, pas: 5, defaut: 0, unite: "°", attribut: "data-texture-rotation" },
    { cle: "graine", type: "curseur", libelle: "Graine", groupe: "Matière", min: 0, max: 9999, pas: 1, defaut: 42, attribut: "data-texture-graine" },
    {
      cle: "lumiere",
      type: "selecteur",
      libelle: "Éclairage",
      groupe: "Éclairage",
      affichage: "segments",
      options: [
        { valeur: "jour", libelle: "Jour" },
        { valeur: "atelier", libelle: "Atelier" },
        { valeur: "nuit", libelle: "Nuit" },
      ],
      defaut: "atelier",
      attribut: "data-texture-lumiere",
    },
  ],
  demo: {
    racine: "[data-texture]",
    fond: "#151412",
    sombre: true,
    consigne: "Déplacer le pointeur pour orienter la lumière rasante sur la surface (avec WebGPU).",
    html: `<div class="scene-texture">
  <article class="carte-texture" data-texture="papier" data-texture-lumiere="atelier">
    <p class="surtitre">Surface procédurale</p>
    <h2>Matière sans image</h2>
    <p>Hauteur, normale dérivée et lumière partagée calculées sur GPU.</p>
  </article>
</div>`,
    css: `.scene-texture { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
.carte-texture { max-width: 440px; width: 100%; padding: 36px; border-radius: 12px; color: #161513; box-shadow: 0 24px 60px rgb(0 0 0 / 0.35); }
.carte-texture .surtitre { font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.72; margin: 0 0 12px; }
.carte-texture h2 { margin: 0 0 10px; font-size: 32px; line-height: 1.1; }
.carte-texture p { margin: 0; line-height: 1.5; }`,
  },
} satisfies FicheParametres;
