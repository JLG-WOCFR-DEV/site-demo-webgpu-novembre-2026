#!/usr/bin/env node
/**
 * Presse — tous les essais du navigateur d'un coup, quatre à la fois, et un seul bilan.
 *
 *   npm run build && npm run essais [-- repos pages contrastes]
 *
 * Chaque tools/essai-*.mjs en fait partie de lui-même ; s'y ajoutent les variantes de `VARIANTES`. L'ensemble prend une
 * seule place dans la file de la carte graphique (tools/carte.mjs). Le détail de chaque essai va dans un journal, affiché
 * s'il échoue. Sortie : 0 si tout tient, 75 si les seuls échecs viennent d'une carte occupée, 2 sinon.
 */
import "./carte.mjs"; // prend son tour : gpu essai
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const A_LA_FOIS = 4;
/** Le plus long dure moins d'une minute seul : au-delà, il est bloqué. */
const LIMITE_MS = 240000;
const FIN_JOURNAL = 25;

const ici = import.meta.dirname;
const NOMS = { lot25: "gestes", lot26: "verre", "repli-html": "repli", "sdk-consommateur": "sdk", "site-multipage": "multipage" };
const VARIANTES = [
  { nom: "contrastes", args: ["essai-contrastes.mjs", "--defile"] },
  { nom: "contrastes-sites", args: ["essai-contrastes.mjs", "--sites", "--defile"] },
  { nom: "contrastes-sans-gpu", args: ["essai-contrastes.mjs", "--sans-gpu", "--defile"] },
  { nom: "affiches", args: ["affiches.mjs", "--verifier"] },
];
/** Pas un essai à lui seul : ses scènes sont jouées par essai-selection.mjs. */
const SANS = new Set(["scenes", "contrastes"]);
/** Les plus longs partent d'abord : la fin ne dépend pas d'un seul retardataire. */
const LONGS = ["contrastes", "contrastes-sites", "contrastes-sans-gpu", "modeles", "composition", "repos", "navigateurs", "repli", "pages", "selection"];

const tous = [
  ...VARIANTES,
  ...fs
    .readdirSync(ici)
    .map((f) => /^essai-(.+)\.mjs$/.exec(f)?.[1])
    .filter((n) => n && !SANS.has(n))
    .map((n) => ({ nom: NOMS[n] ?? n, args: [`essai-${n}.mjs`] })),
];
const rang = (e) => (LONGS.indexOf(e.nom) + 1 || LONGS.length + 1);
const choix = process.argv.slice(2);
const inconnus = choix.filter((c) => !tous.some((e) => e.nom === c));
if (inconnus.length) {
  console.error(`Essai inconnu : ${inconnus.join(", ")}. Au choix : ${tous.map((e) => e.nom).sort().join(", ")}.`);
  process.exit(2);
}
if (!fs.existsSync(path.join(ici, "../dist/index.html"))) {
  console.error("dist/ manque : npm run build d'abord.");
  process.exit(2);
}

const essais = tous.filter((e) => !choix.length || choix.includes(e.nom)).sort((a, b) => rang(a) - rang(b));
const file = [...essais];
const journaux = fs.mkdtempSync(path.join(os.tmpdir(), "presse-essais-"));
const secondes = (depuis) => Math.round((Date.now() - depuis) / 1000);
const debut = Date.now();

function jouer(e) {
  e.journal = path.join(journaux, `${e.nom}.log`);
  const sortie = fs.openSync(e.journal, "w");
  const depart = Date.now();
  return new Promise((fin) => {
    spawn(process.execPath, ["--experimental-strip-types", "--no-warnings=ExperimentalWarning", path.join(ici, e.args[0]), ...e.args.slice(1)], {
      cwd: path.join(ici, ".."),
      stdio: ["ignore", sortie, sortie],
      timeout: LIMITE_MS,
      windowsHide: true,
    }).on("close", (code) => {
      fs.closeSync(sortie);
      e.code = code;
      const etat = code === 0 ? "✓" : code === 75 ? "○" : "✗";
      const note = code === 0 ? "" : code === 75 ? " · carte occupée" : code === null ? " · arrêté, trop long" : ` · code ${code}`;
      console.log(`${etat} ${e.nom.padEnd(20)} ${String(secondes(depart)).padStart(3)} s${note}`);
      fin();
    });
  });
}

await Promise.all(
  Array.from({ length: A_LA_FOIS }, async () => {
    for (let e = file.shift(); e; e = file.shift()) await jouer(e);
  }),
);

const rates = essais.filter((e) => e.code !== 0);
for (const e of rates) {
  const lignes = fs.readFileSync(e.journal, "utf8").trimEnd().split(/\r?\n/);
  console.error(`\n── ${e.nom} (${e.journal})\n${lignes.slice(-FIN_JOURNAL).join("\n")}`);
}
console.log(`\n${essais.length - rates.length} essai(s) sur ${essais.length} réussi(s) en ${secondes(debut)} s.`);
if (!rates.length) fs.rmSync(journaux, { recursive: true, force: true });
process.exit(!rates.length ? 0 : rates.every((e) => e.code === 75) ? 75 : 2);
