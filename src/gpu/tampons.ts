/**
 * Les tailles des tampons du moteur et les décalages qu'il écrit par position, une seule table. Chaque taille est
 * celle d'une structure WGSL de `wgsl.ts` (ou de la fonction de fluide d'`engine.ts`) ; `disposition.test.ts` lit le
 * WGSL et vérifie l'accord. Une structure qui change sans cette table fait échouer le test.
 *
 * Module sans DOM ni GPU.
 */
import { MAX_RIPPLES } from "./cui.ts";
import { MAX_CHAPTERS, MAX_STAGES, MAX_TEARS, TRACE_LAYERS } from "./wgsl.ts";

/** Taille (octets) de chaque structure WGSL que le moteur remplit, par nom de structure. */
export const TAILLES = {
  Frame: 80,
  Plane: 96,
  Sheet: 144,
  Box: 32,
  Glyph: 64,
  Elem: 64,
  Body: 32,
  SimU: 48,
  Drop: 32,
  InkU: 64,
  FluidU: 64,
  LayersU: 144,
  TraceU: 16 + TRACE_LAYERS * 48,
  Fire: 48,
  Proc: 32,
  BloomU: 32,
  Post: 16 * (7 + MAX_STAGES + MAX_STAGES / 4 + 1 + MAX_CHAPTERS + 1 + 1 + 16 + 1 + 1 + 3 + MAX_TEARS + 2 + 2 + MAX_RIPPLES + MAX_STAGES / 4 + MAX_STAGES * 6),
} as const;

/** Nombre de flottants d'une structure (longueur de son Float32Array). */
export const flottants = (s: keyof typeof TAILLES) => TAILLES[s] / 4;

/** Pas des tampons à décalage dynamique (plans, feuilles, feu, sources) : l'alignement minimal des uniformes. */
export const PLANE_STRIDE = 256;

/**
 * L'heure dans les uniformes, masquée dans l'empreinte de l'image (cadence.ts) : `Frame.viewport.w` et
 * `Post.res.w`, en flottants depuis le début de la structure.
 */
export const HEURE = { Frame: 3, Post: 3 } as const;

/* Décalages des champs de `Post` que le moteur écrit par position, en flottants. */
export const PRINT_AT = 4 * (7 + MAX_STAGES + MAX_STAGES / 4);
export const A11Y_AT = PRINT_AT + 4 + MAX_CHAPTERS * 4;
export const CASSE_AT = A11Y_AT + 4;
export const MATTER_AT = CASSE_AT + 4 + 16 * 4;
export const SCREEN_AT = MATTER_AT + 4;
export const CREASE_AT = SCREEN_AT + 4;
export const LENSM_AT = CREASE_AT + 4;
export const TEAR_AT = LENSM_AT + 4;
export const GRID_AT = TEAR_AT + 4 + MAX_TEARS * 4;
export const CUI_AT = GRID_AT + 8;
/** Filtres de Paper Shaders : leur numéro par plaque, puis 24 flottants de réglages par plaque (src/gpu/paper.ts). */
export const PFK_AT = CUI_AT + 8 + MAX_RIPPLES * 4;
export const PFX_AT = PFK_AT + MAX_STAGES;
