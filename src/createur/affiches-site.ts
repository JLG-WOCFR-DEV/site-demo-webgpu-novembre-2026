/**
 * Créateur — les images fixes des objets 3D et des matières vivantes d'un site exporté. Elles dépendent de la palette, du
 * modèle, du mot, des proportions : elles se prennent donc à l'export, dans la page exportée elle-même, ouverte dans un
 * cadre invisible.
 *
 * Un objet est copié dans l'image où la carte graphique le dessine pour la première fois (`presse:peinte`,
 * src/gpu/affiche.ts). Une matière se forme (le feu prend, l'eau se ride) : elle est copiée après un temps de pose. Sans WebGPU, ou si la scène tarde trop, l'export se fait sans image fixe, comme avant.
 */
import type { Block, Site, SitePage } from "./model.ts";

/** Largeur et hauteur de la page dans le cadre, et sa densité : la même image quel que soit l'écran qui exporte. */
const ECRAN = { w: 1280, h: 1000, densite: 1.5 };
/** Une scène sans nouvelle au bout de ce délai (ms) garde son HTML seul. */
const PATIENCE = 12000;

/** Ce qu'on photographie, dans l'ordre de la page. */
const SCENES = ".x-objet, .x-matiere";
/** Le temps (ms) qu'une matière met à se former, compté depuis sa première image. */
const POSE = 2000;
/** Les paillettes sont un semis de points, très lourd à compresser ; les fonds sombres et unis de l'eau et de l'éclair feraient des carrés. */
const QUALITE: Record<string, number> = { paillettes: 0.25, eau: 0.92, eclair: 0.92 };

type Cadre = HTMLIFrameElement & { recevoir?: (toile: HTMLCanvasElement) => void };

const scenes = (doc: SitePage): Block[] => doc.blocks.filter((b) => !b.hidden && (b.type === "objet" || b.type === "matiere"));

/** Le site à exporter : ses scènes désignent leur image fixe (« affiche »), jamais celle d'un autre export. */
export function siteAvecAffiches(site: Site, affiches: ReadonlyMap<string, unknown>): Site {
  const copie = structuredClone(site);
  for (const b of copie.pages.flatMap(scenes)) {
    if (affiches.has(b.id)) b.props.affiche = `./${nomAffiche(b.id)}`;
    else delete b.props.affiche;
  }
  return copie;
}
export const nomAffiche = (id: string) => `affiches/${id.replace(/[^\w-]/g, "-")}.webp`;

/** La page réduite à ses scènes : le reste n'a pas à se charger pour une photo. */
function pageDePose(html: string): string {
  const d = new DOMParser().parseFromString(html, "text/html");
  for (const el of d.querySelectorAll("body > *, main > *")) if (!el.matches("main") && !el.querySelector(SCENES)) el.remove();
  d.documentElement.removeAttribute("data-presse-intro");
  const base = d.createElement("base");
  base.href = new URL("./", location.href).href;
  const guet = d.createElement("script");
  guet.textContent = `Object.defineProperty(window, "devicePixelRatio", { value: ${ECRAN.densite} });
document.addEventListener("presse:peinte", (e) => frameElement.recevoir(e.target), true);
// Les matières n'annoncent rien : on guette leurs toiles, à la fin de chaque image où elles viennent d'être dessinées.
const dessinees = new Set(), image = requestAnimationFrame.bind(window), texture = GPUCanvasContext.prototype.getCurrentTexture;
GPUCanvasContext.prototype.getCurrentTexture = function () {
  if (this.canvas.isConnected && this.canvas.matches(".mx-gl")) dessinees.add(this.canvas);
  return texture.call(this);
};
window.requestAnimationFrame = (f) => image((t) => {
  dessinees.clear();
  f(t);
  for (const c of dessinees) frameElement.recevoir(c);
});`;
  d.head.prepend(base, guet);
  return `<!doctype html>\n${d.documentElement.outerHTML}`;
}

const enWebp = (toile: HTMLCanvasElement, qualite: number) =>
  new Promise<Uint8Array | null>((ok) => toile.toBlob((b) => (b?.type === "image/webp" ? void b.arrayBuffer().then((a) => ok(new Uint8Array(a))) : ok(null)), "image/webp", qualite));

/** `avance` reçoit le nombre d'images faites, fraction de pose comprise. Rend les images d'une page, dans l'ordre de ses scènes ; `null` pour celle qui n'a pas pu être prise. */
function photographier(html: string, nombre: number, avance: (faites: number) => void): Promise<(Uint8Array | null)[]> {
  return new Promise((ok) => {
    const cadre = document.createElement("iframe") as Cadre;
    // Réduit et non caché : hors de l'écran, le navigateur arrêterait ses animations. À cette échelle, tout y tient.
    cadre.style.cssText = `position:fixed;left:0;top:0;width:${ECRAN.w}px;height:${ECRAN.h}px;border:0;opacity:0;pointer-events:none;transform-origin:0 0;transform:scale(0.2)`;
    cadre.inert = true;
    cadre.setAttribute("aria-hidden", "true");
    const images: Promise<Uint8Array | null>[] = Array.from({ length: nombre }, () => Promise.resolve(null));
    const vues = new Set<number>();
    /** L'heure de la première image de chaque matière. */
    const debuts = new Map<number, number>();
    const finir = () => {
      clearTimeout(garde);
      clearInterval(ronde);
      cadre.remove();
      void Promise.all(images).then(ok);
    };
    const figures = () => [...(cadre.contentDocument?.querySelectorAll<HTMLElement>(SCENES) ?? [])];
    cadre.recevoir = (toile) => {
      const figure = toile.closest<HTMLElement>(SCENES)!;
      const i = figures().indexOf(figure);
      if (i < 0 || vues.has(i)) return;
      if (figure.matches(".x-matiere")) {
        if (!debuts.has(i)) debuts.set(i, performance.now());
        if (performance.now() - debuts.get(i)! < POSE) return;
      }
      // La copie se fait tout de suite : après l'image en cours, la toile du GPU ne se relit plus.
      const copie = document.createElement("canvas");
      [copie.width, copie.height] = [toile.width, toile.height];
      copie.getContext("2d")!.drawImage(toile, 0, 0);
      images[i] = enWebp(copie, QUALITE[figure.dataset.kind ?? ""] ?? 0.8);
      vues.add(i);
    };
    // Les scènes se montent en approchant de l'écran : on fait venir le premier qui manque.
    const ronde = setInterval(() => {
      const f = figures();
      f.forEach((e, i) => e.matches(".no-gl, .mx-nogl") && vues.add(i));
      const poses = [...debuts].filter(([i]) => !vues.has(i)).map(([, t]) => Math.min(0.95, (performance.now() - t) / POSE));
      avance(poses.reduce((s, p) => s + p, vues.size));
      if (vues.size >= nombre) finir();
      else f.find((_, i) => !vues.has(i))?.scrollIntoView({ block: "center", behavior: "instant" });
    }, 100);
    const garde = setTimeout(finir, PATIENCE + nombre * POSE);
    cadre.srcdoc = pageDePose(html);
    document.body.append(cadre);
  });
}

/** Les images fixes du site, par identifiant de bloc. `rendre` donne le HTML exporté d'une page ; `avance` suit les photos. */
export async function affichesDuSite(site: Site, rendre: (doc: SitePage) => string, avance?: (faites: number, total: number) => void): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  if (!navigator.gpu) return out;
  const total = site.pages.flatMap(scenes).length;
  let avant = 0;
  for (const doc of site.pages) {
    const blocs = scenes(doc);
    if (!blocs.length) continue;
    const images = await photographier(rendre(doc), blocs.length, (n) => avance?.(avant + n, total));
    avant += blocs.length;
    blocs.forEach((b, i) => images[i] && out.set(b.id, images[i]));
  }
  return out;
}
