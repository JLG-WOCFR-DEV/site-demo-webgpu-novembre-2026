# Presse pour le Web — guide de réalisation des lots 11 à 22

Plan proposé le 13 décembre 2026 à partir de `5c10490`. Les chemins et symboles de départ correspondent à cette révision.
Les noms marqués « proposé » décrivent de nouvelles interfaces.

## État d'avancement

| Sous-lot | Objet | Statut | Preuves / notes |
|---|---|---|---|
| **0** | Témoin reproductible (`5c10490`, Node `v22.23.4`, Rust `1.98.0`) | validé | Témoin négatif encodé dans `site.test.ts` (contexte mono-page produit `#apercu-`/`#collection-`) ; 2 fragments en dur corrigés (`haut.ts`, `marchand-collection.ts`) |
| **11a** | `planifierSite` + `rendreSite` (4 pages Maison en mémoire, zéro fragment) | validé | `src/vitrine/site.ts`, `src/vitrine/site.test.ts` (7/7 tests : 4 pages, liens relatifs sans fragment, déterminisme, `/maison/`, homonymes, noms réservés, catalogue vide) |
| **11b** | Manifeste versionné (TS + Rust), écriture atomique, `presse construire`, `presse-cli verifier-site` | validé | `crates/presse-schema/src/publication.rs`, `crates/presse-cli/src/site.rs` (4 pages, 138 liens en 27 ms), `src/vitrine/site-disque.ts`, `site-disque.test.ts` (HTTP 200/404 sous `/maison/`, rollback atomique), `presse construire` |
| **11c** | Hydratation sans reconstruire le DOM existant (`armer` sur HTML pré-rendu) | validé | `estPrerendu` et `hydrater` dans `src/vitrine/page.ts` (conserve les nœuds pré-rendus et arme collection/fiche sans réécrire `innerHTML`) |
| **11d** | Canoniques, Open Graph, JSON-LD `Product`, `sitemap.xml`, `404.html`, contrôle anti-divergence | validé | Générés depuis les mêmes objets dans `site.ts` et vérifiés par `presse-cli verifier-site` sur les 4 boutiques complètes (Maison, District, Tribus, Atelier) |
| **12a** | Parcours accessibilité automatisés (sans JS, repères, focus, noms accessibles, contraste AA, navigateur) | validé | `src/vitrine/site-a11y.test.ts` + `npm run essai:multipage` (Chrome réel : Maison sans JS + Retour ×2 + 404, clavier `#v-contenu`/Entrée, 320 px + réduit + sans GPU, District/Tribus/Atelier sans JS, Studio `dist/`) |
| **13a** | Signal temporel unifié `Instant`, freinage analytique multi-fréquences (60–165 Hz), CSS + GPU | validé | `src/gpu/signal.ts`, `src/gpu/signal.test.ts` (écart `< 1e-6 px` entre 60/90/120/144/165 Hz et cadence irrégulière ; pause d'onglet sans saut ; CSS + GPU identiques ; mode réduit) |
| **13b–13c** | Description de scène déterministe et cache partagé compatible (appareil, format, taille, usages) | validé | `src/gpu/scene.ts`, `src/gpu/scene.test.ts` (détection cycle/manquant/doublon/retour temporel ; partage masque 2 consommateurs ; invalidation perte GPU et 10 cycles redim zéro fuite) |
| **14a–14b** | Sonde de coût réel (intervalle/JS/GPU séparés) et gouverneur 165 Hz + budget décoratif d'abord | validé | `src/gpu/mesures.ts`, `src/gpu/mesures.test.ts`, `src/gpu/governor.ts` (`budgetDecoratif`, palier 165 Hz, mode fixe fidèle, texte préservé), `src/gpu/governor.test.ts` |
| **15a–15b** | Transition partagée Maison : propriétaire unique, recadrage sans étirement, scénarimage, retour/interruption | validé | `src/vitrine/transition.ts`, `src/vitrine/transition.test.ts`, relié dans `src/vitrine/marchand-vol.ts` (zéro animation clavier, 4 phases, retour 20/50/90 %, double clic, carte filtrée) |
| **16** | Verre sur commande (repli AA garanti) et lentille de navigation organique | validé (cœur pur) | `src/presse/lentille-nav.ts`, `src/presse/lentille-nav.test.ts` (contraste ≥ 4,5:1 tous fonds/sans GPU/couleurs forcées ; glissement 60–144 Hz invariant ; statique au clavier/réduit/tactile) |
| **17** | Échelle typographique éditoriale responsive (5 rôles, 3 compositions) | validé (cœur pur) | `src/presse/echelle-typo.ts`, `src/presse/echelle-typo.test.ts` (`clamp(rem + vw)` pour Maison/District/Tribus, lisibilité 320 px et zoom 200 %) |
| **18** | Profondeur et caméra à 3 plans avec calcul de marge sans bord découvert | validé (cœur pur) | `src/presse/camera-plans.ts`, `src/presse/camera-plans.test.ts` (horizon/sujet/premierPlan, couverture garantie à `p=0..1` de 320 à 1920 px, mode réduit) |
| **19** | Matière et lumière cohérente multi-surfaces (4 matières × 3 profils + repli AA) | validé (cœur pur) | `src/gpu/lumiere-scene.ts`, `src/gpu/lumiere-scene.test.ts` (papier/verre/textile/métal sous jour/atelier/nuit, voile AA, amplitude nulle sans GPU) |
| **20** | Studio : recherche par intention, vue temporelle 3 pistes, bilan de vérification et lien bac à sable | validé | `src/studio/intentions.ts`, `intentions.test.ts`, branché dans `sampler-presse.ts` (recherche par intention + lien bac à sable) et `page-effet.ts` (bouton bac à sable, panneau Vérification, séquence 3 pistes accessible au clavier) ; vérifié en Chrome via `essai:multipage` |
| **21** | Six sites vitrines multipages de référence (Maison, Forma, Chromatic, Abysses, Orbital, Mémoire) | validé | `src/createur/site.ts`, `sites-reference.ts`, `sites-reference.test.ts` (tous validés par `presse-cli verifier-site` + a11y sans JS) + `presse construire <nom>` |
| **22** | Paquet autonome `@presse-webgpu/core`, test consommateur vierge et documentation | validé | `packages/presse-sdk/`, `tools/build-sdk.mjs`, `tools/essai-sdk-consommateur.mjs` (`npm run essai:sdk` : 11 fichiers, 405 ko, consommé sans DOM ni Studio), `docs/DEMARRAGE-RAPIDE.md` |

## 1. La démonstration qui décide du premier cycle

**Maison Brume** doit permettre de choisir un produit dans une collection, d'ouvrir sa fiche, de partager son URL
et de revenir exactement à sa carte. Une personne qui reçoit le lien doit retrouver la même pièce, son image,
son nom, son prix et sa description dès la réponse HTML. Ce parcours doit rester possible au clavier, sur mobile,
sans WebGPU et, pour la lecture et les liens, sans JavaScript.

Au pointeur, la photo choisie reste le point fixe du regard. Son cadre s'agrandit, le recadrage évolue sans étirement,
la grille s'efface, puis le nom de la pièce prend la place du titre de collection. La lumière se stabilise au repos.
Au retour, la même carte réapparaît à sa position. Une navigation interrompue garde une page lisible et utilisable.
Le panier reste une simulation clairement signalée. Aucune commande réelle, collecte ni intégration de paiement.

**Premier jalon livrable** — une collection, deux produits, quatre pages HTML dont l'accueil, un test sans script,
un test au clavier et un essai graphique isolé. Le premier jalon peut sortir avec une navigation classique.
Ajouter ensuite la transition et comparer son apport avec ce témoin. Une scène plus ambitieuse attend que ce trajet fonctionne.

### Ce qu'il faut conserver

- Lire [AGENTS.md](../AGENTS.md), [PRESSE.md](../PRESSE.md) et les décisions [Web et Rust](ROADMAP-NSH-GPUI.md).
  Retrouver les preuves antérieures dans [le moteur](ROADMAP-FRAMEWORK.md) et [le Studio](ROADMAP-STUDIO.md).
- Rust vérifie les contrats, les shaders et les fichiers de sortie. TypeScript produit le HTML depuis les fonctions
  existantes et anime le DOM. Le navigateur assure les liens, le défilement, la sélection et les formulaires.
  Reporter tout portage WASM jusqu'à identification d'un calcul coûteux et mesure du coût des transferts.
- Une seule définition des effets dans `src/registre/effets.ts`. Un seul rendu des composants partagé avec Vitrine.
  Préserver l'export autonome, les anciennes adresses à fragment, les projets enregistrés et les démos existantes.
- Tests et documents en français. Aucune modification manuelle de `public/legacy/` ou du code tiers.
  Laisser les décisions de publication, de commit et de déploiement à la demande en cours. Aucun workflow GitHub à créer.

## 2. Ordre et responsabilité

La répartition est interchangeable. Avec un seul agent, suivre les lignes dans l'ordre et relire le diff après chaque sous-lot.
Avec deux, utiliser des copies isolées issues du même commit. Désigner une seule personne pour intégrer les changements communs.

| Étape | Gemini, parcours public et Studio | Opus, moteur et mesures | Condition pour avancer |
|---|---|---|---|
| 0 | Relever le HTML et les liens de Maison | Établir le témoin GPU et les règles de mesure | Même révision, scénarios et machines documentés |
| 1 | 11a puis 11b, export minimal | 13a, signal pur et tests de temps | Les deux expériences sont indépendantes |
| 2 | 11c–d puis 12, navigation et accessibilité | 13b–c puis 14, rendu et adaptation | Vérifier le contrat Maison ensemble |
| 3 | Vérifier liens, historique et focus du lot 15 | Réaliser le mouvement du lot 15 | Trajet complet validé avec et sans effet |
| 4 | 17 puis 18, typographie et espace | 16 puis 19, verre et matières | Une démo isolée et un repli par famille |
| 5 | 20, puis 21 site par site | 22a, paquet local, puis aide aux mesures du 21 | Studio et site consommateur indépendants |
| 6 | Vérifier la prise en main depuis un dossier vierge | 22b, documenter la distribution | Aucun envoi à un registre sans demande explicite |

Le lot 12 commence par ses tests dès 11a. Le lot 14 peut mesurer avant 13b. Le lot 15 attend 11c, 12 et 13a.
Les lots 16 à 19 ne dépendent du graphe 13c que s'ils consomment une texture commune. Le lot 20 peut présenter
les premiers effets validés sans attendre toutes les familles. Le lot 22a peut démarrer dès que l'API du lot 15 est stable.

**Intégration.** Gemini garde `src/vitrine/`, Opus garde `src/gpu/`. Pour le lot 15, Opus livre un contrôleur
de mouvement testé sur un exemple isolé. Gemini branche ce contrôleur aux liens de Vitrine. Un seul intégrateur
modifie les fichiers partagés tels que `package.json`, `vite.config.ts`, `PRESSE.md`, le registre et ses coûts.
Régénérer les fichiers dérivés après intégration. Éviter deux builds dans la même copie.

## 3. Lot 0 — établir un témoin reproductible

1. Relever `git status -sb`, `git rev-parse HEAD`, les versions de Node, Cargo, Chrome, le système, le GPU,
   le mode matériel ou logiciel, la fréquence, la taille et la densité de l'écran. Préserver les modifications locales.
2. Construire la révision de référence et exécuter les contrôles de la section 9. Conserver les sorties et les avertissements
   par fichier. Un échec ancien se démontre sur la référence dans les mêmes conditions.
3. Examiner successivement le HTML servi, le DOM après montage et l'export autonome de Maison. Relever le nombre de liens
   vers une fiche accessible directement, le contenu sans JS, les requêtes en erreur et le focus au retour.
4. Capturer sur ordinateur et mobile l'accueil, la collection et la fiche. Pour le moteur, utiliser aussi
   `index.html`, `presse.html`, `diapo-demos.html` et `folio.html`. Distinguer une page à moteur global
   d'un composant qui possède son propre canvas. L'absence de `gl-on` n'indique pas à elle seule une panne.
5. Ranger les preuves locales dans `test-results/web/<lot>/<revision>/` avec commandes, résultats JSON, images et limites.
   Joindre un résumé durable au compte rendu. Aucune dépendance à un chemin temporaire propre à une machine.

## 4. Lot 11 — produire un site multipage avec Vitrine et Rust

### 11a · Contrat et quatre pages sans navigateur

**Départ.** Lire `src/vitrine/modele.ts` (`migrer`), `source-catalogue.ts` (`validerCatalogue`),
`rendu.ts` (`contexte`, `htmlPage`), `marchand-collection.ts` (`htmlCollection`, `htmlFiche`) et `export.ts`.
Le mode autonome inclut déjà le HTML de l'accueil. Les démos chargent le préréglage dans `demo.ts`.
Le contexte utilise actuellement `#apercu-…` et `#collection-…`. Le routeur interne utilise aussi `#fiche-…`.

1. Créer une fixture locale déterministe à partir de Maison, avec deux identifiants stables, une collection,
   une variante épuisée et une image locale par pièce. Utiliser des données fictives. Ne contacter aucune boutique.
2. Isoler une fonction pure proposée `planifierSite(document, options)` sous `src/vitrine/`. Elle retourne
   des routes avec type, identifiant, chemin, titre, description et références de ressources. L'origine publique
   et la base de déploiement sont explicites. Distinguer le chemin URL et le chemin disque.
3. Rendre sous Node l'accueil, la collection et les deux fiches avec les fonctions existantes. Séparer les imports
   qui utilisent `window`, les styles ou les modules virtuels de Vite. Partager l'enveloppe, le fil d'Ariane et les liens.
   Surcharger `lienProduit` et `lienCollection` dans le contexte site. Rechercher aussi les fragments écrits en dur.
4. Tester le résultat en mémoire avec `node-html-parser`. Suivre chaque lien depuis l'accueil, comparer les identifiants,
   les prix et les descriptions à la fixture. Chaque fiche doit avoir un titre principal et une image dimensionnée.

**Sortie attendue pour la fixture** (exemples de noms proposés).

```text
index.html
collections/assises/index.html
produits/alba/index.html
produits/nacre/index.html
```

Le test doit échouer si une fiche manque ou si le seul chemin vers elle est un fragment. Un second rendu doit donner
le même résultat. Aucun changement de format des documents Vitrine n'est nécessaire pour cette étape.

### 11b · Construire et vérifier les fichiers

- Définir un manifeste de publication versionné (`manifeste.json`), distinct de la sauvegarde de l'éditeur, partagé en
  parité stricte (`deny_unknown_fields`) avec `crates/presse-schema/src/publication.rs`. Contrat complet d'une entrée :

```json
{
  "version": 1,
  "origine": "https://exemple.test",
  "base": "/maison/",
  "langue": "fr",
  "pages": [
    {
      "type": "produit",
      "id": "p01",
      "chemin": "produits/alba/",
      "fichier": "produits/alba/index.html",
      "titre": "Alba · Maison Brume",
      "description": "Description courte de la pièce.",
      "canonique": "https://exemple.test/maison/produits/alba/",
      "ressources": ["boutique/campagne-1000.jpg"],
      "produit": { "nom": "Alba", "prix": 180, "devise": "EUR", "enStock": true }
    }
  ],
  "redirections": []
}
```

- TypeScript construit le plan et les chaînes HTML (`src/vitrine/site.ts`). Rust lit `manifeste.json` dans
  `crates/presse-schema` (`publication.rs`) et contrôle le répertoire produit via `presse-cli verifier-site <dossier>` :
  validation HTML (`valider.rs`), existence sur disque de chaque page et de chaque lien interne relatif, absence de
  collision de casse ou de traversée de dossier, URL canoniques exactes (jamais de double préfixe `base`), cohérence
  des prix entre manifeste et HTML, et présence de `sitemap.xml`. Un test commun accepte et refuse les mêmes exemples en TS et en Rust.
- Prévoir dans `tools/presse/cli.mjs` une commande **proposée** `presse construire <projet> --sortie <dossier> --origine <url> --base /maison/`.
  Documenter les prérequis, les codes de sortie et le diagnostic si le binaire Rust est absent. Le build normal du dépôt
  doit continuer à fonctionner indépendamment de cette commande.
- Utiliser un dossier de préparation dédié. Refuser les chemins absolus, les sorties du dossier, les collisions de casse,
  de translittération ou de nom réservé et les fichiers inconnus à écraser. Si le contrôle échoue, garder le dernier site valide.
  Tester les accents, les espaces, une base imbriquée et deux produits homonymes. Préserver le lien d'un produit renommé
  via une correspondance persistante entre identifiant et adresse, ou signaler explicitement la migration requise.
- Servir le résultat sur un serveur statique local sans redirection générale vers l'accueil. Contrôler les réponses HTTP,
  les CSS, polices, images et liens relatifs depuis chaque profondeur. Tester `/` et `/maison/`. Une URL absente rend 404.

### 11c · Ajouter les interactions sans perdre le HTML

Dans `src/vitrine/page.ts`, le montage reconstruit actuellement la racine. Prévoir un chemin séparé qui attache
`armer`, `armerCollection` ou `armerFiche` à la vue déjà rendue, une seule fois. Dans `armer.ts`, distinguer
la fiche navigable, l'aperçu rapide et l'ajout au panier. Préserver le clic modifié, le bouton milieu, le menu contextuel
et le comportement de Retour. La navigation native doit fonctionner même si un module graphique ne charge jamais.

**Preuves.** Le même nœud de titre survit à l'activation du JS. L'image principale ne disparaît pas. Une action
ajoute une seule ligne au panier. Recharge directe, nouvel onglet et retour après défilement retrouvent le bon produit.
Sans JS, conserver les liens et masquer les commandes exclusivement interactives qui seraient inertes.
Rejouer les tests des exports autonomes, du panier et des anciennes adresses.

### 11d · Référencement et généralisation

1. Générer titre, description, langue, URL canonique absolue et aperçu social par page. Le sitemap énumère uniquement
   les pages publiques canoniques. Exclure l'éditeur, les aperçus et les états privés. Les filtres temporaires restent hors sitemap.
2. Dériver les données structurées du même produit que le HTML, avec échappement adapté au bloc JSON.
   Vérifier devise, prix, variante et stock. Omettre toute offre fictive présentée comme réelle, tout avis inventé et toute donnée absente.
3. Réserver les dimensions des images et adapter `srcset` et `sizes`. Éviter le chargement différé de l'image principale
   visible. Mesurer son chargement avant d'ajouter un préchargement. Tester un catalogue vide et un catalogue importé.
4. Ajouter un contrôle du site de sortie à la CLI. Faire échouer une fixture pour lien cassé, canonique incohérente,
   doublon d'URL ou divergence de prix. Vérifier que la base de déploiement n'est jamais répétée.
5. Après Maison, valider District et Tribus. Étendre ensuite le contrat au Créateur et aux articles. Prévoir les langues
   supplémentaires quand de vraies traductions sont disponibles.

Références Google pour [les adresses marchandes](https://developers.google.com/search/docs/specialty/ecommerce/designing-a-url-structure-for-ecommerce-sites)
et [les fiches produit](https://developers.google.com/search/docs/appearance/structured-data/product).
Une validation technique ne garantit ni indexation ni résultat enrichi.

## 5. Lot 12 — vérifier l'expérience accessible

**12a · Automatiser les parcours.** Étendre les contrôles de `tools/presse/doctor.ts` et
`doctor-navigateur.mjs` après un test Playwright autonome du site produit. Le diagnostic actuel travaille
sur le dépôt et son build. Prévoir explicitement une racine d'export pour le nouveau scénario. Séparer les constats
du HTML initial et ceux du navigateur. Les modes « sans script », « sans WebGPU » et « mouvement réduit »
doivent pouvoir échouer indépendamment. Signaler toute mesure indisponible.

| Épreuve | Manipulation | Résultat requis |
|---|---|---|
| Lecture | Désactiver JS, suivre la collection puis une fiche | Nom, prix, image, texte et retour disponibles |
| Clavier | Tab, Maj+Tab, Entrée, Échap, Retour | Focus visible, ordre logique, aucune animation lancée par le clavier |
| Dialogue | Ouvrir puis fermer le zoom et le panier | Focus contenu pendant l'ouverture puis restitué au déclencheur s'il existe |
| Geste | Utiliser une galerie sans glisser | Boutons nommés, état courant annoncé, action équivalente |
| Affichage | 320 px CSS, zoom réel à 400 %, couleurs forcées | Lecture possible, aucune commande recouverte par une barre fixe |
| Mouvement | Activer la réduction avant puis pendant la visite | Aucun déplacement ample, contenu final accessible, arrêt des boucles concernées |
| GPU | Simuler indisponibilité, erreur de compilation puis perte | Aucun texte effacé, commande toujours utilisable, reprise sans doublon |

**12b · Vérifier à la main.** Écouter une fiche, la sélection d'une variante et le panier avec NVDA ou VoiceOver.
Comparer noms et rôles avant et après amélioration graphique. La copie décorative est ignorée des aides techniques
et ne contient aucun élément tabulable. Tester le contraste aux moments les plus défavorables sur verre, vidéo
et photographie. Prévoir un fond stable si le contraste varie. Seuils usuels du texte AA, 4,5:1 pour le texte courant
et 3:1 pour le grand texte. Vérifier les commandes de pause pour les mouvements continus concernés.

**12c · Studio.** Afficher le problème à côté du réglage fautif, avec un exemple de correction et un lien vers
la section. Distinguer erreur certaine, risque à vérifier et contrôle manuel en attente.
Conserver la cible [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Un test automatique ne certifie pas la conformité.

## 6. Lots 13 et 14 — composer les effets et réguler leur coût

### 13a · Un signal temporel, deux usages

Lire `src/gpu/clock.ts`, `src/presse/timeline.ts`, `gesture.ts` et `scroll.ts`. L'horloge virtuelle, les ressorts,
la recherche temporelle et le défilement natif existent. Partir d'une progression de collection qui pilote à la fois
le recadrage CSS d'une photo et un paramètre lumineux GPU. L'exemple doit rester utilisable en CSS seul.

- Interface interne proposée pour un instant donné, en lecture seule.

```ts
type Instant = Readonly<{
  tempsMs: number
  deltaS: number
  progression: number
  vitesseParSeconde: number
  mouvementReduit: boolean
}>
```

- Implémenter dans `src/gpu/signal.ts` (testé par `src/gpu/signal.test.ts`) :
  - Échantillonner une fois par image active. Lire la géométrie avant les écritures. Partager la même valeur
    entre CSS (`--signal-p`, `--signal-v`) et WGSL (rappel GPU). Arrêter les abonnements au démontage. Aucun deuxième moteur de temps ni réveil permanent.
  - Intégrer le freinage exponentiel analytiquement sur l'intervalle `[0, dt]` :
    `v(dt) = v0 * exp(-k * dt)` et `dx = v0 * (1 - exp(-k * dt)) / k` (au lieu d'Euler naïf `v * dt`),
    garantissant l'invariance exacte par sous-division temporelle entre 60, 90, 120, 144, 165 Hz et cadence irrégulière.
  - Utiliser `manualClock` et `advance` pour simuler 60, 90, 120, 144 et 165 Hz, puis une cadence irrégulière.
    Tester le signe de la vitesse, un changement de cible à mi-course, une pause d'onglet et une reprise sans saut.
- Critère proposé pour un lancer libre de 1 000 px/s sur une seconde, mêmes paramètres et aucune butée,
  écart maximal d'un pixel CSS entre fréquences (attendu `< 0,001 px` avec intégration analytique). Rejouer le même instant doit produire le même état visuel.
  Distinguer explicitement les simulations temporelles des essais sur écran réel.

### 13b · Décrire une scène sans changer son rendu

Relever l'ordre de `src/gpu/chain.ts` et les opérations effectives de `engine.ts`. Pour une scène limitée à une image,
un masque et une lumière, déclarer les entrées, la sortie, le format, la taille et la cause de recalcul de chaque étape.
Respecter les opérations déjà fusionnées dans `composite-plein.ts`. Construire un plan déterministe testé hors GPU.
Détecter entrée manquante, dépendance circulaire et deux producteurs incompatibles. Réserver les retours temporels
aux ressources explicitement conservées de l'image précédente. Aucun changement de chemin par défaut à ce stade.

### 13c · Éprouver le partage sur deux consommateurs

Ajouter un deuxième consommateur du même masque. Comparer les allocations et les soumissions avec le témoin.
N'utiliser ensemble que des ressources compatibles par appareil, format, dimensions, usages et durée de vie.
Vérifier redimensionnement, changement de densité, montage et démontage répétés, perte puis reprise de l'appareil
via `src/components/device.ts` et `src/gpu/ressources-moteur.ts`. Ne jamais réutiliser une texture de l'ancien appareil.

**Décision.** Garder uniquement si le partage supprime au moins un calcul ou une allocation redondante mesurable,
sans nouvelle image blanche, scintillement, dérive mémoire ou régression au repos. Sinon conserver les tests
et la description de scène, puis retirer le chemin expérimental. Aucun nouveau système public avant deux usages réels.

### 14a · Établir le coût réel

Le gouverneur de `src/gpu/governor.ts` ajuste déjà la résolution globale, protège la netteté du texte et propose
`data-presse-quality="fixe"`. `cadence.ts` gère les scènes au repos. Le registre classe les coûts GPU par estimation.
Conserver ces distinctions et mesurer séparément l'intervalle entre images, le temps JS, le temps GPU quand disponible,
les images manquées, les dimensions des textures et les octets alloués estimés. Un intervalle entre images ne mesure
pas le temps du shader. Un adaptateur disponible ne prouve pas qu'une image lisible a été affichée.

### 14b · Réduire d'abord le coût des éléments décoratifs

1. Sur une scène sollicitant le GPU, réduire d'abord la résolution d'un flou ou d'un champ de fluide, puis le nombre
   d'échantillons décoratifs. Maintenir les caractères, contours, commandes et zones cliquables à leur précision.
2. Étendre le gouverneur existant. Prévoir un délai avant baisse et une remontée plus lente. Vérifier le palier 165 Hz,
   les changements d'écran et les intervalles aberrants. Le mode fixe reste un témoin fidèle.
3. Enregistrer un parcours de défilement et un lancer identiques en qualité fixe et adaptative. Alterner l'ordre
   des essais. Comparer médiane, p95, part des intervalles dépassant 1,5 période, temps de récupération et captures.
4. Sur une scène statique stabilisée, viser zéro nouvelle soumission GPU pendant cinq secondes sans entrée.
   Séparer les scènes avec vidéo ou animation volontaire. Comparer dix cycles de redimensionnement et de fermeture
   pour détecter les fuites. Garder l'adaptation locale uniquement si les images manquées diminuent sur la scène chargée
   et si le témoin léger conserve sa netteté et sa cadence.

## 7. Lots 15 à 19 — direction artistique et composants réutilisables

### 15 · Maison, du catalogue à la fiche

**15a · Navigation.** Partir de `src/vitrine/marchand-vol.ts`, `src/presse/flight.ts`, `vol-natif.ts` et `sweep.ts`.
Choisir un seul propriétaire par navigation. Utiliser la transition native si les deux extrémités sont connues et prêtes.
Sinon utiliser le vol JS existant si la géométrie est sûre, ou le lien ordinaire. Ne jamais bloquer la navigation
en attendant le GPU, une police ou une image. Réserver l'effet au pointeur. Le clavier suit directement le lien.

**15b · Scénarimage proposé.** Choisir une durée et une courbe existantes dans PRESSE.md. Les pourcentages
désignent des positions sur cette durée, avec recouvrement volontaire.

| Progression | Image | Typographie et interface |
|---|---|---|
| 0–20 % | Fixer les coordonnées et le point d'intérêt de la photo | Retirer les légendes voisines, garder le repère de collection |
| 15–70 % | Agrandir le cadre, interpoler le recadrage sans modifier le ratio du sujet | Remplacer le surtitre puis révéler le nom par ligne |
| 55–90 % | Faire apparaître la lumière latérale avec une faible amplitude | Installer prix, description et choix de variante |
| 90–100 % | Rendre la main à l'image réelle, supprimer la copie | Stabiliser les commandes et supprimer les styles temporaires |

Le contenu HTML reste disponible dès le départ. Prévoir une photo verticale, une horizontale, un titre sur trois lignes
et une image lente. Relever des captures à 0, 25, 50, 75 et 100 %, plus une vidéo à vitesse normale.
Tester Retour à 20, 50 et 90 %, double clic, changement d'orientation, disparition d'une carte après filtrage et réseau lent.
Après chaque essai, contrôler URL, image, titre, défilement, focus et absence de voile résiduel. Distinguer vrai retour
depuis le cache historique et retour simulé. Rejouer aussi les interactions de Folio.

**15c · Réemploi.** Refaire le trajet avec une photographie de Folio et une fiche éditoriale. Extraire seulement
les éléments réellement communs. Exposer ensuite un préréglage dans le Studio, avec retour au lien simple.

### 16 · Verre et navigation organique

- **16a** — Sur une seule commande au-dessus d'une photo, régler épaisseur apparente, réfraction et liseré.
  Réutiliser `src/presse/verre.ts`, `goo.ts`, `menu-organique.ts` et les adaptateurs autorisés. Définir précisément
  la texture de fond disponible. Pour un arrière-plan inaccessible, utiliser un fond CSS suffisamment contrasté.
- **16b** — Faire glisser une lentille entre deux entrées de menu. La fusion reste décorative. Les liens, zones
  tactiles et indicateurs de focus restent stables. Sur écran tactile, aucune fonction ne dépend du survol.
- **Preuve** — Fond clair, sombre, détaillé et animé, réduction du mouvement, couleurs forcées et GPU absent.
  Comparer la commande seule puis le menu complet. Les libellés restent nets et les clics visent toujours le bon lien.

### 17 · Typographie éditoriale

- **17a** — Définir dans les jetons une échelle responsive pour surtitre, titre, introduction, prix et action.
  Prototyper trois compositions à contenu identique. Vérifier texte long, accents, police tardive, agrandissement et largeur étroite.
- **17b** — Relier les rôles à des pistes de `timeline.ts` et aux découpes de `cinetique.ts`. Préserver le texte sélectionnable,
  les liens, l'emphase et le focus. Ne pas redécouper à chaque image. Tester une animation interrompue par Tab.
- **Preuve** — Même lecture dans l'arbre d'accessibilité avant et après, aucun mot rogné après changement de largeur.
  Rejouer `tools/essai-cinetique-focus.mjs`. Reprendre les mesures du lot 5 avant de changer l'atlas ou la mesure du texte.

### 18 · Profondeur et caméra

- **18a** — Partir des trois plans de `parallaxe.html`. Relier horizon, sujet et premier plan à une progression commune.
  Marquer le point d'intérêt et calculer la marge de chaque plan aux deux extrêmes pour ne jamais découvrir le bord.
- **18b** — Tester une carte de profondeur facultative sur une image, puis un produit de `src/components/objet/`.
  Garder la photographie de référence si le modèle arrive tard. Préserver le défilement natif et la lecture linéaire.
- **Preuve** — Sans GPU, rotation du mobile, fenêtres très larges, déplacement rapide en sens inverse, touche Fin et zoom.
  Aucun piège de défilement, bord vide ou texte dépendant de la caméra.

### 19 · Matières et simulations

- **19a** — Construire deux matières contrastées, métal brossé et papier encré, sur les mêmes masque et éclairage.
  Examiner `src/presse/metal.ts`, `src/gpu/paper.ts`, `wgsl.ts` et `src/components/matiere/`. Déclarer les espaces
  de couleur, l'alpha, la résolution et les paramètres. Réutiliser les groupes compilés à la demande du lot 7b.
- **19b** — Appliquer chacune à une image puis à une silhouette de titre. Une seule simulation pilote l'encre.
  Prévoir un seuil de repos et un réveil à l'interaction. Conditionner tissu, particules et iridescence aux coûts observés.
- **Preuve** — Comparer quatre scènes aux mêmes instants, relever démarrage, coût actif, sommeil puis réveil.
  Toute compilation différée doit conserver une image lisible. Contrôler les shaders avec Naga et Dawn.

## 8. Lots 20 à 22 — rendre Presse facile à adopter

### 20 · Studio et démonstrations indépendantes

1. **20a · Trouver.** Partir de `src/registre/effets.ts` (catégories et usages), `src/studio/filtres.ts`,
   `hub.ts` et `page-effet.ts`. Proposer deux entrées complémentaires, par intention et par technique, sur les mêmes données.
   Une personne qui cherche « ouvrir une fiche » doit trouver le vol sans connaître son moteur graphique.
2. **20b · Isoler.** Une recette, un seul paramètre changé à la fois, bouton de réinitialisation par groupe,
   comparaison au même instant et lien qui rétablit les réglages. Distinguer « effet seul », « composition »
   et « site complet ». Vérifier qu'un lien partagé fonctionne dans un profil vierge et que les anciens liens restent lisibles.
3. **20c · Composer.** Ajouter une vue temporelle aux réglages de `src/registre/parametres/` en s'appuyant sur
   `timeline.ts`. Commencer par trois pistes, photo, titre, action. Fournir des champs numériques et des boutons
   accessibles pour positionner chaque événement sans glissement. Réutiliser les icônes avec noms accessibles.
4. **20d · Vérifier.** Afficher poids JS mesuré, coût GPU estimé, mesures disponibles et scénarios restant à tester.
   Exporter un exemple minimal vers le bac à sable et contrôler son rendu après rechargement. Une personne extérieure
   doit pouvoir obtenir un exemple fonctionnel en partant du catalogue sans modifier les sources du dépôt.

### 21 · Six sites, six épreuves

Construire d'abord la scène centrale, puis une seconde page et la navigation. Valider chaque site avant le suivant.
Réutiliser les images locales autorisées et renseigner les crédits. Limiter les ajouts au moteur à ce qui est réutilisable.

| Site | Scène centrale | Ce qui doit rester utilisable en repli |
|---|---|---|
| Maison | Grille, recadrage de la pièce, verre et fiche | Accueil, liens, prix et fiche autonome |
| Forma | Plan architectural qui devient une grille éditoriale | Ordre de lecture et navigation par projet |
| Chromatic | Diaporama à inertie, titres de tailles variables et changement de palette | Précédent, suivant, légendes et sélection |
| Abysses | Traversée en profondeur, éclairage et onde interactive | Récit linéaire et ancres de chapitres |
| Orbital | Rotation d'un produit 3D du détail à la vue d'ensemble | Photos, dimensions et commandes équivalentes |
| Mémoire | Carte, chronologie et détail d'une archive | Liste filtrable, liens vers les notices et sources |

Chaque livraison comprend une scène isolée, un modèle réutilisable, une page complète, les contrôles du lot 12,
un relevé du lot 14 et une courte explication des réglages. Éviter de charger les dépendances des cinq autres sites.

### 22 · Distribution locale puis documentation

**22a** — Le paquet racine `pli` est privé et expose actuellement des sources TS. Examiner `package.json`,
`src/presse/index.ts`, `src/vitrine/public.ts` et les licences. Préparer un paquet de test distinct avec modules ESM,
types, styles et ressources versionnées. Vérifier les chemins d'images, de fontes et de shaders dans le paquet réel.
Tester `npm pack --dry-run` puis l'archive locale dans un projet Vite vierge et une page HTML simple avec la distribution
compilée. Vérifier que charger un seul effet n'embarque ni le Studio ni tous les modèles. Vérifier aussi l'import
côté serveur sans accès au DOM au niveau du module public.

**22b** — Fournir un démarrage rapide, une page exemple, une matrice des capacités, un guide de migration et une procédure
de mise à niveau. Un testeur doit pouvoir partir d'un dossier vide, installer localement, ouvrir la page, modifier
un réglage, construire et lire le résultat sans GPU. Nom définitif, licence de distribution, publication npm et déploiement
public restent des décisions séparées.

## 9. Contrôles communs et décisions

### Commandes existantes

Depuis la racine, Node ≥ 22.18, dépendances installées. Lancer les commandes séparément et relever chaque code de sortie.
Le build régénère `public/legacy/`. Préférer une copie isolée pour les mesures et comparer les fichiers générés au témoin.

```powershell
npx tsc --noEmit -p .
npm test
npm run valider
npm run build
npm test
git diff --check
```

Le second `npm test` exerce aussi les contrôles dépendants de `dist/`. Sous Windows, vérifier que `patch --version`
répond. Si Git pour Windows est installé à son emplacement courant, ajouter son dossier au seul terminal de test
avec `$env:Path += ';C:\Program Files\Git\usr\bin'`. Consigner les tests ignorés.

| Changement | Contrôles supplémentaires |
|---|---|
| Effet | Après build, `npm run mesurer:effets`, `npm run skill:tableau`, vérifier les écarts puis rejouer les tests |
| Rust | `cargo clippy --workspace --all-targets -- -D warnings` et `cargo test --workspace` |
| WGSL | `node --experimental-strip-types tools/verifier-wgsl-rust.mjs` et `npm run gpu:verifier`. Vérifier que le nouveau module fait partie de chaque inventaire concerné |
| Mouvement | Comparer les constats de `npm run valider` par fichier et règle. `npm run mouvement:audit` régénère un document |
| Vitrine, Folio | `node tools/visual/vitrine-panier.mjs` et `node tools/visual/folio-interactions.mjs` avec Chrome installé si nécessaire |
| Moteur | `npm run essai:repli`, `node tools/essai-composition.mjs` puis mesures ci-dessous |
| Budget | `npm run budgets` et `npm run -s presse -- doctor vitrine-maison.html --navigateur` sur la démo du dépôt |

Exemples pour une décision de performance sur le build du dépôt. Les parcours du nouvel export nécessitent leur propre test.

```powershell
npm run mesurer:demarrage -- --n 10 --verifier --lisible
node tools/mesurer-repos.mjs --duree 5 --only "index.html|presse.html"
```

**Protocole.** Tester la même révision de référence et la candidate sur la même machine, fenêtre, densité et alimentation.
Conserver 10 visites par cas pour une décision de démarrage, avec ordres inversés si le résultat est proche du bruit.
Pour l'animation, isoler 10 secondes de mouvement après échauffement, trois fois, puis mesurer le repos séparément.
À 60 Hz une période complète vaut 16,67 ms, à 120 Hz 8,33 ms. Inclure les intervalles longs observés pendant le geste.
Un GPU logiciel sert au contrôle fonctionnel. Pour conclure sur la fluidité mobile, utiliser un téléphone réel.

**Suivi après mise en ligne.** Objectifs [Core Web Vitals](https://web.dev/articles/vitals) au 75e percentile des visites
réelles, mobile et ordinateur séparés, LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1. Les mesures locales servent au diagnostic.
Documenter l'absence de données de terrain. Ne pas installer de collecte sans cadrage spécifique.

**Décision à chaque sous-lot**

- **Validé** si le parcours ciblé est prouvé, les contrôles requis sont verts, le validateur rend zéro erreur et
  aucun nouvel avertissement de mouvement n'est introduit. Un gain annoncé doit être accompagné de sa mesure.
- **Partiel** si une plateforme, une mesure décisive ou un test manque. Nommer la limite et maintenir le comportement
  expérimental désactivable. Une émulation ne remplace pas l'appareil correspondant.
- **À reprendre** si le contenu disparaît, le focus se perd, un lien casse, le repos régresse ou le résultat diffère
  selon le chemin de navigation. Revenir au comportement de référence dans le périmètre du lot et garder la régression.

## 10. Consignes à copier dans Gemini ou Opus

### Gemini — premier travail, lot 11a

> Lis AGENTS.md et docs/ROADMAP-WEB.md, sections 1 à 4 et 9. Relève le témoin Maison du lot 0.
> Réalise uniquement 11a. Utilise une collection et deux pièces locales et commence par un test de parcours
> qui détecte un lien limité à un fragment. Réutilise les rendus Vitrine, produis quatre pages en mémoire
> et vérifie leur contenu sans navigateur. Préserve l'édition et l'export autonome. Écris les tests sous src/vitrine/
> ou tools/presse/ pour qu'ils soient découverts. Limite les modifications à ces répertoires. Présente le contrat
> de routes retenu, les preuves et les points à transmettre à 11b. N'entreprends aucune opération de publication.

### Opus — premier travail, lot 13a

> Lis AGENTS.md et docs/ROADMAP-WEB.md, sections 1 à 3, 6 et 9. Relève le témoin moteur du lot 0.
> Réalise uniquement 13a. Appuie-toi sur clock.ts, timeline.ts et gesture.ts. Démontre avec l'horloge manuelle
> qu'un seul signal entraîne le recadrage et la lumière aux cinq fréquences prévues. Ajoute une démonstration
> isolée sur une image locale, vérifie le repli CSS, le repos et le démontage. Privilégie src/gpu/ et un essai
> sous tools/ sans modifier Vitrine ni l'API publique. Mesure les écarts et distingue simulations et matériel réel.
> Arrête-toi avant le graphe de rendu. Fournis le contrat et les preuves, sans publication.

### Avec un seul agent

> Exécute le lot 0 puis 11a. Donne le verdict de 11a avant d'enchaîner sur 13a. Traite les autres sous-lots
> dans l'ordre de la section 2 quand ils te sont confiés. Ne réécris pas les primitives qui existent déjà.
> Si une expérience ne démontre aucun bénéfice, livre les mesures et la décision de l'abandonner.

### Format du compte rendu à chaque relève

```text
Lot et révision de départ
Parcours reproduit avant modification
Fichiers modifiés, contrats créés et compatibilité
Commandes, codes de sortie, tests réussis, ignorés et en échec
Preuves avant et après, appareil, navigateur et chemins des résultats
Limites, points non vérifiés et procédure de désactivation
Verdict et prochain sous-lot débloqué
État Git, publication éventuelle et URL vérifiée séparément
```
