# Presse — feuille de route du framework (moteur, mouvement, plateforme)

**Feuille de route active** · [Bilan des lots 11 à 22 et programme 23 à 28](ROADMAP-WEB.md). Priorités immédiates, export Maison autonome et types du SDK.

Rédigée le 2026-12-01, après le travail sur le repos du moteur (cadence film, sommeil) et sur Folio. Elle complète
`docs/ROADMAP-STUDIO.md` (qui traite du Studio) : ici, le moteur de page, les primitives de mouvement et ce que le
navigateur sait désormais faire seul. Les idées viennent d'autres frameworks (PixiJS v8, Three.js, GSAP, Motion,
TypeGPU, Astro, Rive) ; chaque lot dit ce qu'on leur prend et ce qu'on ne prend pas.

Les numéros de ligne cités sont ceux du 2026-12-01 : chercher par nom (étiquette de l'étape, nom de fonction), pas
par numéro.

## Règles communes à tous les lots

- `AGENTS.md` s'applique : français partout, jamais le mot interdit de la règle 3 (dire « étapes » ou « effets »),
  `src/vendor/` et `public/legacy/` intouchés.
- Après chaque lot : `npx tsc --noEmit -p .`, `npm test`, `npm run valider` (0 erreur, pas d'avertissement de plus
  que 453), `npm run build`. Effet modifié : `npm run mesurer:effets` puis `npm run skill:tableau`.
- Sous Windows, `npm test` de `origin/main` ne lance aucun test (guillemets simples) : la copie de travail a le
  correctif dans `package.json`. En cas de doute :
  `node --experimental-strip-types --test "src/**/*.test.ts" "tools/presse/*.test.ts" "tools/gpu-verifier/*.test.ts"`.
- Mesures dans un vrai navigateur : Chrome installé (`channel: "chrome"` de Playwright), jamais le Chromium fourni
  (pas de `dxil.dll`, donc pas de WebGPU). Outil : `npm run build && node tools/mesurer-repos.mjs --canal chrome`.
- Un lot = un changement vérifiable seul. Pas de refonte au passage. Un critère non tenu se dit, avec la mesure.
- Mouvement réduit : réduit sans tout couper. Clavier : jamais d'animation.

## Vue d'ensemble

| Lot | Quoi | D'après | Risque | État |
|---|---|---|---|---|
| 1a | Scène gardée : au calme, ne rejouer que l'effet final | PixiJS v8 (calques mis en cache), Three.js | moyen | fait (critères vérifiés le 2026-12-01) |
| 1b | Image légère : au calme, ne plus relire le DOM à chaque image | idem | élevé | fait (2026-12-01) |
| 2 | Tailles des tampons GPU vérifiées contre le WGSL | TypeGPU, TSL | faible | fait (2026-12-01) |
| 3 | `flip.ts` : la vague et la reprise de Folio en primitive testée | GSAP Flip, Motion « layout » | faible | fait (2026-12-01) |
| 4 | Plateforme : préchargement, transitions entre pages, défilement CSS | Astro, Motion | moyen | 4a : essai mesuré, désactivé par défaut (2026-12-01) ; 4b : essai sur un trajet, posé sur l’orbite (2026-12-01) ; 4c : `data-scroll` en `view()`, repli vérifié (2026-12-01) |
| 5 | Texte : découpage, mesure, vectoriel | GSAP SplitText, Pretext, Slug | — | étude faite (2026-12-01) : 5a garder `cinetique`, ses deux défauts de focus corrigés ; 5b Pretext abandonné ; 5c Slug non retenu, MSDF gardé |
| 6 | Interruptions de Folio | Rive | faible | défaut de filtrage corrigé, état actuel conservé |
| 7 | Démarrage : mesurer (7a), puis réduire (7b) | — | faible | 7a : mesuré (2026-12-01) ; 7b : fait (2026-12-01), image GPU −49 à −55 % à froid |
| 8 | Repli HTML : sans WebGPU, échec au démarrage, perte du GPU, reprise | — | faible | fait (2026-12-01) : essai navigateur `npm run essai:repli`, cinq défauts corrigés (dont la reprise, qui ne rendait jamais) |

Ordre : 1a → 2 → 3 → 1b → 4. Les lots 5 et 6 ne se lancent que sur demande.

---

## Lot 1a — Scène gardée

**Constat.** Au calme, le moteur rend 24 images par seconde (`src/gpu/cadence.ts`). Chaque image rejoue tout :
calcul, scène (`beginRenderPass` étiqueté « scene »), les étapes du bloom (`runStep`), puis l'effet final
(« composite »). Or, la plupart du temps, seul le grain change (`floor(u.res.w * 24.0)` dans `COMPOSITE`). Les
textures `scene` et du bloom persistent d'une image à l'autre : on peut les relire sans les redessiner.

**Ce qu'on prend.** L'idée des « render groups » de PixiJS v8 : un calque qui n'a pas changé n'est pas redessiné.
**Ce qu'on ne prend pas** : un graphe de scène, ni des `GPURenderBundle` (la scène de Presse tient en quelques
dizaines d'appels).

**À faire** (`src/gpu/engine.ts`, `src/gpu/cadence.ts`).

1. Recenser tout ce qui fait dépendre la **scène** de l'heure. Les quatre lectures de `frame.viewport.w` dans
   `src/gpu/wgsl.ts` : `PLANE` (`fx_uv`, effets de survol et de révélation des photos), `GLYPH` (vague, révélation
   des lettres), `FIRE`, `PROC`. Pour chacune, écrire la condition côté moteur qui dit « cette lecture joue dans
   l'image en cours » (par exemple `procs > 0`, `fires > 0`, `settings.glyph.wave > 0` et des lettres à l'écran,
   une révélation de lettres en cours, un plan dont l'effet est actif). Les regrouper dans un booléen `sceneAnimee`
   calculé pendant la collecte des données de l'image. En cas de doute sur une lecture : la compter comme animée.
2. Relever l'empreinte **de la scène** : la valeur de `empreinte` juste avant l'encodage de l'étape « scene »
   (toutes les écritures de tampons de la scène sont faites à ce point ; celles de `procBuf` et `fireBuf`, faites
   plus tard, impliquent `sceneAnimee`). La comparer à celle de l'image précédente.
3. La scène est **gardée** si, à la fois : l'image précédente a rendu la scène à la même taille (`w`, `h`, `dpr`),
   l'empreinte de scène est identique, `!sceneAnimee`, `!simule`, `!traceOn`, `!televerse`, pas de mise en page
   (`needLayout`), pas de capture (`recorder`, `snapshot.busy`), sommaire fermé (`!menuOpen`), et le moteur est au
   calme (`cad.calme`). Sinon elle est rendue comme aujourd'hui.
4. Scène gardée : ne pas ouvrir l'étape de calcul, ni « scene », ni les étapes du bloom. L'effet final, les boîtes,
   `slideTr.draw` et `slideTr.capture` restent. Les groupes de mesure 0 à 4 (`ts`) sont comptés comme sautés dans la
   moyenne (`skipped`, à la lecture de `reader`).
5. Compteur : `__presse.moteur().cadence.gardees` (images dont la scène a été gardée), affiché par
   `tools/mesurer-repos.mjs` (colonne « gardées/s »).
6. Tests (`src/gpu/cadence.test.ts` ou un module pur à côté) : la décision « gardée » sortie du moteur en fonction
   pure, testée sous Node — chaque condition du point 3 fait repasser à « rendre ».

**Critères.**

- `presse.html`, `conference.html`, `diapo-demos.html`, `index.html` au repos : la colonne « gardées/s » est donnée
  pour chaque page ; pour chaque page où elle vaut 0, la raison est nommée (quelle lecture de l'heure joue).
- Image identique : deux captures d'une même tranche du film, scène gardée et scène rendue (un drapeau de débogage
  `?presse-scene=rendue` force le rendu), sont identiques au pixel sur `presse.html` sans effets (`aucun`) et avec
  le grain seul.
- Temps GPU par image (« gpu ms/im ») avant et après, sur les mêmes pages. Pas de promesse chiffrée : la mesure.
- Un défilement, un survol de photo, un redimensionnement : la scène est rendue à la première image (compteur
  `gardees` figé pendant le geste), et rien ne reste figé à l'écran.
- Mouvement réduit : inchangé (le moteur dort).

**Risques.** Une lecture de l'heure oubliée fige une animation au calme : d'où le recensement et le drapeau de
débogage. `getCurrentTexture()` reste appelé à chaque image rendue.

### Vérification locale du lot 1a

Mesure dans Chrome 158 sur GPU NVIDIA Lovelace, à 1 440 × 900 et DPR 1. Chaque mode a tourné cinq secondes au repos sur le même build. Le témoin utilise `?presse-scene=rendue`. Un seul relevé par mode donne un ordre de grandeur.

| Page | Scènes réutilisées/s | GPU avec rendu forcé (ms/image) | GPU en mode normal (ms/image) |
|---|---:|---:|---:|
| Presse | 23,9 | 0,10 | 0,07 |
| Conférence | 24,0 | 0,56 | 0,14 |
| Diapo démos | 24,1 | 0,38 | 0,11 |
| Index | 0,0 | 0,40 | 0,48 |

L’index contient le spécimen typographique animé. Le réglage de vague actif suffit à demander le rendu de la scène, même quand les données envoyées par le CPU restent stables. En mouvement réduit sur Presse, le moteur indique le sommeil dans les deux modes, avec une image visuellement fixe.

Sur Presse, à heure simulée identique, la comparaison des captures donne zéro pixel différent sans effets et avec le grain seul (428 scènes réutilisées dans chaque essai). Pendant le défilement et le survol animé en onde, le compteur de réutilisation reste fixe.

**Première image après une entrée** (2026-12-01, sonde exacte à l'image : une boucle `requestAnimationFrame` de la page relève les compteurs du moteur à chaque image de l'écran, l'heure de l'entrée est notée dans la page ; la sonde passe avant le moteur dans chaque image, l'écart de compteurs est donc attribué à l'image moteur qui suit le relevé). Sur `presse.html` sans effets, `presse.html` grain seul, `conference.html` et `diapo-demos.html`, pour un déplacement du pointeur, un cran de molette, un redimensionnement et une mutation du DOM par minuterie sans aucune entrée : la première image rendue après l'entrée redessine la scène dans les 16 cas, ainsi que les trois suivantes. La raison est dans le code : toute entrée passe par `reveiller()`, qui fait tomber le calme (test `cadence.test.ts`) ; une mutation sans entrée change l'empreinte des données de la scène.

Critère clos. Restent hors du lot 1a : l'index, où la vague du spécimen garde la scène animée (c'est voulu), et le coût du script par image (lot 1b).

## Lot 1b — Image légère

**Constat.** Même scène gardée, chaque image du film relit le DOM (`getBoundingClientRect`, `querySelectorAll`) et
réécrit les tampons : environ 0,6 ms de script par image, soit le plus gros du coût restant au repos (mesure du
2026-11-30 : 16 à 30 ms/s de script sur `index.html`).

**À faire**, seulement si 1a est en place et mesuré.

1. Quand la scène a été gardée à l'image précédente et qu'aucun réveil n'est survenu, l'image du film suivante est
   **légère** : mettre à jour la seule heure de l'effet final (`postData[3]`), écrire `postBuf`, rejouer l'effet
   final. Pas de collecte, pas de lecture du DOM.
2. Ce que l'image légère ne voit plus doit la réveiller : brancher `veille` (le `MutationObserver` du sommeil)
   pendant ce régime aussi, et écouter `transitionrun`, `animationstart` et `scrollend` sur `document` (ils
   remontent) en plus de `EVENTS_REVEIL`.
3. Filet : une image complète toutes les `CONTROLE_FILM_MS` (250 ms). Si son empreinte de scène diffère, retour à
   chaque image comme aujourd'hui.
4. Compteur `cadence.legeres`, colonne « légères/s » dans `tools/mesurer-repos.mjs`.

**Critères.**

- Fil principal au repos (« fil ms/s ») avant et après sur les quatre pages ; « cpu ms/im » donné séparément pour
  les images légères et complètes.
- Un test dans Chrome : au calme, changer un style par minuterie (une classe posée après 2 s) et lancer une
  transition CSS sur un élément `data-gl-text` — dans les deux cas, l'écran suit en moins de 300 ms.
- Les compteurs du repos restent cohérents : `images` compte les deux sortes d'images.

**Risques.** Un mouvement du DOM sans mutation, sans événement et sans animation CSS (une position changée par une
police qui finit de charger, par exemple) n'est vu qu'au filet : 250 ms de retard au pire. C'est le prix ; s'il se
voit, on garde 1a seul.

**Fait (2026-12-01).**

- `imageLegere` (`src/gpu/cadence.ts`, pure et testée) : après une image complète qui a gardé sa scène, les images
  du film sont légères tant que rien ne bouge, cinq au plus (`LEGERES_MAX`) : la sixième tranche, 250 ms après, est
  complète. Le contrôle compte en images, pas seulement en temps : un rappel en retard ne le repousse pas d'une
  tranche.
- `engine.ts` : l'image légère écrit l'heure dans `Frame` et `Post`, rejoue l'effet final (et les boîtes de
  débogage), et rien d'autre. `reveiller` coupe le régime ; la vigie (un `MutationObserver` branché pendant le régime)
  et `transitionrun`, `animationstart`, `scrollend` sur `document` rendent l'image suivante complète, sans quitter le
  calme. Compteur `cadence.legeres` ; `cpuLegere` et `cpuComplete` dans `__presse.moteur()` ;
  `?presse-image=complete` coupe les seules images légères (comparaison).
- `tools/mesurer-repos.mjs` : colonnes « légères/s », « cpu lég. », « cpu compl. », option `--images-completes`.
- `tools/visual/image-legere.mjs` : sur `presse.html`, en régime léger, un changement fait juste après une image
  complète. Trois essais :

  | Changement | Ce qui le voit | Délai jusqu'à l'image qui le montre |
  |---|---|---|
  | A. classe posée par minuterie | la vigie | 30 à 42 ms |
  | B. transition CSS lancée par le CSSOM | `transitionrun` | 34 à 43 ms |
  | C. règle CSS insérée, sans transition | le contrôle | 242 ms |

  Le script exige A et B sous 120 ms, C entre 150 et 300 ms. Contre-épreuve : vigie et événements neutralisés, A
  passe à 249 ms et le script échoue.

**Mesure** (Chrome 158, NVIDIA Lovelace, 1 440 × 900, DPR 1, cinq secondes au repos par page, même build ; le témoin
est `--images-completes`) :

| Page | Légères/s | Fil ms/s (complètes → légères) | CPU ms/image légère | CPU ms/image complète |
|---|---:|---|---:|---:|
| Presse | 20,0 | 31,1 → 20,0 | 0,12 | 0,64 |
| Presse grain seul | 19,9 | 34,7 → 19,1 | 0,08 | 0,66 |
| Conférence | 20,0 | 27,3 → 16,4 | 0,10 | 0,51 |
| Diapo démos | 19,9 | 28,1 → 16,8 | 0,12 | 0,53 |
| Index | 0,0 | 37,2 → 32,7 | — | 0,75 |

`images/s` reste à 24 : il compte les deux sortes d'images. L'index n'a pas d'image légère (sa scène est animée, pas
de scène gardée) ; son écart vient d'un relevé unique. Sans effets et bloom seul, l'image reste « fixe » au repos avec
les images légères : l'effet final rejoué sur les mêmes textures donne la même image.

---

## Lot 2 — Tailles des tampons GPU vérifiées contre le WGSL

**Constat.** Le moteur écrit ses uniformes par position (`postData.set([...], 12)`, `frameData[3]` masqué dans
l'empreinte parce que « l'indice 3 est l'heure »). Les tailles des tampons sont des littéraux (`size: 80`, `size:
64`…). Un champ ajouté à une structure WGSL sans toucher au moteur ne lève aucune erreur : `gpu:verifier` compile le
WGSL, il ne compare pas les tailles.

**Ce qu'on prend.** De TypeGPU, l'idée qu'une structure et son tampon ont une seule définition. **Ce qu'on ne
prend pas** : TypeGPU lui-même ni TSL — le WGSL reste écrit à la main, lu par `gpu:verifier`.

**À faire.**

1. `src/gpu/disposition.ts` (sans DOM ni GPU) : lire les `struct` d'une source WGSL et calculer taille et
   alignement selon les règles du langage (`f32`, `u32`, `i32`, `vec2f`, `vec3f`, `vec4f`, `mat3x3f`, `mat4x4f`,
   tableaux de taille fixe, structures imbriquées), et le décalage de chaque champ. Les tailles interpolées
   (`${MAX_STAGES}`) sont déjà résolues dans les chaînes exportées.
2. `src/gpu/disposition.test.ts` : les règles (cas d'école : `vec3f` suivi d'un `f32`, tableau de `vec3f`), puis
   l'accord avec le moteur — pour chaque tampon uniforme à taille fixe du moteur (`frameBuf` ↔ `Frame`, `inkBuf` ↔
   `InkU`, le tampon de l'effet final ↔ `Post`, `layersBuf`, et ceux qu'on trouvera), taille du tampon = taille de
   la structure, longueur du `Float32Array` = taille / 4.
3. Pour que le test voie les tailles : les sortir du moteur dans une table exportée (`TAILLES` dans
   `src/gpu/engine.ts` ou un module voisin), utilisée par `createBuffer` et par les `Float32Array`. Aucun autre
   changement dans le moteur.
4. Les deux indices masqués dans l'empreinte (`frameData[3]`, `postData[3]`) sont vérifiés par le test : décalage
   du champ qui porte l'heure / 4 + 3.

**Critères.** Le test échoue si on ajoute un `vec4f` à `Frame` dans une copie de la source ; il réussit sur le
dépôt. Aucun changement de rendu (`npm run gpu:verifier` si le pilote logiciel est là ; sinon le dire).

**Fait (2026-12-01).**

- `src/gpu/disposition.ts` lit les structures WGSL (scalaires, vecteurs, matrices, tableaux fixes et dynamiques,
  `atomic`, structures imbriquées, `@align`, `@size`) et calcule taille, alignement et décalage de chaque champ.
- `src/gpu/tampons.ts` porte la table `TAILLES` (17 structures : `Frame`, `Plane`, `Sheet`, `Box`, `Glyph`, `Elem`,
  `Body`, `SimU`, `Drop`, `InkU`, `FluidU`, `LayersU`, `TraceU`, `Fire`, `Proc`, `BloomU`, `Post`), `HEURE` (les
  indices masqués dans l'empreinte), `PLANE_STRIDE` et les décalages de `Post` écrits par position (`PRINT_AT` …
  `PFX_AT`), sortis du moteur tels quels. `engine.ts` et `text.ts` les importent : mêmes valeurs qu'avant.
- `src/gpu/disposition.test.ts` (9 tests) : les règles du langage, puis l'accord avec les 16 sources exportées par
  `wgsl.ts` (une structure déclarée dans deux sources doit y avoir la même disposition). Un `vec4f` ajouté à `Frame`
  fait échouer la taille et l'indice de l'heure ; un champ inséré avant `Post.a11y` fait échouer la taille de `Post` et
  chaque décalage qui suit.
- Rendu : `npm run gpu:verifier` (Dawn, D3D12) compile les 54 modules, 0 erreur ; `tools/mesurer-repos.mjs --canal
  chrome` donne les mêmes cadences qu'au lot 1a (120 scènes gardées en 5 s sur Conférence et Diapo démos).
- Hors du lot : les tampons des composants (`galerie`, `grille`, `objet`, `orbite`, `lave`, `matieres/*`…) gardent
  leurs littéraux ; la même vérification s'y étend en ajoutant leurs structures à une table.

---

## Lot 3 — `flip.ts` : déplacer des éléments sans qu'ils se croisent

**Constat.** Recherche du 2026-12-01 : seuls `folio.ts` (cartes, vignettes, cadrage de la photo) et `flight.ts`
écrivent à la main « relever, poser, jouer ». Ce n'est donc pas une dette répandue ; le gain est de mettre sous
test ce qui a cassé deux fois dans Folio : l'ordre de la vague (une vignette passait sur sa voisine) et la reprise
d'un mouvement interrompu.

**Ce qu'on prend.** De GSAP Flip et de Motion : relever l'état peint, poser l'état final, animer l'écart, reprendre
depuis ce qui est à l'écran. **Ce qu'on ne prend pas** : l'animation de taille, le changement de parent.

**À faire.**

1. `src/presse/flip.ts`, en deux parties : une partie pure (`planVague` : étant donné les positions de départ et
   d'arrivée d'une file d'éléments sur un axe, le sens, l'écart de cascade et le plafond, rendre le retard de
   chacun — la tête de file d'abord) et une partie DOM mince (`relever`, `jouerEcart`).
2. `src/presse/flip.test.ts` : la propriété « aucun élément ne passe sur son voisin » vérifiée par simulation
   (courbe `cubic-bezier(0.23,1,0.32,1)` échantillonnée) pour des files montantes, descendantes, avec des éléments
   immobiles au milieu et des éléments hors champ ; la reprise (départ = position peinte).
3. Folio utilise `flip.ts` pour `vaguer` et `deplacerCartes`. `flight.ts` n'est pas touché.

**Critères.** `tools/visual/folio-interactions.mjs` réussit sans modification de ses assertions. Le poids de Folio
(`couts.json`) ne grossit pas de plus de 0,3 Ko.

**Fait (2026-12-01).**

- `src/presse/flip.ts` : `planVague` (pure), `relever` et `jouerEcart` (DOM). Folio s'en sert pour `vaguer` et
  `deplacerCartes` ; `flight.ts` n'est pas touché.
- `src/presse/flip.test.ts` (5 tests) simule la vague sur la courbe `cubic-bezier(0.23,1,0.32,1)` échantillonnée toutes
  les 2 ms : files de 3 à 40 éléments, montantes et descendantes, de 40 à 2 400 px, hors champ compris ; éléments
  immobiles au milieu ; reprise depuis les positions peintes d'une vague coupée entre 20 et 300 ms.
- **Défaut trouvé et corrigé.** La règle d'avant posait d'un coup toute vignette restée à plus d'une colonne de marge.
  Derrière une voisine encore en route, une vignette ainsi posée passait devant elle hors champ ; une vague reprise
  aussitôt (un pas de 2 vignettes puis un saut de 10, à 20 ms) les faisait se recouvrir de 57 px au bas de la
  colonne. Désormais, seuls les éléments de tête loin de la zone sont posés d'un coup ; dès qu'un élément glisse, ceux
  qui le suivent glissent aussi. La contre-épreuve (l'ancienne règle) fait échouer le test de reprise.
- Critères : `folio-interactions.mjs` réussit sans changement d'assertion ; Folio passe de 7,6 à 7,8 Ko (+0,2 Ko).

---

## Lot 4 — Ce que le navigateur fait seul (étude, puis un essai par point)

Chaque point commence par une note d’étude qui précise la compatibilité des navigateurs et l’impact sur la
navigation actuelle. Le lot 4a est en essai, avec activation au build ; le lot 4b, sur un trajet, par attribut ; le lot 4c, sous
`@supports`, sur le seul suivi lié à la position (`data-scroll`).

- **4a — Règles de spéculation.** Précharger (`prefetch`, pas `prerender` : une page prérendue lancerait son moteur
  WebGPU cachée) les pages liées, au survol. Le build ajoute la règle sur option. L’essai mesure le délai entre
  le clic et le premier affichage de la page suivante dans Chrome.
- **4b — Transitions entre pages.** `flight.ts` fait voler une photo d'une page à l'autre à la main
  (`sessionStorage`, script en ligne, `pageswap`). Étudier si `@view-transition { navigation: auto }` avec
  `view-transition-name` peut porter ce vol là où il existe, `flight.ts` restant le repli. Risque : deux systèmes
  qui se marchent dessus ; l'essai se fait derrière un attribut (`data-flight-natif`).
- **4c — Révélations au défilement en CSS.** Recenser les révélations du DOM pilotées par JavaScript (module
  `douceur`, `data-douceur-revele`) ; celles qui ne font que suivre le défilement peuvent passer à
  `animation-timeline: view()` sous `@supports`, hors du fil principal.

### 4a — Note d'étude et essai (2026-12-01)

**Support, d'après les sources officielles lues le 2026-12-01.** `<script type="speculationrules">` : Chrome et Edge
depuis 109 (règles « document » sans `source` depuis 121-122), Opera ; Safari 27.3 et suivants ; Firefox partiel à
partir de 164. La navigation standard reste disponible avec les navigateurs qui ignorent la règle.
[Référence de compatibilité MDN](https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Elements/script/type/speculationrules#compatibilité_des_navigateurs).

**Empressement des règles « document »**, d’après Chrome for Developers (mise à jour du 2026-11-13).
`moderate` = survol de 200 ms ou appui sur ordinateur ; sur mobile, depuis août 2025, une heuristique de la zone
visible (500 ms après l'arrêt du défilement, sans survol) ; `conservative` = appui seulement ; `eager` = survol de
10 ms depuis Chrome 143. Préchargements gardés : 2 sur ordinateur (le plus ancien sort), 6 sur mobile depuis
Chrome 150 ; gardés 5 min. Pas de préchargement en économie de données, en économie d'énergie sur batterie faible,
mémoire basse, réglage « Précharger les pages » coupé (aussi par certaines extensions), onglet en arrière-plan.
Une page préchargée n'exécute rien ; `prerender` l'exécuterait (moteur WebGPU, intro, notes de session) : exclu.
Chrome recommande ces règles pour les navigations. [Documentation Chrome](https://developer.chrome.com/docs/web-platform/prerender-pages).

**Ce qui existe déjà.** Le balayage ASCII (`src/presse/sweep.ts`, actif avec WebGPU et mouvement permis) intercepte
le clic, pose un `<link rel=prefetch>` vers la page suivante et joue 520 ms avant de naviguer : il précharge déjà,
au clic. Sans WebGPU ou en mouvement réduit, pas de balayage : la navigation part tout de suite, rien n'est préchargé.

**L'essai.** `presse/build/prechargement.ts`, branché dans `vite.config.ts`, désactivé par défaut (HTML construit
identique, vérifié sur les 43 pages) ; `PRESSE_PRECHARGER=survol npm run build` (ou `appui`) pose une règle
« document » `prefetch` : liens vers `/*.html` ou `/*/` de la même origine, sauf `a[download]`, `target` autre que
`_self`, `rel~="nofollow"`. Retirer : supprimer le fichier et sa ligne dans `vite.config.ts`. Test :
`src/nav/prechargement.test.ts`. Mesure : `npm run build && node tools/mesurer-prechargement.mjs` (Chrome installé,
serveur de dist/ avec latence ajoutée à chaque réponse, mêmes pages sans et avec règles, ordre alterné, un tour
d'échauffement ; survol de 400 ms puis clic ; temps depuis le clic).

**Mesures** (Chrome 158, Windows, vrai GPU, médianes de 12 tours par cas, `kerguehennec.html → index.html` : 86 Ko
de HTML, moteur WebGPU à l'arrivée ; écart = avec − sans, en ms) :

| Cas | latence | document reçu | première peinture | première image GPU |
|---|---|---|---|---|
| balayage | 0 | 696 → 705 (+9) | 965 → 1061 (+96, bruit) | 5885 → 5790 (−95, bruit) |
| balayage | 100 | 652 → 661 (+9) | 989 → 996 (+7) | 4453 → 4423 (−30) |
| balayage | 300 | 660 → 657 (−4) | 1400 → 1388 (−12) | 5658 → 5569 (−88) |
| réduit | 0 | 8 → 6 (−2) | 169 → 165 (−4) | 3450 → 3251 (−199, bruit) |
| réduit | 100 | 114 → 6 (−108) | 445 → 359 (**−86**) | 3985 → 3787 (−199) |
| réduit | 300 | 312 → 78 (−233) | 1015 → 775 (**−240**) | 4481 → 4366 (−115) |

`presse.html → metal.html`, 8 tours, latence 100 : balayage, peinture 693 → 702 (+9) ; réduit, document 111 → 5,
peinture 245 → 149 (**−96**). Avec les règles, 100 % des arrivées ont `deliveryType = "navigational-prefetch"`.

- **Gain réel** : seulement sans balayage (mouvement réduit, ou Chrome sans WebGPU), et à peu près égal à la latence
  du document (un aller-retour plus son téléchargement), plafonné par l'avance du survol (400 − 200 ms ici : à
  300 ms de latence, il reste 78 ms). Sur la première peinture : −86 à −96 ms à 100 ms de latence, −240 ms à 300 ms,
  avec des quartiles disjoints.
- **Avec le balayage : rien de mesurable.** Son `<link rel=prefetch>` au clic arrive pendant les 520 ms jusqu'à
  300 ms de latence ; les écarts (−12 à +96 ms) restent dans la dispersion des tours. Pas de double téléchargement :
  avec les règles, le lien du balayage ne refait aucune requête (12 préchargements par les règles, 0 par le lien,
  0 à la navigation).
- **Bruit** : sans latence, tout est du bruit (±100 ms sur la peinture d'un lancement à l'autre). La première image
  GPU (3,2 à 5,9 s, quartiles larges de 0,3 à 1,3 s) est dominée par le démarrage du moteur : le préchargement n'y
  change rien de mesurable. Ce démarrage est le vrai coût du trajet, hors lot 4a.
- **Coût en octets** : un document par lien survolé 200 ms, téléchargé même sans clic. Sur `presse.html`, trois
  survols sans clic : 2 à 3 préchargements, 39 à 59 Ko (HTML non compressé par le serveur d'essai ; un hébergeur
  qui compresse en enverrait environ quatre fois moins). Rien d'autre (ni JS, ni images). Sur mobile, `moderate`
  précharge sans survol : plus d'octets inutiles.
- **Éligibilité vérifiée dans Chrome** (survol de 450 ms) : préchargés — page du site, page avec paramètre, dossier,
  `target="_self"`, lien posé par script après le chargement ; ignorés — ancre de la même page, fichier non HTML,
  `download`, `target="_blank"`, `rel="nofollow"`, autre origine.
- **Repli vérifié** : préchargement refusé par le serveur (503) → la navigation se fait normalement (livraison
  réseau, page et moteur au rendez-vous, aucune erreur). Au clavier, pas de survol : pas de gain, pas de coût.

**Recommandation.** Le pilote est sûr (aucun script exécuté, aucun lien d'action dans le site, repli neutre) et peu
coûteux, mais il ne sert que les navigations sans balayage, et seulement quand l'hébergeur a une latence réelle
(≥ 100 ms). L'activer par défaut se justifie si le site publié vise aussi le mouvement réduit et les Chrome sans
WebGPU ; sinon, le laisser désactivé. Si on l'active : `survol` (pas `appui`, qui ne laisse que le temps entre
l'appui et le relâchement), et une étape suivante — retirer le `<link rel=prefetch>` du balayage quand les règles
sont là — à décider à part.

### 4b — Note d'étude et essai (2026-12-01)

**Support, d'après les sources officielles lues le 2026-12-01.** Transitions entre documents (`@view-transition {
navigation: auto }`) : Chrome et Edge 126 ; `pageswap` et `pagereveal` : Chrome et Edge 124 ; Safari 18.2 ; Firefox
162, d'après les badges de [Chrome for Developers](https://developer.chrome.com/docs/web-platform/view-transitions/cross-document)
(page non datée ; le tableau de compatibilité de MDN n'a pas pu être lu, la version de Firefox n'est pas recoupée).
Conditions : les deux documents de même origine, chacun avec la règle ; navigation `push`, `replace` ou `traverse`
lancée depuis la page (pas la barre d'adresse, un favori, ni un rechargement) ; aucune redirection vers une autre
origine ; au-delà de 4 s dans Chrome, la transition est abandonnée (`TimeoutError`). `pagereveal` part avant le
premier rendu, à chaque activation (réseau, cache arrière, prérendu) : son écouteur doit être un script classique
du `<head>` ([MDN, pagereveal](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagereveal_event), modifiée le
2026-10-26 ; [MDN, View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using),
2026-09-15 ; [MDN, @view-transition](https://developer.mozilla.org/en-US/docs/Web/CSS/@view-transition), 2026-04-20 ;
[CSS View Transitions 2](https://drafts.csswg.org/css-view-transitions-2/), brouillon du 2026-08-31). Pas trouvé
dans les sources : le moment où l'accord de l'ancienne page est lu, le mouvement réduit (rien d'automatique décrit),
les éléments `rel=expect` posés par script. Les deux premiers sont tranchés par l'essai ci-dessous.

**Pourquoi un seul trajet : l'orbite → une application** (`orbite.html` → `liquide.html`, `grille.html`,
`galerie.html`, `atelier.html`, pages `<html data-flight-fill>`). Le navigateur capture la page d'arrivée au premier
rendu après `pagereveal`, sans pouvoir attendre un module. Or la grille et la galerie ne savent où poser la photo
qu'une fois leur composant monté (la page de la photo est construite par script, `gr-hero`), et leur photo HTML est
transparente quand le GPU la peint (`.gr-gl .gr-hero-img`, `.is-gl .lq-img` : `opacity: 0`) : la capture serait vide
ou au mauvais endroit. Défaut inhérent, déjà noté dans PRESSE.md (« Pourquoi pas les View Transitions entre
documents ») ; ces trajets restent au vol JavaScript. Seule la page « photo entière » a une arrivée connue avant le
premier rendu : tout l'écran.

**L'essai** (`data-flight-natif` sur un lien de passage ou un ancêtre ; posé sur le `<main>` de `orbite.html`).

- Départ (`src/presse/vol-natif.ts`, appelé par `flight.ts`) : au clic au pointeur, la note du vol porte `n: 1`,
  l'image est décodée d'avance, et la règle `@view-transition` est ajoutée à la page à ce moment-là seulement (les
  autres liens et les autres pages ne changent pas). À `pageswap`, si la navigation va bien vers l'adresse notée et
  que l'image est prête, une copie est posée là où est la carte, nommée `presse-vol` ; toute autre transition est
  sautée (`skipTransition`). Le balayage ASCII s'écarte pour ces liens (`sweep.ts`, `sansBalayage`).
- Arrivée (`presse/build/flight.ts`, `FLIGHT_NATIF_INLINE`, injecté seulement dans les pages `data-flight-fill` ; les
  39 autres gardent `FLIGHT_INLINE` à l'octet près) : avec `n`, l'API, sans mouvement réduit et si la page est celle
  de la photo, le script pose la règle (durée et courbe du vol JS : `min(950, 560 + distance × 0,35)` ms,
  `cubic-bezier(0.65, 0, 0.15, 1)`) et attend `pagereveal`. Transition présente et image prête : l'image plein écran,
  nommée `presse-vol`, est la capture d'arrivée, la note est consommée, puis l'image s'efface sur la page (520 ms,
  comme le vol JS vers une page entière) et la règle est retirée. Sinon : `skipTransition` et la pose du vol JS,
  toujours avant le premier rendu ; `flight.ts` attend l'événement `presse:vol-natif` pour reprendre. Jamais les deux.
- Mouvement réduit : pas d'essai (le vol JS pose l'image sans voler, comme avant). Clavier (le Gate) : un lien de la
  portée part sans vol ni balayage ; la dernière action (touche ou pointeur) est suivie, car l'orbite clique son lien
  par script après la plongée.
- Coût : `FLIGHT_NATIF_INLINE` fait 2,6 Ko (contre 1,1 Ko) sur les 4 pages d'application ; `vol-natif.ts` est
  dans le morceau du balayage.

**Constat de l'essai : la règle posée au clic n'est vue qu'après un calcul des styles.** Sans lui (photo peinte par le
GPU, aucune lecture de style entre l'ajout et le départ), `pageswap` arrivait sans transition dans Chrome 158 ; d'où
la lecture `getComputedStyle` qui suit l'ajout. Le clic par script de l'orbite, 650 ms après le geste, déclenche bien
la transition.

**Vérifications** (`npm run build && node tools/essai-vol-natif.mjs`, Chrome 158 installé, Windows, WebGPU actif ;
27/27 sur trois passages) :

| Cas | Attendu | Résultat |
|---|---|---|
| aller | transition à `pageswap` et `pagereveal`, image `presse-vol` capturée (prête, 1310 px), animation de `::view-transition-group(presse-vol)` : 580 ms, `cubic-bezier(0.65, 0, 0.15, 1)` ; ni image du vol JS ni balayage ; transition finie (~730 ms) ; titre `WebGPU-demo-UBS · Liquide`, adresse `/liquide.html`, défilement 0, note consommée, rien qui reste ; aucune erreur | passe |
| retour (historique) | aucune transition, ni règle ni image laissées sur l'orbite, titre et adresse | passe (page rechargée : le Chrome piloté n'a pas servi le cache arrière) |
| cache arrière | règle et image retirées à `pageshow` persistant | passe (simulé : événement `pageshow` persistant) |
| chargement direct | rien de posé | passe |
| hors pilote | liquide → grille (`data-flight` sans `data-flight-natif`) : vol JS et balayage, aucune transition | passe |
| extérieur | lien de passage vers une autre origine, dans la portée : ni transition ni vol | passe |
| repli, sans l'API | `CSSViewTransitionRule` retiré avant tout script : vol JS et balayage comme avant, image partie, aucune erreur | passe |
| repli, image pas prête | image retenue 1,5 s par le réseau : transition sautée au départ, vol JS à l'arrivée, jamais une capture vide | passe |
| clavier | Entrée sur « Entrer » : ni transition, ni vol, ni balayage ; la page suit | passe |
| mouvement réduit | pas de transition ni de balayage ; l'image posée sans voler s'en va | passe |

**Limites.** Un seul trajet (vers une page entière) : la photo vers la page d'une photo (grille, galerie) reste au vol
JS, pour la raison dite plus haut. Le titre ne vole pas en natif : celui de la carte part avec la capture de la page
(fondu enchaîné par défaut du navigateur, 250 ms, sous la photo). Le vrai retour du cache arrière n'a pas été
observé (simulé). Le refus côté arrivée (transition là, image pas prête) n'a pas été provoqué seul : il prend la même
branche que le cas mesuré. Firefox et Safari ne sont pas essayés. Un lien de la portée vers une page qui n'est pas la
photo entière part sans balayage, avec le vol JS à l'arrivée.

**Recommandation.** Tous les critères sont remplis sur ce trajet dans Chrome : l'essai reste posé sur l'orbite
(`data-flight-natif`). L'étendre à la grille ou à la galerie demanderait que leur page connaisse la place de la photo
avant le premier rendu (HTML statique de la page d'une photo) : hors de ce lot. Retirer : l'attribut de
`orbite.html` (le reste devient inerte), ou `src/presse/vol-natif.ts`, ses appels dans `flight.ts` et `sweep.ts`,
`FLIGHT_NATIF_INLINE` et sa ligne dans `presseFlight`, la ligne de PRESSE.md.

### 4c — Note d'étude et essai (2026-12-01)

**Support, d'après les sources officielles lues le 2026-12-01.** `animation-timeline: view()` et `animation-range` :
« Baseline 2026, nouvellement disponible » (depuis octobre 2026) d'après MDN
([view()](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline/view), modifiée le 2026-04-27 ;
[animation-range](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-range), 2026-08-27) ; badges de
[Chrome for Developers](https://developer.chrome.com/docs/css-ui/scroll-driven-animations) (publiée le 2023-05-05,
sans date de mise à jour) : Chrome et Edge 115, Firefox 159, Safari 26. Les tableaux de compatibilité de MDN n'ont
pas pu être lus : ces versions ne sont pas recoupées. `@property` : Baseline 2024
([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@property), 2026-05-01). Plages, d'après le
[brouillon CSSWG](https://drafts.csswg.org/scroll-animations-1/) du 2026-09-25 : `cover` va du haut du sujet au bas
du scrollport jusqu'à son bas au haut du scrollport ; `contain`, pour un sujet plus haut que le scrollport, de son
haut contre le haut jusqu'à son bas contre le bas ; une borne prend un décalage en longueur (`cover 0% cover 66vh` ;
MDN donne `cover 0% cover 200px`). Les plages se calculent sur la boîte non transformée. Le raccourci `animation`
remet `animation-timeline` à son défaut : l'écrire après lui. Le brouillon permet aux navigateurs d'échantillonner
ces animations hors du fil principal, sans l'exiger ; aucune source lue ne dit qu'une variable CSS animée l'est
(elle ne fait pas partie des propriétés composées) : ce lot ne revendique pas le fil du compositeur, seulement **la
fin du script par image**.

**Inventaire (ce qui suit le défilement dans le DOM).**

| Où | Quoi | Nature | Décision |
|---|---|---|---|
| `scroll.ts`, `data-scroll` | `--p` (traversée) et `--in` (entrée) recalculés à chaque image (`getBoundingClientRect`, écriture de `style`) | **liés à la position**, sans lissage ni état | **pilote** |
| `scroll.ts`, `data-scroll="reveal"` | classe `.is-in` à 85 %, une fois | entrée ponctuelle | gardée au script |
| `douceur.ts`, `data-douceur-revele` (et entrée, cascade) | `clip-path` d'une image par `IntersectionObserver`, **une fois**, 640 ms | entrée ponctuelle, durée en temps | gardée : liée à la position, elle se refermerait au retour (« une fois » perdu) |
| `timeline.ts`, `data-anim-trigger="defilement"` | timeline JS calée sur la traversée, **lissée** (`data-anim-smooth`, 0,08 s), toute propriété | suivi lissé | gardé : view() ne lisse pas, le rendu changerait |
| `typo.ts`, `data-typo-quand="defilement"` | progression lissée (80 ms) d'un découpage de lettres | suivi lissé | gardé |
| `rail.ts` | `--rail-p` : position du rail **horizontal** (glisser, inertie) ; ruban accéléré par le défilement de la page | défilement propre, vitesse | gardé (pas un `view()` de la page) |
| `cinetique.ts`, `typo.ts` et `timeline.ts` à l'entrée | `IntersectionObserver`, jouées une fois en temps | entrées ponctuelles | gardées |
| `scroll.ts`, `--v` sur `html` | vitesse de défilement | dérivée dans le temps | gardé (aucune timeline CSS ne la donne) |

Seul `data-scroll` est **directement** une fonction de la position : c'est le pilote, unique. Il sert la section
épinglée de `presse.html` (`.pd-pin`) et le bloc « Section épinglée » du Créateur (`.ps-pin`).

**L'essai** (`src/presse/scroll.ts` ; aucun attribut nouveau, sémantique de `data-scroll` inchangée).

- Feuille du module : deux variables privées enregistrées (`@property --presse-vue-p` et `--presse-vue-in`,
  `<number>`, non héritées) et leurs `@keyframes` 0 → 1. Sous `@supports (animation-timeline: view()) and
  (animation-range: cover 0% cover 66vh)` (les propriétés écrites ; condition partagée avec le script,
  `VUE_SUPPORTS`) : `:where([data-scroll]:not([data-scroll-repli]))` reçoit `--p: var(--presse-vue-p)`,
  `--in: var(--presse-vue-in)` et deux animations `linear both` sur `view(), view()`, plages `cover` et
  `cover 0% cover 66vh` ; `pin` : `contain` pour `--p`. Ce sont les formules d'avant (`progression`, pure, testée) :
  `(H − haut) / (H + h)`, `−haut / (h − H)`, `(H − haut) / 0,66 H`. `--p` et `--in` ne sont pas enregistrées : la
  page garde le droit de les écrire ailleurs.
- Script : une décision par élément, à son arrivée. Pris par le CSS : plus observé, plus jamais lu ni écrit (sauf
  `reveal`, observé jusqu'à sa classe). Sinon `data-scroll-repli` (valeur `animation` — une animation de la page
  l'emporte sur la nôtre — ou `conteneur` — un ancêtre qui défile, que view() suivrait à la place de la fenêtre) et
  le calcul par image d'avant. Sans le support, rien ne change.
- Mouvement réduit : comme avant, `--p` suit la position et la page décide (`doc.css` retire la penchée,
  `sections.css` pose l'état final). Clavier : le défilement au clavier déplace la position, que `--p` suit comme
  avant ; rien n'est lancé en temps. Aucun rôle, nom ni ordre de focus changé ; sans JS, la feuille n'est pas posée
  et le HTML reste celui d'avant.

**Vérifications** (`npm run build && node tools/essai-defilement-vue.mjs`, Chrome 158 installé, Windows,
1280 × 800 ; 32/32 sur trois passages) :

| Cas | Attendu | Résultat |
|---|---|---|
| positions | `.pd-pin` et deux témoins posés après coup (`cover`, `reveal`) : à 9 positions (avant, entrée, épinglage 0/25/50/75/100 %, après) puis en sens inverse, `--p` et `--in` calculés par le navigateur = formule d'avant à 0,01 près | passe |
| pas de double | pris par le CSS : 0 écriture de `--p` dans `style`, 0 lecture du rectangle par le module (`reveal` : 1, jusqu'à sa classe), exactement deux animations à timeline de vue | passe (au repli, même parcours : 15 écritures et 48 lectures sur `.pd-pin`) |
| repli par élément | témoin dans un ancêtre `overflow: hidden`, témoin portant une animation de la page : `data-scroll-repli`, calcul d'avant, aucune animation de vue, valeurs justes | passe |
| repli sans support | navigateur sans timelines simulé (`CSS.supports` répond non, condition du bloc `@supports` rendue inconnue ; Chrome 158 ne laisse plus couper la fonction) : calcul d'avant partout, valeurs justes, aucune animation de vue | passe |
| réduit | `prefers-reduced-motion` : mêmes valeurs, même partage CSS / script ; la page garde son régime (mots sans penchée) | passe |
| clavier | 80 tabulations : aucun élément focalisé caché sous un `data-scroll` (la section n'a rien de focalisable) ; PageDown : `--p` suit ; aucune animation en temps ni transition lancée dans la section | passe |
| recharge à mi-section | position restaurée (6560 px), `--p` = 0,4997 | passe ; une fois sur trois, la toute première image montrait 0,54 (position des timelines figée en début d'image, avant la restauration), juste dès la suivante |
| `.is-in` | `reveal` reçoit sa classe une fois, dans les deux régimes | passe |

Aussi : `npx tsc --noEmit -p .`, `npm test` (571, dont `src/presse/scroll.test.ts`), `npm run valider` (0 erreur,
453 avertissements, comme avant), `npm run build`. `scroll` est un module de toujours, pas un effet du registre :
`mesurer:effets` et `skill:tableau` ne s'appliquent pas.

**Limites.** Gain établi : plus de lecture de rectangle ni d'écriture de style par image pour ces éléments ; le
recalcul de style que demandent les variables reste au fil principal (aucune mesure de temps faite). Si un `pin`
devient aussi court que la fenêtre, le calcul JavaScript reprend pour conserver la progression historique. La
décision est contrôlée quand la section ou la fenêtre change de taille. `--in` en
`66vh` : sur mobile, `vh` est la grande hauteur d'écran, `innerHeight` la hauteur courante (écart de la barre
d'adresse). La décision de repli est prise une fois, à l'arrivée de l'élément : un ancêtre devenu défilant plus tard
n'est pas revu. Firefox et Safari ne sont pas essayés ; la page du Créateur (`.ps-pin`) n'est pas ouverte par
l'essai (même module, même feuille).

**Recommandation.** Garder : mêmes valeurs, aucun double calcul, repli automatique et vérifié. Les autres suivis du
défilement sont lissés ou ponctuels et restent au script ; les passer à `view()` changerait leur rendu ou leur
sémantique. Retirer : le bloc `@supports`, les `@property` et `@keyframes` de `CSS` dans `scroll.ts`, `parCss` (et le
champ `css` de `Tracked`), `src/presse/scroll.test.ts`, `tools/essai-defilement-vue.mjs`.

## Lot 5 — Texte (étude seulement)

- **Découpage** : comparer `cinetique` (lignes, mots, lettres) à SplitText de GSAP sur deux points — redécoupage
  seul au redimensionnement et à l'arrivée des polices, texte laissé lisible aux lecteurs d'écran.
- **Mesure** : Pretext calcule les retours à la ligne sans mise en page. À évaluer contre les lectures de rectangles
  du moteur (`relayout`) et de Folio (`finsDeLignes`) : gain mesuré sur `index.html`, ou abandon.
- **Vectoriel** : Slug (rendu exact des courbes des lettres). Vérifier d'abord le statut du brevet, puis comparer au
  MTSDF sur les très grands titres.

Livrable : une note par point, avec une mesure ou une capture. Pas de code dans le dépôt sans décision.

**Méthode commune.** Trois sondes jetables, hors Git (dans `test-results/lot5/`, ignoré), sur `dist/` servi en local,
dans Chrome 158.0.8127.38 installé (Windows, GPU NVIDIA Lovelace, WebGPU actif) : `sonde-cinetique.mjs`,
`sonde-pretext.mjs`, `sonde-msdf.mjs`. Aucune dépendance ajoutée : Pretext 1.0.0 a été téléchargé par `npm pack` dans
un dossier temporaire et servi à la page sous `/__pretext/`. Les sondes ne sont pas versionnées : la méthode est
décrite ici pour pouvoir les réécrire. Les sources externes ont été lues le 2026-12-01.

### 5a — Découpage : `cinetique` face à SplitText (2026-12-01)

**SplitText, d'après sa documentation** ([SplitText](https://gsap.com/docs/v3/Plugins/SplitText/), docs v3.15, sans
date de mise à jour ; [accessibilité](https://gsap.com/resources/a11y/) ;
[billet 3.13](https://gsap.com/blog/3-13/) du 2025-04-29 : réécriture, GSAP « 100% FREE », licence non nommée).
`autoSplit: true` défait puis refait le découpage quand les polices finissent de charger, ou quand la largeur de
l'élément change **et** que les lignes sont découpées ; la hauteur n'est pas citée, aucun délai d'attente n'est
documenté. Une animation renvoyée par `onSplit` est reprise à son `totalTime()`. `aria: "auto"` (défaut) pose un
`aria-label` égal au `textContent` sur l'élément et `aria-hidden` sur les morceaux ; la documentation dit elle-même que
le réglage par défaut aplatit la sémantique des éléments imbriqués (liens, emphase). Dans son exemple de texte
riche, GSAP masque la version animée dans l’arbre d’accessibilité et ajoute une copie lisible par le lecteur d’écran. `aria-label` n'est pas autorisé sur tous les rôles (un `p` ou un `span` générique),
point que la documentation ne traite pas ([Adrian Roselli, 2026-02](https://adrianroselli.com/2026/02/you-know-what-just-dont-split-words-into-letters.html)).
Autres options : `deepSlice` (un élément imbriqué coupé sur deux lignes), `mask`, `ignore`, `prepareText` ;
« Avoid `text-wrap: balance` ».

**`cinetique`, d'après le code.** Les nœuds d'origine (liens et écouteurs compris) sont rangés dans `.cin-lu`
(visuellement masqué, lu) ; une copie `aria-hidden` découpée est montrée (ids retirés, liens copiés en
`tabindex=-1`, graphèmes par `Intl.Segmenter`, largeur de chaque morceau mesurée par `Range` sur le texte d'origine,
crénage compris). Redécoupage : un `ResizeObserver`, regroupé par image, refait la découpe si `clientWidth` change de
0,5 px ou plus, quel que soit le mode (mot, lettre ou ligne) ; `document.fonts.ready` et `loadingdone` la refont
pour **toutes** les instances ; l'état et le temps de l'animation en cours sont repris.

**Contrôle dans Chrome** (`sonde-cinetique.mjs`, `cinetique.html`, témoins posés hors de l'écran, donc découpés et
voilés en attente de leur entrée ; une référence identique sans `data-cinetique` à côté) :

| Cas | Résultat |
|---|---|
| largeur 600 → 420 px | 1 redécoupage ; lignes de la copie = lignes de la référence (3 → 4) |
| hauteur et marge changées, largeur égale | 0 redécoupage |
| police servie avec 1,5 s de retard | 1 redécoupage à l'arrivée ; largeur du texte de référence 926,8 → 919,8 px ; écart des 15 mots copie/référence ≤ 0,03 px avant et après ; **27 autres éléments de la page, qui n'utilisent pas cette police, sont aussi redécoupés** |
| arbre ARIA (`ariaSnapshot`) | identique à la référence : paragraphe, `emphasis`, `strong`, lien « lien dans la phrase » avec son adresse ; copie entièrement `aria-hidden` ; seul le vrai lien est focalisable |
| Tab vers le lien découpé | le focus va bien sur le vrai lien (dans `.cin-lu`), mais **son contour de focus est invisible** (rogné par `clip-path: inset(50%)`, capture `focus-pendant.png`) ; le défilement vers le lien lance l'entrée |
| après l'entrée et la restauration | **focus perdu** : `document.activeElement` = `body` (capture `focus-apres.png`) |

**Constat.** Cinétique redécoupe après un changement de largeur ou l’arrivée d’une police et préserve les rôles
du texte riche dans l’arbre d’accessibilité. Ces constats portent sur les essais de Presse et la comparaison avec
le réglage par défaut documenté par GSAP. Deux défauts ont été observés : (1) un lien dans un
élément découpé reçoit le focus sans contour visible (WCAG 2.4.7) ; (2) `restaurer()` déplace les nœuds par
`replaceChildren`, ce qui fait perdre le focus au lien. Et une tension avec la règle 4 d'`AGENTS.md` : la tabulation
fait défiler, le défilement lance l'entrée.

**Recommandation.** Garder `cinetique` ; rien à reprendre du code de SplitText. Un petit lot de correction, à
décider : au `focusin` dans `.cin-lu`, poser l'état final sans animation (le texte se restaure aussitôt, le contour
redevient visible, rien n'est lancé par le clavier) ; à la restauration, rendre le focus à l'élément qui l'avait
(`focus({ preventScroll: true })`). Facultatif : à `loadingdone`, ne redécouper que les instances dont la police vient
d'arriver.

**Limites.** Un seul préréglage par mode essayé (`monte`), une seule police tardive (Archivo servie sous un autre nom,
écart de largeur faible : 0,8 %). SplitText n'a pas été exécuté (aucune dépendance) : la comparaison repose sur sa
documentation. Les lecteurs d'écran réels n'ont pas été essayés (arbre d'accessibilité de Chrome seulement).

**Résolution des deux défauts (2026-12-01).** Correction faite dans `src/presse/cinetique.ts`, sans changer l'ordre de
tabulation, les rôles, les noms ni les écouteurs d'origine :

- au `focusin` (un seul écouteur, en capture, sur le document) dont la cible est dans un `.cin-lu`, l'effet pose son
  état final sans animation (`focaliser()` : `aller(1)`, entrée marquée comme vue) ; vaut pour `data-cinetique`,
  `data-coupe`, `data-brouille`, `data-frappe` (les composants qui ne rendent jamais le texte d'origine,
  `data-roule`, `data-defile`, `data-cercle`, ne changent pas) ;
- toute découpe ou restauration (`Decoupe`, `Coupe`) passe par `garderFocus` : si un nœud du texte avait le focus, il
  le retrouve (`focus({ preventScroll: true, focusVisible })`, même nœud, même contour) ; un drapeau empêche ce focus
  rendu de relancer quoi que ce soit (pas de réentrée) ;
- tant que le focus est dans le texte, ni l'entrée au défilement (ou au chargement), ni le voile de `-rejoue` ;
- `data-cinetique-quand="survol"` : le focus clavier (`:focus-visible`) ne lance plus l'animation (règle 4) ; le
  survol reste actif hors focus visible. Légende de `cinetique.html` et fiche du Studio mises à jour.

Essai : `npm run build && node tools/essai-cinetique-focus.mjs` (Chrome 158.0.8127.38 installé, Windows ; versionné,
sortie 1 en cas d'échec). Avant (même essai sur une construction du code d'avant, `--racine`) : 33 échecs ; après : 0.

| Cas | Avant | Après |
|---|---|---|
| Tab vers le lien d'un témoin voilé hors de l'écran | focus dans `.cin-lu`, 22 animations lancées par le défilement, contour invisible ; 1,5 s plus tard focus sur `body` | même nœud, hors de `.cin-lu`, `:focus-visible`, contour dessiné (1 188 pixels changent avec / sans focus), 0 animation, 0 `cinetique:debut` ; idem 1,5 s plus tard, texte identique à la référence |
| Shift+Tab depuis le lien suivant | idem (focus dans `.cin-lu`, entrée lancée) | idem Tab |
| Tab hors du lien, puis Entrée sur le lien | ordre faussé par le focus perdu, aucun clic reçu | ordre de la référence, pas de redécoupage ; un clic reçu par l'écouteur d'origine, adresse suivie, même focus qu'après le lien de référence |
| Tab pendant une entrée lancée par le défilement | lien rogné, animations en cours | texte posé aussitôt, animations annulées, focus gardé, contour dessiné |
| largeur changée, focus dans le texte | focus sur `body`, redécoupé | pas de redécoupage, focus gardé |
| `survol` : focus clavier, puis pointeur | le focus lance l'animation et se perd | le contour reste visible pendant le survol ; l’animation au pointeur reprend après la sortie du focus |

**Limites de la correction.** Le lien reçoit `blur`/`focus` une fois de plus au moment où le texte se pose (deux
`focus` au lieu d'un pour une tabulation) : un nœud retiré du document perd son focus, il n'y a pas de déplacement sans
retrait. Si un appel explicite à `jouer()` intervient alors que le clavier a le focus dans le texte,
le focus est gardé mais rogné jusqu'à la fin de l'animation. Le survol par un pointeur immobile se relance quand la
découpe change le nœud sous lui (constaté avant la correction aussi, sans focus) : hors de ce lot. Lecteurs d'écran
réels toujours pas essayés.

### 5b — Mesure : Pretext face aux lectures DOM (2026-12-01)

**Pretext, d'après ses sources** ([dépôt](https://github.com/chenglou/pretext) ; `package.json` 1.0.0, licence MIT ;
CHANGELOG : 1.0.0 du 2026-10-14). `prepare()` segmente et mesure par `measureText` du canvas, `layout()` coupe les
lignes sans toucher au DOM ; `@chenglou/pretext/rich-inline` accepte plusieurs polices dans un paragraphe
(`prepareRichInline`, fragments avec `sourceStart`/`sourceEnd`), « not a general CSS inline formatting engine ».
Gérés : `white-space` `normal`/`pre-wrap`, `word-break` `normal`/`keep-all`, espacement des lettres passé en nombre,
césure conditionnelle. Non gérés : `hyphens: auto`, `text-wrap: balance`/`pretty`, `font-feature-settings`,
`font-variation-settings`, bidi ; hauteurs de ligne laissées à l'appelant ; pas de position par caractère. La police
doit être chargée avant `prepare()` (et `clearCache()` après son arrivée). Environ 40 Ko compressés (CHANGELOG).

**Ce que lit le moteur.** `TextLayer.layoutInner` (mesure `presse:text-layout`) : pour chaque `[data-gl-text]`, un
`getComputedStyle` par nœud texte et **un `Range.getClientRects()` par caractère** : il lui faut la position de chaque
glyphe (x, y), pas seulement les retours à la ligne. Folio : `finsDeLignes` lit les rectangles d'un `Range` sur un titre
ou une notice, au lancement d'une animation de légende.

**Mesure** (`sonde-pretext.mjs --tours 15`, `index.html`, 71 conteneurs, 169 paragraphes, 18 063 glyphes ; médianes
de 15 tours, ms ; deux largeurs) :

| | 1280 × 800 | 390 × 844 |
|---|---|---|
| moteur, `presse:text-layout` à chaque redimensionnement (lecture + atlas + tampons) | 38,8 (n = 17) | 37,9 (n = 20) |
| lecture DOM du moteur seule, rejouée (mise en page propre / après invalidation) | 28,0 / 29,1 | 25,2 / 28,3 |
| Pretext `prepareRichInline`, cache vidé / plein | 5,8 (p90 18) / 1,6 | 5,4 / 1,6 |
| Pretext, retours à la ligne de tous les paragraphes | 0,1 | 0,1 |
| Pretext + x de chaque glyphe (`measureText` du préfixe, crénage compris) | 60,6 | 51,7 |
| Pretext + x par somme des avances en cache (sans crénage) | 41,1 | 32,4 |

Résolution de `performance.now()` : 0,1 ms (page sans isolation d'origine). Mon invalidation (largeur de `html`
changée d'1 px) ne coûte presque rien à la lecture : le coût réel d'un redimensionnement est dans la ligne « moteur ».

**Équivalence** (ligne de chaque caractère comparée au DOM ; x par rapport au début de sa ligne, alignement
neutralisé) :

- Retours à la ligne : identiques pour 133 paragraphes sur 133 sans `text-wrap: balance` aux deux largeurs (dont 51
  en `hyphens: auto`, où le navigateur n'a pas coupé de mot ici). Avec `balance` (titres) : 34/36 à 1280 px, 22/36 à
  390 px, Pretext ne sachant pas équilibrer.
- Géométrie, paragraphes aux lignes identiques : écart en x médian par paragraphe 0,45 à 0,69 px, maximal 3,7 à
  4,6 px (titres de grand corps) ; 6,8 px au plus par la somme des avances. Le moteur pose ses glyphes sur le texte DOM
  transparent : il exige l'écart nul, qu'il a aujourd'hui par construction.
- Témoins de texte riche (em, strong, lien, un mot à 26 px dans du 18 px, capitales espacées, ligatures, césure
  conditionnelle, monospace) : lignes identiques, x à 1,5 px au plus ; mais y faux de 12 px sur la ligne qui porte le
  grand mot (hauteur de ligne à la charge de l'appelant), et `font-variation-settings: 'wght' 820` donne des coupures
  différentes et 24 px d'écart médian.
- Folio (`folio.html`, 12 titres et notices) : `finsDeLignes` en entier ≤ 0,2 ms ; préparation Pretext 0,3 à
  0,4 ms. Même nombre de lignes partout ; frontières 0,484 (DOM) contre 0,5 (Pretext, faute de vraie géométrie
  verticale).

**Recommandation : abandon.** Pour le moteur, Pretext ne remplace que la coupure des lignes, la partie la moins chère :
la position de chaque glyphe reste à calculer, et la calculer à partir de Pretext coûte plus que la lecture DOM qu'on
voulait éviter (32 à 61 ms contre 25 à 29 ms), avec 2 à 5 px d'écart et sans `balance`, variations de graisse ni
hauteurs de ligne. Le moteur lit de toute façon la boîte de chaque conteneur dans le DOM. Pour Folio, il n'y a rien à
gagner : moins de 0,2 ms, une fois par animation, et Pretext ne donne pas la géométrie verticale dont le masque a
besoin. Seul périmètre où il redeviendrait pertinent : un rendu sans DOM (worker, `OffscreenCanvas`, voir « Hors
périmètre »), et encore pour la coupure seulement. Interdit de toute façon comme dépendance d'exécution.

**Limites.** Chrome seulement. La position par glyphe tirée de Pretext est celle de ma sonde (préfixe ou somme des
avances) : Pretext n'en fournit pas, une autre méthode pourrait être plus rapide, pas plus exacte que le DOM. Les blocs
`nowrap` et les blancs `pre` n'ont été que contournés. `index.html` et `folio.html` seulement.

### 5c — Vectoriel : Slug face au MSDF des grands titres (2026-12-01)

**Brevet et licence, d'après les sources primaires lues le 2026-12-01.** Ce qui suit rapporte ce que disent les
sources ; ce n'est pas un avis juridique.

- *Licence du code.* Le dépôt de référence [EricLengyel/Slug](https://github.com/EricLengyel/Slug) (deux shaders HLSL,
  `SlugVertexShader.hlsl` et `SlugPixelShader.hlsl` ; dernier commit le 2026-04-15) est sous double licence, MIT ou
  Apache 2.0 au choix (`LICENSE`, `LICENSE-MIT` « Copyright (c) 2017 Eric Lengyel », `LICENSE-APACHE`, `NOTICE`). Le
  README ajoute : « If you do use this code in software that gets distributed in any way, then you are required to
  give credit. » Pas de version WGSL.
- *Promesse de l'auteur sur le brevet.* [« A Decade of Slug »](https://terathon.com/blog/decade-slug.html), billet du
  2026-03-17 : brevet US 10,373,352, « I am permanently and irrevocably dedicating the Slug patent to the public
  domain » ; d'après le billet, Terathon a déposé à l'USPTO une renonciation à la fin de la durée (formulaire SB/43),
  effective le 2026-03-17. Le README du dépôt redit : « The patent has been dedicated to the public domain. »
- *Statut du brevet tel que publié.* [Google Patents, US10373352B1](https://patents.google.com/patent/US10373352B1/en) :
  « Method for rendering resolution-independent shapes directly from outline control points », Terathon Software
  LLC, déposé le 2018-02-01, délivré le 2019-08-06, statut « Active », expiration prévue le 2038-02-01 ; aucune
  renonciation ni événement de 2026 dans la liste lue (Google précise que ce statut est une supposition, pas une
  conclusion juridique). Le registre de l'USPTO (Patent Center, API) n'a pas pu être consulté : accès refusé sans
  navigateur ni clé (403, 401). La renonciation annoncée n'est donc **pas recoupée** dans un registre officiel.
- Article d'origine : [JCGT 6(2), 2017](https://jcgt.org/published/0006/02/02/) (page vide à la lecture, métadonnées
  non vérifiées).

**Ce que fait Presse aujourd'hui.** `tools/msdf.py` fige les instances d'Archivo (900/125, 800/112, 800/100) et
produit les planches `public/msdf/*.webp` (64 px par em, portée 8, 2080 × 730) avec `msdf-bmfont-xml -t msdf`, alpha retiré.
Malgré le nom « MTSDF » du code, c'est un **MSDF à trois canaux** : le shader lit la médiane RGB, bord à 0,5. Corps des
titres peints par le GPU sur `index.html` : 118 px CSS à 1280 px de large, 150 px à 1920 et au-delà, soit 300 px
d'appareil sur un écran 2×.

**Preuve par mesure et capture** (`sonde-msdf.mjs`). Le décodage du moteur (médiane, `smoothstep` sur
`max(fwidth(d) × 0,75, 0,002)`, filtrage linéaire) rejoué dans WebGPU, contre le contour exact de la même instance
rastérisé par Canvas 2D, recalé au quart de pixel. Canvas 2D sert d'étalon de ce que vise un rendu analytique ; ce
n'est pas Slug. Dix glyphes (`A R a g & @ W Q % s`) :

| Corps (px d'appareil) | écart de bord moyen | écart local maximal | pixels de couverture fausse de plus de 0,5 |
|---|---|---|---|
| 96 | 0,21 à 0,25 px | 0,86 px | 55 |
| 400 | 0,09 à 0,15 px | 2,07 px (« & ») | 51 |
| 1200 | 0,16 à 0,24 px | 18,9 px (« & »), 8,6 (« a »), 5,8 (« A ») | 1117 |

L'écart moyen reste sous le quart de pixel à tous les corps. Les écarts locaux sont le défaut connu du MSDF aux
angles aigus : à 1200 px, l'encoche entre les deux panses de « & » est bouchée (capture
`msdf-1200-esperluette.png` : MSDF, contour exact, différence en rouge ; vue entière dans `-entier.png`). À 400 px,
au-delà des corps réels de la page, ce défaut tient en 2 px.

**Décision.** Garder le MSDF pour les titres actuels, qui atteignent 300 px d’appareil dans la configuration
relevée. À 400 px, au-dessus de cette taille, l’écart moyen relevé va de 0,09 à 0,15 px et le maximum local atteint
2,07 px sur l’esperluette. Ces mesures ne justifient pas un portage de Slug pour cet usage.
Son adoption demanderait un portage WGSL, des textures de courbes et de bandes par instance figée, un coût par pixel qui
grandit avec le nombre de courbes, et l'attribution demandée par le README ; la renonciation au brevet reste à
recouper dans le registre de l'USPTO. Si des titres dépassent un jour 600 px d'appareil (agrandissement par `scale`,
zoom), essayer d'abord les remèdes du MSDF : un vrai MTSDF (`-t mtsdf`, alpha gardé), la correction d'erreurs de
msdfgen, un atlas de 96 px par em. Rouvrir Slug seulement si ces remèdes ne suffisent pas, après avoir consulté le
dossier de la demande 15/885,820 sur Patent Center.

**Limites.** Slug n'a pas été exécuté (pas de version WGSL ; un portage aurait été une intégration, hors lot) : ni
son coût ni son rendu ne sont mesurés. Canvas 2D a sa propre rastérisation. Une seule instance (900/125), un GPU, sans
transformation ni effet du moteur (encre, cinétique).

## Lot 6 — États explicites pour Folio (facultatif)

Folio tient son état dans des drapeaux (`bascule`, `voiles`, `geste`, `rappel`, `finMolette`). Une petite machine à
états (repos, glisse, lancer, dissolution, révélateur) rendrait les interruptions lisibles. À ne faire que si un
nouveau défaut d'interruption apparaît : aujourd'hui le test Chrome les couvre.

**Essais (Chrome 1280 × 900, souris et clavier réels par Playwright, `folio.html` du build).** Chaque cas attend la
fin des animations puis relève l'état final : vue et boutons pressés, cartes visibles, carte choisie, compteur,
opacités, styles posés, voiles, animations restantes, centrage de la bande, erreurs de page.

| Chevauchement | Résultat |
|---|---|
| Inversion rapide de mode (7 clics à 25 ms ; bande, album, bande, album dans la même tâche) | état cohérent, rien ne reste |
| Second filtre pendant la dissolution, puis changement de mode ; filtre puis album pendant le blanc | état cohérent |
| Sortie d'album pendant le révélateur (0, 50, 300 ms) ; filtre pendant le révélateur | aucun voile, aucun style restant |
| Lancer, molette pendant le rappel, pression et glissement vertical ; molette puis filtre ; album : glisse, molette et flèche pendant le geste | rail calé, `translate` effacé |
| Clavier pendant la dissolution (Fin, flèche) ; vignettes au clavier pendant le révélateur | focus gardé, état cohérent |
| Mouvement réduit : filtres, modes, navigation enchaînés à 20 ms ; clic sur une carte juste après un filtre | état cohérent (sans dissolution, la carte écartée est déjà cachée) |
| **Grille : clic sur une carte que le filtre écarte, pendant sa dissolution (40 ms, 200 ms)** | **défaut : album vide, « Aucune image »** |

**Défaut et correction.** Pendant la dissolution (160 ms, plus 70 ms de blanc), l'ancienne rangée reste affichée et
cliquable alors que `visibles` porte déjà le nouveau filtre. En grille, `pointerdown` ne pose pas la bascule ; le clic
ouvrait l'album sur une carte exclue, donc cachée. En bande, `pointerdown` pose la bascule avant le clic, qui ne
retombe plus sur la carte : pas de défaut. Correction : le clic sur une carte hors de `visibles` est ignoré
(`folio.ts`, une garde) ; la dissolution continue et la nouvelle rangée paraît. Régression dans
`tools/visual/folio-interactions.mjs` (clic réel pendant la dissolution, précondition vérifiée : carte non cachée,
animation de dissolution en cours), qui échouait avant la garde.

**Décision : pas de machine à états.** Le défaut venait d'un écart entre l'état logique (`visibles`) et la rangée
peinte, pas d'une confusion entre `bascule`, `voiles`, `geste`, `rappel` et `finMolette` : `annuler()` les remet tous
à zéro ensemble et chaque essai ci-dessus finit propre. Des états exclusifs ne décriraient pas bien des mécanismes qui
se superposent légitimement (dissolution et molette, révélateur et vague des vignettes) et n'auraient pas évité ce
défaut. Rouvrir si un défaut tient à l'ordre entre ces drapeaux.

**Limites.** Un Chrome de bureau, une taille d'écran pour les essais ciblés (le test existant couvre 390 et 1280 px),
souris et molette simulées (pas de tactile réel, pas d'inertie de pavé tactile), minuteries réelles : les cas à 0 ms
sont rejoués dans une même tâche. Firefox et Safari non essayés.

---

## Lot 7 — Démarrage : de la première peinture HTML à la première image GPU

Le lot 4a l'a montré en passant : sur un trajet entre deux pages, la première image GPU (3,2 à 5,9 s) est dominée par
le démarrage du moteur. 7a mesure ce démarrage, étape par étape ; 7b l'a réduit d'après ces mesures.

### 7a — Mesure du démarrage (2026-12-01)

**Commande.** `npm run build && npm run mesurer:demarrage -- --n 10 --verifier [--json sortie.json]`
(`tools/mesurer-demarrage.mjs`). Elle reprend le serveur de `tools/mesurer-prechargement.mjs` (dist/ servi avec
`cache-control: max-age=600`, latence au choix par `--latence`, journal des requêtes) et le Chrome installé, adaptateur
matériel demandé ; l'adaptateur obtenu est relevé à chaque visite et un adaptateur logiciel compte comme erreur. Options :
`--pages`, `--cas`, `--canal`, `--fenetre` (Chrome visible au lieu de sans fenêtre). Durée : environ 10 min pour
10 tours.

**Instrumentation.** Rien n'est ajouté au code des pages : une sonde posée avant tout script (`addInitScript`)
enveloppe `requestAdapter`, `requestDevice`, `createShaderModule`, `getCompilationInfo`, `create*Pipeline*`,
`FontFaceSet.load` et `getCurrentTexture`, puis lit les entrées de performance (navigation, FCP, ressources, la mesure
`presse:text-layout` de `src/gpu/text.ts`). Seul le device du moteur de page compte (adaptateur demandé en
`high-performance`, `src/gpu/engine.ts`) ; les composants (`<x-…>` de `presse.html`, `src/components/device.ts`)
ont le leur, compté à part. Heures en ms depuis le début de la navigation.

| Jalon | Définition |
|---|---|
| peinture | première peinture avec contenu (FCP) : le HTML est lisible |
| modules | dernier `.js` arrivé avant la demande d'adaptateur (le code qu'il faut pour démarrer) |
| polices | dernière fonte arrivée, ou dernier `document.fonts.load()` tenu, avant la demande d'adaptateur ; « tardives » : arrivées ensuite |
| adaptateur, device | durée de `requestAdapter()` puis de `requestDevice()` du moteur |
| WGSL | du premier module de shaders au dernier `getCompilationInfo()` attendu par le moteur |
| pipelines | du premier `create*Pipeline*` à la dernière promesse tenue avant l'image ; chaque pipeline par étiquette |
| atlas | atlas précalculés (`sdf/text.*`, `msdf/display.*`) demandés puis reçus ; texte : fin de la première mise en page du texte |
| gl-on | `html.gl-on` posée : le canvas paraît, le DOM ne peint plus ce que le GPU peint |
| image GPU visible | le rappel `requestAnimationFrame` qui suit le premier `getCurrentTexture()` du canvas du moteur une fois gl-on posé : l'image présentée sur un canvas affiché |

**Cas.**

- **froid** : un Chrome lancé pour chaque visite, profil neuf : cache HTTP vide, processus GPU neuf, cache de
  shaders de Chrome vide.
- **tiède** : un Chrome déjà lancé, chaque page visitée une fois avant de compter ; contexte neuf à chaque visite :
  cache HTTP vide, processus GPU et caches de shaders chauds.
- **chaud** : la même page rechargée dans ce contexte : tout vient du cache.

Les pages alternent à chaque tour. 10 tours par page et par cas, médiane et p90 (interpolé ; sur 10 valeurs, le p90
est proche du maximum, à lire comme une borne haute).

**Toutes les pages démarrent le GPU au chargement.** `index.html` par `src/main.ts`, `presse.html` et
`diapo-demos.html` par `presseFromHtml()` (`src/presse/index.ts`). Aucune ne reste au HTML seul. `presse.html` ouvre
deux adaptateurs et deux devices (le moteur, plus ses composants).

**Résultats** (Chrome 158.0.8127.38, Windows 11, NVIDIA Lovelace, adaptateur matériel, 1440 × 900, DPR 1, Chrome
sans fenêtre, latence 0 ; médiane / p90 en ms ; 90 visites, 90 images GPU, 0 erreur de page, de console, GPU ou de
serveur).

| Cas · page | FCP | modules | polices | adaptateur | device | WGSL | pipelines | dont `composite` | gl-on | image GPU | FCP → image |
|---|---|---|---|---|---|---|---|---|---|---|---|
| froid · index | 754 / 801 | 52 / 65 | 314 / 356 | 610 / 708 | 42 / 320 | 70 / 71 | 3452 / 3573 | 2960 | 4522 / 4684 | **4675 / 4832** | 3991 / 4082 |
| froid · presse | 786 / 842 | 281 / 302 | 288 / 308 | 289 / 388 | 252 / 286 | 270 / 277 | 3459 / 3656 | 2994 | 4775 / 4936 | **4960 / 5129** | 4190 / 4330 |
| froid · diapo-demos | 714 / 756 | 46 / 53 | 119 / 131 | 323 / 342 | 293 / 306 | 70 / 73 | 3415 / 3586 | 2934 | 4247 / 4456 | **4323 / 4531** | 3603 / 3785 |
| tiède · index | 162 / 192 | 39 / 44 | 257 / 307 | 137 / 155 | 38 / 43 | 62 / 69 | 2734 / 3326 | 2411 | 3233 / 3920 | **3339 / 4073** | 3175 / 3881 |
| tiède · presse | 170 / 237 | 204 / 289 | 166 / 236 | 97 / 103 | 62 / 104 | 238 / 317 | 2598 / 3293 | 2263 | 3245 / 4179 | **3359 / 4369** | 3189 / 4131 |
| tiède · diapo-demos | 102 / 132 | 37 / 47 | 95 / 124 | 189 / 259 | 33 / 41 | 50 / 68 | 2540 / 3365 | 2217 | 2921 / 3879 | **2974 / 3945** | 2872 / 3813 |
| chaud · index | 84 / 106 | 9 / 13 | 93 / 120 | 44 / 52 | 44 / 56 | 49 / 69 | 2613 / 3281 | 2265 | 2844 / 3593 | **2920 / 3713** | 2834 / 3593 |
| chaud · presse | 108 / 152 | 88 / 126 | 67 / 87 | 62 / 69 | 37 / 72 | 234 / 316 | 2504 / 3360 | 2190 | 2917 / 3961 | **3013 / 4107** | 2911 / 3951 |
| chaud · diapo-demos | 82 / 107 | 7 / 8 | 52 / 58 | 101 / 133 | 34 / 38 | 49 / 68 | 2568 / 3323 | 2238 | 2808 / 3644 | **2841 / 3693** | 2755 / 3601 |

« pipelines » couvre les 18 pipelines créées ensemble, puis les 5 du fluide, créées l'une après l'autre après l'atlas
(`createFluid`) : la durée va donc au-delà de la réception de l'atlas. Comptes (médianes) : 25 à 45 fichiers `.js`
avant l'adaptateur (336 à 617 Kio transférés à froid, 0 à chaud) ; 25 ou 26 pipelines, dont 2 ou 3 synchrones
(moins de 1 ms) ; 44 à 91 requêtes (2,1 à 3,9 Mio servis) à froid.

**Ce qu'on lit.**

- **La pipeline `composite` fait l'essentiel de l'attente.** Médiane 2,2 à 3,0 s selon le cas, soit 71 à 82 % du
  temps entre la première peinture et la première image GPU, dans les trois cas et sur les trois pages. Les 17 autres
  pipelines du même lot finissent en moins de 100 ms ; vient ensuite `advect_vel` (fluide, 220 à 340 ms). Le cache de
  shaders de Chrome ne la fait presque pas baisser : 2,96 s à froid, 2,2 à 2,4 s tiède ou chaud.
- **Le démarrage est une chaîne.** Polices attendues → adaptateur → device → WGSL (chaque `getCompilationInfo()`
  attendu l'un après l'autre) → 18 pipelines ensemble → atlas → 5 pipelines du fluide en série → gl-on → image.
  L'atlas n'est demandé qu'à la fin du lot de pipelines (dans la milliseconde où `composite` se termine) : ce n'est
  pas le réseau qui le retarde.
- **Le reste pèse peu.** À chaud, modules, polices, adaptateur, device et WGSL ensemble prennent moins de 400 ms. À
  froid, l'adaptateur prend 290 à 610 ms et le device jusqu'à 320 ms ; FCP passe de 80 à 170 ms (tiède, chaud) à
  710 à 790 ms (froid : un Chrome qui vient de se lancer). `presse.html` est la seule page où les modules (88 à
  281 ms) et le WGSL (234 à 270 ms) se voient.
- **Polices tardives** sur `diapo-demos.html` : une fonte arrive pendant la première mise en page du texte, après la
  demande d'adaptateur (médiane 4313 ms à froid, 2969 tiède, rien à chaud). Elle ne retarde pas l'image GPU :
  le texte attend déjà les pipelines.

**L'image relevée montre-t-elle le contenu ?** (`--verifier` : capture d'écran 0, 250, 500, 1000 et 2000 ms
après l'image GPU, comparée à la même vue canvas masqué ; part des pixels que le canvas ajoute, cas tiède, une
visite.)

| Page | +0 | +250 | +500 | +1000 | +2000 ms |
|---|---|---|---|---|---|
| index | 9,7 % | 11,1 % | 14,8 % | 20,5 % | 21,9 % |
| presse | 0,9 % | 2,3 % | 3,7 % | 4,5 % | 4,6 % |
| diapo-demos | 0,0 % | 1,0 % | 3,3 % | 3,8 % | 3,8 % |

Le canvas est affiché et peint dès l'image relevée, mais l'impression d'arrivée dépose le contenu ensuite, sur 0,5 à
2 s. Sur `diapo-demos.html`, la première image GPU est une page vierge : entre gl-on et environ +250 ms, le texte
que le DOM ne peint plus n'est pas encore imprimé. « Image GPU visible » date donc la prise de main du GPU, pas la
fin de l'impression.

**Limites.**

- Une machine, un GPU (NVIDIA), un pilote, Windows, Chrome 158 sans fenêtre, une taille d'écran. Ni Firefox, ni
  Safari, ni mobile, ni GPU intégré.
- Le cache de shaders du pilote (propre au système) n'est jamais vidé : le cas froid est froid pour Chrome, pas
  pour le pilote. Une première visite après une mise à jour du pilote peut être plus lente.
- Latence nulle : serveur local, aucun délai réseau. `--latence` en ajoute un à chaque réponse ; non mesuré ici.
- 10 tours : le p90 est à peu près le second plus mauvais tour. La dispersion tiède et chaud (p90 à +0,7 s de la
  médiane) vient de `composite`, non du réseau.
- « Image GPU visible » suppose que l'image est présentée au rappel `requestAnimationFrame` suivant ; le moment
  exact de l'affichage à l'écran n'est pas mesuré. Les captures ne vérifient qu'une visite par page.
- La sonde enveloppe des appels WebGPU : son propre coût (quelques appels de `performance.now()`) est négligeable
  face aux durées relevées, mais non nul.

**Pour 7b** (fait, voir plus bas). La cible évidente est `composite` (module `COMPOSITE` de `src/gpu/wgsl.ts`, pipeline
« composite » de `src/gpu/engine.ts`) : savoir pourquoi sa compilation coûte 2 à 3 s, puis la raccourcir ou ne plus
attendre qu'elle soit finie pour la première image. Ensuite : demander l'atlas et créer les pipelines du fluide sans
attendre la fin du lot de pipelines. Mesurer avec la même commande.

### 7b — Réduire le démarrage, relais sans blanc (2026-12-01)

**Diagnostic.** `composite` est un « uber-shader » : un seul `fs` qui contient toutes les étapes de la chaîne. Sous
Windows, Dawn le traduit en HLSL et le compilateur du pilote D3D12 met tout en ligne : `source()` (deux à quatre
lectures de texture) est appelée depuis des dizaines d'endroits, dans des boucles déroulées (filtres, Paper, matières,
Canvas UI). Banc d'essai (une pipeline seule, Chrome neuf à chaque mesure, trois mesures) : `composite` entier 2,2 à
2,7 s ; sans aucun de ces groupes 0,15 à 0,25 s ; tout sauf les plaques et Canvas UI 0,3 à 0,6 s. Le coût vient de
quatre groupes : filtres d'image (`image_filter`), filtres de Paper (`paper_filter`), matières (`matter`), Canvas UI
(`cui_offset`, `cui_color`) ; les autres étapes (trame, impression, écran, plis, déchirures, vision) pèsent peu.
Retirer un groupe à la fois ne suffit pas : le temps reste dominé par les autres, et varie de ±40 % d'une compilation
à l'autre.

**Solution retenue.**

- **Constantes surchargeables.** Chaque groupe est derrière une constante WGSL `override COMPOSITE_FILTRES`,
  `COMPOSITE_PAPER`, `COMPOSITE_MATIERES`, `COMPOSITE_CUI` (`bool`, vraie par défaut ; `src/gpu/wgsl.ts`,
  `COMPOSITE_GROUPES`). Un seul module ; à faux, la traduction écarte le code du groupe (mesuré : 0,4 s au lieu de
  2,5 s, comme une source sans ces appels). `src/gpu/composite-plein.ts` (sans DOM ni GPU, testé) désigne une
  pipeline par un masque de groupes, lit le masque qu'une image demande dans ses uniformes `Post` (plaques visibles,
  effet Canvas UI) et choisit la meilleure pipeline prête.
- **La légère d'abord, les autres à la demande.** Le moteur (`src/gpu/engine.ts`) n'attend que la pipeline légère
  (masque 0). Une plaque visible demande son groupe ; tant que la pipeline n'est pas prête, l'image prend la meilleure
  disponible (le contenu est là, l'effet manque) et le moteur est réveillé à son arrivée. Le masque demandé ne fait que
  croître : au plus quatre compilations par page. Une page dont le **premier écran** montre déjà un filtre, une
  matière ou un effet Canvas UI attend la pipeline qui l'a avant sa première image : elle ne paraît jamais sans
  l'effet. Anticipation : une plaque à moins d'un écran au-dessus ou de deux en dessous fait compiler son groupe, mais
  seulement 2 s après la première image (voir les essais écartés).
- **Plus rien n'attend sans raison.** Les `getCompilationInfo()` sont attendus ensemble ; les cinq pipelines du
  fluide aussi (elles l'étaient l'une après l'autre) ; le fluide, les atlas précalculés et les textures des photos
  partent pendant la compilation du lot au lieu d'après. La pipeline des transitions de diapo est devenue asynchrone
  (créée synchrone, elle bloquait le processus GPU environ 250 ms au démarrage) ; une transition demandée avant
  qu'elle soit prête attend l'image suivante (si sa création échoue, la diapo change sans transition plutôt que
  jamais).

**Relais DOM → GPU sans blanc.** Vérifié image par image (voir « Lisible » plus bas) : trois ruptures, toutes
corrigées.

- *Le texte se réimprimait depuis le papier vierge.* Au relais, chaque section imprimée visible (`.chapter`,
  `[data-gl-print]`) repartait de la profondeur 0, et `src/presse/diapo.ts` rejouait l'impression de la première diapo
  à l'arrivée du moteur ; chaque élément de texte rejouait aussi son entrée « encre » (0,9 à 1,5 s), et les lettres de
  l'ouverture d'`index.html` retombaient du haut de l'écran. C'était le blanc d'environ 250 ms de
  `diapo-demos.html` (et 1 à 2 s de titre absent sur `index.html`). Désormais (`relaisSansBlanc`, `engine.ts`), ce que
  le premier écran montrait en HTML part imprimé et révélé, et les lettres de l'ouverture partent posées ; ce qui
  arrive ensuite (défilement, diapo suivante, « Rejouer ») s'imprime comme avant. Sous le rideau d'entrée
  (`data-presse-intro`), rien n'était lisible : l'impression reste l'arrivée. **Changement visible** : l'impression
  d'arrivée du premier écran ne se joue plus au chargement.
- *Les photos disparaissaient le temps de leur texture* (environ 200 ms) : le moteur attend celles du premier écran,
  400 ms au plus (`ImageLayer.visibles`), et elles se chargent pendant la compilation.
- *La page descendait de 41 px sur `presse.html`* : `html.gl-on body > :not(.presse-canvas) { position: relative }`
  remettait dans le flux la pastille « Pages », fixe. La règle est passée en `:where(…)` (spécificité nulle) : un
  enfant de `<body>` déjà positionné le reste (`src/presse/presse.css`).

**Essais écartés.**

- *Compiler la pipeline complète tout de suite, en arrière-plan.* Image GPU aussi rapide, mais la première peinture
  de la page **suivante** passait de 130 à 230 ms à 1,1 à 1,3 s (tiède et chaud, mesuré deux fois) : une compilation
  de 2,5 s encore en cours quand on quitte la page retient le processus GPU que partagent les pages. D'où la
  compilation à la demande, par groupe, et l'anticipation retardée de 2 s (sans ce délai, `presse.html`, qui a des
  filtres de Paper et du givre à moins de trois écrans, retardait encore la page suivante de 200 à 300 ms).
- *Une seule constante* (léger ou complet) : remplacée par quatre groupes, chacun bien moins long à compiler que
  l'ensemble (Paper ou matières seuls : 0,3 à 1 s).

**Résultats.** Même machine et mêmes conditions que 7a (Chrome 158.0.8127.38, NVIDIA Lovelace, 1440 × 900, sans
fenêtre, latence 0), les deux constructions servies l'une après l'autre (`--dist`), 10 tours par page et par cas,
médiane / p90 en ms, 90 visites chacune : **90 images GPU, 0 erreur de page, de console, GPU ou de serveur**, avant
comme après.

| Cas · page | FCP avant | FCP après | image GPU avant | image GPU après | gain | FCP → image avant | après | pipelines avant | après |
|---|---|---|---|---|---|---|---|---|---|
| froid · index | 764 / 870 | 724 / 889 | 4460 / 4947 | **2268 / 2358** | **−49 %** | 3708 | 1377 | 3237 | 957 |
| froid · presse | 750 / 824 | 636 / 799 | 5017 / 5259 | **2372 / 2655** | **−53 %** | 4289 | 1692 | 3546 | 916 |
| froid · diapo-demos | 682 / 766 | 710 / 749 | 4062 / 4554 | **1841 / 1927** | **−55 %** | 3432 | 1111 | 3250 | 866 |
| tiède · index | 122 / 190 | 164 / 219 | 2747 / 4061 | 1348 / 1949 | −51 % | 2619 | 1182 | 2284 | 735 |
| tiède · presse | 164 / 414 | 222 / 253 | 3067 / 4699 | 1989 / 2287 | −35 % | 2903 | 1751 | 2351 | 985 |
| tiède · diapo-demos | 90 / 117 | 114 / 137 | 2945 / 3933 | 1424 / 1697 | −52 % | 2857 | 1308 | 2504 | 830 |
| chaud · index | 82 / 98 | 98 / 130 | 2722 / 3938 | 1317 / 1594 | −52 % | 2640 | 1223 | 2445 | 916 |
| chaud · presse | 100 / 118 | 138 / 165 | 2929 / 3990 | 1544 / 1850 | −47 % | 2823 | 1408 | 2411 | 1050 |
| chaud · diapo-demos | 62 / 106 | 84 / 124 | 2486 / 3770 | 1129 / 1542 | −55 % | 2426 | 1053 | 2236 | 752 |

La pipeline la plus longue est désormais `composite-leger` (0,68 à 1,05 s, contre `composite` 1,9 à 3,1 s), puis
`slide-transition` (0,27 à 0,53 s, hors du chemin critique). **FCP** : à froid, inchangée (−114 à +28 ms, dans le
bruit). Tiède et chaud, la série ci-dessus donne +16 à +58 ms à la médiane ; rejouée dans l'ordre inverse (après puis
avant, 6 tours), après ≤ avant à la médiane sur cinq lignes sur six (tiède 170 / 204 / 124 contre 186 / 218 / 124 ;
chaud 110 / 148 / 86 contre 136 / 144 / 138) : un effet de l'ordre de passage, pas un coût. Une visite tiède
d'`index.html` à 896 ms reste inexpliquée dans cette seconde série.

**Lisible** (`--lisible --n-lisible 3`, cas froid et tiède : la part de l'encre du premier écran HTML présente à
l'écran, film image par image ; médianes, cas froid) :

| Page | lisible avant → après (ms) | creux au relais avant → après | sous 50 % avant → après | stable dès avant → après (ms) |
|---|---|---|---|---|
| index | 723 → 712 | 8 % → **99 %** | 558 → **0** ms | 6585 → **712** |
| presse | 476 → 750 | 3 % → **100 %** | 3014 → **0** ms | jamais → **750** |
| diapo-demos | 252 → 189 | 1 % → **87 %** | 315 → **0** ms | 4861 → **189** |

Mêmes creux dans le cas tiède, identiques sur les trois visites de chaque cas. « Lisible » suit la FCP et ses
variations ; il ne dépend pas du GPU. Sur `diapo-demos.html`, 87 % n'est pas un blanc : la valeur est atteinte à la
première image GPU et ne bouge plus jusqu'à la fin du film (écart d'anticrénelage entre le texte GPU et le texte DOM
de référence). Captures avec `--preuves` : la dernière image avant gl-on, la première après, +250 ms, la dernière.
`--verifier` (part des pixels que le canvas ajoute à +0 / +250 / +500 / +1000 / +2000 ms) : avant 9,7 → 22,0 %
(index), 0,9 → 4,6 % (presse), 0,0 → 3,8 % (diapo-demos) ; après 22,4 % (index), 5,4 % (presse), 3,8 % (diapo-demos)
**dès +0 ms**, constants : l'image GPU relevée montre tout le contenu.

**Effets à la demande** (`node tools/essai-composition.mjs --avant <dist de 762b77b>` : un Chrome par scénario,
mouvement réduit puis ordinaire) :

| Scénario | délai de l'effet (réduit ; ordinaire) | plus long intervalle d'images après / avant (réduit ; ordinaire) | écart au rendu d'avant (réduit) |
|---|---|---|---|
| index : défiler jusqu'au filtre (Paper) | 840 ; 872 ms | 67 / 67 ; 18 / 18 ms | 0,00 % |
| index : filtre d'image (papier froissé) | 880 ; 945 ms | 6 / 6 ; 73 / 97 ms | 0,00 % |
| index : défiler jusqu'aux flammes | 929 ; 1293 ms | 79 / 61 ; 127 / 115 ms | 0,00 % |
| presse : défiler jusqu'aux filtres de Paper | 875 ; 1342 ms | 6 / 6 ; 55 / 55 ms | 0,28 % |
| presse : défiler jusqu'au givre | 891 ; 734 ms | 6 / 6 ; 55 / 37 ms | 0,28 % |
| sampler : choisir un effet Canvas UI | 1469 ; 1524 ms | 6 / 6 ; 6 / 6 ms | 0,00 % |
| sampler : Canvas UI au premier écran | 10 ; 10 ms (déjà là) | 6 / 6 ; 6 / 6 ms | 0,00 % |

Aucune erreur, avant comme après. Une fois sa pipeline arrivée, chaque effet est rendu au pixel près comme avant (les
0,28 % de `presse.html` sont la pastille « Pages », que l'ancienne règle déplaçait). Pas de saccade ajoutée : la
compilation reste hors du fil principal, et la pipeline se remplace d'une image à l'autre. Le prix : après un
**saut** jusqu'à une plaque à effet (ancre, scénarios ci-dessus), l'effet arrive 0,7 à 1,5 s après le contenu ; en
défilant, l'anticipation le compile avant.

**Contrôles.** Sur la copie de publication construite avec les fins de ligne du dépôt, Node découvre 576 tests,
dont 575 réussis et un ignoré (outil externe `unzip` absent). Sous Windows, la commande explicite avec les motifs
entre guillemets doubles est indiquée en tête du document. TypeScript et le build réussissent. Le validateur
relève 0 erreur et 453 avertissements sur 43 pages, comme avant. Les 54 modules WGSL compilent.
Les tests de `composite-plein` couvrent les décalages de `Post`, les constantes, les masques et le choix de pipeline.
Les coûts des effets ont été régénérés et vérifiés sur le build. Le tableau de la compétence a également été régénéré.

**Limites.**

- Une machine, un GPU NVIDIA, Windows, Chrome 158 sans fenêtre ; le gain tient au compilateur D3D12 du pilote.
  Ailleurs (Metal, Vulkan, GPU intégré), la pipeline complète coûte peut-être moins et le gain serait moindre ; non
  mesuré.
- Une page quittée pendant la compilation d'un groupe retarde encore la première peinture de la suivante, de la durée
  restante (0,3 à 1,5 s). L'anticipation attend 2 s pour l'éviter au chargement ; un départ juste après un défilement
  vers un effet n'est pas protégé.
- Après un saut brusque vers un effet, ou au choix d'un effet Canvas UI, l'effet manque 0,7 à 1,5 s (le contenu est
  là).
- L'impression d'arrivée du premier écran ne se joue plus au chargement (choix de continuité, réversible : l'appel de
  `relaisSansBlanc()` dans `engine.ts`, et `api?.replay()` dans `diapo.ts`).
- « Lisible » compte l'encre du HTML de référence à un pixel près : il ne dit rien de la netteté ni des couleurs, et
  une mise en page qui diffère entre la page sans WebGPU et la page avec (c'est ce qui a montré le saut de 41 px)
  compte comme de l'encre absente. Trois visites par cas.

---

### 7c — Une composition écrite à la mesure de la page (2026-12-24)

La note 7b supposait qu'une constante `override` à faux écarte le code de son groupe. Ce n'est vrai qu'à la fin : le
compilateur du pilote lit et déroule d'abord tout. Temps de calcul de la composition légère, une pipeline à la fois
(Chrome, D3D12) : 616 ms ; 272 ms si les quatre gros groupes manquent au texte ; 45 ms si les petits effets manquent aussi.

- `composite(masque)` (`src/gpu/wgsl.ts`) remplace les constantes : un groupe absent n'est pas écrit. Trois petits
  groupes s'ajoutent aux quatre gros : impression des chapitres, trame, effets rares (poussière, froissé, déchirures,
  écran du sommaire, vision simulée, grille). `COMPOSITE` reste le module complet, pour les outils.
- `elaguer` retire aussi les fonctions jamais appelées et les commentaires : le processus GPU relit tout le texte à chaque
  module sans rien afficher pendant ce temps (20 ms avant, 2 à 5 ms pour les petites variantes, 13 ms pour la plus grosse mesurée).
- La première image attend une pipeline qui n'a que les petits groupes visibles en arrivant. Les autres petits se
  compilent 2 s après elle, ou dès qu'une image les demande ; un gros groupe emporte tous les petits.
- Arrivée de la scène (`gl-on`), médianes avant et après en alternance : accueil 1105 → 803 ms, `presse.html` 1068 → 760,
  `sampler.html` 1152 → 837. Programme inconnu du pilote (toute première visite) : 1330 → 587 ms de compilation.
- Preuve : `tools/essai-composition.mjs --avant`, sept scénarios en mouvement réduit, 0,00 % de pixels changés.

## Lot 8 — Repli HTML : sans WebGPU, échec, perte du GPU, reprise (2026-12-01)

**Objet.** Vérifier dans un vrai navigateur ce que promet Presse (`AGENTS.md`, `PRESSE.md`) : sans WebGPU, la page
reste son HTML, lisible et utilisable ; un démarrage qui échoue la laisse telle quelle ; une perte du GPU après une
première image la rend aussitôt à son HTML ; une reprise, quand le moteur la permet, rend vraiment l'image. Jusqu'ici, seuls
`src/presse/cycle-moteur.test.ts` et `perte-gpu.test.ts` le vérifiaient, sous Node, avec de faux moteurs ; aucun essai
ne chargeait la page.

**Commande.** `npm run build && npm run essai:repli` (`tools/essai-repli-html.mjs`), options `--crash-gpu` (perte
réelle, voir plus bas), `--pages`, `--scenarios`, `--preuves dossier` (captures), `--json fichier`, `--dist dossier`
(une autre construction), `--canal`, `--fenetre`. Code de sortie 1 dès qu'un contrôle échoue, avec la liste des
contrôles en échec. Durée : environ 2 min, 2 min 20 s avec `--crash-gpu`. Elle sert `dist/` (même serveur que
`essai-composition.mjs`) au Chrome installé, jamais au Chromium fourni, en mouvement réduit (l'heure des shaders est
figée : deux images se comparent au pixel près), 1440 × 900, DPR 1.

**Pages.** `index.html` (son propre démarrage, `src/main.ts`), `presse.html` (`presseFromHtml()` et ses composants
`<x-…>` sur un second device, `src/components/device.ts`), `diapo-demos.html` (`presseFromHtml()` et le diaporama, ses
transitions à deux images). Les trois pages de 7a et 7b : les deux points d'entrée du moteur, le device partagé des
composants, un diaporama sans lien mais au clavier.

**Ce qui est provoqué.** Une sonde posée avant tout script de la page (`addInitScript`) :

| Scénario | Ce que fait la sonde | Réel ou simulé |
|---|---|---|
| `sans-webgpu` | `navigator.gpu` retiré | simulé : la page ne voit jamais WebGPU |
| `adaptateur-nul` | `requestAdapter()` rend `null` | simulé : GPU sur liste noire, pilote absent |
| `echec-pipeline` | la pipeline `composite-leger` est refusée (`GPUPipelineError`) | simulé : le démarrage échoue après l'obtention du device, pendant la compilation asynchrone |
| `echec-groupe` | les pipelines `composite-<masque>` (groupes d'effets du lot 7b) sont refusées, puis la page défile jusqu'à une plaque à effet | simulé |
| `perte-init` | le device du moteur est perdu 30 ms après sa première pipeline demandée | simulé : perte pendant la compilation |
| `perte` | après la première image, tous les devices de la page (moteur et composants) perdus ; la relance du moteur retenue le temps des contrôles HTML, puis relâchée ; puis une seconde perte | simulé |
| `crash-gpu` (`--crash-gpu`) | `Browser.crashGpuProcess` (protocole DevTools) tue le processus GPU de Chrome | **réel** : Chrome perd chaque device de la page (« A valid external Instance reference no longer exists. ») puis en redonne un neuf |

Une perte simulée tient la promesse `device.lost` de la page avec `{ reason: "unknown" }` (ce que donne un pilote
réinitialisé), puis détruit le vrai device : il ne rend plus rien et ignore ses appels, comme un device perdu. C'est
le chemin des pages (la promesse) et l'état du GPU (inutilisable) ; ce n'est pas le moment exact où le pilote lâche,
qui peut tomber au milieu d'une soumission. `chrome://gpucrash` n'est pas ouvrable depuis Playwright
(`net::ERR_ABORTED`) ; d'où le protocole DevTools. Après quelques plantages du processus GPU, Chrome coupe
l'accélération pour toute la session : chaque `crash-gpu` a son propre Chrome (vu : le troisième plantage dans un même
Chrome laissait la page au HTML, sans adaptateur).

**Ce qui est vérifié.** D'abord une référence par page, sans WebGPU, 3 s sans bouger le pointeur : l'encre du premier
écran (la mesure « lisible » de 7b : pixels qui s'écartent du fond, retrouvés à un pixel près) et l'ordre de focus
au clavier.

- *HTML* : pas de `html.gl-on`, canvas du moteur non affiché ; encre ≥ 90 % de la référence ; images du premier écran
  chargées, d'opacité ≥ 0,5 ; le premier lien ou bouton au premier écran atteint au pointeur (`elementFromPoint`) ;
  Tab, huit fois depuis le haut de la page : même ordre de focus que la référence, chaque élément focalisé visible et
  non recouvert ; dans les états définitifs (sans WebGPU, échec, seconde perte), un lien interne suivi jusqu'à la
  page suivante, ou → qui change de diapo.
- *GPU* : `gl-on`, canvas affiché ; encre ≥ 80 % ; le canvas ajoute au moins 1 % des pixels de l'écran (masqué un
  instant, comme `--verifier` de 7a) ; le moteur rend encore après un mouvement du pointeur ; mêmes contrôles de focus.
- *Perte et reprise* : `gl-on` retirée deux images après la perte ; à la reprise, encre ≥ 80 % dès la deuxième image
  après `gl-on` (relais sans blanc) et l'image à moins de 3 % de pixels de celle d'avant la perte ; après la seconde
  perte, la page reste au HTML, deux devices du moteur demandés en tout.
- *Ressources* : un seul device du moteur vivant (aucun après un échec ou une seconde perte) ; aucune image rendue
  sur un device perdu ou détruit (une étape de rendu dont la cible est la texture du canvas : c'est une double boucle) ;
  écouteurs de `window`, `document`, `<html>` et `document.fonts`, intervalles, observateurs et canvas revenus à leur
  nombre d'avant la perte (pas d'effet monté deux fois ; `veille` et `vigie`, que la cadence branche et débranche,
  hors du compte) ; composants montés (`__presse.mounted()`) en même nombre ; aucune erreur de page, de console ni
  promesse rejetée sans gestionnaire.

**Défauts trouvés, tous corrigés** (constatés sur la construction de `090c671`) :

1. **La reprise ne rendait jamais, sur aucune page.** `src/gpu/engine.ts` ne créait ses cibles de rendu (`scene`,
   bloom) qu'au changement de taille du canvas. Un moteur relancé reprend le canvas du moteur perdu, déjà à la bonne
   taille : `scene` restait nulle et chaque image levait `TypeError: Cannot read properties of null (reading
   'createView')`. La page revenait en `gl-on`, le texte DOM transparent, sur un canvas vide : encre du premier écran
   2,9 % (`index`), 14,4 % (`presse`), 1,5 % (`diapo-demos`) après une perte simulée comme après un vrai plantage du
   processus GPU. Une perte réelle laissait donc la page blanche. Correction : `!scene` force la création des cibles.
2. **`index.html` restait en `gl-on` pendant la reprise, et pouvait tourner deux fois.** `src/main.ts` avait sa
   propre reprise : à la perte, le moteur était détruit, mais `gl-on` restait posée jusqu'à la relance (texte
   transparent, images à opacité 0, canvas figé). Une perte pendant le démarrage (moteur pas encore rendu) laissait le
   moteur perdu allumer la page, puis tourner à côté du suivant : 278 images rendues sur le device perdu en 2,5 s.
   Correction : `main.ts` passe par `cycleMoteur` (`src/presse/cycle-moteur.ts`), comme les pages Presse ; chaque
   démarrage (premier, « Réessayer WebGPU », fin des couleurs forcées) a son cycle, le précédent est détruit, et un
   moteur qu'il créait encore l'est à son arrivée.
3. **Écouteurs du pointeur jamais retirés.** `createEngine` en posait six (`pointermove` ×3, `pointerdown` ×2,
   `pointerleave`) que `destroy()` oubliait : chaque reprise en ajoutait un jeu (63 → 69 écouteurs sur `index`).
   Correction : un `AbortController` défait par `destroy()`.
4. **Device gardé après un démarrage en échec.** Une pipeline refusée faisait lever `createEngine` sans détruire le
   device obtenu (vivant jusqu'au ramasse-miettes, avec ses pipelines et ses textures). Correction : `createEngine`
   obtient le device puis appelle `monter()`, qui porte le corps du moteur, inchangé ; un échec détruit le device.
5. **`diapo-demos.html` : liens du menu invisibles au focus clavier.** Le menu de sortie, retiré après 2 s sans
   pointeur, revenait au focus par un fondu de 0,35 s, une animation déclenchée par le clavier (règle 4 d'`AGENTS.md`) :
   le lien focalisé restait invisible pendant le fondu, avec ou sans WebGPU. Correction (`src/presse/diapo.css`) :
   `.diapo-menu:has(:focus-visible) { transition: none }`.

**Résultats** (Chrome 158.0.8127.38, Windows 11, NVIDIA Lovelace, adaptateur matériel, sans fenêtre ; une visite par
scénario ; encre : part de l'encre de la référence, `+` : pixels que le canvas ajoute) :

| Page · scénario | `090c671` | après |
|---|---|---|
| index · sans-webgpu, adaptateur-nul | ok (HTML 100 / 99,9 %) | ok (HTML 100 / 99,9 %) |
| index · echec-pipeline | **échec** : device du moteur gardé | ok (HTML 99,9 %) |
| index · echec-groupe | ok (GPU 99,6 %, +22,4 %, 1 refus) | ok (GPU 99,6 %, +22,4 %, 1 refus) |
| index · perte-init | **échec** : 278 images sur le device perdu, `TypeError` | ok (GPU 99,7 %, +22,4 %) |
| index · perte | **échec** : `gl-on` gardée après la perte, images à opacité 0 ; reprise 2,9 %, +0 % ; écouteurs 63 → 69 | ok : HTML 99,9 %, relais 99,7 %, reprise 99,7 %, +22,4 %, écart 0,0 % |
| index · crash-gpu | **échec** : 2,9 %, +0 %, une erreur par image | ok : GPU revenu, 99,7 %, +22,4 % |
| presse · sans-webgpu, adaptateur-nul | ok (HTML 100 %) | ok (HTML 100 %) |
| presse · echec-pipeline | **échec** : device du moteur gardé | ok (HTML 100 %) |
| presse · echec-groupe | ok (GPU 100 %, +5,5 %, 2 refus) | ok (GPU 100 %, +5,5 %, 2 refus) |
| presse · perte-init | ok | ok (GPU 100 %, +5,5 %) |
| presse · perte | **échec** : reprise 14,4 %, +0,5 % ; écouteurs 141 → 147 | ok : HTML 100 %, relais 100 %, reprise 100 %, +5,5 %, écart 0,0 % |
| presse · crash-gpu (moteur et composants perdus) | **échec** : 14,4 %, +0,5 % | ok : GPU revenu, 100 %, +5,5 % |
| diapo-demos · sans-webgpu, adaptateur-nul | **échec** : menu invisible au focus | ok (HTML 100 %) |
| diapo-demos · echec-pipeline | **échec** : menu invisible au focus, device gardé | ok (HTML 100 %) |
| diapo-demos · echec-groupe | ok (aucune plaque à effet : 0 refus) | ok (GPU 100 %, +3,8 %) |
| diapo-demos · perte-init | ok | ok (GPU 100 %, +3,8 %) |
| diapo-demos · perte | **échec** : reprise 1,5 %, +0 % ; écouteurs 62 → 68 | ok : HTML 100 %, relais 100 %, reprise 100 %, +3,8 %, écart 0,0 % |
| diapo-demos · crash-gpu | **échec** : 1,5 %, +0 % | ok : GPU revenu, 100 %, +3,8 % |

Sur toutes les lignes « après » : même ordre de focus qu'en HTML seul (8 éléments sur `index` et `presse`, 3 sur
`diapo-demos`, qui boucle), élément focalisé visible et libre, un device du moteur vivant ou aucun selon l'état, aucune
image rendue par un moteur mort, écouteurs, intervalles, observateurs, canvas et composants revenus à leur nombre,
aucune erreur de page. Sur `090c671`, la commande sort en erreur (1511 contrôles en échec, la plupart les erreurs
répétées à chaque image du défaut 1).

**Risques du lot 7b couverts.** *Compilation asynchrone* : la pipeline légère refusée laisse la page au HTML et rend le
device (`echec-pipeline`) ; un groupe d'effets refusé laisse l'image légère, sans erreur de page ni nouvelle demande
pour le même masque (`echec-groupe` : 1 refus sur `index`, 2 sur `presse`, deux masques) ; une perte pendant la
compilation des pipelines donne une relance et un seul moteur (`perte-init`) ; aucun scénario ne laisse de promesse
rejetée sans gestionnaire. *Relais HTML ⇄ GPU* : le retour au HTML est complet (encre 100 % de la
référence, à 0,1 % près sur `index`), et `relaisSansBlanc` se rejoue à la reprise : la première image du moteur
relancé a déjà le contenu (encre au relais 99,7 à 100 %).

**Limites.**

- Une machine, un GPU NVIDIA, Windows, Chrome 158 sans fenêtre, une taille d'écran ; ni Firefox, ni Safari, ni
  mobile (où la perte vient surtout d'un onglet longtemps en arrière-plan : la relance attend que la page soit
  visible, testé sous Node seulement).
- Les pertes sont simulées, sauf `--crash-gpu`. Une réinitialisation du pilote (TDR de Windows) n'est pas provoquée :
  il faudrait les droits de l'administrateur et elle touche toute la machine.
- La relance retenue (`perte`) est un artifice de l'essai : elle laisse le temps des contrôles HTML. Sans elle, la
  page reste au HTML 0,4 s plus le démarrage du moteur (environ 1,5 s, voir 7b).
- Le premier écran seulement, en haut de page ; huit appuis sur Tab ; le relais à la reprise est relevé sur une
  capture, deux images après `gl-on`, pas sur un film image par image comme `--lisible` de 7b.
- Pas de lecteur d'écran : l'arbre d'accessibilité n'est pas comparé (la règle 5 le garde : les modules ne changent ni
  rôle, ni nom).
- Les composants de `presse.html` sont comptés (montés, canvas), pas leurs pixels ; `html-in-canvas` (leçon 10.1
  d'`index.html`) n'est pas regardé.

**Contrôles.** `npx tsc --noEmit -p .` et `npm run build` réussissent. `npm run valider` : 0 erreur, 453
avertissements sur 43 pages, comme avant. Tests sous Windows, commande à guillemets doubles : dans la copie de travail
(fins de ligne CRLF), 576 tests découverts, 573 réussis, 3 en échec, tous de référence (`090c671` les a aussi) : les
empreintes de l'export de diapo et le diff d'`ajouterEffetAPage`, faussés par les fins de ligne CRLF, et le test
`unzip`, que l'`unzip` de Git Bash fait échouer (noms UTF-8). Sur une copie aux fins de ligne du dépôt (LF),
construite, sous PowerShell : 576 découverts, **573 réussis, 0 échec, 3 ignorés** (`unzip` et `patch` absents). Aucun
effet ni WGSL modifié : ni `mesurer:effets`, ni `skill:tableau`, ni `gpu:verifier` relancés.

---

## Hors périmètre

- Rendu dans un worker (`OffscreenCanvas`) : le moteur lit le DOM à chaque image ; à reconsidérer après 1b.
- Un graphe de scène, un langage de shaders en TypeScript, un routeur à la place du navigateur.
- Toute dépendance d'exécution nouvelle.
