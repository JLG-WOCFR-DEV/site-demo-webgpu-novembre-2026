/**
 * Créateur — le modèle d'un site et sa compilation en page Presse.
 *
 * Un site est un objet JSON : des réglages de page et une suite de blocs. Chaque bloc a un type, des propriétés et,
 * selon le type, une liste d'éléments (photos, cartes, liens). La compilation produit le HTML source d'une page Presse :
 * sections .ps-sec du kit (src/presse/sections.css), attributs data-gl-* pour le moteur et balises <x-…> pour les
 * composants. C'est ce HTML que le Créateur exporte (à poser dans un projet Presse, `npm run build`), et c'est le même
 * qui s'affiche dans l'aperçu, où les balises <x-…> sont déroulées à chaud (src/presse/render.ts).
 *
 * Pur : ni DOM ni réseau (testé sous Node).
 */
import { CUI_EFFECTS } from "../gpu/cui.ts";
import { TRANSITIONS } from "../state.ts";
import { attributsDe, BORNES, lirePilotage, lireReglages, PRESETS_NOMS, type Preset, type Reglages } from "../presse/couloir.ts";
import { ajusterContraste, hex, rvbDeHex, versOklch } from "../presse/oklch.ts";
import { courbesDeNiveau } from "./relief.ts";
import { attributsHtml, estMatiere, ICONES, lirePaires, MATIERES, MATIERES_NOMS, valeursDe, type ConfigLogo, type DefReglage, type Matiere } from "../presse/logo.ts";

export type Value = string | number | boolean;
export type Props = Record<string, Value>;
export type Item = Record<string, Value>;
export type Block = { id: string; type: string; props: Props; items?: Item[]; hidden?: boolean };
export type Page = {
  title: string;
  description: string;
  lang: string;
  palette: string;
  paper: string;
  ink: string;
  spot: string;
  type: string;
  look: string;
  transition: string;
  effects: string[];
  motion: string;
  canvasUi: string;
  cursor: boolean;
  scroll: boolean;
  intro: boolean;
  width: string;
  radius: number;
};
/** Une page du site : son adresse (`index` : l'accueil), son titre, ses blocs. */
export type SitePage = { id: string; slug: string; title: string; blocks: Block[] };
/** Un site : une direction (réglages communes à toutes les pages) et des pages. */
export type Site = { v: 2; name: string; page: Page; pages: SitePage[] };

export type FieldType = "text" | "area" | "select" | "range" | "toggle" | "image" | "color" | "link" | "segment";
export type Field = {
  key: string;
  label: string;
  type: FieldType;
  choices?: readonly (readonly [string, string])[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
  /** Le champ n'a de sens que si… (masqué sinon). */
  when?: (p: Props) => boolean;
  /** Groupe de l'inspecteur. */
  group?: string;
  /** Icône du champ (contenu d'un SVG 24 × 24 à traits) : l'inspecteur la montre à la place du libellé, qui reste dit. */
  icon?: string;
  /** Segments : une icône par choix (le libellé du choix devient l'infobulle et le nom accessible). */
  icons?: Readonly<Record<string, string>>;
  /** Segments : plusieurs choix à la fois (valeur : les choix cochés, séparés par des espaces). */
  multiple?: boolean;
};
export type ItemSpec = { label: string; noun: string; fields: Field[]; min: number; max: number; make: (i: number) => Item };
export type RenderCtx = {
  /** Aperçu du Créateur : chaque bloc porte son identifiant, chaque texte modifiable sur place son champ. */
  preview: boolean;
  site: Site;
  /** La page rendue. */
  doc: SitePage;
  releverLien?: (adresse: string) => void;
};
export type BlockDef = {
  type: string;
  label: string;
  group: "Structure" | "Texte" | "Image" | "Matière" | "Composant";
  desc: string;
  /** Glyphe de la bibliothèque (un caractère). */
  glyph: string;
  fields: Field[];
  items?: ItemSpec;
  defaults: Props;
  defaultItems?: () => Item[];
  render: (b: Block, ctx: RenderCtx) => string;
  /** Après le changement d'un champ dans l'inspecteur : accorder les autres (un préréglage réécrit ses valeurs). */
  adjust?: (b: Block, key: string) => void;
};

/* ───────────────────────── Bibliothèque ───────────────────────── */

export type Photo = { src: string; w: number; h: number; alt: string; title: string; cat: string };
export const PHOTOS: Photo[] = [
  { src: "./plates/pont.jpg", w: 1728, h: 1150, alt: "Le Golden Gate depuis la côte : l'écume des vagues au pied d'une falaise verte.", title: "Le pont", cat: "eau" },
  { src: "./plates/alcatraz.jpg", w: 1728, h: 1150, alt: "L'île d'Alcatraz, son phare et ses bâtiments, au milieu de la baie bleue.", title: "Alcatraz", cat: "eau" },
  { src: "./plates/lac.jpg", w: 1728, h: 1150, alt: "Un lac de barrage entre des collines dorées, ciel strié de traînées d'avion.", title: "Le lac", cat: "eau" },
  { src: "./plates/yosemite.jpg", w: 1728, h: 1150, alt: "La vallée de Yosemite vue d'en haut : parois de granit, une cascade, la brume au fond.", title: "Yosemite", cat: "terre" },
  { src: "./plates/dunes.jpg", w: 1728, h: 1150, alt: "Des dunes de sable au soleil rasant, crêtes nettes et ombres longues.", title: "Les dunes", cat: "terre" },
  { src: "./plates/jardin.jpg", w: 1728, h: 1150, alt: "Un jardin japonais au printemps : azalées rouges, lanterne de pierre et maison de thé sous les pins.", title: "Le jardin", cat: "terre" },
  { src: "./plates/cerf.jpg", w: 1728, h: 1150, alt: "Un jeune cerf dans un jardin en pente, herbe verte et lumière rasante.", title: "Le cerf", cat: "terre" },
  { src: "./plates/fig.jpg", w: 1408, h: 1408, alt: "Une figue ouverte sur une pierre calcaire.", title: "La figue", cat: "objet" },
  { src: "./plates/flower.jpg", w: 1408, h: 1408, alt: "Une renoncule blanche sur fond gris.", title: "La renoncule", cat: "objet" },
  { src: "./plates/steel.jpg", w: 1408, h: 1408, alt: "Un cylindre d'acier brossé sur une ardoise sombre.", title: "L'acier", cat: "objet" },
  { src: "./plates/bowl.jpg", w: 1728, h: 1152, alt: "Un bol de grès blanc sur une table claire.", title: "Le bol", cat: "objet" },
  { src: "./plates/glass.jpg", w: 1728, h: 1152, alt: "Un verre d'eau dans la lumière, reflets et ombre portée.", title: "Le verre", cat: "objet" },
  { src: "./plates/vanilla.jpg", w: 1728, h: 1152, alt: "Des gousses de vanille sur un linge clair.", title: "La vanille", cat: "objet" },
];
export const photo = (src: string) => PHOTOS.find((p) => p.src === src);

const OBJET_MODELS = [
  ["texte", "Lettres gonflées"],
  ["noeud", "Nœud"],
  ["galet", "Galet"],
  ["vase", "Vase"],
  ["vase-glb", "Vase (GLB)"],
  ["dragon", "Dragon"],
  ["lapin", "Lapin"],
  ["bouddha", "Bouddha"],
  ["nefertiti", "Néfertiti"],
  ["spot", "Vache"],
] as const;
/** Les modèles dont l'auteur doit être nommé (public/models/models.json) : le crédit est la légende de l'objet. */
export const CREDITS_MODELES: Readonly<Record<string, string>> = {
  dragon: "Modèle : Stanford 3D Scanning Repository, glTF Khronos Group, CC BY 4.0",
  lapin: "Modèle : Stanford 3D Scanning Repository",
  bouddha: "Modèle : Stanford 3D Scanning Repository",
  nefertiti: "Modèle : Nora Al-Badri et Jan Nikolai Nelles",
};

/* ───────────────────────── Listes ───────────────────────── */

const c = <T extends string>(...xs: (readonly [T, string])[]) => xs;
export const PALETTES: Record<string, { label: string; paper: string; ink: string; spot: string; dark?: boolean }> = {
  papier: { label: "Papier", paper: "#efeee8", ink: "#121212", spot: "#c8321c" },
  craie: { label: "Craie", paper: "#f6f4ef", ink: "#1c2430", spot: "#2f5bea" },
  sable: { label: "Sable", paper: "#e9e1d3", ink: "#2a2118", spot: "#a64807" },
  menthe: { label: "Menthe", paper: "#e3ece6", ink: "#13241c", spot: "#007851" },
  nuit: { label: "Nuit", paper: "#0d0d10", ink: "#f0ede6", spot: "#ff5a36", dark: true },
  encre: { label: "Encre", paper: "#101522", ink: "#e9edf5", spot: "#7aa2ff", dark: true },
  libre: { label: "Libre", paper: "", ink: "", spot: "" },
};
/** Directions complètes : palette, typographie, étalonnage, impression, effets — un clic. */
export const STYLE_PRESETS: { id: string; label: string; page: Partial<Page> }[] = [
  { id: "editorial", label: "Éditorial", page: { palette: "papier", type: "grotesque", look: "papier", transition: "buvard", effects: ["loupe", "bloom", "grain"], radius: 10 } },
  { id: "nuit", label: "Galerie de nuit", page: { palette: "nuit", type: "didone", look: "argentique", transition: "revelateur", effects: ["loupe", "bloom", "grain"], radius: 4 } },
  { id: "technique", label: "Technique", page: { palette: "encre", type: "technique", look: "nuit", transition: "trame", effects: ["loupe", "rvb", "bloom", "grain"], radius: 2 } },
  { id: "classique", label: "Classique", page: { palette: "sable", type: "garalde", look: "argentique", transition: "impression", effects: ["loupe", "grain"], radius: 0 } },
  { id: "frais", label: "Frais", page: { palette: "menthe", type: "grotesque", look: "neutre", transition: "fondu", effects: ["loupe", "bloom"], radius: 18 } },
  { id: "craie", label: "Craie", page: { palette: "craie", type: "didone", look: "presse", transition: "quadri", effects: ["loupe", "trame", "grain"], radius: 6 } },
];
export const TYPES = c(["grotesque", "Grotesque (Archivo)"], ["didone", "Didone (Bodoni)"], ["garalde", "Garalde (Cormorant)"], ["technique", "Technique (étroite, mono)"]);
export const LOOK_NAMES = c(["neutre", "Neutre"], ["papier", "Papier"], ["argentique", "Argentique"], ["nuit", "Nuit"], ["presse", "Presse"]);
export const MOTIONS = c(["sobre", "Sobre"], ["normal", "Normal"], ["expressif", "Expressif"]);
export const EFFECTS = c(["loupe", "Loupe"], ["rvb", "Séparation RVB"], ["trame", "Trame"], ["bloom", "Halo"], ["grain", "Grain"]);
export const WIDTHS = c(["etroite", "Étroite"], ["normale", "Normale"], ["large", "Large"]);
const WIDTH_PX: Record<string, string> = { etroite: "980px", normale: "1240px", large: "1520px" };
export const TRANSITION_CHOICES = TRANSITIONS.map((t) => [t, t[0]!.toUpperCase() + t.slice(1)] as const);
export const CUI_CHOICES = CUI_EFFECTS.map((t) => [t, t === "aucun" ? "Aucun" : t[0]!.toUpperCase() + t.slice(1)] as const);

const MATERIALS = c(["", "Aucune"], ["lentille", "Lentille"], ["poussiere", "Poussière"], ["gouttes", "Gouttes"], ["toile", "Toile"], ["givre", "Givre"], ["nuages", "Brume"]);
const STAGES = c(["", "Aucun"], ["flammes", "Flammes"], ["nuages", "Brume"], ["givre", "Givre"], ["toile", "Toile"]);
/** Fonds animés (src/presse/fond.ts) : aux couleurs de la page, sous le texte de la section. */
const FONDS = c(["", "Aucun"], ["degrade", "Dégradé fluide"], ["grain", "Grain"], ["rayons", "Rayons de lumière"]);
const champFond = (hint: string): Field => ({ key: "fond", label: "Fond animé", type: "select", choices: FONDS, group: "Effets GPU", hint });
const CHAMPS_FOND: Field[] = [
  champFond("Aux couleurs de la page. Le texte reste net : la typo cinétique et les flammes s'effacent"),
  { key: "stage", label: "Fond de matière", type: "select", choices: STAGES, group: "Effets GPU", when: (p) => !p.fond, hint: "Sous la brume et le givre, le texte reste net : la typo cinétique s'efface" },
];
/** Les attributs du fond d'une section : le fond animé l'emporte sur la matière, qu'il cacherait. */
const fondDe = (p: Props) => (str(p.fond) ? `${attr("data-fond", p.fond)} data-stage` : str(p.stage) ? `${attr("data-gl-stage", p.stage)} data-stage` : "");
/** Ces matières floutent ce qu'elles couvrent : le texte passe au-dessus, peint par le DOM. */
const VOILES = ["givre", "nuages", "gouttes"];
const sousVoile = (matiere: Value | undefined, voiles = VOILES) => flag("data-gl-skip", voiles.includes(str(matiere)));
const CARD_MATERIALS = c(["", "Aucune"], ["givre", "Givre"], ["nuages", "Brume"], ["flammes", "Flammes"], ["toile", "Toile (photo)"], ["gouttes", "Gouttes (photo)"]);
const REVEALS = c(["", "Aucune"], ["rideau", "Rideau"], ["dissolution", "Dissolution"], ["pixels", "Pixels"], ["tri", "Tri de pixels"], ["etirement", "Étirement"]);
/** Filtres d'image de Paper Shaders (src/gpu/paper.ts), noms français. */
const FILTERS = c(["", "Aucun"], ["trame", "Trame"], ["cmjn", "CMJN"], ["tramage", "Tramage"], ["cannele", "Verre cannelé"], ["eau", "Eau"], ["dispersion", "Dispersion"], ["papier", "Papier"]);
const HOVERS = c(["", "Aucun"], ["deplacement", "Bombé"], ["rvb", "RVB"], ["onde", "Onde"], ["pixels", "Pixels"]);
const KINETICS = c(["", "Aucune"], ["respire", "Respire"], ["contour", "Contour"], ["vague", "Vague"], ["vitesse", "Vitesse"]);
const SIZES = c(["l", "Grand"], ["xl", "Très grand"], ["xxl", "Immense"]);
const ALIGNS = c(["gauche", "Gauche"], ["centre", "Centre"]);
const SIDES = c(["droite", "Média à droite"], ["gauche", "Média à gauche"]);
const RATIOS = c(["", "D'origine"], ["16/9", "16 : 9"], ["3/2", "3 : 2"], ["4/3", "4 : 3"], ["1/1", "Carré"], ["4/5", "4 : 5"], ["21/9", "21 : 9"]);
const SPACES = c(["serre", "Serré"], ["normal", "Normal"], ["ample", "Ample"], ["aucun", "Aucun"]);

/* ───────────────────────── Aides de rendu ───────────────────────── */

export const esc = (s: Value | undefined) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const str = (v: Value | undefined) => (v === undefined || v === false ? "" : String(v));
const on = (v: Value | undefined) => v === true || v === "true" || v === 1;
/** ` nom="valeur"` si la valeur est non vide. */
const attr = (name: string, v: Value | undefined) => (str(v) === "" ? "" : ` ${name}="${esc(v)}"`);
const flag = (name: string, v: Value | undefined) => (on(v) ? ` ${name}` : "");
/** Champ modifiable sur place, dans l'aperçu seulement. */
const ed = (ctx: RenderCtx, key: string, item?: number) => (ctx.preview ? ` data-cr-field="${key}"${item !== undefined ? ` data-cr-item="${item}"` : ""}` : "");
/** Paragraphes : une ligne vide les sépare. */
const paras = (text: Value | undefined, ctx: RenderCtx, key: string, cls = "ps-p") =>
  str(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => `<p class="${cls}" data-gl-text${ctx.preview ? ` data-cr-field="${key}" data-cr-para="${i}"` : ""}>${esc(p).replace(/\n/g, "<br />")}</p>`)
    .join("\n      ");
/** L'ouverture d'une section : classes, attributs communs (ancre, impression, espacement, filet), identifiant d'aperçu. */
function open(b: Block, ctx: RenderCtx, cls: string, extra = "", tag = "section") {
  const p = b.props;
  const label = str(p.title) || str(p.word) || str(p.kicker);
  return (
    `<${tag} class="ps-sec ${cls}"` +
    attr("id", p.anchor) +
    (ctx.preview ? ` data-cr-id="${esc(b.id)}"` : "") +
    (on(p.print) ? " data-gl-print" : "") +
    (str(p.space) && p.space !== "normal" ? ` data-space="${esc(p.space)}"` : "") +
    flag("data-rule", p.rule) +
    (tag === "section" && label ? ` aria-label="${esc(label)}"` : "") +
    extra +
    ">"
  );
}
const kicker = (b: Block, ctx: RenderCtx) => (str(b.props.kicker) ? `<p class="ps-kicker" data-gl-text${ed(ctx, "kicker")}>${esc(b.props.kicker)}</p>` : "");
const h2 = (b: Block, ctx: RenderCtx, key = "title") => (str(b.props[key]) ? `<h2 class="ps-h2" data-gl-text${ed(ctx, key)}>${esc(b.props[key])}</h2>` : "");
/** Une image GPU dans son cadre : matière, révélation, survol, proportion. */
function figure(src: Value | undefined, alt: Value | undefined, o: { material?: Value; reveal?: Value; hover?: Value; filter?: Value; ratio?: Value; caption?: Value; cls?: string; ctx: RenderCtx; capKey?: string }) {
  const ph = photo(str(src));
  const ratio = str(o.ratio);
  return `<figure class="ps-fig${o.cls ? ` ${o.cls}` : ""}"${attr("data-flight-id", flightId(src))}${attr("data-gl-material", o.material)}${ratio ? ` data-ratio style="--ratio: ${esc(ratio)}"` : ""}><img data-gl-img${attr("data-gl-reveal", o.reveal)}${attr("data-gl-hover", o.hover)}${attr("data-gl-filter", o.filter)} src="${esc(src)}"${ph ? ` width="${ph.w}" height="${ph.h}"` : ""} alt="${esc(alt)}" />${str(o.caption) ? `<figcaption class="ps-cap"${ed(o.ctx, o.capKey ?? "caption")}>${esc(o.caption)}</figcaption>` : ""}</figure>`;
}
const adressePage = /^(\.\/)?([a-z0-9-]+)\.html(\?[^#]*)?(#[\s\S]*)?$/;

/** Un lien vers une page du site garde sa forme à l'export et cible le cadre d'aperçu en mode Essayer. */
export function href(v: Value | undefined, ctx: RenderCtx) {
  const s = str(v) || "#";
  ctx.releverLien?.(s);
  if (!ctx.preview) return s;
  const m = adressePage.exec(s);
  if (!m || !ctx.site.pages.some((p) => p.slug === m[2])) return s;
  const requete = new URLSearchParams(m[3]);
  // Ces deux paramètres pilotent le cadre lui-même.
  requete.delete("page");
  requete.delete("seul");
  const suite = requete.toString();
  return `?page=${m[2]}${suite ? "&" + suite : ""}${m[4] ?? ""}`;
}
/** L'identifiant de passage d'une photo : son nom (./plates/pont.jpg → pont). La même photo, d'une page à l'autre, vole. */
export const flightId = (src: Value | undefined) => /([\w-]+)\.(?:jpe?g|png|webp|avif)$/i.exec(str(src))?.[1] ?? "";
/**
 * L'identifiant de passage qu'une page reçoit : celui de sa première photo (image, texte et image, épinglée). Le titre
 * de la carte qui y mène porte le même : photo et titre volent ensemble (le titre d'arrivée est celui de l'ouverture).
 */
const landingId = (ctx: RenderCtx) => {
  if (ctx.doc.slug === "index") return "";
  const b = ctx.doc.blocks.find((x) => !x.hidden && ["image", "duo", "epingle"].includes(x.type) && str(x.props.src));
  return b ? flightId(b.props.src) : "";
};
const button = (label: Value | undefined, hrefv: Value | undefined, fill: boolean, ctx: RenderCtx, key: string) =>
  str(label) ? `<a class="ps-btn${fill ? " ps-btn--fill" : ""}" href="${esc(href(hrefv, ctx))}" data-magnet="0.25"><span${ed(ctx, key)}>${esc(label)}</span> <span aria-hidden="true">↗</span></a>` : "";

/* ───────────────────────── Champs communs ───────────────────────── */

const COMMON: Field[] = [
  { key: "anchor", label: "Ancre", type: "text", hint: "Identifiant de la section (lien #ancre)", group: "Section" },
  { key: "space", label: "Espacement", type: "select", choices: SPACES, group: "Section" },
  { key: "rule", label: "Filet au-dessus", type: "toggle", group: "Section" },
  { key: "print", label: "Imprimée au défilement", type: "toggle", hint: "La transition de la page la fait apparaître", group: "Section" },
];
const COMMON_DEFAULTS: Props = { anchor: "", space: "normal", rule: false, print: true };
const imageFields = (prefix = "", g = "Image"): Field[] => [
  { key: `${prefix}src`, label: "Photo", type: "image", group: g },
  { key: `${prefix}alt`, label: "Texte alternatif", type: "text", hint: "Ce que voit un lecteur d'écran (vide : image décorative)", group: g },
];
const gpuFields = (g = "Effets GPU"): Field[] => [
  { key: "material", label: "Matière", type: "select", choices: MATERIALS, group: g },
  { key: "reveal", label: "Révélation", type: "select", choices: REVEALS, group: g },
  { key: "hover", label: "Survol", type: "select", choices: HOVERS, group: g },
  { key: "filter", label: "Filtre (Paper Shaders)", type: "select", choices: FILTERS, group: g },
];
const photoItem = (extra: Field[] = []): ItemSpec => ({
  label: "Photos",
  noun: "photo",
  min: 2,
  max: 24,
  fields: [{ key: "src", label: "Photo", type: "image" }, { key: "title", label: "Titre", type: "text" }, { key: "alt", label: "Texte alternatif", type: "text" }, ...extra],
  make: (i) => {
    const p = PHOTOS[i % PHOTOS.length]!;
    return { src: p.src, title: p.title, alt: p.alt, cat: p.cat, body: "" };
  },
});
const photos = (n: number, from = 0) => () => Array.from({ length: n }, (_, i) => photoItem().make(from + i));
const linkItem = (noun = "lien"): ItemSpec => ({
  label: "Liens",
  noun,
  min: 0,
  max: 8,
  fields: [
    { key: "label", label: "Libellé", type: "text" },
    { key: "href", label: "Adresse", type: "link" },
  ],
  make: (i) => ({ label: `Lien ${i + 1}`, href: "#" }),
});

/* ───────────────────────── Blocs ───────────────────────── */

const defs: BlockDef[] = [];
const def = (d: Omit<BlockDef, "fields" | "defaults"> & { fields: Field[]; defaults: Props; common?: boolean }) => {
  const common = d.common !== false;
  defs.push({ ...d, fields: common ? [...d.fields, ...COMMON] : d.fields, defaults: common ? { ...COMMON_DEFAULTS, ...d.defaults } : d.defaults });
};

def({
  type: "nav",
  label: "Navigation",
  group: "Structure",
  glyph: "☰",
  desc: "Barre du haut : marque, liens, bouton",
  common: false,
  fields: [
    { key: "brand", label: "Marque", type: "text" },
    { key: "cta", label: "Bouton", type: "text" },
    { key: "ctaHref", label: "Adresse du bouton", type: "link" },
    { key: "sticky", label: "Reste en haut", type: "toggle" },
  ],
  defaults: { brand: "Atelier Nord", cta: "Contact", ctaHref: "#contact", sticky: true },
  items: linkItem(),
  defaultItems: () => [
    { label: "Travaux", href: "#travaux" },
    { label: "Studio", href: "#studio" },
    { label: "Journal", href: "#journal" },
  ],
  render: (b, ctx) => {
    const p = b.props;
    return `<header class="ps-nav"${ctx.preview ? ` data-cr-id="${esc(b.id)}"` : ""}${flag("data-sticky", p.sticky)}>
  <a class="ps-brand" href="${esc(href("./index.html", ctx))}"${ed(ctx, "brand")}>${esc(p.brand)}</a>
  <nav class="ps-nav-links" aria-label="Sections">${(b.items ?? []).map((it, i) => `<a href="${esc(href(it.href, ctx))}"${ed(ctx, "label", i)}>${esc(it.label)}</a>`).join("")}</nav>
  ${button(p.cta, p.ctaHref, true, ctx, "cta")}
</header>`;
  },
});

def({
  type: "hero",
  label: "Ouverture",
  group: "Texte",
  glyph: "A",
  desc: "Grand titre, chapô, boutons ; typographie cinétique, fond de matière",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "area", group: "Contenu" },
    { key: "lede", label: "Chapô", type: "area", group: "Contenu" },
    { key: "cta", label: "Bouton principal", type: "text", group: "Boutons" },
    { key: "ctaHref", label: "Adresse", type: "link", group: "Boutons" },
    { key: "cta2", label: "Second bouton", type: "text", group: "Boutons" },
    { key: "cta2Href", label: "Adresse", type: "link", group: "Boutons" },
    { key: "fire", label: "Bouton en flammes", type: "toggle", group: "Boutons", hint: "Une enveloppe de feu autour du bouton principal" },
    { key: "size", label: "Taille du titre", type: "select", choices: SIZES, group: "Mise en page" },
    { key: "align", label: "Alignement", type: "select", choices: ALIGNS, group: "Mise en page" },
    { key: "height", label: "Hauteur", type: "select", choices: c(["auto", "Contenu"], ["ecran", "Plein écran"]), group: "Mise en page" },
    { key: "kinetic", label: "Typo cinétique", type: "select", choices: KINETICS, group: "Effets GPU" },
    { key: "morph", label: "Morphing des lettres", type: "toggle", hint: "Quand le titre change, les lettres communes voyagent", group: "Effets GPU" },
    ...CHAMPS_FOND,
  ],
  defaults: {
    kicker: "Studio de création · Depuis 2026",
    title: "Des images qui respirent",
    lede: "Un site imprimé par le GPU : le texte reste du texte, les photos des photos, et chaque section arrive comme une épreuve qui sort de la presse.",
    cta: "Voir les travaux",
    ctaHref: "#travaux",
    cta2: "Le studio",
    cta2Href: "#studio",
    fire: false,
    size: "xl",
    align: "gauche",
    height: "ecran",
    kinetic: "respire",
    morph: true,
    stage: "",
    fond: "",
    space: "normal",
  },
  render: (b, ctx) => {
    const p = b.props;
    const main = button(p.cta, p.ctaHref, true, ctx, "cta");
    return `${open(b, ctx, "ps-hero", attr("data-align", p.align === "centre" ? "centre" : "") + attr("data-height", p.height) + fondDe(p))}
  <div class="ps-in"${sousVoile(str(p.fond) ? "" : p.stage)}>
    ${kicker(b, ctx)}
    <h1 class="ps-display" data-size="${esc(p.size)}"${attr("data-flight-title", landingId(ctx))} data-gl-text${flag("data-gl-morph", p.morph)}${attr("data-gl-kinetic", p.kinetic)}${ed(ctx, "title")}>${esc(p.title).replace(/\n/g, "<br />")}</h1>
    ${str(p.lede) ? `<p class="ps-lede" data-gl-text${ed(ctx, "lede")}>${esc(p.lede)}</p>` : ""}
    ${main || str(p.cta2) ? `<div class="ps-actions">${on(p.fire) && main && !str(p.fond) ? `<span class="ps-fire" data-gl-stage="enveloppe">${main}</span>` : main}${button(p.cta2, p.cta2Href, false, ctx, "cta2")}</div>` : ""}
  </div>
</section>`;
  },
});

def({
  type: "texte",
  label: "Texte",
  group: "Texte",
  glyph: "¶",
  desc: "Titre et paragraphes ; une colonne, deux colonnes, ou titre à côté",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "body", label: "Texte", type: "area", hint: "Une ligne vide sépare deux paragraphes", group: "Contenu" },
    { key: "layout", label: "Disposition", type: "select", choices: c(["simple", "Une colonne"], ["colonnes", "Deux colonnes"], ["cote", "Titre à côté"]), group: "Mise en page" },
    { key: "size", label: "Corps", type: "select", choices: c(["normal", "Normal"], ["grand", "Grand"]), group: "Mise en page" },
    { key: "align", label: "Alignement", type: "select", choices: ALIGNS, group: "Mise en page" },
    champFond("Aux couleurs de la page"),
  ],
  defaults: {
    kicker: "Le studio",
    title: "La page reste un document",
    body: "Le DOM compose, le GPU imprime. La mise en page, les liens, la sélection et la recherche dans la page viennent du navigateur ; le moteur relit chaque boîte et chaque lettre, puis repeint tout dans un seul canvas.\n\nSans WebGPU, rien ne manque : la page est son HTML, lisible, indexable, accessible.",
    layout: "cote",
    size: "grand",
    align: "gauche",
    fond: "",
    rule: true,
  },
  render: (b, ctx) => {
    const p = b.props;
    const head = `<div>${kicker(b, ctx)}${h2(b, ctx)}</div>`;
    return `${open(b, ctx, "ps-text", attr("data-layout", p.layout) + attr("data-align", p.align === "centre" ? "centre" : "") + fondDe(p))}
  <div class="ps-in">
    ${head}
    <div class="ps-body" data-size="${esc(p.size)}">
      ${paras(p.body, ctx, "body")}
    </div>
  </div>
</section>`;
  },
});

def({
  type: "image",
  label: "Image",
  group: "Image",
  glyph: "▣",
  desc: "Une photo imprimée par le GPU : matière, révélation, survol",
  fields: [
    ...imageFields(),
    { key: "caption", label: "Légende", type: "text", group: "Image" },
    { key: "width", label: "Largeur", type: "select", choices: c(["contenue", "Contenue"], ["etroite", "Étroite"], ["pleine", "Pleine page"]), group: "Mise en page" },
    { key: "ratio", label: "Proportion", type: "select", choices: RATIOS, group: "Mise en page" },
    ...gpuFields(),
  ],
  defaults: { src: "./plates/yosemite.jpg", alt: photo("./plates/yosemite.jpg")!.alt, caption: "Yosemite, au petit matin.", width: "contenue", ratio: "21/9", material: "lentille", reveal: "rideau", hover: "", filter: "", space: "serre" },
  render: (b, ctx) => {
    const p = b.props;
    return `${open(b, ctx, "ps-image", attr("data-width", p.width))}
  <div class="ps-in">
    ${figure(p.src, p.alt, { material: p.material, reveal: p.reveal, hover: p.hover, filter: p.filter, ratio: p.ratio, caption: p.caption, ctx })}
  </div>
</section>`;
  },
});

def({
  type: "duo",
  label: "Texte et image",
  group: "Image",
  glyph: "◧",
  desc: "Un texte à côté d'une photo",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "body", label: "Texte", type: "area", group: "Contenu" },
    { key: "cta", label: "Bouton", type: "text", group: "Contenu" },
    { key: "ctaHref", label: "Adresse", type: "link", group: "Contenu" },
    ...imageFields(),
    { key: "side", label: "Côté", type: "select", choices: SIDES, group: "Mise en page" },
    { key: "ratio", label: "Proportion", type: "select", choices: RATIOS, group: "Mise en page" },
    ...gpuFields(),
  ],
  defaults: {
    kicker: "Matières",
    title: "La photo se défait, puis se recompose",
    body: "Chaque image est un plan GPU : coins et ombre calculés par pixel, et une matière qui s'y pose — lentille, poussière, gouttes, givre.",
    cta: "",
    ctaHref: "#",
    src: "./plates/jardin.jpg",
    alt: photo("./plates/jardin.jpg")!.alt,
    side: "droite",
    ratio: "4/5",
    material: "poussiere",
    reveal: "",
    hover: "",
    filter: "",
  },
  render: (b, ctx) => {
    const p = b.props;
    return `${open(b, ctx, "ps-duo", attr("data-side", p.side))}
  <div class="ps-in">
    <div>
      ${kicker(b, ctx)}
      ${h2(b, ctx)}
      <div class="ps-body">${paras(p.body, ctx, "body")}</div>
      ${str(p.cta) ? `<div class="ps-actions">${button(p.cta, p.ctaHref, false, ctx, "cta")}</div>` : ""}
    </div>
    ${figure(p.src, p.alt, { material: p.material, reveal: p.reveal, hover: p.hover, filter: p.filter, ratio: p.ratio, ctx })}
  </div>
</section>`;
  },
});

def({
  type: "cinetique",
  label: "Typo cinétique",
  group: "Texte",
  glyph: "≋",
  desc: "Des mots immenses qui respirent, se remplissent, ondulent ou s'étirent",
  fields: [
    { key: "lines", label: "Lignes", type: "area", hint: "Une ligne par mot ou groupe", group: "Contenu" },
    { key: "mode", label: "Effet", type: "select", choices: c(["mixte", "Un par ligne"], ["respire", "Respire"], ["contour", "Contour"], ["vague", "Vague"], ["vitesse", "Vitesse"]), group: "Effets GPU" },
    { key: "size", label: "Taille", type: "select", choices: SIZES, group: "Mise en page" },
    { key: "align", label: "Alignement", type: "select", choices: ALIGNS, group: "Mise en page" },
  ],
  defaults: { lines: "Respire\nContour\nVague\nVitesse", mode: "mixte", size: "xl", align: "gauche", space: "normal" },
  render: (b, ctx) => {
    const p = b.props;
    const modes = ["respire", "contour", "vague", "vitesse"];
    const lines = str(p.lines)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    return `${open(b, ctx, "ps-kin", attr("data-size", p.size) + attr("data-align", p.align === "centre" ? "centre" : ""))}
  <div class="ps-in">
    ${lines.map((l, i) => `<p class="ps-kin-line" data-gl-text data-gl-kinetic="${p.mode === "mixte" ? modes[i % 4] : esc(p.mode)}"${ctx.preview ? ` data-cr-field="lines" data-cr-line="${i}"` : ""}>${esc(l)}</p>`).join("\n    ")}
  </div>
</section>`;
  },
});

def({
  type: "cartes",
  label: "Cartes à matières",
  group: "Matière",
  glyph: "❖",
  desc: "Trois cartes vivantes : givre qui fond, brume qu'on écarte, flammes, toile",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "cols", label: "Colonnes", type: "range", min: 2, max: 4, step: 1, group: "Mise en page" },
  ],
  defaults: { kicker: "Services", title: "Ce que nous faisons", cols: 3 },
  items: {
    label: "Cartes",
    noun: "carte",
    min: 1,
    max: 8,
    fields: [
      { key: "kicker", label: "Surtitre", type: "text" },
      { key: "title", label: "Titre", type: "text" },
      { key: "text", label: "Texte", type: "area" },
      { key: "material", label: "Matière", type: "select", choices: CARD_MATERIALS },
      { key: "src", label: "Photo", type: "image", when: (it) => it.material === "toile" || it.material === "gouttes" },
    ],
    make: (i) => ({ kicker: `0${i + 1}`, title: "Nouvelle carte", text: "Un texte court.", material: "givre", src: "./plates/pont.jpg" }),
  },
  defaultItems: () => [
    { kicker: "01 · Identité", title: "Vitre gelée", text: "Gardez le pointeur dessus : la glace fond, avec un bord d'eau, puis regèle.", material: "givre", src: "" },
    { kicker: "02 · Sites", title: "Soufflez dessus", text: "Un voile épais floute ce qu'il couvre ; le pointeur l'écarte, il revient.", material: "nuages", src: "" },
    { kicker: "03 · Images", title: "L'épreuve brûle", text: "Le feu monte du pied de la carte et penche vers le pointeur.", material: "flammes", src: "" },
  ],
  render: (b, ctx) => {
    const p = b.props;
    const cards = (b.items ?? []).map((it, i) => {
      const photoIn = (it.material === "toile" || it.material === "gouttes") && str(it.src);
      return `<div class="ps-card"${attr("data-gl-stage", it.material)}>
        <div data-gl-text${sousVoile(it.material, [...VOILES, "toile"])}>${str(it.kicker) ? `<p class="ps-kicker"${ed(ctx, "kicker", i)}>${esc(it.kicker)}</p>` : ""}<p class="ps-h3"${ed(ctx, "title", i)}>${esc(it.title)}</p><p class="ps-p"${ed(ctx, "text", i)}>${esc(it.text)}</p></div>
        ${photoIn ? `<figure class="ps-fig ps-card-fig"><img data-gl-img src="${esc(it.src)}" alt="" /></figure>` : ""}
      </div>`;
    });
    return `${open(b, ctx, "ps-cards")}
  <div class="ps-in">
    ${kicker(b, ctx)}
    ${h2(b, ctx)}
    <div class="ps-cards-grid" style="--cols: ${Number(p.cols) || 3}">
      ${cards.join("\n      ")}
    </div>
  </div>
</section>`;
  },
});

def({
  type: "chiffres",
  label: "Chiffres",
  group: "Texte",
  glyph: "#",
  desc: "Quelques nombres en très grand, avec leur légende",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    champFond("Aux couleurs de la page"),
  ],
  defaults: { kicker: "En chiffres", title: "", fond: "", rule: false },
  items: {
    label: "Chiffres",
    noun: "chiffre",
    min: 1,
    max: 6,
    fields: [
      { key: "value", label: "Valeur", type: "text" },
      { key: "label", label: "Légende", type: "text" },
    ],
    make: () => ({ value: "42", label: "Une légende" }),
  },
  defaultItems: () => [
    { value: "1", label: "canvas pour toute la page" },
    { value: "60", label: "images par seconde, tenues" },
    { value: "0", label: "ligne de JavaScript à écrire" },
  ],
  render: (b, ctx) =>
    `${open(b, ctx, "ps-stats", fondDe(b.props))}
  <div class="ps-in">
    ${kicker(b, ctx)}
    ${h2(b, ctx)}
    <div class="ps-stats-grid">
      ${(b.items ?? []).map((it, i) => `<figure class="ps-stat" data-gl-text><p class="ps-stat-value"${ed(ctx, "value", i)}>${esc(it.value)}</p><figcaption class="ps-stat-label"${ed(ctx, "label", i)}>${esc(it.label)}</figcaption></figure>`).join("\n      ")}
    </div>
  </div>
</section>`,
});

def({
  type: "citation",
  label: "Citation",
  group: "Texte",
  glyph: "❝",
  desc: "Une phrase, son auteur",
  fields: [
    { key: "quote", label: "Citation", type: "area", group: "Contenu" },
    { key: "by", label: "Auteur", type: "text", group: "Contenu" },
    champFond("Aux couleurs de la page. Le texte reste net : la typo cinétique s'efface"),
    { key: "kinetic", label: "Typo cinétique", type: "select", choices: KINETICS, group: "Effets GPU" },
    { key: "align", label: "Alignement", type: "select", choices: ALIGNS, group: "Mise en page" },
  ],
  defaults: { quote: "« Ce qui peut être calculé à la construction l'est, pour laisser à l'exécution presque rien à faire. »", by: "Principe de fabrication", fond: "", kinetic: "", align: "gauche" },
  render: (b, ctx) => {
    const p = b.props;
    return `${open(b, ctx, "ps-quote", attr("data-align", p.align === "centre" ? "centre" : "") + fondDe(p))}
  <figure class="ps-in" style="margin-block: 0">
    <blockquote class="ps-quote-text" style="margin-inline: ${p.align === "centre" ? "auto" : "0"}" data-gl-text${attr("data-gl-kinetic", p.kinetic)}${ed(ctx, "quote")}>${esc(p.quote)}</blockquote>
    ${str(p.by) ? `<figcaption class="ps-quote-by" data-gl-text${ed(ctx, "by")}>${esc(p.by)}</figcaption>` : ""}
  </figure>
</section>`;
  },
});

def({
  type: "matiere",
  label: "Matière vivante",
  group: "Matière",
  glyph: "✺",
  desc: "Feu simulé, foudre, eau, paillettes, diagramme de phase — avec ou sans texte",
  fields: [
    { key: "kind", label: "Matière", type: "select", choices: c(["feu", "Feu (fluide simulé)"], ["eclair", "Éclair"], ["eau", "Eau (ondes)"], ["paillettes", "Paillettes"], ["phase", "Diagramme de phase"]), group: "Matière" },
    { key: "word", label: "Mot", type: "text", group: "Matière" },
    { key: "metal", label: "Métal", type: "select", choices: c(["argent", "Argent"], ["or", "Or"], ["noir", "Noir"]), when: (p) => p.kind === "paillettes", group: "Matière" },
    { key: "ratio", label: "Proportion", type: "select", choices: c(["4/5", "4 : 5"], ["1/1", "Carré"], ["4/3", "4 : 3"], ["16/9", "16 : 9"], ["21/9", "21 : 9"]), group: "Matière" },
    { key: "caption", label: "Légende", type: "text", group: "Matière" },
    { key: "layout", label: "Disposition", type: "select", choices: c(["texte", "Avec un texte"], ["seul", "Seule"]), group: "Mise en page" },
    { key: "side", label: "Côté", type: "select", choices: SIDES, when: (p) => p.layout !== "seul", group: "Mise en page" },
    { key: "kicker", label: "Surtitre", type: "text", when: (p) => p.layout !== "seul", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", when: (p) => p.layout !== "seul", group: "Contenu" },
    { key: "body", label: "Texte", type: "area", when: (p) => p.layout !== "seul", group: "Contenu" },
  ],
  defaults: {
    kind: "feu",
    word: "Feu",
    metal: "argent",
    ratio: "4/5",
    caption: "",
    layout: "texte",
    side: "droite",
    kicker: "Simulation",
    title: "Un feu qui brûle vraiment",
    body: "Un fluide 2D simulé sur le GPU : corps noir, braises, étincelles et brume de chaleur. Le mot reste en HTML : c'est ce que lit un lecteur d'écran.",
  },
  render: (b, ctx) => {
    const p = b.props;
    const solo = p.layout === "seul";
    const tag = `<x-matiere kind="${esc(p.kind)}"${attr("word", p.word)}${p.kind === "paillettes" ? attr("metal", p.metal) : ""}${attr("ratio", p.ratio)}${ctx.preview ? "" : attr("affiche", p.affiche)}${attr("caption", p.caption)}></x-matiere>`;
    return `${open(b, ctx, "ps-split ps-matiere", attr("data-layout", solo ? "seul" : "") + attr("data-side", p.side))}
  <div class="ps-in">
    ${solo ? "" : `<div>${kicker(b, ctx)}${h2(b, ctx)}<div class="ps-body">${paras(p.body, ctx, "body")}</div></div>`}
    <div class="ps-split-media">${tag}</div>
  </div>
</section>`;
  },
});

/**
 * Les lignes écrites derrière un objet en verre : celles du champ, sinon le nom du site et le titre du bloc, coupé en
 * trois lignes au plus. Un objet seul n'a pas de titre à l'écran : le nom suffit.
 */
export function decorVerre(p: Props, nom: string): string {
  const mots = (s: string) => s.replaceAll("|", " ").split(/\s+/).filter(Boolean);
  const voulu = str(p.decor).split("\n").map((l) => mots(l).join(" ")).filter(Boolean);
  if (voulu.length) return voulu.slice(0, 4).join("|");
  const titre = p.layout === "seul" ? [] : mots(str(p.title));
  const couper = (max: number) =>
    titre.reduce<string[]>((l, m) => {
      const fin = l.at(-1);
      if (fin !== undefined && fin.length + 1 + m.length <= max) l[l.length - 1] = `${fin} ${m}`;
      else l.push(m);
      return l;
    }, []);
  let max = 14;
  while (couper(max).length > 3) max += 2;
  return [mots(nom).join(" "), ...couper(max)].filter(Boolean).join("|");
}

/** Les lettres d'un site : l'initiale de ses mots (trois au plus, sans les petits mots), ou son nom s'il est très court. */
export function initiales(nom: string): string {
  const mots = nom.match(/[\p{L}\p{N}]+/gu) ?? [];
  const forts = mots.filter((m) => !/^(?:l|d|la|le|les|de|du|des|et|a|à|au|aux|en|the|of|and)$/i.test(m));
  const m = forts.length ? forts : mots;
  if (m.length === 1 && [...m[0]!].length <= 4) return m[0]!.toUpperCase();
  return m.slice(0, 3).map((x) => [...x][0]!.toUpperCase()).join("") || "A";
}

def({
  type: "objet",
  label: "Objet 3D",
  group: "Composant",
  glyph: "◆",
  desc: "Un modèle dans un studio : verre, encre, ASCII, tramage, particules, liquide",
  fields: [
    { key: "style", label: "Rendu", type: "select", choices: c(["verre", "Verre"], ["encre", "Encre"], ["ascii", "ASCII"], ["tramage", "Tramage"], ["particules", "Particules"], ["liquide", "Liquide"]), group: "Objet" },
    { key: "model", label: "Modèle", type: "select", choices: OBJET_MODELS, group: "Objet" },
    { key: "letters", label: "Lettres", type: "text", hint: "Vide : les initiales du site", when: (p) => p.model === "texte", group: "Objet" },
    { key: "spin", label: "Rotation", type: "range", min: 0, max: 2, step: 0.05, group: "Objet" },
    { key: "decor", label: "Décor derrière le verre", type: "area", hint: "Quatre lignes au plus. Vide : le nom du site et le titre", when: (p) => p.style === "verre", group: "Objet" },
    { key: "layout", label: "Disposition", type: "select", choices: c(["texte", "Avec un texte"], ["seul", "Seul"]), group: "Mise en page" },
    { key: "side", label: "Côté", type: "select", choices: SIDES, when: (p) => p.layout !== "seul", group: "Mise en page" },
    { key: "kicker", label: "Surtitre", type: "text", when: (p) => p.layout !== "seul", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", when: (p) => p.layout !== "seul", group: "Contenu" },
    { key: "body", label: "Texte", type: "area", when: (p) => p.layout !== "seul", group: "Contenu" },
  ],
  defaults: {
    style: "verre",
    model: "texte",
    letters: "",
    spin: 0.4,
    decor: "",
    layout: "texte",
    side: "gauche",
    kicker: "Atelier 3D",
    title: "Du verre qui réfracte la page",
    body: "Deux surfaces, six longueurs d'onde, Fresnel et givre. Glissez pour tourner l'objet ; déposez un GLB, un SVG ou une image dessus.",
  },
  render: (b, ctx) => {
    const p = b.props;
    const solo = p.layout === "seul";
    const model = p.model === "texte" ? `texte:${str(p.letters).trim() || initiales(ctx.site.name)}` : str(p.model);
    // L'image fixe est celle d'un export (affiches-site.ts, tools/affiches.mjs) : dans l'éditeur, l'objet change sans cesse.
    const tag = `<x-objet style="${esc(p.style)}" model="${esc(model)}"${attr("spin", p.spin)}${p.style === "verre" ? attr("decor", decorVerre(p, ctx.site.name)) : ""}${ctx.preview ? "" : attr("affiche", p.affiche)}${attr("caption", CREDITS_MODELES[model])} label="${esc(str(p.title) || "Objet 3D")} : glisser pour le tourner"></x-objet>`;
    return `${open(b, ctx, "ps-split ps-objet", attr("data-layout", solo ? "seul" : "") + attr("data-side", p.side))}
  <div class="ps-in">
    ${solo ? "" : `<div>${kicker(b, ctx)}${h2(b, ctx)}<div class="ps-body">${paras(p.body, ctx, "body")}</div></div>`}
    <div class="ps-split-media">${tag}</div>
  </div>
</section>`;
  },
});

const compHead = (b: Block, ctx: RenderCtx) => (str(b.props.kicker) || str(b.props.title) ? `<div class="ps-comp-head">${kicker(b, ctx)}${h2(b, ctx)}</div>` : "");
const imgTag = (it: Item, extra: string) => {
  const ph = photo(str(it.src));
  return `<img src="${esc(it.src)}"${ph ? ` width="${ph.w}" height="${ph.h}"` : ""} alt="${esc(it.alt)}"${extra} />`;
};

def({
  type: "galerie",
  label: "Galerie 3D",
  group: "Composant",
  glyph: "◎",
  desc: "Carrousel, tonneau, hélice, sphère… un appel de dessin, fiche ou boîte à l'ouverture",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "arrange", label: "Arrangement", type: "select", choices: c(["carousel", "Carrousel"], ["barrel", "Tonneau"], ["coverflow", "Coverflow"], ["helix", "Hélice"], ["ring", "Anneau"], ["sphere", "Sphère"], ["stack", "Pile"], ["grid", "Grille"], ["list", "Liste"], ["ruban", "Ruban"]), group: "Galerie" },
    { key: "selection", label: "À l'ouverture", type: "select", choices: c(["reveal", "Fiche"], ["detail", "Boîte et vignettes"], ["inline", "En place"]), group: "Galerie" },
    { key: "size", label: "Taille des photos", type: "select", choices: c(["180x225", "Petites"], ["220x275", "Moyennes"], ["280x350", "Grandes"]), group: "Galerie" },
    { key: "backdrop", label: "Fond dégradé", type: "range", min: 0, max: 1, step: 0.05, group: "Galerie" },
    { key: "tilt", label: "Inclinaison à la vitesse", type: "range", min: 0, max: 2, step: 0.05, group: "Galerie" },
  ],
  defaults: { kicker: "Travaux", title: "Six planches", arrange: "carousel", selection: "reveal", size: "220x275", backdrop: 0.6, tilt: 0.6, anchor: "travaux", print: false },
  items: photoItem([{ key: "cat", label: "Catégorie", type: "text" }]),
  defaultItems: photos(6),
  render: (b, ctx) => {
    const p = b.props;
    const n = Number(p.size === "180x225" ? 18 : p.size === "280x350" ? 26 : 22);
    return `${open(b, ctx, "ps-comp ps-galerie")}
  <div class="ps-in">
    ${compHead(b, ctx)}
    <x-galerie arrange="${esc(p.arrange)}" selection="${esc(p.selection)}" item="${esc(p.size)}" gap="${n}" backdrop="${esc(p.backdrop)}" tilt="${esc(p.tilt)}" label="${esc(str(p.title) || "Galerie")} : flèches pour parcourir, Entrée pour ouvrir">
      ${(b.items ?? []).map((it) => imgTag(it, `${attr("data-title", it.title)}${attr("data-cat", it.cat)}`)).join("\n      ")}
    </x-galerie>
  </div>
</section>`;
  },
});

def({
  type: "mur",
  label: "Mur infini",
  group: "Composant",
  glyph: "▦",
  desc: "Un mur de photos sans fin, zoom, canevas à piles, dépôt de photos",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "variety", label: "Variété des tailles", type: "range", min: 0, max: 1, step: 0.05, group: "Mur" },
    { key: "view", label: "Vue de départ", type: "select", choices: c(["grille", "Mur"], ["canevas", "Canevas (piles)"]), group: "Mur" },
    { key: "canvas", label: "Bascule vers le canevas", type: "toggle", group: "Mur" },
    { key: "drop", label: "Dépôt de photos", type: "toggle", group: "Mur" },
  ],
  defaults: { kicker: "", title: "Le mur", variety: 0.6, view: "grille", canvas: true, drop: false, print: false },
  items: photoItem([{ key: "body", label: "Texte de la page photo", type: "area" }]),
  defaultItems: photos(9, 2),
  render: (b, ctx) => {
    const p = b.props;
    return `${open(b, ctx, "ps-comp ps-mur")}
  <div class="ps-in">
    ${compHead(b, ctx)}
    <x-grille param="${esc(`photo-${b.id}`)}" variety="${esc(p.variety)}" view="${esc(p.view)}"${on(p.canvas) ? "" : ' canvas="false"'}${on(p.drop) ? "" : ' drop="false"'}${attr("kicker", p.kicker)} label="${esc(str(p.title) || "Mur de photos")} : flèches pour le parcourir">
      ${(b.items ?? []).map((it) => imgTag(it, `${attr("data-title", it.title)}${attr("data-body", it.body)}`)).join("\n      ")}
    </x-grille>
  </div>
</section>`;
  },
});

def({
  type: "liquide",
  label: "Grille liquide",
  group: "Composant",
  glyph: "◍",
  desc: "Photos en verre qui fusionnent, réordonnables, filtres par catégorie",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "filters", label: "Filtres par catégorie", type: "toggle", group: "Grille" },
  ],
  defaults: { kicker: "Sélection", title: "En verre liquide", filters: true, print: false },
  items: photoItem([{ key: "cat", label: "Catégorie", type: "text" }]),
  defaultItems: photos(4, 3),
  render: (b, ctx) => {
    const p = b.props;
    const cats = [...new Set((b.items ?? []).map((it) => str(it.cat)).filter(Boolean))];
    const filters = on(p.filters) && cats.length > 1 ? ` filters="${esc(cats.map((k) => `${k}:${k[0]!.toUpperCase()}${k.slice(1)}`).join("|"))}"` : "";
    return `${open(b, ctx, "ps-comp ps-liquide")}
  <div class="ps-in">
    ${compHead(b, ctx)}
    <x-liquide${filters} label="${esc(str(p.title) || "Photos")} : glisser, ou Alt + flèches au clavier">
      ${(b.items ?? []).map((it) => imgTag(it, `${attr("data-cat", it.cat)}${attr("data-caption", it.title)}`)).join("\n      ")}
    </x-liquide>
  </div>
</section>`;
  },
});

/* ───── Couloir : src/presse/couloir.ts (DOM, matrix3d), réglé par ses attributs data-couloir-… ───── */

/** Icônes de l'inspecteur du couloir (traits, 24 × 24), celles du panneau de couloir.html quand il y en a une. */
const IC = {
  micro: '<rect x="2.5" y="5" width="6" height="14" /><rect x="10.5" y="7.5" width="4.5" height="9" /><rect x="17" y="9.5" width="3" height="5" />',
  tunnel: '<path d="M3 2l18 9H3zM3 22l18-9H3z" />',
  lookbook: '<path d="M10 6.5a2 2 0 1 1 3 1.7c-.6.4-1 .9-1 1.6v.7l9 6.5H3l9-6.5" />',
  doux: '<path d="M2 14c3.3-4.5 6.7-4.5 10 0s6.7 4.5 10 0" />',
  rapide: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6" />',
  droite: '<path d="M3 3l18 8v2L3 21z" />',
  gauche: '<path d="M21 3L3 11v2l18 8z" />',
  un: '<path d="M3 4l18 7v2L3 20z" />',
  deux: '<path d="M3 2l18 9H3zM3 22l18-9H3z" />',
  trois: '<path d="M3 1l18 9.5H3zM3 9.5h18v5H3zM3 23l18-9.5H3z" />',
  pointeur: '<path d="M5 3l13 8-6 1.5L9 19z" />',
  glisser: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />',
  auto: '<path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v4h-4" />',
  molette: '<rect x="7" y="3" width="10" height="18" rx="5" /><path d="M12 7v4" />',
  defilement: '<path d="M12 3v18M8 17l4 4 4-4M8 7l4-4 4 4" />',
  bandeau: '<rect x="3" y="8.5" width="18" height="7" rx="1" />',
  moyen: '<rect x="3" y="5.5" width="18" height="13" rx="1" />',
  ecran: '<rect x="3" y="3" width="18" height="18" rx="1" /><path d="M7 3v3M17 3v3M7 21v-3M17 21v-3" />',
  profondeur: '<path d="M2 4l20 7v2L2 20z" />',
  angle: '<path d="M3 20h18M3 20L17 6" /><path d="M10 20a7 7 0 0 0-2-5" />',
  horizon: '<path d="M2 12h20" /><circle cx="12" cy="12" r="3" />',
  hauteur: '<path d="M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4" />',
  ecart: '<rect x="3" y="5" width="7" height="14" /><rect x="14" y="5" width="7" height="14" />',
  vitesse: '<path d="M4 18a9 9 0 1 1 16 0" /><path d="M12 14l5-5" />',
  aberration: '<circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" />',
  flou: '<path d="M2 8h8M4 12h10M2 16h8" /><circle cx="17" cy="12" r="4" />',
} as const;
const PRESET_CHOIX = c(["micro", "Micro : un mur clair, quelques vides"], ["tunnel", "Tunnel : deux murs, fond nuit"], ["lookbook", "Lookbook : une vitrine, perspective douce"], ["doux", "Doux : lent, presque de face"], ["rapide", "Rapide : fuite brutale, franges"]);
/** Les réglages numériques repris d'un préréglage (et leur pas d'arrondi). */
const COULOIR_NOMBRES = ["profondeur", "angle", "horizon", "hauteur", "ecart", "vitesse", "aberration", "flou"] as const;
const presetDe = (v: Value | undefined): Preset => ((PRESETS_NOMS as readonly string[]).includes(str(v)) ? (str(v) as Preset) : "micro");
const arrondi = (n: number) => Math.round(n * 1000) / 1000;
/** Les valeurs de l'inspecteur que donne un préréglage. */
export function couloirDuPreset(preset: Preset): Props {
  const r = lireReglages({ couloirPresets: preset });
  const out: Props = { cote: r.cote, mur: r.mur, pilotage: r.pilotage.join(" ") };
  for (const k of COULOIR_NOMBRES) out[k] = arrondi(r[k]);
  return out;
}
/** Les réglages du module, tirés des propriétés du bloc (bornés comme le module les borne). */
export function reglagesCouloir(p: Props): Reglages {
  const preset = presetDe(p.preset);
  const r = lireReglages({ couloirPresets: preset });
  for (const k of COULOIR_NOMBRES) {
    const n = Number(p[k]);
    if (str(p[k]) !== "" && Number.isFinite(n)) r[k] = Math.max(BORNES[k][0], Math.min(BORNES[k][1], n));
  }
  if (p.cote === "droite" || p.cote === "gauche") r.cote = p.cote;
  if (p.mur === "un" || p.mur === "deux" || p.mur === "trois") r.mur = p.mur;
  if (typeof p.pilotage === "string") r.pilotage = lirePilotage(p.pilotage);
  r.ouvre = on(p.ouvre) ? "visionneuse" : "non";
  // Sur le papier de la page : le fond du préréglage s'efface (le filet reste le sien).
  if (on(p.fondPage) && r.fond) r.fond = "transparent";
  return r;
}
const imgCouloir = (it: Item) => {
  const ph = photo(str(it.src));
  return `<li><img src="${esc(it.src)}"${ph ? ` width="${ph.w}" height="${ph.h}"` : ""} alt="${esc(it.alt)}" /></li>`;
};

def({
  type: "couloir",
  label: "Couloir",
  group: "Image",
  glyph: "◺",
  desc: "Un mur d'images vu en fuite : il défile au pointeur, frange de couleur à la vitesse",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", hint: "Aussi le nom du couloir pour les lecteurs d'écran", group: "Contenu" },
    { key: "preset", label: "Préréglage", type: "segment", choices: PRESET_CHOIX, icons: IC, hint: "Repart des valeurs du préréglage", group: "Couloir" },
    { key: "cadre", label: "Hauteur du bloc", type: "segment", choices: c(["bandeau", "Bandeau, un demi-écran"], ["moyen", "Trois quarts d'écran"], ["ecran", "Plein écran"]), icons: IC, group: "Couloir" },
    { key: "cote", label: "Côté de fuite", type: "segment", choices: c(["droite", "Fuite à droite"], ["gauche", "Fuite à gauche"]), icons: IC, group: "Couloir" },
    { key: "mur", label: "Murs", type: "segment", choices: c(["un", "Un mur"], ["deux", "Deux murs : tunnel"], ["trois", "Trois murs"]), icons: IC, group: "Couloir" },
    { key: "fondPage", label: "Sur le papier de la page", type: "toggle", hint: "Sinon, le fond du préréglage", group: "Couloir" },
    { key: "ouvre", label: "Visionneuse au clic", type: "toggle", hint: "Clic ou Entrée : la photo en grand", group: "Couloir" },
    { key: "profondeur", label: "Profondeur", type: "range", min: BORNES.profondeur[0], max: BORNES.profondeur[1], step: 0.05, icon: IC.profondeur, group: "Perspective" },
    { key: "angle", label: "Angle du mur", type: "range", min: BORNES.angle[0], max: BORNES.angle[1], step: 0.5, unit: "°", icon: IC.angle, group: "Perspective" },
    { key: "horizon", label: "Horizon", type: "range", min: BORNES.horizon[0], max: BORNES.horizon[1], step: 1, unit: "%", icon: IC.horizon, group: "Perspective" },
    { key: "hauteur", label: "Hauteur des panneaux", type: "range", min: BORNES.hauteur[0], max: BORNES.hauteur[1], step: 0.01, icon: IC.hauteur, group: "Perspective" },
    { key: "ecart", label: "Écart entre panneaux", type: "range", min: BORNES.ecart[0], max: BORNES.ecart[1], step: 1, unit: "px", icon: IC.ecart, group: "Perspective" },
    { key: "vitesse", label: "Vitesse", type: "range", min: BORNES.vitesse[0], max: BORNES.vitesse[1], step: 0.05, icon: IC.vitesse, group: "Mouvement" },
    { key: "pilotage", label: "Pilotage", type: "segment", multiple: true, choices: c(["pointeur", "Au pointeur"], ["glisser", "Au glisser"], ["auto", "Défilement automatique"], ["molette", "À la molette"], ["defilement", "Au défilement de la page"]), icons: IC, group: "Mouvement" },
    { key: "aberration", label: "Aberration chromatique", type: "range", min: BORNES.aberration[0], max: BORNES.aberration[1], step: 0.05, icon: IC.aberration, group: "Mouvement" },
    { key: "flou", label: "Flou de mouvement", type: "range", min: BORNES.flou[0], max: BORNES.flou[1], step: 0.05, icon: IC.flou, group: "Mouvement" },
  ],
  defaults: { kicker: "", title: "Le couloir", preset: "micro", cadre: "moyen", fondPage: true, ouvre: true, ...couloirDuPreset("micro"), print: false, space: "aucun" },
  items: { ...photoItem(), min: 2, max: 24 },
  defaultItems: photos(10),
  adjust: (b, key) => {
    if (key === "preset") Object.assign(b.props, couloirDuPreset(presetDe(b.props.preset)));
  },
  render: (b, ctx) => {
    const p = b.props;
    const nom = `${str(p.title) || "Couloir d'images"} : flèches pour avancer${on(p.ouvre) ? ", Entrée pour agrandir" : ""}`;
    return `${open(b, ctx, "ps-couloir", attr("data-cadre", p.cadre))}
  ${compHead(b, ctx) ? `<div class="ps-in">${compHead(b, ctx)}</div>` : ""}
  <ul class="ps-couloir-mur" ${attributsDe(reglagesCouloir(p))} aria-label="${esc(nom)}">
    ${(b.items ?? []).map(imgCouloir).join("\n    ")}
  </ul>
</section>`;
  },
});

/* ───── Logo : src/presse/logo.ts (Paper Shaders en WebGL2), réglé par ses attributs data-logo-… ───── */

/** Les logos du dépôt (et un texte), pour le bloc. */
const LOGOS = c(["./conference/ubs-logo.svg", "Université Bretagne Sud"], ["./conference/llshs-logo.svg", "Faculté LLSHS"], ["texte", "Un texte"]);
const LOGO_TAILLES: Record<string, [number, number]> = { "./conference/ubs-logo.svg": [830, 445], "./conference/llshs-logo.svg": [660, 480] };
/** Les trois réglages du bloc pour une matière : ses réglages principaux qu'un champ simple sait montrer, complétés par ses nombres. */
export function reglagesBlocLogo(m: Matiere): DefReglage[] {
  const simples = MATIERES[m].reglages.filter((r) => r.type === "nombre" || r.type === "couleur" || r.type === "choix");
  const principaux = simples.filter((r) => r.principal);
  return [...principaux, ...simples.filter((r) => !r.principal && r.type === "nombre" && r.cle !== "echelle")].slice(0, 3);
}
/** Les champs de l'inspecteur : la clé `matiere.reglage`, montrée seulement pour sa matière. */
const LOGO_CHAMPS: Field[] = MATIERES_NOMS.flatMap((m) =>
  reglagesBlocLogo(m).map((r): Field => {
    const base = { key: `${m}.${r.cle}`, label: r.libelle, icon: r.icone, group: "Matière", when: (p: Props) => p.matiere === m };
    if (r.type === "couleur") return { ...base, type: "color" };
    if (r.type === "choix") return { ...base, type: "select", choices: r.choix!.map(([k, , lib]) => [k, lib] as const) };
    return { ...base, type: "range", min: r.min, max: r.max, step: r.pas, unit: r.angle ? "°" : undefined };
  }),
);
/** La configuration du module tirée des propriétés du bloc. */
export function configLogoDuBloc(p: Props): ConfigLogo {
  const m = estMatiere(p.matiere) ? p.matiere : "liquide-metal";
  const paires: [string, string][] = [["", m]];
  if (str(p.source) === "texte") paires.push(["texte", str(p.texte) || "Presse"]);
  else paires.push(["src", str(p.source) || "./conference/ubs-logo.svg"]);
  if (str(p.preset)) paires.push(["presets", str(p.preset)]);
  for (const r of reglagesBlocLogo(m)) if (str(p[`${m}.${r.cle}`]) !== "") paires.push([r.cle, str(p[`${m}.${r.cle}`])]);
  if (str(p.fond) && p.fond !== "transparent") paires.push(["fond", str(p.fond)]);
  if (Number(p.vitesse) >= 0 && str(p.vitesse) !== "") paires.push(["vitesse", str(p.vitesse)]);
  if (str(p.survol) && p.survol !== "aucun") paires.push(["survol", str(p.survol)]);
  return lirePaires(paires);
}
/** Les valeurs du préréglage pour les trois réglages du bloc (le préréglage les réécrit, comme le couloir). */
function logoDuPreset(m: Matiere, preset: string): Props {
  const v = valeursDe(m, preset);
  const out: Props = {};
  for (const r of reglagesBlocLogo(m)) out[`${m}.${r.cle}`] = v[r.cle] as Value;
  return out;
}

def({
  type: "logo",
  label: "Logo",
  group: "Matière",
  glyph: "◈",
  desc: "Un logo en matière animée : métal liquide, fumée, chaleur, eau, verre cannelé, trames, lentille, papier",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "source", label: "Logo", type: "select", choices: LOGOS, group: "Logo" },
    { key: "texte", label: "Texte", type: "text", hint: "Rastérisé dans une police embarquée", group: "Logo", when: (p) => p.source === "texte" },
    { key: "nom", label: "Nom pour les lecteurs d'écran", type: "text", group: "Logo" },
    { key: "matiere", label: "Matière", type: "select", choices: MATIERES_NOMS.map((m) => [m, MATIERES[m].nom] as const), hint: "Repart des valeurs de la matière", group: "Matière" },
    ...MATIERES_NOMS.map(
      (m): Field => ({ key: `preset.${m}`, label: "Préréglage", type: "select", choices: Object.entries(MATIERES[m].presets).map(([k, v]) => [k, v.nom] as const), group: "Matière", when: (p) => p.matiere === m }),
    ),
    ...LOGO_CHAMPS,
    { key: "vitesse", label: "Vitesse", type: "range", min: 0, max: 3, step: 0.05, icon: ICONES.vitesse, group: "Mouvement" },
    { key: "survol", label: "Au survol", type: "segment", choices: c(["aucun", "Le pointeur ne change rien"], ["vitesse", "La vitesse suit le pointeur"], ["distorsion", "La distorsion suit le pointeur"]), icons: { aucun: '<circle cx="12" cy="12" r="8" /><path d="M6.5 6.5l11 11" />', vitesse: ICONES.vitesse, distorsion: ICONES.distorsion }, group: "Mouvement" },
    { key: "fond", label: "Fond du logo", type: "color", hint: "Vide : transparent, le papier de la page", group: "Mouvement" },
    { key: "cadre", label: "Proportion", type: "segment", choices: c(["16/9", "16 : 9"], ["4/3", "4 : 3"], ["1/1", "Carré"]), icons: { "16/9": '<rect x="2" y="6" width="20" height="12" rx="1" />', "4/3": '<rect x="3" y="4.5" width="18" height="15" rx="1" />', "1/1": '<rect x="4" y="4" width="16" height="16" rx="1" />' }, group: "Mouvement" },
  ],
  defaults: {
    kicker: "",
    title: "",
    source: "./conference/ubs-logo.svg",
    texte: "Presse",
    nom: "",
    matiere: "liquide-metal",
    preset: "chrome",
    // Chaque matière garde ses valeurs : changer de matière puis revenir ne perd rien.
    ...Object.fromEntries(MATIERES_NOMS.flatMap((m) => {
      const premier = Object.keys(MATIERES[m].presets)[0]!;
      return [[`preset.${m}`, premier], ...Object.entries(logoDuPreset(m, premier))];
    })),
    vitesse: 1,
    survol: "aucun",
    fond: "",
    cadre: "16/9",
    space: "normal",
  },
  adjust: (b, key) => {
    const p = b.props;
    const m = estMatiere(p.matiere) ? p.matiere : "liquide-metal";
    if (key === "matiere") {
      const premier = Object.keys(MATIERES[m].presets)[0]!;
      p.preset = premier;
      p[`preset.${m}`] = premier;
      Object.assign(p, logoDuPreset(m, premier));
    }
    if (key === `preset.${m}`) {
      p.preset = str(p[key]);
      Object.assign(p, logoDuPreset(m, str(p[key])));
    }
  },
  render: (b, ctx) => {
    const p = b.props;
    const cfg = configLogoDuBloc(p);
    const nom = str(p.nom) || (cfg.texte ? cfg.texte : (LOGOS.find(([k]) => k === p.source)?.[1] ?? "Logo"));
    const t = LOGO_TAILLES[str(p.source)];
    const repli = cfg.src ? `<img src="${esc(cfg.src)}"${t ? ` width="${t[0]}" height="${t[1]}"` : ""} alt="" />` : "";
    return `${open(b, ctx, "ps-logo")}
  <div class="ps-in">
    ${compHead(b, ctx)}
    <div class="ps-logo-cadre" ${attributsHtml(cfg)} role="img" aria-label="${esc(nom)}" style="aspect-ratio: ${esc(str(p.cadre) || "16/9")}">${repli}</div>
  </div>
</section>`;
  },
});

def({
  type: "projets",
  label: "Projets",
  group: "Image",
  glyph: "▤",
  desc: "Des cartes qui mènent chacune à sa page ; la photo et le titre y volent",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "cols", label: "Colonnes", type: "range", min: 1, max: 4, step: 1, group: "Mise en page" },
    { key: "ratio", label: "Proportion", type: "select", choices: RATIOS.filter(([k]) => k), group: "Mise en page" },
    { key: "hover", label: "Survol", type: "select", choices: HOVERS, group: "Effets GPU" },
    { key: "reveal", label: "Révélation", type: "select", choices: REVEALS, group: "Effets GPU" },
  ],
  defaults: { kicker: "Travaux", title: "Projets choisis", cols: 3, ratio: "4/5", hover: "deplacement", reveal: "", anchor: "travaux" },
  items: {
    label: "Projets",
    noun: "projet",
    min: 1,
    max: 12,
    fields: [
      { key: "src", label: "Photo", type: "image" },
      { key: "title", label: "Titre", type: "text" },
      { key: "text", label: "Texte", type: "text" },
      { key: "page", label: "Page du projet", type: "link", hint: "./ma-page.html : la photo et le titre y volent" },
      { key: "alt", label: "Texte alternatif", type: "text" },
    ],
    make: (i) => {
      const ph = PHOTOS[i % PHOTOS.length]!;
      return { src: ph.src, title: ph.title, text: "Une ligne sur le projet.", page: "", alt: ph.alt };
    },
  },
  defaultItems: () => [0, 1, 2].map((i) => ({ src: PHOTOS[i]!.src, title: PHOTOS[i]!.title, text: "Une ligne sur le projet.", page: "", alt: PHOTOS[i]!.alt })),
  render: (b, ctx) => {
    const p = b.props;
    const cards = (b.items ?? []).map((it, i) => {
      const id = flightId(it.src);
      const ph = photo(str(it.src));
      const fl = str(it.page) && id ? ` data-flight="${esc(id)}" data-flight-id="${esc(id)}"` : "";
      return `<li><a class="ps-proj" href="${esc(href(it.page, ctx))}"${fl}>
        <figure class="ps-fig ps-proj-fig" style="--ratio: ${esc(p.ratio)}"><img data-gl-img${attr("data-gl-hover", p.hover)}${attr("data-gl-reveal", p.reveal)} src="${esc(it.src)}"${ph ? ` width="${ph.w}" height="${ph.h}"` : ""} alt="${esc(it.alt)}" /></figure>
        <span class="ps-proj-meta" data-gl-text><span class="ps-proj-num">${String(i + 1).padStart(2, "0")}</span><span class="ps-proj-title"${fl ? ` data-flight-title="${esc(id)}"` : ""}${ed(ctx, "title", i)}>${esc(it.title)}</span>${str(it.text) ? `<span class="ps-proj-text"${ed(ctx, "text", i)}>${esc(it.text)}</span>` : ""}</span>
      </a></li>`;
    });
    return `${open(b, ctx, "ps-projets")}
  <div class="ps-in">
    ${kicker(b, ctx)}
    ${h2(b, ctx)}
    <ul class="ps-proj-grid" style="--cols: ${Number(p.cols) || 3}">
      ${cards.join("\n      ")}
    </ul>
  </div>
</section>`;
  },
});

def({
  type: "epingle",
  label: "Section épinglée",
  group: "Image",
  glyph: "⇣",
  desc: "La section reste à l'écran ; la photo grandit, les mots arrivent un à un",
  fields: [
    ...imageFields(),
    { key: "words", label: "Phrase", type: "text", group: "Contenu" },
    { key: "material", label: "Matière", type: "select", choices: MATERIALS, group: "Effets GPU" },
  ],
  defaults: { src: "./plates/alcatraz.jpg", alt: photo("./plates/alcatraz.jpg")!.alt, words: "Une section épinglée, une photo qui grandit.", material: "lentille", print: false, space: "aucun" },
  render: (b, ctx) => {
    const p = b.props;
    const words = str(p.words)
      .split(/\s+/)
      .filter(Boolean)
      .map((w, i) => `<span style="--i: ${i}">${esc(w)}</span>`)
      .join(" ");
    return `${open(b, ctx, "ps-pin", ' data-scroll="pin"')}
  <div class="ps-pin-stage">
    ${figure(p.src, p.alt, { material: p.material, cls: "ps-pin-fig", ctx })}
    ${words ? `<p class="ps-pin-words"${ed(ctx, "words")}>${words}</p>` : ""}
  </div>
</section>`;
  },
});

def({
  type: "bandeau",
  label: "Bandeau défilant",
  group: "Texte",
  glyph: "↔",
  desc: "Une ligne de mots qui défile sans fin",
  fields: [
    { key: "text", label: "Mots", type: "text", hint: "Séparés par des virgules", group: "Contenu" },
    { key: "speed", label: "Durée d'un tour", type: "range", min: 8, max: 80, step: 1, unit: "s", group: "Mouvement" },
    { key: "reverse", label: "Sens inverse", type: "toggle", group: "Mouvement" },
  ],
  defaults: { text: "Identité, Sites, Images, Mouvement, WebGPU", speed: 32, reverse: false, print: false, space: "serre" },
  render: (b, ctx) => {
    const p = b.props;
    const words = str(p.text)
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean);
    const run = words.map((w) => `<span class="ps-marquee-item">${esc(w)}</span>`).join("");
    return `${open(b, ctx, "ps-marquee", ` style="--speed: ${Number(p.speed) || 32}s"${flag("data-reverse", p.reverse)}`)}
  <p class="sr-only">${esc(words.join(", "))}</p>
  <div class="ps-marquee-track" aria-hidden="true">${run}${run}${run}${run}</div>
</section>`;
  },
});

def({
  type: "sommaire",
  label: "Sommaire en lettres",
  group: "Structure",
  glyph: "≡",
  desc: "Les sections de la page, titres découpés en lettres (pur CSS)",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "auto", label: "Liens automatiques", type: "toggle", hint: "Une entrée par section qui a une ancre et un titre", group: "Contenu" },
  ],
  defaults: { kicker: "Sommaire", auto: true, print: false },
  items: linkItem("entrée"),
  defaultItems: () => [],
  render: (b, ctx) => {
    const p = b.props;
    const links: Item[] = on(p.auto)
      ? ctx.doc.blocks.filter((x) => !x.hidden && str(x.props.anchor) && (str(x.props.title) || str(x.props.word))).map((x) => ({ label: str(x.props.title) || str(x.props.word), href: `#${str(x.props.anchor)}` }))
      : (b.items ?? []);
    return `${open(b, ctx, "ps-sommaire", "", "section")}
  <div class="ps-in">
    ${kicker(b, ctx)}
    <x-lettres label="${esc(str(p.kicker) || "Sommaire")}">
      ${links.map((l) => `<a href="${esc(href(l.href, ctx))}">${esc(l.label)}</a>`).join("\n      ")}
    </x-lettres>
  </div>
</section>`;
  },
});

def({
  type: "appel",
  label: "Appel à l'action",
  group: "Matière",
  glyph: "↗",
  desc: "Une phrase, un bouton — en flammes si l'on veut",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "area", group: "Contenu" },
    { key: "cta", label: "Bouton", type: "text", group: "Contenu" },
    { key: "ctaHref", label: "Adresse", type: "link", group: "Contenu" },
    { key: "fire", label: "Bouton en flammes", type: "toggle", group: "Effets GPU" },
    ...CHAMPS_FOND,
    { key: "kinetic", label: "Typo cinétique", type: "select", choices: KINETICS, group: "Effets GPU" },
    { key: "align", label: "Alignement", type: "select", choices: ALIGNS, group: "Mise en page" },
  ],
  defaults: { kicker: "Contact", title: "Un projet ? Parlons-en.", cta: "Écrire au studio", ctaHref: "mailto:bonjour@exemple.fr", fire: true, stage: "", fond: "", kinetic: "", align: "centre", anchor: "contact", space: "ample" },
  render: (b, ctx) => {
    const p = b.props;
    const btn = button(p.cta, p.ctaHref, true, ctx, "cta");
    return `${open(b, ctx, "ps-cta", attr("data-align", p.align === "centre" ? "centre" : "") + fondDe(p))}
  <div class="ps-in"${sousVoile(str(p.fond) ? "" : p.stage)}>
    ${kicker(b, ctx)}
    <h2 class="ps-display" data-size="l" data-gl-text${attr("data-gl-kinetic", p.kinetic)}${ed(ctx, "title")}>${esc(p.title).replace(/\n/g, "<br />")}</h2>
    ${btn ? `<div class="ps-actions">${on(p.fire) && !str(p.fond) ? `<span class="ps-fire" data-gl-stage="enveloppe">${btn}</span>` : btn}</div>` : ""}
  </div>
</section>`;
  },
});

def({
  type: "pied",
  label: "Pied de page",
  group: "Structure",
  glyph: "▁",
  desc: "Marque en très grand, liens, mentions",
  fields: [
    { key: "brand", label: "Marque", type: "text", group: "Contenu" },
    { key: "legal", label: "Mentions", type: "text", group: "Contenu" },
  ],
  defaults: { brand: "Atelier Nord", legal: "© 2026 Atelier Nord · Imprimé par le GPU, lisible sans lui.", print: false, space: "serre" },
  items: linkItem(),
  defaultItems: () => [
    { label: "Instagram", href: "#" },
    { label: "Journal", href: "#" },
    { label: "Mentions légales", href: "#" },
  ],
  render: (b, ctx) => {
    const p = b.props;
    return `${open(b, ctx, "ps-foot", "", "footer")}
  <div class="ps-in">
    <p class="ps-foot-brand" data-gl-text${ed(ctx, "brand")}>${esc(p.brand)}</p>
    <ul class="ps-foot-links">${(b.items ?? []).map((it, i) => `<li><a href="${esc(href(it.href, ctx))}"${ed(ctx, "label", i)}>${esc(it.label)}</a></li>`).join("")}</ul>
    ${str(p.legal) ? `<p class="ps-foot-legal"${ed(ctx, "legal")}>${esc(p.legal)}</p>` : ""}
  </div>
</footer>`;
  },
});

/* ───── Récits : src/presse/recit.ts, des scènes que le défilement raconte ───── */

const FLECHE = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}" /></svg>`;
/** Une photo de récit : dessinée par la page, demandée à l'approche, à la taille de sa place. */
const imgRecit = (it: Item, sizes: string) => {
  const ph = photo(str(it.src));
  return `<img src="${esc(it.src)}"${ph ? ` width="${ph.w}" height="${ph.h}"` : ""} sizes="${sizes}" alt="${esc(it.alt)}" loading="lazy" decoding="async" />`;
};
/** Un identifiant de page : l'ancre du bloc, sinon son identifiant. */
const cleBloc = (b: Block) => (str(b.props.anchor) || b.id).replace(/[^\w-]+/g, "-");
const lienOuTexte = (it: Item, ctx: RenderCtx, i: number) => {
  const mots = `<span${ed(ctx, "title", i)}>${esc(it.title)}</span>`;
  return str(it.page) ? `<a href="${esc(href(it.page, ctx))}">${mots}</a>` : mots;
};
const PHOTO_CHAMPS: Field[] = [{ key: "src", label: "Photo", type: "image" }, { key: "alt", label: "Texte alternatif", type: "text" }];
const LIEN_CHAMP: Field = { key: "page", label: "Page", type: "link", hint: "Vide : le titre n'est pas un lien" };

/** Les cinq pièces d'un plan : place « x y l h » en pour cent, mitoyennes. */
const PIECES: Item[] = [
  { title: "Séjour", note: "42 m²", piece: "0 0 46 62", porte: "bas 70" },
  { title: "Atelier", note: "24 m²", piece: "46 0 30 40", porte: "gauche 60" },
  { title: "Serre", note: "14 m²", piece: "76 0 24 62", porte: "bas 40" },
  { title: "Patio", note: "20 m²", piece: "0 62 58 38", porte: "droite 40" },
  { title: "Galerie", note: "31 m²", piece: "58 62 42 38", porte: "haut 25" },
];

def({
  type: "plan",
  label: "Plan qui se compose",
  group: "Image",
  glyph: "⌗",
  desc: "Un plan d'architecte : au défilement, ses murs deviennent une grille de photos",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "largeur", label: "Cote de largeur", type: "text", group: "Plan" },
    { key: "hauteur", label: "Cote de profondeur", type: "text", group: "Plan" },
    { key: "mur", label: "Épaisseur des murs", type: "range", min: 2, max: 16, step: 1, unit: "px", group: "Plan" },
  ],
  defaults: { kicker: "Plan", title: "Du plan à la page", largeur: "18,40 m", hauteur: "11,20 m", mur: 9, print: false, space: "aucun" },
  items: {
    label: "Pièces",
    noun: "pièce",
    min: 4,
    max: 5,
    fields: [
      { key: "title", label: "Nom", type: "text" },
      { key: "note", label: "Surface", type: "text" },
      ...PHOTO_CHAMPS,
      LIEN_CHAMP,
      { key: "piece", label: "Place dans le plan", type: "text", hint: "x y largeur hauteur, en % du plan" },
      { key: "porte", label: "Porte", type: "text", hint: "Côté (haut, bas, gauche, droite) et place en %" },
    ],
    make: (i) => ({ ...PIECES[i % PIECES.length]!, src: PHOTOS[i % PHOTOS.length]!.src, alt: PHOTOS[i % PHOTOS.length]!.alt, page: "" }),
  },
  defaultItems: () => PIECES.map((x, i) => ({ ...x, src: PHOTOS[i]!.src, alt: PHOTOS[i]!.alt, page: "" })),
  render: (b, ctx) => {
    const p = b.props;
    const pieces = (b.items ?? []).map((it, i) => {
      const porte = /^(haut|bas|gauche|droite)\s+(\d{1,3})$/.exec(str(it.porte).trim());
      return `<li data-recit-piece="${esc(it.piece)}">
        <p class="ps-plan-mots"><b>${lienOuTexte(it, ctx, i)}</b> <span class="ps-plan-note"${ed(ctx, "note", i)}>${esc(it.note)}</span></p>
        <figure class="ps-plan-photo">${imgRecit(it, i ? "(max-width: 760px) 50vw, 30vw" : "(max-width: 760px) 100vw, 42vw")}</figure>${porte ? `\n        <i class="ps-plan-porte" data-cote="${porte[1]}" style="--a: ${Math.min(85, Math.max(5, Number(porte[2])))}%"></i>` : ""}
      </li>`;
    });
    return `${open(b, ctx, "ps-plan", ` data-recit="plan" style="--mur: ${Number(p.mur) || 9}px"`)}
  <div class="ps-plan-cadre" data-recit-cadre>
    <div class="ps-plan-tete">
      ${kicker(b, ctx)}
      ${h2(b, ctx)}
    </div>
    <ul class="ps-plan-grille" data-recit-grille>
      ${pieces.join("\n      ")}
    </ul>
    <p class="ps-plan-cotes" aria-hidden="true"><span${ed(ctx, "largeur")}>${esc(p.largeur)}</span><span${ed(ctx, "hauteur")}>${esc(p.hauteur)}</span></p>
  </div>
</section>`;
  },
});

/** Des palettes franches ; l'encre et l'accent tiennent 4,5:1 sur le papier (contrôlé par model.test.ts). */
const TEINTES: Item[] = [
  { title: "Outremer", text: "Un bleu profond, celui de l'eau sans vent.", paper: "#14318c", ink: "#f5efe0", spot: "#ffc266", src: "./plates/lac.jpg" },
  { title: "Ocre", text: "Le sable à la dernière heure, ombres longues.", paper: "#e3a63c", ink: "#24140a", spot: "#7a1a0c", src: "./plates/dunes.jpg" },
  { title: "Garance", text: "Le rouge des azalées, posé contre la pierre.", paper: "#9c1f1f", ink: "#fbeee0", spot: "#ffd08a", src: "./plates/jardin.jpg" },
  { title: "Mousse", text: "Un vert sourd, entre l'herbe et l'ombre.", paper: "#24452f", ink: "#f1ecd8", spot: "#f2bf6a", src: "./plates/cerf.jpg" },
];

def({
  type: "teintes",
  label: "Diaporama de teintes",
  group: "Image",
  glyph: "◐",
  desc: "Un rail plein écran : chaque diapositive donne sa palette à toute la page",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", hint: "Aussi le nom du diaporama pour les lecteurs d'écran", group: "Contenu" },
    { key: "nuancier", label: "Nuancier et contraste", type: "toggle", hint: "Les trois couleurs et le contraste du texte", group: "Contenu" },
  ],
  defaults: { kicker: "Nuancier", title: "Les teintes", nuancier: true, print: false, space: "aucun" },
  items: {
    label: "Teintes",
    noun: "teinte",
    min: 2,
    max: 8,
    fields: [
      { key: "title", label: "Titre", type: "text" },
      { key: "text", label: "Texte", type: "area" },
      ...PHOTO_CHAMPS,
      LIEN_CHAMP,
      { key: "paper", label: "Papier", type: "color" },
      { key: "ink", label: "Encre", type: "color" },
      { key: "spot", label: "Accent", type: "color" },
    ],
    make: (i) => ({ ...TEINTES[i % TEINTES.length]!, alt: photo(str(TEINTES[i % TEINTES.length]!.src))!.alt, page: "" }),
  },
  defaultItems: () => TEINTES.map((t) => ({ ...t, alt: photo(str(t.src))!.alt, page: "" })),
  render: (b, ctx) => {
    const p = b.props;
    const cle = cleBloc(b);
    const items = b.items ?? [];
    const vues = items.map((it, i) => {
      const [papier, encre, accent] = [it.paper, it.ink, it.spot].map(str) as [string, string, string];
      const rapport = contrast(papier, encre).toFixed(1).replace(".", ",");
      return `<li class="ps-teinte" data-recit-teinte="${esc(`${papier} ${encre} ${accent}`)}" style="--i: ${i}; --t-papier: ${esc(papier)}; --t-encre: ${esc(encre)}; --t-accent: ${esc(accent)}">
          <figure class="ps-teinte-photo">${imgRecit(it, "(max-width: 760px) 90vw, 56vw")}</figure>
          <h3 class="ps-teinte-titre">${lienOuTexte(it, ctx, i)}</h3>
          <div class="ps-teinte-mots">
            <p${ed(ctx, "text", i)}>${esc(it.text)}</p>${on(p.nuancier) ? `
            <p class="ps-nuancier"><i style="background: ${esc(papier)}"></i><i style="background: ${esc(encre)}"></i><i style="background: ${esc(accent)}"></i> <span>${esc(papier)} · contraste ${rapport}:1</span></p>` : ""}
          </div>
        </li>`;
    });
    return `${open(b, ctx, "ps-teintes", ` data-recit="teintes" style="--n: ${Math.max(1, items.length - 1)}"`)}
  <div class="ps-teintes-tete">
    <div>${kicker(b, ctx).replace(" data-gl-text", "")}${h2(b, ctx).replace(" data-gl-text", "")}</div>
    <p class="ps-teintes-commandes">
      <span data-recit-compte>${items.length} teintes</span>
      <button type="button" data-rail-precedent="${esc(cle)}-rail" aria-label="Teinte précédente" hidden>${FLECHE("M15 5l-7 7 7 7")}</button>
      <button type="button" data-rail-suivant="${esc(cle)}-rail" aria-label="Teinte suivante" hidden>${FLECHE("M9 5l7 7-7 7")}</button>
    </p>
  </div>
  <div class="ps-teintes-rail" id="${esc(cle)}-rail" data-rail tabindex="0" role="group" aria-label="${esc(`${str(p.title) || "Teintes"} : flèches pour changer de teinte`)}">
    <ol data-rail-piste>
        ${vues.join("\n        ")}
    </ol>
  </div>
</section>`;
  },
});

/** Les zones de la colonne d'eau, par leur limite haute usuelle. */
const PALIERS: Item[] = [
  { title: "La surface", metres: 0, text: "Le jour entre en biais. Le rouge s'éteint le premier, dès les quinze premiers mètres.", page: "" },
  { title: "Zone crépusculaire", metres: 200, text: "Il reste trop peu de lumière pour les plantes. Au-dessus, la vie se nourrit du soleil ; ici, de ce qui en tombe.", page: "" },
  { title: "Zone de minuit", metres: 1000, text: "Plus aucun jour. La seule lumière est celle que les êtres vivants fabriquent.", page: "" },
  { title: "Plaine abyssale", metres: 4000, text: "Une eau à quelques degrés, un fond de vase fine, et une neige lente qui ne cesse jamais.", page: "" },
];

def({
  type: "descente",
  label: "Descente",
  group: "Matière",
  glyph: "≋",
  desc: "Des chapitres sous l'eau : la lumière baisse, une lampe suit le pointeur, une onde allume le plancton",
  fields: [
    { key: "title", label: "Titre", type: "text", hint: "Le nom de la scène pour les lecteurs d'écran", group: "Contenu" },
    { key: "jauge", label: "Profondeur et pression", type: "toggle", group: "Contenu" },
  ],
  defaults: { title: "La descente", jauge: true, print: false, space: "aucun" },
  items: {
    label: "Paliers",
    noun: "palier",
    min: 2,
    max: 8,
    fields: [
      { key: "title", label: "Titre", type: "text" },
      { key: "metres", label: "Profondeur", type: "range", min: 0, max: 11000, step: 50, unit: "m" },
      { key: "text", label: "Texte", type: "area" },
      LIEN_CHAMP,
    ],
    make: (i) => ({ ...PALIERS[i % PALIERS.length]! }),
  },
  defaultItems: () => PALIERS.map((x) => ({ ...x })),
  render: (b, ctx) => {
    const p = b.props;
    const cle = cleBloc(b);
    const items = b.items ?? [];
    const metres = (it: Item) => Math.max(0, Number(it.metres) || 0);
    const dire = (n: number) => (n ? `−${n.toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} m` : "0 m");
    return `${open(b, ctx, "ps-descente", ' data-recit="descente"')}
  <div class="ps-descente-fond" data-recit-fond aria-hidden="true"></div>
  <nav class="ps-descente-ancres" data-recit-ancres aria-label="Paliers">
    ${items.map((it, i) => `<a href="#${esc(cle)}-${i + 1}"><span>${esc(it.title)}</span> <b>${dire(metres(it))}</b></a>`).join("\n    ")}
  </nav>${on(p.jauge) ? '\n  <p class="ps-descente-jauge" data-recit-jauge aria-hidden="true"></p>' : ""}
  ${items.map((it, i) => `<article class="ps-palier" id="${esc(cle)}-${i + 1}" data-recit-palier="${metres(it)}">
    <p class="ps-palier-cote">${dire(metres(it))}</p>
    <h2${ed(ctx, "title", i)}>${esc(it.title)}</h2>
    <p class="ps-palier-texte"${ed(ctx, "text", i)}>${esc(it.text)}</p>${str(it.page) ? `\n    <p><a class="ps-palier-lien" href="${esc(href(it.page, ctx))}">Lire le chapitre<span class="sr-only"> : ${esc(it.title)}</span> <span aria-hidden="true">↗</span></a></p>` : ""}
  </article>`).join("\n  ")}
</section>`;
  },
});

const NOTICES: Item[] = [
  { title: "La vallée, vue du belvédère", annee: 1912, cat: "Terre", cote: "A 12", lieu: "72 22", src: "./plates/yosemite.jpg", text: "Tirage de repérage, annoté au dos." },
  { title: "Dunes, relevé d'automne", annee: 1926, cat: "Terre", cote: "A 31", lieu: "86 58", src: "./plates/dunes.jpg", text: "Une planche d'une série de quatre." },
  { title: "Mise en eau du barrage", annee: 1938, cat: "Eau", cote: "B 07", lieu: "46 44", src: "./plates/lac.jpg", text: "Prise depuis la rive est, avant la crue." },
  { title: "L'île et son phare", annee: 1951, cat: "Eau", cote: "B 19", lieu: "18 66", src: "./plates/alcatraz.jpg", text: "Vue du large, retirée en 1970." },
  { title: "Le pavillon de thé", annee: 1968, cat: "Jardin", cote: "C 02", lieu: "34 24", src: "./plates/jardin.jpg", text: "Relevé du jardin et inventaire des plantes." },
  { title: "Renoncule, planche 9", annee: 1984, cat: "Jardin", cote: "C 44", lieu: "60 78", src: "./plates/flower.jpg", text: "Herbier, spécimen photographié à plat." },
];

def({
  type: "fonds",
  label: "Fonds d'archives",
  group: "Composant",
  glyph: "⌖",
  desc: "Une carte et une frise fixes suivent la notice lue ; la liste se filtre sans script",
  fields: [
    { key: "kicker", label: "Surtitre", type: "text", group: "Contenu" },
    { key: "title", label: "Titre", type: "text", group: "Contenu" },
    { key: "graine", label: "Relief de la carte", type: "range", min: 1, max: 40, step: 1, hint: "Une carte inventée, une par valeur", group: "Carte" },
  ],
  defaults: { kicker: "Fonds", title: "Carte et notices", graine: 2, anchor: "fonds", print: false, space: "aucun" },
  items: {
    label: "Notices",
    noun: "notice",
    min: 2,
    max: 24,
    fields: [
      { key: "title", label: "Titre", type: "text" },
      { key: "annee", label: "Année", type: "range", min: 1800, max: 2030, step: 1 },
      { key: "cat", label: "Catégorie", type: "text", hint: "Six au plus : elles font les filtres" },
      { key: "cote", label: "Cote", type: "text" },
      { key: "lieu", label: "Place sur la carte", type: "text", hint: "x y, en %" },
      { key: "text", label: "Texte", type: "area" },
      ...PHOTO_CHAMPS,
      LIEN_CHAMP,
    ],
    make: (i) => ({ ...NOTICES[i % NOTICES.length]!, alt: photo(str(NOTICES[i % NOTICES.length]!.src))!.alt, page: "" }),
  },
  defaultItems: () => NOTICES.map((n) => ({ ...n, alt: photo(str(n.src))!.alt, page: "" })),
  render: (b, ctx) => {
    const p = b.props;
    const cle = cleBloc(b);
    // Dans l'ordre des années ; l'indice d'origine reste celui de l'éditeur.
    const items = (b.items ?? []).map((it, i) => ({ it, i, an: Number(it.annee) || 0 })).sort((x, y) => x.an - y.an);
    const cats = [...new Set(items.map(({ it }) => str(it.cat)).filter(Boolean))].slice(0, 6);
    const [debut, fin] = [Math.floor(Math.min(...items.map((x) => x.an)) / 10) * 10, Math.ceil((Math.max(...items.map((x) => x.an)) + 1) / 10) * 10];
    const t = (an: number) => ((an - debut) / Math.max(1, fin - debut)).toFixed(4);
    const lieu = (it: Item) => {
      const n = str(it.lieu).trim().split(/[\s,]+/).map(Number);
      return n.length === 2 && n.every((v) => v >= 0 && v <= 100) ? (n as [number, number]) : ([50, 50] as [number, number]);
    };
    const id = (i: number) => `${cle}-notice-${i + 1}`;
    const pas = fin - debut > 120 ? 50 : fin - debut > 50 ? 20 : 10;
    const decennies = Array.from({ length: Math.floor((fin - debut) / pas) + 1 }, (_, k) => debut + k * pas);
    return `${open(b, ctx, "ps-fonds", ' data-recit="fonds"')}
  <div class="ps-in">
    <header class="ps-fonds-tete">
      <div>${kicker(b, ctx)}${h2(b, ctx)}</div>
      <fieldset class="ps-filtres">
        <legend class="sr-only">Filtrer les notices</legend>
        <label><input type="radio" name="${esc(cle)}-filtre" value="tout" checked /> <span>Tout</span></label>
        ${cats.map((c, k) => `<label><input type="radio" name="${esc(cle)}-filtre" value="c${k}" /> <span>${esc(c)}</span></label>`).join("\n        ")}
        <output data-recit-compte>${items.length} notices</output>
      </fieldset>
    </header>
    <div class="ps-fonds-corps">
      <div class="ps-fonds-vue">
        <div class="ps-carte">
          <div class="ps-carte-plan" data-recit-carte>
            <svg viewBox="0 0 480 360" preserveAspectRatio="none" aria-hidden="true">${courbesDeNiveau(Number(p.graine) || 2).map((c) => `<path d="${c.d}"${c.maitresse ? ' class="est-maitresse"' : ""} />`).join("")}</svg>
            ${items.map(({ it, i, an }) => {
              const [x, y] = lieu(it);
              return `<a data-recit-lieu="${x} ${y}" data-cat="c${cats.indexOf(str(it.cat))}" href="#${esc(id(i))}" style="--x: ${x}%; --y: ${y}%"><span class="sr-only">${esc(it.title)}, </span><span>${an}</span></a>`;
            }).join("\n            ")}
          </div>
        </div>
        <div class="ps-frise" aria-hidden="true">
          ${decennies.map((d) => `<span style="--recit-t: ${t(d)}">${d}</span>`).join("")}
          ${items.map(({ an }) => `<i style="--recit-t: ${t(an)}"></i>`).join("")}
          <b data-recit-date></b>
        </div>
      </div>
      <div class="ps-notices">
        ${items.map(({ it, i, an }) => `<article class="ps-notice" id="${esc(id(i))}" data-recit-annee="${an}" data-cat="c${cats.indexOf(str(it.cat))}" style="--recit-t: ${t(an)}">
          <p class="ps-notice-an">${an}</p>
          <figure>${imgRecit(it, "(max-width: 860px) 90vw, 37vw")}</figure>
          <h3>${lienOuTexte(it, ctx, i)}</h3>
          <p class="ps-notice-texte"${ed(ctx, "text", i)}>${esc(it.text)}</p>
          <p class="ps-notice-cote">${esc([str(it.cat), str(it.cote) && `cote ${str(it.cote)}`].filter(Boolean).join(" · "))}</p>
        </article>`).join("\n        ")}
      </div>
    </div>
  </div>
</section>`;
  },
});

export const BLOCKS: Record<string, BlockDef> = Object.fromEntries(defs.map((d) => [d.type, d]));
export const BLOCK_LIST = defs;
export const GROUPS = ["Structure", "Texte", "Image", "Matière", "Composant"] as const;

/* ───────────────────────── Construction ───────────────────────── */

let seq = 0;
export const newId = (type: string) => `${type}-${Date.now().toString(36).slice(-4)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function makeBlock(type: string, props: Props = {}, items?: Item[]): Block {
  const d = BLOCKS[type];
  if (!d) throw new Error(`Créateur : bloc inconnu « ${type} »`);
  const b: Block = { id: newId(type), type, props: { ...d.defaults, ...props } };
  if (d.items) b.items = items ?? d.defaultItems?.() ?? [];
  return b;
}

export const DEFAULT_PAGE: Page = {
  title: "Atelier Nord",
  description: "Un site imprimé par le GPU, fait avec le Créateur de Presse.",
  lang: "fr",
  palette: "papier",
  paper: "#efeee8",
  ink: "#121212",
  spot: "#c8321c",
  type: "grotesque",
  look: "papier",
  transition: "buvard",
  effects: ["loupe", "bloom", "grain"],
  motion: "normal",
  canvasUi: "aucun",
  cursor: true,
  scroll: true,
  intro: true,
  width: "normale",
  radius: 10,
};

/** Une adresse de page : minuscules, sans accents, tirets. */
export const slugify = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "page";
/** Une adresse libre parmi celles du site. */
export function uniqueSlug(site: Site, want: string, except?: string) {
  const base = slugify(want);
  let s = base;
  for (let i = 2; site.pages.some((p) => p.slug === s && p.id !== except); i++) s = `${base}-${i}`;
  return s;
}
export const makePage = (title: string, slug: string, blocks: Block[] = []): SitePage => ({ id: newId("page"), slug, title, blocks });

/** Compte les liens rendus vers cette page depuis les autres pages du site. */
export function compterLiensEntrants(site: Site, page: SitePage) {
  let total = 0;
  const releverLien = (adresse: string) => {
    if (adressePage.exec(adresse)?.[2] === page.slug) total++;
  };
  for (const doc of site.pages) {
    if (doc.id === page.id) continue;
    for (const bloc of doc.blocks) {
      if (!bloc.hidden) BLOCKS[bloc.type]?.render(bloc, { site, doc, preview: false, releverLien });
    }
  }
  return total;
}

/** Réécrit les adresses dans les champs de lien des blocs et de leurs éléments. */
function actualiserLiens(blocs: Block[], modifier: (adresse: string) => string | undefined) {
  const actualiser = (valeurs: Props, champs: Field[]) => {
    for (const { key, type } of champs) {
      if (type !== "link") continue;
      const adresse = modifier(str(valeurs[key]));
      if (adresse !== undefined) valeurs[key] = adresse;
    }
  };
  for (const b of blocs) {
    const d = BLOCKS[b.type];
    if (!d) continue;
    actualiser(b.props, d.fields);
    if (d.items) for (const it of b.items ?? []) actualiser(it, d.items.fields);
  }
}

/** Met à jour les champs de lien qui ciblent l'ancien fichier de la page. */
export function renommerAdressePage(site: Site, page: SitePage, slug: string) {
  const ancienne = page.slug;
  page.slug = slug;
  for (const p of site.pages) actualiserLiens(p.blocks, (adresse) => {
    const m = adressePage.exec(adresse);
    if (m?.[2] === ancienne) return `${m[1] ?? ""}${slug}.html${m[3] ?? ""}${m[4] ?? ""}`;
  });
}

/** Prépare une copie indépendante et y redirige les liens explicites vers ses sections. */
export function copierPage(site: Site, source: SitePage): SitePage {
  const blocs = structuredClone(source.blocks);
  const copie = makePage(
    `${source.title} (copie)`,
    uniqueSlug(site, source.slug === "index" ? "accueil-copie" : `${source.slug}-copie`),
    blocs,
  );
  const ancres = new Set<string>();
  for (const bloc of blocs) {
    bloc.id = newId(bloc.type);
    const ancre = str(bloc.props.anchor);
    if (ancre && !bloc.hidden && BLOCKS[bloc.type]?.fields.some((champ) => champ.key === "anchor")) ancres.add(ancre);
  }
  actualiserLiens(blocs, (adresse) => {
    const m = adressePage.exec(adresse);
    if (m?.[2] !== source.slug || !m[4]) return;
    const fragment = m[4].slice(1);
    let ancre = fragment;
    try {
      ancre = decodeURIComponent(fragment);
    } catch {
      // Un fragment mal encodé peut encore correspondre littéralement à l'identifiant.
    }
    if (ancres.has(fragment) || ancres.has(ancre)) return `${m[1] ?? ""}${fileOf(copie)}${m[3] ?? ""}${m[4]}`;
  });
  return copie;
}

function normalizeBlocks(raw: unknown): Block[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((b): b is Block => !!b && typeof b === "object" && typeof (b as Block).type === "string" && !!BLOCKS[(b as Block).type])
    .map((b) => {
      const d = BLOCKS[b.type]!;
      const out: Block = { id: typeof b.id === "string" && b.id ? b.id : newId(b.type), type: b.type, props: { ...d.defaults, ...(b.props ?? {}) } };
      if (d.items) out.items = Array.isArray(b.items) ? b.items.map((it) => ({ ...it })) : (d.defaultItems?.() ?? []);
      if (b.hidden) out.hidden = true;
      return out;
    });
}

/** Reconnaît la structure d'un projet exporté avant de compléter les données anciennes. */
export function lireProjet(texte: string): Site {
  const brut = JSON.parse(texte) as { pages?: unknown; blocks?: unknown } | null;
  const pages = brut?.pages;
  const projetValide = pages === undefined
    ? Array.isArray(brut?.blocks)
    : Array.isArray(pages) && pages.length > 0 && pages.every((p) => Array.isArray(p?.blocks));
  if (!projetValide) throw new Error("Ce fichier n'est pas un projet du Créateur");
  return normalize(brut);
}

/**
 * Un site réparé : champs manquants remis à leur valeur par défaut, blocs inconnus écartés, identifiants et adresses
 * uniques, accueil en tête (import d'un JSON). Un site d'une version précédente (une seule liste de blocs) devient un
 * site d'une page.
 */
export function normalize(raw: unknown): Site {
  const r = (raw ?? {}) as Partial<Site> & { blocks?: unknown };
  const page = { ...DEFAULT_PAGE, ...(r.page ?? {}) } as Page;
  if (!Array.isArray(page.effects)) page.effects = [...DEFAULT_PAGE.effects];
  const rawPages: Partial<SitePage>[] = Array.isArray(r.pages) && r.pages.length ? r.pages : [{ slug: "index", title: page.title, blocks: r.blocks as Block[] }];
  const site: Site = { v: 2, name: typeof r.name === "string" && r.name ? r.name : page.title, page, pages: [] };
  for (const rp of rawPages) {
    if (!rp || typeof rp !== "object") continue;
    const title = typeof rp.title === "string" && rp.title ? rp.title : "Page";
    const p = makePage(title, "", normalizeBlocks(rp.blocks));
    if (typeof rp.id === "string" && rp.id && !site.pages.some((x) => x.id === rp.id)) p.id = rp.id;
    p.slug = uniqueSlug(site, typeof rp.slug === "string" && rp.slug ? rp.slug : title, p.id);
    site.pages.push(p);
  }
  if (!site.pages.length) site.pages.push(makePage(page.title, "index"));
  // L'accueil : la page « index », sinon la première, en tête.
  const home = site.pages.findIndex((p) => p.slug === "index");
  if (home < 0) site.pages[0]!.slug = "index";
  else if (home > 0) site.pages.unshift(...site.pages.splice(home, 1));
  // Identifiants de blocs uniques dans tout le site (un JSON édité à la main peut en dupliquer).
  const seen = new Set<string>();
  for (const p of site.pages)
    for (const b of p.blocks) {
      if (seen.has(b.id)) b.id = newId(b.type);
      seen.add(b.id);
    }
  return site;
}

/* ───────────────────────── Compilation ───────────────────────── */

/** Couleurs de la page : palette nommée, ou couleurs libres. */
export function colors(page: Page) {
  const pal = PALETTES[page.palette];
  const libre = !pal || page.palette === "libre";
  const paper = libre ? page.paper : pal.paper;
  const ink = libre ? page.ink : pal.ink;
  const spot = libre ? page.spot : pal.spot;
  const dark = libre ? luminance(paper) < 0.4 : !!pal.dark;
  return { paper, ink, spot, dark };
}
export function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = Number.parseInt(m[1]!, 16);
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
/** Contraste WCAG entre deux couleurs (1 à 21). */
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

/** Le contraste qu'un texte courant doit tenir (WCAG AA). */
export const CONTRASTE_LISIBLE = 4.5;
export interface CouleurIllisible {
  /** Le bloc et l'élément qui portent la couleur ; absents pour les couleurs du site. */
  bloc?: string;
  item?: number;
  cle: "ink" | "spot";
  ratio: number;
  /** La couleur lisible la plus proche : même teinte, plus claire ou plus foncée. */
  mieux: string;
}
/** L'encre et l'accent s'écrivent tous deux sur le papier : ceux qui ne s'y lisent pas. */
export function illisiblesDe(c: { paper: Value; ink: Value; spot: Value }): CouleurIllisible[] {
  const papier = String(c.paper);
  const out: CouleurIllisible[] = [];
  for (const cle of ["ink", "spot"] as const) {
    const ratio = contrast(papier, String(c[cle]));
    if (ratio >= CONTRASTE_LISIBLE || ![papier, String(c[cle])].every((x) => /^#[0-9a-f]{6}$/i.test(x))) continue;
    const ok = (x: string) => versOklch(rvbDeHex(x));
    out.push({ cle, ratio, mieux: hex(ajusterContraste(ok(String(c[cle])), [ok(papier)], CONTRASTE_LISIBLE).couleur) });
  }
  return out;
}
const teintesDe = (blocs: Block[]) => blocs.filter((b) => b.type === "teintes" && !b.hidden);
/** Toutes les couleurs illisibles d'un site : les siennes, puis celles de ses diaporamas de teintes visibles. */
export const illisibles = (site: Site): CouleurIllisible[] => [
  ...illisiblesDe(colors(site.page)),
  ...site.pages.flatMap((p) => teintesDe(p.blocks).flatMap((b) => (b.items ?? []).flatMap((it, item) => illisiblesDe(it as { paper: Value; ink: Value; spot: Value }).map((x) => ({ ...x, bloc: b.id, item }))))),
];
/** Pose les couleurs proposées. */
export function corrigerIllisibles(site: Site, liste: CouleurIllisible[]) {
  for (const x of liste) {
    const cible = x.bloc ? site.pages.flatMap((p) => p.blocks).find((b) => b.id === x.bloc)?.items?.[x.item!] : site.page;
    if (cible) (cible as Item)[x.cle] = x.mieux;
  }
}
/** La part d'encre de `--ink-soft` dans le kit (src/presse/sections.css). */
const PART_ENCRE = 74;
/** La part d'encre du texte secondaire : celle du kit, ou ce qu'il faut pour qu'il se lise sur chaque papier. */
function partEncreDouce(palettes: { paper: string; ink: string }[]) {
  const canaux = (h: string) => rvbDeHex(h).map((v) => v * 255);
  const melange = (p: { paper: string; ink: string }, part: number) => {
    const [a, b] = [canaux(p.ink), canaux(p.paper)];
    return "#" + a.map((v, i) => Math.round((v * part + b[i]! * (100 - part)) / 100).toString(16).padStart(2, "0")).join("");
  };
  let part = PART_ENCRE;
  for (const p of palettes) {
    if (![p.paper, p.ink].every((x) => /^#[0-9a-f]{6}$/i.test(x)) || contrast(p.paper, p.ink) < CONTRASTE_LISIBLE) continue;
    while (part < 100 && contrast(p.paper, melange(p, part)) < CONTRASTE_LISIBLE) part++;
  }
  return part;
}

/** Les attributs de <html> qui règlent le moteur et le kit. */
export function htmlAttrs(page: Page, o: { preview?: boolean } = {}): Record<string, string> {
  const col = colors(page);
  const a: Record<string, string> = {
    lang: page.lang || "fr",
    "data-presse-look": page.look,
    "data-presse-transition": page.transition,
    "data-presse-effects": page.effects.join(" "),
    "data-presse-motion": page.motion,
    "data-ps-type": page.type,
  };
  if (page.canvasUi && page.canvasUi !== "aucun") a["data-presse-canvas-ui"] = page.canvasUi;
  if (page.scroll) a["data-presse-scroll"] = "doux";
  if (page.cursor) a["data-presse-cursor"] = "";
  if (page.intro && !o.preview) a["data-presse-intro"] = col.paper;
  if (col.dark) a["data-ps-dark"] = "";
  return a;
}
/** Les jetons CSS de :root. `blocs` : ceux de la page, dont les diaporamas de teintes changent la palette. */
export function rootCss(page: Page, blocs: Block[] = []) {
  const col = colors(page);
  const part = partEncreDouce([col, ...teintesDe(blocs).flatMap((b) => (b.items ?? []).map((it) => ({ paper: str(it.paper), ink: str(it.ink) })))]);
  const douce = part > PART_ENCRE ? ` --ink-soft: color-mix(in srgb, var(--ink) ${part}%, var(--paper));` : "";
  return `:root { --paper: ${col.paper}; --ink: ${col.ink}; --spot: ${col.spot};${douce} --ps-max: ${WIDTH_PX[page.width] ?? WIDTH_PX.normale}; --ps-radius: ${Math.max(0, Number(page.radius) || 0)}px; }`;
}

export function renderBlock(b: Block, site: Site, doc: SitePage, preview = false) {
  const d = BLOCKS[b.type];
  if (!d) return "";
  return d.render(b, { preview, site, doc });
}
export const renderBody = (site: Site, doc: SitePage, preview = false) =>
  doc.blocks
    .filter((b) => !b.hidden)
    .map((b) => renderBlock(b, site, doc, preview))
    .join("\n\n");

/** Le titre de document d'une page : celui du site à l'accueil, « page — site » ailleurs. */
export const docTitle = (site: Site, doc: SitePage) => (doc.slug === "index" ? site.page.title : `${doc.title} — ${site.page.title}`);
/** Le nom du fichier d'une page. */
export const fileOf = (doc: SitePage) => `${doc.slug}.html`;

/** La navigation en tête et le pied en fin restent hors de <main> (repères de page). */
export function splitLandmarks(blocks: Block[]) {
  const shown = blocks.filter((b) => !b.hidden);
  let a0 = 0;
  while (a0 < shown.length && shown[a0]!.type === "nav") a0++;
  let a1 = shown.length;
  while (a1 > a0 && shown[a1 - 1]!.type === "pied") a1--;
  return { head: shown.slice(0, a0), main: shown.slice(a0, a1), foot: shown.slice(a1) };
}

/**
 * Une page source complète, à poser à la racine d'un projet Presse (à côté de index.html) : `npm run build` la déroule,
 * prépare ses images, en fait l'atlas des titres. `entry` : le module du kit (par défaut celui du projet).
 */
export function compileSite(site: Site, doc: SitePage = site.pages[0]!, o: { entry?: string } = {}) {
  const page = site.page;
  const attrs = Object.entries(htmlAttrs(page))
    .map(([k, v]) => (v === "" ? ` ${k}` : ` ${k}="${esc(v)}"`))
    .join("");
  const parts = splitLandmarks(doc.blocks);
  const part = (bs: Block[], pad: string) =>
    bs
      .map((b) => renderBlock(b, site, doc))
      .join("\n\n")
      .split("\n")
      .map((l) => (l ? pad + l : l))
      .join("\n");
  const head = part(parts.head, "    ");
  const main = part(parts.main, "      ");
  const foot = part(parts.foot, "    ");
  return `<!doctype html>
<html${attrs}>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(docTitle(site, doc))}</title>
    <meta name="description" content="${esc(page.description)}" />
    <meta name="generator" content="Presse — Créateur" />
    <style>
      ${rootCss(page)}
    </style>
    <script type="module" src="${esc(o.entry ?? "/src/presse/site.ts")}"></script>
  </head>
  <body class="ps">
${head ? head + "\n" : ""}    <main>
${main}
    </main>
${foot ? foot + "\n" : ""}  </body>
</html>
`;
}
