#!/usr/bin/env node
/**
 * Presse — lot 4b : le vol de la photo par les transitions natives entre documents (src/presse/vol-natif.ts), essayé
 * dans le vrai Chrome installé.
 *
 *   npm run build && node tools/essai-vol-natif.mjs [--canal chrome] [--fenetre] [--json sortie.json]
 *
 * Trajet : orbite.html (lien « Entrer », sous data-flight-natif) → liquide.html (data-flight-fill="liquide").
 * Cas vérifiés (chacun dans un contexte neuf) :
 *   aller          clic au pointeur : pageswap et pagereveal portent une transition, l'image « presse-vol » capturée des
 *                  deux côtés, une animation sur ::view-transition-group(presse-vol) à la durée et la courbe du vol JS ;
 *                  ni balayage ni image du vol JS (pas de double animation) ; l'image d'arrivée s'en va ; titre, adresse,
 *                  défilement et note de session à l'arrivée.
 *   retour         retour arrière depuis l'application : aucune transition, ni règle ni image laissées sur l'orbite.
 *   direct         liquide.html chargée par son adresse : rien n'est posé.
 *   hors pilote    liquide.html → grille.html?photo=… (lien data-flight sans data-flight-natif) : vol JS comme avant,
 *                  aucune transition native.
 *   extérieur      un lien data-flight vers une autre origine posé dans la portée : aucune transition, aucun vol.
 *   repli          Chrome privé de l'API (CSSViewTransitionRule retiré avant tout script) : vol JS et balayage.
 *   clavier        « Entrer » au clavier : ni transition, ni vol, ni balayage ; la navigation se fait.
 *   réduit         prefers-reduced-motion : pas de transition native ; le vol JS pose l'image sans voler.
 * Sortie : 0 si tout passe, 1 sinon.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { chromium } from "playwright";
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
if (!existsSync(path.join(racine, "orbite.html"))) throw new Error("dist/orbite.html absent : npm run build d'abord");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".wgsl": "text/plain", ".bin": "application/octet-stream", ".ktx2": "application/octet-stream", ".mp4": "video/mp4", ".webm": "video/webm" };
const serveur = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(racine, p);
  if (!f.startsWith(racine) || !existsSync(f)) return void res.writeHead(404).end();
  const corps = await readFile(f);
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] ?? "application/octet-stream", "cache-control": "max-age=600", "content-length": corps.length });
  res.end(corps);
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const port = serveur.address().port;
const base = `http://127.0.0.1:${port}/`;
const autreOrigine = `http://localhost:${port}/`;

const navigateur = await chromium.launch({ channel: opt("canal", "chrome"), headless: !a.includes("--fenetre"), args: ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"] });
const version = navigateur.version();

/**
 * La sonde, posée avant tout script de chaque document : ce que voient pagereveal (transition, animations des
 * pseudo-éléments), ce qui est ajouté à la page (image du vol JS, papier ou canevas du balayage), et, au départ,
 * ce que voit pageswap (journal en sessionStorage, qui survit à la navigation).
 */
const SONDE = ({ sansApi }) => {
  if (sansApi) {
    delete window.CSSViewTransitionRule;
  }
  const w = window;
  const e = (w.__essai = { reveal: null, anims: [], ajouts: [], fini: null, erreurs: [] });
  addEventListener("error", (x) => !/ResizeObserver loop/.test(x.message) && e.erreurs.push(String(x.message)));
  addEventListener("pagereveal", (x) => {
    const vt = x.viewTransition;
    e.reveal = { vt: !!vt, t: performance.now() };
    if (vt) {
      vt.ready
        .then(() => {
          e.anims = document
            .getAnimations()
            .filter((an) => an.effect?.pseudoElement)
            .map((an) => ({ pe: an.effect.pseudoElement, duree: an.effect.getTiming().duration, courbe: an.effect.getKeyframes()[0]?.easing ?? an.effect.getTiming().easing }));
        })
        .catch((err) => (e.readyErreur = String(err)));
      vt.finished.then(() => (e.fini = performance.now()), () => (e.fini = -1));
    }
  });
  new MutationObserver((ms) => {
    for (const m of ms)
      for (const n of m.addedNodes)
        if (n.nodeType === 1 && (n.classList.contains("presse-flight") || n.classList.contains("presse-sweep-cover") || n.classList.contains("presse-sweep")))
          e.ajouts.push({ cls: n.className, natif: n.classList.contains("presse-vol-natif"), nom: n.style.viewTransitionName || "" });
  }).observe(document, { childList: true, subtree: true });
  // Le départ : écouté après les modules de la page (au load), pour voir l'effet de leur gestionnaire pageswap.
  addEventListener("load", () => {
    addEventListener("pageswap", (x) => {
      const ov = document.querySelector("img.presse-vol-natif");
      const j = JSON.parse(sessionStorage.getItem("essai:journal") ?? "[]");
      j.push({
        de: location.pathname,
        vt: !!x.viewTransition,
        type: x.activation?.navigationType ?? null,
        image: ov ? { nom: getComputedStyle(ov).viewTransitionName, complete: ov.complete, w: ov.getBoundingClientRect().width } : null,
        balayage: !!document.querySelector("canvas.presse-sweep"),
        regle: !!document.querySelector("style[data-presse-vol-natif]"),
      });
      sessionStorage.setItem("essai:journal", JSON.stringify(j));
    });
  });
  addEventListener("pageshow", (x) => (e.persisted = x.persisted));
};

const resultats = [];
let echecs = 0;
const verifier = (cas, nom, ok, detail) => {
  resultats.push({ cas, nom, ok: !!ok, detail });
  if (!ok) echecs++;
  console.log(`${ok ? "ok  " : "ÉCHEC"} ${cas} — ${nom}${detail !== undefined ? ` : ${JSON.stringify(detail)}` : ""}`);
};

async function contexte({ reduit = false, sansApi = false } = {}) {
  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: reduit ? "reduce" : "no-preference" });
  await ctx.addInitScript(SONDE, { sansApi });
  const page = await ctx.newPage();
  const consoleErreurs = [];
  page.on("pageerror", (x) => consoleErreurs.push(String(x)));
  return { ctx, page, consoleErreurs };
}

/** L'orbite chargée, sa carte de face prête (moteur WebGPU, ou HTML sans lui). */
async function ouvrirOrbite(page) {
  await page.goto(base + "orbite.html", { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const gpu = await page.evaluate(() => !!navigator.gpu && !!document.querySelector(".x-orbite.or-gl"));
  return { gpu };
}

const journal = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("essai:journal") ?? "[]"));
const essai = (page) => page.evaluate(() => window.__essai);

// ——— aller ———
{
  const { ctx, page, consoleErreurs } = await contexte();
  const { gpu } = await ouvrirOrbite(page);
  verifier("aller", "moteur WebGPU actif sur l'orbite (sinon pas de balayage à écarter)", gpu);
  await page.mouse.move(10, 10);
  await page.locator(".or-open").click();
  await page.waitForURL(/liquide\.html$/, { timeout: 8000 });
  await page.waitForFunction(() => window.__essai?.fini !== null && window.__essai?.fini !== undefined, null, { timeout: 5000 }).catch(() => {});
  const j = await journal(page);
  const dep = j.at(-1);
  verifier("aller", "pageswap : transition native, image presse-vol capturée", dep?.vt && dep?.image?.nom === "presse-vol" && dep.image.complete && dep.image.w > 8, dep);
  verifier("aller", "départ sans balayage", dep && !dep.balayage, dep?.balayage);
  const e = await essai(page);
  verifier("aller", "pagereveal : transition native", e.reveal?.vt, e.reveal);
  const groupe = e.anims.find((x) => x.pe === "::view-transition-group(presse-vol)");
  verifier("aller", "animation de ::view-transition-group(presse-vol), durée et courbe du vol JS", groupe && groupe.duree >= 560 && groupe.duree <= 950 && /0\.65, 0, 0\.15, 1/.test(groupe.courbe), groupe ?? e.anims);
  verifier("aller", "ni image du vol JS ni balayage à l'arrivée (une seule animation)", e.ajouts.every((x) => x.natif), e.ajouts);
  verifier("aller", "transition finie", e.fini > 0, e.fini);
  await page.waitForTimeout(800);
  const fin = await page.evaluate(() => ({
    titre: document.title,
    adresse: location.pathname + location.search,
    y: scrollY,
    note: sessionStorage.getItem("presse:flight"),
    reste: document.querySelectorAll(".presse-flight, .presse-sweep-cover").length,
    regle: !!document.querySelector("style[data-presse-vol-natif]"),
    natif: window.__presseVolNatif?.natif,
  }));
  verifier("aller", "arrivée : titre, adresse, défilement en haut, note consommée, rien qui reste", fin.titre && /Liquide/i.test(fin.titre) && fin.adresse === "/liquide.html" && fin.y === 0 && fin.note === null && fin.reste === 0 && !fin.regle && fin.natif === 1, fin);
  verifier("aller", "aucune erreur de script", !consoleErreurs.length && !e.erreurs.length, [...consoleErreurs, ...e.erreurs]);

  // ——— retour (historique) ———
  await page.goBack({ waitUntil: "load" });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => ({
    adresse: location.pathname,
    titre: document.title,
    persisted: window.__essai?.persisted,
    pasRestauree: JSON.stringify(performance.getEntriesByType("navigation")[0]?.notRestoredReasons?.reasons ?? null),
    vt: window.__essai?.reveal?.vt,
    regle: !!document.querySelector("style[data-presse-vol-natif]"),
    image: document.querySelectorAll("img.presse-vol-natif, .presse-flight").length,
    couverture: document.querySelectorAll(".presse-sweep-cover, canvas.presse-sweep").length,
  }));
  const jr = (await journal(page)).at(-1);
  verifier("retour", "retour sur l'orbite, sans transition native", r.adresse === "/orbite.html" && /Orbite/.test(r.titre) && !r.vt, { ...r, depart: jr });
  verifier("retour", "ni règle ni image laissées par le départ", !r.regle && r.image === 0 && r.couverture === 0, r);
  await ctx.close();
}

// ——— image pas prête : l'image retenue par le réseau et vidée du cache mémoire à l'arrivée ———
{
  const { ctx, page, consoleErreurs } = await contexte();
  await ouvrirOrbite(page);
  const src = await page.evaluate(() => document.querySelector(".or-item[data-id=liquide] img")?.currentSrc || document.querySelector(".or-item[data-id=liquide] img")?.src);
  // Le départ vise une image que personne n'a chargée (paramètre ajouté) : à l'arrivée, elle ne peut pas être prête.
  await page.route(/essai-lente/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 1500));
    await r.continue();
  });
  await page.evaluate((s) => {
    const a = document.querySelector(".or-item[data-id=liquide] a");
    a.closest(".or-item").querySelector("img").dataset.glTex = s;
  }, src);
  await page.evaluate((s) => {
    const im = document.querySelector(".or-item[data-id=liquide] img");
    Object.defineProperty(im, "currentSrc", { get: () => s + (s.includes("?") ? "&" : "?") + "essai-lente=1" });
  }, src);
  await page.mouse.move(10, 10);
  await page.locator(".or-open").click();
  await page.waitForURL(/liquide\.html$/, { timeout: 8000 });
  await page.waitForTimeout(400);
  const dep = (await journal(page)).at(-1);
  const e = await essai(page);
  const natif = await page.evaluate(() => window.__presseVolNatif?.natif);
  verifier("image pas prête", "départ : image pas décodée, transition sautée ; arrivée : vol JS (jamais une capture vide)", !dep?.image && !e.reveal?.vt && natif !== 1 && e.ajouts.some((x) => /presse-flight/.test(x.cls) && !x.natif), { dep, reveal: e.reveal, natif, ajouts: e.ajouts });
  verifier("image pas prête", "aucune erreur de script", !consoleErreurs.length && !e.erreurs.length, [...consoleErreurs, ...e.erreurs]);
  await ctx.close();
}

// ——— cache arrière simulé : l'orbite armée puis rendue par pageshow (persisted) ———
{
  const { ctx, page } = await contexte();
  await ouvrirOrbite(page);
  // Le départ armé sans navigation (le lien visé ne part pas : clic annulé après les gestionnaires de Presse).
  await page.evaluate(() => {
    const a = document.querySelector(".or-item[data-id=liquide] a");
    addEventListener("click", (e) => e.preventDefault(), { once: true });
    a.click();
  });
  await page.mouse.move(10, 10);
  const avant = await page.evaluate(() => !!document.querySelector("style[data-presse-vol-natif]"));
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  const apres = await page.evaluate(() => ({ regle: !!document.querySelector("style[data-presse-vol-natif]"), image: document.querySelectorAll("img.presse-vol-natif").length }));
  verifier("cache arrière", "la règle posée au départ est retirée au retour du cache arrière", apres && !apres.regle && apres.image === 0, { avant, apres });
  await ctx.close();
}

// ——— direct ———
{
  const { ctx, page } = await contexte();
  await page.goto(base + "liquide.html", { waitUntil: "load" });
  await page.waitForTimeout(400);
  const e = await page.evaluate(() => ({ vt: window.__essai.reveal?.vt, ajouts: window.__essai.ajouts, natif: window.__presseVolNatif, regle: !!document.querySelector("style[data-presse-vol-natif]") }));
  verifier("direct", "chargement direct : rien de posé", !e.vt && !e.ajouts.length && e.natif === undefined && !e.regle, e);
  await ctx.close();
}

// ——— hors pilote : liquide → grille (vol JS, lien sans data-flight-natif) ———
{
  const { ctx, page } = await contexte();
  await page.goto(base + "liquide.html", { waitUntil: "load" });
  await page.waitForTimeout(2000);
  const lien = page.locator("a.lq-cap[data-flight]").first();
  const href = await lien.getAttribute("href");
  await lien.click();
  await page.waitForURL(/grille\.html\?photo=/, { timeout: 8000 });
  await page.waitForTimeout(300);
  const dep = (await journal(page)).at(-1);
  const e = await essai(page);
  verifier("hors pilote", "aucune transition native (départ et arrivée)", !dep?.vt && !e.reveal?.vt && !dep?.regle, { dep, reveal: e.reveal });
  verifier("hors pilote", "vol JS comme avant (image posée à l'arrivée)", e.ajouts.some((x) => /presse-flight/.test(x.cls) && !x.natif), { href, ajouts: e.ajouts });
  await ctx.close();
}

// ——— extérieur : un lien data-flight vers une autre origine, dans la portée ———
{
  const { ctx, page } = await contexte();
  await ouvrirOrbite(page);
  await page.evaluate((url) => {
    const l = document.createElement("a");
    l.href = url;
    l.id = "essai-dehors";
    l.dataset.flight = "liquide";
    l.textContent = "ailleurs";
    l.style.cssText = "position:fixed;left:20px;top:20px;z-index:2147483647;background:#fff;padding:8px";
    document.querySelector("main[data-flight-natif]").append(l);
  }, autreOrigine + "liquide.html");
  await page.mouse.move(5, 5);
  await page.click("#essai-dehors");
  await page.waitForURL(/localhost.*liquide\.html$/, { timeout: 8000 });
  await page.waitForTimeout(400);
  const e = await essai(page);
  verifier("extérieur", "autre origine : ni transition ni vol", !e.reveal?.vt && !e.ajouts.some((x) => /presse-flight/.test(x.cls)), e);
  await ctx.close();
}

// ——— repli : navigateur sans l'API ———
{
  const { ctx, page, consoleErreurs } = await contexte({ sansApi: true });
  const { gpu } = await ouvrirOrbite(page);
  const api = await page.evaluate(() => "CSSViewTransitionRule" in window);
  verifier("repli", "API retirée avant tout script", !api);
  await page.mouse.move(10, 10);
  await page.locator(".or-open").click();
  await page.waitForURL(/liquide\.html$/, { timeout: 8000 });
  await page.waitForTimeout(300);
  const dep = (await journal(page)).at(-1);
  const e = await essai(page);
  verifier("repli", "aucune règle posée au départ, aucune transition", !dep?.regle && !dep?.vt && !e.reveal?.vt, { dep, reveal: e.reveal });
  verifier("repli", "le vol JS joue (image posée par le script en ligne)", e.ajouts.some((x) => /presse-flight/.test(x.cls) && !x.natif), e.ajouts);
  if (gpu) verifier("repli", "le balayage joue comme avant", dep?.balayage || e.ajouts.some((x) => /sweep/.test(x.cls)), { dep, ajouts: e.ajouts });
  await page.waitForTimeout(1800);
  const reste = await page.evaluate(() => document.querySelectorAll(".presse-flight").length);
  verifier("repli", "l'image du vol JS s'en va", reste === 0, reste);
  verifier("repli", "aucune erreur de script", !consoleErreurs.length && !e.erreurs.length, [...consoleErreurs, ...e.erreurs]);
  await ctx.close();
}

// ——— clavier ———
{
  const { ctx, page } = await contexte();
  await ouvrirOrbite(page);
  await page.locator(".or-open").focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/liquide\.html$/, { timeout: 8000 });
  await page.waitForTimeout(300);
  const dep = (await journal(page)).at(-1);
  const e = await essai(page);
  verifier("clavier", "ni transition, ni vol, ni balayage", !dep?.vt && !dep?.regle && !dep?.balayage && !e.reveal?.vt && !e.ajouts.length, { dep, reveal: e.reveal, ajouts: e.ajouts });
  await ctx.close();
}

// ——— réduit ———
{
  const { ctx, page } = await contexte({ reduit: true });
  await ouvrirOrbite(page);
  await page.mouse.move(10, 10);
  await page.locator(".or-open").click();
  await page.waitForURL(/liquide\.html$/, { timeout: 8000 });
  await page.waitForTimeout(300);
  const dep = (await journal(page)).at(-1);
  const e = await essai(page);
  verifier("réduit", "pas de transition native ni de balayage", !dep?.vt && !dep?.regle && !e.reveal?.vt && !e.ajouts.some((x) => /sweep/.test(x.cls)), { dep, reveal: e.reveal, ajouts: e.ajouts });
  await page.waitForTimeout(600);
  const reste = await page.evaluate(() => document.querySelectorAll(".presse-flight").length);
  verifier("réduit", "l'image posée sans voler s'en va", reste === 0, reste);
  await ctx.close();
}

await navigateur.close();
serveur.close();
console.log(`\nChrome ${version} — ${resultats.length - echecs}/${resultats.length} vérifications réussies`);
const sortie = opt("json", null);
if (sortie) await writeFile(sortie, JSON.stringify({ version, resultats }, null, 2));
process.exit(echecs ? 1 : 0);
