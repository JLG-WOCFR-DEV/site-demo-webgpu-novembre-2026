#!/usr/bin/env node
/**
 * Presse — lot 4a : le préchargement des pages liées (règles de spéculation) gagne-t-il du temps au clic ?
 *
 *   npm run build && node tools/mesurer-prechargement.mjs [--n 12] [--latence 0,100] [--de presse.html] [--vers metal.html]
 *                                                         [--canal chrome] [--fenetre] [--json sortie.json]
 *
 * Sert dist/ par un petit serveur (latence ajoutée à chaque réponse, pour figurer un hébergeur ; journal des requêtes
 * avec leur en-tête Sec-Purpose et leurs octets). Pour la variante « avec », le serveur pose dans le HTML les règles que
 * le build poserait avec PRESSE_PRECHARGER=survol (presse/build/prechargement.ts, la même fonction) : on compare donc
 * le même dist/, sans et avec les règles, en alternant l'ordre à chaque tour (une dérive de la machine se répartit).
 *
 * Trajet : la page de départ chargée et son moteur prêt, le pointeur survole le lien 400 ms (au-delà des 200 ms de
 * « moderate »), puis clique. On mesure, depuis le clic (horloge commune : performance.timeOrigin) :
 *   nav        début de la navigation (le balayage ASCII, s'il joue, la retarde de ~520 ms)
 *   html       premier octet du document reçu (responseStart)
 *   peinture   première peinture avec contenu (FCP)
 *   image GPU  première image rendue par le moteur (__presse.moteur().images ≥ 1)
 * et deliveryType (« navigational-prefetch » : le document venait du préchargement).
 * Deux scénarios : « balayage » (mouvement permis : le balayage ASCII joue et précharge déjà au clic par un
 * <link rel=prefetch>) et « réduit » (prefers-reduced-motion : pas de balayage, navigation directe).
 *
 * Puis, une fois : l'éligibilité des liens (page d'essai servie par l'outil : quels liens survolés sont préchargés),
 * le coût en octets d'un survol sans clic, et le repli (préchargement refusé par le serveur : la navigation se fait).
 */
import "./carte.mjs"; // prend son tour : gpu mesure
import { chromium } from "playwright";
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { poserPrechargement } from "../presse/build/prechargement.ts";
import { preparerCorpsHttp } from "../src/vitrine/site-disque.ts";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const N = +opt("n", 12);
const LATENCES = String(opt("latence", "0,100")).split(",").map(Number);
const DE = opt("de", "presse.html");
const VERS = opt("vers", "metal.html");
const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
if (!existsSync(path.join(racine, DE))) throw new Error(`dist/${DE} absent : npm run build d'abord`);

// ——— Le serveur ———
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".wgsl": "text/plain", ".bin": "application/octet-stream", ".ktx2": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm" };
const etat = { regles: false, latence: 0, refuserPrefetch: false, journal: [] };
/** Page d'essai de l'éligibilité : un lien par cas, plus un lien posé par script après le chargement. */
const PAGE_ELIGIBILITE = (autre) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Éligibilité</title></head><body style="font:16px sans-serif">
<p><a id="page" href="./voix.html">page du site</a></p>
<p><a id="requete" href="./goo.html?x=1">page avec paramètre</a></p>
<p><a id="dossier" href="./legacy/">dossier</a></p>
<p><a id="ancre" href="#bas">ancre de la même page</a></p>
<p><a id="image" href="./favicon-essai.png">fichier non HTML</a></p>
<p><a id="telecharger" download href="./typo.html">à télécharger</a></p>
<p><a id="ailleurs" target="_blank" href="./ruban.html">autre fenêtre</a></p>
<p><a id="self" target="_self" href="./rouleau.html">target _self</a></p>
<p><a id="nofollow" rel="nofollow" href="./logos.html">nofollow</a></p>
<p><a id="origine" href="${autre}/folio.html">autre origine</a></p>
<p id="bas">bas</p>
<script>setTimeout(()=>{const p=document.createElement("p");p.innerHTML='<a id="tardif" href="./tissu.html">posé par script</a>';document.body.append(p)},300)</script>
</body></html>`;
let autreOrigine = "";

const cacheGzip = new Map();
const serveur = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith("/")) p += "index.html";
  const purpose = req.headers["sec-purpose"] ?? "";
  const dest = req.headers["sec-fetch-dest"] ?? "";
  const ligne = { t: Date.now(), chemin: u.pathname + u.search, purpose, dest, octets: 0, statut: 200 };
  etat.journal.push(ligne);
  if (etat.latence) await new Promise((r) => setTimeout(r, etat.latence));
  if (purpose && etat.refuserPrefetch) {
    ligne.statut = 503;
    res.writeHead(503, { "cache-control": "no-store" }).end();
    return;
  }
  let corps;
  let f = "";
  if (p === "/essai-eligibilite.html") corps = Buffer.from(poserPrechargement(PAGE_ELIGIBILITE(autreOrigine), "survol"));
  else {
    f = path.join(racine, p);
    if (!f.startsWith(racine) || !existsSync(f)) {
      ligne.statut = 404;
      res.writeHead(404).end();
      return;
    }
    corps = await readFile(f);
    if (etat.regles && p.endsWith(".html")) corps = Buffer.from(poserPrechargement(corps.toString("utf-8"), "survol"));
  }
  const ext = path.extname(p).toLowerCase();
  const cle = p === "/essai-eligibilite.html" ? undefined : `${f}:${etat.regles ? 1 : 0}`;
  const pret = preparerCorpsHttp(ext, corps, req.headers["accept-encoding"], cacheGzip, cle);
  ligne.octets = pret.corps.length;
  // Comme un hébergeur statique courant (GitHub Pages : max-age=600) avec compression gzip.
  res.writeHead(200, { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": "max-age=600", "content-length": pret.corps.length, ...pret.entetes });
  res.end(pret.corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const port = serveur.address().port;
const base = `http://127.0.0.1:${port}/`;
// Une autre origine : localhost au lieu de 127.0.0.1 (même serveur).
autreOrigine = `http://localhost:${port}`;

// ——— Le navigateur : Chrome installé (le Chromium fourni n'a pas WebGPU sous Windows) ———
const navigateur = await chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre"), args: ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"] });
const version = navigateur.version();

/** Posé dans chaque page : l'heure de la première image du moteur, et du premier gl-on. */
const SONDE = () => {
  const w = window;
  w.__sonde = { image: null, gl: null };
  const voir = () => {
    try {
      if (w.__sonde.gl === null && document.documentElement.classList.contains("gl-on")) w.__sonde.gl = performance.now();
      if (w.__sonde.image === null && (w.__presse?.moteur?.().images ?? 0) >= 1) w.__sonde.image = performance.now();
    } catch {
      /* moteur pas prêt */
    }
    if (w.__sonde.image === null) requestAnimationFrame(voir);
  };
  requestAnimationFrame(voir);
};

const mediane = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const quantile = (xs, q) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((p, r) => p - r);
  if (!v.length) return NaN;
  const i = (v.length - 1) * q;
  return v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i - Math.floor(i));
};

/** Un trajet : de DE à VERS, survol puis clic. */
async function trajet({ regles, reduit, survol = 400 }) {
  etat.regles = regles;
  const ctx = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: reduit ? "reduce" : "no-preference" });
  await ctx.addInitScript(SONDE);
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(base + DE, { waitUntil: "load" });
  // Une page de départ à moteur l'attend (4 s au plus) ; les autres n'en ont pas.
  await p.waitForFunction(() => document.documentElement.classList.contains("gl-on"), null, { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const lien = p.locator(`a[href$="${VERS}"]`).first();
  await lien.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const debut = etat.journal.length;
  await lien.hover();
  await p.waitForTimeout(survol);
  // L'heure du clic, prise dans la page au pointeur enfoncé.
  await p.evaluate(() => document.addEventListener("pointerdown", () => sessionStorage.setItem("__clic", String(performance.timeOrigin + performance.now())), { capture: true, once: true }));
  await lien.click();
  await p.waitForURL((u) => u.pathname.endsWith(`/${VERS}`), { timeout: 15000 });
  await p.waitForFunction(() => window.__sonde?.image !== null, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? NaN;
    const o = performance.timeOrigin;
    const clic = +sessionStorage.getItem("__clic");
    const d = (x) => (x == null || !Number.isFinite(x) ? NaN : o + x - clic);
    return { livraison: n.deliveryType ?? "", nav: o - clic, html: d(n.responseStart), peinture: d(fcp), image: d(window.__sonde.image), gl: d(window.__sonde.gl) };
  });
  const requetes = etat.journal.slice(debut);
  const docs = requetes.filter((r) => r.chemin.endsWith(VERS));
  m.prefetchDoc = docs.filter((r) => r.purpose && r.dest === "document").length;
  m.prefetchLien = docs.filter((r) => r.purpose && r.dest !== "document").length;
  m.docNav = docs.filter((r) => !r.purpose).length;
  m.octetsDoc = docs.reduce((s, r) => s + r.octets, 0);
  m.erreurs = erreurs.length;
  await ctx.close();
  return m;
}

const resultats = { chrome: version, de: DE, vers: VERS, n: N, series: [] };
console.log(`Chrome ${version} · ${DE} → ${VERS} · ${N} tours par cas, ordre alterné`);
for (const latence of LATENCES) {
  etat.latence = latence;
  for (const reduit of [false, true]) {
    const sans = [];
    const avec = [];
    // Un tour d'échauffement (compilation des pilotes, cache disque de Chrome), non compté.
    await trajet({ regles: false, reduit });
    for (let i = 0; i < N; i++) {
      for (const regles of i % 2 ? [true, false] : [false, true]) (regles ? avec : sans).push(await trajet({ regles, reduit }));
    }
    const nom = `${reduit ? "réduit" : "balayage"}, latence ${latence} ms`;
    resultats.series.push({ nom, latence, reduit, sans, avec });
    console.log(`\n${nom}`);
    console.log("                     médiane sans   médiane avec   écart   (q1–q3 sans | avec)");
    for (const k of ["nav", "html", "peinture", "image"]) {
      const s = sans.map((x) => x[k]);
      const v = avec.map((x) => x[k]);
      const f = (x) => (Number.isFinite(x) ? x.toFixed(0) : "—");
      console.log(`  ${k.padEnd(18)} ${f(mediane(s)).padStart(10)} ms ${f(mediane(v)).padStart(10)} ms ${f(mediane(v) - mediane(s)).padStart(6)} ms   (${f(quantile(s, 0.25))}–${f(quantile(s, 0.75))} | ${f(quantile(v, 0.25))}–${f(quantile(v, 0.75))})`);
    }
    const compte = (xs, k) => xs.reduce((s, x) => s + x[k], 0);
    console.log(`  livré par préchargement : sans ${sans.filter((x) => x.livraison === "navigational-prefetch").length}/${N}, avec ${avec.filter((x) => x.livraison === "navigational-prefetch").length}/${N}`);
    console.log(`  requêtes du document ${VERS} (préch. règles / préch. <link> / navigation) : sans ${compte(sans, "prefetchDoc")}/${compte(sans, "prefetchLien")}/${compte(sans, "docNav")}, avec ${compte(avec, "prefetchDoc")}/${compte(avec, "prefetchLien")}/${compte(avec, "docNav")}`);
    console.log(`  erreurs de page : ${compte(sans, "erreurs") + compte(avec, "erreurs")}`);
  }
}

// ——— Éligibilité des liens ———
etat.latence = 0;
{
  const ctx = await navigateur.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(base + "essai-eligibilite.html", { waitUntil: "load" });
  await p.waitForSelector("#tardif");
  const ids = await p.$$eval("a[id]", (as) => as.map((x) => x.id));
  const eligibilite = {};
  for (const id of ids) {
    const debut = etat.journal.length;
    await p.hover(`#${id}`);
    await p.waitForTimeout(450);
    // Le pointeur s'en va (sur le texte neutre) avant le lien suivant.
    await p.hover("#bas");
    await p.waitForTimeout(100);
    const r = etat.journal.slice(debut).filter((x) => x.purpose);
    eligibilite[id] = r.map((x) => x.chemin).join(" ") || "—";
  }
  resultats.eligibilite = eligibilite;
  console.log("\nÉligibilité (survol de 450 ms, règles « survol ») : requêtes de préchargement reçues");
  for (const [id, r] of Object.entries(eligibilite)) console.log(`  ${id.padEnd(12)} ${r}`);
  await ctx.close();
}

// ——— Coût d'un survol sans clic : trois liens survolés, aucun suivi ———
{
  etat.regles = true;
  const ctx = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(base + "presse.html", { waitUntil: "load" });
  await p.waitForTimeout(1000);
  const debut = etat.journal.length;
  for (const h of ["metal.html", "voix.html", "goo.html"]) {
    const l = p.locator(`a[href$="${h}"]`).first();
    await l.scrollIntoViewIfNeeded();
    await l.hover();
    await p.waitForTimeout(450);
  }
  await p.waitForTimeout(500);
  const r = etat.journal.slice(debut).filter((x) => x.purpose);
  resultats.survolSansClic = r.map((x) => ({ chemin: x.chemin, octets: x.octets, dest: x.dest }));
  console.log(`\nSurvol sans clic de 3 liens de presse.html : ${r.length} préchargement(s), ${r.reduce((s, x) => s + x.octets, 0)} octets (${r.map((x) => `${x.chemin} ${x.octets}`).join(", ")})`);
  await ctx.close();
}

// ——— Repli : le serveur refuse les préchargements (503) ———
{
  etat.refuserPrefetch = true;
  etat.latence = 0;
  const m = await trajet({ regles: true, reduit: true });
  resultats.repli = m;
  console.log(`\nRepli (préchargement refusé, 503) : arrivée sur ${VERS}, livraison « ${m.livraison || "réseau"} », documents demandés : ${m.prefetchDoc} préch. + ${m.docNav} navigation, image GPU à ${m.image.toFixed(0)} ms, erreurs ${m.erreurs}`);
  etat.refuserPrefetch = false;
}

if (opt("json", "")) await writeFile(opt("json", ""), JSON.stringify(resultats, null, 2));
await navigateur.close();
serveur.close();
