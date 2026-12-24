/**
 * Le Worker qui prépare l'image d'un logo (métal liquide, fumée, chaleur) : un calcul point par point, de 100 à 300 ms,
 * qui figeait la page à l'ouverture et à chaque vignette.
 *
 * Les fonctions de Paper Shaders sont appelées telles quelles. Elles demandent une page : `document.createElement` et
 * `Image`. Ici, une toile hors écran tient les deux rôles, et l'image est celle que la page envoie.
 */
import { toProcessedGemSmoke, toProcessedHeatmap, toProcessedLiquidMetal } from "@paper-design/shaders";
import type { Preparation } from "./logo.ts";

export type Demande = { n: number; genre: Preparation; image: ImageBitmap };
export type Reponse = { n: number; blob: Blob | null };

type Toile = OffscreenCanvas & { toBlob(rendre: (b: Blob | null) => void): void };
function toile(l = 1, h = 1): Toile {
  const c = new OffscreenCanvas(l, h);
  return Object.assign(c, { toBlob: (rendre: (b: Blob | null) => void) => void c.convertToBlob({ type: "image/png" }).then(rendre, () => rendre(null)) });
}

function preparer(genre: Preparation, image: ImageBitmap): Promise<Blob> {
  return new Promise((ok, ko) => {
    const source: Toile & { onload?: () => unknown } = Object.assign(toile(image.width, image.height), { naturalWidth: image.width, naturalHeight: image.height });
    source.getContext("2d")!.drawImage(image, 0, 0);
    image.close();
    const charger = async () => {
      source.dispatchEvent(new Event("load"));
      await source.onload?.();
    };
    Object.defineProperty(source, "src", { set() { Promise.resolve().then(charger).catch(ko); } });
    // Les fonctions demandent leur image tout de suite : deux préparations ne se mélangent pas.
    Object.assign(globalThis, { document: { createElement: () => toile() }, Image: function () { return source; } });
    const nom = "logo.png";
    if (genre === "chaleur") toProcessedHeatmap(nom).then((r) => ok(r.blob), ko);
    else (genre === "liquide-metal" ? toProcessedLiquidMetal : toProcessedGemSmoke)(nom).then((r) => ok(r.pngBlob), ko);
  });
}

onmessage = async ({ data }: MessageEvent<Demande>) => {
  const blob = await preparer(data.genre, data.image).catch(() => null);
  postMessage({ n: data.n, blob } satisfies Reponse);
};
