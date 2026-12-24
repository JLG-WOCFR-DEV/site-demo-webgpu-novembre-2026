/**
 * Une photo de la page en `ImageBitmap`, décodée hors du fil principal.
 *
 * `createImageBitmap(img)` décode sur le fil principal, à chaque appel, même après `img.decode()` : une page à trente
 * photos se figeait près d'une seconde. Depuis un `Blob`, Chrome décode à côté. Le fichier vient d'arriver pour la
 * balise : sa copie en cache suffit. Une autre origine, un SVG ou un fichier illisible : on repart de la balise.
 */
const estSvg = (type: string) => type.startsWith("image/svg");

/** Une photo répétée dans la page n'est lue qu'une fois ; oubliée deux secondes après. */
const lectures = new Map<string, Promise<Blob | null>>();

export async function fichierDe(img: HTMLImageElement): Promise<Blob | null> {
  const url = new URL(img.currentSrc || img.src, location.href);
  if (url.origin !== location.origin && url.protocol !== "blob:" && url.protocol !== "data:") return null;
  let lecture = lectures.get(url.href);
  if (!lecture) {
    lecture = fetch(url, { cache: "force-cache" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => (blob && !estSvg(blob.type) ? blob : null))
      .catch(() => null);
    lectures.set(url.href, lecture);
    void lecture.then(() => setTimeout(() => lectures.delete(url.href), 2000));
  }
  return lecture;
}

export async function bitmapDe(img: HTMLImageElement, options: ImageBitmapOptions, fichier: Promise<Blob | null> = fichierDe(img)): Promise<ImageBitmap> {
  const blob = await fichier;
  if (blob) {
    try {
      return await createImageBitmap(blob, options);
    } catch {
      // Format que ce chemin ne sait pas lire : la balise, elle, l'a affiché.
    }
  }
  return createImageBitmap(img, options);
}
