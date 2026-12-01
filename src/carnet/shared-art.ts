import type { PageItem } from "./core.ts";
import { strokePath } from "./decor.ts";
import { mediaUrl } from "./media.ts";
import { STAMP_WIDTH, STAMP_HEIGHT, stampSvg } from "./stamp.ts";
import { WASHI_HEIGHT, washiSize, washiSvg } from "./washi.ts";
import { paletteStyle, stickerSvg } from "./stickers.ts";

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
    } else {
      const img = new Image();
      const svg =
        item.type === "sticker"
          ? stickerSvg(item.sticker)
              .replace(
                "<svg ",
                `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" style="${paletteStyle(item.tint)}" `,
              )
              .replace(' filter="url(#cn-die)"', "")
          : "";
      const src =
        item.type === "photo"
          ? await mediaUrl(item.sha)
          : "data:image/svg+xml," + encodeURIComponent(svg);
      if (!src) throw Error("Photo indisponible sur cet appareil.");
      img.src = src;
      await img.decode();
      const size = (item.type === "photo" ? 150 : 56) * item.scale * s;
      const ratio = item.type === "photo" ? item.ratio : 1;
      const w = size * Math.min(1, ratio),
        h = size / Math.max(1, ratio);
      ctx.rotate((item.rot * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    }
    ctx.restore();
  }
  return c.toDataURL("image/png");
}
