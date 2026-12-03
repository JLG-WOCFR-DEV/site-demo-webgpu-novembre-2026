#!/usr/bin/env node
/**
 * Exporte le cliché JSON canonique du registre TypeScript (manifestes, fiches de paramètres et schémas de coque)
 * pour le workspace Rust (`crates/presse-schema/fixtures/registre.json`).
 *
 *   node --experimental-strip-types tools/export-schema-rust.mjs             # régénère le cliché
 *   node --experimental-strip-types tools/export-schema-rust.mjs --verifier  # échoue si le fichier diffère
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EFFETS } from "../src/registre/effets.ts";
import {
  SCHEMA_CREATEUR,
  SCHEMA_DIAPO_CREATEUR,
  SCHEMA_STUDIO_EFFET,
  SCHEMA_VITRINE,
} from "../src/studio/coque-plan.ts";

const ici = path.dirname(fileURLToPath(import.meta.url));
const CIBLE = path.resolve(ici, "../crates/presse-schema/fixtures/registre.json");

function manifesteSerialisable(m) {
  const { charger: _c, armer: _a, parametres: _p, ...reste } = m;
  return reste;
}

const effets = [];
for (const m of EFFETS) {
  const fiche = m.parametres ? (await m.parametres()).default : undefined;
  effets.push(fiche ? { manifeste: manifesteSerialisable(m), fiche } : { manifeste: manifesteSerialisable(m) });
}

const cliche = {
  version: 1,
  effets,
  coques: {
    studioEffet: SCHEMA_STUDIO_EFFET,
    createur: SCHEMA_CREATEUR,
    vitrine: SCHEMA_VITRINE,
    diapoCreateur: SCHEMA_DIAPO_CREATEUR,
  },
};

const sortie = `${JSON.stringify(cliche, null, 2)}\n`;

if (process.argv.includes("--verifier")) {
  let actuel = "";
  try {
    actuel = (await readFile(CIBLE, "utf8")).replace(/\r\n/g, "\n");
  } catch {
    console.error(`Cliché absent : ${CIBLE}`);
    process.exit(1);
  }
  if (actuel !== sortie) {
    console.error("Cliché Rust obsolète : lancer `node --experimental-strip-types tools/export-schema-rust.mjs`.");
    process.exit(1);
  }
  console.log(`Cliché Rust à jour (${effets.length} effets, 4 coques).`);
} else {
  await mkdir(path.dirname(CIBLE), { recursive: true });
  await writeFile(CIBLE, sortie, "utf8");
  console.log(`Cliché écrit : ${path.relative(process.cwd(), CIBLE)} (${effets.length} effets, 4 coques).`);
}
