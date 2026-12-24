# liquid-glass-web (repris)

Le cœur de calcul de [liquid-glass-web](https://liquidglass.pavlonekrasov.com/) — dépôt
[pavlonekrasov/liquid-glass-web](https://github.com/pavlonekrasov/liquid-glass-web), paquet
`@pavlonekrasov/liquid-glass-web`, licence MIT (`LICENSE`, © 2026 Pavlo Nekrasov). Version, commit repris et empreintes
de l'original : `EMPREINTES.json`.

Utilisé par Presse **en option** : `data-verre-moteur="optique"` sur un élément `data-verre` (ou sur son groupe). Le
module `src/presse/verre.ts` ne charge ce dossier (un morceau à part, à la demande) que si une page le demande ; avant,
le verre CSS de Presse reste.

| Fichier | Origine | Modifié ? |
|---|---|---|
| `core/*.ts` (12 fichiers) | `packages/liquid-glass-web/src/core/` : l'optique (Snell, Fresnel, profil du bord, tuiles de déplacement, masques d'éclairage et de teinte), la fusion par minimum lissé, la lisibilité adaptative, les ressorts, les préréglages — du calcul pur, sans React ni DOM | une ligne `// @ts-nocheck` ajoutée en tête, rien d'autre |
| `engines/unionWebgl.ts`, `engines/webgl.ts` | `packages/liquid-glass-web/src/engines/` : le rendu WebGL2 de la surface fusionnée | idem |
| `engines/touchGlow.ts` | idem : la lueur sous le doigt | idem (repris pour suivre l'amont ; l'adaptateur fait la lueur en CSS) |
| `surface.ts`, `surface.css` | — | écrits pour Presse : `monterSurface`, `monterFusion`, `monterEncre` ; la feuille d'après leur `styles.css` ; le programme de la fusion se compile et les couleurs du fond se lisent hors du fil principal |

Mettre à jour : cloner le dépôt, puis `python3 tools/vendor-liquid-glass-web.py <clone>` (échoue si `core/` a changé de
forme ou si un fichier repris se met à dépendre de React ou de Motion), puis `npm test`
(`src/vendor/liquid-glass-web/vendor.test.ts` vérifie les empreintes, l'en-tête et la licence). Les fins de ligne sont
ramenées à LF avant l'empreinte (un clone Windows peut être en CRLF). Ne pas formater ces fichiers.

Non repris : les composants React (`GlassStage`, `GlassSurface`, `GlassContainer`, `GlassTabBar`, `GlassOrb`,
`GlassSwitch`, `GlassSlider`, `GlassButton`, `GlassScrollEdge`) et le crochet `useLiquidGlass`, qui reposent sur React et
Motion — `surface.ts` en tient lieu ; le palier « html-in-canvas » (`HicStage.tsx`, `hicBridge.ts`), qui exige de mettre
la page dans un canvas `layoutsubtree` ; `backdropSampler.ts` (l'adaptateur lit aussi les images et les vidéos).
