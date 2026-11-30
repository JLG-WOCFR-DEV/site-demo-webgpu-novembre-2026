import type { Core } from "./core.ts";
import { el } from "./dom.ts";
import { bases as w } from "./textes.ts";
import {
  databaseId,
  display,
  systemBase,
  systemBases,
  titleField,
  type Cell,
  type DbField,
  type DbRow,
  type DbSpec,
  type DbView,
  type Filter,
  type Layout,
  type FieldKind,
} from "./database-types.ts";

export function action(name: string, fn: () => void) {
  const b = el("button", "cn-btn", name);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export function select(opts: Iterable<readonly [string, string]>, current = "") {
  const s = el("select");
  for (const [id, name] of opts) s.add(new Option(name, id));
  if (current) s.value = current;
  return s;
}
function labelled(name: string, control: HTMLElement) {
  const label = el("label", "db-field");
  label.append(el("span", "", name), control);
  control.ariaLabel = name;
  return label;
}
function input(value = "", type = "text") {
  const i = el("input");
  i.type = type;
  i.value = value;
  return i;
}
export function dialog(name: string) {
  const d = el("dialog", "db-dialog");
  d.ariaLabel = name;
  d.dataset.glIgnore = "";
  const form = el("form");
  const body = el("div", "db-fields"),
    footer = el("footer");
  const save = el("button", "cn-btn", w.save);
  save.type = "submit";
  footer.append(
    action(w.cancel, () => d.close()),
    save,
  );
  form.append(el("h2", "", name), body, footer);
  d.append(form);
  document.body.append(d);
  d.onclose = () => d.remove();
  d.showModal();
  return {
    body,
    footer,
    close: () => d.close(),
    save: (fn: () => boolean) => {
      form.onsubmit = (ev) => {
        ev.preventDefault();
        if (fn()) d.close();
      };
      queueMicrotask(() => body.querySelector<HTMLElement>("input, select, textarea, button")?.focus());
    },
  };
}
export function baseChoices(core: Core): [string, string][] {
  return [
    ...core
      .collections()
      .filter((c) => core.dbSpec(c.id))
      .map((c) => [c.id, c.name] as [string, string]),
    ...systemBases.map(([id, n]): [string, string] => [id, n]),
  ];
}
type Write = (fn: () => void) => boolean;
export function propertyForm(core: Core, base: string, spec: DbSpec, write: Write) {
  const d = dialog(w.addProperty),
    name = input(),
    kind = select(Object.entries(w.kinds));
  name.required = true;
  const settings = el("div", "db-fields"),
    choices = el("textarea"),
    target = select(baseChoices(core));
  const operation = select([
    ["sum", w.sum],
    ["count", w.count],
    ["percent", w.percent],
  ]);
  const sources = select([]);
  sources.multiple = true;
  const refresh = () => {
    const allowed = spec.fields.filter((f) =>
      operation.value === "sum"
        ? f.kind === "number"
        : operation.value === "percent"
          ? f.kind === "checkbox"
          : f.kind !== "formula",
    );
    sources.replaceChildren(...allowed.map((f) => new Option(f.name, f.id)));
    settings.replaceChildren();
    if (["choice", "multiChoice"].includes(kind.value)) settings.append(labelled(w.choices, choices));
    if (kind.value === "relation") settings.append(labelled(w.target, target));
    if (kind.value === "formula") settings.append(labelled(w.operation, operation), labelled(w.sources, sources));
    sources.required = kind.value === "formula";
    choices.required = ["choice", "multiChoice"].includes(kind.value);
  };
  kind.onchange = operation.onchange = refresh;
  refresh();
  d.body.append(labelled(w.name, name), labelled(w.kind, kind), settings);
  d.save(() =>
    write(() =>
      core.dbField(base, {
        id: databaseId(),
        name: name.value,
        kind: kind.value as FieldKind,
        choices: [
          ...new Set(
            choices.value
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
        target: target.value,
        operation: operation.value,
        sources: [...sources.selectedOptions].map((o) => o.value),
      }),
    ),
  );
}

function filterGroup(fields: DbField[], initial: Filter = { all: [] }, depth = 0) {
  const group = el("fieldset", "db-filter-group"),
    rows = el("div");
  const mode = select(
    [
      ["all", w.all],
      ["any", w.any],
    ],
    "any" in initial ? "any" : "all",
  );
  group.append(labelled(w.filter, mode), rows);
  const readers = new Map<HTMLElement, () => Filter>();
  function add(f: Filter) {
    const host = el("div", "db-condition");
    let read: () => Filter;
    if ("field" in f) {
      const field = select(
          fields.map((p) => [p.id, p.name]),
          f.field,
        ),
        op = select(Object.entries(w.operators), f.op);
      const initialValue = f.value;
      const v = input(
        typeof initialValue === "object" && initialValue !== null && !Array.isArray(initialValue)
          ? initialValue.start
          : String(initialValue ?? ""),
      );
      const options = el("span");
      let val: () => Cell = () => v.value;
      function update() {
        const prop = fields.find((p) => p.id === field.value)!;
        if (prop.kind === "checkbox") {
          const sel = select(
            [
              ["true", w.yes],
              ["false", w.no],
            ],
            v.value,
          );
          options.replaceChildren(labelled(w.value, sel));
          val = () => sel.value === "true";
        } else if (prop.kind === "choice" || prop.kind === "multiChoice") {
          const sel = select(
            prop.choices.map((s) => [s, s]),
            v.value,
          );
          options.replaceChildren(labelled(w.value, sel));
          val = () => sel.value;
        } else {
          v.type =
            prop.kind === "number" || prop.kind === "formula" ? "number" : prop.kind === "date" ? "date" : "text";
          options.replaceChildren(labelled(w.value, v));
          val = () => (v.type === "number" ? Number(v.value) : v.value);
        }
        options.hidden = op.value === "empty";
      }
      field.onchange = update;
      op.onchange = () => {
        options.hidden = op.value === "empty";
      };
      update();
      host.append(labelled(w.property, field), labelled(w.compare, op), options);
      read = () => ({ field: field.value, op: op.value, value: val() });
    } else {
      const nested = filterGroup(fields, f, depth + 1);
      host.append(nested.group);
      read = nested.read;
    }
    readers.set(host, read);
    host.append(
      action(w.remove, () => {
        readers.delete(host);
        host.remove();
      }),
    );
    rows.append(host);
  }
  ("all" in initial ? initial.all : "any" in initial ? initial.any : [initial]).forEach(add);
  group.append(action(w.addFilter, () => add({ field: "title", op: "contains", value: "" })));
  if (depth < 10) group.append(action(w.addGroup, () => add({ any: [] })));
  return {
    group,
    read: (): Filter => {
      const values = [...readers.values()].map((fn) => fn());
      return mode.value === "all" ? { all: values } : { any: values };
    },
  };
}
export function viewForm(
  core: Core,
  base: string,
  spec: DbSpec,
  v: DbView,
  fresh: boolean,
  write: Write,
  selected: (id: string) => void,
) {
  const d = dialog(fresh ? w.newView : w.configure),
    name = input(fresh ? "" : v.name);
  name.required = true;
  const layout = select(Object.entries(w.layouts), v.layout);
  const fields = [titleField, ...spec.fields],
    opts = fields.map((f) => [f.id, f.name] as [string, string]);
  const optional = (allowed: DbField[], current: string) =>
    select([["", w.none], ...allowed.map((f) => [f.id, f.name] as [string, string])], current);
  const group = optional(fields, v.query.group ?? ""),
    aggregate = optional(
      spec.fields.filter((f) => f.kind === "number" || f.kind === "checkbox" || f.kind === "formula"),
      v.query.aggregate ?? "",
    );
  const date = optional(
    spec.fields.filter((f) => f.kind === "date"),
    v.date,
  );
  const visible = select(opts.filter(([id]) => id !== "title"));
  visible.multiple = true;
  for (const o of visible.options) o.selected = !v.visible.length || v.visible.includes(o.value);
  const sorts = el("div");
  const order = new Map<HTMLElement, () => { field: string; desc: boolean }>();
  function addSort(key = "title", reverse = false) {
    const row = el("div", "db-condition"),
      prop = select(opts, key),
      dir = select(
        [
          ["asc", w.asc],
          ["desc", w.desc],
        ],
        reverse ? "desc" : "asc",
      );
    order.set(row, () => ({ field: prop.value, desc: dir.value === "desc" }));
    row.append(
      labelled(w.sort, prop),
      labelled(w.operation, dir),
      action(w.remove, () => {
        order.delete(row);
        row.remove();
      }),
    );
    sorts.append(row);
  }
  v.query.sorts?.forEach((s) => addSort(s.field, s.desc));
  const filter = filterGroup(fields, v.query.filter ?? undefined);
  d.body.append(
    labelled(w.name, name),
    labelled(w.layout, layout),
    labelled(w.date, date),
    labelled(w.group, group),
    labelled(w.aggregate, aggregate),
    labelled(w.visible, visible),
    sorts,
    action(w.addSort, () => addSort()),
    filter.group,
  );
  d.save(() => {
    const id = fresh ? databaseId() : v.id;
    const next = {
      ...v,
      id,
      name: name.value,
      layout: layout.value as Layout,
      date: date.value || spec.fields.find((f) => f.kind === "date")?.id || "",
      visible: ["title", ...[...visible.selectedOptions].map((o) => o.value)],
      query: {
        group:
          group.value ||
          (layout.value === "board" ? spec.fields.find((f) => f.kind === "choice" || f.kind === "checkbox")?.id : "") ||
          "",
        aggregate: aggregate.value,
        sorts: [...order.values()].map((get) => get()),
        filter: filter.read(),
      },
    };
    return write(() => {
      core.dbView(base, next);
      selected(id);
    });
  });
}
export function cellForm(core: Core, base: string, row: DbRow, f: DbField, month: string, write: Write) {
  const d = dialog(f.name),
    v = f.id === "title" ? row.title : row.values[f.id];
  let read: () => Cell;
  if (f.kind === "checkbox") {
    const i = input("", "checkbox");
    i.checked = v === true;
    d.body.append(labelled(f.name, i));
    read = () => i.checked;
  } else if (f.kind === "date") {
    const date = typeof v === "object" && v && !Array.isArray(v) ? v : { start: "", end: "" };
    const join = (day: HTMLInputElement, time: HTMLInputElement) => day.value + (time.value ? "T" + time.value : "");
    const start = input(date.start.slice(0, 10), "date"),
      startTime = input(date.start.slice(11), "time"),
      end = input(date.end?.slice(0, 10), "date"),
      endTime = input(date.end?.slice(11), "time");
    d.body.append(labelled(w.from, start), labelled(w.hour, startTime), labelled(w.to, end), labelled(w.hour, endTime));
    read = () =>
      !start.value
        ? null
        : end.value
          ? { start: join(start, startTime), end: join(end, endTime) }
          : { start: join(start, startTime) };
  } else if (["choice", "multiChoice", "relation", "page"].includes(f.kind)) {
    let opts: [string, string][] = [];
    if (f.kind === "relation") {
      let off = 0;
      while (true) {
        const data = core.dbQuery(f.target, {}, month, off, 500);
        opts.push(...data.rows.map((r) => [r.id, r.title] as [string, string]));
        off += data.rows.length;
        if (!data.rows.length || off >= data.total) break;
      }
    } else if (f.kind === "page")
      opts = [
        ...core.collections().map((c) => [c.id, c.name] as [string, string]),
        ...systemBases.map(([id, n]): [string, string] => [id, n]),
      ];
    else opts = f.choices.map((c) => [c, c]);
    const i = select(f.kind === "multiChoice" ? opts : [["", w.none], ...opts], typeof v === "string" ? v : "");
    if (f.kind === "multiChoice") {
      i.multiple = true;
      for (const o of i.options) o.selected = Array.isArray(v) && v.includes(o.value);
    }
    d.body.append(labelled(f.name, i));
    read = () => (i.multiple ? [...i.selectedOptions].map((o) => o.value) : i.value || null);
  } else {
    const i = input(v == null ? "" : String(v), f.kind === "number" ? "number" : "text");
    i.step = "any";
    i.required = f.id === "title";
    if (base === systemBases[1][0] && f.id === "mood") {
      i.min = "1";
      i.max = "5";
      i.step = "1";
    }
    d.body.append(labelled(f.name, i));
    read = () => (i.value === "" ? null : i.type === "number" ? Number(i.value) : i.value);
  }
  d.save(() =>
    write(() => {
      if (f.id === "title") core.dbRenameRow(base, row.id, String(read()));
      else core.dbCell(base, row.id, f.id, read());
    }),
  );
}
export function addRowForm(core: Core, base: string, write: Write) {
  if (systemBase(base)) return;
  const d = dialog(w.addRow),
    name = input();
  name.required = true;
  d.body.append(labelled(w.title, name));
  d.save(() =>
    write(() => {
      core.add({ scope: "collection:" + base, day: null }, { text: name.value, kind: "note" });
    }),
  );
}
