import { dayKey, parseDay } from "./model.ts";
import type { View } from "./view.ts";

export function validDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && dayKey(parseDay(value)) === value;
}
export function readRoute(url: URL, today: string): { view: View; cur: string; col: string | null } {
  const page = url.searchParams.get("page");
  const period = /^(day|week|month|year):(.+)$/.exec(page ?? "");
  if (period && validDay(period[2]!)) return { view: period[1] as View, cur: period[2]!, col: null };
  if (page && !page.includes(":")) return { view: "collections", cur: today, col: page };
  const vue = url.searchParams.get("vue");
  const day = url.searchParams.get("date") ?? "";
  return {
    view:
      vue === "jour"
        ? "day"
        : vue === "mois"
          ? "month"
          : vue === "annee"
            ? "year"
            : vue === "collections"
              ? "collections"
              : "week",
    cur: validDay(day) ? day : today,
    col: url.searchParams.get("collection"),
  };
}

export function pageHistory(restore: (url: URL) => void) {
  const back = document.querySelector<HTMLButtonElement>("#cn-back")!;
  const forward = document.querySelector<HTMLButtonElement>("#cn-forward")!;
  const session: string = history.state?.carnetSession ?? crypto.randomUUID?.() ?? String(performance.timeOrigin);
  let index: number = history.state?.carnetIndex ?? 0;
  const storageKey = "carnet/nav/" + session;
  let end = index;
  try {
    end = Math.max(index, Number(sessionStorage.getItem(storageKey)) || 0);
  } catch {
    /* privé */
  }
  let last = "";
  // Certains cadres intégrés interdisent pushState. Leur historique reste utilisable en mémoire.
  const local = new Map<number, URL>();
  let embedded = false;
  function step(by: number) {
    if (!embedded) return history.go(by);
    const url = local.get(index + by);
    if (!url) return;
    index += by;
    last = "";
    restore(url);
  }
  back.onclick = () => step(-1);
  forward.onclick = () => step(1);
  addEventListener("keydown", (ev) => {
    if (ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ["ArrowLeft", "ArrowRight"].includes(ev.key)) {
      ev.preventDefault();
      (ev.key === "ArrowLeft" ? back : forward).click();
    }
  });
  addEventListener("popstate", () => {
    index = history.state?.carnetIndex ?? 0;
    last = "";
    restore(new URL(location.href));
  });
  return (view: View, cur: string, col: string | null) => {
    const next = view === "collections" ? (col ?? "cle") : view + ":" + cur;
    if (last === next) return false;
    const url = new URL(location.href);
    url.searchParams.delete("vue");
    url.searchParams.delete("date");
    url.searchParams.delete("collection");
    url.searchParams.set("page", next);
    if (last) {
      end = ++index;
      try {
        sessionStorage.setItem(storageKey, String(end));
      } catch {
        /* privé */
      }
    }
    const state = { ...history.state, carnetSession: session, carnetIndex: index };
    local.set(index, url);
    if (!embedded) {
      try {
        if (last) history.pushState(state, "", url);
        else history.replaceState(state, "", url);
      } catch {
        embedded = true;
      }
    }
    last = next;
    back.disabled = index === 0;
    forward.disabled = index >= end;
    return true;
  };
}
