import { validDay } from "./page-route.ts";
import { commandList } from "./block-gestures.ts";
import { fuzzyScore } from "@ui-sdk/core/text-match";
import { blocs, edition } from "./textes.ts";
import type { BlockType, ClipBlock, Core, MarkType } from "./core.ts";
import { blockTypes, hasMark, highlights, markdownBlock, rangeSpans, richFragment, validLink } from "./block-text.ts";
import { addDays, today } from "./model.ts";

/**
 * Le plus petit remplacement qui change `old` en `now`, en unités UTF-16, sans couper une paire de
 * substitution (un emoji reste entier). `null` si rien n'a changé.
 */
export function utf16Splice(old: string, now: string): { start: number; del: number; ins: string } | null {
  if (old === now) return null;
  let p = 0;
  const max = Math.min(old.length, now.length);
  while (p < max && old.charCodeAt(p) === now.charCodeAt(p)) p++;
  // Ne pas finir le préfixe au milieu d'une paire.
  if (p > 0 && isHigh(old.charCodeAt(p - 1))) p--;
  let s = 0;
  while (
    s < old.length - p &&
    s < now.length - p &&
    old.charCodeAt(old.length - 1 - s) === now.charCodeAt(now.length - 1 - s)
  )
    s++;
  // Ni commencer le suffixe au milieu d'une paire.
  if (s > 0 && isLow(old.charCodeAt(old.length - s))) s--;
  return { start: p, del: old.length - p - s, ins: now.slice(p, now.length - s) };
}
const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;

type Bounds = [number, number];
type Hooks = { commit(): void; done(empty: boolean): void; notify(message: string): void; stickers(): void };
type Change = ReturnType<typeof utf16Splice>;

function mapped(at: number, diff: Change) {
  if (!diff || at < diff.start) return at;
  if (at <= diff.start + diff.del) return diff.start + diff.ins.length;
  return at + diff.ins.length - diff.del;
}

function selection(field: HTMLElement): Bounds | null {
  const s = getSelection();
  if (!s?.rangeCount || !field.contains(s.anchorNode) || !field.contains(s.focusNode)) return null;
  const r = s.getRangeAt(0);
  const prefix = r.cloneRange();
  prefix.selectNodeContents(field);
  prefix.setEnd(r.startContainer, r.startOffset);
  const start = prefix.toString().length;
  return [start, start + r.toString().length];
}

function select(field: HTMLElement, [a, b]: Bounds) {
  const r = document.createRange();
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let started = false;
  r.selectNodeContents(field);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const end = pos + node.textContent!.length;
    if (!started && a <= end) {
      r.setStart(node, Math.max(0, a - pos));
      started = true;
    }
    if (b <= end) {
      r.setEnd(node, Math.max(0, b - pos));
      break;
    }
    pos = end;
  }
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(r);
}

function choice<T extends BlockType | (typeof highlights)[number] | "none">(
  names: readonly T[],
  label: string,
  choose: (key: T) => void,
) {
  const list = document.createElement("select");
  list.setAttribute("aria-label", label);
  list.add(new Option(label, ""));
  for (const key of names) list.add(new Option(blocs[key], key));
  list.onchange = () => {
    if (list.value) choose(list.value as T);
    list.value = "";
  };
  return list;
}

export function openEditor(span: HTMLElement, core: Core, id: string, hooks: Hooks, append = "") {
  const initial = core.get(id)!;
  let multiline = initial.kind === "note" || !!initial.block;
  const wrap = document.createElement("span");
  wrap.className = "cn-block-editor";
  wrap.dataset.glIgnore = "";
  const field = document.createElement("span");
  field.className = multiline ? "cn-edit is-multiline" : "cn-edit";
  field.contentEditable = "true";
  field.spellcheck = true;
  field.enterKeyHint = multiline ? "enter" : "done";
  field.setAttribute("role", "textbox");
  field.setAttribute("aria-multiline", String(multiline));
  field.setAttribute("aria-label", edition.modifierLentree);
  const bar = document.createElement("span");
  bar.className = "cn-format";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", blocs.format);
  const menu = document.createElement("span");
  menu.className = "cn-slash";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", blocs.commands);
  wrap.append(field, menu, bar);
  let base = initial.text;
  let saved: Bounds = [base.length, base.length];
  let composing = false;
  let closed = false;
  const list = commandList();
  menu.id = "cn-slash-options";
  field.setAttribute("aria-controls", menu.id);
  let unbind: (() => void)[] = [];
  type Command = { key: string; label: string; run(): void };
  let commands: Command[] = [];
  core.breakHistory();

  function remember() {
    const before = saved;
    saved = selection(field) ?? saved;
    if (base.includes("[[") && (before[0] !== saved[0] || before[1] !== saved[1])) showCommands();
    wrap.toggleAttribute("data-selection", saved[1] > saved[0]);
  }
  function focus() {
    field.focus({ preventScroll: true });
    select(field, saved);
  }
  function button(label: string, action: () => void, glyph?: string) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = glyph ?? label;
    if (glyph) {
      b.setAttribute("aria-label", label);
      b.title = label;
      b.classList.add("cn-format-icon");
    }
    b.onpointerdown = (e) => {
      remember();
      e.preventDefault();
    };
    b.onclick = (e) => {
      e.stopPropagation();
      action();
    };
    return b;
  }
  function chooseBlock(type: BlockType, slash = false) {
    core.breakHistory();
    if (slash) {
      core.spliceText(id, 0, base.length, "");
      saved = [0, 0];
    }
    core.setBlockType(id, type);
    hooks.commit();
    paint();
    focus();
  }
  function showCommands() {
    for (const fn of unbind) fn();
    unbind = [];
    commands = [];
    if (/^\/[^\n]*$/.test(base)) {
      const entries: Command[] = blockTypes.map((type) => ({
        key: type,
        label: blocs[type],
        run: () => chooseBlock(type, true),
      }));
      const mention = (label: string, key: MarkType, value: string) => {
        core.breakHistory();
        core.spliceText(id, 0, base.length, label);
        core.formatText(id, 0, label.length, key, value);
        saved = [label.length, label.length];
        hooks.commit();
        paint();
        focus();
      };
      entries.push(
        {
          key: "date",
          label: blocs.date + " · " + blocs.tomorrow,
          run: () => mention(blocs.tomorrow, "date", addDays(today(), 1)),
        },
        {
          key: "sticker",
          label: blocs.sticker,
          run: () => {
            edit([0, base.length], "");
            close();
            hooks.stickers();
          },
        },
      );
      for (const p of core.collections())
        entries.push({ key: p.id, label: blocs.page + " · " + p.name, run: () => mention(p.name, "page", p.id) });
      commands = entries
        .map((cmd) => ({ cmd, score: base.length === 1 ? 1 : fuzzyScore(cmd.label, base.slice(1)) }))
        .filter((it) => it.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((it) => it.cmd);
    }
    const partial = saved[0] === saved[1] && /\[\[([^\[\]\n]*)$/.exec(base.slice(0, saved[0]));
    if (partial) {
      const query = partial[1]!.toLocaleLowerCase("fr");
      const targets = core.collections().filter(p => p.name.toLocaleLowerCase("fr").includes(query))
        .slice(0, 20).map(p => ({ label: p.name, key: p.id, mark: "page" as MarkType }));
      if (validDay(query)) targets.unshift({ label: query, key: query, mark: "date" });
      const end = saved[0];
      commands = targets.map(t => ({ key: t.key, label: t.label, run: () => {
        core.breakHistory();
        core.spliceText(id, partial.index, end - partial.index, t.label);
        core.formatText(id, partial.index, t.label.length, t.mark, t.key);
        saved = [partial.index + t.label.length, partial.index + t.label.length];
        hooks.commit(); paint(); focus();
      } }));
    }
    menu.hidden = !commands.length;
    menu.replaceChildren();
    for (const cmd of commands) {
      const b = button(cmd.label, cmd.run);
      const part = { key: cmd.key, props: { value: cmd.key, label: cmd.label } };
      b.setAttribute("role", "option");
      b.tabIndex = -1;
      menu.append(b);
      unbind.push(list.list.bind(b, part));
      b.id = list.list.attrs(list.get(), part).id;
      b.dataset.command = cmd.key;
    }
    list.list.move("first");
    highlight();
  }
  function highlight() {
    for (const option of menu.children)
      option.setAttribute("aria-selected", String((option as HTMLElement).dataset.command === list.get().highlighted));
    const active = list.list.activeId(list.get());
    if (active) field.setAttribute("aria-activedescendant", active);
    else field.removeAttribute("aria-activedescendant");
  }

  function paint() {
    const e = core.get(id);
    if (!e || e.deletedAt != null || !span.isConnected) {
      close(false);
      return;
    }
    base = e.text;
    wrap.dataset.type = e.block ?? "paragraph";
    multiline = e.kind === "note" || !!e.block;
    field.classList.toggle("is-multiline", multiline);
    field.setAttribute("aria-multiline", String(multiline));
    field.enterKeyHint = multiline ? "enter" : "done";
    field.replaceChildren(richFragment(base, e.spans ?? []));
    saved = [Math.min(saved[0], base.length), Math.min(saved[1], base.length)];
    if (document.activeElement === field) select(field, saved);
    const [canUndo, canRedo] = core.historyState();
    undo.disabled = !canUndo;
    redo.disabled = !canRedo;
    showCommands();
  }
  function close(removeEmpty = true) {
    if (closed) return;
    closed = true;
    document.removeEventListener("selectionchange", remember);
    for (const fn of unbind) fn();
    const e = core.get(id);
    const empty = e != null && !e.block && !e.text.trim();
    wrap.remove();
    span.hidden = false;
    hooks.done(removeEmpty && empty);
  }
  function edit(range: Bounds, insert: string, shorthand = false) {
    if (!multiline) insert = insert.replace(/\r?\n/g, " ");
    // La composition peut finir après la réception d'une modification distante.
    const live = core.get(id);
    if (!live || live.deletedAt != null) return close(false);
    const diff = utf16Splice(base, live.text);
    const a = mapped(range[0], diff),
      b = mapped(range[1], diff);
    core.spliceText(id, a, b - a, insert);
    saved = [a + insert.length, a + insert.length];
    if (shorthand) {
      const current = core.get(id)!.text;
      const prefix = current.slice(0, saved[0]);
      if (/(?:^|\s)@demain$/i.test(prefix)) core.formatText(id, saved[0] - 7, 7, "date", addDays(today(), 1));
      const pageName = /\[\[([^\[\]\n]+)\]\]$/.exec(prefix);
      if (pageName) {
        const page = core
          .collections()
          .find((p) => p.name.toLocaleLowerCase("fr") === pageName[1]!.toLocaleLowerCase("fr"));
        if (!page && validDay(pageName[1]!)) core.formatText(id, pageName.index, pageName[0].length, "date", pageName[1]!);
        if (page) core.formatText(id, pageName.index, pageName[0].length, "page", page.id);
      }
      const spec = markdownBlock(current);
      if (current === "[] ") {
        core.spliceText(id, 0, current.length, "");
        core.makeTask(id);
        saved = [0, 0];
      } else if (spec && !spec.text) {
        core.spliceText(id, 0, current.length, "");
        core.setBlockType(id, spec.kind);
        saved = [0, 0];
      } else {
        const match = /(\*\*([^*\n]+)\*\*|`([^`\n]+)`)$/.exec(current.slice(0, saved[0]));
        if (match) {
          const body = match[2] ?? match[3]!;
          const n = match[2] ? 2 : 1;
          core.spliceText(id, saved[0] - n, n, "");
          core.spliceText(id, match.index, n, "");
          core.formatText(id, match.index, body.length, match[2] ? "bold" : "code", "1");
          saved = [match.index + body.length, match.index + body.length];
        }
      }
    }
    hooks.commit();
    paint();
  }
  function syncNative() {
    const d = utf16Splice(base, field.innerText.replace(/\r\n/g, "\n"));
    if (d) edit([d.start, d.start + d.del], d.ins);
    else paint();
  }
  function mark(key: MarkType, value: string | null) {
    const [a, b] = saved;
    if (a === b) {
      hooks.notify(blocs.selectText);
      focus();
      return;
    }
    const spans = core.get(id)?.spans ?? [];
    core.breakHistory();
    core.formatText(id, a, b - a, key, value && hasMark(spans, a, b, key, value) ? null : value);
    hooks.commit();
    paint();
    focus();
  }
  function history(redo: boolean) {
    if (core.undoEdit(redo)) hooks.commit();
    paint();
    if (!closed) focus();
  }
  bar.append(choice(blockTypes, blocs.type, (type) => chooseBlock(type)));
  const tableTools = document.createElement("span");
  tableTools.className = "cn-table-tools";
  tableTools.append(
    button(blocs.cell, () => {
      edit(saved, "\t");
      focus();
    }),
    button(blocs.row, () => {
      edit(saved, "\n");
      focus();
    }),
  );
  bar.append(tableTools);
  const marks = document.createElement("span");
  marks.className = "cn-format-marks";
  bar.append(marks);
  for (const key of ["bold", "italic", "strike", "code"] as const)
    marks.append(button(blocs[key], () => mark(key, "1")));
  marks.append(
    choice([...highlights, "none"] as const, blocs.highlight, (k) => mark("highlight", k === "none" ? null : k)),
  );
  marks.append(
    button(blocs.link, () => {
      const url = window.prompt(blocs.url);
      if (url === null) return focus();
      const address = url.trim();
      if (address && !validLink(address)) return hooks.notify(blocs.invalidLink);
      mark("link", address ? new URL(address).href : null);
    }),
    button(blocs.tomorrow, () => mark("date", addDays(today(), 1))),
  );
  const pages = document.createElement("select");
  pages.setAttribute("aria-label", blocs.page);
  pages.add(new Option(blocs.page, ""));
  for (const page of core.collections()) pages.add(new Option(page.name, page.id));
  pages.onchange = () => {
    if (pages.value) mark("page", pages.value);
    pages.value = "";
  };
  marks.append(pages);
  const undo = button(blocs.undo, () => history(false), "↶");
  const redo = button(blocs.redo, () => history(true), "↷");
  bar.append(
    undo,
    redo,
    button(blocs.finish, () => close(), "✓"),
  );
  field.addEventListener("beforeinput", (ev) => {
    const e = ev as InputEvent;
    if (!e.cancelable || composing || e.isComposing) return;
    const range = selection(field) ?? saved;
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault();
      history(e.inputType === "historyRedo");
    } else if (e.inputType === "insertText" && e.data !== null) {
      e.preventDefault();
      edit(range, e.data, true);
    } else if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
      e.preventDefault();
      if (multiline) edit(range, "\n");
      else close();
    } else if (e.inputType.startsWith("delete")) {
      const target = e.getTargetRanges()[0];
      if (!target) return;
      const r = document.createRange();
      r.setStart(target.startContainer, target.startOffset);
      r.setEnd(target.endContainer, target.endOffset);
      const prefix = r.cloneRange();
      prefix.selectNodeContents(field);
      prefix.setEnd(r.startContainer, r.startOffset);
      const a = prefix.toString().length;
      e.preventDefault();
      edit([a, a + r.toString().length], "");
    }
  });
  field.oncopy = (ev) => {
    const range = selection(field);
    if (!ev.clipboardData || !range || range[0] === range[1]) return;
    const e = core.get(id)!;
    const [a, b] = range;
    const [html, md] = core.writeClipboard([
      {
        text: e.text.slice(a, b),
        spans: rangeSpans(e.spans, a, b),
        block: a === 0 && b === e.text.length ? e.block : undefined,
      },
    ]);
    ev.preventDefault();
    ev.clipboardData.setData("text/html", html);
    ev.clipboardData.setData("text/markdown", md);
    ev.clipboardData.setData("text/plain", e.text.slice(a, b));
  };
  field.onpaste = (ev) => {
    ev.preventDefault();
    const data = ev.clipboardData;
    if (!data) return;
    const markup = data.getData("text/html");
    const plain = data.getData("text/markdown") || data.getData("text/plain");
    const blocks = core.readClipboard(markup || plain, !!markup);
    const range = selection(field) ?? saved;
    const e = core.get(id)!;
    if (!blocks.length || (!markup && !blocks.some((b) => b.block || b.spans?.length))) {
      edit(range, plain);
      return;
    }
    const [a, b] = range;
    const row = span.closest<HTMLElement>(".cn-row")!;
    const siblings = Array.from(row.parentElement!.children) as HTMLElement[];
    const after = siblings
      .slice(siblings.indexOf(row) + 1)
      .find(
        (r) =>
          r.dataset.parent === row.dataset.parent &&
          r.dataset.place === row.dataset.place &&
          r.querySelector('.cn-text[data-act="edit"]'),
      );
    function apply(target: string, block: ClipBlock, offset: number) {
      if (block.block && (!offset || target !== id)) core.setBlockType(target, block.block);
      for (const s of block.spans ?? [])
        for (const [k, v] of Object.entries(s.marks))
          core.formatText(target, s.start + offset, s.len, k as MarkType, v);
    }
    core.breakHistory();
    const first = blocks[0]!;
    if (blocks.length === 1) {
      core.spliceText(id, a, b - a, first.text);
      apply(id, first, a);
    } else {
      core.spliceText(id, a, e.text.length - a, first.text);
      apply(id, first, a);
      for (let i = 1; i < blocks.length; i++) {
        const block = blocks[i]!;
        const last = i === blocks.length - 1;
        const child = core.add(e.place, { text: block.text + (last ? e.text.slice(b) : "") });
        core.moveBlock(child, row.dataset.parent || null, after?.dataset.id ?? null);
        apply(child, block, 0);
        if (last) apply(child, { text: "", spans: rangeSpans(e.spans, b, e.text.length) }, block.text.length);
      }
    }
    saved = [a + first.text.length, a + first.text.length];
    hooks.commit();
    paint();
  };
  field.oninput = (ev) => {
    if (!composing && !(ev as InputEvent).isComposing) syncNative();
  };
  field.addEventListener("compositionstart", () => {
    composing = true;
  });
  field.addEventListener("compositionend", () => {
    composing = false;
    syncNative();
  });
  field.onkeydown = (e) => {
    if (composing || e.isComposing) return;
    remember();
    const mod = e.ctrlKey || e.metaKey;
    if (mod && ["b", "i", "z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      e.stopPropagation();
      const k = e.key.toLowerCase();
      if (k === "b" || k === "i") mark(k === "b" ? "bold" : "italic", "1");
      else history(k === "y" || e.shiftKey);
    } else if (commands.length && ["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Enter") commands.find((c) => c.key === list.get().highlighted)?.run();
      else {
        list.list.move(e.key === "ArrowDown" ? 1 : -1, e);
        highlight();
      }
    } else if (e.key === "Enter" && base === "---") {
      e.preventDefault();
      e.stopPropagation();
      chooseBlock("divider", true);
      close();
    } else if (e.key === "Escape" || (e.key === "Enter" && (mod || !multiline))) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  wrap.addEventListener("focusout", (e) => {
    if (e.relatedTarget && wrap.contains(e.relatedTarget as Node)) return;
    queueMicrotask(() => {
      if (!wrap.contains(document.activeElement) && !composing) close();
    });
  });
  document.addEventListener("selectionchange", remember);
  span.hidden = true;
  span.after(wrap);
  paint();
  if (append) edit(saved, append);
  focus();
  return {
    close,
    connected: () => wrap.isConnected,
    refresh() {
      if (closed || composing) return;
      remember();
      const diff = utf16Splice(base, core.get(id)?.text ?? "");
      saved = [mapped(saved[0], diff), mapped(saved[1], diff)];
      paint();
    },
  };
}
