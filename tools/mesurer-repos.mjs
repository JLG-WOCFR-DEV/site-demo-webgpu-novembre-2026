#!/usr/bin/env node
/**
 * Presse — ce que coûte une page immobile : le moteur de page continue-t-il de rendre quand rien ne bouge ?
 *
 *   npm run build && node tools/mesurer-repos.mjs [--logiciel] [--duree 5] [--json sortie.json] [--only regex] [--scene-rendue] [--images-completes]
 *
 * Pour chaque page (et variante), après chargement, on attend que le moteur trouve le calme (cadence au repos,
 * src/gpu/cadence.ts : `calme` dans __presse.moteur().cadence), 20 s au plus, puis 1 s ; « calme » dit après combien de
 * secondes (les transitions d'impression finissent en 8 à 10 s). Puis, sans aucune entrée, pendant `--duree` secondes :
 *   rappels/s   rappels requestAnimationFrame du moteur (__presse.moteur().rappels)
 *   images/s    images rendues, donc soumises au GPU (__presse.moteur().images)
 *   gardées/s   images dont la scène a été gardée : seul l'effet final rejoué (__presse.moteur().cadence.gardees)
 *   légères/s   images légères : sans relire le DOM, l'heure seule avance (__presse.moteur().cadence.legeres)
 *   raf/s       tous les rappels requestAnimationFrame de la page (moteur, composants, modules)
 *   cpu ms/im   temps JS du moteur par image (moyenne glissante du moteur)
 *   cpu lég.    temps JS d'une image légère, cpu compl. celui d'une image complète (moyennes glissantes)
 *   gpu ms/im   temps GPU par image (timestamp-query ; « — » sans)
 *   fil ms/s    temps du fil principal par seconde (CDP Performance : TaskDuration)
 *   image       l'image change-t-elle au repos ? (deux captures à 1 s d'écart, identiques ou non)
 *
 * Par défaut, Chromium demande le vrai GPU (headless avec --enable-unsafe-webgpu) ; --logiciel force SwiftShader
 * (les temps n'ont alors rien de réel, les comptes restent justes). L'adaptateur obtenu est affiché.
 */
import "./carte.mjs"; // prend son tour : gpu mesure
import { chromium } from "playwright";
import { preview } from "vite";
import { writeFileSync } from "node:fs";

const a = process.argv.slice(2);
const opt = (k, d) => {
  const i = a.indexOf(`--${k}`);
  return i >= 0 ? a[i + 1] : d;
};
const duree = +opt("duree", 5);
const only = opt("only", "") ? new RegExp(opt("only", "")) : null;
const logiciel = a.includes("--logiciel");
// --scene-rendue : la scène est rendue à chaque image (?presse-scene=rendue), pour comparer à la scène gardée.
// --images-completes : pas d'image légère (?presse-image=complete), pour comparer aux images légères.
const requete = a.includes("--scene-rendue") ? "?presse-scene=rendue" : a.includes("--images-completes") ? "?presse-image=complete" : "";

/** Une variante réécrit l'attribut data-presse-effects de la page servie (null : la page telle quelle). */
const PAGES = [
  { nom: "presse.html", page: "presse.html", effets: null },
  { nom: "presse.html sans effets", page: "presse.html", effets: "aucun" }, // "" vaut les effets par défaut (presseFromHtml)
  { nom: "presse.html grain seul", page: "presse.html", effets: "grain" },
  { nom: "presse.html bloom seul", page: "presse.html", effets: "bloom" },
  { nom: "presse.html mouvement réduit", page: "presse.html", effets: null, reduit: true },
  { nom: "conference.html", page: "conference.html", effets: null },
  { nom: "conference.html sans effets", page: "conference.html", effets: "aucun" },
  { nom: "diapo-demos.html", page: "diapo-demos.html", effets: null },
  { nom: "index.html (démo)", page: "index.html", effets: null },
];

const serveur = await preview({ preview: { port: 4179, strictPort: false, open: false }, logLevel: "silent" });
const base = serveur.resolvedUrls?.local?.[0] ?? "http://localhost:4179/";

// Le Chromium de Playwright, sous Windows, n'a pas dxil.dll : Dawn n'y crée pas d'appareil D3D12. On prend Chrome, puis
// Edge, installés (--canal pour choisir : chrome, msedge, chromium).
const args = logiciel
  ? ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=swiftshader", "--use-vulkan=swiftshader", "--use-webgpu-adapter=swiftshader"]
  : ["--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"];
const canaux = opt("canal", "") ? [opt("canal", "")] : ["chrome", "msedge", "chromium"];
let b = null;
let canal = "";
for (const c of canaux) {
  b = await chromium.launch({ headless: true, args, ...(c === "chromium" ? {} : { channel: c }) }).catch(() => null);
  if (b) {
    canal = c;
    break;
  }
}
if (!b) throw new Error(`aucun navigateur lancé (${canaux.join(", ")})`);
const version = b.version();

const lignes = [];
let adaptateur = "";
for (const P of PAGES) {
  if (only && !only.test(P.nom)) continue;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: P.reduit ? "reduce" : "no-preference" });
  // Tous les rappels requestAnimationFrame de la page, quel qu'en soit l'auteur.
  await ctx.addInitScript(() => {
    const w = window;
    w.__raf = 0;
    // Pendant la fenêtre (__rafPile), qui demande les images : le script appelant, par fichier.
    w.__rafPile = null;
    const raf = w.requestAnimationFrame.bind(w);
    w.requestAnimationFrame = (fn) => {
      if (w.__rafPile) {
        const ligne = (new Error().stack ?? "").split("\n")[2] ?? "";
        const f = ligne.match(/\/([^/\s:]+\.[a-z]+):\d+/)?.[1] ?? "?";
        w.__rafPile[f] = (w.__rafPile[f] ?? 0) + 1;
      }
      return raf((t) => {
        w.__raf++;
        fn(t);
      });
    };
  });
  if (P.effets !== null) {
    await ctx.route((u) => u.pathname.endsWith(`/${P.page}`), async (route) => {
      const r = await route.fetch();
      let html = await r.text();
      html = /data-presse-effects="[^"]*"/.test(html)
        ? html.replace(/data-presse-effects="[^"]*"/, `data-presse-effects="${P.effets}"`)
        : html.replace("<html", `<html data-presse-effects="${P.effets}"`);
      await route.fulfill({ response: r, body: html });
    });
  }
  const p = await ctx.newPage();
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(new URL(P.page + requete, base).href, { waitUntil: "load" });
  const pret = await p
    .waitForFunction(() => document.documentElement.classList.contains("gl-on") && typeof window.__presse?.moteur === "function", null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  if (!adaptateur)
    adaptateur = await p.evaluate(async () => {
      const ad = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
      const i = ad?.info;
      return i ? [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(" · ") || "inconnu" : "aucun";
    });
  if (!pret) {
    lignes.push({ nom: P.nom, erreur: erreurs[0] ?? "le moteur n'a pas démarré (gl-on absent)" });
    await ctx.close();
    continue;
  }
  // Le calme : le moteur ne voit plus bouger ses données (sans simulation) ; 20 s au plus (une page qui simule n'y
  // arrive jamais : c'est une mesure en soi).
  const t0Calme = Date.now();
  const calme = await p
    .waitForFunction(() => window.__presse.moteur().cadence?.calme === true, null, { timeout: 20000, polling: 100 })
    .then(() => (Date.now() - t0Calme) / 1000)
    .catch(() => null);
  await p.waitForTimeout(1000);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Performance.enable");
  const tache = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration")?.value ?? 0;
  const lire = () => p.evaluate(() => ({ ...window.__presse.moteur(), raf: window.__raf }));
  await p.evaluate(() => (window.__rafPile = {}));
  const m0 = await lire();
  const t0 = await tache();
  const debut = Date.now();
  await p.waitForTimeout(duree * 1000);
  const m1 = await lire();
  const pile = await p.evaluate(() => {
    const r = window.__rafPile;
    window.__rafPile = null;
    return r;
  });
  const t1 = await tache();
  const s = (Date.now() - debut) / 1000;
  // L'image au repos : deux captures à 1 s d'écart (hors fenêtre de mesure : une capture force une image).
  const c0 = await p.screenshot();
  await p.waitForTimeout(1000);
  const c1 = await p.screenshot();
  // Où l'image change : la boîte des pixels qui diffèrent, et leur part.
  const zone = c0.equals(c1)
    ? null
    : await p.evaluate(
        async ([x, y]) => {
          const lire = async (b64) => {
            const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
            const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
            c.drawImage(im, 0, 0);
            return c.getImageData(0, 0, im.width, im.height);
          };
          const [A, B] = [await lire(x), await lire(y)];
          let n = 0, x0 = A.width, y0 = A.height, x1 = -1, y1 = -1;
          for (let i = 0; i < A.data.length; i += 4) {
            if (A.data[i] === B.data[i] && A.data[i + 1] === B.data[i + 1] && A.data[i + 2] === B.data[i + 2]) continue;
            n++;
            const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width);
            x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
          }
          // Ce qui se trouve au centre de la boîte : de quoi nommer la source du changement.
          const el = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
          const nom = el ? el.tagName.toLowerCase() + (el.id ? `#${el.id}` : "") + (el.className && typeof el.className === "string" ? `.${el.className.trim().split(/\s+/)[0]}` : "") : "?";
          return { part: n / (A.width * A.height), boite: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], centre: nom };
        },
        [c0.toString("base64"), c1.toString("base64")],
      );
  lignes.push({
    nom: P.nom,
    rappels: (m1.rappels - m0.rappels) / s,
    images: (m1.images - m0.images) / s,
    gardees: typeof m1.cadence?.gardees === "number" ? (m1.cadence.gardees - (m0.cadence?.gardees ?? 0)) / s : null,
    legeres: typeof m1.cadence?.legeres === "number" ? (m1.cadence.legeres - (m0.cadence?.legeres ?? 0)) / s : null,
    raf: (m1.raf - m0.raf) / s,
    cpu: m1.cpu,
    cpuLegere: m1.cpuLegere ?? null,
    cpuComplete: m1.cpuComplete ?? null,
    gpu: m1.gpu,
    fil: ((t1 - t0) * 1000) / s,
    change: !c0.equals(c1),
    zone,
    pile,
    pause: m1.pause ? m1.pour.join(",") || "oui" : "",
    calme,
    // Pourquoi le moteur a rendu pendant la fenêtre (compteurs de la cadence au repos, src/gpu/cadence.ts).
    cadence: m1.cadence && m0.cadence ? Object.fromEntries(Object.entries(m1.cadence).map(([k, v]) => [k, typeof v === "number" ? v - (m0.cadence[k] ?? 0) : v])) : null,
  });
  await ctx.close();
}
await b.close();
await serveur.close();

const f = (v, d = 1) => (v === null || v === undefined ? "—" : v.toFixed(d));
console.log(`Navigateur : ${canal} ${version}`);
console.log(`Adaptateur : ${adaptateur}${logiciel ? " (SwiftShader : temps non représentatifs)" : ""}`);
console.log(`Fenêtre : ${duree} s sans entrée, une fois le moteur au calme (20 s au plus) ; 1440 × 900, dpr 1.\n`);
console.log(["page".padEnd(30), "rappels/s", "images/s", "gardées/s", "légères/s", "raf/s", "cpu ms/im", "cpu lég.", "cpu compl.", "gpu ms/im", "fil ms/s", " calme", "image"].join("  "));
for (const l of lignes) {
  if (l.erreur) {
    console.log(`${l.nom.padEnd(30)}  ${l.erreur}`);
    continue;
  }
  console.log(
    [
      l.nom.padEnd(30),
      f(l.rappels).padStart(9),
      f(l.images).padStart(8),
      f(l.gardees).padStart(9),
      f(l.legeres).padStart(9),
      f(l.raf).padStart(5),
      f(l.cpu, 2).padStart(9),
      f(l.cpuLegere, 2).padStart(8),
      f(l.cpuComplete, 2).padStart(10),
      f(l.gpu, 2).padStart(9),
      f(l.fil).padStart(8),
      (l.calme === null ? "jamais" : `${l.calme.toFixed(1)} s`).padStart(6),
      (l.change ? "change" : "fixe") + (l.pause ? ` (pause : ${l.pause})` : ""),
    ].join("  "),
  );
}
console.log("\nOù l'image change, et qui demande les images (rappels par fichier pendant la fenêtre) :");
for (const l of lignes) {
  if (l.erreur) continue;
  const z = l.zone ? `${(l.zone.part * 100).toFixed(2)} % des pixels, boîte ${l.zone.boite.join("×")}, au centre ${l.zone.centre}` : "rien";
  const q = Object.entries(l.pile ?? {}).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(", ");
  const k = l.cadence ? Object.entries(l.cadence).map(([n, v]) => `${n} ${v}`).join(", ") : "—";
  console.log(`  ${l.nom}\n    change : ${z}\n    boucles : ${q}\n    cadence : ${k}`);
}
const sortie = opt("json", "");
if (sortie) writeFileSync(sortie, `${JSON.stringify({ adaptateur, logiciel, duree, lignes }, null, 2)}\n`);
