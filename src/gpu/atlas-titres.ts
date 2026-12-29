/**
 * L'atlas des titres (MTSDF, tools/msdf.py), chargé par graisse et par famille de lettres (courantes ; chiffres et
 * signes ; rares) : une page ne télécharge que les planches dont ses titres ont des lettres, et rien du tout si ses
 * titres ne sont pas en Archivo.
 *
 * Les planches gardent leur place dans une seule texture (`display.json` dit où) : les shaders et les coordonnées des
 * glyphes ne changent pas. Une planche demandée plus tard (un titre dont la graisse ou le texte change) s'ajoute sans gêner les autres.
 */
import { largeurPolice } from "./atlas.ts";

/** x, y, largeur, hauteur dans la texture ; décalages depuis le haut de ligne. */
export type Glyphe = [number, number, number, number, number, number];
/** Une image, voisine de display.json, à poser en (x, y) dans la texture. */
export type PlancheTitres = { fichier: string; x: number; y: number; lettres: string };

export type MsdfMeta = {
  size: number;
  range: number;
  width: number;
  height: number;
  /** Par clé « graisse|largeur » : ses planches et ses glyphes. */
  fonts: Record<string, { base: number; planches: PlancheTitres[]; chars: Record<string, Glyphe> }>;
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

/** Le texte que ces balises contiennent n'est jamais dessiné par le GPU (dans un fond animé, il serait sous la toile du fond). */
export const SANS_LETTRES = "a, button, label, input, select, textarea, pre, .sr-only, [data-gl-skip], [data-fond]";
/** Des lettres à dessiner, par clé de planche. */
export type LettresVoulues = Map<string, Set<string>>;
export const vouloir = (v: LettresVoulues, cle: string, lettres: Iterable<string>) => {
  let s = v.get(cle);
  if (!s) v.set(cle, (s = new Set()));
  for (const c of lettres) if (c.trim()) s.add(c); // une espace ne se dessine pas
};

/** Les lettres des titres de la page, avant toute mise en page du texte : de quoi demander les planches dès le départ. */
export function lettresTitres(racine: ParentNode = document): LettresVoulues {
  const voulues: LettresVoulues = new Map();
  for (const el of racine.querySelectorAll("[data-gl-text]")) {
    const textes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = textes.nextNode(); n; n = textes.nextNode()) {
      const parent = n.parentElement;
      const texte = (n as Text).data;
      if (!parent || !texte.trim() || parent.closest(SANS_LETTRES)) continue;
      const cs = getComputedStyle(parent);
      const cle = cleTitre(cs);
      if (cle) vouloir(voulues, cle, cs.textTransform === "uppercase" ? texte.toLocaleUpperCase("fr") : texte);
    }
  }
  return voulues;
}

export type Lecture = <T>(chemin: string, corps: (r: Response) => Promise<T>) => Promise<T | null>;
export type ImagePlanche = { cle: string; planche: PlancheTitres; blob: Blob };

/** Le chargeur : une lecture de `display.json`, puis une par planche, chacune une seule fois. */
export class AtlasTitres {
  meta: MsdfMeta | null = null;
  /** Change à chaque planche posée. */
  version = 0;
  /** Par clé, les glyphes des planches déjà en texture. */
  private readonly pretes = new Map<string, Record<string, Glyphe>>();
  private readonly lire: Lecture;
  private description: Promise<MsdfMeta | null> | null = null;
  private readonly demandees = new Set<string>();

  constructor(lire: Lecture) {
    this.lire = lire;
  }

  get vide() {
    return !this.pretes.size;
  }
  glyphes(cle: string): Record<string, Glyphe> | undefined {
    return this.pretes.get(cle);
  }
  /** La planche est en texture : ses lettres peuvent être dessinées. */
  poser({ cle, planche }: Pick<ImagePlanche, "cle" | "planche">) {
    const chars = this.meta!.fonts[cle]!.chars;
    const pretes = this.pretes.get(cle) ?? {};
    for (const c of planche.lettres) pretes[c] = chars[c]!;
    this.pretes.set(cle, pretes);
    this.version++;
  }

  /**
   * Demande les planches qui portent ces lettres (et la casse de plomb si `casse`) ; une clé ou une lettre que l'atlas
   * n'a pas est ignorée. Rend les nouvelles images.
   */
  async demander(voulues: LettresVoulues, casse = false): Promise<ImagePlanche[]> {
    if (!voulues.size && !casse) return [];
    this.description ??= this.lire("./msdf/display.json", (r) => r.json() as Promise<MsdfMeta>).catch(() => null);
    const meta = (this.meta = await this.description);
    if (!meta) return [];
    const lettresDe = (cle: string) => [...(voulues.get(cle) ?? []), ...(casse && cle === CLE_CASSE ? (meta.ramp ?? []) : [])];
    const neuves = await Promise.all(
      Object.entries(meta.fonts).flatMap(([cle, fonte]) => {
        const lettres = lettresDe(cle);
        return fonte.planches
          .filter((p) => !this.demandees.has(p.fichier) && lettres.some((c) => p.lettres.includes(c)))
          .map(async (planche) => {
            this.demandees.add(planche.fichier);
            const blob = await this.lire(`./msdf/${planche.fichier}`, (r) => r.blob()).catch(() => null);
            return blob && { cle, planche, blob };
          });
      }),
    );
    return neuves.filter((n) => n !== null);
  }
}
