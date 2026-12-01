// Essai du lot 4a : les règles de spéculation posées par le build (presse/build/prechargement.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIENS_EXCLUS, modePrechargement, poserPrechargement, pressePrechargement, reglesPrechargement } from "../../presse/build/prechargement.ts";

const PAGE = "<!doctype html><html><head><title>t</title></head><body><a href=\"./metal.html\">m</a></body></html>";
const appliquer = (mode: ReturnType<typeof modePrechargement>, html: string) => {
  const t = pressePrechargement(mode).transformIndexHtml as (h: string) => string;
  return t(html);
};

test("désactivé par défaut : sans PRESSE_PRECHARGER, le HTML construit ne change pas", () => {
  for (const v of [undefined, "", "non", "0", "prerender", "immediate"]) assert.equal(modePrechargement(v), null, String(v));
  assert.equal(appliquer(null, PAGE), PAGE);
  assert.equal(pressePrechargement(null).apply, "build");
});

test("les modes : survol = moderate, appui = conservative", () => {
  assert.equal(modePrechargement(" Survol "), "survol");
  assert.equal(modePrechargement("appui"), "appui");
  assert.equal(JSON.parse(reglesPrechargement("survol")).prefetch[0].eagerness, "moderate");
  assert.equal(JSON.parse(reglesPrechargement("appui")).prefetch[0].eagerness, "conservative");
});

test("prefetch seulement (jamais prerender : il lancerait le moteur WebGPU de la page cachée)", () => {
  const r = JSON.parse(reglesPrechargement("survol"));
  assert.deepEqual(Object.keys(r), ["prefetch"]);
  assert.equal(r.prefetch.length, 1);
  assert.equal(r.prefetch[0].source, "document");
});

test("seules les pages HTML de la même origine, hors liens à télécharger, ouverts ailleurs ou nofollow", () => {
  const where = JSON.parse(reglesPrechargement("survol")).prefetch[0].where;
  assert.deepEqual(where.and[0], { or: [{ href_matches: "/*.html" }, { href_matches: "/*/" }] });
  assert.deepEqual(where.and[1], { not: { selector_matches: LIENS_EXCLUS } });
  for (const s of ["a[download]", 'a[target]:not([target="_self"])', 'a[rel~="nofollow"]']) assert.ok(LIENS_EXCLUS.includes(s), s);
});

test("posé une fois dans le <head>, sans toucher au reste", () => {
  const html = appliquer("survol", PAGE);
  const m = html.match(/<script type="speculationrules">([^<]*)<\/script>/);
  assert.ok(m);
  assert.ok(html.indexOf(m[0]) < html.indexOf("</head>"));
  assert.equal(html.replace(/\s*<script type="speculationrules">[^<]*<\/script>\n\s*/, ""), PAGE);
  assert.equal(poserPrechargement(html, "appui"), html, "une page qui a déjà ses règles les garde");
});
