#!/usr/bin/env node
/**
 * Presse — construction du paquet autonome `@presse-webgpu/core` (Lot 22a).
 *
 *   npm run build:sdk
 *
 * Compile `src/presse/public.ts` ainsi que trois sous-entrées légères (`signal`, `scene`, `echelle-typo`)
 * en modules ESM purs dans `packages/presse-sdk/dist/`, y joint leurs déclarations TypeScript et toutes celles dont
 * elles dépendent (`dist/types/`, Lot 24), et vérifie qu'aucun code de l'éditeur Studio n'est embarqué.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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

// Les déclarations : `tsc` les émet pour les quatre entrées, on ne garde que les fichiers atteints depuis elles. Les
// imports « .ts » des sources deviennent « .js », la forme que résolvent `NodeNext` et `bundler` chez un consommateur.
const TYPES = path.join(DOSSIER_DIST, "types");
const tmpTypes = fs.mkdtempSync(path.join(os.tmpdir(), "presse-sdk-types-"));
try {
  const conf = path.join(tmpTypes, "tsconfig.json");
  fs.writeFileSync(
    conf,
    JSON.stringify({
      extends: path.join(RACINE, "tsconfig.json"),
      compilerOptions: {
        noEmit: false, declaration: true, emitDeclarationOnly: true, rootDir: path.join(RACINE, "src"), outDir: path.join(tmpTypes, "d"),
        typeRoots: [path.join(RACINE, "node_modules/@types")], types: ["node", path.join(RACINE, "node_modules/vite/client"), path.join(RACINE, "node_modules/@webgpu/types")],
      },
      include: [],
      files: Object.values(ENTREES),
    }),
  );
  const tsc = spawnSync(process.execPath, [path.join(RACINE, "node_modules/typescript/bin/tsc"), "-p", conf], { cwd: RACINE, encoding: "utf8" });
  if (tsc.status !== 0) throw new Error(`Déclarations du SDK : tsc a échoué\n${tsc.stdout}${tsc.stderr}`);

  const IMPORTS = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"']+)\2/g;
  const faits = new Set();
  const suivre = (rel) => {
    if (faits.has(rel)) return;
    faits.add(rel);
    const texte = fs.readFileSync(path.join(tmpTypes, "d", rel), "utf8");
    for (const [, , , vers] of texte.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").matchAll(IMPORTS)) {
      // Une déclaration publique qui cite un paquet l'imposerait au consommateur : le paquet n'en a aucun.
      if (!vers.startsWith(".")) throw new Error(`${rel} dépend de « ${vers} », absent des dépendances du SDK`);
      suivre(path.posix.join(path.posix.dirname(rel), vers).replace(/\.ts$/, ".d.ts"));
    }
    const dest = path.join(TYPES, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, texte.replace(IMPORTS, (_, avant, g, vers) => `${avant}${g}${vers.replace(/\.ts$/, ".js")}${g}`));
  };
  for (const [nom, source] of Object.entries(ENTREES)) {
    const rel = path.relative(path.join(RACINE, "src"), source).split(path.sep).join("/").replace(/\.ts$/, "");
    suivre(`${rel}.d.ts`);
    fs.writeFileSync(path.join(DOSSIER_DIST, `${nom}.d.ts`), `export * from "./types/${rel}.js";\n`);
  }
} finally {
  fs.rmSync(tmpTypes, { recursive: true, force: true });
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
