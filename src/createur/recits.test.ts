/** Les quatre blocs « récit » du Créateur : ce que leur HTML promet sans script, et les données de leurs scènes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { parse } from "node-html-parser";
import { lireCatalogue } from "../../tools/valider/catalogue.ts";
import { validerHtml } from "../../tools/valider/valider.ts";
import { lirePiece, lireTeinte } from "../presse/recit.ts";
import { compileSite, contrast, DEFAULT_PAGE, makeBlock, makePage, type Site } from "./model.ts";
import { altitudes, courbesDeNiveau, ligneDeNiveau, RELIEF_H, RELIEF_L } from "./relief.ts";
import { SITES_REFERENCE } from "./sites-reference.ts";

const TYPES = ["plan", "teintes", "descente", "fonds"] as const;
const site = (blocs: Site["pages"][number]["blocks"]): Site => ({ v: 2, name: "Essai", page: { ...DEFAULT_PAGE }, pages: [makePage("Essai", "index", blocs)] });

test("récits : la page des quatre blocs passe le validateur, titres et photos lisibles sans script", () => {
  const html = compileSite(site(TYPES.map((t) => makeBlock(t, { anchor: t }))));
  const racine = fileURLToPath(new URL("../..", import.meta.url));
  const constats = validerHtml(html, lireCatalogue(racine)).filter((c) => c.gravite === "erreur" && /recit|rail/.test(c.element + c.message));
  assert.deepEqual(constats, []);
  const doc = parse(html);
  assert.deepEqual(doc.querySelectorAll("[data-recit]").map((s) => s.getAttribute("data-recit")), [...TYPES]);
  for (const img of doc.querySelectorAll("[data-recit] img")) assert.ok(img.getAttribute("alt") && img.getAttribute("width") && img.getAttribute("sizes"));
  const ids = doc.querySelectorAll("[id]").map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, "identifiants uniques");
  // Chaque ancre et chaque repère mène à un élément de la page.
  for (const a of doc.querySelectorAll('[data-recit] a[href^="#"]')) assert.ok(ids.includes(a.getAttribute("href")!.slice(1)), a.outerHTML);
});

test("récits : chaque site de référence a sa scène sous l'ouverture, aux adresses stables d'une construction à l'autre", () => {
  const attendues = { forma: "plan", chromatic: "teintes", abysses: "descente", orbital: "objet", memoire: "fonds" };
  for (const s of SITES_REFERENCE) {
    const [a, b] = [s.construire(), s.construire()];
    assert.equal(a.pages[0]!.blocks[2]!.type, attendues[s.id], s.id);
    assert.equal(compileSite(a), compileSite(b), `${s.id} : HTML déterministe`);
  }
});

test("récits : les pièces remplissent le plan sans se chevaucher, les palettes tiennent le contraste AA", () => {
  const blocs = [makeBlock("plan"), makeBlock("teintes"), ...SITES_REFERENCE.map((s) => s.construire().pages[0]!.blocks[2]!)];
  for (const b of blocs.filter((x) => x.type === "plan")) {
    const pieces = b.items!.map((it) => lirePiece(String(it.piece))!);
    pieces.forEach((p, i) => {
      assert.ok(p, "place lisible");
      for (const q of pieces.slice(i + 1)) assert.ok(p.x + p.l <= q.x || q.x + q.l <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, "deux pièces se chevauchent");
    });
  }
  for (const b of blocs.filter((x) => x.type === "teintes"))
    for (const it of b.items!) {
      const t = lireTeinte(`${it.paper} ${it.ink} ${it.spot}`);
      assert.ok(t, String(it.title));
      assert.ok(contrast(t[0], t[1]) >= 4.5 && contrast(t[0], t[2]) >= 4.5, `${it.title} : ${contrast(t[0], t[1]).toFixed(1)} et ${contrast(t[0], t[2]).toFixed(1)}`);
    }
});

test("carte : le même relief pour une graine, des lignes à leur altitude et dans le cadre", () => {
  assert.deepEqual(courbesDeNiveau(2), courbesDeNiveau(2));
  assert.notDeepEqual(courbesDeNiveau(2), courbesDeNiveau(3));
  for (let graine = 1; graine <= 40; graine++) {
    const z = altitudes(graine);
    const hauteur = (x: number, y: number) => {
      const [i, j] = [Math.min(RELIEF_L - 1, Math.floor(x)), Math.min(RELIEF_H - 1, Math.floor(y))];
      const [u, v] = [x - i, y - j], at = (a: number, b: number) => z[b * (RELIEF_L + 1) + a]!;
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    for (const niveau of [0.25, 0.5, 0.75])
      for (const ligne of ligneDeNiveau(z, niveau))
        for (const [x, y] of ligne) {
          assert.ok(x >= 0 && x <= RELIEF_L && y >= 0 && y <= RELIEF_H);
          assert.ok(Math.abs(hauteur(x, y) - niveau) < 1e-9, `graine ${graine}`);
        }
    const taille = courbesDeNiveau(graine).reduce((s, c) => s + c.d.length, 0);
    assert.ok(taille > 3000 && taille < 16000, `graine ${graine} : ${taille} caractères`);
    assert.doesNotMatch(JSON.stringify(courbesDeNiveau(graine)), /NaN|undefined/);
  }
});
