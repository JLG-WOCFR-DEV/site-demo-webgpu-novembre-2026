import { commun, suivis } from "./textes.ts";
import type { Core, TrackerRow } from "./core.ts";
import { el } from "./dom.ts";
import { addDays, weekStart } from "./model.ts";
import { EASE } from "../presse/tokens.ts";
import { tokens } from "./tokens.generated.ts";

const shapes = [
  ["grille", suivis.grille], ["cercle", suivis.cercle], ["chaine", suivis.chaine],
  ["verre", suivis.verre], ["etagere", suivis.etagere],
] as const;
const colors = [["1", suivis.principale], ["2", suivis.secondaire], ["3", suivis.rehaut]] as const;
type Option = readonly [value: string, label: string];

// Les identifiants ULID sont en majuscules, les clés de préférence en minuscules.
const preference = (id: string, field: string) => `suivi:${id.toLowerCase()}.${field}`;
export function setTrackerStyle(core: Core, id: string, field: string, value: string) {
  const options = field === "forme" ? shapes : field === "couleur" ? colors : [];
  if (options.some(([key]) => key === value)) core.setPref(preference(id, field), value);
}

/** Centre et orientation des pétales dans le carré de 160 px. */
export function petal(index: number, days: number) {
  const angle = 360 * index / days;
  const radians = angle * Math.PI / 180;
  return { x: 80 + 68 * Math.sin(radians), y: 80 - 68 * Math.cos(radians), angle };
}

/** Les lignes alternent leur sens pour relier aussi le dernier jour au premier de la ligne suivante. */
export function chainCell(index: number) {
  const row = Math.floor(index / 7);
  const offset = index % 7;
  return {
    row: row + 1,
    col: row % 2 ? 7 - offset : offset + 1,
    next: offset === 6 ? "down" : row % 2 ? "left" : "right",
  };
}

const wavedWeeks = new Set<string>();

function firstWave(id: string, monday: string) {
  const key = `carnet.tracker-wave/${id}/${monday}`;
  if (wavedWeeks.has(key)) return false;
  wavedWeeks.add(key);
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch { /* La mémoire de la page suffit si le stockage est bloqué. */ }
  return true;
}

function fillFrom(target: HTMLElement | SVGEllipseElement, x: number, y: number) {
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const center = `at ${clamp(x)}% ${clamp(y)}%`;
  const box = target instanceof SVGElement ? " fill-box" : "";
  target.animate([
    { clipPath: `circle(0% ${center})${box}` },
    { clipPath: `circle(142% ${center})${box}` },
  ], { duration: tokens["dur-tracker-mark"], easing: EASE.out });
}

/** Appelé après la coche locale et le rafraîchissement de la carte. */
export function playTrackerCheck(core: Core, button: HTMLElement, { clientX, clientY }: MouseEvent) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { tracker: id, day } = button.dataset;
  const card = button.closest<HTMLElement>(".cn-trk-card");
  if (!id || !day || !card) return;

  const compact = card.dataset.shape === "cercle" && !card.querySelector<HTMLInputElement>(".cn-trk-enlarge input")?.checked;
  const petals = card.querySelectorAll<SVGEllipseElement>(".cn-trk-wrap svg ellipse");
  const petalAt = (date: string) => petals[Number(date.slice(-2)) - 1];
  const leaf = petalAt(day);
  if (leaf) {
    const matrix = leaf.getScreenCTM();
    if (compact && matrix) {
      const { x, y, width, height } = leaf.getBBox();
      const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
      fillFrom(leaf, (point.x - x) / width * 100, (point.y - y) / height * 100);
    } else fillFrom(leaf, 50, 50);
  }
  if (!compact) {
    const mark = button.querySelector<HTMLElement>(".cn-trk-mark")!;
    const { left, top, width, height } = mark.getBoundingClientRect();
    fillFrom(mark, (clientX - left) / width * 100, (clientY - top) / height * 100);
  }

  const monday = weekStart(day);
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const month = (date: string) => date.slice(0, 7);
  const checks = new Map([...new Set(days.map(month))].map(period => [period, core.trackers(period).find(row => row.id === id)?.days]));
  if (!days.every(date => checks.get(month(date))?.[Number(date.slice(-2)) - 1]) || !firstWave(id, monday)) return;

  for (const [index, date] of days.entries()) {
    const cell = card.querySelector<HTMLElement>(`.cn-trk-cell[data-day="${date}"]`);
    if (!cell) continue;
    const frames = [{ translate: "0 0" }, { translate: "0 -3px" }, { translate: "0 0" }];
    const timing = { duration: tokens["dur-tracker-wave"], delay: index * tokens["dur-tracker-wave-step"], easing: EASE.inOut };
    cell.animate(frames, timing);
    if (compact) petalAt(date)?.animate(frames, timing);
  }
}

const svgNS = "http://www.w3.org/2000/svg";
function petals(days: boolean[]) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 160 160");
  svg.setAttribute("aria-hidden", "true");
  for (const [i, on] of days.entries()) {
    const { x, y, angle } = petal(i, days.length);
    const leaf = document.createElementNS(svgNS, "ellipse");
    leaf.setAttribute("cx", String(x));
    leaf.setAttribute("cy", String(y));
    leaf.setAttribute("rx", "6");
    leaf.setAttribute("ry", "9");
    leaf.setAttribute("transform", `rotate(${angle} ${x} ${y})`);
    leaf.classList.toggle("is-checked", on);
    svg.append(leaf);
  }
  return svg;
}

function picker(id: string, field: string, label: string, options: readonly Option[]) {
  const wrapper = el("label", "", label);
  const select = el("select");
  select.dataset.trackerStyle = id;
  select.dataset.field = field;
  for (const [value, caption] of options) select.add(new Option(caption, value));
  wrapper.append(select);
  return wrapper;
}

function trackerCard(row: TrackerRow) {
  const card = el("li", "cn-trk-card");
  card.dataset.habit = row.id;
  const head = el("div", "cn-trk-header");
  const settings = el("details", "cn-trk-settings");
  const menu = el("summary", "", suivis.forme);
  const del = el("button", "cn-link", commun.retirer);
  del.type = "button";
  del.dataset.trackerdel = row.id;
  settings.append(menu, picker(row.id, "forme", suivis.forme, shapes), picker(row.id, "couleur", suivis.couleurDuTheme, colors), del);
  head.append(el("span", "cn-trk-name"), el("span", "cn-trk-count"), settings);
  const enlarge = el("label", "cn-trk-enlarge");
  const check = el("input");
  check.type = "checkbox";
  check.checked = matchMedia("(pointer: coarse)").matches;
  enlarge.append(check, suivis.casesAgrandies);
  card.append(head, enlarge, el("div", "cn-trk-wrap"));
  return card;
}

const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long" });
function updateTracker(card: HTMLElement, core: Core, row: TrackerRow, month: string, today: string) {
  const form = card.querySelector<HTMLSelectElement>('[data-field="forme"]')!;
  const color = card.querySelector<HTMLSelectElement>('[data-field="couleur"]')!;
  const shape = core.pref(preference(row.id, "forme"));
  const ink = core.pref(preference(row.id, "couleur"));
  form.value = shapes.find(([key]) => key === shape)?.[0] ?? "grille";
  color.value = colors.find(([key]) => key === ink)?.[0] ?? "1";
  card.dataset.shape = form.value;
  card.dataset.color = color.value;
  card.querySelector(".cn-trk-name")!.textContent = row.name;
  form.setAttribute("aria-label", suivis.formeDuSuivi(row.name));
  color.setAttribute("aria-label", suivis.couleurDuSuivi(row.name));
  const settings = card.querySelector("summary")!;
  settings.setAttribute("aria-label", suivis.formeDuSuivi(row.name));
  card.querySelector("[data-trackerdel]")!.setAttribute("aria-label", suivis.retirerSuivi(row.name));
  const count = card.querySelector(".cn-trk-count")!;
  count.textContent = `${row.count}/${row.days.length}`;
  count.setAttribute("aria-label", suivis.joursCoches(row.count, row.days.length));

  const wrap = card.querySelector<HTMLElement>(".cn-trk-wrap")!;
  const signature = JSON.stringify([form.value, row.name, row.days, month, today]);
  if (wrap.dataset.drawing === signature) return;
  wrap.dataset.drawing = signature;
  const scroll = wrap.scrollLeft;
  const activeDay = wrap.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.day : null;
  wrap.replaceChildren();
  if (form.value === "cercle") wrap.append(petals(row.days));
  if (form.value === "verre") {
    const glass = el("div", "cn-trk-glass");
    glass.setAttribute("aria-hidden", "true");
    glass.style.setProperty("--fill", `${100 * row.count / row.days.length}%`);
    glass.classList.toggle("is-empty", row.count === 0);
    wrap.append(glass);
  }
  const list = el("ol", "cn-trk-days");
  list.setAttribute("role", "list");
  const label = monthLabel.format(new Date(`${month}-01T12:00:00`));
  list.setAttribute("aria-label", suivis.joursDuMois(row.name, label));
  let active: HTMLButtonElement | undefined;
  for (const [i, on] of row.days.entries()) {
    const cell = el("li");
    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
    const button = el("button", "cn-trk-cell");
    const mark = el("span", "cn-trk-mark");
    mark.setAttribute("aria-hidden", "true");
    button.append(mark, el("span", "cn-trk-number", String(i + 1)));
    button.type = "button";
    button.dataset.tracker = row.id;
    button.dataset.day = day;
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", `${row.name}, ${i + 1} ${label}`);
    if (day === today) button.setAttribute("aria-current", "date");
    if (day === activeDay) active = button;
    if (form.value === "cercle") {
      const { x, y } = petal(i, row.days.length);
      cell.style.setProperty("--x", `${x / 1.6}%`);
      cell.style.setProperty("--y", `${y / 1.6}%`);
    }
    if (form.value === "chaine") {
      const { row: line, col, next } = chainCell(i);
      cell.style.gridArea = `${line} / ${col}`;
      if (on && row.days[i + 1]) cell.dataset.link = next;
    }
    if (form.value === "etagere") button.style.setProperty("--book", `${19 + (i * 11) % 17}px`);
    cell.append(button);
    list.append(cell);
  }
  wrap.append(list);
  wrap.scrollLeft = scroll;
  active?.focus({ preventScroll: true });
}

export function trackersBlock(host: HTMLElement, month: string, core: Core, today: string, rows: TrackerRow[]) {
  let section = host.querySelector<HTMLElement>(".cn-trackers");
  if (!section) {
    section = el("section", "cn-day cn-trackers");
    const head = el("div", "cn-dhead");
    head.append(el("span", "cn-label", commun.suivis));
    const form = el("form", "cn-form");
    form.autocomplete = "off";
    form.dataset.newtracker = "";
    const prompt = el("span", "cn-prompt", "+");
    prompt.setAttribute("aria-hidden", "true");
    const input = el("input");
    input.id = "in-tracker";
    input.placeholder = suivis.nouveauSuivi;
    input.setAttribute("aria-label", suivis.nouveauSuivi);
    form.append(prompt, input);
    section.append(head, el("ul", "cn-trk-list"), form);
    host.append(section);
  }
  const list = section.querySelector("ul")!;
  const existing = new Map([...list.children].map(child => [(child as HTMLElement).dataset.habit, child as HTMLElement]));
  for (const row of rows) {
    const card = existing.get(row.id) ?? trackerCard(row);
    existing.delete(row.id);
    if (!card.parentElement) list.append(card);
    updateTracker(card, core, row, month, today);
  }
  for (const removed of existing.values()) removed.remove();
}
