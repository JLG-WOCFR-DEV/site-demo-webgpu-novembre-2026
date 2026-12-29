import { creerPartage } from "./partage.ts";
import { BLIT } from "./wgsl.ts";

/**
 * Photos : décodage hors du thread principal (createImageBitmap), copie
 * directe vers la texture (copyExternalImageToTexture, sans getImageData),
 * puis chaîne de mipmaps générée sur le GPU par réductions successives.
 * Un fichier montré dans plusieurs cadres n'a qu'une texture (src/gpu/partage.ts) : on la lit, on n'y écrit jamais.
 */
type Photo = { texture: GPUTexture; bind: GPUBindGroup; octets: number };
export type Media = HTMLImageElement | HTMLVideoElement;
export type Plate = {
  img: Media;
  /** Source au moment du chargement (src|srcset) : une source changée recharge la texture. */
  src: string;
  loading: boolean;
  /** Retirée de la page pendant son chargement : la texture n'est pas créée. */
  gone: boolean;
  texture: GPUTexture | null;
  /** Le fichier de cette texture, à rendre au partage ; vide tant qu'elle n'est pas là. */
  fichier: string;
  bind: GPUBindGroup | null;
  width: number;
  height: number;
  radius: number;
  quad: boolean;
  hover: number;
  /** Décollement lissé de l'épreuve (chapitre 02). */
  peel: number;
  /** Plaque de l'encre fraîche (chapitre 08.2) : dessinée depuis le colorant du fluide. */
  fluid: boolean;
  /** Survol (D4) : 0 aucun, 1 deplacement, 2 rvb, 3 onde, 4 pixels. */
  hoverMode: number;
  /** Révélation à l'entrée dans l'écran (D4) : 0 aucune, 1 rideau, 2 dissolution, 3 pixels, 4 tri. */
  revealMode: number;
  /** Progression de la révélation (0 → 1), et l'instant où elle a commencé (−1 : pas encore). */
  reveal: number;
  revealT0: number;
  /** Le chargement en cours ou fini (voir `visibles`). */
  charge?: Promise<void>;
  arreterVideo?: () => void;
};

export const HOVER_MODES = ["", "deplacement", "rvb", "onde", "pixels"];
export const REVEAL_MODES = ["", "rideau", "dissolution", "pixels", "tri", "etirement"];

/** Le cadre d'une image : son parent, en sautant le <picture> de la chaîne d'images. */
export const frameOf = (img: Media): Element => {
  const p = img.parentElement;
  return (p?.tagName === "PICTURE" ? p.parentElement : p) ?? img;
};

const srcKey = (img: Media) => `${img.getAttribute("src") ?? ""}|${img.getAttribute("srcset") ?? ""}`;

export class ImageLayer {
  plates: Plate[] = [];
  private blitPipe: GPURenderPipeline;
  private blitSampler: GPUSampler;
  bytes = 0;
  private device: GPUDevice;
  private texLayout: GPUBindGroupLayout;
  private sampler: GPUSampler;
  private photos = creerPartage<Photo>((url) => this.photo(url), (p) => {
    this.bytes -= p.octets;
    p.texture.destroy();
  });

  constructor(device: GPUDevice, texLayout: GPUBindGroupLayout, sampler: GPUSampler) {
    this.device = device;
    this.texLayout = texLayout;
    this.sampler = sampler;
    const mod = device.createShaderModule({ label: "blit", code: BLIT });
    this.blitPipe = device.createRenderPipeline({
      label: "mip-blit",
      layout: "auto",
      vertex: { module: mod, entryPoint: "vs" },
      fragment: { module: mod, entryPoint: "fs", targets: [{ format: "rgba8unorm" }] },
      primitive: { topology: "triangle-list" },
    });
    this.blitSampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  }

  /**
   * Relit les images du DOM. Incrémental : une image déjà chargée garde sa texture (même élément, même source) ; une
   * image retirée de la page libère la sienne ; une nouvelle se charge. Appelé à chaque nouvelle mise en page : le
   * contenu peut changer (CMS, script, le Créateur qui remplace un bloc) sans recharger la page.
   */
  collect(suivre?: (video: HTMLVideoElement) => () => void) {
    const imgs = [...document.querySelectorAll<Media>(":is(img, video)[data-gl-img]:not([data-fond] *)")];
    const old = new Map(this.plates.map((p) => [p.img, p]));
    const next: Plate[] = [];
    for (const img of imgs) {
      const prev = old.get(img);
      if (prev && prev.src === srcKey(img)) {
        old.delete(img);
        this.refresh(prev);
        next.push(prev);
        continue;
      }
      next.push(this.plateOf(img));
    }
    for (const p of old.values()) this.drop(p);
    this.plates = next;
    for (const p of next) {
      if (p.img instanceof HTMLVideoElement) p.arreterVideo ??= suivre?.(p.img);
      else if (!p.texture && !p.loading) p.charge = this.load(p, p.img);
    }
  }

  /**
   * Les images du premier écran chargées, ou le délai écoulé (ms) : au relais DOM → GPU (lot 7b), une photo que le
   * HTML montrait ne disparaît pas le temps de sa texture. Après le délai, elle arrive comme avant, à son chargement.
   */
  async visibles(delai: number) {
    const vues = this.plates.filter((p) => {
      const r = p.img.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    });
    let t = 0;
    await Promise.race([Promise.all(vues.map((p) => p.charge)), new Promise((r) => (t = window.setTimeout(r, delai)))]);
    clearTimeout(t);
  }

  private plateOf(img: Media): Plate {
    return {
      img,
      src: srcKey(img),
      loading: false,
      gone: false,
      texture: null,
      fichier: "",
      bind: null,
      width: (img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth) || Number(img.getAttribute("width")) || 1,
      height: (img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight) || Number(img.getAttribute("height")) || 1,
      // Le <picture> de la chaîne d'images est transparent à la mise en page : on lit le vrai cadre.
      radius: Number.parseFloat(getComputedStyle(frameOf(img)).borderTopLeftRadius) || 0,
      quad: img.hasAttribute("data-gl-quad"),
      hover: 0,
      peel: 0,
      fluid: img.hasAttribute("data-gl-fluid"),
      hoverMode: Math.max(0, HOVER_MODES.indexOf(img.dataset.glHover ?? "")),
      revealMode: Math.max(0, REVEAL_MODES.indexOf(img.dataset.glReveal ?? "")),
      reveal: img.dataset.glReveal ? 0 : 1,
      revealT0: -1,
    };
  }

  /** Attributs relus sur une image gardée (le Créateur change une révélation ou un survol sans remplacer l'image). */
  private refresh(p: Plate) {
    const img = p.img;
    p.quad = img.hasAttribute("data-gl-quad");
    p.fluid = img.hasAttribute("data-gl-fluid");
    p.hoverMode = Math.max(0, HOVER_MODES.indexOf(img.dataset.glHover ?? ""));
    const reveal = Math.max(0, REVEAL_MODES.indexOf(img.dataset.glReveal ?? ""));
    if (reveal !== p.revealMode) {
      // Nouvelle révélation : elle se rejoue.
      p.revealMode = reveal;
      p.reveal = reveal ? 0 : 1;
      p.revealT0 = -1;
    }
    p.radius = Number.parseFloat(getComputedStyle(frameOf(img)).borderTopLeftRadius) || 0;
  }

  private drop(p: Plate) {
    p.gone = true;
    p.arreterVideo?.();
    if (p.fichier) this.photos.rendre(p.fichier);
    p.fichier = "";
    p.texture = null;
    p.bind = null;
  }

  private async load(p: Plate, img: HTMLImageElement) {
    // L'image que le navigateur a déjà choisie (srcset) si elle est assez fine
    // pour sa place à l'écran : elle est en cache, rien à retélécharger. Sinon la
    // texture préparée à la construction (data-gl-tex : AVIF à la plus grande
    // largeur), sinon l'original.
    p.loading = true;
    await img.decode().catch(() => undefined);
    const need = img.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2);
    // naturalWidth est corrigé de la densité du srcset : la vraie largeur est dans le nom (pont-960.avif).
    const px = Number(/-(\d+)\.(?:avif|webp|jpe?g)$/.exec(img.currentSrc)?.[1] ?? img.naturalWidth);
    const chosen = img.currentSrc && px >= need * 0.9 ? img.currentSrc : "";
    const urls = [chosen, img.dataset.glTex, img.currentSrc, img.src].filter((u): u is string => !!u);
    for (const fichier of new Set(urls.map((u) => new URL(u, location.href).href))) {
      const photo = await this.photos.prendre(fichier);
      if (!photo) continue; // introuvable ou format non décodable ici : source suivante
      p.loading = false;
      if (p.gone) return this.photos.rendre(fichier);
      p.fichier = fichier;
      p.width = photo.texture.width;
      p.height = photo.texture.height;
      p.texture = photo.texture;
      p.bind = photo.bind;
      return;
    }
    p.loading = false;
  }

  /** Un fichier décodé, envoyé et réduit : une fois, quel que soit le nombre de cadres (`photos`). */
  private async photo(url: string): Promise<Photo | null> {
    // La balise vient de recevoir ce fichier : sa copie en cache suffit, même chez un hébergeur qui demande de
    // revérifier à chaque fois. (Autre origine : la copie de la balise n'a pas l'accord CORS, on redemande.)
    const res = await fetch(url, { cache: new URL(url).origin === location.origin ? "force-cache" : "default" });
    if (!res.ok) return null;
    const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const { width, height } = bitmap;
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
    const texture = this.device.createTexture({
      label: url.slice(url.lastIndexOf("/") + 1),
      size: [width, height],
      format: "rgba8unorm",
      mipLevelCount: levels,
      usage:
        GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.device.queue.copyExternalImageToTexture({ source: bitmap }, { texture, premultipliedAlpha: false }, [width, height]);
    bitmap.close();
    this.mips(texture, levels);
    // Estimation : 4 octets par texel, ×4/3 pour la chaîne de mips.
    const octets = Math.round(width * height * 4 * (4 / 3));
    this.bytes += octets;
    return { texture, bind: this.bindFor(texture), octets };
  }

  bindFor(texture: GPUTexture) {
    return this.device.createBindGroup({
      layout: this.texLayout,
      entries: [
        { binding: 0, resource: this.sampler },
        { binding: 1, resource: texture.createView() },
      ],
    });
  }

  private mips(texture: GPUTexture, levels: number) {
    const enc = this.device.createCommandEncoder({ label: "mips" });
    for (let i = 1; i < levels; i++) {
      const bind = this.device.createBindGroup({
        layout: this.blitPipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.blitSampler },
          { binding: 1, resource: texture.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }) },
        ],
      });
      const pass = enc.beginRenderPass({
        colorAttachments: [
          {
            view: texture.createView({ baseMipLevel: i, mipLevelCount: 1 }),
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 0],
          },
        ],
      });
      pass.setPipeline(this.blitPipe);
      pass.setBindGroup(0, bind);
      pass.draw(3);
      pass.end();
    }
    this.device.queue.submit([enc.finish()]);
  }

  destroy() {
    for (const p of this.plates) this.drop(p);
    this.plates = [];
  }
}

/** Recadrage object-fit: cover, en coordonnées de texture. */
export function coverUV(boxW: number, boxH: number, texW: number, texH: number) {
  const box = boxW / Math.max(1, boxH);
  const tex = texW / Math.max(1, texH);
  if (tex > box) {
    const w = box / tex;
    return [0.5 - w / 2, 0, 0.5 + w / 2, 1] as const;
  }
  const h = tex / box;
  return [0, 0.5 - h / 2, 1, 0.5 + h / 2] as const;
}
