import "./main.ts";
import { openMenu } from "./menu.ts";
import { setDebugCaps } from "./debug-panel.ts";
import { categoriesPli, type Category, type Sample } from "./sampler-pli.ts";
import { settings } from "./state.ts";

/**
 * Le sampler : un effet à la fois. Chaque échantillon remet la page à zéro
 * (chaîne coupée, pas d'impression, pas de grain), puis n'active que lui sur
 * un spécimen fixe : le même titre, le même texte, la même photo.
 * « Dans le contexte » rallume la chaîne complète pour comparer.
 */

if (new URLSearchParams(location.search).has("carte")) document.body.classList.add("sp-apercu-carte");

const CATS = categoriesPli({ ouvrirMenu: openMenu, replay, morphSpecimen });

/* ───── Construction de la colonne ───── */

const side = document.querySelector<HTMLElement>("[data-sp-cats]")!;
const toc = document.querySelector<HTMLOListElement>(".toc");
const byId = new Map<string, { cat: Category; s: Sample }>();
for (const cat of CATS) {
  const d = document.createElement("details");
  d.id = `ch-cat-${cat.id}`;
  d.className = "sp-cat";
  const sum = document.createElement("summary");
  sum.innerHTML = `<h2 class="sp-cat-name"></h2><span class="sp-count"></span>`;
  sum.querySelector("h2")!.textContent = cat.name;
  sum.querySelector(".sp-count")!.textContent = String(cat.samples.length);
  const ul = document.createElement("ul");
  for (const s of cat.samples) {
    byId.set(s.id, { cat, s });
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.sample = s.id;
    b.textContent = s.label;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => select(s.id));
    li.append(b);
    ul.append(li);
  }
  d.append(sum, ul);
  side.append(d);
  if (toc) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#ch-cat-${cat.id}`;
    a.textContent = cat.name;
    a.addEventListener("click", () => (d.open = true));
    li.append(a);
    toc.append(li);
  }
}

/* ───── Isolation ───── */

const context = document.querySelector<HTMLInputElement>("[data-sp-context]")!;

function neutral() {
  Object.assign(settings.chain, { distort: false, rgb: false, trame: false, bloom: false, grain: false, print: false, split: false });
  Object.assign(settings.glyph, { wave: 0, ink: 0, scatter: 0, atlas: false });
  Object.assign(settings.quad, { radius: 6, shadow: 0.45, lift: 0.3, wire: false, peel: 0, hoverPeel: false });
  Object.assign(settings.a11y, { fade: 0, vision: 0 });
  settings.filter.source = 0;
  settings.dom.boxes = false;
  settings.grain.amp = 1;
  settings.crease.on = false;
  settings.inertia.amount = 0;
  Object.assign(settings.cui, { effect: 0, amount: 1, scale: 1 });
  if (specB) morphSpecimen(true);
  settings.dust.target = 0;
  settings.dust.value = 0;
  for (const el of document.querySelectorAll<HTMLElement>("[data-gl-material]")) delete el.dataset.glMaterial;
}

/** Recopie les réglages dans les formulaires (les sorties numériques comprises). */
function refreshForms() {
  for (const form of document.querySelectorAll<HTMLFormElement>("form[data-controls]")) {
    const key = form.dataset.controls as keyof typeof settings;
    const target = settings[key] as unknown as Record<string, number | boolean> | undefined;
    if (!target) continue;
    for (const input of form.querySelectorAll<HTMLInputElement>("input[name]")) {
      if (!(input.name in target)) continue;
      const v = target[input.name];
      if (input.type === "checkbox") input.checked = Boolean(v);
      else if (input.type === "radio") input.checked = Number(input.value) === v;
      else {
        input.value = String(v);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }
}

function replay() {
  document.querySelector<HTMLButtonElement>("[data-sp-form='transition'] [data-action='replay']")?.click();
}

const stageEl = document.querySelector<HTMLElement>("[data-sp-stage]")!;

/* ───── Morphing du spécimen ───── */

const SPEC = {
  a: { title: "Encre & lumière", body: "Le texte vit dans le DOM, le GPU le repeint. Une photo, un titre, trois lignes : toujours les mêmes, pour que seul l'effet change d'un échantillon à l'autre." },
  b: { title: "Lumière & encre", body: "Le GPU repeint, le DOM compose. Un titre, une photo, trois lignes : chaque lettre retrouve sa place dans le nouveau texte." },
};
let specB = false;
/** Bascule le spécimen entre ses deux mises en page ; silent : sans animation de la photo. */
function morphSpecimen(silent = false) {
  specB = !specB;
  const t = SPEC[specB ? "b" : "a"];
  const fig = [...stageEl.querySelectorAll<HTMLElement>(".sp-plate")].find((f) => !f.hidden);
  const before = fig?.getBoundingClientRect();
  stageEl.classList.toggle("is-b", specB);
  stageEl.querySelector(".sp-card-title")!.textContent = t.title;
  stageEl.querySelector(".sp-card-body")!.textContent = t.body;
  const after = fig?.getBoundingClientRect();
  if (fig && before && after && !silent && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    const sx = before.width / after.width;
    const sy = before.height / after.height;
    fig.animate(
      [{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: "0 0", transform: "none" }],
      { duration: 950, easing: "cubic-bezier(0.7, 0, 0.2, 1)" },
    );
  }
  dispatchEvent(new Event("pli:relayout"));
}
const SPREAD = new Set(["filtre", "trame", "flammes", "nuages", "toile", "gouttes", "givre"]);
const info = {
  cat: document.querySelector<HTMLElement>("[data-sp-catname]")!,
  title: document.querySelector<HTMLElement>("[data-sp-title]")!,
  text: document.querySelector<HTMLElement>("[data-sp-text]")!,
  intro: document.querySelector<HTMLElement>("[data-sp-intro]")!,
  action: document.querySelector<HTMLButtonElement>("[data-sp-action]")!,
};
let current = "";

function select(id: string, fromHash = false) {
  const found = byId.get(id);
  if (!found) return;
  const { cat, s } = found;
  current = id;
  neutral();
  if (cat.id === "plans") settings.quad.hoverPeel = true;
  if (s.material) for (const el of document.querySelectorAll<HTMLElement>(s.material.sel)) el.dataset.glMaterial = s.material.name;
  s.patch?.();
  if (context.checked) Object.assign(settings.chain, { rgb: true, bloom: true, grain: true, print: true });
  refreshForms();

  // Spécimen : plaque, photo et blocs annexes de l'échantillon.
  if (s.stage) stageEl.dataset.glStage = s.stage;
  else delete stageEl.dataset.glStage;
  // Les planches du dessous reçoivent le même filtre, la même trame ou la
  // même matière : un effet se juge sur plusieurs images, pas sur la seule
  // première. Chaque plaque de matière a sa propre mémoire du pointeur.
  // Le pli au survol n'appartient qu'aux échantillons « Plans et images ».
  for (const f of document.querySelectorAll<HTMLElement>(".sp-page-plate")) {
    if (s.stage && SPREAD.has(s.stage)) f.dataset.glStage = s.stage;
    else delete f.dataset.glStage;
  }
  const photo = s.photo ?? "fig";
  for (const f of document.querySelectorAll<HTMLElement>("[data-sp-photo]")) f.hidden = f.dataset.spPhoto !== photo;
  const blocks = new Set(s.blocks ?? []);
  stageEl.hidden = blocks.has("layers") || blocks.has("ink") || blocks.has("type") || blocks.has("hero") || blocks.has("wrap");
  for (const b of document.querySelectorAll<HTMLElement>("[data-sp-block]")) b.hidden = !blocks.has(b.dataset.spBlock!);
  for (const f of document.querySelectorAll<HTMLElement>("[data-sp-form]")) f.hidden = !(s.forms ?? []).includes(f.dataset.spForm!);

  info.cat.textContent = cat.name;
  info.title.textContent = s.label;
  info.text.textContent = s.text;
  info.intro.textContent = cat.intro;
  info.action.hidden = !s.action;
  if (s.action) info.action.textContent = s.action.label;
  info.action.toggleAttribute("data-gpu-seul", !!s.action?.gpu);
  info.action.disabled = !!s.action?.gpu && document.documentElement.classList.contains("sans-gpu");

  for (const b of side.querySelectorAll<HTMLButtonElement>("[data-sample]")) b.setAttribute("aria-pressed", String(b.dataset.sample === id));
  const det = document.getElementById(`ch-cat-${cat.id}`) as HTMLDetailsElement | null;
  if (det) det.open = true;
  // Sur téléphone, seule la catégorie en cours reste dépliée.
  if (matchMedia("(max-width: 860px)").matches) {
    for (const d of side.querySelectorAll<HTMLDetailsElement>("details")) if (d !== det) d.open = false;
  }
  if (!fromHash) {
    history.replaceState(null, "", `#${id}`);
    // Sur téléphone, la liste est sous le spécimen : on y remonte.
    if (matchMedia("(max-width: 860px)").matches) {
      document.getElementById("ch-specimen")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  dispatchEvent(new Event("pli:relayout"));
  if (cat.id === "transitions" || s.id === "hic-tri") requestAnimationFrame(() => replay());
}

info.action.addEventListener("click", () => byId.get(current)?.s.action?.run());

// Débogage : la capture porte le nom de l'échantillon, et rejoue l'impression des transitions.
setDebugCaps({ fileName: () => `webgpu-demo-ubs-${current}` });

context.addEventListener("change", () => select(current, true));

const start = location.hash.slice(1);
select(byId.has(start) ? start : "transition-0", true);
