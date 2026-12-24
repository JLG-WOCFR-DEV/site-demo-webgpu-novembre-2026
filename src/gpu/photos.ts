import { bitmapDe, fichierDe } from "./decoder.ts";
import { creerPlanches, type Outils } from "./planche.ts";

/**
 * Un tableau de textures pour les photos des composants, avec sa chaîne de mipmaps
 * (une vignette lue dans une grande texture ne scintille pas).
 *
 * Chemin rapide (feuille de route A6) : la chaîne a été filtrée à la
 * construction et rangée en bande dans une seule image AVIF (data-gl-mips,
 * tools/images.py) ; on la décode une fois, hors du thread principal, et on
 * copie chaque niveau à sa place. Sinon, repli : l'original est réduit par le
 * navigateur, une fois par niveau.
 *
 * Les composants d'une page partagent le même tableau (src/gpu/planche.ts) : une photo montrée par le liquide, la
 * grille et la galerie n'y a qu'une couche. Il est libéré quand le dernier composant est démonté.
 */
const STRIP: [number, number, number] = [768, 512, 4];

type Couche = { tableau: GPUTexture; couche: number };
/** Relu avant chaque copie : le tableau a pu grandir pendant un décodage, ou la photo n'être plus attendue (null). */
type Vers = () => Couche | null;

async function enBande(device: GPUDevice, vers: Vers, url: string, width: number, height: number, mips: number) {
  const res = await fetch(url);
  if (!res.ok) return false;
  const bmp = await createImageBitmap(await res.blob());
  const v = vers();
  for (let m = 0, x = 0; v && m < mips; x += width >> m++) {
    device.queue.copyExternalImageToTexture({ source: bmp, origin: [x, 0] }, { texture: v.tableau, mipLevel: m, origin: [0, 0, v.couche] }, [width >> m, height >> m]);
  }
  bmp.close();
  return true;
}

/** Une image, déjà dans la page ou déposée, réduite par le navigateur. */
async function parImage(device: GPUDevice, vers: Vers, img: HTMLImageElement, width: number, height: number, mips: number) {
  // Une image paresseuse cachée ne se charge jamais d'elle-même.
  if (img.loading === "lazy") img.loading = "eager";
  await img.decode().catch(() => undefined);
  const fichier = fichierDe(img);
  const niveaux = Array.from({ length: mips }, (_, m) => bitmapDe(img, { resizeWidth: width >> m, resizeHeight: height >> m, resizeQuality: "high" }, fichier));
  // Une photo qui n'est plus attendue : les niveaux déjà décodés sont rendus.
  const lacher = () => niveaux.forEach((n) => void n.then((b) => b.close(), () => undefined));
  for (let m = 0; m < mips; m++) {
    const w = width >> m;
    const h = height >> m;
    const bmp = await niveaux[m]!;
    const v = vers();
    if (v) device.queue.copyExternalImageToTexture({ source: bmp }, { texture: v.tableau, mipLevel: m, origin: [0, 0, v.couche] }, [w, h]);
    bmp.close();
    if (!v) return lacher();
  }
}

function outils(device: GPUDevice, width: number, height: number, mips: number): Outils<GPUTexture, HTMLImageElement> {
  const bande = (img: HTMLImageElement) => (width === STRIP[0] && height === STRIP[1] && mips <= STRIP[2] ? img.dataset.glMips : undefined);
  const creer = (couches: number) =>
    device.createTexture({
      label: "planche-photos",
      size: [width, height, couches],
      mipLevelCount: mips,
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
    });
  return {
    max: device.limits.maxTextureArrayLayers,
    cle: (img) => new URL(bande(img) ?? img.src, location.href).href,
    creer,
    agrandir(tableau, couches) {
      const grand = creer(couches);
      const enc = device.createCommandEncoder();
      for (let m = 0; m < mips; m++) {
        enc.copyTextureToTexture({ texture: tableau, mipLevel: m }, { texture: grand, mipLevel: m }, [width >> m, height >> m, tableau.depthOrArrayLayers]);
      }
      device.queue.submit([enc.finish()]);
      tableau.destroy();
      return grand;
    },
    detruire: (tableau) => tableau.destroy(),
    async charger(img, vers) {
      const url = bande(img);
      if (url && (await enBande(device, vers, url, width, height, mips).catch(() => false))) return;
      await parImage(device, vers, img, width, height, mips);
    },
  };
}

const planches = new WeakMap<GPUDevice, Map<string, ReturnType<typeof creerPlanches<GPUTexture, HTMLImageElement>>>>();

/**
 * Les photos d'un composant dans le tableau commun de cet appareil. `couches[i]` est la couche de la photo i ;
 * `lier(fabrique)` rend une fonction à appeler à chaque image : le groupe de liaison, refait seulement si un autre
 * composant a fait grandir le tableau. `rendre()` au démontage.
 */
export async function tenirPhotos(device: GPUDevice, imgs: HTMLImageElement[], width = 768, height = 512, mips = 4) {
  const formats = planches.get(device) ?? new Map();
  planches.set(device, formats);
  const format = `${width}x${height}x${mips}`;
  const commune = formats.get(format) ?? creerPlanches(outils(device, width, height, mips));
  formats.set(format, commune);
  const tenue = await commune.tenir(imgs);
  return {
    width,
    mips,
    couches: tenue.couches,
    ajouter: tenue.ajouter,
    rendre: tenue.rendre,
    lier(fabrique: (vue: GPUTextureView) => GPUBindGroup) {
      let tableau: GPUTexture | null = null;
      let groupe: GPUBindGroup;
      return () => {
        if (tableau !== tenue.tableau()) {
          const actuel = (tableau = tenue.tableau());
          groupe = fabrique(actuel.createView({ dimension: "2d-array" }));
        }
        return groupe;
      };
    },
  };
}
export type PhotosTenues = Awaited<ReturnType<typeof tenirPhotos>>;
