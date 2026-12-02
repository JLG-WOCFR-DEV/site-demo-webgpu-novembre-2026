import type { PageItem } from "./core.ts";
import { strokePath } from "./decor.ts";
import { mediaFile } from "./media.ts";
import { PHOTO_INK, PHOTO_PAPER, photoMountSvg, photoPrintCaption, photoPrintSize } from "./photo-print.ts";
import { photos } from "./textes.ts";
import { STAMP_WIDTH, STAMP_HEIGHT, stampSvg } from "./stamp.ts";
import { WASHI_HEIGHT, washiSize, washiSvg } from "./washi.ts";
import { paletteStyle, stickerSvg } from "./stickers.ts";

function printRadius(ratio: number) {
  const size = photoPrintSize(ratio);
  return Math.hypot(size.width, size.height) / 2;
}

/** Une image de cette seule page. Aucun identifiant de média ni lien vers le carnet dans la copie. */
export async function sharedArt(items: PageItem[]) {
  if (!items.length) return "";
  const width = 800;
  const height = Math.ceil(
    Math.max(
      100,
      ...items.map((i) => {
        const tail =
          i.type === "stroke"
            ? i.points.reduce(
                (m, p, j) => (j % 3 === 1 ? Math.max(m, p) : m),
                0,
              ) +
              i.width * 4
            : i.type === "washi" ? Math.hypot(i.length, WASHI_HEIGHT) * i.scale / 2
              : i.type === "stamp" ? Math.hypot(STAMP_WIDTH, STAMP_HEIGHT) * i.scale / 2
              : i.type === "photo" ? printRadius(i.ratio) * i.scale
              : 150 * i.scale;
        return ((i.anchor.y + tail) * width) / i.anchor.w;
      }),
    ),
  );
  const scale = Math.min(1, 4096 / height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(width * scale));
  c.height = Math.ceil(height * scale);
  const ctx = c.getContext("2d");
  if (!ctx) throw Error("Dessin de la page indisponible.");
  ctx.scale(scale, scale);
  for (const item of items) {
    ctx.save();
    const s = width / item.anchor.w;
    ctx.translate(item.anchor.x * s, item.anchor.y * s);
    if (item.type === "stroke") {
      ctx.fillStyle = item.color;
      ctx.globalAlpha =
        item.tool === "surligneur" ? 0.32 : item.tool === "crayon" ? 0.72 : 1;
      ctx.fill(new Path2D(strokePath(item, s)));
    } else if (item.type === "washi" || item.type === "stamp") {
      const img = new Image();
      const svg = item.type === "washi"
        ? washiSvg(item.pattern, item.tint, item.length, item.tear, "washi", "#fcf8ed")
        : stampSvg(item.model, item.tint, item.value, item.seed, "stamp", false);
      img.src = "data:image/svg+xml," + encodeURIComponent(svg);
      await img.decode();
      const { width, height } = item.type === "washi" ? washiSize(item.length, item.scale * s)
        : { width: STAMP_WIDTH * item.scale * s, height: STAMP_HEIGHT * item.scale * s };
      ctx.rotate(item.rot * Math.PI / 180);
      if (item.type === "washi") {
        ctx.globalAlpha = 0.86;
        ctx.globalCompositeOperation = "multiply";
      }
      ctx.drawImage(img, -width / 2, -height / 2, width, height);
    } else if (item.type === "photo") {
      const file = await mediaFile(item.sha);
      if (!file) throw Error(photos.photoIndisponible);
      const overlay = new Image();
      overlay.src = "data:image/svg+xml," + encodeURIComponent(photoMountSvg(item, "print-mount"));
      await overlay.decode();
      const size = photoPrintSize(item.ratio);
      ctx.rotate(item.rot * Math.PI / 180);
      ctx.scale(item.scale * s, item.scale * s);
      ctx.translate(-size.width / 2, -size.height / 2);
      ctx.fillStyle = PHOTO_PAPER;
      ctx.fillRect(0, 0, size.width, size.height);
      const bitmap = await createImageBitmap(file);
      try { ctx.drawImage(bitmap, size.imageX, size.imageY, size.imgWidth, size.imgHeight); }
      finally { bitmap.close(); }
      ctx.fillStyle = PHOTO_INK;
      ctx.font = "500 9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(photoPrintCaption(item).text, size.width / 2, size.captionY, size.width - 8);
      ctx.drawImage(overlay, 0, 0, size.width, size.height);
    } else {
      const img = new Image();
      const svg = stickerSvg(item.sticker)
        .replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" style="${paletteStyle(item.tint)}" `)
        .replace(' filter="url(#cn-die)"', "");
      img.src = "data:image/svg+xml," + encodeURIComponent(svg);
      await img.decode();
      const size = 56 * item.scale * s;
      ctx.rotate(item.rot * Math.PI / 180);
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    }
    ctx.restore();
  }
  return c.toDataURL("image/png");
}
