import { SEASONS } from "./stickers.ts";
import { dessin, meteo } from "./textes.ts";
import { skyIcon, type Sky } from "./weather.ts";

export const STAMP_MODELS = ["dateur", "fait", "meteo", "lune"] as const;
export type StampModel = typeof STAMP_MODELS[number];
export const STAMP_WIDTH = 92;
export const STAMP_HEIGHT = 42;

export function stampName(model: string) {
  const name = STAMP_MODELS.find(id => id === model);
  return model === "mois-range" ? dessin.moisRange : name ? dessin.modelesTampons[name] : dessin.tampon;
}

export function stampDate(value: string) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return day ? `${day[3]}.${day[2]}.${day[1]}` : "";
}

const SKY_LABELS = {
  soleil: meteo.cielClair, voile: meteo.eclaircies, nuages: meteo.couvert, brume: meteo.brouillard,
  pluie: meteo.pluie, neige: meteo.neige, orage: meteo.orage,
} satisfies Record<Sky, string>;

function stampSky(value: string) {
  return (Object.keys(SKY_LABELS) as Sky[]).find(sky => sky === value);
}

export function stampCaption(model: string, value: string) {
  if (model === "dateur") return stampDate(value);
  if (model === "meteo") {
    const sky = stampSky(value);
    return sky ? SKY_LABELS[sky] : "";
  }
  return "";
}

export function stampSvg(model: string, tint: string, value: string, seed: string, id: string, paper = true) {
  const maskId = id.replace(/[^a-z0-9_-]/gi, "");
  const [ink, , , dark] = (SEASONS.find(s => s.id === tint) ?? SEASONS[2]!).palette;
  const color = `color-mix(in srgb, ${dark} 78%, ${ink})`;
  const lightInk = `color-mix(in srgb, #f8ebd3 65%, ${ink})`;
  const inkColor = paper ? `light-dark(${color}, ${lightInk})` : color;
  let hash = 2166136261;
  for (const byte of seed) hash = Math.imul(hash ^ byte.charCodeAt(0), 16777619);
  const next = () => {
    hash = (Math.imul(hash, 1664525) + 1013904223) | 0;
    return (hash >>> 16) / 65536;
  };
  const gaps = Array.from({ length: 76 }, () =>
    `M${(next() * STAMP_WIDTH).toFixed(2)} ${(next() * STAMP_HEIGHT).toFixed(2)}l${(.4 + next() * 1.7).toFixed(2)} -.25`).join("");
  const text = (label: string, y: number, size: number, tracking = ".8") =>
    `<text x="46" y="${y}" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="${size}" font-weight="700" letter-spacing="${tracking}">${label}</text>`;
  const rule = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const frame = `<path d="M7 6L84 5Q88 5 88 9L86 33Q86 36 83 36L9 37Q4 36 4 33L5 10Q5 7 7 6Z" ${rule}/>`;
  const byModel = {
    dateur: `${frame}<path d="M10 12h72M11 30h69" ${rule}/>${text(stampDate(value) || dessin.modelesTampons.dateur, 25, 10)}`,
    fait: `${frame}<path d="M15 22l6 6 11-13" ${rule}/><g transform="translate(14 0)">${text(dessin.modelesTampons.fait.toUpperCase(), 27, 16, "2")}</g>`,
    meteo: `<path d="M25 29Q15 23 25 13M67 13Q77 23 67 29" ${rule}/><g transform="translate(29 3) scale(2.2)">${skyIcon(stampSky(value) ?? "voile")}</g>`,
    lune: `<path d="M57 30A15 15 0 1 1 44 6Q35 16 42 25Q48 32 57 30ZM63 9v8m-4-4h8m-9 7v4m-2-2h4" ${rule}/>`,
    "mois-range": `${frame}<path d="M10 12h72M11 31h69" ${rule}/>${text(dessin.moisRange.toUpperCase(), 26, 11)}`,
  };
  const drawing = model === "mois-range" ? byModel[model] : byModel[STAMP_MODELS.find(m => m === model) ?? "fait"];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${STAMP_WIDTH}" height="${STAMP_HEIGHT}" viewBox="0 0 ${STAMP_WIDTH} ${STAMP_HEIGHT}"
    aria-hidden="true" focusable="false" style="color:${inkColor}">
    <defs><mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${STAMP_WIDTH}" height="${STAMP_HEIGHT}">
      <rect width="${STAMP_WIDTH}" height="${STAMP_HEIGHT}" fill="white"/><path d="${gaps}" stroke="black" stroke-width=".7" opacity=".8"/>
    </mask></defs><g mask="url(#${maskId})">${drawing}</g></svg>`;
}
