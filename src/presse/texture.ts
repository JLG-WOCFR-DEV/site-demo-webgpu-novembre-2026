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
 *   data-texture-echelle    0,25–4 (défaut 1) ;
 *   data-texture-rugosite   0–1 (défaut selon la matière) ;
 *   data-texture-relief     0–1 (défaut 0,55) ;
 *   data-texture-rotation   0–360° (défaut 0) ;
 *   data-texture-graine     entier 0–9999 (défaut 42) ;
 *   data-texture-lumiere    jour | atelier (défaut) | nuit (branché sur `PROFILS_LUMIERE`).
 *
 * Sans WebGPU : dégradé CSS aux couleurs de la matière. Mouvement réduit : lumière posée (une image fixe).
 * Chaque ressource GPU et écouteur est libéré proprement au démontage et à la perte d'appareil.
 */
import { getDevice, onDeviceLost } from "../components/device.ts";
import { PROFILS_LUMIERE, type ProfilEclairage } from "../gpu/lumiere-scene.ts";
import { creerRegistreObligations } from "../vitrine/obligation.ts";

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

/** Repli CSS statique garanti sans WebGPU. */
export function fondRepliTexture(r: ReglagesTexture): string {
  const angle = Math.round(135 + r.rotation) % 360;
  return `linear-gradient(${angle}deg, ${r.couleur} 0%, ${r.accent} 100%)`;
}

/** Empaquette les uniformes (16 floats = 64 octets) pour le shader WGSL. */
export function empaqueterUniformesTexture(
  r: ReglagesTexture,
  largeur: number,
  hauteur: number,
  pointeur: readonly [number, number] = [0.5, 0.5],
): Float32Array {
  const p = PRESETS_TEXTURE[r.preset];
  const prof = PROFILS_LUMIERE[r.lumiere];
  const c1 = hexVersRgb(r.couleur, p.couleur);
  const c2 = hexVersRgb(r.accent, p.accent);
  const rad = (r.rotation * Math.PI) / 180;
  const out = new Float32Array(16);
  // vec4 taille : largeur, hauteur, echelle, rotationRad
  out[0] = Math.max(1, largeur);
  out[1] = Math.max(1, hauteur);
  out[2] = r.echelle;
  out[3] = rad;
  // vec4 couleur1 : r, g, b, presetId
  out[4] = c1[0];
  out[5] = c1[1];
  out[6] = c1[2];
  out[7] = p.id;
  // vec4 couleur2 : r, g, b, graine
  out[8] = c2[0];
  out[9] = c2[1];
  out[10] = c2[2];
  out[11] = r.graine;
  // vec4 optique : rugosite, metallique, relief, intensiteLumiere
  out[12] = r.rugosite;
  out[13] = p.metallique;
  out[14] = r.relief;
  out[15] = prof.intensite + (pointeur[0] - 0.5) * 0.001;
  return out;
}

/* ───────────────────────── Shader WGSL original (8 familles procédurales) ───────────────────────── */

export const TEXTURE_WGSL = /* wgsl */ `
struct Params {
  taille: vec4f,   // w, h, echelle, rotation
  c1: vec4f,       // rgb principal, presetId
  c2: vec4f,       // rgb accent, graine
  optique: vec4f,  // rugosite, metallique, relief, intensite
  lumiere: vec4f,  // dir.x, dir.y, dir.z, ambiante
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

fn hash21(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21) + u.c2.w * 0.0137);
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}

fn bruit(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(p: vec2f) -> f32 {
  var v = 0.0;
  var a = 0.5;
  var q = p;
  for (var i = 0; i < 4; i++) {
    v += a * bruit(q);
    q = q * 2.03 + vec2f(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

fn voronoi(p: vec2f) -> f32 {
  let n = floor(p);
  let f = fract(p);
  var md = 8.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let g = vec2f(f32(x), f32(y));
      let o = vec2f(hash21(n + g), hash21(n + g + 19.3));
      let d = length(g + o - f);
      md = min(md, d);
    }
  }
  return md;
}

// Champ de hauteur [0, 1] selon la famille de surface (0..7).
fn hauteurSurface(p: vec2f, genre: u32) -> f32 {
  if (genre == 0u) {
    // Papier artisanal : fibres fines + grain doux
    return clamp(fbm(p * 14.0) * 0.65 + bruit(p * vec2f(64.0, 18.0)) * 0.35, 0.0, 1.0);
  }
  if (genre == 1u) {
    // Béton brut : granulosité minérale + micro-pores
    let base = fbm(p * 6.0);
    let pores = smoothstep(0.74, 0.92, bruit(p * 28.0)) * 0.35;
    return clamp(base - pores, 0.0, 1.0);
  }
  if (genre == 2u) {
    // Marbre clair : veines sinusoïdales perturbées
    let w = fbm(p * 3.5) * 4.5;
    let veine = abs(sin((p.x * 2.2 + p.y * 1.1 + w) * 3.14159));
    return smoothstep(0.05, 0.85, pow(veine, 0.45));
  }
  if (genre == 3u) {
    // Chêne : cernes étirés + fibres
    let q = vec2f(p.x * 9.0, p.y * 1.6);
    let cernes = sin((q.x + fbm(q * 0.8) * 3.2) * 3.14159) * 0.5 + 0.5;
    return mix(cernes, bruit(p * vec2f(90.0, 6.0)), 0.25);
  }
  if (genre == 4u) {
    // Tissu lin : chaîne et trame
    let trameX = sin(p.x * 110.0 + bruit(p * 12.0) * 1.5) * 0.5 + 0.5;
    let trameY = sin(p.y * 110.0 + bruit(p * 12.0 + 5.0) * 1.5) * 0.5 + 0.5;
    return mix(trameX, trameY, 0.5) * 0.85 + fbm(p * 8.0) * 0.15;
  }
  if (genre == 5u) {
    // Cuir grainé : cellules souples
    return clamp(1.0 - voronoi(p * 16.0) * 1.15 + fbm(p * 10.0) * 0.2, 0.0, 1.0);
  }
  if (genre == 6u) {
    // Métal brossé : stries anisotropes
    return clamp(bruit(p * vec2f(12.0, 180.0)) * 0.75 + fbm(p * vec2f(4.0, 48.0)) * 0.25, 0.0, 1.0);
  }
  // 7u : Fibre de carbone (sergé diagonal 2x2)
  let c = floor(p * 36.0);
  let f = fract(p * 36.0);
  let motif = (u32(c.x) + u32(c.y)) & 3u;
  let sens = select(f.y, f.x, motif < 2u);
  return 0.25 + 0.75 * sin(sens * 3.14159);
}

@fragment fn fs(v: Sortie) -> @location(0) vec4f {
  let ratio = u.taille.x / max(u.taille.y, 1.0);
  let centre = (v.uv - 0.5) * vec2f(ratio, 1.0);
  let ca = cos(u.taille.w);
  let sa = sin(u.taille.w);
  let p = vec2f(centre.x * ca - centre.y * sa, centre.x * sa + centre.y * ca) * u.taille.z;
  let genre = u32(u.c1.w + 0.5);

  let h0 = hauteurSurface(p, genre);
  let eps = 0.0025 * u.taille.z;
  let hx = hauteurSurface(p + vec2f(eps, 0.0), genre);
  let hy = hauteurSurface(p + vec2f(0.0, eps), genre);
  let force = u.optique.z * 2.4;
  let normale = normalize(vec3f((h0 - hx) * force, (h0 - hy) * force, 0.18));

  let ldir = normalize(u.lumiere.xyz);
  let diffus = max(dot(normale, ldir), 0.0);
  let demi = normalize(ldir + vec3f(0.0, 0.0, 1.0));
  let brillance = mix(96.0, 8.0, u.optique.x);
  let spec = pow(max(dot(normale, demi), 0.0), brillance) * (0.15 + 0.85 * u.optique.y);

  let albedo = mix(u.c2.rgb, u.c1.rgb, h0);
  let eclaire = albedo * (u.lumiere.w + diffus * u.optique.w) + vec3f(spec * u.optique.w);
  return vec4f(clamp(eclaire, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

/* ───────────────────────── Export PNG tuilable (Studio / repli statique) ───────────────────────── */

export function exporterTexturePng(canvas: HTMLCanvasElement): string | null {
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/* ───────────────────────── Runtime DOM + WebGPU ───────────────────────── */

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
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: GPUCanvasContext | null;
  reglages: ReglagesTexture;
  visible: boolean;
  sale: boolean;
}

export function initTexture(racine: ParentNode = document): () => void {
  const obligations = creerRegistreObligations<string>();
  const items = new Map<HTMLElement, ItemTexture>();
  const reduit = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pointeur: [number, number] = [0.5, 0.5];
  let detruit = false;
  let rafId = 0;

  let device: GPUDevice | null = null;
  let pipeline: GPURenderPipeline | null = null;
  let tampon: GPUBuffer | null = null;
  let liaison: GPUBindGroup | null = null;
  let format: GPUTextureFormat = "bgra8unorm";

  function lireEl(el: HTMLElement): ReglagesTexture {
    return lireReglagesTexture((nom) => el.getAttribute(nom));
  }

  function poserRepli(el: HTMLElement, r: ReglagesTexture) {
    el.style.backgroundImage = fondRepliTexture(r);
  }

  function armerElement(el: HTMLElement) {
    if (items.has(el)) return;
    const reglages = lireEl(el);
    poserRepli(el, reglages);
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    el.style.isolation = "isolate";

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.textureCanvas = "";
    Object.assign(canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
      zIndex: "-1",
      borderRadius: "inherit",
    });
    el.prepend(canvas);

    const item: ItemTexture = { el, canvas, ctx: null, reglages, visible: true, sale: true };
    items.set(el, item);
    io?.observe(el);
    ro?.observe(el);
    planifier();
  }

  function desarmerElement(el: HTMLElement) {
    const item = items.get(el);
    if (!item) return;
    io?.unobserve(el);
    ro?.unobserve(el);
    item.canvas.remove();
    items.delete(el);
  }

  const io =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          for (const e of entries) {
            const it = items.get(e.target as HTMLElement);
            if (it) {
              it.visible = e.isIntersecting;
              if (it.visible) {
                it.sale = true;
                planifier();
              }
            }
          }
        })
      : null;
  if (io) obligations.acquerir("io", () => io.disconnect());

  const ro =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          for (const e of entries) {
            const it = items.get(e.target as HTMLElement);
            if (it) {
              it.sale = true;
              planifier();
            }
          }
        })
      : null;
  if (ro) obligations.acquerir("ro", () => ro.disconnect());

  const mo =
    typeof MutationObserver === "function"
      ? new MutationObserver((muts) => {
          for (const m of muts) {
            if (m.type === "attributes" && m.target instanceof HTMLElement) {
              const it = items.get(m.target);
              if (it) {
                it.reglages = lireEl(m.target);
                poserRepli(m.target, it.reglages);
                it.sale = true;
                planifier();
              }
            } else if (m.type === "childList") {
              for (const n of m.addedNodes) {
                if (n instanceof HTMLElement) {
                  if (n.matches("[data-texture]")) armerElement(n);
                  for (const sub of n.querySelectorAll<HTMLElement>("[data-texture]")) armerElement(sub);
                }
              }
              for (const n of m.removedNodes) {
                if (n instanceof HTMLElement) {
                  if (items.has(n)) desarmerElement(n);
                  for (const sub of n.querySelectorAll<HTMLElement>("[data-texture]")) desarmerElement(sub);
                }
              }
            }
          }
        })
      : null;
  if (mo && racine instanceof Node) {
    mo.observe(racine, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRIBUTS });
    obligations.acquerir("mo", () => mo.disconnect());
  }

  if (!reduit) {
    const surMove = (ev: PointerEvent) => {
      pointeur = [
        ev.clientX / Math.max(1, window.innerWidth),
        ev.clientY / Math.max(1, window.innerHeight),
      ];
      for (const it of items.values()) if (it.visible) it.sale = true;
      planifier();
    };
    window.addEventListener("pointermove", surMove, { passive: true });
    obligations.acquerir("pointeur", () => window.removeEventListener("pointermove", surMove));
  }

  function planifier() {
    if (detruit || rafId || !device || !pipeline || !tampon || !liaison) return;
    rafId = requestAnimationFrame(dessiner);
  }

  function dessiner() {
    rafId = 0;
    if (detruit || !device || !pipeline || !tampon || !liaison) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const enc = device.createCommandEncoder();
    let travail = false;

    for (const it of items.values()) {
      if (!it.visible || !it.sale) continue;
      const r = it.el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (it.canvas.width !== w || it.canvas.height !== h) {
        it.canvas.width = w;
        it.canvas.height = h;
      }
      if (!it.ctx) {
        it.ctx = it.canvas.getContext("webgpu");
        it.ctx?.configure({ device, format, alphaMode: "opaque" });
      }
      if (!it.ctx) continue;

      const prof = PROFILS_LUMIERE[it.reglages.lumiere];
      const base = empaqueterUniformesTexture(it.reglages, w, h, pointeur);
      const buf = new Float32Array(20);
      buf.set(base, 0);
      buf[16] = prof.direction.x + (reduit ? 0 : (pointeur[0] - 0.5) * 0.6);
      buf[17] = prof.direction.y + (reduit ? 0 : (pointeur[1] - 0.5) * 0.6);
      buf[18] = prof.direction.z;
      buf[19] = prof.ambiante;
      device.queue.writeBuffer(tampon, 0, buf);

      const vue = it.ctx.getCurrentTexture().createView();
      const etape = enc.beginRenderPass({
        label: "texture-surface",
        colorAttachments: [{ view: vue, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }],
      });
      etape.setPipeline(pipeline);
      etape.setBindGroup(0, liaison);
      etape.draw(3);
      etape.end();
      it.sale = false;
      travail = true;
    }

    if (travail) device.queue.submit([enc.finish()]);
  }

  for (const el of racine.querySelectorAll<HTMLElement>("[data-texture]")) armerElement(el);

  async function monterGpu() {
    const dev = await getDevice();
    if (!dev || detruit) return;
    device = dev;
    format = navigator.gpu.getPreferredCanvasFormat();
    const mod = dev.createShaderModule({ label: "texture-surface", code: TEXTURE_WGSL });
    pipeline = await dev.createRenderPipelineAsync({
      label: "texture-surface",
      layout: "auto",
      vertex: { module: mod, entryPoint: "vs" },
      fragment: { module: mod, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
    if (detruit) return;
    tampon = dev.createBuffer({ label: "texture-params", size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    liaison = dev.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: tampon } }],
    });
    obligations.acquerir("tampon-gpu", () => tampon?.destroy());
    for (const it of items.values()) {
      it.ctx = null;
      it.sale = true;
    }
    planifier();
  }

  void monterGpu().catch(() => {});
  const stopLost = onDeviceLost(() => {
    obligations.liberer("tampon-gpu", "perte-gpu");
    device = null;
    pipeline = null;
    tampon = null;
    liaison = null;
    for (const it of items.values()) it.ctx = null;
    if (!detruit) void monterGpu().catch(() => {});
  });
  obligations.acquerir("device-lost", stopLost);

  return () => {
    detruit = true;
    if (rafId) cancelAnimationFrame(rafId);
    for (const el of [...items.keys()]) desarmerElement(el);
    obligations.toutLiberer("detruire");
  };
}
