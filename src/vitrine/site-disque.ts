/**
 * Vitrine — écriture atomique d'un site multipage sur disque avec ses médias et ses polices (Lot 23a), vérification Rust
 * (`presse-cli verifier-site`) et serveur HTTP statique de test sans redirection globale (Lot 11b).
 *
 * Le dossier produit se suffit : il se copie ailleurs, se sert seul, et un média absent fait échouer la construction.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Site } from "../createur/model.ts";
import { ATLAS_LETTRES, modelesSite } from "../createur/fichiers-site.ts";
import type { ManifesteImages } from "../createur/images-site.ts";
import { rendreSiteCreateur, type KitCreateur, type OptionsSiteCreateur } from "../createur/site.ts";
import { facesRepli } from "../presse/police-repli.ts";
import { POLICES, type Police } from "../presse/variations.ts";
import { policesDe, type Jetons } from "./jetons.ts";
import { estLocale, ressourcesPage } from "./ressources.ts";
import { rendreSite, type ManifestePublication, type OptionsSite, type SiteRendu } from "./site.ts";
import type { DocumentVitrine } from "./types.ts";

const DOSSIER_VITRINE = path.dirname(fileURLToPath(import.meta.url));
const RACINE_DEPOT = path.resolve(DOSSIER_VITRINE, "../..");

export interface OptionsEcritureSite {
  /** Exécuter `presse-cli verifier-site` sur le dossier temporaire avant promotion. Défaut : `"auto"`. */
  verifierRust?: "auto" | "obligatoire" | "desactive";
  /** Chemin explicite du binaire `presse-cli` (optionnel). */
  binaireRust?: string;
  /** Dossiers où chercher les médias que les pages demandent, dans l'ordre. Défaut : `public/` du dépôt. */
  racinesMedias?: readonly string[];
  /** Fichiers binaires à joindre (les polices) : chemin dans le site → fichier source sur le disque, ou contenu. */
  joints?: Readonly<Record<string, string | Uint8Array>>;
}

export interface ResultatEcritureSite {
  dossier: string;
  /** Tout ce que contient le dossier : pages, manifeste, médias, polices. */
  fichiers: number;
  /** Les fichiers binaires copiés (images, vidéos, polices). */
  medias: number;
  /** Le poids total du dossier. */
  octets: number;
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

/** Les premiers octets attendus : une page d'erreur enregistrée sous un nom d'image ne passe pas pour une image. */
const SIGNATURES: Readonly<Record<string, (b: Buffer) => boolean>> = {
  ".jpg": (b) => b[0] === 0xff && b[1] === 0xd8,
  ".jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  ".png": (b) => b.toString("latin1", 1, 4) === "PNG",
  ".gif": (b) => b.toString("latin1", 0, 3) === "GIF",
  ".webp": (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  ".avif": (b) => b.toString("latin1", 4, 8) === "ftyp",
  ".mp4": (b) => b.toString("latin1", 4, 8) === "ftyp",
  ".webm": (b) => b.readUInt32BE(0) === 0x1a45dfa3,
  ".woff2": (b) => b.toString("latin1", 0, 4) === "wOF2",
  ".woff": (b) => b.toString("latin1", 0, 4) === "wOFF",
};

/** Le défaut d'un média sur le disque (absent, vide, contenu qui n'est pas celui de son extension), ou `null`. */
function defautMedia(abs: string): string | null {
  const infos = fs.statSync(abs, { throwIfNoEntry: false });
  if (!infos?.isFile()) return "absent";
  if (!infos.size) return "vide";
  const signature = SIGNATURES[path.extname(abs).toLowerCase()];
  if (!signature) return null;
  const tete = Buffer.alloc(16);
  const f = fs.openSync(abs, "r");
  try { fs.readSync(f, tete, 0, 16, 0); } finally { fs.closeSync(f); }
  return signature(tete) ? null : `illisible (le contenu n'est pas du ${path.extname(abs).slice(1)})`;
}

/**
 * Contrôle, sur le disque, que chaque page d'un site trouve toutes ses ressources dans le dossier. Rend une phrase par
 * défaut, avec la page et la ressource. C'est le contrôle du chemin sans Rust ; `presse-cli verifier-site` fait le même.
 */
export function verifierRessourcesDossier(dossier: string): string[] {
  const manifeste = JSON.parse(fs.readFileSync(path.join(dossier, "manifeste.json"), "utf8")) as ManifestePublication;
  const fautes: string[] = [];
  const lire = (f: string) => {
    const abs = path.join(dossier, f);
    return fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : undefined;
  };
  const fichiers = manifeste.pages.map((p) => p.fichier);
  if (lire("404.html") !== undefined) fichiers.push("404.html");
  for (const fichier of fichiers) {
    const html = lire(fichier);
    if (html === undefined) {
      fautes.push(`page absente « ${fichier} »`);
      continue;
    }
    const r = ressourcesPage(fichier, html, manifeste, lire);
    for (const x of r.invalides) fautes.push(`ressource refusée dans « ${fichier} » : « ${x.brut} » (${x.motif})`);
    for (const chemin of r.locales) {
      const defaut = defautMedia(path.join(dossier, chemin));
      if (defaut) fautes.push(`ressource locale manquante dans « ${fichier} » : « ${chemin} » ${defaut}`);
    }
  }
  return fautes;
}

const refuserSiFautes = (fautes: readonly string[]) => {
  if (!fautes.length) return;
  const suite = fautes.length > 12 ? `\n  … et ${fautes.length - 12} autres` : "";
  throw new Error(`Export incomplet, rien n'a été écrit :\n  ${fautes.slice(0, 12).join("\n  ")}${suite}`);
};

/** Copie dans `dossier` les médias que demandent les pages et qui n'y sont pas encore. Un absent est une erreur. */
function copierMedias(site: SiteRendu, dossier: string, racines: readonly string[]): void {
  const fautes: string[] = [];
  const faits = new Set(Object.keys(site.fichiers));
  for (const page of site.manifeste.pages) {
    for (const chemin of page.ressources.filter(estLocale)) {
      if (faits.has(chemin) || fs.existsSync(path.join(dossier, chemin))) continue;
      faits.add(chemin);
      const source = racines.map((r) => path.resolve(r, chemin)).find((f) => fs.existsSync(f));
      const defaut = source ? defautMedia(source) : "absent";
      if (!source || defaut) {
        fautes.push(`ressource locale manquante dans « ${page.fichier} » : « ${chemin} » ${defaut}`);
        continue;
      }
      verifierCheminsSite({ [chemin]: "" });
      const dest = path.join(dossier, chemin);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(source, dest);
    }
  }
  refuserSiFautes(fautes);
}

/** Tous les fichiers d'un dossier, chemins relatifs avec des `/`. */
function listerFichiers(dossier: string): string[] {
  return fs
    .readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((f) => !f.isDirectory())
    .map((f) => path.relative(dossier, path.join(f.parentPath, f.name)).split(path.sep).join("/"));
}

/** Les fichiers que le système pose de lui-même dans un dossier ouvert. */
const FICHIERS_SYSTEME = /(?:^|\/)(?:\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

/**
 * Refuse de remplacer un dossier qui n'est pas un export de Presse. Sont acceptés : un dossier absent, un dossier vide,
 * et un export précédent dont tous les fichiers sont connus de son manifeste (rien d'autre ne serait effacé).
 */
export function verifierDestination(dossierCible: string): void {
  const cible = path.resolve(dossierCible);
  const infos = fs.statSync(cible, { throwIfNoEntry: false });
  if (!infos) return;
  if (!infos.isDirectory()) throw new Error(`La sortie « ${cible} » est un fichier, pas un dossier.`);
  const presents = listerFichiers(cible).filter((f) => !FICHIERS_SYSTEME.test(f));
  if (!presents.length) return;

  let manifeste: ManifestePublication | undefined;
  try {
    manifeste = JSON.parse(fs.readFileSync(path.join(cible, "manifeste.json"), "utf8")) as ManifestePublication;
  } catch { /* pas de manifeste lisible : ce n'est pas un export */ }
  if (manifeste?.version !== 1 || !Array.isArray(manifeste.pages) || typeof manifeste.origine !== "string")
    throw new Error(`La sortie « ${cible} » contient déjà des fichiers et n'est pas un export de Presse : choisir un dossier vide ou nouveau.`);

  const connus = new Set(["manifeste.json", "sitemap.xml", "404.html"]);
  for (const p of manifeste.pages) for (const f of [p.fichier, ...(p.ressources ?? [])]) connus.add(f);
  const etrangers = presents.filter((f) => !connus.has(f));
  if (etrangers.length)
    throw new Error(
      `La sortie « ${cible} » contient ${etrangers.length} fichier(s) étranger(s) à l'export, qui seraient effacés : ${etrangers.slice(0, 5).join(", ")}${etrangers.length > 5 ? "…" : ""}. Les déplacer, ou choisir un autre dossier.`,
    );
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
 * Écrit un `SiteRendu` et ses médias dans un dossier temporaire frère, le vérifie, puis le promeut vers `dossierCible`.
 * Un dossier étranger n'est jamais remplacé (`verifierDestination`). En cas d'échec, l'ancien `dossierCible` reste intact et le dossier temporaire est supprimé.
 */
export function ecrireSiteAtomique(
  site: SiteRendu,
  dossierCible: string,
  options: OptionsEcritureSite = {},
): ResultatEcritureSite {
  verifierCheminsSite(site.fichiers);

  const cibleAbs = path.resolve(dossierCible);
  verifierDestination(cibleAbs);
  const parent = path.dirname(cibleAbs);
  fs.mkdirSync(parent, { recursive: true });

  const suffixe = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpDir = path.join(parent, `.presse-site-tmp-${suffixe}`);
  const backupDir = path.join(parent, `.presse-site-bak-${suffixe}`);

  let verificationRust: ResultatEcritureSite["verificationRust"] = "desactive";
  let messageRust: string | undefined;
  let ecrits: string[] = [];
  let octets = 0;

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
    for (const [rel, source] of Object.entries(options.joints ?? {})) {
      verifierCheminsSite({ [rel]: "" });
      const dest = path.join(tmpDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (typeof source === "string") fs.copyFileSync(source, dest);
      else fs.writeFileSync(dest, source);
    }
    copierMedias(site, tmpDir, options.racinesMedias ?? [path.join(RACINE_DEPOT, "public")]);
    refuserSiFautes(verifierRessourcesDossier(tmpDir));
    ecrits = listerFichiers(tmpDir);
    octets = ecrits.reduce((s, f) => s + fs.statSync(path.join(tmpDir, f)).size, 0);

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
    fichiers: ecrits.length,
    medias: ecrits.length - Object.keys(site.fichiers).length,
    octets,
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

/** Les feuilles fontsource de chaque police, comme les charge `src/presse/systeme.ts`. */
const FEUILLES_POLICES: Readonly<Record<Police, readonly string[]>> = {
  archivo: ["@fontsource-variable/archivo/wdth.css"],
  bodoni: ["@fontsource-variable/bodoni-moda/index.css"],
  cormorant: [400, 500, 700].map((g) => `@fontsource/cormorant-garamond/${g}.css`),
  plex: [400, 500, 600].map((g) => `@fontsource/ibm-plex-mono/${g}.css`),
};

/**
 * Les polices d'une boutique, prêtes à joindre : une feuille `polices/polices.css` et ses fichiers WOFF2. Latin, latin
 * étendu et signes (« extra ») seulement ; la feuille garde les `unicode-range`, le navigateur ne charge donc que ce que le texte emploie.
 */
export function policesAutonomes(jetons: Jetons): { feuilles: Record<string, string>; joints: Record<string, string> } {
  const joints: Record<string, string> = {};
  const regles: string[] = [];
  for (const police of policesDe(jetons)) {
    for (const feuille of FEUILLES_POLICES[police]) {
      const source = path.join(RACINE_DEPOT, "node_modules", feuille);
      for (const [regle] of fs.readFileSync(source, "utf8").matchAll(/@font-face\s*\{[^}]*\}/g)) {
        const url = /url\((\.\/files\/[^)]+\.woff2)\)/.exec(regle)?.[1];
        if (!url || !/-(?:latin(?:-ext)?|extra)-/.test(url)) continue;
        const nom = path.basename(url);
        joints[`polices/${nom}`] = path.resolve(path.dirname(source), url);
        regles.push(regle.replace(/src:[^;]+;/, `src: url("${nom}") format("woff2");`));
      }
    }
    if (!regles.length) throw new Error(`Police introuvable dans node_modules : ${POLICES[police].nom} (npm install)`);
    regles.push(facesRepli(POLICES[police].pile.split(",")[0]!.replace(/"/g, "")));
  }
  return { feuilles: { "polices/polices.css": `${regles.join("\n")}\n` }, joints };
}

interface SortieCompilee {
  textes: Record<string, string>;
  binaires: Record<string, Uint8Array>;
}

/** Compile un module d'entrée avec Vite, sans rien écrire : `scripts/<nom>.js` et ses morceaux chargés à la demande. */
async function compilerEntree(entree: string, nom: string): Promise<SortieCompilee> {
  const { build } = await import("vite");
  const { presseWgsl } = await import("../../presse/build/wgsl.ts");
  const { pressePolicesRepli } = await import("../../presse/build/polices-repli.ts");
  const resultat = await build({
    root: RACINE_DEPOT,
    base: "./",
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    // Les shaders sans leurs commentaires ni leurs retraits, comme dans le build du dépôt.
    plugins: [presseWgsl(), pressePolicesRepli()],
    build: {
      write: false,
      target: "es2022",
      assetsInlineLimit: 0,
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: { [nom]: path.join(RACINE_DEPOT, entree) },
        output: { entryFileNames: "scripts/[name].js", chunkFileNames: "scripts/[name]-[hash].js", assetFileNames: "scripts/[name]-[hash][extname]" },
      },
    },
  });
  const sortie = Array.isArray(resultat) ? resultat[0]! : resultat;
  if (!("output" in sortie)) throw new Error(`Compilation de « ${entree} » interrompue.`);
  const textes: Record<string, string> = {};
  const binaires: Record<string, Uint8Array> = {};
  for (const f of sortie.output) {
    const contenu = f.type === "chunk" ? f.code : f.source;
    if (typeof contenu === "string") textes[f.fileName] = contenu;
    else binaires[f.fileName] = contenu;
  }
  return { textes, binaires };
}

let scriptCompile: Promise<NonNullable<OptionsSite["script"]>> | undefined;

/**
 * Compile le script des pages exportées (`src/vitrine/site-client.ts`) : un fichier d'entrée stable et des morceaux
 * chargés à la demande (matières, loupe). Une seule compilation par processus ; à passer à `script`.
 */
export function compilerScriptBoutique(): Promise<NonNullable<OptionsSite["script"]>> {
  scriptCompile ??= compilerEntree("src/vitrine/site-client.ts", "boutique").then(({ textes, binaires }) => {
    const intrus = Object.keys(binaires);
    if (intrus.length) throw new Error(`Le script de boutique embarque un fichier binaire : ${intrus[0]}`);
    return { entree: "scripts/boutique.js", fichiers: textes };
  });
  return scriptCompile;
}

export interface KitCreateurCompile extends KitCreateur {
  /** Les polices de la feuille, à passer à `joints` de `ecrireSiteAtomique`. */
  joints: Readonly<Record<string, Uint8Array>>;
}

let kitCompile: Promise<KitCreateurCompile> | undefined;

/**
 * Compile le kit des sites du Créateur (`src/createur/kit-site.ts`) : la feuille des sections, ses polices et le script qui
 * arme les effets. Comme pour les boutiques, les polices se limitent au latin et au latin étendu, en WOFF2.
 */
export function compilerKitCreateur(): Promise<KitCreateurCompile> {
  kitCompile ??= compilerEntree("src/createur/kit-site.ts", "site").then(({ textes, binaires }) => {
    const feuille = Object.keys(textes).find((f) => /^scripts\/site-[^/]+\.css$/.test(f));
    if (!feuille) throw new Error("La feuille des sections du Créateur est absente de la compilation.");
    const css = textes[feuille]!
      .replace(/@font-face\s*\{[^}]*\}/g, (regle) => (/-latin(?:-ext)?-|size-adjust/.test(regle) ? regle.replace(/,\s*url\([^)]*\.woff\)\s*format\([^)]*\)/g, "") : ""));
    const fichiers = { ...textes, [feuille]: css };
    // Ne reste que ce qu'un fichier du site nomme encore.
    const corpus = Object.values(fichiers).join("\n");
    const joints = Object.fromEntries(Object.entries(binaires).filter(([f]) => corpus.includes(path.basename(f))));
    return { feuille, entree: "scripts/site.js", fichiers, joints };
  });
  return kitCompile;
}

/** Rend un site du Créateur, sa feuille, ses polices et ses effets compris, puis l'écrit de manière atomique. */
export async function construireSiteCreateur(
  site: Site,
  dossierCible: string,
  options: OptionsSiteCreateur & OptionsEcritureSite & { sansScript?: boolean },
): Promise<{ site: SiteRendu; ecriture: ResultatEcritureSite }> {
  const { joints, ...complet } = await compilerKitCreateur();
  // Sans script, seule la feuille est jointe.
  const kit = options.sansScript ? { feuille: complet.feuille, fichiers: { [complet.feuille]: complet.fichiers[complet.feuille]! } } : complet;
  const polices = options.sansScript ? Object.fromEntries(Object.entries(joints).filter(([f]) => kit.fichiers[kit.feuille]!.includes(path.basename(f)))) : joints;
  // Ce que le moteur demande par son adresse : les atlas des lettres et les modèles 3D.
  const demandes = options.sansScript ? [] : [...ATLAS_LETTRES, ...modelesSite(site)];
  const complements = { ...polices, ...Object.fromEntries(demandes.map((f) => [f, path.join(RACINE_DEPOT, "public", f)])), ...options.joints };
  const { deroulerComposants } = await import("../../presse/build/plugin.ts");
  const rendu = rendreSiteCreateur(site, {
    ...options,
    kit: { ...kit, binaires: Object.keys(complements) },
    images: JSON.parse(fs.readFileSync(path.join(RACINE_DEPOT, "public/img/manifest.json"), "utf8")) as ManifesteImages,
    derouler: (html) => (/<x-[a-z]/.test(html) ? deroulerComposants(html, RACINE_DEPOT).root.toString() : html),
  });
  return { site: rendu, ecriture: ecrireSiteAtomique(rendu, dossierCible, { ...options, joints: complements }) };
}

/** Rend un `DocumentVitrine` en multipage, médias et polices compris, puis l'écrit de manière atomique sur disque. */
export function construireSiteVitrine(
  doc: DocumentVitrine,
  dossierCible: string,
  options: OptionsSite & OptionsEcritureSite,
): { site: SiteRendu; ecriture: ResultatEcritureSite } {
  const cssExtra = options.cssExtra ?? lireCssVitrineAutonome();
  const polices = policesAutonomes(doc.jetons);
  const site = rendreSite(doc, { ...options, cssExtra, feuilles: { ...polices.feuilles, ...options.feuilles } });
  const ecriture = ecrireSiteAtomique(site, dossierCible, { ...options, joints: { ...polices.joints, ...options.joints } });
  return { site, ecriture };
}

const TYPES_MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".wgsl": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

/** Extensions textuelles ou structurées qu'un hébergeur statique compresse en gzip. */
export const EXTENSIONS_COMPRESSIBLES: ReadonlySet<string> = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".json",
  ".svg",
  ".xml",
  ".txt",
  ".wgsl",
  ".wasm",
]);

/** Vrai si l'en-tête Accept-Encoding accepte gzip (sans q=0). */
export function accepteGzip(entete: string | string[] | undefined): boolean {
  const brut = Array.isArray(entete) ? entete.join(",") : (entete ?? "");
  for (const part of brut.split(",")) {
    const [codage, ...params] = part.trim().toLowerCase().split(";");
    if (codage?.trim() !== "gzip") continue;
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    return q ? Number(q.slice(2)) > 0 : true;
  }
  return false;
}

export interface CorpsHttp {
  corps: Buffer;
  entetes: Record<string, string>;
  compresse: boolean;
}

/**
 * Compresse un corps en gzip si son extension s'y prête, que le client l'accepte et que le résultat est plus petit.
 * Si un cache et une clé sont fournis, le tampon compressé est réutilisé entre les requêtes.
 */
export function preparerCorpsHttp(
  ext: string,
  brut: Buffer,
  acceptEncoding: string | string[] | undefined,
  cache?: Map<string, Buffer>,
  cle?: string,
): CorpsHttp {
  if (!EXTENSIONS_COMPRESSIBLES.has(ext.toLowerCase())) {
    return { corps: brut, entetes: {}, compresse: false };
  }
  const entetes: Record<string, string> = { Vary: "Accept-Encoding" };
  if (!accepteGzip(acceptEncoding)) {
    return { corps: brut, entetes, compresse: false };
  }
  let gz = cle ? cache?.get(cle) : undefined;
  if (!gz) {
    const cand = zlib.gzipSync(brut, { level: 6 });
    if (cand.length >= brut.length) return { corps: brut, entetes, compresse: false };
    gz = cand;
    if (cle) cache?.set(cle, gz);
  }
  return { corps: gz, entetes: { ...entetes, "Content-Encoding": "gzip" }, compresse: true };
}

/**
 * Démarre un serveur HTTP statique strict sur `127.0.0.1` (port éphémère) sans aucune redirection
 * globale vers `index.html` : chaque route inconnue renvoie HTTP 404.
 * Les types texte et structurés sont compressés en gzip quand le client l'accepte.
 */
export async function demarrerServeurStatique(
  dossier: string,
  base = "/",
): Promise<{ url: string; fermer: () => Promise<void> }> {
  const racine = path.resolve(dossier);
  const prefixe = base === "/" ? "/" : `/${base.replace(/^\/+|\/+$/g, "")}/`;
  const cacheGzip = new Map<string, Buffer>();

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
    const infos = fs.statSync(abs, { throwIfNoEntry: false });
    if (rel.startsWith("..") || path.isAbsolute(rel) || !infos?.isFile()) {
      const f404 = path.join(racine, "404.html");
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.existsSync(f404) ? fs.readFileSync(f404) : "404");
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    const type = TYPES_MIME[ext] ?? "application/octet-stream";
    const taille = infos.size;
    // Safari ne lit une vidéo que par morceaux (`Range`).
    const plage = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const debut = Number(plage?.[1] ?? 0);
    const fin = Math.min(plage?.[2] ? Number(plage[2]) : taille - 1, taille - 1);
    if (plage && debut <= fin) {
      res.writeHead(206, { "Content-Type": type, "Content-Length": fin - debut + 1, "Content-Range": `bytes ${debut}-${fin}/${taille}`, "Accept-Ranges": "bytes" });
      fs.createReadStream(abs, { start: debut, end: fin }).pipe(res);
      return;
    }
    if (EXTENSIONS_COMPRESSIBLES.has(ext)) {
      const cle = `${abs}:${infos.mtimeMs}:${taille}`;
      const veutGzip = accepteGzip(req.headers["accept-encoding"]);
      const gz = veutGzip ? cacheGzip.get(cle) : undefined;
      if (gz) {
        res.writeHead(200, { "Content-Type": type, "Content-Length": gz.length, Vary: "Accept-Encoding", "Content-Encoding": "gzip" });
        res.end(gz);
        return;
      }
      const pret = preparerCorpsHttp(ext, fs.readFileSync(abs), req.headers["accept-encoding"], cacheGzip, cle);
      res.writeHead(200, { "Content-Type": type, "Content-Length": pret.corps.length, ...pret.entetes });
      res.end(pret.corps);
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": taille, "Accept-Ranges": "bytes" });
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
