#!/usr/bin/env node
/**
 * Presse — construction du paquet autonome `@presse-webgpu/core` (Lot 22a).
 *
 *   npm run build:sdk
 *
 * Compile `src/presse/public.ts` ainsi que trois sous-entrées légères (`signal`, `scene`, `echelle-typo`)
 * en modules ESM purs dans `packages/presse-sdk/dist/`, génère des déclarations `.d.ts`
 * et vérifie qu'aucun code de l'éditeur Studio n'est embarqué.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOSSIER_SDK = path.join(RACINE, "packages/presse-sdk");
const DOSSIER_DIST = path.join(DOSSIER_SDK, "dist");

const ENTREES = {
  index: path.join(RACINE, "src/presse/public.ts"),
  signal: path.join(RACINE, "src/gpu/signal.ts"),
  scene: path.join(RACINE, "src/gpu/scene.ts"),
  "echelle-typo": path.join(RACINE, "src/presse/echelle-typo.ts"),
};

fs.rmSync(DOSSIER_DIST, { recursive: true, force: true });

await build({
  configFile: false,
  root: RACINE,
  publicDir: false,
  logLevel: "silent",
  build: {
    outDir: DOSSIER_DIST,
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: ENTREES,
      formats: ["es"],
    },
    rollupOptions: {
      external: [/^node:/],
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
});

// Émettre des déclarations de types minimales et propres à côté de chaque entrée.
const DECLS = {
  "index.d.ts": `export * from "../../../src/presse/public.ts";\n`,
  "signal.d.ts": `export * from "../../../src/gpu/signal.ts";\n`,
  "scene.d.ts": `export * from "../../../src/gpu/scene.ts";\n`,
  "echelle-typo.d.ts": `export * from "../../../src/presse/echelle-typo.ts";\n`,
};
for (const [nom, contenu] of Object.entries(DECLS)) {
  fs.writeFileSync(path.join(DOSSIER_DIST, nom), contenu, "utf8");
}

// Contrôles d'isolation du paquet (Lot 22a) :
// 1. L'entrée ciblée `signal.js` ne doit contenir ni Studio ni préréglages Vitrine.
const signalJs = fs.readFileSync(path.join(DOSSIER_DIST, "signal.js"), "utf8");
assert.ok(signalJs.length < 15_000, `signal.js trop lourd (${signalJs.length} o)`);
assert.doesNotMatch(signalJs, /Maison Brume|sampler-presse|studio-effet|monterInspecteur/);

// 2. L'entrée globale `index.js` ne doit embarquer aucun éditeur Studio.
const indexJs = fs.readFileSync(path.join(DOSSIER_DIST, "index.js"), "utf8");
assert.doesNotMatch(indexJs, /monterPageEffet|monterInspecteur|sampler-presse/);

const tailles = Object.keys(ENTREES).map((k) => {
  const octets = fs.statSync(path.join(DOSSIER_DIST, `${k}.js`)).size;
  return `${k}.js (${(octets / 1024).toFixed(1)} ko)`;
});
console.log(`SDK @presse-webgpu/core construit dans packages/presse-sdk/dist/ : ${tailles.join(", ")}`);
