# Audit du mouvement — lint statique des pages du dépôt

Généré par `npm run mouvement:audit` (tools/mouvement-audit.mjs) — **lecture seule** : rien n'est corrigé ici. Règles : tools/valider/mouvement-statique.ts (d'après les skills d'Emil Kowalski, docs/REFERENCES-MOUVEMENT.md ; des défauts d'auteur, pas des normes). Pages lues : 51 (vite.config.ts) ; chaque constat est compté une fois, avec les pages qui le chargent. Les mêmes avertissements sortent de `npm run valider` (règle « mouvement », sources propres de chaque page seulement).

**0 constats** dans 0 fichiers, sur 0 pages.

## Par règle (priorité, nombre, pages)

| Priorité | Règle | Constats | Fichiers | Pages |
|---|---|---|---|---|

P1 : coûte des images ou se sent à chaque usage (mise en page animée, tout animer, clavier) · P2 : se voit (ease-in, scale(0), origine, keyframes relancées) · P3 : à revoir sans urgence (durées, survol tactile).

## Les 10 foyers les plus fréquents (fichier × règle)

| # | Fichier | Règle | Constats | Pages |
|---|---|---|---|---|

## Plans (un par règle, autosuffisants)

## Ignorer avec raison

Un constat voulu (révélation éditoriale longue, transition de diaporama au clavier) s'ignore là où il est écrit, avec sa raison : `/* presse-lint-ignore: duree-longue — révélation au défilement */` (CSS, juste avant la règle ou dans son bloc), `// presse-lint-ignore: clavier-anime — …` (JS, sur l'une des trois lignes avant le gestionnaire), `<!-- presse-lint-ignore: … -->` (HTML, juste avant l'élément au `style=""`). Sans raison, il ne vaut rien.
