import { SEASONS } from "./stickers.ts";
import { dessin } from "./textes.ts";

export const WASHI_HEIGHT = 24;
export const WASHI_LENGTH = 160;

const motifs = {
  rayures: '<path d="M-5 5L5-5M-5 17L17-5M-5 29L29-5M7 29L29 7M19 29L29 19" stroke="var(--a)" stroke-width="4"/>',
  pois: '<circle cx="6" cy="6" r="2" fill="var(--a)"/><circle cx="18" cy="18" r="2" fill="var(--b)"/>',
  vichy: '<path d="M6 0v24M0 6h24" stroke="var(--a)" stroke-width="12" opacity=".55"/><path d="M0 0h12v12H0z" fill="var(--a)" opacity=".55"/>',
  chevrons: '<path d="M-6 2l12 8L18 2l12 8M-6 14l12 8 12-8 12 8" fill="none" stroke="var(--a)" stroke-width="2"/>',
  feuilles: '<path d="M1 22Q14 19 22 3" fill="none" stroke="var(--a)"/><path d="M10 17Q4 14 7 8Q13 10 10 17ZM13 16Q17 10 23 12Q20 18 13 16ZM17 10Q12 7 15 1Q20 3 17 10Z" fill="var(--a)"/>',
  etoiles: '<path d="M7 1l1.5 4 4.5 2-4.5 1.5L7 13 5 8.5 1 7l4-2zM18 13l1.5 3.5L23 18l-3.5 1.5L18 23l-1.5-3.5L13 18l3.5-1.5z" fill="var(--a)"/>',
  vagues: '<path d="M-6 6Q0 1 6 6T18 6T30 6M-6 18Q0 13 6 18T18 18T30 18" fill="none" stroke="var(--a)" stroke-width="2"/>',
  carreaux: '<path d="M0 0h24v24H0zM12 0v24M0 12h24" fill="none" stroke="var(--a)" stroke-width="1.5"/>',
  crayon: '<path d="M2 5l8-2M14 9l8-2M4 13l7-1M11 20l11-3M1 22l4-2" stroke="var(--a)" stroke-linecap="round"/>',
  kraft: '<path d="M2 4h3m8 3h2m5 5h2M4 15h2m5 6h3" stroke="var(--a)" opacity=".35"/>',
};

export const WASHI_PATTERNS = Object.keys(motifs) as (keyof typeof motifs)[];
export function washiName(pattern: string) {
  const id = WASHI_PATTERNS.find((id) => id === pattern);
  return id ? dessin.motifsWashi[id] : dessin.washi;
}

type Point = { x: number; y: number };

export function washiSegment(start: Point, end: Point) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const nearest = Math.round(angle / 45) * 45;
  const rot = Math.abs(angle - nearest) <= 6 ? nearest : angle;
  const radians = rot * Math.PI / 180;
  return { length, rot, x: start.x + Math.cos(radians) * length / 2, y: start.y + Math.sin(radians) * length / 2 };
}

export function washiSize(length: number, scale: number) {
  return { width: length * scale, height: WASHI_HEIGHT * scale };
}

export function washiSvg(pattern: string, tint: string, length: number, tear: string, id: string, surface = "var(--paper, #fcf8ed)") {
  const motif = WASHI_PATTERNS.find((p) => p === pattern) ?? "kraft";
  const [a, b, , ink] = (SEASONS.find((s) => s.id === tint) ?? SEASONS[2]!).palette;
  const patternId = id.replace(/[^a-z0-9_-]/gi, "");
  const w = Math.max(12, length);
  const depth = Math.min(5, w / 6);
  let seed = 2166136261;
  for (const c of tear) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const edge = (x: number, direction: number, reverse: boolean) =>
    Array.from({ length: 7 }, (_, i) => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      const offset = (seed >>> 24) / 255 * depth * direction;
      return `L${(x + offset).toFixed(2)} ${(reverse ? 7 - i : i + 1) * 3}`;
    }).join("");
  const path = `M1 1L${w - 1} 1${edge(w, -1, false)}L${w - 1} 23L1 23${edge(0, 1, true)}Z`;
  const base = motif === "kraft" ? "#cca373" : a;
  const color = `color-mix(in srgb, ${surface} 75%, ${base})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${WASHI_HEIGHT}" viewBox="0 0 ${w} ${WASHI_HEIGHT}" preserveAspectRatio="none" aria-hidden="true" focusable="false" style="--a:${motif === "kraft" ? ink : a};--b:${b}">
    <defs><pattern id="${patternId}" patternUnits="userSpaceOnUse" width="24" height="24">${motifs[motif]}</pattern></defs>
    <path d="${path}" fill="${color}" style="fill-opacity:var(--cn-washi-base, 1)"/><path d="${path}" fill="url(#${patternId})" style="fill-opacity:var(--cn-washi-pattern, .43)"/>
  </svg>`;
}
