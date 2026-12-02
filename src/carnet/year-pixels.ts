import { arrowGroup } from "./arrows.ts";
import type { Core, Day, YearMonth } from "./core.ts";
import { el } from "./dom.ts";
import { parseDay } from "./model.ts";
import { MOODS, moodName } from "./mood.ts";
import { papers } from "./paper.ts";
import { choice, monthTheme, type Choice } from "./prefs.ts";
import { pages } from "./textes.ts";
import { accents, headerSvg, themeFor } from "./themes.ts";

type Preference = Choice<"annee.vue">;
export type YearMode = Exclude<Preference, "auto">;

function yearPreference(core: Core): Preference {
  if (core.pref("annee.vue") !== undefined) return choice(core, "annee.vue");
  // Les versions précédentes conservaient ce choix sur l’appareil.
  try {
    const saved = localStorage.getItem("carnet.annee");
    if (saved === "humeur" || saved === "activite") return saved;
  } catch {
    /* stockage indisponible */
  }
  return "auto";
}

export function yearControls(root: HTMLElement, core: Core, months: YearMonth[]): YearMode {
  const pref = yearPreference(core);
  const noted = months.reduce((count, month) => count + month.moods.filter(mood => mood > 0).length, 0);
  const mode = pref === "auto" ? (noted >= 7 ? "humeur" : "activite") : pref;
  let bar = root.querySelector<HTMLElement>(":scope > .cn-ymode");
  if (!bar) {
    bar = el("div", "cn-ymode cn-seg");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", pages.casesDesJours);
    for (const [value, label] of [["auto", pages.anneeAuto], ["activite", pages.activite], ["humeur", pages.humeur]] as const) {
      const button = el("button", undefined, label);
      button.type = "button";
      button.dataset.ymode = value;
      bar.append(button);
    }
    root.prepend(bar);
  }
  for (const button of bar.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.ymode === pref));
  }

  let legend = root.querySelector<HTMLElement>(":scope > .cn-year-key");
  if (!legend) {
    legend = el("ul", "cn-year-key");
    legend.setAttribute("role", "list");
    root.append(legend);
  }
  if (legend.dataset.mode !== mode) {
    const byMood = mode === "humeur";
    legend.dataset.mode = mode;
    legend.classList.toggle("is-mood", byMood);
    legend.setAttribute("aria-label", pages.anneeLegende(pages[mode]));
    const labels = byMood ? [pages.jourSansHumeur, ...MOODS.map(mood => mood.name)] : pages.degresActivite;
    legend.replaceChildren(...labels.map((label, index) => {
      const item = el("li");
      const swatch = el("span", "cn-year-swatch");
      swatch.setAttribute("aria-hidden", "true");
      swatch.dataset[byMood ? "mood" : "level"] = String(index);
      item.append(swatch, label);
      return item;
    }));
  }
  return mode;
}

export function paintYearTheme(section: HTMLElement, core: Core, month: string) {
  const motif = section.querySelector<HTMLElement>(".cn-year-motif")!;
  const theme = themeFor(month, monthTheme(core, month));
  const paper = papers[choice(core, "fond")].color;
  const signature = `${theme?.id ?? ""}:${paper}`;
  if (motif.dataset.signature === signature) return;
  motif.dataset.signature = signature;
  motif.hidden = !theme;
  if (!theme) {
    delete section.dataset.theme;
    for (const key of ["--year-light", "--year-dark"]) section.style.removeProperty(key);
    motif.replaceChildren();
    return;
  }
  const color = accents(theme, paper);
  section.dataset.theme = theme.id;
  section.style.setProperty("--year-light", color.light);
  section.style.setProperty("--year-dark", color.dark);
  motif.style.setProperty("--theme-1", theme.a);
  motif.style.setProperty("--theme-2", theme.b);
  motif.style.setProperty("--theme-3", theme.c);
  motif.innerHTML = headerSvg(theme);
}

const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const monthFormat = new Intl.DateTimeFormat("fr-FR", { month: "long" });

export function yearPixels(m: YearMonth, today: Day) {
  const wrap = el("div", "cn-year-pixels");
  const grid = el("div", "cn-heat");
  const first = parseDay(`${m.month}-01`);
  grid.style.setProperty("--month-delay", `${(first.getMonth() * 32)}ms`);
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", pages.joursDuMois(monthFormat.format(first)));
  const offset = (first.getDay() + 6) % 7;
  for (let k = 0; k < offset; k++) grid.append(el("span", "cn-heat-pad"));
  for (let i = 1; i <= m.days.length; i++) {
    const button = el("button", "cn-heat-day");
    button.type = "button";
    button.dataset.open = `${m.month}-${String(i).padStart(2, "0")}`;
    if (button.dataset.open === today) button.setAttribute("aria-current", "date");
    grid.append(button);
  }
  arrowGroup(grid, ".cn-heat-day");
  const tip = el("span", "cn-year-tip");
  tip.setAttribute("aria-hidden", "true");
  tip.hidden = true;
  function show(button: HTMLButtonElement | null) {
    tip.hidden = !button;
    tip.dataset.day = button?.dataset.open ?? "";
    if (button) tip.textContent = button.dataset.detail ?? "";
  }
  function cell(target: EventTarget | null) {
    return target instanceof HTMLButtonElement && grid.contains(target) ? target : null;
  }
  grid.addEventListener("focusin", event => show(cell(event.target)));
  grid.addEventListener("focusout", () => show(null));
  grid.addEventListener("pointerover", event => {
    const button = cell(event.target);
    if (button && event.pointerType !== "touch") show(button);
  });
  wrap.addEventListener("pointerleave", () => {
    if (!tip.hidden) show(cell(document.activeElement));
  });
  wrap.append(grid, tip);
  return wrap;
}

export function paintYearPixels(wrap: HTMLElement, month: YearMonth, mode: YearMode, today: Day) {
  const grid = wrap.querySelector<HTMLElement>(".cn-heat")!;
  const signature = `${mode}|${today}|${month.days.join(",")}|${month.moods.join(",")}`;
  if (grid.dataset.signature === signature) return;
  grid.dataset.signature = signature;
  grid.classList.toggle("is-mood", mode === "humeur");
  const tip = wrap.querySelector<HTMLElement>(".cn-year-tip")!;
  const cells = [...grid.querySelectorAll<HTMLButtonElement>(".cn-heat-day")];
  for (const [index, cell] of cells.entries()) {
    const n = month.days[index]!;
    const mood = month.moods[index] ?? 0;
    cell.dataset.level = n < 2 ? String(n) : n < 4 ? "2" : "3";
    cell.dataset.mood = String(mood);
    const isToday = cell.dataset.open === today;
    cell.classList.toggle("is-today", isToday);
    if (isToday) cell.setAttribute("aria-current", "date");
    else cell.removeAttribute("aria-current");
    const d = parseDay(cell.dataset.open!);
    const day = weekday.format(d), when = date.format(d);
    const details = [pages.nombreEntrees(n), mood ? pages.humeurDate(moodName(mood)) : ""].filter(Boolean).join(" · ");
    cell.dataset.detail = `${day} ${when} · ${details}`;
    cell.setAttribute("aria-label", `${pages.ouvrirJour(day, when)} · ${details}`);
    if (tip.dataset.day === cell.dataset.open) tip.textContent = cell.dataset.detail;
  }
}
