import { seasonOf } from "./stickers.ts";
import { revue, appareils, archives, portage, repetitions, stockage } from "./textes.ts";
import { rhythmLabel } from "./repeat.ts";
import { bindQuietDesk } from "./quiet-desk.ts";
import { bindBook } from "./book.ts";
import { bindPaperTurn } from "./paper-turn.ts";
import { pageTurns } from "./turn.ts";
import { syncDatabases } from "./database-ui.ts";
import { systemBase } from "./database-types.ts";
import { palette, rememberResult, type SearchResume } from "./palette.ts";
import { pageTree, pageDetails } from "./page-tree.ts";
import { pageHistory, readRoute, validDay } from "./page-route.ts";
import { el } from "./dom.ts";
import { agenda, aide, carnet, commun, copies, deplacement, edition, invitations, meteo, navigation, photos, pageNav, recherche, sauvegardes } from "./textes.ts";
/**
 * Carnet — application de bullet journal sur Presse.
 *
 * Le modèle est carnet-core (Rust, yrs) chargé en wasm ; chaque commande rend des mises à jour que
 * store.ts écrit au journal IndexedDB. Au premier lancement, le carnet v0 (localStorage) est importé
 * et l'original gardé tant que l'import n'est pas enregistré et relu.
 *
 * Le rendu est presse-rs (P3b) : le module Rust, chargé après le core. Il tourne en mode à la
 * demande : il ne peint que lorsque quelque chose bouge (frappe, migration, défilement), puis
 * s'endort. Sans WebGPU, la page reste son HTML et l'application fonctionne à l'identique, sans
 * effets. Le moteur TypeScript de Presse n'est plus chargé, sauf `?rendu=ts` (comparaison, parité).
 *
 * Effets portés par le moteur :
 *   - une ligne neuve s'imprime à l'encre (apparition du texte de Presse) ;
 *   - migration : les lettres de la tâche quittent leur jour et vont au jour
 *     cible (morphing entre éléments, data-gl-morph-from) ;
 *   - suggestion gardée : le crayon devient encre, les lettres restent en
 *     place et changent de matière ;
 *   - titre : il se réarrange lettre à lettre d'une semaine à l'autre.
 */
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
import { registerPwa } from "./pwa.ts";
import { setMotionLevel } from "../motion-scale.ts";
import { hourOf, LIGHT_OFF, lightChanged, paperLight, type PaperLight } from "./light.ts";
import { paperSounds } from "./paper-sounds.ts";
import { addGratitude, dailyQuestions, nextQuestionBoundary, promptsOn, setPromptsOn } from "./prompts.ts";
import { MOODS, spreadMoodColor } from "./mood.ts";
import { playDeparture, playTaskInk } from "./line-ink.ts";
import { askPhrase, isSealed, openBackup, reopenVault, rotateVault, sealBackup } from "./vault-ui.ts";
import type { RotationControl } from "./device-sync.ts";
import { createTemplatedCollection } from "./templates.ts";
import { playTrackerCheck, setTrackerStyle } from "./trackers.ts";
import { changeRibbon, ribbonPage, showRibbons } from "./ribbons.ts";
import { changeSign, clearSignForm, KEY_PAGE, type Sign } from "./bullet-key.ts";
import { collectionPlace, createCore, dayPlace, monthPlace, weekPlace, type Core, type Entry, type MarkType, type Place, type Suggestion } from "./core.ts";
import { moveChoices, openMoveMenu } from "./move.ts";
import { addDays, dayKey, isSample, parseDay, parseLine, seed, setSample, today, weekStart, type Day } from "./model.ts";
import { LOCAL_UPDATE, REMOTE_UPDATE, Store, type SaveState, type UpdateOrigin } from "./store.ts";
import { backupFromState, backupName, restore, unzip, zip } from "./backup.ts";
import { folderAvailable, folderPermission, forgetFolder, pickFolder, savedFolder, writeToFolder } from "./folder.ts";
import { ageLabel, lastExport, listVersions, markExported, prune, readVersion, safetyName, shouldNudge, VERSION_EVERY_MS, versionName, versionsAvailable, writeVersion, type VersionInfo } from "./versions.ts";
import { markdownBlock } from "./block-text.ts";
import { applyBlockFolds, installBlockActions } from "./block-actions.ts";
import { openEditor } from "./edit.ts";
import { Pages } from "./pages.ts";
import { Decor } from "./decor.ts";
import { getMedia, mediaAvailable, prepare, putMedia, restoreMedia, sweep } from "./media.ts";
import { describe, fetchDaily, isStale, locate, savedPlace, savePlace, searchPlaces, type Daily, type Place as WxPlace } from "./weather.ts";
import { addMonths, monthOf, reviewMonthFor, render, titleFor, type RenderCtx, type View } from "./view.ts";
import { flyBetween } from "./flight.ts";
import { initShell, sampleBannerHidden, showSampleBanner } from "./shell.ts";
import { seedDecor } from "./sample-decor.ts";
import { dailyOpening } from "./daily-opening.ts";
import { buildPaperControls, inks, papers, syncPaperControls } from "./paper.ts";
import { CHOICES, choice, monthTheme } from "./prefs.ts";
import { accents, borderMask, pageMonth, THEMES, themeFor, type Theme } from "./themes.ts";
import { ago, connectCloud, deviceId, type Cloud, type CloudMeta } from "./cloud.ts";
import { initEntryDrag, type DropTarget } from "./drag-entry.ts";
import { arrowGroup } from "./arrows.ts";

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const spread = $("#spread");
const pageMenu = $<HTMLDetailsElement>("#cn-page-menu");
pageMenu.addEventListener("keydown", ev => {
  if (ev.key === "Escape") {
    pageMenu.open = false;
    pageMenu.querySelector("summary")?.focus();
    ev.stopPropagation();
  }
});
document.addEventListener("pointerdown", ev => {
  if (pageMenu.open && !pageMenu.contains(ev.target as Node)) pageMenu.open = false;
});
const title = $("#cn-title");
const opening = dailyOpening();
let firstSpread = Promise.resolve();
const sounds = paperSounds();
const fLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

let core: Core;
let store: Store;
let pages: Pages;
let decor: Decor | null = null;
let ctx: RenderCtx;
const wideCalendar = matchMedia("(min-width: 601px)");
wideCalendar.addEventListener("change", () => {
  if (ctx?.view === "month" && choice(core, "mois.vue") === "auto") draw();
});
let sugIndex = new Map<string, Suggestion>();
/** Ce que la coquille demande au rendu, quel qu'il soit. */
type Renderer = { fold?(progress:number,anchor:number):void; engine: { readonly asleep: boolean } | null; wake(ms?: number): void; relayout?(): void; settings?: { paperLight: PaperLight } };
let engine: Renderer | null = null;
const turns = pageTurns(spread, () => engine?.wake());

const updateBook = bindBook(
  $("#cn-month-tabs"),
  spread,
  month => themeFor(month, monthTheme(core, month)),
  day => {
    if (ctx.view !== "month" || ctx.cur !== day) sounds.play("page");
    void openView("month", day);
    title.scrollIntoView({ block: "start" });
  },
);

function draw() {
  ctx.core = core;
  ctx.now = today();
  ctx.wideCalendar = wideCalendar.matches;
  refreshPaperLight();
  ctx.theme = ctx.view === "year" ? null : themeFor(themeMonth(), monthTheme(core, themeMonth()));
  applyAppearance();
  applyTheme(ctx.theme, papers[choice(core, "fond")].color);
  updateBook(ctx.view === "week" ? addDays(weekStart(ctx.cur), 3) : ctx.cur, ctx.view !== "collections");
  sugIndex = render(spread, ctx);
  applyBlockFolds(spread);
  if (editing && !editing.connected()) editing.close(false);
  showRibbons(core, ribbonPage(ctx.view, ctx.cur, ctx.col), page => {
    if (page.vue === "collections") ctx.col = page.collection;
    if (page.vue === "collections" && ctx.view === "collections") draw();
    else void openView(page.vue, "jour" in page ? page.jour : ctx.cur);
    title.scrollIntoView({ block: "start" });
  }, (page, remove) => {
    const notebook = core;
    const write = async () => {
      await store.load();
      if (core !== notebook) return;
      if (act(() => { changeRibbon(core, page, remove); return true; })) {
        pageMenu.open = false;
        $("#cn-page-menu summary").focus();
        await store.flush();
      }
    };
    void (navigator.locks ? navigator.locks.request("carnet:rubans", write) : write())
      .catch(e => toast(String(e)));
  });
  decor?.sync();
  title.textContent = titleFor(ctx.view, ctx.cur);
  for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === ctx.view));
  const unit = { week: [navigation.semainePrecedente, navigation.semaineSuivante], day: [navigation.jourPrecedent, navigation.jourSuivant], month: [navigation.moisPrecedent, navigation.moisSuivant], year: [navigation.anneePrecedente, navigation.anneeSuivante], collections: ["", ""] }[ctx.view];
  $("#prev").setAttribute("aria-label", unit[0]!);
  $("#next").setAttribute("aria-label", unit[1]!);
  // Les collections ne se feuillettent pas dans le temps.
  for (const id of ["#prev", "#next", "#today"]) $(id).hidden = ctx.view === "collections";
  $("#cn-sample").hidden = !isSample() || sampleBannerHidden();
  helpCard();
  entryDrag.bindRows();
  reviewPanel?.refresh();
  drawRepeats();
  drawPageNavigation();
  syncDatabases(spread,{core,anchor:ctx.cur,write:fn=>act(()=>{fn();return true;})===true,draw,
    journal:id=>{ctx.journalBase=id;if(id)draw();},visit:visitPage,notify:toast});
}

/** Le mois dont la page prend le thème : celui de la page (jeudi de la semaine), ou ce mois-ci. */
function themeMonth() {
  return ctx.view === "collections" || ctx.view === "year" ? ctx.now.slice(0, 7) : pageMonth(ctx.view, ctx.cur);
}
/** Le thème du mois sur la double page : accent lisible (clair et sombre), trois couleurs, bordure. */
let themeOn: string | null = "";
function applyTheme(t: Theme | null, paper: string) {
  const key = t ? `${t.id}:${paper}` : null;
  if (key === themeOn) return;
  themeOn = key;
  const st = spread.style;
  if (!t) {
    delete spread.dataset.monthTheme;
    for (const k of ["--th-l", "--th-d", "--theme-1", "--theme-2", "--theme-3", "--th-border"]) st.removeProperty(k);
    return;
  }
  const a = accents(t, paper);
  spread.dataset.monthTheme = t.id;
  st.setProperty("--th-l", a.light);
  st.setProperty("--th-d", a.dark);
  st.setProperty("--theme-1", t.a);
  st.setProperty("--theme-2", t.b);
  st.setProperty("--theme-3", t.c);
  st.setProperty("--th-border", borderMask(t));
  decor?.setSeason(t.season);
}

/** Réglages → Apparence : le thème du mois affiché (automatique, l'un des douze, aucun). */
function buildAppearance() {
  const host = $("#cn-appearance");
  const month = themeMonth();
  const chosen = monthTheme(core, month);
  const name = new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(parseDay(`${month}-01`));
  host.replaceChildren();
  buildPaperControls(host, choice(core, "fond"), choice(core, "encre"), (key, value) => {
    act(() => core.setPref(key, value));
    syncPaperControls(host, choice(core, "fond"), choice(core, "encre"));
  });
  const titleLabel = document.createElement("label");
  titleLabel.className = "cn-set-row";
  titleLabel.textContent = navigation.decorDesTitres;
  const titleStyle = document.createElement("select");
  titleStyle.id = "cn-title-style";
  for (const value of CHOICES.titres) titleStyle.add(new Option(navigation.stylesTitres[value], value));
  titleStyle.value = choice(core, "titres");
  titleStyle.addEventListener("change", () => act(() => core.setPref("titres", titleStyle.value)));
  titleLabel.append(titleStyle);
  host.append(titleLabel);
  for (const [key, name] of [["ecriture", navigation.titresManuscrits], ["couverture", navigation.couvertureALouverture]] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cn-set-row";
    button.textContent = name;
    button.dataset.appearanceToggle = key;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", String(choice(core, key) === "oui"));
    button.addEventListener("click", () => act(() => core.setPref(key, choice(core, key) === "oui" ? "non" : "oui")));
    host.append(button);
  }
  const label = document.createElement("p");
  label.className = "cn-set-note";
  label.id = "cn-theme-label";
  label.textContent = navigation.themeDuMois(name);
  const grid = document.createElement("div");
  grid.className = "cn-themes";
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-labelledby", label.id);
  const auto = themeFor(month, null)!;
  const opts: [string | null, string, Theme | null][] = [[null, navigation.themeAutomatique(auto.name), auto], ...THEMES.map((t): [string, string, Theme] => [t.id, t.name, t]), ["aucun", navigation.aucun, null]];
  for (const [v, text, t] of opts) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-theme";
    b.setAttribute("aria-pressed", String(chosen === v));
    if (t) b.style.cssText = `--s1:${t.a};--s2:${t.b};--s3:${t.c}`;
    else b.classList.add("is-none");
    const sw = document.createElement("span");
    sw.className = "cn-theme-sw";
    sw.setAttribute("aria-hidden", "true");
    b.append(sw, document.createTextNode(text));
    b.addEventListener("click", () => {
      act(() => core.setPref(`theme:${month}`, v));
      draw();
      buildAppearance();
      $("#cn-appearance").querySelector<HTMLElement>('.cn-theme[aria-pressed="true"]')?.focus();
    });
    grid.append(b);
  }
  host.append(label, grid);
  arrowGroup(grid, ".cn-theme");
}
/** L'apparence qui dépend des préférences du carnet (thème du mois, L2 ; fond, encre, L8). */
function applyAppearance() {
  const root = document.documentElement;
  const paper = choice(core, "fond");
  const ink = choice(core, "encre");
  const handwriting = choice(core, "ecriture");
  const cover = choice(core, "couverture");
  const host = $("#cn-appearance");
  for (const [key, value] of [["ecriture", handwriting], ["couverture", cover]]) {
    host.querySelector(`[data-appearance-toggle="${key}"]`)?.setAttribute("aria-pressed", String(value === "oui"));
  }
  const select = host.querySelector<HTMLSelectElement>("#cn-title-style");
  if (select) select.value = choice(core, "titres");
  if (root.dataset.fond === paper && root.dataset.encre === ink && root.dataset.ecriture === handwriting) return;
  root.dataset.ecriture = handwriting;
  // L’atlas Caveat excède le budget. Le titre manuscrit reste dessiné par le navigateur.
  title.toggleAttribute("data-gl-text", handwriting === "non");
  root.dataset.fond = paper;
  root.dataset.encre = ink;
  spread.dataset.papier = paper;
  root.style.setProperty("--paper-light", papers[paper].color);
  root.style.setProperty("--ink-light", inks[ink].light);
  root.style.setProperty("--ink-dark", inks[ink].dark);
  syncPaperControls(host, paper, ink);
  engine?.relayout?.();
}

/** Carnet vide, première ouverture : trois lignes au crayon pour démarrer (écartables). */
function helpCard() {
  const right = spread.querySelector<HTMLElement>(".cn-right")!;
  let card = right.querySelector<HTMLElement>(":scope > .cn-help");
  const want = !readOnly && !isSample() && choice(core, "nav.aide") === "oui" && ctx.view === "week" && !core.all().some((e) => !e.deletedAt);
  if (!want) return void card?.remove();
  if (card) return;
  card = document.createElement("aside");
  card.className = "cn-help";
  card.setAttribute("aria-label", aide.pourCommencer);
  for (const t of [aide.saisieRapide, aide.gestes, aide.outils]) {
    const p = document.createElement("p");
    p.textContent = t;
    card.append(p);
  }
  const x = document.createElement("button");
  x.type = "button";
  x.className = "cn-link";
  x.textContent = aide.compris;
  x.addEventListener("click", () => {
    act(() => core.setPref("nav.aide", "non"));
    spread.querySelector<HTMLInputElement>(`.cn-form[data-day="${today()}"] input`)?.focus();
  });
  card.append(x);
  right.prepend(card);
}

/** Le bouton « + » : la ligne d'aujourd'hui, dans la semaine ou la page du jour. */
function writeToday() {
  const t = today();
  const field = () => spread.querySelector<HTMLInputElement>(`.cn-form[data-day="${t}"] input`);
  const go = (i: HTMLInputElement | null) => {
    i?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    i?.focus({ preventScroll: true });
  };
  const here = ctx.view === "week" || ctx.view === "day" ? field() : null;
  if (here) return go(here);
  void openView("day", t).then(() => go(field()));
}

/** Une commande sur le carnet : exécutée, enregistrée, redessinée. Une erreur du core s'affiche. */
let readOnly: string | null = null;
function act<T>(fn: () => T): T | undefined {
  if (readOnly) {
    toast(readOnly);
    return undefined;
  }
  try {
    const r = fn();
    store.commit();
    draw();
    return r;
  } catch (e) {
    console.warn("[carnet]", e);
    toast(e instanceof Error ? e.message : String(e));
    return undefined;
  }
}

/** Lecture seule : le bandeau le dit, et chaque commande le rappelle au lieu d'écrire. */
function setReadOnly(msg: string) {
  readOnly = msg;
  editing?.close();
  const b = $("#cn-readonly");
  b.querySelector("span")!.textContent = msg;
  b.hidden = false;
}

/* ───── Enregistrement : le contrat de § 3.3 ───── */
const saveLabel = $("#cn-save-label");
const saveAnnouncement = $("#cn-save-announcement");
const saveActions = $("#cn-save-actions");
const saveRetry = $("#cn-save-retry");
let saveT = 0;
let retryingSave = false;

function announceSave(text: string) {
  if (saveAnnouncement.textContent !== text) saveAnnouncement.textContent = text;
}

function showSaveProgress() {
  saveLabel.textContent = edition.enregistrement;
  announceSave(edition.enregistrement);
}

function showSave(s: SaveState) {
  clearTimeout(saveT);
  if (s === "saving") {
    if (retryingSave) return;
    // Retirer la confirmation précédente dès le premier geste. Le message attend 300 ms.
    saveLabel.textContent = "";
    announceSave("");
    saveT = window.setTimeout(showSaveProgress, 300);
    return;
  }
  if (s === "error") {
    saveLabel.textContent = edition.echecEnregistrement;
    saveActions.hidden = false;
    announceSave(edition.echecEnregistrement);
    return;
  }
  const recovering = !saveActions.hidden;
  const announcedProgress = saveAnnouncement.textContent === edition.enregistrement;
  const returnFocus = s === "saved" && saveActions.contains(document.activeElement);
  saveLabel.textContent = s === "saved" ? portage.local : "";
  if (returnFocus) saveLabel.focus({ preventScroll: true });
  saveActions.hidden = true;
  announceSave(s === "saved" && !returnFocus && (recovering || announcedProgress) ? portage.local : "");
  if (s === "saved") scheduleCloud();
}

saveRetry.addEventListener("click", async () => {
  if (retryingSave) return;
  retryingSave = true;
  saveRetry.setAttribute("aria-disabled", "true");
  clearTimeout(saveT);
  showSaveProgress();
  try { await store.flushAll(); }
  catch { if (store.state === "error") showSave("error"); }
  finally {
    retryingSave = false;
    saveRetry.removeAttribute("aria-disabled");
  }
});
$("#cn-save-export").addEventListener("click", () => void exportNow());

let toastT = 0;
function toast(msg: string, action?: { label: string; run: () => void }) {
  const t = $("#cn-toast");
  t.replaceChildren(document.createTextNode(msg));
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-link cn-toast-act";
    b.textContent = action.label;
    b.addEventListener("click", () => {
      t.hidden = true;
      action.run();
    });
    t.append(" ", b);
  }
  t.hidden = false;
  clearTimeout(toastT);
  toastT = window.setTimeout(() => (t.hidden = true), action ? 6000 : 3200);
}

const focusById = (id: string) => document.getElementById(id)?.focus({ preventScroll: true });

async function saveKey(original: Sign | null, next: Sign | null, form: HTMLFormElement) {
  const notebook = core;
  const write = async () => {
    await store.load();
    if (core !== notebook || !form.isConnected) return;
    const saved = act(() => {
      changeSign(core, original, next);
      if (next || form.dataset.original === JSON.stringify(original)) clearSignForm(form);
      return true;
    });
    if (saved) {
      await store.flush();
      const focus = form.hidden ? spread.querySelector<HTMLButtonElement>(".cn-key-list button") : form.querySelector("input");
      focus?.focus({ preventScroll: true });
    }
  };
  try {
    if (navigator.locks) await navigator.locks.request("carnet:cle", write);
    else await write();
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err));
  }
}

/* ───── Saisie ───── */
spread.addEventListener("submit", (ev) => {
  const f = ev.target as HTMLFormElement;
  if (f.classList.contains("cn-key-form")) {
    ev.preventDefault();
    const fields = new FormData(f);
    const original = f.dataset.original ? JSON.parse(f.dataset.original) as Sign : null;
    const next = { glyph: String(fields.get("glyph")), name: String(fields.get("name")), color: fields.get("color") as Sign["color"] };
    void saveKey(original, next, f);
    return;
  }
  if (f.dataset.collectionProse !== undefined) {
    ev.preventDefault();
    const input = f.querySelector("textarea")!;
    const text = input.value.trim();
    const col = f.dataset.col!;
    if (!text || f.hidden) return;
    void writeCollection(() => {
      const collection = core.collectionView(col);
      if (!f.isConnected || f.dataset.col !== col || !collection) return;
      if (collection.lines.some(line => line.kind === "note")) {
        draw();
        toast(edition.laCollectionContientDejaUneNote);
        return;
      }
      const id = act(() => core.add(collectionPlace(col), { kind: "note", text }));
      if (id) {
        input.value = "";
        focusCollectionEntry(id);
      }
    });
    return;
  }
  if (!f.classList.contains("cn-form")) return;
  ev.preventDefault();
  const input = f.querySelector("input")!;
  if (f.dataset.newtracker !== undefined) {
    const name = input.value.trim();
    if (!name) return;
    if (act(() => core.createTracker(name)) === undefined) return;
    input.value = "";
    focusById("in-tracker");
    return;
  }
  if (f.dataset.newcol !== undefined) {
    const model = f.querySelector("select")!.value;
    if (f.dataset.parent && !core.collections().some(p => p.id === f.dataset.parent)) {
      delete f.dataset.parent;
      return toast(pageNav.absente);
    }
    const id = act(() => {
      ctx.col = createTemplatedCollection(core, model, input.value);
      if (f.dataset.parent) core.movePage(ctx.col, f.dataset.parent, null);
      delete f.dataset.parent;
      return ctx.col;
    });
    if (!id) return;
    f.reset();
    f.closest("details")!.open = false;
    const target = spread.querySelector<HTMLElement>(model === "vidage" ? "#in-col-prose" : "#in-col");
    target?.focus();
    return;
  }
  let raw = input.value;
  let place: Place;
  if ((f.dataset.intent !== undefined || f.dataset.reflection !== undefined) && f.dataset.month) {
    const text = raw.trim();
    if (!text) return;
    const place = monthPlace(f.dataset.month);
    const reflection = f.dataset.reflection !== undefined;
    const id = act(() => {
      const id = core.add(place, { kind: "note", text, idea: !reflection, reflection });
      ctx.fresh?.add(id);
      return id;
    });
    if (id !== undefined && reflection) {
      spread.querySelector<HTMLElement>(`li[data-id="${id}"] [data-act="edit"]`)?.focus({ preventScroll: true });
      input.value = "";
    }
    return;
  }
  if (f.dataset.month) {
    // Page du mois : « 12 o 14:00 dentiste » note un rendez-vous daté du 12.
    const m = raw.match(/^\s*(\d{1,2})(?:\s+|$)/);
    const n = m ? Number(m[1]) : 0;
    const last = new Date(Number(f.dataset.month.slice(0, 4)), Number(f.dataset.month.slice(5)), 0).getDate();
    if (m && n >= 1 && n <= last) raw = raw.slice(m[0].length);
    place = monthPlace(f.dataset.month, m && n >= 1 && n <= last ? `${f.dataset.month}-${String(n).padStart(2, "0")}` : null);
  } else if (f.dataset.col) place = collectionPlace(f.dataset.col);
  else place = f.dataset.day ? dayPlace(f.dataset.day) : weekPlace(f.dataset.week!);
  const block = raw.trim() === "---" ? { kind: "divider" as const, text: "" } :
    raw.startsWith("- ") ? null : markdownBlock(raw);
  const p = parseLine(block ? "" : raw.replace(/^\[\] /, ". "));
  if (block) p.text = block.text;
  if (!p.text && block?.kind !== "divider") return;
  const id = act(() => {
    const rich = /[*~`\[]/.test(p.text) ? core.readClipboard(p.text, false)[0] : undefined;
    const id = core.add(place, { kind: p.kind, text: rich?.spans?.length ? rich.text : p.text, time: p.time || null, priority: p.marks.includes("priority"), idea: p.marks.includes("idea") });
    if (block) core.setBlockType(id, block.kind);
    for (const s of rich?.spans ?? []) for (const [key, value] of Object.entries(s.marks))
      core.formatText(id, s.start, s.len, key as MarkType, value);
    const body = rich?.spans?.length ? rich.text : p.text;
    if (body.includes("[[")) {
      const pages = core.collections();
      for (const match of body.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
        const target = match[1]!;
        const page = pages.find(pg => pg.name.toLocaleLowerCase("fr") === target.toLocaleLowerCase("fr"));
        if (page || validDay(target)) core.formatText(id, match.index, match[0].length, page ? "page" : "date", page?.id ?? target);
      }
    }
    ctx.fresh?.add(id);
    return id;
  });
  if (id === undefined) return;
  input.value = "";
  focusById(input.id);
});

/* ───── Actions sur les lignes ───── */
function keepSuggestion(s: Suggestion) {
  if (s.kind === "gratitude") return void writeGratitude(s);
  if (s.kind === "starter") return void keepStarter(s);
  if (s.kind === "prompt") return writePrompt(s);
  const day = spread.querySelector<HTMLElement>(`.cn-ghost[data-sug="${CSS.escape(s.key)}"]`)?.closest<HTMLElement>(".cn-day")?.dataset.day ?? ctx.now;
  // Le crayon devient encre : le souvenir et la répétition créent une nouvelle ligne.
  if (s.kind === "repeat" || s.kind === "yearAgo") {
    const id = act(() => {
      const kept = core.keep(s.key, day);
      ctx.from.set(`e:${kept}`, `g:${s.key}`);
      return kept;
    });
    if (s.kind === "yearAgo") {
      if (id) spread.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] [data-act="edit"]`)?.focus();
      return;
    }
  } else {
    ctx.from.set(`e:${s.entryId}`, `g:${s.key}`);
    act(() => core.keep(s.key, day));
  }
  focusNextGhost();
}
/** Relit les écritures des autres onglets avant de conserver une amorce ou d’ouvrir une note. */
async function writeCollection(action: () => void) {
  const notebook = core;
  const write = async () => {
    await store.load();
    if (notebook !== core) return;
    action();
    await store.flush();
  };
  try {
    if (navigator.locks) await navigator.locks.request("carnet:modele", write);
    else await write();
  } catch (error) {
    toast(error instanceof Error ? error.message : String(error));
  }
}

function focusCollectionEntry(id: string) {
  spread.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] [data-act="edit"]`)?.focus();
}

function keepStarter(s: Suggestion) {
  void writeCollection(() => {
    if (!sugIndex.has(s.key)) return;
    if (core.isDismissed(s.key)) { draw(); return; }
    const id = act(() => {
      const id = core.add(s.from, { kind: s.entryKind, text: s.text });
      core.dismiss(s.key);
      ctx.from.set(`e:${id}`, `g:${s.key}`);
      return id;
    });
    if (id) focusCollectionEntry(id);
  });
}
/** La question du jour devient une note longue : la question, puis ta réponse en dessous, curseur prêt. */
function writePrompt(s: Suggestion) {
  const day = s.from.day ?? ctx.now;
  const id = act(() => {
    const id = core.add(dayPlace(day), { kind: "note", text: s.text });
    core.dismiss(s.key);
    ctx.fresh?.add(id);
    return id;
  });
  if (id) editAnswer(id);
}
function editAnswer(id: string) {
  requestAnimationFrame(() => {
    const t = spread.querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"] [data-act="edit"]`);
    if (!t) return;
    t.scrollIntoView({ block: "nearest" });
    startEdit(t, "\n");
  });
}

async function writeGratitude(s: Suggestion) {
  const day = s.from.day!;
  const notebook = core;
  const write = async () => {
    // Deux onglets peuvent accepter la même invitation avant de recevoir leur diffusion mutuelle.
    await store.load();
    if (notebook !== core || !sugIndex.has(s.key) || day !== today() || !promptsOn()) return;
    const note = act(() => addGratitude(core, day));
    if (!note) return;
    ctx.col = note.col;
    await openView("collections", day);
    editAnswer(note.id);
    await store.flush();
  };
  try {
    if (navigator.locks) await navigator.locks.request("carnet:gratitude", write);
    else await write();
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err));
  }
}
function dropSuggestion(s: Suggestion) {
  const block = s.kind === "yearAgo"
    ? spread.querySelector(`.cn-ghost[data-sug="${CSS.escape(s.key)}"]`)?.closest(".cn-day")
    : null;
  act(() => core.dismiss(s.key));
  if (block) {
    (block.querySelector<HTMLElement>(".cn-memory[open] .cn-ghost") ??
      block.querySelector<HTMLElement>(".cn-memory summary, :scope > .cn-form input"))?.focus({ preventScroll: true });
    return;
  }
  // Écarter passe cette occurrence ; la répétition elle-même s'arrête d'ici, sans passer par les Réglages.
  if (s.kind === "repeat") {
    const notebook = core;
    toast(repetitions.ecartee, { label: repetitions.nePlusRepeter, run: () => {
      if (notebook !== core) return;
      if (act(() => core.removeRepeat(s.entryId))) toast(repetitions.retiree);
    } });
  }
  if (s.kind === "starter" && !spread.querySelector(".cn-ghost")) focusById("in-col");
  else focusNextGhost();
}
function focusNextGhost() {
  spread.querySelector<HTMLElement>(".cn-ghost:not(.cn-memory:not([open]) .cn-ghost)")?.focus({ preventScroll: true });
}

let reviewPanel: { refresh(): void } | undefined;
let openingReview = false;
const reviewCursor = "carnet.revue";
async function openReview(month: string, task = "") {
  if (openingReview || reviewPanel) return;
  openingReview = true;
  try {
    const { showReview } = await import("./review.ts");
    let sealVisible = false;
    reviewPanel = showReview(month, task, {
      read: () => core.monthReview(month),
      decide: (id, action, date) => act(() => { core.reviewTask(month, id, action, date); return true; }) === true,
      undo: (id, token) => act(() => { core.undoReview(month, id, token); return true; }) === true,
      remember: (id) => lsSet(reviewCursor, `${month}:${id}`),
      finish: async () => {
        if (readOnly) return true;
        sounds.prepare();
        const notebook = core;
        const savedStore = store;
        const day = `${month}-01`;
        const tint = themeFor(month, monthTheme(core, month))?.season ?? seasonOf(day);
        const sealed = await pages.mutateSaved(`cal:${month}`, p => {
          if (notebook !== core || readOnly || core.monthReview(month).tasks.length) return false;
          sealVisible = p.sealMonth(month, tint);
          return true;
        });
        if (!sealed || notebook !== core || readOnly) return false;
        if (!act(() => { core.dismiss(`review:${month}`); return true; })) throw new Error(revue.sceauImpossible);
        await savedStore.flush();
        return notebook === core;
      },
      close: (finished) => {
        reviewPanel = undefined;
        lsSet(reviewCursor, "");
        if (finished) {
          if (!$("#cn-settings").hidden) $("#cn-settings-close").click();
          void openView("month", `${addMonths(month, 1)}-01`);
          if (sealVisible) {
            sounds.play("stamp");
            toast(revue.sceauPose, { label: revue.voirLeMoisRange, run: () => {
              void openView("month", `${month}-01`);
              title.scrollIntoView({ block: "start" });
            } });
          }
        }
      },
    });
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e));
  } finally {
    openingReview = false;
  }
}

$("#cn-review-open").addEventListener("click", () => {
  void openReview(ctx.view === "month" ? monthOf(ctx.cur) : reviewMonthFor(ctx.now));
});
spread.addEventListener("click", (ev) => {
  const t = ev.target as HTMLElement;
  if (t.closest("[data-key-page]")) {
    ctx.col = KEY_PAGE;
    draw();
    spread.querySelector<HTMLElement>(".cn-key-title")?.focus();
    return;
  }
  const remove = t.closest<HTMLButtonElement>("[data-remove-sign]");
  if (remove) {
    void saveKey(JSON.parse(remove.dataset.removeSign!), null, spread.querySelector(".cn-key-form")!);
    return;
  }
  const review = t.closest<HTMLElement>("[data-review], [data-dismiss-review]");
  if (review?.dataset.review) return void openReview(review.dataset.review);
  if (review?.dataset.dismissReview) return void act(() => core.dismiss(`review:${review.dataset.dismissReview}`));
  const col = t.closest<HTMLElement>("[data-col]");
  if (col && col.tagName === "BUTTON") {
    ctx.col = col.dataset.col!;
    draw();
    return;
  }
  const cell = t.closest<HTMLElement>("[data-tracker]");
  if (cell) {
    const { tracker, day } = cell.dataset;
    const checked = act(() => core.toggleTracker(tracker!, day!));
    if (checked === undefined) return;
    const replacement = spread.querySelector<HTMLElement>(`[data-tracker="${tracker}"][data-day="${day}"]`);
    replacement?.focus({ preventScroll: true });
    if (replacement && checked && ev.detail > 0) playTrackerCheck(core, replacement, ev);
    return;
  }
  const tdel = t.closest<HTMLElement>("[data-trackerdel]");
  if (tdel) {
    const id = tdel.dataset.trackerdel!;
    act(() => core.deleteTracker(id));
    toast(edition.suiviRetire, { label: commun.annuler, run: () => act(() => core.restoreTracker(id)) });
    return;
  }
  const del = t.closest<HTMLElement>("[data-coldel]");
  if (del) {
    const id = del.dataset.coldel!;
    const name = core.collectionView(id)?.collection.name ?? "";
    act(() => core.deleteCollection(id));
    toast(edition.collectionRetiree(name), { label: commun.annuler, run: () => act(() => core.restoreCollection(id)) });
    return;
  }
  const md = t.closest<HTMLElement>("[data-mood]");
  if (md?.classList.contains("cn-mood")) return void openMoodPicker(md, md.dataset.mood!);
  const ym = t.closest<HTMLElement>("[data-ymode]")?.dataset.ymode;
  if (ym === "auto" || ym === "humeur" || ym === "activite") {
    act(() => core.setPref("annee.vue", ym));
    return;
  }
  const calView = t.closest<HTMLElement>("[data-cal-view]")?.dataset.calView;
  if (calView === "liste" || calView === "grille") {
    act(() => core.setPref("mois.vue", calView));
    return;
  }
  const om = t.closest<HTMLElement>("[data-open-month]");
  if (om) {
    void openView("month", `${om.dataset.openMonth}-01`);
    return;
  }
  const toggle = t.closest<HTMLButtonElement>("[data-toggle-suggestions]");
  if (toggle && ctx.view === "day") {
    ctx.expandedSuggestions = ctx.expandedSuggestions === ctx.cur ? undefined : ctx.cur;
    draw();
    return;
  }
  const open = t.closest<HTMLElement>("[data-open]");
  if (open) {
    const day = open.dataset.open!;
    const fromCalendarKeyboard = day !== "week" && ev.detail === 0 && !!open.closest(".cn-cal-log, .cn-year-pixels");
    void openView(day === "week" ? "week" : "day", day === "week" ? ctx.cur : day).then(() => {
      if (fromCalendarKeyboard && ctx.view === "day" && ctx.cur === day) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    });
    return;
  }
  const g = t.closest<HTMLElement>("[data-gact]");
  if (g) {
    const s = sugIndex.get(g.closest<HTMLElement>(".cn-ghost")!.dataset.sug!);
    if (s) (g.dataset.gact === "keep" ? keepSuggestion : dropSuggestion)(s);
    return;
  }
  const a = t.closest<HTMLElement>("[data-act]");
  if (!a || a.dataset.act === "edit") return;
  const row = a.closest<HTMLElement>(".cn-row");
  const id = row?.dataset.id ?? "";
  if (a.dataset.act === "follow-move") return revealLiveEntry(id);
  const e = core.get(id);
  if (!e || row?.dataset.key?.startsWith("d:")) return;
  if (a.dataset.act === "cycle" && e.kind === "task") {
    const previousStrike = row?.querySelector<SVGSVGElement>(".cn-strike:not(.is-erasing)") ?? null;
    const next = act(() => core.cycleState(id));
    if (next && row && ev.detail > 0) playTaskInk(row, next, previousStrike);
    if (next === "done") {
      sounds.play("check");
      if (ev instanceof PointerEvent && ev.pointerType === "touch") navigator.vibrate?.(6);
    }
  } else if (a.dataset.act === "migrate") {
    // Déplacer vers… : un menu plutôt qu'un glisser-déposer (clavier, TalkBack, doigt).
    openMoveMenu(a, moveChoices(e.place, ctx.now, core.collections()), (to, pointer) => moveEntry(id, to, pointer));
  } else if (a.dataset.act === "delete") {
    act(() => core.delete(id));
    toast(edition.entreeMiseALaCorbeille, { label: commun.annuler, run: () => act(() => core.restore(id)) });
  }
});

spread.addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement;
  const ghost = t.classList.contains("cn-ghost") ? t : null;
  if (ghost) {
    const s = sugIndex.get(ghost.dataset.sug!);
    if (!s) return;
    if (ev.key === "Enter") (ev.preventDefault(), keepSuggestion(s));
    else if (ev.key === "Delete" || ev.key === "Backspace") (ev.preventDefault(), dropSuggestion(s));
    return;
  }
  if (t.dataset.act === "edit" && (ev.key === "Enter" || ev.key === " ")) {
    ev.preventDefault();
    startEdit(t);
  }
});

let editing: (ReturnType<typeof openEditor> & { id: string }) | null = null;
function startEdit(t: HTMLElement, append?: string) {
  const id = t.closest<HTMLElement>(".cn-row")?.dataset.id ?? "";
  const e = core.get(id);
  if (!e || e.deletedAt != null || editing?.id === id) return;
  if (readOnly) return void toast(readOnly);
  editing?.close();
  const editor = openEditor(t, core, id, {
    commit: () => store.commit(),
    notify: toast,
    stickers: () => decor?.toggleTray(true),
    done: empty => {
      editing = null;
      if (empty && !readOnly && core.get(id)?.deletedAt == null) {
        act(() => core.delete(id));
        toast(edition.entreeMiseALaCorbeille, { label: commun.annuler, run: () => act(() => core.restore(id)) });
      } else draw();
      if (document.activeElement === document.body) t.focus({ preventScroll: true });
    },
  }, append);
  editing = { id, ...editor };
}
installBlockActions(spread, {
  core: () => core, writable: () => !readOnly, change: fn => act(fn), move: moveLines, notify: toast,
  openPage: visitPage,
  openDay: day => void openView("day", day),
});
spread.addEventListener("click", (ev) => {
  if ((ev.target as HTMLElement).closest("a")) return;
  if ((ev.target as HTMLElement).closest(".db-host")) return;
  const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-act="edit"]');
  if (t) startEdit(t);
});

/* ───── Glisser une ligne vers une autre page (drag-entry.ts, comportements de ui-sdk) ───── */
const fWeekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const samePlace = (a: Place, b: Place) => a.scope === b.scope && (a.day ?? null) === (b.day ?? null);
function dropTargetAt(x: number, y: number, id: string): DropTarget | null {
  const under = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!under || !spread.contains(under)) return null;
  let t: DropTarget | null = null;
  const cal = under.closest<HTMLElement>(".cn-cal-row, .cn-cal-cell");
  const colItem = under.closest<HTMLElement>(".cn-cindex [data-col], button[data-col]");
  const block = under.closest<HTMLElement>("[data-block]");
  if (cal) {
    const day = cal.querySelector<HTMLElement>("[data-open]")?.dataset.open;
    if (day) t = { el: cal, place: dayPlace(day), label: deplacement.auJour(fWeekday.format(parseDay(day))) };
  } else if (colItem && colItem.closest(".cn-left")) {
    const c = colItem.dataset.col!;
    t = { el: colItem, place: collectionPlace(c), label: deplacement.dansCollection(core.collectionView(c)?.collection.name ?? deplacement.laCollection) };
  } else if (block) {
    const k = block.dataset.block!;
    if (k.startsWith("day:")) t = { el: block, place: dayPlace(k.slice(4)), label: deplacement.auJour(fWeekday.format(parseDay(k.slice(4)))) };
    else if (k.startsWith("week:")) t = { el: block, place: weekPlace(k.slice(5)), label: deplacement.dansLesNotesDeLaSemaine };
    else if (k.startsWith("month:")) t = { el: block, place: monthPlace(k.slice(6)), label: deplacement.surLaPageDuMois };
    else if (k.startsWith("collection:")) t = { el: block, place: collectionPlace(k.slice(11)), label: deplacement.dansCollection(core.collectionView(k.slice(11))?.collection.name ?? deplacement.laCollection) };
  }
  const from = core.get(id)?.place;
  return t && from && !samePlace(t.place, from) ? t : null;
}
const entryDrag = initEntryDrag(spread, {
  enabled: () => !readOnly && !editing && !document.body.classList.contains("is-drawing") && !document.body.classList.contains("is-placing"),
  targetAt: dropTargetAt,
  drop: (id, to) => moveEntry(id, to, true),
});

/** Migration : même entrée, nouvelle place ; ses lettres voyagent, la place quittée garde « > ». */
function moveLines(ids: string[], to: Place, pointer: boolean) {
  const moved = act(() => {
    const sources: { id: string; key: string }[] = [];
    for (const id of ids) {
      const entry = core.get(id);
      if (!entry || entry.deletedAt != null || samePlace(entry.place, to)) continue;
      core.migrate(id, to);
      ctx.from.set(`e:${id}`, `e:${id}`);
      // Recopiée à la main : l’encre est fraîche à la nouvelle place.
      ctx.fresh?.add(id);
      const place = entry.place.scope === "day" ? entry.place.day : entry.place.scope;
      sources.push({ id, key: `d:${id}:${place}` });
    }
    return sources;
  });
  if (!moved?.length) return false;
  for (const [i, source] of moved.entries()) {
    const trace = spread.querySelector<HTMLElement>(`[data-key="${CSS.escape(source.key)}"]:not([hidden])`);
    if (pointer && trace) playDeparture(trace);
    if (!pointer && i === 0) {
      const button = trace?.querySelector<HTMLElement>('[data-act="follow-move"]')
        ?? spread.querySelector<HTMLElement>(`[data-key="${CSS.escape(`e:${source.id}`)}"]:not([hidden]) [data-act="edit"]`);
      button?.focus({ preventScroll: true });
    }
  }
  return true;
}

function moveEntry(id: string, to: Place, pointer: boolean) {
  if (!moveLines([id], to, pointer)) return;
  const visible =
    to.scope === "day" && to.day
      ? ctx.view === "week"
        ? weekStart(to.day) === weekStart(ctx.cur)
        : ctx.view === "day" && to.day === ctx.cur
      : (ctx.view === "month" && to.scope === `month:${monthOf(ctx.cur)}`) || (ctx.view === "collections" && to.scope === `collection:${ctx.col}`);
  if (visible) return;
  const where = to.scope.startsWith("week:")
    ? deplacement.dansLesNotesDeLaSemaine
    : to.day ? deplacement.auJour(fLongYear.format(parseDay(to.day)))
    : to.scope.startsWith("month:") ? deplacement.surLaPageDuMoisDe(placeWords(to))
    : deplacement.dansCollection(placeWords(to));
  const book = core;
  toast(deplacement.ligneDeplacee(where), {
    label: deplacement.retrouver,
    run: () => { if (core === book) revealLiveEntry(id); },
  });
}

// Renommer une collection : le titre est un champ ; l'écriture part à la validation.
spread.addEventListener("change", (ev) => {
  if (ev.target instanceof HTMLSelectElement && ev.target.dataset.trackerStyle) {
    const select = ev.target;
    if (act(() => { setTrackerStyle(core, select.dataset.trackerStyle!, select.dataset.field!, select.value); return true; }) === undefined) draw();
    return;
  }
  const t = ev.target as HTMLInputElement;
  if (t.id !== "in-colname" || !t.dataset.col) return;
  const v = t.value.trim();
  if (!v) return void draw();
  act(() => core.renameCollection(t.dataset.col!, v));
});

/* ───── Navigation ───── */
function visitPage(id: string) {
  if (id !== KEY_PAGE && !systemBase(id) && !core.collections().some(p => p.id === id)) return toast(pageNav.absente);
  ctx.col = id;
  if (ctx.view === "collections") draw(); else void openView("collections", ctx.cur);
}
function createPage(parent: string | null) {
  if (readOnly) return toast(readOnly);
  if (ctx.view !== "collections") void openView("collections", ctx.cur);
  const form = spread.querySelector<HTMLFormElement>("[data-newcol]")!;
  if (parent) form.dataset.parent = parent; else delete form.dataset.parent;
  const details = form.closest("details")!;
  details.open = true;
  details.ontoggle = () => { if (!details.open) delete form.dataset.parent; };
  form.querySelector("input")!.focus();
}
const refreshTree = pageTree(() => core, fn => act(fn), visitPage, createPage);
const syncRoute = pageHistory(url => {
  const route = readRoute(url, today());
  if (!ctx) return;
  stopTurn();
  Object.assign(ctx, route);
  draw();
});
function drawPageNavigation() {
  if (syncRoute(ctx.view, ctx.cur, ctx.col)) {
    if (ctx.view === "day") rememberResult("day:" + ctx.cur);
    if (ctx.view === "collections" && ctx.col && ctx.col !== KEY_PAGE) rememberResult("page:" + ctx.col);
  }
  refreshTree(ctx.view === "collections" ? ctx.col : null);
  $("#cn-apply-period").hidden = !["day","week","month"].includes(ctx.view);
  $("#cn-next-week").hidden = ctx.view !== "week";
  const colHost = spread.querySelector<HTMLElement>(".cn-colpage");
  if (colHost && ctx.col) {
    const rows = core.collections(), page = rows.find(p => p.id === ctx.col);
    if (page) pageDetails(colHost.querySelector<HTMLElement>(".cn-page-meta")!, page, rows, core, fn => act(fn), createPage);
  }
  for (const host of spread.querySelectorAll<HTMLElement>(".cn-day[data-day], .cn-colpage, .cn-db-page")) {
    const id = host.dataset.day ?? ctx.col;
    if (!id) continue;
    const refs = core.backlinks(id);
    const section = host.querySelector<HTMLElement>(".cn-backlinks") ?? el("section", "cn-backlinks");
    const stamp = JSON.stringify(refs.map(e => [e.id,e.text,e.place]));
    if (section.dataset.stamp === stamp) continue;
    section.dataset.stamp = stamp; section.hidden = !refs.length;
    section.replaceChildren(el("h3", "", pageNav.mentions));
    for (const e of refs) {
      const link = el("button", "cn-link", e.text || placeWords(e.place));
      link.type = "button"; link.onclick = () => void reveal(e); section.append(link);
    }
    host.append(section);
  }
}
function applyPeriod(next: boolean) {
  const view = next ? "week" : ctx.view;
  if (view !== "day" && view !== "week" && view !== "month") return;
  const cur = next ? addDays(weekStart(ctx.cur), 7) : ctx.cur;
  const place = view === "day" ? dayPlace(cur) : view === "week" ? weekPlace(weekStart(cur)) : monthPlace(cur.slice(0,7));
  const lines = pageNav.periode[view].map((text, i) => ({ text, kind: i === 1 ? "task" as const : "note" as const }));
  const added = act(() => core.applyPeriodTemplate(place, lines));
  if (added === undefined) return;
  pageMenu.open = false;
  void openView(view, cur);
  toast(added ? pageNav.applique : pageNav.deja);
}
$("#cn-apply-period").onclick = () => applyPeriod(false);
$("#cn-next-week").onclick = () => applyPeriod(true);
async function openView(view: View, cur: Day) {
  stopTurn();
  if (view === ctx.view && cur === ctx.cur) return;
  const views = ["week", "month", "year"];
  if (view !== ctx.view && views.includes(view) && views.includes(ctx.view)) return turns.fade(() => showView(view, cur));
  showView(view, cur);
}

function showView(view: View, cur: Day) {
  opening.stop();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Le bloc du jour (semaine → jour) ou la page du jour (jour → semaine) : d'où l'on part.
  const fromBlock = spread.querySelector<HTMLElement>(`.cn-day[data-day="${view === "day" ? cur : ctx.cur}"]`);
  const first = fromBlock?.getBoundingClientRect() ?? null;
  // Les lignes du jour s'envolent avec leur bloc : chacune part de sa place actuelle.
  const flyDay = view === "day" ? cur : ctx.cur;
  if (fromBlock && !reduced) {
    for (const e of core.dayView(flyDay, ctx.now, 0).lines) ctx.from.set(`e:${e.id}`, `e:${e.id}`);
  }
  if (view === "day" && ctx.view === "month" && !reduced) {
    const selector = `.cn-cal-grid-day[data-open="${CSS.escape(cur)}"] [data-cal-entry]`;
    for (const text of spread.querySelectorAll<HTMLElement>(selector)) {
      ctx.from.set(`e:${text.dataset.calEntry}`, text.dataset.glMorphId!);
    }
  }
  const toYear = view === "year" && ctx.view !== "year";
  ctx.view = view;
  ctx.cur = cur;
  draw();
  // L'année s'ouvre sur le mois en cours (sur téléphone, il est loin en bas).
  if (toYear) spread.querySelector<HTMLElement>(".cn-ymonth.is-current")?.scrollIntoView({ block: "center" });
  const toBlock = spread.querySelector<HTMLElement>(`.cn-day[data-day="${flyDay}"]`);
  if (first && toBlock && !reduced) flyBetween(first, toBlock);
  showSeason();
  engine?.relayout?.();
  engine?.wake();
}

function showSeason() {
  if (!ctx.theme || !spread.querySelector(`.cn-day[data-day="${ctx.now}"]`)) return;
  const theme = themeFor(monthOf(ctx.now), monthTheme(core, monthOf(ctx.now)));
  if (theme) opening.season(ctx.now, theme);
}

function step(n: number, animate = false, swipe = false) {
  if (!swipe) {
    turns.finish();
    stopGesture();
  }
  if (!ctx || ctx.view === "collections") return;
  const view = ctx.view;
  const cur =
    ctx.view === "week"
      ? addDays(ctx.cur, 7 * n)
      : ctx.view === "month"
        ? `${addMonths(monthOf(ctx.cur), n)}-01`
        : ctx.view === "year"
          ? `${Number(ctx.cur.slice(0, 4)) + n}-${ctx.cur.slice(5, 7)}-01`
          : addDays(ctx.cur, n);
  sounds.play("page");
  opening.stop();
  resetGpuFold();
  if (animate) turns.turn(n, swipe, () => showView(view, cur));
  else showView(view, cur);
}
$("#prev").addEventListener("click", ev => step(-1, ev.detail > 0));
$("#next").addEventListener("click", ev => step(1, ev.detail > 0));
const reduceTurn = matchMedia("(prefers-reduced-motion: reduce)");
let gpuFolding = false;
function resetGpuFold() {
  if (gpuFolding) engine?.fold?.(0, 0.5);
  gpuFolding = false;
}
const stopGesture = bindPaperTurn(
  spread,
  () => Boolean(ctx && ctx.view !== "collections" && !turns.busy),
  (side, progress, y) => {
    turns.preview(side, progress);
    if (!reduceTurn.matches && engine?.fold) {
      gpuFolding = true;
      engine.fold(side * progress, y);
    }
  },
  () => { resetGpuFold(); turns.release(); },
  step,
);
function stopTurn() {
  stopGesture();
  turns.cancel();
}
bindQuietDesk(pageMenu, $("#cn-desk-enter"), $("#cn-desk-exit"), spread, active => {
  stopTurn();
  if (active) {
    decor?.toggleTray(false);
    decor?.toggleDraw(false);
  }
  engine?.relayout?.();
});
$("#today").addEventListener("click", () => void openView(ctx.view, today()));
for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-view]")) {
  b.addEventListener("click", () => void openView(b.dataset.view as View, ctx.cur));
}
document.addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement;
  if (t instanceof Element && t.closest(".cn-move-dialog[open]")) return;
  if (ev.key === "Escape") {
    for (const tip of spread.querySelectorAll<HTMLElement>(".cn-year-tip:not([hidden])")) tip.hidden = true;
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k" && !ev.altKey) {
    ev.preventDefault();
    if (core) openSearch($("#cn-search"));
    return;
  }
  if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.key === "[") step(-1);
  else if (ev.key === "]") step(1);
  else if (ev.key === "/") (ev.preventDefault(), openSearch($("#cn-search")));
});
async function freshCore(sample: boolean) {
  if (readOnly === sauvegardes.retablissementEnCours) throw Error(readOnly);
  const target = core;
  decor?.finishStickerRemovals();
  if(localStorage.getItem("carnet.sync.v1")) await (await import("./device-sync.ts")).disconnect(store);
  editing?.close();
  await store.flush().catch(() => undefined);
  const next = await createCore();
  try {
    if (target !== core || readOnly === sauvegardes.retablissementEnCours) throw Error(stockage.pageChangee);
    await store.clear(next);
  } catch (e) {
    next.free();
    throw e;
  }
  core = next;
  target.free();
  pages.reset(store);
  setSample(sample);
  if (sample) seed(core);
  core.migrateDatabases();
  core.clearHistory();
  store.commit();
  ctx.from.clear();
  draw();
  if (sample) decorateSample();
}
/** Le décor du carnet d'exemple : posé d'après la page dessinée, une fois (P7-L1). */
function decorateSample() {
  if (ctx.view !== "week") return;
  void seedDecor(spread, pages, today()).catch(e => console.warn("[carnet] décor d’exemple", e));
}
$("#cn-reset").addEventListener("click", () => {
  void freshCore(false).then(() => toast(carnet.carnetVide)).catch(e => toast(String(e)));
});
$("#cn-reseed").addEventListener("click", () => {
  showSampleBanner();
  void freshCore(true).catch(e => toast(String(e)));
});

/* ───── Photos : collées au jour de leur prise de vue ───── */
$("#cn-photo").addEventListener("click", () => {
  if (readOnly) return void toast(readOnly);
  if (!mediaAvailable()) return void toast(photos.stockageIndisponible);
  $<HTMLInputElement>("#cn-photo-file").click();
});
$<HTMLInputElement>("#cn-photo-file").addEventListener("change", async (ev) => {
  const input = ev.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = "";
  if (!files.length) return;
  toast(photos.preparation(files.length));
  const byDay = new Map<string, number>();
  let approx = 0;
  let unknown = 0;
  let failed = 0;
  for (const f of files) {
    try {
      const p = await prepare(f);
      const day = p.day ?? today();
      // Fichier écrit et confirmé d'abord ; la référence ensuite (§ 3.3).
      const sha = await putMedia(p.blob);
      await decor!.pastePhoto(`day:${day}`, sha, p);
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
      if (!p.day) unknown++;
      else if (p.approx) approx++;
    } catch (e) {
      console.warn("[carnet] photo", f.name, e);
      failed++;
    }
  }
  const days = [...byDay.keys()].sort();
  const where = days.map((d) => photos.repartition(byDay.get(d)!, fLong.format(parseDay(d)))).join(", ");
  const n = files.length - failed;
  const msg = [photos.photosCollees(n, where ? ` : ${where}` : "")];
  if (approx) msg.push(photos.dateApproximative(approx));
  if (unknown) msg.push(photos.datesInconnues(unknown));
  if (failed) msg.push(photos.fichiersIllisibles(failed));
  const first = days[0];
  toast(msg.join(" · "), first ? { label: photos.voir, run: () => void openView("day", first) } : undefined);
});

/* ───── Météo : activée à la demande, notée chaque jour ───── */
const forecasts = new Map<string, Daily>();
function weatherOf(day: Day) {
  if (!savedPlace()) return null;
  const f = forecasts.get(day);
  if (day > ctx.now) return f ? { ...f, forecast: true } : null;
  const w = core.weather(day, day)[0];
  return w ? { ...w, forecast: false } : f ? { ...f, forecast: false } : null;
}
async function refreshWeather(force = false) {
  const p = savedPlace();
  if (!p || readOnly || (!force && !isStale(p))) return;
  try {
    const days = await fetchDaily(p);
    const current = savedPlace();
    if (readOnly || !current || current.lat !== p.lat || current.lon !== p.lon) return;
    let wrote = false;
    for (const d of days) {
      if (d.day <= ctx.now) wrote = core.setWeather(d.day, d.code, d.max, d.min, ctx.now) || wrote;
      else forecasts.set(d.day, d);
    }
    if (wrote) store.commit();
    savePlace({ ...current, at: Date.now() });
    draw();
  } catch (e) {
    console.warn("[carnet] météo", e);
  }
}
function openWeatherPanel(anchor: HTMLElement) {
  document.querySelector(".cn-wxpanel")?.remove();
  const panel = document.createElement("div");
  panel.className = "cn-move cn-wxpanel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", commun.meteo);
  panel.dataset.glIgnore = "";
  const cur = savedPlace();
  const intro = document.createElement("p");
  intro.className = "cn-wx-intro";
  intro.textContent = cur ? meteo.lieuChoisi(cur.name) : meteo.explicationLieu;
  const use = (pl: WxPlace) => {
    savePlace(pl);
    close();
    toast(meteo.meteoDuLieu(pl.name));
    void refreshWeather(true);
  };
  const here = document.createElement("button");
  here.type = "button";
  here.className = "cn-move-item";
  here.textContent = meteo.utiliserMaPosition;
  here.addEventListener("click", () => void locate().then(use, (e: Error) => toast(meteo.meteoDuLieu(e.message))));
  const form = document.createElement("form");
  form.className = "cn-wx-form";
  const q = document.createElement("input");
  q.type = "search";
  q.placeholder = meteo.exempleVille;
  q.setAttribute("aria-label", meteo.ville);
  const list = document.createElement("div");
  list.className = "cn-wx-results";
  list.setAttribute("aria-live", "polite");
  form.append(q);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!q.value.trim()) return;
    list.textContent = meteo.recherche;
    try {
      const found = await searchPlaces(q.value);
      list.replaceChildren();
      if (!found.length) list.textContent = meteo.aucuneVilleTrouvee;
      for (const pl of found) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cn-move-item";
        b.textContent = pl.name;
        b.addEventListener("click", () => use(pl));
        list.append(b);
      }
    } catch (e) {
      list.textContent = meteo.rechercheImpossible(e instanceof Error ? e.message : String(e));
    }
  });
  panel.append(intro, here, form, list);
  if (cur) {
    const off = document.createElement("button");
    off.type = "button";
    off.className = "cn-move-item";
    off.textContent = meteo.desactiverLaMeteo;
    off.addEventListener("click", () => {
      savePlace(null);
      forecasts.clear();
      close();
      draw();
      toast(meteo.meteoDesactivee);
    });
    panel.append(off);
  }
  document.body.append(panel);
  const r = anchor.getBoundingClientRect();
  panel.style.left = `${Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.left)) + scrollX}px`;
  panel.style.top = `${Math.max(8, r.top - panel.offsetHeight - 6) + scrollY}px`;
  here.focus();
  const onDown = (ev: PointerEvent) => !panel.contains(ev.target as Node) && ev.target !== anchor && close();
  const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && (close(), anchor.focus());
  function close() {
    panel.remove();
    removeEventListener("pointerdown", onDown, true);
    removeEventListener("keydown", onKey, true);
  }
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onKey, true);
}
$("#cn-meteo").addEventListener("click", (ev) => openWeatherPanel(ev.currentTarget as HTMLElement));

/* ───── Agenda .ics : import ponctuel ───── */
$("#cn-ics").addEventListener("click", () => $<HTMLInputElement>("#cn-ics-file").click());
$<HTMLInputElement>("#cn-ics-file").addEventListener("change", async (ev) => {
  const input = ev.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  const target = core;
  try {
    const { readCalendar } = await import("./ics.ts");
    const plan = await readCalendar(await f.text(), today());
    if (target !== core) return;
    const r = act(() => core.importCalendar(plan));
    if (!r) return;
    const parts = [];
    if (r.added) parts.push(agenda.rendezVousImportes(r.added));
    if (r.series) parts.push(agenda.series(r.series));
    if (r.cancelled) parts.push(agenda.annulations(r.cancelled));
    if (r.already) parts.push(agenda.dejaPresents(r.already));
    if (r.skipped) parts.push(agenda.ignores(r.skipped));
    const resume = parts.join(", ");
    if (r.added || r.series) toast(agenda.resultatImport(resume));
    else toast(resume ? resume + "." : agenda.agendaVide);
  } catch (e) { toast(String(e)); }
});

/* ───── Répétitions (Réglages) ───── */
function drawRepeats() {
  const list = $("#cn-repeat-list");
  const rules = core.repeats();
  const signature = JSON.stringify(rules);
  if (list.dataset.signature === signature) return;
  list.dataset.signature = signature;
  const row = (text: string, cls = "") => {
    const span = document.createElement("span");
    span.className = cls;
    span.textContent = text;
    return span;
  };
  list.replaceChildren(...rules.map(rule => {
    const li = document.createElement("li");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "cn-link";
    remove.dataset.repeat = rule.id;
    remove.textContent = repetitions.retirerCourt;
    remove.setAttribute("aria-label", repetitions.retirer(rule.text));
    li.append(row(rule.text, "cn-repeat-text"), row(rhythmLabel(rule.every, rule.start), "cn-repeat-rhythm"), remove);
    return li;
  }));
  if (!rules.length) {
    const empty = document.createElement("li");
    empty.className = "cn-set-note";
    empty.textContent = repetitions.aucune;
    list.append(empty);
  }
}
$("#cn-repeat-list").addEventListener("click", ev => {
  const id = (ev.target as HTMLElement).closest<HTMLElement>("[data-repeat]")?.dataset.repeat;
  if (!id) return;
  if (act(() => core.removeRepeat(id))) toast(repetitions.retiree);
  $("#cn-repeats summary").focus();
});

/* ───── Question du jour ───── */
function questionsOf(day: Day): Suggestion[] {
  if (readOnly || day !== ctx.now || !promptsOn()) return [];
  return dailyQuestions(core, day, new Date().getHours());
}
function watchQuestionClock() {
  let timer = 0;
  let next = nextQuestionBoundary(new Date()).getTime();
  const update = () => {
    const boundary = nextQuestionBoundary(new Date()).getTime();
    if (boundary !== next) draw();
    next = boundary;
    clearTimeout(timer);
    timer = window.setTimeout(update, Math.max(1, next - Date.now()));
  };
  update();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  window.addEventListener("pageshow", update);
}
{
  const b = $<HTMLButtonElement>("#cn-prompts");
  const sync = () => b.setAttribute("aria-pressed", String(promptsOn()));
  sync();
  window.addEventListener("storage", (ev) => {
    if (ev.key !== "carnet.questions" && ev.key !== null) return;
    sync();
    if (ctx) draw();
  });
  b.addEventListener("click", () => {
    setPromptsOn(!promptsOn());
    sync();
    draw();
    toast(promptsOn() ? invitations.questionsDuJourActivees : invitations.questionsDuJourDesactivees);
  });
}

/* ───── Humeur du jour ───── */
function openMoodPicker(anchor: HTMLElement, day: Day) {
  document.querySelector(".cn-moodpanel")?.remove();
  const panel = document.createElement("div");
  panel.className = "cn-move cn-moodpanel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", invitations.humeurDuJour(fLong.format(parseDay(day))));
  panel.dataset.glIgnore = "";
  const cur = core.mood(day);
  const items: HTMLButtonElement[] = [];
  const set = (level: number, ev: MouseEvent) => {
    close();
    const changed = act(() => core.setMood(day, level));
    if (changed === undefined) return;
    anchor.focus({ preventScroll: true });
    if (changed) spreadMoodColor(anchor, level > 0 && ev.detail > 0);
  };
  for (const m of MOODS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-move-item cn-mood-choice";
    b.dataset.level = String(m.level);
    b.setAttribute("aria-pressed", String(cur === m.level));
    b.textContent = m.name;
    b.addEventListener("click", ev => set(m.level, ev));
    items.push(b);
  }
  panel.append(...items);
  if (cur) {
    const off = document.createElement("button");
    off.type = "button";
    off.className = "cn-move-item";
    off.textContent = invitations.effacer;
    off.addEventListener("click", ev => set(0, ev));
    items.push(off);
    panel.append(off);
  }
  document.body.append(panel);
  const r = anchor.getBoundingClientRect();
  panel.style.left = `${Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.left)) + scrollX}px`;
  panel.style.top = `${r.bottom + 4 + scrollY}px`;
  (items.find((b) => b.getAttribute("aria-pressed") === "true") ?? items[3]!).focus();
  const onDown = (ev: PointerEvent) => !panel.contains(ev.target as Node) && ev.target !== anchor && close();
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") return void (close(), anchor.focus());
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") (ev.preventDefault(), items[(i + 1) % items.length]!.focus());
    if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") (ev.preventDefault(), items[(i - 1 + items.length) % items.length]!.focus());
  };
  function close() {
    panel.remove();
    removeEventListener("pointerdown", onDown, true);
    removeEventListener("keydown", onKey, true);
  }
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onKey, true);
}

/* ───── Recherche ───── */
const fSearchDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const fSearchMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
/** Où est une entrée, en mots : « dim. 8 nov. 2026 », « semaine du 2 nov. », « décembre 2026, le 24 », « Films à voir ». */
function placeWords(pl: Place, names?: Map<string,string>): string {
  const sc = pl.scope;
  if (sc === "day" && pl.day) return fSearchDay.format(parseDay(pl.day));
  if (sc.startsWith("week:")) return recherche.semaineDu(fLong.format(parseDay(sc.slice(5))));
  if (sc.startsWith("month:")) return `${fSearchMonth.format(parseDay(`${sc.slice(6)}-01`))}${pl.day ? recherche.jourDuMois(Number(pl.day.slice(8))) : ""}`;
  if (sc.startsWith("collection:")) return (names ? names.get(sc.slice(11)) : core.collections().find(c => c.id === sc.slice(11))?.name) ?? recherche.uneCollection;
  return "";
}
function revealLiveEntry(id: string) {
  const entry = core.get(id);
  if (!entry || entry.deletedAt != null) return toast(deplacement.entreeAbsente);
  if (entry.place.scope.startsWith("collection:") && !core.collections().some(c => c.id === entry.place.scope.slice(11))) {
    return toast(pageNav.absente);
  }
  void reveal(entry);
}

/** Ouvre la page d'une entrée, puis la montre (défilement, focus, reflet bref). */
async function reveal(e: Entry) {
  const sc = e.place.scope;
  if (sc === "day" && e.place.day) await openView("day", e.place.day);
  else if (sc.startsWith("week:")) await openView("week", sc.slice(5));
  else if (sc.startsWith("month:")) await openView("month", `${sc.slice(6)}-01`);
  else if (sc.startsWith("collection:")) {
    ctx.col = sc.slice(11);
    ctx.journalBase = ctx.col;
    if (ctx.view === "collections") draw();
    else await openView("collections", ctx.cur);
  }
  requestAnimationFrame(() => {
    const li = spread.querySelector<HTMLElement>(`li[data-key="${CSS.escape(`e:${e.id}`)}"]`);
    if (!li) return;
    // Ouvrir les ancêtres repliés pour rendre visible le résultat sélectionné.
    if (li.hidden && !readOnly) {
      const folded: string[] = [];
      let parent = li.dataset.parent;
      while (parent) {
        const row = spread.querySelector<HTMLElement>(`.cn-row[data-id="${CSS.escape(parent)}"]`);
        if (row?.hasAttribute("data-folded")) folded.push(parent);
        parent = row?.dataset.parent;
      }
      if (folded.length) act(() => folded.forEach(id => core.setBlockOption(id, "folded", null)));
    }
    const details = li.closest("details");
    if (details) details.open = true;
    li.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    li.classList.remove("is-found");
    void li.offsetWidth;
    li.classList.add("is-found");
    li.querySelector<HTMLElement>('[data-act="edit"]')?.focus({ preventScroll: true });
  });
}
let searchResume: { core: Core; state: SearchResume } | undefined;
function openSearch(anchor: HTMLElement) {
  const existing = document.querySelector<HTMLInputElement>(".cn-search-input");
  if (existing) return existing.focus();
  const book = core;
  const resume = searchResume?.core === book ? searchResume.state : undefined;
  searchResume = undefined;
  palette(book, anchor, {
    page: visitPage, day: d => void openView("day", d), entry: e => void reveal(e),
    create: () => createPage(null), backup: () => void exportNow(),
    rememberSearch: state => { searchResume = { core: book, state }; },
    where: (e, names) => placeWords(e.place, names),
  }, resume);
}
$("#cn-search").addEventListener("click", (ev) => openSearch(ev.currentTarget as HTMLElement));

/* ───── Sauvegardes (D10 : locales seulement) ───── */
function referencedMedia(entries: Entry[], refs: Set<string>) {
  for (const { options } of entries) {
    if (options?.image) refs.add(options.image);
    if (options?.cover?.startsWith("photo:")) refs.add(options.cover.slice(6));
  }
  return refs;
}
/** Le carnet complet au format `.carnet` ; avec les photos pour un export, sans pour une version (elles restent dans l'OPFS). */
async function makeBackup(withMedia: boolean, { requireMedia = false, manual = false } = {}) {
  const target = core;
  decor?.finishStickerRemovals();
  await store.flush().catch(() => undefined);
  let recoverPending = false;
  try { await store.flushPages(); }
  catch (e) {
    if (!manual) throw e;
    recoverPending = true;
  }
  if (target !== core) throw Error(stockage.pageChangee);
  const state = target.encodeState();
  const entries = target.all(), saved = await pages.snapshot(withMedia, recoverPending);
  if (target !== core) throw Error(stockage.pageChangee);
  const media = new Map<string, Uint8Array>();
  let missingMedia = 0;
  if (withMedia) {
    for (const sha of referencedMedia(entries, saved.media)) {
      const b = await getMedia(sha);
      if (b) media.set(sha, b);
      else missingMedia++;
    }
  }
  if (requireMedia && missingMedia) throw Error(sauvegardes.photosAbsentes(missingMedia));
  const archive = await backupFromState(state, entries.length, saved.pages, media, { missingMedia });
  await store.checkCurrentBook();
  if (target !== core) throw Error(stockage.pageChangee);
  return archive;
}
/** Empreinte du contenu (pas de la date) : une version ne se réécrit que si le carnet a changé. */
const contentHash = (m: { files: Record<string, { sha256: string }> }) =>
  Object.entries(m.files)
    .filter(([n]) => !n.startsWith("media/"))
    .map(([n, f]) => `${n}:${f.sha256}`)
    .sort()
    .join("|");
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* rien */
  }
};

/** Exporter : la feuille de partage sur téléphone (Drive, Fichiers, courriel…), un téléchargement ailleurs. */
type Downloads = { save(r: { filename: string; data: Blob | Uint8Array }): Promise<{ status: string }> };
let downloadsP: Promise<Downloads | null> | null = null;
/** Dans un artefact claude.ai, un fichier s'offre par la capacité « downloads » (le cadre ne télécharge pas lui-même). */
function artifactDownloads() {
  const host = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
  downloadsP ??= host?.use ? (host.use("downloads") as Promise<Downloads | null>).catch(() => null) : Promise.resolve(null);
  return downloadsP;
}
async function exportNow(bytes?: Uint8Array, name = backupName(), missingMedia = 0) {
  let data = bytes;
  if (!data) {
    try {
      const archive = await makeBackup(true, { manual: true });
      data = archive.bytes;
      missingMedia = archive.manifest.missingMedia ?? 0;
    }
    catch (e) {
      toast(sauvegardes.enregistrementImpossible(` · ${e instanceof Error ? e.message : String(e)}`));
      return;
    }
  }
  const confirmExport = (message: string) => {
    if (missingMedia) toast(`${message}. ${sauvegardes.photosAbsentesDansCopie(missingMedia)}`);
    else {
      if (name.endsWith(".carnet")) markExported();
      toast(message);
    }
  };
  const dl = await artifactDownloads();
  if (dl) {
    // Extensions permises : .zip. Une sauvegarde ordinaire EST un zip ; une sauvegarde chiffrée est
    // mise dans un zip (l'import l'en ressort).
    const sealed = name.endsWith(".chiffree.carnet");
    const payload = sealed ? zip([{ name, data }]) : data;
    try {
      await dl.save({ filename: name.replace(/\.carnet$/, ".zip"), data: new Blob([payload as Uint8Array<ArrayBuffer>], { type: "application/zip" }) });
      confirmExport(sauvegardes.sauvegardeEnregistree);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== "declined") toast(sauvegardes.enregistrementImpossible(code ? ` (${code})` : ""));
    }
    return;
  }
  const file = new File([data as Uint8Array<ArrayBuffer>], name, { type: "application/zip" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (matchMedia("(pointer: coarse)").matches && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: sauvegardes.sauvegardeCarnet });
      confirmExport(sauvegardes.sauvegardePartagee);
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") toast(sauvegardes.partageImpossible(e instanceof Error ? e.message : String(e)));
    }
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  confirmExport(sauvegardes.sauvegardeTelechargee);
}
const incomingShare = new URL(location.href).searchParams.get("partage");
function requireImportBook(target: Core) {
  if (target !== core || readOnly) throw Error(readOnly ?? stockage.pageChangee);
  store.requireWritable();
}

/** Sous le verrou de l'import, relit les marqueurs écrits par un autre onglet. */
async function loadImportBook() {
  const target = core;
  requireImportBook(target);
  await store.load();
  requireImportBook(target);
  return target;
}

async function saveImportedNotes(target: Core, update: Uint8Array) {
  requireImportBook(target);
  // Le lot peut s'appuyer sur des notes encore en file lors de la préparation.
  await store.flush();
  requireImportBook(target);
  await store.mergeArchive({ update, pages: new Map() }, target.schema(), LOCAL_UPDATE, target, { writable: true });
}

async function takeMobileShare(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id) || readOnly) return;
  await navigator.locks.request("carnet:share:" + id, async () => {
    const cache = await caches.open("partages-carnet-v1");
    const path = new URL("./partages/" + id, location.href);
    const response = await cache.match(path);
    if (!response) return;
    const target = await loadImportBook();
    const marker = "mobile-share:" + id;
    if (!target.isDismissed(marker)) {
      const data = await response.formData();
      const text = ["title", "text", "url"].map((k) => data.get(k)).filter((v): v is string => typeof v === "string" && !!v.trim());
      const images: string[] = [];
      for (const f of data.getAll("photos")) if (f instanceof File) images.push(await putMedia((await prepare(f)).blob));
      const stage = await createCore();
      try {
        requireImportBook(target);
        stage.apply([target.encodeState()]);
        const before = stage.stateVector();
        const place = dayPlace(today());
        if (text.length) stage.add(place, { kind: "note", text: [...new Set(text)].join("\n") });
        for (const sha of images) {
          const line = stage.add(place, { kind: "note", text: portage.photo });
          stage.setBlockType(line, "image");
          stage.setBlockOption(line, "image", sha);
        }
        stage.dismiss(marker);
        await saveImportedNotes(target, stage.diff(before));
      } finally {
        stage.free();
      }
    }
    await cache.delete(path);
  });
}
function mobileTools() {
  const report = $("#cn-import-report");
  for (const [trigger, picker] of [
    ["#cn-import-doc", "#cn-doc-files"],
    ["#cn-import-dir", "#cn-dir-files"],
  ] as const) {
    const field = $<HTMLInputElement>(picker);
    $(trigger).onclick = () => field.click();
    field.onchange = async () => {
      const files = Array.from(field.files || []);
      field.value = "";
      try {
        await navigator.locks.request("carnet:import", async () => {
          const { planImport } = await import("./portability.ts");
          const target = await loadImportBook();
          const { update, report: lines } = await planImport(target, files);
          await saveImportedNotes(target, update);
          report.textContent = lines.join("\n");
        });
      } catch (e) {
        report.textContent = String(e);
      }
    };
  }
  $("#cn-export-md").onclick = async () => {
    try {
      const { markdownArchive } = await import("./portability.ts");
      await exportNow(markdownArchive(core, monthOf(ctx.cur)), "carnet-pages-" + today() + ".zip");
    } catch (e) {
      toast(String(e));
    }
  };
  const month = $<HTMLInputElement>("#cn-print-period");
  month.value = monthOf(ctx.cur);
  $("#cn-print-month").onclick = async () => {
    const target = core, period = month.value;
    try {
      await store.flushPages();
      const saved = new Set(await store.pageKeys());
      const { printMonth } = await import("./mobile-tools.ts");
      const { sharedArt } = await import("./shared-art.ts");
      if (target !== core) throw Error(stockage.pageChangee);
      await printMonth(target, period, async key => {
        if (target !== core) throw Error(stockage.pageChangee);
        return saved.has(key) ? sharedArt(await pages.readItems(key)) : "";
      });
    } catch (e) {
      toast(String(e));
    }
  };
}
$("#cn-backup").addEventListener("click", () => void exportNow());

/** Une fois par jour où le carnet change : version sur l'appareil, et copie dans le dossier choisi (ordinateur). */
let folderWaiting = false;
let folderMissingMedia = 0;
async function autoVersion() {
  if (readOnly || !versionsAvailable()) return;
  await navigator.locks.request("carnet:versions", { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    try {
      const now = new Date();
      const { bytes, manifest } = await makeBackup(false);
      const h = contentHash(manifest);
      // Une nouvelle version si le carnet a changé et que la dernière a au moins deux heures (jamais de réécriture).
      const last = Math.max(0, ...(await listVersions()).filter((v) => !v.safety).map((v) => v.modified));
      if (lsGet("carnet.version") !== h && now.getTime() - last >= VERSION_EVERY_MS) {
        await writeVersion(versionName(now), bytes);
        lsSet("carnet.version", h);
        await prune(versionName(now).slice(0, 10));
      }
      const dir = await savedFolder();
      if (dir) {
        const perm = await folderPermission(dir);
        folderWaiting = perm !== "granted";
        if (perm === "granted" && lsGet("carnet.dossier") !== h) {
          const full = await makeBackup(true);
          folderMissingMedia = full.manifest.missingMedia ?? 0;
          if (folderMissingMedia) return;
          await writeToFolder(dir, backupName(), full.bytes);
          lsSet("carnet.dossier", h);
          markExported();
        }
      }
    } catch (e) {
      console.warn("[carnet] version du jour", e);
    }
  });
}

/** Revenir à une version : copie de l'état actuel d'abord, puis remplacement (pas une fusion). */
function updateDatabaseSchema() {
  if (!core.writable()) setReadOnly(carnet.versionPlusRecente(core.schema()));
  else if (core.schema() < core.supportedSchema()) {
    core.migrateDatabases();
    store.commit();
  }
}

async function replaceWith(bytes: Uint8Array, label: string, message?: string) {
  if (readOnly) throw Error(readOnly);
  const target = core;
  editing?.close();
  const next = await createCore();
  const safety = safetyName();
  let installed = false;
  try {
    const archive = await restore(next, bytes);
    await restoreArchiveMedia(archive.media);
    if (target !== core || readOnly) throw Error(readOnly ?? stockage.pageChangee);
    editing?.close();
    decor?.finishStickerRemovals();
    const pause = sauvegardes.retablissementEnCours;
    readOnly = pause;
    try {
      if (versionsAvailable()) await writeVersion(safety, (await makeBackup(false)).bytes);
      if (target !== core || readOnly !== pause) throw Error(readOnly ?? stockage.pageChangee);
      await store.replaceArchive(next, archive, target);
    } finally { if (readOnly === pause) readOnly = null; }

    core = next;
    installed = true;
    target.free();
    pages.reset(store);
    setSample(false);
    updateDatabaseSchema();
    lsSet("carnet.version", "");
    ctx.from.clear();
    draw();
    control?.postMessage("remplacé");
    scheduleCloud();
    toast(message ?? sauvegardes.versionRetablie(label), versionsAvailable() ? {
      label: commun.annuler,
      run: () => void readVersion(safety).then(b => replaceWith(b, "", sauvegardes.etatDAvant)).catch(e => toast(String(e))),
    } : undefined);
  } finally { if (!installed) next.free(); }
}
// Un autre onglet a remplacé le carnet : on recharge (sinon il réécrirait l'ancien état par-dessus).
const control = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("carnet:control") : null;
control?.addEventListener("message", (ev) => ev.data === "remplacé" && location.reload());

const fLongYear = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fHour = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const sizeLabel = (n: number) => (n < 1024 * 1024 ? sauvegardes.kiloOctets(Math.max(1, Math.round(n / 1024))) : sauvegardes.megaOctets(n / 1024 / 1024));
let exchanging = false;
let syncStatus = "";
let vaultLocked = false;
const useJournalSync = new URLSearchParams(location.search).get("sync") === "journal";
async function exchangeDevices(manual = false) {
  if (
    exchanging ||
    (readOnly && core.writable()) ||
    isSample() ||
    !localStorage.getItem("carnet.sync.v1")
  )
    return;
  exchanging = true;
  const expected = core;
  let deviceSync: typeof import("./device-sync.ts") | undefined;
  try {
    deviceSync = await import("./device-sync.ts");
    const count = await deviceSync.exchange(
      async () => {
        await store.flush();
        return makeBackup(true, { requireMedia: true });
      },
      async (bytes) => {
        await mergeBytes(bytes, { allowFuture: false, expected });
        await store.flush();
        await store.flushPages();
      },
      { store, preview: useJournalSync, onMedia: sha => decor?.mediaRestored(sha) },
    );
    syncStatus =
      appareils.synchroniseA + new Date().toLocaleTimeString("fr-FR");
    vaultLocked = false;
    if (count) syncStatus += appareils.recu;
    if (manual || count) toast(syncStatus);
  } catch (e) {
    if (deviceSync && e instanceof deviceSync.JournalUnlockRequired) vaultLocked = !e.pending;
    syncStatus = navigator.onLine ? (e instanceof Error ? e.message : String(e)) : appareils.horsLigne;
    if (manual) toast(syncStatus);
  } finally {
    exchanging = false;
    const label=document.getElementById("cn-devices-status");
    if(label) label.textContent=syncStatus;
    const reopen = document.getElementById("cn-reopen-vault");
    if (reopen) reopen.hidden = !vaultLocked;
  }
}
async function manageVault(anchor: HTMLElement, control: RotationControl) {
  if (isSample() || readOnly) throw Error(appareils.ouvrirPersonnel);
  const d = await import("./device-sync.ts");
  const action = control.action;
  const done = action === "reopen"
    ? await reopenVault(anchor, (secret, recovery) => d.reopenDevice(store, control, secret, recovery))
    : await rotateVault(anchor, action, (recovery, phrase) => d.manageRotation(store, control, recovery, phrase));
  if (done) {
    vaultLocked = false;
    await exchangeDevices(true);
  }
  return done;
}

async function openDevicePairing(anchor: HTMLElement, mode: "offer" | "claim", link?: string) {
  if (isSample() || readOnly) throw Error(appareils.ouvrirPersonnel);
  const { pairingDialog } = await import("./pairing-ui.ts");
  if (document.querySelector(".cn-pair-dialog[open]")) return;
  if (!(await pairingDialog(anchor, store, mode, link))) return;
  if (mode === "offer") toast(appareils.appairageEnvoye);
  else {
    toast(appareils.appairageRelie);
    await exchangeDevices(true);
  }
}
async function openBackupPanel(anchor: HTMLElement) {
  document.querySelector(".cn-bkpanel")?.remove();
  const panel = document.createElement("div");
  panel.className = "cn-move cn-wxpanel cn-bkpanel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", sauvegardes.sauvegardes);
  panel.dataset.glIgnore = "";
  const p = (cls: string, text: string) => {
    const e = document.createElement("p");
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const btn = (text: string, run: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cn-move-item";
    b.textContent = text;
    b.addEventListener("click", run);
    return b;
  };
  panel.append(p("cn-wx-intro", sauvegardes.rappelExport(ageLabel(lastExport()))));
  const first = btn(sauvegardes.exporterUneSauvegardeComplete, () => (close(), void exportNow()));
  const sealed = btn(sauvegardes.exporterUneSauvegardeChiffree, () => {
    close();
    void (async () => {
      const phrase = await askPhrase(anchor, {
        title: sauvegardes.sauvegardeChiffree,
        intro: sauvegardes.explicationPhrase,
        create: true,
        action: sauvegardes.chiffrerEtExporter,
      });
      if (phrase === null) return;
      toast(sauvegardes.chiffrement);
      try {
        const { bytes, manifest } = await makeBackup(true, { manual: true });
        await exportNow(await sealBackup(bytes, phrase), backupName().replace(/\.carnet$/, ".chiffree.carnet"), manifest.missingMedia);
      } catch (e) {
        toast(sauvegardes.chiffrementImpossible(e instanceof Error ? e.message : String(e)));
      }
    })();
  });
  panel.append(first, sealed);
  let vaultControl: RotationControl | null = null;
  const devices = async (action: string) => {
    close();
    if (action === "now") return exchangeDevices(true);
    const d = await import("./device-sync.ts");
    if (action === "quit") {
      if (confirm(appareils.deconnecterQuestion)) {
        await d.disconnect(store);
        vaultLocked = false;
        syncStatus = "";
      }
      return;
    }
    if (isSample() || readOnly) throw Error(appareils.ouvrirPersonnel);
    if (action === "devices") {
      const identity = d.linkedDevice();
      if (!identity) throw Error(appareils.relierDabord);
      (await import("./devices-ui.ts")).openDevices(anchor, store, core, identity, {
        sync: () => exchangeDevices(), manageVault,
      });
      return;
    }
    if (action === "offer" || action === "claim") return openDevicePairing(anchor, action);
    if (action === "reopen" || action === "rotate" || action === "resume") {
      const identity = d.linkedDevice();
      if (!identity) throw Error(appareils.relierDabord);
      const offer = vaultControl ?? await d.rotationControl(store, identity);
      if (offer?.action !== action) throw Error(appareils.rotationEtatModifie);
      await manageVault(anchor, offer);
      return;
    }
    if (action === "share") {
      const target = core, day = ctx.cur;
      const collection = ctx.view === "collections" ? ctx.col : null;
      const title = collection
        ? core.collections().find((p) => p.id === collection)?.name || "Page"
        : ctx.cur;
      const entries = collection
        ? core.collectionView(collection)?.lines || []
        : core.dayView(ctx.cur, ctx.now, 0).lines;
      const lines = entries.map(
        (e) =>
          (e.state === "done" ? "✓ " : "") +
          (e.time ? e.time + " " : "") +
          e.text,
      );
      await store.flushPages();
      if (target !== core) throw Error(stockage.pageChangee);
      const items = await pages.readItems(collection ? "collection:" + collection : "day:" + day);
      const art = items.length
        ? await (await import("./shared-art.ts")).sharedArt(items)
        : "";
      if (target !== core) throw Error(stockage.pageChangee);
      const url = await d.sharePage(title, lines, art, store);
      prompt(appareils.lienLecture, url);
      return;
    }
    if (action === "create") {
      const provision = await askPhrase(anchor, {
        title: appareils.creerRelais,
        intro: appareils.codeRelais,
        create: false,
        action: "Continuer",
      });
      if (!provision) return;
      const phrase = await askPhrase(anchor, {
        title: appareils.synchroniser,
        intro: appareils.choisirPhrase,
        create: true,
        action: "Créer",
      });
      if (!phrase) return;
      const created = await d.createDevice(provision.trim(), phrase, (sheet) => {
        const words = sheet.split("\n")[1]!.split("-");
        return (
          prompt(appareils.confirmerCle + sheet)
            ?.trim()
            .toUpperCase() === words.slice(-2).join("-")
        );
      });
      if (!created) return;
    } else if (action === "join" || action === "recover") {
      const id = prompt(appareils.codeCarnet)?.trim();
      if (!id) return;
      const secret = await askPhrase(anchor, {
        title: appareils.relier,
        intro:
          action === "recover" ? appareils.saisirCle : appareils.saisirPhrase,
        create: false,
        action: "Relier",
      });
      if (!secret) return;
      await d.joinDevice(id, secret, action === "recover", store);
    }
    await exchangeDevices(true);
  };
  const linked = Boolean(localStorage.getItem("carnet.sync.v1"));
  const actions = linked
    ? [
        ["offer", appareils.appairageInviter],
        ["devices", appareils.liste],
        ["now", appareils.maintenant],
        ["reopen", appareils.rotationRouvrir],
        ["quit", appareils.deconnecter],
      ]
    : [
        ["create", appareils.synchroniser],
        ["claim", appareils.appairageRejoindre],
        ["join", appareils.rejoindre],
        ["recover", appareils.recuperer],
      ];
  if (linked && (ctx.view === "day" || (ctx.view === "collections" && ctx.col)))
    actions.push(["share", appareils.partager]);
  for (const [action, label] of actions) {
    const button = btn(label!, () => void devices(action!).catch((e) => toast(String(e))));
    if (action === "reopen") {
      button.id = "cn-reopen-vault";
      button.hidden = !vaultLocked;
    }
    panel.append(button);
  }
  let rotationButton: HTMLButtonElement | undefined;
  if (linked) {
    rotationButton = btn(appareils.rotationRenouveler, () => {
      const action = rotationButton?.value;
      if (action) void devices(action).catch(e => toast(String(e)));
    });
    rotationButton.hidden = true;
    panel.append(rotationButton);
    const status=p("cn-wx-intro",navigator.onLine ? syncStatus || appareils.appareilRelie : appareils.horsLigne);
    status.id="cn-devices-status";
    status.setAttribute("role","status");
    panel.append(status);
  }
  if (folderAvailable()) {
    const dir = await savedFolder();
    if (!dir) panel.append(btn(sauvegardes.choisirUnDossierDeSauvegardeAutomatique, () => {
      void pickFolder().then(async () => {
        close();
        lsSet("carnet.dossier", "");
        folderMissingMedia = 0;
        await autoVersion();
        toast(folderMissingMedia ? sauvegardes.dossierCopieReportee(folderMissingMedia) : sauvegardes.frequence);
      }, () => undefined);
    }));
    else {
      panel.append(p("cn-wx-intro", sauvegardes.dossierActuel(dir.name, folderWaiting ? sauvegardes.enAttenteDeTaPermission : sauvegardes.uneSauvegardeParJour)));
      if (!folderWaiting && folderMissingMedia) panel.append(p("cn-wx-intro", sauvegardes.dossierCopieReportee(folderMissingMedia)));
      if (folderWaiting) panel.append(btn(sauvegardes.reprendreDossier(dir.name), () => void folderPermission(dir, true).then((s) => (close(), s === "granted" && void autoVersion()))));
      panel.append(btn(sauvegardes.nePlusSauvegarderDansCeDossier, () => void forgetFolder().then(() => (close(), toast(sauvegardes.dossierOublie)))));
    }
  }
  panel.append(p("cn-wx-intro", sauvegardes.explicationVersions));
  const list = document.createElement("div");
  list.className = "cn-wx-results cn-versions";
  panel.append(list);
  let versions: VersionInfo[] = [];
  if (!versionsAvailable()) list.textContent = sauvegardes.versionsIndisponibles;
  else {
    versions = await listVersions().catch(() => []);
    if (!versions.length) list.textContent = sauvegardes.premiereVersion;
  }
  for (const v of versions) {
    const row = document.createElement("div");
    row.className = "cn-version";
    const at = new Date(v.modified);
    const label = `${fLongYear.format(at)}, ${fHour.format(at)}${v.safety ? sauvegardes.avantUnRetour : ""}`;
    const t = document.createElement("span");
    t.textContent = `${label} · ${sizeLabel(v.size)}`;
    let armed = false;
    const back = btn(sauvegardes.revenir, () => {
      if (!armed) {
        armed = true;
        back.textContent = sauvegardes.confirmerRemplacement;
        back.classList.add("is-danger");
        return;
      }
      close();
      void readVersion(v.name).then(b => replaceWith(b, label)).catch(e => toast(String(e)));
    });
    back.setAttribute("aria-label", sauvegardes.revenirVersion(label));
    const exp = btn(sauvegardes.exporterCetteVersion, () => void readVersion(v.name).then((b) => exportNow(b, `carnet-${v.name}.carnet`)));
    exp.setAttribute("aria-label", sauvegardes.exporterVersion(label));
    row.append(t, back, exp);
    list.append(row);
  }
  document.body.append(panel);
  const r = anchor.getBoundingClientRect();
  panel.style.left = `${Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.left)) + scrollX}px`;
  panel.style.top = `${Math.max(8, r.top - panel.offsetHeight - 6) + scrollY}px`;
  first.focus();
  const onDown = (ev: PointerEvent) => !panel.contains(ev.target as Node) && ev.target !== anchor && close();
  const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && (close(), anchor.focus());
  function close() {
    panel.remove();
    removeEventListener("pointerdown", onDown, true);
    removeEventListener("keydown", onKey, true);
  }
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onKey, true);
  if (rotationButton && !readOnly && !isSample()) {
    const button = rotationButton;
    void import("./device-sync.ts").then(async d => {
      const identity = d.linkedDevice();
      const offer = identity && await d.rotationControl(store, identity);
      if (!offer || !panel.isConnected) return;
      vaultControl = offer;
      const { action } = offer;
      if (action === "reopen") {
        const reopen = panel.querySelector<HTMLElement>("#cn-reopen-vault")!;
        reopen.hidden = false;
        return;
      }
      button.value = action;
      button.textContent = action === "resume" ? appareils.rotationReprendre : appareils.rotationRenouveler;
      button.hidden = false;
    }).catch(() => undefined);
  }
}
$("#cn-versions").addEventListener("click", (ev) => void openBackupPanel(ev.currentTarget as HTMLElement));

$("#cn-restore").addEventListener("click", () => $<HTMLInputElement>("#cn-restore-file").click());
$<HTMLInputElement>("#cn-restore-file").addEventListener("change", async (ev) => {
  const input = ev.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = "";
  if (!f) return;
  if (readOnly) return void toast(readOnly);
  const expected = core;
  try {
    // Fusion : la sauvegarde s'ajoute au carnet ouvert, rien n'est effacé.
    let bytes: Uint8Array = new Uint8Array(await f.arrayBuffer());
    // Une sauvegarde chiffrée enregistrée depuis l'artefact arrive dans un zip : on l'en sort.
    if (!isSealed(bytes)) {
      const files = await unzip(bytes).catch(() => null);
      const inner = files && !files.has("manifest.json") ? [...files].find(([n]) => n.endsWith(".carnet")) : undefined;
      if (inner) bytes = inner[1];
    }
    if (isSealed(bytes)) {
      const phrase = await askPhrase($("#cn-restore"), { title: sauvegardes.sauvegardeChiffree, intro: sauvegardes.demanderPhrase, create: false, action: sauvegardes.ouvrir });
      if (phrase === null) return;
      toast(sauvegardes.dechiffrement);
      bytes = await openBackup(bytes, phrase);
    }
    const { manifest, added } = await mergeBytes(bytes, { origin: LOCAL_UPDATE, expected });
    scheduleCloud();
    const message = sauvegardes.sauvegardeImportee(new Date(manifest.createdAt).toLocaleDateString("fr-FR", { dateStyle: "long" }), added);
    toast(manifest.missingMedia ? `${message}. ${sauvegardes.photosAbsentesDansCopie(manifest.missingMedia)}` : message);
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e));
  }
});

/* ───── Copie dans Claude (artefact claude.ai) ───── */
let cloud: Cloud | null = null;
/** Date de la copie que cet appareil a lue ou écrite en dernier (au-delà : une autre l'a remplacée). */
let cloudSeen = 0;
let cloudHash = "";
let cloudT = 0;
let cloudLast: CloudMeta | null = null;
const cloudOn = () => lsGet("carnet.copie") !== "non";
/** Délai entre un changement et la copie (`?copie-ms=` pour les tests). */
const cloudDelay = () => Number(new URLSearchParams(location.search).get("copie-ms")) || 15_000;

function renderCloud(note?: string) {
  $("#cn-cloud").setAttribute("aria-pressed", String(cloudOn()));
  const m = cloudLast;
  const kb = m ? Math.max(1, Math.round(m.size / 1024)) : 0;
  $("#cn-cloud-state").textContent =
    note ??
    (!cloudOn()
      ? copies.copieDesactivee
      : m
        ? copies.derniereCopie(ago(m.savedAt), m.device === deviceId() ? copies.parCetAppareil : copies.parUnAutreAppareil, kb)
        : isSample()
          ? copies.exempleExclu
          : copies.premiereCopie);
  $<HTMLButtonElement>("#cn-cloud-take").hidden = !m;
  $<HTMLButtonElement>("#cn-cloud-erase").hidden = !m;
}

/** Fusionne une sauvegarde dans le carnet ouvert (CRDT : rien ne se perd, d'un côté comme de l'autre). */
async function mergeBytes(bytes: Uint8Array, {
  origin = REMOTE_UPDATE, allowFuture = true, expected = core,
}: { origin?: UpdateOrigin; allowFuture?: boolean; expected?: Core } = {}) {
  const stage = await createCore();
  try {
    const archive = await restore(stage, bytes);
    if (!allowFuture && !stage.writable()) throw Error(carnet.versionPlusRecente(stage.schema()));
    await restoreArchiveMedia(archive.media);
    if (expected !== core || readOnly === sauvegardes.retablissementEnCours) throw Error(stockage.pageChangee);
    const before = core.all().length;
    await store.mergeArchive(archive, stage.schema(), origin, expected);
    if (expected !== core) throw Error(stockage.pageChangee);
    updateDatabaseSchema();
    for (const sha of archive.media.keys()) decor?.mediaRestored(sha);
    draw();
    return { manifest: archive.manifest, added: core.all().length - before };
  } finally { stage.free(); }
}

/** Les fichiers adressés par empreinte précèdent la transaction qui créera leurs références. */
async function restoreArchiveMedia(media: ReadonlyMap<string, Uint8Array>) {
  if (media.size && !mediaAvailable()) throw Error(photos.stockageIndisponible);
  for (const [sha, bytes] of media) {
    if (!(await restoreMedia(sha, bytes))) throw Error(archives.empreinteInvalide(`media/${sha}`));
  }
}

/** Relit la copie : elle remplace un carnet d'exemple ou vide ; sinon elle s'y fusionne. */
let cloudPhrase = "";
async function pullCloud(force = false) {
  if (!cloud) return;
  const m = await cloud.meta();
  cloudLast = m;
  if (!m || (!force && m.savedAt <= cloudSeen)) return renderCloud();
  let bytes = await cloud.read(m);
  if (m.sealed || isSealed(bytes)) {
    lsSet("carnet.copie.chiffree", "oui");
    if (!cloudPhrase) {
      if (!force) return renderCloud(appareils.lireCopie);
      const entered = await askPhrase($("#cn-cloud-take"), {
        title: appareils.copie,
        intro: appareils.phraseCopie,
        create: false,
        action: "Déverrouiller",
      });
      if (!entered) return;
      bytes = await openBackup(bytes, entered);
      cloudPhrase = entered;
    } else bytes = await openBackup(bytes, cloudPhrase);
  }
  const when = ago(m.savedAt);
  if (isSample() || !core.all().some((e) => !e.deletedAt)) {
    await replaceWith(bytes, "", copies.copieRetrouvee(when));
  } else {
    await mergeBytes(bytes);
    toast(copies.copieFusionnee(m.device === deviceId() ? copies.cetAppareil : copies.unAutreAppareil, when));
  }
  cloudSeen = m.savedAt;
  cloudHash = m.hash;
  lsSet("carnet.copie.vue", String(m.savedAt));
  renderCloud();
}

function scheduleCloud(ms = cloudDelay()) {
  if (!cloud || !cloudOn()) return;
  clearTimeout(cloudT);
  cloudT = window.setTimeout(() => void pushCloud().catch((e) => renderCloud(copies.copieImpossible(e?.message ?? e?.code ?? e))), ms);
}

/** Écrit la copie si le carnet a changé depuis la dernière ; jamais le carnet d'exemple. */
async function pushCloud(force = false) {
  if (!cloud || !cloudOn() || readOnly || isSample()) return renderCloud();
  const { bytes, manifest } = await makeBackup(false);
  const hash = contentHash(manifest);
  if (hash === cloudHash && !force) return;
  // Un autre appareil a écrit depuis notre dernière lecture : on fusionne d'abord, pour ne rien écraser.
  const m = await cloud.meta();
  if (m && m.savedAt > cloudSeen && m.device !== deviceId()) {
    if(m.sealed && !cloudPhrase && !force)return renderCloud(appareils.verrouillee);
    await pullCloud(true);
    return scheduleCloud(400);
  }
  renderCloud(copies.copieEnCours);
  const sealed = m?.sealed || lsGet("carnet.copie.chiffree")==="oui";
  if(sealed && !cloudPhrase) return renderCloud(appareils.verrouillee);
  const w = await cloud.write(sealed ? await sealBackup(bytes,cloudPhrase) : bytes, sealed ? "" : hash, deviceId(),sealed);
  cloudHash = hash;
  cloudSeen = w.savedAt;
  cloudLast = w;
  lsSet("carnet.copie.vue", String(w.savedAt));
  renderCloud();
}

async function startCloud() {
  cloud = await connectCloud();
  if (!cloud) return;
  $("#cn-set-cloud").hidden = false;
  cloudSeen = Number(lsGet("carnet.copie.vue") || 0);
  $("#cn-cloud").addEventListener("click", () => {
    lsSet("carnet.copie", cloudOn() ? "non" : "oui");
    renderCloud();
    if (cloudOn()) scheduleCloud(200);
  });
  const encryptCopy = document.createElement("button");
  encryptCopy.type = "button";
  encryptCopy.className = "cn-set-row";
  encryptCopy.textContent = appareils.chiffrerOuOuvrir;
  $("#cn-cloud-now").after(encryptCopy);
  encryptCopy.onclick = () =>
    void (async () => {
      const m = await cloud!.meta();
      if (m?.sealed) {
        cloudPhrase = "";
        await pullCloud(true);
        return;
      }
      const phrase = await askPhrase(encryptCopy, {
        title: appareils.chiffrerCopie,
        intro: appareils.choisirPhraseCopie,
        create: true,
        action: "Chiffrer",
      });
      if (!phrase) return;
      cloudPhrase = phrase;
      lsSet("carnet.copie.chiffree", "oui");
      lsSet("carnet.copie", "oui");
      await pushCloud(true);
    })().catch((e) => toast(String(e)));
  $("#cn-cloud-now").addEventListener("click", () => void pushCloud(true).catch((e) => renderCloud(copies.copieImpossible(e?.message ?? e?.code ?? e))));
  $("#cn-cloud-take").addEventListener("click", () => void pullCloud(true).catch((e) => toast(e instanceof Error ? e.message : String(e))));
  $("#cn-cloud-erase").addEventListener("click", () =>
    void cloud!.erase().then(
      () => {
        cloudLast = null;
        cloudPhrase = ""; lsSet("carnet.copie.chiffree","");
        cloudHash = "";
        renderCloud();
        toast(copies.copieEffacee);
      },
      (e) => toast(copies.effacementImpossible(e?.message ?? e?.code ?? e)),
    ),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cloudOn()) void pushCloud().catch(() => undefined);
  });
  try {
    await pullCloud();
  } catch (e) {
    renderCloud(copies.copieIllisible(e instanceof Error ? e.message : String(e)));
  }
  scheduleCloud(1000);
}

/* ───── Démarrage ───── */
const V0 = "carnet.v0";
async function boot() {
  const pairingLink = location.hash.startsWith("#appairage-")
    ? (await import("./pairing.ts")).takePairingLink() : undefined;
  core = await createCore();
  $("#cn-reload").addEventListener("click", () => location.reload());
  const opened = await Store.open(core, {
    onRemote: () => {
      if (!core.writable()) setReadOnly(carnet.versionPlusRecente(core.schema()));
      editing?.refresh();
      draw();
    },
    onState: showSave,
    onVersionChange: () => setReadOnly(carnet.rechargerOnglet),
    onBookReplaced: () => setReadOnly(stockage.carnetRemplace),
    onRemotePage: (key, updates) => pages?.remote(key, updates),
    onPagesRefused: keys => pages?.reloadRefused(keys),
    onPageWritesSettled: () => pages?.schedulePrune(),
  });
  store = opened.store;
  pages = new Pages(store, (key) => {
    decor?.refresh(key);
    if (ctx?.view === "month" && key.startsWith(`day:${monthOf(ctx.cur)}-`) && spread.querySelector(".cn-cal-grid")) draw();
  });
  decor = new Decor(spread, {
    pages, today, toast, readOnly: () => readOnly,
    stampPlaced: () => sounds.play("stamp"),
    sky: day => {
      const weather = core.weather(day, day)[0] ?? weatherOf(day);
      return weather ? describe(weather.code).sky : "";
    },
  });
  $("#cn-stickers").addEventListener("click", () => decor!.toggleTray());
  $("#cn-draw").addEventListener("click", () => decor!.toggleDraw());
  initShell({
    writeToday,
    settingsOpened: () => {
      buildAppearance();
      $<HTMLInputElement>("#cn-print-period").value = monthOf(ctx.cur);
    },
    pen: { get: () => decor!.penEverywhere, set: (on) => (decor!.penEverywhere = on) },
  });
  const route = readRoute(new URL(location.href), today());
  ctx = {
    core, ...route, now: today(), from: new Map(), fresh: new Set(), signs: [],
    weather: d => weatherOf(d), questions: questionsOf,
    calendarSticker: day => pages.cachedItems(`day:${day}`).find(item => item.type === "sticker"),
  };
  let seeded = false;
  if (opened.empty) {
    let v0: string | null = null;
    try {
      v0 = localStorage.getItem(V0);
    } catch {
      /* stockage bloqué */
    }
    let report: { imported: number; merged_copies: number } | null = null;
    const filled = await store.initOnce(() => {
      if (v0) report = core.importV0(v0);
      else if (pairingLink) setSample(false);
      else {
        setSample(true);
        seed(core);
        seeded = true;
      }
    });
    if (filled && v0 && report) {
      // Import conservateur (§ 3.3) : l'original reste en place jusqu'à ce que l'import soit écrit
      // et relu ; il est alors renommé, jamais effacé.
      const r: { imported: number; merged_copies: number } = report;
      const check = await createCore();
      const back = await Store.open(check, { broadcast: false });
      const ok = check.all().length >= r.imported;
      back.store.close();
      check.free();
      if (ok) {
        try {
          localStorage.setItem(`${V0}.importé`, v0);
          localStorage.removeItem(V0);
        } catch {
          /* rien */
        }
        setSample((JSON.parse(v0) as { sample?: boolean }).sample === true);
        toast(carnet.ancienCarnetImporte(r.imported, r.merged_copies ? carnet.copiesFusionnees(r.merged_copies) : ""));
      }
    }
  }
  // Schéma (§ 3.3, vers l'avant seulement) : un carnet écrit par une version plus récente se lit
  // mais ne s'écrit plus ici ; sinon, on le marque du schéma de ce code.
  updateDatabaseSchema();
  core.clearHistory();
  // Protection contre l'éviction (§ 3.3). Chrome l'accorde sans demander à une application installée
  // ou souvent utilisée ; ce n'est pas une sauvegarde.
  void navigator.storage?.persist?.().catch(() => false);
  const flushInBackground = () => {
    decor?.finishStickerRemovals();
    void store.flushAll().catch(() => undefined);
  };
  let refreshing = false;
  const refreshFromDisk = async () => {
    if (refreshing || document.hidden) return;
    refreshing = true;
    const target = core;
    try {
      await store.refreshNotebook();
      if (target === core) await pages.refreshOpened();
    } catch (e) {
      if (store.writable()) console.warn("[carnet] reprise du journal", e);
    } finally { refreshing = false; }
  };
  addEventListener("pagehide", flushInBackground);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushInBackground();
    else void refreshFromDisk();
  });
  addEventListener("pageshow", (event) => {
    if (event.persisted) void refreshFromDisk();
  });
  addEventListener("focus", () => void refreshFromDisk());
  if (route.col && route.col !== KEY_PAGE && !systemBase(route.col) && !core.collections().some(p => p.id === route.col)) toast(pageNav.absente);
  draw();
  firstSpread = opening.firstSpread(spread);
  watchQuestionClock();
  const cursor = lsGet(reviewCursor)?.match(/^(\d{4}-(?:0[1-9]|1[0-2])):([\s\S]*)$/);
  if (cursor) void openReview(cursor[1]!, cursor[2]);
  else {
    if (route.cur === ctx.now && (route.view === "day" || route.view === "week") && choice(core, "couverture") === "oui") {
      opening.cover(ctx.now);
    }
    showSeason();
  }
  if (seeded) decorateSample();
  mobileTools();
  const openIncomingPairing = (link: string) => {
    const main = $("#cn-main");
    main.tabIndex = -1;
    void openDevicePairing(main, "claim", link).catch(e => toast(e instanceof Error ? e.message : String(e)));
  };
  if (pairingLink) openIncomingPairing(pairingLink);
  window.addEventListener("hashchange", async () => {
    if (!location.hash.startsWith("#appairage-")) return;
    const link = (await import("./pairing.ts")).takePairingLink();
    if (link) openIncomingPairing(link);
  });
  if (incomingShare) void takeMobileShare(incomingShare).catch(e => toast(String(e)));
  void import("./mobile-tools.ts").then(m => m.reminders(() => core, () => !readOnly, toast));
  void startCloud();
  const pollDevices = () => { if (!document.hidden && navigator.onLine) void exchangeDevices(); };
  pollDevices();
  window.addEventListener("online",pollDevices);
  document.addEventListener("visibilitychange",pollDevices);
  setInterval(pollDevices,60000);
  void refreshWeather();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refreshWeather();
  });
  // Balayage des médias, au calme : références sans fichier, fichiers sans référence (§ 3.3).
  if (mediaAvailable()) {
    setTimeout(async () => {
      try {
        const target = core, saved = await pages.savedMedia();
        if (target !== core) return;
        const r = await sweep(referencedMedia(target.all(), saved));
        if (target !== core) return;
        (window as unknown as { __carnetMedia: object }).__carnetMedia = r;
        if (r.missing.length) console.warn(`[carnet] ${r.missing.length} photo(s) référencée(s) sans fichier`);
      } catch (e) {
        console.warn("[carnet] balayage des médias", e);
      }
    }, 4000);
  }
  // Version du jour (au calme, puis toutes les 30 min et à chaque passage en arrière-plan), et rappel d'export.
  setTimeout(() => {
    void autoVersion().then(async () => {
      if (!versionsAvailable()) return;
      const vs = await listVersions().catch(() => []);
      const newest = Math.max(0, ...vs.filter((v) => !v.safety).map((v) => v.modified));
      if (!isSample() && shouldNudge((t) => newest > t)) {
        toast(sauvegardes.rappelExport(ageLabel(lastExport())), { label: commun.exporter, run: () => void exportNow() });
      }
    });
  }, 6000);
  setInterval(() => void autoVersion(), 30 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void autoVersion();
  });
  (window as unknown as { __carnet: object }).__carnet = { get core() { return core; }, get store() { return store; }, ctx, get presse() { return engine; }, get decor() { return decor; }, get pageCacheSize() { return pages.cacheSize; }, autoVersion, replaceWith };
}

bindSoundSetting();
const refreshPaperLight = startLight();
try {
  await boot();
} catch (e) {
  // Stockage illisible ou pris par une version plus récente : on le dit, sans rien écrire.
  console.error("[carnet] démarrage", e);
  readOnly = e instanceof Error ? e.message : String(e);
  const b = $("#cn-readonly");
  b.querySelector("span")!.textContent = carnet.ouvertureImpossible(readOnly);
  b.hidden = false;
  $("#cn-reload").addEventListener("click", () => location.reload());
}
// Rendu : presse-rs, le module Rust (P3b). `?rendu=ts` charge à la place le moteur TypeScript de Presse,
// pour comparer (outil de parité, recette) ; ce choix n'est pas gardé : la page suivante revient au Rust.
const rendu = new URLSearchParams(location.search).get("rendu") === "ts" ? "ts" : "rs";
try {
  localStorage.removeItem("carnet.rendu"); // ancien choix gardé (P3a)
} catch {
  /* rien */
}
const fonts = ["16px 'Newsreader Variable'", "12px 'IBM Plex Mono'"];
setMotionLevel("normal");
const startRenderer = rendu === "ts"
  ? import("../presse/lib.ts").then(m => () => m.presse({ onDemand: true, effects: ["grain"], motion: "normal", fonts }))
  : import("../presse/rs-host.ts").then(m => () => m.presseRs({ onDemand: true, fonts }));
// Précharge le module pendant l'ouverture. Presse mesure et repeint les blocs une fois à leur place.
const started = Promise.all([startRenderer, firstSpread]).then<Renderer>(([start]) => start()).catch((e): Renderer => {
  // Module introuvable (hors ligne avant la première mise en cache, par exemple) : la page reste son HTML.
  console.warn("[carnet] rendu", e);
  return { engine: null, wake: () => {} };
});
void started.then((p) => {
  engine = p;
  refreshPaperLight();
  const badge = $("#cn-gpu");
  if (!p.engine) {
    badge.textContent = (navigator as Navigator & { gpu?: unknown }).gpu ? carnet.renduIndisponible : carnet.sansGpu;
    return;
  }
  const who = rendu === "ts" ? carnet.gpuTypescript : carnet.gpu;
  // Indicateur de sommeil du moteur : lu deux fois par seconde, sans image demandée. Il n'écrit que
  // lorsque l'état change : toute mutation du DOM relance la mise en page de Presse, donc le réveille.
  const tick = () => {
    const label = p.engine ? `${who} : ${p.engine.asleep ? carnet.endormi : carnet.actif}` : carnet.renduIndisponible;
    if (badge.textContent !== label) badge.textContent = label;
  };
  tick();
  setInterval(tick, 500);
});

function bindSoundSetting() {
  const button = $("#cn-sounds");
  if (typeof AudioContext !== "function") {
    button.hidden = true;
    return;
  }
  const key = "carnet.sons";
  let enabled = false;
  const apply = (on: boolean) => {
    enabled = on;
    sounds.setEnabled(on);
    button.setAttribute("aria-pressed", String(on));
  };
  apply(lsGet(key) === "oui");
  button.addEventListener("click", () => {
    apply(!enabled);
    lsSet(key, enabled ? "oui" : "non");
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) apply(lsGet(key) === "oui");
  });
}

/* ───── Papier éclairé : météo et lumière du jour (P15-D) ───── */
function startLight() {
  const key = "carnet.lumiere";
  const sp = new URLSearchParams(location.search);
  const forced = sp.has("heure") ? Number(sp.get("heure")) : NaN;
  const off = sp.get("lumiere") === "non";
  const btn = $<HTMLButtonElement>("#cn-light");
  let enabled = lsGet(key) !== "non";
  let last: PaperLight | null = null;

  const apply = () => {
    const on = !off && enabled;
    if (btn.getAttribute("aria-pressed") !== String(on)) btn.setAttribute("aria-pressed", String(on));
    spread.toggleAttribute("data-no-daylight", !on);
    if (!engine?.settings) return;
    const now = new Date();
    const day = dayKey(now);
    const weather = on && core && savedPlace() ? core.weather(day, day)[0] : undefined;
    const sky = weather ? describe(weather.code).sky : undefined;
    const light = on ? paperLight(now, Number.isFinite(forced) ? forced : hourOf(now), sky) : LIGHT_OFF;
    if (last && !lightChanged(last, light)) return;
    engine.settings.paperLight.light = [...light.light];
    engine.settings.paperLight.lamp = [...light.lamp];
    last = light;
    engine.wake(80);
  };

  btn.disabled = off;
  btn.addEventListener("click", () => {
    enabled = !enabled;
    lsSet(key, enabled ? "oui" : "non");
    apply();
    toast(enabled ? carnet.lumiereActivee : carnet.lumiereDesactivee);
  });
  window.addEventListener("storage", ev => {
    if (ev.key !== key && ev.key !== null) return;
    enabled = lsGet(key) !== "non";
    apply();
  });
  const whenVisible = () => { if (!document.hidden) apply(); };
  apply();
  setInterval(whenVisible, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", whenVisible);
  return apply;
}

registerPwa();
