# Carnet — feuille de route « bullet journal de la qualité de Notion »

Rédigée le 23 novembre 2026. Destinataire : l'agent qui exécute (Opus) et Jérôme pour les décisions.
Elle prolonge `ROADMAP_CARNET.md` (P0–P6) et `docs/carnet/ROADMAP_P7.md` (graphisme, J1 fait).

**Lecture des mots de la demande.** « Notion » : la profondeur d'un outil de notes (blocs, pages liées,
bases de données, vues, recherche, raccourcis, finition). « NHS » : le **design system du NHS**
(service-manual.nhs.uk), référence d'accessibilité et de rédaction claire, pris comme norme de qualité
d'interface — pas pour son apparence. « GPUI kit » : **GPUI** (le moteur d'interface Rust de Zed) et ses
kits de composants, **gpuikit** (iamnbutler, MIT/Apache-2.0, tourne aussi dans le navigateur par la
plateforme web de GPUI en WebGPU) et **gpui-component** (longbridge, Apache-2.0, 60+ composants).
Si « NHS » voulait dire autre chose, seule la partie § 3 change.

---

## 0. Verdicts (à lire d'abord)

1. **Garder le carnet, ajouter la profondeur.** Carnet ne devient pas un clone de Notion : la méthode
   (jour, semaine, mois, migration, future log), le papier, l'encre et le stylet restent le cœur. Ce qui
   vient de Notion, c'est ce qui manque pour y vivre : **blocs riches, pages imbriquées et liées, bases de
   données à vues, recherche instantanée, palette de commandes, annuler partout, import/export**.
2. **Rust partout où ça paie, WebGPU pour ce qui se voit.** Le modèle, les requêtes, l'index de recherche,
   l'éditeur (son état), la synchro, l'import : en Rust (`carnet-core`, wasm). Le rendu des lettres, du
   papier, des traits, des autocollants et des transitions : `presse-rs` (wgpu → WebGPU). Le DOM reste la
   couche d'accessibilité et de saisie.
3. **GPUI : oui pour une application de bureau, pas encore pour le web.** État vérifié en novembre 2026 :
   la plateforme web de GPUI vit sur la branche principale de Zed (instantanés `gpui-pre-web` 0.3.x,
   WebGPU avec repli WebGL2, **une seule fenêtre et un seul canvas**) ; AccessKit est fusionné depuis mai
   2026 mais **pas publié** et Zed le désactive encore ; la saisie web vient d'être reprise pour Gboard
   (Android) sans validation sur appareil ; **pas de mobile natif**. Carnet promet Web + Android accessibles
   (audit axe à zéro, recette TalkBack) : remplacer le DOM par un canvas GPUI aujourd'hui serait une
   régression. Donc : **G1** une app bureau GPUI native (macOS, Linux, Windows) sur le même `carnet-core` ;
   **G2** un essai web borné de gpuikit, adopté seulement s'il franchit les portes du § 6.
4. **NHS comme norme, pas comme habillage.** On reprend sa méthode : composants documentés avec « quand
   l'utiliser / quand ne pas l'utiliser », rédaction en langage clair, messages d'erreur qui disent quoi
   faire, WCAG 2.2 AA vérifié à chaque lot, et un **manuel de Carnet** (design system publié).
5. **Ordre révisé le 30 novembre.** La revue mensuelle (L6.1), le bilan (L6.2), la gratitude (L6.3), la clé (L6.4) et les rubans (L6.5) sont livrés. Observer un cycle
   d’usage sur téléphone. Les blocs riches restent un chantier distinct. Les conditions de décision
   et la recette du premier jalon figurent au § 12.

---

## 1. Où on en est (novembre 2026)

- Core yrs (CRDT) en Rust : entrées (`text` = `Y.Text`, offsets UTF-16), migrations, collections, suivis,
  humeur, préférences, recherche (repli des accents), vues jour/semaine/mois/année. Pages graphiques
  (autocollants, traits, photos) en documents séparés.
- Le moteur WebGPU `presse-rs` peint le papier, les lettres, les traits et les autocollants. Il anime
  l’absorption de l’encre, le pli et les particules de saison.
- Coquille TypeScript : vue réconciliée par clé, dessin au stylet (formes, lasso, annuler), thèmes du mois,
  Réglages, barre basse téléphone, glisser-migrer (comportements `@ui-sdk/core`), copie dans Claude.
- L’éditeur de blocs conserve les marques, la structure et l’ordre des entrées dans yrs. Le manuel
  et le catalogue des libellés français accompagnent la coquille.
- La CI locale couvre la saisie, le stockage, les vues, le rendu et la convergence entre répliques.
- Les pages imbriquées, la palette globale et les bases de données fonctionnent hors ligne (P9 et P10).

---

## 2. Principes de qualité (la barre « Notion »)

| Domaine | Barre |
| --- | --- |
| Réactivité | frappe → lettre à l'écran < 16 ms ; ouvrir une page < 100 ms ; palette Ctrl+K < 50 ms sur 10 000 entrées |
| Fluidité | 60 i/s au défilement et pendant un glisser sur un Android milieu de gamme (banc) ; zéro saut de mise en page |
| Fiabilité | aucune perte : chaque frappe dans le journal IndexedDB avant 300 ms ; proptests de convergence sur chaque nouveau type |
| Clavier | tout se fait au clavier ; raccourcis Markdown ; `/` partout ; Ctrl+Z / Ctrl+Maj+Z sur le texte comme sur le dessin |
| Accessibilité | WCAG 2.2 AA (cibles 24 px mini, 44 px au doigt ; focus visible non masqué) ; recette NVDA + TalkBack par phase |
| Rédaction | français clair, « tu », verbes d'action sur les boutons, erreurs qui disent quoi faire (§ 3.3) |
| Finition | une animation par geste, ≤ 520 ms, mouvement réduit respecté ; états vides utiles ; aucun texte tronqué sans moyen de le lire |

Chaque phase se termine par : e2e + axe verts, banc publié (`docs/carnet/bench-*.json`), captures regardées
(ordinateur, Pixel 7, sombre), recette lecteur d'écran notée, commit, artefact republié.

---

## 3. P8a — Le manuel de Carnet (design system inspiré du NHS) — 2 sessions

But : une seule source de vérité pour la web (CSS), presse-rs (couleurs du rendu) et GPUI (thème Rust).

### 3.1 Jetons
- [x] `design/tokens.json` (format W3C Design Tokens) : couleurs (papier, encre, crayon, accent, états,
      humeurs, 12 thèmes du mois), typo (Newsreader, IBM Plex Mono, échelle), espacements (grille 26 px),
      rayons, ombres, durées et courbes (`tokens.ts` actuel).
- [x] Générateur `tools/tokens.mjs` → `src/carnet/tokens.css` (variables), `crates/carnet-theme/src/tokens.rs`
      (pour presse-rs et GPUI). Test : les trois sorties sont à jour (CI échoue sinon).
- [x] Contrastes vérifiés par test pour chaque paire texte/fond déclarée (≥ 4,5:1, ≥ 3:1 pour les contours).

### 3.2 Composants documentés
Chaque composant a : rôle, quand l'utiliser, quand ne pas l'utiliser, états, clavier, ARIA, exemple.
- [x] Bouton (principal, secondaire, lien, icône), interrupteur, segment, champ, zone de texte, case,
      choix, menu, panneau, feuille basse, toast avec action, **résumé d'erreurs** (NHS), **texte en encart**
      (NHS), **détails repliables** (NHS), barre d'outils, palette, onglets, puce de bloc.
- [x] Page `carnet-manuel.html` (publiée dans le build) : chaque composant vivant, clair et sombre,
      avec son guide. C'est l'équivalent du service manual du NHS pour Carnet.

### 3.3 Rédaction (guide de contenu)
- [x] `docs/carnet/redaction.md` : tutoiement, phrases courtes, pas de jargon (« synchro » → « tes appareils »),
      boutons = verbe + objet (« Exporter le carnet »), erreurs : ce qui s'est passé + quoi faire, jamais
      « Erreur » seul ; dates en toutes lettres ; nombres avec espace insécable.
- [x] Libellés historiques relus et centralisés dans `src/carnet/textes.ts`. La CI locale contrôle les textes DOM et accessibles des modules, les quatre pages HTML, les textes CSS et le manifeste installable.

### 3.4 Accessibilité au niveau NHS
- [x] Déclaration d'accessibilité (Réglages → À propos) : niveau visé, limites connues, contact.
- [x] WCAG 2.2 : cibles, focus non masqué (barre basse, panneaux), glisser avec alternative (fait pour lignes
      et autocollants ; à garder pour chaque nouveau geste), aide cohérente.
- [x] Zoom texte 200 % sans perte (test e2e avec `font-size: 200%`), contraste élevé (`forced-colors`).

Les trois sorties sont vérifiées par `npm test` et `npm run build`. Pour les régénérer, lance
`npm run carnet:tokens`. La bibliothèque `carnet-theme` expose les palettes sRGB aux hôtes Rust.
L’hôte WebGPU lit les mêmes jetons via les variables CSS. [Format DTCG 2025.10](https://www.designtokens.org/TR/2025.10/format/).

Le manuel regroupe 18 familles de composants, dont les quatre variantes de bouton.
Son test couvre le focus du résumé d’erreurs, le retour de focus à la fermeture d’un dialogue,
le zoom à 200 %, les couleurs forcées et l’ouverture hors ligne. Les tests ciblent le niveau AA
des [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

---

## 4. P8b — L'éditeur de blocs — 4 sessions (le gros morceau)

But : écrire comme dans Notion, sans perdre la saisie rapide du bullet journal.

### 4.1 Modèle Rust

- [x] Marques de gras, italique, barré, code, cinq surlignages, lien HTTP(S), date et collection sur le
  `Y.Text` existant. Les entrées historiques restent lisibles au schéma 1. Le premier bloc structuré
  ou déplacement dans l’arbre inscrit le schéma 2.
- [x] Paragraphes, titres 1–3, listes, citations, encadrés avec icône et couleur, séparateurs, bascules,
  code, images locales, tableaux simples et liens vers une collection.
- [x] Parent et clé d’ordre fractionnaire écrits ensemble. Les vues résolvent les cycles concurrents
  de façon déterministe et remontent à la racine les enfants dont le parent a disparu.
- [x] Annuler et rétablir le texte et la structure avec le `yrs::UndoManager` local. La frappe se regroupe
  sur 500 ms. Les annulations sont enregistrées dans IndexedDB et transmises aux autres onglets.
- [x] Tests de convergence, de compatibilité, de restauration et d’annulation d’une écriture locale
  après réception d’une écriture distante.
- [x] Banc WASM reproductible avec `npm run carnet:bench:blocs`. Il mesure 1 000 remplacements au milieu
  d’un bloc de 5 000 caractères dans un carnet de 10 000 blocs. [Mesure sur Mac ARM64](bench-blocs.json).

### 4.2 Saisie

- [x] Champ `contenteditable` relié au core en UTF-16. La composition reste sous le contrôle du clavier
  jusqu’à sa validation. Le parcours automatisé couvre composition synthétique, édition dans deux
  onglets, annuler/rétablir, sauvegarde et réouverture hors ligne.
- [x] Raccourcis Markdown et saisie rapide du journal. Dans la ligne de capture, `- Acheter des graines`
  crée une note et `[] Arroser` une tâche. Dans un bloc ouvert, `- ` commence une liste à puces.
- [x] Menu `/` filtré au clavier avec `createListbox` et `fuzzyScore` pour les types de blocs, demain,
  une collection et la planche d’autocollants. Les mentions `@demain` et `[[nom de collection]]` ouvrent leur destination.
- [x] Barre de mise en forme à la sélection, accessible par tabulation. Ctrl/⌘+B et Ctrl/⌘+I appliquent
  les marques, Ctrl/⌘+Z et Ctrl/⌘+Maj+Z annulent ou rétablissent.
- [x] Depuis la poignée, Maj+flèches et Maj+clic sélectionnent plusieurs lignes. Maj+glisser sur une ligne
  trace un rectangle avec `createLasso`. Le menu permet de monter, descendre, imbriquer, migrer,
  convertir, copier ou mettre à la corbeille. La poignée utilise `createTreeReorder`.
- [x] Lecture et écriture du presse-papiers HTML et Markdown en Rust, testées sur des fragments
  représentatifs de Notion, Google Docs, Notes et de pages web. Un collage de plusieurs paragraphes
  produit des blocs distincts.

### 4.3 Rendu et vérification

- [x] Les deux moteurs peignent le texte des blocs après l’édition. Les fontes Newsreader et Plex Mono
  utilisent l’atlas SDF dynamique avec la graisse et le style demandés. Le GPU trace un rectangle par
  ligne surlignée et des traits pour les liens et le barré. Le navigateur garde la sélection et le texte en cours d’écriture.
- [x] Comparaison pixel à pixel d’un titre avec plusieurs marques aux densités 1 et 2. [Rapport](parite-blocs.json)
  · [Capture Presse Rust](parite-blocs-rs.png) · [Capture Presse TypeScript](parite-blocs-ts.png)
  · [Éditeur sur Pixel 7 simulé, thème sombre](editeur-blocs-mobile.png).

Le bloc « Vue de base » et sa commande `/` sont disponibles depuis **P10 (§ 6)**.
La recette manuelle sur téléphone avec Gboard et TalkBack est reportée à la demande de Jérôme.

---

## 5. P9 — Pages, liens, navigation — 2 sessions

- [x] **Pages** : une collection devient une page avec sous-pages (arbre), icône, couverture (motif de thème),
      intention. Le carnet a une barre latérale repliable (arbre ui-sdk `createTreeCollection`, flèches,
      glisser pour ranger) sur ordinateur ; « Plus » → Pages sur téléphone.
- [x] **Liens** `[[` et **rétroliens** : index de liens dans le core, section « Mentionnée dans » en bas
      de chaque page et de chaque jour.
- [x] **Palette Ctrl+K** : pages, jours (« mardi prochain »), commandes (« Nouvelle collection »,
      « Exporter »), entrées ; récents d'abord ; < 50 ms.
- [x] **Recherche plein texte** : index inversé incrémental dans le core (repli des accents, préfixes,
      expressions), surlignage, filtres (type, page, période, état). Banc : 10 000 entrées < 8 ms.
- [x] Historique de navigation (Précédent / Suivant, Alt+←/→), liens partageables `?page=` dans l'app.
- [x] **Modèles** : jour, semaine, mois, collection (Livres, Voyage, Objectifs…) — P7 L7.2 étendu ; bouton
      « Nouvelle semaine » qui applique un modèle.

Les anciennes collections gardent leurs identifiants et leurs entrées. Un lien `?page=` rouvre la
destination dans un carnet qui la contient, y compris hors ligne. Les déplacements concurrents,
les rétroliens après annulation et la préparation d’une même semaine sur deux appareils sont
couverts par les tests du module WebAssembly.

Dans la palette, saisis par exemple **hier**, **lundi dernier**, **29/02/2024** ou **29 février 2024**, puis appuie sur **Entrée** pour ouvrir ce jour. Tu peux aussi coller une date affichée dans les résultats, comme **jeu. 29 févr. 2024**.

Dans **Filtres**, coche **Priorités uniquement** pour retrouver les lignes étoilées du carnet. Tu peux aussi combiner ce filtre avec **Voir les tâches ouvertes**.

**Résultats suivants** et **Résultats précédents** permettent de parcourir les correspondances par groupes de 50, même hors ligne. Les touches **Page suivante** et **Page précédente** fonctionnent depuis le champ de recherche et la liste. Changer les mots ou les filtres ramène au premier groupe.

Sur 10 000 entrées, le p95 le plus élevé des sept recherches est de 2,17 ms sur le Mac de
développement. Le banc mesure la requête et le transfert des résultats depuis un index déjà chargé.
La commande `npm run carnet:bench:recherche` reproduit la [mesure](bench-recherche.json).
Dans Chromium, la palette s’ouvre en 1,4 ms au p95. La recherche et la mise en page de ses
50 résultats prennent 1,7 ms au p95 sur 30 mesures après échauffement.

---

## 6. P10 — Bases de données et vues — réalisé le 30 novembre

Le bullet journal y gagne le plus : suivis, lectures, budget, objectifs deviennent des bases.

### 6.1 Modèle (Rust)
- [x] Une collection a un **schéma** : propriétés texte, nombre, case, date (avec heure, plage), choix,
      multi-choix, personne (réservé), lien vers une page, relation (vers une autre base), formule simple
      (somme, compte, % fait), date de création/modification.
- [x] Chaque entrée de la collection porte ses valeurs (`Y.Map`), fusion CRDT par propriété.
- [x] **Moteur de requêtes** en Rust : filtres (et/ou, imbriqués), tris multiples, regroupement, agrégats ;
      index par propriété maintenus au fil des mises à jour. Banc : 10 000 lignes, filtre + tri + groupe < 10 ms.
- [x] Les **suivis** (tracker) deviennent une base « une ligne par jour » ; l'humeur aussi : leurs vues
      actuelles (grille du mois, année en pixels) sont des vues de base. Migration de schéma testée.

### 6.2 Vues (coquille + presse-rs)
- [x] Tableau (colonnes redimensionnables ui-sdk `createResize`, cellules éditables, clavier en grille
      `createGridFocus`), Tableau Kanban (glisser entre colonnes `createTransfer`), Calendrier (mois, semaine ;
      glisser une carte change sa date), Galerie (couverture = photo ou autocollant), Liste, Chronologie
      (`createSpans`).
- [x] Vues enregistrées par base (filtres, tris, propriétés visibles), et **intégrées** dans un jour ou une
      page (bloc « vue »).
- [x] Défilement virtualisé (`createVirtualizer`) au-delà de 200 lignes.

### 6.3 Rendu GPU des vues
- [x] Tableau et calendrier peints par presse-rs (texte, grilles, pastilles) avec le DOM pour la saisie et
      l'accessibilité (même modèle que les entrées). C'est la vue candidate pour l'essai gpuikit (§ 8.2).

Dans **Collections**, « Ouvrir en base de données » reprend les lignes existantes. « Nouvelle vue »
enregistre une autre présentation des mêmes lignes. Le bloc « Vue de base » permet de choisir cette
vue dans une page ou dans un jour. Une modification depuis le bloc se retrouve dans la collection.

Le schéma 3 conserve les identifiants des collections et réutilise les valeurs quotidiennes des suivis
et de l’humeur. Le test de migration part d’un carnet du schéma 2 contenant le 29 février.
Le banc WASM, lancé avec `npm run carnet:bench:bases`, mesure 100 filtres distincts après échauffement
des index, avec deux clés de tri, un regroupement, une somme et le transfert de 48 lignes.
Sur 10 000 lignes, le p95 est de **2,282 ms** sur Mac ARM64 pour un budget de 10 ms. [Mesure locale](bench-bases.json)

---

## 7. P11 — WebGPU : tout ce qui se voit — rendu livré, mesure Android en attente

Reprend et étend P5 et P7-L4 dans `presse-rs` (wgpu et WGSL).

- [x] **Traits et autocollants sur le GPU**. Le moteur triangule les traits avec le port Rust de
      perfect-freehand et dessine les autocollants depuis un atlas SDF. Sans WebGPU, le carnet utilise le SVG.
- [x] **Encre qui diffuse** dans le papier (simulation dans une texture d'état par page, cache borné,
      reconstruction après perte de l'appareil) — le « laissé pour P1 » de P5.
- [x] **Tourner la page** au GPU : pli et ombre dans `post.wgsl`, piloté par le geste (P7 L4.6), avec
      ressort (`solveSpring` de ui-sdk ou équivalent Rust).
- [x] Effets de saison (P7 L9) en particules GPU, une fois par jour, coût mesuré.
- [ ] Banc GPU : temps de trame p95 par scène sur le téléphone de référence ; budget 8 ms.

Le banc du carnet propose **Mesurer le papier WebGPU** et **Copier les résultats**. Le parcours
automatisé vérifie aussi la reconstruction après perte d’appareil, le repli SVG, la proximité
visuelle des deux peintres, le balayage et la réouverture hors ligne. [Contrat de rendu](effets.md)

Sur Mac Apple M4, les trois scènes de 1 000 traits et un autocollant tiennent **60 i/s**. Le temps GPU au
95ᵉ percentile atteint **3,459 ms** pour la scène la plus coûteuse, celle des particules de saison.
Le budget de 8 ms reste à vérifier sur le téléphone de référence. [Mesures par scène](bench-papier.json)

---

## 8. P12 — GPUI : bureau natif d'abord, web à l'essai — 4 sessions + essai

### 8.1 Carnet pour le bureau (GPUI natif)

- [x] Application native avec GPUI Kit et gpui-component 0.9.1, gpui-pre 0.3.12 (Zed `d2a4fb6`). Choix des composants, licences et commandes de compilation dans le [guide du bureau](bureau.md).
- [x] `carnet-core` natif, journal yrs dans SQLite et médias locaux. L’aller-retour avec le navigateur couvre les sauvegardes ordinaires et chiffrées.
- [x] Thème issu des jetons communs, menus et raccourcis, fenêtres Jour et Base partageant le carnet, import par dépôt de photos, de Markdown et de rendez-vous iCalendar.
- [x] Capture de pression AppKit et Windows Ink, maillage des traits partagé avec presse-rs.
- [x] Composants AccessKit et recettes de lecture et d’édition écrites.
- [ ] Exécuter les recettes avec VoiceOver et NVDA, puis vérifier la variation de pression sur Wacom et Surface.
- [x] Échange avec le web par fichiers. La synchronisation facultative est livrée en P13.
- [x] Compilation locale pour macOS ARM64, Windows x64 et Linux ARM64. Test des deux fenêtres sur macOS et du stockage sur macOS et Linux.

### 8.2 Essai web : gpuikit / GPUI web (porte de décision)
**Décision du 30 novembre 2026.** Le prototype GPUI affiche une base P10 de 1 000 lignes et répercute l’édition d’une cellule dans carnet-core. Son module wasm optimisé pèse **3 976 118 octets gzip**, au-delà du budget de 1 500 000 octets. Le tableau DOM reste en production. [Mesure et reproduction](bureau.md#essai-du-tableau-sur-le-web)

| Porte | Critère pour adopter | Mesure |
| --- | --- | --- |
| Accessibilité | NVDA et TalkBack lisent et éditent les cellules, l'ordre de focus est juste | non mesurée sur le prototype |
| Saisie | Gboard (accents, correction, dictée) et IME fonctionnent dans une cellule | reportée |
| Poids | module ≤ 1,5 Mo gzip en plus de l'existant | 3,98 Mo pour le wasm seul |
| Fluidité | 60 i/s à 1 000 lignes sur le téléphone de référence | téléphone non mesuré |
| Coexistence | partage le GPUDevice de presse-rs ou cohabite sans doubler la mémoire | non mesurée |
| Stabilité | révision épinglée qui compile sans patch local lourd | compilation et édition vérifiées sur Chrome macOS |

Toutes vertes → la vue Tableau web passe à GPUI, puis on rouvre la question pour Kanban et Calendrier.
Une seule rouge → on garde DOM + presse-rs sur le web ; GPUI reste l'outil du bureau. Revoir à chaque
nouvelle version publiée de GPUI.

---

## 9. P13 — Tes appareils

- [x] Relais personnel et synchronisation volontaire entre navigateurs et bureau GPUI. Coffre Argon2id, enveloppes XChaCha20-Poly1305 et récupération par clé. La copie dans Claude dispose aussi d’une option de chiffrement par phrase.
- [x] Fusion yrs des entrées, pages graphiques, bases et vues. Les photos accompagnent les documents. Le navigateur et le bureau indiquent la réception d’une version distante.
- [x] Partage d’une copie figée d’un jour ou d’une collection, avec lecture et déchiffrement côté destinataire.
- Le premier transport envoie des instantanés complets. Le journal réseau incrémental, l’appairage QR et la rotation après retrait décrits dans la spécification P6 restent à intégrer. La mise en service publique et la mesure sur téléphone restent ouvertes.

[Utilisation, hébergement et vérifications](appareils.md)

---

## 10. P14 — Imports, exports et rappels sur mobile

- [x] Importer une archive Notion Markdown + CSV, un dossier Markdown/Obsidian, des notes HTML et un journal JSON. Le rapport détaille les lignes importées et les documents ignorés.
- [x] Exporter les pages en Markdown, les bases en CSV et imprimer un mois avec ses décors. La sauvegarde complète utilise le format `.carnet`.
- [x] Recevoir un rappel local pour une tâche ouverte, datée et horaire lorsque Carnet est ouvert.
- [x] Recevoir du texte, un lien ou une photo dans le jour via le partage Android. Le projet TWA comprend les raccourcis et le widget « Aujourd’hui ».
- [x] Ouvrir le carnet et utiliser les outils de transfert hors ligne après une première installation. L’interface indique où l’enregistrement a eu lieu.

La [prise en main](imports-exports-rappels.md) détaille les formats et les limites. La [recette de distribution Android](twa.md) reste à réaliser avec le domaine et la signature définitifs.

---

## 11. Le reste de P7 (graphisme) — intercalé

| Lot P7 | Où il va |
| --- | --- |
| L3.1 titres dessinés | style de bloc « titre » (P8b) |
| L3.2 surligner | marque de texte (P8b) — ne pas faire la version « champ `hl` » |
| L3.3 washi | inchangé, après P8b |
| L4 mouvement | L4.1–L4.5 en DOM après P8b ; L4.6 pli GPU dans P11 |
| L5 mois en grille, année | vues de base (P10) : le calendrier du mois **est** une vue Calendrier |
| L6 rituels | Revue, bilan, gratitude, clé et rubans livrés. |
| L7 suivis dessinés | Les formes de suivi (L7.1) et les modèles de collections (L7.2) sont livrés. La grille mensuelle lit la base quotidienne des suivis depuis P10. |
| L8 fonds, encres | Livré dans Réglages → Apparence. |
| L9 écriture, couverture | Titres manuscrits, couverture et saison livrés dans Carnet. |

---

## 12. Ordre et critères de sortie (révision du 29 novembre 2026)

| Étape | Livrable et vérification |
| --- | --- |
| Premier jalon · Faire le point du mois | Depuis le mois, retrouver toutes les tâches ouvertes des jours, semaines et pages du mois. Reporter, planifier, terminer ou barrer. Annuler une décision. Fermer au milieu de la revue, rouvrir hors ligne et retrouver la sélection et les tâches restantes. Détails dans [P7 L6.1](ROADMAP_P7.md). |
| Bilan du mois · réalisé le 30 novembre | Relire les chiffres et les mots du mois, puis écrire ou corriger « Ce que je retiens », y compris hors ligne. |
| Gratitude · réalisée le 30 novembre | Dès 18 h locales, écrire une note datée dans la collection depuis le jour ou la semaine, ou écarter la question pour la soirée. |
| Clé des puces · réalisée | Depuis Collections, consulter la légende et définir jusqu’à six signes à saisir en début de ligne. |
| Rubans marque-pages · réalisés | Marquer trois pages au choix, les retrouver hors ligne et restaurer leurs rubans avec le carnet. |
| Manuel de Carnet (P8a) | Terminé. Le manuel accessible, les jetons partagés et le catalogue des libellés historiques sont intégrés au build et vérifiés en CI locale. |
| Pages et recherche (P9) | Arborescence, rétroliens, palette, historique et modèles de période disponibles hors ligne. |
| Éditeur de blocs (P8b) | Édition riche, classement, presse-papiers et annulation locale disponibles. La commande `/` propose aussi le bloc « Vue de base ». |
| Bases de données et vues (P10) | Une collection devient une base éditable et consultable hors ligne, avec des vues enregistrées et intégrables. Le banc de requêtes respecte le budget de 10 ms. |
| Rendu WebGPU (P11) | Traits et autocollants, diffusion de l’encre, pli des pages et effets de saison intégrés. Le banc mesure chaque scène. La validation sur le téléphone de référence reste ouverte. |
| Bureau GPUI (P12) | Journal et bases en fenêtres natives, dessin et échange de sauvegardes avec le web. Vérifications avec lecteurs d’écran et tablettes physiques en attente. |
| Imports, exports et rappels (P14) | Transférer ses documents, imprimer le mois et recevoir ses rappels locaux. |
| Tes appareils (P13) | Synchronisation chiffrée facultative par relais personnel, récupération et liens de lecture. |
| Répétitions au crayon · réalisées le 1er décembre | Depuis les actions d’une ligne du jour, choisir un rythme. Le jour venu, la ligne est proposée au crayon : la garder, l’écarter pour cette fois ou arrêter la répétition. Une occurrence manquée ne s’accumule pas. Liste dans Réglages → Écriture. Les séries iCalendar importées sur le web et le bureau suivent le même parcours au crayon. |
| Recette terrain · en parallèle de l’hébergement HTTPS | Le redémarrage de Chrome hors ligne a été vérifié sous HTTPS local en profil Pixel 7. Sur l’Android de référence, refaire le parcours depuis l’icône installée et consigner le modèle, le résultat et tout obstacle dans « Recette téléphone ». La recette manuelle Gboard et TalkBack est reportée. |
| Un cycle mensuel d’usage | Pendant 30 jours, noter les captures abandonnées, les tâches recopiées et les notes difficiles à retrouver. Chronométrer la revue en indiquant le nombre de tâches. |
| Décision après le cycle | Choisir le lot d’après les difficultés rencontrées. Une capture trop lente oriente vers la saisie rapide, la recherche laborieuse vers les liens ou l’index. La recette téléphone reste à consigner pour l’usage réel de l’éditeur. |

Le premier jalon utilise le schéma 1. Chaque nouveau déplacement garde son geste et sa destination
dans la trace de départ. Une ancienne trace sans geste conserve le signe `>`. P8b conserve ces traces et couvre les blocs, les marques et l’annulation par ses tests de compatibilité.

Les lots P8 à P14 décrivent les options à plus long terme. Les bases et le bureau GPUI sont disponibles. Les sauvegardes locales restent disponibles indépendamment de la synchronisation P13.

## 13. Risques

| Risque | Parade |
| --- | --- |
| L'éditeur de blocs casse la saisie mobile (Gboard, dictée) | DOM `contenteditable` maîtrisé, pas de canvas pour la saisie ; recette Pixel à chaque lot de P8b |
| GPUI change sous nos pieds (pas de version publiée, pré-1.0) | révision épinglée, couche d'adaptation fine, GPUI limité au bureau tant que les portes ne sont pas vertes |
| Le modèle de blocs rend les vieux carnets illisibles | schéma vers l'avant seulement (§ 3.3 de la roadmap), import du schéma 1 testé, version de sécurité avant migration |
| Le moteur de requêtes en wasm est lent sur téléphone | index incrémentaux, banc en CI, budget 10 ms |
| L'ambition « Notion » dilue le carnet | chaque fonction doit servir la méthode (jour, migration, future log) ou la relecture ; sinon hors champ |
| Poids du premier chargement | modules chargés à la demande (bases, import, GPUI web), budget par phase dans le commit |

## 14. Hors champ (pour l'instant)

Édition à plusieurs en temps réel, espaces d'équipe, permissions fines, API publique, IA générative
intégrée, publication web de pages, intégrations tierces (Slack, Google Agenda en écriture).

## Sources (état de GPUI et des kits, vérifié le 23 novembre 2026)

- État de GPUI (plateformes, AccessKit, IME, kits) : rapport « rust-gui-desktop-ecosystem-state », chapitre GPUI.
- `gpui-pre-web` 0.3.x (plateforme web de GPUI, WebGPU + repli WebGL2, une fenêtre) : docs.rs.
- `gpuikit` 0.9.0 (iamnbutler, MIT/Apache-2.0, bureau et navigateur) : docs.rs.
- `gpui-component` (longbridge, Apache-2.0) : github.com/longbridge/gpui-component.
- Saisie web de GPUI pour Gboard : zed-industries/zed PR #63201.
- Design system du NHS : service-manual.nhs.uk/design-system.
