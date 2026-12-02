import { TRACKERS_DB, MOODS_DB, systemBases,systemBase } from "./database-types.ts";
/**
 * Carnet — la vue. Le DOM est la vérité que Presse relit et repeint : le texte
 * des entrées porte data-gl-text, le GPU l'imprime à l'encre.
 *
 * Réconciliation par clé : une ligne garde son élément d'un rendu à l'autre.
 * C'est indispensable avec Presse, qui traite un élément de texte neuf comme
 * une ligne qui s'imprime (apparition à l'encre) : refaire toute la liste à
 * chaque frappe rejouerait l'impression de tout le carnet.
 *
 * Les lignes viennent des modèles de vue de carnet-core (une vue par rendu, un seul appel).
 *
 * Morphing : chaque texte porte data-gl-morph-id (« e:ID » pour une entrée,
 * « d:ID:PLACE » pour la trace « > » qu'elle laisse là où elle était, « g:CLÉ »
 * pour une suggestion). Une ligne qui naît d'une autre (migration,
 * suggestion gardée, vol entre les vues) reçoit une fois data-gl-morph-from :
 * ses lettres partent de la source.
 */
import { choice, type Choice } from "./prefs.ts";
import { highlights, richFragment } from "./block-text.ts";
import { paintBlock } from "./block-actions.ts";
import { blocs, commun, deplacement, nombreFr, pages } from "./textes.ts";
import { KEY_PAGE, keyPage, paintSign, readSigns, splitSign, type Sign } from "./bullet-key.ts";
import { trackersBlock } from "./trackers.ts";
import { el } from "./dom.ts";
import type { TrackerRow, CollectionView, Core, DayMemory, DayView, Line, MonthView, StickerItem, Suggestion, YearMonth } from "./core.ts";
import { monthGrid } from "./month-grid.ts";
import { moonIcon, moonPhase } from "./moon.ts";
import { moodName, yearMode } from "./mood.ts";
import { addDays, isoWeek, parseDay, weekStart, type Day } from "./model.ts";
import { describe, skyIcon } from "./weather.ts";
import { rhythmLabel } from "./repeat.ts";
import { collectionStarters, templateOf, templates } from "./templates.ts";
import { headerSvg, THEMES, type Theme } from "./themes.ts";

export type View = "week" | "day" | "month" | "year" | "collections";
export type RenderCtx = {
  core: Core;
  view: View;
  cur: Day;
  now: Day;
  /** Lignes à faire partir d'une source au prochain rendu : clé de la ligne → identifiant de morphing de la source. */
  from: Map<string, string>;
  /** Invitations au crayon pour le jour affiché. */
  questions?: (day: Day) => Suggestion[];
  /** Entrées écrites ou recopiées à l'instant (encre fraîche, P5), vidé après chaque rendu. */
  fresh?: Set<string>;
  /** Place du bloc en cours de rendu (clé des traces « > »). */
  placeKey?: string;
  /** Collection ouverte dans la vue Collections. */
  col: string | null;
  journalBase?: string;
  expandedSuggestions?: Day;
  signs: Sign[];
  /** Page du mois : la colonne d'heure porte aussi le jour du rendez-vous. */
  dated?: boolean;
  /** Thème du mois affiché (P7-L2), ou null (carnet neutre). */
  theme?: Theme | null;
  /** Météo d'un jour (notée, ou prévue) ; absente si la météo n'est pas activée. */
  weather?: (day: Day) => { code: number; max: number; min: number; forecast: boolean } | null;
  wideCalendar?: boolean;
  calendarSticker?: (day: Day) => StickerItem | undefined;
};

const fWeek = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const fLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const fShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

const GLYPH: Record<Line["state"], string> = { open: "•", done: "×", cancelled: "•" };
const STATE_LABEL: Record<Line["state"], string> = { open: pages.ouverte, done: pages.faite, cancelled: pages.annulee };
const glyphOf = (e: Line) => (e.departedTo ? (e.scheduled ? "<" : ">") : e.kind === "event" ? "○" : e.kind === "note" ? "–" : GLYPH[e.state]);
const stateClass = (e: Line) => (e.departedTo ? "migrated" : e.state);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function reviewMonthFor(day: Day) {
  return Number(day.slice(8)) <= 5 ? addMonths(monthOf(day), -1) : monthOf(day);
}

export function weekRange(ws: Day) {
  const a = parseDay(ws);
  const b = parseDay(addDays(ws, 6));
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${fLong.format(b)}` : `${fShort.format(a)} – ${fShort.format(b)}`;
}
const fMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const fWeekShort = new Intl.DateTimeFormat("fr-FR", { weekday: "narrow" });
export const monthOf = (d: Day) => d.slice(0, 7);
export function addMonths(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y!, mo! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function titleFor(view: View, cur: Day) {
  if (view === "month") return cap(fMonth.format(parseDay(`${monthOf(cur)}-01`)));
  if (view === "collections") return commun.collections;
  if (view === "year") return pages.titreAnnee(cur.slice(0, 4));
  if (view === "day") return cap(`${fWeek.format(parseDay(cur))} ${fLong.format(parseDay(cur))}`);
  return pages.titreSemaine(isoWeek(cur), weekRange(weekStart(cur)));
}

/* ───── Lignes ───── */
type RowSpec = { key: string; make: () => HTMLLIElement; update: (li: HTMLLIElement) => void };

/** Réconcilie une liste : garde les éléments existants par clé, les remet dans l'ordre, retire le reste. */
function syncList(ol: HTMLElement, specs: RowSpec[]) {
  const existing = new Map<string, HTMLLIElement>();
  for (const c of [...ol.children] as HTMLLIElement[]) if (c.dataset.key) existing.set(c.dataset.key, c);
  specs.forEach((s, i) => {
    let li = existing.get(s.key);
    if (li) existing.delete(s.key);
    else {
      li = s.make();
      li.dataset.key = s.key;
    }
    s.update(li);
    if (ol.children[i] !== li) ol.insertBefore(li, ol.children[i] ?? null);
  });
  for (const li of existing.values()) li.remove();
}

function inkSeed(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function decorateTitle(label: HTMLElement, style: Choice<"titres">, key: string) {
  const number = label.querySelector("b");
  const host = style === "pastille" && number ? number : label;
  const signature = style + key;
  if (label.dataset.titleMark === signature) return;
  label.querySelector(".cn-title-mark")?.remove();
  delete label.dataset.titleMark;
  if (style === "sobre") return;
  label.dataset.titleMark = signature;
  const bend = 2 + (inkSeed(key) % 31) / 10;
  const paths = {
    banniere: `M1 3 Q50 ${bend} 99 2 L94 12 L99 22 Q45 ${25-bend} 1 22 L6 12 Z`,
    cadre: `M6 3 Q48 ${bend-2} 94 3 Q99 3 98 8 L98 18 Q98 22 93 22 Q50 ${25-bend} 6 22 Q2 22 2 17 L2 8 Q2 3 6 3 Z`,
    souligne: `M2 19 Q32 ${14+bend} 63 19 T98 18 M8 22 Q50 ${19+bend} 88 21`,
    pastille: `M50 1 C108 1 115 ${20+bend} 51 23 C-12 24 -13 2 50 1 Z`,
    etiquette: `M2 12 L11 3 Q55 ${bend} 98 3 L98 22 L11 22 Z M9 12 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0`,
  };
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "cn-title-mark");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("viewBox", "0 0 100 24");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[style]);
  path.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(path);
  host.prepend(svg);
}

function strike(id: string) {
  const h = inkSeed(id);
  const v = (k: number) => (4 + ((h >> k) % 30) / 10).toFixed(1);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "cn-strike");
  svg.setAttribute("viewBox", "0 0 100 10");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", `M0 ${v(1)} C 28 ${v(5)}, 66 ${v(9)}, 100 ${v(13)}`);
  p.setAttribute("pathLength", "1");
  svg.append(p);
  return svg;
}

/** Le texte éditable garde son préfixe. La page imprime le signe à côté des marques natives. */
function marginText(mark: HTMLElement, text: string, signs: Sign[], native = "") {
  const custom = splitSign(text, signs);
  if (!custom) {
    if (mark.textContent !== native || mark.childElementCount) mark.textContent = native;
    return text;
  }
  let stamp = mark.firstElementChild as HTMLElement | null;
  if (!stamp || mark.firstChild?.textContent !== native) {
    stamp = el("span");
    mark.replaceChildren(native, stamp);
  }
  paintSign(stamp, custom.sign);
  return custom.text;
}

const printedContent = new WeakMap<HTMLElement, string>();

function paintHighlight(text: HTMLElement, value = 0) {
  const color = highlights[value - 1];
  if (color) text.dataset.lineHighlight = color;
  else {
    delete text.dataset.lineHighlight;
    text.classList.remove("is-marking");
  }
  return color;
}

function entrySpec(e: Line, ctx: RenderCtx): RowSpec {
  // Une trace « > » est une autre ligne que l'entrée vivante : sa propre clé, son propre morphing.
  const key = e.departedTo ? `d:${e.id}:${ctx.placeKey}` : `e:${e.id}`;
  // Lu maintenant : la mise à jour de la ligne se fait plus tard, quand ctx a changé de bloc.
  const dated = !!ctx.dated;
  return {
    key,
    make: () => {
      const li = el("li", "cn-row");
      li.dataset.id = e.id;
      const mark = el("span", "cn-mark");
      const b = el("button", "cn-bullet");
      b.type = "button";
      b.dataset.act = e.departedTo ? "follow-move" : "cycle";
      const time = el("span", "cn-time");
      const body = el("span", "cn-body");
      const t = el("span", "cn-text");
      t.dataset.glText = "";
      t.dataset.glMorphId = key;
      // Un appui ouvre l'éditeur (edit.ts) ; au clavier, Entrée ou Espace.
      t.tabIndex = 0;
      t.dataset.act = "edit";
      t.setAttribute("role", "button");
      if (!e.departedTo) t.setAttribute("aria-keyshortcuts", "H");
      body.append(t);
      const ops = el("span", "cn-ops");
      const mig = el("button", "cn-op", "›");
      mig.type = "button";
      mig.dataset.act = "migrate";
      mig.title = pages.migrer;
      mig.setAttribute("aria-label", pages.migrerLaTache);
      const del = el("button", "cn-op", "×");
      del.type = "button";
      del.dataset.act = "delete";
      del.title = pages.supprimer;
      del.setAttribute("aria-label", pages.supprimerLentree);
      const handle = el("button", "cn-op cn-handle", "⠿");
      handle.type = "button";
      handle.setAttribute("aria-label", blocs.menu);
      handle.title = blocs.menu;
      ops.append(mig, del, handle);
      li.append(mark, b, time, body, ops);
      if (e.departedTo) {
        // La trace d'une migration : lisible, pas éditable ; le texte reste celui, vivant, de l'entrée.
        t.removeAttribute("tabindex");
        t.removeAttribute("role");
        delete t.dataset.act;
        ops.hidden = true;
      }
      // Ligne née d'une autre : ses lettres partent de la source, une fois.
      const src = ctx.from.get(key);
      if (src) t.dataset.glMorphFrom = src;
      // Matières (P5) : un crayon gardé repasse à l'encre ; une ligne écrite ou recopiée à l'instant
      // est encre fraîche, qui sèche. Posé une fois, à la naissance de la ligne.
      if (!e.departedTo) {
        if (src?.startsWith("g:")) t.dataset.glInk = String(Date.now());
        else if (ctx.fresh?.has(e.id)) t.dataset.glWet = String(Date.now());
      }
      return li;
    },
    update: (li) => {
      li.className = `cn-row kind-${e.kind} state-${stateClass(e)}${li.classList.contains("is-block-selected") ? " is-block-selected" : ""}`;
      const [mark, b, time, body, ops] = [...li.children] as HTMLElement[];
      const text = marginText(mark!, e.text, ctx.signs, e.priority ? "★" : e.idea ? "!" : "");
      b!.textContent = glyphOf(e);
      (b as HTMLButtonElement).disabled = e.kind !== "task" && !e.departedTo;
      b!.setAttribute(
        "aria-label",
        e.departedTo ? deplacement.retrouverEntree(e.text) : e.kind === "task" ? pages.changerEtat(STATE_LABEL[e.state]) : e.kind === "event" ? commun.evenement : commun.note,
      );
      if (e.departedTo) b!.title = pages.tacheDeplacee(e.scheduled ? pages.planifiee : pages.reportee, placeLabel(e.place.day));
      time!.textContent = dated && e.place.day ? `${Number(e.place.day.slice(8))}${e.time ? ` · ${e.time}` : ""}` : (e.time ?? "");
      const t = body!.firstElementChild as HTMLElement;
      // Pendant l'édition, le champ fait foi : le texte imprimé se met à jour à la fermeture.
      const signature = JSON.stringify([text, e.spans, e.block]);
      if (!t.hidden && printedContent.get(t) !== signature) {
        t.replaceChildren(e.block === "table" ? blocs.table : richFragment(e.text, e.spans ?? [], e.text.length - text.length, !e.departedTo));
        if (!text && e.block && e.block !== "divider") t.textContent = blocs[e.block];
        if (!e.departedTo) t.setAttribute("role", t.querySelector("a") ? "group" : "button");
        printedContent.set(t, signature);
      }
      t.dataset.glText = "";
      paintBlock(li, body!, e, ctx.core);
      const color = paintHighlight(t, e.departedTo ? 0 : e.hl);
      if (!e.departedTo) {
        const label = pages.modifierEntree(e.text);
        t.setAttribute("aria-label", color ? blocs.highlightedLine(label, blocs[color]) : label);
      }
      const struck = !e.departedTo && e.kind === "task" && (e.state === "done" || e.state === "cancelled");
      const has = t.querySelector(".cn-strike");
      if (struck && !has) t.append(strike(e.id));
      if (!struck && has) has.remove();
      (ops!.firstElementChild as HTMLElement).hidden = !(e.kind === "task" && e.state === "open");
    },
  };
}

const placeLabel = (day: Day | null) => (day ? fLong.format(parseDay(day)) : pages.uneAutrePage);

/** Rythme de chaque répétition, par identifiant : relu à chaque rendu. */
let rhythms = new Map<string, string>();

/** D'où vient une suggestion, en mots. */
function sourceOf(s: Suggestion, day: Day) {
  if (s.kind === "repeat") return rhythms.get(s.entryId) ?? pages.reportee;
  if (s.kind === "prompt") return pages.questionDuJour;
  if (s.kind === "gratitude") return pages.sourceGratitude;
  if (s.kind === "starter") return pages.amorce;
  if (s.kind === "plan") return pages.prevuCeMois;
  if (s.kind === "yearAgo") {
    const years = Number(day.slice(0, 4)) - Number(s.from.day?.slice(0, 4));
    return years > 1 ? pages.ilYADesAns(years) : pages.ilYAUnAn;
  }
  if (s.kind === "monthCarry") return pages.moisDernier;
  const from = s.from.day;
  if (!from) return pages.reportee;
  const n = Math.round((parseDay(day).getTime() - parseDay(from).getTime()) / 864e5);
  return n === 1 ? pages.reporteeDhier : pages.reporteeDepuis(n);
}

function ghostSpec(s: Suggestion, day: Day, signs: Sign[], showSource = true): RowSpec {
  const key = `g:${s.key}`;
  const question = s.kind === "prompt" || s.kind === "gratitude";
  return {
    key,
    make: () => {
      const li = el("li", "cn-row cn-ghost");
      li.tabIndex = 0;
      li.dataset.sug = s.key;
      li.classList.toggle("is-prompt", s.kind === "prompt");
      const b = el("span", "cn-bullet", s.entryKind === "event" ? "○" : s.entryKind === "note" ? "–" : "•");
      const time = el("span", "cn-time", s.time ?? "");
      const body = el("span", "cn-body");
      const t = el("span", "cn-text", s.text);
      t.dataset.glText = "";
      t.dataset.glMorphId = key;
      t.dataset.glMat = "crayon";
      body.append(t);
      if (showSource) body.append(el("span", "cn-src", sourceOf(s, day)));
      const ops = el("span", "cn-gops");
      const k = el("button", "cn-gbtn cn-keep", question ? pages.ecrire : pages.garder);
      k.type = "button";
      k.dataset.gact = "keep";
      const d = el("button", "cn-gbtn cn-drop", pages.ecarter);
      d.type = "button";
      d.dataset.gact = "drop";
      ops.append(k, d);
      li.append(el("span", "cn-mark"), b, time, body, ops);
      return li;
    },
    update: li => {
      const text = marginText(li.querySelector(".cn-mark")!, s.text, signs);
      const tx = li.querySelector(".cn-text")!;
      if (tx.textContent !== text) tx.textContent = text;
      // Une répétition peut changer de rythme sans changer de clé.
      const time = li.querySelector(".cn-time")!;
      if (time.textContent !== (s.time ?? "")) time.textContent = s.time ?? "";
      li.setAttribute("aria-label", question ? pages.commandesQuestion(sourceOf(s, day), s.text) : pages.commandesSuggestion(s.time ? `${s.time} · ${s.text}` : s.text));
      const src = li.querySelector(".cn-src")!;
      const source = sourceOf(s, day);
      if (src && src.textContent !== source) src.textContent = source;
    },
  };
}

/* ───── Blocs ───── */
const DAY_PREVIEW = 5;

const memoryDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

function dayMemories(sec: HTMLElement, v: DayView, signs: Sign[], sugIndex: Map<string, Suggestion>) {
  let details = sec.querySelector<HTMLDetailsElement>(":scope > .cn-memory");
  if (!v.memories.length) {
    details?.remove();
    return;
  }
  if (!details) {
    details = el("details", "cn-memory");
    const summary = el("summary", "cn-memory-label");
    summary.append(el("span", "", pages.ceJourLa), el("span", "cn-memory-count"));
    details.append(summary, el("div", "cn-memory-days"));
    sec.querySelector(":scope > .cn-form")!.before(details);
  }
  const count = details.querySelector(".cn-memory-count")!;
  const label = pages.ceJourLaDates(v.memories.length);
  if (count.textContent !== label) count.textContent = label;
  const panel = details;
  const list = panel.querySelector<HTMLElement>(".cn-memory-days")!;
  const populate = () => {
    if (!panel.isConnected) return;
    if (!panel.open) {
      // Presse doit relire la page après le retrait des lignes du volet.
      if (list.childElementCount) list.replaceChildren();
      for (const memory of v.memories) {
        for (const suggestion of memory.suggestions) sugIndex.delete(suggestion.key);
      }
      return;
    }
    const existing = new Map([...list.querySelectorAll<HTMLElement>("[data-memory-day]")].map(el => [el.dataset.memoryDay, el]));
    v.memories.forEach((memory, i) => {
      const row = existing.get(memory.day) ?? memoryGroup(memory);
      existing.delete(memory.day);
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
      const info = row.querySelector<HTMLElement>(".cn-memory-info")!;
      const mood = memory.mood ? pages.humeurSouvenir(moodName(memory.mood)) : "";
      const w = memory.weather;
      const signature = JSON.stringify([mood, w]);
      if (info.dataset.signature !== signature) {
        info.dataset.signature = signature;
        info.replaceChildren();
        if (mood) info.append(el("span", "cn-memory-mood", mood));
        if (w) {
          const conditions = describe(w.code);
          const badge = el("span", "cn-wx cn-memory-weather");
          badge.dataset.glIgnore = "";
          badge.setAttribute("role", "img");
          badge.setAttribute("aria-label", pages.temperatures("", conditions.label, Math.round(w.max), Math.round(w.min)));
          badge.innerHTML = `${skyIcon(conditions.sky)}<span>${Math.round(w.max)}° <small>${Math.round(w.min)}°</small></span>`;
          info.append(badge);
        }
      }
      const entries = row.querySelector<HTMLOListElement>("ol")!;
      entries.hidden = !memory.suggestions.length;
      for (const suggestion of memory.suggestions) sugIndex.set(suggestion.key, suggestion);
      syncList(entries, memory.suggestions.map(s => ghostSpec(s, v.day, signs, false)));
    });
    for (const row of existing.values()) row.remove();
  };
  panel.ontoggle = populate;
  populate();
}

function memoryGroup(memory: DayMemory) {
  const section = el("div", "cn-memory-day");
  section.dataset.memoryDay = memory.day;
  const head = el("div", "cn-memory-head");
  const date = memoryDate.format(parseDay(memory.day));
  const open = el("button", "cn-link", date);
  open.type = "button";
  open.dataset.open = memory.day;
  open.setAttribute("aria-label", pages.ouvrirSouvenir(date));
  const age = memory.yearsAgo === 1 ? pages.ilYAUnAn : pages.ilYADesAns(memory.yearsAgo);
  head.append(open, el("span", "cn-memory-age", age));
  const info = el("div", "cn-memory-info");
  section.append(head, info, el("ol", "cn-log"));
  return section;
}

function dayBlock(host: HTMLElement, v: DayView, ctx: RenderCtx, sugIndex: Map<string, Suggestion>, big = false) {
  const k = v.day;
  let sec = host.querySelector<HTMLElement>(`:scope > .cn-day[data-day="${k}"]`);
  if (!sec) {
    sec = el("section", "cn-day");
    sec.dataset.day = k;
    const head = el("div", "cn-dhead");
    const nm = el("button", "cn-dname");
    nm.type = "button";
    nm.dataset.open = k;
    const mood = el("button", "cn-mood");
    mood.type = "button";
    mood.dataset.mood = k;
    const wx = el("span", "cn-wx");
    wx.dataset.glIgnore = "";
    const moon = el("span", "cn-moon");
    moon.dataset.glIgnore = "";
    moon.setAttribute("role", "img");
    const { phase, angle } = moonPhase(k);
    const label = pages.phaseLune(phase);
    moon.setAttribute("aria-label", label);
    moon.title = label;
    moon.innerHTML = moonIcon(angle);
    head.append(nm, moon, mood, wx);
    const ol = el("ol", "cn-log");
    const f = el("form", "cn-form");
    f.dataset.day = k;
    f.autocomplete = "off";
    const p = el("span", "cn-prompt", big ? "›" : "+");
    p.setAttribute("aria-hidden", "true");
    const i = el("input");
    i.type = "text";
    i.id = `in-${big ? "day" : "w"}-${k}`;
    f.append(p, i);
    sec.append(head, ol, f);
    host.append(sec);
  }
  const d = parseDay(k);
  sec.dataset.block = `day:${k}`;
  sec.classList.toggle("is-today", k === ctx.now);
  sec.classList.toggle("is-big", big);
  const nm = sec.querySelector<HTMLButtonElement>(".cn-dname")!;
  if (!nm.firstChild) nm.append(document.createTextNode(fWeek.format(d)), el("b", "", String(d.getDate())));
  nm.setAttribute("aria-label", big ? pages.retourALaSemaine : pages.ouvrirJour(fWeek.format(d), fLong.format(d)));
  nm.dataset.open = big ? "week" : k;
  // Humeur : jusqu'à aujourd'hui seulement (on ne note pas l'humeur de demain).
  const md = sec.querySelector<HTMLElement>(".cn-mood")!;
  const level = k <= ctx.now ? ctx.core.mood(k) : 0;
  md.hidden = k > ctx.now;
  md.dataset.level = String(level);
  md.setAttribute("aria-label", level ? pages.changerHumeur(moodName(level)) : pages.noterHumeur(fLong.format(d)));
  md.title = level ? moodName(level) : pages.humeurDuJour;
  const wx = sec.querySelector<HTMLElement>(".cn-wx")!;
  const w = ctx.weather?.(k) ?? null;
  const sig = w ? `${w.code}|${Math.round(w.max)}|${Math.round(w.min)}|${w.forecast}` : "";
  if (wx.dataset.sig !== sig) {
    wx.dataset.sig = sig;
    if (w) {
      const dsc = describe(w.code);
      wx.innerHTML = `${skyIcon(dsc.sky)}<span>${Math.round(w.max)}° <small>${Math.round(w.min)}°</small></span>`;
      wx.title = `${dsc.label}${w.forecast ? pages.prevision : ""}`;
      wx.setAttribute("aria-label", pages.temperatures(w.forecast ? pages.annoncePrevision : "", dsc.label, Math.round(w.max), Math.round(w.min)));
      wx.setAttribute("role", "img");
      wx.classList.toggle("is-forecast", w.forecast);
    } else {
      wx.replaceChildren();
      wx.removeAttribute("role");
      wx.removeAttribute("aria-label");
      wx.title = "";
    }
  }
  const input = sec.querySelector("input")!;
  input.placeholder = big ? pages.exempleSaisie : pages.ajouterUneLigne;
  input.setAttribute("aria-label", pages.nouvelleEntree(fWeek.format(d)));

  const reviewMonth = reviewMonthFor(k);
  const n = d.getDate();
  const showReview = big && k === ctx.now && (n >= 28 || n <= 5) && !ctx.core.isDismissed(`review:${reviewMonth}`);
  let reminder = sec.querySelector<HTMLElement>(".cn-review-reminder");
  if (showReview && !reminder) {
    reminder = el("div", "cn-review-reminder");
    const review = el("button", "cn-link", commun.faireLePointDuMois);
    review.dataset.review = reviewMonth;
    const dismiss = el("button", "cn-link", pages.ecarter);
    dismiss.dataset.dismissReview = reviewMonth;
    dismiss.setAttribute("aria-label", pages.ecarterRevue);
    reminder.append(review, dismiss);
    sec.querySelector(".cn-log")!.before(reminder);
  } else if (!showReview) reminder?.remove();
  const sugs = [...v.suggestions, ...(ctx.questions?.(k) ?? [])];
  for (const s of sugs) sugIndex.set(s.key, s);
  ctx.placeKey = k;
  // Les traces « > » d'abord, à leur place dans la journée : ce qui a été fait ici avant de partir.
  const lines = [...v.departed, ...v.lines];
  const specs = [...sugs.map((s) => ghostSpec(s, k, ctx.signs)), ...lines.map((e) => entrySpec(e, ctx))];
  if (big && v.suggestionCount > DAY_PREVIEW) {
    const expanded = ctx.expandedSuggestions === k;
    specs.splice(DAY_PREVIEW, 0, {
      key: "suggestions-toggle",
      make: () => {
        const li = el("li", "cn-sug-toggle");
        const button = el("button", "cn-link");
        button.type = "button";
        button.dataset.toggleSuggestions = k;
        li.append(button);
        return li;
      },
      update: li => {
        const button = li.firstElementChild!;
        button.setAttribute("aria-expanded", String(expanded));
        button.textContent = expanded ? pages.replierPropositions : pages.autresPropositions(v.suggestionCount - DAY_PREVIEW);
      }
    });
  }
  syncList(sec.querySelector("ol")!, specs);
  dayMemories(sec, v, ctx.signs, sugIndex);
  // Pages vides (P7-L1) : un jour à venir sans rien prend moins de place ; un jour passé le dit au crayon.
  const empty = !specs.length && !v.memories.length;
  sec.classList.toggle("is-empty", empty);
  sec.classList.toggle("is-past-empty", empty && !big && k < ctx.now);
  if (!big && empty && k < ctx.now) input.placeholder = pages.rienDeNote;
  return sec;
}

function notesBlock(host: HTMLElement, ws: Day, notes: Line[], ctx: RenderCtx) {
  let sec = host.querySelector<HTMLElement>(":scope > .cn-notes");
  if (!sec) {
    sec = el("section", "cn-day cn-notes");
    const head = el("div", "cn-dhead");
    head.append(el("span", "cn-label", pages.notesDeLaSemaine));
    const ol = el("ol", "cn-log");
    const f = el("form", "cn-form");
    f.autocomplete = "off";
    const p = el("span", "cn-prompt", "+");
    p.setAttribute("aria-hidden", "true");
    const i = el("input");
    i.type = "text";
    i.id = "in-notes";
    i.placeholder = pages.ajouterUneNote;
    i.setAttribute("aria-label", pages.nouvelleNoteDeLaSemaine);
    f.append(p, i);
    sec.append(head, ol, f);
    host.append(sec);
  }
  sec.querySelector<HTMLFormElement>("form")!.dataset.week = ws;
  sec.dataset.block = `week:${ws}`;
  ctx.placeKey = `week:${ws}`;
  syncList(sec.querySelector("ol")!, notes.map((e) => entrySpec(e, ctx)));
}

/* ───── Mois : calendrier à gauche, page libre à droite ───── */
function monthCalendar(host: HTMLElement, mv: MonthView, ctx: RenderCtx) {
  let sec = host.querySelector<HTMLElement>(":scope > .cn-cal");
  if (!sec) {
    sec = el("section", "cn-day cn-cal");
    const head = el("div", "cn-dhead");
    head.append(el("span", "cn-label", pages.calendrier));
    const options = el("div", "cn-cal-switch cn-seg");
    options.setAttribute("role", "group");
    options.setAttribute("aria-label", pages.presentationCalendrier);
    for (const [view, label] of [["liste", pages.calendrierListe], ["grille", pages.calendrierGrille]]) {
      const button = el("button", undefined, label);
      button.type = "button";
      button.dataset.calView = view;
      options.append(button);
    }
    head.append(options);
    sec.append(head);
    host.append(sec);
  }
  sec.dataset.block = `cal:${mv.month}`;
  const preference = choice(ctx.core, "mois.vue");
  const view = preference === "auto" ? ctx.wideCalendar ? "grille" : "liste" : preference;
  for (const button of sec.querySelectorAll<HTMLButtonElement>("[data-cal-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.calView === view));
  }
  const active = document.activeElement;
  const focusDay = active instanceof HTMLButtonElement && sec.contains(active) ? active.dataset.open : undefined;
  if (view === "grille") {
    sec.querySelector(":scope > ol.cn-cal-log")?.remove();
    monthGrid(sec, mv, ctx, focusDay ?? ctx.cur);
    if (focusDay && !active?.isConnected) sec.querySelector<HTMLButtonElement>(`[data-open="${focusDay}"]`)?.focus();
    return;
  }
  sec.querySelector(":scope > .cn-cal-grid")?.remove();
  let list = sec.querySelector<HTMLOListElement>(":scope > ol.cn-cal-log");
  if (!list) {
    list = el("ol", "cn-log cn-cal-log");
    sec.append(list);
  }
  const specs: RowSpec[] = mv.calendar.map((c) => ({
    key: `c:${c.day}`,
    make: () => {
      const li = el("li", "cn-cal-row");
      const b = el("button", "cn-cal-day");
      b.type = "button";
      b.dataset.open = c.day;
      b.dataset.inMonth = "";
      const wd = el("span", "cn-cal-wd");
      const n = el("b");
      const date = el("span", "cn-cal-date");
      date.append(wd, n);
      const t = el("span", "cn-cal-text");
      t.dataset.glText = "";
      t.dataset.glMorphId = `c:${c.day}`;
      const count = el("span", "cn-cal-count");
      const headline = el("span", "cn-cal-headline");
      headline.append(el("span"), t);
      b.append(date, headline, count);
      li.append(b);
      return li;
    },
    update: (li) => {
      const d = parseDay(c.day);
      const b = li.firstElementChild!;
      const [date, headline, count] = [...b.children] as HTMLElement[];
      const [mark, t] = [...headline!.children] as HTMLElement[];
      li.classList.toggle("is-today", c.day === ctx.now);
      if (c.day === ctx.now) b.setAttribute("aria-current", "date");
      else b.removeAttribute("aria-current");
      li.classList.toggle("is-weekend", d.getDay() === 0 || d.getDay() === 6);
      date!.firstElementChild!.textContent = fWeekShort.format(d);
      date!.lastElementChild!.textContent = String(d.getDate());
      const text = marginText(mark!, c.headline ?? "", ctx.signs);
      b.setAttribute("aria-label", [pages.ouvrirJourCalendrier(fWeek.format(d), fLong.format(d), c.count ? pages.entreesDuJour(c.count) : ""), text].filter(Boolean).join(" · "));
      if (t!.textContent !== text) t!.textContent = text;
      count!.textContent = c.count > 1 ? `+${c.count - 1}` : "";
    },
  }));
  syncList(list, specs);
  if (focusDay && !active?.isConnected) {
    const next = list.querySelector<HTMLButtonElement>(`[data-open="${focusDay}"]`)
      ?? list.querySelector<HTMLButtonElement>(`[data-open="${ctx.cur}"]`);
    next?.focus();
  }
}

/* ───── Année (future log) ───── */
const fMonthName = new Intl.DateTimeFormat("fr-FR", { month: "long" });
const YEAR_LINES = 6;
/** Activité ou humeur : ce que montrent les cases des jours. */
function yearModeBar(host: HTMLElement) {
  let bar = host.querySelector<HTMLElement>(":scope > .cn-ymode");
  if (!bar) {
    bar = el("div", "cn-ymode cn-seg");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", pages.casesDesJours);
    for (const [m, label] of [["activite", pages.activite], ["humeur", pages.humeur]] as const) {
      const b = el("button", "", label);
      b.type = "button";
      b.dataset.ymode = m;
      bar.append(b);
    }
    host.prepend(bar);
  }
  for (const b of bar.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-pressed", String(b.dataset.ymode === yearMode()));
}

/** Un mois de l'année : son nom (ouvre le mois), l'activité de ses jours, sa page (rendez-vous, tâches), une ligne pour y écrire. */
function yearMonth(host: HTMLElement, ym: YearMonth, ctx: RenderCtx) {
  let sec = host.querySelector<HTMLElement>(`:scope > .cn-ymonth[data-month="${ym.month}"]`);
  if (!sec) {
    sec = el("section", "cn-day cn-ymonth");
    sec.dataset.month = ym.month;
    const head = el("div", "cn-dhead");
    const nm = el("button", "cn-dname");
    nm.type = "button";
    nm.dataset.openMonth = ym.month;
    const stats = el("span", "cn-ystats");
    stats.dataset.glIgnore = "";
    head.append(nm, stats);
    const heat = el("div", "cn-heat");
    heat.setAttribute("aria-hidden", "true");
    const ol = el("ol", "cn-log cn-ylog");
    const more = el("button", "cn-ymore");
    more.type = "button";
    more.dataset.openMonth = ym.month;
    const f = el("form", "cn-form");
    f.dataset.month = ym.month;
    f.autocomplete = "off";
    const pr = el("span", "cn-prompt", "+");
    pr.setAttribute("aria-hidden", "true");
    const i = el("input");
    i.type = "text";
    i.id = `in-y-${ym.month}`;
    i.setAttribute("aria-label", pages.saisirDansMois(fMonthName.format(parseDay(`${ym.month}-01`))));
    f.append(pr, i);
    sec.append(head, heat, ol, more, f);
    host.append(sec);
  }
  const first = parseDay(`${ym.month}-01`);
  sec.classList.toggle("is-past", ym.past);
  sec.classList.toggle("is-current", ym.current);
  const [head, heat, ol, more, form] = [...sec.children] as HTMLElement[];
  const name = cap(fMonthName.format(first));
  const nm = head!.firstElementChild as HTMLElement;
  if (nm.textContent !== name) nm.textContent = name;
  nm.setAttribute("aria-label", pages.ouvrirMois(name, ym.month.slice(0, 4)));
  const total = ym.days.reduce((a, b) => a + b, 0);
  const noted = ym.moods.filter((m) => m > 0);
  const avg = noted.length ? Math.round(noted.reduce((a, b) => a + b, 0) / noted.length) : 0;
  (head!.lastElementChild as HTMLElement).textContent =
    yearMode() === "humeur"
      ? noted.length
        ? pages.humeurDuMois(moodName(avg).toLowerCase(), noted.length)
        : ""
      : [total ? pages.nombreEntrees(total) : "", ym.open ? pages.tachesAFaire(ym.open) : ""].filter(Boolean).join(" · ");
  // Activité : une case par jour, alignée sur le lundi ; plus foncée quand le jour est plus rempli.
  const offset = (first.getDay() + 6) % 7;
  const want = offset + ym.days.length;
  if (heat!.childElementCount !== want) {
    heat!.replaceChildren(...Array.from({ length: want }, (_, k) => el("span", k < offset ? "cn-heat-pad" : "cn-heat-day")));
  }
  const byMood = yearMode() === "humeur";
  heat!.classList.toggle("is-mood", byMood);
  ym.days.forEach((n, k) => {
    const c = heat!.children[offset + k] as HTMLElement;
    c.dataset.level = String(n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : 3);
    c.dataset.mood = String(ym.moods[k] ?? 0);
    c.classList.toggle("is-today", `${ym.month}-${String(k + 1).padStart(2, "0")}` === ctx.now);
  });
  const shown = ym.lines.slice(0, YEAR_LINES);
  syncList(
    ol!,
    shown.map((l) => ({
      key: `y:${l.id}`,
      make: () => {
        const li = el("li", "cn-row cn-yrow");
        li.dataset.id = l.id;
        const b = el("span", "cn-bullet");
        const t = el("span", "cn-time");
        const body = el("span", "cn-body");
        const tx = el("span", "cn-text");
        tx.dataset.glText = "";
        tx.dataset.glMorphId = `y:${l.id}`;
        body.append(tx);
        li.append(el("span", "cn-mark"), b, t, body);
        return li;
      },
      update: (li) => {
        li.className = `cn-row cn-yrow kind-${l.kind} state-${l.state}`;
        const [mark, b, t, body] = [...li.children] as HTMLElement[];
        const text = marginText(mark!, l.text, ctx.signs, l.priority ? "★" : l.idea ? "!" : "");
        b!.textContent = glyphOf(l);
        t!.textContent = l.place.day ? String(Number(l.place.day.slice(8))) : "";
        const tx = body!.firstElementChild as HTMLElement;
        if (tx.textContent !== text) tx.textContent = text;
        paintHighlight(tx, l.hl);
      },
    })),
  );
  const rest = ym.lines.length - shown.length;
  more!.hidden = rest <= 0;
  more!.textContent = rest > 0 ? pages.lignesSupplementaires(rest) : "";
  form!.hidden = ym.past && !ym.lines.length;
}

function monthPage(host: HTMLElement, mv: MonthView, ctx: RenderCtx, sugIndex: Map<string, Suggestion>) {
  let sec = host.querySelector<HTMLElement>(":scope > .cn-mpage");
  if (!sec) {
    sec = el("section", "cn-day cn-mpage is-big");
    const head = el("div", "cn-dhead");
    const review = el("button", "cn-link", commun.faireLePointDuMois);
    review.dataset.review = mv.month;
    head.append(el("span", "cn-label", commun.pageDuMois), review);
    const ol = el("ol", "cn-log");
    const f = el("form", "cn-form");
    f.autocomplete = "off";
    const p = el("span", "cn-prompt", "›");
    p.setAttribute("aria-hidden", "true");
    const i = el("input");
    i.type = "text";
    i.id = "in-month";
    i.placeholder = pages.exempleSaisieMois;
    i.setAttribute("aria-label", pages.saisieDatee);
    f.append(p, i);
    sec.append(head, ol, f);
    host.append(sec);
  }
  sec.querySelector<HTMLFormElement>("form")!.dataset.month = mv.month;
  sec.dataset.block = `month:${mv.month}`;
  for (const s of mv.suggestions) sugIndex.set(s.key, s);
  ctx.placeKey = `month:${mv.month}`;
  ctx.dated = true;
  // L'intention du mois : la première note « idée » sans date, en tête, sur la page de garde.
  const intent = mv.lines.find((e) => e.kind === "note" && !e.reflection && e.idea && !e.place.day && !e.departedTo) ?? null;
  monthCover(sec, mv.month, intent, ctx);
  const lines = [...mv.departed, ...mv.lines].filter((e) => e !== intent && !isReflection(e));
  const specs = [...mv.suggestions.map((s) => ghostSpec(s, ctx.now, ctx.signs)), ...lines.map((e) => entrySpec(e, ctx))];
  ctx.dated = false;
  syncList(sec.querySelector("ol")!, specs);
}

/* ───── Page de garde du mois (P7-L2) : motif du thème, nom du mois, intention ───── */
const fMonthOnly = new Intl.DateTimeFormat("fr-FR", { month: "long" });
function monthCover(sec: HTMLElement, month: string, intent: Line | null, ctx: RenderCtx) {
  const t = ctx.theme ?? null;
  let cover = sec.querySelector<HTMLElement>(":scope > .cn-cover");
  if (!t) return void cover?.remove();
  if (!cover) {
    cover = el("header", "cn-cover");
    const name = el("p", "cn-cover-name");
    const slot = el("div", "cn-intent-slot");
    cover.append(el("div", "cn-cover-art-wrap"), name, slot);
    sec.prepend(cover);
  }
  const name = cap(fMonthOnly.format(parseDay(`${month}-01`)));
  cover.setAttribute("aria-label", pages.pageDeGarde(name, t.name));
  cover.querySelector(".cn-cover-name")!.textContent = name;
  if (cover.dataset.theme !== t.id || cover.dataset.month !== month) {
    // Nouveau mois, ou thème changé : le motif se redessine (une fois).
    cover.dataset.theme = t.id;
    cover.dataset.month = month;
    const wrap = cover.querySelector<HTMLElement>(".cn-cover-art-wrap")!;
    wrap.innerHTML = headerSvg(t);
    wrap.querySelectorAll<SVGElement>(".k").forEach((n, i) => {
      n.setAttribute("pathLength", "1");
      n.style.setProperty("--i", String(i));
    });
    cover.classList.remove("is-new");
    void cover.offsetWidth;
    cover.classList.add("is-new");
  }
  // L'intention : un texte à toucher pour le modifier, ou un champ pour l'écrire.
  const slot = cover.querySelector<HTMLElement>(".cn-intent-slot")!;
  const custom = intent && splitSign(intent.text, ctx.signs);
  const sig = intent ? JSON.stringify([intent.id, intent.text, custom?.sign]) : `f:${month}`;
  if (slot.dataset.sig === sig) return;
  slot.dataset.sig = sig;
  slot.replaceChildren();
  if (intent) {
    const row = el("div", "cn-row cn-intent");
    row.dataset.id = intent.id;
    const tx = el("span", "cn-text", custom?.text ?? intent.text);
    tx.dataset.act = "edit";
    tx.dataset.glText = "";
    tx.dataset.glMorphId = `e:${intent.id}`;
    tx.tabIndex = 0;
    tx.setAttribute("role", "button");
    tx.setAttribute("aria-label", pages.modifierIntention(intent.text));
    if (custom) {
      const mark = el("span");
      paintSign(mark, custom.sign);
      row.append(mark);
    }
    row.append(tx);
    slot.append(row);
  } else {
    const f = el("form", "cn-form cn-intent-form");
    f.autocomplete = "off";
    f.dataset.month = month;
    f.dataset.intent = "";
    const i = el("input");
    i.type = "text";
    i.id = `in-intent-${month}`;
    i.placeholder = pages.intentionDuMois;
    i.setAttribute("aria-label", pages.intentionPour(name));
    f.append(i);
    slot.append(f);
  }
}

function isReflection(e: Line) {
  return e.reflection && e.kind === "note" && !e.place.day && !e.departedTo;
}

function monthSummary(host: HTMLElement, mv: MonthView, ctx: RenderCtx, trackers: TrackerRow[]) {
  let details = host.querySelector<HTMLDetailsElement>(".cn-summary");
  if (!details) {
    details = el("details", "cn-day cn-summary");
    details.open = mv.month < monthOf(ctx.now);
    const title = el("summary", "cn-label", pages.bilan);
    const stats = el("div", "cn-summary-stats");
    const label = el("label", "cn-summary-label", pages.ceQueJeRetiens);
    label.htmlFor = "in-reflection";
    const form = el("form", "cn-form cn-reflection-form");
    form.dataset.reflection = "";
    form.dataset.month = mv.month;
    const input = el("input");
    input.id = label.htmlFor;
    input.placeholder = pages.ecrireUneNote;
    input.enterKeyHint = "done";
    form.append(input);
    details.append(title, stats, label, el("ol", "cn-log"), form);
    host.append(details);
  }
  const notes = mv.lines.filter(isReflection);
  syncList(details.querySelector("ol")!, notes.map((e) => entrySpec(e, ctx)));
  details.querySelector("form")!.hidden = notes.length > 0;
  const section = details;
  const refresh = async () => {
    if (!section.open) return;
    const { renderSummary } = await import("./summary.ts");
    if (section.open && section.isConnected && section.ontoggle === refresh) {
      renderSummary(section.querySelector<HTMLElement>(".cn-summary-stats")!, ctx.core.monthActivity(mv.month), trackers);
    }
  };
  details.ontoggle = refresh;
  void refresh();
}

/* ───── Collections : l'index à gauche, la collection ouverte à droite ───── */
function collectionIndex(host: HTMLElement, ctx: RenderCtx, cols: ReturnType<Core["collections"]>) {
  let sec = host.querySelector<HTMLElement>(":scope > .cn-colidx");
  if (!sec) {
    sec = el("section", "cn-day cn-colidx is-big");
    const head = el("div", "cn-dhead");
    head.append(el("span", "cn-label", pages.index));
    const ol = el("ol", "cn-log");
    const creation = el("details", "cn-col-create");
    const f = el("form", "cn-form cn-template-form");
    f.autocomplete = "off";
    f.dataset.newcol = "";
    const model = el("select");
    model.id = "in-col-template";
    model.name = "modele";
    for (const template of templates) model.add(new Option(template.name, template.id));
    const modelLabel = el("label", "", pages.modele);
    modelLabel.htmlFor = model.id;
    const modelField = el("div", "cn-template-field");
    modelField.append(modelLabel, model);
    const name = el("input");
    name.id = "in-newcol";
    name.type = "text";
    name.maxLength = 80;
    const nameLabel = el("label", "", pages.nomFacultatif);
    nameLabel.htmlFor = name.id;
    const nameField = el("div", "cn-template-field");
    nameField.append(nameLabel, name);
    const create = el("button", "cn-btn", pages.creerLaCollection);
    create.type = "submit";
    f.append(modelField, nameField, create);
    creation.append(el("summary", "cn-link", commun.nouvelleCollection), f);
    const pinned = el("button", "cn-col-open", commun.cle);
    pinned.type = "button";
    pinned.dataset.keyPage = "";
    sec.append(head, pinned, ol, creation);
    for(const [id,title] of systemBases){const b=el("button","cn-col-open",title);b.type="button";b.dataset.col=id;sec.append(b);}
    host.append(sec);
  }
  sec.querySelector("[data-key-page]")!.setAttribute("aria-current", String(ctx.col === KEY_PAGE));
  syncList(
    sec.querySelector("ol")!,
    cols.map((c) => ({
      key: `k:${c.id}`,
      make: () => {
        const li = el("li", "cn-col-row");
        const b = el("button", "cn-col-open");
        b.type = "button";
        b.dataset.col = c.id;
        // Texte d'un bouton : Presse ne peint pas l'intérieur des contrôles, le DOM le garde.
        const t = el("span", "cn-col-name");
        b.append(t, el("span", "cn-col-count"));
        li.append(b);
        return li;
      },
      update: (li) => {
        const b = li.firstElementChild as HTMLElement;
        const [t, n] = [...b.children] as HTMLElement[];
        if (t!.textContent !== c.name) t!.textContent = c.name;
        n!.textContent = c.open ? `${nombreFr(c.open)} / ${nombreFr(c.count)}` : nombreFr(c.count);
        b.setAttribute("aria-current", String(c.id === ctx.col));
        b.setAttribute("aria-label", pages.collectionResume(c.name, c.count, c.open ? pages.resteAFaire(c.open) : ""));
      },
    })),
  );
}

function collectionPage(host: HTMLElement, cv: CollectionView | null, ctx: RenderCtx, sugIndex: Map<string, Suggestion>) {
  let sec = host.querySelector<HTMLElement>(":scope > .cn-colpage");
  if (!sec) {
    sec = el("section", "cn-day cn-colpage is-big");
    const head = el("div", "cn-dhead");
    const name = el("input", "cn-coltitle");
    name.type = "text";
    name.id = "in-colname";
    name.setAttribute("aria-label", commun.nomDeLaCollection);
    const del = el("button", "cn-link cn-coldel", pages.mettreALaCorbeille);
    del.type = "button";
    head.append(el("span", "cn-page-icon"), name, del);
    const cover = el("div", "cn-collection-cover");
    const progress = el("p", "cn-col-progress");
    const prose = el("form", "cn-prose-form");
    prose.dataset.collectionProse = "";
    const note = el("textarea");
    note.id = "in-col-prose";
    note.rows = 6;
    note.required = true;
    const label = el("label", "", pages.taNote);
    label.htmlFor = note.id;
    const save = el("button", "cn-btn", pages.enregistrerLaNote);
    save.type = "submit";
    prose.append(label, note, save);
    const ol = el("ol", "cn-log");
    const f = el("form", "cn-form");
    f.autocomplete = "off";
    const p = el("span", "cn-prompt", "›");
    p.setAttribute("aria-hidden", "true");
    const i = el("input");
    i.type = "text";
    i.id = "in-col";
    i.placeholder = pages.exempleSaisieCollection;
    f.append(p, i);
    const empty = el("p", "cn-empty");
    sec.append(head, cover, el("div", "cn-page-meta"), progress, ol, f, prose, empty);
    host.append(sec);
  }
  const [head, cover, meta, progress, ol, form, prose, empty] = [...sec.children] as HTMLElement[];
  const has = !!cv;
  head!.hidden = !has;
  meta!.hidden = !has;
  ol!.hidden = !has;
  form!.hidden = !has;
  empty!.hidden = has;
  empty!.textContent = pages.aideCollections;
  if (!cv) {
    cover!.hidden = progress!.hidden = prose!.hidden = true;
    delete sec.dataset.block;
    return syncList(ol!, []);
  }
  const icon = head!.querySelector<HTMLElement>(".cn-page-icon")!;
  icon.textContent = cv.collection.icon ?? "";
  icon.hidden = !icon.textContent;
  const template = templateOf(ctx.core, cv.collection.id);
  const motif = THEMES.find(theme => theme.month === (cv.collection.cover ?? template.motif))!;
  cover!.hidden = false;
  if (cover!.dataset.motif !== motif.id) {
    cover!.dataset.motif = motif.id;
    cover!.style.setProperty("--theme-1", motif.a);
    cover!.style.setProperty("--theme-2", motif.b);
    cover!.style.setProperty("--theme-3", motif.c);
    cover!.innerHTML = headerSvg(motif);
  }
  const tasks = cv.lines.filter(line => line.kind === "task" && line.state !== "cancelled");
  const done = tasks.filter(line => line.state === "done").length;
  progress!.hidden = !tasks.length;
  progress!.textContent = pages.progression(done, tasks.length);
  const longNote = template.id === "vidage";
  sec.classList.toggle("is-prose", longNote);
  form!.hidden = longNote;
  prose!.hidden = !longNote || cv.lines.some(line => line.kind === "note");
  if (prose!.dataset.col !== cv.collection.id) prose!.querySelector("textarea")!.value = "";
  prose!.dataset.col = cv.collection.id;
  sec.dataset.block = `collection:${cv.collection.id}`;
  const name = head!.querySelector("input")!;
  if (document.activeElement !== name) name.value = cv.collection.name;
  name.dataset.col = cv.collection.id;
  (head!.querySelector(".cn-coldel") as HTMLElement).dataset.coldel = cv.collection.id;
  (form as HTMLFormElement).dataset.col = cv.collection.id;
  form!.querySelector("input")!.setAttribute("aria-label", pages.nouvelleEntreeDans(cv.collection.name));
  ctx.placeKey = `collection:${cv.collection.id}`;
  const starters = collectionStarters(ctx.core, cv.collection.id, template);
  for (const starter of starters) sugIndex.set(starter.key, starter);
  syncList(ol!, [
    ...starters.map(s => ghostSpec(s, ctx.now, ctx.signs)),
    ...[...cv.departed, ...cv.lines].map(e => entrySpec(e, ctx)),
  ]);
}

/** Rend la double page. Renvoie l'index des suggestions visibles. */
export function render(root: HTMLElement, ctx: RenderCtx): Map<string, Suggestion> {
  const sugIndex = new Map<string, Suggestion>();
  rhythms = new Map(ctx.core.repeats().map(r => [r.id, rhythmLabel(r.every, r.start).toLocaleLowerCase("fr")]));
  const left = root.querySelector<HTMLElement>(".cn-left")!;
  const right = root.querySelector<HTMLElement>(".cn-right")!;
  ctx.signs = readSigns(ctx.core);
  root.dataset.view = ctx.view;
  // Une autre page (semaine, jour, mois, collections) : on repart de feuilles vides.
  const page =
    ctx.view === "week"
      ? `week:${weekStart(ctx.cur)}`
      : ctx.view === "day"
        ? `day:${ctx.cur}`
        : ctx.view === "month"
          ? `month:${monthOf(ctx.cur)}`
          : ctx.view === "year"
            ? `year:${ctx.cur.slice(0, 4)}`
            : "collections";
  if (ctx.view !== "day" || ctx.expandedSuggestions !== ctx.cur) ctx.expandedSuggestions = undefined;
  if (root.dataset.page !== page) {
    left.replaceChildren();
    right.replaceChildren();
    root.dataset.page = page;
  }
  if (ctx.view === "week") {
    const ws = weekStart(ctx.cur);
    const w = ctx.core.weekView(ws, ctx.now);
    w.days.slice(0, 4).forEach((v) => dayBlock(left, v, ctx, sugIndex));
    w.days.slice(4).forEach((v) => dayBlock(right, v, ctx, sugIndex));
    notesBlock(right, ws, [...w.departedNotes, ...w.notes], ctx);
  } else if (ctx.view === "day") {
    dayBlock(left, ctx.core.dayView(ctx.cur, ctx.now, ctx.expandedSuggestions === ctx.cur ? 0xffffffff : DAY_PREVIEW), ctx, sugIndex, true);
  } else if (ctx.view === "month") {
    const mv = ctx.core.monthView(monthOf(ctx.cur), ctx.now);
    monthCalendar(left, mv, ctx);
    monthPage(right, mv, ctx, sugIndex);
    const daily = ctx.core.dbQuery(TRACKERS_DB,{},mv.month,0,31).rows;
    const trackers = ctx.core.trackers(mv.month).map(tr=>{
      const days=daily.map(r=>r.values[tr.id]===true);
      return {...tr,days,count:days.filter(Boolean).length};
    });
    trackersBlock(right, mv.month, ctx.core, ctx.now, trackers);
    monthSummary(right, mv, ctx, trackers);
  } else if (ctx.view === "year") {
    const yv = ctx.core.yearView(Number(ctx.cur.slice(0, 4)), ctx.now);
    yearModeBar(left);
    yv.months.forEach((m, i) => {
      const moods=ctx.core.dbQuery(MOODS_DB,{},m.month,0,31).rows.map(r=>Number(r.values.mood??0));
      yearMonth(i<6?left:right,{...m,moods},ctx);
    });
  } else {
    const cols = ctx.core.collections();
    if (ctx.col !== KEY_PAGE && !systemBase(ctx.col??"") && !cols.some(c => c.id === ctx.col)) ctx.col = cols[0]?.id ?? KEY_PAGE;
    collectionIndex(left, ctx, cols);
    const db = ctx.col && ctx.journalBase!==ctx.col && ctx.core.dbSpec(ctx.col);
    let dbPage=right.querySelector<HTMLElement>(".cn-db-page");
    if(!db)dbPage?.remove();
    if(db && ctx.col) {
      right.querySelector(".cn-colpage")?.remove();right.querySelector(".cn-key-page")?.remove();
      if(!dbPage || dbPage.dataset.id!==ctx.col){
        dbPage?.remove();dbPage=el("section","cn-db-page");dbPage.dataset.id=ctx.col;
        const surface=el("div","db-host");surface.dataset.dbHost=ctx.col;
        dbPage.append(el("h2","cn-label"),surface);right.append(dbPage);
      }
      dbPage.querySelector("h2")!.textContent=cols.find(p=>p.id===ctx.col)?.name??systemBases.find(([id])=>id===ctx.col)![1];
    } else if (ctx.col === KEY_PAGE) {
      right.querySelector(".cn-colpage")?.remove();
      keyPage(right, ctx.signs);
    } else {
      right.querySelector(".cn-key-page")?.remove();
      collectionPage(right, ctx.col ? ctx.core.collectionView(ctx.col) : null, ctx, sugIndex);
    }
  }
  const titleStyle = choice(ctx.core, "titres");
  root.dataset.titres = titleStyle;
  for (const label of root.querySelectorAll<HTMLElement>(".cn-day[data-day] .cn-dname, .cn-dhead > .cn-label")) {
    decorateTitle(label, titleStyle, label.closest<HTMLElement>("[data-day]")?.dataset.day ?? page);
  }
  ctx.from.clear();
  ctx.fresh?.clear();
  return sugIndex;
}
