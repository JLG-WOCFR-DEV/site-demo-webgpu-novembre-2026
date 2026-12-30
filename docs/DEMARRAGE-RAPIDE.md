# Démarrage rapide — Presse WebGPU

Guide de prise en main locale pour créer, vérifier et construire un site multipage HTML-d'abord avec Presse (Lot 22b).

## 1. Prérequis

- Node.js ≥ 22.18 (exécution directe des scripts TypeScript par type-stripping)
- Optionnel (pour la vérification native rapide des sites et du WGSL) : Rust / Cargo

```powershell
npm install
```

## 2. Produire un premier site multipage statique

La commande `presse construire` écrit un dossier complet, à copier tel quel chez un hébergeur de fichiers statiques :
les pages HTML, leurs images, leurs polices, le manifeste, le sitemap et la page 404.

- **Boutiques** : le script des commandes est inclus (tailles, couleurs, panier simulé, recherche, filtres, zoom).
  Sans JavaScript, les pages se lisent et ne montrent aucune commande sans effet. `--sans-script` l'omet.
- **Sites du Créateur** : le HTML et les images. Les effets ne sont pas encore dans l'export.
- **Dossier de sortie** : neuf, vide, ou un export précédent de Presse, qui est alors remplacé. Tout autre dossier est
  refusé, sans y toucher.
- **Image manquante** : l'export s'arrête et nomme la page et le fichier. Les images d'un projet JSON se cherchent
  à côté du JSON, puis dans `public/`.
- **`--origine` et `--base`** : l'adresse publique et le sous-dossier du site. La page 404 dépend de la base.

Sous Git Bash, `--base /maison/` est réécrit en chemin Windows et refusé : lancer la commande depuis PowerShell.

```powershell
# Générer la boutique Maison de démonstration sous un préfixe /maison/
npm run -s presse -- construire maison-fixture --sortie ./tmp-site --origine https://exemple.test --base /maison/

# Générer une boutique complète (maison, district, tribus, atelier) ou un site vitrine (forma, chromatic, abysses, orbital, memoire)
npm run -s presse -- construire forma --sortie ./tmp-forma --origine https://exemple.test --base /forma/

# Écrire la sélection des six sites, avec son sommaire (dossier vide ou déjà écrit par cette commande)
npm run -s presse -- selection --sortie ./tmp-selection --origine https://exemple.test --base /

# Construire et tester le paquet autonome @presse-webgpu/core dans un projet vierge
npm run build:sdk
npm run essai:sdk

# Tous les essais du navigateur d'un coup (npm run build d'abord), environ 5 minutes, un seul bilan ; ou quelques-uns :
# npm run essais -- repos pages
npm run essais

# Rejouer les scénarios navigateur réels (sans JS, clavier, 320 px, mouvement réduit, Studio)
npm run essai:multipage

# Toutes les pages de dist/ : erreurs, débordement à 360 px, texte caché sous les boutons flottants
npm run essai:pages

# Ce que chaque page dessine quand personne n'y touche (batterie), et le réveil au premier geste
npm run essai:repos

# Rien ne saute pendant l'ouverture : polices en retard, blocs remplis par un script (le « CLS », 0,1 au plus)
npm run essai:sauts

# Chaque ligne de texte contre les pixels derrière elle (photo, canvas, verre), sur ordinateur et téléphone, menus et
# dialogues ouverts, en clair et en sombre (une moitié seule : -- --defile, ou -- --ouverts)
npm run essai:contrastes
# Les sites exportés (boutiques, sites du Créateur) ; ajouter --sans-gpu ou --sans-script pour les replis
npm run essai:contrastes -- --sites

# Les mêmes pages dans les moteurs de Safari et de Firefox (une fois : npx playwright install webkit firefox)
npm run essai:navigateurs

# Navigation de la boutique au hasard (suites rejouables par leur graine), gestes, sélection des six sites
npm run essai:navigation
npm run essai:gestes
npm run essai:selection

# Les modèles de départ du Créateur, tous ses blocs et ses matières sur chaque palette : exportés, puis contrôlés (débordement, erreurs, contraste)
npm run essai:modeles

# Poids de l'accueil des sites du Créateur, et modules chargés à la demande (--visites 10 : délai avant le moteur)
npm run essai:demarrage

# Une photo montrée deux fois n'est envoyée qu'une fois à la carte graphique
npm run essai:photos
```

Ces essais ouvrent un navigateur sans fenêtre et se servent de la carte graphique. Sur un poste qui a la file d'attente
`gpu`, chacun y prend son tour tout seul (`tools/carte.mjs`). S'il échoue pendant qu'un autre programme occupe la carte, il
finit par « CARTE OCCUPÉE », avec le nom du programme, et le code 75 au lieu de 1 : relancer avant de chercher un défaut.

Si le binaire natif `presse-cli` est compilé (`cargo build -p presse-cli`), la commande vérifie automatiquement le site généré avant sa promotion atomique sur disque :

```powershell
cargo build -p presse-cli
target\debug\presse-cli.exe verifier-site ./tmp-site
```

## 3. Première page HTML avec attributs `data-*`

Une page Presse reste d'abord du HTML lisible sans JavaScript ni GPU. Les effets s'ajoutent par attributs `data-*` :

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ma première page Presse</title>
</head>
<body>
  <main id="contenu">
    <h1 data-gl-text>HTML d'abord, GPU ensuite</h1>
    <p>Sans WebGPU ni script, cette page reste entièrement lisible et navigable au clavier.</p>
  </main>
  <script type="module">
    import { presse } from "./src/presse/index.ts";
    void presse({ effects: ["bloom", "grain"] });
  </script>
</body>
</html>
```

Côté serveur (Node / SSR, sans DOM), importer directement le point d'entrée pur [src/presse/public.ts](../src/presse/public.ts) :

```ts
import { fixtureMaison, rendreSite, creerSignal } from "./src/presse/public.ts";

const { document, collections } = fixtureMaison();
const site = rendreSite(document, { origine: "https://exemple.test", base: "/", collections });
```

## 4. Capacités et replis visés

Cette matrice décrit les objectifs du parcours interactif. `npm run essai:multipage` en vérifie les replis dans Chrome.
Un lecteur d'écran et un appareil tactile réels restent à essayer avant une diffusion : voir la
[liste de gestes](./ESSAI-APPAREILS.md).

| Capacité | Avec WebGPU | Sans WebGPU | Sans JavaScript | Mouvement réduit (`prefers-reduced-motion`) |
|---|---|---|---|---|
| Contenu, titres, prix, images, liens | Complet | Complet | Complet | Complet |
| Navigation multipage & partage d'URL | Transition partagée au pointeur | Transition native / vol JS / lien | Lien HTML natif | Lien direct immédiat |
| Verre & lentille de menu | Effet optique + glissement | Repli CSS contrasté ≥ 4,5:1 | Liens HTML natifs | Positionnement instantané |
| Signal temporel & gouverneur | 60–165 Hz analytique + budget décoratif | Invariant CSS seul | Statique | Cible atteinte sans oscillation |
| Accessibilité clavier & lecteurs d'écran | Ordre natif préservé, zéro animation clavier | Identique | Identique | Identique |

## 5. Vérifier un site avant publication

```powershell
# Types, tests Node, validation des pages HTML, build de production
npx tsc --noEmit -p .
npm test
npm run valider
npm run build

# Contrôle d'une page précise (effets, budget JS, ressources)
npm run -s presse -- doctor vitrine-maison.html

# Vérification native Rust d'un site exporté et des contrats JSON/WGSL
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

## 6. Migration et mise à niveau

- **Projets Vitrine v1 → v2** : lus automatiquement par `migrer()` dans [src/vitrine/modele.ts](../src/vitrine/modele.ts).
- **Anciennes URLs à fragment (`#apercu-`, `#collection-`)** : continuent de fonctionner dans l'éditeur et l'export autonome mono-page ; les sites publiés via `rendreSite` / `presse construire` utilisent de vraies routes relatives et peuvent déclarer d'anciens slugs via `anciensSlugs` dans `manifeste.json` (`redirections`).
- **Mise à niveau du dépôt** : après chaque mise à jour, relancer `npm install`, `npx tsc --noEmit -p .`, `npm test`, `npm run valider`, `npm run build` et, si Rust est utilisé, `cargo test --workspace`. Ne jamais modifier manuellement `public/legacy/` ni `src/vendor/`.
