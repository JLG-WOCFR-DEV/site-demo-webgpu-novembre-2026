import type { BlockType, MarkType, TextSpan } from "./core.ts";

export const blockTypes: BlockType[] = [
  "paragraph",
  "heading1",
  "heading2",
  "heading3",
  "bulletList",
  "numberedList",
  "quote",
  "callout",
  "divider",
  "toggle",
  "code",
  "table",
  "pageLink",
  "image",
];
export const highlights = ["yellow", "green", "blue", "pink", "purple"] as const;

// Une saisie rapide « - » reste une note. Dans le bloc ouvert, « - espace » crée une liste.
const prefixes: Record<string, BlockType> = {
  "#": "heading1",
  "##": "heading2",
  "###": "heading3",
  "-": "bulletList",
  "1.": "numberedList",
  ">": "quote",
  "---": "divider",
  "```": "code",
};
export function markdownBlock(text: string) {
  const match = /^(#{1,3}|1\.|>|---|```|-) (.*)$/s.exec(text);
  return match ? { kind: prefixes[match[1]!]!, text: match[2]! } : null;
}

export function validLink(raw: string): boolean {
  try {
    return /^https?:\/\//i.test(raw) && ["https:", "http:"].includes(new URL(raw).protocol);
  } catch {
    return false;
  }
}

export function richFragment(text: string, spans: TextSpan[], offset = 0, interactive = false) {
  const fragment = document.createDocumentFragment();
  let cursor = offset;
  for (const run of spans) {
    const end = Math.min(text.length, run.start + run.len);
    if (end <= cursor) continue;
    if (run.start > cursor) fragment.append(text.slice(cursor, run.start));
    const { link, date, page } = run.marks;
    const href =
      link && validLink(link)
        ? link
        : date
          ? "?vue=jour&date=" + encodeURIComponent(date)
          : page
            ? "?vue=collections&collection=" + encodeURIComponent(page)
            : null;
    const node = document.createElement(interactive && href ? "a" : "span");
    if (node instanceof HTMLAnchorElement && href) {
      node.href = href;
      node.dataset.glInlineLink = "";
      if (link) {
        node.target = "_blank";
        node.rel = "noopener noreferrer";
      } else if (date) node.dataset.blockDay = date;
      else if (page) node.dataset.blockPage = page;
    }
    node.textContent = text.slice(Math.max(cursor, run.start), end);
    for (const [mark, value] of Object.entries(run.marks)) {
      if (mark === "highlight") node.dataset.highlight = value;
      else if (mark === "link" || mark === "page" || mark === "date") node.dataset[mark] = value;
      else node.classList.add("cn-rich-" + mark);
    }
    fragment.append(node);
    cursor = end;
  }
  fragment.append(text.slice(cursor));
  return fragment;
}

export function hasMark(spans: TextSpan[], start: number, end: number, key: MarkType, value: string) {
  let cursor = start;
  for (const span of spans) {
    if (span.start > cursor) break;
    if (span.start + span.len > cursor && span.marks[key] === value) cursor = span.start + span.len;
  }
  return end > start && cursor >= end;
}

export function rangeSpans(spans: TextSpan[] | undefined, start: number, end: number): TextSpan[] {
  return (spans ?? []).flatMap((s) => {
    const a = Math.max(start, s.start),
      b = Math.min(end, s.start + s.len);
    return b > a ? [{ start: a - start, len: b - a, marks: s.marks }] : [];
  });
}
