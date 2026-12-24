/**
 * Créateur — génération multipage conforme au manifeste de publication v1 (Lot 21).
 *
 * Pur et sans DOM : produit depuis un `Site` du Créateur les pages HTML complètes
 * (accueil + pages projets/articles), `manifeste.json`, `sitemap.xml` et `404.html`,
 * validables directement par `presse-cli verifier-site` et servables sous n'importe
 * quelle `base` (`/`, `/folio/`, etc.).
 */
import {
  docTitle,
  esc,
  fileOf,
  htmlAttrs,
  renderBlock,
  rootCss,
  splitLandmarks,
  type Site,
  type SitePage,
} from "./model.ts";
import {
  normaliserBase,
  normaliserOrigine,
  type ManifestePublication,
  type PagePubliee,
  type SiteRendu,
} from "../vitrine/site.ts";
import { allegerImages, type ManifesteImages } from "./images-site.ts";
import { inscrireRessources } from "../vitrine/ressources.ts";

/** La feuille et le script des sections, compilés (`compilerKitCreateur`, src/vitrine/site-disque.ts). */
export interface KitCreateur {
  /** La feuille de style, polices comprises : chemin dans le site. */
  feuille: string;
  /** Le script qui arme les effets ; absent, les pages restent en HTML et CSS. */
  entree?: string;
  fichiers: Readonly<Record<string, string>>;
  /** Ses fichiers binaires (polices, atlas, modèles 3D), joints à part : les pages les déclarent. */
  binaires?: readonly string[];
}

export interface OptionsSiteCreateur {
  /** Origine publique sans chemin, ex. `"https://folio.exemple.test"`. */
  origine: string;
  /** Préfixe de déploiement, ex. `"/"` ou `"/folio/"`. */
  base?: string;
  langue?: string;
  /** Sans lui, les pages n'ont que leur HTML : ni mise en page, ni effets. */
  kit?: KitCreateur;
  /** Remplace les balises `<x-…>` des blocs par leur HTML. Sans lui, elles restent telles quelles, inertes. */
  derouler?: (html: string) => string;
  /** Les variantes préparées des photos (`public/img/manifest.json`) ; sans elles, les pages demandent les originaux. */
  images?: ManifesteImages;
}

function cheminUrlDe(doc: SitePage): string {
  const f = fileOf(doc);
  return f === "index.html" ? "" : f;
}

function htmlPageCreateur(
  site: Site,
  doc: SitePage,
  page: PagePubliee,
  manifeste: ManifestePublication,
  kit?: KitCreateur,
): string {
  const attrs = Object.entries(htmlAttrs(site.page))
    .map(([k, v]) => (v === "" ? ` ${k}` : ` ${k}="${esc(v)}"`))
    .join("");
  const parts = splitLandmarks(doc.blocks);
  const bloc = (bs: SitePage["blocks"]) => bs.map((b) => renderBlock(b, site, doc)).join("\n");
  const headHtml = parts.head.length ? `${bloc(parts.head)}\n` : "";
  const mainHtml = bloc(parts.main);
  const footHtml = parts.foot.length ? `\n${bloc(parts.foot)}` : "";
  const css = rootCss(site.page, doc.blocks);

  return `<!doctype html>
<html lang="${esc(manifeste.langue)}"${attrs}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(page.titre)}</title>
<meta name="description" content="${esc(page.description)}">
<link rel="canonical" href="${esc(page.canonique)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(page.titre)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${esc(page.canonique)}">
${kit ? `<link rel="stylesheet" href="./${esc(kit.feuille)}">\n` : ""}<link rel="icon" href="data:,">
<style>${css}</style>
${kit?.entree ? `<script type="module" src="./${esc(kit.entree)}"></script>\n` : ""}</head>
<body class="ps">
${headHtml}<main id="contenu">
${mainHtml}
</main>${footHtml}
</body>
</html>
`;
}

function rendreSitemap(manifeste: ManifestePublication): string {
  const urls = manifeste.pages.map((p) => `  <url><loc>${esc(p.canonique)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function rendre404(site: Site, manifeste: ManifestePublication, kit?: KitCreateur): string {
  return `<!doctype html>
<html lang="${esc(manifeste.langue)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Page introuvable · ${esc(site.name)}</title>
<meta name="robots" content="noindex">
${kit ? `<link rel="stylesheet" href="${esc(manifeste.base + kit.feuille)}">\n` : ""}<style>${rootCss(site.page)}</style>
</head>
<body class="ps">
<main id="contenu" style="padding: 12vh var(--ps-gutter, 24px)">
<h1>Page introuvable</h1>
<p>Cette adresse ne correspond à aucune page de ${esc(site.name)}.</p>
<p><a href="${esc(manifeste.base)}">Retour à l'accueil</a></p>
</main>
</body>
</html>
`;
}

/**
 * Rend un site Créateur multipage conforme au manifeste de publication v1 (TS + Rust).
 * Déterministe, sans DOM, vérifiable directement par `presse-cli verifier-site`.
 */
export function rendreSiteCreateur(site: Site, options: OptionsSiteCreateur): SiteRendu {
  const origine = normaliserOrigine(options.origine);
  const base = normaliserBase(options.base ?? "/");
  const langue = options.langue ?? "fr";

  const pages: PagePubliee[] = site.pages.map((doc, i) => {
    const fichier = fileOf(doc);
    const chemin = cheminUrlDe(doc);
    return {
      type: i === 0 || fichier === "index.html" ? "accueil" : "collection",
      id: doc.id,
      chemin,
      fichier,
      titre: docTitle(site, doc),
      description: site.page.description || site.name,
      canonique: `${origine}${base}${chemin}`,
      ressources: [],
    };
  });

  const manifeste: ManifestePublication = {
    version: 1,
    origine,
    base,
    langue,
    pages,
    redirections: [],
  };

  const fichiers: Record<string, string> = {};
  site.pages.forEach((doc, i) => {
    const page = pages[i]!;
    fichiers[page.fichier] = htmlPageCreateur(site, doc, page, manifeste, options.kit);
    if (options.derouler) fichiers[page.fichier] = options.derouler(fichiers[page.fichier]!);
    if (options.images) fichiers[page.fichier] = allegerImages(fichiers[page.fichier]!, options.images);
  });
  Object.assign(fichiers, options.kit?.fichiers);
  inscrireRessources(manifeste, fichiers);
  // Ce que le script charge à la demande ne se lit pas dans le HTML : chaque page peut en avoir besoin.
  const kit = [...Object.keys(options.kit?.fichiers ?? {}), ...(options.kit?.binaires ?? [])];
  for (const p of pages) p.ressources = [...new Set([...p.ressources, ...kit])];
  fichiers["manifeste.json"] = `${JSON.stringify(manifeste, null, 2)}\n`;
  fichiers["sitemap.xml"] = rendreSitemap(manifeste);
  fichiers["404.html"] = rendre404(site, manifeste, options.kit);

  return { manifeste, fichiers };
}
