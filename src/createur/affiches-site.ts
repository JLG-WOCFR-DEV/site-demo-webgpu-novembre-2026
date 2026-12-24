/**
 * Créateur — les images fixes des objets 3D d'un site exporté. L'objet dépend de la palette, du modèle et du rendu
 * choisis : son image se prend donc à l'export, dans la page exportée elle-même, ouverte dans un cadre invisible.
 *
 * Chaque toile est copiée dans l'image où la carte graphique la dessine pour la première fois (`presse:peinte`,
 * src/gpu/affiche.ts). Sans WebGPU, ou si la scène tarde trop, l'export se fait sans image fixe, comme avant.
 */
import type { Block, Site, SitePage } from "./model.ts";

/** Largeur et hauteur de la page dans le cadre, et sa densité : la même image quel que soit l'écran qui exporte. */
const ECRAN = { w: 1280, h: 1000, densite: 1.5 };
/** Une scène sans nouvelle au bout de ce délai (ms) garde son HTML seul. */
const PATIENCE = 12000;

type Cadre = HTMLIFrameElement & { recevoir?: (toile: HTMLCanvasElement) => void };

const objets = (doc: SitePage): Block[] => doc.blocks.filter((b) => !b.hidden && b.type === "objet");

/** Le site à exporter : ses objets 3D désignent leur image fixe (« affiche »), jamais celle d'un autre export. */
export function siteAvecAffiches(site: Site, affiches: ReadonlyMap<string, unknown>): Site {
  const copie = structuredClone(site);
  for (const b of copie.pages.flatMap(objets)) {
    if (affiches.has(b.id)) b.props.affiche = `./${nomAffiche(b.id)}`;
    else delete b.props.affiche;
  }
  return copie;
}
export const nomAffiche = (id: string) => `affiches/${id.replace(/[^\w-]/g, "-")}.webp`;

/** La page réduite à ses objets 3D : le reste n'a pas à se charger pour une photo. */
function pageDePose(html: string): string {
  const d = new DOMParser().parseFromString(html, "text/html");
  for (const el of d.querySelectorAll("body > *, main > *")) if (!el.matches("main") && !el.querySelector(".x-objet")) el.remove();
  d.documentElement.removeAttribute("data-presse-intro");
  const base = d.createElement("base");
  base.href = new URL("./", location.href).href;
  const guet = d.createElement("script");
  guet.textContent = `Object.defineProperty(window, "devicePixelRatio", { value: ${ECRAN.densite} });
document.addEventListener("presse:peinte", (e) => frameElement.recevoir(e.target), true);`;
  d.head.prepend(base, guet);
  return `<!doctype html>\n${d.documentElement.outerHTML}`;
}

const enWebp = (toile: HTMLCanvasElement) =>
  new Promise<Uint8Array | null>((ok) => toile.toBlob((b) => (b?.type === "image/webp" ? void b.arrayBuffer().then((a) => ok(new Uint8Array(a))) : ok(null)), "image/webp", 0.8));

/** Les images d'une page, dans l'ordre de ses objets ; `null` pour celle qui n'a pas pu être prise. */
function photographier(html: string, nombre: number): Promise<(Uint8Array | null)[]> {
  return new Promise((ok) => {
    const cadre = document.createElement("iframe") as Cadre;
    // Réduit et non caché : hors de l'écran, le navigateur arrêterait ses animations. À cette échelle, tout y tient.
    cadre.style.cssText = `position:fixed;left:0;top:0;width:${ECRAN.w}px;height:${ECRAN.h}px;border:0;opacity:0;pointer-events:none;transform-origin:0 0;transform:scale(0.2)`;
    cadre.inert = true;
    cadre.setAttribute("aria-hidden", "true");
    const images: Promise<Uint8Array | null>[] = Array.from({ length: nombre }, () => Promise.resolve(null));
    const vues = new Set<number>();
    const finir = () => {
      clearTimeout(garde);
      clearInterval(ronde);
      cadre.remove();
      void Promise.all(images).then(ok);
    };
    const figures = () => [...(cadre.contentDocument?.querySelectorAll<HTMLElement>(".x-objet") ?? [])];
    cadre.recevoir = (toile) => {
      const i = figures().indexOf(toile.closest<HTMLElement>(".x-objet")!);
      if (i < 0 || vues.has(i)) return;
      // La copie se fait tout de suite : après l'image en cours, la toile du GPU ne se relit plus.
      const copie = document.createElement("canvas");
      [copie.width, copie.height] = [toile.width, toile.height];
      copie.getContext("2d")!.drawImage(toile, 0, 0);
      images[i] = enWebp(copie);
      vues.add(i);
    };
    // Les objets se montent en approchant de l'écran : on fait venir le premier qui manque.
    const ronde = setInterval(() => {
      const f = figures();
      f.forEach((e, i) => e.classList.contains("no-gl") && vues.add(i));
      if (vues.size >= nombre) finir();
      else f.find((_, i) => !vues.has(i))?.scrollIntoView({ block: "center", behavior: "instant" });
    }, 100);
    const garde = setTimeout(finir, PATIENCE);
    cadre.srcdoc = pageDePose(html);
    document.body.append(cadre);
  });
}

/** Les images fixes du site, par identifiant de bloc. `rendre` donne le HTML exporté d'une page. */
export async function affichesDuSite(site: Site, rendre: (doc: SitePage) => string): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  if (!navigator.gpu) return out;
  for (const doc of site.pages) {
    const blocs = objets(doc);
    if (!blocs.length) continue;
    const images = await photographier(rendre(doc), blocs.length);
    blocs.forEach((b, i) => images[i] && out.set(b.id, images[i]));
  }
  return out;
}
