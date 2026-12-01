# Presse — feuille de route du framework (moteur, mouvement, plateforme)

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
| 5 | Texte : découpage, mesure, vectoriel | GSAP SplitText, Pretext, Slug | — | étude seulement |
| 6 | États explicites pour Folio | Rive | faible | facultatif |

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

## Lot 6 — États explicites pour Folio (facultatif)

Folio tient son état dans des drapeaux (`bascule`, `voiles`, `geste`, `rappel`, `finMolette`). Une petite machine à
états (repos, glisse, lancer, dissolution, révélateur) rendrait les interruptions lisibles. À ne faire que si un
nouveau défaut d'interruption apparaît : aujourd'hui le test Chrome les couvre.

---

## Hors périmètre

- Rendu dans un worker (`OffscreenCanvas`) : le moteur lit le DOM à chaque image ; à reconsidérer après 1b.
- Un graphe de scène, un langage de shaders en TypeScript, un routeur à la place du navigateur.
- Toute dépendance d'exécution nouvelle.
