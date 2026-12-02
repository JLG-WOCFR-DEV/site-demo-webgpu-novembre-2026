/**
 * Presse — lot 10 : `presse doctor <page>`, le diagnostic d'une page.
 *
 * Deux natures de chiffres, jamais mêlées :
 *   DÉCLARATIF  lu sans navigateur : les effets du registre dont le sélecteur répond au HTML source (ce que pages-nav
 *               armera), leur coût tel que le registre le donne (GPU estimé à la main, JS de couts.json), les constats
 *               du validateur, le budget JS gzip mesuré sur le manifeste du dernier build (tools/valider/budget.ts), et
 *               les ressources que le HTML construit (et ses feuilles) référence, avec leur poids sur disque ;
 *   OBSERVÉ     relevé dans un navigateur local, seulement sur demande (`--navigateur`, tools/presse/doctor-navigateur.mjs) :
 *               les requêtes réellement faites (genre, statut, octets transférés), FCP, démarrage WebGPU (adaptateur,
 *               gl-on, première image GPU), erreurs, et une seconde visite sans WebGPU (le repli HTML).
 * Une métrique que l'environnement ne donne pas vaut `null`, avec sa raison dans `indisponibles` : rien n'est estimé à
 * sa place.
 *
 * Ce fichier est pur (lectures du dépôt seulement) : `diagnostiquerPage` fait la partie statique, `integrerObservation`
 * ajoute ce qu'un navigateur a relevé (données sérialisables : testable sans navigateur).
 *
 * Gravités : `erreur` (la page est cassée : erreur du validateur, exception, ressource manquante, repli fautif) ;
 * `alerte` (à regarder : avertissement du validateur, budget dépassé ou non mesurable, build périmé, adaptateur
 * logiciel, erreur de console, requête externe) ; `info` (constat neutre : métrique indisponible, effet armé par
 * script). Code de sortie de la CLI : 1 s'il y a une erreur, ou une alerte avec `--strict`.
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "node-html-parser";
import { EFFETS, type Manifeste } from "../../src/registre/effets.ts";
import type { Constat } from "../valider/valider.ts";
import { budgetPage, effetsDeLaPage, fermeture, koGzip, lireBudgets, lireManifesteVite, type ManifesteVite } from "../valider/budget.ts";
import { ErreurPresse, RACINE_DEPOT, lirePage, pagesDuDepot, valider } from "./coeur.ts";

export type Gravite = "erreur" | "alerte" | "info";
export type Diagnostic = { gravite: Gravite; source: "validateur" | "budget" | "build" | "registre" | "ressources" | "navigateur" | "repli"; message: string };
export type Indisponible = { mesure: string; raison: string };

export type EffetSollicite = {
  id: string;
  nom: string;
  rendu: Manifeste["rendu"];
  statut: Manifeste["statut"];
  /** Éléments du HTML source qui répondent au sélecteur. */
  elements: number;
  /** Effet `manuel` sur une page data-presse-manuel : pages-nav ne l'arme pas, la page doit l'importer. */
  armeParLaPage: boolean;
  /** Le coût selon le registre : GPU estimé à la main ; JS et différé mesurés par npm run mesurer:effets (couts.json). */
  estimation: { gpu: Manifeste["cout"]["gpu"]; jsKo: number | null; differeKo: number | null };
  repliWebGPU: string | null;
};

export type GenreRessource = "js" | "css" | "fonte" | "image" | "video" | "audio" | "document" | "donnees" | "autre";
export const GENRES: readonly GenreRessource[] = ["document", "js", "css", "fonte", "image", "video", "audio", "donnees", "autre"];

export type RessourceDeclaree = { genre: GenreRessource; url: string; origine: string; octets: number | null; externe: boolean };

export type BudgetMesure =
  | { etat: "mesure"; statiqueKo: number; differeKo: number; totalKo: number; seuilKo: number; depasse: boolean; derogation: string | null; fichiersJs: { fichier: string; koGzip: number }[]; build: string }
  | { etat: "indisponible"; raison: string };

export type RequeteObservee = { chemin: string; genre: GenreRessource; statut: number | null; octets: number | null; externe: boolean; bloquee: boolean; echec: string | null };

export type VisiteObservee = {
  nom: "gpu" | "repli";
  /** WebGPU tel que la page l'a vu : absent du navigateur, retiré (repli), adaptateur nul, ou obtenu. */
  webgpu: { etat: "absent" | "retire" | "adaptateur-nul" | "non-demande" | "obtenu"; adaptateur: { vendor: string; architecture: string; description: string; logiciel: boolean } | null };
  /** ms depuis le début de la navigation ; null : indisponible (voir `indisponibles`). */
  /** La page a un moteur de page (canvas#gl ou .presse-canvas, html.gl-on) ; sinon ses effets WebGPU sont des composants. */
  moteurDePage: boolean;
  /** imageGpu : premier rappel de rendu suivant une acquisition de texture WebGPU ; imageMoteur : celle du moteur de page, gl-on posé. */
  mesures: { html: number | null; fcp: number | null; dcl: number | null; load: number | null; adaptateur: number | null; imageGpu: number | null; glOn: number | null; imageMoteur: number | null };
  indisponibles: Indisponible[];
  requetes: RequeteObservee[];
  texteVisible: number;
  erreursPage: string[];
  erreursConsole: string[];
  erreursGpu: string[];
};

export type Observation = { navigateur: { canal: string; version: string; headless: boolean }; defilement: boolean; visites: VisiteObservee[] };

export type ResumeObserve = {
  parGenre: Record<GenreRessource, { requetes: number; octets: number }>;
  total: { requetes: number; octets: number };
  /** JS servi, recompressé gzip -9 depuis dist/ : comparable au budget (le serveur local ne compresse pas). */
  jsGzipKo: number | null;
  effetsCharges: string[];
};

export type RapportDoctor = {
  page: string;
  dansLeBuild: boolean;
  declaratif: {
    pageManuelle: boolean;
    effets: EffetSollicite[];
    validation: { erreurs: number; avertissements: number; constats: Constat[] };
    budget: BudgetMesure;
    ressources: { source: "build" | "source"; liste: RessourceDeclaree[]; parGenre: Record<GenreRessource, { n: number; octets: number }> };
  };
  observe: (Observation & { resumes: Record<string, ResumeObserve> }) | null;
  indisponibles: Indisponible[];
  diagnostics: Diagnostic[];
  bilan: { erreurs: number; alertes: number; infos: number };
};

/* ───────────────────────── Genres ───────────────────────── */

const EXT: Record<string, GenreRessource> = {
  ".js": "js", ".mjs": "js", ".css": "css", ".woff2": "fonte", ".woff": "fonte", ".ttf": "fonte", ".otf": "fonte",
  ".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".avif": "image", ".gif": "image", ".svg": "image", ".ico": "image", ".ktx2": "image",
  ".mp4": "video", ".webm": "video", ".mov": "video", ".mp3": "audio", ".ogg": "audio", ".wav": "audio", ".m4a": "audio",
  ".html": "document", ".json": "donnees", ".bin": "donnees", ".glb": "donnees", ".wasm": "donnees", ".wgsl": "donnees",
};
/** Le chemin sans requête ni fragment. */
export const sansRequete = (u: string) => u.split(/[?#]/)[0] ?? u;

const TYPES_NAV: Record<string, GenreRessource> = { script: "js", stylesheet: "css", font: "fonte", image: "image", media: "video", document: "document" };

/** Le genre d'une ressource : par son extension, sinon par le type de requête du navigateur (`script`, `font`…). */
export function genreRessource(chemin: string, typeNavigateur?: string): GenreRessource {
  const p = sansRequete(chemin).toLowerCase();
  const e = EXT[path.posix.extname(p)];
  if (e) return e;
  if (typeNavigateur && TYPES_NAV[typeNavigateur]) return TYPES_NAV[typeNavigateur];
  if (p.endsWith("/")) return "document";
  return "autre";
}

const parGenreVide = <T>(f: () => T) => Object.fromEntries(GENRES.map((g) => [g, f()])) as Record<GenreRessource, T>;

/* ───────────────────────── Déclaratif ───────────────────────── */

const externe = (u: string) => /^(https?:)?\/\//i.test(u);
const ignorable = (u: string) => !u || /^(data:|blob:|#|javascript:|mailto:|tel:)/i.test(u);

/** Les URL de ressources qu'un document HTML référence (pas les liens de navigation). */
export function ressourcesDuHtml(html: string): { genre: GenreRessource; url: string; origine: string }[] {
  const doc = parse(html);
  const out: { genre: GenreRessource; url: string; origine: string }[] = [];
  const ajouter = (url: string | undefined, origine: string, genre?: GenreRessource) => {
    const u = url?.trim();
    if (!u || ignorable(u)) return;
    out.push({ genre: genre ?? genreRessource(u), url: u, origine });
  };
  // Dans srcset, une virgule à l'intérieur de l'URL fait partie du nom (y compris dans une URL data:).
  const srcset = (valeur = "") => {
    const urls: string[] = [];
    const candidat = /[^\s,]\S*/g;
    let m: RegExpExecArray | null;
    while ((m = candidat.exec(valeur))) {
      urls.push(m[0].replace(/,+$/, ""));
      if (!m[0].endsWith(",")) {
        const fin = valeur.indexOf(",", candidat.lastIndex);
        if (fin < 0) break;
        candidat.lastIndex = fin + 1;
      }
    }
    return urls;
  };
  for (const e of doc.querySelectorAll("script[src]")) ajouter(e.getAttribute("src"), "script", "js");
  for (const e of doc.querySelectorAll("link")) {
    const rel = (e.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
    const as = (e.getAttribute("as") ?? "").toLowerCase();
    if (rel.includes("preload") && as === "image") {
      for (const u of srcset(e.getAttribute("imagesrcset"))) ajouter(u, "link imagesrcset", "image");
    }
    if (rel.includes("stylesheet")) ajouter(e.getAttribute("href"), "link stylesheet", "css");
    else if (rel.includes("modulepreload")) ajouter(e.getAttribute("href"), "link modulepreload", "js");
    else if (rel.includes("preload") || rel.includes("prefetch")) ajouter(e.getAttribute("href"), `link ${rel.includes("preload") ? "preload" : "prefetch"}${as ? ` as=${as}` : ""}`, as === "font" ? "fonte" : as === "style" ? "css" : as === "script" ? "js" : as === "image" ? "image" : undefined);
    else if (rel.includes("icon")) ajouter(e.getAttribute("href"), "link icon", "image");
  }
  for (const e of doc.querySelectorAll("img")) {
    ajouter(e.getAttribute("src"), "img", "image");
    for (const u of srcset(e.getAttribute("srcset"))) ajouter(u, "img srcset", "image");
  }
  for (const e of doc.querySelectorAll("source")) {
    const dansVideo = e.parentNode && ["video", "audio"].includes((e.parentNode as unknown as { tagName?: string }).tagName?.toLowerCase() ?? "");
    ajouter(e.getAttribute("src"), "source", dansVideo ? undefined : "image");
    for (const u of srcset(e.getAttribute("srcset"))) ajouter(u, "source srcset", "image");
  }
  for (const e of doc.querySelectorAll("video")) {
    ajouter(e.getAttribute("src"), "video", "video");
    ajouter(e.getAttribute("poster"), "video poster", "image");
  }
  for (const e of doc.querySelectorAll("audio[src]")) ajouter(e.getAttribute("src"), "audio", "audio");
  return out;
}

/** Les fontes (et images) qu'une feuille CSS référence par url(). */
export function ressourcesDuCss(css: string): string[] {
  const out = new Set<string>();
  for (const m of css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) if (m[2] && !ignorable(m[2])) out.add(m[2]);
  return [...out];
}

function resoudre(base: string, depuis: string, url: string): string | null {
  if (externe(url)) return null;
  const sans = sansRequete(url);
  const rel = sans.startsWith("/") ? sans.slice(1) : path.posix.join(path.posix.dirname(depuis), sans);
  const abs = path.resolve(base, path.posix.normalize(rel));
  if (!abs.startsWith(path.resolve(base))) return null;
  return abs;
}

const taille = (f: string | null) => (f && fs.existsSync(f) && fs.statSync(f).isFile() ? fs.statSync(f).size : null);

/** Les ressources déclarées : celles du HTML construit et de ses feuilles (build), sinon celles du HTML source. */
function ressourcesDeclarees(racine: string, page: string, html: string, construit: boolean): RessourceDeclaree[] {
  const dist = path.join(racine, "dist");
  const bases = construit ? [dist] : [racine, path.join(racine, "public")];
  const source = construit ? fs.readFileSync(path.join(dist, page), "utf8") : html;
  const chercher = (depuis: string, url: string) => {
    for (const b of bases) {
      const f = resoudre(b, depuis, url);
      if (f && taille(f) !== null) return f;
    }
    return null;
  };
  const vus = new Set<string>();
  const out: RessourceDeclaree[] = [];
  for (const r of ressourcesDuHtml(source)) {
    const f = chercher(page, r.url);
    const cle = f ?? r.url;
    if (vus.has(cle)) continue;
    vus.add(cle);
    out.push({ ...r, octets: taille(f), externe: externe(r.url) });
    // Ce que les feuilles référencent à leur tour (fontes surtout), une fois chacune.
    if (r.genre === "css" && f) {
      const relCss = path.relative(bases.find((b) => f.startsWith(path.resolve(b))) ?? racine, f).split(path.sep).join("/");
      for (const u of ressourcesDuCss(fs.readFileSync(f, "utf8"))) {
        const g = chercher(relCss, u);
        const c = g ?? u;
        if (vus.has(c)) continue;
        vus.add(c);
        out.push({ genre: genreRessource(u), url: u, origine: `url() de ${path.posix.basename(relCss)}`, octets: taille(g), externe: externe(u) });
      }
    }
  }
  return out;
}

/** Le fichier le plus récent sous `dossier` (mtime, ms), node_modules et dossiers cachés exclus. */
function plusRecent(dossier: string): number {
  let max = 0;
  if (!fs.existsSync(dossier)) return max;
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules") continue;
    const p = path.join(dossier, e.name);
    max = Math.max(max, e.isDirectory() ? plusRecent(p) : fs.statSync(p).mtimeMs);
  }
  return max;
}

const arrondi = (x: number) => Math.round(x * 10) / 10;

/** La partie statique du diagnostic (aucun navigateur). */
export function diagnostiquerPage(racine: string, chemin: string): RapportDoctor {
  const { rel: page, html } = lirePage(racine, chemin);
  const diagnostics: Diagnostic[] = [];
  const indisponibles: Indisponible[] = [];
  let dansLeBuild = false;
  try {
    dansLeBuild = pagesDuDepot(racine).includes(page);
  } catch {
    /* vite.config.ts absent : la page n'est pas une entrée du build */
  }
  if (!dansLeBuild) diagnostics.push({ gravite: "alerte", source: "build", message: `${page} n'est pas une entrée de vite.config.ts (build.rollupOptions.input) : elle ne sera pas construite` });

  // Effets sollicités : le sélecteur du registre sur le HTML source.
  const doc = parse(html);
  const pageManuelle = doc.querySelector("html")?.hasAttribute("data-presse-manuel") ?? false;
  const effets: EffetSollicite[] = effetsDeLaPage(html).map((id) => {
    const m = EFFETS.find((e) => e.id === id)!;
    const elements = new Set(m.selecteur.split(",").flatMap((s) => doc.querySelectorAll(s.trim()))).size;
    return { id, nom: m.nom, rendu: m.rendu, statut: m.statut, elements, armeParLaPage: !!m.manuel && pageManuelle, estimation: { gpu: m.cout.gpu, jsKo: m.cout.js, differeKo: m.cout.differe ?? null }, repliWebGPU: m.repliWebGPU ?? null };
  });
  for (const e of effets) if (e.statut === "essai") diagnostics.push({ gravite: "info", source: "registre", message: `effet « ${e.id} » au statut essai` });
  if (effets.some((e) => e.estimation.jsKo === null)) indisponibles.push({ mesure: "coût JS d'effet (registre)", raison: "couts.json n'a pas de mesure pour un effet : npm run mesurer:effets" });

  // Le validateur, sans son budget (le budget a sa propre rubrique).
  const v = valider(racine, page, { budget: false }).pages[0]!;
  for (const c of v.constats) diagnostics.push({ gravite: c.gravite === "erreur" ? "erreur" : "alerte", source: "validateur", message: `${c.regle} l.${c.ligne}${c.element ? ` ${c.element}` : ""} — ${c.message}` });

  // Le budget, mesuré sur le manifeste du dernier build.
  let budget: BudgetMesure;
  const m = lireManifesteVite(racine);
  const dist = path.join(racine, "dist");
  const construit = !!m && fs.existsSync(path.join(dist, page));
  if (!m) {
    budget = { etat: "indisponible", raison: "pas de build (dist/.vite/manifest.json absent) : npm run build" };
  } else {
    const b = budgetPage(m, dist, racine, page, lireBudgets(racine));
    if (!b) budget = { etat: "indisponible", raison: `${page} absente de dist/ : la page n'est pas dans le dernier build` };
    else {
      const fichiersJs = jsDeLaPage(m, dist, page, b.effets);
      const t = fs.statSync(path.join(dist, ".vite/manifest.json")).mtimeMs;
      budget = { etat: "mesure", statiqueKo: b.statique, differeKo: b.differe, totalKo: b.total, seuilKo: b.seuil, depasse: b.depasse, derogation: b.raison ?? null, fichiersJs, build: new Date(t).toISOString() };
      if (b.depasse) diagnostics.push({ gravite: "alerte", source: "budget", message: `JavaScript ${b.total} ko gzip (statique ${b.statique} + différé ${b.differe}) pour un budget de ${b.seuil} ko` });
      const source = Math.max(fs.statSync(path.join(racine, page)).mtimeMs, plusRecent(path.join(racine, "src")));
      if (source > t) diagnostics.push({ gravite: "alerte", source: "build", message: `build antérieur aux sources (${new Date(t).toISOString()}) : le budget et les ressources peuvent être faux — npm run build` });
    }
  }
  if (budget.etat === "indisponible") {
    diagnostics.push({ gravite: "alerte", source: "budget", message: `budget JS non mesuré : ${budget.raison}` });
    indisponibles.push({ mesure: "budget JS gzip", raison: budget.raison });
  }

  const liste = ressourcesDeclarees(racine, page, html, construit);
  const parGenre = parGenreVide(() => ({ n: 0, octets: 0 }));
  for (const r of liste) {
    parGenre[r.genre].n++;
    parGenre[r.genre].octets += r.octets ?? 0;
  }
  for (const r of liste) if (!r.externe && r.octets === null) diagnostics.push({ gravite: construit ? "erreur" : "info", source: "ressources", message: `ressource déclarée introuvable${construit ? " dans dist/" : " (source)"} : ${r.url} (${r.origine})` });
  for (const r of liste) if (r.externe) diagnostics.push({ gravite: "alerte", source: "ressources", message: `ressource externe : ${r.url} (${r.origine}) — la page dépend du réseau` });
  if (!construit) indisponibles.push({ mesure: "ressources du HTML construit", raison: "pas de build de la page : ressources lues sur le HTML source (noms non hachés, CSS et modules non résolus)" });
  indisponibles.push({ mesure: "requêtes, octets transférés, FCP, démarrage WebGPU, repli", raison: "observés seulement dans un navigateur : presse doctor <page> --navigateur" });

  const r: RapportDoctor = {
    page,
    dansLeBuild,
    declaratif: { pageManuelle, effets, validation: { erreurs: v.erreurs, avertissements: v.avertissements, constats: v.constats }, budget, ressources: { source: construit ? "build" : "source", liste, parGenre } },
    observe: null,
    indisponibles,
    diagnostics,
    bilan: { erreurs: 0, alertes: 0, infos: 0 },
  };
  return compter(r);
}

/** Les fichiers JS du budget de la page (fermeture statique + effets et leurs différés), avec leur poids gzip. */
function jsDeLaPage(m: ManifesteVite, dist: string, page: string, effets: readonly string[]): { fichier: string; koGzip: number }[] {
  const cles = new Set<string>();
  const html = fs.readFileSync(path.join(dist, page), "utf8");
  for (const r of ressourcesDuHtml(html)) if (r.genre === "js" && !externe(r.url)) {
    const f = path.posix.normalize(path.posix.join(path.posix.dirname(page), r.url.replace(/^\.\//, ""))).replace(/^\//, "");
    const k = Object.keys(m).find((c) => m[c]?.file === f);
    if (k) cles.add(k);
  }
  if (m[page]) cles.add(page);
  for (const id of effets) {
    const e = EFFETS.find((x) => x.id === id);
    if (e) cles.add(e.module);
  }
  const fichiers = new Set([...fermeture(m, cles)].map((k) => m[k]?.file).filter((f): f is string => !!f && f.endsWith(".js")));
  return [...fichiers].sort().map((fichier) => ({ fichier, koGzip: arrondi(koGzip(dist, fichier)) }));
}

/* ───────────────────────── Observé ───────────────────────── */

/** Les fichiers construits des modules d'effet (manifeste), pour reconnaître un effet chargé à ses requêtes. */
export function fichiersDesEffets(m: ManifesteVite | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!m) return out;
  for (const e of EFFETS) {
    const f = m[e.module]?.file;
    if (f) out.set(f, e.id);
  }
  return out;
}

export function resumerVisite(v: VisiteObservee, racine: string, effetsParFichier: Map<string, string>): ResumeObserve {
  const parGenre = parGenreVide(() => ({ requetes: 0, octets: 0 }));
  let n = 0;
  let o = 0;
  for (const r of v.requetes) {
    if (r.bloquee) continue;
    parGenre[r.genre].requetes++;
    parGenre[r.genre].octets += r.octets ?? 0;
    n++;
    o += r.octets ?? 0;
  }
  const dist = path.join(racine, "dist");
  const js = v.requetes.filter((r) => r.genre === "js" && !r.externe && r.statut === 200).map((r) => sansRequete(r.chemin.replace(/^\//, "")));
  const presents = js.filter((f) => fs.existsSync(path.join(dist, f)));
  const jsGzipKo = presents.length ? arrondi(presents.reduce((s, f) => s + koGzip(dist, f), 0)) : js.length ? null : 0;
  const effetsCharges = [...new Set(js.map((f) => effetsParFichier.get(f)).filter((x): x is string => !!x))].sort();
  return { parGenre, total: { requetes: n, octets: o }, jsGzipKo, effetsCharges };
}

/** Ajoute au rapport statique ce qu'un navigateur a relevé, et les diagnostics qui en découlent. */
export function integrerObservation(r: RapportDoctor, obs: Observation, racine: string = RACINE_DEPOT): RapportDoctor {
  const effetsParFichier = fichiersDesEffets(lireManifesteVite(racine));
  const resumes: Record<string, ResumeObserve> = {};
  const d = r.diagnostics.filter((x) => !(x.source === "navigateur" || x.source === "repli"));
  const indisponibles = r.indisponibles.filter((x) => !x.mesure.startsWith("requêtes, octets"));
  const declares = r.declaratif.effets.map((e) => e.id);
  for (const v of obs.visites) {
    const src = v.nom === "repli" ? "repli" : "navigateur";
    const nomV = v.nom === "repli" ? "sans WebGPU" : "avec WebGPU";
    const s = resumerVisite(v, racine, effetsParFichier);
    resumes[v.nom] = s;
    for (const i of v.indisponibles) indisponibles.push({ mesure: `${i.mesure} (visite ${nomV})`, raison: i.raison });
    for (const e of v.erreursPage) d.push({ gravite: "erreur", source: src, message: `exception (visite ${nomV}) : ${e}` });
    for (const e of v.erreursGpu) d.push({ gravite: "erreur", source: src, message: `erreur WebGPU non capturée : ${e}` });
    for (const e of v.erreursConsole) d.push({ gravite: "alerte", source: src, message: `console (visite ${nomV}) : ${e}` });
    for (const q of v.requetes) {
      if (q.bloquee) d.push({ gravite: "alerte", source: src, message: `requête externe bloquée (visite ${nomV}) : ${q.chemin} — le diagnostic reste local` });
      else if (q.echec) d.push({ gravite: "erreur", source: src, message: `requête échouée (visite ${nomV}) : ${q.chemin} — ${q.echec}` });
      else if (q.statut !== null && q.statut >= 400) d.push({ gravite: "erreur", source: src, message: `ressource manquante (visite ${nomV}) : ${q.statut} ${q.chemin}` });
    }
    if (v.nom === "gpu") {
      const w = v.webgpu;
      if (w.adaptateur?.logiciel) d.push({ gravite: "alerte", source: src, message: `adaptateur logiciel (${w.adaptateur.description || w.adaptateur.vendor || "fallback"}) : les temps GPU ne disent rien du matériel` });
      if (w.etat === "obtenu" && v.mesures.imageGpu === null) d.push({ gravite: "alerte", source: src, message: "adaptateur obtenu, mais aucune image WebGPU présentée dans le délai" });
      if (w.etat === "obtenu" && v.moteurDePage && v.mesures.imageMoteur === null) d.push({ gravite: "alerte", source: src, message: v.mesures.glOn === null ? "moteur de page présent, gl-on jamais posé dans le délai : la page reste à son HTML" : "gl-on posé, mais pas d'image du moteur dans le délai" });
      if (w.etat === "absent" || w.etat === "adaptateur-nul") d.push({ gravite: "info", source: src, message: w.etat === "absent" ? "WebGPU absent de ce navigateur : la visite « avec WebGPU » est en fait un repli (démarrage GPU non mesuré)" : "aucun adaptateur WebGPU (pas de GPU utilisable) : démarrage GPU non mesuré" });
      const budget = r.declaratif.budget;
      if (budget.etat === "mesure" && s.jsGzipKo !== null && s.jsGzipKo > budget.seuilKo) d.push({ gravite: "alerte", source: src, message: `JS réellement chargé : ${s.jsGzipKo} ko gzip pour un budget de ${budget.seuilKo} ko` });
      for (const id of declares) if (effetsParFichier.size && !s.effetsCharges.includes(id)) d.push({ gravite: "info", source: src, message: `effet « ${id} » sollicité par le HTML mais pas chargé pendant la visite (armé plus tard, au défilement ou à l'interaction ?${obs.defilement ? "" : " --defiler"})` });
      for (const id of s.effetsCharges) if (!declares.includes(id)) d.push({ gravite: "info", source: src, message: `effet « ${id} » chargé sans être sollicité par le HTML source (posé par script, ou import de la page)` });
    } else {
      if (v.mesures.glOn !== null) d.push({ gravite: "erreur", source: src, message: "html.gl-on posé alors que WebGPU est retiré : le HTML est masqué sans GPU pour le remplacer" });
      if (v.texteVisible === 0) d.push({ gravite: "erreur", source: src, message: "aucun texte visible sans WebGPU : le repli HTML est vide" });
      if (v.mesures.fcp === null && v.texteVisible > 0) d.push({ gravite: "info", source: src, message: "pas de FCP relevé sans WebGPU (entrée first-contentful-paint absente)" });
    }
  }
  return compter({ ...r, observe: { ...obs, resumes }, indisponibles, diagnostics: d });
}

function compter(r: RapportDoctor): RapportDoctor {
  const n = (g: Gravite) => r.diagnostics.filter((x) => x.gravite === g).length;
  r.diagnostics.sort((a, b) => ["erreur", "alerte", "info"].indexOf(a.gravite) - ["erreur", "alerte", "info"].indexOf(b.gravite));
  r.bilan = { erreurs: n("erreur"), alertes: n("alerte"), infos: n("info") };
  return r;
}

/** Le code de sortie : 1 s'il y a une erreur, ou une alerte en mode strict. */
export const codeDoctor = (r: RapportDoctor, strict: boolean) => (r.bilan.erreurs || (strict && r.bilan.alertes) ? 1 : 0);

/* ───────────────────────── Texte ───────────────────────── */

const ko = (o: number | null) => (o === null ? "—" : o < 1024 ? `${o} o` : `${String(arrondi(o / 1024)).replace(".", ",")} ko`);
const ms = (x: number | null) => (x === null ? "non mesuré" : `${Math.round(x)} ms`);
const virg = (x: number | null) => (x === null ? "—" : String(x).replace(".", ","));
const colonnes = (lignes: string[][]) => {
  const w = lignes[0]!.map((_, i) => Math.max(...lignes.map((r) => r[i]!.length)));
  return lignes.map((r) => "  " + r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]!))).join("  ")).join("\n");
};

export function texteDoctor(r: RapportDoctor): string {
  const L: string[] = [`presse doctor — ${r.page}${r.dansLeBuild ? "" : " (hors build)"}`, ""];
  const dcl = r.declaratif;
  L.push("DÉCLARATIF (sans navigateur)", "");
  L.push(`Effets sollicités — sélecteurs du registre sur le HTML source${dcl.pageManuelle ? " ; page data-presse-manuel" : ""} :`);
  if (dcl.effets.length) L.push(colonnes([["effet", "rendu", "statut", "éléments", "GPU (estimé)", "JS (couts.json)", "différé"], ...dcl.effets.map((e) => [e.id + (e.armeParLaPage ? " (armé par la page)" : ""), e.rendu, e.statut, String(e.elements), e.estimation.gpu, e.estimation.jsKo === null ? "—" : `${virg(e.estimation.jsKo)} ko`, e.estimation.differeKo ? `${virg(e.estimation.differeKo)} ko` : "—"])]));
  else L.push("  aucun");
  L.push("", `Validateur : ${dcl.validation.erreurs} erreur(s), ${dcl.validation.avertissements} avertissement(s).`);
  const b = dcl.budget;
  L.push("", b.etat === "mesure" ? `Budget JS (manifeste du build du ${b.build.slice(0, 16).replace("T", " ")}, gzip -9) : statique ${virg(b.statiqueKo)} + différé ${virg(b.differeKo)} = ${virg(b.totalKo)} ko pour ${b.seuilKo} ko — ${b.depasse ? "DÉPASSÉ" : "ok"}${b.derogation ? ` (dérogation : ${b.derogation})` : ""} ; ${b.fichiersJs.length} fichier(s) JS` : `Budget JS : non mesuré — ${b.raison}`);
  const rs = dcl.ressources;
  L.push("", `Ressources ${rs.source === "build" ? "du HTML construit et de ses feuilles (octets sur disque, non compressés)" : "du HTML source (pas de build)"} :`);
  const lignes = GENRES.filter((g) => rs.parGenre[g].n).map((g) => [g, String(rs.parGenre[g].n), ko(rs.parGenre[g].octets)]);
  L.push(lignes.length ? colonnes([["genre", "nombre", "octets"], ...lignes]) : "  aucune");
  L.push("");
  if (!r.observe) L.push("OBSERVÉ : navigateur non lancé (presse doctor <page> --navigateur).");
  else {
    const o = r.observe;
    L.push(`OBSERVÉ (${o.navigateur.canal} ${o.navigateur.version}${o.navigateur.headless ? ", sans fenêtre" : ""} ; dist/ servi en local, sans compression ni cache ; requêtes externes bloquées${o.defilement ? " ; page défilée jusqu'en bas" : ""})`);
    for (const v of o.visites) {
      const s = o.resumes[v.nom]!;
      const w = v.webgpu;
      const etat = { absent: "WebGPU absent du navigateur", retire: "WebGPU retiré (repli)", "adaptateur-nul": "aucun adaptateur", "non-demande": "aucun adaptateur demandé par la page", obtenu: `adaptateur ${w.adaptateur?.vendor || "?"}${w.adaptateur?.architecture ? ` ${w.adaptateur.architecture}` : ""}${w.adaptateur?.logiciel ? " (LOGICIEL)" : ""}` }[w.etat];
      L.push("", `Visite ${v.nom === "gpu" ? "avec WebGPU" : "sans WebGPU (repli HTML)"} — ${etat}`);
      L.push(`  HTML reçu ${ms(v.mesures.html)} · FCP ${ms(v.mesures.fcp)} · DOMContentLoaded ${ms(v.mesures.dcl)} · load ${ms(v.mesures.load)}`);
      if (v.nom === "gpu") L.push(`  adaptateur demandé ${ms(v.mesures.adaptateur)} · premier rendu GPU estimé ${ms(v.mesures.imageGpu)} · ${v.moteurDePage ? `gl-on ${ms(v.mesures.glOn)} · image du moteur ${ms(v.mesures.imageMoteur)}` : "pas de moteur de page (effets en composants)"}`);
      else L.push(`  gl-on ${v.mesures.glOn === null ? "jamais posé (attendu)" : `posé à ${ms(v.mesures.glOn)}`} · texte visible ${v.texteVisible} caractère(s)`);
      const lg = GENRES.filter((g) => s.parGenre[g].requetes).map((g) => [g, String(s.parGenre[g].requetes), ko(s.parGenre[g].octets)]);
      L.push(colonnes([["genre", "requêtes", "octets transférés"], ...lg, ["total", String(s.total.requetes), ko(s.total.octets)]]));
      L.push(`  JS chargé : ${s.jsGzipKo === null ? "—" : `${virg(s.jsGzipKo)} ko`} gzip -9 (recompressé depuis dist/) · effets chargés : ${s.effetsCharges.join(", ") || "aucun"}`);
    }
  }
  if (r.indisponibles.length) L.push("", "Non mesuré :", ...r.indisponibles.map((i) => `  · ${i.mesure} — ${i.raison}`));
  L.push("", `Diagnostic : ${r.bilan.erreurs} erreur(s), ${r.bilan.alertes} alerte(s), ${r.bilan.infos} info(s).`);
  const signe = { erreur: "✗", alerte: "!", info: "·" };
  // Les constats du validateur en dernier, et au plus 10 en texte (tous en --json, ou presse valider <page>).
  const val = r.diagnostics.filter((x) => x.source === "validateur" && x.gravite !== "erreur");
  for (const x of [...r.diagnostics.filter((x) => !val.includes(x)), ...val.slice(0, 10)]) L.push(`  ${signe[x.gravite]} [${x.source}] ${x.message}`);
  if (val.length > 10) L.push(`  … ${val.length - 10} constat(s) du validateur de plus : --json, ou presse valider ${r.page}`);
  return L.join("\n");
}

export { ErreurPresse };
