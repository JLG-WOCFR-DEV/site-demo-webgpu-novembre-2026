/**
 * Adaptateur Presse de liquid-glass-web (pavlonekrasov/liquid-glass-web, MIT) : écrit pour Presse, pas repris.
 *
 * La bibliothèque est faite de composants React ; son cœur de calcul (`core/`, et trois fichiers de `engines/` sans
 * React) est repris tel quel à côté de ce fichier. Ici, la même mécanique sans React, sur des éléments ordinaires :
 *
 *   - `monterSurface(el, …)` : ce que fait son crochet `useLiquidGlass` pour une surface (engines/useLiquidGlass.ts) —
 *     mesurer l'élément, cuire les masques d'éclairage et de teinte (`bakeLightOverlay`, `bakeBodyOverlay`) et, dans
 *     Chromium, les tuiles de déplacement de la lentille (`buildDisplacementTiles`, `lensLayout`) assemblées dans un
 *     filtre SVG que `backdrop-filter` applique au fond. Recuit seulement quand la taille, le rayon, la densité ou
 *     l'optique changent, jamais pendant un geste. Différence voulue : pas de bordure de 1 px (elle changerait la
 *     taille de l'élément) : l'arête est une ombre intérieure, et les masques sont cuits sans bordure ;
 *   - `monterFusion(groupe)` : son `GlassContainer` — les deux verres les plus proches du groupe fusionnent par un
 *     minimum lissé (`buildPolySminPath`) : un calque sous les verres porte le fond filtré (masqué par le contour
 *     commun) et un canvas WebGL2 la surface (`createUnionWebGLRenderer`, repli CPU `bakePolySminOptics`) ; pendant
 *     un mouvement, deux tuiles cuites glissent l'une sur l'autre, au repos la carte commune est cuite (65 ms après) ;
 *   - `monterEncre(porteur)` : sa lisibilité adaptative (`solveAdaptiveLegibility`, `stabilizePolarity`) avec un
 *     échantillonneur Presse (celui de la bibliothèque ne lit que des fonds unis et des canvas : celui-ci lit aussi
 *     les images et les vidéos sous le verre, à la taille où elles sont posées).
 *
 * Non repris : le palier « html-in-canvas » de Chrome 157+ (il exige de mettre la page dans un canvas
 * `layoutsubtree`, contraire au « HTML d'abord ») ; les ressorts de Motion (l'appui reste celui de Presse, en CSS) ;
 * la dispersion (dans `backdrop-filter`, la bibliothèque n'emploie qu'une seule carte : plusieurs bloquent Skia).
 *
 * Feuille : surface.css (chargée avec ce module). Chargé à la demande par src/presse/verre.ts, jamais ailleurs.
 */
import { GLASS_PHYSICS, glassDeformationForSize } from "./core/motion.ts";
import {
  bakeBodyOverlay,
  bakeLightOverlay,
  buildDisplacementTiles,
  LENS_ORDER,
  lensLayout,
  maxSpectralFactor,
  sheetScale,
  tileScale,
  type DualLightingSpec,
  type GlassOptics,
  type LensPart,
  type LensRect,
} from "./core/optics.ts";
import type { Tile } from "./core/overlay.ts";
import { resolveGlassConfig, type GlassMaterialProps, type ResolvedGlassConfig } from "./core/presets.ts";
import { bakePolySminOptics, buildCapsuleDisplacementMap, buildPolySminDisplacementMap, buildPolySminPath, type PolySminOpticsParams, type UnionCapsule } from "./core/union.ts";
import { solveAdaptiveLegibility, stabilizePolarity, type LegibilityPolarity, type PolarityStabilityState } from "./core/legibility.ts";
import type { SRGB } from "./core/color.ts";
import { createUnionWebGLRenderer, type UnionWebGLRenderer } from "./engines/unionWebgl.ts";
import { bitmapDe } from "../../gpu/decoder.ts";
import { lireACote } from "../../gpu/lire-image.ts";
import { prechauffer } from "../../gpu/prechauffe-webgl.ts";
import "./surface.css";

const SVG = "http://www.w3.org/2000/svg";
/** Mouvement réduit : la bibliothèque divise la force de la lentille par deux. */
const FORCE_REDUITE = 0.5;
/** Marge du canvas de la surface fusionnée autour du groupe (son ombre), px : celle de la bibliothèque. */
const MARGE_OMBRE = 28;

export type Palier = "refracte" | "eclaire";
export type OptionsSurface = {
  /** Les réglages, au format de la bibliothèque (`optionsOptique` de verre.ts, sans l'encre). */
  props: GlassMaterialProps;
  /** Chromium : `backdrop-filter: url(#filtre)` est accepté, la lentille déplace le fond. */
  chromium: boolean;
  /** `prefers-reduced-motion: reduce`. */
  reduit: boolean;
};

/* ───────────────────────── Communs ───────────────────────── */

let toile: HTMLCanvasElement | null = null;
let ctx2d: CanvasRenderingContext2D | null = null;
/** Une tuile RGBA → une URL PNG (une toile partagée, comme la bibliothèque). */
function encoder(tuile: Tile | { width: number; height: number; data: Uint8ClampedArray }): string | null {
  toile ??= document.createElement("canvas");
  ctx2d ??= toile.getContext("2d", { willReadFrequently: true });
  if (!ctx2d) return null;
  toile.width = tuile.width;
  toile.height = tuile.height;
  ctx2d.putImageData(new ImageData(new Uint8ClampedArray(tuile.data), tuile.width, tuile.height), 0, 0);
  return toile.toDataURL("image/png");
}

let hote: SVGSVGElement | null = null;
/** Le SVG caché qui porte les filtres et les masques (un pour la page). */
function hoteSvg(): SVGSVGElement {
  if (hote?.isConnected) return hote;
  hote = document.createElementNS(SVG, "svg");
  hote.setAttribute("aria-hidden", "true");
  hote.setAttribute("focusable", "false");
  hote.setAttribute("data-verre-optique-filtres", "");
  hote.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;pointer-events:none";
  document.body.append(hote);
  return hote;
}

const attrs = (el: Element, a: Record<string, string | number>): void => {
  for (const [k, v] of Object.entries(a)) el.setAttribute(k, String(v));
};
const placer = (el: Element, r: LensRect | null): void => {
  const x = r ?? { x: 0, y: 0, width: 0, height: 0 };
  attrs(el, { x: x.x, y: x.y, width: x.width, height: x.height });
};
const fmt = (n: number): string => String(Math.round(n * 1000) / 1000);

/** Le rayon du coin haut gauche, en px (un pourcentage est rapporté à la largeur), comme la bibliothèque. */
function rayonDe(el: HTMLElement, largeur: number): number {
  const brut = getComputedStyle(el).borderTopLeftRadius.trim().split(/\s+/)[0] ?? "0";
  const n = Number.parseFloat(brut);
  if (!Number.isFinite(n)) return 0;
  return brut.endsWith("%") ? (n / 100) * largeur : n;
}

/** La force effective de la lentille : 0 avec plus de contraste (géré plus haut : état « plat »), moitié si réduit. */
const forceDe = (c: ResolvedGlassConfig, reduit: boolean): number => (reduit ? c.strength * FORCE_REDUITE : c.strength);

function optiqueDe(c: ResolvedGlassConfig, rayon: number, reduit: boolean): GlassOptics {
  const force = forceDe(c, reduit);
  const bleu = c.dispersion > 0.01 ? maxSpectralFactor(c.dispersion) : 1;
  return {
    bezel: Math.min(c.bezel, rayon),
    thickness: c.thickness,
    ior: c.ior,
    profile: c.profile,
    minJacobian: c.minJacobian,
    maxMultiplier: Math.max(1, force) * (c.pressCompression && !reduit ? GLASS_PHYSICS.pressOpticalGain : 1) * bleu,
  };
}

const lumiereDe = (c: ResolvedGlassConfig): DualLightingSpec => ({
  angleDeg: c.lightAngleDeg,
  lift: c.lightLift,
  exponent: c.lightExponent,
  backBounce: c.backBounce,
  highlight: c.highlightColor,
  shade: c.shadeColor,
});

/** `backdrop-filter` du verre : flou, lentille (Chromium), saturation, luminosité, contraste — l'ordre de la bibliothèque. */
function fondDe(c: ResolvedGlassConfig, filtre: string | null): string {
  return (
    [
      c.blur > 0.05 ? `blur(${c.blur.toFixed(2)}px)` : "",
      filtre ? `url(#${filtre})` : "",
      Math.abs(c.saturate - 1) > 0.005 ? `saturate(${c.saturate.toFixed(2)})` : "",
      Math.abs(c.brightness - 1) > 0.005 ? `brightness(${c.brightness.toFixed(2)})` : "",
      Math.abs(c.contrast - 1) > 0.005 ? `contrast(${c.contrast.toFixed(2)})` : "",
    ]
      .filter(Boolean)
      .join(" ") || "none"
  );
}

/* ───────────────────────── Cuisson ───────────────────────── */

type Cuisson = { lumiere: { mask: string; color: string } | null; corps: string | null; lentille: { urls: [LensPart, string][]; dMax: number } | null };
/** Les verres d'une page ont souvent le même coin et la même optique, donc les mêmes images : les dernières se gardent. */
const cuissons = new Map<string, Cuisson>();
const CUISSONS_MAX = 16;

function cuissonDe(rayon: number, c: ResolvedGlassConfig, optique: GlassOptics, dpr: number, chromium: boolean): Cuisson {
  const lumiere = lumiereDe(c);
  const cle = JSON.stringify([rayon, optique, lumiere, c.tintAlpha, c.rimAlphaMin, dpr, chromium]);
  let r = cuissons.get(cle);
  if (r) cuissons.delete(cle);
  else {
    // Masques : alpha dans Chromium (lu par -webkit-mask-box-image), luminance ailleurs (mask-image).
    r = {
      lumiere: bakeLightOverlay(rayon, 0, optique, lumiere, sheetScale(dpr), chromium, encoder),
      corps: bakeBodyOverlay(rayon, 0, optique, c.tintAlpha, c.rimAlphaMin, sheetScale(dpr), chromium, encoder),
      lentille: null,
    };
    if (chromium) {
      const tuiles = buildDisplacementTiles(rayon, optique, tileScale(dpr));
      const sources: Record<LensPart, Tile> = { neutral: tuiles.neutral, ...tuiles.edges, ...tuiles.corners } as Record<LensPart, Tile>;
      r.lentille = { dMax: tuiles.dMax, urls: LENS_ORDER.flatMap((p) => { const url = encoder(sources[p]); return url ? [[p, url]] : []; }) };
    }
  }
  // La plus récente en dernier ; la plus ancienne sort.
  cuissons.set(cle, r);
  if (cuissons.size > CUISSONS_MAX) cuissons.delete(cuissons.keys().next().value!);
  return r;
}

/* ───────────────────────── Une surface ───────────────────────── */

type Lentille = { filtre: SVGFilterElement; parties: Record<LensPart, SVGFEImageElement>; deplacement: SVGFEDisplacementMapElement };

function creerLentille(id: string): Lentille {
  const filtre = document.createElementNS(SVG, "filter");
  attrs(filtre, { id, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB", x: 0, y: 0, width: 0, height: 0 });
  const parties = {} as Record<LensPart, SVGFEImageElement>;
  const fusion = document.createElementNS(SVG, "feMerge");
  fusion.setAttribute("result", "carte");
  for (const nom of LENS_ORDER) {
    const image = document.createElementNS(SVG, "feImage");
    attrs(image, { preserveAspectRatio: "none", result: nom });
    filtre.append(image);
    parties[nom] = image;
    const n = document.createElementNS(SVG, "feMergeNode");
    n.setAttribute("in", nom);
    fusion.append(n);
  }
  filtre.append(fusion);
  // Une seule carte linéaire dans backdrop-filter (plusieurs prises bloquent Skia, dit la bibliothèque).
  const deplacement = document.createElementNS(SVG, "feDisplacementMap");
  attrs(deplacement, { in: "SourceGraphic", in2: "carte", scale: 0, xChannelSelector: "R", yChannelSelector: "G" });
  filtre.append(deplacement);
  hoteSvg().append(filtre);
  return { filtre, parties, deplacement };
}

export type Surface = {
  /** Nouveaux réglages ; recuit seulement si la mesure ou l'optique ont changé. */
  regler(o: OptionsSurface): void;
  /** La configuration résolue (celle de la bibliothèque), lue par la fusion et l'encre. */
  readonly config: ResolvedGlassConfig;
  detruire(): void;
};

const PROPRIETES = [
  "--optique-fond",
  "--optique-ombre",
  "--optique-arete",
  "--optique-lumiere-masque",
  "--optique-lumiere-couleur",
  "--optique-corps-masque",
  "--optique-corps-couleur",
  "--optique-lueur-r",
];
let compteur = 0;

export function monterSurface(el: HTMLElement, options: OptionsSurface): Surface {
  const id = `presse-verre-optique-${++compteur}`;
  let o = options;
  let config = resolveGlassConfig(o.props);
  let lentille: Lentille | null = null;
  let cle = "";
  // Lueur d'appui et voile de lisibilité : un seul enfant décoratif, ajouté en dernier (aucun rôle, aucun nom).
  const vide = /^(input|img|textarea|select|br|hr|video|canvas|iframe)$/i.test(el.tagName);
  const lueur = vide ? null : document.createElement("span");
  if (lueur) {
    lueur.setAttribute("aria-hidden", "true");
    lueur.setAttribute("data-verre-lueur", "");
    el.append(lueur);
  }

  const cuire = (): void => {
    const largeur = el.offsetWidth;
    const hauteur = el.offsetHeight;
    if (largeur <= 0 || hauteur <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const rayon = Math.min(rayonDe(el, largeur), largeur / 2, hauteur / 2);
    const c = config;
    const nouvelle = [largeur.toFixed(1), hauteur.toFixed(1), rayon.toFixed(1), dpr, o.chromium, o.reduit, JSON.stringify(o.props)].join("|");
    if (nouvelle === cle) return;
    cle = nouvelle;
    const palier: Palier = o.chromium ? "refracte" : "eclaire";
    el.setAttribute("data-verre-optique", palier);
    el.style.setProperty("--optique-arete", `rgb(${c.edgeRingLight ? "255 255 255" : "15 18 26"} / ${c.edgeRingAlpha.toFixed(2)})`);
    el.style.setProperty(
      "--optique-ombre",
      `0 1px 3px rgb(15 20 32 / ${(c.shadowAlpha * 0.55).toFixed(3)}), 0 8px 22px -6px rgb(15 20 32 / ${c.shadowAlpha.toFixed(3)})`,
    );
    el.style.setProperty("--optique-lueur-r", `${glassDeformationForSize(largeur, hauteur, c.pressCompression).touchGlowRadius}px`);
    // Un rayon de moins de 2 px : la bibliothèque ne cuit rien (la lentille exige biseau ≤ rayon). Le verre reste flou.
    if (rayon < 2) {
      el.style.setProperty("--optique-fond", fondDe(c, null));
      el.removeAttribute("data-verre-optique-cuit");
      lentille?.filtre.remove();
      lentille = null;
      return;
    }
    const optique = optiqueDe(c, rayon, o.reduit);
    const { lumiere, corps, lentille: tuiles } = cuissonDe(rayon, c, optique, dpr, o.chromium);
    if (lumiere && corps) {
      el.style.setProperty("--optique-lumiere-masque", `url("${lumiere.mask}")`);
      el.style.setProperty("--optique-lumiere-couleur", `url("${lumiere.color}")`);
      el.style.setProperty("--optique-corps-masque", `url("${corps}")`);
      el.style.setProperty("--optique-corps-couleur", `rgb(${c.tintColor.r} ${c.tintColor.g} ${c.tintColor.b})`);
      el.setAttribute("data-verre-optique-cuit", "");
    }
    if (!tuiles) {
      lentille?.filtre.remove();
      lentille = null;
      el.style.setProperty("--optique-fond", fondDe(c, null));
      return;
    }
    lentille ??= creerLentille(id);
    if (!lentille.filtre.isConnected) hoteSvg().append(lentille.filtre);
    for (const [p, url] of tuiles.urls) lentille.parties[p].setAttribute("href", url);
    const plan = lensLayout(largeur, hauteur, rayon, optique.bezel);
    placer(lentille.filtre, plan.region);
    placer(lentille.parties.neutral, plan.neutral);
    for (const [cote, r] of Object.entries(plan.edges)) placer(lentille.parties[cote as LensPart], r);
    for (const [coin, r] of Object.entries(plan.corners)) placer(lentille.parties[coin as LensPart], r);
    lentille.deplacement.setAttribute("scale", fmt(2 * tuiles.dMax * Math.max(0, forceDe(c, o.reduit))));
    el.style.setProperty("--optique-fond", fondDe(c, id));
  };

  const ro = new ResizeObserver(cuire);
  ro.observe(el, { box: "border-box" });
  cuire();

  return {
    regler(n) {
      o = n;
      config = resolveGlassConfig(n.props);
      cuire();
    },
    get config() {
      return config;
    },
    detruire() {
      ro.disconnect();
      lentille?.filtre.remove();
      lueur?.remove();
      for (const p of PROPRIETES) el.style.removeProperty(p);
      el.removeAttribute("data-verre-optique");
      el.removeAttribute("data-verre-optique-cuit");
    },
  };
}

/* ───────────────────────── Fusion d'un groupe ───────────────────────── */

/** À attendre avant la première fusion : son programme WebGL se compile sans figer la page. */
export const chaufferFusion = (): Promise<void> => prechauffer("verre-fusion", () => createUnionWebGLRenderer(document.createElement("canvas")));

/** Les fusions montées : elles se repeignent quand une encre change (le corps prend la polarité opposée). */
const fusionsMontees = new Set<() => void>();

export type Fusion = {
  /** Les membres (verres en moteur optique), le rayon de fusion (px) et l'optique commune. */
  regler(membres: readonly HTMLElement[], rayon: number, config: ResolvedGlassConfig, chromium: boolean, reduit: boolean): void;
  /** Recalcule la forme (un membre a bougé). */
  suivre(): void;
  detruire(): void;
};

export function monterFusion(groupe: HTMLElement): Fusion {
  const n = ++compteur;
  const idFiltre = `presse-verre-fusion-${n}`;
  const idMasque = `presse-verre-masque-${n}`;
  let membres: readonly HTMLElement[] = [];
  let k = 0;
  let config = resolveGlassConfig();
  let chromium = false;
  let reduit = false;

  // Le calque commun : sous les verres (z-index des enfants, dans la feuille), ajouté en dernier.
  const calque = document.createElement("div");
  calque.setAttribute("aria-hidden", "true");
  calque.setAttribute("data-verre-union", "");
  calque.hidden = true;
  const fond = document.createElement("div");
  fond.setAttribute("data-verre-union-fond", "");
  const surface = document.createElement("canvas");
  surface.setAttribute("data-verre-union-surface", "");
  calque.append(fond, surface);
  groupe.append(calque);

  const masque = document.createElementNS(SVG, "mask");
  attrs(masque, { id: idMasque, maskUnits: "userSpaceOnUse", maskContentUnits: "userSpaceOnUse", x: 0, y: 0, width: 0, height: 0 });
  const chemin = document.createElementNS(SVG, "path");
  chemin.setAttribute("fill", "#fff");
  masque.append(chemin);
  hoteSvg().append(masque);

  let noeud: { filtre: SVGFilterElement; barre: SVGFEImageElement; orbe: SVGFEImageElement; deplacement: SVGFEDisplacementMapElement } | null = null;
  const filtreFusion = (): NonNullable<typeof noeud> => {
    if (noeud) return noeud;
    const filtre = document.createElementNS(SVG, "filter");
    attrs(filtre, { id: idFiltre, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
    const neutre = document.createElementNS(SVG, "feFlood");
    attrs(neutre, { "flood-color": "rgb(128,128,128)", "flood-opacity": 1, result: "neutre" });
    const barre = document.createElementNS(SVG, "feImage");
    attrs(barre, { preserveAspectRatio: "none", result: "barre" });
    const orbe = document.createElementNS(SVG, "feImage");
    attrs(orbe, { preserveAspectRatio: "none", result: "orbe" });
    const fusion = document.createElementNS(SVG, "feMerge");
    fusion.setAttribute("result", "carte");
    for (const s of ["neutre", "barre", "orbe"]) {
      const m = document.createElementNS(SVG, "feMergeNode");
      m.setAttribute("in", s);
      fusion.append(m);
    }
    const deplacement = document.createElementNS(SVG, "feDisplacementMap");
    attrs(deplacement, { in: "SourceGraphic", in2: "carte", xChannelSelector: "R", yChannelSelector: "G" });
    filtre.append(neutre, barre, orbe, fusion, deplacement);
    hoteSvg().append(filtre);
    return (noeud = { filtre, barre, orbe, deplacement });
  };

  let gl: UnionWebGLRenderer | null | undefined;
  let dernier: { w: number; h: number; dpr: number; k: number; encre: string; a: UnionCapsule; b: UnionCapsule } | null = null;
  let mode: "aucun" | "mouvement" | "repos" = "aucun";
  let cache: { cle: string; barre: string; orbe: string; dMax: number } | null = null;
  let minuterie = 0;
  let fondus: HTMLElement[] = [];

  const posFond = (avecFiltre: boolean): void => {
    fond.style.setProperty("--optique-fond", fondDe(config, avecFiltre ? idFiltre : null));
  };

  const encreDe = (): string => groupe.closest("[data-verre-encre-etat]")?.getAttribute("data-verre-encre-etat") ?? "";

  const specs = (a: UnionCapsule, b: UnionCapsule): { optique: GlassOptics; force: number } => {
    const rayon = Math.min(a.r, a.hw, a.hh, b.r, b.hw, b.hh);
    return { optique: optiqueDe(config, rayon, reduit), force: forceDe(config, reduit) };
  };

  const peindre = (w: number, h: number, a: UnionCapsule, b: UnionCapsule): void => {
    const dpr = window.devicePixelRatio || 1;
    const { optique } = specs(a, b);
    const c = config;
    const encre = encreDe();
    const corps = encre === "clair" ? { r: 12, g: 16, b: 26 } : encre === "sombre" ? { r: 250, g: 251, b: 254 } : c.tintColor;
    const p: PolySminOpticsParams = {
      optics: optique,
      lighting: lumiereDe(c),
      bodyRgb: corps,
      bodyAlpha: c.tintAlpha,
      rimAlphaMin: c.rimAlphaMin,
      scrimRgb: { r: 0, g: 0, b: 0 },
      scrimAlpha: 0,
      edgeRgb: c.edgeRingLight ? { r: 255, g: 255, b: 255 } : { r: 15, g: 18, b: 26 },
      edgeAlpha: c.edgeRingAlpha,
      borderWidth: c.edgeRingAlpha > 0.005 ? 1 : 0,
      shadowAlpha: c.shadowAlpha,
      padCss: MARGE_OMBRE,
      scale: sheetScale(dpr),
    };
    if (gl === undefined) gl = createUnionWebGLRenderer(surface);
    if (gl?.render(w, h, a, b, k, p)) return;
    const t = bakePolySminOptics(w, h, a, b, k, p);
    if (surface.width !== t.width || surface.height !== t.height) {
      surface.width = t.width;
      surface.height = t.height;
    }
    surface.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(t.data), t.width, t.height), 0, 0);
  };

  /** Pendant un mouvement : deux tuiles cuites une fois, déplacées à chaque image (aucun encodage PNG par image). */
  const deplacerEnMouvement = (w: number, h: number, a: UnionCapsule, b: UnionCapsule): void => {
    const { optique, force } = specs(a, b);
    if (!chromium || force <= 0.01) {
      posFond(false);
      mode = "aucun";
      return;
    }
    const f = filtreFusion();
    const dpr = window.devicePixelRatio || 1;
    const [g, d] = a.cx <= b.cx ? [a, b] : [b, a];
    const cleCache = [g.hw, g.hh, d.hw, d.hh, optique.profile, optique.bezel, optique.thickness, optique.ior, optique.minJacobian, optique.maxMultiplier ?? 1, tileScale(dpr)]
      .map((x) => (typeof x === "number" ? x.toFixed(3) : x))
      .join("|");
    if (!cache || cache.cle !== cleCache) {
      const s = tileScale(dpr);
      const rb = buildCapsuleDisplacementMap(g.hw * 2, g.hh * 2, g.r, optique, s);
      const ro = buildCapsuleDisplacementMap(d.hw * 2, d.hh * 2, d.r, optique, s);
      const ub = encoder(rb.tile);
      const uo = encoder(ro.tile);
      if (!ub || !uo) return;
      cache = { cle: cleCache, barre: ub, orbe: uo, dMax: Math.max(rb.dMax, ro.dMax) };
    }
    attrs(f.filtre, { x: 0, y: 0, width: w.toFixed(2), height: h.toFixed(2) });
    if (mode !== "mouvement" || f.barre.getAttribute("href") !== cache.barre) {
      f.barre.setAttribute("href", cache.barre);
      f.orbe.setAttribute("href", cache.orbe);
    }
    attrs(f.barre, { x: (g.cx - g.hw).toFixed(2), y: (g.cy - g.hh).toFixed(2), width: (g.hw * 2).toFixed(2), height: (g.hh * 2).toFixed(2) });
    attrs(f.orbe, { x: (d.cx - d.hw).toFixed(2), y: (d.cy - d.hh).toFixed(2), width: (d.hw * 2).toFixed(2), height: (d.hh * 2).toFixed(2) });
    const echelle = 2 * cache.dMax * Math.max(0, force);
    f.deplacement.setAttribute("scale", fmt(echelle));
    posFond(echelle > 0.05);
    mode = "mouvement";
  };

  /** Au repos : la carte commune (le col entre les deux formes compris), cuite une fois. */
  const cuireAuRepos = (): void => {
    const s = dernier;
    if (!s) return;
    peindre(s.w, s.h, s.a, s.b);
    const { optique, force } = specs(s.a, s.b);
    if (!chromium || force <= 0.01) {
      posFond(false);
      mode = "aucun";
      return;
    }
    const f = filtreFusion();
    const { tile, dMax } = buildPolySminDisplacementMap(s.w, s.h, s.a, s.b, k, optique, tileScale(window.devicePixelRatio || 1));
    const url = encoder(tile);
    if (!url) return;
    const w = s.w.toFixed(2);
    const h = s.h.toFixed(2);
    attrs(f.filtre, { x: 0, y: 0, width: w, height: h });
    attrs(f.barre, { x: 0, y: 0, width: w, height: h, href: url });
    attrs(f.orbe, { x: 0, y: 0, width: 0, height: 0 });
    const echelle = 2 * dMax * Math.max(0, force);
    f.deplacement.setAttribute("scale", fmt(echelle));
    posFond(echelle > 0.05);
    mode = "repos";
  };

  const defondre = (): void => {
    for (const el of fondus) el.removeAttribute("data-verre-fondu");
    fondus = [];
  };

  const vider = (): void => {
    groupe.removeAttribute("data-verre-fusion-etat");
    calque.hidden = true;
    defondre();
    dernier = null;
    mode = "aucun";
    if (minuterie) clearTimeout(minuterie);
    minuterie = 0;
  };

  const suivre = (): void => {
    if (k <= 0 || membres.length < 2) return vider();
    const w = groupe.clientWidth;
    const h = groupe.clientHeight;
    if (w <= 4 || h <= 4) return vider();
    const cr = groupe.getBoundingClientRect();
    const ox = cr.left + groupe.clientLeft;
    const oy = cr.top + groupe.clientTop;
    const capsules: { el: HTMLElement; c: UnionCapsule }[] = [];
    for (const el of membres) {
      const r = el.getBoundingClientRect();
      if (r.width <= 4 || r.height <= 4) continue;
      const hw = r.width / 2;
      const hh = r.height / 2;
      capsules.push({ el, c: { cx: r.left - ox + hw, cy: r.top - oy + hh, hw, hh, r: Math.max(2, Math.min(rayonDe(el, r.width), hw, hh)) } });
    }
    if (capsules.length < 2) return vider();
    // La paire la plus proche (bord à bord, horizontalement) : la bibliothèque fusionne deux formes.
    let paire: [(typeof capsules)[number], (typeof capsules)[number]] = [capsules[0]!, capsules[1]!];
    let mieux = Infinity;
    for (let i = 0; i < capsules.length; i++)
      for (let j = i + 1; j < capsules.length; j++) {
        const [g, d] = capsules[i]!.c.cx <= capsules[j]!.c.cx ? [capsules[i]!, capsules[j]!] : [capsules[j]!, capsules[i]!];
        const ecart = d.c.cx - d.c.hw - (g.c.cx + g.c.hw);
        if (ecart < mieux) {
          mieux = ecart;
          paire = [g, d];
        }
      }
    const [a, b] = paire;
    const contour = buildPolySminPath(a.c, b.c, k);
    if (!contour) return vider();
    groupe.setAttribute("data-verre-fusion-etat", "fondu");
    calque.hidden = false;
    if (!fondus.includes(a.el) || !fondus.includes(b.el)) {
      defondre();
      fondus = [a.el, b.el];
      for (const el of fondus) el.setAttribute("data-verre-fondu", "");
    }
    const dpr = window.devicePixelRatio || 1;
    const encre = encreDe();
    const p = dernier;
    const bouge =
      !p ||
      p.encre !== encre ||
      Math.abs(p.dpr - dpr) > 0.01 ||
      Math.abs(p.k - k) > 0.05 ||
      Math.abs(p.w - w) > 0.05 ||
      Math.abs(p.h - h) > 0.05 ||
      Math.abs(p.a.cx - a.c.cx) > 0.02 ||
      Math.abs(p.a.cy - a.c.cy) > 0.02 ||
      Math.abs(p.b.cx - b.c.cx) > 0.02 ||
      Math.abs(p.b.cy - b.c.cy) > 0.02 ||
      Math.abs(p.a.hw - a.c.hw) > 0.05 ||
      Math.abs(p.b.hw - b.c.hw) > 0.05 ||
      Math.abs(p.a.r - a.c.r) > 0.1 ||
      Math.abs(p.b.r - b.c.r) > 0.1;
    if (!bouge) return;
    dernier = { w, h, dpr, k, encre, a: a.c, b: b.c };
    masque.setAttribute("width", w.toFixed(2));
    masque.setAttribute("height", h.toFixed(2));
    chemin.setAttribute("d", contour.path);
    const ref = `url(#${idMasque})`;
    fond.style.setProperty("-webkit-mask-image", ref);
    fond.style.setProperty("mask-image", ref);
    peindre(w, h, a.c, b.c);
    deplacerEnMouvement(w, h, a.c, b.c);
    if (minuterie) clearTimeout(minuterie);
    minuterie = window.setTimeout(() => {
      minuterie = 0;
      cuireAuRepos();
    }, 65);
  };

  // Les membres bougent par des transitions CSS (appui, mise en page) : on suit chaque image tant qu'il en court une.
  let courantes = 0;
  let image = 0;
  const boucle = (): void => {
    image = 0;
    suivre();
    if (courantes > 0) image = requestAnimationFrame(boucle);
  };
  const debut = (e: Event): void => {
    if (!membres.includes(e.target as HTMLElement)) return;
    courantes++;
    if (!image) image = requestAnimationFrame(boucle);
  };
  const fin = (e: Event): void => {
    if (!membres.includes(e.target as HTMLElement)) return;
    courantes = Math.max(0, courantes - 1);
    if (!image) image = requestAnimationFrame(boucle);
  };
  groupe.addEventListener("transitionrun", debut);
  groupe.addEventListener("transitionend", fin);
  groupe.addEventListener("transitioncancel", fin);
  const ro = new ResizeObserver(() => suivre());
  ro.observe(groupe);
  addEventListener("resize", suivre);
  fusionsMontees.add(suivre);

  return {
    regler(m, rayon, c, chr, red) {
      const optiqueChange = JSON.stringify(c) !== JSON.stringify(config) || chr !== chromium || red !== reduit || rayon !== k;
      for (const el of membres) if (!m.includes(el)) ro.unobserve(el);
      for (const el of m) if (!membres.includes(el)) ro.observe(el);
      membres = m;
      k = rayon;
      config = c;
      chromium = chr;
      reduit = red;
      if (optiqueChange) {
        cache = null;
        dernier = null;
      }
      suivre();
    },
    suivre,
    detruire() {
      vider();
      ro.disconnect();
      fusionsMontees.delete(suivre);
      removeEventListener("resize", suivre);
      groupe.removeEventListener("transitionrun", debut);
      groupe.removeEventListener("transitionend", fin);
      groupe.removeEventListener("transitioncancel", fin);
      if (image) cancelAnimationFrame(image);
      gl?.destroy();
      calque.remove();
      masque.remove();
      noeud?.filtre.remove();
    },
  };
}

/* ───────────────────────── Encre adaptative ───────────────────────── */

type Source = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
/** Les couleurs se lisent sur une copie de 64 px : dix pixels lus un à un sur l'original coûtaient quarante fois plus. */
const REDUCTION = 64;
/** Une photo se réduit hors du fil principal, une fois. */
const photos = new WeakMap<HTMLImageElement, { src: string; image: ImageData | null | undefined }>();
/** Une vidéo ou un canvas change : relu au plus tard toutes les 250 ms ; en attendant la suivante, la dernière image sert. */
const vivantes = new WeakMap<Source, { image: ImageData | null | undefined; lue: number; attendue: boolean; neuve: boolean }>();
const FRAICHEUR = 250;
/** Les encres à relire quand une photo réduite arrive. */
const relectures = new Set<() => void>();

let reducteur: CanvasRenderingContext2D | null = null;
function reduire(src: CanvasImageSource, l: number, h: number): ImageData | null {
  reducteur ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!reducteur) return null;
  Object.assign(reducteur.canvas, { width: l, height: h });
  try {
    reducteur.drawImage(src, 0, 0, l, h);
    return reducteur.getImageData(0, 0, l, h);
  } catch {
    // Une autre origine sans CORS souille la toile : la suivante repart d'une toile neuve.
    reducteur = null;
    return null;
  }
}
/** `undefined` : elle arrive ; `null` : illisible, on passe à la couche du dessous. */
function reductionDe(src: Source, nw: number, nh: number): ImageData | null | undefined {
  const e = Math.min(1, REDUCTION / Math.max(nw, nh));
  const l = Math.max(1, Math.round(nw * e)), h = Math.max(1, Math.round(nh * e));
  if (!(src instanceof HTMLImageElement)) {
    let v = vivantes.get(src);
    if (!v) vivantes.set(src, (v = { image: undefined, lue: -Infinity, attendue: false, neuve: false }));
    if (v.neuve) {
      // Sa fraîcheur part de sa première lecture : un appareil lent ne redemande pas sans fin.
      v.neuve = false;
      v.lue = performance.now();
    }
    if (v.attendue || performance.now() - v.lue < FRAICHEUR) return v.image;
    const vue = v;
    const lecture = lireACote(src, l, h);
    if (!lecture) {
      v.lue = performance.now();
      return (v.image = reduire(src, l, h));
    }
    v.attendue = true;
    void lecture.then((image) => {
      Object.assign(vue, { image, attendue: false, neuve: true });
      relectures.forEach((relire) => relire());
    });
    return v.image;
  }
  const adresse = src.currentSrc || src.src;
  const connue = photos.get(src);
  if (connue?.src === adresse) return connue.image;
  const r: { src: string; image: ImageData | null | undefined } = { src: adresse, image: undefined };
  photos.set(src, r);
  void bitmapDe(src, { resizeWidth: l, resizeHeight: h })
    .then((b) => {
      r.image = reduire(b, l, h);
      b.close();
    })
    .catch(() => (r.image = null))
    .then(() => relectures.forEach((relire) => relire()));
  return undefined;
}

/** La couleur d'une image, d'une vidéo ou d'un canvas sous le point (x, y) de l'écran ; null si illisible, undefined si elle arrive. */
function pixelDe(src: Source, x: number, y: number): SRGB | null | undefined {
  const r = src.getBoundingClientRect();
  const nw = src instanceof HTMLImageElement ? src.naturalWidth : src instanceof HTMLVideoElement ? src.videoWidth : src.width;
  const nh = src instanceof HTMLImageElement ? src.naturalHeight : src instanceof HTMLVideoElement ? src.videoHeight : src.height;
  if (r.width <= 0 || r.height <= 0 || nw <= 0 || nh <= 0) return null;
  // object-fit : fill (défaut), cover, contain — centré (la position la plus courante).
  const ajuste = src instanceof HTMLCanvasElement ? "fill" : getComputedStyle(src).objectFit;
  let sx = nw / r.width;
  let sy = nh / r.height;
  let dx = 0;
  let dy = 0;
  if (ajuste === "cover" || ajuste === "contain") {
    const e = ajuste === "cover" ? Math.max(r.width / nw, r.height / nh) : Math.min(r.width / nw, r.height / nh);
    sx = sy = 1 / e;
    dx = (r.width - nw * e) / 2;
    dy = (r.height - nh * e) / 2;
  }
  const u = (x - r.left - dx) * sx;
  const v = (y - r.top - dy) * sy;
  if (u < 0 || v < 0 || u >= nw || v >= nh) return null;
  const image = reductionDe(src, nw, nh);
  if (!image) return image;
  const i = 4 * (Math.floor((v / nh) * image.height) * image.width + Math.floor((u / nw) * image.width));
  const d = image.data;
  return d[i + 3]! > 20 ? [d[i]!, d[i + 1]!, d[i + 2]!] : null;
}

const RGBA = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/;
function fondUni(el: Element): SRGB | null {
  const m = RGBA.exec(getComputedStyle(el).backgroundColor);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? Number.parseFloat(m[4]) / 100 : Number(m[4]);
  return a >= 0.9 ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Dix points sous les verres (deux rangées de cinq), en sautant les verres, leurs groupes décoratifs et le porteur. null : une photo arrive. */
function echantillonner(cibles: readonly HTMLElement[], porteur: HTMLElement): SRGB[] | null {
  const exclu = (el: Element): boolean =>
    cibles.some((c) => c.contains(el)) || el.closest("[data-verre-union], [data-verre-lueur]") != null || (porteur.contains(el) && el !== porteur && el.closest("[data-verre]") != null);
  const points: SRGB[] = [];
  let attendue = false;
  for (const cible of cibles) {
    const r = cible.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) continue;
    for (const ry of [0.28, 0.72])
      for (let i = 0; i < 5; i++) {
        const x = r.left + ((i + 0.5) / 5) * r.width;
        const y = r.top + r.height * ry;
        // Hors de l'écran, elementsFromPoint ne voit rien : on ne lit que les points visibles (relu au défilement).
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        let trouve: SRGB | null = null;
        for (const el of document.elementsFromPoint(x, y)) {
          if (exclu(el)) continue;
          if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement) {
            const pixel = pixelDe(el, x, y);
            if (pixel === undefined) {
              attendue = true;
              break;
            }
            trouve = pixel;
          }
          trouve ??= fondUni(el);
          if (trouve) break;
        }
        points.push(trouve ?? fondUni(document.body) ?? fondUni(document.documentElement) ?? [255, 255, 255]);
      }
  }
  return attendue ? null : points;
}

export type Encre = {
  /** Les verres qui lisent le fond, leur opacité de corps (la base du voile), le fond est-il vivant (vidéo). */
  regler(cibles: readonly HTMLElement[], opaciteCorps: number, vivant: boolean): void;
  detruire(): void;
};

/**
 * Encre adaptative d'un porteur (le verre lui-même, ou le groupe qui porte `data-verre-encre="auto"` : tout le groupe
 * prend la même décision, comme dans la bibliothèque). Pose `data-verre-encre-etat` (`clair` : encre claire sur un
 * fond sombre ; `sombre` : l'inverse) et le voile `--optique-voile` / `--optique-voile-alpha`. Relu au défilement, au
 * redimensionnement, au chargement d'une image ; toutes les 300 ms si le fond est vivant. Un changement de polarité
 * doit tenir 220 ms avant d'être posé (pas de clignotement au défilement).
 */
export function monterEncre(porteur: HTMLElement): Encre {
  let cibles: readonly HTMLElement[] = [];
  let base = 0.18;
  let etat: PolarityStabilityState = { committed: null, candidate: null, candidateSince: null };
  let attente = 0;
  let image = 0;
  let vivantId = 0;
  let retard = 0;
  let lu = -Infinity;

  const lire = (): void => {
    image = 0;
    lu = performance.now();
    if (!cibles.length) return;
    const points = echantillonner(cibles, porteur);
    if (!points?.length) return;
    const precedente: LegibilityPolarity | undefined = etat.committed ?? undefined;
    const res = solveAdaptiveLegibility(points, { baseTintAlpha: base, previousPolarity: precedente });
    const obs = stabilizePolarity(etat, res.polarity, performance.now());
    etat = obs.state;
    const pose = etat.committed;
    if (pose) {
      const nom = pose === "light" ? "clair" : "sombre";
      if (porteur.getAttribute("data-verre-encre-etat") !== nom) {
        porteur.setAttribute("data-verre-encre-etat", nom);
        fusionsMontees.forEach((suivre) => suivre());
      }
      // Le voile est celui de la polarité posée : tant qu'une nouvelle n'est pas confirmée, on garde l'ancien.
      if (pose === res.polarity) {
        porteur.style.setProperty("--optique-voile", res.scrimRgb.join(" "));
        porteur.style.setProperty("--optique-voile-alpha", String(res.scrimAlpha));
      }
    }
    if (etat.candidate && !attente)
      attente = window.setTimeout(() => {
        attente = 0;
        planifier();
      }, 230);
  };
  /** Relire coûte cher (pixels des photos et des vidéos dessous) : dix fois par seconde au plus, dont une à la fin. */
  const planifier = (): void => {
    if (image || retard) return;
    const reste = 100 - (performance.now() - lu);
    if (reste <= 0) image = requestAnimationFrame(lire);
    else
      retard = window.setTimeout(() => {
        retard = 0;
        image = requestAnimationFrame(lire);
      }, reste);
  };
  const charge = (e: Event): void => {
    if (e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) planifier();
  };
  addEventListener("scroll", planifier, { capture: true, passive: true });
  addEventListener("resize", planifier);
  document.addEventListener("load", charge, true);
  relectures.add(planifier);

  return {
    regler(c, opacite, vivant) {
      cibles = c;
      base = opacite;
      if (vivant && !vivantId) vivantId = window.setInterval(planifier, 300);
      if (!vivant && vivantId) {
        clearInterval(vivantId);
        vivantId = 0;
      }
      planifier();
    },
    detruire() {
      removeEventListener("scroll", planifier, { capture: true });
      removeEventListener("resize", planifier);
      document.removeEventListener("load", charge, true);
      relectures.delete(planifier);
      if (image) cancelAnimationFrame(image);
      if (attente) clearTimeout(attente);
      if (retard) clearTimeout(retard);
      if (vivantId) clearInterval(vivantId);
      porteur.removeAttribute("data-verre-encre-etat");
      porteur.style.removeProperty("--optique-voile");
      porteur.style.removeProperty("--optique-voile-alpha");
    },
  };
}
