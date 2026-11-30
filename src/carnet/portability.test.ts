import test from "node:test";
import assert from "node:assert/strict";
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
