/**
 * Vitrine — écriture atomique d'un site multipage sur disque, vérification Rust (`presse-cli verifier-site`)
 * et serveur HTTP statique de test sans redirection globale (Lot 11b).
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { rendreSite, type OptionsSite, type SiteRendu } from "./site.ts";
import type { DocumentVitrine } from "./types.ts";

const DOSSIER_VITRINE = path.dirname(fileURLToPath(import.meta.url));
const RACINE_DEPOT = path.resolve(DOSSIER_VITRINE, "../..");

export interface OptionsEcritureSite {
  /** Exécuter `presse-cli verifier-site` sur le dossier temporaire avant promotion. Défaut : `"auto"`. */
  verifierRust?: "auto" | "obligatoire" | "desactive";
  /** Chemin explicite du binaire `presse-cli` (optionnel). */
  binaireRust?: string;
}

export interface ResultatEcritureSite {
  dossier: string;
  fichiers: number;
  pages: number;
  verificationRust: "valide" | "absent" | "desactive";
  messageRust?: string;
}

/** Vérifie qu'aucun chemin relatif ne sort de la cible ni n'entre en collision de casse. */
export function verifierCheminsSite(fichiers: Readonly<Record<string, string>>): void {
  const vus = new Map<string, string>();
  for (const rel of Object.keys(fichiers)) {
    if (!rel || rel.startsWith("/") || rel.includes("\\") || rel.includes(":")) {
      throw new Error(`Chemin de sortie non sûr : « ${rel} »`);
    }
    const segs = rel.split("/");
    if (segs.some((s) => !s || s === "." || s === "..")) {
      throw new Error(`Segment de chemin interdit : « ${rel} »`);
    }
    const min = rel.toLowerCase();
    const precedent = vus.get(min);
    if (precedent && precedent !== rel) {
      throw new Error(`Collision de casse entre « ${precedent} » et « ${rel} »`);
    }
    vus.set(min, rel);
  }
}

/** Cherche un binaire `presse-cli` déjà compilé dans `target/`. */
export function trouverBinairePresseCli(racine = RACINE_DEPOT): string | null {
  const ext = process.platform === "win32" ? ".exe" : "";
  for (const profil of ["release", "debug"]) {
    const candidat = path.join(racine, "target", profil, `presse-cli${ext}`);
    if (fs.existsSync(candidat)) return candidat;
  }
  return null;
}

/** Appelle `presse-cli verifier-site <dossier>` et lève une erreur si le site est invalide. */
export function verifierSiteAvecRust(dossier: string, binaire: string): string {
  const res = spawnSync(binaire, ["verifier-site", dossier], { encoding: "utf8" });
  if (res.error) throw new Error(`Impossible de lancer ${binaire} : ${res.error.message}`);
  const sortie = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
  if (res.status !== 0) {
    throw new Error(`presse-cli verifier-site a refusé le site :\n${sortie}`);
  }
  return sortie;
}

/**
 * Écrit un `SiteRendu` dans un dossier temporaire frère, le vérifie, puis le promeut vers `dossierCible`.
 * En cas d'échec, l'ancien `dossierCible` reste intact et le dossier temporaire est supprimé.
 */
export function ecrireSiteAtomique(
  site: SiteRendu,
  dossierCible: string,
  options: OptionsEcritureSite = {},
): ResultatEcritureSite {
  verifierCheminsSite(site.fichiers);

  const cibleAbs = path.resolve(dossierCible);
  const parent = path.dirname(cibleAbs);
  fs.mkdirSync(parent, { recursive: true });

  const suffixe = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpDir = path.join(parent, `.presse-site-tmp-${suffixe}`);
  const backupDir = path.join(parent, `.presse-site-bak-${suffixe}`);

  let verificationRust: ResultatEcritureSite["verificationRust"] = "desactive";
  let messageRust: string | undefined;

  try {
    fs.mkdirSync(tmpDir, { recursive: true });
    for (const [rel, contenu] of Object.entries(site.fichiers)) {
      const dest = path.resolve(tmpDir, rel);
      const relatif = path.relative(tmpDir, dest);
      if (relatif.startsWith("..") || path.isAbsolute(relatif)) {
        throw new Error(`Traversée de dossier bloquée pour « ${rel} »`);
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, contenu, "utf8");
    }

    const modeRust = options.verifierRust ?? "auto";
    if (modeRust !== "desactive") {
      const binaire = options.binaireRust ?? trouverBinairePresseCli();
      if (binaire) {
        messageRust = verifierSiteAvecRust(tmpDir, binaire);
        verificationRust = "valide";
      } else if (modeRust === "obligatoire") {
        throw new Error(
          "Binaire presse-cli introuvable (compilez-le avec `cargo build -p presse-cli`).",
        );
      } else {
        verificationRust = "absent";
      }
    }

    // Promotion atomique avec restauration si le renommage échoue.
    const existait = fs.existsSync(cibleAbs);
    if (existait) fs.renameSync(cibleAbs, backupDir);
    try {
      fs.renameSync(tmpDir, cibleAbs);
    } catch (err) {
      if (existait && fs.existsSync(backupDir) && !fs.existsSync(cibleAbs)) {
        fs.renameSync(backupDir, cibleAbs);
      }
      throw err;
    }
    if (existait && fs.existsSync(backupDir)) {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }
  } catch (err) {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    throw err;
  }

  return {
    dossier: cibleAbs,
    fichiers: Object.keys(site.fichiers).length,
    pages: site.manifeste.pages.length,
    verificationRust,
    messageRust,
  };
}

/** Lit les feuilles CSS vitrine locales pour les embarquer dans un site autonome. */
export function lireCssVitrineAutonome(): string {
  const cssVitrine = fs.readFileSync(path.join(DOSSIER_VITRINE, "vitrine.css"), "utf8");
  const cssMarchand = fs.readFileSync(path.join(DOSSIER_VITRINE, "marchand.css"), "utf8");
  return `${cssVitrine}\n${cssMarchand}`;
}

/** Rend un `DocumentVitrine` en multipage puis l'écrit de manière atomique sur disque. */
export function construireSiteVitrine(
  doc: DocumentVitrine,
  dossierCible: string,
  options: OptionsSite & OptionsEcritureSite,
): { site: SiteRendu; ecriture: ResultatEcritureSite } {
  const cssExtra = options.cssExtra ?? lireCssVitrineAutonome();
  const site = rendreSite(doc, { ...options, cssExtra });
  const ecriture = ecrireSiteAtomique(site, dossierCible, options);
  return { site, ecriture };
}

const TYPES_MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

/**
 * Démarre un serveur HTTP statique strict sur `127.0.0.1` (port éphémère) sans aucune redirection
 * globale vers `index.html` : chaque route inconnue renvoie HTTP 404.
 */
export async function demarrerServeurStatique(
  dossier: string,
  base = "/",
): Promise<{ url: string; fermer: () => Promise<void> }> {
  const racine = path.resolve(dossier);
  const prefixe = base === "/" ? "/" : `/${base.replace(/^\/+|\/+$/g, "")}/`;

  const serveur = http.createServer((req, res) => {
    const brut = (req.url ?? "/").split("?")[0] ?? "/";
    if (!brut.startsWith(prefixe)) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.existsSync(path.join(racine, "404.html")) ? fs.readFileSync(path.join(racine, "404.html")) : "404");
      return;
    }
    const relUrl = decodeURIComponent(brut.slice(prefixe.length));
    let chemin = relUrl.replace(/^\/+/, "");
    if (!chemin || chemin.endsWith("/")) chemin += "index.html";
    const abs = path.resolve(racine, chemin);
    const rel = path.relative(racine, abs);
    if (rel.startsWith("..") || path.isAbsolute(rel) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      const f404 = path.join(racine, "404.html");
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.existsSync(f404) ? fs.readFileSync(f404) : "404");
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    res.writeHead(200, { "Content-Type": TYPES_MIME[ext] ?? "application/octet-stream" });
    fs.createReadStream(abs).pipe(res);
  });

  await new Promise<void>((resolve) => serveur.listen(0, "127.0.0.1", resolve));
  const adr = serveur.address();
  if (!adr || typeof adr === "string") throw new Error("Adresse serveur indisponible");
  return {
    url: `http://127.0.0.1:${adr.port}${prefixe}`,
    fermer: () => new Promise<void>((resolve, reject) => serveur.close((e) => (e ? reject(e) : resolve()))),
  };
}
