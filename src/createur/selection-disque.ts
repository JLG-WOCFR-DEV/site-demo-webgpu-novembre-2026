/**
 * Créateur — écrit la sélection publique sur disque : un dossier autonome par site, `index.html` et `selection.json`
 * (le rapport). Chaque site passe les contrôles de son export (médias présents et lisibles, `presse-cli` s'il est
 * compilé) ; les fichiers sont comptés après écriture. Le dossier ne remplace l'ancien qu'une fois tout réussi.
 *
 * Le rapport ne dit que ce qui a été fait ici : la mise en ligne et l'accès public se constatent ailleurs.
 */
import fs from "node:fs";
import path from "node:path";
import { fixtureMaison, normaliserBase, normaliserOrigine, type SiteRendu } from "../vitrine/site.ts";
import { compilerScriptBoutique, construireSiteCreateur, construireSiteVitrine, type OptionsEcritureSite, type ResultatEcritureSite } from "../vitrine/site-disque.ts";
import { choisirSites, genererSommaireSelection, ORDRE_SIX_SITES, PLAFOND_FICHIERS_DEFAUT, type ExclusionSelection, type IdSiteSelection, type SiteMesure } from "./selection-publique.ts";
import { siteReferenceParId } from "./sites-reference.ts";

export interface OptionsSelectionPublique {
  origine: string;
  base?: string;
  plafondFichiers?: number;
  /** Extensions que la cible n'accepte pas (`.glb`, `.woff2`…) : un site qui en a besoin est exclu. */
  formatsRefuses?: readonly string[];
  sites?: readonly IdSiteSelection[];
  verifierRust?: OptionsEcritureSite["verifierRust"];
}

export interface RapportSelection {
  readonly version: 1;
  readonly origine: string;
  readonly base: string;
  readonly plafondFichiers: number;
  readonly fichiers: number;
  readonly octets: number;
  readonly sites: readonly { id: string; pages: readonly string[]; fichiers: number; octets: number; verificationRust: ResultatEcritureSite["verificationRust"] }[];
  readonly exclusions: readonly ExclusionSelection[];
}

const lister = (dossier: string) =>
  fs.readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dossier, path.join(f.parentPath, f.name)).split(path.sep).join("/"));

/** Seul un dossier absent, vide, ou une sélection précédente intacte se remplace. */
function verifierDestination(cible: string): void {
  if (!fs.existsSync(cible)) return;
  if (!fs.statSync(cible).isDirectory()) throw new Error(`La sortie « ${cible} » est un fichier, pas un dossier.`);
  const presents = lister(cible);
  if (!presents.length) return;
  let connus: Set<string>;
  try {
    const rapport = JSON.parse(fs.readFileSync(path.join(cible, "selection.json"), "utf8")) as RapportSelection & { liste: string[] };
    connus = new Set([...rapport.liste, "selection.json"]);
  } catch {
    throw new Error(`La sortie « ${cible} » contient déjà des fichiers et n'est pas une sélection de Presse : choisir un dossier vide ou nouveau.`);
  }
  const etrangers = presents.filter((f) => !connus.has(f));
  if (etrangers.length) throw new Error(`La sortie « ${cible} » contient ${etrangers.length} fichier(s) étranger(s) à la sélection, qui seraient effacés : ${etrangers.slice(0, 5).join(", ")}${etrangers.length > 5 ? "…" : ""}.`);
}

function mesurer(id: string, nom: string, dossier: string, site: SiteRendu): SiteMesure {
  const fichiers = lister(dossier);
  const pages = site.manifeste.pages;
  return {
    id,
    nom,
    description: pages[0]!.description,
    pages: pages.map((p) => ({ chemin: p.chemin, titre: p.titre.split(/ [—·|] /)[0]! })),
    vignette: pages[0]!.ressources.find((r) => /\.(?:jpe?g|webp|avif|png)$/i.test(r) && !/^(?:sdf|msdf)\//.test(r)),
    fichiers,
    octets: fichiers.reduce((s, f) => s + fs.statSync(path.join(dossier, f)).size, 0),
  };
}

export async function ecrireSelectionPublique(dossierCible: string, options: OptionsSelectionPublique): Promise<RapportSelection & { dossier: string }> {
  const origine = normaliserOrigine(options.origine);
  const base = normaliserBase(options.base ?? "/");
  const plafondFichiers = options.plafondFichiers ?? PLAFOND_FICHIERS_DEFAUT;
  const cible = path.resolve(dossierCible);
  verifierDestination(cible);
  fs.mkdirSync(path.dirname(cible), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(path.dirname(cible), ".presse-selection-"));
  try {
    const rust = new Map<string, ResultatEcritureSite["verificationRust"]>();
    const mesures: SiteMesure[] = [];
    for (const id of options.sites ?? ORDRE_SIX_SITES) {
      const dossier = path.join(tmp, id);
      const commun = { origine, base: `${base}${id}/`, verifierRust: options.verifierRust };
      let nom = "Maison Brume";
      let ecrit: { site: SiteRendu; ecriture: ResultatEcritureSite };
      if (id === "maison") {
        const { document: doc, collections } = fixtureMaison();
        ecrit = construireSiteVitrine(doc, dossier, { ...commun, collections, script: await compilerScriptBoutique() });
      } else {
        const ref = siteReferenceParId(id);
        if (!ref) throw new Error(`Site inconnu : ${id}`);
        nom = ref.nom;
        ecrit = await construireSiteCreateur(ref.construire(), dossier, commun);
      }
      rust.set(id, ecrit.ecriture.verificationRust);
      mesures.push(mesurer(id, nom, dossier, ecrit.site));
    }
    const choix = choisirSites(mesures, { plafondFichiers, formatsRefuses: options.formatsRefuses });
    if (!choix.inclus.length) throw new Error(`Aucun site ne tient dans la sélection :\n  ${choix.exclusions.map((x) => `${x.site} : ${x.raison}`).join("\n  ")}`);
    for (const x of choix.exclusions) fs.rmSync(path.join(tmp, x.site), { recursive: true, force: true });
    fs.writeFileSync(path.join(tmp, "index.html"), genererSommaireSelection(choix.inclus, { origine, base }));
    const rapport: RapportSelection = {
      version: 1,
      origine,
      base,
      plafondFichiers,
      fichiers: choix.fichiers,
      octets: choix.octets,
      sites: choix.inclus.map((s) => ({ id: s.id, pages: s.pages.map((p) => p.chemin), fichiers: s.fichiers.length, octets: s.octets, verificationRust: rust.get(s.id)! })),
      exclusions: choix.exclusions,
    };
    fs.writeFileSync(path.join(tmp, "selection.json"), `${JSON.stringify({ ...rapport, liste: lister(tmp).sort() }, null, 2)}\n`);

    const ancien = `${tmp}-ancien`;
    const existait = fs.existsSync(cible);
    if (existait) fs.renameSync(cible, ancien);
    try {
      fs.renameSync(tmp, cible);
    } catch (e) {
      if (existait) fs.renameSync(ancien, cible);
      throw e;
    }
    if (existait) fs.rmSync(ancien, { recursive: true, force: true });
    return { ...rapport, dossier: cible };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
