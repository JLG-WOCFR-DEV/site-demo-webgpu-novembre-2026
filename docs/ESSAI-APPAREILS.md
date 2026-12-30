# Essai sur appareils réels (lot 29)

Une boutique, deux sites du Créateur et deux pages de galerie, à parcourir sur cinq appareils. Compter la boutique,
Orbital, Abysses, l'espace et la cimaise sur chaque téléphone ; le lecteur d'écran et les deux autres machines ont leur
propre liste, plus courte. Le lecteur d'écran parcourt aussi les trois éditeurs.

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

**L'espace, la cimaise et les éditeurs** ne font pas partie de cette sélection. Arrêter le serveur (Ctrl+C), puis, dans la même fenêtre :

```powershell
npm run build
npx vite preview --port 8080 --strictPort --host 127.0.0.1
```

Le port ne change pas : le câble ou Tailscale restent réglés. Ouvrir `/espace.html` et `/cimaise.html` à la même adresse. Les
éditeurs, au lecteur d'écran seulement : voir la partie 3.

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
| B9 | Fiche : toucher la photo, puis promener le doigt dessus | La loupe suit le doigt jusqu'où il va ; pincer agrandit toujours la page |
| B10 | « Ajouter au panier » sans taille, puis avec la taille M | « Choisissez une taille. », puis « Ajouté au panier. » et le compteur affiche 1 |
| B11 | Descendre sous le bouton d'achat | Une barre d'achat apparaît en bas, sans être cachée par la barre du navigateur ou de l'iPhone |
| B12 | Ouvrir le panier, ajouter un article, puis « Commander » jusqu'à la confirmation | « Commande simulée confirmée » ; aucune donnée bancaire demandée |
| B13 | Tourner le téléphone sur l'accueil, la fiche et le panier ouvert | La page se replace, le panier reste utilisable |
| B14 | Ouvrir l'accueil dans un onglet de navigation privée, sans toucher l'écran | Le dessin des lettres change une fois, mais le texte et les photos ne bougent pas |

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

### Espace, `/espace.html`

Sans WebGPU, la page est une simple liste de peintures, sans le menu « Flâner, Regarder, Années » : le noter et sauter E1 à
E9.

| Nº | Geste | Attendu |
|---|---|---|
| E1 | Flâner : glisser dans tous les sens, puis lancer d'un coup de doigt | Les peintures suivent le doigt, puis ralentissent ; la page ne bouge pas |
| E2 | Flâner : écarter deux doigts, puis les rapprocher | On avance, puis on recule, sans saut quand on lève un doigt avant l'autre |
| E3 | Regarder : toucher une peinture | Elle vient devant avec sa description ; un glissé, même court, n'ouvre rien |
| E4 | Fiche ouverte : glisser la photo vers la gauche, puis vers la droite, puis la pincer | La peinture suivante, puis la précédente. Pincer la photo agrandit la page sans changer de peinture ; on peut toujours revenir à la taille normale, même fiche fermée |
| E5 | Fermer avec la croix ; rouvrir et fermer en touchant à côté de la photo | La peinture repart à sa place, la scène répond aussitôt |
| E6 | Fiche ouverte : geste ou bouton Retour du téléphone | Android : la fiche se ferme. iPhone : on revient à la vue ou à la page précédente, sans fiche restée ouverte |
| E7 | Années : glisser vers le haut, puis vers le bas | Le temps avance, puis recule ; il s'arrête toujours sur une peinture, avec son année |
| E8 | Années : tirer le repère rouge de la réglette, en bas, d'un bout à l'autre | L'année suit le doigt ; le geste d'accueil de l'iPhone ne se déclenche pas |
| E9 | Tourner le téléphone dans les trois vues, puis quitter le navigateur une minute et revenir | L'image se replace, nette ; la scène est toujours là |

### Cimaise, `/cimaise.html`

| Nº | Geste | Attendu |
|---|---|---|
| C1 | Figures : glisser lentement la photo vers la droite, d'un tiers environ, et lâcher | La photo suit le doigt, puis la suivante prend la place |
| C2 | Figures : un coup de doigt rapide vers la droite, puis vers la gauche | Une seule photo avance, puis une seule recule |
| C3 | Figures : tirer un tout petit peu et lâcher | La photo revient en place |
| C4 | Glisser depuis le bord gauche de l'écran | Noter si le téléphone prend le geste pour un Retour. Ce n'est pas bloquant |
| C5 | Faire défiler la rangée de vignettes, puis en toucher une au loin | La rangée défile sans changer de photo ; au toucher, une seule photo passe et la description change |
| C6 | Toucher cinq vignettes très vite | La dernière touchée reste, avec sa description, rien ne se superpose |
| C7 | Paysages, puis Lumière : glisser vers la droite | Un rideau, puis un effet de profondeur ; sans à-coup |
| C8 | Modernes : glisser vers le bas, puis vers le haut | La photo suivante, puis la précédente ; la page ne se recharge pas |
| C9 | Tourner le téléphone dans chaque salle | La photo, les vignettes et toute la description restent accessibles |
| C10 | Pincer la description, puis la photo | La page s'agrandit sans changer de photo ; agrandie, un doigt la déplace ; on peut revenir à la taille normale |

### Réglages du téléphone

| Nº | Geste | Attendu |
|---|---|---|
| R1 | Activer la réduction des animations, puis refaire B3, B7, A1, E3, E7 et C2 | Mêmes résultats sans grand mouvement ; l'eau est immobile, les peintures changent en fondu |
| R2 | Mettre le texte en grand, puis refaire B10, B12, E3 et C5 | Aucun bouton coupé ou inaccessible, aucune description tronquée |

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

### Les trois éditeurs

Même serveur que l'espace et la cimaise. Ouvrir une **fenêtre privée** : les éditeurs enregistrent dans le navigateur, et
l'essai ne doit pas toucher à un vrai travail.

Si les flèches lisent la page au lieu de changer de ligne, le lecteur les garde. Avec NVDA, faire Inser + Espace pour les
rendre à l'éditeur ; avec VoiceOver, vérifier que la navigation rapide est éteinte (flèches gauche et droite ensemble). **Noter
s'il a fallu le faire** : c'est le point le plus incertain pour L11 à L14. Sur Mac, Alt se dit Option, Ctrl se dit Cmd.

| Nº | Geste | Attendu |
|---|---|---|
| L8 | `/createur.html` : Tab jusqu'à la liste « Blocs de la page », puis flèche bas deux fois | « Ouverture », puis « Bandeau défilant », avec l'état choisi et le rang. Un seul Tab suffit pour quitter la liste |
| L9 | Alt + flèche bas ; puis Espace, flèche bas, Échap | « déplacé en position 4 sur 11 » ; puis « pris », « position 5 sur 11 » et « Déplacement annulé » |
| L10 | M, M, Ctrl + D, Suppr, Ctrl + Z | « masqué » se dit avec le nom ; la suppression est annoncée ; on reste toujours dans la liste. Noter si « Enregistré », dit après chaque geste, gêne |
| L11 | `/diapo-createur.html?doc=diapo-demos.html` : Tab jusqu'à la liste « Diapos », flèche bas, Alt + flèche bas, M deux fois | « Diapo 2 : Transition : feuille », « Diapo déplacée en position 3 sur 16 », « Diapo masquée », « Diapo affichée » |
| L12 | Suppr, puis accepter la question | La question nomme la diapo ; après la réponse, on est sur la diapo suivante, pas en haut de la page |
| L13 | Champ « Durée prévue sur cette diapo » : écrire « abc », puis Tab | « Durée illisible : écrivez 1:20 ou 80 (secondes). » |
| L14 | `/vitrine.html` : Tab jusqu'aux sections, flèche bas, Entrée, Alt + flèche bas, M, Suppr | « Les univers », « déplacé en position 5 sur 10 », « Les univers masquée », « Les univers supprimée » ; on reste dans la liste |
| L15 | Choisir « Nos services » ; dans l'inspecteur, bouton « Descendre Livraison offerte », puis Entrée deux fois | L'élément descend de deux rangs, le bouton garde le focus et reste nommé |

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

## 5. Défauts trouvés en préparant la liste

| Geste | Constat | État |
|---|---|---|
| B9 | Au doigt, la loupe s'arrêtait aussitôt : le navigateur reprenait le geste pour faire défiler | Corrigé ; `npm run essai:gestes` le vérifie au doigt simulé, téléphone droit et couché. À confirmer sur un vrai téléphone |
| C10 | Pincer la photo ne l'agrandissait pas et changeait parfois de photo | Corrigé ; `npm run essai:cimaise` le vérifie au doigt simulé. À confirmer sur un vrai téléphone, surtout dans Safari |
| C9 | Paysages, téléphone couché (844 × 390) : le haut du titre « L'Incendie du Parlement » était coupé, et on ne pouvait pas y remonter | Corrigé dans les quatre salles ; vérifié par `npm run essai:cimaise` |
| L8 à L15 | Dans les trois éditeurs, le focus se perdait après presque chaque action ; des états et des messages n'étaient pas dits | Corrigé ; `npm run essai:createur` rejoue 50 gestes au clavier. Ce que le lecteur dit vraiment reste à écouter |
| L12, L14 | Diaporamas et boutiques : la touche « supprimer » d'un Mac (Retour arrière) ne faisait rien | Corrigé ; essayé au clavier simulé |
| E4 | Espace, fiche ouverte : pincer la photo ne l'agrandissait pas et passait à une autre peinture | Corrigé ; `npm run essai:espace` le vérifie au doigt simulé. À confirmer sur un vrai téléphone, surtout dans Safari |

Ont réussi au doigt simulé : B3, O1, O2, E7, écarter les doigts (E2), ouvrir une fiche (E3), la glisser vers la gauche (E4)
et les glissés de C1, C7 et C8. Cela ne remplace pas un vrai téléphone.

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
