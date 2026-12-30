import { appareilMoteur } from "../components/device.ts";
import { ressourcesMoteur } from "./ressources-moteur.ts";
import { motionScale } from "../motion-scale.ts";
import { menuGL } from "../menu.ts";
import { cuiRipples, motion, pointer, pushRipple, settings, TRANSITION_NONE } from "../state.ts";
import { MAX_RIPPLES } from "./cui.ts";
import { TIMED } from "./chain.ts";
import { creerPlansVideo, suivreVideo } from "./video.ts";
import type { creerVerreHdr } from "./verre-hdr.ts";
import { coverUV, ImageLayer } from "./images.ts";
import { Recorder, Snapshot, clockNow, type RecordOptions } from "./recorder.ts";
import { beginFrame, frameInterval, timeScale } from "./clock.ts";
import { PAUSE_EVENT, type PauseDetail } from "./hold.ts";
import { AtlasTitres, CLE_CASSE, lettresTitres, type LettresVoulues } from "./atlas-titres.ts";
import { ATLAS_SIZE, ELEM_STRIDE, GLYPH_STRIDE, MORPH_MS, TextLayer, type BakedAtlas } from "./text.ts";
import { chapterPaper, PAPER_FLOATS, paperPack } from "./paper.ts";
import { seuilHalo } from "./seuil-halo.ts";
import { CUI, groupeDuType, IMPRESSION, KINDS_AT, LOURDS, masqueComposition, meilleureComposition, PAPER as GROUPE_PAPER, PETITS, RARES, STAGES_AT, TRAME } from "./composite-plein.ts";
import { BLOOM, BOXES, composite, FLUID, GLYPH, INK, LAYERS, MAX_CHAPTERS, MAX_STAGES, PEEL, PEEL_X, PEEL_Y, FIRE, PLANE, PROC, SHEET, SIM, TRACE, TRACE_LAYERS, TRACE_SIZE, SCREEN_LAYER, MAX_TEARS } from "./wgsl.ts";
import { budgetDecoratif, budgetMoteur, renderDpr } from "./governor.ts";
import { cadence, CONTROLE_MS, Empreinte, garderScene, imageLegere, jusquALaTranche, type SceneRendue } from "./cadence.ts";
import { EVENTS_REVEIL } from "./sommeil.ts";
import { SlideTransitionPass, type VagueOptions } from "./slide-transition.ts";
import { A11Y_AT, CASSE_AT, CREASE_AT, CUI_AT, GRID_AT, HEURE, LENSM_AT, MATTER_AT, PFK_AT, PFX_AT, PLANE_STRIDE, PRINT_AT, SCREEN_AT, TAILLES, TEAR_AT } from "./tampons.ts";

export type Timings = { ms: number[]; total: number; gpu: boolean; cpu: number; fps: number };

export type EngineHooks = {
  onTimings?: (t: Timings) => void;
  onLayout?: (info: { glyphs: number; atlas: number; msdf: number; textures: number; drops: number }) => void;
  onLost?: (reason: string) => void;
  /** Contraste WCAG mesuré sur l'image finale (leçon 10.2). */
  onContrast?: (ratio: number) => void;
};

/**
 * Couleur du papier : lue sur le jeton CSS --paper s'il existe, pour que le
 * DOM et le GPU partagent une seule source de vérité (sinon, le papier de PLI).
 * Les valeurs sont en sRGB, comme le reste de la chaîne.
 */
const PAPER: [number, number, number] = [0.937, 0.933, 0.91];
function readPaper() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  const m = v.match(/^#([0-9a-f]{6})$/i);
  if (!m) return;
  const n = Number.parseInt(m[1]!, 16);
  PAPER[0] = ((n >> 16) & 255) / 255;
  PAPER[1] = ((n >> 8) & 255) / 255;
  PAPER[2] = (n & 255) / 255;
}
const SCENE_FORMAT: GPUTextureFormat = "rgba16float";
const MAX_PLANES = 16;
const MAX_SHEETS = 24;
const BLOOM_LEVELS = 5;
const MAX_BOXES = 512;
const STAGE_KIND: Record<string, number> = {
  hero: 1,
  trame: 2,
  filtre: 3,
  // Leçon 06.1 : matières sur le HTML vivant. Couche de traces = type − 4.
  flammes: 4,
  nuages: 5,
  toile: 6,
  gouttes: 7,
  enveloppe: 8,
  givre: 9,
  // Matières déclarées dans le HTML (data-gl-material) : n'importe quel élément.
  lentille: 10,
  poussiere: 11,
  // Filtres d'image de Paper Shaders (data-gl-filter) : n'importe quel élément.
  "paper-filtre": 12,
};
/** Ce qui s'imprime en entrant dans l'écran. */
const CHAPITRES = ".chapter, .colophon, [data-gl-print]";
/** Nom de la plaque : data-gl-stage (démonstrations), sinon data-gl-material. */
const stageName = (s: HTMLElement) => s.dataset.glStage ?? s.dataset.glMaterial ?? (s.dataset.glFilter !== undefined ? "paper-filtre" : "");
/**
 * Mémoire du pointeur par matière : gain et oubli de la présence (b), gain et
 * oubli du vent ou de la peinture (rg), en 1/s. Les flammes et l'enveloppe
 * n'en ont pas besoin.
 */
const TRACE_RATES: [number, number, number, number][] = [
  [0, 1, 0, 1],
  [7, 0.55, 1.2, 0.8], // brume : s'écarte vite, revient en deux secondes
  [9, 0.12, 0.9, 0.03], // toile : la peinture reste, sèche lentement
  [10, 0.1, 0, 1], // gouttes : la buée revient lentement
  [0, 1, 0, 1],
  [2.2, 0.25, 0, 1], // givre : fond en restant dessus, regèle en quatre secondes
];
/** Marge autour de l'élément enveloppé de flammes (px css). */
export const WRAP_PAD = 112;

const premul: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
};
const additive: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one", operation: "add" },
  alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
};

/**
 * Opacité posée en style sur l'élément et ses parents (moteur de temps, data-anim) : le GPU fond avec le DOM. Lue dans
 * l'attribut style, sans recalcul de style ; l'opacité d'une feuille CSS n'est pas suivie.
 */
function inlineOpacity(el: HTMLElement) {
  let a = 1;
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
    const o = n.style.opacity;
    if (o) a *= Number(o);
  }
  return a;
}

// Un démarrage arrêté peut finir après celui qui le remplace sur le même canvas.
const occupants = new WeakMap<HTMLCanvasElement, GPUDevice>();

export async function createEngine(canvas: HTMLCanvasElement, hooks: EngineHooks = {}) {
  readPaper();
  const bail = await appareilMoteur(raison => hooks.onLost?.(raison));
  const ressources = ressourcesMoteur(bail.device);
  const nettoyages: (() => void)[] = [];
  const liberer = () => {
    for (const fn of nettoyages.splice(0).reverse()) fn();
    ressources.liberer();
    bail.liberer();
  };
  try {
    const moteur = await monter(canvas, hooks, ressources.device, bail.device, nettoyages);
    const detruire = moteur.destroy;
    moteur.destroy = () => {
      try { detruire(); } finally { liberer(); }
    };
    return moteur;
  } catch (e) {
    liberer();
    throw e;
  }
}

async function monter(canvas: HTMLCanvasElement, hooks: EngineHooks, device: GPUDevice, natif: GPUDevice, nettoyages: (() => void)[]) {
  let destroyed = false;
  const canTime = natif.features.has("timestamp-query");
  const context = canvas.getContext("webgpu");
  if (!context) throw new Error("Contexte webgpu indisponible");
  const format = navigator.gpu.getPreferredCanvasFormat();
  // COPY_SRC : la leçon 10.2 relit l'image finale pour en mesurer le contraste.
  context.configure({ device: natif, format, alphaMode: "opaque", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });

  occupants.set(canvas, device);
  nettoyages.push(() => {
    destroyed = true;
    if (occupants.get(canvas) === device) {
      occupants.delete(canvas);
      context.unconfigure();
    }
  });
  device.pushErrorScope("validation");
  let porteeOuverte = true;
  nettoyages.push(() => { if (porteeOuverte) void device.popErrorScope(); });

  /* ───── Layouts ───── */
  const frameLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } }],
  });
  const planeLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        // rect, uv, params, flags, peel, fx (D4) : six vec4f.
        buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: TAILLES.Plane },
      },
    ],
  });
  const texLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const glyphLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const simLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
    ],
  });
  const inkSimLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
    ],
  });
  const inkDrawLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
    ],
  });
  const layersLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const boxLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } }],
  });
  const bloomLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });
  const postLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
    ],
  });

  /* ───── Pipelines ───── */
  const stages = () => [...document.querySelectorAll<HTMLElement>("[data-gl-stage], [data-gl-material], [data-gl-filter]")].filter((s) => stageName(s) !== "dechirure");
  /** Le groupe d'effets de composition qu'une plaque demande (le filtre du chapitre 06 peut être un filtre de Paper). */
  const groupeStage = (s: HTMLElement) => {
    const k = STAGE_KIND[stageName(s)] ?? 0;
    const g = k === 3 && chapterPaper(settings.filter, 100) ? GROUPE_PAPER : groupeDuType(k);
    return g === TRAME && !settings.chain.trame ? 0 : g;
  };
  const impressionActive = () => settings.chain.print && !motion.reduced && settings.transition.style !== TRANSITION_NONE;
  /** Les groupes que la première image montrera, d'après les réglages et le premier écran. */
  const masqueDePage = () => {
    let m = settings.cui.effect > 0 ? CUI : 0;
    for (const s of stages()) {
      const r = s.getBoundingClientRect();
      if (r.width > 0 && r.bottom > 0 && r.top < innerHeight) m |= groupeStage(s);
    }
    if (impressionActive() && document.querySelector(CHAPITRES)) m |= IMPRESSION;
    const D = settings.debug;
    if ((settings.crease.on && !motion.reduced) || settings.a11y.vision > 0 || D.col || D.row || D.ctr || document.querySelector('[data-gl-material="dechirure"]')) m |= RARES;
    return m;
  };
  const planeMod = device.createShaderModule({ label: "plane", code: `${PLANE}\n${PEEL}` });
  const glyphMod = device.createShaderModule({ label: "glyph", code: GLYPH });
  const boxMod = device.createShaderModule({ label: "boxes", code: BOXES });
  const bloomMod = device.createShaderModule({ label: "bloom", code: BLOOM });
  // Composition (lot 7b) : un module et une pipeline par masque de groupes d'effets (voir composite-plein.ts). La légère
  // n'a que ceux de la première image ; les autres suivent.
  const masqueLeger = masqueDePage() & PETITS;
  const moduleComposition = (masque: number) => device.createShaderModule({ label: "composite", code: composite(masque) });
  const postMod = moduleComposition(masqueLeger);
  const simMod = device.createShaderModule({ label: "sim", code: SIM });
  const layersMod = device.createShaderModule({ label: "layers", code: LAYERS });
  const sheetMod = device.createShaderModule({ label: "sheet", code: SHEET });
  const traceMod = device.createShaderModule({ label: "trace", code: TRACE });
  const fireMod = device.createShaderModule({ label: "fire", code: FIRE });
  const procMod = device.createShaderModule({ label: "proc", code: PROC });
  const inkMod = device.createShaderModule({ label: "ink", code: INK });
  // Ensemble : chaque module se traduit de son côté, aucun n'attend le précédent (lot 7b).
  const modulesValides = Promise.all(
    [planeMod, glyphMod, boxMod, bloomMod, postMod, simMod, inkMod, layersMod, sheetMod, traceMod, fireMod, procMod].map(async (m) => {
      const info = await m.getCompilationInfo();
      const errors = info.messages.filter((x) => x.type === "error");
      if (errors.length) throw new Error(`WGSL ${m.label}: ${errors.map((e) => `${e.lineNum}:${e.message}`).join(" | ")}`);
    }),
  );

  const planePipeLayout = device.createPipelineLayout({ bindGroupLayouts: [frameLayout, planeLayout, texLayout] });
  const strip: GPUPrimitiveState = { topology: "triangle-strip" };
  const shadowPipe$ = device.createRenderPipelineAsync({
    label: "shadow",
    layout: planePipeLayout,
    vertex: { module: planeMod, entryPoint: "vs_shadow" },
    fragment: { module: planeMod, entryPoint: "fs_shadow", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });
  const planePipe$ = device.createRenderPipelineAsync({
    label: "plane",
    layout: planePipeLayout,
    vertex: { module: planeMod, entryPoint: "vs_plane" },
    fragment: { module: planeMod, entryPoint: "fs_plane", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });
  const peelPipe = (entry: string) =>
    device.createRenderPipelineAsync({
      label: entry,
      layout: planePipeLayout,
      vertex: { module: planeMod, entryPoint: entry === "fs_peel_flat" ? "vs_peel_flat" : "vs_peel" },
      fragment: { module: planeMod, entryPoint: entry, targets: [{ format: SCENE_FORMAT, blend: premul }] },
      primitive: { topology: "triangle-list" },
    });
  const peelFlatPipe$ = peelPipe("fs_peel_flat");
  const peelCurlPipe$ = peelPipe("fs_peel_curl");
  const glyphPipe$ = device.createRenderPipelineAsync({
    label: "glyphs",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, glyphLayout] }),
    vertex: { module: glyphMod, entryPoint: "vs" },
    fragment: { module: glyphMod, entryPoint: "fs", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });
  const boxPipe$ = device.createRenderPipelineAsync({
    label: "boxes",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, boxLayout] }),
    vertex: { module: boxMod, entryPoint: "vs" },
    fragment: { module: boxMod, entryPoint: "fs", targets: [{ format, blend: premul }] },
    primitive: strip,
  });
  const bloomPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [bloomLayout] });
  const bloomPipe = (entry: string, blend?: GPUBlendState) =>
    device.createRenderPipelineAsync({
      label: entry,
      layout: bloomPipeLayout,
      vertex: { module: bloomMod, entryPoint: "vs" },
      fragment: { module: bloomMod, entryPoint: entry, targets: [{ format: SCENE_FORMAT, blend }] },
      primitive: { topology: "triangle-list" },
    });
  const prePipe$ = bloomPipe("fs_prefilter");
  const downPipe$ = bloomPipe("fs_down");
  const upPipe$ = bloomPipe("fs_up", additive);
  const postPipeLayout = device.createPipelineLayout({ bindGroupLayouts: [postLayout] });
  const postPipeline = (label: string, module: GPUShaderModule) =>
    device.createRenderPipelineAsync({
      label,
      layout: postPipeLayout,
      vertex: { module, entryPoint: "vs" },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
  const postPipe$ = postPipeline("composite-leger", postMod);

  const simPipe$ = device.createComputePipelineAsync({
    label: "sim",
    layout: device.createPipelineLayout({ bindGroupLayouts: [simLayout] }),
    compute: { module: simMod, entryPoint: "main" },
  });
  const inkSimPipe$ = device.createComputePipelineAsync({
    label: "ink-sim",
    layout: device.createPipelineLayout({ bindGroupLayouts: [inkSimLayout] }),
    compute: { module: inkMod, entryPoint: "sim" },
  });
  const inkDrawPipe$ = device.createRenderPipelineAsync({
    label: "ink-draw",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, inkDrawLayout] }),
    vertex: { module: inkMod, entryPoint: "vs" },
    fragment: { module: inkMod, entryPoint: "fs", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });

  const layersPipe$ = device.createRenderPipelineAsync({
    label: "layers",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, layersLayout] }),
    vertex: { module: layersMod, entryPoint: "vs" },
    fragment: { module: layersMod, entryPoint: "fs", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });

  // Sommaire : une feuille par appel, matrice et photo dans un uniforme à décalage dynamique.
  const sheetLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: TAILLES.Sheet },
      },
    ],
  });
  // Matières : traces du pointeur, une couche par matière.
  const traceLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: "unfilterable-float", viewDimension: "2d-array" } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: "write-only", format: "rgba16float", viewDimension: "2d-array" } },
    ],
  });
  const tracePipe$ = device.createComputePipelineAsync({
    label: "trace",
    layout: device.createPipelineLayout({ bindGroupLayouts: [traceLayout] }),
    compute: { module: traceMod, entryPoint: "trace" },
  });
  const traceTex = (label: string, usage: number) =>
    device.createTexture({ label, size: [TRACE_SIZE, TRACE_SIZE, TRACE_LAYERS], format: "rgba16float", usage });
  const traceA = traceTex("trace-a", GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST);
  const traceB = traceTex("trace-b", GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC);
  const traceBuf = device.createBuffer({ size: TAILLES.TraceU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const traceData = new Float32Array(TAILLES.TraceU / 4);
  const traceBind = device.createBindGroup({
    layout: traceLayout,
    entries: [
      { binding: 0, resource: { buffer: traceBuf } },
      { binding: 1, resource: traceA.createView({ dimension: "2d-array" }) },
      { binding: 2, resource: traceB.createView({ dimension: "2d-array" }) },
    ],
  });

  // Matières : le feu, dessiné dans la scène en HDR avant le bloom.
  const fireLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: TAILLES.Fire } }],
  });
  const firePipe$ = device.createRenderPipelineAsync({
    label: "fire",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, fireLayout] }),
    vertex: { module: fireMod, entryPoint: "vs_fire" },
    fragment: { module: fireMod, entryPoint: "fs_fire", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });
  // Chapitre 06 : sources animées, à la place de la photo.
  const procLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true } }],
  });
  const procPipe$ = device.createRenderPipelineAsync({
    label: "proc",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, procLayout] }),
    vertex: { module: procMod, entryPoint: "vs_proc" },
    fragment: { module: procMod, entryPoint: "fs_proc", targets: [{ format: SCENE_FORMAT }] },
    primitive: strip,
  });
  // Une source par photo concernée : toutes les plaques, pas seulement la première.
  const MAX_PROCS = 8;
  const procBuf = device.createBuffer({ size: PLANE_STRIDE * MAX_PROCS, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const procBind = device.createBindGroup({ layout: procLayout, entries: [{ binding: 0, resource: { buffer: procBuf, size: TAILLES.Proc } }] });
  const procData = new Float32Array((PLANE_STRIDE * MAX_PROCS) / 4);
  const MAX_FIRES = 8;
  const traceLayers = new Map<HTMLElement, number>();
  const traceKind = new Map<HTMLElement, string | undefined>();
  const fireBuf = device.createBuffer({ size: PLANE_STRIDE * MAX_FIRES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const fireBind = device.createBindGroup({ layout: fireLayout, entries: [{ binding: 0, resource: { buffer: fireBuf, size: TAILLES.Fire } }] });
  const fireData = new Float32Array((PLANE_STRIDE * MAX_FIRES) / 4);

  const sheetPipe$ = device.createRenderPipelineAsync({
    label: "sheet",
    layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout, sheetLayout, texLayout] }),
    vertex: { module: sheetMod, entryPoint: "vs_sheet" },
    fragment: { module: sheetMod, entryPoint: "fs_sheet", targets: [{ format: SCENE_FORMAT, blend: premul }] },
    primitive: strip,
  });

  const linear = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
    maxAnisotropy: 8,
  });
  // Diaporama : l'image d'une diapo qui s'en va, redessinée par-dessus la suivante (src/gpu/slide-transition.ts).
  const slideTr = new SlideTransitionPass(device, format, linear);
  // Pendant que le pilote compile (lot 7b) : les photos, les pipelines du fluide et les atlas précalculés partent tout
  // de suite, au lieu d'attendre la fin du lot. Un échec est relu plus bas, au même endroit qu'avant.
  const images = new ImageLayer(device, texLayout, linear);
  nettoyages.push(() => images.destroy());
  images.collect();
  const fluid$ = createFluid(device, linear);
  fluid$.catch(() => undefined);
  const nobake = new URLSearchParams(location.search).has("presse-nobake");
  const lire = <T>(chemin: string, corps: (r: Response) => Promise<T>) =>
    fetch(new URL(chemin, document.baseURI)).then((r) => (r.ok ? corps(r) : null));
  const atlasTexte$ = nobake
    ? null
    : Promise.all([lire("./sdf/text.json", (r) => r.json() as Promise<BakedAtlas>), lire("./sdf/text.webp", (r) => r.blob())]);
  atlasTexte$?.catch(() => undefined);
  // Seulement les graisses et les lettres des titres de cette page (atlas-titres.ts).
  const titres = new AtlasTitres(lire);
  const casseVoulue = () => settings.cui.effect === 6 || (settings.filter.kind >= 5 && !!document.querySelector('[data-gl-stage="filtre"]'));
  const planches$ = titres.demander(lettresTitres(), casseVoulue());
  planches$.catch(() => undefined);

  // Compilés ensemble, hors du fil principal : la page reste vive pendant que le pilote travaille (D2).
  porteeOuverte = false;
  const porteeValide = device.popErrorScope().then(erreur => {
    if (erreur) throw new Error(`Validation : ${erreur.message}`);
  });
  const text = new TextLayer(device);
  if (text.bakeLog) (window as unknown as { __presseBake: () => unknown }).__presseBake = () => text.bakeLog;
  const casseData = new Float32Array(4 + 16 * 4);
  // Atlas MTSDF des titres. S'il manque, les titres restent en SDF simple.
  let msdfTex = device.createTexture({ size: [1, 1], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING });
  const poserPlanches = async (neuves: Awaited<typeof planches$>) => {
    const images = await Promise.all(neuves.map(async (n) => ({ ...n, bmp: await createImageBitmap(n.blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" }) })));
    const meta = titres.meta;
    if (!meta || !images.length) return false;
    if (titres.vide) {
      msdfTex.destroy();
      msdfTex = device.createTexture({
        label: "atlas-mtsdf",
        size: [meta.width, meta.height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }
    for (const { bmp, planche, cle } of images) {
      device.queue.copyExternalImageToTexture({ source: bmp }, { texture: msdfTex, origin: [planche.x, planche.y], premultipliedAlpha: false }, [bmp.width, bmp.height]);
      bmp.close();
      titres.poser({ cle, planche });
    }
    const chars = titres.glyphes(CLE_CASSE) ?? {};
    const ramp = (meta.ramp ?? []).slice(0, 16);
    if (ramp.every((c) => chars[c])) {
      // Casse de plomb : la rampe de caractères, du plus clair au plus noir, quand toutes ses planches sont là.
      casseData[0] = ramp.length;
      casseData.set([meta.width, meta.height, meta.size], 1);
      ramp.forEach((c, i) => {
        const [x, y, w, h] = chars[c]!;
        casseData.set([x, y, w, h], 4 + i * 4);
      });
    }
    return true;
  };
  text.titres = titres;
  // Les atlas, puis la mesure du texte par tranches : pendant que le pilote compile, la page n'attend rien d'autre.
  const texte$ = (async () => {
    // Atlas SDF du texte courant, précalculé à la construction (tools/bake.mjs) :
    // les glyphes qu'il contient ne sont plus dessinés au démarrage.
    try {
      if (!atlasTexte$) throw new Error("atlas précalculé désactivé");
      const [meta, blob] = await atlasTexte$;
      if (meta && blob) {
        const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(bmp, 0, 0);
        const rgba = g.getImageData(0, 0, bmp.width, bmp.height).data;
        const r8 = new Uint8Array(bmp.width * bmp.height);
        for (let i = 0; i < r8.length; i++) r8[i] = rgba[i * 4]!;
        bmp.close();
        text.useBaked(meta, r8);
      }
    } catch {
      // Pas d'atlas précalculé : tout est dessiné à l'exécution, comme avant.
    }
    try {
      await poserPlanches(await planches$);
    } catch (err) {
      console.warn("[pli] atlas MTSDF indisponible", err);
    }
    await text.preparer(renderDpr(false), () => !destroyed);
  })();
  texte$.catch(() => undefined);

  const [shadowPipe, planePipe, peelFlatPipe, peelCurlPipe, glyphPipe, boxPipe, prePipe, downPipe, upPipe, postPipe, simPipe, inkSimPipe, inkDrawPipe, layersPipe, tracePipe, firePipe, procPipe, sheetPipe] = await Promise.all([shadowPipe$, planePipe$, peelFlatPipe$, peelCurlPipe$, glyphPipe$, boxPipe$, prePipe$, downPipe$, upPipe$, postPipe$, simPipe$, inkSimPipe$, inkDrawPipe$, layersPipe$, tracePipe$, firePipe$, procPipe$, sheetPipe$, modulesValides, porteeValide]);
  // Les pipelines de composition prêtes, par masque, et celles en cours. Le masque demandé ne fait que croître
  // (`compositionVoulue`) : une page qui a montré un filtre puis une matière compile {filtre} puis {filtre, matière}.
  // Un gros groupe emporte tous les petits, pour ne pas le recompiler à cause d'eux : jamais plus de cinq fois. Une compilation longue en cours retient le processus GPU, jusqu'à la page suivante
  // si l'on part (lot 7b, mesuré) : aucun gros groupe ne se compile sans plaque proche ni effet choisi.
  const postPipes = new Map<number, GPURenderPipeline>([[masqueLeger, postPipe]]);
  const postEnCours = new Map<number, Promise<GPURenderPipeline | null>>();
  let compositionVoulue = masqueLeger;
  const ANTICIPER_MS = 2000;
  let premiereImage = Number.POSITIVE_INFINITY;
  let compositionManque = false;
  let surComposition = () => {};
  const demanderComposition = (masque: number) => {
    compositionVoulue |= masque & LOURDS ? masque | PETITS : masque;
    return preparerComposition(compositionVoulue);
  };
  const preparerComposition = (m: number): Promise<GPURenderPipeline | null> => {
    if (postPipes.has(m)) return Promise.resolve(postPipes.get(m) ?? null);
    let p = postEnCours.get(m);
    if (!p) {
      p = postPipeline(`composite-${m}`, moduleComposition(m)).then(
        (pipe) => {
          postPipes.set(m, pipe);
          postEnCours.delete(m);
          if (compositionManque) surComposition();
          return pipe;
        },
        (err) => {
          console.warn("[pli] composition indisponible", m, err);
          // Un gros groupe refusé ne prive pas la page des petits.
          if (m & LOURDS) void preparerComposition(masqueLeger | PETITS);
          return null;
        },
      );
      postEnCours.set(m, p);
    }
    return p;
  };
  /** La pipeline de composition de cette image, d'après ses uniformes déjà écrits. */
  const pipeComposition = (post: Float32Array) => {
    const m = masqueComposition(post);
    if ((m & masqueLeger) === m) {
      compositionManque = false;
      return postPipe;
    }
    void demanderComposition(m);
    const choix = meilleureComposition(postPipes.keys(), m);
    // Un groupe manque à cette image (la pipeline qui l'a se compile) : le moteur sera réveillé à son arrivée.
    compositionManque = (choix & m) !== m;
    return postPipes.get(choix)!;
  };

  /* ───── Ressources ───── */
  const frameBuf = device.createBuffer({ size: TAILLES.Frame, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const frameBind = device.createBindGroup({ layout: frameLayout, entries: [{ binding: 0, resource: { buffer: frameBuf } }] });
  const planeBuf = device.createBuffer({
    size: PLANE_STRIDE * MAX_PLANES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const planeBind = device.createBindGroup({
    layout: planeLayout,
    entries: [{ binding: 0, resource: { buffer: planeBuf, size: TAILLES.Plane } }],
  });
  const sheetBuf = device.createBuffer({ size: PLANE_STRIDE * MAX_SHEETS, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sheetBind = device.createBindGroup({ layout: sheetLayout, entries: [{ binding: 0, resource: { buffer: sheetBuf, size: TAILLES.Sheet } }] });
  const sheetData = new Float32Array((PLANE_STRIDE * MAX_SHEETS) / 4);
  const boxBuf = device.createBuffer({ size: TAILLES.Box * MAX_BOXES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const boxBind = device.createBindGroup({ layout: boxLayout, entries: [{ binding: 0, resource: { buffer: boxBuf } }] });
  const postBuf = device.createBuffer({
    size: TAILLES.Post,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  await texte$;
  const atlasBind = images.bindFor(text.texture);

  /* Calcul : lettres de l'ouverture */
  const simBuf = device.createBuffer({ size: TAILLES.SimU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let bodyBuf = device.createBuffer({ size: TAILLES.Body, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  let simBind: GPUBindGroup | null = null;
  let hero = { index: -1, first: 0, count: 0 };
  let introPending = !motion.reduced;
  let introStart = -1;
  // Lettres de l'ouverture au repos : des ressorts amortis, sans mouvement propre (le plus lent s'éteint en
  // exp(−1,8 t)). HERO_REPOS_MS après la dernière perturbation (l'arrivée, le pointeur qui bouge, le défilement),
  // l'écart restant est sous le millième de pixel : la simulation s'arrête, les lettres restent posées, et le moteur
  // peut trouver le calme (cadence.ts). Elle reprend au premier geste.
  const HERO_REPOS_MS = 8000;
  // L'arrivée : la dernière lettre part 1,13 s au plus après le départ (délais posés à l'initialisation).
  const HERO_ARRIVEE_MS = 1300;
  let heroPerturbe = Number.NEGATIVE_INFINITY;

  /* Calcul : encre (plafonné sur petite configuration, puis modulé par budgetDecoratif()) */
  const petiteConfig =
    typeof navigator !== "undefined" &&
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 4;
  const inkCount = innerWidth < 900 ? 16384 : petiteConfig ? 32768 : 65536;
  const inkBuf = device.createBuffer({ size: TAILLES.InkU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const dropBuf = device.createBuffer({ size: inkCount * TAILLES.Drop, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  {
    const init = new Float32Array(inkCount * (TAILLES.Drop / 4));
    for (let i = 0; i < inkCount; i++) {
      // Vies négatives et étalées : les gouttes naissent au fil des secondes.
      init.set([Math.random(), Math.random() * 0.66, 0, 0, -Math.random() * 1.5, i % 3, Math.random(), 0], i * (TAILLES.Drop / 4));
    }
    device.queue.writeBuffer(dropBuf, 0, init);
  }
  const inkSimBind = device.createBindGroup({
    layout: inkSimLayout,
    entries: [
      { binding: 0, resource: { buffer: inkBuf } },
      { binding: 1, resource: { buffer: dropBuf } },
    ],
  });
  const inkDrawBind = device.createBindGroup({
    layout: inkDrawLayout,
    entries: [
      { binding: 0, resource: { buffer: inkBuf } },
      { binding: 1, resource: { buffer: dropBuf } },
    ],
  });
  const inkData = new Float32Array(TAILLES.InkU / 4);
  const simData = new Float32Array(TAILLES.SimU / 4);
  let inkTime = 0;
  /* Chapitre 08.2 : encre fraîche, fluides stables */
  const fluid = await fluid$;
  /* Chapitre 04.2 : calques */
  const layersBuf = device.createBuffer({ size: TAILLES.LayersU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layersData = new Float32Array(TAILLES.LayersU / 4);
  let layersBind: GPUBindGroup | null = null;
  let layersPhotos: readonly GPUTexture[] = [];
  let contrastBuf: GPUBuffer | null = null;
  let contrastBusy = false;
  let lastContrast = 0;
  let inkPrerolled = false;
  // L'encre au repos : des gouttes qui naissent, s'étalent et meurent sans fin — rien ne s'y pose de lui-même. Après
  // INK_ETALE_S à l'écran sans geste sur la plaque, elle est étalée : elle ralentit (vitesse en exponentielle, ~1 s)
  // et se fige, l'image reste, le moteur peut trouver le calme (cadence.ts). Le pointeur qui la remue la relance
  // aussitôt. (En mouvement réduit : un seul étalement, hors champ, plus bas.)
  const INK_ETALE_S = 8;
  let inkCalme = 0;
  let inkVitesse = 1;

  let glyphBuf: GPUBuffer | null = null;
  let elemBuf: GPUBuffer | null = null;
  let glyphBind: GPUBindGroup | null = null;

  const relayout = (dpr: number) => {
    text.layout(dpr);
    const gsize = Math.max(GLYPH_STRIDE, text.glyphCount * GLYPH_STRIDE);
    if (!glyphBuf || glyphBuf.size < gsize) {
      glyphBuf?.destroy();
      glyphBuf = device.createBuffer({ size: gsize * 1.25, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      glyphBind = null;
    }
    device.queue.writeBuffer(glyphBuf, 0, text.glyphData);
    const esize = Math.max(ELEM_STRIDE, text.elems.length * ELEM_STRIDE);
    if (!elemBuf || elemBuf.size < esize) {
      elemBuf?.destroy();
      elemBuf = device.createBuffer({ size: esize * 2, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      glyphBind = null;
    }
    // Corps simulés : un par lettre de l'ouverture.
    const hi = text.elems.findIndex((e) => e.fx === 1);
    const he = hi >= 0 ? text.elems[hi]! : null;
    const count = he?.count ?? 0;
    if (count !== hero.count || hi !== hero.index) {
      const need = Math.max(TAILLES.Body, count * TAILLES.Body);
      if (bodyBuf.size < need) {
        bodyBuf.destroy();
        bodyBuf = device.createBuffer({ size: need, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        glyphBind = null;
      }
      const corps = TAILLES.Body / 4;
      const init = new Float32Array(Math.max(corps, count * corps));
      if (introPending && count) {
        // Arrivée : les caractères tombent de haut, en ordre de lecture, et
        // rebondissent dans la forme.
        for (let i = 0; i < count; i++) {
          const k = i / count;
          init.set(
            [(Math.random() - 0.5) * 260, -innerHeight * (0.55 + Math.random() * 0.5), 0, 0, (Math.random() - 0.5) * 2.4, 0, 0.15 + k * 0.9 + Math.random() * 0.08, 0],
            i * corps,
          );
        }
        introPending = false;
        introStart = -2; // démarre à la première frame visible
      }
      device.queue.writeBuffer(bodyBuf, 0, init);
    }
    hero = { index: hi, first: he?.first ?? 0, count };
    simBind = device.createBindGroup({
      layout: simLayout,
      entries: [
        { binding: 0, resource: { buffer: simBuf } },
        { binding: 1, resource: { buffer: glyphBuf! } },
        { binding: 2, resource: { buffer: bodyBuf } },
      ],
    });
    if (!glyphBind) {
      glyphBind = device.createBindGroup({
        layout: glyphLayout,
        entries: [
          { binding: 0, resource: { buffer: glyphBuf } },
          { binding: 1, resource: { buffer: elemBuf } },
          { binding: 2, resource: linear },
          { binding: 3, resource: text.texture.createView() },
          { binding: 4, resource: { buffer: bodyBuf } },
          { binding: 5, resource: msdfTex.createView() },
        ],
      });
    }
    hooks.onLayout?.({
      glyphs: text.glyphCount,
      atlas: text.atlasGlyphs,
      msdf: text.msdfGlyphs,
      textures: images.bytes,
      drops: budgetMoteur(BLOOM_LEVELS, inkCount).gouttesEncre,
    });
  };

  /* ───── Cibles dépendantes de la taille ───── */
  let pw = 0;
  let ph = 0;
  let scene: GPUTexture | null = null;
  let bloomTex: GPUTexture | null = null;
  let postBind: GPUBindGroup | null = null;
  type BloomStep = { pipe: GPURenderPipeline; bind: GPUBindGroup; view: GPUTextureView; load: GPULoadOp };
  let bloomSteps: { pre: BloomStep; down: BloomStep[]; up: BloomStep[] } | null = null;
  const bloomUBufs: GPUBuffer[] = [];

  const resizeTargets = (w: number, h: number) => {
    pw = w;
    ph = h;
    scene?.destroy();
    bloomTex?.destroy();
    scene = device.createTexture({
      label: "scene",
      size: [w, h],
      format: SCENE_FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const bw = Math.max(1, w >> 1);
    const bh = Math.max(1, h >> 1);
    const levels = Math.min(BLOOM_LEVELS, Math.floor(Math.log2(Math.min(bw, bh))) + 1);
    bloomTex = device.createTexture({
      label: "bloom",
      size: [bw, bh],
      format: SCENE_FORMAT,
      mipLevelCount: levels,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const level = (i: number) => bloomTex!.createView({ baseMipLevel: i, mipLevelCount: 1 });
    let ui = 0;
    const ubuf = (texelW: number, texelH: number) => {
      let b = bloomUBufs[ui];
      if (!b) {
        b = device.createBuffer({ size: TAILLES.BloomU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        bloomUBufs[ui] = b;
      }
      ui++;
      device.queue.writeBuffer(b, 0, new Float32Array([texelW, texelH, 0, 0]));
      return b;
    };
    const step = (pipe: GPURenderPipeline, src: GPUTextureView, sw: number, sh: number, dst: GPUTextureView, load: GPULoadOp): BloomStep => ({
      pipe,
      view: dst,
      load,
      bind: device.createBindGroup({
        layout: bloomLayout,
        entries: [
          { binding: 0, resource: { buffer: ubuf(1 / sw, 1 / sh) } },
          { binding: 1, resource: linear },
          { binding: 2, resource: src },
        ],
      }),
    });
    const sizeAt = (i: number) => [Math.max(1, bw >> i), Math.max(1, bh >> i)] as const;
    const pre = step(prePipe, scene.createView(), w, h, level(0), "clear");
    const down: BloomStep[] = [];
    for (let i = 1; i < levels; i++) {
      const [sw, sh] = sizeAt(i - 1);
      down.push(step(downPipe, level(i - 1), sw, sh, level(i), "clear"));
    }
    const up: BloomStep[] = [];
    for (let i = levels - 2; i >= 0; i--) {
      const [sw, sh] = sizeAt(i + 1);
      up.push(step(upPipe, level(i + 1), sw, sh, level(i), "load"));
    }
    bloomSteps = { pre, down, up };
    lierComposition();
  };
  const lierComposition = () => {
    if (!scene || !bloomTex) return;
    postBind = device.createBindGroup({
      layout: postLayout,
      entries: [
        { binding: 0, resource: { buffer: postBuf } },
        { binding: 1, resource: linear },
        { binding: 2, resource: scene.createView() },
        { binding: 3, resource: bloomTex.createView({ baseMipLevel: 0, mipLevelCount: 1 }) },
        { binding: 4, resource: msdfTex.createView() },
        { binding: 5, resource: traceA.createView({ dimension: "2d-array" }) },
      ],
    });
  };

  /* Une planche de titres demandée après le départ : une graisse nouvelle, ou la trame en caractères. */
  let casseDemandee = casseVoulue();
  const completerTitres = async (voulues: LettresVoulues, casse = false) => {
    const avant = msdfTex;
    try {
      if (!(await poserPlanches(await titres.demander(voulues, casse)))) return;
    } catch (err) {
      console.warn("[pli] planche de titres indisponible", err);
      return;
    }
    if (msdfTex !== avant) {
      glyphBind = null;
      lierComposition();
    }
    needLayout = true;
    reveiller();
  };

  /* ───── Horodatages GPU ───── */
  const groups = TIMED.length;
  const querySet = canTime ? device.createQuerySet({ type: "timestamp", count: groups * 2 }) : null;
  const resolveBuf = canTime
    ? device.createBuffer({ size: groups * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC })
    : null;
  const readBufs: { buf: GPUBuffer; busy: boolean }[] = canTime
    ? [0, 1, 2].map(() => ({
        buf: device.createBuffer({ size: groups * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
        busy: false,
      }))
    : [];
  const avg = new Array<number>(groups).fill(0);
  let cpuAvg = 0;
  const ts = (group: number, edge: "start" | "end" | "both"): GPURenderPassTimestampWrites | undefined => {
    if (!querySet) return undefined;
    const w: GPURenderPassTimestampWrites = { querySet };
    if (edge !== "end") w.beginningOfPassWriteIndex = group * 2;
    if (edge !== "start") w.endOfPassWriteIndex = group * 2 + 1;
    return w;
  };

  /* ───── Boucle ───── */
  const frameData = new Float32Array(TAILLES.Frame / 4);
  const planeData = new Float32Array((PLANE_STRIDE * MAX_PLANES) / 4);
  const postData = new Float32Array(TAILLES.Post / 4);
  const boxData = new Float32Array((TAILLES.Box / 4) * MAX_BOXES);
  let elemData = new Float32Array(0);
  let dpr = 1;
  let raf = 0;
  let paused = false;
  // Les pauses demandées par d'autres modules (événement presse:pause, voir hold.ts) : la visionneuse ouverte, opaque,
  // cache toute la page ; le moteur n'a rien à repeindre dessous. Distinctes de pause() (le bouton « Couper WebGPU »).
  const holds = new Set<string>();
  const onHold = (e: Event) => {
    const d = (e as CustomEvent<PauseDetail>).detail;
    if (!d) return;
    const by = d.by ?? "?";
    if (d.on) holds.add(by);
    else {
      holds.delete(by);
      // Fin de pause : la page a pu changer (une visionneuse refermée) ; la cadence repart de chaque image.
      reveiller();
    }
  };
  addEventListener(PAUSE_EVENT, onHold);
  // Vrai si la dernière boucle n'a rien rendu : la suivante repart d'un pas d'image normal, pas de toute la pause.
  let idle = false;
  // Images réellement rendues, et rappels de requestAnimationFrame (recette et mesure du repos : __presse.moteur()).
  let rendered = 0;
  let rappels = 0;
  // Une simulation a tourné dans l'image (voir la cadence au repos).
  let simule = false;
  let lastDt = 0;
  let needLayout = true;
  let fpsCount = 0;
  let fpsT = performance.now();
  let fps = 0;
  const t0 = clockNow();
  let lastTimings = 0;
  let lastScroll = scrollY;
  let velocity = 0;
  let bend = 0;
  let lastNow = clockNow();
  // Profondeur imprimée de chaque chapitre (px css), qui ne fait que croître.
  // `encre` : la génération (encreGen) à laquelle tous les éléments DOM encrés du chapitre (DOM_INK) ont été vus
  // imprimés. La profondeur ne recule jamais : tant que rien ne change (génération), ils le restent — inutile de les
  // remesurer à chaque image.
  const printDepth = new WeakMap<Element, { shown: number; target: number; encre?: number }>();
  // Des éléments ajoutés, une mise en page refaite, la transition allumée ou coupée : chaque chapitre est revu une fois.
  let encreGen = 0;
  let encreAvec = true;
  const encreObs = new MutationObserver(() => void encreGen++);
  encreObs.observe(document.body, { childList: true, subtree: true });
  // Ce que le DOM peint lui-même (réglages, code, liens) apparaît quand le
  // front d'impression l'atteint. Le focus clavier imprime tout le chapitre.
  const DOM_INK = ".controls, .meter, .wgsl, .readout, .stage--type, .stage--ink, .stage--layers, .code-inline, a, button, [data-gl-skip]";
  const onFocus = (e: FocusEvent) => {
    const ch = (e.target as Element | null)?.closest?.(CHAPITRES);
    const st = ch ? printDepth.get(ch) : undefined;
    if (st) st.target = 1e6;
  };
  addEventListener("focusin", onFocus);
  /**
   * Relais DOM → GPU sans blanc (lot 7b). Au moment où html.gl-on est posée, le DOM cesse de peindre le texte : ce que
   * le premier écran montrait déjà en HTML doit être dans la première image GPU, pas réimprimé depuis le papier vierge.
   * Chaque section imprimée visible part donc imprimée jusqu'au bas de l'écran (2,6 largeurs de front plus bas : le
   * front, `printed()` dans wgsl.ts, finit à 2,5). Ce qui arrive ensuite (défilement, diapo suivante, « rejouer »)
   * s'imprime comme avant. Sous le rideau d'entrée (intro.ts), rien n'était lisible : l'impression reste l'arrivée.
   */
  // Vrai jusqu'à la première image complète : les éléments de texte visibles partent révélés (voir la collecte).
  let relais = false;
  const relaisSansBlanc = () => {
    if (document.documentElement.classList.contains("presse-intro-pending")) return;
    relais = true;
    const cssH = innerHeight;
    // Les lettres de l'ouverture (data-gl-fx="hero") déjà lues en HTML ne retombent pas du haut de l'écran : elles
    // partent posées, et le pointeur les anime comme avant.
    for (const el of document.querySelectorAll<HTMLElement>('[data-gl-fx="hero"]')) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > 0 && r.top < cssH) introPending = false;
    }
    const marge = cssH * settings.transition.width * 2.6;
    for (const ch of document.querySelectorAll(CHAPITRES)) {
      const r = ch.getBoundingClientRect();
      if (r.height <= 0 || r.bottom <= 0 || r.top >= cssH) continue;
      const page = (ch as HTMLElement).dataset?.glPrint === "page";
      const d = (page ? r.height : Math.min(r.height, cssH - r.top)) + marge;
      printDepth.set(ch, { shown: d, target: d });
      // Ce que le DOM peint lui-même reste peint : la classe est posée avant html.gl-on, sans fondu.
      for (const el of ch.querySelectorAll<HTMLElement>(DOM_INK)) {
        if (el.getBoundingClientRect().top - r.top < d - cssH * 0.08) el.classList.add("is-printed");
      }
    }
  };
  let lastPx = pointer.x;
  let lastPy = pointer.y;
  let pvx = 0;
  let pvy = 0;

  // Pointeur amorti de la matière lentille, et sa force au survol.
  const lensP = { x: 0, y: 0, k: 0 };
  // Le pointeur, suivi par le moteur lui-même : une page Presse n'a pas d'autre script pour le faire
  // (sans lui, loupe, givre et survols restaient immobiles hors de la démo principale).
  const onPtr = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = e.pointerType !== "touch" || e.pressure > 0;
  };
  // Les écouteurs du pointeur partent avec le moteur (destroy) : après une perte du GPU, le moteur relancé n'en ajoute
  // pas un second jeu à celui du moteur perdu (lot 8).
  const pointeurs = new AbortController();
  const surPointeur = { passive: true, signal: pointeurs.signal };
  addEventListener("pointermove", onPtr, surPointeur);
  addEventListener("pointerdown", onPtr, surPointeur);
  document.documentElement.addEventListener("pointerleave", () => (pointer.inside = false), surPointeur);
  // Ondes et champ de force (effets Canvas UI) : chaque clic sur la page lance une onde.
  addEventListener(
    "pointerdown",
    (e) => {
      const fx = settings.cui.effect;
      if (fx !== 1 && fx !== 9 && fx !== 14) return;
      if ((e.target as Element | null)?.closest?.("button, a, input, select, textarea, label, summary, [role=button]")) return;
      pushRipple(e.clientX, e.clientY);
    },
    surPointeur,
  );
  // Tissu : le pointeur qui passe laisse une ride, d'autant plus forte qu'il va vite.
  let lastStroke = { x: 0, y: 0, t: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      if (settings.cui.effect !== 14) return;
      const now = performance.now();
      if (now - lastStroke.t < 70) return;
      const v = Math.hypot(e.clientX - lastStroke.x, e.clientY - lastStroke.y) / Math.max(1, now - lastStroke.t);
      lastStroke = { x: e.clientX, y: e.clientY, t: now };
      if (v > 0.25) pushRipple(e.clientX, e.clientY, Math.min(1, v / 2.5));
    },
    surPointeur,
  );
  // Déplacement : un geste vif du pointeur pousse les cellules voisines dans son sens ; la poussée retombe seule.
  // Huit impulsions (position, poussée en px) tournent dans le tableau des ondes, que cet effet n'emploie pas.
  const cuiPush = Array.from({ length: MAX_RIPPLES }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  let cuiPushAt = 0;
  let lastMove = { x: 0, y: 0, t: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      if (settings.cui.effect !== 8) return;
      const now = performance.now();
      const ms = now - lastMove.t;
      const dx = e.clientX - lastMove.x;
      const dyp = e.clientY - lastMove.y;
      lastMove = { x: e.clientX, y: e.clientY, t: now };
      if (ms <= 0 || ms > 160) return;
      const speed = (Math.hypot(dx, dyp) / ms) * 1000; // px/s
      // Sous 500 px/s la page reste nette ; la poussée monte en douceur au-delà.
      const gate = Math.min(1, Math.max(0, (speed - 500) / 900));
      if (gate <= 0) return;
      const len = Math.hypot(dx, dyp) || 1;
      const push = Math.min(70, speed * 0.022) * gate;
      const cur = cuiPush[cuiPushAt]!;
      // Près de la dernière impulsion : on la renforce ; plus loin : une nouvelle.
      const slot = Math.hypot(cur.x - e.clientX, cur.y - e.clientY) < 26 ? cur : cuiPush[(cuiPushAt = (cuiPushAt + 1) % MAX_RIPPLES)]!;
      if (slot !== cur) Object.assign(slot, { x: e.clientX, y: e.clientY, vx: 0, vy: 0 });
      slot.vx = Math.max(-90, Math.min(90, slot.vx + (dx / len) * push));
      slot.vy = Math.max(-90, Math.min(90, slot.vy + (dyp / len) * push));
    },
    surPointeur,
  );
  // Bulle : la goutte de verre suit le pointeur, et une traîne de sphères la suit, chacune tirée par la précédente.
  const cuiTrail = Array.from({ length: MAX_RIPPLES }, () => ({ x: 0, y: 0 }));
  let cuiTrailK = 0;
  // Laser : l'activité du défilement (0–1), qui attise le faisceau et retombe.
  let cuiAct = 0;
  // Couche d'écran du froissé : décalage de défilement en reste (texels), et remise à zéro.
  let creaseCarry = 0;
  let creaseWas = false;
  // Mode capture : une horloge virtuelle avance d'un pas fixe par image, et
  // chaque image rendue devient une image de la vidéo, quelle que soit la
  // vitesse réelle de la machine.
  let recorder: Recorder | null = null;
  const snapshot = new Snapshot(device, format);
  let gridCache: { gl: number; gr: number; gap: number; w: number } | null = null;

  /*
   * Cadence au repos (cadence.ts) : chaque image en mouvement ; au calme, 24 par seconde si l'heure compte, sinon le
   * sommeil (plus de rappel). L'empreinte suit tout ce que l'image envoie au GPU par la file ; un téléversement de
   * texture, ou un envoi hors image (une photo décodée, par exemple), compte comme mouvement et réveille le moteur.
   */
  const cad = cadence();
  const empreinte = new Empreinte();
  let enImage = false;
  let empreintePrec = -1;
  let televerse = false;
  const ids = new WeakMap<GPUBuffer, number>();
  let idSuivant = 0;
  const idDe = (b: GPUBuffer) => {
    let i = ids.get(b);
    if (i === undefined) ids.set(b, (i = ++idSuivant));
    return i;
  };
  // Pourquoi le moteur rend (mesure : __presse.moteur().cadence).
  // `gardees` : images dont la scène a été gardée (seul l'effet final rejoué, voir garderScene).
  // `legeres` : images légères (sans relire le DOM, voir imageLegere) ; `images` compte les deux sortes d'images.
  const raisons = { reveils: 0, horsImage: 0, donnees: 0, simulation: 0, televersement: 0, sautees: 0, gardees: 0, legeres: 0 };
  // La dernière scène rendue (taille, empreinte) : une image au calme qui la retrouve identique la garde.
  let scenePrec: SceneRendue | null = null;
  // Débogage : ?presse-scene=rendue rend la scène à chaque image (comparaison au pixel avec la scène gardée).
  const sceneForcee = new URLSearchParams(location.search).get("presse-scene") === "rendue";
  // Image légère (imageLegere, cadence.ts) : permise après une image complète qui a gardé sa scène, jusqu'à ce que
  // quelque chose bouge. Les entrées passent par reveiller ; ce qui change sans entrée (une classe posée par une
  // minuterie, une transition ou une animation CSS qui part, la fin d'un défilement) est vu par la vigie et les
  // événements ci-dessous : l'image suivante est alors complète, et la scène redessinée si elle a changé.
  let legerPermis = false;
  // Débogage : ?presse-image=complete n'a que des images complètes (la scène reste gardée ; comparaison de coût).
  const completeForcee = new URLSearchParams(location.search).get("presse-image") === "complete";
  let debutComplete = 0;
  let legeresDepuis = 0;
  let nBoxesPrec = 0;
  let cpuLegere = 0;
  let cpuComplete = 0;
  const finLeger = () => void (legerPermis = false);
  let vigieBranchee = false;
  const vigie = new MutationObserver(finLeger);
  const EVENTS_LEGERS = ["transitionrun", "animationstart", "scrollend"] as const;
  for (const e of EVENTS_LEGERS) document.addEventListener(e, finLeger, { capture: true, passive: true });
  // Endormi, le moteur ne voit plus le DOM bouger : une classe ou un style changés par une minuterie (un diaporama
  // qui avance seul) ne donnent aucune entrée. Un observateur, branché pendant le seul sommeil, le réveille.
  let observe = false;
  const veille = new MutationObserver(() => reveiller());
  // Cadence film : entre deux tranches, le moteur attend sur une minuterie (aucun rappel à chaque image de l'écran).
  // `reprise` : la première image après une attente — l'écart n'est ni un intervalle d'image (horloge) ni une image
  // lente (gouverneur).
  let attente: ReturnType<typeof setTimeout> | 0 = 0;
  let reprise = false;
  /** Plus de rappel jusqu'à la tranche du film qui suit l'heure `t` (s) ; une entrée l'avance (reveiller). */
  const attendreTranche = (t: number) => {
    cancelAnimationFrame(raf);
    raf = 0;
    idle = true;
    attente = setTimeout(() => {
      attente = 0;
      if (destroyed || raf) return;
      reprise = true;
      raf = requestAnimationFrame(frame);
    }, jusquALaTranche(t) * timeScale());
  };
  const reveiller = () => {
    if (destroyed) return;
    raisons.reveils++;
    legerPermis = false;
    cad.reveiller(performance.now());
    if (observe) {
      observe = false;
      veille.disconnect();
    }
    if (attente) {
      clearTimeout(attente);
      attente = 0;
    }
    if (!raf) {
      reprise = true;
      raf = requestAnimationFrame(frame);
    }
  };
  let verre: Awaited<ReturnType<typeof creerVerreHdr>> | undefined;
  let videos: Awaited<ReturnType<typeof creerPlansVideo>> | undefined;
  let verreDemande = false;
  let videosDemandees = false;
  const reveillerMedia = () => {
    scenePrec = null;
    reveiller();
  };
  const activerOptique = () => {
    if (!verreDemande && document.querySelector('[data-verre-moteur="webgpu" i]')) {
      verreDemande = true;
      void import("./verre-hdr.ts").then(m => m.creerVerreHdr(device, SCENE_FORMAT, linear, reveillerMedia)).then(v => {
        if (destroyed) return v.detruire();
        verre = v;
        reveillerMedia();
      }).catch(e => console.warn("[presse] verre conservé en HTML", e));
    }
    if (!videosDemandees && document.querySelector("video[data-gl-img]") && typeof device.importExternalTexture === "function") {
      videosDemandees = true;
      void creerPlansVideo(device, frameLayout, planeLayout, linear, SCENE_FORMAT, premul).then(v => {
        if (destroyed) return;
        videos = v;
        reveillerMedia();
      }).catch(e => console.warn("[presse] vidéo conservée en HTML", e));
    }
  };
  const attributsOptiques = new MutationObserver(() => {
    needLayout = true;
    reveiller();
  });
  attributsOptiques.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-gl-img", "data-verre-moteur", "controls"] });
  {
    const q = device.queue;
    const ecrire = q.writeBuffer.bind(q);
    const texture = q.writeTexture.bind(q);
    const externe = q.copyExternalImageToTexture.bind(q);
    q.writeBuffer = ((b: GPUBuffer, off: number, data: BufferSource, debut?: number, taille?: number) => {
      // L'heure de l'image (frameData[3], postData[3]) n'entre pas dans l'empreinte : la cadence film la gère.
      if (enImage) empreinte.ajouter(idDe(b), off, data, debut ?? 0, taille, data === frameData ? HEURE.Frame : data === postData ? HEURE.Post : -1);
      else {
        raisons.horsImage++;
        televerse = true;
        reveiller();
      }
      return ecrire(b, off, data, debut, taille);
    }) as GPUQueue["writeBuffer"];
    q.writeTexture = ((...a: Parameters<GPUQueue["writeTexture"]>) => {
      televerse = true;
      if (!enImage) reveiller();
      return texture(...a);
    }) as GPUQueue["writeTexture"];
    q.copyExternalImageToTexture = ((...a: Parameters<GPUQueue["copyExternalImageToTexture"]>) => {
      televerse = true;
      if (!enImage) reveiller();
      return externe(...a);
    }) as GPUQueue["copyExternalImageToTexture"];
  }
  // Ce qui peut tout changer sans passer par la file : une entrée, un défilement, la visibilité, le mouvement réduit.
  for (const e of EVENTS_REVEIL) addEventListener(e, reveiller, { capture: true, passive: true });
  document.addEventListener("visibilitychange", reveiller);
  const mqReduit = matchMedia("(prefers-reduced-motion: reduce)");
  mqReduit.addEventListener("change", reveiller);
  // Le passage de contrôle : endormi, une image toutes les CONTROLE_MS ; identique, le moteur se rendort aussitôt.
  const controle = setInterval(() => {
    if (raf || attente || destroyed || document.hidden) return;
    cad.controler();
    reprise = true;
    raf = requestAnimationFrame(frame);
  }, CONTROLE_MS);

  const frame = (rafT?: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    rappels++;
    const repris = reprise;
    reprise = false;
    if (rafT !== undefined) beginFrame(rafT, repris);
    // En pause, rien n'est demandé au canvas (getCurrentTexture) : il garde sa dernière image, il ne se vide pas.
    // Une capture en cours n'est pas suspendue (son horloge n'avance qu'avec les images rendues).
    if (paused || (holds.size > 0 && !recorder)) {
      idle = true;
      return;
    }
    const cpuStart = performance.now();
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 2 || cssH < 2) {
      idle = true;
      return;
    }
    // Échelle tenue par le gouverneur (D2) : on perd un peu de netteté plutôt que des images.
    const nextDpr = renderDpr(repris);
    const w = Math.round(cssW * nextDpr);
    const h = Math.round(cssH * nextDpr);
    // Au calme : le moteur attend la tranche suivante du film, ou s'endort. Le gouverneur ne compte pas l'image qui
    // suit une attente (renderScale(repris)) : 24 images par seconde voulues ne sont pas des images lentes.
    const tFilm = (clockNow() - t0) / 1000;
    const decision = cad.debut(performance.now(), {
      force: needLayout || recorder !== null || snapshot.busy || canvas.width !== w || canvas.height !== h || nextDpr !== dpr,
      temps: !motion.reduced,
      t: tFilm,
    });
    if (decision !== "rendre") {
      raisons.sautees++;
      if (decision === "sauter") attendreTranche(tFilm);
      else {
        idle = true;
        cancelAnimationFrame(raf);
        raf = 0;
        if (!observe) {
          observe = true;
          veille.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        }
      }
      return;
    }
    const legere = imageLegere({
      permis: legerPermis,
      depuisComplete: performance.now() - debutComplete,
      legeresDepuis,
      miseEnPage: needLayout || canvas.width !== w || canvas.height !== h || nextDpr !== dpr,
      capture: recorder !== null || snapshot.busy,
      reduit: motion.reduced,
      transition: slideTr.active,
      sommaire: menuGL.open,
      calme: cad.calme,
      forcee: sceneForcee || completeForcee,
    });
    if (legere) {
      // Image légère : rien n'a bougé depuis la scène gardée. L'heure seule avance (l'effet final et les boîtes la
      // lisent : Post.res.w, Frame.viewport.w), l'effet final est rejoué ; ni collecte, ni lecture du DOM.
      const now = clockNow();
      const time = (now - t0) / 1000;
      rendered++;
      raisons.legeres++;
      legeresDepuis++;
      // La prochaine image complète repart d'un pas d'image ordinaire : rien n'a changé entre-temps.
      lastNow = now;
      frameData[HEURE.Frame] = time;
      postData[HEURE.Post] = time;
      // Dans l'image : ces envois ne réveillent pas le moteur (l'empreinte, remise à zéro par l'image complète
      // suivante, n'est pas lue).
      enImage = true;
      device.queue.writeBuffer(frameBuf, 0, frameData);
      device.queue.writeBuffer(postBuf, 0, postData);
      enImage = false;
      const enc = device.createCommandEncoder({ label: "image légère" });
      const post = enc.beginRenderPass({
        label: "composite",
        colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: [PAPER[0], PAPER[1], PAPER[2], 1] }],
      });
      post.setPipeline(pipeComposition(postData));
      post.setBindGroup(0, postBind!);
      post.draw(3);
      if (nBoxesPrec) {
        post.setPipeline(boxPipe);
        post.setBindGroup(0, frameBind);
        post.setBindGroup(1, boxBind);
        post.draw(4, nBoxesPrec);
      }
      post.end();
      device.queue.submit([enc.finish()]);
      cad.fin(empreintePrec, { agite: false, t: time });
      fpsCount++;
      cpuLegere = cpuLegere * 0.9 + (performance.now() - cpuStart) * 0.1;
      if (cad.attendre(performance.now(), true)) attendreTranche(time);
      return;
    }
    debutComplete = cpuStart;
    legeresDepuis = 0;
    empreinte.debut();
    enImage = true;
    televerse = false;
    // Scène gardée : ce qui oblige à la rendre, relevé avant que l'image ne le consomme.
    // `!scene` : un moteur relancé après une perte du GPU reprend le canvas du moteur perdu, déjà à la bonne taille ;
    // ses cibles de rendu n'existent pas encore (lot 8 : sans cela, la reprise ne rendait jamais).
    const cibles = !scene || canvas.width !== w || canvas.height !== h || nextDpr !== dpr;
    const miseEnPage = needLayout || cibles;
    const capture = recorder !== null || snapshot.busy;
    // Les lectures de l'heure dans la scène (frame.viewport.w, src/gpu/wgsl.ts), relevées pendant la collecte.
    let sceneAnimee = false;
    if (cibles) {
      canvas.width = w;
      canvas.height = h;
      dpr = nextDpr;
      resizeTargets(w, h);
      needLayout = true;
    }
    if (needLayout) {
      needLayout = false;
      encreGen++;
      // Le contenu a pu changer : images ajoutées ou retirées (incrémental, les textures chargées restent), papier.
      images.collect(video => suivreVideo(video, reveillerMedia));
      activerOptique();
      readPaper();
      relayout(dpr);
      if (text.manquantes.size) void completerTitres(text.manquantes);
    }
    if (!casseDemandee && casseVoulue()) {
      casseDemandee = true;
      void completerTitres(new Map(), true);
    }
    const now = clockNow();
    const time = (now - t0) / 1000;
    const reduced = motion.reduced;
    if (premiereImage === Number.POSITIVE_INFINITY) {
      premiereImage = now;
      // Les petits groupes d'office, au même délai que l'anticipation des gros : ouvrir le sommaire ou changer un
      // réglage ne fait plus attendre personne.
      setTimeout(() => void (destroyed || demanderComposition(PETITS)), ANTICIPER_MS);
    }
    // Sommaire ouvert : la page est masquée (inert), le GPU ne peint que les feuilles.
    const menuOpen = menuGL.open;
    if (menuOpen) menuGL.step?.(now);
    verre?.preparer(cssW, cssH, menuOpen);
    // Vitesse de défilement : les plaques glissent quand le papier court.
    // Un saut (ancre, sommaire) n'est pas un geste : on l'ignore.
    if (idle) {
      // Reprise après une pause : un pas d'image ordinaire, ni défilement ni pointeur fantômes accumulés pendant
      // le sommeil (sinon les amortis — vitesse, courbure, loupe, fluide — prendraient un coup de 100 ms d'un coup).
      // Les révélations datées (revealStart…) restent à l'heure du mur, comme le DOM qui, lui, ne dormait pas.
      idle = false;
      lastNow = now - frameInterval();
      lastScroll = scrollY;
      lastPx = pointer.x;
      lastPy = pointer.y;
      fpsT = now;
      fpsCount = 0;
    }
    rendered++;
    const dy = scrollY - lastScroll;
    lastScroll = scrollY;
    const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    lastDt = dt;
    const v = Math.abs(dy) > 600 ? 0 : dy / dt; // px/s
    velocity += (v - velocity) * (1 - Math.exp(-dt * 10));
    const slip = reduced ? 0 : Math.max(-1, Math.min(1, velocity / 4000));
    // Courbure (data-presse-effects="courbure") : la page se bombe avec la vitesse, et retombe en douceur.
    bend += ((settings.chain.bend && !reduced ? slip * motionScale() : 0) - bend) * (1 - Math.exp(-dt * 6));
    // Vitesse du pointeur, lissée : c'est elle qui « balaie » les lettres et l'encre.
    const k = 1 - Math.exp(-dt * 18);
    pvx += ((pointer.x - lastPx) / dt - pvx) * k;
    pvy += ((pointer.y - lastPy) / dt - pvy) * k;
    lastPx = pointer.x;
    lastPy = pointer.y;
    if (!pointer.inside) {
      pvx = 0;
      pvy = 0;
    }

    /* Frame uniforms */
    frameData.set([cssW, cssH, dpr, reduced ? 0 : time]);
    frameData.set([pointer.x, pointer.y, pointer.inside ? 1 : 0, reduced ? 1 : 0], 4);
    frameData.set([settings.glyph.wave, settings.glyph.ink, settings.glyph.scatter, settings.dom.boxes ? 1 : 0], 8);
    frameData.set([2048, 1.6, PAPER[0], settings.debug.wire ? 1 : 0], 12);
    frameData.set([slip, settings.inertia.amount * motionScale(), motionScale(), 0], 16);
    device.queue.writeBuffer(frameBuf, 0, frameData);

    /* Éléments de texte : seule la boîte de l'élément est relue. */
    const elems = text.elems;
    if (elemData.length < elems.length * 16) elemData = new Float32Array(elems.length * 16);
    const boxes: number[] = [];
    elems.forEach((e, i) => {
      const r = e.el.getBoundingClientRect();
      // -1 : pas encore entré. Au relais DOM → GPU, ce qui est déjà à l'écran est daté d'avant : il était lu en HTML.
      if (e.revealStart === -1 && r.top < cssH * 0.92 && r.bottom > 0) e.revealStart = relais && r.top < cssH ? now - 1e5 : now;
      // Lignes, érosion : une cascade par ligne, la durée grandit avec le nombre de lignes ; la courbe se joue par ligne.
      const dur = e.rv === 1 ? 650 + e.lines * 120 : e.rv === 2 ? 1000 + e.lines * 160 : e.fx === 1 ? 1500 : 900;
      const reveal = reduced ? 1 : e.revealStart === -1 ? 0 : Math.min(1, (now - e.revealStart) / dur);
      const hideSpecimen = e.fx === 2 && settings.glyph.atlas;
      const ms = text.morphSince.get(e.el);
      const morph = ms === undefined || reduced ? 1 : Math.min(1, (now - ms) / MORPH_MS);
      // Échelle CSS (loupe du diaporama, Magic Move, data-anim « zoom ») : la boîte transformée sur sa boîte de mise en page.
      const ow = (e.el as HTMLElement).offsetWidth;
      const sc0 = ow > 0 && r.width > 0 ? r.width / ow : 1;
      const sc = Math.abs(sc0 - 1) < 0.002 ? 1 : sc0;
      elemData.set([r.left, r.top, e.rv ? reveal : ease(reveal), e.fx, e.count, hideSpecimen ? 0 : inlineOpacity(e.el), morph, e.kin, e.rv, e.lh, e.lines, e.w0, sc, 0, 0, 0], i * 16);
      // GLYPH lit l'heure : spécimen en vague (fx 2, réglage glyph.wave ; où qu'il soit : l'éparpillement déplace ses
      // lettres loin de sa boîte), cinétique « vague » (kin 4, sans fin) et « vitesse » (kin 2, sous le défilement :
      // frame.motion.x, ici `slip`) pour un élément proche de l'écran. Mouvement réduit : l'heure vaut 0.
      if (!reduced && !sceneAnimee) {
        if (e.fx > 1.5 && settings.glyph.wave !== 0) sceneAnimee = true;
        else if (r.bottom > -240 && r.top < cssH + 240 && r.right > -240 && r.left < cssW + 240) {
          if (e.kin === 4 || (e.kin === 2 && Math.abs(slip) > 1e-4)) sceneAnimee = true;
        }
      }
      if (settings.dom.boxes && r.bottom > 0 && r.top < cssH) boxes.push(r.left, r.top, r.width, r.height, 0, 0.627, 0.863, 0.9);
    });
    relais = false;
    if (elemBuf && elems.length) device.queue.writeBuffer(elemBuf, 0, elemData, 0, elems.length * 16);

    /* Plans */
    type Job = { offset: number; bind: GPUBindGroup; shadow: boolean; peel: boolean; video?: HTMLVideoElement };
    let fluidPlate: { plate: (typeof images.plates)[number]; rect: DOMRect } | null = null;
    const jobs: Job[] = [];
    let slot = 0;
    const pushPlane = (rect: DOMRect, uv: readonly number[], params: number[], flags: number[], bind: GPUBindGroup, shadow: boolean, peel = 0, fx: readonly number[] = [0, 0, 1, 0], video?: HTMLVideoElement) => {
      if (slot >= MAX_PLANES) return;
      const o = (slot * PLANE_STRIDE) / 4;
      planeData.set([rect.left, rect.top, rect.width, rect.height], o);
      planeData.set(uv, o + 4);
      planeData.set(params, o + 8);
      planeData.set(flags, o + 12);
      planeData.set([peel, 0, 0, 0], o + 16);
      planeData.set(fx, o + 20);
      jobs.push({ offset: slot * PLANE_STRIDE, bind, shadow, peel: peel > 0.001, video });
      slot++;
    };
    let procs = 0;
    let videoEnLecture = false;
    for (const p of menuOpen ? [] : images.plates) {
      const r = p.img.getBoundingClientRect();
      const visible = r.bottom > -80 && r.top < cssH + 80 && r.width > 0;
      const over = pointer.inside && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
      p.hover += ((over ? 1 : 0) - p.hover) * (reduced ? 1 : 0.12);
      if (settings.dom.boxes && visible) boxes.push(r.left, r.top, r.width, r.height, 0.894, 0, 0.486, 0.95);
      if (!visible || !r.height) continue;
      const video = p.img instanceof HTMLVideoElement ? p.img : undefined;
      if (video && (r.right <= 0 || r.left >= cssW)) continue;
      const bind = video ? videos?.importer(video) : p.bind;
      if (!bind) continue;
      if (video) {
        p.width = video.videoWidth;
        p.height = video.videoHeight;
        if (!video.paused && !video.ended) {
          sceneAnimee = true;
          videoEnLecture = true;
        }
      }
      if (settings.filter.source > 0 && p.img.closest('[data-gl-stage="filtre"], [data-gl-source]')) {
        // Une source animée remplace la photo du chapitre 06.
        if (procs < MAX_PROCS) procData.set([r.left, r.top, r.width, r.height, settings.filter.source, 0, 0, 0], (procs++ * PLANE_STRIDE) / 4);
        continue;
      }
      if (p.fluid && p.texture && !reduced) {
        // Chapitre 08.2 : la plaque est dessinée depuis le colorant advecté.
        fluidPlate = { plate: p, rect: r };
        pushPlane(r, [0, 0, 1, 1], [p.radius, 0.32, 0.15, 1], [0, 0, 0, 1.6], fluid.dyeBind(images), true);
        continue;
      }
      const q = settings.quad;
      const radius = p.quad ? q.radius : p.radius;
      // data-gl-flat : une image posée à plat, sans ombre portée (une photo à fond perdu, un bandeau).
      const shadow = p.img.hasAttribute("data-gl-flat") ? 0 : p.quad ? q.shadow : 0.32;
      const lift = p.quad ? q.lift : 0.15;
      const uv = coverUV(r.width, r.height, p.width, p.height);
      // D4 : la révélation part quand l'image entre aux 85 % de l'écran, une seule fois.
      if (p.revealMode && p.revealT0 < 0 && r.top < cssH * 0.85 && r.bottom > 0) p.revealT0 = now;
      if (p.revealMode && p.revealT0 >= 0) p.reveal = reduced ? 1 : Math.min(1, (now - p.revealT0) / 1300);
      const fx = [p.hoverMode, p.revealMode, p.reveal, (images.plates.indexOf(p) * 0.618) % 1];
      // PLANE lit l'heure (fx_uv) pour le seul survol « onde » (3), tant que le survol n'est pas éteint (> 0,001).
      // Les révélations et les autres survols avancent par les données (empreinte), pas par l'heure.
      if (p.hoverMode === 3 && p.hover > 0.001 && !reduced) sceneAnimee = true;
      // L'ombre naît avec l'image.
      const shadowK = p.revealMode ? Math.min(1, p.reveal * 1.6) : 1;
      // Chapitre 02 : l'épreuve se décolle au réglage, et d'un souffle au survol.
      const wantPeel = p.quad ? Math.max(q.peel, reduced || !q.hoverPeel ? 0 : p.hover * 0.22) : 0;
      p.peel += (wantPeel - p.peel) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
      if (!video && p.peel > 0.001) {
        // Dessous : la plaque offset, en négatif ; dessus : l'épreuve maillée.
        pushPlane(r, uv, [radius, shadow * shadowK, lift, 1], [0, 2, p.hover, 0], bind, shadow > 0.01, 0, fx);
        pushPlane(r, uv, [radius, 0, lift, 1], [0, 0, p.hover, 1.6], bind, false, p.peel, fx);
      } else {
        pushPlane(r, uv, [radius, shadow * shadowK, lift, inlineOpacity(p.img)], [p.quad && q.wire ? 1 : 0, 0, p.hover, video ? 0 : 1.6], bind, !video && shadow > 0.01, 0, fx, video);
      }
    }

    /* Plaques de démonstration */
    const stageEls = menuOpen ? [] : stages();
    postData.fill(0);
    traceData.fill(0);
    let traceOn = false;
    let fires = 0;
    let si = 0;
    // Couches de traces : une par plaque de matière visible. Une plaque garde
    // sa couche tant qu'elle reste à l'écran ; une couche reprise est remise à zéro.
    const visibleMatters = stageEls.filter((s) => {
      const r = s.getBoundingClientRect();
      const kd = STAGE_KIND[stageName(s)] ?? 0;
      return kd >= 4 && kd <= 9 && r.width > 0 && r.bottom > 0 && r.top < cssH;
    });
    for (const [el] of traceLayers) if (!visibleMatters.includes(el) || traceKind.get(el) !== stageName(el)) traceLayers.delete(el);
    const fresh = new Set<number>();
    for (const el of visibleMatters) {
      if (traceLayers.has(el)) continue;
      const taken = new Set(traceLayers.values());
      for (let l = 0; l < SCREEN_LAYER; l++) {
        if (!taken.has(l)) {
          traceLayers.set(el, l);
          traceKind.set(el, stageName(el));
          fresh.add(l);
          break;
        }
      }
    }
    // Plaques à moins d'un écran au-dessus ou de deux en dessous : leur pipeline se compile avant qu'elles n'entrent.
    let compositionProche = settings.cui.effect > 0 && !menuOpen ? CUI : 0;
    for (const s of stageEls) {
      const r = s.getBoundingClientRect();
      const kind = STAGE_KIND[stageName(s)] ?? 0;
      if (r.width > 0 && r.bottom > -cssH && r.top < cssH * 3) compositionProche |= groupeStage(s);
      if (kind >= 4 && kind <= 9 && r.width > 0 && r.bottom > 0 && r.top < cssH) {
        // Matière visible : sa couche de traces avance d'un pas.
        const layer = traceLayers.get(s) ?? -1;
        const rates = TRACE_RATES[kind - 4]!;
        const inside = pointer.inside && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
        const o = 4 + Math.max(0, layer) * 12;
        if (layer >= 0) traceData.set([fresh.has(layer) ? 2 : 1, inside ? 1 : 0, (pointer.x - r.left) / r.width, (pointer.y - r.top) / r.height], o);
        if (layer >= 0) {
          traceData.set([pvx / r.width, pvy / r.height, r.width / r.height, 0.09], o + 4);
          traceData.set(rates, o + 8);
          // Mouvement réduit : la matière répond encore à la main (le geste efface la brume, la buée, le givre), mais
          // ne se reforme plus seule : la simulation ne tourne que sous le pointeur, ou pour poser une couche neuve.
          // Hors geste, les traces restent telles quelles et le moteur peut dormir (cadence.ts).
          traceOn = traceOn || (rates[0] > 0 && (!reduced || inside || fresh.has(layer)));
        }
        if ((kind === 4 || kind === 8) && fires < MAX_FIRES) {
          const o2 = (fires * PLANE_STRIDE) / 4;
          fireData.set([r.left, r.top, r.width, r.height], o2);
          fireData.set([kind === 4 ? 0 : 1, settings.matter.intensity, WRAP_PAD, inside ? 1 : 0], o2 + 4);
          fireData.set([pointer.x, pointer.y, inside ? 1 : 0, 0], o2 + 8);
          fires++;
        }
      }
      if (settings.dom.boxes && r.bottom > 0 && r.top < cssH) boxes.push(r.left - 6, r.top - 6, r.width + 12, r.height + 12, 0.07, 0.07, 0.07, 0.7);
      if (s.dataset.glStage === "glyph" && settings.glyph.atlas && r.bottom > 0 && r.top < cssH) {
        // Seule la bande occupée de l'atlas, à l'échelle de la plaque.
        // Une fenêtre agrandie sur le coin occupé (0,6 texel par pixel CSS) :
        // réduit en entier, l'atlas de 2048 texels ne montrait que des miettes.
        const used = Math.max(0.02, text.atlasUsed);
        const aw = r.width - 24;
        const zoom = 0.6 / ATLAS_SIZE;
        const ah = Math.min(r.height - 24, (used * ATLAS_SIZE) / 0.6);
        const a = new DOMRect(r.left + 12, r.top + 12, aw, ah);
        pushPlane(a, [0, 0, Math.min(1, aw * zoom), Math.min(used, ah * zoom)], [2, 0, 0, 1], [0, 1, 0, 0], atlasBind, false);
      }
      if (si < MAX_STAGES && kind > 0 && r.bottom > 0 && r.top < cssH) {
        postData.set([r.left * dpr, r.top * dpr, r.width * dpr, r.height * dpr], STAGES_AT + si * 4);
        // Pour une matière, le type porte aussi sa couche de traces : type + 16 × couche.
        let k = kind;
        // Filtres de Paper : ceux d'un élément (data-gl-filter), ou ceux du chapitre 06 qui en viennent.
        const pf = k === 12 ? paperPack(s.dataset.glFilter ?? "", s.dataset.glFilterOpts ?? "") : k === 3 ? chapterPaper(settings.filter, r.height * dpr) : null;
        if (pf) {
          k = 12;
          postData[PFK_AT + si] = pf.id;
          postData.set(pf.data, PFX_AT + si * PAPER_FLOATS);
        }
        postData[KINDS_AT + si] = k >= 4 && k <= 9 ? k + 16 * Math.max(0, traceLayers.get(s) ?? 0) : k;
        si++;
      }
    }
    // L'anticipation attend ANTICIPER_MS après la première image : une compilation en cours quand on quitte la page
    // retarde la première peinture de la suivante (mesuré, lot 7b), et l'on quitte souvent une page tout de suite.
    if (compositionProche && now - premiereImage > ANTICIPER_MS) void demanderComposition(compositionProche);
    if (slot) device.queue.writeBuffer(planeBuf, 0, planeData, 0, (slot * PLANE_STRIDE) / 4);

    const c = settings.chain;
    const L = settings.light;
    const T = settings.trame;
    const splitX = (pointer.inside ? pointer.x : cssW / 2) * dpr;
    postData.set([w, h, dpr, reduced ? 0 : time], 0);
    postData.set([pointer.x * dpr, pointer.y * dpr, pointer.inside && !reduced ? 1 : 0, reduced ? 1 : 0], 4);
    postData.set([c.distort ? 1 : 0, c.rgb ? 1 : 0, c.trame ? 1 : 0, c.bloom ? 1 : 0], 8);
    postData.set([c.grain ? settings.grain.amp : 0, c.split ? 1 : 0, splitX, L.bloom], 12);
    postData.set([T.cell, T.gain, T.misreg, T.mix], 16);
    postData.set([PAPER[0], PAPER[1], PAPER[2], slip], 20);
    const F = settings.filter;
    postData.set([F.kind, F.size, F.amount, bend], 24);

    /* Transition : impression des chapitres */
    const P = settings.transition;
    const printOn = impressionActive();
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    let nch = 0;
    if (printOn !== encreAvec) ((encreAvec = printOn), encreGen++);
    const printEase = 1 - Math.exp(-dt * P.speed);
    for (const ch of menuOpen ? [] : document.querySelectorAll(CHAPITRES)) {
      const r = ch.getBoundingClientRect();
      let st = printDepth.get(ch);
      if (!st) {
        st = { shown: 0, target: 0 };
        printDepth.set(ch, st);
      }
      // La ligne d'impression est à une fraction réglable de la hauteur de
      // l'écran (86 % par défaut). En bas de page, rien ne peut plus monter :
      // tout ce qui est visible s'imprime.
      // data-gl-print="page" (une diapo, une section qui tient l'écran) : rien ne défile, le front parcourt toute la
      // section puis s'efface (2,5 largeurs de front plus bas), au rythme de la transition.
      const whole = (ch as HTMLElement).dataset?.glPrint === "page";
      st.target = Math.max(st.target, whole ? (r.height > 0 ? r.height + cssH * P.width * 2.6 : 0) : atBottom && r.top < cssH ? 1e6 : cssH * P.line - r.top);
      // Arrivé par une ancre au milieu d'un long chapitre : le front part du
      // haut de l'écran, pas du haut du chapitre, sinon l'écran reste vierge.
      if (st.target > -r.top) st.shown = Math.max(st.shown, -r.top - cssH * P.width);
      st.shown = Math.max(st.shown, st.shown + (st.target - st.shown) * printEase);
      // Fin de l'approche : à moins d'un demi-pixel, le front est arrivé. Sans ce pas, l'exponentielle avance encore de
      // quelques centièmes de pixel par image pendant des secondes, et le moteur ne trouve jamais le calme (cadence.ts).
      // Sans transition (mouvement réduit, style « aucun », impression coupée), le shader montre tout imprimé : la
      // profondeur rejoint sa cible d'un coup, sans approche qui ferait encore bouger les données (cadence.ts).
      if (!printOn || st.target - st.shown < 0.5) st.shown = Math.max(st.shown, st.target);
      if (nch < MAX_CHAPTERS && r.bottom > 0 && r.top < cssH) {
        postData.set([r.top * dpr, r.bottom * dpr, st.shown * dpr, 0], PRINT_AT + 4 + nch * 4);
        nch++;
        // Chapitre dont tout a été vu imprimé à cette génération : rien à remesurer (une requête, et une mesure par
        // élément, à chaque image, pour rien au repos).
        if (st.encre !== encreGen) {
          let tous = true;
          for (const el of ch.querySelectorAll<HTMLElement>(DOM_INK)) {
            const on = !printOn || el.getBoundingClientRect().top - r.top < st.shown - cssH * 0.08;
            if (el.classList.contains("is-printed") !== on) el.classList.toggle("is-printed", on);
            tous &&= on;
          }
          if (tous) st.encre = encreGen;
        }
      }
    }
    if (menuOpen && menuGL.print) {
      // Index du sommaire : l'épreuve choisie s'imprime avec la même transition.
      const mp = menuGL.print;
      postData.set([mp.top * dpr, mp.bottom * dpr, mp.depth * dpr, mp.x0 * dpr], PRINT_AT + 4);
      nch = 1;
    }
    postData.set([nch, cssH * P.width * dpr, printOn ? 1 : 0, P.style], PRINT_AT);

    /* Sommaire : feuilles en perspective */
    const sheetJobs: { offset: number; bind: GPUBindGroup }[] = [];
    if (menuOpen) {
      for (const q of menuGL.quads) {
        if (sheetJobs.length >= MAX_SHEETS) break;
        const plate = images.plates.find((p) => p.bind && p.img.src.endsWith(q.src.replace(/^\.\//, "")));
        if (!plate?.bind) continue;
        const o = (sheetJobs.length * PLANE_STRIDE) / 4;
        sheetData.set(q.m, o);
        sheetData.set([q.w, q.h, q.alpha, q.shade], o + 16);
        sheetData.set(q.photo, o + 20);
        sheetData.set(coverUV(q.photo[2], q.photo[3], plate.width, plate.height), o + 24);
        sheetData.set(q.look, o + 28);
        sheetData.set([q.misreg, 0, 0, 0], o + 32);
        sheetJobs.push({ offset: sheetJobs.length * PLANE_STRIDE, bind: plate.bind });
      }
      if (sheetJobs.length) device.queue.writeBuffer(sheetBuf, 0, sheetData, 0, (sheetJobs.length * PLANE_STRIDE) / 4);
    }
    postData.set([settings.a11y.vision, settings.a11y.fade, 0, 0], A11Y_AT);
    postData.set(casseData, CASSE_AT);
    // Désintégration : la progression avance vers sa cible en 1,6 s.
    const Du = settings.dust;
    Du.value = reduced ? Du.target : Du.value + Math.sign(Du.target - Du.value) * Math.min(Math.abs(Du.target - Du.value), dt / 1.6);
    postData.set([settings.matter.intensity, WRAP_PAD * dpr, menuOpen ? menuGL.screen : 0, Du.value], MATTER_AT);
    const sr = menuGL.screenRect;
    postData.set([sr[0] * dpr, sr[1] * dpr, sr[2] * dpr, sr[3] * dpr], SCREEN_AT);

    // Matière lentille : le centre suit le pointeur avec du retard ; elle se
    // renforce sur l'élément survolé et s'éteint ailleurs.
    let overLens = false;
    if (!menuOpen && pointer.inside) {
      for (const el of stageEls) {
        if (stageName(el) !== "lentille") continue;
        const r = el.getBoundingClientRect();
        if (pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom) overLens = true;
      }
    }
    const lk = reduced ? 1 : 1 - Math.exp(-dt * settings.lens.follow);
    lensP.x += (pointer.x - lensP.x) * lk;
    lensP.y += (pointer.y - lensP.y) * lk;
    lensP.k += ((overLens && !reduced ? 1 : 0) - lensP.k) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
    postData.set([lensP.x * dpr, lensP.y * dpr, lensP.k, settings.lens.force], LENSM_AT);

    // Papier froissé : couche d'écran des traces, qui suit le défilement.
    const C = settings.crease;
    const creaseOn = C.on && !menuOpen && !reduced;
    postData.set([creaseOn ? 1 : 0, C.depth, 0, scrollY], CREASE_AT);
    traceData[1] = 0;
    traceData[2] = SCREEN_LAYER;
    if (creaseOn) {
      creaseCarry += (dy / cssH) * TRACE_SIZE;
      const shift = Math.round(creaseCarry);
      creaseCarry -= shift;
      traceData[1] = shift;
      const o = 4 + SCREEN_LAYER * 12;
      const speed = Math.hypot(pvx, pvy);
      // Le pli vient du geste : un pointeur immobile ne froisse pas.
      const gain = 8 * Math.min(1.5, speed / 600);
      traceData.set([creaseWas ? 1 : 2, pointer.inside ? 1 : 0, pointer.x / cssW, pointer.y / cssH], o);
      traceData.set([0, 0, cssW / cssH, 0.075], o + 4);
      traceData.set([gain, C.heal, 0, 1], o + 8);
      traceOn = true;
    }
    creaseWas = creaseOn;

    // Bords déchirés : le haut de chaque élément data-gl-material="dechirure".
    let nt = 0;
    if (!menuOpen) {
      for (const el of document.querySelectorAll<HTMLElement>('[data-gl-material="dechirure"]')) {
        const r = el.getBoundingClientRect();
        if (r.top < -60 || r.top > cssH + 60 || r.width <= 0 || nt >= MAX_TEARS) continue;
        postData.set([r.top * dpr, r.left * dpr, r.right * dpr, 0], TEAR_AT + 4 + nt * 4);
        nt++;
      }
    }
    postData.set([nt, settings.tear.amp, settings.tear.react, 0], TEAR_AT);

    // Débogage : grille de mise en page (12 colonnes entre les marges, rangées de 8 px).
    const D = settings.debug;
    const gm = (D.col ? 1 : 0) | (D.row ? 2 : 0) | (D.ctr ? 4 : 0);
    if (gm) {
      const cs = getComputedStyle(document.documentElement);
      const px = (v: string, fb: number) => {
        const probe = document.createElement("div");
        probe.style.width = v;
        document.body.append(probe);
        const r = probe.getBoundingClientRect().width;
        probe.remove();
        return r || fb;
      };
      gridCache ??= { gl: px(cs.getPropertyValue("--gutter") || "16px", 16), gr: px(cs.getPropertyValue("--gutter-r") || "16px", 16), gap: px(cs.getPropertyValue("--col-gap") || "24px", 24), w: cssW };
      if (gridCache.w !== cssW) gridCache = null;
    }
    const gc = gridCache;
    postData.set(gm && gc ? [gm, gc.gl * dpr, (cssW - gc.gr) * dpr, gc.gap * dpr] : [0, 0, 0, 0], GRID_AT);
    postData.set([12, 8 * dpr, scrollY * dpr, 0], GRID_AT + 4);

    // Effets d'après Canvas UI : pointeur amorti (celui de la lentille) et ondes des clics.
    const cu = settings.cui;
    cuiAct = reduced ? 0 : Math.max(cuiAct * Math.exp(-dt * 2.5), Math.min(1, Math.abs(dy) / dt / 2600));
    postData.set([menuOpen ? 0 : cu.effect, cu.amount, cu.scale, cuiAct], CUI_AT);
    postData.set([lensP.x * dpr, lensP.y * dpr, pointer.inside && !menuOpen && !reduced ? 1 : 0, scrollY * dpr], CUI_AT + 4);
    if (cu.effect === 8) {
      // Déplacement : les poussées retombent (0,9 par image à 60 i/s).
      const k = Math.pow(0.9, dt * 60);
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const q = cuiPush[i]!;
        q.vx *= k;
        q.vy *= k;
        postData.set([q.x * dpr, q.y * dpr, q.vx * dpr, q.vy * dpr], CUI_AT + 8 + i * 4);
      }
    } else if (cu.effect === 18) {
      // Bulle : la tête rejoint le pointeur, chaque sphère rejoint la précédente ; au premier geste, tout se pose d'un coup.
      const on = pointer.inside && !menuOpen;
      if (on && cuiTrailK < 0.01) for (const q of cuiTrail) Object.assign(q, { x: pointer.x, y: pointer.y });
      cuiTrailK += ((on ? 1 : 0) - cuiTrailK) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
      const head = reduced ? 1 : 1 - Math.pow(0.5, dt * 60);
      const link = reduced ? 1 : 1 - Math.pow(0.62, dt * 60);
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const q = cuiTrail[i]!;
        const to = i ? cuiTrail[i - 1]! : pointer;
        q.x += (to.x - q.x) * (i ? link : head);
        q.y += (to.y - q.y) * (i ? link : head);
        postData.set([q.x * dpr, q.y * dpr, 1 - i * 0.085, cuiTrailK], CUI_AT + 8 + i * 4);
      }
    } else {
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const r = cuiRipples[i];
        if (r && r.t < 0) r.t = time;
        postData.set(r ? [r.x * dpr, r.y * dpr, r.t, r.s] : [0, 0, 0, 0], CUI_AT + 8 + i * 4);
      }
    }
    device.queue.writeBuffer(postBuf, 0, postData);

    const nBoxes = Math.min(MAX_BOXES, boxes.length / 8);
    nBoxesPrec = nBoxes;
    if (nBoxes) {
      boxData.set(boxes.slice(0, nBoxes * 8));
      device.queue.writeBuffer(boxBuf, 0, boxData, 0, nBoxes * 8);
    }

    // Seuil : au-dessus du papier et jamais sous le plancher (seuil-halo.ts), ou le défaut naïf pour comparaison.
    const thresh = L.naive ? [0.62, 0.0001] : seuilHalo(PAPER, L.threshold);
    for (const b of bloomUBufs.slice(0, 1)) device.queue.writeBuffer(b, 16, new Float32Array(thresh));

    /* Chapitre 04.2 : la pile de calques */
    let layersOn = false;
    const layersEl = document.querySelector<HTMLElement>('[data-gl-stage="calques"]');
    const lr = layersEl?.getBoundingClientRect();
    const plateA = images.plates.find((p) => p.img.src.includes("/plates/pont.") && p.texture);
    const plateB = images.plates.find((p) => p.img.src.includes("/plates/dunes.") && p.texture);
    if (!menuOpen && lr && lr.width > 0 && lr.bottom > 0 && lr.top < cssH && plateA?.texture && plateB?.texture) {
      if (!layersBind || layersPhotos[0] !== plateA.texture || layersPhotos[1] !== plateB.texture) {
        layersPhotos = [plateA.texture, plateB.texture];
        layersBind = device.createBindGroup({
          layout: layersLayout,
          entries: [
            { binding: 0, resource: { buffer: layersBuf } },
            { binding: 1, resource: linear },
            { binding: 2, resource: plateA.texture.createView() },
            { binding: 3, resource: plateB.texture.createView() },
          ],
        });
      }
      const Ls = settings.layers;
      const inside = pointer.inside && pointer.x >= lr.left && pointer.x <= lr.right && pointer.y >= lr.top && pointer.y <= lr.bottom;
      layersData.fill(0);
      layersData.set([lr.left, lr.top, lr.width, lr.height], 0);
      layersData.set([Ls.mask, inside ? (pointer.x - lr.left) / lr.width : 0.62, inside ? (pointer.y - lr.top) / lr.height : 0.42, 0], 4);
      layersData.set([0.78, 0.2, 0.11, 1], 8);
      Ls.order.forEach((id, i) => {
        const src = id === "glass" ? plateA : id === "flower" ? plateB : null;
        const uv = src ? coverUV(lr.width, lr.height, src.width, src.height) : [0, 0, 1, 1];
        layersData.set(uv, 12 + i * 8);
        layersData.set([Ls.mode[id], Ls.opacity[id], id === "glass" ? 0 : id === "flower" ? 1 : 2, Ls.visible[id] ? 1 : 0], 16 + i * 8);
      });
      device.queue.writeBuffer(layersBuf, 0, layersData);
      layersOn = true;
    }

    /* Encodage */
    const enc = device.createCommandEncoder({ label: "frame" });

    /* Calcul : lettres de l'ouverture, encre */
    const heroEl = hero.index >= 0 ? text.elems[hero.index]!.el : null;
    const heroBox = heroEl?.getBoundingClientRect();
    const heroOn = !menuOpen && !reduced && !!heroBox && hero.count > 0 && simBind && heroBox.bottom > -200 && heroBox.top < cssH + 200;
    if (heroOn && introStart === -2) introStart = now;
    if (heroOn && ((introStart >= 0 && now - introStart < HERO_ARRIVEE_MS) || Math.hypot(pvx, pvy) > 2 || Math.abs(velocity) > 2)) heroPerturbe = now;
    const heroSim = heroOn && now - heroPerturbe < HERO_REPOS_MS;
    const inkEl = document.querySelector<HTMLElement>('[data-gl-stage="ink"]');
    const inkBox = inkEl?.getBoundingClientRect();
    const inkOn = !menuOpen && !!inkBox && inkBox.width > 0 && inkBox.bottom > 0 && inkBox.top < cssH;
    const inkInside = inkOn && pointer.inside && pointer.x >= inkBox!.left && pointer.x <= inkBox!.right && pointer.y >= inkBox!.top && pointer.y <= inkBox!.bottom;
    if (inkOn && !reduced) {
      if (inkInside && Math.hypot(pvx, pvy) > 2) inkCalme = 0;
      else inkCalme += dt;
      const relance = inkCalme < INK_ETALE_S;
      // Relancée : presque aussitôt (le geste répond) ; étalée : un ralenti d'une seconde environ.
      inkVitesse += ((relance ? 1 : 0) - inkVitesse) * (1 - Math.exp(-dt * (relance ? 12 : 3)));
      if (!relance && inkVitesse < 0.01) inkVitesse = 0;
      if (relance && inkVitesse > 0.99) inkVitesse = 1;
    }
    const budget = budgetDecoratif();
    const bm = budgetMoteur(bloomSteps ? bloomSteps.down.length + 1 : BLOOM_LEVELS, inkCount, budget);
    const activeInkCount = bm.gouttesEncre;
    const inkAnime = inkOn && !reduced && inkVitesse > 0;
    // Une simulation fait avancer un état qui vit sur le GPU : l'empreinte des données ne le voit pas, c'est un mouvement.
    simule = heroSim || inkAnime || (inkOn && reduced && !inkPrerolled) || !!fluidPlate;
    if (inkOn && inkBox) {
      // Les uniformes de l'encre, écrits à chaque image où elle est à l'écran, scène gardée ou non : l'empreinte d'une
      // image reste la même d'une sorte d'image à l'autre.
      // Figée (étalée, ou mouvement réduit) : pas de temps qui passe, des données identiques d'une image à l'autre.
      const motionScale = reduced ? 0 : inkVitesse;
      inkTime += dt * motionScale;
      const aspect = inkBox.height / Math.max(1, inkBox.width);
      const inside = inkInside;
      inkData.set([dt * motionScale, inkTime, activeInkCount, aspect], 0);
      inkData.set([inkBox.left, inkBox.top, inkBox.width, inkBox.height], 4);
      inkData.set([(pointer.x - inkBox.left) / inkBox.width, ((pointer.y - inkBox.top) / inkBox.width), inside ? 1 : 0, settings.ink.stir], 8);
      inkData.set([pvx / inkBox.width, pvy / inkBox.width, settings.ink.flow, 2.4], 12);
      device.queue.writeBuffer(inkBuf, 0, inkData);
    }

    /*
     * Scène gardée (garderScene, cadence.ts) : au calme, une scène identique à la dernière rendue et qui ne lit pas
     * l'heure n'est pas redessinée ; l'effet final relit les textures `scene` et du bloom laissées par celle-ci.
     * L'empreinte est relevée ici : les envois que la scène lit sont faits (ceux de procBuf et fireBuf, plus bas,
     * rendent la scène animée ; ceux de simBuf et traceBuf ne se font qu'en simulation).
     */
    // PROC (plaques procédurales) et FIRE (matières qui brûlent) lisent l'heure dès qu'ils sont dessinés.
    if (procs > 0 || (fires > 0 && settings.matter.intensity > 0)) sceneAnimee = true;
    const sceneCourante: SceneRendue = { w, h, dpr, empreinte: empreinte.valeur };
    const garde = garderScene(scenePrec, {
      ...sceneCourante,
      animee: sceneAnimee,
      simule,
      traces: traceOn,
      televerse,
      miseEnPage,
      capture,
      sommaire: menuOpen,
      calme: cad.calme,
      forcee: sceneForcee,
    });
    if (garde) raisons.gardees++;
    else scenePrec = sceneCourante;

    if (!garde && (heroSim || inkOn || fluidPlate)) {
      const cp = enc.beginComputePass({ label: "calcul", timestampWrites: ts(0, "both") });
      if (heroSim && heroBox) {
        const sub = 2;
        simData.set([dt / sub, introStart < 0 ? 99 : (now - introStart) / 1000, 0, hero.count], 0);
        simData.set([pointer.x - heroBox.left, pointer.y - heroBox.top, pointer.inside ? 1 : 0, hero.first], 4);
        simData.set([pvx, pvy, Math.max(-3000, Math.min(3000, velocity)), 0], 8);
        device.queue.writeBuffer(simBuf, 0, simData);
        cp.setPipeline(simPipe);
        cp.setBindGroup(0, simBind!);
        for (let i = 0; i < sub; i++) cp.dispatchWorkgroups(Math.ceil(hero.count / 64));
      }
      if (fluidPlate) {
        const fr = fluidPlate.rect;
        const inside = pointer.inside && pointer.x >= fr.left && pointer.x <= fr.right && pointer.y >= fr.top && pointer.y <= fr.bottom;
        fluid.step(cp, {
          dt,
          photo: fluidPlate.plate,
          uv: coverUV(fr.width, fr.height, fluidPlate.plate.width, fluidPlate.plate.height),
          aspect: fr.width / Math.max(1, fr.height),
          pointer: [(pointer.x - fr.left) / fr.width, (pointer.y - fr.top) / fr.height],
          inside,
          force: [pvx / fr.width, pvy / fr.height],
          strength: settings.fluid.force,
          dry: settings.fluid.dry,
          jacobi: bm.jacobiFluide,
        });
      }
      if (inkOn && inkBox) {
        cp.setPipeline(inkSimPipe);
        cp.setBindGroup(0, inkSimBind);
        if (inkAnime) {
          cp.dispatchWorkgroups(Math.ceil(activeInkCount / 64));
        } else if (reduced && !inkPrerolled) {
          // Mouvement réduit : on laisse l'encre s'étaler une fois, hors champ,
          // puis l'image reste fixe.
          inkPrerolled = true;
          inkData[0] = 1 / 30;
          device.queue.writeBuffer(inkBuf, 0, inkData);
          for (let i = 0; i < 240; i++) cp.dispatchWorkgroups(Math.ceil(activeInkCount / 64));
        }
      }
      cp.end();
    }
    if (traceOn) {
      traceData[0] = dt;
      device.queue.writeBuffer(traceBuf, 0, traceData);
      const tp = enc.beginComputePass({ label: "traces" });
      tp.setPipeline(tracePipe);
      tp.setBindGroup(0, traceBind);
      tp.dispatchWorkgroups(TRACE_SIZE / 8, TRACE_SIZE / 8, TRACE_LAYERS);
      tp.end();
      enc.copyTextureToTexture({ texture: traceB }, { texture: traceA }, [TRACE_SIZE, TRACE_SIZE, TRACE_LAYERS]);
    }
    // Scène gardée : ni « scene » ni bloom ; leurs textures sont celles de la dernière scène rendue.
    if (!garde) {
      const scenePass = enc.beginRenderPass({
        label: "scene",
        colorAttachments: [
          { view: scene!.createView(), loadOp: "clear", storeOp: "store", clearValue: [PAPER[0], PAPER[1], PAPER[2], 1] },
        ],
        timestampWrites: ts(1, "both"),
      });
      scenePass.setBindGroup(0, frameBind);
      for (const j of jobs) {
        scenePass.setBindGroup(1, planeBind, [j.offset]);
        scenePass.setBindGroup(2, j.bind);
        if (j.shadow) {
          scenePass.setPipeline(shadowPipe);
          scenePass.draw(4);
        }
        if (j.peel) {
          // D'abord ce qui reste à plat, puis le rabat par-dessus.
          scenePass.setPipeline(peelFlatPipe);
          scenePass.draw(PEEL_X * PEEL_Y * 6);
          scenePass.setPipeline(peelCurlPipe);
          scenePass.draw(PEEL_X * PEEL_Y * 6);
          continue;
        }
        scenePass.setPipeline(j.video ? videos!.pipeline : planePipe);
        scenePass.draw(4);
      }
      if (procs) {
        device.queue.writeBuffer(procBuf, 0, procData, 0, (procs * PLANE_STRIDE) / 4);
        scenePass.setPipeline(procPipe);
        for (let i = 0; i < procs; i++) {
          scenePass.setBindGroup(1, procBind, [i * PLANE_STRIDE]);
          scenePass.draw(4);
        }
      }
      if (layersOn && layersBind) {
        scenePass.setPipeline(layersPipe);
        scenePass.setBindGroup(1, layersBind);
        scenePass.draw(4);
      }
      if (inkOn) {
        scenePass.setPipeline(inkDrawPipe);
        scenePass.setBindGroup(1, inkDrawBind);
        scenePass.draw(4, activeInkCount);
      }
      if (menuOpen) {
        for (const j of sheetJobs) {
          scenePass.setPipeline(sheetPipe);
          scenePass.setBindGroup(1, sheetBind, [j.offset]);
          scenePass.setBindGroup(2, j.bind);
          scenePass.draw(4);
        }
      }
      if (!menuOpen && glyphBind && text.glyphCount) {
        scenePass.setPipeline(glyphPipe);
        scenePass.setBindGroup(1, glyphBind);
        scenePass.draw(4, text.glyphCount);
      }
      if (fires && settings.matter.intensity > 0) {
        // Par-dessus le texte : la feuille brûle avec ce qu'elle porte.
        device.queue.writeBuffer(fireBuf, 0, fireData, 0, (fires * PLANE_STRIDE) / 4);
        scenePass.setPipeline(firePipe);
        for (let i = 0; i < fires; i++) {
          scenePass.setBindGroup(1, fireBind, [i * PLANE_STRIDE]);
          scenePass.draw(4);
        }
      }
      scenePass.end();
      verre?.dessiner(enc, scene!);

      const runStep = (s: BloomStep, group: number, edge: "start" | "end" | "both" | "none") =>
        (() => {
          const p = enc.beginRenderPass({
            colorAttachments: [{ view: s.view, loadOp: s.load, storeOp: "store", clearValue: [0, 0, 0, 1] }],
            timestampWrites: edge === "none" ? undefined : ts(group, edge),
          });
          p.setPipeline(s.pipe);
          p.setBindGroup(0, s.bind);
          p.draw(3);
          p.end();
        })();

      if (c.bloom && bloomSteps) {
        runStep(bloomSteps.pre, 2, "both");
        const nbPasses = Math.max(0, Math.min(bloomSteps.down.length, bm.niveauxBloom - 1));
        for (let i = 0; i < nbPasses; i++) {
          runStep(bloomSteps.down[i]!, 3, nbPasses === 1 ? "both" : i === 0 ? "start" : i === nbPasses - 1 ? "end" : "none");
        }
        const upStart = bloomSteps.up.length - nbPasses;
        for (let i = 0; i < nbPasses; i++) {
          runStep(bloomSteps.up[upStart + i]!, 4, nbPasses === 1 ? "both" : i === 0 ? "start" : i === nbPasses - 1 ? "end" : "none");
        }
      }
    }

    const outTex = context.getCurrentTexture();
    const out = outTex.createView();
    const post = enc.beginRenderPass({
      label: "composite",
      colorAttachments: [{ view: out, loadOp: "clear", storeOp: "store", clearValue: [PAPER[0], PAPER[1], PAPER[2], 1] }],
      timestampWrites: ts(5, "both"),
    });
    post.setPipeline(pipeComposition(postData));
    post.setBindGroup(0, postBind!);
    post.draw(3);
    if (nBoxes) {
      post.setPipeline(boxPipe);
      post.setBindGroup(0, frameBind);
      post.setBindGroup(1, boxBind);
      post.draw(4, nBoxes);
    }
    if (reduced || mqReduit.matches) slideTr.annulerBris();
    slideTr.draw(post, now, w, h, dpr);
    post.end();
    slideTr.capture(enc, outTex, now);

    let reader: (typeof readBufs)[number] | undefined;
    if (querySet && resolveBuf) {
      reader = readBufs.find((r) => !r.busy);
      if (reader) {
        enc.resolveQuerySet(querySet, 0, groups * 2, resolveBuf, 0);
        enc.copyBufferToBuffer(resolveBuf, 0, reader.buf, 0, groups * 16);
      }
    }
    // Leçon 10.2 : copie de la zone du paragraphe témoin, deux fois par seconde.
    let probeRead: { bytesPerRow: number; w: number; h: number } | null = null;
    if (!menuOpen && !contrastBusy && now - lastContrast > 500 && hooks.onContrast) {
      const probe = document.querySelector<HTMLElement>("[data-contrast-probe]");
      const pr = probe?.getBoundingClientRect();
      // On ne mesure qu'un paragraphe entièrement imprimé : sinon on lirait du
      // papier vierge et le rapport tomberait à 1:1.
      const ch = probe?.closest(".chapter");
      const st = ch ? printDepth.get(ch) : undefined;
      const printedOk = !printOn || (!!st && !!pr && st.shown >= pr.bottom - ch!.getBoundingClientRect().top);
      // Les lettres apparaissent aussi une à une : on attend la fin de leur entrée.
      const te = probe ? text.elems.find((e) => e.el === probe || e.el.contains(probe) || probe.contains(e.el)) : undefined;
      const inked = printedOk && (reduced || !te || (te.revealStart !== -1 && now - te.revealStart > 1000));
      if (pr && inked && pr.bottom > 0 && pr.top < cssH && pr.width > 0) {
        const x0 = Math.max(0, Math.floor(pr.left * dpr));
        const y0 = Math.max(0, Math.floor(pr.top * dpr));
        const x1 = Math.min(w, Math.ceil(pr.right * dpr));
        const y1 = Math.min(h, Math.ceil(pr.bottom * dpr));
        const rw = Math.min(1600, x1 - x0);
        const rh = Math.min(600, y1 - y0);
        if (rw > 8 && rh > 8) {
          const bytesPerRow = Math.ceil((rw * 4) / 256) * 256;
          const need = bytesPerRow * rh;
          if (!contrastBuf || contrastBuf.size < need) {
            contrastBuf?.destroy();
            contrastBuf = device.createBuffer({ size: need, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
          }
          enc.copyTextureToBuffer({ texture: outTex, origin: [x0, y0] }, { buffer: contrastBuf, bytesPerRow }, [rw, rh]);
          probeRead = { bytesPerRow, w: rw, h: rh };
          lastContrast = now;
        }
      }
    }
    recorder?.copy(enc, outTex);
    snapshot.copy(enc, outTex);
    device.queue.submit([enc.finish()]);
    verre?.afficher();
    if (videosDemandees) {
      const dessinees = new Set(jobs.map(j => j.video));
      for (const p of images.plates) if (p.img instanceof HTMLVideoElement) p.img.toggleAttribute("data-gl-video-active", dessinees.has(p.img));
    }
    enImage = false;
    if (televerse) raisons.televersement++;
    else if (simule || traceOn) raisons.simulation++;
    else if (empreinte.valeur !== empreintePrec) raisons.donnees++;
    empreintePrec = empreinte.valeur;
    cad.fin(empreinte.valeur, { agite: televerse || simule || traceOn || videoEnLecture, t: time });
    snapshot.after();
    if (recorder) {
      recorder.afterSubmit();
      if (recorder.done) recorder = null;
    }
    if (probeRead && contrastBuf) {
      const buf = contrastBuf;
      const pr = probeRead;
      contrastBuf = null; // pas réutilisé pendant la lecture
      contrastBusy = true;
      buf
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          hooks.onContrast?.(measureContrast(new Uint8Array(buf.getMappedRange()), pr.bytesPerRow, pr.w, pr.h, format === "bgra8unorm"));
          buf.unmap();
          contrastBuf ??= buf;
        })
        .catch(() => undefined)
        .finally(() => {
          contrastBusy = false;
        });
    }

    if (reader) {
      const r = reader;
      r.busy = true;
      r.buf
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const v = new BigInt64Array(r.buf.getMappedRange());
          for (let g = 0; g < groups; g++) {
            const d = Number(v[g * 2 + 1]! - v[g * 2]!) / 1e6;
            const valid = Number.isFinite(d) && d >= 0 && d < 1000;
            const skipped = (!c.bloom && g >= 2 && g <= 4) || (g === 0 && !heroSim && !inkOn && !fluidPlate);
            // Scène gardée : calcul, scène et bloom (groupes 0 à 4) n'ont pas tourné ; ils comptent pour 0 dans la
            // moyenne glissante (une moyenne par image, quelle que soit la sorte d'image).
            avg[g] = skipped ? 0 : garde && g <= 4 ? avg[g]! * 0.9 : valid ? avg[g]! * 0.9 + d * 0.1 : avg[g]!;
          }
          r.buf.unmap();
          r.busy = false;
        })
        .catch(() => {
          r.busy = false;
        });
    }

    cpuAvg = cpuAvg * 0.9 + (performance.now() - cpuStart) * 0.1;
    cpuComplete = cpuComplete * 0.9 + (performance.now() - cpuStart) * 0.1;
    // Scène gardée : les images suivantes peuvent être légères, la vigie guette ce qui changerait sans entrée. Une
    // mutation faite pendant cette image arrive après (rappel de l'observateur) et rend la suivante complète.
    legerPermis = garde && !motion.reduced;
    if (legerPermis !== vigieBranchee) {
      vigieBranchee = legerPermis;
      if (legerPermis) vigie.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      else vigie.disconnect();
    }
    fpsCount++;
    if (now - fpsT > 1000) {
      fps = (fpsCount * 1000) / (now - fpsT);
      fpsCount = 0;
      fpsT = now;
    }
    if (now - lastTimings > 400) {
      lastTimings = now;
      hooks.onTimings?.({ ms: [...avg], total: avg.reduce((a, b) => a + b, 0), gpu: canTime, cpu: cpuAvg, fps });
    }
    // Au calme, cadence film : l'image suivante attend sa tranche dès maintenant — un seul rappel par image, celui qui
    // la rend (sinon le rappel d'après ne servait qu'à lancer l'attente).
    if (!needLayout && !recorder && !snapshot.busy && cad.attendre(performance.now(), !motion.reduced)) attendreTranche(time);
  };

  surComposition = () => reveiller();
  relaisSansBlanc();
  // Une page dont le premier écran montre déjà un filtre, une matière ou un effet Canvas UI attend la pipeline qui les
  // a, comme avant le lot 7b : sa première image n'arrive pas sans l'effet qu'on y voit.
  {
    const premier = masqueDePage();
    if (premier & ~masqueLeger) await demanderComposition(premier);
  }
  images.collect();
  await images.visibles(400);
  raf = requestAnimationFrame(frame);
  // Recette : combien d'images le moteur a rendues, et s'il dort (et pour qui).
  {
    const w = window as unknown as { __presse?: Record<string, unknown> };
    w.__presse = Object.assign(w.__presse ?? {}, {
      moteur: () => ({
        images: rendered,
        rappels,
        dt: lastDt,
        pause: paused,
        pour: [...holds],
        // Moyennes glissantes par image (ms) ; gpu : null sans timestamp-query.
        cpu: cpuAvg,
        // Temps JS par sorte d'image (moyennes glissantes, ms) : images légères, images complètes.
        cpuLegere,
        cpuComplete,
        gpu: canTime ? avg.reduce((x, y) => x + y, 0) : null,
        cadence: { ...raisons, calme: cad.calme, dort: !raf && !attente, film: !!attente },
        // Pipelines de composition prêtes (masques, composite-plein.ts) et le masque demandé jusqu'ici (lot 7b).
        composition: { pretes: [...postPipes.keys()], voulue: compositionVoulue, manque: compositionManque },
      }),
    });
  }

  return {
    device: natif,
    canTime,
    relayout: () => {
      needLayout = true;
      reveiller();
    },
    /** Diaporama : garde l'image en cours, puis la fait partir par-dessus la suivante (style, durée en s). Changez le
     *  DOM quand la promesse est tenue. */
    annulerBris: () => slideTr.annulerBris(),
    slideTransition: (style: string, dur: number, opts?: VagueOptions) => {
      reveiller();
      return slideTr.request(style, dur, opts);
    },
    pause: (v: boolean) => {
      paused = v;
      reveiller();
    },
    /**
     * Capture vidéo du canvas à pas fixe (WebCodecs, VP9 en WebM). Pendant la
     * capture, l'horloge du moteur est virtuelle : la vidéo est fluide même si
     * la machine ne l'est pas. Les commandes DOM n'apparaissent pas : seul ce
     * que le GPU peint est enregistré.
     */
    record: (o: RecordOptions) => {
      if (recorder) return false;
      recorder = new Recorder(device, canvas, format, performance.now(), o);
      reveiller();
      return true;
    },
    stopRecording: () => recorder?.stop(),
    /** Instantané PNG de l'image suivante. */
    snapshot: (cb: (png: Blob | null) => void) => {
      snapshot.request(cb);
      reveiller();
    },
    get recording() {
      return recorder !== null;
    },
    /** Remet chaque chapitre au papier vierge : les transitions se rejouent. */
    replayPrint: () => {
      for (const ch of document.querySelectorAll(CHAPITRES)) printDepth.set(ch, { shown: 0, target: 0 });
      for (const el of document.querySelectorAll(".is-printed")) el.classList.remove("is-printed");
      reveiller();
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      clearTimeout(attente);
      clearInterval(controle);
      veille.disconnect();
      vigie.disconnect();
      for (const e of EVENTS_LEGERS) document.removeEventListener(e, finLeger, { capture: true });
      encreObs.disconnect();
      for (const e of EVENTS_REVEIL) removeEventListener(e, reveiller, { capture: true });
      document.removeEventListener("visibilitychange", reveiller);
      mqReduit.removeEventListener("change", reveiller);
      removeEventListener(PAUSE_EVENT, onHold);
      slideTr.destroy();
      removeEventListener("focusin", onFocus);
      pointeurs.abort();
      for (const el of document.querySelectorAll(".is-printed")) el.classList.remove("is-printed");
      attributsOptiques.disconnect();
      verre?.detruire();
      text.texture.destroy();
      msdfTex.destroy();
      contrastBuf?.destroy();
      fluid.destroy();
      sheetBuf.destroy();
      traceA.destroy();
      traceB.destroy();
      traceBuf.destroy();
      fireBuf.destroy();
      procBuf.destroy();
      bodyBuf.destroy();
      dropBuf.destroy();
      scene?.destroy();
      bloomTex?.destroy();
    },
  };
}

export type Engine = Awaited<ReturnType<typeof createEngine>>;

/**
 * Rapport de contraste WCAG d'une zone de texte : le papier est la luminance
 * médiane, l'encre le 1er centile (le cœur des lettres, pas leurs bords lissés).
 */
export function measureContrast(px: Uint8Array, bytesPerRow: number, w: number, h: number, bgra: boolean) {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const L: number[] = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const o = y * bytesPerRow + x * 4;
      const r = px[o + (bgra ? 2 : 0)]!;
      const g = px[o + 1]!;
      const b = px[o + (bgra ? 0 : 2)]!;
      L.push(0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b));
    }
  }
  L.sort((a, b) => a - b);
  const ink = L[Math.floor(L.length * 0.01)] ?? 0;
  const paper = L[Math.floor(L.length * 0.5)] ?? 1;
  return (paper + 0.05) / (ink + 0.05);
}

function ease(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

/* ───────────────────────── Fluide (chapitre 08.2) ───────────────────────── */

const VEL_W = 160;
const VEL_H = 120;
const DYE_W = 512;
const DYE_H = 384;
const JACOBI = 20;

type FluidStep = {
  dt: number;
  photo: { texture: GPUTexture | null };
  uv: readonly number[];
  aspect: number;
  pointer: [number, number];
  inside: boolean;
  force: [number, number];
  strength: number;
  dry: number;
  jacobi?: number;
};

async function createFluid(device: GPUDevice, sampler: GPUSampler) {
  const C = GPUShaderStage.COMPUTE;
  const tex = (w: number, h: number, format: GPUTextureFormat, label: string) =>
    device.createTexture({
      label,
      size: [w, h],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    });
  const velA = tex(VEL_W, VEL_H, "rgba16float", "vel-a");
  const velB = tex(VEL_W, VEL_H, "rgba16float", "vel-b");
  const div = tex(VEL_W, VEL_H, "r32float", "div");
  const pA = tex(VEL_W, VEL_H, "r32float", "p-a");
  const pB = tex(VEL_W, VEL_H, "r32float", "p-b");
  const dye = [tex(DYE_W, DYE_H, "rgba16float", "dye-a"), tex(DYE_W, DYE_H, "rgba16float", "dye-b")] as const;
  let cur: 0 | 1 = 0;
  let primed = false;

  const ubuf = device.createBuffer({ size: TAILLES.FluidU, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const g0Layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: C, buffer: { type: "uniform" } },
      { binding: 1, visibility: C, sampler: { type: "filtering" } },
    ],
  });
  const g0 = device.createBindGroup({
    layout: g0Layout,
    entries: [
      { binding: 0, resource: { buffer: ubuf } },
      { binding: 1, resource: sampler },
    ],
  });
  const t = (sampleType: GPUTextureSampleType = "float"): GPUBindGroupLayoutEntry["texture"] => ({ sampleType });
  const st = (format: GPUTextureFormat): GPUBindGroupLayoutEntry["storageTexture"] => ({ access: "write-only", format });
  const layout = (...entries: Omit<GPUBindGroupLayoutEntry, "binding" | "visibility">[]) =>
    device.createBindGroupLayout({ entries: entries.map((e, i) => ({ binding: i, visibility: C, ...e })) });

  const advLayout = layout({ texture: t() }, { storageTexture: st("rgba16float") });
  const divLayout = layout({ texture: t() }, { storageTexture: st("r32float") });
  const jacLayout = layout({ texture: t("unfilterable-float") }, { texture: t("unfilterable-float") }, { storageTexture: st("r32float") });
  const projLayout = layout({ texture: t("unfilterable-float") }, { texture: t() }, { storageTexture: st("rgba16float") });
  const dyeLayout = layout({ texture: t() }, { texture: t() }, { texture: t() }, { storageTexture: st("rgba16float") });

  const mod = device.createShaderModule({ label: "fluid", code: FLUID });
  const pipe = (entryPoint: string, l: GPUBindGroupLayout) =>
    device.createComputePipelineAsync({
      label: entryPoint,
      layout: device.createPipelineLayout({ bindGroupLayouts: [g0Layout, l] }),
      compute: { module: mod, entryPoint },
    });
  // Ensemble, comme les autres pipelines (lot 7b) : elles n'ont aucune raison de s'attendre l'une l'autre.
  const [advPipe, divPipe, jacPipe, projPipe, dyePipe] = await Promise.all([
    pipe("advect_vel", advLayout),
    pipe("divergence", divLayout),
    pipe("jacobi", jacLayout),
    pipe("project", projLayout),
    pipe("advect_dye", dyeLayout),
  ]);

  const bg = (l: GPUBindGroupLayout, ...res: GPUTexture[]) =>
    device.createBindGroup({ layout: l, entries: res.map((r, i) => ({ binding: i, resource: r.createView() })) });
  const advBind = bg(advLayout, velA, velB);
  const divBind = bg(divLayout, velB, div);
  const jacAB = bg(jacLayout, pA, div, pB);
  const jacBA = bg(jacLayout, pB, div, pA);
  const projBind = bg(projLayout, pA, velB, velA);
  let dyeBinds: GPUBindGroup[] | null = null;
  let dyePhoto: GPUTexture | null = null;
  const planeBinds = new Map<GPUTexture, GPUBindGroup>();
  const data = new Float32Array(TAILLES.FluidU / 4);

  return {
    /** Groupe de liaison du colorant courant, pour le dessin du plan. */
    dyeBind(images: { bindFor: (t: GPUTexture) => GPUBindGroup }) {
      const d = dye[cur];
      let b = planeBinds.get(d);
      if (!b) {
        b = images.bindFor(d);
        planeBinds.set(d, b);
      }
      return b;
    },
    step(cp: GPUComputePassEncoder, s: FluidStep) {
      if (!s.photo.texture) return;
      if (dyePhoto !== s.photo.texture) {
        dyePhoto = s.photo.texture;
        dyeBinds = [bg(dyeLayout, dye[0], velA, dyePhoto, dye[1]), bg(dyeLayout, dye[1], velA, dyePhoto, dye[0])];
        primed = false;
      }
      const dt = Math.min(1 / 30, s.dt);
      // Séchage : part de la photo d'origine réinjectée par seconde.
      const relax = primed ? 1 - Math.exp(-dt * (0.15 + s.dry * 1.6)) : 1;
      primed = true;
      data.set([dt, relax, s.aspect, 0], 0);
      data.set([s.pointer[0], s.pointer[1], s.inside ? 1 : 0, 0.07], 4);
      data.set([s.force[0], s.force[1], s.strength, 0], 8);
      data.set(s.uv, 12);
      device.queue.writeBuffer(ubuf, 0, data);
      const wg = (w: number, h: number) => [Math.ceil(w / 8), Math.ceil(h / 8)] as const;
      cp.setBindGroup(0, g0);
      cp.setPipeline(advPipe);
      cp.setBindGroup(1, advBind);
      cp.dispatchWorkgroups(...wg(VEL_W, VEL_H));
      cp.setPipeline(divPipe);
      cp.setBindGroup(1, divBind);
      cp.dispatchWorkgroups(...wg(VEL_W, VEL_H));
      cp.setPipeline(jacPipe);
      // Nombre pair d'itérations pour que la pression finale retombe dans pA (lu par project).
      const iterations = Math.max(2, Math.round((s.jacobi ?? JACOBI) / 2) * 2);
      for (let i = 0; i < iterations; i++) {
        cp.setBindGroup(1, i % 2 === 0 ? jacAB : jacBA);
        cp.dispatchWorkgroups(...wg(VEL_W, VEL_H));
      }
      cp.setPipeline(projPipe);
      cp.setBindGroup(1, projBind);
      cp.dispatchWorkgroups(...wg(VEL_W, VEL_H));
      cp.setPipeline(dyePipe);
      cp.setBindGroup(1, dyeBinds![cur]!);
      cp.dispatchWorkgroups(...wg(DYE_W, DYE_H));
      cur = cur === 0 ? 1 : 0;
    },
    destroy() {
      for (const x of [velA, velB, div, pA, pB, ...dye]) x.destroy();
      ubuf.destroy();
    },
  };
}
