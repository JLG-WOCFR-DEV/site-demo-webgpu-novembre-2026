/**
 * Créateur — les photos des sites exportés, à la taille de leur place. Les photos de la bibliothèque ont des variantes
 * AVIF préparées (tools/images.py) : l'export les propose au navigateur, qui prend la plus petite suffisante, et au
 * moteur. L'original JPEG reste en dernier recours. Une image inconnue du manifeste ne change pas.
 *
 * Pur, sur la chaîne HTML : l'archive du Créateur (navigateur) et l'export sur disque (Node) l'emploient tous deux.
 */
export type ManifesteImages = Readonly<Record<string, { widths: readonly number[]; base: string; mips?: string }>>;

const LARGE = "(max-width: 1240px) 100vw, 1240px";
/** La place d'une photo, d'après la classe de son cadre. */
const PLACES: readonly [RegExp, string][] = [
  [/\bps-proj-fig\b/, "(max-width: 760px) 100vw, 50vw"],
  [/\bps-card-fig\b/, "(max-width: 760px) 100vw, 34vw"],
];
const MORCEAUX = /<!--[\s\S]*?-->|<(script|style|picture|textarea)\b[\s\S]*?<\/\1>|<figure\b[^>]*>|<\/figure>|<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const attribut = (balise: string, nom: string) => new RegExp(`\\s${nom}="([^"]*)"`).exec(balise)?.[1];

export function allegerImages(html: string, manifeste: ManifesteImages): string {
  let cadre: string | null = null;
  return html.replace(MORCEAUX, (m) => {
    if (/^<figure/i.test(m)) cadre = attribut(m, "class") ?? "";
    else if (/^<\/figure/i.test(m)) cadre = null;
    if (!/^<img/i.test(m)) return m;
    const e = manifeste[(attribut(m, "src") ?? "").replace(/^\.?\//, "")];
    if (!e?.widths.length) return m;
    const url = (l: number) => `./${e.base}-${l}.avif`;
    const moteur = /\sdata-gl-img\b/.test(m);
    const sizes = attribut(m, "sizes") ?? PLACES.find(([c]) => cadre !== null && c.test(cadre))?.[1] ?? (moteur ? LARGE : "(max-width: 760px) 100vw, 50vw");
    // Les plans du moteur lisent la plus grande variante si celle de la page est trop petite ; les composants (grille,
    // liquide, galerie) lisent leur chaîne de réductions.
    const pourGpu = moteur ? ` data-gl-tex="${url(e.widths.at(-1)!)}"` : e.mips ? ` data-gl-mips="./${e.mips}"` : "";
    const img = m.replace(/\ssizes="[^"]*"/, "").replace(/^<img/i, `<img${pourGpu}${/\sdecoding=/.test(m) ? "" : ' decoding="async"'}`);
    return `<picture><source type="image/avif" srcset="${e.widths.map((l) => `${url(l)} ${l}w`).join(", ")}" sizes="${sizes}">${img}</picture>`;
  });
}
