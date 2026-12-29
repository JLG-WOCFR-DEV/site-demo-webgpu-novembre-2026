/**
 * Presse — « fond » : un fond animé sous le contenu d'une section, en WebGPU, aux couleurs du site.
 *
 *   <section data-fond="degrade">…</section>
 *   <section data-fond="rayons" data-fond-origine="haut" data-fond-couleurs="#ff5a36 #7aa2ff" data-fond-base="#0d0d10">…</section>
 *
 * Attributs :
 *   data-fond             degrade (défaut) : des taches de couleur qui se mêlent ;
 *                         grain : un dégradé imprimé, au grain de papier ;
 *                         rayons : des rais de lumière depuis un point ;
 *   data-fond-forme       pour grain : vague (défaut), coins, ondes, bulles ;
 *   data-fond-origine     pour rayons : centre, haut (défaut), bas, haut-gauche, haut-droite ;
 *   data-fond-couleurs    1 à 5 couleurs #rrggbb, séparées par des espaces ;
 *   data-fond-base        la couleur sous les autres, #rrggbb ;
 *   data-fond-force       0–1 (défaut 0,6) ;
 *   data-fond-grain       0–1 (défaut 0, et 0,3 pour grain) ;
 *   data-fond-vitesse     0–3 (défaut 1 ; 0 : image fixe) ;
 *   data-fond-instant     le moment de départ, 0–999 secondes (défaut 0) : une autre composition.
 *
 * Sans `data-fond-couleurs`, la palette vient de la page : le fond et le texte de l'élément, et l'accent du site
 * (`--presse-accent`, sinon `--spot`). Chaque teinte est ramenée vers le fond jusqu'à un contraste de 7 avec le texte :
 * un titre reste lisible partout, en clair comme en sombre. Des couleurs données sont prises telles quelles.
 *
 * Le contenu reste du DOM. Dans une page du moteur, il n'est pas repeint par le GPU : il serait sous le fond.
 * Sans WebGPU : dégradés CSS fixes, mêmes couleurs. Mouvement réduit : image fixe. Hors écran : rien n'est dessiné.
 *
 * Shaders : mesh-gradient, grain-gradient et god-rays de Paper Shaders 0.0.84 (© 2026 Paper, Apache-2.0,
 * licenses/paper-shaders/), portés de GLSL en WGSL. Écarts : bruit procédural au lieu de la texture, quatre des sept
 * formes du grain, rayons sans halo ni addition (les couleurs restent celles de la palette).
 */
import { getDevice, onDeviceLost } from "../components/device.ts";
import { demanderImage } from "../gpu/rythme.ts";

/* ───────────────────────── Réglages et couleurs (fonctions pures, testées sous Node) ───────────────────────── */

export const STYLES_FOND = ["degrade", "grain", "rayons"] as const;
export type StyleFond = (typeof STYLES_FOND)[number];
/** Le shader de Paper derrière chaque style (lu par la veille, tools/veille-paper.mjs). */
export const SHADERS_FOND: Readonly<Record<StyleFond, string>> = { degrade: "mesh-gradient", grain: "grain-gradient", rayons: "god-rays" };
export const FORMES_FOND = ["vague", "coins", "ondes", "bulles"] as const;
export type FormeFond = (typeof FORMES_FOND)[number];
/** Le point d'où partent les rayons, en fraction de l'élément. */
export const ORIGINES_FOND = { centre: [0.5, 0.5], haut: [0.5, -0.12], bas: [0.5, 1.12], "haut-gauche": [-0.06, -0.12], "haut-droite": [1.06, -0.12] } as const;
export type OrigineFond = keyof typeof ORIGINES_FOND;
export const MAX_COULEURS = 5;

export interface ReglagesFond {
  readonly style: StyleFond;
  readonly forme: FormeFond;
  readonly origine: OrigineFond;
  /** Vide : la palette de la page. */
  readonly couleurs: readonly string[];
  /** Null : le fond de la page. */
  readonly base: string | null;
  readonly force: number;
  readonly grain: number;
  readonly vitesse: number;
  readonly instant: number;
}

const HEX = /^#[0-9a-f]{6}$/i;
const parmi = <T extends string>(liste: readonly T[], v: string | null): T => (liste.includes(v as T) ? (v as T) : liste[0]!);

/** Lit les attributs `data-fond*` (une valeur invalide rend le défaut). */
export function lireReglagesFond(lire: (nom: string) => string | null): ReglagesFond {
  const nombre = (nom: string, max: number, defaut: number) => {
    const brut = lire(nom)?.trim();
    const v = brut ? Number(brut) : NaN;
    return Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : defaut;
  };
  const style = parmi(STYLES_FOND, lire("data-fond"));
  const origine = lire("data-fond-origine");
  const base = lire("data-fond-base")?.trim() ?? "";
  return {
    style,
    forme: parmi(FORMES_FOND, lire("data-fond-forme")),
    origine: origine && Object.hasOwn(ORIGINES_FOND, origine) ? (origine as OrigineFond) : "haut",
    couleurs: (lire("data-fond-couleurs") ?? "").split(/[\s,]+/).filter((c) => HEX.test(c)).slice(0, MAX_COULEURS),
    base: HEX.test(base) ? base : null,
    force: nombre("data-fond-force", 1, 0.6),
    grain: nombre("data-fond-grain", 1, style === "grain" ? 0.3 : 0),
    vitesse: nombre("data-fond-vitesse", 3, 1),
    instant: nombre("data-fond-instant", 999, 0),
  };
}

/** Une couleur sRGB, chaque composante de 0 à 1. */
export type Rvb = readonly [number, number, number];
export const rvbDeHex = (h: string): Rvb => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const css = (c: Rvb) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
const melange = (a: Rvb, b: Rvb, t: number): Rvb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const luminance = (c: Rvb) => {
  const [r, v, b] = c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};
/** Le contraste WCAG de deux couleurs, de 1 à 21. */
export const contraste = (a: Rvb, b: Rvb) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** `couleur`, ramenée vers `base` juste assez pour que `texte` y garde ce contraste. Si `base` ne l'a pas, `base`. */
export function lisible(couleur: Rvb, texte: Rvb, base: Rvb, voulu = 7): Rvb {
  if (contraste(couleur, texte) >= voulu) return couleur;
  let non = 0;
  let oui = 1;
  for (let i = 0; i < 12; i++) {
    const t = (non + oui) / 2;
    if (contraste(melange(couleur, base, t), texte) >= voulu) oui = t;
    else non = t;
  }
  return melange(couleur, base, oui);
}

/** La teinte, de 0 à 360 (0 pour un gris). */
function teinte([r, v, b]: Rvb): number {
  const max = Math.max(r, v, b);
  const d = max - Math.min(r, v, b);
  if (d < 1e-4) return 0;
  return ((max === r ? (v - b) / d : max === v ? (b - r) / d + 2 : (r - v) / d + 4) * 60 + 360) % 360;
}

/** La teinte tournée de `degres`, saturation et clarté gardées (TSL). */
export function tournerTeinte(couleur: Rvb, degres: number): Rvb {
  const [r, v, b] = couleur;
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const d = max - min;
  if (d < 1e-4) return [r, v, b];
  const l = (max + min) / 2;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = teinte(couleur) + degres;
  const f = (n: number) => {
    const k = (((n + h / 30) % 12) + 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

export interface PaletteFond {
  readonly base: Rvb;
  readonly couleurs: readonly Rvb[];
}

/**
 * La palette tirée de la page : l'accent, deux teintes voisines, et un ton intermédiaire qui les relie au fond.
 * Les voisines vont vers le violet par le plus court chemin : de l'autre côté attendent l'olive (un jaune assombri) et
 * le cyan vif.
 */
export function paletteDePage(base: Rvb, texte: Rvb, accent: Rvb): PaletteFond {
  const h = teinte(accent);
  const sens = h > 110 && h < 290 ? 1 : -1;
  const teintes = [accent, tournerTeinte(accent, 26 * sens), melange(base, accent, 0.35), tournerTeinte(accent, 54 * sens)];
  return { base, couleurs: teintes.map((c) => lisible(c, texte, base)) };
}

/** Le repli CSS : ce qu'on voit sans WebGPU, et avant la première image. */
export function repliFond(r: ReglagesFond, p: PaletteFond): string {
  const c = p.couleurs.map(css);
  const en = (i: number) => c[i % c.length]!;
  const base = css(p.base);
  if (r.style === "rayons") {
    const [x, y] = ORIGINES_FOND[r.origine];
    return `radial-gradient(120% 120% at ${x * 100}% ${y * 100}%, ${en(0)} 0%, ${en(1)} 28%, ${base} 72%)`;
  }
  if (r.style === "grain") return `linear-gradient(165deg, ${base} 18%, ${c.join(", ")})`;
  const lieux = ["18% 22%", "82% 18%", "74% 84%", "22% 82%", "50% 50%"];
  return `${c.map((k, i) => `radial-gradient(62% 72% at ${lieux[i]}, ${k}, transparent)`).join(", ")}, linear-gradient(${base}, ${base})`;
}

/** Dix `vec4f` : voir `struct Fond`. */
export const FLOTTANTS_FOND = 40;
export function uniformesFond(r: ReglagesFond, p: PaletteFond, vue: { largeur: number; hauteur: number; densite: number; temps: number }): Float32Array<ArrayBuffer> {
  const d = new Float32Array(FLOTTANTS_FOND);
  d.set([vue.largeur, vue.hauteur, vue.densite, vue.temps], 0);
  d.set([r.force, r.grain, FORMES_FOND.indexOf(r.forme), p.couleurs.length], 4);
  d.set(ORIGINES_FOND[r.origine], 8);
  d.set([...p.base, 1], 12);
  p.couleurs.forEach((c, i) => d.set([...c, 1], 16 + i * 4));
  return d;
}

/** Densité du rendu : un dégradé lisse n'a rien à gagner à la pleine finesse de l'écran, un grain si. 2 Mpx au plus. */
export function densiteFond(r: ReglagesFond, largeur: number, hauteur: number, dpr: number): number {
  const voulue = r.style === "grain" || r.grain > 0 ? Math.min(dpr, 1.5) : r.style === "rayons" ? Math.min(dpr, 1) : 0.5;
  return Math.min(voulue, Math.sqrt(2_097_152 / Math.max(1, largeur * hauteur)));
}

/* ───────────────────────── WGSL ───────────────────────── */

export const FOND_WGSL = /* wgsl */ `
// Paper Shaders 0.0.84 (Apache-2.0, © 2026 Paper, shaders.paper.design) : mesh-gradient, grain-gradient, god-rays, portés en WGSL.
struct Fond {
  vue: vec4f,       // largeur et hauteur (px CSS), densité, temps (s)
  reglages: vec4f,  // force, grain, forme, nombre de couleurs
  origine: vec4f,   // origine des rayons (fraction de l'élément)
  base: vec4f,
  couleurs: array<vec4f, 6>,
};
@group(0) @binding(0) var<uniform> u: Fond;

const TAU: f32 = 6.28318530718;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, 1.0 - f32(i & 2u) * 2.0, 0.0, 1.0);
}

fn tourner(p: vec2f, a: f32) -> vec2f { return mat2x2f(cos(a), sin(a), -sin(a), cos(a)) * p; }
fn hasard1(p0: f32) -> f32 {
  var p = fract(p0 * 0.3183099) + 0.1;
  p *= p + 19.19;
  return fract(p * p);
}
fn hasard(p0: vec2f) -> f32 {
  var p = fract(p0 * vec2f(0.3183099, 0.3678794)) + 0.1;
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
/** Le hasard de la texture de Paper : un carreau de 100 cases. */
fn hasard100(p: vec2f) -> f32 { return hasard(p - 100.0 * floor(p / 100.0)); }
fn bruit(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hasard(i), hasard(i + vec2f(1.0, 0.0)), s.x), mix(hasard(i + vec2f(0.0, 1.0)), hasard(i + vec2f(1.0, 1.0)), s.x), s.y);
}
fn bruit100(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hasard100(i), hasard100(i + vec2f(1.0, 0.0)), s.x), mix(hasard100(i + vec2f(0.0, 1.0)), hasard100(i + vec2f(1.0, 1.0)), s.x), s.y);
}
fn permuter(x: vec3f) -> vec3f { let y = (x * 34.0 + 1.0) * x; return y - 289.0 * floor(y / 289.0); }
fn simplexe(v: vec2f) -> f32 {
  let C = vec4f(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  var i = floor(v + dot(v, C.yy));
  let x0 = v - i + dot(i, C.xx);
  let i1 = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), x0.x > x0.y);
  let x1 = x0 + C.xx - i1;
  let x2 = x0 + C.zz;
  i = i - 289.0 * floor(i / 289.0);
  let p = permuter(permuter(i.y + vec3f(0.0, i1.y, 1.0)) + i.x + vec3f(0.0, i1.x, 1.0));
  var m = max(vec3f(0.5) - vec3f(dot(x0, x0), dot(x1, x1), dot(x2, x2)), vec3f(0.0));
  m = m * m;
  m = m * m;
  let x = 2.0 * fract(p * C.www) - 1.0;
  let h = abs(x) - 0.5;
  let a0 = x - floor(x + 0.5);
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  return 130.0 * dot(m, vec3f(a0.x * x0.x + h.x * x0.y, a0.y * x1.x + h.y * x1.y, a0.z * x2.x + h.z * x2.y));
}

/** La sortie commune : le grain posé par-dessus (px CSS), puis un tramage d'un demi-niveau contre les bandes. */
fn finir(c0: vec3f, px: vec2f, pos: vec2f, grain: f32) -> vec4f {
  var c = c0;
  if (grain > 0.0) {
    let g = pow(mix(bruit(tourner(px, 1.0) + 3.0), bruit(tourner(px, 2.0) - 1.0), 0.5), 1.3) * 2.0 - 1.0;
    c = mix(c, vec3f(step(0.0, g)), 0.35 * pow(grain * abs(g), 0.8));
  }
  c += (fract(sin(dot(0.014 * pos, vec2f(12.9898, 78.233))) * 43758.5453123) - 0.5) / 256.0;
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}

/* mesh-gradient : chaque couleur est un point qui se promène, pesé par la distance. La base en est un de plus. */
@fragment fn degrade(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let px = pos.xy / u.vue.z;
  var uv = (px - 0.5 * u.vue.xy) / max(u.vue.x, u.vue.y) + 0.5;
  let t = 0.5 * (u.vue.w + 41.5);
  let rayon = smoothstep(0.0, 1.0, length(uv - 0.5));
  let centre = 1.0 - rayon;
  let force = 1.3 * u.reglages.x;
  for (var k = 1; k <= 2; k++) {
    let i = f32(k);
    let y = smoothstep(0.0, 1.0, uv.y);
    uv.x += force * centre / i * sin(t + i * 0.4 * y) * cos(0.2 * t + i * 2.4 * y);
    uv.y += force * centre / i * cos(t + i * 2.0 * smoothstep(0.0, 1.0, uv.x));
  }
  uv = tourner(uv - 0.5, -0.3 * rayon) + 0.5;
  var somme = vec3f(0.0);
  var poids = 0.0;
  let n = i32(u.reglages.w);
  for (var k = 0; k <= n; k++) {
    let i = f32(k);
    let a = i * 0.37;
    let lieu = 0.5 + 0.5 * vec2f(sin(t * (0.6 + fract(i / 3.0) * 0.9) + a), cos(t * (0.8 + fract((i + 1.0) / 4.0)) + a * 1.5));
    let w = 1.0 / (pow(length(uv - lieu), 3.5) + 1e-3);
    // La base ferme la liste.
    let c = select(u.base.rgb, u.couleurs[min(k, 5)].rgb, k < n);
    somme += c * w;
    poids += w;
  }
  return finir(somme / poids, px, pos.xy, u.reglages.y);
}

/* grain-gradient : une forme lente, cassée par un grain, puis coupée en paliers de couleur. */
fn nappe(p0: vec2f) -> f32 {
  var p = p0;
  var v = 0.0;
  var a = 0.2;
  for (var i = 0; i < 3; i++) {
    p = tourner(p, 0.3);
    v += bruit100(p) * a;
    p *= 1.99;
    a *= 0.6;
  }
  return v;
}
@fragment fn grain(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let px = pos.xy / u.vue.z;
  let p = px - 0.5 * u.vue.xy;
  let forme = i32(u.reglages.z + 0.5);
  var t = 0.1 * (u.vue.w + 7.0);
  var s = 0.0;
  if (forme == 0) {
    // Une onde, à l'échelle de la hauteur ; le haut reste au fond.
    let q = p * 3.2 / u.vue.y;
    let onde = cos(0.5 * q.x - 4.0 * t) * sin(1.5 * q.x + 2.0 * t) * (0.75 + 0.25 * cos(6.0 * t));
    s = smoothstep(-1.0, 1.0, q.y + onde);
  } else if (forme == 1) {
    let q = 0.6 * p / u.vue.xy;
    let marge = vec2f(0.5);
    let bg = smoothstep(vec2f(0.0), marge, q + vec2f(0.1 + 0.1 * sin(3.0 * t), 0.2 - 0.1 * sin(5.25 * t)));
    let hd = smoothstep(vec2f(0.0), marge, 1.0 - q);
    let bg2 = smoothstep(vec2f(0.0), marge, -q + vec2f(0.1 + 0.1 * sin(3.0 * t), 0.2 - 0.1 * cos(5.25 * t)));
    let hd2 = smoothstep(vec2f(0.0), marge, 1.0 + q);
    s = 1.0 - smoothstep(0.0, 1.0, 1.0 - bg.x * bg.y * hd.x * hd.y - bg2.x * bg2.y * hd2.x * hd2.y);
  } else if (forme == 2) {
    let d = length(0.8 * p / min(u.vue.x, u.vue.y));
    s = 0.5 + 0.5 * sin(pow(d, 1.2) * 5.0 - 3.0 * t);
  } else {
    t *= 2.0;
    let q = p / (1.35 * u.vue.y) * vec2f(min(1.0, 1.6 * u.vue.y / u.vue.x), 1.0);
    let c1 = 0.25 * vec2f(1.3 * sin(t), 0.2 + 1.3 * cos(0.6 * t + 4.0));
    let c2 = 0.2 * vec2f(1.2 * sin(-t), 1.3 * sin(1.6 * t));
    let c3 = 0.25 * vec2f(1.7 * cos(-0.6 * t), cos(-1.6 * t));
    let c4 = 0.3 * vec2f(1.4 * cos(0.8 * t), 1.2 * sin(-0.6 * t - 3.0));
    let l = clamp(vec4f(length(q + c1), length(q + c2), length(q + c3), length(q + c4)), vec4f(0.0), vec4f(1.0));
    s = smoothstep(0.0, 0.9, 0.5 * dot(pow(1.0 - l, vec4f(5.0)), vec4f(1.0)));
    s *= smoothstep(0.25, 0.3, s);
  }
  let g = p * 1.6;
  let base = simplexe(g * 0.5);
  let grainDist = base * simplexe(g * 0.2) - nappe(0.002 * g + 10.0) - nappe(0.003 * g);
  let sable = clamp(0.75 * base - nappe(0.001 * g) - nappe(tourner(0.4 * g, 2.0)), 0.0, 1.0);
  let n = u.reglages.w;
  s += u.reglages.x * 2.0 / n * (grainDist + 0.5);
  s += u.reglages.y * 10.0 / n * sable;
  let aa = fwidth(s);
  s = clamp(s - 0.5 / n, 0.0, 1.0);
  let douceur = 0.7;
  let couvre = smoothstep(0.0, douceur + 2.0 * aa, clamp(s * n, 0.0, 1.0));
  var c = u.couleurs[0].rgb;
  for (var k = 1; k < i32(n); k++) {
    let l = clamp(s * (n - 1.0) - f32(k - 1), 0.0, 1.0);
    c = mix(c, u.couleurs[min(k, 5)].rgb, smoothstep(0.5 - 0.5 * douceur - aa, 0.5 + 0.5 * douceur + aa, l));
  }
  return finir(mix(u.base.rgb, c, couvre), px, pos.xy, 0.0);
}

/* god-rays : pour chaque couleur, deux bruits en angle et en distance qui se multiplient. */
fn rai(uv: vec2f, r: f32, frequence: f32, durete: f32) -> f32 {
  let a = atan2(uv.y, uv.x);
  let gauche = pow(bruit100(vec2f(a * frequence, r)), durete);
  let droite = pow(bruit100(vec2f(fract(a / TAU) * TAU * frequence, r)), durete);
  return mix(droite, gauche, smoothstep(-0.15, 0.15, uv.x));
}
@fragment fn rayons(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let px = pos.xy / u.vue.z;
  let uv = (px - u.origine.xy * u.vue.xy) / max(u.vue.x, u.vue.y);
  let t = 0.2 * u.vue.w;
  let r = length(uv);
  let durete = 4.0 - 3.0 * u.reglages.x;
  let coeur = pow(0.76 * (1.0 - smoothstep(0.04, 2.0, 3.0 * r)), 5.0);
  var c = u.base.rgb;
  var reste = 1.0;
  var somme = vec3f(0.0);
  for (var k = 0; k < i32(u.reglages.w); k++) {
    let i = f32(k);
    let q = tourner(uv, i + 1.0);
    let f = mix(1.0, 3.0 + 0.5 * i, hasard1(i * 15.0)) * 2.4;
    var x = rai(q, r * (1.0 + 0.4 * i) - 3.0 * t, 5.0 * f, durete) * rai(q, 1.475 * r - 2.0 * t, 4.0 * f, durete);
    x = clamp(x + (1.0 + 4.0 * x) * coeur, 0.0, 1.0);
    somme += reste * x * u.couleurs[min(k, 5)].rgb;
    reste *= 1.0 - x;
  }
  c = somme + reste * c;
  return finir(c, px, pos.xy, u.reglages.y);
}
`;

/* ───────────────────────── Montage ───────────────────────── */

type Appareil = { device: GPUDevice; format: GPUTextureFormat; module: GPUShaderModule; pipelines: Map<StyleFond, GPURenderPipeline | "attente"> };
interface Toile {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  reglages: ReglagesFond;
  palette: PaletteFond;
  gpu?: { ctx: GPUCanvasContext; tampon: GPUBuffer; liaisons: Map<StyleFond, GPUBindGroup> };
  visible: boolean;
  /** À redessiner même si rien ne bouge. */
  sale: boolean;
}

const SEL = "[data-fond]";
const ATTRIBUTS = ["data-fond", "data-fond-forme", "data-fond-origine", "data-fond-couleurs", "data-fond-base", "data-fond-force", "data-fond-grain", "data-fond-vitesse", "data-fond-instant"];
/** Spécificité nulle : la page garde le dernier mot sur la position de sa section. */
const STYLE = `:where([data-fond]) { position: relative; isolation: isolate; }
[data-fond] > canvas[data-fond-toile] { position: absolute; inset: 0; z-index: -1; display: block; width: 100%; height: 100%; margin: 0; border-radius: inherit; pointer-events: none; }`;

const racines = new Map<symbol, ParentNode>();
const toiles = new Map<HTMLElement, Toile>();
let montage: { io: IntersectionObserver; ro: ResizeObserver; mo: MutationObserver; arreter(): void } | undefined;
let gpu: Appareil | undefined;
let annuler: (() => void) | undefined;
let reduit = false;
let avant = 0;
let temps = 0;

/** N'importe quelle couleur CSS en sRGB (null : illisible, ou transparente). */
let encrier: CanvasRenderingContext2D | null = null;
function lireCouleur(c: string): Rvb | null {
  if (!c.trim() || !CSS.supports("color", c)) return null;
  encrier ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!encrier) return null;
  encrier.clearRect(0, 0, 1, 1);
  encrier.fillStyle = c;
  encrier.fillRect(0, 0, 1, 1);
  const [r, v, b, a] = encrier.getImageData(0, 0, 1, 1).data;
  return a! < 250 ? null : [r! / 255, v! / 255, b! / 255];
}

function lirePalette(el: HTMLElement, r: ReglagesFond): PaletteFond {
  const cs = getComputedStyle(el);
  const texte = lireCouleur(cs.color) ?? [0, 0, 0];
  let base: Rvb | null = r.base ? rvbDeHex(r.base) : null;
  for (let e: HTMLElement | null = el; e && !base; e = e.parentElement) base = lireCouleur(getComputedStyle(e).backgroundColor);
  // Dans une page du moteur, <body> est transparent : le papier est dans la variable.
  base ??= lireCouleur(cs.getPropertyValue("--presse-papier")) ?? lireCouleur(cs.getPropertyValue("--paper")) ?? (luminance(texte) > 0.4 ? [0.05, 0.05, 0.06] : [1, 1, 1]);
  if (r.couleurs.length) return { base, couleurs: r.couleurs.map(rvbDeHex) };
  const accent = lireCouleur(cs.getPropertyValue("--presse-accent")) ?? lireCouleur(cs.getPropertyValue("--spot")) ?? [0.18, 0.36, 0.92];
  return paletteDePage(base, texte, accent);
}

function regler(t: Toile) {
  t.reglages = lireReglagesFond((n) => t.el.getAttribute(n));
  t.palette = lirePalette(t.el, t.reglages);
  t.canvas.style.background = repliFond(t.reglages, t.palette);
  t.sale = true;
}

/** Relit la palette de chaque fond : à appeler après un changement de couleurs que la page ne montre pas sur `<html>`. */
export function recolorerFonds() {
  for (const t of toiles.values()) {
    const p = lirePalette(t.el, t.reglages);
    if (JSON.stringify(p) !== JSON.stringify(t.palette)) regler(t);
  }
  planifier();
}

function pipelineDe(style: StyleFond): GPURenderPipeline | null {
  if (!gpu) return null;
  const deja = gpu.pipelines.get(style);
  if (deja) return deja === "attente" ? null : deja;
  const a = gpu;
  a.pipelines.set(style, "attente");
  a.device
    .createRenderPipelineAsync({ label: `fond-${style}`, layout: "auto", vertex: { module: a.module, entryPoint: "vs" }, fragment: { module: a.module, entryPoint: style, targets: [{ format: a.format }] } })
    .then((p) => (a.pipelines.set(style, p), planifier()), (e) => gpu === a && console.warn(`[presse] fond : ${style} indisponible, le dégradé CSS reste en place.`, e));
  return null;
}

const vit = (t: Toile) => !reduit && t.reglages.vitesse > 0;

function planifier() {
  if (annuler || !gpu || document.hidden) return;
  const vues = [...toiles.values()].filter((t) => t.visible);
  if (vues.some((t) => t.sale)) annuler = demanderImage(dessiner, "plein");
  else if (vues.some(vit)) annuler = demanderImage(dessiner, "lent");
}

function dessiner(maintenant: number) {
  annuler = undefined;
  if (!gpu) return;
  // Le temps ne court que pendant que le fond se voit : au retour, il reprend où il était.
  temps += Math.min(0.1, Math.max(0, (maintenant - avant) / 1000));
  avant = maintenant;
  const { device, format } = gpu;
  const enc = device.createCommandEncoder({ label: "fond" });
  let travail = false;
  let compile = false;
  for (const t of toiles.values()) {
    if (!t.visible || !(t.sale || vit(t))) continue;
    const pipeline = pipelineDe(t.reglages.style);
    if (!pipeline) {
      compile = true;
      continue;
    }
    const largeur = t.canvas.clientWidth;
    const hauteur = t.canvas.clientHeight;
    // Sans surface, rien à peindre : le ResizeObserver rappellera quand il y en aura une.
    if (largeur < 1 || hauteur < 1) {
      t.sale = false;
      continue;
    }
    const densite = densiteFond(t.reglages, largeur, hauteur, devicePixelRatio || 1);
    const [L, H] = [Math.max(1, Math.round(largeur * densite)), Math.max(1, Math.round(hauteur * densite))];
    if (t.canvas.width !== L) t.canvas.width = L;
    if (t.canvas.height !== H) t.canvas.height = H;
    if (!t.gpu) {
      const ctx = t.canvas.getContext("webgpu");
      if (!ctx) continue;
      ctx.configure({ device, format, alphaMode: "opaque" });
      t.gpu = { ctx, tampon: device.createBuffer({ label: "fond-reglages", size: FLOTTANTS_FOND * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), liaisons: new Map() };
    }
    let liaison = t.gpu.liaisons.get(t.reglages.style);
    if (!liaison) t.gpu.liaisons.set(t.reglages.style, (liaison = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: t.gpu.tampon } }] })));
    const instant = t.reglages.instant + (reduit ? 0 : temps * t.reglages.vitesse);
    device.queue.writeBuffer(t.gpu.tampon, 0, uniformesFond(t.reglages, t.palette, { largeur, hauteur, densite, temps: instant }));
    const etape = enc.beginRenderPass({ label: "fond", colorAttachments: [{ view: t.gpu.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }] });
    etape.setPipeline(pipeline);
    etape.setBindGroup(0, liaison);
    etape.draw(3);
    etape.end();
    t.sale = false;
    travail = true;
  }
  if (travail) device.queue.submit([enc.finish()]);
  // Un style encore en compilation rappellera `planifier` lui-même.
  if (travail || !compile) planifier();
}

function monter(el: HTMLElement) {
  const deja = toiles.get(el);
  if (deja) {
    // Le contenu a pu être refait autour de la toile.
    if (deja.canvas.parentNode !== el) el.prepend(deja.canvas);
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.fondToile = "";
  const reglages = lireReglagesFond((n) => el.getAttribute(n));
  const t: Toile = { el, canvas, reglages, palette: { base: [1, 1, 1], couleurs: [] }, visible: false, sale: true };
  toiles.set(el, t);
  regler(t);
  el.prepend(canvas);
  montage!.io.observe(el);
  montage!.ro.observe(el);
}

function demonter(t: Toile) {
  toiles.delete(t.el);
  montage?.io.unobserve(t.el);
  montage?.ro.unobserve(t.el);
  t.gpu?.tampon.destroy();
  t.canvas.remove();
}

function accorder() {
  const voulus = new Set<HTMLElement>();
  for (const r of racines.values()) {
    if (r instanceof HTMLElement && r.matches(SEL) && r.isConnected) voulus.add(r);
    for (const el of r.querySelectorAll<HTMLElement>(SEL)) voulus.add(el);
  }
  for (const t of [...toiles.values()]) if (!voulus.has(t.el)) demonter(t);
  for (const el of voulus) monter(el);
}

async function ouvrirGpu() {
  if (!navigator.gpu) return;
  try {
    const device = await getDevice();
    if (!montage) return;
    gpu = { device, format: navigator.gpu.getPreferredCanvasFormat(), module: device.createShaderModule({ label: "fond", code: FOND_WGSL }), pipelines: new Map() };
    planifier();
  } catch (e) {
    console.warn("[presse] fond : WebGPU indisponible, le dégradé CSS reste en place.", e);
  }
}

function demarrer() {
  if (!document.querySelector("style[data-presse-fond]")) {
    const s = document.createElement("style");
    s.dataset.presseFond = "";
    s.textContent = STYLE;
    document.head.append(s);
  }
  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  const sombre = matchMedia("(prefers-color-scheme: dark)");
  reduit = mq.matches;
  const surMouvement = () => {
    reduit = mq.matches;
    for (const t of toiles.values()) t.sale = true;
    planifier();
  };
  let attente: ReturnType<typeof setTimeout> | undefined;
  const recolorer = () => void (attente ??= setTimeout(() => ((attente = undefined), recolorerFonds()), 60));
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const t = toiles.get(e.target as HTMLElement);
      if (t) t.visible = e.isIntersecting;
    }
    planifier();
  }, { rootMargin: "80px" });
  const ro = new ResizeObserver((es) => {
    for (const e of es) {
      const t = toiles.get(e.target as HTMLElement);
      if (t) t.sale = true;
    }
    planifier();
  });
  const mo = new MutationObserver((ms) => {
    let structure = false;
    for (const m of ms) {
      const t = m.type === "attributes" ? toiles.get(m.target as HTMLElement) : undefined;
      if (t && t.el.matches(SEL)) regler(t);
      else if (m.type === "attributes" || [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeType === 1)) structure = true;
    }
    if (structure) accorder();
    planifier();
  });
  // Le thème de la page change sur <html> ou <body> (classe, style, attribut) : la palette suit.
  // (Les classes gl-* du moteur vont et viennent sans changer de couleurs.)
  const classes = (c: string | null) => (c ?? "").replace(/\bgl-\S+/g, "").trim();
  const theme = new MutationObserver((ms) => ms.some((m) => m.attributeName !== "class" || classes(m.oldValue) !== classes((m.target as Element).className)) && recolorer());
  for (const e of [document.documentElement, document.body]) theme.observe(e, { attributes: true, attributeOldValue: true, attributeFilter: ["class", "style", "data-theme", "data-systeme-actif"] });
  mq.addEventListener("change", surMouvement);
  sombre.addEventListener("change", recolorer);
  document.addEventListener("visibilitychange", planifier);
  const finPerte = onDeviceLost(() => {
    gpu = undefined;
    for (const t of toiles.values()) {
      t.gpu = undefined;
      t.sale = true;
    }
    void ouvrirGpu();
  });
  montage = {
    io, ro, mo,
    arreter() {
      montage = undefined;
      clearTimeout(attente);
      for (const o of [io, ro, mo, theme]) o.disconnect();
      mq.removeEventListener("change", surMouvement);
      sombre.removeEventListener("change", recolorer);
      document.removeEventListener("visibilitychange", planifier);
      finPerte();
      annuler?.();
      annuler = undefined;
      gpu = undefined;
    },
  };
  void ouvrirGpu();
}

function observerRacines() {
  montage?.mo.disconnect();
  for (const r of racines.values()) montage?.mo.observe(r as Node, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRIBUTS });
}

/** Arme les fonds de `racine` et ceux qui y arrivent ; rend de quoi désarmer. Plusieurs appels se partagent les éléments. */
export function initFond(racine: ParentNode = document): () => void {
  const cle = Symbol("fond");
  racines.set(cle, racine);
  if (!montage) demarrer();
  observerRacines();
  accorder();
  planifier();
  return () => {
    if (!racines.delete(cle)) return;
    accorder();
    if (racines.size) observerRacines();
    else montage?.arreter();
  };
}
