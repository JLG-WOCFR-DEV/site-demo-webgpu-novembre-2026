/**
 * Presse — la carte graphique est partagée avec d'autres programmes. À importer en premier par un outil qui ouvre un
 * navigateur :
 *
 *   import "./carte.mjs";
 *
 * 1. L'outil prend son tour dans la file d'attente `gpu` de la machine (`gpu essai`, ou `gpu mesure` pour un `mesurer-*`,
 *    qui a besoin d'être seul). Sans cette file (macOS, Linux, autre poste), il part tout de suite.
 * 2. S'il échoue (code 1) alors qu'un programme hors navigateur occupait la carte, il le dit et sort en 75 : le moteur a pu
 *    manquer de mémoire vidéo ou d'images, l'échec est à revoir sur une carte libre.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import path from "node:path";

const CODE_OCCUPEE = 75;
/** % de calcul à partir duquel un programme gêne, et nombre de relevés (un toutes les 3 s) où il doit l'atteindre. */
const SEUIL = 30;
const RELEVES = 2;
/** Go de mémoire vidéo libres sous lesquels le moteur peut ne pas s'allumer. */
const LIBRE_MIN = 1.5;
/** Les navigateurs de l'essai et de ses voisins de file (la file limite déjà leur nombre), et le bureau. */
const ORDINAIRES = /^(chrome|chromium|firefox|playwright|webkit|webview|dwm\.exe|t3 code|insufficient|\[)/i;

if (process.platform === "win32" && !process.env.GPU_TICKET) {
  const outil = path.basename(process.argv[1], ".mjs");
  const genre = outil.startsWith("mesurer") ? "mesure" : "essai";
  // Quatre navigateurs à la fois pour l'ensemble (tools/essais.mjs), un seul sinon.
  const vram = outil === "essais" ? "8" : "3";
  const r = spawnSync("gpu", [genre, "--vram", vram, "--nom", `Presse · ${outil}`, "--", process.execPath, ...process.execArgv, ...process.argv.slice(1)], { stdio: "inherit" });
  if (!r.error) process.exit(r.status ?? 1);
}

const vus = new Map();
let reste = "";
const releve = spawn("nvidia-smi", ["pmon", "-s", "u", "-d", "3"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
releve.on("error", () => {}); // pas de carte NVIDIA : rien à relever
releve.unref();
releve.stdout.unref();
releve.stdout.setEncoding("utf8").on("data", (texte) => {
  const lignes = (reste + texte).split(/\r?\n/);
  reste = lignes.pop();
  for (const ligne of lignes) {
    // gpu, pid, type, sm (calcul), mem, enc, dec, jpg, ofa, nom
    const c = ligne.trim().split(/\s+/);
    const nom = c.slice(9).join(" ");
    if (Number(c[3]) >= SEUIL && nom && !ORDINAIRES.test(nom)) vus.set(nom, [...(vus.get(nom) ?? []), Number(c[3])]);
  }
});

function memoireLibre() {
  try {
    return Number.parseInt(execFileSync("nvidia-smi", ["--query-gpu=memory.free", "--format=csv,noheader,nounits"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true })) / 1024;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

process.on("exit", (code) => {
  releve.kill();
  if (code !== 1) return;
  const causes = [...vus].filter(([, r]) => r.length >= RELEVES).map(([nom, r]) => `${nom} (jusqu'à ${Math.max(...r)} % de calcul)`);
  const libre = memoireLibre();
  if (libre < LIBRE_MIN) causes.push(`${libre.toFixed(1)} Go de mémoire vidéo libres seulement`);
  if (!causes.length) return;
  console.error(`\nCARTE OCCUPÉE pendant l'essai : ${causes.join(", ")}.\nLes échecs ci-dessus sont à revoir sur une carte libre, avant de chercher un défaut dans Presse.`);
  process.exitCode = CODE_OCCUPEE;
});
