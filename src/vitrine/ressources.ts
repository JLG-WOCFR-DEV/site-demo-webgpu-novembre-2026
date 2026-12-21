/**
 * Vitrine — le recensement des ressources d'un site généré (Lot 23a) : images et leurs variantes (`srcset`), vidéos et
 * affiches, feuilles de style, polices, scripts, images de partage. Pur : aucun accès au disque ni au DOM.
 *
 * Lu dans le HTML final (et les feuilles CSS du site), jamais déduit du catalogue : ce que la page demande vraiment, y
 * compris les candidats que le navigateur n'a pas choisis. `site-disque.ts` s'en sert pour copier les médias et pour
 * refuser un dossier incomplet ; `presse-cli verifier-site` fait le même contrôle en Rust.
 */

export type Ressource =
  /** Un fichier du site : `chemin` est relatif à la racine du dossier de sortie. */
  | { genre: "locale"; chemin: string; brut: string }
  /** Une adresse d'un autre site : déclarée, jamais téléchargée. */
  | { genre: "distante"; url: string; brut: string }
  /** Une adresse qui ne peut pas marcher dans ce dossier (hors de la base, ou au-dessus de la racine). */
  | { genre: "invalide"; motif: string; brut: string };

export interface AdresseSite {
  origine: string;
  base: string;
}

/** Les extensions reconnues dans un attribut `data-*` (une adresse que seul un script lit). */
const EXTENSIONS_MEDIA = /^[^\s"'<>{}]+\.(?:avif|gif|glb|ico|jpe?g|json|m4a|m4v|mp3|mp4|ogg|ogv|png|svg|wav|webm|webp|woff2?)(?:[?#]\S*)?$/i;
const RELS = /(?:^|\s)(?:stylesheet|icon|apple-touch-icon|mask-icon|manifest|preload|modulepreload)(?:\s|$)/i;
const META_IMAGES = /^(?:og:(?:image|video|audio)(?::(?:url|secure_url))?|twitter:image)$/i;

const dechaper = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Les adresses d'un `srcset`, selon la norme : une adresse peut contenir une virgule (`data:`), jamais d'espace. */
export function adressesSrcset(valeur: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < valeur.length) {
    while (i < valeur.length && /[\s,]/.test(valeur[i]!)) i++;
    const debut = i;
    while (i < valeur.length && !/\s/.test(valeur[i]!)) i++;
    const brut = valeur.slice(debut, i);
    const url = brut.replace(/,+$/, "");
    if (url) out.push(url);
    // Sans virgule collée à l'adresse, son descripteur (« 600w ») court jusqu'à la suivante.
    if (url === brut) while (i < valeur.length && valeur[i] !== ",") i++;
  }
  return out;
}

/** Les adresses d'une feuille CSS : `url(…)` et `@import "…"`. Les commentaires ne comptent pas. */
export function adressesCss(css: string): string[] {
  const out: string[] = [];
  const propre = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of propre.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi)) {
    const u = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
    if (u) out.push(u);
  }
  return out;
}

function adressesJsonLd(valeur: unknown, out: string[]): void {
  if (Array.isArray(valeur)) for (const v of valeur) adressesJsonLd(v, out);
  else if (valeur && typeof valeur === "object")
    for (const [cle, v] of Object.entries(valeur)) {
      if (cle === "image") out.push(...[v].flat().filter((x): x is string => typeof x === "string"));
      else adressesJsonLd(v, out);
    }
}

/** Toutes les adresses de ressources d'une page (les liens de navigation n'en sont pas). */
export function adressesHtml(html: string): string[] {
  const out: string[] = [];
  const elements = /<!--[\s\S]*?-->|<([a-z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi;
  for (let m = elements.exec(html); m; m = elements.exec(html)) {
    if (!m[1]) continue;
    const balise = m[1].toLowerCase();
    const attrs = new Map<string, string>();
    for (const a of m[2]!.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))
      attrs.set(a[1]!.toLowerCase(), dechaper(a[2] ?? a[3] ?? a[4] ?? "").trim());
    const prendre = (nom: string) => { const v = attrs.get(nom); if (v) out.push(v); };

    if (balise !== "a") prendre("src");
    prendre("poster");
    for (const nom of ["srcset", "imagesrcset"]) out.push(...adressesSrcset(attrs.get(nom) ?? ""));
    if (balise === "object") prendre("data");
    if (balise === "link" && RELS.test(attrs.get("rel") ?? "")) prendre("href");
    if (balise === "image" || balise === "use") { prendre("href"); prendre("xlink:href"); }
    if (balise === "meta" && META_IMAGES.test(attrs.get("property") ?? attrs.get("name") ?? "")) prendre("content");
    out.push(...adressesCss(attrs.get("style") ?? ""));
    for (const [nom, v] of attrs) if (nom.startsWith("data-") && EXTENSIONS_MEDIA.test(v)) out.push(v);

    // Le contenu d'un script ou d'un style n'est pas du HTML : on le lit pour ce qu'il est, puis on le saute.
    if (balise === "script" || balise === "style") {
      const reste = html.slice(elements.lastIndex);
      const fin = reste.search(new RegExp(`</${balise}`, "i"));
      const contenu = fin < 0 ? reste : reste.slice(0, fin);
      if (balise === "style") out.push(...adressesCss(contenu));
      else if (/^application\/ld\+json$/i.test(attrs.get("type") ?? "")) {
        try { adressesJsonLd(JSON.parse(contenu), out); } catch { /* signalé par la vérification Rust */ }
      }
      elements.lastIndex += contenu.length;
    }
  }
  return out;
}

/** Résout une adresse depuis le document (ou la feuille) qui la demande. `null` : rien à charger (`#x`, `data:`…). */
export function resoudreRessource(depuis: string, brut: string, site: AdresseSite): Ressource | null {
  let url = brut.trim();
  if (!url || url.startsWith("#") || /^(?:data|blob|about|javascript|mailto|tel):/i.test(url)) return null;
  const racine = `${site.origine}${site.base}`;
  let segments = depuis.split("/").slice(0, -1);
  if (url.startsWith(racine)) {
    url = url.slice(racine.length);
    segments = [];
  } else if (/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(url)) {
    return { genre: "distante", url, brut };
  } else if (url.startsWith("/")) {
    if (!url.startsWith(site.base)) return { genre: "invalide", motif: `adresse hors de la base « ${site.base} »`, brut };
    url = url.slice(site.base.length);
    segments = [];
  }
  let chemin = url.split(/[?#]/)[0]!;
  try { chemin = decodeURIComponent(chemin); } catch { return { genre: "invalide", motif: "adresse mal encodée", brut }; }
  if (!chemin) return null;
  for (const seg of chemin.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg !== "..") segments.push(seg);
    else if (segments.pop() === undefined) return { genre: "invalide", motif: "adresse au-dessus de la racine du site", brut };
  }
  return { genre: "locale", chemin: segments.join("/"), brut };
}

export interface RessourcesPage {
  locales: string[];
  distantes: string[];
  invalides: { brut: string; motif: string }[];
}

/**
 * Les ressources d'une page, dédupliquées, dans l'ordre du document. `lireFeuille` rend le texte d'une feuille CSS du
 * site : ses polices et ses images sont suivies, résolues depuis la feuille (et non depuis la page).
 */
export function ressourcesPage(
  fichier: string,
  html: string,
  site: AdresseSite,
  lireFeuille: (chemin: string) => string | undefined = () => undefined,
): RessourcesPage {
  const locales = new Set<string>(), distantes = new Set<string>(), invalides = new Map<string, string>();
  const recenser = (depuis: string, adresses: readonly string[]) => {
    for (const brut of adresses) {
      const r = resoudreRessource(depuis, brut, site);
      if (!r) continue;
      if (r.genre === "distante") distantes.add(r.url);
      else if (r.genre === "invalide") invalides.set(r.brut, r.motif);
      else if (!locales.has(r.chemin)) {
        locales.add(r.chemin);
        const css = r.chemin.endsWith(".css") ? lireFeuille(r.chemin) : undefined;
        if (css !== undefined) recenser(r.chemin, adressesCss(css));
      }
    }
  };
  recenser(fichier, adressesHtml(html));
  return { locales: [...locales], distantes: [...distantes], invalides: [...invalides].map(([brut, motif]) => ({ brut, motif })) };
}

/** Les ressources à inscrire au manifeste : les fichiers du site d'abord, puis les adresses distantes. */
export const listeRessources = (r: RessourcesPage): string[] => [...r.locales, ...r.distantes];

/** Une entrée de `ressources` du manifeste est-elle un fichier du site ? */
export const estLocale = (ressource: string) => !/^(?:[a-z][a-z\d+.-]*:)?\/\//i.test(ressource);

/**
 * Remplit `ressources` de chaque page du manifeste d'après son HTML final. Les entrées déjà posées (l'image de partage)
 * restent en tête si la page les charge bien.
 */
export function inscrireRessources(
  manifeste: AdresseSite & { pages: { fichier: string; ressources: string[] }[] },
  fichiers: Readonly<Record<string, string>>,
): void {
  for (const page of manifeste.pages) {
    const vues = listeRessources(ressourcesPage(page.fichier, fichiers[page.fichier] ?? "", manifeste, (f) => fichiers[f]));
    page.ressources = [...new Set([...page.ressources.filter((x) => vues.includes(x)), ...vues])];
  }
}
