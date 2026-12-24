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
 */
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

const d = process.argv.indexOf("--dossier");
const dossier = d < 0 ? "dist" : process.argv[d + 1];
const choix = process.argv[2]?.endsWith(".html") ? process.argv[2].split(",") : null;
const pages = fs.readdirSync(dossier).filter((f) => f.endsWith(".html") && (!choix || choix.includes(f)));
if (!pages.length) throw new Error("Aucune page dans dist/ : npm run build d'abord.");
const srv = await demarrerServeurStatique(dossier, "/");
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const constats = [];
const chiffres = [];

/** Posée avant tout script : compte les images de l'écran où un canvas a été dessiné. */
function sonde() {
  let image = 0;
  let derniere = -1;
  window.__dessins = 0;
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

async function visiter(fichier, reduit) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: reduit ? "reduce" : "no-preference" });
  const dire = (m) => constats.push(`${fichier}${reduit ? " (mouvement réduit)" : ""} : ${m}`);
  const cadence = async (geste) => {
    const lire = () => page.evaluate(() => [window.__dessins, performance.now()]);
    const [n0, t0] = await lire();
    await geste();
    const [n1, t1] = await lire();
    return ((n1 - n0) * 1000) / (t1 - t0);
  };
  try {
    await page.addInitScript(sonde);
    await page.goto(srv.url + fichier, { waitUntil: "load" });
    // Une page qui n'a rien dessiné en trois secondes n'a pas de scène.
    await page.waitForTimeout(3000);
    if (!(await page.evaluate(() => window.__dessins))) return;
    await page.waitForTimeout(Math.max(CALME_MS - 3000, reduit || fichier === "tissu.html" ? (POSE_MS[fichier] ?? 0) - 3000 : 0));
    const repos = await cadence(() => page.waitForTimeout(MESURE_MS));
    const plafond = reduit ? 1 : VIDEO.has(fichier) ? Infinity : FLUIDES.has(fichier) ? 100 : 45;
    if (repos > plafond) dire(`${repos.toFixed(0)} images par seconde au repos, ${plafond} au plus`);
    // Une scène ralentie ou arrêtée repart quand le pointeur bouge.
    const anime = await page.evaluate(() => window.__dessins > 200);
    if (anime) {
      const geste = await cadence(async () => {
        for (let i = 0; i < 25; i++) {
          await page.mouse.move(600 + i * 5, 420);
          await page.waitForTimeout(20);
        }
      });
      if (geste < Math.max(20, repos * 1.05) && repos < 55) dire(`${geste.toFixed(0)} images par seconde pendant un geste : la scène ne repart pas`);
      chiffres.push(`${fichier.padEnd(28)} ${reduit ? "réduit" : "permis"}  repos ${repos.toFixed(0).padStart(3)}  geste ${geste.toFixed(0).padStart(3)}`);
    }
  } catch (e) {
    dire(e.message.split("\n")[0]);
  } finally {
    await page.close();
  }
}

try {
  // Les plus longues d'abord. Douze à la fois : presque toutes ne font qu'attendre.
  const file = pages.flatMap((f) => [[f, false], [f, true]]).sort((a, b) => (POSE_MS[b[0]] ?? 0) - (POSE_MS[a[0]] ?? 0));
  await Promise.all(Array.from({ length: 12 }, async () => { while (file.length) await visiter(...file.shift()); }));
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
console.log(`OK repos : ${pages.length} pages, ${chiffres.length} scènes animées, calmes au repos, reparties au geste.`);
