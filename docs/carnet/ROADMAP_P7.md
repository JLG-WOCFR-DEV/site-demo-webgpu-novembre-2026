# Carnet — P7 « un carnet qu'on a envie d'ouvrir » : feuille de route d'exécution

Rédigée le 10 novembre 2026 à partir du bilan des vues (captures ordinateur et Pixel 7).
Destinataire : l'agent qui exécute (Opus). Ce document se suffit : contexte, contraintes, lots, critères
de sortie, tests, ordre. Quand un point est marqué **à vérifier**, lis le fichier cité avant d'écrire.

Constat : le moteur est solide (core CRDT, stockage, sauvegardes, recherche, stylet), mais la page est
nue, l'interface mange l'écran du téléphone, le Mois est une liste, l'Année est grise, les pages vides
sont mortes et presque rien ne bouge quand on navigue. P7 corrige cela sans toucher aux garanties.

---

## 0. Mode d'emploi

### 0.1 Règles de travail (inchangées)

- Dépôt `JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026`, branche `carnet/v0`. **Jamais `main`.**
- Un lot = un ou plusieurs commits, poussés ; message en français, « Carnet P7-Ln : … ».
- Après chaque lot : `git pull --ff-only` sur le Mac (`~/mnt/Bullet-Journal/carnet`), une ligne dans
  `~/mnt/Bullet-Journal/CLAUDE.md`, cases cochées ici, artefact « Carnet sur Presse » republié
  (https://claude.ai/artifact/WsJ2U8Sd3kRA4WfQ1dJcDD ; ne publier que les fichiers changés, `null` pour
  les fichiers `dist/assets` disparus), compte rendu en français, dense, avec ce qui n'a pas été vérifié.
- Ne pas réécrire ce qui marche. Lire le fichier avant de le modifier. Pas de dépendance npm nouvelle
  sans raison écrite dans le commit (le poids du premier chargement compte).

### 0.2 Commandes

```
npm test                         # node --test, src/**/*.test.ts (73 tests au départ)
npx tsc --noEmit -p .
npm run build && npx vite preview --port 4317 --strictPort --host 127.0.0.1 &   # lancer en arrière-plan
node tools/carnet-e2e.mjs        # 19 étapes au départ ; E2E_FULL=1 pour le message complet
cargo fmt --all --check && cargo clippy -p carnet-core -p carnet-wasm -- -D warnings
cargo test -p carnet-core --release
./tools/carnet-wasm.sh           # après tout changement de crate ; commiter src/carnet/wasm/
```

Pièges connus : le serveur de prévisualisation meurt au bout d'un moment (le relancer) ; Playwright
n'est résolu que depuis le dépôt (scripts de capture sous `tools/`, à supprimer ensuite) ; Chromium :
`/opt/pw-browsers/chromium-*/chrome-linux64/chrome` ; WebGPU logiciel pour les captures du rendu GPU :
`--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=swiftshader --use-vulkan=swiftshader
--use-webgpu-adapter=swiftshader` ; `node --experimental-strip-types` refuse les « parameter
properties » TypeScript ; la cible wasm se construit avec `RUSTC_BOOTSTRAP=1 -Zbuild-std` (le script le fait).

### 0.3 Définition de « fait » (chaque lot)

1. `npm test`, `tsc`, e2e complet verts ; si une crate change : fmt, clippy, tests Rust, wasm reconstruit.
2. Au moins une étape e2e nouvelle par fonction visible, et l'audit axe étendu aux nouveaux écrans
   (clair et sombre).
3. Captures ordinateur (1280 × 860) et Pixel 7, **regardées** : pas de débordement horizontal, pas de
   texte masqué, contraste tenu en sombre.
4. Mouvement réduit : état final immédiat, aucune animation ; vérifié par un test (`emulateMedia`).
5. Sans WebGPU : tout fonctionne, la page reste son HTML.
6. Pas de régression de poids : noter la taille gzip de `dist/assets/carnet-*.js` et `pwa-*.css`
   avant / après dans le commit ; au-delà de +15 Ko gzip par lot, charger à la demande (`import()`).

---

## 1. Contraintes d'architecture à respecter

1. **Le canvas est dessous, le DOM dessus.** presse-rs peint le papier et les lettres des éléments
   `data-gl-text` ; le DOM porte grille, puces, commandes. Un fond opaque posé au-dessus masque
   l'encre : tout décor au-dessus du texte est transparent, ou en `mix-blend-mode: multiply`
   (clair) / `screen` (sombre). Tout élément purement décoratif porte `data-gl-ignore` et `aria-hidden`.
2. **presse-rs ne rend que le texte, le papier et la lumière** (`crates/presse-web/src/lib.rs` : pas de
   quads, pas de transitions). Les animations de P7 sont donc **DOM / CSS / SVG / Web Animations**.
   Exception possible : L4.6 (pli dans `post.wgsl`), optionnelle, après mesure.
3. **Les lettres suivent la mise en page du DOM** à la relecture (`relayout`, `engine.wake()`). Une
   transformation CSS sur un bloc de texte ne déplace pas ses lettres GPU : pour animer une page
   entière, on la **couvre** (feuille opaque couleur papier) pendant l'échange, on ne la transforme pas.
4. **État dans le carnet, pas dans le navigateur**, dès que cela doit survivre à une restauration ou
   suivre l'utilisateur (thème choisi, style de titres, rubans, clé des puces). Les réglages d'appareil
   (stylet, lumière) restent en `localStorage`.
5. **Décor posé = page graphique** (`crates/carnet-core/src/page.rs`, un document par bloc, clé
   `data-block`). Tout nouvel objet posé (washi, bannière) est un type d'objet de page, pas un nouveau
   stockage.
6. **Jetons** : durées et courbes de `src/presse/tokens.ts` (`DUR` 240 / 520 / 900 / 1400 ms,
   `EASE.out`, `EASE.inOut`, `--ease-spring`). Couleurs par variables CSS (`--paper`, `--ink`,
   `--accent`, palettes de saison de `stickers.ts`). Pas de couleur en dur hors des tables de thème.
7. **Accessibilité** : chaque geste a un équivalent clavier ; cibles tactiles ≥ 44 px ; noms accessibles ;
   repères (`main`, `nav`, `aside`) ; l'audit axe reste à zéro violation.
8. **Dessins originaux uniquement** (SVG écrits pour Carnet, comme `stickers.ts`). Aucune police, icône
   ou illustration tierce sans licence vérifiée ; aucun personnage ou marque.

---

## 2. Lots

Après J1 (L0–L2), la revue L6.1, le bilan L6.2, la gratitude L6.3, la clé L6.4 et les rubans L6.5 ont été réalisés. La recette téléphone et un cycle de 30 jours orienteront la suite ([ordre révisé](ROADMAP_NOTION.md#12-ordre-et-critères-de-sortie-révision-du-29-novembre-2026)).
Charge indicative en sessions de travail d'agent (une session ≈ un lot moyen).

### L0 — Socle : préférences dans le carnet (0,5 session)

**But** : un seul changement Rust pour tous les réglages de P7.

- [x] `crates/carnet-core/src/prefs.rs` : `meta.prefs` (`Y.Map` clé → chaîne, dernière écriture gagne).
      `set_pref(key, Option<&str>)` (None retire), `pref(key) -> Option<String>`, `prefs() -> Vec<(String, String)>`.
      Clés ≤ 64 caractères `[a-z0-9:._-]`, valeurs ≤ 2 000 caractères ; sinon `Error::Invalid`.
      Ajout pur : **pas d'incrément de `SCHEMA`** (à vérifier contre la règle de `notebook.rs` l. 172).
- [x] `crates/carnet-wasm` : `setPref`, `pref`, `prefs` ; types dans `src/carnet/core.ts`.
- [x] `src/carnet/prefs.ts` : lecture typée avec valeurs par défaut, `onPrefs(cb)` rappelé après chaque
      `draw()` si une préférence a changé (autre onglet, restauration).
- [x] Tests Rust (convergence de deux répliques, bornes), test JS (défauts, valeur inconnue ignorée).
- [x] La sauvegarde / restauration et les versions emportent `meta.prefs` (vérifier par un test e2e :
      poser une préférence, version, effacer, revenir).

Clés réservées par les lots suivants : `theme:<AAAA-MM>`, `titres`, `fond`, `encre`, `ecriture`,
`mois.vue`, `annee.vue`, `rubans`, `cle`, `suivi:<id>.forme`, `nav.aide`.

### L1 — Ménage d'interface et carnet d'exemple vivant (1 session)

**But** : la première impression. Sur téléphone, la première ligne du jour visible sans défiler.

**L1.1 Barre du téléphone** (`carnet.html`, `style.css`, `main.ts`)
- [x] ≤ 600 px : l'en-tête ne garde que le titre de la page (le `h1` actuel, réduit à 28 px) et
      `‹ Aujourd'hui ›`. « Carnet · v0 · sur Presse » disparaît de l'écran (reste dans Réglages).
- [x] Barre basse fixe `nav.cn-tab` (au-dessus de `env(safe-area-inset-bottom)`), 5 entrées avec icône
      SVG 24 px + libellé 11 px : **Jour, Semaine, Mois, Année, Plus**. « Plus » ouvre une feuille basse
      (`role="dialog"`, piège à focus, Échap) : Collections, Rechercher, Autocollants, Dessiner, Photos,
      Réglages. Vue active : `aria-current="page"`.
- [x] Bouton flottant « + » (56 px, bas droite, au-dessus de la barre) : met le focus dans le champ
      « ajouter une ligne » du jour courant (vue Jour d'aujourd'hui si l'on est ailleurs).
- [x] En mode Dessin ou planche ouverte : la barre basse et le « + » se masquent (la barre de dessin
      prend la place).
- [x] ≥ 601 px : rien ne change, sauf les points L1.2 et L1.3.

**L1.2 Panneau Réglages** (nouveau `src/carnet/settings.ts`, chargé à la demande)
- [x] Bouton « Réglages » (icône engrenage) dans l'en-tête ; `aside` latéral (ordinateur) ou feuille
      basse (téléphone). Sections : **Apparence** (L2, L3 y ajoutent leurs choix), **Écriture** (questions
      du jour, saisie rapide : rappel des signes), **Sauvegardes** (Exporter, Versions, Importer, dossier),
      **Agenda et météo** (import .ics, météo), **Appareil** (lumière de l'heure, stylet partout, état
      GPU, « Enregistré »), **À propos** (version, liens banc et recette, « Recharger l'exemple »).
- [x] Le pied de page ne garde que l'état d'enregistrement (`#cn-save`) et, sur ordinateur, le rappel
      de saisie. Les `id` existants (`#cn-backup`, `#cn-versions`, `#cn-restore`, `#cn-ics`, `#cn-meteo`,
      `#cn-light`, `#cn-prompts`, `#cn-reseed`) sont **conservés** sur les nouveaux boutons : l'e2e et
      `main.ts` s'y accrochent. Adapter l'e2e (ouvrir Réglages avant de cliquer).
- [x] Bandeau « Carnet d'exemple » : une ligne compacte, refermable (préférence d'appareil), avec
      « Vider le carnet » ; sur téléphone, sous le titre, 1 ligne.

**L1.3 Carnet d'exemple décoré** (`src/carnet/model.ts` `seed`, plus un `seedDecor(pages)` appelé après)
- [x] Jour courant : 2 autocollants de saison, 1 trait de surligneur sous une ligne, un petit dessin
      (un cœur ou une étoile en encre, points codés en dur, pression variable).
- [x] Semaine : 1 autocollant « activité » sur le jour de la course, 1 photo absente (ne pas embarquer
      d'image).
- [x] Suivis : « Boire 1,5 l » coché 5 jours sur 7, « Lire 20 minutes » 3 jours ; humeur notée sur les
      6 derniers jours (valeurs variées).
- [x] Mois précédent : 8 à 10 entrées réparties, pour que l'Année ne soit pas vide.
- [x] Tout est déterministe par rapport à « aujourd'hui » (tests reproductibles).

**L1.4 Pages vides habitées** (`view.ts`, `style.css`)
- [x] Un jour sans entrée, à venir : une seule ligne discrète « + ajouter une ligne » (déjà là), **et**
      le bloc se réduit (hauteur mini 3 lignes au lieu de 5) pour laisser la place aux jours remplis.
- [x] Un jour passé sans entrée : mention au crayon « rien de noté » (pas un champ), cliquable pour
      écrire quand même.
- [x] Première ouverture d'un carnet vide : dans la page de droite, un encart au crayon de trois lignes
      (« Écris une ligne. », « Le stylet écrit partout. », « Autocollants et thèmes : Plus → Réglages. »),
      écartable (`nav.aide`).

**Tests** : e2e Pixel 7 — la première ligne du jour est dans la fenêtre sans défiler
(`getBoundingClientRect().top < innerHeight - 120`) ; chaque entrée de la barre basse change de vue ;
feuille « Plus » au clavier ; axe sur Réglages et la feuille. Ordinateur : le pied de page ne contient
plus de lien technique.

**Sortie** : capture Pixel 7 où l'en-tête occupe < 22 % de la hauteur ; l'exemple montre autocollants,
dessin, suivis colorés.

### L2 — Thème du mois (1,5 session)

**But** : chaque mois a sa palette, son motif et sa page de garde, comme la « cover page » d'un bujo.

**L2.1 Table des thèmes** (nouveau `src/carnet/themes.ts`, pur, testé)

| Mois | id | Accent | Seconde | Rehaut | Motif d'en-tête (SVG original) | Bordure de marge |
| --- | --- | --- | --- | --- | --- | --- |
| janvier | givre | #6f93b8 | #dfe9f0 | #b8c7d3 | flocons, branche nue | cristaux |
| février | camelia | #b4566b | #f2c9d0 | #7a8f6a | camélia, enveloppe | petits cœurs au trait |
| mars | bourgeon | #6f9c5b | #e9e2a6 | #c58a9a | bourgeons, giboulée | pousses |
| avril | cerisier | #d98aa0 | #f6dfe5 | #8cab7a | branche en fleurs | pétales |
| mai | muguet | #5f9a72 | #f2f0e2 | #e3c15a | muguet, coccinelle | clochettes |
| juin | cerise | #c8483f | #f4d9a0 | #4f8f6a | cerises, soleil | feuilles |
| juillet | ocean | #2f8fa3 | #f1d58a | #ef7f5e | vague, coquillage | écume |
| août | tournesol | #e0a52c | #7a5a2e | #5d8f4f | tournesol, épi | graines |
| septembre | rentree | #b5652f | #e7c98a | #5b6f8f | crayons, feuille de vigne | carreaux d'écolier |
| octobre | citrouille | #c96a2b | #5b3a52 | #e0b23a | citrouille, champignon | feuilles mortes |
| novembre | brume | #8b5a3c | #c9b79a | #6d7f86 | parapluie, feuilles | gouttes |
| décembre | sapin | #2f6b52 | #b23a3a | #e6c56a | sapin, étoile | guirlande |

- [x] Chaque thème : `{ id, name, accent, second, glow, sombre: { accent, second, glow }, header: svg,
      border: svg-pattern, corner: svg }`. Contraste : `accent` sur `--paper` ≥ 4,5:1 en clair **et** sa
      variante sombre sur le papier sombre (test unitaire qui calcule le rapport pour les 12 × 2).
- [x] `themeFor(month, prefs)` : préférence `theme:<AAAA-MM>` sinon le thème du mois civil ;
      valeur `aucun` = le carnet neutre actuel.
- [x] Application : `main.ts` pose `data-theme-month` sur `#spread` et les variables `--accent`,
      `--theme-2`, `--theme-3` **sur `#spread` seulement** (l'en-tête et les panneaux gardent l'accent
      de base). La vue Semaine à cheval sur deux mois prend le mois du jeudi (règle ISO).

**L2.2 Page de garde du mois** (`view.ts` `monthPage`, `style.css`)
- [x] En tête de la page de droite de la vue Mois : bandeau de 120 px (88 px au téléphone) avec le motif
      d'en-tête, le nom du mois en grand (Newsreader, 56 px) et une ligne libre « intention du mois »
      (entrée normale, note, place `month:<AAAA-MM>` avec `day: null`, marquée `idea` — pas de champ
      nouveau dans le core ; la première note « idée » de la page du mois s'affiche là).
- [x] Motifs : SVG au trait (`stroke: var(--ink)`, aplats en variables de thème), 12 dessins originaux,
      ≤ 1,5 Ko chacun, dans `themes.ts`. Chargés avec le module (pas d'image externe).
- [x] Bordure de marge : motif répété sur 14 px le long du bord extérieur des deux pages, opacité 0,5 ;
      absent sous 600 px.

**L2.3 Choisir** (Réglages → Apparence)
- [x] « Thème de ce mois » : 12 pastilles + « Aucun » + « Automatique » ; aperçu immédiat ; écrit
      `theme:<AAAA-MM>` (ou retire la clé).
- [x] Le sélecteur de saison de la planche d'autocollants prend par défaut la palette du thème courant.

**L2.4 Animation d'entrée** (une fois par ouverture du mois, pas à chaque rendu)
- [x] Le motif d'en-tête se **dessine** : `stroke-dasharray` / `pathLength="1"`, 900 ms `EASE.out`,
      tracés décalés de 60 ms ; puis les aplats montent en opacité (240 ms).
- [x] Mouvement réduit : motif posé d'emblée.

**Tests** : unitaires (12 thèmes complets, contrastes, règle du jeudi, préférence inconnue → auto) ;
e2e (changer de thème, recharger : conservé ; version / retour : conservé) ; axe sur la vue Mois des
12 thèmes en clair et sombre (boucle `?mois=AAAA-MM`, paramètre à ajouter s'il n'existe pas — à vérifier
dans `main.ts`).

**Sortie** : planche de captures des 12 pages de garde, clair et sombre, dans `docs/carnet/p7-themes.png`.

#### Jalon J1 (L0–L2) — fait le 11 novembre 2026

- Mesures : e2e 25 étapes (dont axe sur les 12 pages de garde, clair et sombre), 80 tests JS, tests Rust ;
  `carnet-*.js` gzip 50,7 → 57,3 Ko (L1 +2,1, L2 +4,5) ; `pwa-*.css` 8,4 Ko.
- Écarts assumés : pas de « photo absente » dans l'exemple (le cadre vide ressemble à une panne) ;
  Réglages en HTML statique et non chargés à la demande (les `id` restent branchés, coût < 1 Ko) ;
  barre basse en `aria-pressed` comme l'en-tête (boutons, pas des liens) ; « rien de noté » est le
  texte d'attente du champ ; la planche prend la **saison** du thème (les autocollants ont 4 palettes,
  pas 12) ; le nom du mois de la page de garde est en DOM (pas d'atlas pour 56 px).
- Corrigé au passage : le tableau des suivis élargissait la page du téléphone ; le test de débordement
  le masquait (il comparait à `innerWidth`). Il compare maintenant à la largeur de l'écran.
- Téléphone, une colonne : la page de garde ouvre le mois, avant le calendrier.
- Non vérifié sur un vrai téléphone.

### L3 — Titres dessinés, surlignage, washi (1,5 session)

**L3.1 Styles de titres** (`view.ts` en-têtes de jour `.cn-dhead` et libellés de section, `style.css`)
- [ ] Préférence `titres` : `sobre` (actuel, défaut), `banniere` (ruban à deux pointes derrière le nom
      du jour), `cadre` (rectangle à coins arrondis tracé à la main), `souligne` (double trait ondulé),
      `pastille` (numéro du jour dans un rond plein couleur thème), `etiquette` (étiquette à œillet).
- [ ] Chaque style = un SVG de fond étirable (`preserveAspectRatio="none"` pour le corps, extrémités
      fixes) placé **derrière** le libellé du jour, en couleurs de thème. Le libellé du jour est du DOM
      (pas `data-gl-text` — à vérifier dans `dayBlock`) : un fond opaque derrière lui est donc permis,
      tant qu'il ne recouvre aucune ligne d'entrée.
- [ ] Irrégularité stable par jour (même graine FNV que `strike()` dans `view.ts`) : deux jours n'ont
      pas exactement le même tracé.
- [ ] Aujourd'hui : le style choisi, en accent plein ; les autres jours, au trait.

**L3.2 Surligner une ligne** (core + coquille)
- [x] Le champ `hl` de l’entrée conserve la couleur de 1 à 5. Les anciennes lignes et les lignes
      effacées se lisent avec la valeur 0. Le test couvre les modifications concurrentes, l’annulation
      et la restauration.
- [x] Dans **Actions du bloc → Surligner la ligne**, choisir une des cinq couleurs ou effacer le
      surlignage. La touche `h` parcourt ces choix quand le texte imprimé ou les actions du bloc
      ont le focus. Pendant l’édition, elle écrit la lettre.
- [x] La bande translucide aux bords irréguliers laisse voir l’encre DOM ou WebGPU. Le test vérifie
      le contraste sur les papiers et encres du carnet, en mode clair et sombre.
- [x] La bande se pose de gauche à droite en 320 ms. Avec le mouvement réduit, elle apparaît
      immédiatement.

**L3.3 Washi tape** (objet de page)

Livré dans [P15 A2](ROADMAP_PAPETERIE.md#lot-a--scrapbooking-25-sessions).

- [x] Objet de page `washi` avec motif, teinte, ancre, longueur et angle. Pose via `addWashi`,
  transformation et retrait via les fonctions communes aux décors.
- [x] Dix motifs SVG teintés par la palette. Déchirures aux deux bouts, tirées du même identifiant
  après déplacement. Ruban translucide avec fusion `multiply`.
- [x] Onglet « Washi » dans la planche. Étirement sur la page, aimantation des angles à 6° près,
  pose horizontale au toucher et pose de 160 px au clavier sur le bloc actif.
- [x] Sélection, déplacement, rotation, taille et retrait avec les outils de la planche.
  Annulation de la pose ou du retrait. Le lasso continue de manipuler les traits.
- [x] Déroulement depuis l’origine en 260 ms, avec pose immédiate si le mouvement est réduit.

**Tests** : motifs, aimantation, convergence, clavier, souris, toucher, sauvegarde hors ligne et axe.

### L4 — Le mouvement du carnet (2 sessions)

Toutes les durées viennent de `tokens.ts`. Chaque animation a son test « mouvement réduit ».

**L4.1 Tourner la page** (nouveau `src/carnet/turn.ts`, appelé par `step()` et `openView()` dans `main.ts`)
- [ ] Principe (contrainte 1.3) : une **feuille** `div.cn-turn` opaque couleur papier (dégradé d'ombre
      côté reliure, grain en `background-image` SVG `feTurbulence` léger) couvre la page qui part,
      pivote autour de la reliure (`transform-origin` au centre de la double page, `rotateY(0 → -180deg)`
      pour « suivant », l'inverse pour « précédent », `perspective: 1800px` sur `#spread`), et découvre
      la nouvelle page. Le contenu est échangé (`draw()`) quand la feuille est à 90° (elle masque alors
      les deux moitiés par son épaisseur visuelle : ajouter une ombre portée large à ce moment).
- [ ] Durée 520 ms (`DUR[2]`), `EASE.inOut`. Ombre qui grandit puis retombe sur la page d'en face.
- [ ] Téléphone (une colonne, pas de reliure) : la feuille glisse et se soulève par le bord
      (`translateX` + `rotateY` ≤ 25°), 360 ms.
- [ ] **Geste** : balayage horizontal au doigt sur `#spread` (seuil 48 px, angle < 30°, pas en mode
      Dessin, pas depuis un champ, pas quand un autocollant est saisi) : la feuille suit le doigt
      (progression = déplacement / largeur), se termine ou revient selon la vitesse (> 0,4 px/ms) ou la
      moitié franchie. Ne pas gêner le défilement vertical (`touch-action: pan-y`).
- [ ] Changements de vue (Semaine ↔ Mois ↔ Année) : pas de page qui tourne ; fondu croisé de 240 ms de
      la feuille (opacité), le vol Semaine ↔ Jour existant (`flight.ts`) est conservé.
- [ ] Pendant l'animation, les entrées restent interactives à la fin seulement (`inert` sur `#spread`
      le temps du tour) ; un second « suivant » pendant le tour termine le premier immédiatement.
- [ ] `engine.wake()` à l'échange et à la fin. Vérifier sur le rendu GPU logiciel que les lettres de
      l'ancienne page ne restent pas visibles à travers la feuille (capture à mi-course).

**L4.2 Cocher : la croix se trace** (`view.ts`, `style.css`)
- [x] À la souris ou au toucher, la croix se trace en deux traits de 90 ms. La rature suit en 260 ms.
      Au clavier et avec le mouvement réduit, le nouvel état s’affiche immédiatement.
- [x] Quand la tâche redevient ouverte, la rature se retire de droite à gauche en 160 ms.
      Une nouvelle action interrompt le tracé en cours. Les tâches relues s’affichent déjà tracées.
- [x] Le toucher demande une vibration de 6 ms au cochage si le navigateur expose cette commande.

**L4.3 Migrer : la flèche et le départ**
- [x] Au pointeur, la flèche « > » se trace en 140 ms. La trace glisse de 12 px vers la droite
      et s’estompe jusqu’à son état au repos.
- [x] Le menu de migration, les déplacements groupés et le glisser-déposer partagent ce retour.
      Presse reprend les lettres de départ quand la destination est visible.
- [x] Au clavier et avec le mouvement réduit, la trace apparaît immédiatement. Son bouton permet
      de retrouver l’entrée après réouverture hors ligne.

**L4.4 Autocollants : décoller, poser** (`decor.ts`, `style.css`)
- [x] Depuis la planche : l'autocollant choisi se soulève (échelle 1,08, ombre plus large, rotation
      −4°, 160 ms).
- [x] Pose : chute de 6 px, échelle 1,06 → 1 avec `--ease-spring` (360 ms), ombre qui se resserre.
- [x] Survol / focus d'un autocollant posé : un coin se soulève (pseudo-élément en dégradé conique
      figurant le dos blanc, 18 % du côté), 200 ms.
- [x] Retrait : il se décolle par un coin et part (220 ms) avant la suppression réelle (le toast
      « Annuler » le repose avec l'animation de pose).

Recette locale dans `tools/carnet-e2e-sticker-motion.mjs`. Elle couvre l'annulation, le changement de
page pendant le retrait, la réouverture hors ligne et le mouvement réduit sur mobile émulé.

**L4.5 Suivis et humeur**
- [x] Case de suivi cochée : coup de feutre (remplissage par `clip-path` circulaire depuis le point de
      contact, 220 ms). Semaine complète (7 sur 7) : la rangée ondule une fois (décalage de 25 ms par
      case). La mémoire de session distingue les suivis et les semaines du lundi au dimanche, y
      compris celles qui chevauchent deux mois.
- [x] Humeur choisie : la pastille de l'en-tête se colore par diffusion (rayon 0 → plein, 300 ms).

Recette locale dans `tools/carnet-e2e-tracker-motion.mjs`. Elle couvre le clavier, le mouvement
réduit, les semaines à cheval sur deux mois et la réouverture hors ligne.

**L4.6 (optionnel, après mesure au banc) Pli GPU**
- [ ] Si le téléphone tient 60 i/s sur la page semaine : remplacer l'ombre CSS de la feuille par un
      pli dans `crates/presse-rs/shaders/post.wgsl` (uniforme « pli » : position, sens, progression —
      sans état, fonction pure comme le reste de `carnet-fx.wgsl`, version incrémentée, parité TS / Rust
      tenue). Sinon, ne pas faire.

**L4.7 Ouverture de l'application**
- [x] Au premier rendu, les blocs montent de 8 px et passent de 35 à 100 % d'opacité en 240 ms.
      Le décalage de 30 ms est plafonné à 180 ms pour terminer en 420 ms. Le focus ou un geste
      affiche immédiatement l'état final. Presse prend le relais quand les blocs sont en place.
- [x] Le journal s'ouvre directement sur le contenu par défaut. La couverture quotidienne de L9
      reste disponible dans **Réglages → Apparence** et les préférences enregistrées sont conservées.

Recette locale dans `tools/carnet-e2e-first-spread.mjs`. Elle couvre le relais graphique, la saisie,
le feuilletage et le mouvement réduit sur mobile émulé.

**Tests** : e2e — « suivant » change bien de semaine après l'animation ; double clic rapide = deux
semaines ; balayage au doigt (événements tactiles CDP, comme l'étape « téléphone sans stylet ») ;
`reducedMotion: "reduce"` : aucune `Animation` en cours après l'action (`document.getAnimations()`
vide) ; capture à mi-course du tour de page avec WebGPU logiciel.

**Sortie** : une vidéo ou une planche de 6 images du tour de page (ordinateur et téléphone) dans
`docs/carnet/`, et la mesure d'images perdues pendant le tour (`tools/carnet-interruptions.mjs` ou un
compteur `requestAnimationFrame`) : ≤ 2 images perdues sur ordinateur.

### L5 — Mois en grille, Année en couleur (1,5 session)

**L5.1 Mois en grille**

- [x] La grille s’affiche par défaut à partir de 601 px. Sur les écrans plus étroits, le calendrier
      s’ouvre en liste. Les boutons **Liste** et **Grille** mémorisent le choix dans le carnet.
- [x] Chaque semaine commence le lundi. Les cellules montrent jusqu’à trois entrées, leur heure et le
      nombre d’entrées restantes. La pastille du thème repère aujourd’hui. Les jours voisins
      complètent la semaine et s’ouvrent aussi.
- [x] La cellule reprend l’humeur, la météo activée et le premier autocollant disponible en cache.
      La grille ne charge aucune page journalière pour afficher ces vignettes.
- [x] Une seule date reçoit la tabulation. Les flèches déplacent le focus et **Entrée** ouvre le jour.
      Les aperçus passent par Presse et rejoignent la ligne correspondante quand elle s’affiche.
- [x] Déposer une entrée de la page du mois sur une date la déplace vers ce jour.

Le parcours local couvre février en 28 et 29 jours, le glisser-déposer, le clavier, axe (clair et
sombre) et le retour hors ligne. Le banc du core sur un an mesure une médiane de 3,51 ms pour le mois
sur Mac.

**L5.2 Année en couleur** (`view.ts` `yearMonth`, `style.css`)
- [x] Le titre et les cases d’activité suivent le thème de chaque mois. Une vignette reprend son
      motif. Le choix « Aucun » laisse le mois sans motif.
- [x] Le mode **Automatique** passe à l’humeur à partir de sept dates renseignées dans l’année
      affichée. Les choix explicites se conservent dans le carnet avec `annee.vue`.
- [x] Les mois vides indiquent « Rien encore ». Les mois d’une même rangée s’alignent.
- [x] La légende nomme les quatre niveaux d’activité ou les cinq humeurs et les jours sans humeur.
- [x] Survole une date ou place le focus dessus pour lire le nombre d’entrées et l’humeur notée.
      Les flèches parcourent les jours du mois et **Entrée** ouvre le jour.
- [x] Les cases apparaissent par mois en 572 ms au total. Avec le mouvement réduit, elles
      s’affichent immédiatement.

**Tests** : e2e (grille : 28 à 31 cases du mois, navigation au clavier, ouvrir un jour ; bascule liste
conservée après rechargement ; téléphone sans débordement dans les deux modes) ; axe sur la grille ;
banc `tools/carnet-bench-core.ts` : vue Mois < 5 ms sur un an de données.

### L6 — Rituels du bullet journal (1,5 session)

**L6.1 Faire le point du mois — premier jalon après J1**

- [x] Ouvrir depuis la page du mois ou les Réglages. Du 28 au 5, proposer aussi la revue sur la page
      d’aujourd’hui. Du 1er au 5, l’invitation concerne le mois précédent et peut être écartée.
- [x] Inclure toutes les tâches ouvertes des jours, semaines et pages du mois. Une semaine appartient
      au mois de son lundi. Les tâches des collections restent dans leur collection.
- [x] Reporter au mois suivant, choisir un jour, marquer faite ou barrer. Chaque geste met à jour
      le compteur correspondant. Le geste de planification laisse `<` sur la page quittée, le report `>`.
- [x] Annuler depuis la revue, y compris après réouverture. Une modification ultérieure de la tâche
      protège sa nouvelle place. Une tâche planifiée dans le mois reste traitée pour cette revue.
- [x] Reprendre à la tâche sélectionnée après fermeture. Les décisions passent par le journal IndexedDB
      et voyagent avec la sauvegarde du carnet. Après la dernière tâche, ouvrir le mois suivant.
- [ ] Vérifier la réouverture hors ligne sur le téléphone de référence. La recette manuelle Gboard et TalkBack est reportée.

Le 30 novembre, le parcours automatisé a été vérifié sous HTTPS local avec le profil Pixel 7 de
Chrome. Il couvre les quatre décisions, l’annulation et la première ouverture de la revue hors ligne.
Après arrêt complet du navigateur, un nouveau processus lancé hors ligne avec le même profil reçoit
la page du service worker et retrouve la tâche sélectionnée, les décisions et le nombre de tâches restantes.
Il vérifie aussi la revue avec
axe en clair et en sombre. Sur le Mac de développement, la lecture du modèle de revue prend
0,10 ms en médiane sur le [carnet de référence de 2 952 entrées](bench-core.json).

**L6.2 Bilan du mois** (30 novembre 2026)
- [x] Sur la page du mois, section « Bilan » (repliée tant que le mois n'est pas fini) : tâches faites /
      ouvertes, événements, jours écrits, humeur moyenne et répartition (5 barres), chaque suivi (jours
      cochés, plus longue série), 3 mots les plus fréquents hors mots vides (liste de mots vides française
      courte dans le module).
- [x] Une ligne libre « Ce que je retiens » (entrée note sur la page du mois).
- [x] Pas de jugement, pas d'objectif chiffré imposé, pas de notification.

Le bilan compte les entrées à leur place actuelle. Une note de semaine appartient au mois de
son lundi. Un jour écrit correspond à une date qui porte au moins une entrée. La moyenne porte
sur les humeurs renseignées et les séries de suivi sont limitées au mois affiché.
La note de bilan se modifie et se retrouve par la recherche comme les autres notes du mois.
Le parcours automatisé ouvre le bilan hors ligne, modifie la note et la retrouve après
rechargement. Axe vérifie la section dépliée en clair et en sombre.

**L6.3 Gratitude** (30 novembre 2026)
- [x] Une collection spéciale créée à la demande (« Gratitude »), une ligne par jour proposée au crayon
      le soir (après 18 h locale) : « Une chose bien aujourd'hui ? » ; « Écrire » ajoute la note dans la
      collection, datée dans le texte. Désactivable avec les questions du jour.

Dans les vues Jour et Semaine, l’invitation apparaît à 18 h sur la page d’aujourd’hui.
« Écrire » ouvre la collection à la note datée, prête à recevoir la réponse.
« Écarter » la range pour la soirée. La collection reste liée au rituel si son nom change.
Le parcours automatisé couvre le passage de 18 h, celui de minuit et la réouverture hors ligne.
Deux onglets qui acceptent en même temps retrouvent une seule note.

**L6.4 Clé des puces** (préférence `cle`)
- [x] Page « Clé » (dans Collections, épinglée en tête) : la légende des signes (• × > ○ – ★ !), et
      jusqu'à 6 signes personnels (un caractère + un nom + une couleur de thème), utilisables à la saisie
      (`<signe> texte`). Stockage : `cle` en JSON dans les préférences ; l'entrée garde le signe dans son
      texte (pas de champ nouveau), l'affichage le sort en marge.

La page Clé est épinglée en tête de l’index. Chaque signe porte un nom et la couleur
d’un des douze thèmes. Retirer une définition rend le préfixe visible dans le texte
des anciennes entrées. Le parcours automatisé vérifie l’édition, la réouverture hors ligne
et la restauration de la clé depuis une version du carnet.

**L6.5 Rubans marque-pages** (préférence `rubans`)
- [x] Jusqu'à 3 rubans (couleurs de thème) : « marquer cette page » (menu de la page) ; ils dépassent du
      bas de la double page (ordinateur) ou du bord droit (téléphone) ; un appui y ramène.
      Stockage : `[{couleur, vue, jour | collection}]`. Animation : le ruban retombe avec un léger
      balancement (`--ease-spring`, 520 ms).

Le menu de la page permet aussi de retirer chaque ruban. Une collection renommée garde son
marque-page. Si elle est supprimée, son ruban reste retirable. La restauration d’une version
du carnet rétablit également les rubans enregistrés dans cette version.

**Tests** : e2e du point mensuel complet (dates figées après le démarrage — voir la note « Date.now »
dans l'historique : geler **après** le boot) ; unitaires du bilan (mois vide, séries, mots vides) ;
axe ; rubans conservés après restauration.

### L7 — Suivis dessinés et modèles de collections (1 session)

**L7.1 Formes de suivi** (préférence `suivi:<id>.forme`)
- [x] `grille` (actuelle), `cercle` (28 à 31 pétales en anneau, SVG), `chaine` (maillons reliés quand deux
      jours se suivent), `verre` (se remplit à proportion du mois), `etagere` (une case = un livre de
      hauteur variable et stable). Chaque forme reste une liste de boutons nommés (« Lire, 12, coché »).
- [x] Sélecteur par suivi (menu « forme »). Couleur : une des trois du thème, au choix.
- [x] Sur téléphone, `cercle` et `verre` tiennent en 160 px de large ; la grille défile comme aujourd'hui.

Les cinq formes utilisent les mêmes jours cochés. Les préférences sont propres à chaque suivi.
Le cercle propose des cases agrandies, activées par défaut sur les écrans tactiles.
Le parcours navigateur vérifie la forme, la couleur et les coches après réouverture hors ligne.

**L7.2 Modèles de collections** (`src/carnet/templates.ts`)
- [x] « Nouvelle collection » propose : Vide, Livres à lire, Films et séries, Liste de souhaits, Voyage
      (avant / pendant / après), Objectifs de l'année, Courses, Idées, Vider sa tête (page sans puces,
      une note longue). Un modèle = un nom, un autocollant d'en-tête, 0 à 5 lignes d'amorce au crayon
      (suggestions à garder ou écarter, pas de fausses données).
- [x] En-tête de collection : illustration au trait (réutilise les motifs de L2), compteur « 3 sur 7 ».

**Tests** : unitaires (géométrie des formes : 28, 29, 30, 31 jours) ; e2e (changer de forme, cocher,
recharger) ; axe. Les modèles sont aussi vérifiés hors ligne, de la création à la note
longue, avec conservation des amorces gardées ou écartées. Le compteur d’en-tête indique les
tâches terminées sur le total des tâches en cours ou terminées.

### L8 — Fonds de page et encres (0,5 session)

- [x] Préférence `fond` : `points` (actuel), `lignes`, `carreaux`, `blanc`, `kraft` (papier plus brun :
      ajuste `--paper` clair seulement ; vérifier le contraste de l'encre et relire le papier côté GPU
      — `rs-host.ts` relit `--paper` à la mise en page).
- [x] Préférence `encre` : `nuit` (actuelle), `noire`, `sepia`, `bouteille`, `prune` ; change `--ink`
      (clair) et sa contrepartie sombre ; contraste ≥ 7:1 sur les 5 fonds (test unitaire, table).
- [x] Réglages → Apparence : deux rangées de pastilles avec aperçu d'une ligne écrite.
- [x] Les traits déjà dessinés gardent leur couleur (elle est résolue à la pose, `colorValue`).

Les choix se retrouvent après réouverture hors ligne. Les accents de thème sont recalculés
pour le papier clair choisi. Le test de contraste couvre les 25 associations fond et encre
en clair et en sombre. Le parcours navigateur vérifie aussi la couleur des traits déjà posés.

### L9 — Écriture manuscrite et couverture (1 session, en dernier, sous condition)

- [x] **Écriture manuscrite pour les titres** (préférence `ecriture`) : une police manuscrite **sous
      licence libre vérifiée (OFL)**, embarquée en sous-ensemble latin, pour le `h1` et les noms de jour
      seulement. Le `h1` est rendu par le GPU (`data-gl-text`, atlas MSDF « display » cuit par
      `tools/msdf.py`) : cuire un second atlas et le déclarer (`presseRs({ fonts })`) ; si le poids
      dépasse 150 Ko ou si la cuisson échoue, retirer `data-gl-text` du titre quand l'écriture est
      activée (titre en DOM) plutôt que d'insister.
- [x] **Couverture** : à l'ouverture à froid, 600 ms : une couverture (couleur de l'encre choisie, titre
      « Carnet », année, élastique) qui s'ouvre comme L4.1 sur la page du jour. Une fois par jour au
      plus ; jamais au retour d'arrière-plan ; pas en mouvement réduit ; sur activation dans les réglages.
- [x] **Saison vivante** : à la première ouverture du jour, 5 à 8 éléments du thème (feuilles, flocons,
      pétales) traversent la marge en 2,4 s puis disparaissent. DOM, `will-change: transform`, pas de
      boucle, pas pendant la saisie.

Caveat 500 est embarquée en latin (50 964 octets). L’essai avec l’outil de cuisson des titres
a produit un PNG de 379 113 octets, au-delà du seuil de 150 Ko. Le titre manuscrit passe donc
par le navigateur quand l’option est active. [Licence SIL OFL 1.1](https://raw.githubusercontent.com/google/fonts/main/ofl/caveat/OFL.txt).

La couverture dévoile le jour d’aujourd’hui dans la vue de démarrage. Les liens vers d’autres
dates ou d’autres vues gardent leur destination. La couverture et les six motifs de saison ont
chacun un passage par date locale. Un geste ou l’entrée dans un champ interrompt l’animation.

---

## 3. Dépendances, jalons, risques

J1 (L0–L2) fournit les réglages et les thèmes. L6.1 utilise le modèle d’entrée existant et peut
être livré dès J1. Les thèmes alimenteront L3, L5 et L7. La priorité des lots restants suit la
recette terrain et les observations du premier cycle mensuel.

| Risque | Parade |
| --- | --- |
| Le tour de page laisse voir les lettres GPU à travers la feuille | Feuille opaque au-dessus du canvas ; capture à mi-course en test ; sinon fondu plus court |
| Poids du premier chargement (12 motifs, 10 washi, Réglages) | `import()` pour Réglages, washi, bilan ; motifs ≤ 1,5 Ko ; budget du § 0.3 |
| Les couleurs de thème cassent le contraste | Test unitaire des rapports, clair et sombre, pour chaque table |
| Trop d'animations = fatigue | Une animation par geste, ≤ 520 ms, jamais en boucle ; mouvement réduit testé |
| Le balayage « tourner la page » gêne le défilement ou le dessin | `touch-action: pan-y`, seuils, désactivé en mode Dessin et quand un stylet écrit |
| Régression de l'e2e en déplaçant les boutons du pied de page | Conserver les `id` ; adapter l'e2e dans le même commit |
| Changement de core sans reconstruire le wasm | `./tools/carnet-wasm.sh` puis commit de `src/carnet/wasm/` dans le même commit |
| Non mesuré sur un vrai téléphone | Le dire dans chaque compte rendu ; lister ce qui est à essayer (S Pen, balayage, 60 i/s) |

## 4. Hors champ de P7

Synchro (D10 : sauvegarde locale seulement), comptes, partage, notifications, IA générative dans
l'application, import d'images de décoration tierces, reconnaissance d'écriture.

## 5. Suivi

Cocher les cases ci-dessus au fil des lots ; résumer chaque lot fini dans `ROADMAP_CARNET.md` (§ 4.2,
section « P7 ») en trois lignes, avec les mesures (poids, images perdues, nombre d'étapes e2e).
