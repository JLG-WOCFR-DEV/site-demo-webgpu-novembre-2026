/** Studio — les filtres du Sampler Presse (src/studio/filtres.ts), sur le vrai registre. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { EFFETS, USAGES } from "../registre/effets.ts";
import { categoriesPli } from "../sampler-pli.ts";
import { ecrireFiltres, filtrer, FILTRES_VIDES, lireFiltres } from "./filtres.ts";

test("filtres : sans filtre, tout le registre ; chaque effet a un résumé", () => {
  assert.equal(filtrer(EFFETS, FILTRES_VIDES).length, EFFETS.length);
  for (const e of EFFETS) assert.ok(e.resume.length > 20 && e.resume.length < 140, `${e.id} : résumé`);
});

test("filtres : catégorie, rendu (WebGPU réunit DOM + WebGPU), statut, Studio, recherche sans accents", () => {
  const ids = (f: Partial<typeof FILTRES_VIDES>) => filtrer(EFFETS, { ...FILTRES_VIDES, ...f }).map((e) => e.id);
  assert.ok(ids({ categorie: "texte" }).includes("cinetique"));
  assert.ok(ids({ rendu: "WebGPU" }).includes("typo"), "typo est DOM + WebGPU");
  assert.ok(!ids({ rendu: "DOM" }).includes("typo"));
  assert.ok(!ids({ studio: true }).includes("lightbox"));
  assert.ok(!ids({ studio: true }).includes("systeme"));
  assert.deepEqual(ids({ usage: "collection" }), ["lightbox", "ruban", "couloir", "recit", "espace", "cimaise", "folio", "rail"]);
  assert.deepEqual(ids({ usage: "titre" }), ids({ q: USAGES.titre }));
  assert.deepEqual(ids({ q: "appliquer une matiere" }), ["metal", "texture", "fond", "logo", "verre"]);
  assert.deepEqual(ids({ rendu: "WebGL2" }), ["logo", "verre"]);
  assert.deepEqual(ids({ usage: "collection", rendu: "repli" }), ["lightbox", "ruban", "recit", "espace"]);
  assert.ok(ids({ q: "MÉTAL" }).includes("metal"), "Métal trouvé par « MÉTAL » comme par « metal »");
  assert.deepEqual(ids({ q: "chrome liquide" }), ["metal"]);
  assert.ok(ids({ q: "data-couloir-fuite" }).length === 0);
  assert.deepEqual(ids({ q: "data-goo-fusion" }), ["goo"], "recherche dans les attributs");
  assert.deepEqual(ids({ q: "perspective mur" }), ["couloir"], "tous les mots");
  assert.deepEqual(ids({ categorie: "texte", rendu: "DOM", studio: true }), ["cinetique"]);
});

test("filtres : adresse — écrire puis relire, valeurs inconnues écartées", () => {
  const f = { q: "ruban", usage: "collection", categorie: "image", rendu: "repli", statut: "stable", studio: true } as const;
  const adresse = "https://exemple.test/sampler-presse.html?systeme=abc&x=1&x=2&q=ancien#effets";
  const url = ecrireFiltres(f, adresse);
  assert.deepEqual(lireFiltres(url.search), f);
  assert.equal(ecrireFiltres(FILTRES_VIDES, url.href).href, adresse.replace("&q=ancien", ""));
  assert.deepEqual(lireFiltres("?usage=constructor&categorie=nimporte&rendu=Vulkan&statut=x&studio=oui"), FILTRES_VIDES);
});

test("filtres : les spécimens PLI se retrouvent par le nom du groupe affiché sur leur carte", () => {
  const groupe = categoriesPli().find((bloc) => bloc.id === "chaine")!;
  const specimens = groupe.samples.map((item) => ({
    id: `pli-${item.id}`, nom: item.label, resume: item.text, groupe: groupe.name,
    categorie: "matiere" as const, usages: ["matiere"] as const,
    rendu: "DOM + WebGPU" as const, statut: "essai" as const, attributs: [],
  }));
  assert.deepEqual(filtrer(specimens, { ...FILTRES_VIDES, q: "chaine de rendu" }), specimens);
  assert.deepEqual(filtrer(specimens, { ...FILTRES_VIDES, q: "chaîne de rendu", statut: "stable" }), []);
});

test("Studio : le filtre des effets réglables correspond aux champs réels des fiches", async () => {
  for (const m of EFFETS) {
    const fiche = (await m.parametres?.())?.default;
    assert.equal(m.accesStudio === "réglages", !!fiche?.parametres.length, m.id);
  }
});
