import type { CalendarDay, Day, MonthView } from "./core.ts";
import { el } from "./dom.ts";
import { addDays, parseDay, weekStart } from "./model.ts";
import { moodName } from "./mood.ts";
import { paletteStyle, stickerById, stickerSvg } from "./stickers.ts";
import { pages } from "./textes.ts";
import type { RenderCtx } from "./view.ts";
import { describe, skyIcon } from "./weather.ts";

const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long" });
const weekdayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const offsets: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function buttons(grid: HTMLTableElement) {
  return [...grid.querySelectorAll<HTMLButtonElement>(".cn-cal-cell button")];
}

function rove(grid: HTMLTableElement, current: HTMLButtonElement) {
  for (const button of buttons(grid)) button.tabIndex = button === current ? 0 : -1;
}

function buildGrid(mv: MonthView, selected: Day) {
  const first = mv.calendar[0]!.day;
  const last = mv.calendar[mv.calendar.length - 1]!.day;
  const monday = weekStart(first);
  const grid = el("table", "cn-cal-log cn-cal-grid");
  grid.setAttribute("role", "grid");
  grid.createCaption().className = "sr-only";
  grid.caption!.textContent = month.format(parseDay(first));
  const head = grid.createTHead().insertRow();
  for (let i = 0; i < 7; i++) {
    const d = parseDay(addDays(monday, i));
    const th = el("th", undefined, weekdayShort.format(d));
    th.scope = "col";
    th.setAttribute("aria-label", weekday.format(d));
    head.append(th);
  }
  const body = grid.createTBody();
  for (let week = monday; week <= last; week = addDays(week, 7)) {
    const row = body.insertRow();
    for (let i = 0; i < 7; i++) {
      const day = addDays(week, i);
      const cell = row.insertCell();
      cell.className = "cn-cal-cell";
      cell.classList.toggle("is-weekend", i > 4);
      cell.classList.toggle("is-outside", day < first || day > last);
      const button = el("button", "cn-cal-grid-day");
      button.type = "button";
      button.dataset.open = day;
      button.toggleAttribute("data-in-month", day >= first && day <= last);
      button.tabIndex = day === selected ? 0 : -1;
      const head = el("span", "cn-cal-grid-date");
      head.append(el("b", undefined, String(parseDay(day).getDate())), el("span", "cn-cal-grid-icons"));
      button.append(head, el("span", "cn-cal-previews"));
      cell.append(button);
    }
  }
  if (!buttons(grid).some(button => button.tabIndex === 0)) {
    grid.querySelector<HTMLButtonElement>("[data-in-month]")!.tabIndex = 0;
  }

  grid.addEventListener("focusin", event => {
    if (event.target instanceof HTMLButtonElement) rove(grid, event.target);
  });
  grid.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const days = buttons(grid), index = days.indexOf(target);
    const offset = offsets[event.key];
    const next = event.key === "Home" ? index - index % 7
      : event.key === "End" ? index - index % 7 + 6
      : offset === undefined ? undefined : index + offset;
    if (next === undefined) return;
    event.preventDefault();
    days[next]?.focus();
  });
  return grid;
}

function paintDay(button: HTMLButtonElement, day: Day, data: CalendarDay | undefined, ctx: RenderCtx) {
  if (day === ctx.now) button.setAttribute("aria-current", "date");
  else button.removeAttribute("aria-current");
  const d = parseDay(day);
  const count = data?.count ?? 0;
  const label = pages.ouvrirJourCalendrier(weekday.format(d), date.format(d), count ? pages.entreesDuJour(count) : "");
  const mood = data && day <= ctx.now ? ctx.core.mood(day) : 0;
  const weather = data && ctx.weather?.(day);
  const sky = weather ? describe(weather.code) : undefined;
  const sticker = data && ctx.calendarSticker?.(day);
  const stickerName = sticker ? stickerById.get(sticker.sticker)?.name : undefined;
  const weatherName = sky ? sky.label + (weather && weather.forecast ? pages.prevision : "") : "";
  const icons = button.querySelector<HTMLElement>(".cn-cal-grid-icons")!;
  const iconSignature = JSON.stringify([mood, sky?.sky, sticker?.sticker, sticker?.tint]);
  if (icons.dataset.signature !== iconSignature) {
    icons.dataset.signature = iconSignature;
    icons.replaceChildren();
    if (mood) {
      const dot = el("span", "cn-cal-grid-mood");
      dot.style.backgroundColor = `var(--mood-${mood})`;
      icons.append(dot);
    }
    if (sky) {
      const symbol = el("span", "cn-cal-grid-weather");
      symbol.innerHTML = skyIcon(sky.sky);
      icons.append(symbol);
    }
    if (sticker && stickerName) {
      const thumbnail = el("span", "cn-cal-grid-sticker");
      thumbnail.style.cssText = paletteStyle(sticker.tint);
      thumbnail.innerHTML = stickerSvg(sticker.sticker);
      icons.append(thumbnail);
    }
  }
  icons.title = [moodName(mood), weatherName, stickerName].filter(Boolean).join(" · ");

  const previews = data?.previews ?? [];
  const descriptions = previews.map(line => [line.time, line.text].filter(Boolean).join(" "));
  const rest = count - previews.length;
  const holder = button.querySelector<HTMLElement>(".cn-cal-previews")!;
  const signature = JSON.stringify([previews, rest]);
  if (holder.dataset.signature !== signature) {
    holder.dataset.signature = signature;
    const rows = previews.map((line, index) => {
      const preview = el("span", "cn-cal-preview");
      preview.title = descriptions[index]!;
      if (!line.entryId) preview.classList.add("is-pencil");
      if (line.time) preview.append(el("span", "cn-cal-preview-time", line.time));
      const text = el("span", "cn-cal-preview-text", line.text);
      text.dataset.glText = "";
      if (line.entryId) {
        text.dataset.calEntry = line.entryId;
        text.dataset.glMorphId = `c:e:${line.entryId}`;
      }
      preview.append(text);
      return preview;
    });
    holder.replaceChildren(...rows);
    if (rest > 0) holder.append(el("span", "cn-cal-grid-more", `+${rest}`));
  }
  button.setAttribute("aria-label", [label, icons.title, ...descriptions].filter(Boolean).join(" · "));
}

export function monthGrid(section: HTMLElement, mv: MonthView, ctx: RenderCtx, selected: Day) {
  let grid = section.querySelector<HTMLTableElement>(":scope > .cn-cal-grid");
  if (!grid) {
    grid = buildGrid(mv, selected);
    section.append(grid);
  }
  const calendar = new Map(mv.calendar.map(day => [day.day, day]));
  for (const button of buttons(grid)) {
    const day = button.dataset.open!;
    paintDay(button, day, calendar.get(day), ctx);
  }
}
