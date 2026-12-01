import type { Core, Entry, Kind, SearchFilter, State } from "./core.ts";
import { el } from "./dom.ts";
import { addDays, parseDay, today } from "./model.ts";
import { validDay } from "./page-route.ts";
import { commun, pageNav as words, recherche } from "./textes.ts";

const folded = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
const dateWord = (s: string) => folded(s).replace(/\.$/, "");
function frenchDateNames(part: "month" | "weekday", dates: Date[]) {
  const names = new Map<string, number>();
  for (const style of ["long", "short"] as const) {
    const format = new Intl.DateTimeFormat("fr-FR", { [part]: style, timeZone: "UTC" });
    dates.forEach((date, index) => names.set(dateWord(format.format(date)), index));
  }
  return names;
}
const months = frenchDateNames("month", Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2024, i, 1))));
const weekdays = frenchDateNames("weekday", Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 7 + i))));
const pageSize = 50;
const snippetLength = 120;
const graphemeSegmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("fr", { granularity: "grapheme" }) : null;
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
function checkedDay(year: string, month: string, day: string) {
  const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return validDay(key) ? key : null;
}
export function naturalDay(raw: string, day = today()) {
  const text = folded(raw).replaceAll("’", "'").replace(/\s+/g, " ");
  if (validDay(text)) return text;
  const numeric = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (numeric) return checkedDay(numeric[3]!, numeric[2]!, numeric[1]!);
  const written = /^(?:([a-z]+\.?),? )?(1er|\d{1,2}) ([a-z]+\.?) (\d{4})$/.exec(text);
  if (written) {
    const [, weekday, date, month, year] = written;
    const monthIndex = months.get(dateWord(month!));
    if (monthIndex === undefined) return null;
    const key = checkedDay(year!, String(monthIndex + 1), date!.replace(/er$/, ""));
    if (key && weekday && weekdays.get(dateWord(weekday)) !== parseDay(key).getDay()) return null;
    return key;
  }
  if (text === "aujourd'hui" || text === "aujourdhui") return day;
  if (text === "hier") return addDays(day, -1);
  if (/^avant[- ]hier$/.test(text)) return addDays(day, -2);
  if (text === "demain") return addDays(day, 1);
  if (/^apres[- ]demain$/.test(text)) return addDays(day, 2);
  const weekday = words.jours.indexOf(text.replace(/ (?:prochain|dernier)$/, ""));
  if (weekday >= 0) {
    const current = parseDay(day).getDay();
    if (text.endsWith(" dernier")) return addDays(day, -((current - weekday + 7) % 7 || 7));
    return addDays(day, (weekday - current + 7) % 7 || 7);
  }
  return null;
}
function marked(text: string, ranges: [number, number][]) {
  const firstMatch = ranges[0]?.[0] ?? 0;
  let start = 0;
  let end = text.length;
  if (text.length > snippetLength) {
    // Garder le début du premier passage trouvé et du contexte de chaque côté.
    const graphemes = graphemeSegmenter?.segment(text);
    const boundary = (index: number) => graphemes?.containing(index)?.index
      ?? (/[\uDC00-\uDFFF]/u.test(text[index] ?? "") ? index - 1 : index);
    const offset = Math.min(Math.max(0, firstMatch - 32), text.length - snippetLength);
    start = boundary(offset);
    end = boundary(Math.max(start + snippetLength, firstMatch));
    if (end <= firstMatch) {
      const match = graphemes?.containing(firstMatch);
      end = match ? match.index + match.segment.length : boundary(firstMatch + 2);
    }
  }
  const frag = document.createDocumentFragment();
  if (start > 0) frag.append("… ");
  let at = start;
  for (const [a, b] of ranges) {
    if (b <= start) continue;
    if (a >= end) break;
    const from = Math.max(a, start);
    const to = Math.min(b, end);
    frag.append(text.slice(at, from), el("mark", "", text.slice(from, to)));
    at = to;
  }
  frag.append(text.slice(at, end));
  if (end < text.length) frag.append(" …");
  return frag;
}
export type SearchResume = {
  query: string;
  filter: Omit<SearchFilter, "after">;
  filtersOpen: boolean;
  collectionName?: string;
  index: number;
  result: string;
  recent: string[];
};
type Hooks = {
  page(id: string): void;
  day(date: string): void;
  entry(entry: Entry): void;
  create(): void;
  backup(): void;
  rememberSearch(state: SearchResume): void;
  where(entry: Entry, pages: Map<string, string>): string;
};
type Result = { key: string; name: string; run(): void; keepOpen?: boolean; where?: string; ranges?: [number, number][] };
export function palette(core: Core, anchor: HTMLElement, hooks: Hooks, resume?: SearchResume) {
  const pages = new Map(core.collections().map((p) => [p.id, p.name]));
  const recent = resume?.recent ?? recents();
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
  const summary = el("summary", "", words.filtres);
  filters.append(summary);
  const clear = el("button", "cn-btn cn-search-clear", recherche.effacerFiltres);
  clear.type = "button";
  status.id = "cn-search-status";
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
  const priority = field(recherche.prioritaires, el("input"));
  priority.type = "checkbox";
  const pager = el("div", "cn-search-pager");
  const previous = el("button", "cn-btn", recherche.precedents);
  const next = el("button", "cn-btn", recherche.suivants);
  for (const button of [previous, next]) {
    button.type = "button";
    button.setAttribute("aria-controls", list.id);
  }
  previous.setAttribute("aria-keyshortcuts", "PageUp");
  next.setAttribute("aria-keyshortcuts", "PageDown");
  pager.append(previous, next);
  panel.append(q, filters, clear, status, list, pager);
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
    {
      key: "cmd:open-tasks", name: recherche.tachesOuvertes, keepOpen: true,
      run() {
        q.value = "";
        state.value = "open";
        filters.open = true;
        run();
        q.focus();
      },
    },
  ];
  let query = "";
  let filter: SearchFilter = {};
  let hasMore = false;
  let pageIndex = 0;
  let ordered: Result[] = [];
  const results = new Map<string, Result>();
  function readBatch() {
    const hits = core.searchFiltered(query, filter, pageSize + 1);
    hasMore = hits.length > pageSize;
    const added: Result[] = [];
    for (const hit of hits.slice(0, pageSize)) {
      const item = entryItem(hit, hit.ranges);
      if (!results.has(item.key)) added.push(item);
      results.set(item.key, item);
    }
    const last = hits[pageSize - 1];
    if (last) filter.after = [last.sortTime, last.id];
    return added;
  }
  function run(index = 0) {
    query = q.value.trim();
    const needle = folded(query);
    filter = {};
    results.clear();
    state.disabled = kind.value === "note" || kind.value === "event";
    if (state.disabled) state.value = "";
    if (priority.checked) filter.priority = true;
    if (kind.value) filter.kind = kind.value as Kind;
    if (state.value) filter.state = state.value as State;
    if (page.value) filter.page = page.value;
    if (from.value) filter.from = from.value;
    if (to.value) filter.to = to.value;
    const put = (item: Result) => results.set(item.key, item);
    const count = Object.keys(filter).length;
    clear.hidden = count === 0;
    summary.textContent = count ? recherche.filtresActifs(count) : words.filtres;
    const inverted = from.valueAsNumber > to.valueAsNumber;
    for (const date of [from, to]) {
      if (inverted) {
        date.setAttribute("aria-invalid", "true");
        date.setAttribute("aria-describedby", status.id);
      } else {
        date.removeAttribute("aria-invalid");
        date.removeAttribute("aria-describedby");
      }
    }
    if (inverted) {
      ordered = [];
      hasMore = false;
      showPage(0);
      status.textContent = recherche.datesInversees;
      return;
    }
    if (!count) {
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
    readBatch();
    const rank = (key: string) => {
      if (query && key.startsWith("day:")) return -1;
      const i = recent.indexOf(key);
      return i < 0 ? Infinity : i;
    };
    ordered = [...results.values()].sort((a, b) => rank(a.key) - rank(b.key));
    showPage(index);
  }
  function showPage(index: number) {
    const end = (index + 1) * pageSize;
    while (ordered.length < end && hasMore) {
      // La première page privilégie les choix récents. Les suivantes continuent dans l’ordre de l’index.
      ordered.push(...readBatch());
    }
    pageIndex = Math.min(index, Math.max(0, Math.ceil(ordered.length / pageSize) - 1));
    const start = pageIndex * pageSize;
    const shown = ordered.slice(start, start + pageSize);
    previous.disabled = pageIndex === 0;
    next.disabled = start + shown.length === ordered.length && !hasMore;
    pager.hidden = previous.disabled && next.disabled;
    list.replaceChildren();
    list.scrollTop = 0;
    status.textContent = !pager.hidden
      ? recherche.plageResultats(start + 1, start + shown.length)
      : shown.length ? recherche.nombreResultats(shown.length)
      : clear.hidden ? recherche.rienTrouve : recherche.aucunAvecFiltres;
    for (const r of shown) {
      const hit = el("button", "cn-move-item cn-hit");
      hit.type = "button";
      hit.setAttribute("role", "option");
      hit.setAttribute("aria-selected", "false");
      hit.dataset.result = r.key;
      const what = el("span", "cn-hit-text");
      if (r.key.startsWith("entry:")) what.append(marked(r.name, r.ranges ?? []));
      else what.textContent = r.name;
      hit.append(what);
      if (r.where) hit.append(el("span", "cn-hit-where", r.where));
      hit.onclick = () => {
        if (!r.key.startsWith("cmd:")) {
          const { after: _cursor, ...criteria } = filter;
          hooks.rememberSearch({
            query: q.value,
            filter: criteria,
            filtersOpen: filters.open,
            collectionName: page.selectedOptions[0]?.text,
            index: pageIndex,
            result: r.key,
            recent,
          });
        }
        if (!r.keepOpen) close();
        r.run();
        rememberResult(r.key);
      };
      list.append(hit);
    }
  }
  function turnPage(direction: number) {
    showPage(pageIndex + direction);
    (list.querySelector<HTMLButtonElement>("button") ?? q).focus();
  }
  panel.addEventListener("keydown", (ev) => {
    if (ev.target !== q && !list.contains(ev.target as Node)) return;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing) return;
    const button = ev.key === "PageDown" ? next : ev.key === "PageUp" ? previous : null;
    if (button && !button.disabled) {
      ev.preventDefault();
      button.click();
    }
  });
  previous.onclick = () => turnPage(-1);
  next.onclick = () => turnPage(1);
  q.oninput = () => run();
  filters.onchange = () => run();
  clear.onclick = () => {
    for (const control of [kind, state, page, from, to]) control.value = "";
    priority.checked = false;
    run();
    q.focus();
  };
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
      ((hit?.nextElementSibling as HTMLElement | null) ?? (next.disabled ? null : next))?.focus();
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
  if (resume) {
    const saved = resume.filter;
    q.value = resume.query;
    filters.open = resume.filtersOpen;
    kind.value = saved.kind ?? "";
    state.value = saved.state ?? "";
    if (saved.page && !pages.has(saved.page)) {
      page.add(new Option(resume.collectionName ?? saved.page, saved.page));
    }
    page.value = saved.page ?? "";
    from.value = saved.from ?? "";
    to.value = saved.to ?? "";
    priority.checked = saved.priority ?? false;
  }
  run(resume?.index);
  const selected = resume && list.querySelector<HTMLButtonElement>(`[data-result="${CSS.escape(resume.result)}"]`);
  (selected || q).focus();
  addEventListener("pointerdown", outside, true);
  addEventListener("keydown", escape, true);
}
