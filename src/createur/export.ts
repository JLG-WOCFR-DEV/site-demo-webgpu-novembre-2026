/**
 * Créateur — le site autonome : une archive zip qu'on dépose telle quelle chez n'importe quel hébergeur statique.
 *
 * La page vient du gabarit construit (createur-site.html : le kit, le moteur, les styles des composants, les scripts en
 * ligne du passage et du rideau) ; on y pose les réglages de la page et le contenu, composants déroulés ici même
 * (src/presse/render.ts). Les fichiers viennent de dist/createur-export.json (presse/build/export.ts), plus ce que la
 * page charge par son adresse : atlas des lettres, photos, modèles 3D.
 */
import { COMPONENTS } from "../presse/render.ts";
import { adressesHtml } from "../vitrine/ressources.ts";
import { affichesDuSite, nomAffiche, siteAvecAffiches } from "./affiches-site.ts";
import { allegerImages, type ManifesteImages } from "./images-site.ts";
import { ATLAS_LETTRES, modelesSite } from "./fichiers-site.ts";
import { docTitle, esc, fileOf, htmlAttrs, renderBlock, rootCss, splitLandmarks, type Site, type SitePage } from "./model.ts";
import { zip } from "./zip.ts";


/** Les balises <x-…> déroulées dans le navigateur, comme le fait la construction. */
export function expandHtml(html: string) {
  const t = document.createElement("template");
  t.innerHTML = html;
  for (let pass = 0; pass < 6; pass++) {
    const tags = [...t.content.querySelectorAll("*")].filter((n) => n.tagName.startsWith("X-"));
    if (!tags.length) break;
    for (const el of tags) {
      const render = COMPONENTS[el.tagName.slice(2).toLowerCase()];
      if (!render) throw new Error(`Composant inconnu : ${el.tagName.toLowerCase()}`);
      const out = document.createElement("template");
      out.innerHTML = render(Object.fromEntries([...el.attributes].map((a) => [a.name, a.value])), [...el.children], {});
      el.replaceWith(out.content);
    }
  }
  const box = document.createElement("div");
  box.append(t.content);
  return box.innerHTML;
}

/** Ce que la page charge par son adresse : photos (relatives), modèles 3D employés. */
export function siteFiles(site: Site) {
  const out = new Set<string>(modelesSite(site));
  const local = (v: unknown) => {
    const s = String(v ?? "");
    if (/^\.\/[\w./-]+\.(?:jpe?g|png|webp|avif|gif|svg|glb)$/i.test(s)) out.add(s.slice(2));
  };
  for (const b of site.pages.flatMap((p) => p.blocks)) {
    if (b.hidden) continue;
    for (const v of Object.values(b.props)) local(v);
    for (const it of b.items ?? []) for (const v of Object.values(it)) local(v);
  }
  return [...out];
}

/** Une page complète du site, à partir du gabarit construit. */
export function pageFromTemplate(tpl: string, site: Site, doc: SitePage) {
  const page = site.page;
  const attrs = Object.entries(htmlAttrs(page))
    .map(([k, v]) => (v === "" ? ` ${k}` : ` ${k}="${esc(v)}"`))
    .join("");
  const parts = splitLandmarks(doc.blocks);
  const part = (bs: SitePage["blocks"]) => (bs.length ? expandHtml(bs.map((b) => renderBlock(b, site, doc)).join("\n")) : "");
  const body = `${part(parts.head)}\n<main>\n${part(parts.main)}\n</main>\n${part(parts.foot)}`;
  return tpl
    .replace(/<!--[\s\S]*?-->\s*/, "")
    .replace(/<html[^>]*>/, () => `<html${attrs}>`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(docTitle(site, doc))}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, () => `<meta name="description" content="${esc(page.description)}" />`)
    .replace(/<\/head>/, () => `  <style>${rootCss(page, doc.blocks)}</style>\n  </head>`)
    .replace(/<main data-ps-main><\/main>/, () => body);
}

/** L'avancement d'un export : la part faite (0 à 1) et l'étape en cours. */
export type Progress = (part: number, etape: string) => void;
/** La part de la barre qui revient aux photos, quand le site a des scènes : elles durent plus que les fichiers. */
const PART_PHOTOS = 0.6;

/** L'archive du site autonome. Lève une erreur claire si le gabarit n'est pas construit (serveur de développement). */
export async function exportZip(source: Site, progress?: Progress): Promise<Blob> {
  const manifest = await fetch("./createur-export.json")
    .then((r) => (r.ok ? (r.json() as Promise<{ page: string; files: string[] }>) : null))
    .catch(() => null);
  if (!manifest) throw new Error("Le site autonome se fabrique depuis la version construite (npm run build) : ici, exportez la page Presse.");
  const tpl = await (await fetch(`./${manifest.page}`)).text();
  const enc = new TextEncoder();
  // Les objets 3D et les matières d'abord : leur image fixe, prise dans leur page avec sa palette, entre dans l'archive.
  const nu = siteAvecAffiches(source, new Map());
  let socle = 0;
  const affiches = await affichesDuSite(nu, (d) => pageFromTemplate(tpl, nu, d), (faites, total) => {
    socle = PART_PHOTOS;
    progress?.((PART_PHOTOS * faites) / total, `Photo des scènes : ${Math.min(total, Math.floor(faites) + 1)} sur ${total}`);
  });
  const site = siteAvecAffiches(source, affiches);
  // Sans le manifeste des variantes, les pages gardent les photos d'origine.
  const images = await fetch("./img/manifest.json")
    .then((r) => (r.ok ? (r.json() as Promise<ManifesteImages>) : {}))
    .catch(() => ({}));
  const pages = site.pages.map((d) => ({ name: fileOf(d), html: allegerImages(pageFromTemplate(tpl, site, d), images) }));
  const variantes = pages.flatMap((p) => adressesHtml(p.html)).filter((u) => u.startsWith("./img/")).map((u) => u.slice(2));
  const names = [...new Set([...manifest.files, ...ATLAS_LETTRES, ...siteFiles(nu), ...variantes])];
  // Une page HTML par page du site, chacune à son adresse : les liens ./page.html et le passage d'images marchent tels quels.
  const entries: { name: string; data: Uint8Array }[] = pages.map((p) => ({ name: p.name, data: enc.encode(p.html) }));
  for (const [id, data] of affiches) entries.push({ name: nomAffiche(id), data });
  let done = 0;
  const missing: string[] = [];
  // Quelques téléchargements à la fois.
  const queue = [...names];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let n = queue.shift(); n; n = queue.shift()) {
        const r = await fetch(`./${n}`).catch(() => null);
        if (r?.ok) entries.push({ name: n, data: new Uint8Array(await r.arrayBuffer()) });
        else missing.push(n);
        progress?.(socle + ((1 - socle) * ++done) / names.length, "Fichiers du site");
      }
    }),
  );
  if (missing.length) entries.push({ name: "MANQUANTS.txt", data: enc.encode(`Fichiers introuvables au moment de l'export :\n${missing.join("\n")}\n`) });
  entries.push({
    name: "LISEZMOI.txt",
    data: enc.encode(
      `${site.page.title}\n\nSite fait avec le Créateur de Presse. Déposez ce dossier tel quel chez un hébergeur statique (Netlify, GitHub Pages, un serveur web) : index.html à la racine, chemins relatifs.\n\nLe rendu WebGPU demande Chrome, Edge ou Safari 26 ; ailleurs, la page reste son HTML, complète et lisible.\nOuvert directement depuis le disque (file://), le navigateur refuse les modules : passez par un serveur (npx serve .).\n`,
    ),
  });
  return zip(entries);
}
