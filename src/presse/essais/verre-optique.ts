/** Page d'essai du moteur optique du verre (verre-optique.html). Le verre est armé par pages-nav. */
import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import { mountPagesNav } from "../../pages-nav.ts";

mountPagesNav();

const $ = <T extends Element>(s: string): T | null => document.querySelector<T>(s);
const virgule = (n: number, d = 2): string => n.toFixed(d).replace(".", ",");

// La vidéo du banc ne joue pas en mouvement réduit (l'affiche reste).
const video = $<HTMLVideoElement>("#video");
if (video && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  video.autoplay = true;
  void video.play().catch(() => {});
}

// Boutons à bascule (un seul enfoncé par groupe).
for (const groupe of document.querySelectorAll<HTMLElement>('[role="group"]')) {
  const boutons = [...groupe.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];
  for (const b of boutons) b.addEventListener("click", () => boutons.forEach((x) => x.setAttribute("aria-pressed", String(x === b))));
}

// Le palier choisi par le moteur optique pour ce navigateur.
const palier = $<HTMLElement>("#palier");
const temoin = $<HTMLElement>('[data-verre-moteur="optique"] [data-verre]');
const PALIERS: Record<string, string> = {
  refracte: "Moteur optique : la lentille déplace le fond (filtre SVG dans backdrop-filter, Chromium).",
  eclaire: "Moteur optique : ce navigateur n'accepte pas de filtre SVG dans backdrop-filter ; le verre garde son éclairage, sa teinte et son flou, sans lentille.",
};
const direPalier = (): void => {
  if (!palier || !temoin) return;
  const etat = temoin.getAttribute("data-verre-etat");
  const p = temoin.getAttribute("data-verre-optique");
  if (etat === "plat") palier.textContent = "Transparence réduite ou contraste renforcé : le verre est plein.";
  else if (etat === "optique" && p && PALIERS[p]) palier.textContent = PALIERS[p];
};
if (temoin) new MutationObserver(direPalier).observe(temoin, { attributes: true, attributeFilter: ["data-verre-etat", "data-verre-optique"] });

// Fusion : l'écart entre la barre et le bouton rond.
const fusion = $<HTMLElement>("#fusion");
const ecart = $<HTMLInputElement>("#ecart");
const ecartValeur = $<HTMLOutputElement>("#ecart-valeur");
ecart?.addEventListener("input", () => {
  fusion?.style.setProperty("--ecart", `${ecart.value}px`);
  if (ecartValeur) ecartValeur.textContent = `${ecart.value} px`;
});

// Encre : l'état posé sur la barre flottante.
const flottante = $<HTMLElement>("#flottante");
const encreEtat = $<HTMLElement>("#encre-etat");
if (flottante && encreEtat)
  new MutationObserver(() => {
    const e = flottante.getAttribute("data-verre-encre-etat");
    encreEtat.textContent = e === "clair" ? "claire (fond sombre)" : e === "sombre" ? "sombre (fond clair)" : "en attente";
  }).observe(flottante, { attributes: true, attributeFilter: ["data-verre-encre-etat"] });

// Régler l'optique de la carte : chaque curseur écrit son attribut.
const carte = $<HTMLElement>("#carte");
const titre = $<HTMLElement>("#carte-titre");
const curseurs: [string, string, (v: number) => string][] = [
  ["indice", "data-verre-indice", (v) => virgule(v)],
  ["epaisseur", "data-verre-epaisseur", (v) => `${v} px`],
  ["lumiere", "data-verre-lumiere", (v) => `${v < 0 ? "−" : ""}${Math.abs(v)}°`],
];
for (const [id, attribut, dire] of curseurs) {
  const entree = $<HTMLInputElement>(`#${id}`);
  const sortie = $<HTMLOutputElement>(`#${id}-valeur`);
  entree?.addEventListener("input", () => {
    const v = Number(entree.value);
    carte?.setAttribute(attribut, entree.value);
    if (sortie) sortie.textContent = dire(v);
    if (id === "indice" && titre) titre.textContent = `Indice ${virgule(v)}`;
  });
}

// L'interrupteur : au pointeur le pouce glisse ; au clavier (detail 0) il se pose sans animation.
const profil = $<HTMLButtonElement>("#profil");
profil?.addEventListener("click", (e) => {
  profil.toggleAttribute("data-sans-transition", e.detail === 0);
  const oui = profil.getAttribute("aria-checked") !== "true";
  profil.setAttribute("aria-checked", String(oui));
  if (oui) carte?.setAttribute("data-verre-profil", "superellipse");
  else carte?.removeAttribute("data-verre-profil");
});
