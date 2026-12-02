/**
 * Carnet — autocollants et dessin à la pression posés sur les blocs (P4b).
 *
 * Chaque bloc du carnet ([data-block] : un jour, les notes de la semaine, la page ou le calendrier
 * du mois, une collection) porte une couche `.cn-decor` où vivent ses autocollants et ses traits,
 * lus dans sa page graphique (pages.ts). Positions relatives au bloc, mises à l'échelle de sa
 * largeur : un jour garde ses autocollants en vue semaine comme en vue jour, sur téléphone comme
 * sur ordinateur.
 *
 * Gestes (sans glisser-déposer obligatoire) :
 *   - poser : choisir dans la planche, puis toucher la page — ou Entrée dans la planche, posé sur
 *     le bloc qui avait le focus (ou aujourd'hui) ;
 *   - déplacer : glisser, ou flèches (Maj : par 16 px) ; il peut changer de bloc en glissant ;
 *   - tourner, agrandir : barre d'outils, ou [ ] et - + au clavier ; retirer : Suppr (Annuler) ;
 *   - dessiner : mode Dessin, au stylet (pression réelle) ou au doigt (ou stylet passif, vu comme un
 *     doigt) ; deux doigts font défiler ; une paume (contact large) est ignorée ; le stylet présent,
 *     le doigt ne dessine plus, il fait défiler ;
 *   - le stylet écrit aussi hors du mode Dessin (« Stylet partout ») : sur la page, pas sur les
 *     boutons ni les champs ; une tape du stylet reste une tape ;
 *   - tenir la pointe immobile en fin de trait : ligne, cercle, ellipse, triangle, rectangle (ink.ts) ;
 *     Maj : ligne droite ; crayon incliné : mine plus large ;
 *   - gomme : glisser sur les traits ; le bout gomme du stylet ou son bouton font de même ;
 *   - lasso : entourer des traits, puis glisser, dupliquer, retirer ;
 *   - annuler, rétablir : Ctrl+Z / Ctrl+Maj+Z, boutons, ou toucher à deux / trois doigts.
 */
import { publishPaper } from "./paper-scene.ts";
import { commun, dessin, photos } from "./textes.ts";
import { getStroke } from "perfect-freehand";
import { announce, createAutoScroll } from "@ui-sdk/core";
import { arrowGroup } from "./arrows.ts";
import type { PageItem, PhotoItem, StampItem, StickerItem, StrokeItem, WashiItem } from "./core.ts";
import { InkHistory, inverse, lassoPick, MultiTap, recognize, straight, type InkOp, type Pt, type ShapeKind } from "./ink.ts";
import { bindMediaImage, type Prepared } from "./media.ts";
import { photoMountSvg, photoPrintCaption, photoPrintSize } from "./photo-print.ts";
import type { Pages } from "./pages.ts";
import { ensureDieFilter, GROUPS, paletteStyle, SEASONS, seasonOf, stickerById, STICKERS, stickerSvg, type Season, type StickerGroup } from "./stickers.ts";
import { peelSticker, settleSticker } from "./sticker-motion.ts";
import { STAMP_WIDTH, STAMP_HEIGHT, STAMP_MODELS, stampCaption, stampName, stampSvg, type StampModel } from "./stamp.ts";
import { WASHI_LENGTH, WASHI_PATTERNS, washiName, washiSegment, washiSize, washiSvg } from "./washi.ts";

const BASE = 56; // côté d'un autocollant à l'échelle 1 (px CSS)
type Movable = Exclude<PageItem, StrokeItem>;
type Armed = { type: "sticker"; id: string; tint: Season } | { type: "stamp"; id: StampModel; tint: Season };
const NS = "http://www.w3.org/2000/svg";

export type DecorHooks = {
  pages: Pages;
  today: () => string;
  sky: (day: string) => string;
  stampPlaced: () => void;
  toast: (msg: string, action?: { label: string; run: () => void }) => void;
  readOnly: () => string | null;
};

type Tool = "encre" | "crayon" | "surligneur" | "gomme" | "lasso";
const TOOLS: { id: Tool; name: string; title?: string }[] = [
  { id: "encre", name: commun.encre, title: dessin.aideEncre },
  { id: "crayon", name: dessin.crayon, title: dessin.aideCrayon },
  { id: "surligneur", name: dessin.surligneur },
  { id: "gomme", name: dessin.gomme, title: dessin.aideGomme },
  { id: "lasso", name: dessin.lasso, title: dessin.aideLasso },
];
/** Pointe tenue immobile ce temps-là : la forme est reconnue. */
const HOLD_MS = 480;
const PEN_KEY = "carnet.stylet";
const PEN_SEEN_KEY = "carnet.stylet.vu";
/** Ce que le stylet touche sans dessiner, hors du mode Dessin (le texte d'une ligne, lui, reçoit l'encre ; une tape l'ouvre). */
const INTERACTIVE = 'button, a[href], input, textarea, select, label, [contenteditable="true"], [contenteditable=""], [role="menuitem"], [role="button"]:not([data-act="edit"]), [data-tracker], .cn-sticker, .cn-sticker-tools, .cn-pick';

function getPref(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function setPref(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* navigation privée : le réglage vaut pour la session */
  }
}

/**
 * Contact trop large pour un doigt ou une pointe : une paume, le tranchant de la main (Chrome Android
 * donne la surface de contact ; ailleurs, width/height valent 1 et rien n'est écarté).
 */
const PALM_PX = 40;
const isPalm = (e: PointerEvent) => Math.max(e.width || 0, e.height || 0) > PALM_PX;

/**
 * Pression d'un point. Souris et doigt : 0,5 (le rendu simule alors la pression d'après la vitesse).
 * Crayon : incliner le stylet élargit la mine, comme un vrai crayon couché sur le papier.
 */
function pressureOf(e: PointerEvent, tool: Tool) {
  if (e.pointerType !== "pen") return 0.5;
  let p = Math.max(0.05, e.pressure);
  if (tool === "crayon") {
    const alt = (e as PointerEvent & { altitudeAngle?: number }).altitudeAngle;
    const tilt = typeof alt === "number" ? 1 - alt / (Math.PI / 2) : Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 90);
    p = Math.min(1, p * (1 + 1.3 * Math.max(0, tilt - 0.15)));
  }
  return p;
}

/** Contour d'un trait (perfect-freehand), en chemin SVG. */
export function strokePath(item: StrokeItem, s: number) {
  const pts: [number, number, number][] = [];
  for (let i = 0; i + 2 < item.points.length; i += 3) pts.push([item.points[i]! * s, item.points[i + 1]! * s, item.points[i + 2]!]);
  return outline(pts, item.tool as Tool, item.width * s);
}
function outline(pts: [number, number, number][], tool: Tool, size: number) {
  const o = getStroke(pts, {
    size: tool === "surligneur" ? size * 5 : size * 2,
    thinning: tool === "encre" ? 0.62 : tool === "crayon" ? 0.25 : 0,
    smoothing: 0.55,
    streamline: 0.4,
    simulatePressure: pts.every((p) => p[2] === 0.5),
    start: { taper: tool === "encre" ? size * 2 : 0, cap: true },
    end: { taper: tool === "encre" ? size * 3 : 0, cap: true },
  });
  if (o.length < 2) return "";
  const f = (n: number) => n.toFixed(2);
  let d = `M${f(o[0]![0]!)} ${f(o[0]![1]!)}`;
  for (let i = 1; i < o.length; i++) {
    const a = o[i]!;
    const b = o[(i + 1) % o.length]!;
    d += ` Q${f(a[0]!)} ${f(a[1]!)} ${f((a[0]! + b[0]!) / 2)} ${f((a[1]! + b[1]!) / 2)}`;
  }
  return `${d} Z`;
}
const strokeStyle = (tool: string, color: string) => (tool === "surligneur" ? `fill:${color};opacity:.32;mix-blend-mode:multiply` : tool === "crayon" ? `fill:${color};opacity:.72` : `fill:${color}`);

export class Decor {
  private h: DecorHooks;
  private root: HTMLElement;
  private armed: Armed | null = null;
  private selected: { key: string; id: string } | null = null;
  private season: Season;
  private group: StickerGroup | "washi" | "stamps" = "saisons";
  private armedWashi: { pattern: string; tint: Season } | null = null;
  private cancelWashiDrag: (() => void) | null = null;
  private freshWashi: string | null = null;
  private peeling = new Map<string, { el: HTMLElement; finish: () => void }>();
  private drawing = false;
  private tool: Tool = "encre";
  private color = "var(--ink)";
  private width = 1.6;
  private inkTool: Tool = "encre";
  /** Un stylet a touché l'écran : le doigt ne dessine plus, il fait défiler (la paume posée). */
  private hasPen = false;
  private penAnywhere = getPref(PEN_KEY) !== "non";
  /** Un geste du stylet est en cours : ses touchstart sont retenus, la page ne défile pas sous la pointe. */
  private penBusy = false;
  private lastPen = 0;
  private liveAbort: (() => void) | null = null;
  private history = new InkHistory();
  private taps = new MultiTap();
  /** Doigts posés en mode Dessin (défilement à deux doigts). */
  private touches = new Map<number, [number, number]>();
  private picked: { key: string; ids: string[] } | null = null;
  private pickBox: HTMLElement | null = null;
  private undoBtn: HTMLButtonElement | null = null;
  private penBox: HTMLInputElement | null = null;
  private redoBtn: HTMLButtonElement | null = null;
  private lastFocusBlock: string | null = null;
  private tray: HTMLElement;
  private tools: HTMLElement;
  private drawBar: HTMLElement;

  constructor(root: HTMLElement, hooks: DecorHooks) {
    this.root = root;
    this.h = hooks;
    this.season = seasonOf(hooks.today());
    ensureDieFilter();
    this.tray = document.getElementById("cn-tray")!;
    this.drawBar = document.getElementById("cn-drawbar")!;
    this.tools = document.createElement("div");
    this.tools.className = "cn-sticker-tools";
    this.tools.hidden = true;
    this.tools.dataset.glIgnore = "";
    this.tools.setAttribute("role", "toolbar");
    this.tools.setAttribute("aria-label", dessin.autocollantSelectionne);
    document.body.append(this.tools);
    this.buildTray();
    this.buildDrawBar();
    this.wire();
  }

  /* ───── Rendu : une couche par bloc ───── */

  /** Après chaque rendu des vues : synchronise les couches de tous les blocs visibles. */
  // Une police chargée ou une vue de base intégrée peut redimensionner le papier
  // après le premier dessin. Le repère SVG doit alors suivre la taille réelle.
  private observed = new Set<HTMLElement>();
  private sizes = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const block = entry.target as HTMLElement;
      if (this.observed.has(block)) this.syncBlock(block);
    }
    this.placeTools();
  });

  sync() {
    for (const { el, finish } of this.peeling.values()) {
      if (!el.isConnected || el.closest<HTMLElement>("[data-block]")?.dataset.block !== el.dataset.key) finish();
    }
    const current = new Set(this.root.querySelectorAll<HTMLElement>("[data-block]"));
    this.h.pages.setVisible([...current].map(block => block.dataset.block!));
    for (const block of this.observed) if (!current.has(block)) this.sizes.unobserve(block);
    for (const block of current) {
      if (!this.observed.has(block)) this.sizes.observe(block);
      this.syncBlock(block);
    }
    this.observed = current;
    this.placeTools();
  }

  /** Une page a changé (chargée, ou modifiée dans un autre onglet). */
  refresh(key: string) {
    const block = this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(key)}"]`);
    if (block) this.syncBlock(block);
    this.placeTools();
  }

  /** Une photo référencée peut arriver après sa page. */
  mediaRestored(sha: string) {
    for (const print of this.root.querySelectorAll<HTMLButtonElement>(`.cn-photo[data-sha="${CSS.escape(sha)}"]`)) {
      if (!print.querySelector("img[src]")) this.loadPhoto(print, sha);
    }
  }

  private layer(block: HTMLElement) {
    let layer = block.querySelector<HTMLElement>(":scope > .cn-decor");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "cn-decor";
      layer.dataset.glIgnore = "";
      const ink = document.createElementNS(NS, "svg");
      ink.classList.add("cn-ink");
      ink.setAttribute("aria-hidden", "true");
      layer.append(ink);
      block.append(layer);
    }
    // Le même élément peut changer de bloc (collection ouverte) : la couche repart de zéro.
    if (layer.dataset.key !== block.dataset.block) {
      layer.querySelectorAll(".cn-sticker").forEach((n) => n.remove());
      layer.querySelector(".cn-ink")!.replaceChildren();
      layer.dataset.key = block.dataset.block!;
    }
    return layer;
  }

  private syncBlock(block: HTMLElement) {
    const key = block.dataset.block!;
    const items = this.h.pages.items(key);
    const layer = this.layer(block);
    publishPaper(layer,items);
    const w = block.clientWidth || 1;
    const seen = new Set<string>();
    const ink = layer.querySelector<SVGSVGElement>(".cn-ink")!;
    ink.setAttribute("viewBox", `0 0 ${w} ${Math.max(1, block.clientHeight)}`);
    for (const it of items) {
      seen.add(it.id);
      if (it.type === "sticker") this.syncSticker(layer, key, it, w);
      else if (it.type === "photo") this.syncPhoto(layer, key, it, w);
      else if (it.type === "washi") this.syncWashi(layer, key, it, w);
      else if (it.type === "stamp") this.syncStamp(layer, key, it, w);
      else this.syncStroke(ink, it, w);
    }
    for (const n of [...layer.querySelectorAll<HTMLElement>(".cn-sticker"), ...ink.querySelectorAll<SVGPathElement>("path[data-id]")]) {
      if (!seen.has(n.dataset.id!)) n.remove();
    }
    // Ordre de pile : celui de la page (z).
    let z = 1;
    for (const it of items) {
      const n = it.type !== "stroke" ? layer.querySelector<HTMLElement>(`.cn-sticker[data-id="${it.id}"]`) : null;
      if (n) n.style.zIndex = String(++z);
    }
  }

  private syncSticker(layer: HTMLElement, key: string, it: StickerItem, w: number) {
    let el = layer.querySelector<HTMLElement>(`.cn-sticker[data-id="${it.id}"]`);
    const def = stickerById.get(it.sticker);
    if (!el) {
      el = document.createElement("div");
      el.className = "cn-sticker";
      el.dataset.id = it.id;
      el.dataset.sticker = it.sticker;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      const face = document.createElement("span");
      face.className = "cn-sticker-face";
      face.innerHTML = stickerSvg(it.sticker);
      el.append(face);
      layer.append(el);
    }
    el.dataset.key = key;
    const s = w / it.anchor.w;
    const size = BASE * it.scale * s;
    el.style.cssText = `${paletteStyle(it.tint)};left:${it.anchor.x * s - size / 2}px;top:${it.anchor.y * s - size / 2}px;width:${size}px;height:${size}px;transform:rotate(${it.rot}deg)`;
    el.setAttribute("aria-label", dessin.manipulerAutocollant(def?.name ?? ""));
    el.classList.toggle("is-selected", this.selected?.id === it.id);
  }

  private syncWashi(layer: HTMLElement, key: string, it: WashiItem, w: number) {
    let tape = layer.querySelector<HTMLButtonElement>(`.cn-washi[data-id="${it.id}"]`);
    if (!tape) {
      tape = document.createElement("button");
      tape.type = "button";
      tape.className = "cn-sticker cn-washi";
      tape.dataset.id = it.id;
      tape.dataset.key = key;
      tape.setAttribute("aria-label", dessin.manipulerWashi(washiName(it.pattern)));
      tape.innerHTML = washiSvg(it.pattern, it.tint, it.length, it.tear, `cn-washi-${it.id}`);
      tape.addEventListener("click", () => this.select(key, it.id));
      if (this.freshWashi === it.id) {
        tape.classList.add("is-unrolling");
        tape.addEventListener("animationend", () => tape?.classList.remove("is-unrolling"), { once: true });
        this.freshWashi = null;
      }
      layer.append(tape);
    }
    const s = w / it.anchor.w;
    const { width, height } = washiSize(it.length, it.scale * s);
    tape.style.cssText = `left:${it.anchor.x * s - width / 2}px;top:${it.anchor.y * s - height / 2}px;width:${width}px;height:${height}px;transform:rotate(${it.rot}deg)`;
    tape.classList.toggle("is-selected", this.selected?.id === it.id);
  }

  private syncStamp(layer: HTMLElement, key: string, it: StampItem, width: number) {
    let stamp = layer.querySelector<HTMLButtonElement>(`.cn-stamp[data-id="${CSS.escape(it.id)}"]`);
    if (!stamp) {
      stamp = document.createElement("button");
      stamp.type = "button";
      stamp.className = "cn-sticker cn-stamp";
      stamp.dataset.id = it.id;
      stamp.dataset.key = key;
      stamp.dataset.model = it.model;
      const caption = stampCaption(it.model, it.value);
      const name = stampName(it.model) + (caption ? ` ${caption}` : "");
      stamp.setAttribute("aria-label", dessin.manipulerTampon(name));
      stamp.innerHTML = stampSvg(it.model, it.tint, it.value, it.seed, `cn-stamp-${it.id}`);
      stamp.addEventListener("click", () => this.select(key, it.id));
      layer.append(stamp);
    }
    const ratio = width / it.anchor.w;
    const w = STAMP_WIDTH * it.scale * ratio;
    const h = STAMP_HEIGHT * it.scale * ratio;
    stamp.style.cssText = `left:${it.anchor.x * ratio - w / 2}px;top:${it.anchor.y * ratio - h / 2}px;width:${w}px;height:${h}px;transform:rotate(${it.rot}deg)`;
    stamp.classList.toggle("is-selected", this.selected?.id === it.id);
  }

  private syncPhoto(layer: HTMLElement, key: string, it: PhotoItem, width: number) {
    let print = layer.querySelector<HTMLButtonElement>(`.cn-photo[data-id="${CSS.escape(it.id)}"]`);
    if (!print) {
      print = document.createElement("button");
      print.type = "button";
      print.className = "cn-sticker cn-photo";
      print.dataset.id = it.id;
      print.dataset.key = key;
      print.dataset.sha = it.sha;
      print.addEventListener("click", ev => {
        this.select(key, it.id);
        if (ev.detail === 0) this.tools.querySelector<HTMLButtonElement>(".cn-photo-mount [aria-pressed=true]")?.focus();
      });
      const img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      const caption = document.createElement(it.takenDay ? "time" : "span");
      caption.className = "cn-photo-date";
      if (caption instanceof HTMLTimeElement && it.takenDay) caption.dateTime = it.takenDay;
      const date = photoPrintCaption(it);
      caption.textContent = date.text;
      print.setAttribute("aria-label", dessin.manipulerPhoto(date.label));
      print.title = date.label;
      const mount = document.createElement("span");
      mount.className = "cn-photo-fastener";
      mount.setAttribute("aria-hidden", "true");
      print.append(img, caption, mount);
      layer.append(print);
      this.loadPhoto(print, it.sha);
    }
    const mount = it.washi ? "washi" : "coins";
    if (print.dataset.mount !== mount) {
      print.dataset.mount = mount;
      print.querySelector(".cn-photo-fastener")!.innerHTML = photoMountSvg(it, `cn-photo-tape-${it.id}`);
    }
    const size = photoPrintSize(it.ratio);
    const s = width / it.anchor.w;
    const scale = s * it.scale;
    const px = (value: number) => `${value * scale}px`;
    print.style.cssText = `left:${it.anchor.x * s - size.width * scale / 2}px;top:${it.anchor.y * s - size.height * scale / 2}px;
      width:${px(size.width)};height:${px(size.height)};transform:rotate(${it.rot}deg);
      --photo-x:${px(size.imageX)};--photo-y:${px(size.imageY)};--photo-w:${px(size.imgWidth)};--photo-h:${px(size.imgHeight)};
      --photo-caption:${px(size.captionY)};--photo-type:${px(9)}`;
    print.classList.toggle("is-selected", this.selected?.id === it.id);
  }

  private loadPhoto(print: HTMLButtonElement, sha: string) {
    const img = print.querySelector("img")!;
    bindMediaImage(img, sha, available => {
      print.classList.toggle("is-missing", !available);
      print.setAttribute("aria-label", dessin.manipulerPhoto(available ? print.title : `${print.title}. ${photos.photoAbsente}`));
    });
  }

  private syncStroke(ink: SVGSVGElement, it: StrokeItem, w: number) {
    let p = ink.querySelector<SVGPathElement>(`path[data-id="${it.id}"]`);
    const s = w / it.anchor.w;
    const sig = `${w}|${it.anchor.x}|${it.anchor.y}`;
    if (!p) {
      p = document.createElementNS(NS, "path");
      p.dataset.id = it.id;
      ink.append(p);
    }
    if (p.dataset.sig !== sig) {
      p.setAttribute("d", strokePath(it, s));
      p.setAttribute("transform", `translate(${it.anchor.x * s} ${it.anchor.y * s})`);
      p.setAttribute("style", strokeStyle(it.tool, it.color));
      p.dataset.sig = sig;
    }
  }

  /* ───── La planche d'autocollants ───── */

  private buildTray() {
    const t = this.tray;
    t.innerHTML = "";
    const head = document.createElement("div");
    head.className = "cn-tray-head";
    const title = document.createElement("h2");
    title.className = "cn-label";
    title.id = "cn-tray-title";
    title.textContent = commun.autocollants;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "cn-btn cn-icon";
    close.textContent = "×";
    close.setAttribute("aria-label", dessin.fermerLaPlanche);
    close.addEventListener("click", () => this.toggleTray(false));
    head.append(title, close);
    t.setAttribute("aria-labelledby", title.id);

    const seasons = document.createElement("div");
    seasons.className = "cn-seg cn-tray-seasons";
    seasons.setAttribute("role", "group");
    seasons.setAttribute("aria-label", dessin.couleursDeSaison);
    for (const s of SEASONS) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = s.name;
      b.dataset.season = s.id;
      b.style.cssText = paletteStyle(s.id);
      b.addEventListener("click", () => {
        this.season = s.id;
        this.renderGrid();
      });
      seasons.append(b);
    }
    const groups = document.createElement("div");
    groups.className = "cn-tray-groups";
    groups.setAttribute("role", "tablist");
    for (const g of [...GROUPS, { id: "washi", name: dessin.washi }, { id: "stamps", name: dessin.tampons }] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cn-link";
      b.setAttribute("role", "tab");
      b.dataset.group = g.id;
      b.id = `cn-tray-tab-${g.id}`;
      b.setAttribute("aria-controls", "cn-tray-grid");
      b.textContent = g.name;
      b.addEventListener("click", () => {
        this.group = g.id;
        this.renderGrid();
      });
      groups.append(b);
    }
    const grid = document.createElement("div");
    grid.className = "cn-tray-grid";
    grid.id = "cn-tray-grid";
    grid.setAttribute("role", "tabpanel");
    const hint = document.createElement("p");
    hint.className = "cn-tray-hint";
    hint.id = "cn-tray-hint";
    hint.setAttribute("aria-live", "polite");
    t.append(head, seasons, groups, grid, hint);
    this.trayArrows = [arrowGroup(seasons, "button"), arrowGroup(groups, "[role=tab]", { activate: true }), arrowGroup(grid, ".cn-tray-sticker")];
    this.renderGrid();
  }

  private trayArrows: { refresh(): void }[] = [];
  private renderGrid() {
    const t = this.tray;
    for (const b of t.querySelectorAll<HTMLElement>("[data-season]")) b.setAttribute("aria-pressed", String(b.dataset.season === this.season));
    for (const b of t.querySelectorAll<HTMLElement>("[data-group]")) b.setAttribute("aria-selected", String(b.dataset.group === this.group));
    const grid = t.querySelector<HTMLElement>(".cn-tray-grid")!;
    grid.setAttribute("aria-labelledby", `cn-tray-tab-${this.group}`);
    grid.replaceChildren();
    if (this.group === "washi") {
      this.renderWashiChoices(grid);
    } else if (this.group === "stamps") {
      this.renderStampChoices(grid);
    }
    for (const st of STICKERS.filter((s) => s.group === this.group)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cn-tray-sticker";
      b.dataset.sticker = st.id;
      b.style.cssText = paletteStyle(this.season);
      b.innerHTML = stickerSvg(st.id);
      b.setAttribute("aria-label", dessin.poserAutocollant(st.name));
      b.setAttribute("aria-pressed", String(this.armed?.type === "sticker" && this.armed.id === st.id));
      b.addEventListener("click", (ev) => {
        // Glissé jusqu'à la page : déjà posé, ce clic-là ne compte pas.
        if (b.dataset.dragged) return void delete b.dataset.dragged;
        // Clavier (Entrée, Espace) : pose directe ; pointeur : on arme, puis on touche la page.
        if ((ev as PointerEvent).pointerType === "" || ev.detail === 0) this.placeDefault(st.id);
        else {
          const item: Armed = { type: "sticker", id: st.id, tint: this.season };
          this.arm(item);
          if (this.armed === item && (ev as PointerEvent).pointerType !== "touch") this.showGhost(item, ev.clientX, ev.clientY);
        }
      });
      b.addEventListener("pointerdown", (ev) => this.trayDrag(ev, st.id, b));
      grid.append(b);
    }
    for (const a of this.trayArrows) a.refresh();
    this.hint();
  }

  private renderWashiChoices(grid: HTMLElement) {
    for (const pattern of WASHI_PATTERNS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cn-tray-sticker cn-washi-sample";
      button.dataset.washi = pattern;
      button.setAttribute("aria-label", dessin.poserWashi(washiName(pattern)));
      button.setAttribute("aria-describedby", "cn-tray-hint");
      button.innerHTML = washiSvg(pattern, this.season, 72, pattern, `cn-washi-sample-${pattern}`);
      button.addEventListener("click", (ev) => {
        if (ev.detail === 0) this.placeDefaultWashi(pattern);
        else this.armWashi(pattern);
      });
      grid.append(button);
    }
  }

  private renderStampChoices(grid: HTMLElement) {
    for (const model of STAMP_MODELS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cn-tray-sticker cn-stamp-sample";
      button.dataset.stamp = model;
      button.setAttribute("aria-label", dessin.poserTampon(stampName(model)));
      button.setAttribute("aria-describedby", "cn-tray-hint");
      button.innerHTML = stampSvg(model, this.season, this.stampValue(model), model, `cn-stamp-sample-${model}`);
      const label = document.createElement("span");
      label.textContent = stampName(model);
      button.append(label);
      button.addEventListener("click", (ev) => {
        if (ev.detail === 0) this.placeDefaultStamp(model);
        else this.arm({ type: "stamp", id: model, tint: this.season });
      });
      grid.append(button);
    }
  }

  /* ───── Glisser-déposer depuis la planche ───── */

  /** L'autocollant qui suit le pointeur (glisser, ou autocollant armé à la souris). */
  private ghost: HTMLElement | null = null;
  private showGhost(item: Armed, x: number, y: number) {
    if (!this.ghost) {
      const g = document.createElement("div");
      g.className = "cn-drag-ghost";
      g.dataset.glIgnore = "";
      g.setAttribute("aria-hidden", "true");
      document.body.append(g);
      this.ghost = g;
    }
    const g = this.ghost;
    if (g.dataset.item !== item.id || g.dataset.season !== item.tint || g.dataset.kind !== item.type) {
      g.dataset.item = item.id;
      g.dataset.season = item.tint;
      g.dataset.kind = item.type;
      g.style.cssText = paletteStyle(item.tint);
      g.innerHTML = item.type === "sticker" ? stickerSvg(item.id)
        : stampSvg(item.id, item.tint, this.stampValue(item.id), item.id, "cn-stamp-ghost");
    }
    g.style.left = `${x}px`;
    g.style.top = `${y}px`;
  }
  private hideGhost() {
    this.ghost?.remove();
    this.ghost = null;
  }

  /** Le bloc où l'on poserait au point (x, y), souligné comme cible. */
  private dropTarget(x: number, y: number): HTMLElement | null {
    const under = document.elementFromPoint(x, y) as HTMLElement | null;
    const block = under && !under.closest(".cn-tray") ? under.closest<HTMLElement>("[data-block]") : null;
    for (const b of this.root.querySelectorAll<HTMLElement>(".is-drop-target")) if (b !== block) b.classList.remove("is-drop-target");
    block?.classList.add("is-drop-target");
    return block && this.root.contains(block) ? block : null;
  }
  private clearTargets() {
    for (const b of this.root.querySelectorAll<HTMLElement>(".is-drop-target")) b.classList.remove("is-drop-target");
  }

  /**
   * Glisser un autocollant de la planche jusqu'à la page. Souris et stylet : dès 6 px de mouvement ;
   * doigt : après un appui tenu (sinon le doigt fait défiler la planche). Lâché sur un bloc, il y est
   * posé ; ailleurs, rien. Un simple appui garde son sens (armer, puis toucher la page).
   */
  private trayDrag(ev: PointerEvent, sticker: string, btn: HTMLElement) {
    if (ev.button !== 0 || this.h.readOnly()) return;
    const touch = ev.pointerType === "touch";
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let last = { x: x0, y: y0 };
    let dragging = false;
    let hold = 0;
    // Près d'un bord, la page défile (un jour hors de l'écran reste atteignable) — ui-sdk.
    let scroll: ReturnType<typeof createAutoScroll> | null = null;
    const start = () => {
      dragging = true;
      scroll = createAutoScroll({ ignore: () => this.ghost, onScroll: () => this.dropTarget(last.x, last.y) });
      announce(dessin.autocollantPris(stickerById.get(sticker)?.name ?? dessin.autocollant));
      if (this.armed) this.disarm();
      document.body.classList.add("is-placing", "is-dragging-sticker");
      this.tray.classList.add("is-faded");
      navigator.vibrate?.(8);
      this.showGhost({ type: "sticker", id: sticker, tint: this.season }, last.x, last.y);
      this.dropTarget(last.x, last.y);
    };
    const noScroll = (e: TouchEvent) => dragging && e.cancelable && e.preventDefault();
    const move = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      last = { x: e.clientX, y: e.clientY };
      const d = Math.hypot(e.clientX - x0, e.clientY - y0);
      if (!dragging) {
        if (touch) {
          if (d > 10) stop(); // le doigt glisse tout de suite : il fait défiler la planche
        } else if (d > 6) start();
        return;
      }
      this.showGhost({ type: "sticker", id: sticker, tint: this.season }, e.clientX, e.clientY);
      this.dropTarget(e.clientX, e.clientY);
      scroll?.update(e.clientX, e.clientY);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      const was = dragging;
      stop();
      if (!was) return;
      btn.dataset.dragged = "1";
      setTimeout(() => delete btn.dataset.dragged, 400);
      if (e.type === "pointercancel") return;
      const block = this.dropTarget(e.clientX, e.clientY);
      this.clearTargets();
      if (!block) return this.h.toast(dessin.ciblesDePose);
      const r = block.getBoundingClientRect();
      void this.place(block, sticker, this.season, e.clientX - r.left, e.clientY - r.top).then(id => {
        if (id) {
          this.focusSticker(block.dataset.block!, id);
          announce(dessin.poseTerminee);
        }
      });
    };
    const stop = () => {
      clearTimeout(hold);
      scroll?.stop();
      scroll = null;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      removeEventListener("touchmove", noScroll);
      document.body.classList.remove("is-placing", "is-dragging-sticker");
      this.tray.classList.remove("is-faded");
      this.hideGhost();
      if (dragging) this.clearTargets();
      dragging = false;
    };
    if (touch) hold = window.setTimeout(start, 260);
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("touchmove", noScroll, { passive: false });
    try {
      btn.releasePointerCapture?.(ev.pointerId);
    } catch {
      /* rien */
    }
  }

  private hint() {
    const h = this.tray.querySelector<HTMLElement>(".cn-tray-hint");
    if (!h) return;
    const name = this.armed?.type === "sticker" ? stickerById.get(this.armed.id)?.name : null;
    h.textContent = this.group === "washi" ? dessin.aideWashi : this.group === "stamps" ? dessin.aideTampons
      : name ? dessin.choisirPage(name) : dessin.aidePlanche;
  }

  toggleTray(open = this.tray.hidden) {
    if (open && this.drawing) this.toggleDraw(false);
    this.disarm(false);
    this.tray.hidden = !open;
    document.getElementById("cn-stickers")?.setAttribute("aria-expanded", String(open));
    if (open) {
      this.lastFocusBlock = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-block]")?.dataset.block ?? this.lastFocusBlock;
      this.tray.querySelector<HTMLElement>(".cn-tray-sticker")?.focus({ preventScroll: true });
    }
  }

  private arm(item: Armed) {
    if (!this.guard()) return;
    this.armed = item;
    document.body.classList.add("is-placing");
    for (const b of this.tray.querySelectorAll<HTMLElement>("[data-sticker]")) {
      b.setAttribute("aria-pressed", String(item.type === "sticker" && item.id === b.dataset.sticker));
    }
    this.hint();
    // La planche couvre une partie de la page : on la range le temps de poser, elle revient
    // ensuite sur ordinateur (on y reprend un autre autocollant), pas sur téléphone.
    this.reopenTray = !matchMedia("(max-width: 860px)").matches;
    this.tray.hidden = true;
    document.getElementById("cn-stickers")?.setAttribute("aria-expanded", "false");
    const name = item.type === "stamp" ? stampName(item.id) : stickerById.get(item.id)?.name ?? "";
    this.h.toast(dessin.toucherPage(name), { label: commun.annuler, run: () => this.cancelArmed() });
    // À la souris (ou au stylet qui survole), l'autocollant suit le pointeur et la page visée s'éclaire.
    removeEventListener("pointermove", this.armedMove);
    addEventListener("pointermove", this.armedMove, { passive: true });
  }
  private armedMove = (e: PointerEvent) => {
    if (!this.armed) return removeEventListener("pointermove", this.armedMove);
    if (e.pointerType === "touch") return;
    this.showGhost(this.armed, e.clientX, e.clientY);
    this.dropTarget(e.clientX, e.clientY);
  };
  private cancelArmed() {
    const item = this.armed;
    this.disarm(item?.type === "stamp" ? true : undefined);
    if (item?.type === "stamp") {
      this.tray.querySelector<HTMLButtonElement>(`[data-stamp="${item.id}"]`)?.focus({ preventScroll: true });
      this.h.toast(dessin.annule);
    }
  }

  private reopenTray = false;

  private disarm(reopen = this.reopenTray) {
    if ((this.armed || this.armedWashi) && reopen) this.tray.hidden = false;
    this.cancelWashiDrag?.();
    this.armedWashi = null;
    document.body.classList.remove("is-washi-placing");
    document.getElementById("cn-stickers")?.setAttribute("aria-expanded", String(!this.tray.hidden));
    this.reopenTray = false;
    this.armed = null;
    removeEventListener("pointermove", this.armedMove);
    this.hideGhost();
    this.clearTargets();
    document.body.classList.remove("is-placing");
    for (const b of this.tray.querySelectorAll<HTMLElement>("[data-sticker]")) b.setAttribute("aria-pressed", "false");
    this.hint();
  }

  /** Pose au clavier : sur le bloc qui avait le focus, sinon aujourd'hui, sinon le premier bloc. */
  private async placeDefault(sticker: string) {
    if (this.h.readOnly()) return this.h.toast(this.h.readOnly()!);
    const block = this.focusedBlock();
    if (!block) return this.h.toast(dessin.aucuneCible);
    const w = block.clientWidth;
    const n = this.h.pages.items(block.dataset.block!).length;
    const id = await this.place(block, sticker, this.season, w - 48 - (n % 4) * 18, 30 + (n % 3) * 14, false);
    if (id) this.focusSticker(block.dataset.block!, id);
  }

  private focusedBlock() {
    return (this.lastFocusBlock && this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(this.lastFocusBlock)}"]`)) ||
      this.root.querySelector<HTMLElement>(`[data-block="day:${this.h.today()}"]`) ||
      this.root.querySelector<HTMLElement>("[data-block]");
  }

  private focusTrayTrigger() {
    const trigger = document.getElementById("cn-stickers");
    (trigger?.getClientRects().length ? trigger : document.getElementById("cn-more-open"))?.focus({ preventScroll: true });
  }

  private stampValue(model: StampModel, key = "") {
    if (model === "dateur") return this.h.today();
    if (model === "meteo") return this.h.sky(key.startsWith("day:") ? key.slice(4) : this.h.today());
    return "";
  }

  private placeDefaultStamp(model: StampModel) {
    const block = this.focusedBlock();
    if (!block) return this.h.toast(dessin.aucuneCibleTampon);
    const n = this.h.pages.items(block.dataset.block!).filter(item => item.type === "stamp").length;
    this.placeStamp(block, model, this.season, block.clientWidth - 57 - n % 3 * 16, 29 + n % 3 * 12);
  }

  private async placeStamp(block: HTMLElement, model: StampModel, tint: Season, x: number, y: number) {
    if (!this.guard()) return;
    const key = block.dataset.block!;
    try {
      await this.h.pages.ready(key);
      const id = this.h.pages.mutate(key, p => p.addStamp(model, tint, this.stampValue(model, key), x, y, block.clientWidth, -5, 1));
      this.select(key, id);
      this.refresh(key);
      this.focusSticker(key, id);
      this.h.stampPlaced();
      this.h.toast(dessin.tamponPose, { label: commun.annuler, run: () => this.withPage(key, () => {
        if (!this.guard()) return;
        this.h.pages.mutate(key, p => p.deleteItem(id));
        if (this.selected?.id === id) this.select(null, null);
        this.refresh(key);
        if (!this.tray.hidden) this.tray.querySelector<HTMLButtonElement>(`[data-stamp="${model}"]`)?.focus({ preventScroll: true });
        else this.focusTrayTrigger();
      }) });
    } catch (e) {
      this.h.toast(e instanceof Error ? e.message : String(e));
    }
  }

  private armWashi(pattern: string) {
    if (!this.guard()) return;
    this.armedWashi = { pattern, tint: this.season };
    this.reopenTray = !matchMedia("(max-width: 860px)").matches;
    this.tray.hidden = true;
    document.getElementById("cn-stickers")?.setAttribute("aria-expanded", "false");
    document.body.classList.add("is-placing", "is-washi-placing");
    this.h.toast(dessin.washiArme(washiName(pattern)), { label: commun.annuler, run: () => this.cancelWashi() });
  }

  private cancelWashi() {
    const pattern = this.armedWashi?.pattern;
    this.disarm(true);
    this.tray.querySelector<HTMLButtonElement>(`[data-washi="${CSS.escape(pattern ?? "")}"]`)?.focus({ preventScroll: true });
    this.h.toast(dessin.annule);
  }

  private placeDefaultWashi(pattern: string) {
    const block = this.focusedBlock();
    if (!block) return this.h.toast(dessin.aucuneCibleWashi);
    const start = { x: 12, y: 27 };
    this.placeWashi(block, { pattern, tint: this.season }, washiSegment(start, {
      x: Math.min(start.x + WASHI_LENGTH, block.clientWidth - 8), y: start.y,
    }));
  }

  private async placeWashi(block: HTMLElement, tape: { pattern: string; tint: Season }, segment: ReturnType<typeof washiSegment>) {
    if (!this.guard()) return;
    const key = block.dataset.block!;
    try {
      await this.h.pages.ready(key);
      const id = this.h.pages.mutate(key, p => p.addWashi(tape.pattern, tape.tint, segment.x, segment.y, block.clientWidth, segment.length, segment.rot, 1));
      this.freshWashi = id;
      this.select(key, id);
      this.refresh(key);
      this.focusSticker(key, id);
      this.h.toast(dessin.washiPose, { label: commun.annuler, run: () => this.withPage(key, () => {
        if (!this.guard()) return;
        this.h.pages.mutate(key, p => p.deleteItem(id));
        if (this.selected?.id === id) this.select(null, null);
        this.refresh(key);
        if (!this.tray.hidden) this.tray.querySelector<HTMLButtonElement>(`[data-washi="${CSS.escape(tape.pattern)}"]`)?.focus({ preventScroll: true });
        else this.focusTrayTrigger();
      }) });
    } catch (e) {
      this.h.toast(e instanceof Error ? e.message : String(e));
    }
  }

  private stretchWashi(ev: PointerEvent, block: HTMLElement) {
    const tape = this.armedWashi;
    if (!tape || this.cancelWashiDrag || !ev.isPrimary || ev.button !== 0 || !this.guard()) return;
    const point = (e: PointerEvent) => {
      const r = block.getBoundingClientRect();
      return { x: Math.max(0, Math.min(block.clientWidth, e.clientX - r.left)),
        y: Math.max(0, Math.min(block.clientHeight, e.clientY - r.top)) };
    };
    const start = point(ev);
    const preview = document.createElement("div");
    preview.className = "cn-washi-preview";
    preview.innerHTML = washiSvg(tape.pattern, tape.tint, WASHI_LENGTH, tape.pattern, "cn-washi-preview-pattern");
    block.append(preview);
    block.classList.add("is-drop-target");
    const drag = new AbortController();
    const options = { signal: drag.signal };
    const clear = () => {
      drag.abort();
      preview.remove();
      block.classList.remove("is-drop-target");
      if (block.hasPointerCapture(ev.pointerId)) block.releasePointerCapture(ev.pointerId);
      this.cancelWashiDrag = null;
    };
    this.cancelWashiDrag = clear;
    block.setPointerCapture(ev.pointerId);
    block.addEventListener("pointermove", e => {
      if (e.pointerId !== ev.pointerId) return;
      const segment = washiSegment(start, point(e));
      preview.style.cssText = `left:${start.x}px;top:${start.y}px;width:${segment.length}px;transform:translateY(-50%) rotate(${segment.rot}deg)`;
    }, options);
    block.addEventListener("pointerup", e => {
      if (e.pointerId !== ev.pointerId) return;
      let segment = washiSegment(start, point(e));
      if (segment.length < 6) {
        const length = Math.min(WASHI_LENGTH, block.clientWidth - 16);
        const x = Math.max(8, Math.min(start.x - length / 2, block.clientWidth - 8 - length));
        segment = washiSegment({ x, y: start.y }, { x: x + length, y: start.y });
      }
      this.disarm();
      if (block.isConnected && segment.length > 0) this.placeWashi(block, tape, segment);
    }, options);
    for (const name of ["pointercancel", "lostpointercapture"] as const) {
      block.addEventListener(name, e => { if (e.pointerId === ev.pointerId) clear(); }, options);
    }
    addEventListener("blur", clear, options);
  }

  private async place(block: HTMLElement, sticker: string, tint: Season, x: number, y: number, pointer = true): Promise<string | null> {
    const key = block.dataset.block!;
    const rot = pointer ? Math.round((Math.random() - 0.5) * 16) : -4;
    try {
      await this.h.pages.ready(key);
      const id = this.h.pages.mutate(key, (p) => p.addSticker(sticker, tint, x, y, block.clientWidth, rot, 1));
      this.selected = { key, id };
      this.refresh(key);
      if (pointer) settleSticker(this.stickerElement(id));
      return id;
    } catch (e) {
      this.h.toast(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  private focusSticker(key: string, id: string) {
    requestAnimationFrame(() => this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(key)}"] .cn-sticker[data-id="${id}"]`)?.focus({ preventScroll: true }));
  }

  private stickerElement(id: string) {
    return this.root.querySelector<HTMLElement>(`.cn-sticker[data-id="${CSS.escape(id)}"]`);
  }

  /**
   * Colle une photo sur la page d'un bloc (pas forcément affiché : une photo du 5 va au 5). Position
   * par défaut : en haut à droite, en cascade avec les photos déjà là.
   */
  async pastePhoto(key: string, sha: string, photo: Omit<Prepared, "blob">) {
    await this.h.pages.ready(key);
    const block = this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(key)}"]`);
    const w = block?.clientWidth || 540;
    const n = this.h.pages.items(key).filter((i) => i.type === "photo").length;
    const id = this.h.pages.mutate(key, (p) => p.addPhoto(sha, photo.ratio, photo.approx, w - 110 - (n % 3) * 26, 92 + (n % 4) * 22, w, n % 2 === 0 ? -4 : 4, 1, photo.day ?? undefined));
    if (block) {
      this.refresh(key);
      this.select(key, id);
    }
    return id;
  }

  /* ───── Sélection, barre d'outils, clavier ───── */

  private stickerItem(key: string, id: string) {
    return this.h.pages.items(key).find((i): i is Movable => i.type !== "stroke" && i.id === id) ?? null;
  }

  private select(key: string | null, id: string | null) {
    this.selected = key && id ? { key, id } : null;
    for (const n of this.root.querySelectorAll<HTMLElement>(".cn-sticker")) n.classList.toggle("is-selected", n.dataset.id === id);
    this.placeTools();
  }

  private placeTools() {
    const sel = this.selected;
    const el = sel && this.stickerElement(sel.id);
    if (!sel || !el) {
      this.tools.hidden = true;
      return;
    }
    if (this.tools.dataset.id !== sel.id) {
      this.tools.dataset.id = sel.id;
      this.tools.replaceChildren();
      const btn = (label: string, aria: string, run: (event: MouseEvent) => void) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cn-tool";
        b.textContent = label;
        b.setAttribute("aria-label", aria);
        b.addEventListener("click", run);
        this.tools.append(b);
      };
      btn("↺", dessin.tournerAGauche, () => this.turn(-15));
      btn("↻", dessin.tournerADroite, () => this.turn(15));
      btn("−", dessin.plusPetit, () => this.resize(1 / 1.15));
      btn("+", dessin.plusGrand, () => this.resize(1.15));
      const washi = el.classList.contains("cn-washi");
      const stamp = el.classList.contains("cn-stamp");
      const photo = el.classList.contains("cn-photo");
      this.tools.setAttribute("aria-label", photo ? photos.photoSelectionnee : stamp ? dessin.tamponSelectionne : washi ? dessin.washiSelectionne : dessin.autocollantSelectionne);
      btn(commun.retirer, photo ? photos.retirerLaPhoto : stamp ? dessin.retirerTampon : washi ? dessin.retirerWashi : dessin.retirerLAutocollant, ev => this.remove(ev.detail > 0));
      if (photo) this.addPhotoMountControls();
    }
    for (const button of this.tools.querySelectorAll<HTMLButtonElement>("[data-mount-choice]")) {
      button.setAttribute("aria-pressed", String(button.dataset.mountChoice === el.dataset.mount));
    }
    const r = el.getBoundingClientRect();
    this.tools.hidden = false;
    const tw = this.tools.offsetWidth;
    this.tools.style.left = `${Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + scrollX}px`;
    this.tools.style.top = `${Math.max(8, r.top - this.tools.offsetHeight - 8) + scrollY}px`;
  }

  private addPhotoMountControls() {
    const group = document.createElement("div");
    group.className = "cn-photo-mount cn-seg";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", photos.fixation);
    for (const mount of ["coins", "washi"] as const) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.mountChoice = mount;
      button.textContent = photos[mount];
      button.addEventListener("click", () => {
        const selected = this.selected;
        if (!selected || button.getAttribute("aria-pressed") === "true" || !this.guard()) return;
        this.h.pages.mutate(selected.key, p => p.setPhotoWashi(selected.id, mount === "washi"));
        this.refresh(selected.key);
      });
      group.append(button);
    }
    group.addEventListener("keydown", ev => {
      if (ev.key !== "Escape" || !this.selected) return;
      ev.stopPropagation();
      this.focusSticker(this.selected.key, this.selected.id);
    });
    this.tools.append(group);
  }

  private guard() {
    const ro = this.h.readOnly();
    if (ro) this.h.toast(ro);
    return !ro;
  }

  private turn(deg: number) {
    const sel = this.selected;
    const it = sel && this.stickerItem(sel.key, sel.id);
    if (!sel || !it || !this.guard()) return;
    this.h.pages.mutate(sel.key, (p) => p.transform(sel.id, it.rot + deg, it.scale));
    this.refresh(sel.key);
  }

  private resize(k: number) {
    const sel = this.selected;
    const it = sel && this.stickerItem(sel.key, sel.id);
    if (!sel || !it || !this.guard()) return;
    this.h.pages.mutate(sel.key, (p) => p.transform(sel.id, it.rot, it.scale * k));
    this.refresh(sel.key);
  }

  private nudge(dx: number, dy: number) {
    const sel = this.selected;
    const it = sel && this.stickerItem(sel.key, sel.id);
    const block = sel && this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(sel.key)}"]`);
    if (!sel || !it || !block || !this.guard()) return;
    const s = block.clientWidth / it.anchor.w;
    this.h.pages.mutate(sel.key, (p) => p.moveItem(sel.id, it.anchor.x + dx / s, it.anchor.y + dy / s, it.anchor.w));
    this.refresh(sel.key);
  }

  /** Avant de fermer ou sauvegarder le carnet, termine les retraits déjà demandés. */
  finishStickerRemovals() {
    for (const { finish } of this.peeling.values()) finish();
  }

  private remove(pointer = false) {
    const sel = this.selected;
    if (!sel || this.peeling.has(sel.id) || !this.guard()) return;
    const item = this.stickerItem(sel.key, sel.id);
    if (!item) return;
    const element = this.stickerElement(sel.id);
    const generation = this.h.pages.generation;
    const hadFocus = document.activeElement?.closest(`.cn-sticker[data-id="${sel.id}"], .cn-sticker-tools`);
    this.select(null, null);
    if (item.type !== "photo" && hadFocus) this.focusTrayTrigger();

    const currentBook = () => generation === this.h.pages.generation;
    const removeItem = () => {
      if (!currentBook() || !this.guard() || !this.stickerItem(sel.key, sel.id)) return;
      this.h.pages.mutate(sel.key, p => p.deleteItem(sel.id));
      this.refresh(sel.key);
      const message = item.type === "stamp" ? dessin.tamponRetire : item.type === "washi" ? dessin.washiRetire : item.type === "photo" ? dessin.photoRetiree : dessin.autocollantRetire;
      this.h.toast(message, {
        label: commun.annuler,
        run: () => {
          if (!currentBook()) return;
          this.withPage(sel.key, () => {
            if (!currentBook() || !this.guard()) return;
            this.h.pages.mutate(sel.key, p => p.restoreItem(sel.id));
            this.refresh(sel.key);
            if (item.type === "sticker") settleSticker(this.stickerElement(sel.id));
            if (item.type !== "photo") this.focusSticker(sel.key, sel.id);
          });
        },
      });
    };
    const peel = pointer && item.type === "sticker" ? peelSticker(element) : null;
    if (!peel || !element) {
      this.withPage(sel.key, removeItem);
      return;
    }
    element.inert = true;
    element.classList.add("is-sticker-peeling");
    const finish = () => {
      if (!this.peeling.delete(sel.id)) return;
      peel.cancel();
      element.inert = false;
      element.classList.remove("is-sticker-peeling");
      if (currentBook()) this.withPage(sel.key, removeItem);
    };
    this.peeling.set(sel.id, { el: element, finish });
    peel.onfinish = peel.oncancel = finish;
  }

  /* ───── Dessin ───── */

  private buildDrawBar() {
    const bar = this.drawBar;
    bar.replaceChildren();
    const tools = document.createElement("div");
    tools.className = "cn-seg";
    tools.setAttribute("role", "group");
    tools.setAttribute("aria-label", dessin.outil);
    for (const t of TOOLS) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t.name;
      b.dataset.tool = t.id;
      if (t.title) b.title = t.title;
      b.addEventListener("click", () => this.setTool(t.id));
      tools.append(b);
    }
    const colors = document.createElement("div");
    colors.className = "cn-draw-colors";
    colors.setAttribute("role", "group");
    colors.setAttribute("aria-label", dessin.couleur);
    const pal = SEASONS.find((s) => s.id === this.season)!.palette;
    for (const [c, name] of [["var(--ink)", commun.encre], ["var(--accent)", dessin.vertDAtelier], [pal[0], dessin.saisonPrincipale], [pal[1], dessin.saisonSeconde], [pal[2], dessin.saisonRehaut]] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cn-swatch";
      b.dataset.color = c;
      b.style.background = c;
      b.setAttribute("aria-label", name);
      b.addEventListener("click", () => {
        this.color = c;
        if (this.tool === "gomme" || this.tool === "lasso") this.setTool(this.inkTool);
        this.renderDrawBar();
      });
      colors.append(b);
    }
    const size = document.createElement("input");
    size.type = "range";
    size.min = "0.8";
    size.max = "4";
    size.step = "0.2";
    size.value = String(this.width);
    size.setAttribute("aria-label", dessin.epaisseur);
    size.addEventListener("input", () => (this.width = Number(size.value)));
    const hist = document.createElement("div");
    hist.className = "cn-seg cn-draw-hist";
    hist.setAttribute("role", "group");
    hist.setAttribute("aria-label", dessin.historiqueDuDessin);
    const hb = (label: string, text: string, run: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.setAttribute("aria-label", label);
      b.title = label;
      b.addEventListener("click", run);
      hist.append(b);
      return b;
    };
    this.undoBtn = hb(dessin.annulerGeste, "↶", () => this.undo());
    this.redoBtn = hb(dessin.retablirGeste, "↷", () => this.redo());
    const pen = document.createElement("label");
    pen.className = "cn-draw-pen";
    pen.title = dessin.aideStylet;
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.penAnywhere;
    box.addEventListener("change", () => (this.penEverywhere = box.checked));
    this.penBox = box;
    pen.append(box, document.createTextNode(dessin.styletPartout));
    const done = document.createElement("button");
    done.type = "button";
    done.className = "cn-btn";
    done.textContent = dessin.terminer;
    done.addEventListener("click", () => this.toggleDraw(false));
    bar.append(tools, colors, size, hist, pen, done);
    this.renderDrawBar();
  }

  /** Saison par défaut de la planche et des encres (celle du thème du mois, P7-L2). */
  setSeason(s: Season) {
    if (s === this.season) return;
    this.season = s;
    if (this.tray.hidden) this.buildTray();
    if (!this.drawing) this.buildDrawBar();
  }

  /** Le stylet écrit hors du mode Dessin (réglage de cet appareil). */
  get penEverywhere() {
    return this.penAnywhere;
  }
  set penEverywhere(on: boolean) {
    this.penAnywhere = on;
    setPref(PEN_KEY, on ? "oui" : "non");
    if (this.penBox) this.penBox.checked = on;
  }

  private setTool(t: Tool) {
    this.tool = t;
    if (t !== "gomme" && t !== "lasso") this.inkTool = t;
    if (t !== "lasso") this.unpick();
    this.renderDrawBar();
  }

  private renderDrawBar() {
    for (const b of this.drawBar.querySelectorAll<HTMLElement>("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === this.tool));
    for (const b of this.drawBar.querySelectorAll<HTMLElement>("[data-color]")) b.setAttribute("aria-pressed", String(b.dataset.color === this.color && this.tool !== "gomme" && this.tool !== "lasso"));
    if (this.undoBtn) this.undoBtn.disabled = !this.history.canUndo;
    if (this.redoBtn) this.redoBtn.disabled = !this.history.canRedo;
    document.body.dataset.drawTool = this.tool;
  }

  toggleDraw(on = !this.drawing) {
    if (on && this.h.readOnly()) return this.h.toast(this.h.readOnly()!);
    if (on) this.toggleTray(false);
    this.drawing = on;
    this.drawBar.hidden = !on;
    document.body.classList.toggle("is-drawing", on);
    document.getElementById("cn-draw")?.setAttribute("aria-pressed", String(on));
    if (on) this.select(null, null);
    else this.unpick();
  }

  private colorValue(c: string, block: HTMLElement) {
    // Les variables CSS se résolvent ici : un trait garde sa couleur si le thème change ensuite.
    if (!c.startsWith("var(")) return c;
    return getComputedStyle(block).getPropertyValue(c.slice(4, -1)).trim() || "#1d2840";
  }

  /** Un geste qui commence : trait, gomme ou lasso. `outside` : le stylet, hors du mode Dessin. */
  private gesture(ev: PointerEvent, block: HTMLElement, tool: Tool, outside = false) {
    if (ev.pointerType === "pen") {
      this.penBusy = true;
      this.lastPen = performance.now();
    }
    if (tool === "gomme") this.eraseDrag(ev, block);
    else if (tool === "lasso") this.lasso(ev, block);
    else this.beginStroke(ev, block, tool, outside);
  }

  /** Suit un pointeur jusqu'à ce qu'il se lève ; `end` reçoit l'événement final (annulé ou non). */
  private follow(ev: PointerEvent, move: (e: PointerEvent) => void, end: (e: PointerEvent) => void) {
    try {
      (ev.target as Element).setPointerCapture?.(ev.pointerId);
    } catch {
      /* pointeur synthétique (tests) : pas de capture, les événements arrivent quand même à window */
    }
    const mv = (e: PointerEvent) => e.pointerId === ev.pointerId && move(e);
    const up = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      stop();
      // Le clic natif qui suit le lever (même élément sous la pointe) n'est pas pour la page.
      this.swallowClick((ev.target as Element).closest("[data-block]") ?? this.root);
      end(e);
    };
    const stop = () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      if (ev.pointerType === "pen") {
        this.penBusy = false;
        this.lastPen = performance.now();
      }
    };
    addEventListener("pointermove", mv);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return stop;
  }

  private synthClick = false;
  private swallowClick(scope: Element) {
    // Le seul clic qui suit (il arrive aussitôt après le lever), là où le geste a eu lieu ; un bouton
    // touché juste après, ailleurs, garde le sien.
    const off = () => removeEventListener("click", f, { capture: true });
    const f = (e: MouseEvent) => {
      if (this.synthClick || !scope.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      off();
    };
    addEventListener("click", f, { capture: true });
    setTimeout(off, 150);
  }

  private beginStroke(ev: PointerEvent, block: HTMLElement, tool: Tool, outside: boolean) {
    const key = block.dataset.block!;
    const r = block.getBoundingClientRect();
    const ox = ev.clientX - r.left;
    const oy = ev.clientY - r.top;
    const pts: Pt[] = [];
    let ahead: Pt[] = [];
    const layer = this.layer(block);
    const ink = layer.querySelector<SVGSVGElement>(".cn-ink")!;
    ink.setAttribute("viewBox", `0 0 ${Math.max(1, block.clientWidth)} ${Math.max(1, block.clientHeight)}`);
    const live = document.createElementNS(NS, "path");
    live.classList.add("is-live");
    const color = this.colorValue(this.color, block);
    const width = this.width;
    live.setAttribute("style", strokeStyle(tool, color));
    live.setAttribute("transform", `translate(${ox} ${oy})`);
    ink.append(live);
    const t0 = performance.now();
    const local = (c: PointerEvent): Pt => [c.clientX - r.left - ox, c.clientY - r.top - oy, pressureOf(c, tool)];
    // Un seul dessin par image, avec les points que le navigateur prédit : le trait colle à la pointe.
    let raf = 0;
    const paint = () => {
      raf = 0;
      live.setAttribute("d", outline(ahead.length ? pts.concat(ahead) : pts, tool, width));
    };
    const schedule = () => (raf ||= requestAnimationFrame(paint));
    // Tenir la pointe immobile à la fin du trait : il devient la forme qu'il voulait être.
    let snapped: ShapeKind | null = null;
    let hold = 0;
    let still: Pt = [0, 0, 0];
    let over = false;
    const trySnap = () => {
      if (over || snapped) return;
      const s = recognize(pts);
      if (!s) return;
      pts.splice(0, pts.length, ...s.pts);
      ahead = [];
      snapped = s.kind;
      paint();
      this.snapTip(s.kind, r.left + ox + still[0], r.top + oy + still[1]);
      navigator.vibrate?.(8);
    };
    const add = (e: PointerEvent) => {
      if (snapped === "ligne" || (e.shiftKey && pts.length)) {
        // Ligne reconnue, ou Maj : une ligne droite dont le bout suit la pointe.
        const a = pts[0]!;
        pts.splice(0, pts.length, ...straight(a, local(e), a[2]));
        ahead = [];
        return schedule();
      }
      if (snapped) return;
      const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const c of list.length ? list : [e]) pts.push(local(c));
      const pred = typeof e.getPredictedEvents === "function" ? e.getPredictedEvents() : [];
      ahead = pred.slice(0, 2).map(local);
      const last = pts[pts.length - 1]!;
      if (Math.hypot(last[0] - still[0], last[1] - still[1]) > 4 || pts.length === 1) {
        still = last;
        clearTimeout(hold);
        hold = window.setTimeout(trySnap, HOLD_MS);
      }
      schedule();
    };
    add(ev);
    const finish = () => {
      over = true;
      clearTimeout(hold);
      cancelAnimationFrame(raf);
      live.remove();
      if (this.liveAbort === abort) this.liveAbort = null;
    };
    const abort = () => {
      stop();
      finish();
    };
    this.liveAbort = abort;
    const stop = this.follow(ev, add, async (e) => {
      finish();
      if (e.type === "pointercancel") return;
      // Une tape du stylet hors du mode Dessin reste une tape (ouvrir une ligne, cocher…).
      let ext = 0;
      for (const q of pts) ext = Math.max(ext, Math.abs(q[0]), Math.abs(q[1]));
      if (outside && ext < 4 && performance.now() - t0 < 350) {
        this.synthClick = true;
        (ev.target as HTMLElement).click?.();
        this.synthClick = false;
        return;
      }
      if (pts.length < 2) return;
      const flat = new Float32Array(pts.flat());
      let id = "";
      try {
        await this.h.pages.ready(key);
        id = this.h.pages.mutate(key, (p) => p.addStroke(tool, color, width, ox, oy, block.clientWidth, flat));
      } catch (err) {
        return this.h.toast(err instanceof Error ? err.message : String(err));
      }
      this.history.push({ kind: "add", key, ids: [id] });
      this.refresh(key);
      this.renderDrawBar();
      // L'encre fraîche brille un instant puis sèche (comme le texte, P5).
      const p = block.querySelector<SVGPathElement>(`.cn-ink path[data-id="${id}"]`);
      if (p && tool !== "surligneur") {
        p.classList.add("is-fresh");
        p.addEventListener("animationend", () => p.classList.remove("is-fresh"), { once: true });
      }
    });
  }

  /** La forme reconnue, dite un instant près de la pointe (et aux lecteurs d'écran). */
  private snapTip(kind: ShapeKind, x: number, y: number) {
    const t = document.createElement("div");
    t.className = "cn-snap-tip";
    t.dataset.glIgnore = "";
    t.setAttribute("role", "status");
    t.textContent = dessin.formes[kind];
    t.style.left = `${x + scrollX + 14}px`;
    t.style.top = `${y + scrollY - 30}px`;
    document.body.append(t);
    setTimeout(() => t.remove(), 1100);
  }

  /** Gomme : tout trait que la pointe traverse, d'un seul geste ; un seul « Annuler ». */
  private eraseDrag(ev: PointerEvent, block: HTMLElement) {
    const key = block.dataset.block!;
    const layer = this.layer(block);
    document.body.classList.add("is-erasing");
    const hit = new Map<string, SVGPathElement>();
    const probe = (x: number, y: number) => {
      for (const n of document.elementsFromPoint(x, y)) {
        if (n instanceof SVGPathElement && n.dataset.id && !hit.has(n.dataset.id) && layer.contains(n)) {
          hit.set(n.dataset.id, n);
          n.classList.add("is-erased");
        }
      }
    };
    let last: [number, number] = [ev.clientX, ev.clientY];
    probe(...last);
    const visit = (e: PointerEvent) => {
      const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const c of list.length ? list : [e]) {
        // Entre deux points éloignés (geste rapide), on sonde tous les 5 px : rien n'échappe.
        const n = Math.max(1, Math.ceil(Math.hypot(c.clientX - last[0], c.clientY - last[1]) / 5));
        for (let k = 1; k <= n; k++) probe(last[0] + ((c.clientX - last[0]) * k) / n, last[1] + ((c.clientY - last[1]) * k) / n);
        last = [c.clientX, c.clientY];
      }
    };
    this.follow(ev, visit, (e) => {
      document.body.classList.remove("is-erasing");
      for (const n of hit.values()) n.classList.remove("is-erased");
      if (e.type === "pointercancel" || !hit.size) return;
      const ids = [...hit.keys()];
      const op: InkOp = { kind: "del", key, ids };
      this.apply(op);
      this.history.push(op);
      this.renderDrawBar();
      this.h.toast(ids.length > 1 ? dessin.traitsEffaces(ids.length) : dessin.traitEfface, { label: commun.annuler, run: () => this.revert(op) });
    });
  }

  /** Lasso : entourer des traits pour les déplacer, les dupliquer ou les retirer ensemble. */
  private lasso(ev: PointerEvent, block: HTMLElement) {
    const key = block.dataset.block!;
    const r = block.getBoundingClientRect();
    const ink = this.layer(block).querySelector<SVGSVGElement>(".cn-ink")!;
    const poly: [number, number][] = [[ev.clientX - r.left, ev.clientY - r.top]];
    const line = document.createElementNS(NS, "path");
    line.classList.add("cn-lasso-line");
    ink.append(line);
    const draw = () => line.setAttribute("d", `M${poly.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L")} Z`);
    this.follow(
      ev,
      (e) => {
        const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
        for (const c of list.length ? list : [e]) poly.push([c.clientX - r.left, c.clientY - r.top]);
        draw();
      },
      (e) => {
        line.remove();
        if (e.type === "pointercancel" || poly.length < 3) return;
        const w = block.clientWidth || 1;
        const strokes = this.h.pages
          .items(key)
          .filter((i): i is StrokeItem => i.type === "stroke")
          .map((it) => {
            const s = w / it.anchor.w;
            const pts: [number, number][] = [];
            for (let i = 0; i + 2 < it.points.length; i += 3) pts.push([(it.anchor.x + it.points[i]!) * s, (it.anchor.y + it.points[i + 1]!) * s]);
            return { id: it.id, pts };
          });
        const ids = lassoPick(poly, strokes);
        if (!ids.length) return this.h.toast(dessin.aucunTraitDansLeLasso);
        this.pick(key, ids);
      },
    );
  }

  private strokeItems(key: string, ids: string[]) {
    const want = new Set(ids);
    return this.h.pages.items(key).filter((i): i is StrokeItem => i.type === "stroke" && want.has(i.id));
  }

  /** Montre la sélection du lasso : traits soulignés, cadre à glisser, et ses deux boutons. */
  private pick(key: string, ids: string[]) {
    this.unpick();
    const block = this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(key)}"]`);
    if (!block) return;
    const layer = this.layer(block);
    const paths = ids.map((id) => layer.querySelector<SVGPathElement>(`.cn-ink path[data-id="${id}"]`)).filter((p): p is SVGPathElement => !!p);
    if (!paths.length) return;
    this.picked = { key, ids };
    const br = block.getBoundingClientRect();
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of paths) {
      p.classList.add("is-picked");
      const q = p.getBoundingClientRect();
      [x0, y0, x1, y1] = [Math.min(x0, q.left), Math.min(y0, q.top), Math.max(x1, q.right), Math.max(y1, q.bottom)];
    }
    const box = document.createElement("div");
    box.className = "cn-pick";
    box.tabIndex = 0;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", dessin.deplacerSelection(ids.length > 1 ? dessin.traitsSelectionnes(ids.length) : dessin.unTraitSelectionne));
    box.style.cssText = `left:${x0 - br.left - 8}px;top:${y0 - br.top - 8}px;width:${x1 - x0 + 16}px;height:${y1 - y0 + 16}px`;
    const bar = document.createElement("div");
    bar.className = "cn-pick-tools";
    const btn = (text: string, run: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cn-tool";
      b.textContent = text;
      b.addEventListener("click", run);
      bar.append(b);
    };
    btn(dessin.dupliquer, () => this.duplicatePicked());
    btn(commun.retirer, () => this.deletePicked());
    box.append(bar);
    layer.append(box);
    this.pickBox = box;
    box.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button")) return;
      e.preventDefault();
      e.stopPropagation();
      box.focus({ preventScroll: true });
      const x = e.clientX;
      const y = e.clientY;
      let dx = 0;
      let dy = 0;
      this.follow(
        e,
        (m) => {
          dx = m.clientX - x;
          dy = m.clientY - y;
          for (const n of [...paths, box]) n.style.translate = `${dx}px ${dy}px`;
        },
        (u) => {
          for (const n of [...paths, box]) n.style.translate = "";
          if (u.type === "pointercancel" || Math.hypot(dx, dy) < 2) return;
          this.movePicked(dx, dy);
        },
      );
    });
    box.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 16 : 4;
      const keys: Record<string, () => void> = {
        ArrowLeft: () => this.movePicked(-step, 0),
        ArrowRight: () => this.movePicked(step, 0),
        ArrowUp: () => this.movePicked(0, -step),
        ArrowDown: () => this.movePicked(0, step),
        Delete: () => this.deletePicked(),
        Backspace: () => this.deletePicked(),
        Escape: () => this.unpick(),
      };
      const run = keys[e.key];
      if (!run) return;
      e.preventDefault();
      e.stopPropagation();
      run();
    });
    box.focus({ preventScroll: true });
  }

  private unpick() {
    if (!this.picked) return;
    const block = this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(this.picked.key)}"]`);
    block?.querySelectorAll(".cn-ink path.is-picked").forEach((p) => p.classList.remove("is-picked"));
    this.pickBox?.remove();
    this.pickBox = null;
    this.picked = null;
  }

  private movePicked(dx: number, dy: number) {
    const sel = this.picked;
    const block = sel && this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(sel.key)}"]`);
    if (!sel || !block) return;
    const w = block.clientWidth || 1;
    const op: InkOp = {
      kind: "move",
      key: sel.key,
      moves: this.strokeItems(sel.key, sel.ids).map((it) => {
        const s = w / it.anchor.w;
        return { id: it.id, from: [it.anchor.x, it.anchor.y, it.anchor.w], to: [it.anchor.x + dx / s, it.anchor.y + dy / s, it.anchor.w] };
      }),
    };
    this.apply(op);
    this.history.push(op);
    this.renderDrawBar();
    this.pick(sel.key, sel.ids);
  }

  private duplicatePicked() {
    const sel = this.picked;
    const block = sel && this.root.querySelector<HTMLElement>(`[data-block="${CSS.escape(sel.key)}"]`);
    if (!sel || !block) return;
    // Décalée de 16 px à l'écran, dans les unités de l'ancre de chaque trait.
    const w = block.clientWidth || 1;
    const items = this.strokeItems(sel.key, sel.ids);
    const ids = this.h.pages.mutate(sel.key, (p) =>
      items.map((it) => {
        const d = (16 * it.anchor.w) / w;
        return p.addStroke(it.tool, it.color, it.width, it.anchor.x + d, it.anchor.y + d, it.anchor.w, new Float32Array(it.points));
      }),
    );
    this.history.push({ kind: "add", key: sel.key, ids });
    this.refresh(sel.key);
    this.renderDrawBar();
    this.pick(sel.key, ids);
  }

  private deletePicked() {
    const sel = this.picked;
    if (!sel) return;
    const op: InkOp = { kind: "del", key: sel.key, ids: sel.ids };
    this.unpick();
    this.apply(op);
    this.history.push(op);
    this.renderDrawBar();
    this.h.toast(op.ids.length > 1 ? dessin.traitsRetires(op.ids.length) : dessin.traitRetire, { label: commun.annuler, run: () => this.revert(op) });
  }

  /* ───── Annuler, rétablir ───── */

  /** Les commandes différées peuvent viser une page sortie du cache. */
  private withPage(key: string, change: () => void) {
    const report = (error: unknown) => this.h.toast(error instanceof Error ? error.message : String(error));
    const run = () => {
      try { change(); }
      catch (error) { report(error); }
    };
    if (this.h.pages.isReady(key)) run();
    else void this.h.pages.ready(key).then(run, report);
  }

  /** Applique une opération de dessin à sa page (ajout = remettre, retrait = effacer, déplacement). */
  private apply(op: InkOp) {
    this.withPage(op.key, () => {
      this.h.pages.mutate(op.key, (p) => {
        if (op.kind === "move") for (const m of op.moves) p.moveItem(m.id, m.to[0], m.to[1], m.to[2]);
        else for (const id of op.ids) op.kind === "add" ? p.restoreItem(id) : p.deleteItem(id);
      });
      this.refresh(op.key);
    });
  }

  /** Le « Annuler » d'un toast : défait cette opération-là, même si d'autres ont suivi. */
  private revert(op: InkOp) {
    this.history.forget(op);
    this.apply(inverse(op));
    this.renderDrawBar();
  }

  undo(say = false) {
    if (this.h.readOnly()) return false;
    const op = this.history.undo();
    if (!op) return false;
    this.unpick();
    this.apply(inverse(op));
    this.renderDrawBar();
    if (say) this.h.toast(dessin.annule);
    return true;
  }

  redo(say = false) {
    if (this.h.readOnly()) return false;
    const op = this.history.redo();
    if (!op) return false;
    this.unpick();
    this.apply(op);
    this.renderDrawBar();
    if (say) this.h.toast(dessin.retabli);
    return true;
  }

  /** Premier trait au stylet hors du mode Dessin : on dit une fois ce qui vient de se passer. */
  private hintPen() {
    if (getPref(PEN_SEEN_KEY)) return;
    setPref(PEN_SEEN_KEY, "1");
    this.h.toast(dessin.styletActive);
  }

  /* ───── Événements ───── */

  private wire() {
    // Poser, dessiner, sélectionner, glisser : tout passe par pointerdown, en capture, avant les
    // contrôles des lignes (sauf en mode normal, où une ligne garde ses gestes).
    this.root.addEventListener(
      "pointerdown",
      (ev) => {
        const target = ev.target as HTMLElement;
        const block = target.closest<HTMLElement>("[data-block]");
        const pen = ev.pointerType === "pen";
        if (pen && !this.hasPen) {
          this.hasPen = true;
          document.body.classList.add("has-pen");
        }
        // Le bout gomme du stylet (bouton 5) ou son bouton latéral (2) : la gomme, le temps du geste.
        const rubber = pen && (ev.button === 5 || ev.button === 2 || (ev.buttons & 34) !== 0);
        if (this.drawing) {
          if (ev.pointerType === "touch") {
            // Une paume (ou le tranchant de la main) posée : grande surface de contact, ignorée.
            if (isPalm(ev)) return;
            // Deux doigts : ni trait ni gomme (une tape annule, un glissé fait défiler).
            if (this.taps.fingers > 1) return this.liveAbort?.();
            // Stylet présent : le doigt ne dessine plus (la paume posée sur l'écran), il fait défiler.
            if (this.hasPen) return;
          }
          if (!block || target.closest("input, textarea, .cn-pick")) return;
          if (this.picked) this.unpick();
          ev.preventDefault();
          ev.stopPropagation();
          this.gesture(ev, block, rubber ? "gomme" : this.tool);
          return;
        }
        if (this.armedWashi) {
          ev.preventDefault();
          ev.stopPropagation();
          if (!block) return this.h.toast(dessin.ciblesAuToucher);
          this.stretchWashi(ev, block);
          return;
        }
        // Le stylet écrit partout, sans passer par « Dessiner » ; le doigt garde ses gestes.
        if (pen && this.penAnywhere && block && !this.armed && !this.h.readOnly() && !target.closest(INTERACTIVE)) {
          ev.preventDefault();
          ev.stopPropagation();
          this.select(null, null);
          this.gesture(ev, block, rubber ? "gomme" : this.inkTool, true);
          if (!rubber) this.hintPen();
          return;
        }
        if (this.armed) {
          if (!ev.isPrimary || ev.button !== 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          if (!block) return this.h.toast(dessin.ciblesAuToucher);
          const r = block.getBoundingClientRect();
          const x = ev.clientX - r.left;
          const y = ev.clientY - r.top;
          const item = this.armed;
          this.disarm();
          if (item.type === "stamp") this.placeStamp(block, item.id, item.tint, x, y);
          else {
            void this.place(block, item.id, item.tint, x, y).then(id => { if (id) this.focusSticker(block.dataset.block!, id); });
          }
          return;
        }
        const st = target.closest<HTMLElement>(".cn-sticker");
        if (st) {
          ev.preventDefault();
          this.select(st.dataset.key!, st.dataset.id!);
          st.focus({ preventScroll: true });
          this.drag(ev, st);
          return;
        }
        if (this.selected && !target.closest(".cn-sticker-tools")) this.select(null, null);
      },
      { capture: true },
    );
    document.addEventListener("pointerdown", (ev) => {
      if (this.selected && !(ev.target as Element).closest(".cn-sticker, .cn-sticker-tools")) this.select(null, null);
    });
    // Tapes à plusieurs doigts en mode Dessin : deux, annuler ; trois, rétablir. Glisser à deux
    // doigts fait défiler (sans stylet, un doigt dessine : la page ne défilerait plus du tout).
    addEventListener(
      "pointerdown",
      (ev) => {
        if (!this.drawing || ev.pointerType !== "touch" || isPalm(ev)) return;
        this.taps.start(ev.pointerId, ev.clientX, ev.clientY, ev.timeStamp);
        this.touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
      },
      { capture: true },
    );
    addEventListener(
      "pointermove",
      (ev) => {
        if (ev.pointerType !== "touch") return;
        this.taps.move(ev.pointerId, ev.clientX, ev.clientY);
        const was = this.touches.get(ev.pointerId);
        if (!was) return;
        this.touches.set(ev.pointerId, [ev.clientX, ev.clientY]);
        // Le centre des doigts bouge de (déplacement d'un doigt) / (nombre de doigts).
        if (this.drawing && !this.hasPen && this.touches.size >= 2) {
          const n = this.touches.size;
          scrollBy(-(ev.clientX - was[0]) / n, -(ev.clientY - was[1]) / n);
        }
      },
      { passive: true },
    );
    addEventListener("pointerup", (ev) => {
      if (ev.pointerType !== "touch") return;
      this.touches.delete(ev.pointerId);
      const n = this.taps.end(ev.pointerId, ev.timeStamp);
      if (!this.drawing) return;
      if (n === 2) this.undo(true);
      else if (n >= 3) this.redo(true);
    });
    addEventListener("pointercancel", (ev) => {
      if (ev.pointerType !== "touch") return;
      this.touches.delete(ev.pointerId);
      this.taps.cancel();
      this.taps.end(ev.pointerId, ev.timeStamp);
    });
    // Sous la pointe d'un stylet qui dessine, la page ne défile pas (Android, iPad : le stylet
    // envoie aussi des touch*, qu'on retient ; le doigt, lui, défile toujours).
    const stylus = (ev: TouchEvent) => {
      if (!this.penBusy) return;
      for (const t of Array.from(ev.changedTouches)) if ((t as Touch & { touchType?: string }).touchType === "stylus") return ev.preventDefault();
    };
    this.root.addEventListener("touchstart", stylus, { passive: false });
    this.root.addEventListener("touchmove", stylus, { passive: false });
    // Le bouton du stylet ouvre le menu contextuel : pas pendant qu'il gomme.
    this.root.addEventListener("contextmenu", (ev) => {
      if (this.penBusy || performance.now() - this.lastPen < 600) ev.preventDefault();
    });
    // Ctrl+Z, Ctrl+Maj+Z, Ctrl+Y : le dessin (hors des champs de texte, qui gardent les leurs).
    addEventListener("keydown", (ev) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      const t = ev.target as HTMLElement;
      if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const k = ev.key.toLowerCase();
      const done = k === "z" ? (ev.shiftKey ? this.redo() : this.undo()) : k === "y" ? this.redo() : false;
      if (done) ev.preventDefault();
    });
    this.root.addEventListener("focusin", (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-block]");
      if (b) this.lastFocusBlock = b.dataset.block!;
    });
    this.root.addEventListener("keydown", (ev) => {
      const st = (ev.target as HTMLElement).closest<HTMLElement>(".cn-sticker");
      if (!st) return;
      if (this.selected?.id !== st.dataset.id) this.select(st.dataset.key!, st.dataset.id!);
      const step = ev.shiftKey ? 16 : 4;
      const keys: Record<string, () => void> = {
        ArrowLeft: () => this.nudge(-step, 0),
        ArrowRight: () => this.nudge(step, 0),
        ArrowUp: () => this.nudge(0, -step),
        ArrowDown: () => this.nudge(0, step),
        "[": () => this.turn(-15),
        "]": () => this.turn(15),
        "-": () => this.resize(1 / 1.15),
        "+": () => this.resize(1.15),
        "=": () => this.resize(1.15),
        Delete: () => this.remove(),
        Backspace: () => this.remove(),
        Escape: () => this.select(null, null),
      };
      const run = keys[ev.key];
      if (!run) return;
      ev.preventDefault();
      ev.stopPropagation();
      run();
      if (this.selected) this.focusSticker(this.selected.key, this.selected.id);
    });
    addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      if (this.armedWashi) this.cancelWashi();
      else if (this.armed) this.cancelArmed();
      else if (this.picked) this.unpick();
      else if (this.drawing) this.toggleDraw(false);
      else if (!this.tray.hidden && this.tray.contains(document.activeElement)) {
        this.toggleTray(false);
        document.getElementById("cn-stickers")?.focus();
      }
    });
    addEventListener("resize", () => this.placeTools());
    addEventListener("scroll", () => this.placeTools(), { passive: true });
  }

  /** Glisser un autocollant : il suit le doigt ; lâché sur un autre bloc, il change de page. */
  private drag(ev: PointerEvent, st: HTMLElement) {
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let moved = false;
    st.setPointerCapture?.(ev.pointerId);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved && !this.guard()) return end(e);
      moved = true;
      st.style.translate = `${dx}px ${dy}px`;
      st.classList.add("is-dragging");
      this.tools.hidden = true;
    };
    const end = async (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      st.removeEventListener("pointermove", move);
      st.removeEventListener("pointerup", end);
      st.removeEventListener("pointercancel", end);
      st.classList.remove("is-dragging");
      st.style.translate = "";
      if (!moved || e.type === "pointercancel") return this.placeTools();
      const from = st.dataset.key!;
      const id = st.dataset.id!;
      const it = this.stickerItem(from, id);
      st.style.visibility = "hidden";
      const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      st.style.visibility = "";
      const block = under?.closest<HTMLElement>("[data-block]");
      if (!it || !block) return this.refresh(from);
      const r = block.getBoundingClientRect();
      const srcBlock = st.closest<HTMLElement>("[data-block]")!;
      const srcW = srcBlock.clientWidth;
      const srcRect = srcBlock.getBoundingClientRect();
      const s = srcW / it.anchor.w;
      // Les décors allongés suivent le point de prise et leur échelle reste stable.
      const preserveAnchor = it.type !== "sticker";
      const x = preserveAnchor ? srcRect.left + it.anchor.x * s + e.clientX - x0 - r.left : e.clientX - r.left;
      const y = preserveAnchor ? srcRect.top + it.anchor.y * s + e.clientY - y0 - r.top : e.clientY - r.top;
      const to = block.dataset.block!;
      if (to !== from && it.type === "stamp" && it.model === "mois-range") return this.refresh(from);
      try {
        await this.h.pages.readyTogether(from === to ? [from] : [from, to]);
      } catch (e) {
        this.h.toast(e instanceof Error ? e.message : String(e));
        return this.refresh(from);
      }
      if (to === from) {
        const scale = preserveAnchor ? s : 1;
        this.h.pages.mutate(to, (p) => p.moveItem(id, x / scale, y / scale, preserveAnchor ? it.anchor.w : block.clientWidth));
        this.refresh(to);
        this.select(to, id);
      } else {
        // Changer de bloc, c'est changer de page : retiré ici, reposé là, même dessin.
        // Même taille à l'écran : l'échelle se rapporte à la largeur du nouveau bloc.
        const scale = it.scale * s;
        const nid = this.h.pages.mutateTogether([from, to], (source, p) => {
          let placed: string;
          switch (it.type) {
            case "washi": placed = p!.addWashi(it.pattern, it.tint, x / s, y / s, block.clientWidth / s, it.length, it.rot, it.scale, it.tear); break;
            case "stamp": placed = p!.addStamp(it.model, it.tint, it.value, x / s, y / s, block.clientWidth / s, it.rot, it.scale, it.seed); break;
            case "photo": placed = p!.addPhoto(it.sha, it.ratio, it.approx, x / s, y / s, block.clientWidth / s, it.rot, it.scale, it.takenDay ?? undefined, it.washi); break;
            case "sticker": placed = p!.addSticker(it.sticker, it.tint, x, y, block.clientWidth, it.rot, scale); break;
          }
          source!.deleteItem(id);
          return placed;
        });
        this.refresh(from);
        this.refresh(to);
        this.select(to, nid);
        if (it.type === "sticker") settleSticker(this.stickerElement(nid));
      }
      this.focusSticker(this.selected!.key, this.selected!.id);
    };
    st.addEventListener("pointermove", move);
    st.addEventListener("pointerup", end);
    st.addEventListener("pointercancel", end);
  }

  /** Les objets d'une page, pour qui en a besoin (tests, sauvegarde). */
  items(key: string): PageItem[] {
    return this.h.pages.items(key);
  }
}
