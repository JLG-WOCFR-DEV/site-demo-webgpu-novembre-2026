import type { PhotoItem } from "./core.ts";
import { stampDate } from "./stamp.ts";
import { photos } from "./textes.ts";
import { washiSvg } from "./washi.ts";

const SIDE = 150;
const BORDER = 6;
const FOOT = 23;
export const PHOTO_PAPER = "#fffdf8";
export const PHOTO_INK = "#514437";

/** Les dimensions du tirage à l'échelle 1, partagées par la page et l'image de partage. */
export function photoPrintSize(ratio: number) {
  const imgWidth = SIDE * Math.min(1, ratio);
  const imgHeight = SIDE / Math.max(1, ratio);
  const width = Math.max(86, imgWidth + 2 * BORDER);
  return { width, height: imgHeight + BORDER + FOOT, imgWidth, imgHeight,
    imageX: (width - imgWidth) / 2, imageY: BORDER, captionY: BORDER + imgHeight + FOOT / 2 };
}

export function photoPrintCaption(item: Pick<PhotoItem, "takenDay" | "approx">) {
  const date = item.takenDay ? stampDate(item.takenDay) : "";
  if (!date) return { text: photos.dateInconnue, label: photos.dateInconnue };
  return item.approx ? { text: photos.dateAvecSymbole(date), label: photos.dateSourceFichier(date) } : { text: date, label: photos.datePriseDeVue(date) };
}

export function photoMountSvg(item: Pick<PhotoItem, "ratio" | "washi" | "sha">, id: string) {
  const { width, height } = photoPrintSize(item.ratio);
  let body: string;
  if (item.washi) {
    const length = Math.min(84, width * .73);
    const scale = .69;
    const tape = washiSvg("rayures", "automne", length, item.sha, id, PHOTO_PAPER);
    body = `<g transform="translate(${(width - length * scale) / 2} 0) rotate(-3 ${length * scale / 2} 0) scale(${scale})" opacity=".92">${tape}</g>`;
  } else {
    const size = Math.min(15, height / 3);
    const corner = `<path d="M0 0H${size}L0 ${size}Z" fill="#806951"/><path d="M2 ${size - 3}L${size - 3} 2" stroke="#bea286" stroke-width=".6"/>`;
    body = [
      corner,
      `<g transform="translate(${width} 0) scale(-1 1)">${corner}</g>`,
      `<g transform="translate(0 ${height}) scale(1 -1)">${corner}</g>`,
      `<g transform="translate(${width} ${height}) scale(-1 -1)">${corner}</g>`,
    ].join("");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">${body}</svg>`;
}
