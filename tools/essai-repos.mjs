#!/usr/bin/env node
/**
 * Presse — ce que dessine chaque page de dist/ quand personne n'y touche, dans Chrome avec WebGPU.
 *
 *   npm run build && npm run essai:repos [-- lave.html,tissu.html] [--dossier dist] [--tout]
 *
 * Refuse, une fois la page au calme (src/gpu/rythme.ts, src/gpu/cadence.ts) :
 *   mouvement permis   plus de 100 images par seconde ; plus de 45 pour une matière qui vit sur place (`FLUIDES` liste les
 *                      autres, dont le mouvement se suit des yeux ; `VIDEO` : sans plafond)
 *   mouvement réduit   plus d'une image par seconde
 * et une scène qui ne repart pas au premier geste. `--tout` affiche les chiffres de chaque page.
 *
 * Une machine occupée ne doit rien y changer : la reprise se juge en part des images de l'écran (au repos, la moitié au
 * plus ; pendant un geste, presque toutes), une page que la charge retarde a jusqu'à `PATIENCE_MS` pour se calmer, et une
 * page refusée est revue une fois, seule : douze à la fois saturent la carte graphique, et une simulation saute alors des
 * images exprès.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import fs from "node:fs";
import { chromium } from "playwright";
import { demarrerServeurStatique } from "../src/vitrine/site-disque.ts";

/** Rotation, défilement : au moins 60 images par seconde. */
const FLUIDES = new Set(["atelier.html", "couloir.html", "fluide.html", "matieres.html", "orbite.html", "tissu.html"]);
/** Une vidéo joue sous le verre, qui la suit à chaque image (moteur repris) : pas de plafond. En mouvement réduit elle s'arrête. */
const VIDEO = new Set(["verre-optique.html"]);
/** Une simulation finit d'abord son mouvement : le liquide se pose, l'étoffe s'amortit. */
const POSE_MS = { "fluide.html": 10500, "tissu.html": 13000 };
const CALME_MS = 6000;
const MESURE_MS = 2000;
const PATIENCE_MS = 20000;
/**
 * Pendant un geste, une scène se dessine sur presque toutes les images de l'écran (73 % à 165 Hz pour une simulation, qui
 * avance 120 fois par seconde) ; ralentie au repos, sur la moitié au plus.
 */
const PART_GESTE = 0.6;
/** Une page dessinée sur moins d'une image sur dix depuis son ouverture n'est pas animée. */
const PART_ANIME = 0.1;
/** En mouvement réduit, le pointeur n'y change rien : la caméra ne suit que le glissement. */
const SANS_POINTEUR = new Set(["espace.html"]);

const d = process.argv.indexOf("--dossier");
const dossier = d < 0 ? "dist" : process.argv[d + 1];
const choix = process.argv[2]?.endsWith(".html") ? process.argv[2].split(",") : null;
const pages = fs.readdirSync(dossier).filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
const srv = await demarrerServeurStatique(dossier, "/");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const constats = [];
const reprises = [];
/** Au-delà, ce n'est plus la charge : tout est refusé sans être revu. */
const REPRISES_MAX = 8;
const chiffres = [];

/** Posée avant tout script : compte les images de l'écran où un canvas a été dessiné. */
function sonde() {
  let image = 0;
  let derniere = -1;
  window.__dessins = 0;
  window.__images = () => image;
  const demander = requestAnimationFrame;
  (function suivre() {
    image++;
    demander(suivre);
  })();
  const vu = () => {
    if (derniere === image) return;
    derniere = image;
    window.__dessins++;
  };
  const espionner = (proto, noms) => {
    for (const nom of proto ? noms : []) {
      const f = proto[nom];
      proto[nom] = function (...a) {
        vu();
        return f.apply(this, a);
      };
    }
  };
  espionner(window.GPUCanvasContext?.prototype, ["getCurrentTexture"]);
  espionner(WebGL2RenderingContext.prototype, ["drawArrays", "drawElements"]);
}

/** Rend ce qui ne va pas. */
async function visiter(fichier, reduit) {
  const refus = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: reduit ? "reduce" : "no-preference" });
  const dire = (m) => refus.push(`${fichier}${reduit ? " (mouvement réduit)" : ""} : ${m}`);
  const cadence = async (geste) => {
    const lire = () => page.evaluate(() => [window.__dessins, performance.now(), window.__images()]);
    const [n0, t0, i0] = await lire();
    await geste();
    const [n1, t1, i1] = await lire();
    return { ips: ((n1 - n0) * 1000) / (t1 - t0), part: (n1 - n0) / Math.max(1, i1 - i0) };
  };
  try {
    await page.addInitScript(sonde);
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    // Une page qui n'a rien dessiné en trois secondes et 300 images de l'écran n'a pas de scène.
    await page.waitForTimeout(3000);
    await page.waitForFunction(() => window.__dessins || window.__images() > 300, null, { timeout: 12000 }).catch(() => {});
    if (!(await page.evaluate(() => window.__dessins))) return refus;
    await page.waitForTimeout(Math.max(CALME_MS - 3000, reduit || fichier === "tissu.html" ? (POSE_MS[fichier] ?? 0) - 3000 : 0));
    const plafond = reduit ? 1 : VIDEO.has(fichier) ? Infinity : FLUIDES.has(fichier) ? 100 : 45;
    const mesurer = () => cadence(() => page.waitForTimeout(MESURE_MS));
    let repos = await mesurer();
    const fin = Date.now() + PATIENCE_MS - CALME_MS;
    let tard = 0;
    for (; repos.ips > plafond && Date.now() < fin; tard++) repos = await mesurer();
    if (repos.ips > plafond) dire(`${repos.ips.toFixed(0)} images par seconde au repos, ${plafond} au plus`);
    // Une scène ralentie ou arrêtée repart quand le pointeur bouge.
    const anime = (await page.evaluate(() => window.__dessins / window.__images())) > PART_ANIME;
    if (anime && !(reduit && SANS_POINTEUR.has(fichier))) {
      const bouger = async (de, a) => {
        for (let i = de; i < a; i++) {
          await page.mouse.move(600 + i * 5, 420);
          await page.waitForTimeout(20);
        }
      };
      await bouger(0, 10); // le réveil, à part
      const geste = await cadence(() => bouger(10, 35));
      if (geste.part < PART_GESTE) dire(`dessinée sur ${(geste.part * 100).toFixed(0)} % des images pendant un geste : la scène ne repart pas`);
      if (!refus.length) chiffres.push(`${fichier.padEnd(28)} ${reduit ? "réduit" : "permis"}  repos ${repos.ips.toFixed(0).padStart(3)} (${(repos.part * 100).toFixed(0).padStart(3)} %)  geste ${geste.ips.toFixed(0).padStart(3)} (${(geste.part * 100).toFixed(0).padStart(3)} %)${tard ? `  calme après ${tard} mesure(s) de plus` : ""}`);
    }
  } catch (e) {
    dire(e.message.split("\n")[0]);
  } finally {
    await page.close();
  }
  return refus;
}

try {
  // Les plus longues d'abord. Douze à la fois : presque toutes ne font qu'attendre.
  const file = pages.flatMap((f) => [[f, false], [f, true]]).sort((a, b) => (POSE_MS[b[0]] ?? 0) - (POSE_MS[a[0]] ?? 0));
  await Promise.all(Array.from({ length: 12 }, async () => { while (file.length) { const v = file.shift(); const refus = await visiter(...v); if (refus.length) reprises.push([v, refus]); } }));
  for (const [v, refus] of reprises) constats.push(...(reprises.length > REPRISES_MAX ? refus : await visiter(...v)));
  if (!choix && chiffres.length < 10) constats.push(`${chiffres.length} scène(s) animée(s) seulement : le relevé ne regarde plus rien`);
} finally {
  await browser.close();
  await srv.fermer();
}
if (process.argv.includes("--tout")) console.log(chiffres.sort().join("\n"));
if (constats.length) {
  console.error(constats.sort().join("\n"));
  process.exit(1);
}
console.log(`OK repos : ${pages.length} pages, ${chiffres.length} scènes animées, calmes au repos, reparties au geste.${reprises.length ? ` Revues seules : ${reprises.map(([[f, r]]) => f + (r ? " (mouvement réduit)" : "")).join(", ")}.` : ""}`);
