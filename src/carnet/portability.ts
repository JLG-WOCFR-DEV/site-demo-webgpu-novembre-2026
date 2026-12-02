import { portage } from "./textes.ts";
import {
  createCore,
  collectionPlace,
  dayPlace,
  type Core,
  type ClipBlock,
  type Entry,
  type MarkType,
} from "./core.ts";
import { importRows } from "./wasm/carnet.js";
import { unzip, zip } from "./backup.ts";
import { databaseId, titleField } from "./database-types.ts";

const enc = new TextEncoder(),
  limit = 64 * 1024 * 1024;
const stem = (p: string) => p.replace(/\.[^/.]+$/, "");
const label = (p: string) =>
  stem(p.split("/").pop()!).replace(/ [0-9a-f]{32}$/i, "");
const clean = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/, "")
    .slice(0, 100) || "Page";
type Source = { path: string; body: string; rows?: string[][]; page?: string };
const hashText = async (s: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
function localPath(base: string, ref: string) {
  const parts: string[] = [];
  for (const p of (base ? base + "/" : "").concat(ref).split("/")) {
    if (p === "..") {
      if (!parts.length) return "";
      parts.pop();
    } else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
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
      sources.push({ path, body, rows });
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
    const existing = stage.collections();
    const pages = new Map<string, string>(),
      byName = new Map<string, string[]>();
    for (const src of sources) {
      const fingerprint = await hashText(src.path + "\0" + src.body);
      const marker = "import:" + fingerprint;
      if (stage.isDismissed(marker)) {
        report.push(portage.dejaImporte(src.path));
        continue;
      }
      stage.dismiss(marker);
      if (!/\.json$/i.test(src.path)) {
        src.page = stage.createCollection(label(src.path));
        pages.set(stem(src.path), src.page);
        const name = label(src.path);
        byName.set(name, [...(byName.get(name) || []), src.page]);
      } else src.page = "";
    }
    for (const p of existing)
      byName.set(p.name, [...(byName.get(p.name) || []), p.id]);
    for (const src of sources) {
      if (src.page === undefined) continue;
      let count = 0,
        ignored = 0;
      if (src.page === "") {
        for (const [date, body, uuid] of src.rows!) {
          const day = date?.slice(0, 10);
          if (
            !body ||
            !day ||
            !/^\d{4}-\d\d-\d\d$/.test(day) ||
            !Number.isFinite(Date.parse(day)) ||
            new Date(day).toISOString().slice(0, 10) !== day
          ) {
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
        const id = src.page,
          place = collectionPlace(id),
          dir = src.path.split("/").slice(0, -1).join("/");
        const parent = pages.get(dir);
        if (parent && parent !== id) stage.movePage(id, parent, null);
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
          // Notion exporte ses liens de pages comme des chemins Markdown relatifs.
          const html = /\.html?$/i.test(src.path);
          const source = html
            ? src.body
            : src.body.replace(
                /(?<!!)\[([^\]]+)\]\(([^()]+?\.(?:md|csv))(?:#[^)]*)?\)/gi,
                (all, name, path) => {
                  let decoded: string;
                  try {
                    decoded = decodeURIComponent(path);
                  } catch {
                    return all;
                  }
                  const key = localPath(dir, stem(decoded));
                  return pages.has(key) ? "[[" + key + "|" + name + "]]" : all;
                },
              );
          for (const b of stage.readClipboard(source, html)) {
            if (!b.text && b.block !== "divider") continue;
            const entry = stage.add(place, { kind: "note", text: b.text });
            if (b.block) stage.setBlockType(entry, b.block);
            for (const span of b.spans || [])
              for (const [k, v] of Object.entries(span.marks))
                stage.formatText(entry, span.start, span.len, k as MarkType, v);
            if (b.block !== "code")
              for (const m of b.text.matchAll(
                /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g,
              )) {
                const ref = m[1]!.replace(/\.md$/i, ""),
                  options = byName.get(ref);
                const target =
                  pages.get(localPath(dir, ref)) ||
                  pages.get(ref) ||
                  (options?.length === 1 ? options[0] : null);
                if (target)
                  stage.formatText(
                    entry,
                    m.index!,
                    m[0].length,
                    "page",
                    target,
                  );
                else ignored++;
              }
            count++;
          }
        }
      }
      report.push(portage.lignesImportees(src.path, count, ignored));
    }
    return { update: stage.diff(before), report };
  } finally {
    stage.free();
  }
}

const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
export function markdownArchive(core: Core, month: string) {
  const files: { name: string; data: Uint8Array }[] = [];
  const add = (name: string, text: string) =>
    files.push({ name, data: enc.encode(text) });
  const collections = core.collections();
  const filenames = new Map(
    collections.map((c) => [c.id, clean(c.name) + "-" + c.id + ".md"]),
  );
  const names = new Map(collections.map((c) => [c.id, c.name]));
  const md = (e: Entry) => {
    const targets = new Set([
      e.options?.page,
      ...(e.spans || []).map((s) => s.marks.page),
    ]);
    const links: string[] = [];
    for (const id of targets) {
      if (!id) continue;
      const filename = filenames.get(id);
      if (filename) {
        const label = names.get(id)!.replace(/[\\[\]]/g, "\\$&");
        links.push(
          "[↗ " +
            label +
            "](../Pages/" +
            encodeURIComponent(filename)
              .replaceAll("(", "%28")
              .replaceAll(")", "%29") +
            ")",
        );
      }
    }
    const b: ClipBlock = {
      text: e.text,
      spans: e.spans || [],
      block: e.block || null,
    };
    const text = core.writeClipboard([b])[1];
    return (
      (e.kind === "task" ? (e.state === "done" ? "- [x] " : "- [ ] ") : "") +
      (e.time ? e.time + " " : "") +
      text +
      (links.length ? " " + links.join(" ") : "")
    );
  };
  for (const c of collections) {
    const name = "Pages/" + clean(c.name) + "-" + c.id;
    add(
      name + ".md",
      "# " +
        c.name +
        "\n\n" +
        (core.collectionView(c.id)?.lines || []).map(md).join("\n\n") +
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
      name + ".csv",
      rows.map((r) => r.map(quote).join(",")).join("\r\n") + "\r\n",
    );
  }
  const journal = new Map<string, string[]>();
  for (const e of core.all()) {
    if (e.deletedAt || e.place.scope.startsWith("collection:")) continue;
    const key = e.place.scope === "day" ? e.place.day! : e.place.scope;
    const group = journal.get(key) || [];
    group.push(
      (e.place.scope !== "day" && e.place.day ? e.place.day + " · " : "") +
        md(e),
    );
    journal.set(key, group);
  }
  for (const [key, lines] of journal)
    add(
      "Journal/" + clean(key) + ".md",
      "# " + key + "\n\n" + lines.join("\n\n") + "\n",
    );
  if (!files.length) add("Carnet.md", "# Carnet\n");
  return zip(files);
}
