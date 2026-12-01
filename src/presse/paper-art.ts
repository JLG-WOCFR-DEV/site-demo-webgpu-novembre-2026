import { strokeMesh, type PaperPage, type PresseWeb } from "./rs/presse_web.js";
import { paperScenes } from "../carnet/paper-scene.ts";
import { STICKERS, SEASONS } from "../carnet/stickers.ts";
import type { PageItem, StrokeItem } from "../carnet/core.ts";

const TILE = 96,
  COLUMNS = 16,
  MAX_PAGES = 6,
  MAX_PIXELS = 1_048_576;
const meshes = new WeakMap<StrokeItem, Float32Array>();
const catalog = new Map(STICKERS.map((s, i) => [s.id, i]));
let swatch: OffscreenCanvasRenderingContext2D | null = null;
function inkColor(css: string) {
  swatch ??= new OffscreenCanvas(1,1).getContext("2d",{willReadFrequently:true})!;
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = "#000";
  swatch.fillStyle = css;
  swatch.fillRect(0, 0, 1, 1);
  return swatch.getImageData(0, 0, 1, 1).data;
}
function vertices(items: PageItem[], width: number, height: number, atlasHeight: number) {
  const data: number[] = [];
  const colors = new Map<string, Uint8ClampedArray>();
  const mixed = items.some((i) => i.type === "photo" || i.type === "washi" || i.type === "stamp" || (i.type === "sticker" && !catalog.has(i.sticker)));
  for (const it of items) {
    if (it.type !== "stroke") continue;
    const tool = it.tool === "surligneur" ? 2 : it.tool === "crayon" ? 1 : 0;
    let mesh = meshes.get(it);
    if (!mesh) {
      mesh = strokeMesh(new Float32Array(it.points), it.width, tool);
      meshes.set(it, mesh);
    }
    let color = colors.get(it.color);
    if (!color) {
      color = inkColor(it.color);
      colors.set(it.color, color);
    }
    const scale = width / it.anchor.w;
    for (let i = 0; i < mesh.length; i += 2)
      data.push(
        (2 * (it.anchor.x + mesh[i]!) * scale) / width - 1,
        1 - (2 * (it.anchor.y + mesh[i + 1]!) * scale) / height,
        0,
        0,
        color[0]! / 255,
        color[1]! / 255,
        color[2]! / 255,
        (color[3]! / 255) * (tool === 2 ? 0.32 : tool === 1 ? 0.72 : 1),
      );
  }
  const split = data.length / 8;
  // Un décor DOM peut être intercalé entre deux autocollants : conserver leur pile DOM sur cette page.
  if (!mixed)
    for (const it of items) {
      if (it.type !== "sticker") continue;
      const id = catalog.get(it.sticker);
      if (id === undefined) continue;
      const tint = Math.max(
          0,
          SEASONS.findIndex((s) => s.id === it.tint),
        ),
        cell = tint * STICKERS.length + id;
      const scale = width / it.anchor.w,
        size = 56 * it.scale * scale,
        angle = (it.rot * Math.PI) / 180;
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ] as const) {
        const x = (u - 0.5) * size,
          y = (v - 0.5) * size;
        data.push(
          (2 * (it.anchor.x * scale + x * Math.cos(angle) - y * Math.sin(angle))) / width - 1,
          1 - (2 * (it.anchor.y * scale + x * Math.sin(angle) + y * Math.cos(angle))) / height,
          ((cell % COLUMNS) + (0.5 + u * (TILE - 1)) / TILE) / COLUMNS,
          (Math.floor(cell / COLUMNS) * TILE + 0.5 + v * (TILE - 1)) / atlasHeight,
          1,
          1,
          1,
          1,
        );
      }
    }
  return { data: new Float32Array(data), split, stickers: !mixed };
}
type Cached = {
  canvas: HTMLCanvasElement;
  page: PaperPage;
  items: PageItem[];
  width: number;
  height: number;
  dpr: number;
  triangles: number;
};
export class PaperArt {
  private cache = new Map<HTMLElement, Cached>();
  painted = 0;
  constructor(
    private gpu: PresseWeb,
    private atlasHeight: number,
  ) {}
  private release(layer: HTMLElement) {
    const c = this.cache.get(layer);
    if (!c) return;
    layer.removeAttribute("data-gpu-ink");
    layer.removeAttribute("data-gpu-stickers");
    c.canvas.remove();
    c.page.free();
    this.cache.delete(layer);
  }
  clear() {
    for (const layer of this.cache.keys()) this.release(layer);
  }
  stats() {
    return {
      pages: this.cache.size,
      triangles: [...this.cache.values()].reduce((sum, c) => sum + c.triangles, 0),
      painted: this.painted,
    };
  }
  frame(dpr: number, reduced: boolean, reraster = false) {
    const visible = new Set<HTMLElement>();
    let drying = false;
    for (const layer of document.querySelectorAll<HTMLElement>(".cn-decor")) {
      const items = paperScenes.get(layer);
      if (!items?.length || visible.size >= MAX_PAGES) continue;
      const rect = layer.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.bottom <= 0 ||
        rect.top >= innerHeight ||
        rect.right <= 0 ||
        rect.left >= innerWidth
      )
        continue;
      visible.add(layer);
      let c = this.cache.get(layer);
      const width = layer.clientWidth,
        height = layer.clientHeight;
      if (!width || !height) continue;
      const scale = Math.min(dpr, Math.sqrt(MAX_PIXELS / (width * height)), 4096 / width, 4096 / height);
      if (c && (c.width !== width || c.height !== height || c.items !== items || c.dpr !== scale)) {
        this.release(layer);
        c = undefined;
      }
      if (!c) {
        const { data, split, stickers } = vertices(items, width, height, this.atlasHeight);
        if (!data.length) continue;
        const canvas = document.createElement("canvas");
        canvas.className = "cn-paper-art";
        canvas.setAttribute("aria-hidden", "true");
        canvas.width = Math.max(1, Math.floor(width * scale));
        canvas.height = Math.max(1, Math.floor(height * scale));
        // Libérer avant d'allouer la suivante, y compris lors d'un saut de six pages.
        if (this.cache.size >= MAX_PAGES) {
          const old = [...this.cache.keys()].find((node) => !visible.has(node));
          if (old) this.release(old);
        }
        const page = this.gpu.paperPage(canvas, data, split);
        c = { canvas, page, items, width, height, dpr: scale, triangles: data.length / 24 };
        this.cache.set(layer, c);
        layer.prepend(canvas);
        canvas.dataset.stickers = String(stickers);
      }
      if (!c.page.dry() || reraster || !layer.hasAttribute("data-gpu-ink")) {
        if (c.page.draw(this.gpu, reraster, !reduced)) {
          layer.setAttribute("data-gpu-ink", "");
          layer.toggleAttribute("data-gpu-stickers", c.canvas.dataset.stickers === "true");
          this.painted++;
        }
        drying ||= !c.page.dry();
      }
    }
    for (const layer of this.cache.keys()) if (!visible.has(layer)) this.release(layer);
    return drying;
  }
}
