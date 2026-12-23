/**
 * La scène de l'espace (src/presse/espace.ts) : la caméra, les gestes, la fiche et la réglette, et le rendu WebGPU.
 *
 * Une photo est un quadrilatère face à la caméra. Leur place vient de fonctions pures, recalculées à chaque image :
 * aucune photo n'est gardée en mémoire hors de la planche de textures. Triées de la plus lointaine à la plus proche et
 * fondues dans la page (la toile est transparente), elles se passent de tampon de profondeur. Au repos, rien n'est
 * envoyé à la carte graphique (src/gpu/sommeil.ts).
 */
import { getDevice, recoverable } from "../components/device.ts";
import { tenirPhotos } from "../gpu/photos.ts";
import { sommeil } from "../gpu/sommeil.ts";
import { motionScale } from "../motion-scale.ts";
import { Vitesse2 } from "../presse/gesture.ts";
import {
  anneeA, borner, type Cadre, contenir, doux, entre, LECTURE, lireAnnee, lireReglages, type Pose, poseDuTemps, posesVisibles, presence,
  profondeurDe, projeter, reperes, type SceneEspace, type Station, stationProche, stations, TAN,
} from "../presse/espace.ts";

const MAX = 420;
const FLOTTANTS = 8;
const COTE_TEXTURE = 512;
const NIVEAUX = 7;
/** La profondeur où le doigt et la photo vont à la même vitesse. */
const PRISE = 4;
const VOL_MS = 480;

export const ESPACE_WGSL = /* wgsl */ `
struct Photo {
  cadre: vec4f,   // coin haut gauche, largeur, hauteur (px)
  aspect: vec4f,  // couche, opacité, flou (niveaux), liseré (px)
};
@group(0) @binding(0) var<uniform> taille: vec4f;
@group(0) @binding(1) var<storage, read> photos: array<Photo>;
@group(0) @binding(2) var lisse: sampler;
@group(0) @binding(3) var planche: texture_2d_array<f32>;

struct Sortie {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) px: vec2f,
  @location(2) @interpolate(flat) rang: u32,
};

@vertex fn sommet(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Sortie {
  let p = photos[i];
  let coin = vec2f(f32(v & 1u), f32(v >> 1u));
  // Un pixel et demi de marge : le bord est lissé au fragment.
  let marge = 1.5 + p.aspect.w;
  let px = coin * (p.cadre.zw + 2.0 * marge) - marge;
  let ecran = (p.cadre.xy + px) / taille.xy;
  var s: Sortie;
  s.position = vec4f(ecran.x * 2.0 - 1.0, 1.0 - ecran.y * 2.0, 0.0, 1.0);
  s.uv = px / p.cadre.zw;
  s.px = px;
  s.rang = i;
  return s;
}

fn couvre(px: vec2f, l: vec2f, marge: f32) -> f32 {
  let d = min(px + marge, l + marge - px);
  return clamp(d.x + 0.5, 0.0, 1.0) * clamp(d.y + 0.5, 0.0, 1.0);
}

@fragment fn couleur(s: Sortie) -> @location(0) vec4f {
  let p = photos[s.rang];
  let c = textureSampleBias(planche, lisse, clamp(s.uv, vec2f(0.0), vec2f(1.0)), i32(p.aspect.x), p.aspect.z).rgb;
  let image = couvre(s.px, p.cadre.zw, 0.0);
  let tout = couvre(s.px, p.cadre.zw, p.aspect.w);
  let a = tout * p.aspect.y;
  return vec4f(mix(vec3f(0.0), c, image) * a, a);
}
`;

const ICONES = {
  avant: '<path d="M15 5l-7 7 7 7"/>',
  apres: '<path d="M9 5l7 7-7 7"/>',
  fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const bouton = (nom: string, trace: string) => `<button type="button" aria-label="${nom}" title="${nom}"><svg viewBox="0 0 24 24" aria-hidden="true">${trace}</svg></button>`;

interface Article {
  img: HTMLImageElement;
  legende: HTMLElement | null;
  titre: string;
  ratio: number;
  annee: number | null;
}
interface Vue {
  pose: Pose;
  cadre: Cadre;
  opacite: number;
}
/** Une photo qui quitte sa place pour la fiche (t vers 1), ou qui y retourne (vers 0). */
interface Vol {
  pose: Pose;
  t: number;
  but: 0 | 1;
}

/** Monte la scène et la remonte après une perte de l'appareil. */
export const espace = (racine: HTMLElement, liste: HTMLElement, recue: (s: SceneEspace) => void, echec: (e: unknown) => void) =>
  recoverable(() => monter(racine, liste), recue, echec);

async function monter(racine: HTMLElement, liste: HTMLElement): Promise<SceneEspace> {
  const articles: Article[] = [...liste.children].flatMap((el) => {
    const img = el.querySelector("img");
    if (!img) return [];
    const legende = el.querySelector<HTMLElement>("figcaption");
    const l = Number(img.getAttribute("width")) || img.naturalWidth || 1, h = Number(img.getAttribute("height")) || img.naturalHeight || 1;
    const annee = lireAnnee((el as HTMLElement).dataset.espaceAnnee) ?? lireAnnee(el.querySelector("time")?.getAttribute("datetime"));
    return [{ img, legende, titre: legende?.querySelector("h2, h3, h4, strong")?.textContent?.trim() || img.alt, ratio: l / h, annee }];
  });

  const device = await getDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({ label: "espace", code: ESPACE_WGSL });
  const melange: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
  const trace = await device.createRenderPipelineAsync({
    label: "espace",
    layout: "auto",
    vertex: { module, entryPoint: "sommet" },
    fragment: { module, entryPoint: "couleur", targets: [{ format, blend: { color: melange, alpha: melange } }] },
    primitive: { topology: "triangle-strip" },
  });
  const planche = await tenirPhotos(device, articles.slice(0, 1).map((a) => a.img), COTE_TEXTURE, COTE_TEXTURE, NIVEAUX);

  const arret = new AbortController();
  const { signal } = arret;
  /** L'arrivée de chaque photo : 0 absente, puis monte à 1. */
  const arrivee = new Float32Array(articles.length);
  const chargee = articles.map((_, i) => i === 0);
  articles.slice(1).forEach((a, i) => {
    // Une par une : chacune paraît dès qu'elle est là. La première demande réserve la place de toutes.
    void planche.ajouter([a.img], Math.max(0, articles.length - 2)).then(() => {
      chargee[i + 1] = true;
      veille.wake();
    }, (e: unknown) => console.warn("[presse] espace : photo absente", e));
  });

  const donnees = new Float32Array(MAX * FLOTTANTS);
  const tampon = device.createBuffer({ label: "espace-photos", size: donnees.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const reglette = device.createBuffer({ label: "espace-taille", size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const lisse = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
  const groupe = planche.lier((vue) =>
    device.createBindGroup({
      layout: trace.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: reglette } }, { binding: 1, resource: { buffer: tampon } }, { binding: 2, resource: lisse }, { binding: 3, resource: vue }],
    }),
  );
  const toile = document.createElement("canvas");
  toile.className = "espace-toile";
  toile.setAttribute("aria-hidden", "true");
  const ctx = toile.getContext("webgpu")!;
  ctx.configure({ device, format, alphaMode: "premultiplied" });

  /* ───── État ───── */

  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  let r = lireReglages(racine.dataset);
  const cam = { x: 0, y: 0, z: 0 };
  const but = { x: 0, y: 0, z: 0 };
  /** Le temps (s) que met la caméra à rejoindre son but : court à la molette, long après un lancer. */
  let tau = 0.14;
  const regard = { x: 0, y: 0, vx: 0, vy: 0 };
  let L = 1, H = 1, dpr = 1, visible = true, dernier = 0;
  let temps: Station[] = [];
  let voile = 0;
  let vols: Vol[] = [];
  let ouverte = -1;
  let cible: Cadre | null = null;
  let vues: Vue[] = [];
  /** La plus proche des photos visibles qui convient (la liste va de la plus lointaine à la plus proche). */
  const devant = (convient: (v: Vue) => boolean) => {
    for (let i = vues.length - 1; i >= 0; i--) if (convient(vues[i]!)) return vues[i]!;
    return null;
  };
  const touches = new Set<string>();

  const enAnnees = () => r.mode === "annees" && temps.length > 0;
  const capture = () => r.capture === "oui" || (r.capture === "auto" && document.documentElement.scrollHeight <= innerHeight + 4);
  const bornerTemps = () => {
    if (enAnnees()) but.z = borner(but.z, temps[0]!.z - LECTURE, temps.at(-1)!.z - LECTURE);
  };
  const poser = () => Object.assign(cam, but);

  /* ───── La réglette des années ───── */

  const an = document.createElement("p");
  an.className = "espace-an";
  an.setAttribute("aria-hidden", "true");
  const barre = document.createElement("div");
  barre.className = "espace-temps";
  const curseur = document.createElement("input");
  let anneeLue = Number.NaN, stationLue = -1;

  function dresserReglette() {
    const a = temps[0]!.annee, z = temps.at(-1)!.annee;
    const place = (v: number) => `left:${(((v - a) / Math.max(1, z - a)) * 100).toFixed(2)}%`;
    barre.innerHTML = `<div aria-hidden="true">${temps.map((s) => `<i style="${place(s.annee)}"></i>`).join("")}${reperes(a, z, L < 600 ? 5 : 8).map((v) => `<small style="${place(v)}">${v}</small>`).join("")}<b><span></span></b></div>`;
    Object.assign(curseur, { type: "range", min: String(a), max: String(z), step: "1" });
    curseur.setAttribute("aria-label", "Année");
    barre.append(curseur);
    anneeLue = Number.NaN;
    stationLue = -1;
  }
  const lireTemps = () => {
    const z = cam.z + LECTURE;
    const annee = anneeA(z, temps), i = stationProche(z, temps);
    if (annee !== anneeLue) {
      anneeLue = annee;
      an.textContent = String(annee);
      barre.querySelector("b span")!.textContent = String(annee);
      curseur.value = String(annee);
      const a = temps[0]!.annee;
      barre.style.setProperty("--espace-t", ((annee - a) / Math.max(1, temps.at(-1)!.annee - a)).toFixed(4));
    }
    if (i !== stationLue) {
      stationLue = i;
      const s = temps[i]!;
      curseur.setAttribute("aria-valuetext", `${s.annee}, ${articles[s.photo]!.titre}`);
      racine.dispatchEvent(new CustomEvent("espace:change", { bubbles: true, detail: { index: s.photo, annee: s.annee } }));
    }
  };
  /** Va à une station. `doux` : la caméra y glisse ; sinon elle y est. */
  const versStation = (i: number, glisse: boolean) => {
    but.z = temps[borner(i, 0, temps.length - 1)]!.z - LECTURE;
    tau = 0.3;
    if (!glisse) poser();
    else if (calme.matches) fondre(poser);
    veille.wake();
  };
  curseur.addEventListener("input", () => {
    but.z = profondeurDe(Number(curseur.value), temps) - LECTURE;
    tau = 0.16;
    if (calme.matches) poser();
    veille.wake();
  }, { signal });
  curseur.addEventListener("change", () => versStation(stationProche(but.z + LECTURE, temps), true), { signal });
  barre.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal });

  /** Mouvement réduit : la scène change sous un fondu. */
  function fondre(faire: () => void) {
    racine.classList.add("espace-fondu");
    faire();
    requestAnimationFrame(() => requestAnimationFrame(() => racine.classList.remove("espace-fondu")));
  }

  /* ───── La fiche ───── */

  const fiche = document.createElement("dialog");
  fiche.className = "espace-fiche";
  fiche.innerHTML = `<div class="espace-fiche-photo"></div><div class="espace-fiche-cote"><div class="espace-fiche-texte" tabindex="-1"></div><div class="espace-fiche-outils">${bouton("Photo précédente", ICONES.avant)}${bouton("Photo suivante", ICONES.apres)}${bouton("Fermer", ICONES.fermer)}</div></div>`;
  const placePhoto = fiche.querySelector<HTMLElement>(".espace-fiche-photo")!;
  const placeTexte = fiche.querySelector<HTMLElement>(".espace-fiche-texte")!;
  const [bAvant, bApres, bFermer] = [...fiche.querySelectorAll("button")] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  let grande: HTMLImageElement | null = null;
  let prete = false;

  const cadrer = () => {
    if (ouverte < 0 || !grande) return;
    const b = placePhoto.getBoundingClientRect(), o = racine.getBoundingClientRect();
    const c = contenir(articles[ouverte]!.ratio, { x: 0, y: 0, l: b.width, h: b.height });
    Object.assign(grande.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.l}px`, height: `${c.h}px` });
    cible = { ...c, x: c.x + b.left - o.left, y: c.y + b.top - o.top };
  };
  /** La grande photo remplace celle de la scène une fois le vol fini et le fichier décodé. */
  const reveler = () => {
    const v = vols.find((x) => x.but === 1);
    if (prete && (!v || v.t === 1)) grande?.classList.add("espace-la");
  };

  function montrer(i: number, pose: Pose | null, anime: boolean) {
    const a = articles[i]!;
    ouverte = i;
    const vole = anime && !calme.matches;
    fiche.classList.toggle("espace-anime", anime);
    for (const v of vols) v.but = 0;
    if (!vole) vols = [];
    if (pose) {
      const deja = vols.find((v) => v.pose.photo === pose.photo && v.pose.x === pose.x && v.pose.z === pose.z);
      if (deja) deja.but = 1;
      else vols.push({ pose, t: vole ? 0 : 1, but: 1 });
    }
    const image = new Image();
    image.alt = a.img.alt;
    image.src = a.img.dataset.espaceGrand || a.img.currentSrc || a.img.src;
    prete = false;
    grande = image;
    placePhoto.replaceChildren(image);
    image.decode().catch(() => undefined).then(() => {
      if (grande !== image) return;
      prete = true;
      reveler();
    });
    placeTexte.replaceChildren(...(a.legende ? [...a.legende.cloneNode(true).childNodes] : [document.createTextNode(a.img.alt)]));
    for (const el of placeTexte.querySelectorAll("[id]")) el.removeAttribute("id");
    placeTexte.scrollTop = 0;
    fiche.setAttribute("aria-label", a.titre);
    if (!fiche.open) fiche.showModal();
    placeTexte.focus({ preventScroll: true });
    cadrer();
    if (!vole) voile = 1;
    if (enAnnees()) {
      const s = temps.findIndex((x) => x.photo === i);
      if (s >= 0) versStation(s, vole);
    } else racine.dispatchEvent(new CustomEvent("espace:change", { bubbles: true, detail: { index: i, annee: a.annee } }));
    veille.wake();
  }
  /** La photo visible la plus proche de l'œil qui montre l'article i. */
  const poseVisible = (i: number) => {
    if (enAnnees()) {
      const s = temps.findIndex((x) => x.photo === i);
      return s < 0 ? null : poseDuTemps(temps[s]!, s, articles[i]!.ratio, L / H);
    }
    return devant((v) => v.pose.photo === i && v.opacite > 0.2)?.pose ?? null;
  };
  const suivante = (pas: number, anime: boolean) => {
    if (ouverte < 0) return;
    const ordre = enAnnees() ? temps.map((s) => s.photo) : articles.map((_, i) => i);
    const i = ordre[(ordre.indexOf(ouverte) + pas + ordre.length) % ordre.length]!;
    montrer(i, poseVisible(i), anime);
  };
  let auClavier = false;
  const fermer = (anime: boolean) => {
    if (ouverte < 0) return;
    ouverte = -1;
    grande = null;
    if (anime && !calme.matches) for (const v of vols) v.but = 0;
    else {
      vols = [];
      if (!anime) voile = 0;
    }
    if (fiche.open) fiche.close();
    placePhoto.replaceChildren();
    veille.wake();
  };
  bAvant.addEventListener("click", (e) => suivante(-1, e.detail > 0), { signal });
  bApres.addEventListener("click", (e) => suivante(1, e.detail > 0), { signal });
  bFermer.addEventListener("click", (e) => fermer(e.detail > 0), { signal });
  // Échap, ou le geste Retour d'un téléphone.
  fiche.addEventListener("cancel", (e) => {
    e.preventDefault();
    fermer(!auClavier);
  }, { signal });
  // Fermée par le navigateur. L'événement arrive en retard : entre-temps, une autre photo a pu rouvrir la fiche.
  fiche.addEventListener("close", () => {
    if (!fiche.open) fermer(false);
  }, { signal });
  fiche.addEventListener("keydown", (e) => {
    auClavier = true;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      suivante(e.key === "ArrowRight" ? 1 : -1, false);
    }
  }, { signal });
  let appui: { x: number; y: number; hors: boolean } | null = null;
  fiche.addEventListener("pointerdown", (e) => {
    auClavier = false;
    const cible = e.target as Element;
    // Deux doigts, ou page agrandie : le geste est à la page.
    appui = !e.isPrimary || agrandie() || cible.closest(".espace-fiche-cote") ? null : { x: e.clientX, y: e.clientY, hors: !cible.closest("img") };
  }, { signal });
  fiche.addEventListener("pointerup", (e) => {
    if (!appui) return;
    const dx = e.clientX - appui.x, dy = e.clientY - appui.y;
    const { hors } = appui;
    appui = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) suivante(dx < 0 ? 1 : -1, true);
    else if (hors && Math.hypot(dx, dy) < 8) fermer(true);
  }, { signal });

  /** Page agrandie en pinçant une fiche : le doigt la déplace et la réduit, dans la fiche comme sur la scène. */
  const agrandie = () => (visualViewport?.scale ?? 1) > 1.01;
  visualViewport?.addEventListener("resize", () => {
    for (const el of [racine, fiche]) el.classList.toggle("espace-agrandie", agrandie());
  }, { signal });

  /* ───── Les gestes ───── */

  const lieu = (e: { clientX: number; clientY: number }) => {
    const b = racine.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const sous = (e: { clientX: number; clientY: number }) => {
    const p = lieu(e);
    return devant(({ cadre: c, opacite }) => opacite > 0.25 && p.x >= c.x && p.x <= c.x + c.l && p.y >= c.y && p.y <= c.y + c.h);
  };
  /** Unités de la scène par pixel, à la profondeur de prise. */
  const parPixel = () => (PRISE * TAN * 2) / H;

  const doigts = new Map<number, { x: number; y: number }>();
  const vitesse = new Vitesse2();
  let bouge = 0, ecart = 0;
  const centre = () => {
    const p = [...doigts.values()];
    return { x: p.reduce((s, d) => s + d.x, 0) / p.length, y: p.reduce((s, d) => s + d.y, 0) / p.length };
  };
  const ouverture = () => {
    const [a, b] = [...doigts.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  racine.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || (e.target as Element).closest("a, button, input")) return;
    if (e.pointerType === "touch" && agrandie()) return;
    if (!doigts.size) bouge = 0;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    racine.setPointerCapture(e.pointerId);
    ecart = ouverture();
    vitesse.reset();
    vitesse.addEvent(e);
    // La main arrête la course.
    Object.assign(but, cam);
    racine.classList.add("espace-glisse");
  }, { signal });
  racine.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      const p = lieu(e);
      regard.vx = (p.x / L) * 2 - 1;
      regard.vy = (p.y / H) * 2 - 1;
      if (!doigts.size) racine.classList.toggle("espace-vise", r.ouvre && !!sous(e));
    }
    const d = doigts.get(e.pointerId);
    if (!d) return;
    const avant = centre();
    d.x = e.clientX;
    d.y = e.clientY;
    const apres = centre();
    const dx = apres.x - avant.x, dy = apres.y - avant.y;
    bouge += Math.hypot(e.movementX, e.movementY);
    vitesse.addEvent(e);
    if (enAnnees()) {
      // Le temps se tire comme une page : vers le haut, on avance.
      but.z -= dy * parPixel() * 2.4;
      bornerTemps();
    } else {
      but.x -= dx * parPixel();
      but.y -= dy * parPixel();
      const o = ouverture();
      if (o && ecart) but.z += Math.log(o / ecart) * PRISE;
      ecart = o;
    }
    poser();
  }, { signal });
  const lacher = (e: PointerEvent) => {
    if (!doigts.delete(e.pointerId)) return;
    ecart = ouverture();
    if (doigts.size) return;
    racine.classList.remove("espace-glisse");
    if (e.type === "pointercancel") return;
    if (bouge < 6) {
      const v = r.ouvre ? sous(e) : null;
      if (v) montrer(v.pose.photo, v.pose, true);
      return;
    }
    if (calme.matches) return enAnnees() ? versStation(stationProche(cam.z + LECTURE, temps), true) : undefined;
    // Une exponentielle de constante tau partie à la vitesse v parcourt v × tau : le lancer part sans couture.
    const [vx, vy] = vitesse.get(e.timeStamp);
    tau = 0.06 + 0.5 * r.inertie;
    if (enAnnees()) {
      but.z = cam.z - vy * parPixel() * 2.4 * tau;
      bornerTemps();
      versStation(stationProche(but.z + LECTURE, temps), true);
    } else {
      but.x = cam.x - vx * parPixel() * tau;
      but.y = cam.y - vy * parPixel() * tau;
    }
  };
  racine.addEventListener("pointerup", lacher, { signal });
  racine.addEventListener("pointercancel", lacher, { signal });
  racine.addEventListener("pointerleave", () => racine.classList.remove("espace-vise"), { signal });

  let repos: ReturnType<typeof setTimeout> | undefined;
  let cumul = 0;
  racine.addEventListener("wheel", (e) => {
    const pince = e.ctrlKey || e.metaKey;
    if (!pince && !capture()) return;
    if (r.capture === "non") return;
    e.preventDefault();
    const unite = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? H : 1;
    const crans = ((pince ? -e.deltaY * 4 : e.deltaY) * unite) / 100;
    if (calme.matches && enAnnees()) {
      // Une photo à la fois, sous un fondu.
      cumul += crans * r.vitesse;
      if (Math.abs(cumul) < 0.8) return;
      versStation(stationProche(cam.z + LECTURE, temps) + Math.sign(cumul), true);
      cumul = 0;
      return;
    }
    but.z += borner(crans, -4, 4) * 0.95 * r.vitesse;
    if (!enAnnees() && Math.abs(e.deltaX) > Math.abs(e.deltaY)) but.x += (e.deltaX * unite) / 100;
    bornerTemps();
    tau = 0.08 + 0.2 * r.inertie;
    if (calme.matches) poser();
    clearTimeout(repos);
    // La molette posée, la photo la plus proche vient à sa distance de lecture.
    repos = enAnnees() ? setTimeout(() => {
      repos = undefined;
      versStation(stationProche(but.z + LECTURE, temps), true);
    }, 260) : undefined;
  }, { passive: false, signal });

  const SENS: Record<string, readonly [number, number, number]> = {
    ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, -1, 0], ArrowDown: [0, 1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1],
    // Par la place des touches : ZQSD sur un clavier français, WASD ailleurs ; A et E pour monter et descendre.
    KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyW: [0, 0, 1], KeyS: [0, 0, -1], KeyQ: [0, -1, 0], KeyE: [0, 1, 0],
  };
  const surTouche = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || fiche.open) return;
    if (e.target !== racine && e.target !== curseur) return;
    if (enAnnees()) {
      const pas = { ArrowRight: 1, ArrowUp: 1, PageUp: 5, ArrowLeft: -1, ArrowDown: -1, PageDown: -5, Home: -1e4, End: 1e4 }[e.key];
      if (pas) {
        e.preventDefault();
        clearTimeout(repos);
        repos = undefined;
        versStation(stationProche(cam.z + LECTURE, temps) + pas, false);
        return;
      }
    } else if (SENS[e.code]) {
      e.preventDefault();
      touches.add(e.code);
      return;
    }
    if (r.ouvre && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      auClavier = true;
      const v = visee();
      if (v) montrer(v.pose.photo, v.pose, false);
    }
  };
  racine.addEventListener("keydown", surTouche, { signal });
  addEventListener("keyup", (e) => touches.delete(e.code), { signal });
  addEventListener("blur", () => touches.clear(), { signal });

  /** La photo qu'Entrée ouvrirait : bien présente, au plus près du centre. */
  const visee = () => {
    let mieux: Vue | null = null, m = Infinity;
    for (const v of vues) {
      if (v.opacite < 0.6) continue;
      const d = Math.hypot(v.cadre.x + v.cadre.l / 2 - L / 2, v.cadre.y + v.cadre.h / 2 - H / 2) - v.cadre.h * 0.4;
      if (d < m) (m = d), (mieux = v);
    }
    return mieux;
  };

  /* ───── L'image ───── */

  const image = (t: number) => {
    const dt = veille.woke ? 1 / 60 : borner((t - dernier) / 1000, 0, 0.05);
    dernier = t;
    if (!visible || !toile.width) return;

    if (touches.size && !fiche.open) {
      const v = 3.4 * r.vitesse * dt;
      for (const c of touches) {
        const s = SENS[c]!;
        but.x += s[0] * v;
        but.y += s[1] * v;
        but.z += s[2] * v * 1.6;
      }
      poser();
    }
    const suit = 1 - Math.exp(-dt / tau);
    for (const axe of ["x", "y", "z"] as const) {
      cam[axe] += (but[axe] - cam[axe]) * suit;
      if (Math.abs(but[axe] - cam[axe]) < 1e-4) cam[axe] = but[axe];
    }
    const ampleur = calme.matches || fiche.open ? 0 : 0.14 * motionScale();
    const lent = 1 - Math.exp(-dt / 0.25);
    regard.x += (regard.vx * ampleur - regard.x) * lent;
    regard.y += (regard.vy * ampleur - regard.y) * lent;

    voile += ((ouverte >= 0 ? 1 : 0) - voile) * (1 - Math.exp(-dt / 0.11));
    if (Math.abs(voile - (ouverte >= 0 ? 1 : 0)) < 0.004) voile = ouverte >= 0 ? 1 : 0;
    for (const v of vols) v.t = borner(v.t + ((v.but ? 1 : -1.25) * dt * 1000) / VOL_MS);
    vols = vols.filter((v) => v.but || v.t > 0);
    reveler();
    for (let i = 0; i < articles.length; i++) if (chargee[i]) arrivee[i] = Math.min(1, arrivee[i]! + dt / 0.5);

    const oeil = { x: cam.x + regard.x, y: cam.y + regard.y, z: cam.z };
    const aspect = L / H;
    const poses = enAnnees()
      ? temps.flatMap((s, i) => (s.z > oeil.z && s.z < oeil.z + r.profondeur ? [poseDuTemps(s, i, articles[s.photo]!.ratio, aspect)] : [])).reverse()
      : posesVisibles(oeil, aspect, articles.length, r, MAX - 16);
    if (enAnnees()) lireTemps();

    const enVol = (p: Pose) => vols.some((v) => v.pose.photo === p.photo && v.pose.x === p.x && v.pose.y === p.y && v.pose.z === p.z);
    vues = [];
    let n = 0;
    const ecrire = (c: Cadre, photo: number, opacite: number, flou: number, lisere = 0) => {
      if (n === MAX) return;
      donnees.set([c.x * dpr, c.y * dpr, c.l * dpr, c.h * dpr, planche.couches[photo] ?? 0, opacite, flou, lisere * dpr], n++ * FLOTTANTS);
    };
    for (const pose of poses) {
      const cadre = projeter(pose, articles[pose.photo]!.ratio, oeil, L, H);
      if (cadre.x > L || cadre.y > H || cadre.x + cadre.l < 0 || cadre.y + cadre.h < 0) continue;
      const opacite = presence(pose.z - oeil.z, r.profondeur) * arrivee[pose.photo]!;
      vues.push({ pose, cadre, opacite });
    }
    const choisie = r.ouvre && !fiche.open && racine.matches(":focus-visible") ? visee() : null;
    for (const v of vues) {
      if (v.opacite < 0.004 || enVol(v.pose)) continue;
      ecrire(v.cadre, v.pose.photo, v.opacite * (1 - 0.94 * voile), voile * 3, v === choisie ? 3 : 0);
    }
    // Les photos en vol, par-dessus : de leur place dans la scène à leur place dans la fiche.
    for (const v of vols) {
      const place = projeter(v.pose, articles[v.pose.photo]!.ratio, oeil, L, H);
      const distance = v.pose.z - oeil.z;
      const e = 1 - (1 - v.t) ** 3;
      const devant = distance > 0.4;
      const opacite = arrivee[v.pose.photo]! * (devant ? presence(distance, r.profondeur) * (1 - e) + e : e);
      if (cible) ecrire(devant ? entre(place, cible, e) : cible, v.pose.photo, opacite, 0);
    }
    if (veille.idem(donnees.subarray(0, n * FLOTTANTS), [toile.width, toile.height, n])) return;
    device.queue.writeBuffer(reglette, 0, new Float32Array([toile.width, toile.height, 0, 0]));
    if (n) device.queue.writeBuffer(tampon, 0, donnees, 0, n * FLOTTANTS);
    const enc = device.createCommandEncoder({ label: "espace" });
    const rendu = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }] });
    if (n) {
      rendu.setPipeline(trace);
      rendu.setBindGroup(0, groupe());
      rendu.draw(4, n);
    }
    rendu.end();
    device.queue.submit([enc.finish()]);
  };

  /* ───── Mise en place ───── */

  const regler = () => {
    const avant = r.mode;
    r = lireReglages(racine.dataset);
    temps = r.mode === "annees" ? stations(articles.map((a) => a.annee)) : [];
    if (fiche.open && !r.ouvre) fermer(false);
    if (enAnnees()) {
      if (!barre.isConnected) {
        racine.append(an, barre);
        dresserReglette();
      }
      if (avant !== r.mode || !toile.isConnected) Object.assign(but, { x: 0, y: 0, z: temps[0]!.z - LECTURE });
      bornerTemps();
    } else {
      an.remove();
      barre.remove();
    }
    if (avant !== r.mode) poser();
    racine.classList.toggle("espace-page", !capture());
    veille.wake();
  };
  const ro = new ResizeObserver(() => {
    const l = racine.clientWidth, h = racine.clientHeight;
    if (!l || !h) return;
    const etroit = L < 600;
    L = l;
    H = h;
    dpr = Math.min(devicePixelRatio || 1, 2);
    toile.width = Math.min(device.limits.maxTextureDimension2D, Math.round(L * dpr));
    toile.height = Math.min(device.limits.maxTextureDimension2D, Math.round(H * dpr));
    if (enAnnees() && etroit !== L < 600) dresserReglette();
    cadrer();
    racine.classList.toggle("espace-page", !capture());
    veille.invalidate();
  });
  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    veille.wake();
  });
  const veille = sommeil(image, racine);
  L = racine.clientWidth || 1;
  H = racine.clientHeight || 1;
  regler();
  poser();
  racine.prepend(toile);
  document.body.append(fiche);
  racine.classList.add("espace-pret");
  ro.observe(racine);
  io.observe(racine);

  return {
    regler,
    ouvrir(i) {
      if (r.ouvre && articles[i]) montrer(i, poseVisible(i), false);
    },
    fermer: () => fermer(false),
    aller(i) {
      const s = temps.findIndex((x) => x.photo === i);
      if (s >= 0) versStation(s, false);
    },
    etat: () => ({ camera: { ...cam }, posee: repos === undefined && cam.x === but.x && cam.y === but.y && cam.z === but.z, vues: vues.map((v) => ({ photo: v.pose.photo, cadre: v.cadre, opacite: v.opacite })) }),
    stop() {
      arret.abort();
      clearTimeout(repos);
      veille.stop();
      ro.disconnect();
      io.disconnect();
      if (fiche.open) fiche.close();
      for (const el of [toile, fiche, an, barre]) el.remove();
      racine.classList.remove("espace-pret", "espace-page", "espace-glisse", "espace-vise", "espace-fondu", "espace-agrandie");
      planche.rendre();
      tampon.destroy();
      reglette.destroy();
    },
  };
}
