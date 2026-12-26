/**
 * Éclaircie — la boutique sans JavaScript : les pièces, par rayon, et la fiche de chacune.
 *
 * Avec JavaScript, main.ts construit les cartes et la fiche ; sans lui, la page annonçait « 14 pièces » et n'en montrait
 * aucune. La construction écrit donc ceci dans deux <noscript> de boutique.html (vite.config.ts). Une fiche est visée par
 * son ancre (`:target`, voir la fin de style.css), et son retour ramène à la carte.
 */
import { esc } from "../presse/render.ts";
import { formaterPrix } from "../presse/panier.ts";
import { CATALOGUE, CATEGORIES, nombreDans, type Piece } from "./catalogue.ts";
import { cotesDe, tailleDeReference } from "./schema.ts";

const image = ({ photo: p, cadrage }: Piece, alt: string, sizes: string) => {
  const multi = p.petit < p.grand;
  const webp = multi
    ? `boutique/${p.fichier}-${p.petit}.webp ${p.petit}w, boutique/${p.fichier}.webp ${p.grand}w`
    : `boutique/${p.fichier}.webp`;
  const jpg = multi ? ` srcset="boutique/${p.fichier}-${p.petit}.jpg ${p.petit}w, boutique/${p.fichier}.jpg ${p.grand}w" sizes="${sizes}"` : "";
  const sizesWebp = multi ? ` sizes="${sizes}"` : "";
  return `<picture><source type="image/webp" srcset="${webp}"${sizesWebp} /><img src="boutique/${p.fichier}${multi ? `-${p.petit}` : ""}.jpg"${jpg} width="${p.grand}" height="${Math.round((p.grand * p.ratio[1]) / p.ratio[0])}" alt="${esc(alt)}" loading="lazy" decoding="async"${cadrage ? ` style="object-position: ${cadrage}"` : ""} /></picture>`;
};

function carte(p: Piece): string {
  const ancre = `piece-${p.id}`;
  const taille = tailleDeReference(p);
  const lignes: [string, string][] = [
    ["Couleurs", p.couleurs.map((c) => c.nom).join(", ")],
    ["Tailles", p.tailles.join(", ")],
    ["Matière", p.matiere],
  ];
  if (p.coupe) lignes.push([p.tailles.length > 1 ? `Mesures (${taille})` : "Mesures", cotesDe(p.coupe, taille).map((c) => `${c.libelle} ${c.texte}`).join(", ")]);
  return `<li class="carte"><a class="carte-ouvrir" id="${ancre}-carte" href="#${ancre}"><span class="carte-photo">${image(p, "", "(max-width: 700px) 50vw, (max-width: 1000px) 33vw, 25vw")}</span><span class="carte-infos"><span class="carte-nom">${esc(p.nom)}</span><span class="carte-prix">${formaterPrix(p.prix)}</span></span></a>
<article class="ss-fiche" id="${ancre}">${image(p, `${p.nom}, porté`, "(max-width: 760px) 100vw, 50vw")}<div><a class="lien-mono" href="#${ancre}-carte">← Retour aux pièces</a><h4 class="titre">${esc(p.nom)}</h4><p class="ss-prix">${formaterPrix(p.prix)}</p><p>${esc(p.description)}</p><dl class="mono">${lignes.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl><p class="mono">Le panier et les favoris demandent JavaScript.</p></div></article></li>`;
}

/** Les liens vers les rayons, à la place du ruban des catégories. */
export const rayonsSansScript = () =>
  `<ul class="ss-rayons">${CATEGORIES.map((c) => `<li><a class="titre" href="#rayon-${c.id}">${esc(c.court)}<span class="accroche">(${nombreDans(c.id)})</span></a></li>`).join("")}</ul>`;

/** Les pièces, rayon par rayon, à la place de la grille. */
export const piecesSansScript = () =>
  CATEGORIES.map((c) => `<section class="ss-rayon" id="rayon-${c.id}" aria-labelledby="t-rayon-${c.id}"><h3 class="titre" id="t-rayon-${c.id}">${esc(c.nom)}</h3><ul class="cartes grille">${CATALOGUE.filter((p) => p.categorie === c.id).map(carte).join("\n")}</ul></section>`).join("\n");

/** Remplit les <noscript data-sans-script="…"> de la page. */
export const remplirSansScript = (html: string) =>
  html.replace(/<noscript data-sans-script="(rayons|pieces)"><\/noscript>/g, (_, quoi) => `<noscript>${quoi === "rayons" ? rayonsSansScript() : piecesSansScript()}</noscript>`);
