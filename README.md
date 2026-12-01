<!-- readme-explicatif-fr -->

# Démos WebGPU · Explorer les effets d’une page

Parcourir des démonstrations d’interaction, de rendu et d’édition de pages, dont le framework Presse qui attache des effets à du HTML.

*Version documentée sur la branche `main`, révision `3acc49f8`.*

![Index des démonstrations WebGPU dans Chrome.](docs/readme/01-apercu.webp)

*Index des démonstrations WebGPU dans Chrome.* [Source](https://github.com/JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026/blob/3acc49f82f780e29e2492c5ca4145973d048a87d/src/main.ts)

## L’idée centrale

Les attributs du DOM décrivent la scène à assembler. Le code de rendu prend en charge les effets GPU, les affichages continus et leur coût, pendant que la page garde sa structure HTML.

## Suivre le code

- [`src/main.ts`](https://github.com/JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026/blob/3acc49f82f780e29e2492c5ca4145973d048a87d/src/main.ts)
- [`src/fluide/main.ts`](https://github.com/JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026/blob/3acc49f82f780e29e2492c5ca4145973d048a87d/src/fluide/main.ts)
- [`src/liquide/main.ts`](https://github.com/JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026/blob/3acc49f82f780e29e2492c5ca4145973d048a87d/src/liquide/main.ts)
- [`package.json`](https://github.com/JLG-WOCFR-DEV/site-demo-webgpu-novembre-2026/blob/3acc49f82f780e29e2492c5ca4145973d048a87d/package.json)

## Stack technique

TypeScript, Vite, WebGPU/WGSL, Paper Shaders, outils de compilation, mesure Playwright et exports WebM.

## Essayer

Ouvrir l’index, comparer deux démos et examiner l’effet d’un attribut sur la page source. Se servir du banc de mesure pour vérifier le coût du mouvement sur la cible choisie.

Installer les dépendances verrouillées et lancer le serveur de développement.

```sh
npm ci
npm run dev
```

## Pour aller plus loin

- [Guide d’origine](README-GUIDE.md)
- [Tutoriel Nodevember de yapitw, modèle éditorial](https://github.com/yapitw/nodevember/blob/main/2026/day02-furniture-v3-corner/tutorial/README.md)
