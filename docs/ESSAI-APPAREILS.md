# Essai sur appareils réels (lot 29)

Une boutique et deux sites du Créateur, à parcourir sur cinq appareils. Compter la boutique, Orbital et Abysses sur
chaque téléphone ; le lecteur d'écran et les deux autres machines ont leur propre liste, plus courte.

Un geste est **bloquant** s'il empêche de lire, de naviguer ou d'arriver à la commande simulée. Le reste est un défaut à
noter, sans arrêter l'essai.

## 1. Ouvrir les sites

Sur le PC, dans PowerShell, à la racine du dépôt :

```powershell
npm run -s presse -- selection --sortie ./test-results/appareils --origine https://exemple.test --base /
$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = ".ts.net"
npx vite preview --outDir test-results/appareils --port 8080 --strictPort --host 127.0.0.1
```

Le sommaire s'ouvre sur `http://localhost:8080/`. Les sites sont à `/maison/`, `/orbital/` et `/abysses/`.

**Ne pas ouvrir `http://<adresse du PC>:8080` sur le téléphone** : le navigateur n'y donne pas WebGPU, réservé à
`localhost` et à HTTPS. On n'essaierait que le repli.

| Appareil | Comment |
|---|---|
| Android, par câble | Activer le débogage USB. Dans Chrome sur le PC : `chrome://inspect/#devices`, « Port forwarding », `8080` vers `localhost:8080`. Sur le téléphone : `http://localhost:8080/` |
| iPhone, ou Android sans câble | Tailscale installé et connecté sur le téléphone. Sur le PC : `tailscale serve --bg 8080`, puis ouvrir l'adresse `https://….ts.net` affichée. Elle n'est visible que des appareils du compte. Pour finir : `tailscale serve reset`, qui efface toute la configuration de partage du PC |
| Lecteur d'écran | NVDA sur le PC, à `http://localhost:8080/` ; ou VoiceOver sur le Mac |
| Mac mini, Linux | Dépôt à jour, `npm install`, puis les commandes ci-dessus sans la ligne `$env:` ; ouvrir `http://localhost:8080/` |

Ne jamais utiliser `tailscale funnel` ici : il rend l'adresse publique.

**WebGPU est-il actif ?** Ouvrir une fiche produit et toucher la photo : une loupe ronde apparaît sur la photo agrandie.
Sans loupe, on essaie le repli ; le noter, puis continuer.

Les commandes du PC ont été essayées, y compris avec un nom d'hôte en `.ts.net`. Le câble Android et `tailscale serve`
ne l'ont pas encore été.

## 2. Téléphones : Android (Chrome) et iPhone (Safari)

Faire la liste entière sur chacun.

### Boutique, `/maison/`

| Nº | Geste | Attendu |
|---|---|---|
| B1 | Descendre l'accueil jusqu'en bas, vite, puis remonter | Pas d'à-coup, aucune photo vide, aucun débordement sur le côté |
| B2 | Ouvrir le menu, le pousser un peu vers la gauche et lâcher | Il revient en place |
| B3 | Le pousser franchement vers la gauche | Il suit le doigt, puis se ferme |
| B4 | Rouvrir le menu et y faire défiler de haut en bas | Le menu défile, il ne part pas de côté |
| B5 | Toucher la loupe de recherche, écrire « alb » | Le clavier ne cache pas le champ ; « 1 produit » et Alba apparaissent |
| B6 | Collection Hauts : ouvrir « Filtrer », bouger le prix, choisir une taille | Les poignées suivent le doigt, le nombre de pièces change |
| B7 | Toucher Alba, puis revenir avec le geste ou le bouton Retour du téléphone | La photo voyage vers la fiche ; au retour, la liste est à la même hauteur |
| B8 | Toucher deux fois très vite une autre pièce | Une seule fiche s'ouvre, rien ne reste figé |
| B9 | Fiche : toucher la photo, puis promener le doigt dessus | La loupe suit le doigt. **Défaut connu**, voir plus bas |
| B10 | « Ajouter au panier » sans taille, puis avec la taille M | « Choisissez une taille. », puis « Ajouté au panier. » et le compteur affiche 1 |
| B11 | Descendre sous le bouton d'achat | Une barre d'achat apparaît en bas, sans être cachée par la barre du navigateur ou de l'iPhone |
| B12 | Ouvrir le panier, ajouter un article, puis « Commander » jusqu'à la confirmation | « Commande simulée confirmée » ; aucune donnée bancaire demandée |
| B13 | Tourner le téléphone sur l'accueil, la fiche et le panier ouvert | La page se replace, le panier reste utilisable |

### Orbital, `/orbital/`

| Nº | Geste | Attendu |
|---|---|---|
| O1 | Glisser de côté sur le vase | Il tourne avec le doigt, puis ralentit ; la page ne bouge pas |
| O2 | Glisser de haut en bas en partant du vase | La page défile, on ne reste pas coincé sur l'objet |
| O3 | Quitter le navigateur une minute, puis revenir | Le vase est toujours là et tourne encore au doigt |

### Abysses, `/abysses/`

| Nº | Geste | Attendu |
|---|---|---|
| A1 | Descendre lentement jusqu'à la plaine abyssale | La lumière baisse sans saut, le texte reste lisible partout |
| A2 | Toucher l'eau, brièvement, à plusieurs endroits | Une onde part du doigt ; les liens restent utilisables |
| A3 | Rester deux minutes sur la scène | Le téléphone ne devient pas brûlant, le défilement reste fluide |

### Réglages du téléphone

| Nº | Geste | Attendu |
|---|---|---|
| R1 | Activer la réduction des animations, puis refaire B3, B7 et A1 | Mêmes résultats sans grand mouvement ; l'eau est immobile |
| R2 | Mettre le texte en grand, puis refaire B10 et B12 | Aucun bouton coupé ou inaccessible |

## 3. Lecteur d'écran

NVDA avec Chrome, ou VoiceOver avec Safari. Tout au clavier, si possible sans regarder l'écran.

| Nº | Geste | Attendu |
|---|---|---|
| L1 | Accueil de la boutique : premier Tab, puis Entrée | « Aller au contenu » est annoncé et y mène |
| L2 | Parcourir les titres de la page (touche H avec NVDA) | L'ordre se comprend, aucun titre lu deux fois ni lettre par lettre |
| L3 | Ouvrir le menu ou le panier, puis Échap | Le nom du panneau est annoncé ; après Échap, on revient sur le bouton de départ |
| L4 | Rechercher « alb » | Le nombre de résultats est annoncé sans quitter le champ |
| L5 | Fiche Alba : choisir une couleur, puis une taille | Le nom, l'état choisi et le stock sont annoncés |
| L6 | Ajouter au panier sans taille, puis avec | L'erreur puis la réussite sont annoncées, une seule fois chacune |
| L7 | Orbital : atteindre le vase, puis utiliser les flèches | Le vase a un nom ; noter si les flèches le tournent ou sont gardées par le lecteur |

## 4. Mac mini et machine Linux

Le but est de voir Metal et Vulkan, pas de refaire tout le parcours.

| Nº | Geste | Attendu |
|---|---|---|
| M1 | Ouvrir la photo d'Alba et promener le pointeur | La loupe suit, image nette, couleurs identiques à la photo |
| M2 | Orbital : tourner le vase à la souris, puis au pavé tactile s'il y en a un | Rotation continue, verre sans tache noire ni scintillement |
| M3 | Abysses : descendre, bouger le pointeur, cliquer dans l'eau | La lampe suit, l'onde part du clic, dégradé sans bandes |
| M4 | Passer d'Alba à la collection et revenir, dix fois | Ni page figée, ni image manquante |
| M5 | Redimensionner la fenêtre, puis la déplacer sur un autre écran s'il y en a un | L'image reste nette et à la bonne taille |

Sur le Mac, faire M1 à M5 dans Chrome puis dans Safari. Sur Linux, relever d'abord la ligne « WebGPU » de `chrome://gpu`.

## 5. Défaut déjà trouvé

| Geste | Constat | État |
|---|---|---|
| B9 | Au doigt simulé dans Chrome, la loupe se déplace un instant puis s'arrête : le navigateur reprend le geste pour faire défiler. Elle se place bien là où l'on touche. À la souris, non concerné | À corriger ; non bloquant, la photo agrandie reste lisible |

Les gestes B3, O1 et O2 ont réussi au doigt simulé, ce qui ne remplace pas un vrai téléphone.

## 6. Relevé

Une ligne par défaut, et une ligne « tout est bon » par parcours réussi. Une photo ou une vidéo de l'écran aide beaucoup.

| Date | Appareil | Système et navigateur, versions | WebGPU | Nº | Résultat | Défaut constaté | Bloquant |
|---|---|---|---|---|---|---|---|
| | Android | | | | | | |
| | iPhone | | | | | | |
| | Lecteur d'écran | | | | | | |
| | Mac mini | | | | | | |
| | Linux | | | | | | |

Le lot 29 est terminé quand les cinq appareils ont leur relevé et qu'aucun geste bloquant ne reste.
