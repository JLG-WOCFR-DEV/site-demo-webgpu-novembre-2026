/**
 * `presse doctor` (tools/presse/doctor.ts, branché dans cli.mjs) — sans navigateur : la partie statique sur une copie
 * temporaire du dépôt (sans build, puis avec un petit build factice), et l'intégration d'observations de navigateur
 * données en dur (succès, échec, absence de GPU). Le mode --navigateur réel (Playwright, Chrome) se lance à la main :
 * `npm run -s presse -- doctor <page> --navigateur` ; ici, seuls ses refus (avant tout lancement) sont essayés.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { RACINE_DEPOT } from "./coeur.ts";
import { copierDepot } from "./depot-temporaire.ts";
import { codeDoctor, diagnostiquerPage, genreRessource, integrerObservation, ressourcesDuCss, ressourcesDuHtml, texteDoctor, type Observation, type VisiteObservee } from "./doctor.ts";

const CLI = path.join(RACINE_DEPOT, "tools/presse/cli.mjs");
const sansBuild = copierDepot();
const avecBuild = copierDepot();
after(() => {
  sansBuild.nettoyer();
  avecBuild.nettoyer();
});

const presse = (racine: string, ...args: string[]) => {
  const r = spawnSync(process.execPath, [CLI, ...args, "--racine", racine], { encoding: "utf8", cwd: os.tmpdir() });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
};

/** Un build factice de goo.html : entrée, module de l'effet goo, une feuille qui demande une fonte présente et une absente. */
function construireFactice(racine: string) {
  const d = path.join(racine, "dist");
  fs.mkdirSync(path.join(d, ".vite"), { recursive: true });
  fs.mkdirSync(path.join(d, "assets"), { recursive: true });
  const manifeste = {
    "goo.html": { file: "assets/goo-page.js", src: "goo.html", isEntry: true, imports: ["_commun.js"], css: ["assets/goo.css"] },
    "_commun.js": { file: "assets/commun.js" },
    "src/presse/goo.ts": { file: "assets/goo-effet.js", src: "src/presse/goo.ts", isDynamicEntry: true, imports: ["_commun.js"] },
  };
  fs.writeFileSync(path.join(d, ".vite/manifest.json"), JSON.stringify(manifeste));
  fs.writeFileSync(path.join(d, "assets/goo-page.js"), `import "./commun.js";\n${"console.log('page');\n".repeat(50)}`);
  fs.writeFileSync(path.join(d, "assets/commun.js"), "export const x = 1;\n".repeat(40));
  fs.writeFileSync(path.join(d, "assets/goo-effet.js"), "export function initGoo() {}\n".repeat(30));
  fs.writeFileSync(path.join(d, "assets/goo.css"), `@font-face{font-family:a;src:url(./a.woff2)}@font-face{font-family:b;src:url("./manque.woff2")}`);
  fs.writeFileSync(path.join(d, "assets/a.woff2"), Buffer.alloc(2048));
  fs.writeFileSync(path.join(d, "goo.html"), `<!doctype html><html><head><script type="module" src="./assets/goo-page.js"></script><link rel="stylesheet" href="./assets/goo.css"></head><body><main><h1>Goo</h1><img src="./assets/a.woff2" alt=""></main></body></html>`);
}
construireFactice(avecBuild.racine);

test("doctor : genres et ressources déclarées", () => {
  assert.equal(genreRessource("/assets/x-12.js?v=1"), "js");
  assert.equal(genreRessource("/fonts/a.woff2"), "fonte");
  assert.equal(genreRessource("/media/film.webm"), "video");
  assert.equal(genreRessource("/sdf/text.bin"), "donnees");
  assert.equal(genreRessource("/api/x", "font"), "fonte");
  assert.equal(genreRessource("/api/x"), "autre");
  const r = ressourcesDuHtml(`<link rel="preload" as="font" href="f.woff2"><link rel="stylesheet" href="s.css"><link rel="modulepreload" href="m.js"><img src="a.png" srcset="a.png 1x, b.avif 2x"><picture><source srcset="c.webp"></picture><video src="v.mp4" poster="p.jpg"><source src="w.webm"></video><img src="data:image/png;base64,AA"><a href="page.html">x</a>`);
  assert.deepEqual(r.map((x) => `${x.genre}:${x.url}`), ["fonte:f.woff2", "css:s.css", "js:m.js", "image:a.png", "image:a.png", "image:b.avif", "image:c.webp", "video:w.webm", "video:v.mp4", "image:p.jpg"]);
  assert.deepEqual(ressourcesDuCss(`a{background:url(data:x)}@font-face{src:url('/f/a.woff2') format("woff2"),url(b.woff)}`), ["/f/a.woff2", "b.woff"]);
});

test("doctor : les images adaptatives gardent leurs virgules et le préchargement peut omettre href", () => {
  const html = `<link rel="preload" as="image" imagesrcset="petit.webp 320w, grand.webp 960w">
    <img srcset="data:image/png;base64,AAAA 1x, photo,large.webp 2x">
    <picture><source srcset="sans-densite.jpg, autre.jpg 2x"></picture>`;
  assert.deepEqual(ressourcesDuHtml(html).map((r) => r.url), [
    "petit.webp", "grand.webp", "photo,large.webp", "sans-densite.jpg", "autre.jpg",
  ]);
});

test("doctor : statique sans build — budget non mesuré (alerte), rien n'est inventé", () => {
  const r = diagnostiquerPage(sansBuild.racine, "goo.html");
  assert.equal(r.page, "goo.html");
  assert.ok(r.dansLeBuild);
  assert.deepEqual(r.declaratif.effets.map((e) => e.id), ["goo"]);
  const goo = r.declaratif.effets[0]!;
  assert.ok(goo.elements >= 1);
  assert.equal(goo.estimation.gpu, "moyen");
  assert.equal(r.declaratif.budget.etat, "indisponible");
  assert.equal(r.declaratif.ressources.source, "source");
  assert.equal(r.observe, null);
  assert.ok(r.indisponibles.some((i) => i.mesure === "budget JS gzip"));
  assert.ok(r.indisponibles.some((i) => /navigateur/.test(i.raison)));
  assert.ok(r.diagnostics.some((d) => d.source === "budget" && d.gravite === "alerte"));
  assert.equal(r.bilan.erreurs, 0);
  assert.equal(codeDoctor(r, false), 0);
  assert.equal(codeDoctor(r, true), 1, "--strict : une mesure manquante est une alerte");
  assert.match(texteDoctor(r), /Budget JS : non mesuré — pas de build/);
  assert.match(texteDoctor(r), /OBSERVÉ : navigateur non lancé/);
});

test("doctor : statique avec build — budget mesuré sur le manifeste, ressources du HTML construit", () => {
  const r = diagnostiquerPage(avecBuild.racine, "goo.html");
  const b = r.declaratif.budget;
  assert.equal(b.etat, "mesure");
  if (b.etat !== "mesure") return;
  assert.ok(b.statiqueKo > 0 && b.totalKo >= b.statiqueKo);
  assert.equal(b.seuilKo, 250);
  assert.equal(b.depasse, false);
  assert.deepEqual(b.fichiersJs.map((f) => f.fichier), ["assets/commun.js", "assets/goo-effet.js", "assets/goo-page.js"]);
  const rs = r.declaratif.ressources;
  assert.equal(rs.source, "build");
  assert.equal(rs.parGenre.js.n, 1);
  assert.equal(rs.parGenre.css.n, 1);
  assert.equal(rs.parGenre.fonte.n, 2);
  assert.ok(rs.parGenre.fonte.octets >= 2048);
  // La fonte que la feuille demande et que dist/ n'a pas : une erreur.
  assert.ok(r.diagnostics.some((d) => d.gravite === "erreur" && /manque\.woff2/.test(d.message)));
  assert.equal(codeDoctor(r, false), 1);
});

const visite = (nom: "gpu" | "repli", p: Partial<VisiteObservee> = {}): VisiteObservee => ({
  nom,
  webgpu: nom === "repli" ? { etat: "retire", adaptateur: null } : { etat: "obtenu", adaptateur: { vendor: "nvidia", architecture: "lovelace", description: "", logiciel: false } },
  moteurDePage: false,
  mesures: { html: 10, fcp: 120, dcl: 150, load: 200, adaptateur: nom === "gpu" ? 180 : null, imageGpu: nom === "gpu" ? 600 : null, glOn: null, imageMoteur: null },
  indisponibles: [],
  requetes: [
    { chemin: "/goo.html", genre: "document", statut: 200, octets: 1000, externe: false, bloquee: false, echec: null },
    { chemin: "/assets/goo-page.js", genre: "js", statut: 200, octets: 500, externe: false, bloquee: false, echec: null },
    { chemin: "/assets/commun.js", genre: "js", statut: 200, octets: 300, externe: false, bloquee: false, echec: null },
    { chemin: "/assets/goo-effet.js", genre: "js", statut: 200, octets: 200, externe: false, bloquee: false, echec: null },
  ],
  texteVisible: 120,
  erreursPage: [],
  erreursConsole: [],
  erreursGpu: [],
  ...p,
});
const obs = (...visites: VisiteObservee[]): Observation => ({ navigateur: { canal: "chrome", version: "essai", headless: true }, defilement: false, visites });
const sansDiagnosticsStatiques = () => {
  const r = diagnostiquerPage(avecBuild.racine, "goo.html");
  // Pour juger la seule observation : on retire les constats statiques du build factice.
  return { ...r, diagnostics: r.diagnostics.filter((d) => d.source !== "ressources" && d.source !== "build") };
};

test("doctor : observation réussie — octets par genre, JS gzip recalculé, effets chargés, aucune erreur", () => {
  const r = integrerObservation(sansDiagnosticsStatiques(), obs(visite("gpu"), visite("repli")), avecBuild.racine);
  assert.ok(r.observe);
  const g = r.observe!.resumes.gpu!;
  assert.equal(g.total.requetes, 4);
  assert.equal(g.total.octets, 2000);
  assert.equal(g.parGenre.js.requetes, 3);
  assert.equal(g.parGenre.js.octets, 1000);
  assert.ok(g.jsGzipKo !== null && g.jsGzipKo > 0);
  assert.deepEqual(g.effetsCharges, ["goo"]);
  assert.ok(!r.indisponibles.some((i) => i.mesure.startsWith("requêtes, octets")), "l'observation remplace « non mesuré » des requêtes");
  assert.equal(r.bilan.erreurs, 0);
  assert.ok(!r.diagnostics.some((d) => d.source === "navigateur" || d.source === "repli"));
  assert.match(texteDoctor(r), /Visite avec WebGPU — adaptateur nvidia lovelace/);
  assert.match(texteDoctor(r), /Visite sans WebGPU \(repli HTML\)/);
  assert.match(texteDoctor(r), /gl-on jamais posé \(attendu\)/);
});

test("doctor : observation en échec — exception, 404, échec réseau, gl-on sans WebGPU, repli vide, externe bloqué", () => {
  const casse = visite("gpu", {
    erreursPage: ["panne voulue"],
    erreursConsole: ["quelque chose"],
    erreursGpu: ["Invalid ShaderModule"],
    requetes: [...visite("gpu").requetes, { chemin: "/manque.png", genre: "image", statut: 404, octets: 0, externe: false, bloquee: false, echec: null }, { chemin: "/atlas.bin", genre: "donnees", statut: null, octets: null, externe: false, bloquee: false, echec: "net::ERR_CONNECTION_RESET" }, { chemin: "https://exemple.invalid/f.css", genre: "css", statut: null, octets: null, externe: true, bloquee: true, echec: null }],
  });
  const repli = visite("repli", { mesures: { html: 10, fcp: null, dcl: 150, load: 200, adaptateur: null, imageGpu: null, glOn: 90, imageMoteur: null }, texteVisible: 0 });
  const r = integrerObservation(sansDiagnosticsStatiques(), obs(casse, repli), avecBuild.racine);
  const m = (re: RegExp, g: string) => assert.ok(r.diagnostics.some((d) => d.gravite === g && re.test(d.message)), `${g} ${re}`);
  m(/exception .*panne voulue/, "erreur");
  m(/WebGPU non capturée/, "erreur");
  m(/404 \/manque\.png/, "erreur");
  m(/requête échouée .*ERR_CONNECTION_RESET/, "erreur");
  m(/gl-on posé alors que WebGPU est retiré/, "erreur");
  m(/aucun texte visible sans WebGPU/, "erreur");
  m(/console .*quelque chose/, "alerte");
  m(/requête externe bloquée/, "alerte");
  assert.equal(r.observe!.resumes.gpu!.total.requetes, 6, "la requête bloquée n'est pas comptée comme transférée");
  assert.equal(codeDoctor(r, false), 1);
});

test("doctor : absence de GPU — WebGPU absent, adaptateur nul, logiciel, image manquante : jamais une erreur inventée", () => {
  const sans = (etat: "absent" | "adaptateur-nul") => visite("gpu", { webgpu: { etat, adaptateur: null }, mesures: { html: 10, fcp: 120, dcl: 150, load: 200, adaptateur: null, imageGpu: null, glOn: null, imageMoteur: null }, indisponibles: [{ mesure: "démarrage WebGPU", raison: "absent" }] });
  for (const etat of ["absent", "adaptateur-nul"] as const) {
    const r = integrerObservation(sansDiagnosticsStatiques(), obs(sans(etat)), avecBuild.racine);
    assert.equal(r.bilan.erreurs, 0, etat);
    assert.ok(r.diagnostics.some((d) => d.gravite === "info" && /non mesuré/.test(d.message)), etat);
    assert.ok(r.indisponibles.some((i) => /démarrage WebGPU/.test(i.mesure)), etat);
    assert.match(texteDoctor(r), /premier rendu GPU estimé non mesuré/);
  }
  const logiciel = visite("gpu", { webgpu: { etat: "obtenu", adaptateur: { vendor: "google", architecture: "swiftshader", description: "SwiftShader", logiciel: true } }, moteurDePage: true, mesures: { html: 10, fcp: 120, dcl: 150, load: 200, adaptateur: 180, imageGpu: null, glOn: null, imageMoteur: null } });
  const r = integrerObservation(sansDiagnosticsStatiques(), obs(logiciel), avecBuild.racine);
  assert.ok(r.diagnostics.some((d) => d.gravite === "alerte" && /adaptateur logiciel/.test(d.message)));
  assert.ok(r.diagnostics.some((d) => d.gravite === "alerte" && /aucune image WebGPU/.test(d.message)));
  assert.ok(r.diagnostics.some((d) => d.gravite === "alerte" && /gl-on jamais posé/.test(d.message)));
  assert.equal(codeDoctor(r, false), 0);
  assert.equal(codeDoctor(r, true), 1);
});

test("cli doctor : texte, --json, --strict, refus et introuvables (sans lancer de navigateur)", () => {
  const t = presse(sansBuild.racine, "doctor", "goo.html");
  assert.equal(t.code, 0);
  assert.match(t.out, /^presse doctor — goo\.html/);
  assert.match(t.out, /DÉCLARATIF \(sans navigateur\)/);
  const j = presse(sansBuild.racine, "doctor", "goo.html", "--json");
  assert.equal(j.code, 0);
  assert.equal(j.json().declaratif.budget.etat, "indisponible");
  assert.equal(presse(sansBuild.racine, "doctor", "goo.html", "--strict").code, 1);
  assert.equal(presse(avecBuild.racine, "doctor", "goo.html").code, 1, "fonte absente du build : erreur");
  assert.equal(presse(sansBuild.racine, "doctor").code, 2, "page manquante");
  assert.equal(presse(sansBuild.racine, "doctor", "goo.html", "--canal", "chrome").code, 2, "--canal sans --navigateur");
  assert.equal(presse(sansBuild.racine, "doctor", "goo.html", "--defiler").code, 2, "--defiler sans --navigateur");
  assert.equal(presse(sansBuild.racine, "doctor", "../x.html").code, 2, "chemin refusé");
  const absente = presse(sansBuild.racine, "doctor", "gooo.html", "--json");
  assert.equal(absente.code, 3);
  assert.equal(absente.json().erreur.suggestion, "goo.html");
  const nav = presse(sansBuild.racine, "doctor", "goo.html", "--navigateur", "--json");
  assert.equal(nav.code, 3, "--navigateur sans build : introuvable, avant tout lancement");
  assert.match(nav.json().erreur.message, /npm run build/);
  assert.equal(presse(avecBuild.racine, "doctor", "goo.html", "--navigateur", "--visites", "gpu,autre").code, 2);
  assert.equal(presse(avecBuild.racine, "doctor", "goo.html", "--navigateur", "--delai", "10").code, 2);
  assert.equal(presse(avecBuild.racine, "doctor", "goo.html", "--navigateur", "--canal", "firefox").code, 2);
});
