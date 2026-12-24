/// <reference path="../types.d.ts" />
import TinySDF from "@mapbox/tiny-sdf";
import { clockNow } from "./recorder.ts";
import { cleTitre, SANS_LETTRES, vouloir, type AtlasTitres, type LettresVoulues } from "./atlas-titres.ts";
import { placeGlyph, ShelfPacker, largeurPolice, stretchKeyword, tierFor, type SdfMetrics } from "./atlas.ts";
import { TAILLES } from "./tampons.ts";
import { parTranches } from "../presse/tranches.ts";

/**
 * Le texte GPU, lu sur le DOM.
 *
 * - L'atlas : chaque (fonte, palier, caractère) est dessiné une fois par
 *   TinySDF dans une texture r8 partagée.
 * - Le placement : pour chaque caractère d'un élément [data-gl-text], un
 *   Range donne la boîte que le navigateur lui a réellement attribuée
 *   (crénage, approche, retours à la ligne compris). La ligne de base vaut
 *   haut de la boîte + jambage supérieur de la fonte.
 *
 * Les positions sont stockées relativement à la boîte de l'élément : chaque
 * frame ne relit que cette boîte, pas chaque lettre.
 */

export const ATLAS_SIZE = 2048;
/** Octets par glyphe dans le storage buffer (voir struct Glyph en WGSL). */
export const GLYPH_STRIDE = TAILLES.Glyph;
/** Durée d'un morphing de texte (ms). */
export const MORPH_MS = 1150;

/**
 * Atlas SDF précalculé à la construction (tools/bake.mjs) : une texture r8 et,
 * par clé « fonte|palier|caractère », [x, y, l, h, glyphTop, glyphLeft, buffer, fontSize].
 */
export type BakedAtlas = { width: number; height: number; glyphs: Record<string, [number, number, number, number, number, number, number, number]> };
/** Glyphe dessiné à l'exécution, consigné en mode « presse-bake » pour être précalculé. */
export type BakeGlyph = { key: string; m: [number, number, number, number, number, number]; data: number[] };

/** Glyphe tel qu'émis, gardé pour le morphing de l'élément au prochain changement de texte. */
type MorphGlyph = { ch: string; f: number[]; color: number };
export const ELEM_STRIDE = TAILLES.Elem;

type AtlasEntry = SdfMetrics & { u0: number; v0: number; u1: number; v1: number };

/** Typographie cinétique (D6) : data-gl-kinetic. */
export const KINETIC = ["", "respire", "vitesse", "contour", "vague"];
/**
 * Révélations du texte (data-gl-reveal sur un bloc data-gl-text), d'après la vidéo d'Aristide Benoist (novembre 2026) :
 *   lignes   chaque ligne monte de sous sa propre ligne de base, masquée, l'une après l'autre ;
 *   erosion  chaque ligne se dépose par un bruit qui la ronge de gauche à droite (fragments, bords mangés).
 */
export const TEXT_REVEALS = ["", "lignes", "erosion"];

/** Un nœud de texte et le style qui le dessine. */
type Morceau = { node: Text; size: number; tier: ReturnType<typeof tierFor>; weight: string; style: string; stretch: string; family: string; color: number; upper: boolean; cle: string | null };
/** Les lettres mesurées d'un élément [data-gl-text] : dix nombres par lettre (place, atlas, rang, échelle), et sa couleur. */
type Bloc = {
  empreinte: string;
  /** Les planches de titres présentes à la mesure. */
  version: number;
  f: number[];
  couleurs: number[];
  lettres: string[];
  manque: [cle: string, lettre: string][];
  titres: number;
};

export type TextElem = {
  el: HTMLElement;
  fx: number;
  /** Mode cinétique (0 aucun, 1 respire, 2 vitesse, 3 contour, 4 vague). */
  kin: number;
  count: number;
  first: number;
  revealStart: number;
  /** Révélation (0 encre, 1 lignes, 2 érosion), hauteur de ligne (px) et nombre de lignes. */
  rv: number;
  lh: number;
  lines: number;
  /** Largeur de la boîte à la mise en page : une boîte agrandie en CSS (scale) agrandit ses lettres d'autant. */
  w0: number;
};

export class TextLayer {
  readonly texture: GPUTexture;
  private packer = new ShelfPacker(ATLAS_SIZE, ATLAS_SIZE, 2);
  private entries = new Map<string, AtlasEntry | null>();
  private sdfs = new Map<string, TinySDF>();
  private ascents = new Map<string, number>();
  private blocs = new WeakMap<HTMLElement, Bloc>();
  private measureCtx = document.createElement("canvas").getContext("2d")!;
  /** L'atlas des titres et ses planches déjà en texture. */
  titres: AtlasTitres | null = null;
  /** Les lettres de titre dessinées en SDF simple par la dernière mise en page, faute de planche. */
  readonly manquantes: LettresVoulues = new Map();
  msdfGlyphs = 0;
  glyphData = new ArrayBuffer(0);
  glyphCount = 0;
  elems: TextElem[] = [];
  atlasGlyphs = 0;

  /** Glyphes repris de l'atlas précalculé (le reste est dessiné à l'exécution). */
  bakedGlyphs = 0;
  /** Mode construction : ?presse-bake dans l'URL ; chaque glyphe dessiné est consigné. */
  bakeLog: BakeGlyph[] | null = new URLSearchParams(location.search).has("presse-bake") ? [] : null;

  /** Charge l'atlas précalculé en haut de la texture ; ses glyphes ne seront plus dessinés au démarrage. */
  useBaked(meta: BakedAtlas, pixels: Uint8Array) {
    if (this.bakeLog || meta.width > ATLAS_SIZE || meta.height > ATLAS_SIZE) return;
    this.device.queue.writeTexture({ texture: this.texture }, pixels, { bytesPerRow: meta.width }, [meta.width, meta.height]);
    this.packer.reserve(meta.height);
    for (const [key, [x, y, w, h, glyphTop, glyphLeft, buffer, fontSize]] of Object.entries(meta.glyphs)) {
      this.entries.set(key, {
        width: w,
        height: h,
        glyphTop,
        glyphLeft,
        buffer,
        fontSize,
        u0: x / ATLAS_SIZE,
        v0: y / ATLAS_SIZE,
        u1: (x + w) / ATLAS_SIZE,
        v1: (y + h) / ATLAS_SIZE,
      });
    }
    this.bakedGlyphs = Object.keys(meta.glyphs).length;
  }

  get atlasUsed() {
    return this.packer.used;
  }

  private device: GPUDevice;

  constructor(device: GPUDevice) {
    this.device = device;
    this.texture = device.createTexture({
      label: "atlas-sdf",
      size: [ATLAS_SIZE, ATLAS_SIZE],
      format: "r8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
  }

  private sdfFor(font: string, tier: ReturnType<typeof tierFor>, family: string, weight: string, style: string, stretch: string) {
    const key = `${font}|${tier.fontSize}`;
    let sdf = this.sdfs.get(key);
    if (!sdf) {
      // TinySDF compose « style poids taille famille » : on glisse le
      // mot-clé de chasse derrière le poids, la syntaxe CSS l'accepte.
      sdf = new TinySDF({
        fontSize: tier.fontSize,
        buffer: tier.buffer,
        radius: tier.radius,
        cutoff: 0.25,
        fontFamily: family,
        fontWeight: `${weight} ${stretch}`,
        fontStyle: style,
      });
      this.sdfs.set(key, sdf);
    }
    return sdf;
  }

  private glyph(char: string, font: string, tier: ReturnType<typeof tierFor>, family: string, weight: string, style: string, stretch: string) {
    const key = `${font}|${tier.fontSize}|${char}`;
    if (this.entries.has(key)) return this.entries.get(key)!;
    const sdf = this.sdfFor(font, tier, family, weight, style, stretch);
    const g = sdf.draw(char);
    if (g.width === 0 || g.height === 0 || g.glyphWidth === 0) {
      this.entries.set(key, null);
      return null;
    }
    const slot = this.packer.pack(g.width, g.height);
    if (!slot) {
      console.warn("[pli] atlas plein");
      this.entries.set(key, null);
      return null;
    }
    this.device.queue.writeTexture(
      { texture: this.texture, origin: [slot.x, slot.y] },
      g.data,
      { bytesPerRow: g.width },
      [g.width, g.height],
    );
    const e: AtlasEntry = {
      width: g.width,
      height: g.height,
      glyphTop: g.glyphTop,
      glyphLeft: g.glyphLeft,
      buffer: tier.buffer,
      fontSize: tier.fontSize,
      u0: slot.x / ATLAS_SIZE,
      v0: slot.y / ATLAS_SIZE,
      u1: (slot.x + g.width) / ATLAS_SIZE,
      v1: (slot.y + g.height) / ATLAS_SIZE,
    };
    this.entries.set(key, e);
    this.atlasGlyphs++;
    this.bakeLog?.push({ key, m: [g.width, g.height, g.glyphTop, g.glyphLeft, tier.buffer, tier.fontSize], data: Array.from(g.data) });
    return e;
  }

  private ascent(fontCss: string) {
    let a = this.ascents.get(fontCss);
    if (a === undefined) {
      this.measureCtx.font = fontCss;
      a = this.measureCtx.measureText("Hg").fontBoundingBoxAscent;
      this.ascents.set(fontCss, a);
    }
    return a;
  }

  /** Remesure tout le texte. À appeler au démarrage, au resize et quand une fonte arrive. */
  /** Éléments [data-gl-morph] : leurs glyphes à la mise en page précédente. */
  private morphPrev = new Map<HTMLElement, { key: string; glyphs: MorphGlyph[] }>();
  /** Début du dernier morphing de chaque élément (horloge des animations). */
  morphSince = new Map<HTMLElement, number>();

  /** Mesure la page par tranches, avant la première image : la mise en page la trouve prête. */
  preparer(dpr: number, continuer: () => boolean): Promise<void> {
    const range = document.createRange();
    return parTranches(document.querySelectorAll<HTMLElement>("[data-gl-text]"), (el) => this.mesurer(el, el.getBoundingClientRect(), dpr, range), continuer);
  }

  layout(dpr: number) {
    performance.mark("presse:text-start");
    try {
      this.layoutInner(dpr);
    } finally {
      performance.measure("presse:text-layout", "presse:text-start");
    }
  }

  /**
   * Les lettres d'un bloc. Demander la place de chaque lettre coûte cher (18 000 sur l'accueil) : la page est relue
   * plusieurs fois à l'ouverture, et un bloc dont ni le texte, ni le style, ni les lignes n'ont bougé garde ses mesures.
   */
  private mesurer(el: HTMLElement, box: DOMRect, dpr: number, range: Range): Bloc {
    const morceaux: Morceau[] = [];
    let empreinte = "";
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const parent = node.parentElement;
      if (!parent || !node.data.trim() || parent.closest(SANS_LETTRES)) continue;
      const cs = getComputedStyle(parent);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const size = Number.parseFloat(cs.fontSize);
      const m: Morceau = {
        node,
        size,
        tier: tierFor(size, dpr),
        weight: cs.fontWeight,
        style: cs.fontStyle === "normal" ? "normal" : "italic",
        stretch: stretchKeyword(largeurPolice(cs.fontStretch, cs.fontVariationSettings)),
        family: cs.fontFamily,
        color: packColor(cs.color),
        upper: cs.textTransform === "uppercase",
        cle: cleTitre(cs),
      };
      morceaux.push(m);
      empreinte += `\n${m.size}|${m.tier.fontSize}|${m.weight}|${m.style}|${m.stretch}|${m.family}|${m.color}|${m.upper}|${m.cle}|${node.data}`;
      range.selectNodeContents(node);
      for (const l of range.getClientRects()) empreinte += `|${(l.left - box.left).toFixed(2)},${(l.top - box.top).toFixed(2)},${l.width.toFixed(2)},${l.height.toFixed(2)}`;
    }
    const version = this.titres?.version ?? -1;
    const connu = this.blocs.get(el);
    // Une lettre sans planche se remesure quand une planche arrive.
    if (connu?.empreinte === empreinte && (!connu.manque.length || connu.version === version)) return connu;

    const bloc: Bloc = { empreinte, version, f: [], couleurs: [], lettres: [], manque: [], titres: 0 };
    for (const { node, size, tier, weight, style, stretch, family, color, upper, cle } of morceaux) {
      const text = node.data;
      const font = `${style}|${weight}|${stretch}|${family}`;
      const ascent = this.ascent(`${style} ${weight} ${stretch} ${size}px ${family}`);
      const glyphes = cle ? this.titres?.glyphes(cle) : undefined;
      const base = (cle && this.titres?.meta?.fonts[cle]?.base) || 0;
      for (let i = 0; i < text.length; ) {
        const debut = i;
        i += text.codePointAt(i)! > 0xffff ? 2 : 1;
        const raw = text.slice(debut, i);
        if (!raw.trim()) continue;
        range.setStart(node, debut);
        range.setEnd(node, i);
        const r = range.getClientRects()[0];
        if (!r || r.width <= 0) continue;
        const ch = upper ? raw.toLocaleUpperCase("fr") : raw;
        const rang = bloc.couleurs.length;
        const m = glyphes?.[ch];
        if (m) {
          // MTSDF : quad lu dans l'atlas des titres, placé sur la ligne de
          // base que donne le DOM. px < 0 signale l'atlas multicanal au shader.
          const meta = this.titres!.meta!;
          const k = size / meta.size;
          const [ax, ay, aw, ah, xo, yo] = m;
          const qx = r.left + xo * k;
          const qy = r.top + ascent - base * k + yo * k;
          bloc.f.push(qx - box.left, qy - box.top, aw * k, ah * k, ax / meta.width, ay / meta.height, (ax + aw) / meta.width, (ay + ah) / meta.height, rang, -k);
          bloc.titres++;
        } else {
          if (cle) bloc.manque.push([cle, ch]);
          const g = this.glyph(ch, font, tier, family, weight, style, stretch);
          if (!g) continue;
          const q = placeGlyph(g, r.left, r.top + ascent, size);
          bloc.f.push(q.x - box.left, q.y - box.top, q.w, q.h, g.u0, g.v0, g.u1, g.v1, rang, q.k);
        }
        bloc.couleurs.push(color);
        bloc.lettres.push(ch);
      }
    }
    this.blocs.set(el, bloc);
    return bloc;
  }

  private layoutInner(dpr: number) {
    const root = document.documentElement;
    // Les couleurs sont lues sans la règle qui rend le texte DOM transparent. La classe gl-on reste : la retirer
    // refaisait les styles de toute la page, et pouvait changer les coupures de lignes que l'on mesure.
    root.classList.add("gl-lecture");

    const containers = [...document.querySelectorAll<HTMLElement>("[data-gl-text]")];
    const out: number[] = [];
    const u32: number[] = [];
    // Par glyphe : décalage de départ (x, y), genre (0 fixe, 1 voyage, 2 apparaît, 3 s'efface), retard.
    const extra: number[] = [];
    // Un élément déjà révélé le reste : relire le DOM (contenu changé ailleurs, Créateur, CMS) ne refait pas apparaître
    // tout le texte de la page.
    const revealed = new Map(this.elems.map((e) => [e.el, e.revealStart]));
    this.elems = [];
    this.msdfGlyphs = 0;
    this.manquantes.clear();
    let total = 0;
    const range = document.createRange();

    containers.forEach((el, elemIndex) => {
      const box = el.getBoundingClientRect();
      const fx = el.dataset.glFx === "hero" ? 1 : el.dataset.glFx === "specimen" ? 2 : 0;
      const first = total;
      const morph = el.hasAttribute("data-gl-morph");
      const bloc = this.mesurer(el, box, dpr, range);
      const idx = bloc.couleurs.length;
      for (const x of bloc.f) out.push(x);
      for (const color of bloc.couleurs) {
        u32.push(color, elemIndex);
        extra.push(0, 0, 0, 0);
      }
      for (const [cle, ch] of bloc.manque) vouloir(this.manquantes, cle, ch);
      this.msdfGlyphs += bloc.titres;
      total += idx;
      const cur: MorphGlyph[] = morph ? bloc.couleurs.map((color, i) => ({ ch: bloc.lettres[i]!, f: bloc.f.slice(i * 10, i * 10 + 10), color })) : [];
      if (morph) {
        // Morphing : chaque lettre du nouveau texte cherche, dans l'ancien, la
        // première lettre identique encore libre, et part de sa place. Les
        // lettres sans partenaire apparaissent ; les anciennes orphelines
        // restent un temps, en fantômes, pour s'effacer.
        const key = cur.map((g) => g.ch).join("");
        const prev = this.morphPrev.get(el);
        if (prev && prev.key !== key) {
          const used = new Set<number>();
          cur.forEach((g, i) => {
            const j = prev.glyphs.findIndex((p, k) => !used.has(k) && p.ch === g.ch);
            const e = (first + i) * 4;
            const delay = (i / Math.max(1, cur.length)) * 0.32 + ((i * 7919) % 13) / 13 * 0.08;
            if (j >= 0) {
              used.add(j);
              const p = prev.glyphs[j]!;
              extra.splice(e, 4, p.f[0]! - g.f[0]!, p.f[1]! - g.f[1]!, 1, delay);
            } else {
              extra.splice(e, 4, 0, 0, 2, delay + 0.12);
            }
          });
          prev.glyphs.forEach((p, k) => {
            if (used.has(k)) return;
            out.push(...p.f);
            u32.push(p.color, elemIndex);
            extra.push(0, 0, 3, (k / Math.max(1, prev.glyphs.length)) * 0.25);
            total++;
          });
          this.morphSince.set(el, clockNow());
        }
        this.morphPrev.set(el, { key, glyphs: cur });
      }
      const rv = Math.max(0, TEXT_REVEALS.indexOf(el.dataset.glReveal ?? ""));
      let lh = 0;
      if (rv) {
        const cs = getComputedStyle(el);
        lh = Number.parseFloat(cs.lineHeight) || Number.parseFloat(cs.fontSize) * 1.2;
      }
      const lines = rv ? Math.max(1, Math.round(box.height / lh)) : 1;
      this.elems.push({ el, fx, kin: Math.max(0, KINETIC.indexOf(el.dataset.glKinetic ?? "")), count: idx, first, revealStart: revealed.get(el) ?? -1, rv, lh, lines, w0: box.width });
    });

    root.classList.remove("gl-lecture");
    for (const el of this.morphPrev.keys()) if (!el.isConnected) (this.morphPrev.delete(el), this.morphSince.delete(el));

    // Entrelacement f32/u32 selon la struct WGSL (16 mots par glyphe).
    const buf = new ArrayBuffer(Math.max(GLYPH_STRIDE, total * GLYPH_STRIDE));
    const f = new Float32Array(buf);
    const u = new Uint32Array(buf);
    for (let g = 0; g < total; g++) {
      const o = g * 16;
      const s = g * 10;
      for (let k = 0; k < 8; k++) f[o + k] = out[s + k]!;
      u[o + 8] = u32[g * 2]!;
      u[o + 9] = u32[g * 2 + 1]!;
      f[o + 10] = out[s + 8]!;
      f[o + 11] = out[s + 9]!;
      for (let k = 0; k < 4; k++) f[o + 12 + k] = extra[g * 4 + k]!;
    }
    this.glyphData = buf;
    this.glyphCount = total;
  }
}

/**
 * Couleur CSS calculée → RGBA8 (petit-boutiste). Chrome sérialise `rgb()` d'ordinaire, mais `color(srgb …)` pour un
 * `color-mix()` ou une couleur relative, et garde l'espace d'origine pour oklch(), lab()… : ceux-là passent par une toile
 * 1 × 1 (une fois par valeur, en cache).
 */
const colorCache = new Map<string, number>();
let colorCtx: OffscreenCanvasRenderingContext2D | null = null;
const pack = (r: number, g: number, b: number, a: number) => ((Math.round(a * 255) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
function packColor(css: string): number {
  const hit = colorCache.get(css);
  if (hit !== undefined) return hit;
  let v = 0xff121212;
  const rgb = css.match(/^rgba?\(([^)]+)\)/);
  const srgb = css.match(/^color\(srgb\s+([^)]+)\)/);
  if (rgb || srgb) {
    const p = (rgb ?? srgb)![1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
    const k = srgb ? 255 : 1;
    v = pack((p[0] ?? 0) * k, (p[1] ?? 0) * k, (p[2] ?? 0) * k, p[3] === undefined ? 1 : p[3]);
  } else if (typeof OffscreenCanvas !== "undefined") {
    colorCtx ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    if (colorCtx) {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = css;
      colorCtx.fillRect(0, 0, 1, 1);
      const d = colorCtx.getImageData(0, 0, 1, 1).data;
      v = pack(d[0]!, d[1]!, d[2]!, d[3]! / 255);
    }
  }
  colorCache.set(css, v);
  return v;
}
