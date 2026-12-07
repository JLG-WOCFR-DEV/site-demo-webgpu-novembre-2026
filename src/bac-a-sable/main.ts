/**
 * Bac à sable Presse — éditeur interactif split-screen (« Essayer en 30 secondes »).
 *
 * Permet de choisir une des cinq recettes, d'éditer librement le HTML et le CSS,
 * de voir les effets Presse s'armer en direct dans `bac-a-sable-apercu.html`,
 * et de copier l'extrait ou un lien partageable (`#code=…`).
 */
import "./style.css";
import { mountPagesNav } from "../pages-nav.ts";
import { monterHubStudio } from "../studio/hub.ts";
import { decoderEtat, encoderEtat, RECETTES, recetteParId, type Recette } from "./recettes.ts";

mountPagesNav();
monterHubStudio(document.querySelector(".bas-titre"), { courant: "bac-a-sable" });

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const recettesEl = $("#bas-recettes");
const codeEl = $<HTMLTextAreaElement>("#bas-code");
const iframe = $<HTMLIFrameElement>("#bas-iframe");
const resumeEl = $("#bas-resume");
const consigneEl = $("#bas-consigne");
const effetsEl = $("#bas-effets");
const gpuEl = $("#bas-gpu");
const studioLien = $<HTMLAnchorElement>("#bas-studio");
const toastEl = $("#bas-toast");

let recette: Recette = recetteParId(new URLSearchParams(location.search).get("recette"));
let html = recette.html;
let css = recette.css;
let langue: "html" | "css" = "html";
let cadrePret = false;
let timer = 0;
let toastTimer = 0;

// Restaurer un essai partagé par lien (#code=…).
const partage = decoderEtat(location.hash);
if (partage) {
  recette = recetteParId(partage.recette);
  html = partage.html;
  css = partage.css;
}

function notifier(msg: string) {
  toastEl.textContent = msg;
  toastEl.dataset.visible = "true";
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    delete toastEl.dataset.visible;
  }, 2400);
}

function majRecettesUi() {
  recettesEl.innerHTML = RECETTES.map(
    (r) =>
      `<button type="button" role="tab" class="bas-recette" data-recette="${r.id}" aria-selected="${r.id === recette.id}">${r.nom}</button>`,
  ).join("");
  resumeEl.textContent = recette.resume;
  consigneEl.textContent = recette.consigne;
  studioLien.href = `studio-effet.html?effet=${encodeURIComponent(recette.effetStudio)}`;
}

function majChamp() {
  codeEl.value = langue === "html" ? html : css;
  $("#bas-tab-html").setAttribute("aria-selected", String(langue === "html"));
  $("#bas-tab-css").setAttribute("aria-selected", String(langue === "css"));
}

function envoyerApercu() {
  if (!cadrePret || !iframe.contentWindow) return;
  iframe.contentWindow.postMessage(
    {
      type: "bas:rendre",
      html,
      css,
      sombre: !!recette.sombre,
      fond: recette.fond ?? "",
    },
    location.origin,
  );
}

function planifierRendu() {
  clearTimeout(timer);
  timer = window.setTimeout(envoyerApercu, 220);
}

function choisirRecette(id: string) {
  recette = recetteParId(id);
  html = recette.html;
  css = recette.css;
  if (location.hash) history.replaceState(null, "", `${location.pathname}?recette=${encodeURIComponent(recette.id)}`);
  majRecettesUi();
  majChamp();
  envoyerApercu();
}

recettesEl.addEventListener("click", (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLElement>("[data-recette]");
  if (!btn?.dataset.recette) return;
  choisirRecette(btn.dataset.recette);
});

for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-lang]")) {
  tab.addEventListener("click", () => {
    langue = tab.dataset.lang === "css" ? "css" : "html";
    majChamp();
    codeEl.focus();
  });
}

codeEl.addEventListener("input", () => {
  if (langue === "html") html = codeEl.value;
  else css = codeEl.value;
  planifierRendu();
});

codeEl.addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
    ev.preventDefault();
    envoyerApercu();
    notifier("Aperçu rejoué");
  }
});

$("#bas-rejouer").addEventListener("click", () => {
  envoyerApercu();
  notifier("Aperçu rejoué");
});

$("#bas-reset").addEventListener("click", () => {
  html = recette.html;
  css = recette.css;
  majChamp();
  envoyerApercu();
  notifier("Recette rétablie");
});

$("#bas-copier").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(html);
    notifier("HTML copié dans le presse-papiers");
  } catch {
    notifier("Copie refusée par le navigateur");
  }
});

$("#bas-partager").addEventListener("click", async () => {
  const hash = encoderEtat({ recette: recette.id, html, css });
  const url = `${location.origin}${location.pathname}${hash}`;
  history.replaceState(null, "", hash);
  try {
    await navigator.clipboard.writeText(url);
    notifier("Lien de partage copié");
  } catch {
    notifier("Lien posé dans la barre d'adresse");
  }
});

function majEtatGpu(webgpu: boolean) {
  gpuEl.dataset.etat = webgpu ? "gpu" : "repli";
  gpuEl.textContent = webgpu ? "WebGPU actif" : "Mode repli HTML actif · WebGPU indisponible ici";
}

addEventListener("message", (ev: MessageEvent) => {
  if (ev.origin !== location.origin || ev.source !== iframe.contentWindow) return;
  const m = ev.data as
    | { type: "bas:charge"; webgpu: boolean }
    | { type: "bas:pret"; effets: { id: string; nom: string; rendu: string }[]; webgpu: boolean };
  if (m?.type === "bas:charge") {
    cadrePret = true;
    majEtatGpu(m.webgpu);
    envoyerApercu();
  } else if (m?.type === "bas:pret") {
    majEtatGpu(m.webgpu);
    effetsEl.innerHTML = m.effets.length
      ? m.effets.map((e) => `<span class="bas-puce" title="${e.rendu}">${e.nom}</span>`).join("")
      : `<span class="bas-puce">HTML pur</span>`;
  }
});

iframe.addEventListener("load", () => {
  if (!cadrePret) {
    cadrePret = true;
    envoyerApercu();
  }
});

majRecettesUi();
majChamp();
