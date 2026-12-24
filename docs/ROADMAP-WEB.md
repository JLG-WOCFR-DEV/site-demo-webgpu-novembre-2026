# Presse pour le Web — de la démo au site publié

Revue du 22 décembre 2026. Les lots 23 à 28 sont livrés, puis relus : plusieurs étaient notés « faits » alors que leur
parcours réel ne fonctionnait pas. Le [bilan](#bilan) dit ce qui a été corrigé et ce qui reste ouvert ; le
[programme suivant](#programme) en découle. Vérification locale seulement : ni déploiement, ni accès public.

[Bilan](#bilan) · [Programme suivant, lots 29 à 33](#programme) · [Ordre de travail et lots 23 à 28](#suite) · [Contrôles locaux](#controles) · [Missions Gemini et Opus](#missions) · [Prise en main](DEMARRAGE-RAPIDE.md)

<a id="bilan"></a>
## Bilan du 22 décembre 2026

| Sujet | Défaut constaté | État |
|---|---|---|
| Pages sombres du Créateur | Le halo prenait toute la photo : 47 % de l'écran blanc, contre 0 % sans GPU | Corrigé (`src/gpu/seuil-halo.ts`), contrôlé par `essai:selection` |
| Sites du Créateur exportés | HTML sans style ni effet, archive ZIP aux chemins `assets\…` sous Windows | Corrigé : style, moteur et 404 ; deux constructions de suite dans le même dossier |
| Navigation de la boutique (25) | Double clic ou retour rapide : une réponse en retard remplaçait la bonne page | Corrigé, rejoué par des suites d'actions au hasard (`essai:navigation`) |
| Tiroir tactile (25) | Saut quand on le rattrape en route ; restait ouvert hors de l'écran | Corrigé, 400 gestes tirés au hasard |
| Verre dépoli (26) | Le shader pouvait lire un niveau réduit d'une image passée | Corrigé, contrat vérifié sur 4 096 rayons |
| Studio (27) | « Apercevoir » ne jouait rien | Corrigé, la figure partagée s'anime |
| HTML-in-Canvas | Échouait sur Chrome 159 (Tissu, leçon 10.1), sans autre signe qu'un avertissement | Corrigé, vérifié aux densités 1 et 2 |
| Neuf pages | Titre ou en-tête caché par les boutons « Pages » et « Studio » | Corrigé, contrôlé par `essai:pages` |
| Textures | Tuiles non raccordées, montage en double | Corrigé, `essai:textures` |
| Contrats Rattle | Ne prouvaient rien du code livré | Cinq contrats comparés au moteur (165 champs WGSL, 1 024 papiers) |

**Performance mesurée.** Les atlas de lettres, chargés par chaque page à moteur, sont en WebP sans perte : 967 → 677 ko,
mêmes pixels. Une photo affichée n'est plus demandée une seconde fois : chez un hébergeur sans cache ni validateur, les
photos de l'accueil d'Orbital tombent de 1 916 à 958 ko ; avec `max-age=600`, aucun changement.

**Ouvert.** Les visuels de la conférence sont absents du dépôt.
Rien n'a été essayé sur un téléphone, un lecteur d'écran, Metal ou Vulkan. La preuve formelle AnTT n'est pas installée :
les contrats Rattle sont vérifiés à la compilation et à l'exécution, pas démontrés.

<a id="programme"></a>
## Programme suivant, lots 29 à 33

| Ordre | Lot | Travail | Terminé quand |
|---|---|---|---|
| 1 | 29 · Appareils réels | Boutique et deux sites du Créateur sur un téléphone Android, un iPhone, un lecteur d'écran, le Mac mini et la machine Linux ; pages espace et cimaise sur les deux téléphones ; [liste de gestes prête](./ESSAI-APPAREILS.md), aucun relevé encore | Chaque parcours est noté avec appareil, version et défaut ; aucun geste bloquant |
| 2 | 30 · Démarrage léger | Un atlas par graisse de titre au lieu d'un seul de 534 ko ; photos demandées à la taille affichée dans les exports du Créateur (`srcset`) | **Fait**, voir [les mesures](#lot-30) ; contrôlé par `essai:demarrage` |
| 3 | 31 · Six scènes | Une scène propre à Forma, Chromatic, Abysses et Mémoire, avec son repli | **Fait**, voir [les scènes](#lot-31) ; contrôlé par `essai:selection` et `essai:demarrage` |
| 4 | 32 · Masque partagé | Lui donner deux usages réels ou le retirer | **Fait** : retiré, remplacé par [le partage des photos](#lot-32) ; contrôlé par `essai:photos` |
| 5 | 33 · Mise en ligne | Publier la sélection chez l'hébergeur choisi | Décision explicite ; adresse ouverte depuis un autre réseau |

Règle ajoutée pour tous les lots : un lot n'est « fait » que si un essai dans Chrome échoue quand on remet le défaut.

<a id="lot-30"></a>
### 30 · Démarrage léger, mesuré

Ko reçus par l'accueil de chaque site du Créateur, sans compression, à 1280 px puis sur un écran de 390 px à densité 3 :

| Site | Avant | 1280 px | 390 px @3 |
|---|---|---|---|
| Abysses | 2006 | 779 | 903 |
| Chromatic | 1904 | 752 | 864 |
| Forma | 2067 | 903 | 1001 |
| Mémoire | 2234 | 780 | 906 |
| Orbital (dont un modèle 3D de 363 ko) | 2663 | 1270 | 1315 |

Le moteur d'Abysses s'allume en 1,42 s au lieu de 2,45 s (médiane de 10 visites sans cache, 10 Mbit/s, 40 ms de latence,
visites avant et après alternées, RTX 4080). Les cinq accueils à 1280 px sont identiques au pixel près.

- **Titres** (`src/gpu/atlas-titres.ts`) : une planche par graisse d'Archivo, demandée seulement si un titre s'en sert.
  Depuis, trois par graisse (lettres courantes, chiffres et signes, lettres rares) : 158 ko au lieu de 368 à l'accueil,
  233 au lieu de 543 sur `presse.html`, à lettres identiques.
  Abysses, Chromatic et Mémoire, qui titrent en Bodoni, n'en reçoivent aucune.
- **Photos** (`src/createur/images-site.ts`) : les exports proposent l'AVIF à 480, 960 et 1440 px.
- **Code** : `site.js` passe de 397 à 273 ko (95 ko compressé). Les commentaires des shaders partaient avec les sites ;
  la capture vidéo et le couloir se chargent maintenant à la demande.

Le reste vient surtout de `site.js` (273 ko) et de l'atlas du texte courant (171 ko avec sa table).

<a id="lot-31"></a>
### 31 · Six scènes

Maison (boutique) et Orbital (vase en 3D) avaient la leur. Les quatre autres sont des blocs du Créateur, réutilisables dans
n'importe quel site, animés par `src/presse/recit.ts` (attribut `data-recit`) :

| Site | Scène | Sans WebGPU | Sans JavaScript |
|---|---|---|---|
| Forma | Un plan coté dont les murs deviennent une grille de photos en défilant | Identique | La grille de photos |
| Chromatic | Quatre teintes plein écran ; toute la page prend la palette de la teinte vue, puis la rend | Identique | Une rangée qui défile |
| Abysses | Une descente de 0 à 4 000 m : la lumière baisse, la lampe suit le pointeur, un appui lance une onde | Un dégradé, la profondeur affichée | Les paliers sur le dégradé |
| Mémoire | Une carte et une frise suivent la notice lue ; un filtre par catégorie | Identique | La carte, la liste et le filtre |

En mouvement réduit, la grille est posée d'emblée, la palette change sans fondu, l'eau est immobile et la carte ne se
recadre pas.

`essai:selection` traverse chaque scène avec et sans GPU, sans JavaScript, à 360 px et en mouvement réduit ; un défaut
remis dans chacune des quatre scènes a fait échouer l'essai. `essai:demarrage` les ouvre dans l'aperçu du Créateur et
dans son ZIP. Les accueils pèsent maintenant 788 à 988 ko à 1280 px, et 1285 ko pour Orbital. Le texte posé sur l'eau
garde un contraste d'au moins 4,5:1 sur 95 % des pixels, à 1280 et 390 px. L'archive de Mémoire est imaginaire, et la
page le dit.

Reste à voir sur un vrai téléphone (lot 29).

<a id="lot-32"></a>
### 32 · Du masque partagé aux photos partagées

Le masque partagé est supprimé : ses deux consommateurs n'existaient que dans ses tests. Une sonde posée sur les 49 pages
a relevé ce qui part deux fois vers la carte graphique : aucun masque commun à deux effets, mais les mêmes photos. Le
moteur créait une texture par balise. Il en crée maintenant une par fichier, libérée avec son dernier cadre
(`src/gpu/partage.ts`, `src/gpu/images.ts`).

| Page, à 1280 px | Photos envoyées | Mémoire graphique des photos (estimée, réductions comprises) |
|---|---|---|
| Accueil | 10 → 7 | 31,2 → 21,8 Mo |
| Presse | 12 → 8 | 45,3 → 29,7 Mo |
| Diaporamas | 15 → 10 | 56,2 → 35,9 Mo |
| Conférence | 7 → 5 | 63,8 → 45,0 Mo |
| Sampler | 10 → 6 | 7,8 → 4,7 Mo |

Trente écrans de ces cinq pages, avant et après : identiques. `essai:photos` échoue sur l'ancienne version. Il retire
aussi un cadre (la texture reste), puis tous (elle est détruite), et les remet.

Les composants liquide, grille, galerie et orbite rangeaient chacun leurs photos dans leur propre tableau de textures.
Ils partagent maintenant une planche par format (`src/gpu/planche.ts`, `src/gpu/photos.ts`) : une couche par photo, un
tableau qui grandit au besoin, libéré avec le dernier composant. Avant, rien ne le libérait au démontage. Sur
`presse.html` : 15 couches → 10, 29,9 → 19,9 Mo. Écrans identiques sur `presse`, `galerie`, `grille` et `liquide` ;
l'orbite, animée, ne se compare pas au pixel. `essai:photos` compte les couches, au départ et après une perte de la
carte graphique.

## Ce que les lots 23 et 24 ont changé

| Essai | Avant, sur `1db4594` | Après |
|---|---|---|
| `presse construire maison-fixture` servi seul dans Chrome, sous `/` puis `/maison/` | 40 images sur 40 indécodables par parcours, 22 chemins en 404 | 90 images décodées sur 90 aux deux largeurs, 63 ressources en 200 et 2 polices, dossier copié ailleurs |
| Les quatre boutiques | Images absentes | 22 à 23 pages, 568 à 668 images décodées, 109 à 120 fichiers, 8,3 à 10,5 Mo chacune |
| Commandes de la boutique | Aucun script dans les pages | Variantes, rupture, panier, zoom, recherche et filtres actifs. Entrée de 34 ko gzip, le reste à la demande |
| Sans JavaScript, script ou données introuvables | Commandes visibles et sans effet | Aucune commande morte, menu déplié, photo et prix lisibles |
| Archive `@presse-webgpu/core` 0.1.0 | 4 modules absents et 2 exports introuvables en TypeScript strict | 27 déclarations autonomes, aucune erreur sans `skipLibCheck`, application Vite exécutée dans Chrome. 34 fichiers, 537 ko |

Mesure des médias en Chrome sans fenêtre, 320 × 800 à densité 2 puis 1280 × 800 à densité 1. Pour chaque largeur,
ouvrir les quatre adresses du manifeste, forcer le chargement de toutes les images, attendre leur décodage et compter
les chemins HTTP 404 distincts, vidéo comprise. Une même photo peut être utilisée plusieurs fois. Cette mesure concerne
le petit export CLI servi seul. Les démos de Vite et l'artefact Claude ont des ressources et des conditions différentes.
Le premier relevé comptait 40 images par parcours ; le contrôle actuel ajoute les affiches vidéo et additionne les deux largeurs.

**Reste à vérifier ou à faire** — lecteur d'écran et appareil tactile réels non testés. Les sites du Créateur exportent
maintenant leur style et leurs effets (voir le bilan). Certains liens de démonstration, comme `#compte`, ne mènent nulle part.

## Ce qui existe et ce qui reste à prouver

Les dossiers techniques des lots 11 à 22 restent en sections 3 à 8. Ils décrivent les exigences initiales.
**Le tableau ci-dessous fait foi pour la reprise.** Une fonction testée seule, une commande réellement exécutée
et un parcours validé chez un utilisateur sont trois niveaux de preuve distincts.

| Lots | Acquis dans le dépôt | Preuve manquante ou prochaine décision |
|---|---|---|
| 0, 11a–d | Plan, rendu, routes, métadonnées et contrôle Rust dans `src/vitrine/site.ts`, `site-disque.ts` et `crates/presse-cli/src/site.rs` | Fait au lot 23 : dossier complet, destination protégée, commandes actives |
| 12 | Tests structurels et navigateur, jeu de données extrêmes à 320 px, alertes mobiles | 25 · lecteur d'écran et appareil tactile réel |
| 13 | `signal.ts` et `scene.ts` testent le temps, les dépendances et la compatibilité des ressources | 26 · deux vrais consommateurs de la même texture, coût mesuré avant et après |
| 14 | Le gouverneur calcule un budget décoratif et reconnaît 165 Hz. `mesures.ts` distingue les temps | 26 · constater un changement effectif du travail GPU et du nombre d'images manquées |
| 15 | `marchand-vol.ts` utilise le choix de transition dans la boutique dynamique. Le scénarimage a des tests unitaires | 25 · prouver la continuité d'un document HTML à l'autre, y compris au retour |
| 16–19 | Coins et dépoli du verre améliorés. Lentille, échelle typo, caméra et lumière disposent de calculs testés | 26–27 · exposer et éprouver chaque composition sur une page réelle |
| 20 | Recherche par intention, bac à sable, séquence de trois pistes et avertissements selon le contexte | 27 · rejouer les réglages partagés à l'identique sur la démo et l'export |
| 21 | Maison et cinq modèles du Créateur sont générables via la CLI | 28 · montrer la scène propre à chaque site, son repli et sa seconde page |
| 22 | Paquet ESM, essai consommateur Node et guide de démarrage | Fait au lot 24 : types embarqués, projet Vite, essais depuis l'archive. Publication npm non décidée |

## 1. Maison Brume, parcours de référence

**Maison Brume** doit permettre de choisir un produit dans une collection, d'ouvrir sa fiche, de partager son URL
et de revenir exactement à sa carte. Une personne qui reçoit le lien doit retrouver la même pièce, son image,
son nom, son prix et sa description dès la réponse HTML. Ce parcours doit rester possible au clavier, sur mobile,
sans WebGPU et, pour la lecture et les liens, sans JavaScript.

Au pointeur, la photo choisie reste le point fixe du regard. Son cadre s'agrandit, le recadrage évolue sans étirement,
la grille s'efface, puis le nom de la pièce prend la place du titre de collection. La lumière se stabilise au repos.
Au retour, la même carte réapparaît à sa position. Une navigation interrompue garde une page lisible et utilisable.
Le panier reste une simulation clairement signalée. Aucune commande réelle, collecte ni intégration de paiement.

**Témoin existant** — `maison-fixture` comprend une collection et deux pièces, Alba et Nacre.
Les tests de navigation HTML servent de référence pour ajouter les médias, les interactions puis la transition.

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

<a id="suite"></a>
## 2. Ordre de livraison des lots 23 à 28

| Priorité | Travail | Dépendance | Décision de sortie |
|---|---|---|---|
| Fait | 23a · Export autonome et sûr | Aucune | Site copiable et test négatif sur un média absent |
| Fait | 24 · SDK autonome et typé | Aucune, en parallèle de 23a | L'archive seule suffit pour Node, TypeScript et Vite |
| Fait | 23b · Activer les commandes | 23a | Lecture sans script, achat simulé avec script, même HTML |
| Fait | 25 · Transition Maison et geste tactile | 23b pour le parcours multipage | Le retour et l'annulation fonctionnent au clavier et au pointeur |
| Partiel | 26 · Coût du verre et partage GPU | Témoin du lot 0, indépendant de 25 | Conserver seulement les optimisations dont le gain est mesuré |
| Fait | 27 · Studio et scènes isolées | Une première scène de 25 ou 26 | Un réglage partagé reproduit le même état |
| Partiel | 28 · Six sites et sélection publique | 23a, puis 27 pour chaque scène | Chaque lien proposé conduit à une expérience complète |

Un seul agent peut suivre le tableau. À deux, Gemini prend Vitrine et les tests de navigation, Opus le SDK puis
le moteur. Un seul intégrateur régénère les coûts et les fichiers communs. Séparer les répertoires de sortie.
Un défaut d'accessibilité, une perte de document ou une navigation cassée suspend la livraison concernée.

### 23a · Garantir un dossier autonome

> **Fait.** L'inventaire est dans `src/vitrine/ressources.ts`, la copie et la protection du dossier dans `site-disque.ts`,
> le contrôle Rust dans `crates/presse-cli/src/ressources.rs`. Un dossier étranger est refusé et ses fichiers nommés, un
> média manquant arrête l'export, le site précédent est rendu intact après un échec. Le manifeste reste en version 1.
> Les exigences d'origine suivent.

1. **Reproduire** dans `tools/essai-site-multipage.mjs` avec `demarrerServeurStatique`. Servir uniquement le dossier
   produit, sans secours vers le dépôt. Tester `/` puis `/maison/`. Journaliser la page, l'URL demandée, le statut,
   les échecs réseau et les images dont le décodage échoue. Autoriser uniquement la 404 provoquée par le test.
2. **Recenser** les ressources à partir du HTML final, des feuilles de style et des variantes générées par le code.
   Inclure `srcset`, `source`, affiches vidéo, polices, variantes de produit, images de partage et chemins CSS.
   Le champ `ressources` de la page d'accueil est actuellement vide. Tester aussi les candidats non sélectionnés par Chrome.
   Déclarer les médias distants séparément sans télécharger automatiquement un catalogue tiers.
3. **Écrire** dans `src/vitrine/site-disque.ts` les médias binaires nécessaires dans le dossier de préparation.
   Conserver `rendreSite` importable sans disque ni navigateur. Résoudre chaque URL par rapport au document émetteur.
   Dédupliquer les fichiers, contrôler leur emplacement et leurs types MIME. Mesurer nombre de fichiers et octets.
4. **Protéger la destination** avant le renommage. La routine actuelle remplace un répertoire existant après vérification.
   Tester dans un dossier temporaire le refus d'une sortie étrangère contenant un fichier témoin. En cas d'échec,
   comparer les empreintes des fichiers du site précédent. Tester aussi un remplacement réussi d'un export identifié.
5. **Bloquer un export incomplet** dans `crates/presse-cli/src/site.rs` et dans le chemin TS utilisé sans Rust.
   Retirer volontairement une image de la préparation. Vérifier un code non nul et un diagnostic nommant la page et la ressource.
   Toute évolution du manifeste conserve la lecture de la version 1 ou fournit une migration testée.

**Sortie** — 4 pages accessibles aux deux bases et aux deux largeurs, zéro média local manquant et zéro image cassée.
Conserver les identifiants des produits et les images attendues, même après déplacement du dossier. Une image générique
réservée à une démonstration limitée ne valide pas l'export marchand. Étendre ensuite aux quatre boutiques et au catalogue extrême.

### 23b · Faire fonctionner la boutique exportée

> **Fait.** L'entrée du script est `src/vitrine/site-client.ts`, l'activation `hydratation.ts`, les pages sans script
> `sans-script.ts`. Le plan du marchand n'est pas publié : ses sections masquées restent chez lui. `--sans-script` livre
> un site à lire seulement. Les exigences d'origine suivent.

Préparer avec Vite une entrée publique légère qui lit les données de la page, appelle `hydrater` une seule fois
et conserve les liens de navigation. Un état local de panier ne doit pas intégrer le HTML public.
Avec JS, tester sélection de variante, état épuisé, zoom, ajout unique, fermeture du panier et restitution du focus.
Sans JS, garder le contenu, les prix et les liens, retirer les commandes inertes. Lorsque le script est retardé,
vérifier que le nœud du titre et la photo principale survivent au montage. Provoquer aussi une erreur de chargement du script.

**Sortie** — un clic produit exactement un ajout. Le retour et la recharge directe retrouvent le bon article.
Le test avec JS doit échouer si le script est retiré. Rejouer la matrice du lot 12, dont les données extrêmes.
Les contrôles mobiles du validateur complètent les essais sur appareil et avec lecteur d'écran.

### 24 · Vérifier le SDK tel qu'il sera installé

> **Fait.** `tools/build-sdk.mjs` émet les déclarations dans `dist/types/`. L'entrée `/signal` seule pèse 3,8 ko et
> n'emporte aucun autre module. La limite est passée de 20 à 45 fichiers pour loger les déclarations, le seuil de
> 600 000 octets est conservé. Les exigences d'origine suivent.

1. Dans `tools/essai-sdk-consommateur.mjs`, réutiliser le dossier vierge et le véritable fichier `.tgz`.
   Ajouter un consommateur `.mts` important `rendreSite`, `creerSignal`, `sceneMaisonLumiere` et `cssEchelleTypo`
   depuis les entrées racine, `/signal`, `/scene` et `/typo`. Exécuter TypeScript en mode strict avec
   `module: NodeNext` et `skipLibCheck: false`. Le témoin échoue avec TS2307 sur les quatre déclarations
   et TS2305 pour les deux imports nommés du premier essai.
2. Dans `tools/build-sdk.mjs`, remplacer les renvois vers `../../../src/` par des déclarations générées
   et distribuées avec toutes leurs dépendances de types. Contrôler chaque chemin des `exports` dans le paquet extrait.
3. Faire construire un petit projet Vite depuis la même archive. Vérifier l'import sans DOM en Node,
   le fonctionnement d'un réglage typographique en navigateur et les dépendances transitives de l'entrée `/signal`.
   Conserver le seuil de taille du test existant et fournir la taille réelle, déclarations comprises.

**Sortie** — aucun accès aux sources du dépôt, aucune erreur de types et un import volontairement invalide refusé.
Le paquet local reste distinct d'une publication npm.

### 25 · Rendre le parcours Maison réversible

> **Fait.** Suivi linéaire des ressources dans `src/vitrine/obligation.ts` (inspiré de Rattle / AnTT), navigation
> multipage réversible dans `src/vitrine/navigation-multipage.ts` (branchée dans `hydratation.ts`), geste direct du
> tiroir dans `src/vitrine/tiroir-geste.ts` (branché dans `armer.ts`), masquage de la barre d'achat collante tant que
> le bouton principal est à l'écran dans `marchand-collection.ts`, et comparaison vitrine (900 ms) vs interface (300 ms)
> avec accès direct clavier dans `src/studio/intentions.ts` et `page-effet.ts`. Vérifié par tests unitaires et
> `npm run essai:gestes` et `npm run essai:navigation` en Chrome sans fenêtre (reste l'essai sur écran tactile réel avant d'étendre au diaporama).

- **25a** — Appliquer le scénarimage du lot 15 entre deux vraies URL. Vérifier photo et titre à cinq instants,
  puis interrompre à 20, 50 et 90 %. Vérifier la carte d'origine, le focus, le défilement et l'absence de copie résiduelle.
  Conserver le lien natif si la destination ou l'image est indisponible. Tester les onglets et le clic modifié.
- **25b** — Sur le tiroir de navigation de Vitrine, tester le suivi direct du doigt et la décision au relâchement
  avec `src/presse/gesture.ts`. Combiner projection, distance et sens du geste. Comparer un lancer court, un déplacement
  lent, un arrêt puis lâcher et un changement de direction. Préserver le défilement vertical, `pointercancel`, Échap,
  le bouton de fermeture et le focus. N'étendre au diaporama qu'après validation du premier usage sur écran tactile.
- **25c** — Comparer la même séquence en mode vitrine et en mode interface dans le Studio. Les limites de 900 et 300 ms
  servent de conseils dans leur contexte. Le clavier accède directement à l'état final.

### 26 · Mesurer sur un vrai rendu WebGPU

> **Fait (D3D12 / NVIDIA Lovelace RTX 4080, Chrome sans fenêtre, 1280 × 800 à 165 Hz).**
> - **26a** (`tools/essai-lot26.mjs`, `tools/gpu-verifier.mjs`) : `#ex-essai-verre` active bien les 3 lentilles WebGPU
>   (`data-verre-gpu-actif`) ; sans verre : 0 niveau réduit, 0 étape, 0 o (`p50/p95 = 6,1/6,2 ms`) ; verre net
>   (3 lentilles fusionnées) : 0 niveau réduit, 1 étape, 8,19 Mo (`6,1/6,2 ms`) ; dépoli 14 px (1 puis 3 lentilles) :
>   6 niveaux réduits, 7 étapes, 10,92 Mo (`6,1/6,1 ms`) ; coins vifs (`0 px`) et pilule fine (`24 px`) vérifiés sans
>   erreur. Les deux shaders `VERRE_HDR` et `REDUIRE` de `src/gpu/verre-hdr.ts` sont désormais toujours inclus dans
>   `tools/gpu-verifier.mjs`.
> - **26b** (`src/gpu/verre-hdr.ts`) : `budgetDecoratif()` est branché sur le flou (`niveauxPourRayon` limite le nombre
>   de niveaux de givre et les octets estimés en palier `flou-reduit`/`sobre` tout en gardant `netteteTexte === 1`).
>   Sur RTX 4080 le témoin est déjà au plancher 165 Hz (`6,1 ms`) : le réglage est conservé car il ne coûte rien au palier
>   `plein` et réduit le travail de givre en palier dégradé sur GPU plus modestes.
> - **26c, abandonné** : le masque partagé n'avait pas d'usage réel. Voir [le lot 32](#lot-32), qui partage les photos.

- **26a** — Sur `experiences.html`, déclencher le bouton d'essai et vérifier que les lentilles sont actives.
  Comparer sans verre, verre net et dépoli de 14 px, avec une puis trois lentilles. Dénombrer les niveaux réduits calculés,
  les soumissions et les octets estimés. Vérifier les coins vifs et la pilule fine. Inclure les deux shaders de
  `src/gpu/verre-hdr.ts` dans le contrôle de compilation si le parcours automatique ne les atteint pas.
- **26b** — Brancher un premier consommateur de `budgetDecoratif()` sur le flou. Prouver que le palier change
  les dimensions de travail ou le nombre d'échantillons. Comparer au mode fixe avec le protocole de la section 9.
  Conserver le réglage si le p95 s'améliore au-delà de la variabilité du témoin et si le texte reste net.
- **26c** — Brancher le masque partagé du lot 13 sur deux usages réels. Vérifier l'absence de calcul en double,
  la reprise après perte de l'appareil et les dix cycles de redimensionnement. Documenter séparément les résultats
  sur D3D12, Metal et Vulkan lorsque les machines sont disponibles. Une simulation à 165 Hz vérifie la physique du geste.

### 27 · Passer d'un exemple isolé à une composition partageable

> **Fait.** Modèle pur dans `src/studio/composition.ts` (tests dans `composition.test.ts`), branché dans le Studio
> d'effet (`src/studio/page-effet.ts`) : comparaison instantanée Original / Effet seul / Composition sur la paire
> photo + titre, réinitialisation par groupe (`photo` ou `titre`), lien partageable (`?comp=…`, décodeur fail-closed)
> rejoué à l'identique en profil vierge, affichage de la cause du repli, des conseils de chorégraphie et du coût mesuré,
> intégrité du catalogue initial vérifiée après activation des données extrêmes, et quatre exemples séparés (16 lentille
> de menu, 17 typographie, 18 caméra, 19 lumière) avec réglage, réinitialisation et repli démontrable.

Commencer par une paire photo et titre. Dans le Studio, proposer l'original, l'effet seul et la composition au même
instant. Faire varier un seul paramètre, réinitialiser son groupe puis rouvrir le lien dans un profil vierge.
Comparer les valeurs et le résultat dans le bac à sable et le site exporté. Rendre visibles la cause du repli,
les avertissements de chorégraphie et le coût mesuré quand il existe. Tester aussi la sauvegarde après activation
des données extrêmes. Le document exporté doit conserver le catalogue initial.

Livrer ensuite quatre exemples séparés selon les sections 16 à 19, lentille de menu, typographie, caméra et lumière.
Chaque exemple comporte un réglage significatif, une commande de réinitialisation et un repli démontrable.

### 28 · Tester les six sites et préparer une sélection partageable

> **Partiel.** `presse selection` écrit les six sites et leur sommaire dans un seul dossier (`src/createur/selection-publique.ts`,
> `selection-disque.ts`) : 420 fichiers sur 511 permis, comptés sur le disque. `npm run essai:selection` parcourt l'accueil
> et une deuxième page de chaque site avec GPU, sans GPU, sans JavaScript et à 360 px, soit 52 pages, et compare la photo
> avec et sans GPU. Les scènes distinctives sont livrées (lot 31). Déploiement non effectué, accès public non vérifié.

Suivre l'ordre du lot 21. Pour chaque modèle, fournir une scène distinctive, une deuxième page et une navigation
testée avec et sans GPU. Mesurer séparément la version complète et toute sélection allégée.
Générer le sommaire de la sélection depuis les routes réellement incluses. Vérifier les liens du menu global,
les médias calculés à l'exécution et les formats acceptés par la cible. Si la limite de 511 fichiers s'applique,
compter aussi l'accueil et les substituts. Signaler chaque substitution et exclure les démos inutilisables.
La vérification locale, le déploiement et l'accès effectif du public sont trois résultats à consigner séparément.

---

**Cahier de référence du premier cycle** · Les sections 3 à 8 conservent les scénarios et les critères détaillés
des lots 11 à 22, conçus à partir de `5c10490`. Réutiliser les fonctions déjà présentes avant de créer une nouvelle API.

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
2. Réutiliser la fonction pure `planifierSite(document, options)` dans `src/vitrine/site.ts`. Elle retourne
   des routes avec type, identifiant, chemin, titre, description et références de ressources. L'origine publique
   et la base de déploiement sont explicites. Distinguer le chemin URL et le chemin disque.
3. Rendre sous Node l'accueil, la collection et les deux fiches avec les fonctions existantes. Séparer les imports
   qui utilisent `window`, les styles ou les modules virtuels de Vite. Partager l'enveloppe, le fil d'Ariane et les liens.
   Surcharger `lienProduit` et `lienCollection` dans le contexte site. Rechercher aussi les fragments écrits en dur.
4. Tester le résultat en mémoire avec `node-html-parser`. Suivre chaque lien depuis l'accueil, comparer les identifiants,
   les prix et les descriptions à la fixture. Chaque fiche doit avoir un titre principal et une image dimensionnée.

**Routes de la fixture actuelle**

```text
index.html
collections/hauts/index.html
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
- La commande de `tools/presse/cli.mjs` est `presse construire <projet> --sortie <dossier> --origine <url> --base /maison/`.
  Documenter les prérequis, les codes de sortie et le diagnostic si le binaire Rust est absent. Le build normal du dépôt
  doit continuer à fonctionner indépendamment de cette commande.
- Utiliser un dossier de préparation dédié. Refuser les chemins absolus, les sorties du dossier, les collisions de casse,
  de translittération ou de nom réservé et les fichiers inconnus à écraser. Si le contrôle échoue, garder le dernier site valide.
  Tester les accents, les espaces, une base imbriquée et deux produits homonymes. Préserver le lien d'un produit renommé
  via une correspondance persistante entre identifiant et adresse, ou signaler explicitement la migration requise.
- Servir le résultat sur un serveur statique local sans redirection générale vers l'accueil. Contrôler les réponses HTTP,
  les CSS, polices, images et liens relatifs depuis chaque profondeur. Tester `/` et `/maison/`. Une URL absente rend 404.

### 11c · Ajouter les interactions sans perdre le HTML

Dans `src/vitrine/page.ts`, privilégier `hydrater` pour le site exporté. Ce chemin doit attacher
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

- Champs de l'interface `Instant` de `src/gpu/signal.ts`, en lecture seule.

```ts
type Instant = Readonly<{
  tempsMs: number
  deltaS: number
  position: number
  cible: number
  progression: number
  vitesseParSeconde: number
  mouvementReduit: boolean
}>
```

- Conserver les garanties de `src/gpu/signal.ts` et de `src/gpu/signal.test.ts`.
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

**22a** — Le paquet racine `pli` est privé et expose des sources TS. Le paquet distinct `packages/presse-sdk/`
expose le cœur ESM défini dans `src/presse/public.ts`. Pour tout ajout d'une entrée
graphique, vérifier les licences et les chemins d'images, de fontes et de shaders dans le paquet réel.
Tester `npm pack --dry-run` puis l'archive locale dans un projet Vite vierge et une page HTML simple avec la distribution
compilée. Vérifier que charger un seul effet n'embarque ni le Studio ni tous les modèles. Vérifier aussi l'import
côté serveur sans accès au DOM au niveau du module public.

**22b** — Fournir un démarrage rapide, une page exemple, une matrice des capacités, un guide de migration et une procédure
de mise à niveau. Un testeur doit pouvoir partir d'un dossier vide, installer localement, ouvrir la page, modifier
un réglage, construire et lire le résultat sans GPU. Nom définitif, licence de distribution, publication npm et déploiement
public restent des décisions séparées.

<a id="controles"></a>
## 9. Contrôles communs et décisions

### Commandes existantes

Le 20 décembre 2026, avec les lots 23 et 24, la compilation TypeScript et le build réussissent. Les 676 tests réussissent
sans exclusion. Le validateur relève 0 erreur et 449 avertissements sur 48 pages, sans nouvel avertissement de mouvement.

Depuis la racine, Node ≥ 22.18, dépendances installées. Lancer les commandes séparément et relever chaque code de sortie.
Le build régénère `public/legacy/`. Préférer une copie isolée pour les mesures et comparer les fichiers générés au témoin.
Exécuter les contrôles en local. Pour les essais navigateur, imposer Playwright sans fenêtre, `headless: true`,
`channel: "chrome"` et les arguments `--enable-unsafe-webgpu`, `--ignore-gpu-blocklist`. Vérifier l'adaptateur
effectif et relever les écarts de configuration des scripts. Lire l'état via `page.evaluate`. Réserver les captures
aux contrôles visuels nécessaires ou à l'analyse d'un échec.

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
| Export | `cargo build -p presse-cli` puis `npm run essai:multipage` après le build web : médias, commandes et pages sans script des quatre boutiques, images des cinq sites du Créateur |
| SDK | `npm run essai:sdk` reconstruit le paquet, puis teste l'archive en Node, en TypeScript strict et dans une application Vite |
| Effet | Après build, `npm run mesurer:effets`, `npm run skill:tableau`, vérifier les écarts puis rejouer les tests |
| Rust | `cargo clippy --workspace --all-targets -- -D warnings` et `cargo test --workspace` |
| WGSL | `node --experimental-strip-types tools/verifier-wgsl-rust.mjs` et `npm run gpu:verifier`. Vérifier que le nouveau module fait partie de chaque inventaire concerné |
| Mouvement | Comparer les constats de `npm run valider` par fichier et règle. `npm run mouvement:audit` régénère un document |
| Vitrine, Folio | `node tools/visual/vitrine-panier.mjs` et `node tools/visual/folio-interactions.mjs` avec Chrome installé si nécessaire |
| Page | `npm run essai:pages` après le build : toutes les pages à 1280 et 360 px |
| Repos | `npm run essai:repos` après le build : images dessinées sans geste, avec et sans mouvement réduit, et réveil au geste |
| Contrastes | `npm run essai:contrastes` après le build : chaque ligne de texte des 51 pages contre les pixels derrière elle, à 1280 et 390 px, puis menus, onglets, volets et dialogues ouverts un à un, en clair et en sombre ; 4,5:1, ou 3:1 pour un grand texte. Un contenu qu'un bouton ordinaire n'ouvre pas s'ajoute à `GESTES`. Export touché : `-- --sites` ; repli touché : `-- --sans-gpu` et `-- --sans-script --defile` |
| Scène 3D avec affiche | `npm run affiches -- --verifier` après le build : l'image fixe correspond-elle encore à la scène ? Sinon `npm run affiches`, regarder, reconstruire |
| Safari, Firefox | `npm run essai:navigateurs` après le build : toutes les pages et huit gestes dans WebKit et Firefox, sans fenêtre, donc sans WebGPU (le repli) ; `npm run gpu:verifier` compile aussi les shaders avec Naga, le compilateur de Firefox |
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

<a id="missions"></a>
## 10. Consignes à copier dans Gemini ou Opus

### Lot 25, transition Maison réversible

> Lis AGENTS.md et les sections 2, 7 et 9 de docs/ROADMAP-WEB.md. Travaille sur 25 uniquement.
> Pars d'un export réel de `presse construire maison-fixture`, avec son script. Commence par un test navigateur
> qui échoue sur le témoin. Préserve la lecture et les liens sans script, l'absence d'animation au clavier et
> `prefers-reduced-motion`. Donne les preuves avant et après. Aucune publication.

### Lot 26, coût sur un vrai rendu WebGPU

> Lis AGENTS.md et les sections 2, 6 et 9 de docs/ROADMAP-WEB.md. Travaille sur 26 uniquement.
> Mesure le témoin avant toute modification, sur la même machine et la même fenêtre. Garde seulement les
> optimisations dont le gain dépasse le bruit. Ne modifie ni l'export ni le SDK. Aucune publication.

### Avec un seul agent

> Commence par 25, puis 26. Rends un verdict distinct pour chaque lot confié. Pour toute nouvelle
> mesure, conserve le scénario, la révision, le mode de rendu et les limites. Suis ensuite les dépendances
> de la section 2. Les points 11a et 13a servent de témoins existants.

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
