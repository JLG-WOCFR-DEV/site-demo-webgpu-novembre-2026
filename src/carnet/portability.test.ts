import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { collectionPlace, createCore, dayPlace, monthPlace, weekPlace } from "./core.ts";
import { planImport, markdownArchive } from "./portability.ts";
import { dueTasks } from "./mobile-tools.ts";
import { unzip, zip } from "./backup.ts";

test("P14 · archive Notion, liens Obsidian, HTML, journal JSON et réimportation", async () => {
  const core = await createCore(
    await readFile(new URL("./wasm/carnet_bg.wasm", import.meta.url)),
  );
  const enc = new TextEncoder(),
    sources = {
      "Atlas.md":
        "# Atlas\nUne **note**, [[Lecture]] et [la suite](Atlas/Lecture.md)",
      "Atlas/Lecture.md": "Une idée",
      "Livres.csv": 'Auteur,Titre\r\n"A\nB","Premier, livre"\r\n',
      "Note.html": "<p>Été <b>doré</b></p>",
      "Journal.json": JSON.stringify({
        entries: [
          {
            uuid: "mon-mardi",
            creationDate: "2026-12-01T10:00:00Z",
            text: "Mon mardi",
          },
        ],
      }),
      "photo.bin": "x",
    };
  const file = new File(
    [
      zip(
        Object.entries(sources).map(([name, value]) => ({
          name,
          data: enc.encode(value),
        })),
      ) as BlobPart,
    ],
    "notion.zip",
  );
  try {
    const bundle = new File(
      [
        zip([
          {
            name: "Export-notion-Part-1.zip",
            data: new Uint8Array(await file.arrayBuffer()),
          },
        ]) as BlobPart,
      ],
      "notion-complet.zip",
    );
    const first = await planImport(core, [bundle]);
    core.apply([first.update]);
    assert.ok(first.report.some((line) => line.includes("photo.bin")));
    const get = (name: string) =>
      core.collections().find((x) => x.name === name)!.id;
    assert.equal(
      core.collections().find((x) => x.id === get("Lecture"))!.parent,
      get("Atlas"),
    );
    assert.ok(core.backlinks(get("Lecture")).length);
    assert.ok(
      core
        .all()
        .some((e) => e.place.day === "2026-12-01" && e.text === "Mon mardi"),
    );
    assert.ok(
      core
        .all()
        .some(
          (e) => e.text === "Été doré" && e.spans?.some((s) => s.marks.bold),
        ),
    );
    const n = core.all().length;
    core.apply([(await planImport(core, [file])).update]);
    assert.equal(core.all().length, n);
    const again = new File(
      [
        JSON.stringify({
          entries: [
            {
              uuid: "mon-mardi",
              date: "2026-12-01",
              text: "Mon mardi, modifié",
            },
          ],
        }),
      ],
      "Journal suivant.json",
    );
    core.apply([(await planImport(core, [again])).update]);
    assert.equal(core.all().length, n);
    const out = await unzip(markdownArchive(core, "2026-12"));
    const csv = [...out].find(([k]) => k.endsWith(".csv"))!;
    assert.match(new TextDecoder().decode(csv[1]), /"Premier, livre","A\nB"/);
    assert.ok(out.has("Journal/2026-12-01.md"));
    const atlas = [...out].find(([name]) => name.startsWith("Pages/Atlas-"))!;
    assert.ok(
      new TextDecoder()
        .decode(atlas[1])
        .includes(`Atlas-${get("Atlas")}/Lecture-${get("Lecture")}.md`),
    );
    const day = "2026-12-01",
      at = new Date(day + "T09:00").getTime();
    const id = core.add(
      { scope: "day", day },
      { text: "À faire", kind: "task", time: "09:00" },
    );
    assert.equal(dueTasks(core.all(), at, at - 60000)[0]?.id, id);
    core.setState(id, "done");
    assert.equal(dueTasks(core.all(), at, at - 60000).length, 0);
  } finally {
    core.free();
  }
});

test("P14 · un ZIP Markdown Carnet retrouve ses titres, son arborescence et ses liens", async () => {
  const wasm = await readFile(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const original = await createCore(wasm), reopened = await createCore(wasm);
  try {
    const root = original.createCollection(".Atlas #1 (été) %");
    const left = original.createCollection("Lecture [soir]");
    const right = original.createCollection("Lecture [soir]");
    const leaf = original.createCollection("Carnet\nintime");
    const outside = original.createCollection("Autre atlas");
    original.movePage(left, root, null);
    original.movePage(right, outside, null);
    original.movePage(leaf, left, null);
    original.enableDatabase(root);
    const link = (place: ReturnType<typeof collectionPlace>, text: string, target: string) => {
      const id = original.add(place, { kind: "note", text });
      original.formatText(id, 0, text.length, "page", target);
      return id;
    };
    link(collectionPlace(root), "Emprunter ce chemin", left);
    const code = link(collectionPlace(leaf), "une();\ndeux();", outside);
    original.setBlockType(code, "code");
    link(collectionPlace(right), "Remonter à l’atlas", root);
    original.add(collectionPlace(left), { kind: "note", text: "Première lecture" });
    link(dayPlace("2026-12-01"), "Depuis le journal", leaf);

    const bytes = markdownArchive(original, "2026-12");
    const files = await unzip(bytes);
    const parentDir = `Pages/Atlas #1 (été) %-${root}`;
    const childDir = `${parentDir}/Lecture [soir]-${left}`;
    assert.ok(files.has(parentDir + ".md"));
    assert.ok(files.has(childDir + ".md"));
    assert.ok(files.has(`${childDir}/Carnet_intime-${leaf}.md`));
    assert.ok(files.has(`Bases/Atlas #1 (été) %-${root}.csv`));
    const archive = new File([bytes as BlobPart], "carnet-pages.zip");
    const apply = async (file: File) => {
      const { update, report } = await planImport(reopened, [file]);
      reopened.apply([update]);
      return report;
    };
    assert.ok((await apply(archive)).every(line => !line.includes("en attente")));
    const pages = reopened.collections();
    const atlas = pages.find(p => p.name === ".Atlas #1 (été) %")!;
    const other = pages.find(p => p.name === "Autre atlas")!;
    const reading = pages.find(p => p.name === "Lecture [soir]" && p.parent === atlas.id)!;
    const otherReading = pages.find(p => p.name === "Lecture [soir]" && p.parent === other.id)!;
    const intimate = pages.find(p => p.name === "Carnet\nintime" && p.parent === reading.id)!;
    const links = (id: string) => reopened.collectionView(id)!.lines.flatMap(e =>
      e.spans?.flatMap(span => span.marks.page ? [span.marks.page] : []) ?? []);
    assert.deepEqual(links(atlas.id), [reading.id]);
    assert.deepEqual(links(otherReading.id), [atlas.id]);
    assert.deepEqual(links(intimate.id), [other.id]);
    const journalLink = reopened.dayView("2026-12-01", "2026-12-01", 0).lines.find(e => e.text === "Depuis le journal")!;
    assert.deepEqual(journalLink.spans, [{ start: 0, len: journalLink.text.length, marks: { page: intimate.id } }]);
    assert.deepEqual(reopened.collectionView(reading.id)!.lines.map(e => e.text), ["Première lecture"]);
    assert.equal(reopened.collectionView(intimate.id)!.lines.find(e => e.block === "code")?.text, "une();\ndeux();");
    await apply(archive);
    assert.deepEqual(reopened.collections(), pages);

    const legacy = `Pages/Vieil atlas-${root}.md`;
    await apply(bundle({ [legacy]: "# Vieil atlas\n\n## Une note d’époque\n" }));
    const restored = reopened.collections().find(p => p.name === "Vieil atlas")!;
    assert.deepEqual(reopened.collectionView(restored.id)!.lines.map(e => e.text), ["Une note d’époque"]);
  } finally { original.free(); reopened.free(); }
});

test("P14 · le journal Markdown retrouve ses dates, ses puces et ses heures sans doublons", async () => {
  const wasm = await readFile(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const source = await createCore(wasm), target = await createCore(wasm);
  const day = dayPlace("2024-02-29"), week = weekPlace("2024-02-26");
  const appointment = monthPlace("2024-02", day.day), month = monthPlace("2024-02");
  const note = "Un titre littéral\n# À garder\n\n- [x] exemple";
  const code = "console.log(1)\n<!-- carnet-entry:v1 exemple -->\n\n<!-- carnet-entry-links:v1 -->";
  try {
    const done = source.add(day, { kind: "task", time: "09:45", text: "Achevé" });
    source.setState(done, "done");
    const cancelled = source.add(day, { kind: "task", time: "10:15", text: "Annulé" });
    source.setState(cancelled, "cancelled");
    source.add(day, { kind: "task", time: "11:30", text: "Échéance", priority: true });
    source.add(week, { kind: "note", text: "Cette semaine" });
    source.add(appointment, { kind: "event", time: "15:00", text: "Rendez-vous" });
    const formatted = source.add(month, { kind: "note", text: note, reflection: true });
    source.formatText(formatted, 0, note.indexOf("\n\n"), "bold", "1");
    const codeId = source.add(day, { kind: "note", text: code });
    source.setBlockType(codeId, "code");
    const exportFile = () => new File([markdownArchive(source, "2024-02") as BlobPart], "carnet-pages.zip");
    const files = await unzip(markdownArchive(source, "2024-02"));
    const dayMarkdown = new TextDecoder().decode(files.get("Journal/2024-02-29.md"));
    assert.match(dayMarkdown, /- \[x\] 09:45 Achevé/);
    assert.match(dayMarkdown, /- \[-\] 10:15 Annulé/);
    const receive = async (core: typeof source, ...files: File[]) => {
      const { update, report } = await planImport(core, files);
      core.apply([update]);
      return report;
    };
    assert.ok((await receive(target, exportFile())).every(line => !line.includes("ignorée")));
    const compare = ({ place, text, block, kind, state, time, priority, reflection }: ReturnType<typeof source.all>[number]) =>
      ({ place, text, block, kind, state, time, priority, reflection });
    assert.deepEqual(target.all().map(compare).sort((a, b) => a.text.localeCompare(b.text)),
      source.all().map(compare).sort((a, b) => a.text.localeCompare(b.text)));
    assert.deepEqual(target.all().find(e => e.text === note)?.spans?.filter(s => s.marks.bold)
      .map(s => note.slice(s.start, s.start + s.len)), ["Un titre littéral", "# À garder"]);
    const at = new Date("2024-02-29T11:30").getTime();
    assert.deepEqual(dueTasks(target.all(), at, at - 60_000).map(e => e.text), ["Échéance"]);
    await receive(source, exportFile());
    assert.equal(source.all().length, 7, "réimporter son propre export n’ajoute rien");
    source.add(day, { kind: "note", text: "Nouvelle note" });
    await receive(target, exportFile());
    assert.equal(target.all().length, 8, "un export enrichi n’ajoute que la nouvelle entrée");
    const malformed = encodeURIComponent(JSON.stringify({ id: done, place: { ...week, day: day.day }, kind: "note", state: "open", time: null }));
    const report = await receive(target, bundle({
      "Journal/carnet-abimé.md": `<!-- carnet-journal:v1 -->\n# semaine\n\n<!-- carnet-entry:v1 ${malformed} -->\nIgnorer ce bloc\n\n`,
      "Journal/2024-02-28.md": "# Document externe\n- [x] Coché dans un autre outil",
    }));
    assert.ok(report.some(line => line.includes("1 entrée ignorée")));
    assert.ok(target.collections().some(p => p.name === "2024-02-28"));
    assert.equal(target.all().filter(e => e.place.scope === "day").length, 5);
  } finally { source.free(); target.free(); }
});

const bundle = (files: Record<string, string>) => new File([
  zip(Object.entries(files).map(([name, text]) => ({ name, data: new TextEncoder().encode(text) }))) as BlobPart,
], "carnet-en-lots.zip");

test("P14 · un import en plusieurs lots retrouve le bon chemin après réouverture et renommage", async () => {
  const wasm = await readFile(new URL("./wasm/carnet_bg.wasm", import.meta.url));
  const first = await createCore(wasm), reopened = await createCore(wasm);
  const add = async (core: typeof first, files: Record<string, string>) => {
    const plan = await planImport(core, [bundle(files)]);
    core.apply([plan.update]);
  };
  const line = (core: typeof first, text: string) => core.all().find(entry => entry.text.includes(text))!;
  const marks = (core: typeof first, text: string) => line(core, text).spans?.flatMap(span => span.marks.page ? [span.marks.page] : []) ?? [];
  const pageOf = (core: typeof first, text: string) => line(core, text).place.scope.slice("collection:".length);
  try {
    const legacy = first.createCollection("Archive ancienne");
    first.add({ scope: "collection:" + legacy, day: null }, { text: "Document déjà présent" });
    first.dismiss("import:" + createHash("sha256").update("Archive ancienne.md\0Document déjà présent").digest("hex"));
    await add(first, {
      "Atlas/Lecture.md": [
        "Lecture dans Atlas", "[Retour](../Atlas.md#Index)", "[[Atlas|Aller à l'atlas]]",
        "[[Atlas|Lien choisi dans Carnet]]", "`[Exemple](../Atlas.md)`",
      ].join("\n"),
      "Autre/Lecture.md": "Lecture ailleurs",
    });
    const atlasReading = pageOf(first, "Lecture dans Atlas"), otherReading = pageOf(first, "Lecture ailleurs");
    assert.deepEqual(marks(first, "Retour"), []);
    assert.equal(first.collections().find(page => page.id === atlasReading)!.parent, undefined);
    first.renameCollection(atlasReading, "Lecture renommée");
    const manual = first.createCollection("Classement manuel");
    first.movePage(otherReading, manual, null);
    const ownLink = line(first, "Lien choisi dans Carnet");
    first.formatText(ownLink.id, 0, ownLink.text.length, "page", manual);
    reopened.apply([first.encodeState()]);

    await add(reopened, {
      "Atlas.md": "Le dossier Atlas\n[Relire](Atlas/Lecture.md)\n[[Autre/Lecture|Lecture ailleurs]]",
      "Autre.md": "Le dossier Autre",
      "Atlas/Annexe.md": "Une annexe",
      "Index.md": "Sans chemin [[Lecture]]\n[[Archive ancienne|Revoir l'archive]]",
      "Archive ancienne.md": "Document déjà présent",
    });
    const atlas = pageOf(reopened, "Le dossier Atlas");
    assert.equal(reopened.collections().find(page => page.id === atlasReading)!.parent, atlas);
    assert.equal(reopened.collections().find(page => page.id === otherReading)!.parent, manual);
    assert.equal(reopened.collections().find(page => page.id === pageOf(reopened, "Une annexe"))!.parent, atlas);
    assert.deepEqual(marks(reopened, "Retour"), [atlas], "le lien Markdown en attente retrouve sa cible");
    assert.deepEqual(marks(reopened, "Aller à l'atlas"), [atlas], "le lien Obsidian en attente retrouve sa cible");
    assert.deepEqual(marks(reopened, "Lien choisi dans Carnet"), [manual], "un lien choisi dans Carnet garde sa cible");
    assert.deepEqual(marks(reopened, "Relire"), [atlasReading], "le lien suit le chemin d'origine malgré le renommage");
    assert.deepEqual(marks(reopened, "Autre/Lecture"), [otherReading], "le chemin exact distingue les homonymes");
    assert.deepEqual(marks(reopened, "Sans chemin"), [], "un nom ambigu reste sans cible");
    assert.deepEqual(marks(reopened, "Exemple"), [], "le code littéral reste en code");
    assert.deepEqual(marks(reopened, "Revoir l'archive"), [legacy]);
    assert.equal(reopened.collections().filter(page => page.name === "Archive ancienne").length, 1);
  } finally { first.free(); reopened.free(); }
});
