import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createCore } from "./core.ts";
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
        .includes("../Pages/Lecture-" + get("Lecture") + ".md"),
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
