import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCore, dayPlace } from "./core.ts";
import { changeSign, readSigns, splitSign, type Sign } from "./bullet-key.ts";
import { parseLine } from "./model.ts";

const wasm = readFileSync(new URL("./wasm/carnet_bg.wasm", import.meta.url));
const sign: Sign = { glyph: "🧑‍🎨", name: "Atelier", color: "camelia" };
test("clé : six signes, validation des préfixes et lecture des préférences anciennes", async () => {
  const core = await createCore(wasm);
  try {
    assert.deepEqual(readSigns(core), []);
    core.setPref("cle", "{");
    assert.deepEqual(readSigns(core), []);
    core.setPref("cle", JSON.stringify([42, null, {}, { ...sign, color: "inconnu" }, sign, sign]));
    assert.deepEqual(readSigns(core), [sign]);
    for (const glyph of ["!", "•", "8", "○", ".", "*", " ", "ab", "\u202e"]) {
      assert.throws(() => changeSign(core, null, { ...sign, glyph }));
    }
    assert.throws(() => changeSign(core, null, sign), /déjà/);
    for (const glyph of ["?", "#", "@", "♧", "✦"]) changeSign(core, null, { ...sign, glyph });
    assert.throws(() => changeSign(core, null, { ...sign, glyph: "$" }), /six/);
    changeSign(core, sign, { ...sign, name: "Peinture" });
    assert.throws(() => changeSign(core, sign, null), /changé/);
    assert.equal(readSigns(core).length, 6);
  } finally { core.free(); }
});

test("clé : une sauvegarde conserve le signe, la suppression rend le préfixe en clair", async () => {
  const core = await createCore(wasm), restored = await createCore(wasm);
  try {
    const p = parseLine("★ . 🧑‍🎨 Peindre demain");
    assert.deepEqual(p.marks, ["priority"]);
    assert.equal(p.kind, "task");
    const id = core.add(dayPlace("2034-03-17"), { kind: p.kind, text: p.text });
    changeSign(core, null, sign);
    restored.apply([core.encodeState()]);
    const raw = restored.get(id)!.text;
    assert.equal(raw, "🧑‍🎨 Peindre demain");
    assert.deepEqual(splitSign(raw, readSigns(restored)), { sign, text: "Peindre demain" });
    assert.equal(splitSign("🧑‍🎨collé", [sign]), null);
    assert.equal(splitSign("🧑‍🎨", [sign]), null);
    changeSign(restored, sign, null);
    assert.equal(restored.get(id)!.text, raw);
    assert.equal(splitSign(raw, readSigns(restored)), null);
  } finally { core.free(); restored.free(); }
});
