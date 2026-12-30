import { biseauUtile, fusionDe, lectureDe, reglagesDe } from "../presse/verre.ts";
import { budgetDecoratif, type PalierDecoratif } from "./governor.ts";

/** Chaque groupe lit la même scène HDR, avant la composition et le bloom. Le minimum lissé garde aussi la
 * normale analytique des bords : même entre trois surfaces, la zone soudée forme une seule lentille. */
export const VERRE_HDR = /* wgsl */ `
struct Surface {
  rect: vec4f,
  optique: vec4f,
  voile: vec4f,
  zone: vec4f,
  groupe: vec4f,
};
@group(0) @binding(0) var<storage, read> surfaces: array<Surface>;
@group(0) @binding(1) var fond: texture_2d<f32>;
@group(0) @binding(2) var filtrage: sampler;
struct Sommet {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) debut: u32,
};
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) debut: u32) -> Sommet {
  let s = surfaces[debut];
  let p = mix(s.zone.xy, s.zone.zw, vec2f(f32(i & 1u), f32(i >> 1u))) / s.groupe.xy;
  return Sommet(vec4f(p * vec2f(2, -2) + vec2f(-1, 1), 0, 1), debut);
}
// Profondeur : le rectangle arrondi réel. Direction : le même contour arrondi au moins au biseau (borné à la
// demi-taille), comme la carte du moteur css : elle tourne sans pli dans les coins vifs.
fn bord(p: vec2f, s: Surface) -> vec3f {
  let delta = p - s.rect.xy;
  let q = abs(delta) - s.rect.zw + s.optique.x;
  let distance = length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - s.optique.x;
  let rn = min(max(s.optique.x, s.optique.z), min(s.rect.z, s.rect.w));
  let qn = abs(delta) - s.rect.zw + rn;
  let dehors = max(qn, vec2f(0));
  let longueur = length(dehors);
  let axe = select(vec2f(0, 1), vec2f(1, 0), qn.x > qn.y);
  let normale = select(axe, dehors / max(longueur, 0.0001), longueur > 0.0001);
  return vec3f(normale * sign(delta), distance);
}
// Givre : neuf lectures (centre et anneau) dans le niveau réduit qui correspond au rayon : un flou large sans grain,
// pour le coût d'un flou étroit. Le rayon est en px de la texture.
fn givre(uv: vec2f, rayon: f32, lod: f32) -> vec3f {
  let taille = vec2f(textureDimensions(fond));
  var somme = textureSampleLevel(fond, filtrage, uv, lod).rgb * 0.2;
  for (var i = 0u; i < 8u; i++) {
    let a = f32(i) * 0.7853982;
    let decalage = vec2f(cos(a), sin(a)) * rayon * 0.7 / taille;
    somme += textureSampleLevel(fond, filtrage, uv + decalage, lod).rgb * 0.1;
  }
  return somme;
}
@fragment fn fs(v: Sommet) -> @location(0) vec4f {
  let premiere = surfaces[v.debut];
  let ecran = premiere.groupe.xy;
  let uv = v.position.xy / vec2f(textureDimensions(fond));
  let p = uv * ecran;
  var b = bord(p, premiere);
  var optique = premiere.optique;
  var voile = premiere.voile;
  let k = premiere.groupe.w;
  for (var i = 1u; i < u32(premiere.groupe.z); i++) {
    let s = surfaces[v.debut + i];
    let voisin = bord(p, s);
    let h = clamp(0.5 + 0.5 * (voisin.z - b.z) / max(k, 0.0001), 0.0, 1.0);
    b = mix(voisin, b, h) - vec3f(0, 0, k * h * (1.0 - h));
    optique = mix(s.optique, optique, h);
    voile = mix(s.voile, voile, h);
  }
  // Lissage du contour sur un pixel de la texture, quelle que soit la densité de l'écran.
  let texels = f32(textureDimensions(fond).x) / ecran.x;
  let lissage = 0.6 / texels;
  let couverture = 1.0 - smoothstep(-lissage, lissage, b.z);
  if (couverture <= 0.0) { discard; }
  let profondeur = max(-b.z, 0.0);
  let bordure = 1.0 - smoothstep(0.0, optique.z, profondeur);
  let normale = b.xy / max(length(b.xy), 0.001);
  let deviation = bordure * optique.y;
  let refracte = uv - normale * deviation / ecran;
  // Le flou se règle à part de la réfraction : niveau réduit choisi par le rayon (en px de la texture).
  let rayonGivre = optique.w * texels;
  let niveaux = f32(textureNumLevels(fond) - 1u);
  let lod = clamp(log2(max(rayonGivre, 1.0)) - 1.0, 0.0, niveaux);
  var couleur: vec3f;
  if (optique.w > 0.01) {
    couleur = givre(refracte, rayonGivre, lod);
  } else {
    couleur = textureSampleLevel(fond, filtrage, refracte, 0.0).rgb;
  }
  if (deviation > 0.01) {
    // Dispersion limitée à 1,4 px CSS au biseau, ajoutée en écart au centre : elle garde le flou du givre.
    let dispersion = normale * min(1.4, deviation * 0.032) / ecran;
    let lodD = select(0.0, min(lod + 1.0, niveaux), optique.w > 0.01);
    let centre = textureSampleLevel(fond, filtrage, refracte, lodD).rgb;
    couleur.r += textureSampleLevel(fond, filtrage, refracte - dispersion, lodD).r - centre.r;
    couleur.b += textureSampleLevel(fond, filtrage, refracte + dispersion, lodD).b - centre.b;
  }
  // Reflet du côté de la lumière, contre-reflet plus faible sur le versant opposé.
  let reflet = pow(bordure, 4.0) * (0.12 + 0.28 * max(dot(normale, vec2f(-0.6, -0.8)), 0.0)
    + 0.1 * max(dot(normale, vec2f(0.6, 0.8)), 0.0));
  // Concentration de lumière juste à l'intérieur du biseau, sur son versant opposé à la source.
  let distanceFoyer = (b.z + optique.z * 0.52) / max(0.9, optique.z * 0.13);
  let caustique = exp(-distanceFoyer * distanceFoyer) * max(dot(normale, vec2f(0.6, 0.8)), 0.0)
    * min(optique.y / 44.0, 1.0) * 0.12;
  // La tranche du verre retient un peu de lumière : une ombre très légère sur les premiers pixels.
  let tranche = 1.0 - 0.05 * exp(-profondeur / max(1.0, optique.z * 0.3));
  couleur = mix(couleur * tranche, voile.rgb, voile.a) + reflet + caustique;
  return vec4f(couleur * couverture, couverture);
}
`;

/** Réduction de moitié d'un niveau au suivant : une lecture bilinéaire au centre de quatre texels. */
export const REDUIRE = /* wgsl */ `
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var filtrage: sampler;
struct Sortie { @builtin(position) position: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Sortie {
  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Sortie(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
}
@fragment fn fs(v: Sortie) -> @location(0) vec4f {
  return textureSampleLevel(source, filtrage, v.uv, 0.0);
}
`;

/** Niveaux réduits de la copie du fond : 6 suffisent au flou le plus large (24 px CSS, écran dense). */
export const niveauxGivre = (largeur: number, hauteur: number): number =>
  Math.max(1, Math.min(7, Math.floor(Math.log2(Math.max(1, largeur, hauteur))) + 1));

/**
 * Combien de niveaux réduits le flou de `rayon` px (de la texture) va lire, au plus `disponibles`. Même calcul que le
 * shader : `lod = log2(rayon) − 1`, filtré entre deux niveaux, et un niveau de plus pour la dispersion du biseau.
 * La vue liée au shader s'arrête à ce compte : un niveau non recalculé garderait l'image d'une scène passée.
 */
export function niveauxPourRayon(rayon: number, disponibles: number): number {
  if (!(rayon > 0)) return 0;
  return Math.min(Math.max(0, disponibles), Math.ceil(Math.max(0, Math.log2(Math.max(rayon, 1)) - 1)) + 1);
}

/** Estime les octets VRAM de la texture `fond-verre-hdr` (tous ses niveaux, calculés ou non) et du tampon de surfaces. */
export function estimerOctetsVerreHdr(
  largeur: number,
  hauteur: number,
  niveaux: number,
  surfaces: number,
  octetsParPixel = 8,
): number {
  let pixels = 0;
  let w = Math.max(1, Math.round(largeur));
  let h = Math.max(1, Math.round(hauteur));
  for (let i = 0; i < Math.max(1, niveaux); i++) {
    pixels += w * h;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return pixels * octetsParPixel + Math.max(0, surfaces) * STRIDE * 4;
}

export interface MesureVerreHdr {
  readonly lentillesActives: number;
  readonly groupesActifs: number;
  readonly givre: boolean;
  readonly niveauxReduits: number;
  /** Étapes de rendu ajoutées à l'image : une par niveau réduit, plus le verre. */
  readonly etapes: number;
  readonly octetsEstimes: number;
  readonly palierDecoratif: PalierDecoratif;
  readonly echelleFlou: number;
  readonly netteteTexte: 1;
}

const STRIDE = 20;

interface SurfaceCache {
  el: HTMLElement;
  visibleStyle: boolean;
  rayonValeur: number;
  rayonPct: boolean;
  biseau: number;
  refraction: number;
  flouBrut: number;
  r: number;
  g: number;
  b: number;
  a: number;
  cleGroupe: Element;
  fusion: number;
}

interface SurfaceActive {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  rayon: number;
  refraction: number;
  biseau: number;
  flou: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

interface Groupe {
  surfaces: SurfaceActive[];
  zone0: number;
  zone1: number;
  zone2: number;
  zone3: number;
  fusion: number;
}

export async function creerVerreHdr(device: GPUDevice, format: GPUTextureFormat, sampler: GPUSampler, reveiller: () => void) {
  const module = device.createShaderModule({ label: "verre-hdr", code: VERRE_HDR });
  const melange: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
  const pipeline = await device.createRenderPipelineAsync({
    label: "verre-hdr", layout: "auto", vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format, blend: { color: melange, alpha: melange } }] },
    primitive: { topology: "triangle-strip" },
  });
  const moduleReduire = device.createShaderModule({ label: "verre-hdr-reduire", code: REDUIRE });
  const reduire = await device.createRenderPipelineAsync({
    label: "verre-hdr-reduire", layout: "auto", vertex: { module: moduleReduire, entryPoint: "vs" },
    fragment: { module: moduleReduire, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });

  let geometrieSale = true;
  let stylesSales = true;
  let transitionsEnCours = 0;
  let dernierW = -1;
  let dernierH = -1;
  let dernierSommaire = false;
  let dernierPlat = false;

  const invaliderGeometrie = () => {
    geometrieSale = true;
  };
  const invaliderTout = () => {
    geometrieSale = true;
    stylesSales = true;
  };
  const onPlat = () => {
    invaliderTout();
    reveiller();
  };
  const onDebutAnim = () => {
    transitionsEnCours++;
    geometrieSale = true;
  };
  const onFinAnim = () => {
    transitionsEnCours = Math.max(0, transitionsEnCours - 1);
    geometrieSale = true;
  };

  const plat = matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  plat.addEventListener("change", onPlat);
  window.addEventListener("scroll", invaliderGeometrie, { capture: true, passive: true });
  window.addEventListener("resize", invaliderGeometrie, { passive: true });
  document.addEventListener("transitionrun", onDebutAnim, { capture: true, passive: true });
  document.addEventListener("transitionend", onFinAnim, { capture: true, passive: true });
  document.addEventListener("transitioncancel", onFinAnim, { capture: true, passive: true });
  document.addEventListener("animationstart", onDebutAnim, { capture: true, passive: true });
  document.addEventListener("animationend", onFinAnim, { capture: true, passive: true });
  document.addEventListener("animationcancel", onFinAnim, { capture: true, passive: true });

  const mo = typeof MutationObserver !== "undefined"
    ? new MutationObserver((records) => {
        for (const rec of records) {
          if (rec.type === "attributes" && rec.attributeName === "data-verre-gpu-actif") continue;
          invaliderTout();
          return;
        }
      })
    : null;
  if (mo && document.body) mo.observe(document.body, { subtree: true, childList: true, attributes: true });

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(invaliderGeometrie) : null;
  if (ro && document.body) ro.observe(document.body);

  let tampon: GPUBuffer | undefined;
  let donnees = new Float32Array(0);
  let copie: GPUTexture | undefined;
  let liaison: GPUBindGroup | undefined;
  /** Une liaison et une vue de destination par niveau réduit (niveau n lu, n + 1 écrit). */
  let reductions: { liaison: GPUBindGroup; cible: GPUTextureView }[] = [];
  /** Niveaux réduits lisibles par la liaison courante. */
  let niveauxLies = -1;
  /** Le plus grand rayon de flou de l'image (px CSS) ; 0 : aucun verre dépoli, aucun niveau réduit à calculer. */
  let flouMax = 0;
  let largeurCss = 1;
  let debuts: number[] = [];
  let cacheElements: SurfaceCache[] = [];
  let derniereMesure: MesureVerreHdr = {
    lentillesActives: 0,
    groupesActifs: 0,
    givre: false,
    niveauxReduits: 0,
    etapes: 0,
    octetsEstimes: 0,
    palierDecoratif: "plein",
    echelleFlou: 1,
    netteteTexte: 1,
  };
  let echelleFlouCourante = 1;
  let palierCourant: PalierDecoratif = "plein";
  const capacite = Math.floor(Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) / (STRIDE * 4));
  let actifs = new Set<HTMLElement>();
  let visibles = new Set<HTMLElement>();

  function publierMesure(m: MesureVerreHdr) {
    derniereMesure = m;
    (globalThis as { __presseVerreMesure?: MesureVerreHdr }).__presseVerreMesure = m;
  }

  function marquer(suivants: Set<HTMLElement>) {
    for (const el of actifs) if (!suivants.has(el)) el.removeAttribute("data-verre-gpu-actif");
    for (const el of suivants) if (!actifs.has(el)) el.setAttribute("data-verre-gpu-actif", "");
    actifs = suivants;
  }

  function collecterStyles() {
    stylesSales = false;
    const liste: SurfaceCache[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("[data-verre]")) {
      const lire = lectureDe(el);
      if (lire("data-verre-moteur")?.trim().toLowerCase() !== "webgpu") continue;
      const css = getComputedStyle(el);
      const visibleStyle = css.visibility === "visible" && el.checkVisibility?.({ opacityProperty: true }) !== false;
      const groupe = el.closest("[data-verre-groupe]");
      const fusion = fusionDe(groupe?.getAttribute("data-verre-fusion"));
      const cleGroupe = fusion > 0 && groupe ? groupe : el;
      const { biseau, refraction, flou, materiau, teinte } = reglagesDe(lire);
      const flouBrut = lire("data-verre-flou") === null ? 0 : flou;
      const rayonRaw = css.borderTopLeftRadius;
      const rayonValeur = parseFloat(rayonRaw) || 0;
      const rayonPct = rayonRaw.includes("%");
      const rgb = parseInt(teinte.slice(1), 16);
      const teinteActive = materiau === "teinte";
      liste.push({
        el,
        visibleStyle,
        rayonValeur,
        rayonPct,
        biseau,
        refraction,
        flouBrut,
        r: (rgb >> 16) / 255,
        g: ((rgb >> 8) & 255) / 255,
        b: (rgb & 255) / 255,
        a: teinteActive ? 0.22 : 0.025,
        cleGroupe,
        fusion,
      });
    }
    cacheElements = liste;
  }

  return {
    preparer(w: number, h: number, sommaire: boolean) {
      const budget = budgetDecoratif();
      const estPlat = plat.matches;
      const changementVue = w !== dernierW || h !== dernierH || sommaire !== dernierSommaire || estPlat !== dernierPlat;
      const changementBudget = budget.echelleFlou !== echelleFlouCourante || budget.palier !== palierCourant;
      if (!geometrieSale && !stylesSales && transitionsEnCours === 0 && !changementVue && !changementBudget) {
        return;
      }

      dernierW = w;
      dernierH = h;
      dernierSommaire = sommaire;
      dernierPlat = estPlat;
      echelleFlouCourante = budget.echelleFlou;
      palierCourant = budget.palier;
      geometrieSale = false;

      visibles = new Set();
      debuts = [];
      flouMax = 0;
      largeurCss = Math.max(1, w);
      const groupes = new Map<Element, Groupe>();

      if (!estPlat && !sommaire) {
        if (stylesSales) collecterStyles();
        for (const item of cacheElements) {
          if (visibles.size >= capacite) break;
          if (!item.visibleStyle || !item.el.isConnected) continue;
          const r = item.el.getBoundingClientRect();
          if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= w || r.top >= h) continue;
          let g = groupes.get(item.cleGroupe);
          if (!g) {
            g = { surfaces: [], zone0: Infinity, zone1: Infinity, zone2: -Infinity, zone3: -Infinity, fusion: item.fusion };
            groupes.set(item.cleGroupe, g);
          }
          const flouActif = item.flouBrut > 0 ? item.flouBrut * echelleFlouCourante : 0;
          flouMax = Math.max(flouMax, flouActif);
          const hw = r.width / 2;
          const hh = r.height / 2;
          const rayon = Math.min(hw, hh, item.rayonPct ? (item.rayonValeur * Math.min(r.width, r.height)) / 100 : item.rayonValeur);
          g.surfaces.push({
            cx: r.x + hw,
            cy: r.y + hh,
            hw,
            hh,
            rayon,
            refraction: item.refraction,
            biseau: biseauUtile(item.biseau, hw, hh),
            flou: flouActif,
            r: item.r,
            g: item.g,
            b: item.b,
            a: item.a,
          });
          if (r.left < g.zone0) g.zone0 = r.left;
          if (r.top < g.zone1) g.zone1 = r.top;
          if (r.right > g.zone2) g.zone2 = r.right;
          if (r.bottom > g.zone3) g.zone3 = r.bottom;
          visibles.add(item.el);
        }
      }

      if (!visibles.size) {
        publierMesure({
          lentillesActives: 0,
          groupesActifs: 0,
          givre: false,
          niveauxReduits: 0,
          etapes: 0,
          octetsEstimes: 0,
          palierDecoratif: palierCourant,
          echelleFlou: echelleFlouCourante,
          netteteTexte: 1,
        });
        return;
      }

      const nbFloats = visibles.size * STRIDE;
      if (donnees.length < nbFloats) {
        donnees = new Float32Array(Math.max(nbFloats, 16 * STRIDE));
      }
      let i = 0;
      for (const g of groupes.values()) {
        debuts.push(i);
        const marge = g.fusion + 1;
        const z0 = g.zone0 - marge;
        const z1 = g.zone1 - marge;
        const z2 = g.zone2 + marge;
        const z3 = g.zone3 + marge;
        const tailleGroupe = g.surfaces.length;
        for (const s of g.surfaces) {
          const o = i * STRIDE;
          donnees[o] = s.cx;
          donnees[o + 1] = s.cy;
          donnees[o + 2] = s.hw;
          donnees[o + 3] = s.hh;
          donnees[o + 4] = s.rayon;
          donnees[o + 5] = s.refraction;
          donnees[o + 6] = s.biseau;
          donnees[o + 7] = s.flou;
          donnees[o + 8] = s.r;
          donnees[o + 9] = s.g;
          donnees[o + 10] = s.b;
          donnees[o + 11] = s.a;
          donnees[o + 12] = z0;
          donnees[o + 13] = z1;
          donnees[o + 14] = z2;
          donnees[o + 15] = z3;
          donnees[o + 16] = w;
          donnees[o + 17] = h;
          donnees[o + 18] = tailleGroupe;
          donnees[o + 19] = g.fusion;
          i++;
        }
      }
      const octets = nbFloats * 4;
      if (!tampon || tampon.size < octets) {
        tampon?.destroy();
        tampon = device.createBuffer({ label: "surfaces-verre", size: octets, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        liaison = undefined;
      }
      device.queue.writeBuffer(tampon, 0, donnees.buffer, donnees.byteOffset, octets);
    },
    dessiner(enc: GPUCommandEncoder, scene: GPUTexture) {
      if (!debuts.length || !tampon) return;
      if (!copie || copie.width !== scene.width || copie.height !== scene.height) {
        copie?.destroy();
        const mipLevelCount = niveauxGivre(scene.width, scene.height);
        copie = device.createTexture({ label: "fond-verre-hdr", size: [scene.width, scene.height], format, mipLevelCount,
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
        liaison = undefined;
        reductions = [];
        for (let n = 0; n + 1 < mipLevelCount; n++) reductions.push({
          liaison: device.createBindGroup({ layout: reduire.getBindGroupLayout(0), entries: [
            { binding: 0, resource: copie.createView({ baseMipLevel: n, mipLevelCount: 1 }) }, { binding: 1, resource: sampler },
          ] }),
          cible: copie.createView({ baseMipLevel: n + 1, mipLevelCount: 1 }),
        });
      }
      const niveauxVoulus = niveauxPourRayon(flouMax * scene.width / largeurCss, reductions.length);
      if (!liaison || niveauxLies !== niveauxVoulus) {
        niveauxLies = niveauxVoulus;
        liaison = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
          { binding: 0, resource: { buffer: tampon } }, { binding: 1, resource: copie.createView({ baseMipLevel: 0, mipLevelCount: niveauxVoulus + 1 }) }, { binding: 2, resource: sampler },
        ] });
      }
      enc.copyTextureToTexture({ texture: scene }, { texture: copie }, [scene.width, scene.height]);
      for (let idx = 0; idx < niveauxVoulus; idx++) {
        const { liaison: l, cible } = reductions[idx]!;
        const r = enc.beginRenderPass({ label: "verre-hdr-reduire", colorAttachments: [{ view: cible, loadOp: "clear", storeOp: "store" }] });
        r.setPipeline(reduire);
        r.setBindGroup(0, l);
        r.draw(3);
        r.end();
      }
      const etape = enc.beginRenderPass({ label: "verre-hdr", colorAttachments: [{ view: scene.createView(), loadOp: "load", storeOp: "store" }] });
      etape.setPipeline(pipeline);
      etape.setBindGroup(0, liaison);
      for (const debut of debuts) etape.draw(4, 1, 0, debut);
      etape.end();
      publierMesure({
        lentillesActives: visibles.size,
        groupesActifs: debuts.length,
        givre: flouMax > 0,
        niveauxReduits: niveauxVoulus,
        etapes: niveauxVoulus + 1,
        octetsEstimes: estimerOctetsVerreHdr(scene.width, scene.height, copie.mipLevelCount, visibles.size, format === "rgba16float" ? 8 : 4),
        palierDecoratif: palierCourant,
        echelleFlou: echelleFlouCourante,
        netteteTexte: 1,
      });
    },
    mesure(): MesureVerreHdr { return derniereMesure; },
    afficher() { marquer(visibles); },
    detruire() {
      plat.removeEventListener("change", onPlat);
      window.removeEventListener("scroll", invaliderGeometrie, { capture: true });
      window.removeEventListener("resize", invaliderGeometrie);
      document.removeEventListener("transitionrun", onDebutAnim, { capture: true });
      document.removeEventListener("transitionend", onFinAnim, { capture: true });
      document.removeEventListener("transitioncancel", onFinAnim, { capture: true });
      document.removeEventListener("animationstart", onDebutAnim, { capture: true });
      document.removeEventListener("animationend", onFinAnim, { capture: true });
      document.removeEventListener("animationcancel", onFinAnim, { capture: true });
      mo?.disconnect();
      ro?.disconnect();
      marquer(new Set());
      tampon?.destroy();
      copie?.destroy();
    },
  };
}
