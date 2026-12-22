/**
 * Créateur — les courbes de niveau de la carte du bloc « Fonds d'archives ». Un relief inventé, toujours le même pour une
 * graine : aucun lieu réel. Les lignes sont tirées à la compilation (marching squares) et restent sans script.
 */
export const RELIEF_L = 48;
export const RELIEF_H = 36;

function alea(graine: number) {
  let s = graine >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 2 ** 32;
  };
}

/** Les altitudes, 0 à 1, sur une grille de (RELIEF_L + 1) × (RELIEF_H + 1) points : quelques sommets et une vallée. */
export function altitudes(graine: number): Float64Array {
  const r = alea(graine);
  const sommets = Array.from({ length: 7 }, () => ({ x: r() * RELIEF_L, y: r() * RELIEF_H, l: 5 + r() * 9, h: 0.45 + r() * 0.8, e: 0.6 + r() * 0.8 }));
  const [a, b, c] = [r() * 6, r() * 6, 0.12 + r() * 0.08];
  const z = new Float64Array((RELIEF_L + 1) * (RELIEF_H + 1));
  let min = Infinity, max = -Infinity;
  for (let y = 0; y <= RELIEF_H; y++)
    for (let x = 0; x <= RELIEF_L; x++) {
      let v = 0.10 * Math.sin(x * 0.31 + a) * Math.cos(y * 0.37 + b) + 0.05 * Math.sin(x * 0.83 + y * 0.41 + b);
      for (const s of sommets) v += s.h * Math.exp(-(((x - s.x) / s.l) ** 2 + ((y - s.y) / (s.l * s.e)) ** 2));
      v -= 0.45 * Math.exp(-(((y - RELIEF_H * 0.5 - Math.sin(x * c + a) * 7) / 2.6) ** 2));
      z[y * (RELIEF_L + 1) + x] = v;
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  return z.map((v) => (v - min) / (max - min));
}

/** Les lignes d'une altitude, chaînées, dans l'unité de la grille. */
export function ligneDeNiveau(z: Float64Array, niveau: number): [number, number][][] {
  const L = RELIEF_L + 1;
  // Une arête de la grille porte au plus un point : sa clé suffit à chaîner les segments.
  const points = new Map<string, [number, number]>();
  const voisins = new Map<string, string[]>();
  const lier = (p: string, q: string) => {
    for (const [u, v] of [[p, q], [q, p]] as const) voisins.set(u, [...(voisins.get(u) ?? []), v]);
  };
  const point = (x: number, y: number, dx: number, dy: number) => {
    const cle = `${x},${y},${dx}`;
    const a = z[y * L + x]!, b = z[(y + dy) * L + x + dx]!;
    const t = (niveau - a) / (b - a);
    points.set(cle, [x + dx * t, y + dy * t]);
    return cle;
  };
  for (let y = 0; y < RELIEF_H; y++)
    for (let x = 0; x < RELIEF_L; x++) {
      const [a, b, c, d] = [z[y * L + x]! > niveau, z[y * L + x + 1]! > niveau, z[(y + 1) * L + x + 1]! > niveau, z[(y + 1) * L + x]! > niveau];
      const c4: string[] = [];
      if (a !== b) c4.push(point(x, y, 1, 0));
      if (b !== c) c4.push(point(x + 1, y, 0, 1));
      if (c !== d) c4.push(point(x, y + 1, 1, 0));
      if (d !== a) c4.push(point(x, y, 0, 1));
      if (c4.length >= 2) lier(c4[0]!, c4[1]!);
      if (c4.length === 4) lier(c4[2]!, c4[3]!);
    }
  const lignes: [number, number][][] = [];
  const vus = new Set<string>();
  // Les lignes ouvertes d'abord, depuis un bout ; puis les boucles.
  const departs = [...voisins.keys()].sort((p, q) => voisins.get(p)!.length - voisins.get(q)!.length);
  for (const depart of departs) {
    if (vus.has(depart)) continue;
    const ligne: [number, number][] = [];
    let ici: string | undefined = depart;
    while (ici && !vus.has(ici)) {
      vus.add(ici);
      ligne.push(points.get(ici)!);
      ici = voisins.get(ici)!.find((v) => !vus.has(v));
    }
    if (voisins.get(depart)!.length === 2 && ligne.length > 3) ligne.push(ligne[0]!);
    if (ligne.length > 4) lignes.push(ligne);
  }
  return lignes;
}

/** Une ligne adoucie : ses points deviennent les commandes d'arcs qui se joignent à mi-chemin. */
function adoucir(ligne: [number, number][]) {
  const n = (v: number) => Math.round(v * 10);
  // Un point sur deux suffit à cette échelle ; les bouts restent.
  const p = ligne.filter((_, k) => k % 2 === 0 || k === ligne.length - 1);
  const boucle = p[0] === p.at(-1);
  const milieu = (a: [number, number], b: [number, number]) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
  let d = boucle ? `M${milieu(p[0]!, p[1]!)}Q` : `M${n(p[0]![0])} ${n(p[0]![1])}Q`;
  const arcs: string[] = [];
  for (let k = 1; k < p.length - 1; k++) arcs.push(`${n(p[k]![0])} ${n(p[k]![1])} ${milieu(p[k]!, p[k + 1]!)}`);
  if (boucle) arcs.push(`${n(p[0]![0])} ${n(p[0]![1])} ${milieu(p[0]!, p[1]!)}`);
  d += arcs.join(" ");
  return boucle ? `${d}Z` : `${d}L${n(p.at(-1)![0])} ${n(p.at(-1)![1])}`;
}

/** Les chemins SVG (viewBox 0 0 480 360), un par altitude ; une courbe sur quatre, la maîtresse, est plus épaisse. */
export function courbesDeNiveau(graine: number, niveaux = 13): { d: string; maitresse: boolean }[] {
  const z = altitudes(graine);
  return Array.from({ length: niveaux }, (_, i) => ({
    maitresse: i % 4 === 2,
    d: ligneDeNiveau(z, (i + 0.7) / niveaux).filter((l) => l.length > 9).map(adoucir).join(""),
  })).filter((c) => c.d);
}
