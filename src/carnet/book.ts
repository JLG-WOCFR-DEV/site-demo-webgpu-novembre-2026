import { arrowGroup } from "./arrows.ts";
import { el } from "./dom.ts";
import { navigation, pages } from "./textes.ts";
import type { Theme } from "./themes.ts";

const months = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const shortMonths = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

/** La proportion de feuillets déjà parcourus, calculée sur la date civile du carnet. */
export function bookProgress(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  // Date.UTC traite les années 0–99 comme 1900–1999.
  const cursor = new Date(0);
  cursor.setUTCFullYear(year!, month! - 1, date);
  const start = new Date(cursor);
  start.setUTCMonth(0, 1);
  const end = new Date(start);
  end.setUTCFullYear(year! + 1);
  return (cursor.getTime() - start.getTime()) / (end.getTime() - start.getTime() - 86_400_000);
}

export function bindBook(
  nav: HTMLElement,
  spread: HTMLElement,
  theme: (month: string) => Theme | null,
  open: (day: string) => void,
) {
  const edges = [...spread.querySelectorAll<HTMLElement>(".cn-page-edge")];
  const buttons = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(2024, i, 1));
    const label = months.format(date);
    const button = el("button", "cn-month-tab");
    button.type = "button";
    for (const [kind, text] of [["full", label], ["short", shortMonths.format(date)]]) {
      const span = el("span", `cn-month-${kind}`, text);
      span.setAttribute("aria-hidden", "true");
      button.append(span);
    }
    button.addEventListener("click", () => {
      if (button.dataset.monthTarget) open(`${button.dataset.monthTarget}-01`);
    });
    nav.append(button);
    return { button, label, month: String(i + 1).padStart(2, "0") };
  });
  const arrows = arrowGroup(nav, "button");
  let previousDay = "";
  return (day: string, visible: boolean) => {
    nav.hidden = !visible;
    for (const edge of edges) edge.hidden = !visible;
    if (!visible) return;
    const year = day.slice(0, 4);
    if (day !== previousDay) {
      const progress = bookProgress(day);
      spread.style.setProperty("--cn-leaves-before", `${3 + 9 * progress}px`);
      spread.style.setProperty("--cn-leaves-after", `${12 - 9 * progress}px`);
      nav.setAttribute("aria-label", navigation.moisDeLAnnee(year));
    }
    for (const { button, label, month } of buttons) {
      const id = `${year}-${month}`;
      const tint = theme(id)?.a ?? "var(--line)";
      if (button.style.getPropertyValue("--tab-tint") !== tint) button.style.setProperty("--tab-tint", tint);
      if (button.dataset.monthTarget !== id) {
        button.dataset.monthTarget = id;
        button.setAttribute("aria-label", pages.ouvrirMois(label, year));
      }
      if (day !== previousDay) {
        if (id === day.slice(0, 7)) button.setAttribute("aria-current", "date");
        else button.removeAttribute("aria-current");
      }
    }
    if (day !== previousDay && !nav.contains(document.activeElement)) {
      arrows.refresh();
      const current = buttons.find(({ month }) => month === day.slice(5, 7))!.button;
      const link = current.getBoundingClientRect();
      const rail = nav.getBoundingClientRect();
      // Ajuste uniquement le rail mobile, sans déplacer verticalement la page.
      if (link.left < rail.left) nav.scrollLeft += link.left - rail.left - 3;
      else if (link.right > rail.right) nav.scrollLeft += link.right - rail.right + 3;
    }
    previousDay = day;
  };
}
