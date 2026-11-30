import type { Core, Entry, Kind, SearchFilter, State } from "./core.ts";
import { el } from "./dom.ts";
import { addDays, parseDay, today } from "./model.ts";
import { validDay } from "./page-route.ts";
import { commun, pageNav as words, recherche } from "./textes.ts";

const folded = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
const recentKey = "carnet.palette.recent";
function recents(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
export function rememberResult(key: string) {
  try {
    localStorage.setItem(recentKey, JSON.stringify([key, ...recents().filter((k) => k !== key)].slice(0, 12)));
  } catch {
    /* privé */
  }
}
export function naturalDay(raw: string, day = today()) {
  if (validDay(raw)) return raw;
  const text = folded(raw).replaceAll("’", "'");
  if (text === "aujourd'hui" || text === "aujourdhui") return day;
  if (text === "demain") return addDays(day, 1);
  const weekday = words.jours.indexOf(text.replace(/ prochain$/, ""));
  if (weekday >= 0) return addDays(day, (weekday - parseDay(day).getDay() + 7) % 7 || 7);
  return null;
}
function marked(text: string, ranges: [number, number][]) {
  const frag = document.createDocumentFragment();
  let at = 0;
  for (const [a, b] of ranges) {
    frag.append(text.slice(at, a), el("mark", "", text.slice(a, b)));
    at = b;
  }
  frag.append(text.slice(at));
  return frag;
}
type Hooks = {
  page(id: string): void;
  day(date: string): void;
  entry(entry: Entry): void;
  create(): void;
  backup(): void;
  where(entry: Entry, pages: Map<string, string>): string;
};
type Result = { key: string; name: string; run(): void; where?: string; ranges?: [number, number][] };
export function palette(core: Core, anchor: HTMLElement, hooks: Hooks) {
  const pages = new Map(core.collections().map((p) => [p.id, p.name]));
  const recent = recents();
  const panel = el("div", "cn-move cn-wxpanel cn-searchpanel");
  panel.setAttribute("role", "dialog");
  panel.ariaLabel = recherche.rechercherDansLeCarnet;
  panel.dataset.glIgnore = "";
  const q = el("input", "cn-search-input");
  q.type = "search";
  q.placeholder = words.palette;
  q.autocomplete = "off";
  q.ariaLabel = recherche.rechercherDansLeCarnet;
  q.setAttribute("aria-controls", "cn-search-results");
  const list = el("div", "cn-wx-results cn-search-results");
  list.id = "cn-search-results";
  list.setAttribute("role", "listbox");
  list.ariaLabel = recherche.resultats;
  const status = el("p", "cn-wx-intro");
  status.setAttribute("aria-live", "polite");
  const filters = el("details", "cn-search-filters");
  filters.append(el("summary", "", words.filtres));
  function field<T extends HTMLElement>(label: string, control: T) {
    const node = el("label", "", label);
    control.ariaLabel = label;
    node.append(control);
    filters.append(node);
    return control;
  }
  function select(label: string, choices: Iterable<[string, string]>) {
    const control = el("select");
    control.add(new Option(words.tous, ""));
    for (const [value, name] of choices) control.add(new Option(name, value));
    return field(label, control);
  }
  const kind = select(words.type, Object.entries(words.kinds));
  const state = select(words.etat, Object.entries(words.states));
  const page = select(words.page, pages);
  const from = field(words.depuis, el("input")),
    to = field(words.jusque, el("input"));
  from.type = to.type = "date";
  panel.append(q, filters, status, list);
  const pageItem = (id: string, name: string): Result => ({ key: "page:" + id, name, run: () => hooks.page(id) });
  const dayItem = (day: string): Result => ({
    key: "day:" + day,
    name: new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" }).format(parseDay(day)),
    run: () => hooks.day(day),
  });
  const entryItem = (e: Entry, ranges?: [number, number][]): Result => ({
    key: "entry:" + e.id,
    name: e.text,
    where: hooks.where(e, pages),
    ranges,
    run: () => hooks.entry(e),
  });
  const actions: Result[] = [
    { key: "cmd:new", name: words.nouvelle, run: hooks.create },
    { key: "cmd:export", name: commun.exporter, run: hooks.backup },
  ];
  function run() {
    const query = q.value.trim(),
      needle = folded(query);
    const filter: SearchFilter = {};
    if (kind.value) filter.kind = kind.value as Kind;
    if (state.value) filter.state = state.value as State;
    if (page.value) filter.page = page.value;
    if (from.value) filter.from = from.value;
    if (to.value) filter.to = to.value;
    const results = new Map<string, Result>();
    const put = (item: Result) => results.set(item.key, item);
    if (!Object.keys(filter).length) {
      const day = naturalDay(query);
      if (day) put(dayItem(day));
      if (!query)
        for (const key of recent) {
          const [type, id] = key.split(":");
          if (type === "day" && id && validDay(id)) put(dayItem(id));
          if (type === "entry" && id) {
            const e = core.get(id);
            if (
              e &&
              e.deletedAt == null &&
              (!e.place.scope.startsWith("collection:") || pages.has(e.place.scope.slice(11)))
            )
              put(entryItem(e));
          }
        }
      for (const item of actions) if (folded(item.name).includes(needle)) put(item);
      for (const [id, name] of pages) if (folded(name).includes(needle)) put(pageItem(id, name));
    }
    for (const h of core.searchFiltered(query, filter, 50)) put(entryItem(h, h.ranges));
    const rank = (key: string) => {
      const i = recent.indexOf(key);
      return i < 0 ? Infinity : i;
    };
    const shown = [...results.values()].sort((a, b) => rank(a.key) - rank(b.key)).slice(0, 50);
    list.replaceChildren();
    status.textContent =
      shown.length === 50
        ? recherche.limiteResultats
        : shown.length
          ? recherche.nombreResultats(shown.length)
          : recherche.rienTrouve;
    for (const r of shown) {
      const hit = el("button", "cn-move-item cn-hit");
      hit.type = "button";
      hit.setAttribute("role", "option");
      hit.setAttribute("aria-selected", "false");
      hit.dataset.result = r.key;
      const what = el("span", "cn-hit-text");
      what.append(marked(r.name, r.ranges ?? []));
      hit.append(what);
      if (r.where) hit.append(el("span", "cn-hit-where", r.where));
      hit.onclick = () => {
        close();
        r.run();
        rememberResult(r.key);
      };
      list.append(hit);
    }
  }
  q.oninput = run;
  filters.onchange = run;
  q.onkeydown = (ev) => {
    const first = list.querySelector<HTMLButtonElement>("button");
    if (ev.key === "Enter") {
      ev.preventDefault();
      first?.click();
    }
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      first?.focus();
    }
  };
  list.onkeydown = (ev) => {
    const hit = document.activeElement;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      (hit?.nextElementSibling as HTMLElement)?.focus();
    }
    if (ev.key === "ArrowUp") {
      ev.preventDefault();
      ((hit?.previousElementSibling as HTMLElement) ?? q).focus();
    }
  };
  const origin = document.activeElement as HTMLElement | null;
  function outside(ev: PointerEvent) {
    if (!panel.contains(ev.target as Node) && ev.target !== anchor) close();
  }
  function escape(ev: KeyboardEvent) {
    if (ev.key === "Escape") {
      ev.preventDefault();
      close();
      (origin?.offsetWidth ? origin : anchor)?.focus();
    }
  }
  function close() {
    panel.remove();
    removeEventListener("pointerdown", outside, true);
    removeEventListener("keydown", escape, true);
  }
  document.body.append(panel);
  run();
  q.focus();
  addEventListener("pointerdown", outside, true);
  addEventListener("keydown", escape, true);
}
