import { blockGestures } from "./block-gestures.ts";
import { blocs, commun, repetitions } from "./textes.ts";
import { blockTypes, highlights } from "./block-text.ts";
import { el } from "./dom.ts";
import type { BlockType, Core, Every, Line, Place } from "./core.ts";
import { repeatChoices } from "./repeat.ts";
import { bindMediaImage, prepare, putMedia } from "./media.ts";
import { moveChoices, openMoveMenu } from "./move.ts";
import { today } from "./model.ts";

function control(label: string, run?: () => void) {
  const b = el("button", "cn-block-control", label);
  b.type = "button";
  if (run) b.onclick = run;
  return b;
}

const detailSignatures = new WeakMap<HTMLElement, string>();

export function paintBlock(row: HTMLElement, body: HTMLElement, e: Line, core: Core) {
  row.dataset.blockType = e.block ?? "paragraph";
  row.dataset.parent = e.parent ?? "";
  row.dataset.depth = String(e.depth ?? 0);
  row.dataset.place = JSON.stringify(e.place);
  row.style.setProperty("--depth", String(Math.min(e.depth ?? 0, 12)));
  row.toggleAttribute("data-folded", e.block === "toggle" && e.options?.folded === "1");
  const prev = body.querySelector(".cn-block-detail");
  const pageName =
    e.block === "pageLink" && e.options?.page
      ? core.collections().find((c) => c.id === e.options?.page)?.name
      : undefined;
  const signature = JSON.stringify([
    e.block,
    e.options,
    e.block === "table" || e.block === "image" ? e.text : "",
    pageName,
    !!e.departedTo,
  ]);
  if (detailSignatures.get(row) === signature) return;
  detailSignatures.set(row, signature);
  prev?.remove();
  if (e.departedTo) return;
  const detail = el("span", "cn-block-detail");
  if (e.block === "toggle") {
    const folded = e.options?.folded === "1";
    const btn = control(folded ? blocs.expand : blocs.collapse);
    btn.dataset.fold = "";
    btn.setAttribute("aria-expanded", String(!folded));
    detail.append(btn);
  } else if (e.block === "image" && e.options?.image) {
    const img = el("img");
    img.alt = e.text;
    detail.append(img);
    bindMediaImage(img, e.options.image);
  } else if (e.block === "table") {
    const table = el("table");
    for (const line of e.text.split("\n")) {
      const tr = table.insertRow();
      for (const cell of line.split("\t")) tr.insertCell().textContent = cell;
    }
    detail.append(table);
  } else if (e.block === "callout") {
    row.dataset.color = e.options?.color ?? "yellow";
    if (e.options?.icon) detail.append(el("span", "cn-callout-icon", e.options.icon));
  }
  function pageLink(id: string, label: string) {
    const b = el("a", "cn-block-control", label);
    b.href = "?page=" + encodeURIComponent(id);
    b.dataset.blockPage = id;
    detail.append(b);
  }
  if (e.block === "pageLink" && e.options?.page) {
    pageLink(e.options.page, pageName ?? blocs.openPage);
  }
  if (e.block === "databaseView") {
    const host=el("span","db-host db-embed");
    host.dataset.dbHost=e.options?.page??"";host.dataset.viewId=e.options?.view??"";host.dataset.embed=e.id;detail.append(host);
  }
  if (detail.childNodes.length) body.append(detail);
}

export function applyBlockFolds(root: HTMLElement) {
  const hidden = new Set<string>();
  const numbers = new Map<string, number>();
  for (const row of root.querySelectorAll<HTMLElement>(".cn-row[data-block-type]")) {
    const key = row.dataset.place + ":" + row.dataset.parent;
    const type = row.dataset.blockType;
    const bullet = row.classList.contains("state-migrated") ? null : row.querySelector(".cn-bullet");
    if (type === "numberedList") {
      const n = (numbers.get(key) ?? 0) + 1;
      numbers.set(key, n);
      if (bullet) bullet.textContent = n + ".";
    } else {
      numbers.delete(key);
      if (bullet && type === "bulletList") bullet.textContent = "•";
    }
    row.hidden = hidden.has(row.dataset.parent!);
    if (row.hidden || row.hasAttribute("data-folded")) hidden.add(row.dataset.id!);
  }
}

type Hooks = {
  core(): Core;
  writable(): boolean;
  change(run: () => void): void;
  move(ids: string[], to: Place, pointer: boolean): boolean;
  notify(s: string, action?: { label: string; run(): void }): void;
  openPage(id: string): void;
  openDay(d: string): void;
};

export function installBlockActions(root: HTMLElement, h: Hooks) {
  const rowsFor = (row: HTMLElement) =>
    Array.from(row.parentElement!.children).filter(
      (r): r is HTMLElement =>
        r instanceof HTMLElement &&
        !r.hidden &&
        r.dataset.place === row.dataset.place &&
        !!r.querySelector('.cn-text[data-act="edit"]'),
    );
  const selected = (row: HTMLElement) => {
    const group = rowsFor(row).filter((r) => r.classList.contains("is-block-selected"));
    return group.includes(row) ? group : [row];
  };
  let panel: HTMLElement | null = null;
  const dismiss = () => {
    panel?.remove();
    panel = null;
  };
  function markLine(text: HTMLElement, id: string, value: number) {
    const core = h.core();
    core.breakHistory();
    h.change(() => core.setHighlight(id, value));
    core.breakHistory();
    if (value && !matchMedia("(prefers-reduced-motion: reduce)").matches) text.classList.add("is-marking");
  }
  root.addEventListener("animationend", (e) => {
    if (e.animationName === "cn-mark-line" && e.target instanceof HTMLElement)
      e.target.classList.remove("is-marking");
  });
  document.addEventListener("pointerdown", (e) => {
    if (!(e.target as HTMLElement).closest(".cn-block-panel,.cn-handle")) dismiss();
  });
  root.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    if (e.key === "h" && !e.defaultPrevented && !e.repeat && !e.isComposing &&
        !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && h.writable() &&
        target.matches('.cn-text[data-act="edit"], .cn-handle')) {
      const row = target.closest<HTMLElement>(".cn-row")!;
      const text = row.querySelector<HTMLElement>('.cn-text[data-act="edit"]');
      const entry = h.core().get(row.dataset.id!);
      if (text && entry && !text.hidden && entry.deletedAt == null) {
        e.preventDefault();
        dismiss();
        markLine(text, entry.id, ((entry.hl ?? 0) + 1) % (highlights.length + 1));
        return;
      }
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      target.closest(".cn-row[data-block-type]") &&
      !target.closest("input, select, textarea, [contenteditable]") &&
      h.writable()
    ) {
      const key = e.key.toLowerCase();
      const redo = key === "y" || (key === "z" && e.shiftKey);
      if ((key === "z" || key === "y") && h.core().historyState()[redo ? 1 : 0]) {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        h.change(() => {
          h.core().undoEdit(redo);
        });
        return;
      }
    }
    const handle = target.closest<HTMLElement>(".cn-handle,.cn-block-panel");
    if (!handle) return;
    const row = handle.closest<HTMLElement>(".cn-row")!;
    if (e.key === "Escape") {
      dismiss();
      row.querySelector<HTMLElement>(".cn-handle")?.focus();
    }
    if (e.shiftKey && ["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const rows = rowsFor(row);
      const next = rows[rows.indexOf(row) + (e.key === "ArrowDown" ? 1 : -1)];
      row.classList.add("is-block-selected");
      next?.classList.add("is-block-selected");
      next?.querySelector<HTMLElement>(".cn-handle")?.focus();
    }
  });
  root.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    const row = target.closest<HTMLElement>(".cn-row");
    if (!row) return;
    const id = row.dataset.id!;
    const core = h.core();
    if (target instanceof HTMLAnchorElement && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey)) return;
    if (target.dataset.blockDay) {
      ev.preventDefault();
      return h.openDay(target.dataset.blockDay);
    }
    if (target.dataset.blockPage) {
      ev.preventDefault();
      return h.openPage(target.dataset.blockPage);
    }
    if (!h.writable()) return;
    if (target.hasAttribute("data-fold"))
      return h.change(() => core.setBlockOption(id, "folded", row.hasAttribute("data-folded") ? null : "1"));
    const handle = target.closest<HTMLElement>(".cn-handle");
    if (!handle) return;
    if (ev.shiftKey || ev.metaKey || ev.ctrlKey) {
      row.classList.toggle("is-block-selected");
      return;
    }
    const wasOpen = panel?.parentElement === row;
    dismiss();
    if (wasOpen) return;
    const menu = (panel = el("span", "cn-block-panel"));
    menu.dataset.glIgnore = "";
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", blocs.menu);
    row.append(menu);
    const group = selected(row);
    const rows = rowsFor(row);
    const siblings = rows.filter((r) => r.dataset.parent === row.dataset.parent);
    const parent = row.dataset.parent || null;
    const e = core.get(id)!;
    function change(fn: () => void) {
      dismiss();
      core.breakHistory();
      h.change(fn);
      handle?.focus();
    }
    function action(label: string, fn: () => void, enabled = true) {
      const b = control(label, fn);
      b.disabled = !enabled;
      menu.append(b);
    }
    action(blocs.edit, () => {
      dismiss();
      row.querySelector<HTMLElement>('.cn-text[data-act="edit"]')?.click();
    });
    if (group.length === 1) {
      const text = row.querySelector<HTMLElement>('.cn-text[data-act="edit"]')!;
      const colors = el("span", "cn-line-colors");
      colors.id = "cn-line-highlight-colors";
      colors.hidden = true;
      colors.setAttribute("role", "group");
      colors.setAttribute("aria-label", blocs.highlightColors);
      const showColors = control(blocs.highlightLine, () => {
        colors.hidden = !colors.hidden;
        showColors.setAttribute("aria-expanded", String(!colors.hidden));
        if (!colors.hidden) colors.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      });
      showColors.setAttribute("aria-expanded", "false");
      showColors.setAttribute("aria-controls", colors.id);
      for (const [value, color] of [null, ...highlights].entries()) {
        const label = color ? blocs[color] : blocs.none;
        const swatch = control(color ? "" : "∅", () => {
          dismiss();
          markLine(text, id, value);
          handle.focus();
        });
        swatch.classList.add("cn-line-color");
        if (color) swatch.dataset.lineHighlight = color;
        swatch.title = label;
        swatch.setAttribute("aria-label", label);
        swatch.setAttribute("aria-pressed", String(value === (e.hl ?? 0)));
        colors.append(swatch);
      }
      menu.append(showColors, colors);
    }
    const moving = new Set(group);
    const peers = group.every((r) => r.dataset.parent === row.dataset.parent);
    const index = siblings.findIndex((r) => moving.has(r));
    const previous = siblings[index - 1];
    const last = siblings.map((r) => moving.has(r)).lastIndexOf(true);
    const following = siblings[last + 1];
    function moveGroup(to: string | null, before?: HTMLElement) {
      change(() => {
        for (const r of group) core.moveBlock(r.dataset.id!, to, before?.dataset.id ?? null);
      });
    }
    action(blocs.up, () => moveGroup(parent, previous), peers && !!previous);
    action(blocs.down, () => moveGroup(parent, siblings[last + 2]), peers && !!following);
    action(blocs.indent, () => moveGroup(previous!.dataset.id!), peers && !!previous);
    const ancestor = rows.find((r) => r.dataset.id === parent);
    action(blocs.outdent, () => moveGroup(ancestor?.dataset.parent || null), peers && !!ancestor);
    action(blocs.selected, () => {
      row.classList.toggle("is-block-selected");
      dismiss();
      handle.focus();
    });
    const type = el("select");
    type.setAttribute("aria-label", blocs.type);
    for (const kind of blockTypes) type.add(new Option(blocs[kind], kind));
    type.value = e.block ?? "paragraph";
    type.onchange = () => change(() => group.forEach((r) => core.setBlockType(r.dataset.id!, type.value as BlockType)));
    menu.append(type);
    if (e.block === "callout") {
      action(blocs.icon, () => {
        const v = prompt(blocs.icon, e.options?.icon ?? "");
        if (v !== null) change(() => core.setBlockOption(id, "icon", v || null));
      });
      const color = el("select");
      color.setAttribute("aria-label", blocs.highlight);
      for (const k of highlights) color.add(new Option(blocs[k], k));
      color.value = e.options?.color ?? "yellow";
      color.onchange = () => change(() => core.setBlockOption(id, "color", color.value));
      menu.append(color);
    }
    if (e.block === "pageLink") {
      const page = el("select");
      page.setAttribute("aria-label", blocs.page);
      page.add(new Option(blocs.page, ""));
      for (const p of core.collections()) page.add(new Option(p.name, p.id));
      page.value = e.options?.page ?? "";
      page.onchange = () => change(() => core.setBlockOption(id, "page", page.value || null));
      menu.append(page);
    }
    if (e.block === "image") {
      const input = el("input");
      input.type = "file";
      input.accept = "image/*";
      input.setAttribute("aria-label", blocs.image);
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const sha = await putMedia((await prepare(file)).blob);
          if (core === h.core() && h.writable() && core.get(id)?.deletedAt == null)
            change(() => core.setBlockOption(id, "image", sha));
        } catch (err) {
          h.notify(String(err));
        }
      };
      menu.append(input);
    }
    action(blocs.move, () => {
      dismiss();
      openMoveMenu(handle, moveChoices(e.place, today(), core.collections()), (dest, pointer) => {
        if (core !== h.core()) return;
        core.breakHistory();
        if (!h.move(group.map(r => r.dataset.id!), dest, pointer)) handle.focus();
      });
    });
    // Répéter : une ligne d'un jour revient au crayon, au rythme choisi.
    if (group.length === 1 && e.place.scope === "day" && e.place.day && e.text.trim()) {
      const rule = core.repeatOf(id);
      const repeat = el("select");
      repeat.setAttribute("aria-label", repetitions.repeter);
      repeat.dataset.repeat = "";
      repeat.add(new Option(repetitions.jamais, ""));
      const choices = repeatChoices(e.place.day);
      for (const [every, label] of choices) repeat.add(new Option(label, every));
      repeat.value = rule && choices.some(([every]) => every === rule.every) ? rule.every : "";
      repeat.onchange = () => {
        const every = repeat.value as Every | "";
        const label = repeat.selectedOptions[0]!.text;
        change(() => {
          if (every) core.repeatEntry(id, every);
          else if (rule) core.removeRepeat(rule.id);
        });
        h.notify(every ? repetitions.posee(label) : repetitions.retiree);
      };
      menu.append(repeat);
    }
    action(blocs.copy, () => {
      const entries = group.map((r) => core.get(r.dataset.id!)!);
      const [html, md] = core.writeClipboard(entries);
      const copy =
        typeof ClipboardItem === "undefined"
          ? navigator.clipboard.writeText(md)
          : navigator.clipboard.write([
              new ClipboardItem({
                "text/html": new Blob([html], { type: "text/html" }),
                "text/plain": new Blob([md], { type: "text/plain" }),
              }),
            ]);
      void copy.catch((err) => h.notify(String(err)));
      dismiss();
    });
    action(blocs.remove, () => {
      const ids = group.map((r) => r.dataset.id!);
      change(() => ids.forEach((key) => core.delete(key)));
      h.notify(blocs.trashed(ids.length), {
        label: commun.annuler,
        run: () => {
          if (h.core() === core)
            h.change(() =>
              ids.forEach((key) => {
                if (core.get(key)?.deletedAt != null) core.restore(key);
              }),
            );
        },
      });
    });
    for (const [redo, label] of [
      [false, blocs.undo],
      [true, blocs.redo],
    ] as const)
      action(
        label,
        () =>
          change(() => {
            core.undoEdit(redo);
          }),
        !!core.historyState()[redo ? 1 : 0],
      );
    menu.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  });
  let session: ReturnType<typeof blockGestures> | undefined;
  root.addEventListener(
    "pointerdown",
    (down) => {
      const target = down.target as HTMLElement;
      const handle = target.closest<HTMLElement>(".cn-handle");
      const row = target.closest<HTMLElement>(".cn-row[data-place]");
      if (!row || !h.writable() || down.button !== 0 || (!handle && !down.shiftKey)) return;
      if (!handle && target.closest("button,input,textarea,select,[contenteditable]")) return;
      const rows = rowsFor(row);
      if (!rows.includes(row)) return;
      session?.destroy();
      const surface = row.parentElement!;
      session = blockGestures(surface, rows, (id, place) => {
        const siblings = rows.filter((r) => (r.dataset.parent || null) === place.parent && r.dataset.id !== id);
        h.change(() => {
          h.core().breakHistory();
          h.core().moveBlock(id, place.parent, siblings[place.index]?.dataset.id ?? null);
        });
        return true;
      });
      if (handle) session.api.tree.pointerdown(down, row.dataset.id!);
      else {
        session.api.lasso.pointerdown(down, surface);
        down.preventDefault();
        down.stopImmediatePropagation();
      }
    },
    true,
  );
}
