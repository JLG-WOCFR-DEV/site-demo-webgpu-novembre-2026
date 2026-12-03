#!/usr/bin/env node
/**
 * Valide tous les modules WGSL du moteur (`src/gpu/wgsl.ts`) et vérifie l'accord
 * des 17 tailles de tampons (`src/gpu/tampons.ts`) via `presse-cli` (`naga`, sans pilote GPU).
 *
 *   node --experimental-strip-types tools/verifier-wgsl-rust.mjs
 */
import { spawnSync } from "node:child_process";
import * as W from "../src/gpu/wgsl.ts";
import { TAILLES } from "../src/gpu/tampons.ts";

// Même assemblage que `src/gpu/engine.ts` : PEEL s'ajoute à PLANE, FRAME_STRUCT est déjà inclus dans les shaders.
const modules = [
  { nom: "blit", source: W.BLIT },
  { nom: "plane+peel", source: `${W.PLANE}\n${W.PEEL}` },
  { nom: "glyph", source: W.GLYPH },
  { nom: "boxes", source: W.BOXES },
  { nom: "bloom", source: W.BLOOM },
  { nom: "composite", source: W.COMPOSITE },
  { nom: "sim", source: W.SIM },
  { nom: "ink", source: W.INK },
  { nom: "layers", source: W.LAYERS },
  { nom: "sheet", source: W.SHEET },
  { nom: "trace", source: W.TRACE },
  { nom: "fire", source: W.FIRE },
  { nom: "proc", source: W.PROC },
  { nom: "fluid", source: W.FLUID },
];

const lot = JSON.stringify({ modules, tailles: TAILLES });
const res = spawnSync("cargo", ["run", "--quiet", "-p", "presse-cli", "--", "verifier-wgsl", "-"], {
  input: lot,
  encoding: "utf8",
  stdio: ["pipe", "inherit", "inherit"],
});

process.exit(res.status ?? 1);
