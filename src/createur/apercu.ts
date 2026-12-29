/**
 * Créateur — l'aperçu (dans l'iframe de l'éditeur). Une vraie page Presse : le kit, le moteur, les composants.
 *
 * Il reçoit le site entier à chaque changement et le rapproche de ce qui est affiché, bloc par bloc :
 *  - un bloc dont le HTML n'a pas changé n'est pas touché ;
 *  - un bloc changé est *patché* en place (attributs et textes, nœud à nœud) tant que sa structure est la même : la
 *    section garde son impression, le titre qui change fait voyager ses lettres (data-gl-morph), l'image garde sa
 *    texture ; un composant <x-…> changé est remplacé et remonté ;
 *  - l'ordre est rétabli par déplacement des nœuds.
 * Mode édition : un clic choisit un bloc, un double-clic édite le texte sur place ; mode essai : la page se comporte
 * comme publiée. Les réglages de page s'appliquent à chaud, sauf curseur et défilement (l'éditeur recharge l'aperçu).
 */
import "../components/galerie/galerie.css";
import "../components/grille/grille.css";
import "../components/lettres/lettres.css";
import "../components/liquide/liquide.css";
import "../components/matiere/matiere.css";
import "../components/objet/objet.css";
import { mountComponents, unmountComponents } from "../presse/components.ts";
import { controleCouloir, initCouloir } from "../presse/couloir.ts";
import { controleLogo, initLogo } from "../presse/logo.ts";
import { controleRecit, initRecit } from "../presse/recit.ts";
import { COMPONENTS } from "../presse/render.ts";
import { applyLook } from "../presse/look.ts";
import { startSite } from "../presse/site.ts";
import { setMotionLevel, type MotionLevel } from "../motion-scale.ts";
import { settings, TRANSITIONS } from "../state.ts";
import { CUI_EFFECTS } from "../gpu/cui.ts";
import { BLOCKS, docTitle, htmlAttrs, normalize, renderBlock, rootCss, type Site } from "./model.ts";
import { allegerImages, type ManifesteImages } from "./images-site.ts";
import { demanderImage } from "../gpu/rythme.ts";
import type { FromPreview, ToPreview } from "./protocol.ts";

const root = document.documentElement;
const main = document.querySelector<HTMLElement>("[data-cr-main]")!;
const send = (m: FromPreview) => parent.postMessage({ cr: 1, ...m }, "*");
// Ctrl/⌘ + molette (et le pincement du pavé, envoyé ainsi) : l'éditeur zoome l'aperçu au lieu que la page zoome.
if (parent !== window)
  addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      send({ type: "zoom", deltaY: e.deltaY, deltaMode: e.deltaMode, x: e.clientX, y: e.clientY });
    },
    { passive: false },
  );
// Bouton du milieu : déplacer l'aperçu dans l'éditeur (deltas en px de l'écran, qui ne dépendent pas du zoom).
if (parent !== window) {
  let pan: { id: number; x: number; y: number } | null = null;
  addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 1 || (e.target as Element).closest?.("a[href]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pan = { id: e.pointerId, x: e.screenX, y: e.screenY };
      document.documentElement.setPointerCapture(e.pointerId);
    },
    { capture: true },
  );
  addEventListener("pointermove", (e) => {
    if (!pan || e.pointerId !== pan.id) return;
    send({ type: "pan", dx: e.screenX - pan.x, dy: e.screenY - pan.y });
    pan.x = e.screenX;
    pan.y = e.screenY;
  });
  const fin = (e: PointerEvent) => pan && e.pointerId === pan.id && (pan = null);
  addEventListener("pointerup", fin);
  addEventListener("pointercancel", fin);
}

/* ───────────────────────── Déroulé des composants, dans le navigateur ───────────────────────── */

function expand(html: string): DocumentFragment {
  const t = document.createElement("template");
  t.innerHTML = html;
  for (let pass = 0; pass < 6; pass++) {
    const tags = [...t.content.querySelectorAll("*")].filter((n) => n.tagName.startsWith("X-"));
    if (!tags.length) break;
    for (const el of tags) {
      const render = COMPONENTS[el.tagName.slice(2).toLowerCase()];
      const attrs = Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
      const out = document.createElement("template");
      try {
        out.innerHTML = render ? render(attrs, [...el.children], {}) : `<p class="ps-p">Composant inconnu : ${el.tagName.toLowerCase()}</p>`;
      } catch (e) {
        out.innerHTML = `<p class="ps-p">${String((e as Error).message)}</p>`;
      }
      el.replaceWith(out.content);
    }
  }
  return t.content;
}

/* ───────────────────────── Patch en place ───────────────────────── */

/** Classes d'état posées à l'exécution (impression d'une section, révélation au défilement). */
const STATE = new Set(["is-printed", "is-in"]);
const isComp = (n: Node): n is HTMLElement => n instanceof HTMLElement && n.hasAttribute("data-presse-component");
let editing: HTMLElement | null = null;
/** Le HTML source de chaque composant posé (le composant modifie ensuite le sien : canvas, classes, état). */
const compSrc = new WeakMap<Element, string>();
/**
 * Un couloir (src/presse/couloir.ts) refait ses enfants (panneaux, copies, vides) et pose ses commandes à côté : on garde
 * le HTML source de ses images ; s'il n'a pas changé, seuls ses attributs sont repris et le module les relit (`regler`).
 */
const couloirSrc = new WeakMap<Element, string>();
const isCouloir = (n: Node): n is HTMLElement => n instanceof HTMLElement && n.hasAttribute("data-couloir");
/** Ce qu'un module pose dans la page (commandes du couloir, toile d'un fond animé) : pas dans la source, on le laisse. */
const isLive = (n: Node) => n instanceof HTMLElement && (n.classList.contains("couloir-commandes") || n.hasAttribute("data-fond-toile"));
/** Un récit (src/presse/recit.ts) mesure et place ses éléments : sa source changée, la section est refaite et réarmée. */
const recitSrc = new WeakMap<Element, string>();
const isRecit = (n: Node): n is HTMLElement => n instanceof HTMLElement && n.hasAttribute("data-recit");
function remember<T extends Node>(n: T): T {
  if (n instanceof Element) {
    for (const c of [n, ...n.querySelectorAll("[data-presse-component]")]) if (isComp(c)) compSrc.set(c, c.outerHTML);
    for (const c of [n, ...n.querySelectorAll("[data-couloir]")]) if (isCouloir(c)) couloirSrc.set(c, c.innerHTML);
    if (isRecit(n)) recitSrc.set(n, n.outerHTML);
  }
  return n;
}
/** Démonter un sous-arbre : composants et couloirs. */
function demonter(el: Element) {
  unmountComponents(el);
  for (const c of [el, ...el.querySelectorAll("[data-couloir]")]) if (isCouloir(c)) controleCouloir(c)?.detruire();
  for (const c of [el, ...el.querySelectorAll("[data-logo]")]) if (isLogo(c)) controleLogo(c)?.detruire();
  if (isRecit(el)) controleRecit(el)?.detruire();
}
/** Un logo (src/presse/logo.ts) pose son canvas dans l'élément : on garde ses enfants, ses attributs changent, il les relit. */
const isLogo = (n: Node): n is HTMLElement => n instanceof HTMLElement && n.hasAttribute("data-logo");
function morphLogo(a: HTMLElement, b: Element) {
  let change = false;
  // L'état que le module pose lui-même (data-logo-etat, classe logo-pret) n'est pas dans la source : on le garde.
  for (const at of [...a.attributes]) if (at.name.startsWith("data-logo") && at.name !== "data-logo-etat" && !b.hasAttribute(at.name)) (a.removeAttribute(at.name), (change = true));
  for (const at of [...b.attributes]) {
    if (at.name === "class") {
      for (const c of b.classList) a.classList.add(c);
      continue;
    }
    if (at.name === "style") {
      // Le module pose son fond ; la proportion vient de la source.
      a.style.aspectRatio = (b as HTMLElement).style.aspectRatio;
      continue;
    }
    if (a.getAttribute(at.name) !== at.value) {
      a.setAttribute(at.name, at.value);
      if (at.name.startsWith("data-logo")) change = true;
    }
  }
  if (change) void controleLogo(a)?.regler();
  return true;
}
/** Un couloir dont les images sont les mêmes : ses attributs, puis le module les relit. */
function morphCouloir(a: HTMLElement, b: Element) {
  if (couloirSrc.get(a) !== b.innerHTML) return false;
  let change = false;
  for (const at of [...a.attributes]) if (at.name.startsWith("data-couloir") && !b.hasAttribute(at.name)) (a.removeAttribute(at.name), (change = true));
  for (const at of [...b.attributes]) {
    if (at.name === "class") {
      for (const c of b.classList) a.classList.add(c);
      continue;
    }
    if (a.getAttribute(at.name) !== at.value) {
      a.setAttribute(at.name, at.value);
      if (at.name.startsWith("data-couloir")) change = true;
    }
  }
  if (change) controleCouloir(a)?.regler();
  return true;
}

/** Rend `a` semblable à `b` en gardant les nœuds ; renvoie false si la structure diffère (on remplacera). */
function morph(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  if (a.nodeType === Node.TEXT_NODE || a.nodeType === Node.COMMENT_NODE) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return true;
  }
  if (!(a instanceof Element) || !(b instanceof Element)) return true;
  if (a === editing) return true;
  // Un composant a son propre état (GPU, glisser) : différent, il est remplacé entier et remonté.
  if (isComp(a)) return compSrc.get(a) === b.outerHTML;
  if (isCouloir(a)) return morphCouloir(a, b);
  if (isLogo(a)) return morphLogo(a, b);
  if (isRecit(a)) return (!!editing && a.contains(editing)) || recitSrc.get(a) === b.outerHTML;
  // Ce que le moteur et le défilement posent eux-mêmes (style --p / --in, classes d'état) n'est pas dans la source : on le garde.
  const live = (name: string) => name === "contenteditable" || (name === "style" && /--(p|in):/.test(a.getAttribute("style") ?? ""));
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name) && !live(at.name) && at.name !== "class") a.removeAttribute(at.name);
  for (const at of [...b.attributes]) {
    if (at.name === "class") continue;
    if (at.name === "style" && live("style")) {
      // La source change aussi son style (une variable --ratio, --cols) : on fusionne.
      const keep = [...(a as HTMLElement).style].filter((p) => p === "--p" || p === "--in").map((p) => `${p}: ${(a as HTMLElement).style.getPropertyValue(p)}`);
      a.setAttribute("style", [at.value, ...keep].filter(Boolean).join("; "));
      continue;
    }
    if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  const cls = [...b.classList, ...[...a.classList].filter((c) => STATE.has(c))].join(" ");
  if ((a.getAttribute("class") ?? "") !== cls) {
    if (cls) a.setAttribute("class", cls);
    else a.removeAttribute("class");
  }
  const ak = [...a.childNodes].filter((n) => !isLive(n));
  const bk = [...b.childNodes];
  let i = 0;
  for (; i < bk.length; i++) {
    const x = ak[i];
    const y = bk[i]!;
    if (!x) {
      a.appendChild(remember(y.cloneNode(true)));
      continue;
    }
    if (!morph(x, y)) {
      if (x instanceof Element) demonter(x);
      a.replaceChild(remember(y.cloneNode(true)), x);
    }
  }
  for (; i < ak.length; i++) {
    const x = ak[i]!;
    if (x instanceof Element) demonter(x);
    x.remove();
  }
  return true;
}

/* ───────────────────────── Rapprochement du site ───────────────────────── */

let site: Site | null = null;
let selected = "";
const shown = new Map<string, { html: string; el: HTMLElement }>();
let started = false;

/** Les variantes préparées des photos, lues avant le premier rendu : l'aperçu montre celles que publiera l'export. */
let variantes: ManifesteImages = {};
let fonds: Promise<() => void> | undefined;

function nodeOf(html: string) {
  const t = document.createElement("template");
  t.content.append(expand(html));
  t.innerHTML = allegerImages(t.innerHTML, variantes);
  return remember(t.content.firstElementChild as HTMLElement);
}

function applyPage(s: Site, first: boolean) {
  const a = htmlAttrs(s.page, { preview: true });
  for (const k of ["data-presse-look", "data-presse-transition", "data-presse-effects", "data-presse-motion", "data-ps-type", "data-presse-canvas-ui", "data-ps-dark", "data-presse-scroll", "data-presse-cursor"]) {
    if (k in a) root.setAttribute(k, a[k]!);
    else root.removeAttribute(k);
  }
  root.lang = a.lang ?? "fr";
  let st = document.getElementById("cr-root-css");
  if (!st) {
    st = document.createElement("style");
    st.id = "cr-root-css";
    document.head.append(st);
  }
  st.textContent = rootCss(s.page, docOf(s).blocks);
  document.title = docTitle(s, docOf(s));
  if (first) return;
  // À chaud : direction artistique, transition, effets, mouvement, effet de page.
  if (root.dataset.crLook !== s.page.look) applyLook(s.page.look);
  root.dataset.crLook = s.page.look;
  const ti = TRANSITIONS.indexOf(s.page.transition as (typeof TRANSITIONS)[number]);
  if (ti >= 0 && settings.transition.style !== ti) settings.transition.style = ti;
  root.dataset.transition = TRANSITIONS[settings.transition.style];
  const fx = new Set(s.page.effects);
  settings.chain.distort = fx.has("loupe");
  settings.chain.rgb = fx.has("rvb");
  settings.chain.trame = fx.has("trame");
  settings.chain.bloom = fx.has("bloom");
  settings.chain.grain = fx.has("grain");
  setMotionLevel(s.page.motion as MotionLevel);
  settings.cui.effect = Math.max(0, CUI_EFFECTS.indexOf((s.page.canvasUi || "aucun") as (typeof CUI_EFFECTS)[number]));
  dispatchEvent(new Event("pli:relayout"));
}

/** La page montée : celle de l'adresse (?page=), sinon l'accueil. L'éditeur peut en changer. */
let slug = new URLSearchParams(location.search).get("page") || "index";
const docOf = (s: Site) => s.pages.find((p) => p.slug === slug) ?? s.pages[0]!;

function reconcile(s: Site, page = slug) {
  const first = !site;
  site = s;
  applyPage(s, first);
  if (page !== slug) {
    // Autre page : on repart d'une page vide (le moteur relit le DOM ; l'impression se rejoue).
    slug = page;
    for (const v of shown.values()) {
      demonter(v.el);
      v.el.remove();
    }
    shown.clear();
    scrollTo(0, 0);
    history.replaceState(null, "", `?page=${encodeURIComponent(slug)}${location.search.includes("seul") ? "&seul" : ""}`);
  }
  const doc = docOf(s);
  const keep = new Set<string>();
  let prev: HTMLElement | null = null;
  for (const b of doc.blocks) {
    if (b.hidden || !BLOCKS[b.type]) continue;
    keep.add(b.id);
    const html = renderBlock(b, s, doc, true);
    const cur = shown.get(b.id);
    let el: HTMLElement;
    if (cur && cur.html === html) el = cur.el;
    else if (cur) {
      const next = nodeOf(html);
      if (morph(cur.el, next)) el = cur.el;
      else {
        demonter(cur.el);
        cur.el.replaceWith(next);
        el = next;
      }
    } else el = nodeOf(html);
    shown.set(b.id, { html, el });
    // À sa place : juste après le précédent.
    const want: ChildNode | null = prev ? prev.nextSibling : main.firstChild;
    if (el !== want) main.insertBefore(el, want);
    prev = el;
  }
  for (const [id, v] of shown) {
    if (keep.has(id)) continue;
    demonter(v.el);
    v.el.remove();
    shown.delete(id);
  }
  dispatchEvent(new Event("pli:relayout"));
  void mountComponents(main);
  // Les couloirs nouveaux (ou remplacés) : armés ici, le module garde ceux qui le sont déjà.
  if (main.querySelector("[data-couloir]")) initCouloir(main);
  if (main.querySelector("[data-logo]")) void initLogo(main);
  if (main.querySelector("[data-recit]")) initRecit(main);
  // Un seul armement : le module suit ensuite les fonds qui arrivent, changent ou partent.
  if (main.querySelector("[data-fond]")) fonds ??= import("../presse/fond.ts").then((m) => (m.initFond(main), m.recolorerFonds));
  void fonds?.then((recolorer) => recolorer());
  if (first && !started) {
    started = true;
    void startSite();
  }
  drawOverlay();
}

/* ───────────────────────── Calque d'édition (hors de <body> : le moteur ne le voit pas) ───────────────────────── */

const overlay = document.createElement("div");
overlay.className = "cr-overlay";
overlay.innerHTML = `<div class="cr-box cr-hover"><span class="cr-tag"></span></div><div class="cr-box cr-sel"><span class="cr-tag"><b></b><button type="button" data-op="up" title="Monter (Alt+↑)">↑</button><button type="button" data-op="down" title="Descendre (Alt+↓)">↓</button><button type="button" data-op="dup" title="Dupliquer (⌘D)">⧉</button><button type="button" data-op="del" title="Supprimer (Suppr)">✕</button></span></div>`;
const css = document.createElement("style");
css.textContent = `
.cr-overlay { position: fixed; inset: 0; z-index: 2147483600; pointer-events: none; font: 500 11px/1 "IBM Plex Mono", ui-monospace, monospace; }
html:not([data-cr-edit]) .cr-overlay { display: none; }
.cr-box { position: fixed; display: none; border-radius: 3px; }
.cr-box.is-on { display: block; }
.cr-hover { outline: 1px dashed color-mix(in srgb, #2f6bff 80%, transparent); outline-offset: -1px; }
.cr-sel { outline: 2px solid #2f6bff; outline-offset: -2px; }
.cr-tag { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 2px; padding: 0 2px 0 8px; height: 24px; transform: translateY(-100%); border-radius: 4px 4px 0 0; background: #2a63f2; color: #fff; letter-spacing: .04em; white-space: nowrap; }
.cr-box.is-top .cr-tag { transform: none; border-radius: 0 0 4px 0; }
.cr-hover .cr-tag { padding-right: 8px; background: color-mix(in srgb, #2f6bff 80%, transparent); }
.cr-sel .cr-tag b { font-weight: 500; margin-right: 6px; }
.cr-sel .cr-tag button { pointer-events: auto; width: 22px; height: 20px; border: 0; border-radius: 3px; background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
@media (hover: hover) and (pointer: fine) {
  .cr-sel .cr-tag button:hover { background: rgba(255,255,255,.22); }
  html[data-cr-edit] [data-cr-field]:hover { outline: 1px dotted color-mix(in srgb, #2f6bff 70%, transparent); outline-offset: 3px; cursor: text; }
}
[data-cr-editing] { outline: 2px solid #2f6bff !important; outline-offset: 4px; caret-color: var(--spot, #2f6bff); cursor: text; }
html.gl-on [data-cr-editing] { -webkit-user-modify: read-write-plaintext-only; }
`;
document.head.append(css);
root.append(overlay);
const hoverBox = overlay.querySelector<HTMLElement>(".cr-hover")!;
const selBox = overlay.querySelector<HTMLElement>(".cr-sel")!;
let hovered = "";

const blockEl = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-cr-id]") : null);
const labelOf = (id: string) => {
  const b = site ? docOf(site).blocks.find((x) => x.id === id) : undefined;
  return b ? (BLOCKS[b.type]?.label ?? b.type) : "";
};
function place(box: HTMLElement, id: string) {
  const el = id ? shown.get(id)?.el : null;
  if (!el || !el.isConnected) return box.classList.remove("is-on");
  const r = el.getBoundingClientRect();
  box.classList.add("is-on");
  box.classList.toggle("is-top", r.top < 26);
  Object.assign(box.style, { left: `${Math.max(0, r.left)}px`, top: `${Math.max(0, r.top)}px`, width: `${Math.min(innerWidth, r.right) - Math.max(0, r.left)}px`, height: `${Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top))}px` });
}
function drawOverlay() {
  place(selBox, selected);
  place(hoverBox, hovered !== selected ? hovered : "");
  selBox.querySelector("b")!.textContent = labelOf(selected);
  hoverBox.querySelector(".cr-tag")!.textContent = labelOf(hovered);
}
// Les blocs bougent (défilement, épinglage, mise en page) : le calque suit à chaque image tant qu'il y a quelque chose à suivre.
const follow = () => {
  if (selected || hovered) drawOverlay();
  demanderImage(follow, selected || hovered ? "plein" : "lent");
};
requestAnimationFrame(follow);

/* ───────────────────────── Interaction ───────────────────────── */

const editMode = () => root.hasAttribute("data-cr-edit");
addEventListener(
  "pointermove",
  (e) => {
    if (!editMode()) return;
    const id = blockEl(e.target)?.dataset.crId ?? "";
    if (id !== hovered) {
      hovered = id;
      drawOverlay();
    }
  },
  { passive: true },
);
document.addEventListener("pointerleave", () => {
  hovered = "";
  drawOverlay();
});
const inOverlay = (t: EventTarget | null) => t instanceof Node && overlay.contains(t);
const inEditing = (t: EventTarget | null) => !!editing && t instanceof Node && editing.contains(t);
for (const type of ["pointerdown", "mousedown", "click", "auxclick", "dblclick", "dragstart"] as const) {
  addEventListener(
    type,
    (e) => {
      if (!editMode() || inOverlay(e.target) || inEditing(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === "pointerdown") {
        if (editing) commit();
        const id = blockEl(e.target)?.dataset.crId ?? "";
        if (id !== selected) send({ type: "select", id });
      }
      if (type === "dblclick") {
        const f = (e.target as Element).closest<HTMLElement>("[data-cr-field]");
        if (f) beginEdit(f);
      }
    },
    { capture: true },
  );
}
overlay.addEventListener("click", (e) => {
  const op = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-op]")?.dataset.op;
  if (op && selected) send({ type: "action", id: selected, op: op as "up" | "down" | "dup" | "del" });
});

/* Édition du texte sur place : contenteditable en texte brut ; Entrée valide (Maj+Entrée : nouvelle ligne pour un champ long), Échap annule. */
let before = "";
function beginEdit(f: HTMLElement) {
  if (editing === f) return;
  if (editing) commit();
  editing = f;
  before = f.innerText;
  f.dataset.crEditing = "";
  f.setAttribute("contenteditable", "plaintext-only");
  if (f.contentEditable !== "plaintext-only") f.setAttribute("contenteditable", "true");
  f.focus();
  const r = document.createRange();
  r.selectNodeContents(f);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(r);
}
const fieldOf = (f: HTMLElement) => {
  const id = blockEl(f)?.dataset.crId ?? "";
  const d = f.dataset;
  return { id, field: d.crField!, item: d.crItem !== undefined ? Number(d.crItem) : undefined, para: d.crPara !== undefined ? Number(d.crPara) : undefined, line: d.crLine !== undefined ? Number(d.crLine) : undefined };
};
function commit(cancel = false) {
  const f = editing;
  if (!f) return;
  editing = null;
  f.removeAttribute("contenteditable");
  delete f.dataset.crEditing;
  if (cancel) {
    f.innerText = before;
    return;
  }
  const value = f.innerText.replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (value !== before.trim()) send({ type: "edit", ...fieldOf(f), value });
}
addEventListener("input", (e) => {
  if (!editing || !inEditing(e.target)) return;
  send({ type: "edit", ...fieldOf(editing), value: editing.innerText.replace(/ /g, " "), live: true });
});
addEventListener(
  "keydown",
  (e) => {
    if (editing) {
      if (e.key === "Escape") {
        e.preventDefault();
        commit(true);
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        commit();
      }
      return;
    }
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, select, [contenteditable]")) return;
    // Raccourcis de l'éditeur, quand l'aperçu a le focus.
    if (editMode() && (e.key === "Delete" || e.key === "Backspace" || e.key === "Escape" || ((e.metaKey || e.ctrlKey) && /^[zyde]$/i.test(e.key)) || (e.altKey && /Arrow(Up|Down)/.test(e.key)))) {
      e.preventDefault();
      send({ type: "key", key: e.key, meta: e.metaKey || e.ctrlKey, shift: e.shiftKey, alt: e.altKey });
    }
  },
  { capture: true },
);
addEventListener("focusout", (e) => {
  if (editing && e.target === editing) commit();
});

/* ───────────────────────── Messages de l'éditeur ───────────────────────── */

addEventListener("message", (e: MessageEvent) => {
  const m = e.data as ToPreview & { cr?: number };
  if (!m || m.cr !== 1 || e.source !== parent) return;
  if (m.type === "site") {
    reconcile(m.site, m.page);
    if (m.selected !== undefined) selected = m.selected;
    drawOverlay();
  } else if (m.type === "select") {
    selected = m.id;
    drawOverlay();
    if (m.reveal && m.id) {
      const el = shown.get(m.id)?.el;
      const r = el?.getBoundingClientRect();
      if (el && r && (r.bottom < 0 || r.top > innerHeight * 0.8)) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  } else if (m.type === "mode") {
    root.toggleAttribute("data-cr-edit", m.edit);
    if (!m.edit) {
      if (editing) commit();
      hovered = "";
    }
    drawOverlay();
  } else if (m.type === "scroll") {
    scrollTo({ top: m.top, behavior: "auto" });
  }
});
addEventListener("presse:gpu-failed", () => send({ type: "gpu", ok: false }));

variantes = await fetch("./img/manifest.json")
  .then((r) => (r.ok ? (r.json() as Promise<ManifesteImages>) : {}))
  .catch(() => ({}));

// Seul dans un onglet (« Voir le site ») : le site enregistré par l'éditeur, comme publié.
if (parent === window || new URLSearchParams(location.search).has("seul")) {
  root.removeAttribute("data-cr-edit");
  let raw: string | null = null;
  try {
    raw = localStorage.getItem("presse-createur:v1");
  } catch {
    /* stockage indisponible */
  }
  if (raw) reconcile(normalize(JSON.parse(raw)));
  else main.innerHTML = `<section class="ps-sec"><div class="ps-in"><p class="ps-p">Aucun site enregistré : ouvrez le Créateur.</p></div></section>`;
} else send({ type: "ready", gpu: !!navigator.gpu, page: slug });
