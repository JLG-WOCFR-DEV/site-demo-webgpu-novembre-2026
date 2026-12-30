/**
 * Presse — les polices de repli à la bonne taille. En attendant Archivo, Bodoni, Cormorant ou Plex, le navigateur écrit
 * avec une police du système, plus large ou plus étroite : les lignes se coupent ailleurs, et la page saute quand la vraie
 * police arrive. Ici, la même police du système est ramenée à la largeur et à la hauteur de celle qu'elle attend
 * (size-adjust, ascent-override, descent-override). Rien n'est téléchargé.
 *
 * L'espace et les chiffres ont leur propre taille : c'est la police de l'espace qui donne la valeur du « ch » (la largeur du
 * zéro), et les paragraphes limités à 60ch se couperaient sinon ailleurs.
 *
 * Android n'a ni Arial ni Times : Roboto et Noto Serif les remplacent, avec leurs propres tailles. Ses règles viennent en
 * premier, sous le même nom : la dernière police trouvée l'emporte, donc Arial partout où elle existe.
 *
 * Largeurs mesurées dans Chrome sur un texte français et anglais, en % de la police du système. Posées dans chaque feuille
 * par `presse/build/polices-repli.ts`, et dans les boutiques exportées par `src/vitrine/site-disque.ts`.
 */
type Face = readonly [graisses: string, lettres: number, chiffres: number, largeurs?: string];
type Jeu = { normal: readonly string[]; gras: readonly string[]; faces: readonly Face[] };
type Repli = { nom: string; monte: number; descend: number; jeux: readonly Jeu[] };

const ARIAL = { normal: ["Arial", "Liberation Sans"], gras: ["Arial Bold", "Arial-BoldMT", "Liberation Sans Bold"] };
const TIMES = { normal: ["Times New Roman", "Liberation Serif"], gras: ["Times New Roman Bold", "TimesNewRomanPS-BoldMT", "Liberation Serif Bold"] };

// Android 12 et suivants : un seul fichier Roboto, dont Chrome règle la graisse et la largeur.
const ROBOTO = { normal: ["Roboto"], gras: ["Roboto"] };
const NOTO = { normal: ["Noto Serif"], gras: ["Noto Serif Bold"] };

const GRAISSES = ["100 549", "550 749", "750 849", "850 900"];
type Tailles = readonly [largeurs: string, ...tailles: [lettres: number, chiffres: number][]][];
/** Archivo, par largeur (font-stretch) : lettres et chiffres de chacune de ces graisses. */
const ARCHIVO_ARIAL: Tailles = [
  ["62% 76%", [66, 70], [66, 74], [68, 77], [71, 80]],
  ["77% 95%", [89, 94], [89, 98], [93, 103], [98, 109]],
  ["96% 106%", [97, 103], [97, 107], [102, 112], [108, 120]],
  ["107% 118%", [110, 117], [110, 122], [114, 126], [120, 132]],
  ["119% 125%", [124, 133], [123, 138], [127, 141], [132, 146]],
];
// En gras, lettres et chiffres de Roboto sont à 2 % près de la même taille : une seule règle suffit.
const ARCHIVO_ROBOTO: Tailles = [
  ["62% 76%", [75, 79], [80, 80], [82, 82], [85, 85]],
  ["77% 95%", [93, 97], [99, 99], [103, 103], [109, 109]],
  ["96% 106%", [98, 102], [104, 104], [109, 109], [116, 116]],
  ["107% 118%", [112, 116], [118, 118], [122, 122], [128, 128]],
  ["119% 125%", [126, 132], [133, 133], [137, 137], [142, 142]],
];
const facesArchivo = (tailles: Tailles) => tailles.flatMap(([largeurs, ...t]) => GRAISSES.map((g, i): Face => [g, ...t[i]!, largeurs]));

export const REPLIS: Readonly<Record<string, Repli>> = {
  "Archivo Variable": {
    nom: "Archivo Repli",
    monte: 0.878,
    descend: 0.21,
    jeux: [
      { ...ROBOTO, faces: facesArchivo(ARCHIVO_ROBOTO) },
      { ...ARIAL, faces: facesArchivo(ARCHIVO_ARIAL) },
    ],
  },
  "Bodoni Moda Variable": {
    nom: "Bodoni Repli",
    monte: 1.13,
    descend: 0.4,
    jeux: [
      { ...NOTO, faces: [["100 549", 94, 111], ["550 799", 92, 118], ["800 900", 97, 125]] },
      { ...TIMES, faces: [["100 549", 113.5, 125], ["550 799", 110, 130.5], ["800 900", 117, 140]] },
    ],
  },
  "Cormorant Garamond": {
    nom: "Cormorant Repli",
    monte: 0.924,
    descend: 0.287,
    jeux: [
      { ...NOTO, faces: [["100 900", 80, 85]] },
      { ...TIMES, faces: [["100 900", 96, 96]] },
    ],
  },
  // Même chasse que Plex sur Android, macOS et Linux (Droid Sans Mono, Menlo, DejaVu) : seule Consolas, plus étroite, est à corriger.
  "IBM Plex Mono": { nom: "Plex Repli", monte: 1.025, descend: 0.275, jeux: [{ normal: ["Consolas"], gras: ["Consolas"], faces: [["100 900", 109.1, 109.1]] }] },
};

const pourcent = (x: number): string => `${+(x * 100).toFixed(1)}%`;

/** Les règles @font-face du repli d'une famille. */
export function facesRepli(famille: string): string {
  const r = REPLIS[famille];
  if (!r) return "";
  return r.jeux
    .flatMap((jeu) =>
      jeu.faces.flatMap(([graisses, lettres, chiffres, largeurs]) => {
        const src = (parseInt(graisses, 10) < 550 ? jeu.normal : jeu.gras).map((n) => `local("${n}")`).join(", ");
        const face = (taille: number, plage: string) =>
          `@font-face { font-family: "${r.nom}"; font-weight: ${graisses};${largeurs ? ` font-stretch: ${largeurs};` : ""} src: ${src}; size-adjust: ${taille}%; ascent-override: ${pourcent((r.monte / taille) * 100)}; descent-override: ${pourcent((r.descend / taille) * 100)}; line-gap-override: 0%;${plage} }`;
        // La dernière règle l'emporte pour les signes de sa plage.
        return lettres === chiffres ? [face(lettres, "")] : [face(lettres, ""), face(chiffres, " unicode-range: U+20, U+30-39, U+A0;")];
      }),
    )
    .join("\n");
}

const NOMS = new RegExp(`(["'])(${Object.keys(REPLIS).join("|")})\\1(?!\\s*,\\s*["'](?:${Object.values(REPLIS).map((r) => r.nom).join("|")}))`, "g");

/** Une pile de polices, chaque famille suivie de son repli : `"Archivo Variable", Arial` → `"Archivo Variable", "Archivo Repli", Arial`. */
export const pileAvecRepli = (pile: string): string => pile.replace(NOMS, (nom, _g, famille: string) => `${nom}, "${REPLIS[famille]!.nom}"`);
