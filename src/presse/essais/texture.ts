/** Page dédiée des textures procédurales (texture.html). */
import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import { exporterTuileTexture, initTexture, lireReglagesTexture, PRESETS_TEXTURE, UNITE_PX, type NomTexture } from "../texture.ts";
import { getDevice } from "../../components/device.ts";
import { mountPagesNav } from "../../pages-nav.ts";

mountPagesNav();
initTexture();

const scene = document.querySelector<HTMLElement>("#scene-principale")!;
const sceneNom = document.querySelector<HTMLElement>("#scene-nom")!;
const statut = document.querySelector<HTMLElement>("#statut")!;

const presetEl = document.querySelector<HTMLSelectElement>("#ctl-preset")!;
const couleurEl = document.querySelector<HTMLInputElement>("#ctl-couleur")!;
const accentEl = document.querySelector<HTMLInputElement>("#ctl-accent")!;
const echelleEl = document.querySelector<HTMLInputElement>("#ctl-echelle")!;
const rugositeEl = document.querySelector<HTMLInputElement>("#ctl-rugosite")!;
const reliefEl = document.querySelector<HTMLInputElement>("#ctl-relief")!;
const rotationEl = document.querySelector<HTMLInputElement>("#ctl-rotation")!;
const graineEl = document.querySelector<HTMLInputElement>("#ctl-graine")!;
const lumiereEl = document.querySelector<HTMLSelectElement>("#ctl-lumiere")!;

const valEchelle = document.querySelector<HTMLElement>("#val-echelle")!;
const valRugosite = document.querySelector<HTMLElement>("#val-rugosite")!;
const valRelief = document.querySelector<HTMLElement>("#val-relief")!;
const valRotation = document.querySelector<HTMLElement>("#val-rotation")!;

function synchroniserAffichage() {
  valEchelle.textContent = echelleEl.value;
  valRugosite.textContent = rugositeEl.value;
  valRelief.textContent = reliefEl.value;
  valRotation.textContent = `${rotationEl.value}°`;
  const p = PRESETS_TEXTURE[presetEl.value as NomTexture];
  if (p) sceneNom.textContent = p.nom;
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-choisir]")) {
    b.setAttribute("aria-pressed", String(b.dataset.choisir === presetEl.value));
  }
}

function appliquer() {
  scene.setAttribute("data-texture", presetEl.value);
  scene.setAttribute("data-texture-couleur", couleurEl.value);
  scene.setAttribute("data-texture-accent", accentEl.value);
  scene.setAttribute("data-texture-echelle", echelleEl.value);
  scene.setAttribute("data-texture-rugosite", rugositeEl.value);
  scene.setAttribute("data-texture-relief", reliefEl.value);
  scene.setAttribute("data-texture-rotation", rotationEl.value);
  scene.setAttribute("data-texture-graine", graineEl.value);
  scene.setAttribute("data-texture-lumiere", lumiereEl.value);
  synchroniserAffichage();
}

function chargerPreset(nom: NomTexture) {
  const p = PRESETS_TEXTURE[nom];
  presetEl.value = nom;
  couleurEl.value = p.couleur;
  accentEl.value = p.accent;
  rugositeEl.value = String(p.rugosite);
  appliquer();
}

presetEl.addEventListener("change", () => chargerPreset(presetEl.value as NomTexture));
for (const ctl of [couleurEl, accentEl, echelleEl, rugositeEl, reliefEl, rotationEl, graineEl, lumiereEl]) {
  ctl.addEventListener("input", appliquer);
  ctl.addEventListener("change", appliquer);
}

document.querySelector("#galerie")?.addEventListener("click", (ev) => {
  const btn = (ev.target as Element).closest<HTMLButtonElement>("[data-choisir]");
  if (!btn) return;
  chargerPreset(btn.dataset.choisir as NomTexture);
  statut.textContent = `Surface chargée : ${PRESETS_TEXTURE[btn.dataset.choisir as NomTexture].nom}.`;
});

document.querySelector("#btn-aleatoire")?.addEventListener("click", () => {
  graineEl.value = String(Math.floor(Math.random() * 10000));
  rotationEl.value = String(Math.floor(Math.random() * 72) * 5);
  appliquer();
  statut.textContent = `Graine ${graineEl.value}, rotation ${rotationEl.value}°.`;
});

document.querySelector("#btn-raz")?.addEventListener("click", () => {
  echelleEl.value = "1";
  reliefEl.value = "0.55";
  rotationEl.value = "0";
  graineEl.value = "42";
  lumiereEl.value = "atelier";
  chargerPreset(presetEl.value as NomTexture);
  statut.textContent = "Réglages réinitialisés.";
});

document.querySelector("#btn-png")?.addEventListener("click", async () => {
  const reglages = lireReglagesTexture((n) => scene.getAttribute(n));
  statut.textContent = "Rendu de la tuile…";
  try {
    const url = URL.createObjectURL(await exporterTuileTexture(reglages));
    const a = document.createElement("a");
    a.href = url;
    a.download = `presse-texture-${reglages.preset}-${reglages.graine}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    statut.textContent = `Tuile téléchargée : elle se raccorde sur ses quatre bords (background-size : ${Math.round(UNITE_PX / reglages.echelle)}px).`;
  } catch (e) {
    console.warn("[presse] texture : export impossible.", e);
    statut.textContent = "Export impossible : il a besoin de WebGPU.";
  }
});

synchroniserAffichage();

// Sans WebGPU, le dégradé de repli ne connaît que les couleurs et la rotation : les autres commandes se taisent.
getDevice().catch(() => {
  for (const c of [echelleEl, rugositeEl, reliefEl, graineEl, lumiereEl, document.querySelector<HTMLButtonElement>("#btn-png")!]) c.disabled = true;
  document.querySelector<HTMLElement>("#sans-gpu")!.hidden = false;
});
