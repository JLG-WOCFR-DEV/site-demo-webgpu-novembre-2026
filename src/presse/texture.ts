/**
 * Presse — « texture » : surfaces architecturales et éditoriales procédurales en WebGPU,
 * sans fichier image (papier, béton, marbre, bois, lin, cuir, métal brossé, carbone).
 *
 *   <section data-texture="beton" data-texture-echelle="1.2" data-texture-lumiere="atelier">…</section>
 *
 * Attributs :
 *   data-texture            papier (défaut), beton, marbre, bois, lin, cuir, metal-brosse, carbone ;
 *   data-texture-couleur    couleur principale #rrggbb (défaut selon la matière) ;
 *   data-texture-accent     couleur d'accent / veinage #rrggbb (défaut selon la matière) ;
 *   data-texture-echelle    finesse du motif, 0,25–4 (défaut 1 : une cellule de motif mesure `UNITE_PX` px CSS) ;
 *   data-texture-rugosite   0–1 (défaut selon la matière) ;
 *   data-texture-relief     0–1 (défaut 0,55) ;
 *   data-texture-rotation   0–360° (défaut 0) ;
 *   data-texture-graine     entier 0–9999 (défaut 42) ;
 *   data-texture-lumiere    jour | atelier (défaut) | nuit (branché sur `PROFILS_LUMIERE`).
 *
 * Sans WebGPU : dégradé CSS aux couleurs de la matière. Mouvement réduit : lumière posée (une image fixe).
 *
 * Un élément n'est monté qu'une fois, même si la page et le registre appellent tous deux `initTexture`. Le grain a la
 * même taille sur une vignette et sur une grande section : l'unité est le pixel CSS, pas la hauteur de l'élément.
 */
import { getDevice, onDeviceLost } from "../components/device.ts";
import { PROFILS_LUMIERE, type ProfilEclairage } from "../gpu/lumiere-scene.ts";

/* ───────────────────────── Préréglages & fonctions pures (testées sous Node) ───────────────────────── */

export type NomTexture =
  | "papier"
  | "beton"
  | "marbre"
  | "bois"
  | "lin"
  | "cuir"
  | "metal-brosse"
  | "carbone";

export interface PresetTexture {
  readonly id: number;
  readonly nom: string;
  readonly couleur: string;
  readonly accent: string;
  readonly rugosite: number;
  readonly metallique: number;
}

export const PRESETS_TEXTURE: Readonly<Record<NomTexture, PresetTexture>> = {
  papier: { id: 0, nom: "Papier artisanal", couleur: "#f3efe6", accent: "#ded6c5", rugosite: 0.9, metallique: 0.0 },
  beton: { id: 1, nom: "Béton brut", couleur: "#b8b5ae", accent: "#8d8a82", rugosite: 0.85, metallique: 0.05 },
  marbre: { id: 2, nom: "Marbre clair", couleur: "#f2f0ec", accent: "#9a958d", rugosite: 0.25, metallique: 0.05 },
  bois: { id: 3, nom: "Chêne", couleur: "#b68c60", accent: "#735032", rugosite: 0.68, metallique: 0.0 },
  lin: { id: 4, nom: "Tissu lin", couleur: "#e6dfd1", accent: "#bfb5a0", rugosite: 0.88, metallique: 0.0 },
  cuir: { id: 5, nom: "Cuir grainé", couleur: "#5b3b29", accent: "#362015", rugosite: 0.52, metallique: 0.05 },
  "metal-brosse": { id: 6, nom: "Métal brossé", couleur: "#c9cdd2", accent: "#848b94", rugosite: 0.34, metallique: 0.92 },
  carbone: { id: 7, nom: "Fibre de carbone", couleur: "#2a2d32", accent: "#141619", rugosite: 0.3, metallique: 0.45 },
};

export interface ReglagesTexture {
  readonly preset: NomTexture;
  readonly couleur: string;
  readonly accent: string;
  readonly echelle: number;
  readonly rugosite: number;
  readonly relief: number;
  readonly rotation: number;
  readonly graine: number;
  readonly lumiere: ProfilEclairage;
}

export const presetTextureDe = (v: string | null | undefined): NomTexture =>
  v && v in PRESETS_TEXTURE ? (v as NomTexture) : "papier";

export const lumiereTextureDe = (v: string | null | undefined): ProfilEclairage =>
  v === "jour" || v === "nuit" || v === "atelier" ? v : "atelier";

function borner(v: number, min: number, max: number, defaut: number): number {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;
}

export function hexVersRgb(hex: string, secours: string): [number, number, number] {
  const propre = /^#([0-9a-f]{6})$/i.exec(hex.trim()) ? hex.trim() : secours;
  const n = parseInt(propre.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Lit les attributs `data-texture*` d'un élément (pur, fail-closed sur valeurs invalides). */
export function lireReglagesTexture(lire: (nom: string) => string | null): ReglagesTexture {
  const preset = presetTextureDe(lire("data-texture"));
  const p = PRESETS_TEXTURE[preset];
  const couleurBrute = lire("data-texture-couleur");
  const accentBrute = lire("data-texture-accent");
  const num = (nom: string) => {
    const raw = lire(nom);
    return raw === null || raw.trim() === "" ? NaN : Number(raw);
  };
  return {
    preset,
    couleur: couleurBrute && /^#[0-9a-f]{6}$/i.test(couleurBrute.trim()) ? couleurBrute.trim() : p.couleur,
    accent: accentBrute && /^#[0-9a-f]{6}$/i.test(accentBrute.trim()) ? accentBrute.trim() : p.accent,
    echelle: borner(num("data-texture-echelle"), 0.25, 4, 1),
    rugosite: borner(num("data-texture-rugosite"), 0, 1, p.rugosite),
    relief: borner(num("data-texture-relief"), 0, 1, 0.55),
    rotation: borner(num("data-texture-rotation"), 0, 360, 0),
    graine: Math.round(borner(num("data-texture-graine"), 0, 9999, 42)),
    lumiere: lumiereTextureDe(lire("data-texture-lumiere")),
  };
}

/** Repli CSS sans WebGPU (et avant la première image) : un dégradé discret entre la couleur et la teinte moyenne. */
export function fondRepliTexture(r: ReglagesTexture): string {
  const angle = Math.round(135 + r.rotation) % 360;
  const a = hexVersRgb(r.couleur, "#ffffff");
  const b = hexVersRgb(r.accent, "#ffffff");
  const moyenne = `rgb(${a.map((v, k) => Math.round(((v + b[k]!) / 2) * 255)).join(" ")})`;
  return `linear-gradient(${angle}deg, ${r.couleur} 0%, ${moyenne} 100%)`;
}

/** Côté, en px CSS, d'une cellule de motif à l'échelle 1. C'est aussi ce que couvre la tuile exportée. */
export const UNITE_PX = 420;
/** Six `vec4f` : voir `struct Params`. */
export const FLOTTANTS_UNIFORMES = 24;

export interface VueTexture {
  /** Dimensions du rendu, en px de la texture. */
  readonly largeur: number;
  readonly hauteur: number;
  /** Pixels de la texture par pixel CSS. */
  readonly densite?: number;
  /** Position du pointeur dans la fenêtre, de 0 à 1. Au centre, la lumière est celle du profil. */
  readonly pointeur?: readonly [number, number];
  /** Rend une cellule qui se raccorde à elle-même, sur les quatre bords. */
  readonly tuile?: boolean;
}

/** Les uniformes du shader, dans l'ordre de `struct Params`. */
export function empaqueterUniformesTexture(r: ReglagesTexture, vue: VueTexture): Float32Array<ArrayBuffer> {
  const p = PRESETS_TEXTURE[r.preset];
  const prof = PROFILS_LUMIERE[r.lumiere];
  const [px, py] = vue.pointeur ?? [0.5, 0.5];
  // Une tuile ne se raccorde qu'aux quarts de tour.
  const degres = vue.tuile ? Math.round(r.rotation / 90) * 90 : r.rotation;
  return new Float32Array([
    Math.max(1, vue.largeur), Math.max(1, vue.hauteur), r.echelle, (degres * Math.PI) / 180,
    ...hexVersRgb(r.couleur, p.couleur), p.id,
    ...hexVersRgb(r.accent, p.accent), r.graine,
    r.rugosite, p.metallique, r.relief, prof.intensite,
    prof.direction.x + (px - 0.5) * 0.6, prof.direction.y + (py - 0.5) * 0.6, prof.direction.z, prof.ambiante,
    vue.tuile ? 1 : 0, UNITE_PX * (vue.densite ?? 1), 0, 0,
  ]);
}

/** Taille du rendu : la densité de l'écran, dans la limite de la carte et de quatre millions de pixels. */
export function tailleRendu(largeurCss: number, hauteurCss: number, dpr: number, coteMax: number): { largeur: number; hauteur: number; densite: number } {
  const voulue = Math.min(Math.max(0.5, dpr), 2);
  const densite = Math.min(voulue, coteMax / Math.max(largeurCss, hauteurCss, 1), Math.sqrt(4_194_304 / Math.max(1, largeurCss * hauteurCss)));
  return {
    largeur: Math.min(coteMax, Math.max(1, Math.round(largeurCss * densite))),
    hauteur: Math.min(coteMax, Math.max(1, Math.round(hauteurCss * densite))),
    densite,
  };
}

/* ───────────────────────── Shader WGSL original (8 familles procédurales) ───────────────────────── */

export const TEXTURE_WGSL = /* wgsl */ `
struct Params {
  taille: vec4f,   // largeur, hauteur, échelle, rotation (radians)
  c1: vec4f,       // rvb principal, matière
  c2: vec4f,       // rvb accent, graine
  optique: vec4f,  // rugosité, métallique, relief, intensité
  lumiere: vec4f,  // direction, ambiante
  mode: vec4f,     // tuile (0 ou 1), px de la texture par cellule de motif
};

@group(0) @binding(0) var<uniform> u: Params;

struct Sortie {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex fn vs(@builtin(vertex_index) i: u32) -> Sortie {
  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Sortie(vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), uv);
}

// Hachage entier (pcg2d) : le même grain partout, sans perte de précision loin du centre ni pour une grande graine.
fn hasard(cellule: vec2f, sel: u32) -> f32 {
  var q = bitcast<vec2u>(vec2i(cellule)) + vec2u(u32(u.c2.w) + sel, sel * 7919u);
  q = q * 1664525u + 1013904223u;
  q.x += q.y * 1664525u;
  q.y += q.x * 1664525u;
  q = q ^ (q >> vec2u(16u));
  q.x += q.y * 1664525u;
  q.y += q.x * 1664525u;
  q = q ^ (q >> vec2u(16u));
  return f32(q.x >> 8u) / 16777216.0;
}

// En tuile, le réseau boucle après une cellule de motif : « periode » est son nombre de mailles.
fn boucler(maille: vec2f, periode: vec2f) -> vec2f {
  if (u.mode.x < 0.5) { return maille; }
  return maille - floor(maille / periode) * periode;
}

fn bruit(p: vec2f, frequence: vec2f, sel: u32) -> f32 {
  let q = p * frequence;
  let i = floor(q);
  let f = q - i;
  let s = f * f * (3.0 - 2.0 * f);
  let a = hasard(boucler(i, frequence), sel);
  let b = hasard(boucler(i + vec2f(1.0, 0.0), frequence), sel);
  let c = hasard(boucler(i + vec2f(0.0, 1.0), frequence), sel);
  let d = hasard(boucler(i + vec2f(1.0, 1.0), frequence), sel);
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(p: vec2f, frequence: vec2f, sel: u32) -> f32 {
  var v = 0.0;
  var a = 0.5;
  var f = frequence;
  for (var i = 0u; i < 4u; i++) {
    v += a * bruit(p, f, sel + i);
    f *= 2.0;
    a *= 0.5;
  }
  return v / 0.9375;
}

// Distances au premier et au deuxième germe le plus proche.
fn cellules(p: vec2f, frequence: f32, sel: u32) -> vec2f {
  let q = p * frequence;
  let n = floor(q);
  let f = q - n;
  var d = vec2f(8.0);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let g = vec2f(f32(x), f32(y));
      let m = boucler(n + g, vec2f(frequence));
      let e = length(g + vec2f(hasard(m, sel), hasard(m, sel + 1u)) - f);
      if (e < d.x) { d = vec2f(e, d.x); } else if (e < d.y) { d.y = e; }
    }
  }
  return d;
}

// Hauteur et teinte (0 : accent, 1 : couleur) d'un point de la surface.
fn surface(p: vec2f, genre: u32) -> vec2f {
  if (genre == 0u) {
    // Papier : un grain fin, des nuages de pâte et quelques fibres.
    let nuage = fbm(p, vec2f(5.0), 1u);
    let grain = fbm(p, vec2f(90.0), 11u);
    let fibre = smoothstep(0.72, 0.95, bruit(p, vec2f(26.0, 150.0), 21u));
    return vec2f(grain * 0.7 + nuage * 0.3, clamp(0.45 + nuage * 0.55 + grain * 0.2 - fibre * 0.3, 0.0, 1.0));
  }
  if (genre == 1u) {
    // Béton : des taches larges, un grain minéral et des bulles éparses.
    let tache = fbm(p, vec2f(3.0), 1u);
    let grain = fbm(p, vec2f(70.0), 11u);
    let bulle = 1.0 - smoothstep(0.05, 0.17, cellules(p, 11.0, 31u).x);
    return vec2f(tache * 0.25 + grain * 0.35 - bulle * 0.9, clamp(tache * 0.9 + grain * 0.3 - bulle * 0.6, 0.0, 1.0));
  }
  if (genre == 2u) {
    // Marbre poli : des veines minces, presque sans relief.
    let trouble = fbm(p, vec2f(3.0), 1u);
    let grande = abs(sin((p.x * 2.0 + p.y + trouble * 3.2) * 3.14159265));
    let fine = abs(sin((p.x * 3.0 - p.y * 4.0 + fbm(p, vec2f(6.0), 11u) * 3.0) * 3.14159265));
    let veine = (1.0 - smoothstep(0.0, 0.32, grande)) * (0.35 + 0.65 * trouble) + (1.0 - smoothstep(0.0, 0.1, fine)) * 0.35;
    return vec2f(-veine * 0.1, clamp(0.72 + trouble * 0.4 - veine, 0.0, 1.0));
  }
  if (genre == 3u) {
    // Chêne : des cernes serrés qui ondulent, et des pores dans le fil.
    let cerne = fract(p.x * 9.0 + fbm(p, vec2f(3.0, 1.0), 1u) * 3.0);
    let bois = smoothstep(0.0, 0.75, cerne) * (1.0 - smoothstep(0.88, 1.0, cerne));
    let pore = smoothstep(0.6, 0.95, bruit(p, vec2f(210.0, 9.0), 11u));
    let fil = bruit(p, vec2f(120.0, 3.0), 21u);
    return vec2f(bois * 0.2 + fil * 0.25 - pore * 0.55, clamp(0.25 + bois * 0.55 + fil * 0.25 - pore * 0.45, 0.0, 1.0));
  }
  if (genre == 4u) {
    // Lin : une toile, un fil dessus, un fil dessous, d'épaisseur irrégulière.
    let q = p * 72.0;
    let c = vec2i(floor(q));
    let f = fract(q);
    let dessus = ((c.x + c.y) & 1) == 0;
    let epaisseur = select(bruit(p, vec2f(6.0, 72.0), 1u), bruit(p, vec2f(72.0, 6.0), 11u), dessus);
    let travers = select(f.y, f.x, dessus);
    let long = select(f.x, f.y, dessus);
    let fil = sin(travers * 3.14159265) * (0.72 + 0.28 * sin(long * 3.14159265)) * (0.6 + 0.4 * epaisseur);
    return vec2f(fil, clamp(fil * 0.75 + epaisseur * 0.4, 0.0, 1.0));
  }
  if (genre == 5u) {
    // Cuir : des grains bombés séparés par des plis.
    let d = cellules(p, 34.0, 1u);
    let grain = smoothstep(0.0, 0.42, d.y - d.x);
    let pli = fbm(p, vec2f(8.0), 11u);
    return vec2f(grain * (0.75 + pli * 0.5), clamp(grain * 0.75 + pli * 0.35, 0.0, 1.0));
  }
  if (genre == 6u) {
    // Métal brossé : des stries longues, de plusieurs finesses.
    let strie = bruit(p, vec2f(5.0, 380.0), 1u) * 0.6 + bruit(p, vec2f(3.0, 130.0), 11u) * 0.4;
    return vec2f(strie * 0.5, clamp(0.35 + strie * 0.6, 0.0, 1.0));
  }
  // Carbone : un sergé 2 × 2, chaque mèche passe sur deux autres.
  let q = p * 44.0;
  let c = vec2i(floor(q));
  let f = fract(q);
  let dessus = ((c.x + c.y) & 3) < 2;
  let travers = select(f.y, f.x, dessus);
  let meche = sin(travers * 3.14159265);
  let brin = bruit(p, select(vec2f(44.0, 440.0), vec2f(440.0, 44.0), dessus), 1u);
  return vec2f(meche * 0.8 + brin * 0.12, clamp(select(0.25, 0.75, dessus) * meche + brin * 0.25, 0.0, 1.0));
}

@fragment fn fs(v: Sortie) -> @location(0) vec4f {
  let ca = cos(u.taille.w);
  let sa = sin(u.taille.w);
  let tuile = u.mode.x > 0.5;
  // Une cellule entière en tuile ; sinon le motif part du centre, à l'échelle du pixel CSS.
  let centre = select((v.uv - 0.5) * u.taille.xy / u.mode.y * u.taille.z, v.uv, tuile);
  let p = vec2f(centre.x * ca - centre.y * sa, centre.x * sa + centre.y * ca);
  let genre = u32(u.c1.w + 0.5);

  // Pente sur un pixel CSS environ.
  let eps = select(u.taille.z, 1.0, tuile) / ${UNITE_PX}.0;
  let s0 = surface(p, genre);
  let pente = vec2f(s0.x - surface(p + vec2f(eps, 0.0), genre).x, s0.x - surface(p + vec2f(0.0, eps), genre).x);
  // La pente revient dans le repère de l'écran : la lumière ne tourne pas avec la matière.
  let penteEcran = vec2f(pente.x * ca + pente.y * sa, pente.y * ca - pente.x * sa);
  let normale = normalize(vec3f(penteEcran * u.optique.z * 3.0, 1.0));

  let versLumiere = normalize(u.lumiere.xyz);
  let diffus = max(dot(normale, versLumiere), 0.0);
  let demi = normalize(versLumiere + vec3f(0.0, 0.0, 1.0));
  let lisse = 1.0 - u.optique.x;
  let brillance = mix(6.0, 90.0, lisse * lisse);
  let reflet = pow(max(dot(normale, demi), 0.0), brillance) * mix(0.3 * lisse * lisse, 0.42, u.optique.y);

  // À plat, la surface garde la couleur choisie : l'exposition ne dépasse pas 1.
  let plat = max(1.0, u.lumiere.w + versLumiere.z * u.optique.w);
  let albedo = mix(u.c2.rgb, u.c1.rgb, s0.y);
  let couleur = albedo * (u.lumiere.w + diffus * u.optique.w) / plat + mix(vec3f(1.0), albedo, u.optique.y) * reflet * u.optique.w;
  return vec4f(clamp(couleur, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

/* ───────────────────────── Pipelines partagés et export d'une tuile ───────────────────────── */

const pipelines = new WeakMap<GPUDevice, Map<GPUTextureFormat, Promise<GPURenderPipeline>>>();

function pipelineTexture(device: GPUDevice, format: GPUTextureFormat): Promise<GPURenderPipeline> {
  let parFormat = pipelines.get(device);
  if (!parFormat) pipelines.set(device, (parFormat = new Map()));
  let p = parFormat.get(format);
  if (!p) {
    const module = device.createShaderModule({ label: "texture-surface", code: TEXTURE_WGSL });
    p = device.createRenderPipelineAsync({
      label: "texture-surface",
      layout: "auto",
      vertex: { module, entryPoint: "vs" },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
    parFormat.set(format, p);
  }
  return p;
}

function creerLiaison(device: GPUDevice, pipeline: GPURenderPipeline) {
  const tampon = device.createBuffer({ label: "texture-params", size: FLOTTANTS_UNIFORMES * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const liaison = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: tampon } }] });
  return { tampon, liaison };
}

function encoderSurface(enc: GPUCommandEncoder, pipeline: GPURenderPipeline, liaison: GPUBindGroup, vue: GPUTextureView) {
  const etape = enc.beginRenderPass({ label: "texture-surface", colorAttachments: [{ view: vue, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }] });
  etape.setPipeline(pipeline);
  etape.setBindGroup(0, liaison);
  etape.draw(3);
  etape.end();
}

/**
 * Une cellule de motif en PNG, qui se raccorde sur ses quatre bords : `background: url(tuile.png) 0 0 / <px>`, où
 * `<px>` vaut `UNITE_PX / échelle`. Rendue hors écran : la toile d'une page est vide dès que son image est affichée,
 * la relire donne un PNG transparent.
 */
export async function exporterTuileTexture(r: ReglagesTexture, cote = 1024): Promise<Blob> {
  const taille = Math.max(64, Math.min(2048, Math.round(cote / 64) * 64));
  const device = await getDevice();
  const pipeline = await pipelineTexture(device, "rgba8unorm");
  const { tampon, liaison } = creerLiaison(device, pipeline);
  const texture = device.createTexture({ label: "texture-tuile", size: [taille, taille], format: "rgba8unorm", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const lecture = device.createBuffer({ label: "texture-lecture", size: taille * taille * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  try {
    device.queue.writeBuffer(tampon, 0, empaqueterUniformesTexture(r, { largeur: taille, hauteur: taille, tuile: true }));
    const enc = device.createCommandEncoder();
    encoderSurface(enc, pipeline, liaison, texture.createView());
    enc.copyTextureToBuffer({ texture }, { buffer: lecture, bytesPerRow: taille * 4 }, [taille, taille]);
    device.queue.submit([enc.finish()]);
    await lecture.mapAsync(GPUMapMode.READ);
    const image = new ImageData(new Uint8ClampedArray(lecture.getMappedRange().slice(0)), taille, taille);
    const toile = document.createElement("canvas");
    toile.width = toile.height = taille;
    toile.getContext("2d")!.putImageData(image, 0, 0);
    return await new Promise<Blob>((ok, ko) => toile.toBlob((b) => (b ? ok(b) : ko(new Error("encodage PNG impossible"))), "image/png"));
  } finally {
    tampon.destroy();
    texture.destroy();
    lecture.destroy();
  }
}

/* ───────────────────────── Montage dans la page ───────────────────────── */

const SEL = "[data-texture]";
const ATTRIBUTS = [
  "data-texture",
  "data-texture-couleur",
  "data-texture-accent",
  "data-texture-echelle",
  "data-texture-rugosite",
  "data-texture-relief",
  "data-texture-rotation",
  "data-texture-graine",
  "data-texture-lumiere",
];

interface ItemTexture {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  /** Les styles en ligne d'avant le montage, rendus au démontage. */
  readonly avant: { backgroundImage: string; position: string; isolation: string };
  reglages: ReglagesTexture;
  /** Un tampon par surface : écrits dans un tampon commun, les réglages de la dernière s'appliqueraient à toutes. */
  gpu?: { ctx: GPUCanvasContext; tampon: GPUBuffer; liaison: GPUBindGroup };
  visible: boolean;
  sale: boolean;
}

const racines = new Map<symbol, ParentNode>();
const items = new Map<HTMLElement, ItemTexture>();
let arreter: (() => void) | undefined;
let observer: { io: IntersectionObserver; ro: ResizeObserver; mo: MutationObserver } | undefined;
let gpu: { device: GPUDevice; pipeline: GPURenderPipeline; format: GPUTextureFormat } | undefined;
let image = 0;
let pointeur: [number, number] = [0.5, 0.5];

function planifier() {
  if (!image && gpu) image = requestAnimationFrame(dessiner);
}

function dessiner() {
  image = 0;
  if (!gpu) return;
  const { device, pipeline, format } = gpu;
  const enc = device.createCommandEncoder();
  let travail = false;
  for (const it of items.values()) {
    if (!it.visible || !it.sale) continue;
    const largeurCss = it.canvas.clientWidth;
    const hauteurCss = it.canvas.clientHeight;
    if (largeurCss < 1 || hauteurCss < 1) continue;
    const { largeur, hauteur, densite } = tailleRendu(largeurCss, hauteurCss, devicePixelRatio || 1, device.limits.maxTextureDimension2D);
    if (it.canvas.width !== largeur) it.canvas.width = largeur;
    if (it.canvas.height !== hauteur) it.canvas.height = hauteur;
    if (!it.gpu) {
      const ctx = it.canvas.getContext("webgpu");
      if (!ctx) continue;
      ctx.configure({ device, format, alphaMode: "opaque" });
      it.gpu = { ctx, ...creerLiaison(device, pipeline) };
    }
    device.queue.writeBuffer(it.gpu.tampon, 0, empaqueterUniformesTexture(it.reglages, { largeur, hauteur, densite, pointeur }));
    encoderSurface(enc, pipeline, it.gpu.liaison, it.gpu.ctx.getCurrentTexture().createView());
    it.canvas.style.visibility = "";
    it.sale = false;
    travail = true;
  }
  if (travail) device.queue.submit([enc.finish()]);
}

function monter(el: HTMLElement) {
  if (items.has(el) || !observer) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.textureCanvas = "";
  // Cachée jusqu'à la première image : le dégradé de repli reste visible.
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;border-radius:inherit;visibility:hidden";
  const { backgroundImage, position, isolation } = el.style;
  const it: ItemTexture = { el, canvas, avant: { backgroundImage, position, isolation }, reglages: lireReglagesTexture((n) => el.getAttribute(n)), visible: false, sale: true };
  items.set(el, it);
  el.style.backgroundImage = fondRepliTexture(it.reglages);
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  el.style.isolation = "isolate";
  el.prepend(canvas);
  observer.io.observe(el);
  observer.ro.observe(el);
}

function demonter(el: HTMLElement) {
  const it = items.get(el);
  if (!it) return;
  items.delete(el);
  observer?.io.unobserve(el);
  observer?.ro.unobserve(el);
  it.gpu?.tampon.destroy();
  it.canvas.remove();
  Object.assign(el.style, it.avant);
}

/** Monte ce qui doit l'être, démonte le reste : le même calcul à l'arrivée, au changement et au départ d'un élément. */
function accorder() {
  const voulus = new Set<HTMLElement>();
  for (const r of racines.values()) {
    if (r instanceof HTMLElement && r.matches(SEL) && r.isConnected) voulus.add(r);
    for (const el of r.querySelectorAll<HTMLElement>(SEL)) voulus.add(el);
  }
  for (const el of [...items.keys()]) if (!voulus.has(el)) demonter(el);
  for (const el of voulus) monter(el);
}

async function monterGpu() {
  if (!navigator.gpu) return;
  try {
    const device = await getDevice();
    const format = navigator.gpu.getPreferredCanvasFormat();
    const pipeline = await pipelineTexture(device, format);
    if (!arreter) return;
    gpu = { device, pipeline, format };
    for (const it of items.values()) it.sale = true;
    planifier();
  } catch (e) {
    console.warn("[presse] texture : rendu WebGPU indisponible, le dégradé CSS reste en place.", e);
  }
}

function demarrer() {
  const reduit = matchMedia("(prefers-reduced-motion: reduce)");
  const salir = (el: Element) => {
    const it = items.get(el as HTMLElement);
    if (it) it.sale = true;
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const it = items.get(e.target as HTMLElement);
      if (it) it.visible = e.isIntersecting;
    }
    planifier();
  }, { rootMargin: "80px" });
  const ro = new ResizeObserver((es) => {
    for (const e of es) salir(e.target);
    planifier();
  });
  const mo = new MutationObserver((ms) => {
    let structure = false;
    for (const m of ms) {
      const it = m.type === "attributes" ? items.get(m.target as HTMLElement) : undefined;
      if (it && it.el.matches(SEL)) {
        it.reglages = lireReglagesTexture((n) => it.el.getAttribute(n));
        it.el.style.backgroundImage = fondRepliTexture(it.reglages);
        it.sale = true;
      } else if (m.type === "attributes" || [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1)) structure = true;
    }
    if (structure) accorder();
    planifier();
  });
  observer = { io, ro, mo };
  const surPointeur = (e: PointerEvent) => {
    if (reduit.matches) return;
    pointeur = [e.clientX / Math.max(1, innerWidth), e.clientY / Math.max(1, innerHeight)];
    for (const it of items.values()) it.sale = true;
    planifier();
  };
  addEventListener("pointermove", surPointeur, { passive: true });
  const finPerte = onDeviceLost(() => {
    gpu = undefined;
    for (const it of items.values()) {
      it.gpu = undefined;
      it.canvas.style.visibility = "hidden";
    }
    void monterGpu();
  });
  arreter = () => {
    arreter = undefined;
    io.disconnect();
    ro.disconnect();
    mo.disconnect();
    removeEventListener("pointermove", surPointeur);
    finPerte();
    cancelAnimationFrame(image);
    image = 0;
    gpu = undefined;
    observer = undefined;
  };
  void monterGpu();
}

function observerRacines() {
  observer?.mo.disconnect();
  for (const r of racines.values()) observer?.mo.observe(r as Node, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRIBUTS });
}

/** Arme ce qui est dans `racine` et ce qui y arrive ; rend de quoi désarmer. Plusieurs appels se partagent les éléments. */
export function initTexture(racine: ParentNode = document): () => void {
  const cle = Symbol("texture");
  racines.set(cle, racine);
  if (!arreter) demarrer();
  observerRacines();
  accorder();
  planifier();
  return () => {
    if (!racines.delete(cle)) return;
    accorder();
    if (racines.size) observerRacines();
    else arreter?.();
  };
}
