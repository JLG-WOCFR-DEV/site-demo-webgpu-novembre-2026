/**
 * L'atlas des titres (MTSDF, tools/msdf.py), chargé par graisse : une page ne télécharge que les planches des titres
 * qu'elle montre, et rien du tout si ses titres ne sont pas en Archivo.
 *
 * Les planches gardent leur place dans une seule texture (`display.json` dit où) : les shaders et les coordonnées des
 * glyphes ne changent pas. Une planche demandée plus tard (un titre dont la graisse change) s'ajoute sans gêner les autres.
 */
import { largeurPolice } from "./atlas.ts";

export type MsdfMeta = {
  size: number;
  range: number;
  width: number;
  height: number;
  /** Par clé « graisse|largeur » : la planche (fichier voisin de display.json, posé à `x`) et ses glyphes. */
  fonts: Record<string, { base: number; planche: { fichier: string; x: number }; chars: Record<string, [number, number, number, number, number, number]> }>;
  /** Caractères rangés du plus clair au plus noir (casse de plomb). */
  ramp?: string[];
};

/** En dessous de cette taille, le SDF simple suffit et le MTSDF n'apporte rien. */
export const MSDF_MIN_SIZE = 24;
/** La graisse où sont prises les lettres de la casse de plomb (trame en caractères). */
export const CLE_CASSE = "900|125";

type StylePolice = Pick<CSSStyleDeclaration, "fontFamily" | "fontWeight" | "fontStretch" | "fontVariationSettings" | "fontSize" | "fontStyle">;

/** La première police d'une liste CSS, sans guillemets, en minuscules. */
export const premierePolice = (famille: string) => (/^\s*(?:"([^"]*)"|'([^']*)'|([^,]*))/.exec(famille)?.slice(1).find((x) => x !== undefined) ?? "").trim().toLowerCase();

/**
 * La clé de planche d'un texte, ou `null` s'il n'en a pas l'usage : trop petit, italique, ou dans une autre police
 * qu'Archivo (la seule de l'atlas). Sans ce dernier contrôle, un titre en Bodoni 800 serait dessiné en Archivo 800.
 */
export function cleTitre(cs: StylePolice): string | null {
  if (!(Number.parseFloat(cs.fontSize) >= MSDF_MIN_SIZE) || (cs.fontStyle && cs.fontStyle !== "normal")) return null;
  if (!/^archivo( variable)?$/.test(premierePolice(cs.fontFamily))) return null;
  return `${cs.fontWeight}|${Math.round(Number.parseFloat(largeurPolice(cs.fontStretch, cs.fontVariationSettings)) || 100)}`;
}

/** Les clés des titres de la page, avant toute mise en page du texte : de quoi demander les planches dès le départ. */
export function clesTitres(racine: ParentNode = document): Set<string> {
  const cles = new Set<string>();
  const vus = new Set<Element>();
  for (const el of racine.querySelectorAll("[data-gl-text]")) {
    const textes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = textes.nextNode(); n; n = textes.nextNode()) {
      const parent = n.parentElement;
      if (!parent || vus.has(parent) || !(n as Text).data.trim()) continue;
      vus.add(parent);
      const cle = cleTitre(getComputedStyle(parent));
      if (cle) cles.add(cle);
    }
  }
  return cles;
}

export type Lecture = <T>(chemin: string, corps: (r: Response) => Promise<T>) => Promise<T | null>;

/** Le chargeur : une lecture de `display.json`, puis une par planche, chacune une seule fois. */
export class AtlasTitres {
  meta: MsdfMeta | null = null;
  readonly chargees = new Set<string>();
  private readonly lire: Lecture;
  private description: Promise<MsdfMeta | null> | null = null;
  private readonly planches = new Map<string, Promise<Blob | null>>();

  constructor(lire: Lecture) {
    this.lire = lire;
  }

  /** Demande les planches de ces clés ; celles que l'atlas n'a pas sont ignorées. Rend les nouvelles images. */
  async demander(cles: Iterable<string>): Promise<{ cle: string; x: number; blob: Blob }[]> {
    const voulues = [...new Set(cles)].filter((c) => !this.planches.has(c));
    if (!voulues.length) return [];
    this.description ??= this.lire("./msdf/display.json", (r) => r.json() as Promise<MsdfMeta>).catch(() => null);
    const meta = (this.meta = await this.description);
    const neuves = await Promise.all(
      voulues.map(async (cle) => {
        if (this.planches.has(cle)) return null;
        const planche = meta?.fonts[cle]?.planche;
        const lecture = planche ? this.lire(`./msdf/${planche.fichier}`, (r) => r.blob()).catch(() => null) : Promise.resolve(null);
        this.planches.set(cle, lecture);
        const blob = await lecture;
        return blob && planche ? { cle, x: planche.x, blob } : null;
      }),
    );
    return neuves.filter((n) => n !== null);
  }
}
