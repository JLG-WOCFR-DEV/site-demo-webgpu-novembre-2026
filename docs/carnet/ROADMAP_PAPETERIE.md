# Carnet — feuille de route « papeterie vivante » (P15)

Rédigée le 1er décembre 2026, à partir des propositions de Gemini (« plus folle et plus belle ») relues
contre le code. Elle prolonge `ROADMAP_P7.md` (dont elle reprend les lots restés ouverts) et
`ROADMAP_NOTION.md` (dont elle ne change pas l'ordre du § 12).

## 0. Verdicts

1. **La direction est la bonne.** Ce qui distingue Carnet n'est plus la liste des fonctions (P7 à P14 sont
   livrés) mais l'objet : papier, encre, lumière, gestes de papeterie. C'est aussi ce que le moteur
   `presse-rs` est seul à permettre.
2. **Une partie était déjà prévue et n'est pas faite.** Les titres dessinés et le washi sont les lots L3.1 et
   L3.3 de `ROADMAP_P7.md` : la préférence `titres` existe dans `prefs.ts`, aucun style ne la rend. Ils
   passent en tête, avant toute nouveauté.
3. **Rien n'est accepté sans mesure.** Chaque effet tient le contrat de `effets.md` (sans état, le moteur
   dort après 120 ms) et le budget du banc (`bench-papier.json`, 8 ms de GPU). La mesure sur le téléphone de
   référence est ouverte depuis P1 : tant qu'elle manque, les lots GPU sont livrés derrière un réglage coupé
   par défaut sur téléphone.
4. **Le beau ne coûte jamais la lisibilité.** Contraste AA sur tout texte posé sur une matière, mouvement
   réduit respecté, DOM inchangé pour les lecteurs d'écran, son coupé par défaut.

## 1. Tri des propositions

| Proposition | Verdict | Pourquoi |
| --- | --- | --- |
| Titres dessinés à la plume | **Retenu, lot A** | Déjà L3.1 ; micro-variation tirée du jour, donc stable. |
| Washi à bords déchirés | **Retenu, lot A** | Déjà L3.3 ; nouvel objet de page. |
| Tampons encreurs, sceau de fin de mois | **Retenu, lot A** | Le sceau donne une fin à « Faire le point du mois ». |
| Photos en tirage (bord blanc, coins, date) | **Retenu, lot A** | Date lue à l’import par `media.ts`, puis conservée avec la photo. |
| Tranche du carnet, onglets des mois, feuilletage | **Retenu, lot B** | Présence physique dès l'ouverture ; navigation réelle. |
| Marge « Ce jour-là » sur plusieurs années | **Retenu, lot B** | `year_ago` existe pour un an ; l'étendre coûte peu et gagne en valeur chaque année. |
| Bureau dégagé (plein écran sans interface) | **Retenu, lot B** | Peu de code, sert l'écriture. |
| Dorure réactive à la lumière | **Retenu, lot C** | `cfx_mat` reçoit déjà `lightDir`. Réagit au défilement et à la lumière de l'heure, **pas au gyroscope** (autorisation sur iOS, moteur réveillé en continu). |
| Aquarelle à auréoles | **Retenu, lot C** | `art.wgsl` a la passe `diffuse`. Doit rester rejouable à l'identique depuis les traits enregistrés. |
| Lumière liée à la météo | **Retenu, lot D, réduit** | Température et direction de la lumière seulement. Pas d'ombres de gouttes : elles gênent la lecture. |
| Film de l'année (WebM) | **Retenu, lot E** | `webm-muxer` est déjà une dépendance. |
| Son de papeterie | **Retenu, lot E** | Web Audio, aucun fichier, coupé par défaut. |
| Grammage du papier, transparence de la page précédente | **Reporté** | Demande de rendre la page voisine en texture à chaque vue ; à reprendre après le lot E, qui construit ce rendu hors écran. |
| Étagère de carnets | **Reporté** | Suppose plusieurs carnets, qui n'existent pas. Décision produit d'abord. |
| Carte en constellation des liens | **Reporté** | Joli, peu utile au quotidien ; les rétroliens suffisent. |
| Livre PDF de l'année | **Reporté** | P14 imprime déjà le mois ; l'année attend le rendu hors écran du lot E. |

## 2. Lots

Chaque lot se termine comme les autres : tests unitaires, parcours de bout en bout, audit axe, variante
« mouvement réduit », banc avant/après noté dans le commit.

### Lot A — Scrapbooking (2,5 sessions)
- **A1 Titres dessinés** (L3.1) : rendre la préférence `titres` (bannière, cadre, souligné, pastille,
  étiquette) sur les en-têtes de jour et de section. SVG inline, variation stable par jour.
  **Livré le 2 décembre.** Le choix se trouve dans Réglages → Apparence → Décor des titres.
  Le parcours vérifie les cinq silhouettes, la largeur fixe des extrémités, le contraste de
  l'accent et le même tracé en vues Jour et Semaine après réouverture hors ligne.
  Captures du même jour en [style sobre](p15/sobre.png)
  et en [bannière](p15/banniere.png).
- **A2 Washi** (L3.3) : objet de page `washi` (deux points, motif, teinte), glisser de A à B, déchirure
  tirée de l'identifiant, fusion `multiply`.
  **Livré le 2 décembre.** Dans Autocollants → Washi, dix motifs reprennent les palettes de la planche.
  Étirer le ruban donne sa longueur et son orientation. Un toucher le pose horizontalement, Entrée
  le pose sur le bloc actif. Le ruban garde sa déchirure quand il change de bloc et après réouverture.
  Le WASM d’A1 conserve un vrai washi quand il modifie et sauvegarde sa page.
  Captures du même jour [avant la pose](p15/washi-avant.png) et [avec le ruban](p15/washi-apres.png).
- **A3 Tampons** : objet `stamp` (modèle, teinte, manque d'encre tiré de l'identifiant). Dateur du jour,
  « Fait », météo, lune. **Sceau « Mois rangé »** posé par la revue mensuelle.
  **Livré le 2 décembre.** La planche Tampons permet de toucher le papier ou de poser avec Entrée.
  Le dateur imprime la date du jour. Le tampon météo prend le ciel mémorisé quand il est disponible.
  La revue pose un seul sceau sur le calendrier du mois relu. Elle ouvre ensuite le mois suivant et
  propose un retour au calendrier. Le WASM d’A2 conserve les tampons et le sceau lors d’une sauvegarde.
  [Planche](p15/tampons.png), [calendrier avant](p15/sceau-avant.png), [calendrier avec le sceau](p15/sceau.png).
- **A4 Tirages** : bord blanc, légère inclinaison, date de prise de vue en bas ; coins ou washi au choix.
  **Livré le 2 décembre.** Sélectionner la photo, ou presser Entrée, ouvre le choix de fixation.
  La date de prise de vue et la fixation suivent le tirage lors d’un déplacement entre blocs.
  Une date tirée du fichier porte le signe ≈. Les tirages anciens sans date portent « Date inconnue ».
  A3 conserve ces champs lors d’une modification sur place. Un déplacement entre blocs effectué
  depuis A3 recrée la photo avec les champs connus par cette version.
  [Tirage avec coins](p15/tirage-coins.png), [tirage avec washi](p15/tirage-washi.png).
- **Modèle** : `page.rs` gagne deux types d'objets. Vérifier d'abord qu'un client plus ancien ignore un
  type inconnu sans l'effacer (test de compatibilité), sinon monter le schéma.
  **Prérequis vérifié sur le lecteur précédant A2** : `unknown_page_item_survives_edit_and_snapshot`
  injecte un objet de type inconnu, ajoute un autocollant avec le lecteur actuel et vérifie que
  l’instantané restauré contient encore le type et le motif d’origine. Les vérifications avec les
  vrais types washi et tampon ont passé avec les modules de la version précédente.

### Lot B — L'objet (2 sessions)
- **B1 Tranche et onglets** : feuilles empilées sur les bords, épaisseur selon la date dans l'année, douze
  onglets aux couleurs des thèmes. Un appui sur un onglet ouvre le mois ; glisser le long de la tranche
  feuillette. DOM d'abord (boutons nommés), pli GPU existant pour la transition.
  **Livré le 2 décembre.** La tranche de gauche s’épaissit à mesure qu’on avance dans l’année et
  celle de droite s’affine. Les onglets suivent les thèmes du carnet et tiennent sur un rail défilant
  sur téléphone. Les chevrons ou un glissé vers l’intérieur tournent la page dans la vue en cours.
  Le pli GPU suit le geste si le moteur le permet et si le mouvement réduit est désactivé.
  [Avant](p15/tranche-avant.png), [sur ordinateur](p15/tranche-onglets.png), [sur téléphone](p15/onglets-mobile.png).
- **B2 « Ce jour-là »** : suggestion `yearAgo` étendue à 2 et 3 ans, regroupée et repliée sous une seule
  ligne au crayon ; humeur et météo de ces jours en marge.
  **Livré.** Une seule ligne repliée dans les vues Jour et Semaine ouvre les dates qui ont un souvenir.
  Les entrées gardent leurs actions, et les jours qui contiennent uniquement une humeur ou une météo
  restent consultables. Le 28 février retrouve le 29 d’une année bissextile dans la fenêtre de trois ans.
  [Page avant](p15/ce-jour-la-avant.png), [marge ouverte](p15/ce-jour-la.png).
- **B3 Bureau dégagé** : raccourci et entrée de menu ; interface masquée, Échap pour revenir.
  **Livré.** Le menu de la page et Alt+Maj+J ouvrent le mode. Échap ou le bouton de sortie ramène
  l’interface. Le plein écran natif est utilisé quand le navigateur l’autorise.
  [Page avant](p15/bureau-avant.png), [bureau dégagé](p15/bureau-degage.png).

### Lot C — Matières (3 sessions) — **réservé à Neon, voir § 4**
- **C1 Dorure** : matière `data-gl-mat="dorure"` (or, cuivre, argent) pour les titres de mois, les étoiles
  et la couverture. Reflet anisotrope lié à `lightDir`, au défilement et à la lumière de l'heure.
- **C2 Aquarelle** : outil de dessin « lavis » ; assombrissement du bord sec, granulation sur le grain du
  papier. Résultat identique à chaque réouverture.
- **C3 Tampon et washi au GPU** : manque d'encre et translucidité rendus par le moteur, avec repli DOM.

### Lot D — Lumière du jour (1 session)
- Relier `weather.ts` à `light.ts` : teinte et diffusion selon le ciel du jour (soleil chaud et dirigé,
  couvert froid et diffus), halo de lampe la nuit. Phase de lune dessinée près de la date.
- Désactivable avec « Lumière de l'heure ».

**Livré.** La lumière suit la météo enregistrée pour aujourd'hui, même en feuilletant une autre date
ou après un rechargement hors ligne. Sans météo activée ou disponible, elle suit l'heure seule.
Le dessin lunaire indique la phase approximative de la date affichée dans Jour et Semaine.
[Avant](p15/lumiere-avant.png), [sous un ciel couvert](p15/lumiere-couverte.png), [la nuit](p15/lumiere-nuit.png).

### Lot E — Souvenirs (2,5 sessions)
- **E1 Rendu hors écran** d'une double page quelconque (prérequis du film, du grammage et du livre PDF).
- **E2 Film de l'année** : défilement des pages avec le pli, export WebM ; mémoire bornée, annulable.
- **E3 Son** : trois gestes (page, coche, tampon), bruit filtré, réglage coupé par défaut.
  **Livré.** « Sons du carnet » se règle dans « Cet appareil » et fonctionne hors ligne. Un feuillet
  froissé accompagne le changement de page, un trait de crayon marque une tâche terminée et un choc
  mat ponctue la pose d'un tampon ou du sceau mensuel. Les sons sont synthétisés sur l'appareil.
  [Réglages avant](p15/sons-avant.png), [réglage livré](p15/sons-apres.png).

## 3. Ordre et portes

```
A scrapbooking ─► B objet ─► D lumière ─► E souvenirs ─► (grammage, livre PDF)
        └────────► C matières (en parallèle, Neon) ─────┘
```

| Porte | Condition |
| --- | --- |
| Avant C et E | Banc `carnet:bench:papier` relevé sur le téléphone de référence, ou effets coupés par défaut sur téléphone. |
| Après A | Compatibilité des objets de page avec un client de la version précédente prouvée par un test. |
| Après chaque lot | Parcours de bout en bout verts, axe à zéro, capture avant/après jointe. |

Total indicatif : **11 sessions**. Les lots A et B ne dépendent pas des mesures téléphone.

## 4. Répartition : ce qui revient à Neon

**Le lot C (dorure, aquarelle, tampon et washi au GPU) et le rendu hors écran E1.**

- C'est le plus difficile : une matière métallique crédible, et surtout une aquarelle qui diffuse tout en
  restant rejouable à l'identique, sans état caché, dans 8 ms, avec un moteur qui doit se rendormir.
- C'est isolé : tout vit dans `crates/presse-rs` (`art.wgsl`, `carnet-fx.wgsl`, `art.rs`). Une erreur
  se voit à l'écran et se mesure au banc ; elle n'abîme pas un carnet.
- C'est vérifiable sans confiance : budget du banc, captures de parité, contrat de `effets.md`, variante
  « mouvement réduit ».

**Ce qui ne lui revient pas** : le modèle (`carnet-core`, objets de `page.rs`, schéma vers l'avant seulement)
et tout ce qui touche au DOM, à l'accessibilité ou aux parcours. Une erreur y est silencieuse et parfois
irréversible, et ces parties demandent surtout de la discipline de vérification.

**Consigne à lui donner** : une matière à la fois ; lire `effets.md` et `bench-papier.json` d'abord ;
chaque livraison avec son relevé de banc et sa capture ; aucune dépendance nouvelle ; aucun changement hors
de `crates/presse-rs` et de l'hôte `src/presse/rs-host.ts` sans le demander.

## 5. Hors champ

Gyroscope, réseau social ou partage public de pages, génération d'images ou de texte par IA, bruitages
enregistrés, mise en page automatique des décors.
