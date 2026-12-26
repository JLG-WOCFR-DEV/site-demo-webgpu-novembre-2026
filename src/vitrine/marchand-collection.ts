import { aDetoure, cheminPhoto, collection, empreinte, formaterMontant, prixCatalogue, sansAccents, type ProduitVitrine } from "./donnees.ts";
import { COTES_GABARIT, LIBELLES_COTES, pieceParId } from "../boutique/catalogue.ts";
import { collectionImportee, e, img, prix } from "./html.ts";
import { icone } from "./icones.ts";
import { carte, type OptionsCarte } from "./sections/produits.ts";
import { formulaireAchat } from "./sections/avant.ts";
import type { Contexte } from "./types.ts";

const optionsCarte: OptionsCarte = {
  ratio: "portrait", presentation: "photo", survol: "seconde", bord: "aucun", pastilles: true,
  badges: true, stock: false, favoris: true, achatRapide: "popover", alignement: "gauche", prixBarre: true,
  sizes: "(max-width: 700px) 48vw, 25vw",
};
const cartes = (ps: readonly ProduitVitrine[], ctx: Contexte, niveau = 3) =>
  ps.map(p => carte(p, ctx, { ...optionsCarte, niveau })).join("");

export function stockVariante(p: ProduitVitrine, taille: string, couleur: string): number {
  if (p.variantes) return p.variantes.find(v => v.taille === taille && v.couleur === couleur)?.stock ?? 0;
  const indice = p.tailles.indexOf(taille) * p.couleurs.length + p.couleurs.findIndex(c => c.nom === couleur);
  if (!p.tailles.includes(taille) || !p.couleurs.some(c => c.nom === couleur)) return 0;
  const nombre = p.tailles.length * p.couleurs.length;
  // Répartir exactement les pièces disponibles entre les références de la boutique fictive.
  const rang = (indice + empreinte(p.id) % nombre) % nombre;
  return Math.floor(p.stock / nombre) + Number(rang < p.stock % nombre);
}

export function correspondAuxVariantes(
  p: ProduitVitrine, tailles: readonly string[], couleurs: readonly string[], enStock: boolean,
): boolean {
  const correspond = (taille: string, couleur: string) =>
    (!tailles.length || tailles.includes(taille)) && (!couleurs.length || couleurs.includes(couleur));
  if (p.variantes) {
    return p.variantes.some(v => correspond(v.taille, v.couleur) && (!enStock || v.stock > 0));
  }
  return p.tailles.some(t => p.couleurs.some(c =>
    correspond(t, c.nom) && (!enStock || stockVariante(p, t, c.nom) > 0)));
}

export function selectionCollection(ps: readonly ProduitVitrine[], id: string): ProduitVitrine[] {
  if (id === "nouveautes") return [...ps].sort((a, b) => Number(b.badges.includes("nouveau")) - Number(a.badges.includes("nouveau")));
  if (id === "meilleures-ventes") return [...ps].sort((a, b) => b.avis - a.avis);
  return collectionImportee(id, ps);
}

export function rechercheCatalogue(ps: readonly ProduitVitrine[], requete: string, limite = Infinity) {
  const mots = sansAccents(requete.trim()).split(/\s+/).filter(Boolean);
  return ps.filter(p => {
    const texte = sansAccents([p.nom, p.nomCategorie, p.matiere, ...p.couleurs.map(c => c.nom)].join(" "));
    return mots.every(m => texte.includes(m));
  }).slice(0, limite);
}

function fil(ctx: Contexte, dernier: string, milieu?: string, idCollectionMilieu = "tout") {
  const accueil = ctx.lienAccueil?.() ?? "#haut";
  return `<nav class="vm-fil" aria-label="Fil d’Ariane"><a href="${e(accueil)}">${e(ctx.marque)}</a><span aria-hidden="true">/</span>${milieu ? `<a href="${e(ctx.lienCollection(idCollectionMilieu))}">${e(milieu)}</a><span aria-hidden="true">/</span>` : ""}<span aria-current="page">${e(dernier)}</span></nav>`;
}

function groupe(nom: string, cle: string, valeurs: string[], couleurs?: Map<string,string>) {
  return `<fieldset><legend>${e(nom)}</legend>${[...new Set(valeurs)].map(v => `<label><input type="checkbox" name="${cle}" value="${e(v)}">${couleurs ? `<i class="vm-puce" aria-hidden="true" style="--c:${e(couleurs.get(v))}"></i>` : ""} ${e(v)}</label>`).join("")}</fieldset>`;
}

export function htmlCollection(ctx: Contexte, ps: readonly ProduitVitrine[], id: string, requete?: string) {
  const titre = requete === undefined ? collection(id).nom : `Résultats pour « ${requete} »`;
  // Aucune pièce : ni filtres ni tri sur du vide, un état qui le dit et un chemin pour repartir.
  if (!ps.length) {
    const texte = requete === undefined ? "Cette collection n’a pas encore de pièce." : `Aucune pièce ne correspond à « ${requete} ».`;
    return `${fil(ctx, titre)}<h1 class="v-titre" tabindex="-1">${e(titre)}</h1>
  <div class="vm-vide"><p>${e(texte)}</p><a class="v-btn" href="${e(ctx.lienAccueil?.() ?? "#haut")}">Revenir à l’accueil</a></div>`;
  }
  const couleurs = new Map(ps.flatMap(p => p.couleurs.map(c => [c.nom,c.hex] as const)));
  const plafond = Math.max(1,...ps.map(p => Math.ceil(prixCatalogue(p))));
  return `${fil(ctx, titre)}<h1 class="v-titre" tabindex="-1">${e(titre)}</h1>
  <div class="vm-outils"><details class="vm-filtres"><summary>Filtrer ${icone("reglages", 16)}</summary>
  <form data-vm-facettes class="vm-facettes">${groupe("Taille", "taille", ps.flatMap(p => [...p.tailles]))}
  ${groupe("Couleur", "couleur", [...couleurs.keys()],couleurs)}
  ${groupe("Matière", "matiere", ps.map(p => p.idMatiere))}
  <fieldset><legend>Prix en euros</legend>
  <div class="vm-fourchette"><input type="range" min="0" max="${plafond}" value="0" data-vm-borne="minimum" aria-label="Curseur du prix minimum"><input type="range" min="0" max="${plafond}" value="${plafond}" data-vm-borne="maximum" aria-label="Curseur du prix maximum"></div><label>Minimum <input name="minimum" type="number" step="any" min="0"></label>
  <label>Maximum <input name="maximum" type="number" step="any" min="0"></label></fieldset>
  <fieldset><legend>Disponibilité</legend><label><input name="stock" type="checkbox" value="disponible"> En stock</label></fieldset></form></details>
  <label>Trier <select data-vm-tri><option value="collection">Ordre de la collection</option><option value="croissant">Prix croissant</option>
  <option value="decroissant">Prix décroissant</option><option value="nom">Nom de A à Z</option><option value="avis">Les mieux notés</option></select></label>
  <div role="group" aria-label="Densité de la grille">${["Aérée", "Standard", "Dense"].map((s, i) => `<button type="button" class="vm-densite" data-vm-densite="${i}" aria-label="Grille ${s.toLowerCase()}" title="${s}" aria-pressed="${i === 1}">${icone(["ratio-portrait","colonnes","densite-compacte"][i]!,18)}</button>`).join("")}</div></div>
  <div class="vm-actifs" aria-label="Filtres actifs"></div><p class="vm-compte" role="status"></p><ul class="v-grille vm-grille" aria-label="${e(titre)}">${cartes(ps, ctx, 2)}</ul>`;
}

export interface EtatCollection {
  filtres?: [string,string][];
  tri?: string;
  densite?: string;
}

export function armerCollection(el: HTMLElement, ps: readonly ProduitVitrine[], memoire: EtatCollection) {
  const facettes = el.querySelector<HTMLFormElement>("[data-vm-facettes]");
  if (!facettes) return; // collection vide : rien à filtrer
  const form = facettes;
  const liste = el.querySelector<HTMLElement>(".vm-grille")!;
  const noeuds = new Map([...liste.children].map(c => [(c as HTMLElement).dataset.vProduit!, c as HTMLElement]));
  const tri = el.querySelector<HTMLSelectElement>("[data-vm-tri]")!;
  const actifs = el.querySelector<HTMLElement>(".vm-actifs")!;
  const densites = [...el.querySelectorAll<HTMLButtonElement>("[data-vm-densite]")];
  const controles = [...form.querySelectorAll<HTMLInputElement>("input[name]")];
  for (const [cle,valeur] of memoire.filtres ?? []) {
    const c = controles.find(i => i.name === cle && (i.type !== "checkbox" || i.value === valeur));
    if (c) { if (c.type === "checkbox") c.checked = true; else c.value = valeur; }
  }
  tri.value = memoire.tri ?? "collection";
  const choisirDensite = (valeur: string) => {
    liste.dataset.densite = valeur;
    memoire.densite = valeur;
    for (const b of densites) b.setAttribute("aria-pressed", String(b.dataset.vmDensite === valeur));
  };
  choisirDensite(memoire.densite ?? "1");
  let pointeur = false;
  el.addEventListener("pointerdown", () => { pointeur = true; }, true);
  el.addEventListener("keydown", () => { pointeur = false; }, true);
  const positions = () => new Map([...liste.children].map(c => [c,c.getBoundingClientRect()]));
  const animer = (avant: Map<Element,DOMRect>) => {
    if (!avant.size) return;
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const c of liste.children) {
      const a = avant.get(c), z = c.getBoundingClientRect();
      if (!a || !z.width || (a.x === z.x && a.y === z.y && a.width === z.width)) continue;
      const etapes = reduit ? [{opacity:.92},{opacity:1}] : [
        { transform: `translate(${a.x-z.x}px,${a.y-z.y}px) scale(${a.width/z.width},${a.height/z.height})`, transformOrigin: "top left" },
        { transform: "none", transformOrigin:"top left" },
      ];
      c.animate(etapes, { duration: reduit ? 100 : 220, easing: "cubic-bezier(.23,1,.32,1)" });
    }
  };
  const bornes = [...form.querySelectorAll<HTMLInputElement>("[data-vm-borne]")];
  const prix = (nom: string) => form.elements.namedItem(nom) as HTMLInputElement;
  function actualiser(transition = false) {
    const avant = transition && pointeur ? positions() : new Map<Element,DOMRect>();
    for (const b of bornes) b.value = prix(b.dataset.vmBorne!).value || (b.dataset.vmBorne === "minimum" ? b.min : b.max);
    const d = new FormData(form);
    memoire.filtres = [...d.entries()].filter(([,v]) => v !== "").map(([k,v]) => [k,String(v)]);
    memoire.tri = tri.value;
    const choix = (cle: string) => d.getAll(cle).map(String);
    const tailles = choix("taille"), couleurs = choix("couleur"), matieres = choix("matiere");
    const visibles = ps.filter(p => {
      if (matieres.length && !matieres.includes(p.idMatiere)) return false;
      const tarif = prixCatalogue(p);
      if (d.get("minimum") && tarif < Number(d.get("minimum"))) return false;
      if (d.get("maximum") && tarif > Number(d.get("maximum"))) return false;
      return correspondAuxVariantes(p, tailles, couleurs, d.has("stock"));
    });
    if (tri.value === "croissant") visibles.sort((a,b) => prixCatalogue(a)-prixCatalogue(b));
    if (tri.value === "decroissant") visibles.sort((a,b) => prixCatalogue(b)-prixCatalogue(a));
    if (tri.value === "nom") visibles.sort((a,b) => a.nom.localeCompare(b.nom,"fr"));
    if (tri.value === "avis") visibles.sort((a,b) => b.note-a.note);
    liste.replaceChildren(...visibles.map(p => noeuds.get(p.id)!));
    el.querySelector(".vm-compte")!.textContent = visibles.length ? `${visibles.length} pièce${visibles.length > 1 ? "s" : ""}` : "Aucune pièce ne correspond à ces critères.";
    animer(avant);
    actifs.replaceChildren();
    controles.forEach(c => {
      if (c.type === "checkbox" ? !c.checked : !c.value) return;
      const b = document.createElement("button");
      b.type = "button";
      const libelle = c.name === "minimum" ? `Dès ${c.value} €` : c.name === "maximum" ? `Jusqu’à ${c.value} €` : c.name === "stock" ? "En stock" : c.value;
      b.textContent = `${libelle} ×`;
      b.setAttribute("aria-label", `Retirer le filtre ${libelle}`);
      b.onclick = () => { if (c.type === "checkbox") c.checked = false; else c.value = ""; actualiser(true); (actifs.querySelector("button") ?? el.querySelector("summary"))?.focus(); };
      actifs.append(b);
    });
  }
  form.addEventListener("input", ev => {
    const c = ev.target as HTMLInputElement;
    if (c.dataset.vmBorne) {
      const mini = c.dataset.vmBorne === "minimum";
      const autre = bornes[mini ? 1 : 0]!;
      const montant = mini ? Math.min(+c.value,+autre.value) : Math.max(+c.value,+autre.value);
      prix(c.dataset.vmBorne).value = montant === Number(mini ? c.min : c.max) ? "" : String(montant);
    }
    actualiser(c.type === "checkbox");
  });
  form.onsubmit = ev => ev.preventDefault();
  tri.addEventListener("change", () => actualiser(true));
  for (const b of densites) b.onclick = ev => {
    const avant = ev.detail ? positions() : new Map<Element,DOMRect>();
    choisirDensite(b.dataset.vmDensite!);
    animer(avant);
  };
  actualiser();
}

function guide(p: ProduitVitrine, importe: boolean) {
  const coupe = importe ? undefined : pieceParId(p.id)?.coupe;
  if (!coupe) return `<p>Tailles proposées : ${p.tailles.map(e).join(", ")}.</p>`;
  const cotes = COTES_GABARIT[coupe.gabarit];
  return `<table><caption>Dimensions de la pièce à plat, en centimètres</caption><thead><tr><th scope="col">Taille</th>${cotes.map(c => `<th scope="col">${LIBELLES_COTES[c]}</th>`).join("")}</tr></thead><tbody>${p.tailles.map(t => `<tr><th scope="row">${e(t)}</th>${cotes.map(c => `<td>${e(coupe.mesures[t]?.[c]?.toLocaleString("fr-FR") ?? "—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export function htmlFiche(ctx: Contexte, p: ProduitVitrine, catalogue: readonly ProduitVitrine[]) {
  const associes = catalogue.filter(q => q.id !== p.id).sort((a,b) => {
    const score = (q: ProduitVitrine) => Number(q.categorie === p.categorie) * 2 + Number(q.idMatiere === p.idMatiere);
    return score(b) - score(a);
  }).slice(0,4);
  const vues: { nom: string; url?: string; detouree?: boolean }[] = [{ nom: ctx.catalogue ? "Vue principale" : "Vue portée", url: p.photoUrl }];
  if (!p.photoUrl && aDetoure(p.photo)) vues.push({ nom: "Silhouette détourée", detouree: true });
  for (const v of p.variantes ?? []) {
    if (v.photoUrl && !vues.some(x => x.url === v.photoUrl)) vues.push({ nom: v.couleur, url: v.photoUrl });
  }
  const images = vues.map((vue,i) => img(p.photo, ctx, { alt: `${p.nom} · ${vue.nom}`, url: vue.url, sizes:"(max-width: 700px) 100vw, 56vw", chargement: i ? "lazy" : "eager", detouree: vue.detouree, cadrage:p.cadrage }));
  // Sur une vraie page, la photo est un lien vers le fichier en grand : sans script, elle s'agrandit quand même.
  const attributsPhoto = 'class="vm-photo" aria-label="Agrandir la photographie" data-vm-zoom';
  const ouvrirPhoto = ctx.lienAccueil ? `<a ${attributsPhoto} href="${e(p.photoUrl ?? ctx.base + cheminPhoto(p.photo, p.photo.grand))}">` : `<button type="button" ${attributsPhoto}>`;
  const fermerPhoto = ctx.lienAccueil ? "</a>" : "</button>";
  return `${fil(ctx, p.nom, "Collection", `categorie:${p.categorie}`)}<div class="vm-fiche-grille">
  <div class="vm-galerie">${ouvrirPhoto}${images.map((x,i) => `<span ${i ? "hidden" : ""}>${x}</span>`).join("")}<i aria-hidden="true">${icone("loupe",20)}</i>${fermerPhoto}
  <div class="vm-vues" role="group" aria-label="Photographies">${vues.map((v,i) => `<button type="button" data-vm-vue="${i}" aria-pressed="${i===0}">${e(v.nom)}</button>`).join("")}</div>
  <dialog class="vm-zoom" aria-label="Photographie agrandie"><button type="button" class="v-btn" data-vm-fermer-zoom>Fermer</button><div></div></dialog></div>
  <div class="vm-fiche-texte"><p class="v-surtitre">${e(p.nomCategorie)}</p><h1 class="v-titre" tabindex="-1">${e(p.nom)}</h1><p class="v-phare-prix" data-v-prix-choix>${prix(p,ctx)}</p><p>${e(p.description)}</p><p class="v-phare-matiere">${e(p.matiere)}</p>
  ${formulaireAchat(p,"vm-fiche",ctx)}${ctx.lienAccueil ? '<p class="v-sans-script">L’achat simulé a besoin de JavaScript.</p>' : ""}<p data-vm-stock role="status"></p><details class="vm-guide"><summary>Guide des tailles</summary>${guide(p,!!ctx.catalogue)}</details></div></div>
  ${associes.length ? `<section class="vm-associes"><h2 class="v-titre">Porter avec</h2><ul class="v-grille vm-grille">${cartes(associes,ctx)}</ul></section>` : ""}
  <aside class="v-achat-collant vm-achat-collant" aria-label="Achat de la pièce"><div><strong>${e(p.nom)}</strong><span data-vm-prix-collant data-v-prix="${prixCatalogue(p)}">${e(formaterMontant(prixCatalogue(p),ctx.devise))}</span></div><button type="button" class="v-btn" data-vm-acheter>Choisir ma taille</button></aside>`;
}

export function armerFiche(el: HTMLElement, p: ProduitVitrine) {
  const photo = el.querySelector<HTMLElement>("[data-vm-zoom]")!;
  const dlg = el.querySelector<HTMLDialogElement>(".vm-zoom")!;
  let vue = 0;
  const boutons = [...el.querySelectorAll<HTMLButtonElement>("[data-vm-vue]")];
  function montrer(i: number) {
    vue = i;
    boutons.forEach((b,j) => b.setAttribute("aria-pressed",String(i === j)));
    photo.querySelectorAll("span").forEach((s,j) => s.hidden = i !== j);
  }
  boutons.forEach((b,i) => { b.onclick = () => montrer(i); });
  let loupe: AbortController | undefined;
  dlg.addEventListener("close", () => loupe?.abort());
  photo.onclick = ev => {
    // Un lien garde ses gestes : nouvel onglet, nouvelle fenêtre, téléchargement.
    if (photo.matches("a") && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey)) return;
    ev.preventDefault();
    // Le second temps d'un double clic sur la carte qui a ouvert cette fiche.
    if (ev.detail > 1) return;
    const imgSource = photo.querySelectorAll("img")[vue]!;
    const cadre = imgSource.parentElement?.tagName === "PICTURE"
      ? (imgSource.parentElement.cloneNode(true) as HTMLElement)
      : (imgSource.cloneNode() as HTMLElement);
    const originale = (cadre.tagName === "IMG" ? cadre : cadre.querySelector("img")!) as HTMLImageElement;
    originale.sizes = "100vw";
    for (const s of cadre.querySelectorAll?.("source[sizes]") ?? []) (s as HTMLSourceElement).sizes = "100vw";
    // Cliquée pendant son vol, la photo est cachée : sa copie ne doit pas l'être.
    originale.removeAttribute("style");
    dlg.querySelector("div")!.replaceChildren(cadre);
    dlg.showModal();
    loupe?.abort();
    loupe = new AbortController();
    const signal = loupe.signal;
    if (navigator.gpu) void import("./marchand-loupe.ts").then(m => m.monterLoupe(dlg.querySelector("div")!,originale,signal)).catch(() => {});

  };
  dlg.querySelector("button")!.onclick = () => dlg.close();
  const achat = el.querySelector<HTMLFormElement>("form[data-v-achat]")!;
  const b = el.querySelector<HTMLButtonElement>("[data-vm-acheter]")!;
  const actualiser = () => { b.textContent = new FormData(achat).get("taille") ? "Ajouter au panier" : "Choisir ma taille"; b.disabled = achat.querySelector<HTMLButtonElement>("[type=submit]")!.disabled; };
  achat.addEventListener("change", () => {
    actualiser();
    const d = new FormData(achat);
    const v = p.variantes?.find(v => v.couleur === d.get("couleur") && (!d.get("taille") || v.taille === d.get("taille")));
    if (v?.photoUrl) {
      const i = [...photo.querySelectorAll("img")].findIndex(x => x.src === v.photoUrl);
      if (i !== -1) montrer(i);
    }
  });
  const barreCollante = el.querySelector<HTMLElement>(".vm-achat-collant");
  const boutonPrincipal = achat.querySelector<HTMLButtonElement>("[type=submit]");
  let obsCollant: IntersectionObserver | undefined;
  if (barreCollante && boutonPrincipal && typeof IntersectionObserver === "function") {
    const reglerVisibilite = (principalVisible: boolean) => {
      barreCollante.toggleAttribute("data-vm-masquee", principalVisible);
      if (principalVisible) barreCollante.setAttribute("aria-hidden", "true");
      else barreCollante.removeAttribute("aria-hidden");
      barreCollante.inert = principalVisible;
    };
    obsCollant = new IntersectionObserver(
      (entries) => {
        const derniere = entries[entries.length - 1];
        if (derniere) reglerVisibilite(derniere.isIntersecting);
      },
      { threshold: 0.1 },
    );
    obsCollant.observe(boutonPrincipal);
  }
  b.onclick = () => {
    if (new FormData(achat).get("taille")) achat.requestSubmit();
    else achat.querySelector<HTMLInputElement>('input[name="taille"]:not(:disabled)')?.focus();
  };
  actualiser();
  return () => {
    obsCollant?.disconnect();
    loupe?.abort();
  };
}
