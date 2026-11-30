import {
  createGridFocus,
  createResize,
  createSpans,
  createTransfer,
  createVirtualizer,
  type GridCell,
  type ResizeDraft,
  type ResizeBox,
  type SpansDraft,
  type TransferDraft,
  type Span,
} from "@ui-sdk/core";
import { createStore } from "../../node_modules/@ui-sdk/core/dist/foundation/kernel/store.js";
import { bases as w } from "./textes.ts";
import { el } from "./dom.ts";
import { addDays, weekStart } from "./model.ts";
import { action } from "./database-form.ts";
import {
  display,
  systemBase,
  type DbField,
  type DbRow,
  type DbView,
  type DbResult,
  type Cell,
} from "./database-types.ts";
import { mediaUrl } from "./media.ts";
import { paletteStyle, stickerById, stickerSvg } from "./stickers.ts";

export type Surface = {
  base: string;
  view: DbView;
  fields: DbField[];
  date?: DbField;
  group?: DbField;
  anchor: string;
  total: number;
  fetch: (offset: number, limit: number) => DbResult;
  edit: (r: DbRow, f?: DbField) => void;
  change: (r: DbRow, f: DbField, v: Cell) => boolean;
  width: (key: string, n: number) => boolean;
  label: (r: DbRow, f: DbField) => string;
  cleanup: (fn: () => void) => void;
};
type DrawRow = (host: HTMLElement, index: number, dispose: (f: () => void) => void) => void;
/** Garde le DOM proportionnel à la fenêtre et libère les liaisons des lignes sorties. */
function windowed(
  scroll: HTMLElement,
  count: number,
  height: number,
  draw: DrawRow,
  s: Surface,
  virtual = count > 200,
) {
  const box = el("div", "db-body");
  scroll.append(box);
  const mounted = new Map<number, { node: HTMLElement; clean: (() => void)[] }>();
  const virtualizer = virtual ? createVirtualizer({ count: () => count, estimate: () => height, overscan: 3 }) : null;
  if (virtualizer) {
    scroll.classList.add("db-window");
    box.style.position = "relative";
  }
  function render() {
    const items = virtualizer?.items() ?? Array.from({ length: count }, (_, index) => ({ index, start: 0 }));
    if (virtualizer) box.style.height = virtualizer.size() + "px";
    const wanted = new Set(items.map((i) => i.index));
    for (const [i, m] of mounted)
      if (!wanted.has(i)) {
        m.clean.forEach((f) => f());
        m.node.remove();
        mounted.delete(i);
      }
    for (const { index, start } of items) {
      let m = mounted.get(index);
      if (!m) {
        m = { node: el("div", "db-line"), clean: [] };
        mounted.set(index, m);
        m.node.dataset.index = String(index);
        box.append(m.node);
        draw(m.node, index, (f) => m!.clean.push(f));
      }
      if (virtualizer)
        Object.assign(m.node.style, { position: "absolute", top: start + "px", height: height + "px", width: "100%" });
    }
  }
  if (virtualizer) {
    s.cleanup(virtualizer.subscribe(render));
    s.cleanup(virtualizer.connect(scroll));
  }
  render();
  s.cleanup(() => {
    for (const m of mounted.values()) m.clean.forEach((fn) => fn());
  });
  return (i: number) => virtualizer?.scrollToIndex(i);
}
const readOnly = (s: Surface, f: DbField) =>
  (systemBase(s.base) && ["title", "day"].includes(f.id)) ||
  ["created", "modified", "formula", "person"].includes(f.kind);
function table(root: HTMLElement, s: Surface) {
  const grid = el("div", "db-scroll db-grid");
  grid.setAttribute("role", "grid");
  grid.ariaLabel = s.view.name;
  grid.setAttribute("aria-rowcount", String(s.total + 1));
  grid.setAttribute("aria-colcount", String(s.fields.length));
  root.append(grid);
  const header = el("div", "db-grid-row db-head");
  header.setAttribute("role", "row");
  grid.append(header);
  const boxes = Object.fromEntries(
    s.fields.map((f) => [
      f.id,
      { x: 0, y: 0, width: s.view.widths[f.id] ?? (f.id === "title" ? 210 : 150), height: 38 },
    ]),
  );
  const store = createStore({ active: null as GridCell | null, draft: null as ResizeDraft | null, boxes }, []);
  const resize = createResize(
    { store, onDestroy: s.cleanup },
    {
      boxes: (state) => state.boxes,
      draft: "draft",
      min: () => ({ width: 64, height: 38 }),
      max: () => ({ width: 800, height: 38 }),
      set: (values: Record<string, ResizeBox>) => {
        const f = s.fields.find((p) => values[p.id]!.width !== boxes[p.id]!.width);
        return !!f && s.width(f.id, Math.round(values[f.id]!.width));
      },
    },
  );
  const size = () =>
    grid.style.setProperty("--db-cols", s.fields.map((f) => resize.box(store.get(), f.id).width + "px").join(" "));
  size();
  s.cleanup(store.subscribe(size));
  for (const f of s.fields) {
    const h = el("div", "db-column");
    h.setAttribute("role", "columnheader");
    h.append(el("span", "", f.name));
    const grip = el("button", "db-resize");
    grip.type = "button";
    grip.ariaLabel = w.width(f.name);
    grip.onpointerdown = (e) => resize.pointerdown(e, f.id, "e", grip);
    grip.onkeydown = (e) => resize.keydown(e, f.id, "e");
    h.append(grip);
    header.append(h);
  }
  let reveal: ((i: number) => void) | undefined;
  const focus = createGridFocus(
    { store, parts: () => [], options: () => ({}) },
    {
      key: "active",
      rows: () => s.total,
      cols: () => s.fields.length,
      reveal: (c) => reveal?.(c.row),
      onMove: (cell) => {
        grid.querySelector('[role=gridcell][tabindex="0"]')?.setAttribute("tabindex", "-1");
        grid.querySelector(`[data-r="${cell.row}"][data-c="${cell.col}"]`)?.setAttribute("tabindex", "0");
      },
    },
  );
  let first = -1,
    page: DbRow[] = [];
  reveal = windowed(
    grid,
    s.total,
    40,
    (line, i, off) => {
      if (i < first || i >= first + page.length) {
        first = Math.floor(i / 64) * 64;
        page = s.fetch(first, 64).rows;
      }
      const r = page[i - first];
      if (!r) return;
      line.classList.add("db-grid-row");
      line.setAttribute("role", "row");
      line.setAttribute("aria-rowindex", String(i + 2));
      s.fields.forEach((f, col) => {
        const pos = { row: i, col },
          c = el("div", "db-cell");
        c.setAttribute("role", "gridcell");
        c.dataset.r = String(i);
        c.dataset.c = String(col);
        c.dataset.glText = "";
        c.dataset.glCell = "";
        c.dataset.field = f.id;
        c.dataset.record = r.id;
        const label = s.label(r, f);
        c.textContent = label || "—";
        if (f.kind === "choice" && label) c.dataset.glChip = "";
        c.tabIndex = Number(focus.tabIndex(store.get(), pos));
        c.setAttribute("aria-readonly", String(readOnly(s, f)));
        c.onfocus = () => {
          if (!focus.isActive(store.get(), pos)) focus.focus(pos);
        };
        c.onclick = () => {
          if (!readOnly(s, f)) s.edit(r, f);
        };
        c.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === "F2") {
            e.preventDefault();
            c.click();
          } else focus.keydown(e);
        };
        line.append(c);
        off(focus.bind(c, pos));
      });
    },
    s,
  );
}
function dated(row: DbRow, f?: DbField) {
  const v = f && row.values[f.id];
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b.slice(0, 10) + "T12:00:00Z") - Date.parse(a.slice(0, 10) + "T12:00:00Z")) / 86400000);
function shifted(row: DbRow, f: DbField, to: string): Cell {
  const v = dated(row, f);
  if (!v) return { start: to };
  const delta = daysBetween(v.start, to);
  return {
    start: to + v.start.slice(10),
    ...(v.end ? { end: addDays(v.end.slice(0, 10), delta) + v.end.slice(10) } : {}),
  };
}
function card(row: DbRow, s: Surface) {
  const b = action(row.title, () => s.edit(row));
  b.className = "db-card";
  b.dataset.record = row.id;
  return b;
}
function lanes(root: HTMLElement, s: Surface, rows: DbRow[], calendar: boolean) {
  const f = calendar ? s.date : s.group;
  if (!f || (!calendar && !["checkbox", "choice"].includes(f.kind))) {
    root.append(el("p", "cn-empty", calendar ? w.setDate : w.setGroup));
    return;
  }
  const lists = new Map<string, DbRow[]>(),
    labels = new Map<string, string>();
  const add = (key: string, name: string) => {
    lists.set(key, []);
    labels.set(key, name);
  };
  if (calendar) {
    const month = s.anchor.slice(0, 7),
      start = s.view.layout === "week" ? weekStart(s.anchor) : month + "-01";
    const count = s.view.layout === "week" ? 7 : new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();
    for (let i = 0; i < count; i++) {
      const day = addDays(start, i);
      add(
        day,
        new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" }).format(new Date(day + "T12:00:00")),
      );
    }
  } else if (f.kind === "checkbox") {
    add("false", w.no);
    add("true", w.yes);
  } else for (const c of f.choices) add(c, c);
  add("", calendar ? w.noDate : w.empty);
  for (const r of rows) {
    const key = calendar
      ? (dated(r, f)?.start.slice(0, 10) ?? "")
      : f.kind === "checkbox"
        ? String(r.values[f.id] === true)
        : String(r.values[f.id] ?? "");
    if (!calendar && !lists.has(key)) add(key, key);
    lists.get(key)?.push(r);
  }
  const board = el("div", calendar ? "db-calendar" : "db-board");
  root.append(board);
  const ids = new Map(rows.map((r) => [r.id, r]));
  // Les clés de liste du SDK sont opaques (un libellé de choix peut valoir « __proto__ »).
  const keys = [...lists.keys()],
    names = keys.map((_, i) => "lane" + i);
  const store = createStore(
    {
      lists: Object.fromEntries(keys.map((k, i) => [names[i]!, lists.get(k)!.map((r) => r.id)])),
      draft: null as TransferDraft | null,
    },
    [],
  );
  const transfer = createTransfer(
    { store, onDestroy: s.cleanup },
    {
      key: "lists",
      draft: "draft",
      label: (id) => ids.get(id)?.title,
      listLabel: (k) => labels.get(keys[names.indexOf(k)]!),
      message: (m) => w.transfer(m.label, m.list),
      set: (_lists, m) => {
        const r = ids.get(m.key),
          key = keys[names.indexOf(m.to)];
        if (!r || key === undefined || readOnly(s, f)) return false;
        return s.change(
          r,
          f,
          calendar ? (key ? shifted(r, f, key) : null) : f.kind === "checkbox" ? key === "true" : key || null,
        );
      },
    },
  );
  keys.forEach((key, i) => {
    const lane = el("section", "db-lane");
    lane.dataset.lane = key;
    if (calendar && !key) lane.classList.add("db-undated");
    if (calendar && i === 0) lane.style.gridColumnStart = String(((new Date(key + "T12:00:00").getDay() + 6) % 7) + 1);
    const heading = el("h4", "", labels.get(key));
    if (calendar) {
      heading.dataset.glText = "";
      heading.dataset.glCell = "";
    }
    lane.append(heading);
    board.append(lane);
    s.cleanup(transfer.bindList(lane, names[i]!));
    const items = lists.get(key)!,
      scroll = el("div", "db-lane-items");
    lane.append(scroll);
    windowed(
      scroll,
      items.length,
      42,
      (host, j, off) => {
        const r = items[j]!,
          b = card(r, s);
        host.append(b);
        if (calendar) {
          b.dataset.glText = "";
          b.dataset.glChip = "";
          b.dataset.glCell = "";
        }
        if (!readOnly(s, f)) {
          off(transfer.bindItem(b, r.id));
          b.onpointerdown = (e) => transfer.pointerdown(e, r.id);
          b.onkeydown = (e) => transfer.keydown(e, r.id);
        }
      },
      s,
      s.total > 200 && items.length > 12,
    );
  });
}
function timeline(root: HTMLElement, s: Surface, rows: DbRow[]) {
  const f = s.date;
  if (!f) {
    root.append(el("p", "cn-empty", w.setDate));
    return;
  }
  const dates = rows
    .flatMap((r) => {
      const v = dated(r, f);
      return v ? [v.start.slice(0, 10), (v.end ?? v.start).slice(0, 10)] : [];
    })
    .sort();
  const start = dates[0] ?? s.anchor,
    end = dates.at(-1) ?? start;
  root.append(el("p", "db-range", start + " – " + end));
  const spans: Span[] = rows.flatMap((r) => {
    const v = dated(r, f);
    return v
      ? [{ id: r.id, track: r.id, start: daysBetween(start, v.start), end: daysBetween(start, v.end ?? v.start) + 1 }]
      : [];
  });
  const byId = new Map(spans.map((sp) => [sp.id, sp]));
  const store = createStore({ spans, draft: null as SpansDraft | null }, []);
  const api = createSpans(
    { store, onDestroy: s.cleanup },
    {
      key: "spans",
      draft: "draft",
      min: () => 0,
      max: () => Math.max(7, daysBetween(start, end) + 2),
      axis: "x",
      disabled: () => readOnly(s, f),
      set: (next, m) => {
        const r = rows.find((r) => r.id === m.id),
          sp = next.find((v) => v.id === m.id);
        if (!r || !sp || r.id !== sp.track) return false;
        const prior = dated(r, f)!;
        return s.change(r, f, {
          start: addDays(start, sp.start) + prior.start.slice(10),
          end: addDays(start, sp.end - 1) + (prior.end ?? prior.start).slice(10),
        });
      },
    },
  );
  windowed(
    root,
    rows.length,
    58,
    (line, i, off) => {
      const r = rows[i]!,
        sp = byId.get(r.id);
      line.append(card(r, s));
      if (!sp) return;
      const track = el("div", "db-track"),
        bar = el("button", "db-span");
      bar.type = "button";
      bar.ariaLabel = r.title;
      bar.title = display(dated(r, f));
      track.append(bar);
      line.append(track);
      off(api.bindTrack(track, sp.track));
      off(api.bindSpan(bar, sp.id));
      const paint = () => {
        const draft = api.spansOn(store.get(), sp.track).find((v) => v.id === sp.id) ?? sp;
        bar.style.cssText = api.spanStyle(draft);
      };
      paint();
      off(store.subscribe(paint));
      bar.onkeydown = (e) => api.keydown(e, sp.id);
      bar.onpointerdown = (e) => api.spanPointerdown(e, sp.id);
    },
    s,
  );
}
export function paintSurface(host: HTMLElement, s: Surface) {
  if (s.view.layout === "table") {
    table(host, s);
    return;
  }
  const rows: DbRow[] = [];
  for (let i = 0; i < s.total; i += 500) rows.push(...s.fetch(i, 500).rows);
  if (["board", "month", "week"].includes(s.view.layout)) {
    lanes(host, s, rows, s.view.layout !== "board");
    return;
  }
  const area = el("div", "db-scroll db-" + s.view.layout);
  host.append(area);
  if (s.view.layout === "timeline") {
    timeline(area, s, rows);
    return;
  }
  const gallery = s.view.layout === "gallery",
    perLine = gallery ? Math.max(1, Math.min(4, Math.floor((host.clientWidth || 430) / 170))) : 1;
  windowed(
    area,
    Math.ceil(rows.length / perLine),
    gallery ? 160 : 60,
    (line, i) => {
      for (const r of rows.slice(i * perLine, (i + 1) * perLine)) {
        const b = card(r, s);
        if (gallery) {
          const image = r.values.$image,
            icon = r.values.$icon;
          if (typeof image === "string") {
            const img = el("img");
            img.alt = "";
            b.prepend(img);
            void mediaUrl(image).then((url) => {
              if (url) img.src = url;
            });
          } else if (typeof icon === "string" && stickerById.has(icon)) {
            const art = el("span", "db-sticker");
            art.style.cssText = paletteStyle("ete");
            art.innerHTML = stickerSvg(icon);
            b.prepend(art);
          }
        }
        const sub = s.fields
          .filter((f) => f.id !== "title")
          .map((f) => s.label(r, f))
          .filter(Boolean)
          .join(" · ");
        if (sub) b.append(el("small", "", sub));
        line.append(b);
      }
    },
    s,
    s.total > 200,
  );
}
