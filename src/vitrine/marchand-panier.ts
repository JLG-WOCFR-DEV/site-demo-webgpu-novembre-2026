import { cleLigne, QTE_MAX, totalCentimes, type EtatPanier, type Ligne, type Magasin } from "../presse/panier.ts";
import { prixCatalogue, prixVariante, TAUX, type Devise, type ProduitVitrine } from "./donnees.ts";
import { e, img } from "./html.ts";
import { icone } from "./icones.ts";
import { stockVariante } from "./marchand-collection.ts";
import type { Contexte } from "./types.ts";

export const SEUIL_LIVRAISON = 120;
const MODES = { standard: "Standard", relais: "Point relais", express: "Express" };
type Mode = keyof typeof MODES;
type Options = { livraison: Mode; cadeau: boolean; remise: boolean };
const optionsInitiales = (): Options => ({ livraison: "standard", cadeau: false, remise: false });

export function calculCommande(sousTotal: number, options: Options) {
  const remise = options.remise ? Math.round(sousTotal / 10) : 0;
  const articles = sousTotal - remise;
  const livraison = !articles ? 0 : options.livraison === "express" ? 1200 : articles >= SEUIL_LIVRAISON * 100 ? 0 : options.livraison === "relais" ? 300 : 600;
  const cadeau = options.cadeau && articles ? 400 : 0;
  return { articles, remise, livraison, cadeau, total: articles + livraison + cadeau };
}

export function margeVariante(etat: EtatPanier, p: ProduitVitrine, taille: string, couleur: string) {
  const qte = etat.lignes.find(l => l.id === p.id && l.taille === taille && l.couleur === couleur)?.qte ?? 0;
  return Math.max(0, Math.min(QTE_MAX, stockVariante(p, taille, couleur)) - qte);
}

export function parcoursPanier(
  ctx: Contexte, magasin: Magasin, ps: readonly ProduitVitrine[], rafraichir: () => void,
) {
  const produits = new Map(ps.map(p => [p.id, p]));
  const prixDe = (id: string, ligne: Ligne) => {
    const p = produits.get(id);
    return p && prixVariante(p, ligne.taille, ligne.couleur);
  };
  let options = optionsInitiales();
  let etape: "panier" | "livraison" | "verification" | "confirmee" = "panier";
  let confirmation = "";
  let messageRemise = "";
  let noteCadeau = "";
  const montant = (centimes: number, devise: Devise = ctx.devise) => new Intl.NumberFormat("fr-FR", {
    style: "currency", currency: devise, minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Math.round(centimes * TAUX[devise]) / 100);
  const ligneMontant = (nom: string, c: number) => `<div><dt>${nom}</dt><dd>${e(montant(c))}</dd></div>`;
  function html(pleinePage: boolean) {
    const etat = magasin.etat();
    if (etape === "confirmee") return `<section class="vm-commande"><h2 tabindex="-1" data-vm-etape>Commande simulée confirmée</h2><p>${e(confirmation)}</p><p>Aucun paiement ni envoi ne sera effectué.</p><a class="v-btn" href="${e(ctx.lienCollection("tout"))}">Revenir à la collection</a></section>`;
    if (!etat.lignes.length) { etape = "panier"; return `<p class="v-panier-vide">Votre panier est vide.</p><a class="v-btn" href="${e(ctx.lienCollection("tout"))}">Découvrir la collection</a>`; }
    const depassement = etat.lignes.some(l => {
      const p = produits.get(l.id);
      return !p || l.qte > stockVariante(p,l.taille,l.couleur);
    });
    if (depassement) etape = "panier";
    const sousTotal = totalCentimes(etat, prixDe);
    const calcul = calculCommande(sousTotal,options);
    const reste = Math.max(0, SEUIL_LIVRAISON * 100 - calcul.articles);
    const recap = `<dl class="vm-recap">${ligneMontant("Articles",sousTotal)}${options.remise ? ligneMontant("Remise BIENVENUE10 (10 %)",-calcul.remise) : ""}${ligneMontant("Livraison · "+MODES[options.livraison],calcul.livraison)}${options.cadeau ? ligneMontant("Emballage cadeau",calcul.cadeau) : ""}${ligneMontant("Total",calcul.total)}</dl>`;
    const choisirLivraison = `<label class="vm-mode">Mode de livraison <select data-vm-livraison>${Object.keys(MODES).map(c => {
      const mode = c as Mode;
      return `<option value="${mode}"${mode === options.livraison ? " selected" : ""}>${MODES[mode]} · ${e(montant(calculCommande(sousTotal,{...options,livraison:mode}).livraison))}</option>`;
    }).join("")}</select></label>`;
    if (etape !== "panier") {
      const livraison = etape === "livraison";
      return `<section class="vm-commande"><p class="v-surtitre">Paiement simulé · ${livraison ? "1" : "2"} sur 2</p><h2 tabindex="-1" data-vm-etape>${livraison ? "Livraison" : "Vérifier la commande"}</h2>
      ${livraison ? choisirLivraison : `<p>${etat.lignes.map(l => `${l.qte} × ${e(produits.get(l.id)?.nom)}, ${e(l.taille)} · ${e(l.couleur)}`).join("<br>")}</p>`}${recap}
      ${!livraison && options.cadeau && noteCadeau.trim() ? `<div><h3>Message cadeau</h3><p class="vm-message-cadeau">${e(noteCadeau.trim())}</p></div>` : ""}
      <p>Cette simulation ne demande aucune coordonnée bancaire.</p><button class="v-btn" type="button" data-vm-etape-suivante>${livraison ? "Continuer" : "Confirmer le paiement simulé"}</button><button type="button" class="v-lien-discret" data-vm-etape-precedente>Retour</button></section>`;
    }
    const lignes = etat.lignes.map(l => {
      const p = produits.get(l.id);
      if (!p) return "";
      const cle = cleLigne(l);
      return `<li class="v-panier-ligne" data-cle="${e(cle)}">${img(p.photo,ctx,{ alt:"", sizes:"64px",cadrage:p.cadrage,url:p.variantes?.find(v=>v.taille===l.taille && v.couleur===l.couleur)?.photoUrl ?? p.photoUrl })}
      <div><p><strong>${e(p.nom)}</strong></p><p class="v-carte-variante">${e(l.couleur)} · ${e(l.taille)}</p><div class="v-panier-qte" role="group" aria-label="Quantité de ${e(p.nom)}">
      <button type="button" data-action="moins" aria-label="Retirer un">${icone("moins",16)}</button><output>${l.qte}</output><button type="button" data-action="plus" aria-label="Ajouter un"${margeVariante(etat,p,l.taille,l.couleur) ? "" : " disabled"}>${icone("plus",16)}</button></div></div>
      <div><p>${e(montant(Math.round(prixVariante(p,l.taille,l.couleur)*100)*l.qte))}</p><button type="button" class="v-lien-discret" data-action="retirer" aria-label="Retirer ${e(p.nom)} du panier">Retirer</button></div></li>`;
    }).join("");
    const accessoire = ps.find(p => ["echarpes","bijoux"].includes(p.categorie) && p.stock && !etat.lignes.some(l => l.id === p.id));
    return `<div class="v-panier-livraison"><p>${reste ? `Plus que <strong>${e(montant(reste))}</strong> pour la livraison standard offerte.` : "La livraison standard est offerte."}</p><progress max="${SEUIL_LIVRAISON*100}" value="${Math.min(calcul.articles,SEUIL_LIVRAISON*100)}" aria-label="Livraison standard offerte"></progress></div>
    <ul class="v-panier-lignes">${lignes}</ul>
    <div class="vm-conditions">${choisirLivraison}<label><input type="checkbox" data-vm-cadeau ${options.cadeau ? "checked" : ""}> Emballage cadeau · ${e(montant(400))}</label>
    ${options.cadeau ? `<label class="vm-note-cadeau">Message cadeau (facultatif)<textarea data-vm-note-cadeau maxlength="240" rows="3">${e(noteCadeau)}</textarea></label>` : ""}
    <form data-vm-remise><label>Code de remise <input name="remise" value="${options.remise ? "BIENVENUE10" : ""}" placeholder="BIENVENUE10"></label><button type="submit">${options.remise ? "Retirer" : "Appliquer"}</button></form>
    <p role="status">${e(messageRemise)}</p></div>${recap}
    ${depassement ? '<p role="status">Une quantité dépasse le stock actuel. Réduisez-la ou retirez la pièce avant de commander.</p>' : ''}
    <button class="v-btn v-btn--large" type="button" data-v-commander data-v-focus${depassement ? " disabled" : ""}>Commander</button>
    ${pleinePage ? "" : '<a href="#panier" class="v-lien-tout">Voir la page panier</a>'}
    ${accessoire ? `<aside class="vm-accessoire"><span>À associer</span><a href="${e(ctx.lienProduit(accessoire))}">${e(accessoire.nom)} · ${e(montant(Math.round(prixCatalogue(accessoire)*100)))}</a></aside>` : ""}`;
  }
  function armer(portee: HTMLElement) {
    const apres = (selecteur: string) => { rafraichir(); portee.querySelector<HTMLElement>(selecteur)?.focus({preventScroll:true}); };
    const mode = portee.querySelector<HTMLSelectElement>("[data-vm-livraison]");
    if (mode) mode.onchange = () => { options.livraison = mode.value as Mode; apres("[data-vm-livraison]"); };
    const cadeau = portee.querySelector<HTMLInputElement>("[data-vm-cadeau]");
    if (cadeau) cadeau.onchange = () => { options.cadeau = cadeau.checked; apres("[data-vm-cadeau]"); };
    const note = portee.querySelector<HTMLTextAreaElement>("[data-vm-note-cadeau]");
    if (note) note.oninput = () => { noteCadeau = note.value; };
    const remise = portee.querySelector<HTMLFormElement>("form[data-vm-remise]");
    if (remise) remise.onsubmit = ev => {
      ev.preventDefault();
      if (options.remise) { options.remise = false; messageRemise = "Remise retirée."; }
      else { options.remise = String(new FormData(remise).get("remise")).trim().toUpperCase() === "BIENVENUE10"; messageRemise = options.remise ? "Remise de 10 % appliquée." : "Code inconnu. Essayez BIENVENUE10."; }
      apres("form[data-vm-remise] input");
    };
    for (const b of portee.querySelectorAll<HTMLButtonElement>("[data-action]")) b.onclick = () => {
      const ligne = b.closest<HTMLElement>("[data-cle]")!;
      const cle = ligne.dataset.cle!;
      const action = b.dataset.action;
      const voisine = (ligne.nextElementSibling ?? ligne.previousElementSibling) as HTMLElement | null;
      const l = magasin.etat().lignes.find(x => cleLigne(x) === cle);
      if (!l) return;
      if (action === "retirer") magasin.retirer(cle);
      else if (action === "moins" || margeVariante(magasin.etat(),produits.get(l.id)!,l.taille,l.couleur)) magasin.changerQuantite(cle,l.qte + (action === "plus" ? 1 : -1));
      const retrouver = (id: string) => portee.querySelector<HTMLElement>(`[data-cle="${CSS.escape(id)}"]`);
      const cible = retrouver(cle) ?? (voisine ? retrouver(voisine.dataset.cle!) : null);
      (cible?.querySelector<HTMLElement>(`[data-action="${action}"]:not(:disabled)`)
        ?? cible?.querySelector<HTMLElement>("[data-action]:not(:disabled)")
        ?? portee.querySelector<HTMLElement>("button:not(:disabled),a[href]"))?.focus();
    };
    const bouton = (s: string, agir: () => void) => { const b = portee.querySelector<HTMLButtonElement>(s); if (b) b.onclick = () => { agir(); apres("[data-vm-etape], [data-v-commander]"); }; };
    bouton("[data-v-commander]", () => { etape = "livraison"; });
    bouton("[data-vm-etape-precedente]", () => { etape = etape === "verification" ? "livraison" : "panier"; });
    bouton("[data-vm-etape-suivante]", () => {
      if (etape === "livraison") { etape = "verification"; return; }
      if (etape !== "verification" || !magasin.etat().lignes.length) return;
      confirmation = `Montant simulé : ${montant(calculCommande(totalCentimes(magasin.etat(),prixDe),options).total)}.`;
      etape = "confirmee";
      magasin.vider();
      options = optionsInitiales(); messageRemise = ""; noteCadeau = "";
    });
  }
  return { html, armer, recommencer: () => { etape = "panier"; } };
}
