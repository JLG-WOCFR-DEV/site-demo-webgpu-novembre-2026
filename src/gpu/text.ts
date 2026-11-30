import TinySDF from "@mapbox/tiny-sdf";
import { clockNow } from "./recorder.ts";
import { placeGlyph, ShelfPacker, stretchKeyword, tierFor, type SdfMetrics } from "./atlas.ts";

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
export const GLYPH_STRIDE = 64;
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
/** Un élément de texte côté GPU : 12 flottants (origine, apparition, fx, compte, alpha, morphing, cinétique, matière). */
export const ELEM_FLOATS = 12;
export const ELEM_STRIDE = ELEM_FLOATS * 4;

/**
 * Matières de Carnet (P5, shaders/carnet-fx.wgsl), posées par la page :
 *   data-gl-mat="crayon"   la lettre est au crayon (graphite sur la dent du papier) ;
 *   data-gl-ink="<ms>"     crayon → encre : la plume repasse de gauche à droite à partir de cet instant (Date.now) ;
 *   data-gl-wet="<ms>"     encre fraîche à cet instant : sombre et brillante, elle sèche.
 * Rien n'est simulé : l'état se calcule à partir du temps écoulé, l'état final est la lettre normale.
 */
export const INK_MS = 700;
export const DRY_MS = 2600;
export function matOf(e: Pick<TextElem, "pencil" | "inkAt" | "wetAt" | "seed">, now: number, reduced: boolean): [number, number, number, number] {
  let ink = e.pencil ? 0 : 1;
  let wet = 0;
  if (Number.isFinite(e.inkAt)) {
    ink = reduced ? 1 : Math.min(1, Math.max(0, (now - e.inkAt) / INK_MS));
    // L'encre touche chaque lettre au passage de la plume : elle sèche à partir de là.
    wet = reduced ? 0 : 1 - Math.min(1, Math.max(0, (now - e.inkAt - INK_MS * 0.5) / DRY_MS));
  }
  if (Number.isFinite(e.wetAt)) wet = Math.max(wet, reduced ? 0 : 1 - Math.min(1, Math.max(0, (now - e.wetAt) / DRY_MS)));
  return [ink, wet, e.seed, 0];
}
/** Une matière est-elle encore en mouvement (le moteur à la demande doit peindre) ? */
export const matBusy = (e: Pick<TextElem, "inkAt" | "wetAt">, now: number) =>
  (Number.isFinite(e.inkAt) && now - e.inkAt < INK_MS * 0.5 + DRY_MS) || (Number.isFinite(e.wetAt) && now - e.wetAt < DRY_MS);

type AtlasEntry = SdfMetrics & { u0: number; v0: number; u1: number; v1: number };

/** Atlas MTSDF des titres, généré par tools/msdf.py. */
export type MsdfMeta = {
  size: number;
  range: number;
  width: number;
  height: number;
  fonts: Record<string, { base: number; chars: Record<string, [number, number, number, number, number, number]> }>;
  /** Caractères rangés du plus clair au plus noir (casse de plomb). */
  ramp?: string[];
};

/** En dessous de cette taille, le SDF simple suffit et le MTSDF n'apporte rien. */
const MSDF_MIN_SIZE = 24;

/** Typographie cinétique (D6) : data-gl-kinetic. */
export const KINETIC = ["", "respire", "vitesse", "contour", "vague"];

export type TextElem = {
  el: HTMLElement;
  fx: number;
  /** Mode cinétique (0 aucun, 1 respire, 2 vitesse, 3 contour, 4 vague). */
  kin: number;
  count: number;
  first: number;
  revealStart: number;
  /** Matières de Carnet (voir matOf). */
  pencil: boolean;
  inkAt: number;
  wetAt: number;
  seed: number;
};

/** Où vont les pixels de l'atlas SDF (r8, une ligne = `w` octets). */
export interface AtlasSink {
  write(x: number, y: number, w: number, h: number, data: Uint8Array | Uint8ClampedArray): void;
}

/**
 * Ce que l'atlas SDF ne sait pas dessiner juste (roadmap § 3.5, corpus de P3a) : emoji (couleur,
 * séquences ZWJ, drapeaux, teintes de peau) et écritures dont les lettres changent de forme selon
 * leurs voisines (arabe, hébreu, écritures indiennes, thaï…), que le placement lettre à lettre
 * casse. L'élément entier reste alors au DOM : lisible, simplement sans effet.
 */
const NEEDS_DOM =
  /[\p{Emoji_Presentation}\u200D\uFE0F\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Thai}\p{Script=Lao}\p{Script=Tibetan}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Mongolian}]/u;
export const needsDom = (text: string) => NEEDS_DOM.test(text);
const COMBINING = /^\p{M}$/u;

const SKIP = "a:not([data-gl-inline-link]), button:not([data-gl-cell]), label, input, select, textarea, pre, .sr-only, [data-gl-skip]";

export class TextLayer {
  readonly texture: GPUTexture;
  private packer = new ShelfPacker(ATLAS_SIZE, ATLAS_SIZE, 2);
  private entries = new Map<string, AtlasEntry | null>();
  private sdfs = new Map<string, TinySDF>();
  private ascents = new Map<string, number>();
  private measureCtx = document.createElement("canvas").getContext("2d")!;
  msdf: MsdfMeta | null = null;
  msdfGlyphs = 0;
  databaseQuads = 0;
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
    this.sink.write(0, 0, meta.width, meta.height, pixels);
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

  private sink: AtlasSink;

  /**
   * `target` : l'appareil WebGPU du moteur TypeScript (l'atlas est une texture r8 2048²), ou un
   * récepteur d'octets (presse-rs : l'hôte web recopie chaque rectangle dans son propre atlas).
   */
  constructor(target: GPUDevice | AtlasSink) {
    if ("write" in target) {
      this.sink = target;
      this.texture = null as unknown as GPUTexture;
      return;
    }
    const device = target;
    const texture = device.createTexture({
      label: "atlas-sdf",
      size: [ATLAS_SIZE, ATLAS_SIZE],
      format: "r8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    this.texture = texture;
    this.sink = {
      write: (x, y, w, h, data) => device.queue.writeTexture({ texture, origin: [x, y] }, data, { bytesPerRow: w }, [w, h]),
    };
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
    this.sink.write(slot.x, slot.y, g.width, g.height, g.data);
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
  /**
   * Éléments [data-gl-morph-id] à la mise en page précédente : leurs glyphes et la
   * place de leur boîte dans la page. Un élément [data-gl-morph-from] qui apparaît
   * fait partir ses lettres de là (migration d'une tâche d'un jour à l'autre).
   */
  private morphIds = new Map<string, { glyphs: MorphGlyph[]; x: number; y: number }>();
  /**
   * Morphings en cours : pour chaque lettre, son point de départ dans la page, son genre et son retard.
   * Une mise en page qui tombe pendant l'animation (redimensionnement, contenu changé ailleurs) les
   * réapplique au lieu de remettre les lettres à leur place d'un coup.
   */
  private morphLive = new Map<HTMLElement, { key: string; starts: number[] }>();

  layout(dpr: number) {
    performance.mark("presse:text-start");
    try {
      this.layoutInner(dpr);
    } finally {
      performance.measure("presse:text-layout", "presse:text-start");
    }
  }

  private layoutInner(dpr: number) {
    const root = document.documentElement;
    // Les couleurs sont lues sans la classe qui rend le texte DOM transparent.
    const had = root.classList.contains("gl-on");
    if (had) root.classList.remove("gl-on");

    const containers = [...document.querySelectorAll<HTMLElement>("[data-gl-text]")].filter((el) => {
      // Rendu de secours par élément : le DOM le peint (l'attribut n'est pas observé, pas de boucle).
      let dom = needsDom(el.textContent ?? "");
      if (el.hasAttribute("data-gl-cell")) {
        // Les parties tronquées restent dans le moteur de clipping du navigateur.
        const cell=el.getBoundingClientRect();
        dom ||= !cell.width || !cell.height || el.scrollWidth>el.clientWidth+1;
        for(let parent=el.parentElement;!dom&&parent;parent=parent.parentElement) {
          if(!parent.matches(".db-scroll,.db-window,.db-board,.db-calendar"))continue;
          const clip=parent.getBoundingClientRect();
          dom=cell.left<clip.left-1||cell.right>clip.right+1||cell.top<clip.top-1||cell.bottom>clip.bottom+1;
        }
      }
      if (dom !== el.hasAttribute("data-gl-dom")) el.toggleAttribute("data-gl-dom", dom);
      return !dom;
    });
    const out: number[] = [];
    const u32: number[] = [];
    // Par glyphe : décalage de départ (x, y), genre (0 fixe, 1 voyage, 2 apparaît, 3 s'efface), retard.
    const extra: number[] = [];
    // Un élément déjà révélé le reste : relire le DOM (contenu changé ailleurs, Créateur, CMS) ne refait pas apparaître
    // tout le texte de la page.
    const revealed = new Map(this.elems.map((e) => [e.el, e.revealStart]));
    this.elems = [];
    this.msdfGlyphs = 0;
    this.databaseQuads=0;
    let total = 0;
    const range = document.createRange();
    const nextIds = new Map<string, { glyphs: MorphGlyph[]; x: number; y: number }>();
    // Éléments nés d'un autre (morphing entre éléments) : leurs lettres arrivent déjà imprimées, elles voyagent.
    const arrived = new Set<HTMLElement>();

    containers.forEach((el, elemIndex) => {
      const box = el.getBoundingClientRect();
      const fx = el.dataset.glFx === "hero" ? 1 : el.dataset.glFx === "specimen" ? 2 : 0;
      const first = total;
      let idx = 0;
      const morph = el.hasAttribute("data-gl-morph") || el.hasAttribute("data-gl-morph-from");
      const morphId = el.dataset.glMorphId;
      // Les glyphes sont gardés pour un morphing à venir : le sien, ou celui d'un autre élément qui partira d'ici.
      const capture = morph || !!morphId;
      const cur: MorphGlyph[] = [];
      if (el.hasAttribute("data-gl-cell")) {
        const cs=getComputedStyle(el);
        const rect=(x:number,y:number,width:number,height:number,color:string)=>{
          if(width<=0 || height<=0)return;
          out.push(x,y,width,height,0,0,0,0,idx++,0);
          u32.push(packColor(color),elemIndex);extra.push(0,0,0,0);total++;this.databaseQuads++;
        };
        if(el.hasAttribute("data-gl-chip"))rect(0,0,box.width,box.height,cs.backgroundColor);
        const bottom=parseFloat(cs.borderBottomWidth),right=parseFloat(cs.borderRightWidth);
        rect(0,box.height-bottom,box.width,bottom,cs.borderBottomColor);
        rect(box.width-right,0,right,box.height,cs.borderRightColor);
      }
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const parent = node.parentElement;
        if (!parent || parent.closest(SKIP)) continue;
        const text = node.data;
        if (!text.trim()) continue;
        const cs = getComputedStyle(parent);
        if (cs.visibility === "hidden" || cs.display === "none") continue;
        const size = Number.parseFloat(cs.fontSize);
        const weight = cs.fontWeight;
        const style = cs.fontStyle === "normal" ? "normal" : "italic";
        const stretch = stretchKeyword(cs.fontStretch);
        const family = cs.fontFamily;
        const font = `${style}|${weight}|${stretch}|${family}`;
        const fontCss = `${style} ${weight} ${stretch} ${size}px ${family}`;
        const ascent = this.ascent(fontCss);
        const color = packColor(cs.color);
        const upper = cs.textTransform === "uppercase";
        const tier = tierFor(size, dpr);
        // Les blocs de Carnet utilisent Newsreader et Plex Mono. Les titres de l'atlas
        // multicanal historique ont une autre famille. Le SDF dynamique garde la bonne police.
        const msdfFont = size >= MSDF_MIN_SIZE && !el.closest("[data-block-type]") ? this.msdf?.fonts[`${weight}|${Math.round(Number.parseFloat(cs.fontStretch) || 100)}`] : undefined;

        if (parent.matches("[data-highlight], [data-link], [data-date], [data-page], .cn-rich-strike")) {
          range.selectNodeContents(node);
          const quad = (x: number, y: number, width: number, height: number, tint: number) => {
            out.push(x-box.left, y-box.top, width, height, 0, 0, 0, 0, idx, 0);
            u32.push(tint, elemIndex);
            extra.push(0, 0, 0, 0);
            total++;
            idx++;
          };
          for (const r of range.getClientRects()) {
            if (!r.width || !r.height) continue;
            if (parent.hasAttribute("data-highlight")) quad(r.left, r.top, r.width, r.height, packColor(cs.backgroundColor));
            if (parent.matches("[data-link],[data-date],[data-page]")) quad(r.left, r.bottom - 1.5, r.width, Math.max(1,size/18), color);
            if (parent.classList.contains("cn-rich-strike")) quad(r.left, r.top+r.height*.52, r.width, Math.max(1,size/16), color);
          }
        }
        for (let i = 0; i < text.length; ) {
          const cp = text.codePointAt(i)!;
          let len = cp > 0xffff ? 2 : 1;
          // Une lettre et ses diacritiques combinants forment un seul glyphe (« e » + U+0301 = « é ») :
          // séparés, l'accent se posait à côté de sa lettre.
          while (i + len < text.length && COMBINING.test(String.fromCodePoint(text.codePointAt(i + len)!))) len += text.codePointAt(i + len)! > 0xffff ? 2 : 1;
          const raw = len > 1 && cp <= 0xffff ? text.slice(i, i + len).normalize("NFC") : text.slice(i, i + len);
          if (raw.trim()) {
            range.setStart(node, i);
            range.setEnd(node, i + len);
            const rects = range.getClientRects();
            const r = rects[0];
            if (r && r.width > 0) {
              const ch = upper ? raw.toLocaleUpperCase("fr") : raw;
              const m = msdfFont?.chars[ch];
              if (m && this.msdf) {
                // MTSDF : quad lu dans l'atlas des titres, placé sur la ligne de
                // base que donne le DOM. px < 0 signale l'atlas multicanal au shader.
                const meta = this.msdf;
                const k = size / meta.size;
                const [ax, ay, aw, ah, xo, yo] = m;
                const qx = r.left + xo * k;
                const qy = r.top + ascent - msdfFont!.base * k + yo * k;
                out.push(qx - box.left, qy - box.top, aw * k, ah * k, ax / meta.width, ay / meta.height, (ax + aw) / meta.width, (ay + ah) / meta.height);
                u32.push(color, elemIndex);
                out.push(idx, -k);
                extra.push(0, 0, 0, 0);
                if (capture) cur.push({ ch, f: out.slice(out.length - 10), color });
                total++;
                idx++;
                this.msdfGlyphs++;
                i += len;
                continue;
              }
              const g = this.glyph(ch, font, tier, family, weight, style, stretch);
              if (g) {
                const q = placeGlyph(g, r.left, r.top + ascent, size);
                out.push(q.x - box.left, q.y - box.top, q.w, q.h, g.u0, g.v0, g.u1, g.v1);
                u32.push(color, elemIndex);
                out.push(idx, q.k);
                extra.push(0, 0, 0, 0);
                if (capture) cur.push({ ch, f: out.slice(out.length - 10), color });
                total++;
                idx++;
              }
            }
          }
          i += len;
        }
      }
      if (morph) {
        // Morphing : chaque lettre du nouveau texte cherche, dans l'ancien, la
        // première lettre identique encore libre, et part de sa place. Les
        // lettres sans partenaire apparaissent ; les anciennes orphelines
        // restent un temps, en fantômes, pour s'effacer.
        const key = cur.map((g) => g.ch).join("");
        const prev = this.morphPrev.get(el);
        const fromId = el.dataset.glMorphFrom;
        const src = !prev && fromId ? this.morphIds.get(fromId) : undefined;
        const bx = box.left + scrollX;
        const by = box.top + scrollY;
        let fresh = false;
        if (src) {
          // Morphing entre deux éléments : chaque lettre part de la lettre identique de la source,
          // en coordonnées de page. La source reste en place : pas de fantômes à effacer.
          fresh = true;
          arrived.add(el);
          const used = new Set<number>();
          cur.forEach((g, i) => {
            const j = src.glyphs.findIndex((p, k) => !used.has(k) && p.ch === g.ch);
            const e = (first + i) * 4;
            const delay = (i / Math.max(1, cur.length)) * 0.32 + ((i * 7919) % 13) / 13 * 0.08;
            if (j >= 0) {
              used.add(j);
              const p = src.glyphs[j]!;
              extra.splice(e, 4, src.x + p.f[0]! - (bx + g.f[0]!), src.y + p.f[1]! - (by + g.f[1]!), 1, delay);
            } else {
              extra.splice(e, 4, 0, 0, 2, delay + 0.12);
            }
          });
          this.morphSince.set(el, clockNow());
        } else if (prev && prev.key !== key) {
          fresh = true;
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
        if (fresh) {
          // Point de départ de chaque lettre dans la page, pour les mises en page à venir pendant l'animation.
          const starts: number[] = [];
          cur.forEach((g, i) => {
            const e = (first + i) * 4;
            starts.push(extra[e]! + bx + g.f[0]!, extra[e + 1]! + by + g.f[1]!, extra[e + 2]!, extra[e + 3]!);
          });
          this.morphLive.set(el, { key, starts });
        } else {
          const live = this.morphLive.get(el);
          const since = this.morphSince.get(el);
          if (live && since !== undefined && clockNow() - since < MORPH_MS && live.key === key && live.starts.length === cur.length * 4) {
            cur.forEach((g, i) => {
              const k = live.starts[i * 4 + 2]!;
              if (k === 0) return;
              const travel = k === 1;
              extra.splice((first + i) * 4, 4, travel ? live.starts[i * 4]! - (bx + g.f[0]!) : 0, travel ? live.starts[i * 4 + 1]! - (by + g.f[1]!) : 0, k, live.starts[i * 4 + 3]!);
            });
          } else if (live) this.morphLive.delete(el);
        }
        this.morphPrev.set(el, { key, glyphs: cur });
      }
      if (morphId) nextIds.set(morphId, { glyphs: cur, x: box.left + scrollX, y: box.top + scrollY });
      const ds = el.dataset;
      this.elems.push({
        el,
        fx,
        kin: Math.max(0, KINETIC.indexOf(ds.glKinetic ?? "")),
        count: idx,
        first,
        revealStart: arrived.has(el) ? 0 : (revealed.get(el) ?? -1),
        pencil: ds.glMat === "crayon",
        inkAt: ds.glInk ? Number(ds.glInk) : NaN,
        wetAt: ds.glWet ? Number(ds.glWet) : NaN,
        seed: seedOf(ds.glMorphId ?? String(elemIndex)),
      });
    });

    if (had) root.classList.add("gl-on");
    for (const el of this.morphPrev.keys()) if (!el.isConnected) (this.morphPrev.delete(el), this.morphSince.delete(el));
    this.morphIds = nextIds;
    for (const el of this.morphLive.keys()) if (!el.isConnected) this.morphLive.delete(el);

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
/** Graine stable d'un élément (sa matière ne change pas d'une mise en page à l'autre). */
function seedOf(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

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
