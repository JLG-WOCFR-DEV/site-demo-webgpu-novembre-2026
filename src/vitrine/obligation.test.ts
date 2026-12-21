import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { creerRegistreObligations } from "./obligation.ts";

describe("vitrine/obligation — suivi linéaire des ressources (inspiré de Rattle / AnTT)", () => {
  it("trace l'acquisition puis la libération unique de chaque ressource", () => {
    const reg = creerRegistreObligations<"copie" | "voile">();
    let nettoyages = 0;

    reg.acquerir("copie", () => { nettoyages++; }, "aller");
    reg.acquerir("voile", () => { nettoyages++; }, "aller");
    assert.deepEqual(reg.actives(), ["copie", "voile"]);

    assert.equal(reg.liberer("copie", "relais"), true);
    assert.equal(reg.liberer("copie", "doublon"), false);
    assert.equal(nettoyages, 1);

    assert.equal(reg.toutLiberer("fin"), 1);
    assert.equal(nettoyages, 2);
    assert.deepEqual(reg.actives(), []);
    assert.deepEqual(
      reg.trace().map((e) => `${e.type}:${e.ressource}`),
      ["acquerir:copie", "acquerir:voile", "liberer:copie", "liberer:voile"],
    );
  });

  it("refuse (fail-closed) d'acquérir une ressource déjà active sans libération préalable", () => {
    const reg = creerRegistreObligations<"copie">();
    reg.acquerir("copie", () => {});
    assert.throws(() => reg.acquerir("copie", () => {}), /Obligation linéaire déjà active/);
  });

  it("libère en ordre inverse (LIFO) même si un nettoyage lève une erreur", () => {
    const reg = creerRegistreObligations<"a" | "b" | "c">();
    const ordre: string[] = [];

    reg.acquerir("a", () => { ordre.push("a"); });
    reg.acquerir("b", () => {
      ordre.push("b");
      throw new Error("échec b");
    });
    reg.acquerir("c", () => { ordre.push("c"); });

    assert.throws(() => reg.toutLiberer("panne"), /échec b/);
    assert.deepEqual(ordre, ["c", "b", "a"]);
    assert.deepEqual(reg.actives(), []);
  });
});
