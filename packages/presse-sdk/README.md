# `@presse-webgpu/core`

Paquet ESM autonome (Lot 22a) compilé depuis `src/presse/public.ts`, utilisable côté serveur (Node/SSR sans DOM) comme dans un bundler moderne, sans embarquer le Studio ni les éditeurs du dépôt.

## Points d'entrée ciblés

- `@presse-webgpu/core` : génération multipage (`rendreSite`, `rendreSiteCreateur`), signal temporel, scène GPU, sonde de coût, transition partagée, verre, typographie, caméra 3 plans et lumière.
- `@presse-webgpu/core/signal` : uniquement le signal temporel analytique (`creerSignal`, `integrerFreinage`, `integrerRessortCritique`).
- `@presse-webgpu/core/scene` : uniquement le graphe de scène et le cache de ressources compatibles (`planifierScene`, `creerCacheRessources`).
- `@presse-webgpu/core/typo` : uniquement l'échelle typographique éditoriale responsive (`COMPOSITIONS_TYPO`, `cssEchelleTypo`, `clampRole`).

## Construction et vérification locale

Depuis la racine du dépôt Presse-WebGPU :

```powershell
npm run build:sdk
npm run essai:sdk
```
