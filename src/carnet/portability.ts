import { portage } from "./textes.ts";
import {
  createCore,
  collectionPlace,
  dayPlace,
  type Core,
  type ClipBlock,
  type Entry,
  type MarkType,
  type NewEntry,
  type Place,
} from "./core.ts";
import { importRows } from "./wasm/carnet.js";
import { unzip, zip } from "./backup.ts";
import { databaseId, titleField } from "./database-types.ts";
import { documentTitle, importLinks } from "./import-links.ts";
import { validDay, readJournal, readJournalBlock, restoreJournalLinks, writeJournal, writeJournalRecord } from "./journal-markdown.ts";

const enc = new TextEncoder(),
  limit = 64 * 1024 * 1024;
const filenameText = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/, "");
const clean = (s: string) =>
  [...filenameText(s.normalize("NFC")).replace(/^\.+/, "")].slice(0, 55).join("") || "Page";
const caption = (name: string) => name.replace(/[\r\n]+/g, " ")
  .replace(/[&<>\[\]]/g, (char) => `&#${char.charCodeAt(0)};`)
  .replace(/[\\*#`~_]/g, "\\$&");
type Source = {
  path: string;
  body: string;
  rows?: string[][];
  page?: string;
  header?: ReturnType<typeof readPageHeader>;
  journal?: ReturnType<typeof readJournal>;
};

const pageHeader = /^<!-- carnet-page:v1 (\S+) -->\r?\n# [^\r\n]*\r?\n(?:\r?\n)?/;

function readPageHeader(path: string, body: string) {
  if (!/\.(md|markdown)$/i.test(path)) return;
  const header = pageHeader.exec(body);
  if (header) {
    try {
      const title = decodeURIComponent(header[1]!);
      if (title.trim()) return { title, content: body.slice(header[0].length) };
    } catch { return; }
  }
  // Les premiers ZIP Carnet utilisaient un titre brut et des fichiers à plat.
  const legacy = /^Pages\/([^/]+)-[0-7][0-9A-HJKMNP-TV-Z]{25}\.md$/.exec(path);
  const heading = legacy && /^# ([^\r\n]+)\r?\n\r?\n/.exec(body);
  if (heading && (filenameText(heading[1]!).slice(0, 100) || "Page") === legacy![1]) {
    return { title: heading[1]!, content: body.slice(heading[0].length) };
  }
}

const hashText = async (s: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");

function addClip(core: Core, place: Place, block: ClipBlock, fields?: Omit<NewEntry, "text">) {
  const id = core.add(place, { ...fields, text: block.text, kind: fields?.kind ?? "note" });
  if (block.block) core.setBlockType(id, block.block);
  for (const span of block.spans ?? [])
    for (const [k, v] of Object.entries(span.marks))
      core.formatText(id, span.start, span.len, k as MarkType, v);
  return id;
}

export async function planImport(core: Core, files: File[]) {
  const snapshot = core.encodeState();
  const sources: Source[] = [],
    report: string[] = [];
  let total = 0;
  const read = (path: string, data: Uint8Array) => {
    total += data.length;
    if (total > limit) throw Error(portage.selectionGrande);
    if (
      path.endsWith("/") ||
      path.split("/").some((part) => part.startsWith(".")) ||
      path.startsWith("__MACOSX/")
    )
      return;
    if (!/\.(md|markdown|csv|html?|json)$/i.test(path)) {
      report.push(portage.formatIgnore(path));
      return;
    }
    try {
      const body = new TextDecoder("utf-8", { fatal: true }).decode(data);
      const rows = /\.csv$/i.test(path)
        ? importRows(body, "csv")
        : /\.json$/i.test(path)
          ? importRows(body, "json")
          : undefined;
      if (rows && !rows.length) throw Error(portage.vide);
      sources.push({ path, body, rows, header: readPageHeader(path, body), journal: readJournal(path, body) });
    } catch (e) {
      report.push(path + " · " + String(e));
    }
  };
  for (const f of files) {
    if (f.size > limit) throw Error(portage.fichierGrand);
    const b = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) {
      for (const [path, data] of await unzip(b, limit - total)) {
        // Notion peut emballer son export en plusieurs archives « Part-N ».
        if (/(?:^|\/)Export[^/]*Part[- ]?\d+\.zip$/i.test(path)) {
          for (const [inner, part] of await unzip(data, limit - total))
            read(inner, part);
        } else read(path, data);
      }
    } else read(f.webkitRelativePath || f.name, b);
  }
  const stage = await createCore();
  try {
    stage.apply([snapshot]);
    const before = stage.stateVector();
    const links = importLinks(stage, stage.collections());
    for (const src of sources) {
      const fingerprint = await hashText(src.path + "\0" + src.body);
      const marker = "import:" + fingerprint;
      if (stage.isDismissed(marker)) {
        report.push(portage.dejaImporte(src.path));
        continue;
      }
      stage.dismiss(marker);
      if (!src.journal && !/\.json$/i.test(src.path)) {
        src.page = stage.createCollection(src.header?.title ?? documentTitle(src.path));
        links.add(src.page, src.path);
      } else src.page = "";
    }
    links.reconnect();
    for (const src of sources) {
      if (src.page === undefined) continue;
      let count = 0,
        ignored = 0,
        waiting = 0;
      if (src.journal) {
        ignored += src.journal.ignored;
        for (const record of src.journal.records) {
          const { id, place, kind, state, time, priority, idea, reflection } = record.details;
          const key = `import:carnet-entry:${id}`;
          if (stage.get(id) || stage.isDismissed(key)) { ignored++; continue; }
          const block = readJournalBlock(stage, record);
          const entry = addClip(stage, place, block, {
            kind, time, priority: priority === true, idea: idea === true, reflection: reflection === true,
          });
          if (kind === "task" && state !== "open") stage.setState(entry, state);
          const restored = restoreJournalLinks(stage, entry, block.text, record, href => links.resolveArchivePage(src.path, href));
          if (block.block !== "code") {
            const spans = restored ? stage.get(entry)?.spans : block.spans;
            waiting += links.mark(entry, entry, block.text, spans, src.path);
          }
          if (record.links && !restored) {
            const note = stage.add(place, { kind: "note", text: record.links });
            waiting += links.mark(note, note, record.links, [], src.path);
          }
          stage.dismiss(key);
          count++;
        }
      } else if (src.page === "") {
        for (const [date, body, uuid] of src.rows!) {
          const day = date?.slice(0, 10);
          if (!body || !validDay(day)) {
            ignored++;
            continue;
          }
          const key =
            "import:journal:" + (await hashText(uuid || date + "\0" + body));
          if (stage.isDismissed(key)) {
            ignored++;
            continue;
          }
          stage.add(dayPlace(day), { kind: "note", text: body });
          stage.dismiss(key);
          count++;
        }
      } else {
        const id = src.page, place = collectionPlace(id);
        if (src.rows) {
          stage.enableDatabase(id);
          const headers = src.rows[0]!;
          const title = Math.max(
            0,
            headers.findIndex((h) =>
              /^(nom|titre|name|title)$/i.test(h.trim()),
            ),
          );
          const columns = headers.map((_, i) => i).filter((i) => i !== title);
          const fields = columns.map((i) => ({
            ...titleField,
            id: databaseId(),
            name: headers[i]!.trim() || "Colonne " + (i + 1),
          }));
          for (const f of fields) stage.dbField(id, f);
          for (const row of src.rows.slice(1)) {
            const entry = stage.add(place, {
              kind: "note",
              text: row[title] || portage.sansTitre,
            });
            fields.forEach((f, i) => {
              const value = row[columns[i]!];
              if (value) stage.dbCell(id, entry, f.id, value);
            });
            count++;
          }
        } else {
          const html = /\.html?$/i.test(src.path);
          for (const b of stage.readClipboard(src.header?.content ?? src.body, html)) {
            if (!b.text && b.block !== "divider") continue;
            const entry = addClip(stage, place, b);
            if (b.block !== "code") waiting += links.mark(entry, id, b.text, b.spans);
            count++;
          }
        }
      }
      report.push(portage.lignesImportees(src.path, count, ignored, waiting));
    }
    return { update: stage.diff(before), report };
  } finally {
    stage.free();
  }
}

const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';

function relativeLink(from: string, to: string) {
  const dir = from.split("/").slice(0, -1), dest = to.split("/");
  let common = 0;
  while (common < dir.length && dir[common] === dest[common]) common++;
  return "../".repeat(dir.length - common) + dest.slice(common).map((part) =>
    encodeURIComponent(part).replaceAll("(", "%28").replaceAll(")", "%29"),
  ).join("/");
}

export function markdownArchive(core: Core, month: string) {
  const files: { name: string; data: Uint8Array }[] = [];
  const add = (name: string, text: string) =>
    files.push({ name, data: enc.encode(text) });
  const collections = core.collections();
  const paths = new Map<string, string>();
  for (const c of collections) {
    const parent = c.parent && paths.get(c.parent);
    paths.set(c.id, `${parent || "Pages"}/${clean(c.name)}-${c.id}`);
  }
  const labels = new Map(collections.map((c) => [c.id, caption(c.name)]));
  const references = (e: Entry, from: string) => {
    const targets = new Set([
      e.options?.page,
      ...(e.spans || []).map((s) => s.marks.page),
    ]);
    const links: string[] = [], hrefs = new Map<string, string>();
    for (const id of targets) {
      if (!id) continue;
      const path = paths.get(id);
      if (!path) continue;
      const label = labels.get(id)!;
      const href = relativeLink(from, path + ".md");
      hrefs.set(id, href);
      links.push(`[↗ ${label}](${href})`);
    }
    return { links: links.join(" "), hrefs };
  };
  const md = (e: Entry, from: string) => {
    const { links } = references(e, from);
    const text = core.writeClipboard([{
      text: e.text,
      spans: e.spans || [],
      block: e.block || null,
    }])[1];
    return (
      (e.kind === "task" ? (e.state === "done" ? "- [x] " : "- [ ] ") : "") +
      (e.time ? e.time + " " : "") +
      text +
      (links ? "\n\n" + links : "")
    );
  };
  for (const c of collections) {
    const path = paths.get(c.id)! + ".md";
    add(
      path,
      `<!-- carnet-page:v1 ${encodeURIComponent(c.name)} -->\n# ${labels.get(c.id)}\n\n` +
        (core.collectionView(c.id)?.lines || []).map((e) => md(e, path)).join("\n\n") +
        "\n",
    );
    const spec = core.dbSpec(c.id);
    if (!spec) continue;
    const rows = [["Titre", ...spec.fields.map((f) => f.name)]];
    for (let offset = 0; ; ) {
      const result = core.dbQuery(c.id, {}, month, offset, 100);
      for (const row of result.rows)
        rows.push([
          row.title,
          ...spec.fields.map((f) => {
            const v = row.values[f.id];
            return v == null
              ? ""
              : typeof v === "object"
                ? JSON.stringify(v)
                : String(v);
          }),
        ]);
      offset += result.rows.length;
      if (offset >= result.total || !result.rows.length) break;
    }
    add(
      `Bases/${clean(c.name)}-${c.id}.csv`,
      rows.map((r) => r.map(quote).join(",")).join("\r\n") + "\r\n",
    );
  }
  const journal = new Map<string, string[]>();
  for (const e of core.all()) {
    if (e.deletedAt || e.place.scope.startsWith("collection:")) continue;
    const key = e.place.scope === "day" ? e.place.day! : e.place.scope;
    const group = journal.get(key) || [];
    const { links, hrefs } = references(e, "Journal/" + clean(key) + ".md");
    group.push(writeJournalRecord(core, e, links, hrefs));
    journal.set(key, group);
  }
  for (const [key, lines] of journal)
    add(
      "Journal/" + clean(key) + ".md",
      writeJournal(key, lines),
    );
  if (!files.length) add("Carnet.md", "# Carnet\n");
  return zip(files);
}
