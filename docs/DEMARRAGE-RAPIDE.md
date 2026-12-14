# Démarrage rapide — Presse WebGPU

Guide de prise en main locale pour créer, vérifier et construire un site multipage HTML-d'abord avec Presse (Lot 22b).

## 1. Prérequis

- Node.js ≥ 22.18 (exécution directe des scripts TypeScript par type-stripping)
- Optionnel (pour la vérification native rapide des sites et du WGSL) : Rust / Cargo

```powershell
npm install
```

## 2. Produire un premier site multipage statique

La CLI `presse construire` génère un dossier autonome prêt à déposer sur n'importe quel hébergeur statique (avec `index.html`, pages collections, fiches produits, `manifeste.json`, `sitemap.xml`, `404.html`, balises canoniques, Open Graph et JSON-LD `Product`).

```powershell
# Générer la boutique Maison de démonstration sous un préfixe /maison/
npm run -s presse -- construire maison-fixture --sortie ./tmp-site --origine https://exemple.test --base /maison/

# Générer une boutique complète (maison, district, tribus, atelier) ou un site vitrine (forma, chromatic, abysses, orbital, memoire)
npm run -s presse -- construire forma --sortie ./tmp-forma --origine https://exemple.test --base /forma/

# Construire et tester le paquet autonome @presse-webgpu/core dans un projet vierge
npm run build:sdk
npm run essai:sdk

# Rejouer les scénarios navigateur réels (sans JS, clavier, 320 px, mouvement réduit, Studio)
npm run essai:multipage
```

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

## 4. Matrice des capacités et replis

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
