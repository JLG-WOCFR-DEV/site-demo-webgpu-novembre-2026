/**
 * La disposition en mémoire des structures WGSL : taille, alignement et décalage de chaque champ, d'après les règles
 * du langage (WGSL, « Memory Layout » : AlignOf, SizeOf, décalage = roundUp(AlignOf(champ), fin du précédent)).
 *
 * Le moteur écrit ses uniformes par position dans des Float32Array ; une structure WGSL qui gagne un champ sans que le
 * moteur suive ne lève aucune erreur. `disposition.test.ts` lit les sources WGSL avec ce module et compare chaque
 * structure aux tailles et décalages du moteur (`tampons.ts`).
 *
 * Couvre ce que les shaders du dépôt emploient : scalaires (`f32`, `u32`, `i32`, `f16`), vecteurs (`vec2f`…, `vec4<f32>`),
 * matrices (`mat2x2f`…`mat4x4f`), tableaux de taille fixe ou dynamique (`array<T, N>`, `array<T>`), `atomic<T>`,
 * structures imbriquées, attributs `@align(n)` et `@size(n)`. Les tailles interpolées (`${MAX_STAGES}`) sont déjà
 * résolues dans les chaînes exportées.
 *
 * Module sans DOM ni GPU : testé sous node.
 */

export type Champ = {
  nom: string;
  type: string;
  /** Décalage depuis le début de la structure, en octets. */
  decalage: number;
  taille: number;
  alignement: number;
};

export type Structure = {
  nom: string;
  taille: number;
  alignement: number;
  champs: Champ[];
};

type Disposition = { taille: number; alignement: number };

const arrondir = (n: number, a: number) => Math.ceil(n / a) * a;

const SCALAIRES: Record<string, Disposition> = {
  f32: { taille: 4, alignement: 4 },
  u32: { taille: 4, alignement: 4 },
  i32: { taille: 4, alignement: 4 },
  f16: { taille: 2, alignement: 2 },
  bool: { taille: 4, alignement: 4 },
};
/** Les suffixes des alias : `vec3f` = `vec3<f32>`, `vec2h` = `vec2<f16>`. */
const SUFFIXES: Record<string, string> = { f: "f32", u: "u32", i: "i32", h: "f16" };

function vecteur(n: number, s: Disposition): Disposition {
  // vec2 : 2 × s, aligné sur 2 × s ; vec3 et vec4 : alignés sur 4 × s, vec3 mesure 3 × s.
  return { taille: n * s.taille, alignement: (n === 2 ? 2 : 4) * s.alignement };
}

/** Sépare `a, b<c, d>, @e(f, g) h` au premier niveau de chevrons et de parenthèses. */
function separer(s: string): string[] {
  const parts: string[] = [];
  let prof = 0;
  let debut = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "<" || c === "(") prof++;
    else if (c === ">" || c === ")") prof--;
    else if (c === "," && prof === 0) {
      parts.push(s.slice(debut, i).trim());
      debut = i + 1;
    }
  }
  const fin = s.slice(debut).trim();
  if (fin) parts.push(fin);
  return parts;
}

/** Taille et alignement d'un type, les structures connues étant dans `structs`. */
export function dispositionDe(type: string, structs: ReadonlyMap<string, Structure>): Disposition & { dynamique?: boolean } {
  const t = type.replace(/\s+/g, "");
  if (SCALAIRES[t]) return SCALAIRES[t]!;
  let m = /^vec([234])([fuih])$/.exec(t);
  if (m) return vecteur(Number(m[1]), SCALAIRES[SUFFIXES[m[2]!]!]!);
  m = /^vec([234])<(\w+)>$/.exec(t);
  if (m) return vecteur(Number(m[1]), dispositionDe(m[2]!, structs));
  m = /^mat([234])x([234])([fh])$/.exec(t) ?? /^mat([234])x([234])<(\w+)>$/.exec(t);
  if (m) {
    // Une matrice C×R est un tableau de C colonnes vecR.
    const s = SCALAIRES[m[3]!.length === 1 ? SUFFIXES[m[3]!]! : m[3]!]!;
    const col = vecteur(Number(m[2]), s);
    return { taille: Number(m[1]) * arrondir(col.taille, col.alignement), alignement: col.alignement };
  }
  m = /^atomic<(\w+)>$/.exec(t);
  if (m) return dispositionDe(m[1]!, structs);
  m = /^array<(.+)>$/.exec(t);
  if (m) {
    const [elem, n] = separer(m[1]!);
    const e = dispositionDe(elem!, structs);
    const pas = arrondir(e.taille, e.alignement);
    // Tableau dynamique (dernier champ d'un tampon de stockage) : sa taille compte pour un élément.
    if (n === undefined) return { taille: pas, alignement: e.alignement, dynamique: true };
    const nombre = Number(n.replace(/[ui]$/, ""));
    if (!Number.isInteger(nombre) || nombre <= 0) throw new Error(`Taille de tableau illisible : ${type}`);
    return { taille: nombre * pas, alignement: e.alignement };
  }
  const s = structs.get(t);
  if (s) return s;
  throw new Error(`Type WGSL inconnu : ${type}`);
}

/** Le pas d'un élément de tableau de ce type (`array<T>`) : sa taille arrondie à son alignement. */
export function pas(type: string, structs: ReadonlyMap<string, Structure>) {
  const d = dispositionDe(type, structs);
  return arrondir(d.taille, d.alignement);
}

const sansCommentaires = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

/**
 * Les structures d'une source WGSL, dans l'ordre de déclaration (une structure peut en contenir une autre déclarée
 * avant elle). Les structures d'entrée et de sortie des étapes (`@builtin`, `@location`) sont lues aussi ; leur
 * disposition n'a pas de sens en mémoire mais ne gêne pas.
 */
export function structures(source: string): Map<string, Structure> {
  const src = sansCommentaires(source);
  const out = new Map<string, Structure>();
  const re = /\bstruct\s+(\w+)\s*\{([\s\S]*?)\}/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    const nom = m[1]!;
    const corps = m[2]!;
    const champs: Champ[] = [];
    let fin = 0;
    let alignement = 1;
    for (const brut of separer(corps)) {
      const decl = brut.trim();
      if (!decl) continue;
      const attrs: Record<string, number> = {};
      let reste = decl;
      for (let a = /^@(\w+)(?:\(([^)]*)\))?\s*/.exec(reste); a; a = /^@(\w+)(?:\(([^)]*)\))?\s*/.exec(reste)) {
        if (a[1] === "align" || a[1] === "size") attrs[a[1]] = Number(a[2]);
        reste = reste.slice(a[0].length);
      }
      const d = /^(\w+)\s*:\s*([\s\S]+)$/.exec(reste);
      if (!d) throw new Error(`Champ illisible dans ${nom} : ${decl}`);
      const type = d[2]!.trim();
      if (/@(builtin|location)\b/.test(decl)) {
        champs.push({ nom: d[1]!, type, decalage: -1, taille: 0, alignement: 0 });
        continue;
      }
      const disp = dispositionDe(type, out);
      const al = attrs.align ?? disp.alignement;
      const taille = attrs.size ?? disp.taille;
      const decalage = arrondir(fin, al);
      champs.push({ nom: d[1]!, type, decalage, taille, alignement: al });
      fin = decalage + taille;
      alignement = Math.max(alignement, al);
    }
    out.set(nom, { nom, taille: arrondir(fin, alignement), alignement, champs });
  }
  return out;
}

/** Le décalage (octets) d'un champ ; lève une erreur s'il n'existe pas. */
export function decalage(s: Structure, champ: string) {
  const c = s.champs.find((c) => c.nom === champ);
  if (!c) throw new Error(`${s.nom} n'a pas de champ ${champ}`);
  return c.decalage;
}
