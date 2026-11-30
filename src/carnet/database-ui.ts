import type { Core } from "./core.ts";
import { el } from "./dom.ts";
import { bases as w } from "./textes.ts";
import { action, addRowForm, baseChoices, cellForm, dialog, propertyForm, select, viewForm } from "./database-form.ts";
import {
  display,
  readonlyField,
  systemBase,
  systemBases,
  titleField,
  type DbField,
  type DbRow,
  type DbResult,
  type Query,
  type DbView,
} from "./database-types.ts";
import { paintSurface } from "./database-display.ts";
import { addDays, weekStart } from "./model.ts";
import { prepare, putMedia } from "./media.ts";
import { STICKERS } from "./stickers.ts";

type Hooks = {
  core: Core;
  anchor: string;
  write: (fn: () => void) => boolean;
  draw: () => void;
  journal: (id: string) => void;
  visit: (id: string) => void;
  notify: (msg: string) => void;
};
const live = new Map<HTMLElement, (() => void)[]>();
function savedView(base: string) {
  try {
    return localStorage.getItem("carnet.db.view." + base);
  } catch {
    return null;
  }
}
function selectView(base: string, id: string) {
  try {
    localStorage.setItem("carnet.db.view." + base, id);
  } catch {
    /* privé */
  }
}
function embed(core: Core, id: string, write: Hooks["write"]) {
  const row = core.get(id);
  if (!row) return;
  const d = dialog(w.embed),
    base = select(baseChoices(core), row.options?.page),
    view = select([]);
  const update = () => {
    view.replaceChildren(...(core.dbSpec(base.value)?.views ?? []).map((v) => new Option(v.name, v.id)));
    if (base.value === row.options?.page && row.options.view) view.value = row.options.view;
  };
  base.onchange = update;
  update();
  base.ariaLabel = w.source;
  view.ariaLabel = w.view;
  d.body.append(base, view);
  d.save(
    () =>
      !!view.value &&
      write(() => {
        core.setBlockOption(id, "page", base.value);
        core.setBlockOption(id, "view", view.value);
      }),
  );
}
function galleryCover(h: Hooks, r: DbRow) {
  const existingPhoto = typeof r.values.$image === "string" ? r.values.$image : null;
  const d = dialog(w.cover),
    sticker = select(
      [
        ...(existingPhoto ? [["$photo", w.photo] as [string, string]] : []),
        ["", w.none],
        ...STICKERS.map((s) => [s.id, s.name] as [string, string]),
      ],
      existingPhoto ? "$photo" : String(r.values.$icon ?? ""),
    );
  sticker.ariaLabel = w.sticker;
  const file = el("input");
  file.type = "file";
  file.accept = "image/*";
  file.ariaLabel = w.photo;
  d.body.append(w.sticker, sticker, w.photo, file);
  let busy = false;
  d.save(() => {
    const image = file.files?.[0];
    const apply = (sha: string | null) =>
      h.write(() => {
        h.core.setBlockOption(r.id, "cover", sha ? "photo:" + sha : sticker.value ? "sticker:" + sticker.value : null);
      });
    if (!image) return sticker.value === "$photo" || apply(null);
    if (!busy) {
      busy = true;
      void prepare(image)
        .then((p) => putMedia(p.blob))
        .then((sha) => {
          if (apply(sha)) d.close();
        })
        .catch((e) => h.notify(String(e)))
        .finally(() => {
          busy = false;
        });
    }
    return false;
  });
}
function mount(host: HTMLElement, h: Hooks) {
  const base = host.dataset.dbHost!,
    entry = host.dataset.embed;
  const spec = h.core.dbSpec(base),
    toolbar = el("div", "db-toolbar");
  const cleanup: (() => void)[] = [];
  live.set(host, cleanup);
  const old = host.querySelector<HTMLElement>(".db-scroll");
  const scroll = [old?.scrollTop ?? 0, old?.scrollLeft ?? 0] as const;
  const active = host.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  const record = active?.dataset.record,
    field = active?.dataset.field;
  const selected = entry ? host.dataset.viewId : (host.dataset.selection ?? savedView(base));
  const v = spec?.views.find((v) => v.id === selected) ?? (!entry || !selected ? spec?.views[0] : undefined);
  host.replaceChildren(toolbar);
  if (entry) toolbar.append(action(w.embed, () => embed(h.core, entry, h.write)));
  if (!spec || !v) {
    if (base) host.append(el("p", "cn-empty", w.missing));
    return;
  }
  const setView = (id: string) => {
    host.dataset.selection = id;
    selectView(base, id);
  };
  if (!entry) {
    const chooser = select(
      spec.views.map((p) => [p.id, p.name]),
      v.id,
    );
    chooser.ariaLabel = w.view;
    chooser.onchange = () => {
      setView(chooser.value);
      h.draw();
    };
    toolbar.append(
      chooser,
      action(w.newView, () => viewForm(h.core, base, spec, v, true, h.write, setView)),
      action(w.configure, () => viewForm(h.core, base, spec, v, false, h.write, setView)),
    );
    if (!systemBase(base))
      toolbar.append(
        action(w.addProperty, () => propertyForm(h.core, base, spec, h.write)),
        action(w.journal, () => h.journal(base)),
      );
  } else toolbar.append(el("strong", "", v.name));
  if (!systemBase(base)) toolbar.append(action(w.addRow, () => addRowForm(h.core, base, h.write)));
  const anchor = host.dataset.anchor ?? h.anchor,
    month = anchor.slice(0, 7);
  if (systemBase(base) || ["month", "week"].includes(v.layout)) {
    const input = el("input");
    input.type = v.layout === "week" ? "date" : "month";
    input.value = input.type === "month" ? month : anchor;
    input.ariaLabel = w.period;
    input.onchange = () => {
      if (input.value) {
        host.dataset.anchor = input.type === "month" ? input.value + "-01" : input.value;
        h.draw();
      }
    };
    toolbar.append(input);
  }
  const fields = [titleField, ...spec.fields].filter(
    (f) => !v.visible.length || f.id === "title" || v.visible.includes(f.id),
  );
  let fetch = (o: number, n: number) => h.core.dbQuery(base, v.query, month, o, n);
  if (systemBase(base) && v.layout === "week") {
    const start = weekStart(anchor),
      end = addDays(start, 6);
    const query: Query = {
      ...v.query,
      filter: {
        all: [
          ...(v.query.filter ? [v.query.filter] : []),
          { field: "day", op: "gte", value: start },
          { field: "day", op: "lte", value: end },
        ],
      },
    };
    const months = new Set([start.slice(0, 7), end.slice(0, 7)]);
    const rows: DbRow[] = [],
      groups = new Map<string, DbResult["groups"][number]>();
    for (const period of months) {
      const part = h.core.dbQuery(base, query, period, 0, 7);
      rows.push(...part.rows);
      for (const g of part.groups) {
        const sum = groups.get(g.key);
        if (sum) {
          sum.count += g.count;
          sum.sum += g.sum;
          sum.checked += g.checked;
        } else groups.set(g.key, g);
      }
    }
    fetch = (o, n) => ({ rows: rows.slice(o, o + n), total: rows.length, groups: [...groups.values()] });
  }
  const data = fetch(0, 0);
  const summary = el("p", "db-summary", w.totals(data.total));
  if (v.query.group || v.query.aggregate) {
    const agg = spec.fields.find((f) => f.id === v.query.aggregate);
    summary.textContent = data.groups
      .map((g) =>
        [
          v.query.group ? g.key || w.empty : "",
          w.totals(g.count),
          agg
            ? agg.name +
              " · " +
              display(agg.kind === "checkbox" ? Math.round((100 * g.checked) / g.count) : g.sum) +
              (agg.kind === "checkbox" ? " %" : "")
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      )
      .join(" / ");
  }
  host.append(summary);
  const isLocked = (f: DbField) => readonlyField(f) || (systemBase(base) && ["day", "title"].includes(f.id));
  const pages = new Map([...h.core.collections().map((c) => [c.id, c.name] as const), ...systemBases]);
  const label = (r: DbRow, f: DbField) => {
    const val = r.values[f.id];
    if (f.kind === "page" && typeof val === "string") return pages.get(val) ?? w.missingTarget;
    if (f.kind === "relation" && typeof val === "string")
      return systemBase(f.target) ? val : (h.core.get(val)?.text ?? w.missingTarget);
    return f.id === "title" ? r.title : display(val, f);
  };
  function edit(r: DbRow, f?: DbField) {
    if (f && !isLocked(f)) {
      cellForm(h.core, base, r, f, month, h.write);
      return;
    }
    const d = dialog(r.title);
    d.footer.replaceChildren(action(w.close, d.close));
    for (const prop of [titleField, ...spec!.fields]) {
      const line = el("div", "db-record-field");
      line.append(el("strong", "", prop.name));
      const text = label(r, prop);
      line.append(
        isLocked(prop)
          ? el("span", "", text)
          : action(text || "—", () => {
              d.close();
              edit(r, prop);
            }),
      );
      if (prop.kind === "page" && typeof r.values[prop.id] === "string")
        line.append(
          action(w.on(text), () => {
            d.close();
            h.visit(String(r.values[prop.id]));
          }),
        );
      d.body.append(line);
    }
    if (!systemBase(base))
      d.body.append(
        action(w.cover, () => {
          d.close();
          galleryCover(h, r);
        }),
      );
  }
  const surface = el("div", "db-surface");
  host.append(surface);
  paintSurface(surface, {
    base,
    view: v,
    fields,
    total: data.total,
    anchor,
    fetch,
    edit,
    label,
    group: spec.fields.find((f) => f.id === v.query.group),
    date: spec.fields.find((f) => f.id === v.date) ?? spec.fields.find((f) => f.kind === "date"),
    cleanup: (f) => cleanup.push(f),
    change: (r, f, val) => h.write(() => h.core.dbCell(base, r.id, f.id, val)),
    width: (id, n) =>
      h.write(() => {
        const latest = h.core.dbSpec(base)?.views.find((view) => view.id === v.id);
        if (latest) h.core.dbView(base, { ...latest, widths: { ...latest.widths, [id]: n } });
      }),
  });
  if (!data.total) host.append(el("p", "cn-empty", w.blank));
  const viewport = host.querySelector<HTMLElement>(".db-scroll");
  if (viewport) {
    viewport.scrollTop = scroll[0];
    viewport.scrollLeft = scroll[1];
  }
  if (record) {
    const target = host.querySelector<HTMLElement>(
      `[data-record="${CSS.escape(record)}"]${field ? '[data-field="' + CSS.escape(field) + '"]' : ""}`,
    );
    target?.focus({ preventScroll: true });
  }
}
export function syncDatabases(spread: HTMLElement, h: Hooks) {
  for (const cleanup of live.values()) cleanup.forEach((fn) => fn());
  live.clear();
  for (const host of spread.querySelectorAll<HTMLElement>("[data-db-host]")) mount(host, h);
  const meta = spread.querySelector<HTMLElement>(".cn-colpage .cn-page-meta");
  if (meta) {
    const base = meta.closest<HTMLElement>(".cn-colpage")?.dataset.block?.slice(11);
    if (base) {
      let b = meta.querySelector<HTMLButtonElement>(".db-convert");
      if (!b) {
        b = action(w.convert, () => {});
        b.classList.add("db-convert");
        meta.append(b);
      }
      b.onclick = () =>
        h.write(() => {
          h.journal("");
          if (!h.core.dbSpec(base)) h.core.enableDatabase(base);
        });
    }
  }
}
