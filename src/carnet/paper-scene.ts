import type { PageItem } from "./core.ts";

// Le décor publie la même version du document aux deux peintres. Le WeakMap ne retient pas les pages fermées.
export const paperScenes = new WeakMap<HTMLElement, PageItem[]>();
export function publishPaper(layer: HTMLElement, items: PageItem[]) {
  if (paperScenes.get(layer) === items) return;
  paperScenes.set(layer, items);
  layer.dispatchEvent(new Event("carnet-paper", { bubbles: true }));
}
