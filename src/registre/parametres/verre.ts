/**
 * Fiche Studio du verre (src/presse/verre.ts) : un bouton, des onglets, une carte et un badge de verre posés sur un
 * fond rayé et coloré (le trait fin de 1 px est ce qui montre la réfraction). Défauts tirés du module (`DEFAUTS`,
 * `BORNES`), vérifiés par src/presse/verre.test.ts.
 *
 * Les réglages sont écrits sur le groupe (`data-verre-groupe`, la racine de la démo) : chaque verre qui n'a pas sa
 * propre valeur les lit de ses ancêtres. Le matériau est la valeur du groupe (`clair` par défaut, `teinte` l'écrit) ;
 * la teinte n'apparaît que pour le verre teinté. L'aperçu
 * d'un moteur sans filtre SVG dans `backdrop-filter` (Firefox, Safari) montre le repli « flou », sans déformation.
 * Moteur « Liquid Glass » : la couche WebGL2 reprise de Liquid Glass UI ; le ressort n'y passe pas (ses ressorts sont les
 * siens), réfraction, biseau, flou et teinte s'y traduisent (src/presse/verre.ts, `optionsLiquide`).
 * Moteur « Optique » : l'optique de liquid-glass-web ; indice, épaisseur, profil, lumière et encre adaptative n'ont de
 * sens que pour lui (`optionsOptique`). La fusion (`data-verre-fusion`) se règle sur un groupe de verres proches : la
 * démo de la fiche n'en a pas, voir verre-optique.html.
 */
import type { FicheParametres } from "./types.ts";

export default {
  parametres: [
    {
      cle: "materiau",
      type: "selecteur",
      libelle: "Matériau",
      groupe: "Verre",
      affichage: "segments",
      options: [
        { valeur: "clair", libelle: "Clair" },
        { valeur: "teinte", libelle: "Teinté" },
      ],
      defaut: "clair",
      attribut: "data-verre-groupe",
      aide: "Clair : le fond traverse. Teinté : un voile de couleur, utile pour la lisibilité du texte.",
    },
    {
      cle: "moteur",
      type: "selecteur",
      libelle: "Moteur",
      groupe: "Verre",
      affichage: "segments",
      options: [
        { valeur: "css", libelle: "CSS" },
        { valeur: "liquide", libelle: "Liquid Glass" },
        { valeur: "optique", libelle: "Optique" },
        { valeur: "webgpu", libelle: "Scène WebGPU" },
      ],
      defaut: "css",
      attribut: "data-verre-moteur",
      aide: "CSS : backdrop-filter et filtre SVG, aucun canvas. Liquid Glass : le moteur WebGL2 de Liquid Glass UI (MIT), chargé à la demande ; sans WebGL2, le verre CSS reste. Optique : l'optique physique de liquid-glass-web (MIT), en filtres SVG et masques cuits. Scène WebGPU : échantillonne la scène de Presse ; voir l’exemple Verre sur vidéo dans Vitrine & Démos.",
    },
    { cle: "vivant", type: "interrupteur", libelle: "Fond animé", groupe: "Verre", defaut: false, attribut: "data-verre-vivant", si: { champ: "moteur", valeurs: ["liquide"] }, ecriture: { oui: "", non: null }, aide: "Repeint le fond à chaque image (vidéo, canvas qui bouge derrière le verre). Plus coûteux." },
    { cle: "voile", type: "curseur", libelle: "Voile", groupe: "Verre", min: 0, max: 1, pas: 0.02, defaut: 0.6, attribut: "data-verre-voile", si: { champ: "moteur", valeurs: ["liquide"] }, aide: "Couvrance du voile du verre clair : 0 laisse tout passer, 1 couvre. Blanc sur une page claire, noir sur une page sombre (ou la teinte)." },
    { cle: "encre", type: "interrupteur", libelle: "Encre adaptative", groupe: "Verre", defaut: false, attribut: "data-verre-encre", si: { champ: "moteur", valeurs: ["optique"] }, ecriture: { oui: "auto", non: null }, aide: "L'encre passe au clair ou au sombre selon ce qui est derrière, avec juste assez de voile pour un contraste de 4,5:1." },
    { cle: "teinte", type: "couleur", libelle: "Teinte", groupe: "Verre", defaut: "#7aa8ff", attribut: "data-verre-teinte", si: { champ: "materiau", valeurs: ["teinte"] }, aide: "Couleur du voile du verre teinté." },
    { cle: "refraction", type: "curseur", libelle: "Réfraction", groupe: "Lentille", min: 0, max: 80, pas: 1, unite: "px", defaut: 44, attribut: "data-verre-refraction", aide: "Déplacement du fond au bord, en px. 0 : plus de déformation (le flou reste)." },
    { cle: "biseau", type: "curseur", libelle: "Biseau", groupe: "Lentille", min: 6, max: 48, pas: 1, unite: "px", defaut: 18, attribut: "data-verre-biseau", aide: "Largeur de la bande du bord qui réfracte. Au centre, le fond passe sans bouger." },
    { cle: "flou", type: "curseur", libelle: "Flou", groupe: "Lentille", min: 0, max: 24, pas: 1, unite: "px", defaut: 6, attribut: "data-verre-flou", aide: "Flou du fond, appliqué après la déformation." },
    { cle: "indice", type: "curseur", libelle: "Indice", groupe: "Optique", min: 1.15, max: 1.85, pas: 0.01, defaut: 1.5168, attribut: "data-verre-indice", si: { champ: "moteur", valeurs: ["optique"] }, aide: "Indice de réfraction (loi de Snell) : 1,33 l'eau, 1,52 le verre crown, 1,8 un verre très dense. Plus haut, le bord courbe davantage le fond." },
    { cle: "epaisseur", type: "curseur", libelle: "Épaisseur", groupe: "Optique", min: 8, max: 40, pas: 1, unite: "px", defaut: 22, attribut: "data-verre-epaisseur", si: { champ: "moteur", valeurs: ["optique"] }, aide: "Hauteur du plateau de verre : plus épais, la lentille du bord porte plus loin et le corps s'assombrit un peu." },
    {
      cle: "profil",
      type: "selecteur",
      libelle: "Profil du bord",
      groupe: "Optique",
      affichage: "segments",
      options: [
        { valeur: "cercle", libelle: "Cercle" },
        { valeur: "c2", libelle: "Continu" },
        { valeur: "superellipse", libelle: "Superellipse" },
      ],
      defaut: "cercle",
      attribut: "data-verre-profil",
      si: { champ: "moteur", valeurs: ["optique"] },
      aide: "La coupe du bord : un quart de cercle, une courbure continue, ou une superellipse (le bord plus tendu, le pli plus franc).",
    },
    { cle: "lumiere", type: "curseur", libelle: "Lumière", groupe: "Optique", min: -180, max: 180, pas: 5, unite: "°", defaut: -125, attribut: "data-verre-lumiere", si: { champ: "moteur", valeurs: ["optique"] }, aide: "D'où vient la lumière du reflet de bord : −90° en haut, −125° en haut à gauche." },
    { cle: "ressort", type: "curseur", libelle: "Ressort ζ", groupe: "Appui", min: 0.2, max: 1, pas: 0.02, defaut: 0.42, attribut: "data-verre-ressort", si: { champ: "moteur", valeurs: ["css"] }, aide: "Amortissement du retour d'appui : 0,2 rebondit, 1 revient sans dépasser. Fréquence fixe (4 Hz)." },
  ],
  demo: {
    racine: "[data-verre-groupe]",
    fond: "#0d1020",
    sombre: true,
    consigne: "Survolez pour le reflet, appuyez puis relâchez pour le ressort. La réfraction se voit sur les traits fins derrière le verre (moteur Chromium) ; ailleurs, le repli est un verre flou.",
    html: `<div class="scene-verre" data-verre-groupe="clair">
  <div class="vr-rangee">
    <button type="button" class="vr-bouton" data-verre>Acheter</button>
    <div class="vr-onglets" role="tablist" aria-label="Rayons" data-verre>
      <button type="button" role="tab" aria-selected="true" onclick="for (const t of this.parentNode.children) t.setAttribute('aria-selected', String(t === this))">Femme</button>
      <button type="button" role="tab" aria-selected="false" onclick="for (const t of this.parentNode.children) t.setAttribute('aria-selected', String(t === this))">Homme</button>
      <button type="button" role="tab" aria-selected="false" onclick="for (const t of this.parentNode.children) t.setAttribute('aria-selected', String(t === this))">Enfant</button>
    </div>
    <span class="vr-badge" data-verre>Nouveau</span>
  </div>
  <article class="vr-carte" data-verre>
    <h2>Manteau de pluie</h2>
    <p>Coton ciré, doublure chaude. 240 €</p>
  </article>
</div>`,
    css: `.scene-verre { min-height: 100vh; box-sizing: border-box; display: grid; gap: 40px; align-content: center; justify-items: start; padding: 48px 28px; color: #fff; font: 16px/1.5 "Archivo Variable", system-ui, sans-serif;
  background:
    repeating-linear-gradient(0deg, rgb(255 255 255 / 0.55) 0 1px, transparent 1px 28px),
    repeating-linear-gradient(90deg, rgb(255 255 255 / 0.28) 0 1px, transparent 1px 28px),
    radial-gradient(circle at 18% 22%, #ff5f8d, transparent 42%),
    radial-gradient(circle at 82% 70%, #35c8ff, transparent 46%),
    #1b1f3a; }
.vr-rangee { display: flex; flex-wrap: wrap; align-items: center; gap: 20px; }
.vr-bouton { min-height: 48px; padding: 0 26px; border: 0; border-radius: 999px; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
.vr-onglets { display: flex; gap: 4px; padding: 4px; border-radius: 999px; }
.vr-onglets [role="tab"] { min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.vr-onglets [aria-selected="true"] { background: rgb(255 255 255 / 0.28); }
.vr-badge { padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: 14px; }
.vr-carte { width: min(360px, 100%); box-sizing: border-box; padding: 22px 24px; border-radius: 28px; }
.vr-carte h2 { margin: 0 0 4px; font-size: 22px; }
.vr-carte p { margin: 0; opacity: 0.9; }`,
  },
} satisfies FicheParametres;
