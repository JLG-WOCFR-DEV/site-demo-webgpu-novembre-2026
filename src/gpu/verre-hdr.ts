import { fusionDe, lectureDe, reglagesDe } from "../presse/verre.ts";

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
fn bord(p: vec2f, s: Surface) -> vec3f {
  let delta = p - s.rect.xy;
  let q = abs(delta) - s.rect.zw + s.optique.x;
  let dehors = max(q, vec2f(0));
  let longueur = length(dehors);
  let axe = select(vec2f(0, 1), vec2f(1, 0), q.x > q.y);
  let normale = select(axe, dehors / max(longueur, 0.0001), longueur > 0.0001);
  return vec3f(normale * sign(delta), longueur + min(max(q.x, q.y), 0.0) - s.optique.x);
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
  let couverture = 1.0 - smoothstep(-0.65, 0.65, b.z);
  if (couverture <= 0.0) { discard; }
  let bordure = 1.0 - smoothstep(0.0, optique.z, max(-b.z, 0.0));
  let normale = b.xy / max(length(b.xy), 0.001);
  let deviation = bordure * optique.y;
  let refracte = uv - normale * deviation / ecran;
  let flou = vec2f(optique.w) / ecran;
  var couleur = textureSampleLevel(fond, filtrage, refracte, 0.0).rgb;
  if (deviation > 0.01) {
    // Dispersion limitée à 1,4 px CSS au biseau. Le centre garde une lecture unique et nette.
    let dispersion = normale * min(1.4, deviation * 0.032) / ecran;
    couleur.r = textureSampleLevel(fond, filtrage, refracte - dispersion, 0.0).r;
    couleur.b = textureSampleLevel(fond, filtrage, refracte + dispersion, 0.0).b;
  }
  if (optique.w > 0.01) {
    couleur = couleur * 0.4 + 0.15 * (
      textureSampleLevel(fond, filtrage, refracte + vec2f(flou.x, 0), 0.0).rgb +
      textureSampleLevel(fond, filtrage, refracte - vec2f(flou.x, 0), 0.0).rgb +
      textureSampleLevel(fond, filtrage, refracte + vec2f(0, flou.y), 0.0).rgb +
      textureSampleLevel(fond, filtrage, refracte - vec2f(0, flou.y), 0.0).rgb);
  }
  let reflet = pow(bordure, 4.0) * (0.12 + 0.28 * max(dot(normale, vec2f(-0.6, -0.8)), 0.0));
  // Concentration de lumière juste à l'intérieur du biseau, sur son versant opposé à la source.
  let distanceFoyer = (b.z + optique.z * 0.52) / max(0.9, optique.z * 0.13);
  let caustique = exp(-distanceFoyer * distanceFoyer) * max(dot(normale, vec2f(0.6, 0.8)), 0.0)
    * min(optique.y / 44.0, 1.0) * 0.12;
  couleur = mix(couleur, voile.rgb, voile.a) + reflet + caustique;
  return vec4f(couleur * couverture, couverture);
}
`;

const STRIDE = 20;
type Groupe = { surfaces: number[][]; zone: [number, number, number, number]; fusion: number };

export async function creerVerreHdr(device: GPUDevice, format: GPUTextureFormat, sampler: GPUSampler, reveiller: () => void) {
  const module = device.createShaderModule({ label: "verre-hdr", code: VERRE_HDR });
  const melange: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
  const pipeline = await device.createRenderPipelineAsync({
    label: "verre-hdr", layout: "auto", vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format, blend: { color: melange, alpha: melange } }] },
    primitive: { topology: "triangle-strip" },
  });
  const plat = matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  plat.addEventListener("change", reveiller);
  let tampon: GPUBuffer | undefined;
  let copie: GPUTexture | undefined;
  let liaison: GPUBindGroup | undefined;
  let debuts: number[] = [];
  const capacite = Math.floor(Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) / (STRIDE * 4));
  let actifs = new Set<HTMLElement>();
  let visibles = new Set<HTMLElement>();

  function marquer(suivants: Set<HTMLElement>) {
    for (const el of actifs) if (!suivants.has(el)) el.removeAttribute("data-verre-gpu-actif");
    for (const el of suivants) if (!actifs.has(el)) el.setAttribute("data-verre-gpu-actif", "");
    actifs = suivants;
  }

  return {
    preparer(w: number, h: number, sommaire: boolean) {
      visibles = new Set();
      debuts = [];
      const groupes = new Map<Element, Groupe>();
      if (!plat.matches && !sommaire) for (const el of document.querySelectorAll<HTMLElement>("[data-verre]")) {
        const lire = lectureDe(el);
        if (lire("data-verre-moteur")?.trim().toLowerCase() !== "webgpu") continue;
        const r = el.getBoundingClientRect();
        if (visibles.size >= capacite) break;
        if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= w || r.top >= h) continue;
        const css = getComputedStyle(el);
        if (css.visibility !== "visible" || el.checkVisibility?.({ opacityProperty: true }) === false) continue;
        const groupe = el.closest("[data-verre-groupe]");
        const fusion = fusionDe(groupe?.getAttribute("data-verre-fusion"));
        const cle = fusion > 0 && groupe ? groupe : el;
        let g = groupes.get(cle);
        if (!g) {
          g = { surfaces: [], zone: [Infinity, Infinity, -Infinity, -Infinity], fusion };
          groupes.set(cle, g);
        }
        const { biseau, refraction, flou, materiau, teinte } = reglagesDe(lire);
        const rayonCss = parseFloat(css.borderTopLeftRadius) || 0;
        const rayon = Math.min(r.width / 2, r.height / 2, css.borderTopLeftRadius.includes("%") ? rayonCss * Math.min(r.width, r.height) / 100 : rayonCss);
        const rgb = parseInt(teinte.slice(1), 16);
        const teinteActive = materiau === "teinte";
        g.surfaces.push([r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2,
          rayon, refraction, biseau, lire("data-verre-flou") === null ? 0 : flou, (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, teinteActive ? 0.22 : 0.025]);
        g.zone = [Math.min(g.zone[0], r.left), Math.min(g.zone[1], r.top), Math.max(g.zone[2], r.right), Math.max(g.zone[3], r.bottom)];
        visibles.add(el);
      }
      if (!visibles.size) return;
      const donnees = new Float32Array(visibles.size * STRIDE);
      let i = 0;
      for (const g of groupes.values()) {
        debuts.push(i);
        const marge = g.fusion + 1;
        const zone = [g.zone[0] - marge, g.zone[1] - marge, g.zone[2] + marge, g.zone[3] + marge];
        for (const surface of g.surfaces) {
          donnees.set([...surface, ...zone, w, h, g.surfaces.length, g.fusion], i * STRIDE);
          i++;
        }
      }
      if (!tampon || tampon.size < donnees.byteLength) {
        tampon?.destroy();
        tampon = device.createBuffer({ label: "surfaces-verre", size: donnees.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        liaison = undefined;
      }
      device.queue.writeBuffer(tampon, 0, donnees);
    },
    dessiner(enc: GPUCommandEncoder, scene: GPUTexture) {
      if (!debuts.length || !tampon) return;
      if (!copie || copie.width !== scene.width || copie.height !== scene.height) {
        copie?.destroy();
        copie = device.createTexture({ label: "fond-verre-hdr", size: [scene.width, scene.height], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
        liaison = undefined;
      }
      liaison ??= device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: tampon } }, { binding: 1, resource: copie.createView() }, { binding: 2, resource: sampler },
      ] });
      enc.copyTextureToTexture({ texture: scene }, { texture: copie }, [scene.width, scene.height]);
      const etape = enc.beginRenderPass({ label: "verre-hdr", colorAttachments: [{ view: scene.createView(), loadOp: "load", storeOp: "store" }] });
      etape.setPipeline(pipeline);
      etape.setBindGroup(0, liaison);
      for (const debut of debuts) etape.draw(4, 1, 0, debut);
      etape.end();
    },
    afficher() { marquer(visibles); },
    detruire() {
      plat.removeEventListener("change", reveiller);
      marquer(new Set());
      tampon?.destroy();
      copie?.destroy();
    },
  };
}
