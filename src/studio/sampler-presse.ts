/**
 * Le Sampler Presse (sampler-presse.html) : une grille alimentée par le registre (src/registre/effets.ts), filtrée
 * par catégorie, rendu, statut et « réglable dans le Studio », avec une recherche. Chaque carte : une vignette
 * dessinée (src/studio/vignettes.ts), le nom, le résumé, le rendu (« DOM », « WebGPU requis », et le repli si
 * WebGPU manque ici), le coût (GPU estimé, JS mesuré en ko gzip : src/registre/couts.json), les liens vers la page d'effet du Studio et la page d'exemple. Les filtres vivent dans la
 * requête de l'adresse. Le Sampler PLI (sampler.html, généré par tools/build-sampler.py) reste à part.
 */
import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import "./jetons.css";
import "./sampler-presse.css";
import { mountPagesNav } from "../pages-nav.ts";
import { monterHubStudio } from "./hub.ts";
import { EFFETS, USAGES, actionStudio, type Categorie, type Manifeste, type Usage } from "../registre/effets.ts";
import { NOMS_CATEGORIES } from "../nav/taxonomie.ts";
import { categoriesPli } from "../sampler-pli.ts";
import { correspond, correspondAuRendu, ecrireFiltres, FAMILLES_RENDU, familleDe, filtrer, FILTRES_VIDES, lireFiltres, type Filtres } from "./filtres.ts";
import { majPucesRendu, puceCout, puceRendu } from "./rendu.ts";
import { ic } from "./icones.ts";
import { vignette } from "./vignettes.ts";
import { bilanVerificationEffet, chercherParIntention } from "./intentions.ts";
import { encoderEtat } from "../bac-a-sable/recettes.ts";

const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const declencheur = document.querySelector<HTMLButtonElement>("[data-pages-trigger]");
if (declencheur) declencheur.innerHTML = ic("pages");
mountPagesNav();
monterHubStudio(declencheur, { courant: "sampler-presse" });

let f: Filtres = lireFiltres(location.search);
let sourceCatalogue: "" | "effets" | "pli" = "";
const grille = document.getElementById("sp-grille")!;
const compte = document.getElementById("sp-compte")!;
const q = document.getElementById("sp-q") as HTMLInputElement;
const groupes = document.getElementById("sp-groupes")!;
q.value = f.q;

const intentions: Record<keyof typeof USAGES, string> = {
  navigation: "Menus et navigation", commande: "Commandes", matiere: "Verre et matières",
  collection: "Collections et galeries", titre: "Typographie", revelation: "Transitions et révélations",
  pointeur: "Gestes et pointeur", son: "Son", theme: "Direction artistique",
};

const famillesPli: Partial<Record<string, [Categorie, Usage]>> = {
  transitions: ["transition", "revelation"], filtres: ["matiere", "matiere"], sources: ["dessin", "matiere"],
  matieres: ["matiere", "matiere"], plans: ["image", "collection"], chaine: ["matiere", "matiere"],
  papier: ["matiere", "matiere"], aristide: ["transition", "revelation"], "canvas-html": ["forme", "commande"],
  "canvas-ui": ["matiere", "pointeur"], texte: ["texte", "titre"], calcul: ["dessin", "pointeur"],
  sommaire: ["interface", "navigation"], a11y: ["page", "theme"],
};
const echantillons = categoriesPli().flatMap((bloc) => bloc.samples.map((item) => {
  const [categorie, usage] = famillesPli[bloc.id] ?? ["page", "theme"];
  return {
    id: `pli-${item.id}`, echantillon: item.id, nom: item.label, resume: item.text, groupe: bloc.name,
    categorie, usages: [usage], rendu: "DOM + WebGPU" as const, statut: "essai" as const, attributs: [],
  };
}));
const catalogue = [...EFFETS, ...echantillons];
const categories = [...new Set(catalogue.map((x) => x.categorie))];
const rendus = [...FAMILLES_RENDU, "repli" as const].filter((r) => catalogue.some((x) => correspondAuRendu(x, r)));
const puces = (nom: string, libelle: string, options: { v: string; l: string; n?: number }[], actuel: string) =>
  `<fieldset class="sp-groupe"><legend>${e(libelle)}</legend><div class="sp-puces">${options
    .map((o) => `<label class="sp-puce"><input type="radio" name="${nom}" value="${e(o.v)}"${o.v === actuel ? " checked" : ""} /><span>${e(o.l)}${o.n !== undefined ? ` <span class="sp-n">${o.n}</span>` : ""}</span></label>`)
    .join("")}</div></fieldset>`;

function dessinerFiltres() {
  groupes.innerHTML =
    puces("source", "Source", [
      { v: "", l: "Tout", n: catalogue.length },
      { v: "effets", l: "Effets Presse", n: EFFETS.length },
      { v: "pli", l: "Spécimens PLI", n: echantillons.length },
    ], sourceCatalogue) +
    `<div class="sp-usage"><label for="sp-usage">Intention</label><select id="sp-usage" name="usage"><option value="">Tous les usages</option>${Object.entries(intentions).map(([cle, nom]) => `<option value="${cle}"${f.usage === cle ? " selected" : ""}>${e(nom)}</option>`).join("")}</select></div>` +
    puces("categorie", "Catégorie", [{ v: "", l: "Toutes" }, ...categories.map((c) => ({ v: c, l: NOMS_CATEGORIES[c], n: catalogue.filter((x) => x.categorie === c).length }))], f.categorie) +
    puces("rendu", "Moteur", [{ v: "", l: "Tous" }, ...rendus.map((r) => ({ v: r, l: r === "repli" ? "Repli sans WebGPU" : r === "canvas 2D" ? "Canvas 2D" : r, n: catalogue.filter((x) => correspondAuRendu(x, r)).length }))], f.rendu) +
    puces("statut", "Statut", [{ v: "", l: "Tous" }, { v: "stable", l: "Stable" }, { v: "essai", l: "Essai" }].filter((o) => !o.v || EFFETS.some((x) => x.statut === o.v)), f.statut) +
    `<label class="sp-studio"><input type="checkbox" role="switch" class="ins-bascule" id="sp-studio"${f.studio ? " checked" : ""} /><span>Réglable dans le Studio <span class="sp-n">${EFFETS.filter((x) => x.accesStudio === "réglages").length}</span></span></label>`;
}

function carte(m: Manifeste): string {
  const r = puceRendu(m, true);
  const c = puceCout(m);
  const action = actionStudio(m);
  const studio = action ? `<a class="sp-action sp-action-studio" href="${e(action.href)}">${ic("studio", 18)}<span>${e(action.libelle)}</span></a>` : "";
  const exemple = m.exemple && m.exemple !== action?.href ? `<a class="sp-action" href="${e(m.exemple)}" aria-label="Page d'exemple de ${e(m.nom)} : ${e(m.exemple)}" title="Page d'exemple : ${e(m.exemple)}">${ic("page", 18)}<span>${e(m.exemple.replace(/\.html$/, ""))}</span></a>` : "";
  const lienBac = `bac-a-sable.html${encoderEtat({ recette: m.id, html: bilanVerificationEffet(m).extraitBacASable, css: "" })}`;
  const bac = `<a class="sp-action" href="${e(lienBac)}" aria-label="Ouvrir ${e(m.nom)} dans le bac à sable" title="Ouvrir dans le bac à sable">${ic("ouvrir", 18)}<span>Bac à sable</span></a>`;
  const vivant = m.accesStudio === "réglages" && m.parametres ? `<button class="sp-lien" type="button" value="${e(m.id)}" aria-expanded="false">Essayer ${e(m.nom)}</button>` : "";
  return `<li class="sp-carte" data-effet="${m.id}" data-rendu="${e(familleDe(m.rendu))}">
  <article aria-labelledby="sp-t-${m.id}">
    <div class="sp-image">${vignette(m.id, m.categorie)}</div>
    <div class="sp-texte">
      <h2 id="sp-t-${m.id}">${e(m.nom)}</h2>
      <p>${e(m.resume)}</p>
      <ul class="sp-etiquettes" aria-label="Caractéristiques">
        <li class="st-puce">${e(NOMS_CATEGORIES[m.categorie])}</li>
        <li class="st-puce ${r.classe}" title="${e(r.titre)}" data-puce-rendu="${m.id}" data-rendu="${e(m.rendu)}">${ic(familleDe(m.rendu) === "DOM" || m.rendu === "canvas 2D" ? "dom" : "gpu", 14)}<span>${e(r.texte)}</span></li>
        <li class="st-puce ${c.classe}" title="${e(c.titre)}" data-puce-cout>${ic("poids", 14)}<span>${e(c.texte)}</span></li>
        ${m.statut === "essai" ? '<li class="st-puce">Essai</li>' : ""}
        <li class="sp-attr"><code>${e(m.attributs[0]!)}</code></li>
      </ul>
    </div>
    <div class="sp-actions">${vivant}${studio}${exemple}${bac}</div>
  </article>
</li>`;
}

function cartePli(m: typeof echantillons[number]) {
  const lien = `sampler.html#${encodeURIComponent(m.echantillon)}`;
  return `<li class="sp-carte" data-effet="${e(m.id)}">
    <article aria-labelledby="sp-t-${e(m.id)}">
      <div class="sp-image">${vignette(m.id, m.categorie)}</div>
      <div class="sp-texte"><h2 id="sp-t-${e(m.id)}">${e(m.nom)}</h2><p>${e(m.resume)}</p>
      <ul class="sp-etiquettes" aria-label="Caractéristiques"><li class="st-puce">${e(m.groupe)}</li><li class="st-puce">WebGPU · PLI</li></ul></div>
      <div class="sp-actions"><button type="button" class="sp-lien" value="${e(m.id)}" aria-expanded="false">Essayer ${e(m.nom)}</button>
        <a class="sp-action" href="${lien}">${ic("page", 18)} Ouvrir le spécimen</a></div>
    </article>
  </li>`;
}

function dessiner(actualiserAdresse = true) {
  let res: Manifeste[] = [];
  if (sourceCatalogue !== "pli") {
    const directs = filtrer(EFFETS, f);
    if (f.q.trim()) {
      const sansQ: Filtres = { ...f, q: "" };
      const vus = new Set(directs.map((x) => x.id));
      const parIntention = chercherParIntention(f.q, EFFETS)
        .flatMap((r) => r.effets)
        .filter((x) => !vus.has(x.id) && correspond(x, sansQ));
      for (const x of parIntention) vus.add(x.id);
      res = [...directs, ...parIntention];
    } else {
      res = directs;
    }
  }
  const pli = sourceCatalogue === "effets" || f.studio ? [] : echantillons.filter((m) => correspond(m, f));
  const n = res.length + pli.length;
  const sep = (titre: string, sous: string, nb: number) =>
    `<li class="sp-section-titre" role="presentation"><strong>${e(titre)}</strong> <span>${nb} · ${e(sous)}</span></li>`;
  const parts: string[] = [];
  if (res.length) {
    if (pli.length) parts.push(sep("Effets Presse", "attributs data-* réutilisables et réglables", res.length));
    parts.push(...res.map(carte));
  }
  if (pli.length) {
    if (res.length) parts.push(sep("Spécimens PLI", "démonstrations isolées du banc WebGPU", pli.length));
    parts.push(...pli.map(cartePli));
  }
  grille.innerHTML = n ? parts.join("") : `<li class="sp-vide">Aucun effet ne répond à ces filtres. <button type="button" class="sp-lien" id="sp-tout">Tout montrer</button></li>`;
  compte.textContent = `${n} effet${n > 1 ? "s" : ""} sur ${catalogue.length}`;
  if (actualiserAdresse) history.replaceState(history.state, "", ecrireFiltres(f, location.href));
  void majPucesRendu(grille);
}

groupes.addEventListener("change", (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === "sp-studio") f = { ...f, studio: t.checked };
  else if (t.name === "source") sourceCatalogue = t.value as "" | "effets" | "pli";
  else if (t.name === "categorie") f = { ...f, categorie: t.value as Filtres["categorie"] };
  else if (t.name === "usage") f = { ...f, usage: t.value as Filtres["usage"] };
  else if (t.name === "rendu") f = { ...f, rendu: t.value as Filtres["rendu"] };
  else if (t.name === "statut") f = { ...f, statut: t.value as Filtres["statut"] };
  dessiner();
});
q.addEventListener("input", () => {
  f = { ...f, q: q.value };
  dessiner();
});
grille.addEventListener("click", (ev) => {
  const bouton = (ev.target as Element).closest<HTMLButtonElement>(".sp-lien[value]");
  if (bouton) {
    const actif = bouton.getAttribute("aria-expanded") === "true";
    const precedent = grille.querySelector(".sp-apercu-vivant");
    precedent?.closest("article")?.querySelector(".sp-lien[value]")?.setAttribute("aria-expanded", "false");
    precedent?.remove();
    if (!actif) {
      const cadre = document.createElement("iframe");
      cadre.className = "sp-apercu-vivant";
      cadre.title = bouton.textContent ?? "Aperçu de l’effet";
      cadre.src = bouton.value.startsWith("pli-")
        ? `sampler.html?carte=1#${encodeURIComponent(bouton.value.slice(4))}`
        : `studio-apercu.html?effet=${encodeURIComponent(bouton.value)}`;
      bouton.closest("article")?.querySelector(".sp-image")?.append(cadre);
      bouton.setAttribute("aria-expanded", "true");
    }
    return;
  }
  if ((ev.target as Element).closest("#sp-tout")) {
    f = { ...FILTRES_VIDES };
    sourceCatalogue = "";
    q.value = "";
    dessinerFiltres();
    dessiner();
    q.focus();
  }
});
// « / » amène à la recherche, comme sur bien des catalogues.
addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement;
  if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
    ev.preventDefault();
    q.focus();
  }
});

dessinerFiltres();
dessiner(false);
