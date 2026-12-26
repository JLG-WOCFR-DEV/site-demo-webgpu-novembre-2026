/**
 * Presse — composants : le déroulé des balises <x-nom> en HTML (feuille de route A2).
 *
 * Isomorphe : le même code tourne à la construction (presse/build/plugin.ts, enfants lus par node-html-parser) et dans
 * le navigateur (le Créateur déroule ses blocs à chaud, enfants lus par le DOM). D'où l'interface minimale `El`, que
 * les deux satisfont, et un contexte dont tout ce qui touche au disque est facultatif.
 *
 * La page arrive complète et lisible sans JavaScript, avec ses attributs data-gl-* et data-presse-component ; le
 * comportement (WebGPU, glisser, routeur) est chargé ensuite, à la demande, par src/presse/components.ts.
 *
 * Chaque composant est une fonction pure (attributs, enfants) → HTML. Ce qui peut être calculé ici l'est : découpage
 * des titres en lettres, ordre d'apparition, liste d'accès clavier.
 */
import { ATTRS } from "../components/orbite/params.ts";

/** Ce que les composants lisent d'un enfant : un élément de node-html-parser ou du DOM. */
export interface El {
  tagName: string;
  getAttribute(name: string): string | null | undefined;
  querySelector(sel: string): El | null;
  querySelectorAll(sel: string): Iterable<El>;
  textContent?: string | null;
  toString(): string;
  outerHTML?: string;
}
export type Manifest = Record<string, { w: number; h: number; widths: number[]; base: string; palette?: string[] }>;
export type RenderCtx = {
  /** Lire un fragment (x-include). Absent dans le navigateur. */
  read?: (path: string) => string;
  /** Manifeste de la chaîne d'images (public/img/manifest.json). */
  manifest?: () => Manifest;
  /** Poids lisible d'un fichier de public/ (« 84 Ko »). */
  size?: (file: string) => string;
};
export type Render = (attrs: Record<string, string>, children: El[], ctx: RenderCtx) => string;
const all = (el: El, sel: string) => [...el.querySelectorAll(sel)];
const text = (el: El) => (el.textContent ?? "").toString();

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const imgs = (children: El[]) => children.flatMap((c) => (c.tagName === "IMG" ? [c] : all(c, "img")));
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).slice(0, 6);
};
/** Dimensions recopiées si l'auteur les a données (sinon la chaîne d'images les pose). */
const dims = (im: El) => ["width", "height"].map((k) => (im.getAttribute(k) ? ` ${k}="${esc(im.getAttribute(k)!)}"` : "")).join("");
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Titre coupé en lettres, à la construction : chaque mot reste insécable, chaque lettre garde son rang. */
export function letters(text: string, row = 0) {
  let i = 0;
  const words = text.split(/(\s+)/).map((tok) => {
    if (!tok) return "";
    if (/^\s+$/.test(tok)) {
      i += tok.length;
      return " ";
    }
    const chars = [...tok]
      .map((ch) => `<span class="ltr"><span style="--i:${i++}" data-c="${esc(ch)}">${esc(ch)}</span></span>`)
      .join("");
    return `<span class="xl-mot">${chars}</span>`;
  });
  return `<span class="sr-only">${esc(text)}</span><span class="ltrs" aria-hidden="true" style="--row-i:${row}">${words.join("")}</span>`;
}

/**
 * Liens vers la même photo sur d'autres pages : pages="Le mur=./grille.html|La galerie=./galerie.html"
 * (ou, pour un seul lien, page="./grille.html" page-label="…"). La photo y passe (src/presse/flight.ts).
 */
const pages = (a: Record<string, string>, label: string): [string, string][] => {
  const out: [string, string][] = a.page ? [[a["page-label"] ?? label, a.page]] : [];
  for (const p of (a.pages ?? "").split("|")) {
    const i = p.indexOf("=");
    if (i > 0) out.push([p.slice(0, i).trim(), p.slice(i + 1).trim()]);
  }
  return out;
};

/**
 * <x-liquide filters="eau:L'eau|terre:La terre" link="./grille.html?photo={id}" frame>
 *   <img src="…" alt="…" data-cat="eau" data-caption="Le pont" data-id="pont">
 *
 * Avec link et data-id, la légende devient un lien et la photo vole jusqu'à
 * la page visée (src/presse/flight.ts). Avec frame, la grille est posée dans un
 * cadre qu'on redimensionne (poignée, largeurs types, balayage, Grid ou Flex).
 * </x-liquide>
 */
const liquide: Render = (a, children) => {
  const items = imgs(children);
  const filters = (a.filters ?? "")
    .split("|")
    .map((f) => f.split(":"))
    .filter((f) => f[0] && f[1]);
  // Nom du groupe de boutons radio : stable d'une construction à l'autre.
  const name = `lq-filter-${hash(items.map((i) => i.getAttribute("src") ?? "").join("|") + (a.filters ?? ""))}`;
  const chips = filters.length
    ? `<fieldset class="lq-chips"><legend class="lq-legend">Filtrer</legend>
        <label><input type="radio" name="${name}" value="tout" checked /> Tout</label>
        ${filters.map(([v, l]) => `<label><input type="radio" name="${name}" value="${esc(v!)}" /> ${esc(l!)}</label>`).join("\n")}
      </fieldset>`
    : "";
  const cards = items
    .map((im) => {
      const cap = im.getAttribute("data-caption") ?? "";
      const id = im.getAttribute("data-id");
      const href = id && a.link ? a.link.replace("{id}", encodeURIComponent(id)) : "";
      const capHtml = cap ? (href ? `<a class="lq-cap" href="${esc(href)}" data-flight="${esc(id!)}" data-flight-title="${esc(id!)}">${esc(cap)}</a>` : `<p class="lq-cap">${esc(cap)}</p>`) : "";
      return `<li class="lq-card" data-cat="${esc(im.getAttribute("data-cat") ?? "")}"${id ? ` data-flight-id="${esc(id)}"` : ""} tabindex="0"><img class="lq-img" src="${esc(im.getAttribute("src") ?? "")}"${dims(im)} sizes="${esc(a.sizes ?? "(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 340px")}" alt="${esc(im.getAttribute("alt") ?? "")}" />${capHtml}</li>`;
    })
    .join("\n");
  const grid = `<ul class="lq-grid" aria-label="${esc(a.label ?? "Photos, réordonnables : glisser, ou Alt + flèches au clavier")}">
${cards}
  </ul>`;
  // Le cadre : une largeur qu'on tire, pour voir la grille se recomposer sans toucher à la fenêtre.
  // La barre reste cachée tant que le script ne l'a pas branchée (sans lui, elle ne ferait rien).
  const frameBar = `<div class="lq-frame-bar" data-lq-frame-bar hidden>
    <div class="lq-sizes" role="group" aria-label="Largeur du cadre">
      <span class="lq-legend" aria-hidden="true">Cadre</span>
      <button type="button" class="lq-size" data-w="390" aria-pressed="false">Téléphone</button>
      <button type="button" class="lq-size" data-w="820" aria-pressed="false">Tablette</button>
      <button type="button" class="lq-size" data-w="1280" aria-pressed="false">Portable</button>
      <button type="button" class="lq-size" data-w="" aria-pressed="true">Pleine largeur</button>
    </div>
    <div class="lq-sizes" role="group" aria-label="Mise en page">
      <button type="button" class="lq-size" data-layout="grid" aria-pressed="true">Grid</button>
      <button type="button" class="lq-size" data-layout="flex" aria-pressed="false">Flex</button>
    </div>
    <button type="button" class="lq-btn" data-lq-sweep aria-pressed="false">Balayer</button>
    <label class="lq-range"><span>Balayage</span><input type="range" name="sweep" min="8" max="60" step="1" value="24" aria-label="Durée d'un aller-retour du balayage" /><output>24 s</output></label>
    <label class="lq-range"><span>Écart</span><input type="range" name="gap" min="0" max="64" step="1" value="20" aria-label="Écart entre les colonnes" /><output>auto</output></label>
    <output class="lq-size-out" data-lq-size></output>
  </div>`;
  return `<div class="x-liquide" data-presse-component="liquide"${a.full !== undefined ? " data-full" : ""}>
  <canvas class="lq-gl" aria-hidden="true"></canvas>
  <div class="lq-tools">
    ${chips}
    <button type="button" class="lq-btn" data-lq-shuffle>Mélanger</button>
    <label class="lq-range"><span>Fusion</span><input type="range" name="fusion" min="0" max="2.5" step="0.05" value="1" /></label>
    <label class="lq-range"><span>Réfraction</span><input type="range" name="refraction" min="0" max="2.5" step="0.05" value="1" /></label>
    <p class="lq-status" data-lq-status role="status"></p>
  </div>
  ${a.frame !== undefined ? `<div class="lq-frame" data-lq-frame>${frameBar}<div class="lq-stage" data-lq-stage>${grid}
    <div class="lq-handle" data-lq-handle hidden role="slider" tabindex="0" aria-label="Largeur du cadre" aria-orientation="horizontal"><span class="lq-grip" aria-hidden="true"></span></div>
  </div></div>` : grid}
  <p class="sr-only" aria-live="polite" data-lq-live></p>
</div>`;
};

/**
 * <x-grille label="Photos" view="grille|canevas" canvas="false" drop="false" page="./grille.html">
 *
 * page : sur la page d'une photo, un lien vers la même photo sur une autre
 * page (le mur entier) ; l'image y vole (src/presse/flight.ts).
 *   <img src="…" alt="…" data-title="Le pont" data-body="…">
 * </x-grille>
 */
const grille: Render = (a, children) => {
  const items = imgs(children).map((im) => {
    const title = im.getAttribute("data-title") ?? im.getAttribute("alt") ?? "";
    return { id: im.getAttribute("data-id") ?? slug(title), title, body: im.getAttribute("data-body") ?? "", src: im.getAttribute("src") ?? "", alt: im.getAttribute("alt") ?? "", aspect: im.getAttribute("data-aspect") ?? "" };
  });
  const param = a.param ?? "photo";
  // Plein écran, la page d'une photo est la page : son titre est un h1.
  const hTag = a.full !== undefined ? "h1" : "h2";
  // Vue de départ : le mur infini, ou le canevas (les photos posées en piles).
  const view = a.view === "canevas" ? "canevas" : "grille";
  return `<section class="x-grille" data-presse-component="grille" data-param="${esc(param)}" data-view="${view}"${a.variety !== undefined ? ` data-variety="${esc(a.variety)}"` : ""}${a.full !== undefined ? " data-full" : ""} tabindex="0" aria-label="${esc(a.label ?? "Mur de photos : flèches pour le parcourir")}">
  <canvas class="gr-gl" aria-hidden="true"></canvas>
  <p class="gr-head">${a.kicker ? `<span class="gr-kicker">${esc(a.kicker)}</span>` : ""}<span class="gr-hint" data-gr-hint>${esc(a.hint ?? (a.full !== undefined ? "Tirez le mur, pincez pour zoomer. Cliquez une photo pour l'ouvrir." : "Tirez le mur de côté. Cliquez une photo pour l'ouvrir."))}</span><span class="gr-tools"><span class="gr-zoom"><button type="button" data-gr-zoom="-1" aria-label="Dézoomer">−</button><button type="button" data-gr-zoom="1" aria-label="Zoomer">+</button></span>${a.canvas === "false" ? "" : `<span class="gr-views" role="group" aria-label="Vue"><button type="button" data-gr-view="grille" aria-pressed="${view === "grille"}">Grille</button><button type="button" data-gr-view="canevas" aria-pressed="${view === "canevas"}">Canevas</button></span><button type="button" class="gr-tidy" data-gr-tidy>Ranger</button>`}${a.drop === "false" ? "" : `<label class="gr-add">Ajouter<span class="gr-long"> des photos</span><input type="file" accept="image/*" multiple data-gr-add /></label>`}</span>${grilleKeys(a.full !== undefined, a.canvas !== "false")}</p>
  <div class="gr-drop" aria-hidden="true"><span>Déposez vos photos sur le mur</span></div>
  <nav class="gr-index" aria-label="Photos"><ol>
${items
  .map((p, i) => {
    // L'ancre ne vise que la fiche du <noscript> : quand JavaScript marche, elle ne désigne rien.
    const ancre = esc(`${param}-${p.id}`);
    const cadre = /^\s*([\d.]+)\s*[:/]\s*([\d.]+)\s*$/.exec(p.aspect);
    return `    <li${cadre ? ` style="--cadre:${cadre[1]}/${cadre[2]}"` : ""}><a id="${ancre}-mur" href="?${esc(param)}=${esc(p.id)}#${ancre}" data-photo="${esc(p.id)}"><span>${esc(p.title)}</span><img src="${esc(p.src)}" data-photo="${esc(p.id)}" data-title="${esc(p.title)}" data-body="${esc(p.body)}"${p.aspect ? ` data-aspect="${esc(p.aspect)}"` : ""} alt="${esc(p.alt)}" loading="lazy" sizes="(max-width: 760px) 60vw, 340px" /></a><noscript><article class="gr-fiche" id="${ancre}">
      <img src="${esc(p.src)}" alt="" loading="lazy" sizes="(max-width: 760px) 100vw, 60vw" />
      <div class="gr-text"><p class="gr-num">${[i + 1, items.length].map((n) => String(n).padStart(2, "0")).join(" / ")}</p><${hTag} class="gr-title">${esc(p.title)}</${hTag}><p class="gr-body">${esc(p.body)}</p><p class="gr-alt">${esc(p.alt)}</p><p class="gr-actions"><a class="gr-back" href="#${ancre}-mur">← ${esc(a.back ?? "Le mur")}</a></p></div>
    </article></noscript></li>`;
  })
  .join("\n")}
  </ol></nav>
  <article class="gr-detail" data-gr-detail hidden>
    <div class="gr-hero" data-gr-hero></div>
    <div class="gr-text">
      <p class="gr-num" data-gr-num></p>
      <${hTag} class="gr-title" data-gr-title></${hTag}>
      <p class="gr-body" data-gr-body></p>
      <p class="gr-alt" data-gr-alt></p>
      <p class="gr-actions"><a class="gr-back" href="?" data-gr-back>← ${esc(a.back ?? "Le mur")}</a>${pages(a, "Sur le mur entier").map(([l, u]) => `<a class="gr-wide" href="${esc(u)}" data-gr-wide data-page="${esc(u)}">${esc(l)} ↗</a>`).join("")}<button type="button" class="gr-remove" data-gr-remove hidden>Retirer du mur</button></p>
    </div>
  </article>
  <p class="sr-only" aria-live="polite" data-gr-live></p>
</section>`;
};

/**
 * <x-lettres label="Sommaire">
 *   <a href="#un">Premier chapitre</a> …
 * </x-lettres>
 * Pas de JavaScript : les lettres sont découpées ici, le reste est du CSS.
 */
const lettres: Render = (a, children) => {
  const links = children.flatMap((c) => (c.tagName === "A" ? [c] : all(c, "a")));
  return `<nav class="x-lettres" aria-label="${esc(a.label ?? "Sommaire")}"><ol>
${links
  .map(
    (l, i) =>
      `  <li><a href="${esc(l.getAttribute("href") ?? "#")}"><span class="xl-num">${String(i + 1).padStart(2, "0")}</span> <span class="xl-title">${letters(text(l).trim(), i)}</span></a></li>`,
  )
  .join("\n")}
</ol></nav>`;
};

/** <x-include src="partials/pied.html" annee="2026"> : fragment HTML, {{attribut}} remplacés, <slot></slot> pour le contenu. */
const include: Render = (a, children, ctx) => {
  if (!ctx.read) throw new Error("Presse : <x-include> ne se déroule qu'à la construction");
  let html = ctx.read(a.src ?? "");
  for (const [k, v] of Object.entries(a)) html = html.replaceAll(`{{${k}}}`, esc(v));
  return html.replace("<slot></slot>", children.map((c) => c.outerHTML ?? c.toString()).join(""));
};

/**
 * <x-galerie arrange="barrel" options="rotateX:-8" selection="detail" tilt="1">
 *   <img src="…" alt="…" data-title="Le pont" data-cat="eau">
 * </x-galerie>
 * Tous les attributs passent tels quels en data-* (voir src/components/galerie).
 * La fiche de chaque image (panneau révélé) est remplie ici avec de vraies
 * données de la chaîne d'images : dimensions, poids, couleurs dominantes.
 */
const GX_ATTRS = ["arrange", "options", "axis", "gap", "item", "loop", "snap", "tilt", "ripple", "follow", "drift", "selection", "detail-fit", "presence", "filter", "perspective", "shadow", "friction", "drag-sensitivity", "wheel-sensitivity", "backdrop", "backdrop-size", "backdrop-blur", "preset"];
const galerie: Render = (a, children, ctx) => {
  const manifest = ctx.manifest ?? (() => ({}) as Manifest);
  const kb = ctx.size ?? (() => "");
  const items = imgs(children);
  const cle = hash((a.label ?? "") + items.map((im) => im.getAttribute("src")).join());
  // Liens de la photo ouverte vers d'autres pages ; param : la photo ouverte dans l'adresse (?photo=pont).
  const vers = pages(a, "Sur le mur");
  const links = vers.map(([l, u]) => `<a class="gx-page" href="${esc(u)}" data-gx-page data-page="${esc(u)}">${esc(l)} ↗</a>`).join("");
  const data = (a.param ? ` data-param="${esc(a.param)}"` : "") + GX_ATTRS.filter((k) => a[k] !== undefined).map((k) => ` data-${k}="${esc(a[k] === "" ? "true" : a[k]!)}"`).join("");
  const li = items
    .map((im, i) => {
      const src = (im.getAttribute("src") ?? "").replace(/^\.?\//, "");
      const title = im.getAttribute("data-title") ?? im.getAttribute("alt") ?? "";
      const cat = im.getAttribute("data-cat") ?? "";
      const m = manifest()[src];
      // Fiche : ce que l'auteur donne, sinon les données réelles du fichier.
      const spec =
        im.getAttribute("data-spec") ??
        [
          `Planche=${String(i + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`,
          cat ? `Catégorie=${cat}` : "",
          m ? `Original=${m.w} × ${m.h} px` : "",
          m ? `AVIF ${m.widths.at(-1)} px=${kb(`${m.base}-${m.widths.at(-1)}.avif`)}` : "",
          m ? `WebP ${m.widths.at(-1)} px=${kb(`${m.base}-${m.widths.at(-1)}.webp`)}` : "",
          m?.palette ? `Couleurs=${m.palette.join(" ")}` : "",
        ]
          .filter(Boolean)
          .join("|");
      const id = im.getAttribute("data-id") ?? slug(title);
      // Sans JavaScript, le bouton ne ferait rien : un lien le remplace et mène à la fiche, visée par son ancre.
      const ancre = esc(a.param ? `${a.param}-${id}` : `galerie-${cle}-${i + 1}`);
      const hTag = a.full !== undefined ? "h2" : "h3";
      const fiche = `<noscript><a class="gx-lien" id="${ancre}-vue" href="#${ancre}" aria-label="${esc(title)}"></a><article class="gx-fiche" id="${ancre}">
      <img src="${esc(im.getAttribute("src") ?? "")}"${dims(im)} alt="${esc(im.getAttribute("alt") ?? "")}" loading="lazy" sizes="(max-width: 760px) 100vw, 60vw" />
      <div><${hTag} class="gx-reveal-title">${esc(title)}</${hTag}><p class="gx-actions">${vers.map(([l, u]) => `<a class="gx-page" href="${esc(u)}${u.includes("?") ? "&amp;" : "?"}photo=${encodeURIComponent(id)}#photo-${encodeURIComponent(id)}">${esc(l)} ↗</a>`).join("")}<a class="gx-close" href="#${ancre}-vue">Fermer</a></p><dl>${spec
        .split("|")
        .map((s) => s.split("="))
        .filter((s) => s[0] && s[1] !== undefined)
        .map(([k, v]) => `<div><dt>${esc(k!)}</dt><dd>${esc(v!)}</dd></div>`)
        .join("")}</dl></div>
    </article></noscript>`;
      return `    <li class="gx-item" data-id="${esc(id)}" data-title="${esc(title)}" data-cat="${esc(cat)}" data-spec="${esc(spec)}"><button type="button" class="gx-btn" aria-label="${esc(title)}"><img src="${esc(im.getAttribute("src") ?? "")}"${dims(im)} alt="${esc(im.getAttribute("alt") ?? "")}" loading="lazy" sizes="(max-width: 760px) 60vw, 320px" /><span class="gx-cap" aria-hidden="true">${esc(title)}</span></button>${fiche}</li>`;
    })
    .join("\n");
  return `<section class="x-galerie" data-presse-component="galerie"${data}${a.full !== undefined ? " data-full" : ""} tabindex="0" aria-roledescription="galerie" aria-label="${esc(a.label ?? "Galerie : flèches pour parcourir, Entrée pour ouvrir")}">
  <canvas class="gx-gl" aria-hidden="true"></canvas>${affiche(a, "gx-affiche")}
  <ol class="gx-list" aria-label="${esc(a.label ?? "Photos")}">
${li}
  </ol>
  <div class="gx-detail" data-gx-detail hidden>
    <div class="gx-detail-frame"><div class="gx-detail-media"></div></div>
    <p class="gx-detail-cap"></p>
    <p class="gx-actions">${links}<button type="button" class="gx-close">Fermer</button></p>
  </div>
  <div class="gx-strip" data-gx-strip hidden></div>
  <aside class="gx-reveal" data-gx-reveal hidden aria-label="Fiche">
    <h3 class="gx-reveal-title" data-gx-reveal-title></h3>
    <dl></dl>
    <p class="gx-actions">${links}<button type="button" class="gx-close">Fermer</button></p>
  </aside>
  <p class="gx-zoom" data-gx-zoom><button type="button" data-gx-zoom-step="-1" aria-label="Dézoomer">−</button><button type="button" class="gx-zoom-val" data-gx-zoom-reset aria-label="Taille d'origine (0)"><span data-gx-zoom-val>100 %</span></button><button type="button" data-gx-zoom-step="1" aria-label="Zoomer">+</button><span class="gx-zoom-keys" aria-hidden="true"><kbd data-gx-mod>Ctrl</kbd>+<kbd>molette</kbd><kbd>+</kbd><kbd>−</kbd><kbd>0</kbd></span></p>
  <p class="sr-only" aria-live="polite" data-gx-live></p>
</section>`;
};

/**
 * <x-orbite full particles="42000" aperture="34" label="…">
 *   <a href="./liquide.html" data-id="liquide" data-title="Liquide" data-tag="…" data-color="#4aa3ff"><img src="…" alt="…"></a>
 *   …
 * </x-orbite>
 *
 * Un lanceur : chaque lien est une application, une carte de l'anneau 3D.
 * Sans WebGPU, la liste des liens est le lanceur.
 */
// Tous les réglages de l'orbite (src/components/orbite/params.ts), plus l'ancien « aperture ».
const OR_ATTRS = [...ATTRS, "aperture"];
/** La légende des raccourcis de la grille (cachée au doigt : rien à y apprendre). */
const grilleKeys = (full: boolean, canvas: boolean) => {
  const k = (...keys: string[]) => keys.map((x) => `<kbd>${x}</kbd>`).join("");
  const item = (keys: string, what: string, only = "") => `<span class="gr-key"${only ? ` data-gr-only="${only}"` : ""}>${keys}<span class="gr-key-what">${what}</span></span>`;
  return `<span class="gr-keys" aria-label="Raccourcis">${[
    item(`<kbd data-gr-mod>Ctrl</kbd>+${k("molette")}`, "zoomer sous le pointeur"),
    item(k("+", "−"), "zoomer"),
    item(k("0"), canvas ? `<span data-gr-only="grille">taille d'origine</span><span data-gr-only="canevas">tout voir</span>` : "taille d'origine"),
    item(full ? k("molette") : `${k("Maj")}+${k("molette")}`, "déplacer"),
    item(k("←", "↑", "→", "↓"), canvas ? `<span data-gr-only="grille">lancer le mur</span><span data-gr-only="canevas">lancer la table</span>` : "lancer le mur"),
    item(k("Échap"), "fermer la photo"),
  ].join("")}</span>`;
};

const orbite: Render = (a, children) => {
  const links = children.flatMap((c) => (c.tagName === "A" ? [c] : all(c, "a")));
  const items = links.map((l) => {
    const im = l.querySelector("img");
    const title = l.getAttribute("data-title") ?? im?.getAttribute("alt") ?? "";
    return { id: l.getAttribute("data-id") ?? slug(title), title, tag: l.getAttribute("data-tag") ?? "", color: l.getAttribute("data-color") ?? "", href: l.getAttribute("href") ?? "#", src: im?.getAttribute("src") ?? "", alt: im?.getAttribute("alt") ?? "" };
  });
  const data = OR_ATTRS.filter((k) => a[k] !== undefined).map((k) => ` data-${k}="${esc(a[k]!)}"`).join("");
  const first = items[0];
  const hTag = a.full !== undefined ? "h1" : "h2";
  return `<section class="x-orbite" data-presse-component="orbite"${data}${a.full !== undefined ? " data-full" : ""} tabindex="0" aria-roledescription="carrousel" aria-label="${esc(a.label ?? "Applications : flèches pour tourner, Entrée pour regarder de près")}">
  <canvas class="or-gl" aria-hidden="true"></canvas>
  <ol class="or-list" aria-label="Applications">
${items.map((it) => `    <li class="or-item" data-id="${esc(it.id)}" data-title="${esc(it.title)}" data-tag="${esc(it.tag)}"${it.color ? ` data-color="${esc(it.color)}"` : ""}><a href="${esc(it.href)}" data-flight="${esc(it.id)}"><img src="${esc(it.src)}" alt="${esc(it.alt)}" loading="lazy" sizes="(max-width: 760px) 90vw, 50vw" /><span class="or-name">${esc(it.title)}</span><span class="or-tagline">${esc(it.tag)}</span></a></li>`).join("\n")}
  </ol>
  <div class="or-caption">
    ${a.kicker ? `<p class="or-kicker" data-intro>${esc(a.kicker)}</p>` : ""}
    <p class="or-num" data-intro data-or-num>01 / ${String(items.length).padStart(2, "0")}</p>
    <${hTag} class="or-title" data-intro data-or-title>${esc(first?.title ?? "")}</${hTag}>
    <p class="or-tag" data-intro data-or-tag>${esc(first?.tag ?? "")}</p>
    <a class="or-open" data-intro data-magnet="0.25" data-or-open href="${esc(first?.href ?? "#")}" data-flight="${esc(first?.id ?? "")}">${esc(a.open ?? "Entrer")} <span aria-hidden="true">↗</span></a>
  </div>
  <div class="or-nav" data-intro><button type="button" data-magnet="0.35" data-or-prev aria-label="Application précédente">←</button><button type="button" data-magnet="0.35" data-or-next aria-label="Application suivante">→</button></div>
  <p class="or-hint" aria-hidden="true">${esc(a.hint ?? "Glissez pour tourner autour du trou noir, ou ← →. Un clic sur la carte au point la montre de près ; « Entrer » ouvre l’application.")}</p>
  <p class="sr-only" aria-live="polite" data-or-live></p>
</section>`;
};

/**
 * <x-objet style="verre" model="texte:UBS" label="Les lettres UBS en verre">
 * Styles : ascii, tramage, encre, verre, particules, liquide. Modèle : texte:…,
 * noeud, galet, vase, ou l'URL d'un GLB, d'un SVG, d'une image. decor : les lignes derrière le verre (« Maison|Printemps »). affiche : l'image fixe montrée avant la scène et sans WebGPU.
 */
const OB_ATTRS = ["style", "model", "cell", "amount", "frost", "spin", "decor"];
/** L'image fixe d'une scène (tools/affiches.mjs), posée sur la toile jusqu'à son premier dessin (src/gpu/affiche.ts). */
const affiche = (a: Record<string, string>, classe: string) =>
  a.affiche ? `\n  <img class="${classe}" src="${esc(a.affiche)}" alt="" aria-hidden="true"${a.full !== undefined ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : "";
const objet: Render = (a) => {
  const data = OB_ATTRS.filter((k) => a[k] !== undefined).map((k) => ` data-${k}="${esc(a[k]!)}"`).join("");
  const label = a.label ?? "Objet en 3D : glisser pour le tourner, flèches au clavier ; déposez un fichier GLB, SVG ou une image pour le remplacer";
  return `<figure class="x-objet" data-presse-component="objet"${data}${a.full !== undefined ? " data-full" : ""} tabindex="0" role="img" aria-label="${esc(label)}">
  <canvas class="ob-gl" aria-hidden="true"></canvas>${affiche(a, "ob-affiche")}
  <figcaption class="ob-status" data-ob-status aria-live="polite">${esc(a.caption ?? "")}</figcaption>
</figure>`;
};

/**
 * <x-matiere kind="feu" word="Feu" caption="…"> — une matière de la page Matières, en composant.
 * kind : eau (ondes, le mot vu à travers), eclair (foudre générée), feu (fluide simulé), paillettes (tissu qu'on brosse ;
 * image="…", metal="argent|or|noir"), phase (diagramme de phase en champ de distance). Le mot est aussi écrit en HTML :
 * c'est le repli sans WebGPU, et ce que lit un lecteur d'écran. ratio="4/5" (défaut) ou "16/9"… ; class="…" s'ajoute.
 */
const MX_KINDS = ["eau", "eclair", "feu", "paillettes", "phase"];
const MX_ATTRS = ["kind", "word", "image", "metal"];
const matiere: Render = (a) => {
  const kind = a.kind ?? "feu";
  if (!MX_KINDS.includes(kind)) throw new Error(`Presse : <x-matiere kind="${kind}"> inconnu (${MX_KINDS.join(", ")})`);
  const word = a.word ?? "";
  const data = MX_ATTRS.filter((k) => a[k] !== undefined).map((k) => ` data-${k}="${esc(a[k]!)}"`).join("");
  const ratio = a.ratio ? ` style="--mx-ratio: ${esc(a.ratio)}"` : "";
  const label = a.label ?? (word ? `${word}, en ${kind === "eclair" ? "éclair" : kind}` : `Matière : ${kind}`);
  const cls = a.class ? ` ${esc(a.class)}` : "";
  return `<figure class="x-matiere${cls}" data-presse-component="matiere"${data}${ratio} role="img" aria-label="${esc(label)}">
  <canvas class="mx-gl" aria-hidden="true"></canvas>
  ${word ? `<span class="mx-word" aria-hidden="true">${esc(word)}</span>` : ""}${affiche(a, "mx-affiche")}
  ${a.caption ? `<figcaption>${esc(a.caption)}</figcaption>` : ""}
</figure>`;
};

/**
 * <x-tambour label="Projets" speed="0.3" height="80vh">
 *   <p><span>2021</span> Oura Isle <span>SFO</span></p>
 *   …
 * </x-tambour>
 *
 * Une liste sur un tambour (d'après la vidéo d'Aristide Benoist, novembre 2026) : chaque enfant est une ligne posée sur
 * un cylindre vu de face. Vers les bords, les lignes s'écrasent, s'espacent et passent en italique ; le tambour tourne
 * seul (speed : lignes par seconde, 0 pour l'arrêter), avec le défilement de la page (scroll : facteur, 0 pour le
 * détacher) et au glisser. En boucle : s'il n'y a pas assez de lignes pour faire le tour, elles sont répétées (copies
 * cachées aux lecteurs d'écran). numerals="non" retire les chiffres romains des marges. Sans script : une liste qui défile.
 */
const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export const roman = (n: number) => ROMAN.reduce((s, [v, r]) => {
  while (n >= v) ((s += r), (n -= v));
  return s;
}, "");
const TB_ATTRS = ["speed", "scroll"];
const tambour: Render = (a, children) => {
  const items = children.filter((c) => c.tagName !== "SCRIPT");
  if (!items.length) throw new Error("Presse : <x-tambour> sans lignes (un enfant par ligne)");
  const data = TB_ATTRS.filter((k) => a[k] !== undefined).map((k) => ` data-${k}="${esc(a[k]!)}"`).join("");
  const num = a.numerals !== "non";
  const h = a.height ? ` style="--tb-h: ${esc(a.height)}"` : "";
  const lis = items.map((c, i) => `<li class="tb-item"${num ? ` data-n="${roman(i + 1)}"` : ""}>${c.outerHTML ?? c.toString()}</li>`).join("\n");
  return `<div class="x-tambour" data-presse-component="tambour"${data}${h} role="group" aria-label="${esc(a.label ?? "Liste")}" tabindex="0">
  <ol class="tb-list">
${lis}
  </ol>
</div>`;
};

export const COMPONENTS: Record<string, Render> = { liquide, grille, lettres, include, galerie, objet, orbite, matiere, tambour };

/** Feuille de style de chaque composant, ajoutée au <head> des pages qui l'emploient. */
export const STYLES: Record<string, string> = {
  liquide: "/src/components/liquide/liquide.css",
  grille: "/src/components/grille/grille.css",
  lettres: "/src/components/lettres/lettres.css",
  galerie: "/src/components/galerie/galerie.css",
  objet: "/src/components/objet/objet.css",
  orbite: "/src/components/orbite/orbite.css",
  matiere: "/src/components/matiere/matiere.css",
  tambour: "/src/components/tambour/tambour.css",
};
