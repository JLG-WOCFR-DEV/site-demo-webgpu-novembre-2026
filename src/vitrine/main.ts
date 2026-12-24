/**
 * Vitrine — l'éditeur (vitrine.html), façon éditeur de thème de boutique :
 *   à gauche   la liste des sections (choisir, réordonner au clavier et au pointeur, masquer, dupliquer, supprimer),
 *              l'ajout depuis la bibliothèque (vignettes de chaque variante) ;
 *   au centre  l'aperçu en direct (iframe vitrine-apercu.html), bureau / tablette / téléphone, mis à l'échelle ;
 *   à droite   l'inspecteur, généré depuis le schéma de la section ; l'onglet Style pour les jetons (et un tirage de
 *              Variations) ;
 *   en haut    quatre préréglages, annuler / rétablir, export (HTML autonome, JSON, lien), import, sauvegarde locale.
 */
import "@fontsource-variable/archivo/wdth.css";
import "./editeur.css";
import { mountPagesNav } from "../pages-nav.ts";
import { creerPopup, creerReordonner, creerFocusItinerant } from "../presse/comportements/index.ts";
import { definition, definitions } from "./bibliotheque.ts";
import { ajouterSection, basculerMasque, changerReglage, changerVariante, creerSection, decoder, deplacerSection, documentDe, dupliquerSection, migrer, resumeSection, retirerSection } from "./modele.ts";
import { PREREGLAGES, prereglage } from "./prereglages.ts";
import { CHAMPS_JETONS, jetonsDepuisSysteme, lireJetons, lisibiliteJetons, tirerJetons, type Jetons } from "./jetons.ts";
import { rendreInspecteur } from "./inspecteur.ts";
import { croquisSvg } from "./croquis.ts";
import { icone } from "./icones.ts";
import { decoderSysteme, lireSysteme } from "../presse/variations.ts";
import { sourceFichier, sourceShopify, type SourceCatalogue } from "./source-catalogue.ts";
import { produitsExtremes } from "./extremes.ts";
import { e } from "./html.ts";
import { monterCoque } from "../studio/coque.ts";
import { SCHEMA_VITRINE } from "../studio/coque-plan.ts";
import { CLES } from "../registre/stockage.ts";
import { copier, htmlAutonome, jsonDocument, lienPartage, telecharger } from "./export.ts";
import { creerFichierDisque } from "../presse/disque.ts";
import { monterHubStudio } from "../studio/hub.ts";
import { NOMS_FAMILLES, type DocumentVitrine, type Famille, type Plan, type Section } from "./types.ts";
import type { Champ, Valeur } from "./schema.ts";

mountPagesNav();
monterHubStudio(document.querySelector(".ve-titre"), { courant: "vitrine" });

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const CLE_SAUVEGARDE = "vitrine:editeur";
const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ═════════════════════════ État et historique ═════════════════════════ */

function documentInitial(): DocumentVitrine {
  const m = /[#&]v=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) {
    try {
      return decoder(m[1]!);
    } catch (err) {
      console.warn("[vitrine] lien illisible :", (err as Error).message);
    }
  }
  try {
    const s = localStorage.getItem(CLE_SAUVEGARDE);
    if (s) return migrer(s).document;
  } catch {
    /* stockage refusé ou document abîmé : on repart d'un préréglage */
  }
  const p = prereglage(new URLSearchParams(location.search).get("prereglage") ?? "") ?? PREREGLAGES[0]!;
  return documentDe(p.plan, p.jetons, p.id);
}

let doc = documentInitial();
const direction = new URLSearchParams(location.search).get("direction");
if (direction && direction.length < 20_000) {
  try {
    doc = { ...doc, jetons: jetonsDepuisSysteme(decoderSysteme(direction), doc.jetons) };
  } catch {
    // Un lien invalide laisse l’éditeur ouvrir son document.
  }
}
let selection: string | null = doc.plan.sections.find((s) => s.type === "hero")?.id ?? doc.plan.sections[0]?.id ?? null;
/*
 * La coque commune (src/studio/coque.ts) : sections | aperçu | inspecteur, deux poignées, l'onglet de l'inspecteur,
 * gardés en JSON versionné ; sous le seuil étroit, des onglets Sections / Aperçu / Réglages, une vue à la fois. Le
 * document (sections, jetons, historique) reste celui de Vitrine.
 */
const coque = monterCoque($(".ve-corps"), {
  schema: SCHEMA_VITRINE,
  cle: CLES.coqueVitrine,
  poignees: [
    { decoupe: "corps", index: 0, panneau: "sections", libelle: "Largeur de la liste des sections", zone: "apercu", cible: $(".ve-gauche") },
    { decoupe: "corps", index: 1, panneau: "inspecteur", libelle: "Largeur de l'inspecteur", zone: "ins", cible: $("#ve-inspecteur") },
  ],
  vues: { sections: $(".ve-gauche"), apercu: $("#ve-centre"), inspecteur: $("#ve-inspecteur") },
  libelleVues: "Panneaux de l'éditeur",
});
// Le lien d'évitement mène à l'inspecteur, même quand le mode étroit montre une autre vue.
$(".ve-evitement").addEventListener("click", () => coque.mode() === "etroit" && coque.choisirVue("inspecteur"));
let onglet: "section" | "style" = coque.onglet("inspecteur") === "style" ? "style" : "section";
const pile: DocumentVitrine[] = [doc];
let rang = 0;
let derniereFusion = { cle: "", t: 0 };

type Quoi = { section: string } | "plan" | "jetons" | "tout";

/** Applique un nouveau document : historique (fusionné pour les petits pas), aperçu, interface, sauvegarde. */
function appliquer(suivant: DocumentVitrine, quoi: Quoi, o: { fusion?: string; inspecteur?: boolean } = {}) {
  const maintenant = performance.now();
  if (o.fusion && o.fusion === derniereFusion.cle && maintenant - derniereFusion.t < 1200 && rang === pile.length - 1 && rang > 0) pile[rang] = suivant;
  else {
    pile.splice(rang + 1);
    pile.push(suivant);
    if (pile.length > 200) pile.shift();
    rang = pile.length - 1;
  }
  derniereFusion = { cle: o.fusion ?? "", t: maintenant };
  doc = suivant;
  synchroniser(quoi);
  peindreListe();
  if (o.inspecteur !== false) peindreInspecteur();
  peindreOutils();
  sauver();
}

function voyager(pas: number) {
  const k = rang + pas;
  if (k < 0 || k >= pile.length) return;
  rang = k;
  doc = pile[k]!;
  derniereFusion = { cle: "", t: 0 };
  if (selection && !doc.plan.sections.some((s) => s.id === selection)) selection = doc.plan.sections[0]?.id ?? null;
  synchroniser("tout");
  peindreListe();
  peindreInspecteur();
  peindreOutils();
  sauver();
  dire(pas < 0 ? "Annulé." : "Rétabli.");
}

let tSauve = 0;
function sauver() {
  clearTimeout(tSauve);
  $("#ve-sauve").dataset.etat = "attente";
  tSauve = window.setTimeout(() => {
    try {
      localStorage.setItem(CLE_SAUVEGARDE, jsonDocument(doc));
      $("#ve-sauve").dataset.etat = "ok";
    } catch {
      $("#ve-sauve").dataset.etat = "refuse";
    }
  }, 400);
}

const avecPlan = (plan: Plan): DocumentVitrine => ({ ...doc, plan });
const avecJetons = (jetons: Jetons): DocumentVitrine => ({ ...doc, jetons });
const sectionDe = (id: string | null) => doc.plan.sections.find((s) => s.id === id) ?? null;

/* ═════════════════════════ Annonces ═════════════════════════ */

const statut = $("#ve-statut");
function dire(m: string) {
  statut.textContent = "";
  setTimeout(() => (statut.textContent = m), 30);
}
let tBulle = 0;
function bulle(m: string) {
  const b = $("#ve-bulle");
  b.textContent = m;
  b.hidden = false;
  clearTimeout(tBulle);
  tBulle = window.setTimeout(() => (b.hidden = true), 2600);
  dire(m);
}

/* ═════════════════════════ Aperçu ═════════════════════════ */

const iframe = $<HTMLIFrameElement>("#ve-iframe");
type Api = { charger(d: DocumentVitrine): void; majSection(s: Section, p: Plan): void; majPlan(p: Plan): void; majJetons(j: Jetons): void; selectionner(id: string, defiler?: boolean): void };
let api: Api | null = null;
/* Données extrêmes (skill `break-ui`) : l'aperçu prend un catalogue de pire cas (noms de trois lignes, prix à huit
   chiffres, cinquante variantes, collection vide…) le temps de repérer les débordements. Le document, l'historique et
   la sauvegarde n'en voient rien. */
let extremes = false;
let catalogueExtreme: DocumentVitrine["catalogue"] | null = null;
function vu(): DocumentVitrine {
  if (!extremes) return doc;
  catalogueExtreme ??= produitsExtremes();
  return { ...doc, catalogue: catalogueExtreme };
}

function synchroniser(quoi: Quoi) {
  if (!api) return;
  if (quoi === "tout") api.charger(vu());
  else if (quoi === "jetons") api.majJetons(doc.jetons);
  else if (quoi === "plan") api.majPlan(doc.plan);
  else {
    const s = sectionDe(quoi.section);
    // L'en-tête et le hero se regardent (transparence) : on redessine tout s'ils changent.
    if (!s || s.masque || s.type === "entete" || s.type === "hero") api.majPlan(doc.plan);
    else api.majSection(s, doc.plan);
  }
  if (selection) api.selectionner(selection, false);
}
addEventListener("message", (ev) => {
  if (ev.origin !== location.origin || ev.source !== iframe.contentWindow) return;
  const d = ev.data as { type?: string; id?: string; vers?: string; titre?: string };
  if (!d || typeof d !== "object") return;
  if (d.type === "vitrine:pret") {
    api = (iframe.contentWindow as unknown as { vitrineApercu: Api }).vitrineApercu;
    api.charger(vu());
    if (selection) api.selectionner(selection, false);
  } else if (d.type === "vitrine:titre" && d.id && typeof d.titre === "string") {
    const s = sectionDe(d.id);
    if (!s || typeof s.reglages.titre !== "string" || s.reglages.titre === d.titre) return;
    appliquer(avecPlan(changerReglage(doc.plan, d.id, "titre", d.titre)), { section: d.id });
  } else if (d.type === "vitrine:deplacement" && d.id && d.vers) {
    const index = doc.plan.sections.findIndex((s) => s.id === d.id);
    const vers = doc.plan.sections.findIndex((s) => s.id === d.vers);
    const a = doc.plan.sections[index], b = doc.plan.sections[vers];
    if (!a || !b || index === vers || definition(a.type)?.place || definition(b.type)?.place) return;
    appliquer(avecPlan(deplacerSection(doc.plan, index, vers)), "plan");
    dire("Section déplacée.");
  } else if (d.type === "vitrine:selection" && d.id && d.id !== selection) {
    selection = d.id;
    onglet = "section";
    peindreListe();
    peindreInspecteur();
  }
});

// Appareils : la largeur vraie (1440, 834, 390), mise à l'échelle dans la colonne.
const LARGEURS = { bureau: 1440, tablette: 834, mobile: 390 } as const;
let appareil: keyof typeof LARGEURS = "bureau";
const cadre = $("#ve-cadre");
const centre = $("#ve-centre");
function cadrer() {
  // Aperçu caché (mode étroit, autre onglet) : rien à mesurer ; le ResizeObserver rappelle à son retour.
  if (!centre.clientWidth) return;
  const l = LARGEURS[appareil];
  const dispo = centre.clientWidth - 32;
  const haut = centre.clientHeight - 32;
  const k = Math.min(1, dispo / l);
  iframe.style.width = `${l}px`;
  iframe.style.height = `${Math.round(haut / k)}px`;
  iframe.style.transform = `scale(${k})`;
  cadre.style.width = `${Math.round(l * k)}px`;
  cadre.style.height = `${haut}px`;
  cadre.dataset.appareil = appareil;
  $("#ve-echelle").textContent = `${l} px · ${Math.round(k * 100)} %`;
}
new ResizeObserver(cadrer).observe(centre);

/* ═════════════════════════ Barre d'outils ═════════════════════════ */

function peindrePrereglages() {
  const g = $("#ve-prereglages");
  g.innerHTML = PREREGLAGES.map((p) => `<button type="button" role="radio" aria-checked="${doc.depuis === p.id}" data-prereglage="${p.id}" title="${e(p.description)}"><span class="ve-pastille" style="--a:${p.jetons.papier};--b:${p.jetons.accent};--c:${p.jetons.encre}" aria-hidden="true"></span>${e(p.nom)}</button>`).join("");
}
$("#ve-prereglages").addEventListener("click", (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>("[data-prereglage]");
  if (!b) return;
  const p = prereglage(b.dataset.prereglage!)!;
  selection = p.plan.sections.find((s) => s.type === "hero")?.id ?? p.plan.sections[0]!.id;
  appliquer(documentDe(structuredClone(p.plan), { ...p.jetons }, p.id), "tout");
  bulle(`Préréglage « ${p.nom} » chargé (annulable).`);
});
creerFocusItinerant($("#ve-prereglages"), { elements: "[role=radio]", orientation: "horizontal" });

function peindreOutils() {
  const [annuler, retablir] = [$<HTMLButtonElement>("#ve-annuler"), $<HTMLButtonElement>("#ve-retablir")];
  annuler.disabled = rang === 0;
  retablir.disabled = rang >= pile.length - 1;
  // Plus rien à annuler (ou à rétablir) : le bouton se désactive, le focus va à l'autre.
  if (document.activeElement === annuler && annuler.disabled) retablir.focus();
  else if (document.activeElement === retablir && retablir.disabled) annuler.focus();
  for (const b of document.querySelectorAll<HTMLElement>("#ve-prereglages [role=radio]")) b.setAttribute("aria-checked", String(b.dataset.prereglage === doc.depuis));
}
$("#ve-annuler").addEventListener("click", () => voyager(-1));
$("#ve-retablir").addEventListener("click", () => voyager(1));
const fichierVitrine = creerFichierDisque({
  description: "Boutique Vitrine",
  mime: "application/json",
  extensions: [".json"],
  telechargerRepli: telecharger,
});
function nomFichierVitrine() {
  return doc.plan.marque.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vitrine";
}
function appliquerImportVitrine(texte: string, nomFichier: string) {
  const { document: d, rapport } = migrer(texte);
  selection = d.plan.sections[0]?.id ?? null;
  appliquer(d, "tout");
  const n = rapport.corrections.length + rapport.ecartees.length;
  bulle(`« ${nomFichier} » importé${rapport.depuisVersion === 1 ? " (converti depuis la v1)" : ""}${n ? `, ${n} correction${n > 1 ? "s" : ""}` : ""}.`);
  if (n) console.info("[vitrine] import :", rapport);
}
addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement;
  if (t.matches("input[type=text], input[type=search], textarea, [contenteditable]")) return;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
    ev.preventDefault();
    voyager(ev.shiftKey ? 1 : -1);
  } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
    ev.preventDefault();
    voyager(1);
  } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") {
    ev.preventDefault();
    if (fichierVitrine.estLie()) {
      void fichierVitrine
        .enregistrer(jsonDocument(doc), { nomParDefaut: `${nomFichierVitrine()}.vitrine.json` })
        .then((res) => {
          if (res.mode === "disque") bulle(`Enregistré sur disque : ${res.nom}.`);
        })
        .catch(() => bulle("Enregistrement sur disque refusé."));
    } else {
      bulle("Plan sauvegardé dans ce navigateur — Exporter pour créer un fichier.");
    }
  }
});

const appareils = $("#ve-appareils");
appareils.addEventListener("click", (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>("[data-appareil]");
  if (!b) return;
  appareil = b.dataset.appareil as keyof typeof LARGEURS;
  for (const x of appareils.querySelectorAll("[role=radio]")) x.setAttribute("aria-checked", String(x === b));
  cadrer();
  dire(`Aperçu : ${b.getAttribute("aria-label")}.`);
});
creerFocusItinerant(appareils, { elements: "[role=radio]", orientation: "horizontal" });

// Export, import, lien.
const menuExport = $("#ve-menu-export");
const popExport = creerPopup(menuExport, { role: "menu", cote: "bas", alignement: "fin", focusInitial: ["[role=menuitem]"] });
creerFocusItinerant(menuExport, { elements: "[role=menuitem]", orientation: "vertical" });
$("#ve-exporter").addEventListener("click", (ev) => popExport.basculer(ev.currentTarget as HTMLElement));
menuExport.addEventListener("click", async (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>("[data-export]");
  if (!b) return;
  popExport.fermer("programme");
  const nom = doc.plan.marque.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "vitrine";
  switch (b.dataset.export) {
    case "copier-html":
      bulle((await copier(await htmlAutonome(doc, { polices: iframe.contentDocument ?? document }))) ? `HTML autonome copié.${alerteExport()}` : "Copie refusée par le navigateur : utilisez Télécharger.");
      break;
    case "html":
      telecharger(`${nom}.html`, await htmlAutonome(doc, { polices: iframe.contentDocument ?? document }), "text/html");
      bulle(`${nom}.html téléchargé.${alerteExport()}`);
      break;
    case "json": {
      try {
        const res = await fichierVitrine.enregistrer(jsonDocument(doc), { nomParDefaut: `${nom}.vitrine.json`, forcerDialogue: true });
        if (res.mode === "disque") bulle(`« ${res.nom} » enregistré sur disque.`);
        else if (res.mode === "repli") bulle(`${nom}.vitrine.json téléchargé.`);
      } catch {
        bulle("Enregistrement sur disque refusé.");
      }
      break;
    }
    case "lien": {
      const l = lienPartage(doc);
      history.replaceState(null, "", l);
      bulle((await copier(l)) ? "Lien copié : il contient toute la page." : "Lien posé dans la barre d'adresse.");
      break;
    }
  }
});
const fichier = $<HTMLInputElement>("#ve-fichier");
$("#ve-importer").addEventListener("click", async () => {
  if (fichierVitrine.disponible) {
    try {
      const ouvert = await fichierVitrine.ouvrir();
      if (ouvert) appliquerImportVitrine(ouvert.texte, ouvert.nom);
    } catch (err) {
      bulle(`Import impossible : ${(err as Error).message}`);
    }
    return;
  }
  fichier.click();
});
fichier.addEventListener("change", async () => {
  const f = fichier.files?.[0];
  fichier.value = "";
  if (!f) return;
  try {
    fichierVitrine.delier();
    appliquerImportVitrine(await f.text(), f.name);
  } catch (err) {
    bulle(`Import impossible : ${(err as Error).message}`);
  }
});

/* ═════════════════════════ Liste des sections ═════════════════════════ */

const liste = $("#ve-liste");
const HAUT = new Set(["annonce", "entete"]);
const BAS = new Set(["pied", "popup"]);
/** Un seul arrêt de Tab pour les sections : celle-ci, puis ses boutons. Le bouton « choisir » reste au pointeur (Entrée fait de même). */
function poserArret(li: HTMLElement | null) {
  for (const x of liste.querySelectorAll<HTMLElement>("[data-cle]")) {
    x.tabIndex = x === li ? 0 : -1;
    for (const b of x.querySelectorAll<HTMLElement>("button")) b.tabIndex = x === li && b.dataset.action !== "choisir" ? 0 : -1;
  }
}
liste.addEventListener("focusin", (ev) => poserArret((ev.target as Element).closest<HTMLElement>("[data-cle]")));
function peindreListe() {
  const focus = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("#ve-liste [data-cle]");
  const cleFocus = focus?.dataset.cle;
  const actionFocus = (document.activeElement as HTMLElement | null)?.dataset.action;
  liste.innerHTML = doc.plan.sections
    .map((s) => {
      const r = resumeSection(s);
      const fixe = HAUT.has(s.type) || BAS.has(s.type);
      const unique = definition(s.type)?.unique;
      return `<li data-cle="${e(s.id)}" class="ve-item${s.masque ? " ve-item--masque" : ""}${fixe ? " ve-item--fixe" : ""}" tabindex="-1" aria-current="${s.id === selection}" aria-label="${e(`${r.nom}, ${r.variante}${s.masque ? ", masquée" : ""}`)}"${fixe ? ' data-fixe=""' : ""}>
<span class="ve-poignee" aria-hidden="true">${fixe ? icone("cadenas", 14) : icone("poignee", 16)}</span>
<button type="button" class="ve-item-choisir" data-action="choisir" aria-pressed="${s.id === selection}">${icone(r.icone, 18)}<span class="ve-item-textes"><span class="ve-item-nom">${e(r.nom)}</span><span class="ve-item-variante">${e(r.variante)}</span></span></button>
<span class="ve-item-actions"><button type="button" class="ve-ico" data-action="masquer" aria-pressed="${!!s.masque}" aria-label="${e(`${s.masque ? "Afficher" : "Masquer"} : ${r.nom}`)}" title="${s.masque ? "Afficher" : "Masquer"}">${icone(s.masque ? "oeil-barre" : "oeil", 16)}</button>${unique ? "" : `<button type="button" class="ve-ico" data-action="dupliquer" aria-label="${e(`Dupliquer : ${r.nom}`)}" title="Dupliquer">${icone("dupliquer", 16)}</button>`}<button type="button" class="ve-ico" data-action="supprimer" aria-label="${e(`Supprimer : ${r.nom}`)}" title="Supprimer">${icone("corbeille", 16)}</button></span></li>`;
    })
    .join("");
  const ligne = (id?: string | null) => liste.querySelector<HTMLElement>(`[data-cle="${CSS.escape(id ?? "")}"]`);
  const li = ligne(cleFocus) ?? ligne(selection) ?? liste.querySelector<HTMLElement>("[data-cle]");
  poserArret(li);
  // Après « choisir », le focus va à la ligne : les flèches et Alt + flèches y répondent.
  if (cleFocus) ((actionFocus !== "choisir" && li?.querySelector<HTMLElement>(`[data-action="${actionFocus}"]`)) || li || $("#ve-ajouter")).focus();
  $("#ve-nombre").textContent = `${doc.plan.sections.length} sections`;
}

function choisir(id: string, defiler = true) {
  selection = id;
  onglet = "section";
  peindreListe();
  peindreInspecteur();
  api?.selectionner(id, defiler);
}

liste.addEventListener("click", (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>("[data-action]");
  const li = (ev.target as Element).closest<HTMLElement>("[data-cle]");
  if (!li) return;
  const id = li.dataset.cle!;
  const s = sectionDe(id)!;
  const nom = resumeSection(s).nom;
  switch (b?.dataset.action ?? "choisir") {
    case "choisir":
      choisir(id);
      break;
    case "masquer":
      appliquer(avecPlan(basculerMasque(doc.plan, id)), "plan");
      dire(`${nom} ${s.masque ? "affichée" : "masquée"}.`);
      break;
    case "dupliquer": {
      const p = dupliquerSection(doc.plan, id);
      const copie = p.sections[p.sections.findIndex((x) => x.id === id) + 1]!;
      selection = copie.id;
      appliquer(avecPlan(p), "plan");
      liste.querySelector<HTMLElement>(`[data-cle="${CSS.escape(copie.id)}"]`)?.focus();
      dire(`${nom} dupliquée.`);
      break;
    }
    case "supprimer": {
      const i = doc.plan.sections.findIndex((x) => x.id === id);
      const p = retirerSection(doc.plan, id);
      if (selection === id) selection = p.sections[Math.min(i, p.sections.length - 1)]?.id ?? null;
      appliquer(avecPlan(p), "plan");
      liste.querySelector<HTMLElement>(`[data-cle="${CSS.escape(selection ?? "")}"]`)?.focus();
      bulle(`${nom} supprimée — Ctrl+Z pour annuler.`);
      break;
    }
  }
});
// Sur une section : flèches, Début, Fin (Alt + flèches : réordonner), Entrée la choisit, M la masque, Ctrl + D, Suppr.
liste.addEventListener("keydown", (ev) => {
  const li = ev.target as HTMLElement;
  if (!li.matches("[data-cle]") || ev.altKey || ev.defaultPrevented) return;
  const agir = (a: string) => (ev.preventDefault(), li.querySelector<HTMLElement>(`[data-action="${a}"]`)?.click());
  if (ev.ctrlKey || ev.metaKey) {
    if (ev.key.toLowerCase() === "d") agir("dupliquer");
    return;
  }
  const items = [...liste.querySelectorAll<HTMLElement>("[data-cle]")];
  const i = items.indexOf(li);
  const vers = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[ev.key];
  if (vers !== undefined) (ev.preventDefault(), items[vers]?.focus());
  else if (ev.key === "Enter") agir("choisir");
  else if (ev.key === "Delete" || ev.key === "Backspace") agir("supprimer"); // Retour arrière : « supprimer » sur un Mac
  else if (ev.key.toLowerCase() === "m" && !ev.repeat) agir("masquer");
});
creerReordonner(liste, {
  elements: "[data-cle]",
  cle: (el) => el.dataset.cle!,
  nom: (el) => el.querySelector(".ve-item-nom")?.textContent ?? "section",
  ignorer: "button.ve-ico, input, select",
  consigne: "Entrée : choisir la section. Alt et flèches : la déplacer, ou Espace pour la prendre, flèches, puis Espace pour la poser. M : masquer ou afficher. Contrôle D : dupliquer. Suppr : supprimer.",
  desactive: (el) => el.hasAttribute("data-fixe"),
  surOrdre(de, vers) {
    const p = deplacerSection(doc.plan, de, vers);
    // L'en-tête reste en haut, le pied en bas.
    const types = p.sections.map((s) => (HAUT.has(s.type) ? 0 : BAS.has(s.type) ? 2 : 1));
    if (types.some((t, k) => k > 0 && t < types[k - 1]!)) {
      bulle("Une section de contenu reste entre l'en-tête et le pied de page.");
      return false;
    }
    appliquer(avecPlan(p), "plan");
  },
});

/* ═════════════════════════ Bibliothèque ═════════════════════════ */

const biblio = $<HTMLDialogElement>("#ve-bibliotheque");
const popBiblio = creerPopup(biblio, { modal: true, sansPosition: true, focusInitial: ["#ve-biblio-filtre"] });
function peindreBibliotheque(filtre = "") {
  const q = filtre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const familles = new Map<Famille, string[]>();
  for (const d of definitions()) {
    const texte = `${d.nom} ${d.description} ${d.variantes.map((v) => `${v.nom} ${v.description}`).join(" ")}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    if (q && !texte.includes(q)) continue;
    const deja = d.unique && doc.plan.sections.some((s) => s.type === d.type);
    const html = `<section class="ve-type" aria-labelledby="ve-b-${d.type}"><div class="ve-type-tete">${icone(d.icone, 20)}<div><h3 id="ve-b-${d.type}">${e(d.nom)}</h3><p>${e(d.description)}</p></div>${deja ? '<span class="ve-deja">Déjà sur la page</span>' : ""}</div><ul class="ve-variantes">${d.variantes.map((v) => `<li><button type="button" class="ve-variante" data-ajouter="${d.type}" data-variante="${v.id}"${deja ? " disabled" : ""} aria-describedby="ve-b-${d.type}-${v.id}">${croquisSvg(v.croquis)}<span class="ve-variante-nom">${e(v.nom)}</span><span class="ve-variante-desc" id="ve-b-${d.type}-${v.id}">${e(v.description)}</span></button></li>`).join("")}</ul></section>`;
    if (!familles.has(d.famille)) familles.set(d.famille, []);
    familles.get(d.famille)!.push(html);
  }
  $("#ve-biblio-liste").innerHTML = familles.size ? [...familles].map(([f, xs]) => `<h2 class="ve-famille">${e(NOMS_FAMILLES[f])}</h2>${xs.join("")}`).join("") : `<p class="ve-vide">Aucune section pour « ${e(filtre)} ».</p>`;
}
$("#ve-ajouter").addEventListener("click", (ev) => {
  peindreBibliotheque();
  $<HTMLInputElement>("#ve-biblio-filtre").value = "";
  popBiblio.ouvrir(ev.currentTarget as HTMLElement);
});
$("#ve-biblio-filtre").addEventListener("input", (ev) => peindreBibliotheque((ev.target as HTMLInputElement).value));
biblio.addEventListener("click", (ev) => {
  const t = ev.target as Element;
  if (t.closest("[data-fermer]")) return popBiblio.fermer("programme");
  const b = t.closest<HTMLElement>("[data-ajouter]");
  if (!b) return;
  const s = creerSection(b.dataset.ajouter!, doc.plan, b.dataset.variante);
  const p = ajouterSection(doc.plan, s, selection ?? undefined);
  selection = s.id;
  popBiblio.fermer("programme");
  appliquer(avecPlan(p), "plan");
  api?.selectionner(s.id, true);
  liste.querySelector<HTMLElement>(`[data-cle="${CSS.escape(s.id)}"]`)?.focus();
  bulle(`${resumeSection(s).nom} · ${resumeSection(s).variante} ajoutée.`);
});

/* ═════════════════════════ Inspecteur ═════════════════════════ */

const insp = $("#ve-inspecteur-corps");
const onglets = $("#ve-onglets");
onglets.addEventListener("click", (ev) => {
  const b = (ev.target as Element).closest<HTMLElement>("[data-onglet]");
  if (!b) return;
  onglet = b.dataset.onglet as typeof onglet;
  coque.choisirOnglet("inspecteur", onglet);
  peindreInspecteur();
});
creerFocusItinerant(onglets, { elements: "[role=tab]", orientation: "horizontal", activation: "auto" });

/** Redessine l'inspecteur ; si le champ ou le bouton qui avait le focus n'existe plus, l'onglet ouvert le prend. */
function peindreInspecteur() {
  const dedans = insp.contains(document.activeElement);
  dessinerInspecteur();
  insp.setAttribute("aria-labelledby", `ve-onglet-${onglet}`);
  if (dedans && !insp.contains(document.activeElement)) $(`#ve-onglet-${onglet}`).focus();
}
function dessinerInspecteur() {
  for (const b of onglets.querySelectorAll<HTMLElement>("[role=tab]")) {
    const sel = b.dataset.onglet === onglet;
    b.setAttribute("aria-selected", String(sel));
  }
  // Le champ qui a le focus le retrouve après le redessin (ids stables : préfixe + clé).
  const actif = document.activeElement;
  const focusId = actif instanceof HTMLElement && insp.contains(actif) && actif.id ? actif.id : "";
  if (onglet === "style") return peindreStyle(focusId);
  const s = sectionDe(selection);
  if (!s) {
    insp.innerHTML = `<p class="ve-vide">Choisissez une section à gauche, ou dans l'aperçu.</p>`;
    return;
  }
  const d = definition(s.type)!;
  const r = resumeSection(s);
  insp.innerHTML = `<div class="ve-insp-tete">${icone(d.icone, 22)}<div><h2>${e(d.nom)}</h2><p>${e(d.description)}</p></div></div>
<fieldset class="ve-variantes-choix"><legend>Variante</legend><div role="radiogroup" aria-label="Variante" id="ve-variante">${d.variantes.map((v) => `<button type="button" role="radio" aria-checked="${v.id === s.variante}" data-variante="${v.id}" title="${e(v.description)}">${croquisSvg(v.croquis)}<span>${e(v.nom)}</span></button>`).join("")}</div></fieldset>
<div id="ve-champs"></div>`;
  const rv = $("#ve-variante", insp);
  creerFocusItinerant(rv, { elements: "[role=radio]", orientation: "les-deux" });
  rv.addEventListener("click", (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>("[data-variante]");
    if (!b || b.dataset.variante === s.variante) return;
    appliquer(avecPlan(changerVariante(doc.plan, s.id, b.dataset.variante!)), { section: s.id });
    $(`#ve-variante [data-variante="${CSS.escape(b.dataset.variante!)}"]`, insp)?.focus();
    dire(`Variante : ${b.textContent?.trim()}.`);
  });
  rendreInspecteur($("#ve-champs", insp), {
    champs: d.champs,
    valeurs: s.reglages,
    variante: s.variante,
    prefixe: `vi-${s.id}`,
    surChange(cle, valeur, o) {
      appliquer(avecPlan(changerReglage(doc.plan, s.id, cle, valeur)), { section: s.id }, { fusion: o.fusion ? `${s.id}:${o.fusion}` : undefined, inspecteur: false });
    },
  });
  void r;
  if (focusId) document.getElementById(focusId)?.focus();
}

/** Le nom de la marque : un champ de texte du schéma, comme les autres. */
const CHAMP_MARQUE: Champ = { type: "texte", cle: "marque", libelle: "Nom de la marque", icone: "titre", defaut: "Boutique", max: 40, groupe: "Marque" };

let preparationCatalogue: AbortController | null = null;
async function chargerCatalogue(source: SourceCatalogue) {
  preparationCatalogue?.abort();
  const controleur = new AbortController();
  preparationCatalogue = controleur;
  const base = doc;
  try {
    const catalogue = await source.charger(controleur.signal);
    if (controleur.signal.aborted || base !== doc) return;
    appliquer({ ...doc, catalogue }, "tout");
    bulle(`${catalogue.length} produit${catalogue.length > 1 ? "s importés" : " importé"}.`);
  } catch (err) {
    if (!controleur.signal.aborted) bulle((err as Error).message);
  }
}

/** Un rapport de contraste, arrondi vers le bas : 4,46 ne s'affiche pas « 4,5 ». */
const enRapport = (r: number) => `${(Math.floor(r * 10) / 10).toFixed(1).replace(".", ",")}:1`;
/** Ce que l'éditeur a fait des couleurs choisies : rien, une retouche qui tient, ou un fond et une surface sans encre commune. */
function noteCouleurs() {
  const { retouches, ratio, surface } = lisibiliteJetons(doc.jetons);
  if (ratio >= 4.5) return retouches.length ? `<p class="ve-note">${icone("info", 16)} Contraste : ${e(retouches.join(", "))} ajusté${retouches.length > 1 ? "s" : ""} pour tenir 4,5:1.</p>` : "";
  const conseil = surface ? "" : " Prenez un fond plus clair ou plus foncé.";
  return `<div class="ve-note ve-note--alerte" id="ve-illisible">${icone("info", 16)}<p>${surface ? "Fond et surface trop différents" : "Fond ni clair ni foncé"} : un texte reste à ${enRapport(ratio)}. Il faut 4,5:1.${conseil}</p>${surface ? `<button type="button" class="ve-btn" id="ve-corriger-surface" data-surface="${surface}"><i style="background:${surface}" aria-hidden="true"></i>Corriger la surface</button>` : ""}</div>`;
}
let tNote = 0;
/** Pendant le choix d'une couleur, l'inspecteur n'est pas redessiné : la note seule suit, quand le geste marque une pause. */
function suivreCouleurs() {
  clearTimeout(tNote);
  tNote = window.setTimeout(() => {
    const zone = insp.querySelector("#ve-note-couleurs");
    if (zone) zone.innerHTML = noteCouleurs();
  }, 150);
}
/** À l'export : la même alerte, en une phrase. */
const alerteExport = () => (lisibiliteJetons(doc.jetons).ratio < 4.5 ? " Attention : un texte se lit mal, voir Style." : "");

function peindreStyle(focusId?: string) {
  const catalogueOuvert = insp.querySelector<HTMLDetailsElement>(".ve-catalogue")?.open;
  insp.innerHTML = `<div class="ve-insp-tete">${icone("pinceau", 22)}<div><h2>Style de la boutique</h2><p>Les jetons : couleurs, typographie, forme, mouvement. Branchés sur les systèmes de Variations.</p></div></div>
<div id="ve-marque-champ"></div>
<div class="ve-tirage"><button type="button" class="ve-btn" id="ve-tirer">${icone("de", 18)} Tirer une direction</button><span>couleurs et polices d'un système Variations au hasard ; densité, boutons et largeur gardés</span></div>
<div id="ve-note-couleurs" role="status">${noteCouleurs()}</div>
<div class="ve-tirage">
  <button type="button" class="ve-btn" id="ve-systeme-import" aria-label="Importer un système Variations" title="Importer un système Variations">${icone("importer", 18)}</button>
  <input type="file" id="ve-systeme-fichier" accept=".json,application/json" hidden>
  <a href="variations.html">Variations</a>
</div>
<details class="ve-catalogue"${catalogueOuvert ? " open" : ""}>
  <summary>Catalogue produits</summary>
  <p>${doc.catalogue ? `${doc.catalogue.length} produit${doc.catalogue.length > 1 ? "s importés" : " importé"}` : "Catalogue de démonstration"}</p>
  <div class="ve-tirage">
    <button type="button" class="ve-btn" id="ve-catalogue-import" aria-label="Importer un catalogue JSON ou CSV" title="Importer un catalogue JSON ou CSV">${icone("importer", 18)}</button>
    <input type="file" id="ve-catalogue-fichier" accept=".json,.csv,application/json,text/csv" hidden>
    <span>Importer ou déposer un fichier JSON ou CSV</span>
    <button type="button" class="ve-btn" id="ve-catalogue-extremes" aria-pressed="${extremes}" aria-label="Aperçu avec des données extrêmes" title="Aperçu avec des données extrêmes : noms très longs, prix à huit chiffres, cinquante variantes, collection vide (le document n'est pas modifié)">${icone("eclair", 18)}</button>
    ${doc.catalogue ? `<button type="button" class="ve-btn" id="ve-catalogue-reinit" aria-label="Rétablir le catalogue de démo" title="Rétablir le catalogue de démo">${icone("fermer", 16)}</button>` : ""}
  </div>
  <form id="ve-shopify">
    <label for="ve-boutique-shopify">Catalogue public Shopify</label>
    <input id="ve-boutique-shopify" name="domaine" placeholder="nom.myshopify.com" required>
    <button type="submit" class="ve-btn" id="ve-shopify-charger" aria-label="Charger le catalogue Shopify" title="Charger le catalogue Shopify">${icone("lien", 18)}</button>
  </form>
</details>
<div id="ve-jetons"></div>`;
  rendreInspecteur($("#ve-marque-champ", insp), {
    champs: [CHAMP_MARQUE],
    valeurs: { marque: doc.plan.marque },
    prefixe: "ve",
    surChange(_cle, valeur) {
      const v = String(valeur).trim() || "Boutique";
      appliquer(avecPlan({ ...doc.plan, marque: v }), "plan", { fusion: "marque", inspecteur: false });
    },
  });
  $("#ve-note-couleurs", insp).addEventListener("click", (ev) => {
    const surface = (ev.target as Element).closest<HTMLElement>("#ve-corriger-surface")?.dataset.surface;
    if (!surface) return;
    appliquer(avecJetons({ ...doc.jetons, surface }), "jetons");
    $("#ve-tirer", insp).focus({ preventScroll: true });
    bulle("Surface corrigée : tous les textes se lisent (Ctrl+Z pour revenir).");
  });
  $("#ve-tirer", insp).addEventListener("click", () => {
    appliquer(avecJetons(tirerJetons((Math.random() * 2 ** 32) >>> 0, doc.jetons)), "jetons");
    bulle("Nouvelle direction tirée (Ctrl+Z pour revenir).");
  });
  const fichierSysteme = $<HTMLInputElement>("#ve-systeme-fichier", insp);
  $("#ve-systeme-import", insp).addEventListener("click", () => fichierSysteme.click());
  fichierSysteme.addEventListener("change", async () => {
    const f = fichierSysteme.files?.[0];
    if (!f) return;
    try {
      if (f.size > 200_000) throw new Error("Fichier de système trop volumineux.");
      const systeme = lireSysteme(JSON.parse(await f.text()));
      appliquer(avecJetons(jetonsDepuisSysteme(systeme, doc.jetons)), "jetons");
      bulle("Direction artistique importée.");
    } catch (err) {
      bulle((err as Error).message);
    } finally { fichierSysteme.value = ""; }
  });
  const fichierCatalogue = $<HTMLInputElement>("#ve-catalogue-fichier", insp);
  $("#ve-catalogue-import", insp).addEventListener("click", () => fichierCatalogue.click());
  fichierCatalogue.addEventListener("change", () => {
    const f = fichierCatalogue.files?.[0];
    if (f) void chargerCatalogue(sourceFichier(f));
    fichierCatalogue.value = "";
  });
  const zone = $(".ve-catalogue", insp);
  zone.addEventListener("dragover", (ev) => {
    if (ev.dataTransfer?.types.includes("Files")) ev.preventDefault();
  });
  zone.addEventListener("drop", (ev) => {
    const f = ev.dataTransfer?.files[0];
    if (!f) return;
    ev.preventDefault();
    void chargerCatalogue(sourceFichier(f));
  });
  const shop = $<HTMLFormElement>("#ve-shopify", insp);
  shop.addEventListener("submit", (ev) => {
    ev.preventDefault();
    try {
      void chargerCatalogue(sourceShopify(String(new FormData(shop).get("domaine"))));
    } catch (err) {
      bulle((err as Error).message);
    }
  });
  const boutonExtremes = $<HTMLButtonElement>("#ve-catalogue-extremes", insp);
  boutonExtremes.addEventListener("click", () => {
    extremes = !extremes;
    boutonExtremes.setAttribute("aria-pressed", String(extremes));
    api?.charger(vu());
    if (selection) api?.selectionner(selection, false);
    bulle(extremes ? "Aperçu en données extrêmes : le document n'est pas modifié." : "Aperçu revenu au catalogue du document.");
  });
  insp.querySelector("#ve-catalogue-reinit")?.addEventListener("click", () => {
    preparationCatalogue?.abort();
    const { catalogue: _, ...defaut } = doc;
    appliquer(defaut, "tout");
    $("#ve-catalogue-import", insp).focus({ preventScroll: true });
    bulle("Catalogue de démonstration rétabli.");
  });
  rendreInspecteur($("#ve-jetons", insp), {
    champs: CHAMPS_JETONS,
    valeurs: doc.jetons as unknown as Record<string, Valeur>,
    prefixe: "vj",
    surChange(cle, valeur, o) {
      const j = lireJetons({ ...doc.jetons, [cle]: valeur }).jetons;
      appliquer(avecJetons(j), "jetons", { fusion: o.fusion ? `jetons:${o.fusion}` : undefined, inspecteur: false });
      if (CHAMPS_JETONS.find((c) => c.cle === cle)?.type === "couleur") suivreCouleurs();
    },
  });
  if (focusId) document.getElementById(focusId)?.focus();
}

/* ═════════════════════════ Départ ═════════════════════════ */

peindrePrereglages();
peindreListe();
peindreInspecteur();
peindreOutils();
cadrer();
if (reduit()) document.documentElement.dataset.reduit = "";
(window as unknown as { editeur: unknown }).editeur = { document: () => doc, historique: () => ({ rang, taille: pile.length }) };
