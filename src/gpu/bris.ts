/**
 * Bris de verre pour les diaporamas. Quatre gestes inspirés de Breaking Glass Transitions
 * (Codrops), géométrie et animation propres à Presse. Une triangulation à la capture,
 * puis un seul dessin par image. Les coordonnées restent dans le repère de la photo.
 */
type Point = [number, number];

/** Coupe convexe par la médiatrice séparant deux germes, ou par un bord de la vitre. */
function couper(poly: Point[], nx: number, ny: number, limite: number): Point[] {
  const sortie: Point[] = [];
  let a = poly.at(-1)!;
  for (const b of poly) {
    const da = a[0] * nx + a[1] * ny - limite;
    const db = b[0] * nx + b[1] * ny - limite;
    if ((da > 0) !== (db > 0)) {
      const t = da / (da - db);
      sortie.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    if (db <= 0) sortie.push(b);
    a = b;
  }
  return sortie;
}

export function fracturer(rapport: number, graine: number, trempe: boolean, retour: boolean) {
  // Unités isotropes, hauteur de la vitre = 1. Les sommets sont ensuite stockés en UV.
  let etat = Math.floor(graine * 1000003) | 0;
  const hasard = () => ((etat = (Math.imul(etat, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const x = (0.57 + hasard() * 0.19);
  const cx = (retour ? 1 - x : x) * rapport;
  const cy = 0.32 + hasard() * 0.31;
  const sommets: number[] = [];
  const eclat = (poly: Point[]) => {
    if (poly.length < 3) return;
    let mx = 0, my = 0;
    for (const [px, py] of poly) { mx += px; my += py; }
    mx /= poly.length;
    my /= poly.length;
    const alea = hasard();
    // Les triangles d'un même morceau partagent leur pivot et leur impulsion.
    // La distance vaut zéro uniquement sur le pourtour, jamais sur les diagonales internes.
    const sommet = (p: Point, d: number) => sommets.push(p[0] / rapport, p[1], mx / rapport, my, d, alea);
    let a = poly.at(-1)!;
    for (const b of poly) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const aire2 = Math.abs(dx * (my - a[1]) - dy * (mx - a[0]));
      if (aire2 > 1e-11) {
        sommet(a, 0);
        sommet(b, 0);
        sommet([mx, my], aire2 / Math.hypot(dx, dy));
      }
      a = b;
    }
  };

  if (trempe) {
    // Cellules de Voronoï compactes, avec une densité bornée même sur un écran large.
    const cols = Math.max(2, Math.round(Math.sqrt(1050 * rapport)));
    const lignes = Math.max(2, Math.round(1050 / cols));
    const dx = rapport / cols, dy = 1 / lignes;
    const points = Array.from({ length: cols * lignes }, (_, i): Point =>
      [(i % cols + 0.16 + hasard() * 0.68) * dx, (Math.floor(i / cols) + 0.16 + hasard() * 0.68) * dy]);
    for (let j = 0; j < lignes; j++) for (let i = 0; i < cols; i++) {
      const [px, py] = points[j * cols + i]!;
      let poly: Point[] = [[0, 0], [rapport, 0], [rapport, 1], [0, 1]];
      for (let v = Math.max(0, j - 2); v <= Math.min(j + 2, lignes - 1); v++) {
        for (let u = Math.max(0, i - 2); u <= Math.min(i + 2, cols - 1); u++) {
          if (v === j && u === i) continue;
          const [qx, qy] = points[v * cols + u]!;
          const nx = qx - px, ny = qy - py;
          poly = couper(poly, nx, ny, (nx * (qx + px) + ny * (qy + py)) / 2);
        }
      }
      eclat(poly);
    }
  } else {
    // Les rayons et les couronnes partagent leurs sommets. La densité décroît loin du choc.
    const n = 29;
    const champ = Math.hypot(rapport, 1);
    const rayons = Array.from({ length: n }, (_, i) => {
      const angle = (i + hasard() * 0.68) * Math.PI * 2 / n;
      return Array.from({ length: 10 }, (_, k): Point => {
        const r = k === 0 ? 0 : champ * ((k + hasard() * 0.55) / 9) ** 2.45;
        return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
      });
    });
    for (let i = 0; i < n; i++) {
      const a = rayons[i]!, b = rayons[(i + 1) % n]!;
      for (let k = 1; k < a.length; k++) {
        let poly = [a[k - 1]!, a[k]!, b[k]!, b[k - 1]!];
        poly = couper(couper(poly, 1, 0, rapport), -1, 0, 0);
        poly = couper(couper(poly, 0, 1, 1), 0, -1, 0);
        eclat(poly);
      }
    }
  }
  return { sommets: new Float32Array(sommets), x: cx / rapport, y: cy };
}

export const BRIS_WGSL = /* wgsl */ `
struct Parametres {
  res: vec4f,
  temps: vec4f, // progression, variante, graine, retour
  choc: vec4f,
};
@group(0) @binding(0) var<uniform> u: Parametres;
@group(0) @binding(1) var filtre: sampler;
@group(0) @binding(2) var photo: texture_2d<f32>;

struct Sortie {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) tranche: vec2f,
  @location(2) normale: vec3f,
  @location(3) mouvement: vec2f,
};
fn tourner(v: vec2f, a: f32) -> vec2f {
  return mat2x2f(cos(a), sin(a), -sin(a), cos(a)) * v;
}
fn incliner(v: vec3f, angles: vec3f) -> vec3f {
  let a = tourner(v.yz, angles.x);
  let b = tourner(vec2f(v.x, a.y), angles.y);
  return vec3f(tourner(vec2f(b.x, a.x), angles.z), b.y);
}
@vertex fn vs(@location(0) geom: vec4f, @location(1) bord: vec2f) -> Sortie {
  let p = u.temps.x;
  let mode = i32(u.temps.y);
  let taille = vec2f(u.res.x / u.res.y, 1.);
  let impact = u.choc.xy * taille;
  let pivot = geom.zw * taille;
  let rayon = pivot - impact;
  let dist = length(rayon);
  let sens = rayon / max(dist, 0.001);
  let alea = bord.y;
  let bruit = fract(alea * vec3f(71.3, 41.7, 17.1)) - 0.5;
  let radial = min(1., dist / length(taille) * 1.6);
  let fissure = smoothstep(0., 0.038, p - radial * select(0.14, 0.055, mode == 1));
  var t = max(0., (p - 0.105 - 0.23 * radial - 0.08 * alea) / 0.57);
  var angles = vec3f(0.);
  var point = vec3f(geom.xy * taille, 0.);
  var opacite = 1. - smoothstep(0.88, 1., p);

  if (mode == 2) {
    // Feuilleté : le film retient les éclats. La déformation ne dépend que du sommet,
    // les arêtes voisines restent donc cousues pendant le basculement.
    let bordHaut = select(1. - geom.x, geom.x, u.temps.w > 0.);
    let pli = smoothstep(0.22 + 0.22 * bordHaut, 0.94, p);
    let angle = pli * 2.15 * (1. - 0.36 * geom.y);
    let h = 1. - geom.y;
    let creux = 0.065 * exp(-6. * length(point.xy - impact)) * smoothstep(0., 0.09, p);
    point.y = 1. - h * cos(angle) + 0.46 * pli * pli;
    point.z = h * sin(angle) * 0.64 - creux;
    angles = vec3f(-angle, pli * 0.28, 0.) + bruit * 0.24 * fissure;
  } else {
    var vitesse = vec3f(sens * 0.31 + bruit.xy * 0.38, bruit.z * 1.22 + 0.18);
    var chute = 1.82;
    if (mode == 1) {
      // Trempé : d'abord par grappes, puis chaque petit grain reprend son élan.
      let groupe = floor(pivot * 6.);
      let phase = fract(sin(dot(groupe, vec2f(19.3, 81.1))) * 724.5);
      t = max(0., (p - 0.075 - 0.29 * radial - 0.085 * phase) / 0.54);
      vitesse = vec3f(sens * (0.09 + 0.34 * exp(-dist * 6.)) + vec2f(phase - 0.5, 0.) * 0.24,
                       phase * 0.5) + bruit * smoothstep(0.05, 0.42, t) * 0.52;
      chute = 1.59;
    }
    angles = (bruit * vec3f(9., 7., 4.) + vec3f(0.7, -0.5, 0.)) * t;
    var origine = vec3f(pivot, 0.) + vitesse * t + vec3f(0., chute * t * t, 0.);
    if (mode == 3) {
      // L'impact sur le plan est la racine positive de la trajectoire verticale.
      let sol = 0.83 + 0.16 * alea;
      let vy = vitesse.y - 0.22;
      let contact = (sqrt(max(0., vy * vy + 4. * chute * max(0., sol - pivot.y))) - vy) / (2. * chute);
      let apres = max(0., t - contact);
      let rebond = max(0., (vy + 2. * chute * contact) * 0.33 * apres - chute * apres * apres);
      let pose = smoothstep(contact, contact + 0.21, t);
      origine.y = select(pivot.y + vy * t + chute * t * t, sol - rebond, t >= contact);
      origine.z = -t * 0.42;
      angles = mix(angles, vec3f(1.44, 0., bruit.z * 3.), pose);
      opacite *= 1. - smoothstep(0.71 + alea * 0.14, 1., p);
    }
    let retrait = 1. - 0.024 * fissure - min(0.14, t * 0.16);
    point = origine + incliner(vec3f((point.xy - pivot) * retrait, 0.), angles);
  }
  let profondeur = 1. - point.z / 1.85;
  var o: Sortie;
  o.pos = vec4f((point.xy / taille - 0.5) * vec2f(2., -2.), 0., profondeur);
  o.uv = geom.xy;
  o.tranche = vec2f(bord.x * u.res.y, alea);
  o.normale = incliner(vec3f(0., 0., 1.), angles);
  o.mouvement = vec2f(fissure, opacite);
  return o;
}
@fragment fn fs(i: Sortie) -> @location(0) vec4f {
  let n = normalize(i.normale);
  let fissure = i.mouvement.x;
  let bord = 1. - smoothstep(0., 1.45, i.tranche.x / max(0.1, fwidth(i.tranche.x)));
  let reflet = pow(max(0., dot(n, normalize(vec3f(-0.45, -0.52, 1.)))), 18.);
  let fresnel = pow(1. - abs(n.z), 3.);
  let eclat = fissure * (0.28 + i.tranche.y * 0.72);
  let decalage = (n.xy * 0.019 + (i.tranche.y - 0.5) * 0.007) * fissure;
  let uv = i.uv + decalage;
  let frange = decalage * 0.085;
  var couleur = vec3f(textureSample(photo, filtre, uv + frange).r,
                      textureSample(photo, filtre, uv).g, textureSample(photo, filtre, uv - frange).b);
  couleur *= 1. - eclat * (0.09 + 0.24 * abs(n.x));
  couleur += vec3f(0.77, 0.93, 1.) * eclat * (0.59 * bord + 0.57 * fresnel + 0.62 * reflet);
  return vec4f(couleur, i.mouvement.y);
}
`;
