// Reproduire l'atlas avec npm run carnet:atlas. Le catalogue SVG reste la source des dessins et des palettes.
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import { STICKERS, SEASONS } from "../src/carnet/stickers.ts";
const tile = 96,
  columns = 16;
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLI_CHROMIUM || undefined });
try {
  const source = SEASONS.flatMap((season) =>
    STICKERS.map((s) => s.body.replace(/var\(--([abck])\)/g, (_, k) => season.palette["abck".indexOf(k)])),
  );
  const page = await browser.newPage();
  const width = columns * tile,
    height = Math.ceil(source.length / columns) * tile;
  const pixels = await page.evaluate(
    async ({ source, tile, columns, width, height }) => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        width +
        '" height="' +
        height +
        '">' +
        source
          .map(
            (body, i) =>
              '<svg x="' +
              (i % columns) * tile +
              '" y="' +
              Math.floor(i / columns) * tile +
              '" width="' +
              tile +
              '" height="' +
              tile +
              '" viewBox="-4 -4 72 72">' +
              body +
              "</svg>",
          )
          .join("") +
        "</svg>";
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      await img.decode();
      const g = new OffscreenCanvas(width, height).getContext("2d");
      g.drawImage(img, 0, 0);
      const bytes = g.getImageData(0, 0, width, height).data;
      for (let n = 0; n < source.length; n++) {
        const ix = (n % columns) * tile,
          iy = Math.floor(n / columns) * tile;
        const at = (x, y) => 4 * ((iy + y) * width + ix + x);
        const inside = new Uint8Array(tile * tile);
        for (let y = 0; y < tile; y++)
          for (let x = 0; x < tile; x++) inside[y * tile + x] = Number(bytes[at(x, y) + 3] >= 128);
        for (let y = 0; y < tile; y++)
          for (let x = 0; x < tile; x++) {
            const i = at(x, y),
              on = inside[y * tile + x];
            let sq = 144;
            for (let dy = -12; dy <= 12; dy++) {
              const yy = y + dy;
              if (yy < 0 || yy >= tile || dy * dy >= sq) continue;
              for (let dx = -12; dx <= 12; dx++) {
                const xx = x + dx;
                if (xx < 0 || xx >= tile || inside[yy * tile + xx] === on) continue;
                sq = Math.min(sq, dx * dx + dy * dy);
              }
            }
            const a = bytes[i + 3] / 255;
            for (let k = 0; k < 3; k++) bytes[i + k] = bytes[i + k] * a + 255 * (1 - a);
            const distance = (on ? 1 : -1) * (Math.sqrt(sq) - 0.5) + (3 * tile) / 72;
            bytes[i + 3] = 255 * Math.max(0, Math.min(1, 0.5 + distance / 16));
          }
      }
      let binary = "";
      for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(binary);
    },
    { source, tile, columns, width, height },
  );
  writeFileSync(
    new URL("../public/sdf/stickers.png", import.meta.url),
    PNG.sync.write({ width, height, data: Buffer.from(pixels, "base64") }),
  );
  console.log(source.length + " motifs et palettes, " + width + " × " + height);
} finally {
  await browser.close();
}
