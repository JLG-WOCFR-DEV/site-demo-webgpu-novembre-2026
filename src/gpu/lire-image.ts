/**
 * Lire les pixels d'une vidéo ou d'un canvas sans figer la page.
 *
 * Leur image vit sur la carte graphique : la recopier dans un canvas du processeur fait attendre la page (100 ms à la
 * première lecture d'une vidéo, davantage si la carte est occupée). Ici, un Worker reçoit l'image (`VideoFrame`, sans
 * copie) et attend à sa place.
 */

type Demande = { n: number; image: VideoFrame; l: number; h: number };
type Reponse = { n: number; pixels: ImageData | null };

/** Envoyée au Worker sous forme de texte : elle ne se sert de rien d'extérieur. */
function travail() {
  const g = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  onmessage = ({ data }: MessageEvent<Demande>) => {
    let pixels: ImageData | null = null;
    try {
      if (g) {
        g.canvas.width = data.l;
        g.canvas.height = data.h;
        g.drawImage(data.image, 0, 0, data.l, data.h);
        pixels = g.getImageData(0, 0, data.l, data.h);
      }
    } catch {
      // Illisible : null, l'appelant fait sans.
    }
    data.image.close();
    postMessage({ n: data.n, pixels } satisfies Reponse);
  };
}

/** `undefined` : pas encore essayé ; `null` : ce navigateur ne sait pas. */
let ouvrier: Worker | null | undefined;
let numero = 0;
const attentes = new Map<number, (pixels: ImageData | null) => void>();

function ouvrir(): Worker | null {
  if (ouvrier !== undefined) return ouvrier;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof VideoFrame === "undefined") return (ouvrier = null);
  try {
    const adresse = URL.createObjectURL(new Blob([`(${travail})()`], { type: "text/javascript" }));
    ouvrier = new Worker(adresse);
    URL.revokeObjectURL(adresse);
  } catch {
    return (ouvrier = null);
  }
  ouvrier.onmessage = ({ data }: MessageEvent<Reponse>) => {
    attentes.get(data.n)?.(data.pixels);
    attentes.delete(data.n);
  };
  // Un Worker refusé (politique de sécurité de la page) : on ne le redemande plus.
  ouvrier.onerror = () => {
    ouvrier = null;
    for (const rendre of attentes.values()) rendre(null);
    attentes.clear();
  };
  return ouvrier;
}

/**
 * L'image de `src`, réduite à `l` × `h`, lue hors du fil principal. La promesse ne rejette pas (null : illisible).
 * Rend `null` tout de suite si ce navigateur ne le permet pas : à l'appelant de lire lui-même.
 */
export function lireACote(src: HTMLVideoElement | HTMLCanvasElement, l: number, h: number): Promise<ImageData | null> | null {
  const w = ouvrir();
  if (!w) return null;
  let image: VideoFrame;
  try {
    image = src instanceof HTMLVideoElement ? new VideoFrame(src) : new VideoFrame(src, { timestamp: 0 });
  } catch {
    // Pas encore d'image, ou une autre origine sans CORS : rien à lire, et rien à attendre sur le fil principal.
    return Promise.resolve(null);
  }
  return new Promise((rendre) => {
    const n = ++numero;
    attentes.set(n, rendre);
    w.postMessage({ n, image, l, h } satisfies Demande, [image]);
  });
}
