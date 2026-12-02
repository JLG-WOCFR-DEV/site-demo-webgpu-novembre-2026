# Effets de Carnet (P5 et P11)

Source unique : `crates/presse-rs/shaders/carnet-fx.wgsl` (version 3), incluse telle quelle par les deux moteurs
(TypeScript : `src/gpu/wgsl.ts`, import `?raw` ; Rust : `include_str!`, validée par naga dans
`cargo test -p presse-rs`). Changer une formule = incrémenter `CFX_VERSION`.

## Les trois effets P0

| Effet | Quand | Ce que l'on voit | Durée |
| --- | --- | --- | --- |
| **Crayon** | suggestions (reportée, prévue ce mois, il y a un an) | graphite qui n'accroche que la dent du papier, trait un peu plus fin ; gris sur papier clair, argenté sur papier sombre | permanent |
| **Crayon → encre** | « Garder » une suggestion | la plume repasse la ligne de gauche à droite (fondu sur quatre lettres), l'encre arrive mouillée | 0,7 s de tracé, puis séchage |
| **Encre fraîche** | ligne écrite ou migrée à l'instant | encre plus sombre, un peu bleutée, étalée le long des fibres, reflet sur le bord tourné vers la lumière ; elle sèche jusqu'à la lettre normale | 2,6 s |
| **Papier éclairé** | toujours (bouton « Lumière de l'heure ») | relief de la fibre sous une lumière rasante, pente douce à travers la page, teinte de l'heure ; la nuit, flaque d'une lampe de bureau | relu toutes les 5 min |

Lumière de l'heure (`src/carnet/light.ts`, fonction pure de la date, de l'heure et du ciel) : le matin à gauche, basse et chaude ;
midi d'en haut, neutre ; le soir à droite, dorée ; la nuit, lampe chaude en haut à gauche. Lever et
coucher suivent la saison (vers 47° N, sans géolocalisation), crépuscule de trois quarts d'heure.
Le ciel du jour règle la teinte et le relief à partir de la météo déjà consignée. La phase de lune
près de la date est calculée localement pour le jour civil UTC. Le même bouton masque la lune et coupe l'éclairage.
`?heure=21.5` impose une heure (captures, recette), `?lumiere=non` l'éteint pour la page.

## Contrat des matières de texte et de la lumière (roadmap § 3.6)

- **Unités** : matières en pixels CSS relatifs à l'élément (la texture tient à la lettre au défilement) ;
  lumière en pixels CSS d'écran (convertis depuis les pixels physiques avec le dpr).
- **Couleurs** : sRGB encodé, non prémultiplié, comme le reste de Presse.
- **Ressources** : aucune. Les matières lisent le champ de distance de la lettre (déjà lu) ; la lumière
  lit la scène composée.
- **État** : aucun. Chaque effet est une fonction de la position, du temps écoulé depuis l'événement
  (calculé par l'hôte avec `Date.now()` : `matOf` dans `src/gpu/text.ts`) et d'une graine stable par
  élément. Conséquences :
  - **pas de cache** de textures de travail, rien à aplatir, rien à évincer ;
  - **reconstruction gratuite** après perte de l'appareil ou rechargement : l'instant de l'événement
    est dans le DOM (`data-gl-ink`, `data-gl-wet`), l'état se recalcule ;
  - **indépendant du nombre d'images** affichées (un téléphone à 30 i/s voit le même séchage qu'un écran
    à 120 i/s) ;
  - **mouvement réduit** : état final immédiat (encre sèche, plume passée), sans calcul intermédiaire.
- **État final** : l'encre sèche est la lettre normale, à l'identique (lisibilité, parité TS / Rust,
  contraste inchangé).
- **Moteur à la demande** : tant qu'une matière bouge (`matBusy`), le moteur se réveille par tranches
  de 120 ms ; ensuite il dort. La lumière réveille le moteur seulement si ses paramètres changent.
  Elle est recalculée toutes les cinq minutes sur l'onglet actif, à son retour au premier plan et
  quand la météo ou le réglage sont mis à jour.
- **Coût** : matières, deux bruits de valeur et un gradient d'écran par fragment de lettre ; lumière,
  sept bruits de valeur par pixel, une fois par image peinte. À mesurer sur le téléphone (banc).

## Attributs (pour d'autres pages sur Presse)

```html
<span data-gl-text data-gl-mat="crayon">au crayon</span>
<span data-gl-text data-gl-mat="crayon" data-gl-ink="1794150000000">repassé à l'encre à cet instant</span>
<span data-gl-text data-gl-wet="1794150000000">encre fraîche à cet instant</span>
```

Les attributs sont lus à la mise en page : posés à la création de l'élément (comme Carnet), ou suivis
d'un `relayout()`.

Captures : `p5-matieres.png` (les états, TS et Rust côte à côte), `p5-lumiere.png` (8 h 30, 13 h, 22 h en novembre).

## Papier, décors et mouvement (P11)

Le document de page conserve les points, pressions, couleurs, ancres et identifiants des autocollants.
Le moteur Rust applique les paramètres de la brosse avec le port de perfect-freehand, puis triangule
son contour avec Lyon. L’atlas SDF reprend les dessins du catalogue dans leurs quatre palettes.
Les boutons de manipulation restent dans le DOM. Lors d’une sélection, d’un dessin ou d’un gommage,
le SVG garde le retour immédiat du geste. Sur une page contenant des photos, les autocollants conservent
leur ordre avec les photos dans la pile DOM.

Chaque page visible dispose d’une texture d’encre et de deux textures d’absorption au quart de ses
dimensions. Douze itérations propagent l’encre aux texels voisins. En mouvement réduit, le moteur
dessine directement l’état sec. Le cache conserve jusqu’à six pages, chacune limitée à un mégapixel.
Après une perte d’appareil, le moteur reconstruit ces ressources à partir du carnet et de l’atlas.

Un balayage horizontal depuis les 32 pixels du bord du carnet entraîne le pli et son ombre. Au relâchement,
le ressort termine le geste ou ramène la feuille. Le seuil de changement est de 22 % de la largeur
de référence du geste. Sur écran tactile, le pli Rust attend une mesure de la semaine à environ
60 images par seconde. La préférence de mouvement réduit conserve la navigation immédiate.
Le passage de saison réutilise la date conservée par Carnet et ses règles d’interruption au premier geste.

Le bouton **Mesurer le papier WebGPU** du banc utilise 1 000 traits et un autocollant. En mouvement réduit, le banc mesure la scène fixe. Les scènes animées
ajoutent le pli ou les particules à cette même charge. Chaque scène prélève 72 mesures
après échauffement. Sur un appareil compatible, chaque passe exécutée reçoit deux horodatages GPU.
Le détail affiche le maillage d’encre, l’absorption, l’encre et les autocollants, le texte et la composition.
Les itérations et les pages visibles sont additionnées par passe pour chaque image. La colonne GPU donne le
p95 des totaux par image. Chaque ligne de détail donne son propre p95. Le banc général échantillonne des
images pendant la migration et l’encre fraîche, puis affiche la moyenne GPU par passe.

Le rapport JSON `carnet-papier/2` inclut `gpuSamples`, `gpuP95Ms` et `gpuPassP95Ms`. Le banc mesure
séparément le délai depuis le lancement de l’image jusqu’à la fin de la lecture côté navigateur, puis la cadence
d’affichage sans lecture par image. Quand les horodatages sont indisponibles, les valeurs GPU sont
absentes de l’affichage et valent `null` dans le relevé papier. Le délai de file reste disponible.
Le bouton de copie exporte le contexte de la mesure et les résultats. [Horodatages WebGPU](https://gpuweb.github.io/types/interfaces/GPURenderPassTimestampWrites.html)

La mire du texte et du papier compare les moteurs TypeScript et Rust avec SwiftShader aux densités 1 et 2.
Sur Metal, une comparaison complémentaire de la semaine a donné jusqu’à un niveau de couleur d’écart
sur 255. Le parcours du banc compare séparément les silhouettes des décors WebGPU et SVG.

## Effets restant à explorer

Aquarelle sur les autocollants et lumière liée à l’inclinaison du téléphone.
