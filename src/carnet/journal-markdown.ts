import type { BlockType, ClipBlock, Core, Entry, Place, TextSpan } from "./core.ts";

const journalHeader = /^<!-- carnet-journal:v1 -->\n# [^\n]*\n/;
const linksLine = "<!-- carnet-entry-links:v1 -->\n";
const journalComment = /^\\*<!-- carnet-entry(?:-links)?:v1\b/gm;

const blockPrefix: Partial<Record<BlockType, string>> = {
  heading1: "# ", heading2: "## ", heading3: "### ", quote: "> ",
  bulletList: "- ", numberedList: "1. ", divider: "", code: "", paragraph: "",
};

type Details = Pick<Entry, "id" | "place" | "kind" | "state" | "time"> &
  Partial<Pick<Entry, "priority" | "idea" | "reflection" | "block">> & { references?: PageReference[] };
type JournalRecord = { details: Details; markdown: string; links: string };
type PageReference = { href: string; text?: string; start?: number };

/** Date calendaire sans fuseau, validée sans normaliser les jours inexistants. */
export function validDay(day: unknown): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

function validPlace(place: Place | undefined) {
  if (typeof place?.scope !== "string") return false;
  const { scope, day } = place;
  if (scope === "day") return validDay(day);
  const period = scope.slice(scope.indexOf(":") + 1);
  if (scope.startsWith("week:")) {
    return day === null && validDay(period) && new Date(period).getUTCDay() === 1;
  }
  return /^month:\d{4}-(0[1-9]|1[0-2])$/.test(scope) &&
    (day === null || (validDay(day) && day.slice(0, 7) === period));
}

function decodeDetails(raw: string): Details | undefined {
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as Details;
    if (!data || typeof data.id !== "string" || !/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(data.id) ||
        !validPlace(data.place) || !["note", "event", "task"].includes(data.kind) ||
        !["open", "done", "cancelled"].includes(data.state) ||
        !(data.time === null || (typeof data.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)))) return;
    return data;
  } catch { return; }
}

function visiblePrefix({ place, kind, state, time }: Details) {
  const day = place.scope !== "day" && place.day ? place.day + " · " : "";
  const bullet = kind === "task" ? `- [${state === "done" ? "x" : state === "cancelled" ? "-" : " "}] ` : kind === "event" ? "○ " : "";
  return bullet + day + (time ? time + " " : "");
}

function journalMarkdown(core: Core, { text, spans = [], block = null }: ClipBlock) {
  if (!text.includes("\n") || block === "code" || block === "divider") {
    return core.writeClipboard([{ text, spans, block }])[1];
  }
  // Le lecteur Markdown traite chaque ligne séparément. Fermer puis rouvrir les marques de part et d’autre du saut.
  let start = 0, firstSpan = 0;
  const lines = text.split("\n").map((line, index) => {
    const end = start + line.length;
    while (firstSpan < spans.length && spans[firstSpan]!.start + spans[firstSpan]!.len <= start) firstSpan++;
    const marks: TextSpan[] = [];
    for (let i = firstSpan; i < spans.length && spans[i]!.start < end; i++) {
      const span = spans[i]!;
      const from = Math.max(start, span.start);
      const to = Math.min(end, span.start + span.len);
      if (from < to) marks.push({ ...span, start: from - start, len: to - from });
    }
    start = end + 1;
    return { text: line, spans: marks, block: index === 0 ? block : null };
  });
  return core.writeClipboard(lines)[1];
}

export function writeJournalRecord(core: Core, entry: Entry, links: string, hrefs: Map<string, string>) {
  const { id, place, kind, state, time, priority, idea, reflection, block } = entry;
  const details: Details = { id, place, kind, state, time, priority, idea, reflection, block };
  if (hrefs.size) {
    const option = entry.options?.page && hrefs.get(entry.options.page);
    const references: PageReference[] = option && block === "pageLink" ? [{ href: option }] : [];
    for (const span of entry.spans ?? []) {
      const href = span.marks.page && hrefs.get(span.marks.page);
      if (href) references.push({ href, start: span.start, text: entry.text.slice(span.start, span.start + span.len) });
    }
    if (references.length) details.references = references;
  }
  const markdown = journalMarkdown(core, { ...entry, block: block ?? null });
  const content = (visiblePrefix(details) + markdown).replace(journalComment, "\\$&");
  return `<!-- carnet-entry:v1 ${encodeURIComponent(JSON.stringify(details))} -->\n` +
    content + (links ? "\n\n" + linksLine + links : "");
}

export function writeJournal(title: string, records: string[]) {
  return `<!-- carnet-journal:v1 -->\n# ${title}\n\n${records.join("\n\n")}\n\n`;
}

export function readJournal(path: string, body: string) {
  if (!/\.(md|markdown)$/i.test(path)) return;
  const text = body.replaceAll("\r\n", "\n");
  if (!journalHeader.test(text)) return;
  const starts = [...text.matchAll(/^<!-- carnet-entry:v1 (\S+) -->\n/gm)];
  if (!starts.length) return;
  const records: JournalRecord[] = [];
  let ignored = 0;
  for (const [i, start] of starts.entries()) {
    const details = decodeDetails(start[1]!);
    if (!details) { ignored++; continue; }
    const content = text.slice(start.index + start[0].length, starts[i + 1]?.index).replace(/\n\n$/, "");
    const footer = content.indexOf("\n\n" + linksLine);
    const links = footer < 0 ? "" : content.slice(footer + 2 + linksLine.length);
    let markdown = (footer < 0 ? content : content.slice(0, footer)).replace(journalComment, (escaped) => escaped.slice(1));
    const prefix = visiblePrefix(details);
    if (markdown.startsWith(prefix)) markdown = markdown.slice(prefix.length);
    records.push({ details, markdown, links });
  }
  return { records, ignored };
}

export function readJournalBlock(core: Core, { markdown, details }: JournalRecord): ClipBlock {
  const block = typeof details.block === "string" && Object.hasOwn(blockPrefix, details.block) ? details.block : null;
  if (block === "code" || block === "divider") {
    const clip = core.readClipboard(markdown, false)[0];
    if (clip?.block === block) return clip;
  }
  const prefix = block ? blockPrefix[block]! : "";
  const text = markdown.startsWith(prefix) ? markdown.slice(prefix.length) : markdown;
  // Le retrait empêche le lecteur du presse-papiers de transformer une ligne de texte en titre ou en liste.
  const clips = core.readClipboard(text.split("\n").map(line => " " + line).join("\n"), false);
  const spans: TextSpan[] = [];
  let offset = 0;
  const lines = clips.map(clip => {
    const line = clip.text.slice(1);
    for (const span of clip.spans ?? []) spans.push({ ...span, start: offset + span.start - 1 });
    offset += line.length + 1;
    return line;
  });
  return { text: lines.join("\n"), block, spans };
}

export function restoreJournalLinks(core: Core, id: string, text: string, record: JournalRecord, resolve: (href: string) => string | null | undefined) {
  const refs = record.details.references;
  if (!Array.isArray(refs) || !refs.length) return false;
  const marks: { page: string; start: number; len: number }[] = [];
  let pageLink: string | undefined;
  for (const ref of refs) {
    if (typeof ref?.href !== "string") return false;
    const page = resolve(ref.href);
    if (!page) return false;
    if (ref.start === undefined && record.details.block === "pageLink") { pageLink = page; continue; }
    const { start, text: label } = ref;
    if (typeof start !== "number" || !Number.isSafeInteger(start) || start < 0 || !label ||
        typeof label !== "string" || /[\uD800-\uDFFF]/u.test(label) || text.slice(start, start + label.length) !== label) return false;
    marks.push({ page, start, len: label.length });
  }
  if (pageLink) {
    core.setBlockType(id, "pageLink");
    core.setBlockOption(id, "page", pageLink);
  }
  for (const { page, start, len } of marks) core.formatText(id, start, len, "page", page);
  return true;
}
