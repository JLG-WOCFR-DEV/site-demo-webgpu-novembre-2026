/**
 * Studio — le gabarit de page d'effet : `monterPageEffet(hote, id)` fait, depuis le seul registre, une page de
 * réglage « logiciel » pour l'effet `id` (studio-effet.html?effet=<id>) :
 *
 *   barre       menu Pages, retour au Sampler Presse, choix de l'effet, catégorie, rendu (« WebGPU requis » / « DOM ») ;
 *               appareil (bureau, tablette, téléphone), rejouer, comparer avant / après ; copier les attributs, le
 *               HTML, le JSON de réglages, le lien de partage ; réinitialiser ; aide (raccourcis) ;
 *   centre      l'aperçu : la démo de la fiche dans un cadre (studio-apercu.html, document à part), et en mode
 *               comparaison un second cadre aux réglages par défaut ; dessous, le code (HTML, JSON) ;
 *   droite      l'inspecteur GÉNÉRÉ depuis le schéma de la fiche (src/studio/inspecteur.ts), puis la liste des
 *               attributs `data-*` écrits, en direct ; sa largeur se règle à la poignée (coque commune,
 *               src/studio/coque.ts : largeur, repli, onglet du code gardés en JSON versionné).
 *
 * L'état vit dans le fragment de l'adresse (format v1, src/studio/etat.ts) : un lien copié rouvre la même page, et le
 * cadre d'aperçu lit le même fragment. Raccourcis : src/studio/raccourcis.ts (liste dans la fenêtre d'aide, « ? »).
 * Un effet sans fiche (`parametres`) ou inconnu : la page le dit et propose les effets réglables.
 */
import "./jetons.css";
import "./page-effet.css";
import { EFFETS, type Manifeste } from "../registre/effets.ts";
import type { FicheParametres } from "../registre/parametres/types.ts";
import { attributsDe, depuisHash, estRegle, etatInitial, texteAttributs, versHash, versJson, type Etat } from "./etat.ts";
import { monterDemo, ligneAttributs } from "./demo.ts";
import { monterInspecteur, type Inspecteur } from "./inspecteur.ts";
import { creerRaccourcis, type Registre } from "./raccourcis.ts";
import { ic } from "./icones.ts";
import { majPucesRendu, puceCout, puceRendu } from "./rendu.ts";
import { detecter, libelleEtat } from "../html-in-canvas.ts";
import { monterCoque } from "./coque.ts";
import { monterHubStudio } from "./hub.ts";
import { SCHEMA_STUDIO_EFFET } from "./coque-plan.ts";
import { CLES } from "../registre/stockage.ts";
import { douceurChoisie, LIBELLES_DOUCEUR } from "../nav/commandes.ts";
import {
  diagnostiquerComposition,
  evaluerExemple16_19,
  EXEMPLES_COMPOSITION_16_19,
  lireComposition,
  modifierParametreComposition,
  reinitialiserExemple16_19,
  reinitialiserGroupeComposition,
  serialiserComposition,
  type CauseRepliComposition,
  type IdExemple16_19,
  type ModeVueComposition,
} from "./composition.ts";
import {
  ajusterPiste,
  bilanVerificationEffet,
  comparerContextesSequence,
  CONTEXTES_SEQUENCE,
  creerSequenceTroisPistes,
  dureeTotaleSequenceMs,
  jugerSequence,
  lireSequence,
  resoudreLectureSequence,
  serialiserSequence,
  type ContexteSequence,
  type IdPiste,
  type NomCourbeSimple,
} from "./intentions.ts";
import { encoderEtat } from "../bac-a-sable/recettes.ts";

/** La puce « Douceur » : le choix du visiteur (palette), pour un effet que ce choix règle (data-douceur). */
function puceDouceur(): { texte: string; titre: string } {
  const c = douceurChoisie();
  return {
    texte: c ? `Douceur : ${LIBELLES_DOUCEUR[c]}` : "Douceur : comme les pages",
    titre: `${c ? `Choix du visiteur : ${LIBELLES_DOUCEUR[c]}` : "Aucun choix du visiteur"} (palette Ctrl+K, « Douceur »). Il passe devant le niveau des pages qui arment la douceur ; l'aperçu montre la fiche, sans lui.`,
  };
}

const NOMS_CATEGORIES: Record<string, string> = { texte: "Texte", image: "Image", matiere: "Matière", interface: "Interface", transition: "Transition", forme: "Forme", dessin: "Dessin", page: "Page" };
const APPAREILS = [
  { id: "bureau", libelle: "Bureau", largeur: 0 },
  { id: "tablette", libelle: "Tablette (834 px)", largeur: 834 },
  { id: "mobile", libelle: "Téléphone (390 px)", largeur: 390 },
] as const;
type Appareil = (typeof APPAREILS)[number]["id"];

const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function copier(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    // Repli : une zone de texte hors écran (presse-papiers refusé, page non sécurisée).
    const t = document.createElement("textarea");
    t.value = texte;
    t.setAttribute("readonly", "");
    t.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    t.remove();
    return ok;
  }
}

function pageIntrouvable(hote: HTMLElement, id: string) {
  const reglables = EFFETS.filter((x) => x.accesStudio === "réglages");
  document.title = "Effet introuvable · Studio · Presse";
  hote.innerHTML = `<main class="st-vide" id="contenu" tabindex="-1">
  <h1>${id ? `Pas de page de réglage pour « ${e(id)} »` : "Choisir un effet"}</h1>
  <p>${id && EFFETS.some((x) => x.id === id) ? "Cet effet est dans le registre, mais n'a pas encore de fiche de paramètres." : "Les effets réglables dans le Studio :"}</p>
  <ul>${reglables.map((x) => `<li><a href="studio-effet.html?effet=${x.id}">${e(x.nom)}</a> — ${e(x.resume)}</li>`).join("")}</ul>
  <p><a href="sampler-presse.html">Tous les effets, dans le Sampler Presse</a></p>
</main>`;
}

export async function monterPageEffet(hote: HTMLElement, id: string): Promise<void> {
  const m = EFFETS.find((x) => x.id === id);
  if (!m?.parametres) return pageIntrouvable(hote, id);
  const fiche: FicheParametres = (await m.parametres()).default;
  const rendu = puceRendu(m, true);
  const cout = puceCout(m);
  const bilan = bilanVerificationEffet(m);
  const hic = libelleEtat(detecter());
  const lu = depuisHash(fiche, location.hash);
  let etat: Etat = lu.etat;
  let appareil: Appareil = "bureau";
  let compare = false;
  let onglet: "html" | "json" = "html";
  const raccourcis: Registre = creerRaccourcis();

  document.title = `${m.nom} · Studio · Presse`;
  const reglables = EFFETS.filter((x) => x.parametres);
  const bouton = (action: string, icone: string, libelle: string, extra = "") => `<button type="button" class="st-bouton" data-action="${action}" aria-label="${e(libelle)}" title="${e(libelle)}"${extra}>${ic(icone)}</button>`;

  hote.innerHTML = `<div class="st" data-appareil="bureau">
<header class="st-barre">
  <div class="st-barre-g">
    <button type="button" class="st-bouton" data-pages-trigger aria-label="Pages du dépôt" title="Pages du dépôt">${ic("pages")}</button>
    <a class="st-bouton" href="sampler-presse.html" aria-label="Sampler Presse : tous les effets" title="Sampler Presse : tous les effets">${ic("grille")}</a>
    <span class="st-sep" aria-hidden="true"></span>
    <label class="sr" for="st-effet">Effet</label>
    <select id="st-effet" class="st-effet">${reglables.map((x) => `<option value="${x.id}"${x.id === id ? " selected" : ""}>${e(x.nom)}</option>`).join("")}</select>
    <span class="st-puce st-puce-categorie">${e(NOMS_CATEGORIES[m.categorie] ?? m.categorie)}</span>
    <span class="st-puce ${rendu.classe}" title="${e(rendu.titre)}" data-puce-rendu="${m.id}" data-rendu="${e(m.rendu)}">${ic(m.rendu === "DOM" || m.rendu === "canvas 2D" ? "dom" : "gpu", 14)}<span>${e(rendu.texte)}</span></span>
    <span class="st-puce ${cout.classe}" title="${e(cout.titre)}" data-puce-cout>${ic("poids", 14)}<span>${e(cout.texte)}</span></span>
    <span class="st-puce st-puce-hic" title="${e(hic.titre)}" data-puce-hic>${ic("hic", 14)}<span>${e(hic.texte)}</span></span>
    ${m.attributs.includes("data-douceur") ? `<span class="st-puce st-puce-douceur" title="${e(puceDouceur().titre)}" data-puce-douceur>${ic("douceur", 14)}<span>${e(puceDouceur().texte)}</span></span>` : ""}
  </div>
  <div class="st-barre-c" role="toolbar" aria-label="Aperçu">
    <div class="st-segments" role="radiogroup" aria-label="Appareil">${APPAREILS.map(
      (a, i) => `<label class="st-segment" title="${e(a.libelle)} (${i + 1})"><input type="radio" name="st-appareil" value="${a.id}"${a.id === "bureau" ? " checked" : ""} />${ic(a.id)}<span class="sr">${e(a.libelle)}</span></label>`,
    ).join("")}</div>
    ${bouton("rejouer", "rejouer", "Rejouer l'aperçu (R)")}
    ${bouton("comparer", "comparer", "Comparer avant / après (B)", ' aria-pressed="false"')}
    ${bouton("inspecter", "inspecter", fiche.demo ? "Inspecter les éléments armés (I)" : "Inspecter : pas de démonstration pour cet effet", ` aria-pressed="false"${fiche.demo ? "" : " disabled"}`)}
  </div>
  <div class="st-barre-d" role="toolbar" aria-label="Exporter">
    ${bouton("copier-attributs", "copier-attributs", "Copier les attributs (Maj+A)")}
    ${bouton("copier-html", "copier-html", "Copier le HTML (Maj+H)")}
    ${bouton("copier-json", "copier-json", "Copier le JSON de réglages (Maj+J)")}
    ${bouton("copier-lien", "lien", "Copier le lien de partage (Maj+L)")}
    ${bouton("ouvrir-bac", "ouvrir", "Ouvrir cet extrait dans le bac à sable")}
    <span class="st-sep" aria-hidden="true"></span>
    ${bouton("reinitialiser", "reinitialiser", "Réinitialiser les réglages (Maj+R)")}
    ${m.exemple ? `<a class="st-bouton" href="${e(m.exemple)}" aria-label="Page d'exemple : ${e(m.exemple)}" title="Page d'exemple : ${e(m.exemple)}">${ic("page")}</a>` : ""}
    ${bouton("aide", "clavier", "Raccourcis clavier (?)", ' aria-haspopup="dialog"')}
  </div>
</header>
<main class="st-centre" id="contenu" tabindex="-1">
  <h1 class="sr">Studio · ${e(m.nom)}</h1>
  <div class="st-scene">
    <figure class="st-cadre" data-role="avant" hidden>
      <figcaption>Avant · défauts</figcaption>
      <iframe title="Aperçu de ${e(m.nom)} aux réglages par défaut" loading="lazy"></iframe>
    </figure>
    <figure class="st-cadre" data-role="apres">
      <figcaption class="st-cadre-titre" hidden>Après · vos réglages</figcaption>
      <iframe title="Aperçu de ${e(m.nom)}"></iframe>
    </figure>
  </div>
  ${fiche.demo?.consigne ? `<p class="st-consigne">${e(fiche.demo.consigne)}</p>` : ""}
  ${fiche.rendu ? `<p class="st-consigne st-note-rendu">${ic("gpu", 14)}<span>${e(fiche.rendu)}</span></p>` : ""}
  <section class="st-code" aria-label="Code">
    <div class="st-onglets" role="tablist" aria-label="Format">
      <button type="button" role="tab" id="st-o-html" aria-controls="st-code" aria-selected="true">HTML</button>
      <button type="button" role="tab" id="st-o-json" aria-controls="st-code" aria-selected="false" tabindex="-1">JSON</button>
    </div>
    <pre class="st-pre" id="st-code" role="tabpanel" aria-labelledby="st-o-html" tabindex="0"><code></code></pre>
  </section>
</main>
<aside class="st-inspecteur" aria-labelledby="st-t-reglages">
  <div class="st-ins-tete">
    <h2 id="st-t-reglages">Réglages</h2>
    <span class="st-ins-compte" aria-live="polite"></span>
  </div>
  ${fiche.minimale ? `<p class="st-minimale">${e(fiche.minimale)}${m.exemple ? ` <a href="${e(m.exemple)}">Voir ${e(m.exemple)}</a>.` : ""}</p>` : ""}
  <div class="st-ins-corps"></div>
  <section class="st-attributs" aria-labelledby="st-t-attributs">
    <h2 id="st-t-attributs">Attributs</h2>
    <ul class="st-liste-attributs"></ul>
  </section>
  <details class="st-sequence">
    <summary>Séquence · 3 pistes <span class="st-seq-total" aria-live="polite"></span></summary>
    <label class="st-seq-contexte">Contexte <select data-seq-contexte>
      <option value="vitrine">Vitrine : une entrée vue une fois (≤ 900 ms)</option>
      <option value="interface">Interface : un geste répété (≤ 300 ms)</option>
    </select></label>
    <p class="st-seq-comparaison" data-seq-comparaison aria-live="polite"></p>
    <div class="st-seq-corps"></div>
    <ul class="st-seq-avis" aria-live="polite"></ul>
    <div class="st-seq-actions">
      <button type="button" class="st-bouton" data-seq-action="apercevoir" aria-label="Apercevoir la séquence (accès direct à l’état final au clavier)" title="Apercevoir la séquence">${ic("rejouer", 16)}</button>
      <button type="button" class="st-bouton" data-seq-action="copier" aria-label="Copier la séquence temporelle" title="Copier la séquence temporelle">${ic("lien", 16)}</button>
      <button type="button" class="st-bouton" data-seq-action="raz" aria-label="Réinitialiser la séquence temporelle" title="Réinitialiser la séquence temporelle">${ic("reinitialiser", 16)}</button>
    </div>
  </details>
  <details class="st-composition">
    <summary>Composition · Photo + titre &amp; exemples 16–19</summary>
    <div class="st-comp-modes" role="group" aria-label="Mode de comparaison">
      <button type="button" class="st-bouton" data-comp-mode="original" aria-pressed="false">Original</button>
      <button type="button" class="st-bouton" data-comp-mode="effet-seul" aria-pressed="false">Effet seul</button>
      <button type="button" class="st-bouton" data-comp-mode="composition" aria-pressed="true">Composition</button>
    </div>
    <fieldset class="st-comp-groupe" data-comp-groupe="photo">
      <legend>Photo</legend>
      <label>Lumière <input type="number" data-comp-champ="photo.lumiere" min="0" max="1" step="0.05" value="0.65" /></label>
      <label>Contraste <input type="number" data-comp-champ="photo.contraste" min="0.5" max="1.5" step="0.05" value="1" /></label>
      <button type="button" class="st-bouton" data-comp-raz="photo" aria-label="Réinitialiser le groupe Photo" title="Réinitialiser Photo">${ic("reinitialiser", 14)}</button>
    </fieldset>
    <fieldset class="st-comp-groupe" data-comp-groupe="titre">
      <legend>Titre</legend>
      <label>Taille <input type="number" data-comp-champ="titre.taillePx" min="24" max="72" step="2" value="44" /> px</label>
      <label>Décalage <input type="number" data-comp-champ="titre.decalageMs" min="0" max="600" step="10" value="90" /> ms</label>
      <button type="button" class="st-bouton" data-comp-raz="titre" aria-label="Réinitialiser le groupe Titre" title="Réinitialiser Titre">${ic("reinitialiser", 14)}</button>
    </fieldset>
    <p class="st-comp-diag" data-comp-diag aria-live="polite"></p>
    <div class="st-comp-actions">
      <button type="button" class="st-bouton" data-comp-copier aria-label="Copier le lien de composition" title="Copier le lien de composition">${ic("lien", 16)}</button>
    </div>
    <fieldset class="st-comp-exemples">
      <legend>Exemples séparés (16–19)</legend>
      <label>Exemple <select data-ex16-id>${EXEMPLES_COMPOSITION_16_19.map((x) => `<option value="${x.id}">${x.section} · ${e(x.titre)}</option>`).join("")}</select></label>
      <label><input type="checkbox" data-ex16-repli /> Simuler le repli</label>
      <button type="button" class="st-bouton" data-ex16-raz aria-label="Réinitialiser l’exemple" title="Réinitialiser l’exemple">${ic("reinitialiser", 14)}</button>
      <p class="st-comp-ex-res" data-ex16-res aria-live="polite"></p>
    </fieldset>
  </details>
  <details class="st-verif">
    <summary>Vérification</summary>
    <p>${e(bilan.mesuresDisponibles.join(" · "))}</p>
    <ul>${bilan.scenariosATester.map((s) => `<li>${e(s)}</li>`).join("")}</ul>
  </details>
</aside>
<p class="st-statut" role="status" aria-live="polite"></p>
<dialog class="st-aide" aria-labelledby="st-t-aide">
  <div class="st-aide-tete"><h2 id="st-t-aide">Raccourcis clavier</h2><button type="button" class="st-bouton" data-action="fermer-aide" aria-label="Fermer" title="Fermer (Échap)">${ic("fermer")}</button></div>
  <div class="st-aide-corps"></div>
  <p class="st-aide-note">Les lettres seules ne jouent pas dans un champ de saisie. Le fragment de l'adresse (<code>#v=1;…</code>) garde les réglages.</p>
</dialog>
</div>`;

  const racine = hote.querySelector<HTMLElement>(".st")!;
  const q = <T extends Element = HTMLElement>(s: string) => racine.querySelector<T>(s)!;
  monterHubStudio(racine.querySelector(".st-barre-g a[href='sampler-presse.html']"), { courant: "studio-effet" });
  const cadreApres = q<HTMLIFrameElement>('[data-role="apres"] iframe');
  const cadreAvant = q<HTMLIFrameElement>('[data-role="avant"] iframe');
  const statut = q(".st-statut");
  const listeAttributs = q(".st-liste-attributs");
  const code = q("#st-code code");
  const compte = q(".st-ins-compte");
  const aide = q<HTMLDialogElement>(".st-aide");
  // La coque commune (src/studio/coque.ts) : largeur de l'inspecteur, repli, onglet du code — gardés en JSON versionné.
  const coque = monterCoque(racine, {
    schema: SCHEMA_STUDIO_EFFET,
    cle: CLES.coqueStudioEffet,
    poignees: [{ decoupe: "corps", index: 0, panneau: "inspecteur", libelle: "Largeur de l'inspecteur", zone: "ins", cible: q(".st-inspecteur") }],
  });

  const srcApercu = (hash: string) => `studio-apercu.html?effet=${encodeURIComponent(id)}#${hash}`;
  let minuteurStatut = 0;
  const dire = (t: string) => {
    statut.textContent = t;
    clearTimeout(minuteurStatut);
    minuteurStatut = window.setTimeout(() => (statut.textContent = ""), 4000);
  };
  const signalerCorrectionsLien = (corrections: string[]) => {
    if (corrections.length) dire(`Lien relu avec ${corrections.length} correction${corrections.length > 1 ? "s" : ""} : ${corrections.join(" ; ")}`);
  };

  /* ── Rendu de l'état : adresse, aperçu, attributs, code ── */
  let minuteurApercu = 0;
  function majApercu(immediat = false) {
    clearTimeout(minuteurApercu);
    if (racine.dataset.pret !== "oui") return;
    const envoyer = () => cadreApres.contentWindow?.postMessage({ type: "studio:etat", hash: versHash(fiche, etat) }, location.origin);
    if (immediat) envoyer();
    else minuteurApercu = window.setTimeout(envoyer, 90);
  }
  function majSorties() {
    const hash = versHash(fiche, etat);
    history.replaceState(null, "", `${location.pathname}${location.search}#${hash}`);
    const d = monterDemo(document, m!, fiche, etat);
    listeAttributs.innerHTML = d.attributsRacine.length || d.ecrits.some((x) => x.cible)
      ? [
          ...d.attributsRacine.map(([n, v]) => ({ n, v, cible: null as string | null, regle: d.ecrits.some((x) => x.nom === n && !x.cible) })),
          ...d.ecrits.filter((x) => x.cible).map((x) => ({ n: x.nom, v: x.valeur ?? "(retiré)", cible: x.cible, regle: true })),
        ]
          .map((a) => `<li${a.regle ? ' class="st-regle"' : ""}><code class="st-nom">${e(a.n)}</code>${a.v !== "" ? `<code class="st-val">${e(a.v)}</code>` : ""}${a.cible ? `<span class="st-cible">sur ${e(a.cible)}</span>` : ""}</li>`)
          .join("")
      : '<li class="st-aucun">Aucun attribut.</li>';
    const n = fiche.parametres.filter((p) => estRegle(fiche, etat, p)).length;
    compte.textContent = n ? `${n} réglé${n > 1 ? "s" : ""}` : "par défaut";
    code.textContent = onglet === "html" ? d.html : JSON.stringify(versJson(fiche, id, etat), null, 2);
  }
  const texteHtml = () => monterDemo(document, m!, fiche, etat).html;
  const texteAttrs = () => {
    const d = monterDemo(document, m!, fiche, etat);
    return texteAttributs(attributsDe(fiche, etat), d.attributsRacine);
  };
  const lien = () => `${location.origin}${location.pathname}?effet=${encodeURIComponent(id)}#${versHash(fiche, etat)}`;

  /* ── Inspecteur ── */
  const inspecteur: Inspecteur = monterInspecteur(
    q(".st-ins-corps"),
    fiche,
    () => etat,
    (neuf, c) => {
      etat = neuf;
      if (c.corrections.length) dire(c.corrections.join(" ; "));
      majApercu(c.final);
      majSorties();
    },
  );

  /* ── Séquence 3 pistes accessible au clavier (Lot 20c) ── */
  let sequence = lireSequence(new URLSearchParams(location.search).get("seq"));
  const contexteLu = new URLSearchParams(location.search).get("seq-contexte");
  let contexte: ContexteSequence = (CONTEXTES_SEQUENCE as readonly string[]).includes(contexteLu ?? "") ? (contexteLu as ContexteSequence) : "vitrine";
  const seqCorps = q(".st-seq-corps");
  const seqTotal = q(".st-seq-total");
  const seqAvis = q(".st-seq-avis");
  const seqComparaison = q("[data-seq-comparaison]");
  q<HTMLSelectElement>("[data-seq-contexte]").value = contexte;
  const dessinerSequence = () => {
    seqTotal.textContent = `(${dureeTotaleSequenceMs(sequence)} ms)`;
    // Les conseils de chorégraphie (skill choreograph) : la piste en cause est marquée, le conseil écrit dessous.
    const comparaison = comparerContextesSequence(sequence);
    const avis = jugerSequence(sequence, contexte);
    const enCause = new Set(avis.flatMap((a) => a.pistes));
    seqComparaison.textContent = `Vitrine (≤ ${comparaison.vitrine.budgetFinMs} ms) : ${comparaison.vitrine.avis.length ? `${comparaison.vitrine.avis.length} conseil(s)` : "dans le budget"} · Interface (≤ ${comparaison.interface.budgetFinMs} ms) : ${comparaison.interface.avis.length ? `${comparaison.interface.avis.length} conseil(s)` : "dans le budget"}`;
    seqAvis.innerHTML = avis.map((a) => `<li>${ic("attention", 14)}<span>${e(a.message)}</span></li>`).join("");
    seqCorps.innerHTML = sequence.pistes
      .map(
        (p) => `<fieldset class="st-seq-piste" data-piste="${p.id}"${enCause.has(p.id) ? " data-seq-avis" : ""}><legend>${e(p.libelle)}</legend>
  <button type="button" data-seq-delta="-50" aria-label="Avancer ${e(p.libelle)} de 50 ms">−50</button>
  <label>Début <input type="number" data-seq-champ="debutMs" min="0" max="5000" step="10" value="${p.debutMs}" /> ms</label>
  <button type="button" data-seq-delta="50" aria-label="Retarder ${e(p.libelle)} de 50 ms">+50</button>
  <label>Durée <input type="number" data-seq-champ="dureeMs" min="50" max="3000" step="10" value="${p.dureeMs}" /> ms</label>
  <label>Courbe <select data-seq-champ="courbe">${(["out", "in-out", "expo", "lineaire"] as const)
    .map((c) => `<option value="${c}"${c === p.courbe ? " selected" : ""}>${c}</option>`)
    .join("")}</select></label>
</fieldset>`,
      )
      .join("");
  };
  dessinerSequence();
  q(".st-sequence").addEventListener("click", (ev) => {
    const t = ev.target as Element;
    const btnDelta = t.closest<HTMLButtonElement>("button[data-seq-delta]");
    if (btnDelta) {
      const piste = btnDelta.closest<HTMLElement>("[data-piste]")?.dataset.piste as IdPiste | undefined;
      if (piste) {
        sequence = ajusterPiste(sequence, piste, { deltaDebutMs: Number(btnDelta.dataset.seqDelta) });
        dessinerSequence();
      }
      return;
    }
    const btnAct = t.closest<HTMLButtonElement>("button[data-seq-action]");
    if (!btnAct) return;
    if (btnAct.dataset.seqAction === "apercevoir") {
      const declencheur = ev.detail > 0 ? "pointeur" : "clavier";
      const lecture = resoudreLectureSequence(sequence, declencheur, matchMedia("(prefers-reduced-motion: reduce)").matches);
      seqCorps.dataset.seqEtat = lecture.immediat ? "final" : "lecture";
      dire(
        lecture.immediat
          ? "État final de la séquence affiché directement."
          : `Séquence aperçue en mode ${contexte} (${lecture.dureeEffectiveMs} ms).`,
      );
    } else if (btnAct.dataset.seqAction === "raz") {
      sequence = creerSequenceTroisPistes();
      dessinerSequence();
      dire("Séquence 3 pistes remise par défaut.");
    } else if (btnAct.dataset.seqAction === "copier") {
      const url = new URL(lien());
      url.searchParams.set("seq", serialiserSequence(sequence));
      if (contexte !== "vitrine") url.searchParams.set("seq-contexte", contexte);
      void copierEt(url.toString(), "Lien avec séquence");
    }
  });
  q(".st-sequence").addEventListener("change", (ev) => {
    const choixContexte = (ev.target as HTMLElement).closest<HTMLSelectElement>("[data-seq-contexte]");
    if (choixContexte) {
      contexte = choixContexte.value as ContexteSequence;
      dessinerSequence();
      return;
    }
    const champ = (ev.target as HTMLElement).closest<HTMLInputElement | HTMLSelectElement>("[data-seq-champ]");
    if (!champ) return;
    const piste = champ.closest<HTMLElement>("[data-piste]")?.dataset.piste as IdPiste | undefined;
    if (!piste) return;
    const nom = champ.dataset.seqChamp;
    if (nom === "debutMs") sequence = ajusterPiste(sequence, piste, { debutMs: Number(champ.value) });
    else if (nom === "dureeMs") sequence = ajusterPiste(sequence, piste, { dureeMs: Number(champ.value) });
    else if (nom === "courbe") sequence = ajusterPiste(sequence, piste, { courbe: champ.value as NomCourbeSimple });
    dessinerSequence();
  });

  /* ── Composition partageable Photo + Titre et 4 exemples 16–19 (Lot 27) ── */
  const causeRepliInitiale: CauseRepliComposition = !navigator.gpu
    ? "sans-webgpu"
    : matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "mouvement-reduit"
      : matchMedia("(forced-colors: active)").matches
        ? "couleurs-forcees"
        : "aucun";
  let comp = lireComposition(new URLSearchParams(location.search).get("comp"));
  if (comp.causeRepli === "aucun" && causeRepliInitiale !== "aucun") comp = { ...comp, causeRepli: causeRepliInitiale };
  const compRacine = q(".st-composition");
  const compDiag = q("[data-comp-diag]");
  const ex16Select = q<HTMLSelectElement>("[data-ex16-id]");
  const ex16Repli = q<HTMLInputElement>("[data-ex16-repli]");
  const ex16Res = q("[data-ex16-res]");

  const dessinerComposition = () => {
    for (const b of compRacine.querySelectorAll<HTMLButtonElement>("[data-comp-mode]")) {
      b.setAttribute("aria-pressed", String(b.dataset.compMode === comp.mode));
    }
    q<HTMLInputElement>('[data-comp-champ="photo.lumiere"]').value = String(comp.photo.lumiere);
    q<HTMLInputElement>('[data-comp-champ="photo.contraste"]').value = String(comp.photo.contraste);
    q<HTMLInputElement>('[data-comp-champ="titre.taillePx"]').value = String(comp.titre.taillePx);
    q<HTMLInputElement>('[data-comp-champ="titre.decalageMs"]').value = String(comp.titre.decalageMs);
    const diag = diagnostiquerComposition({ ...comp, contexteSequence: contexte });
    compDiag.textContent = `${diag.libelleRepli} · ${diag.libelleCout}${diag.avisChoregraphie.length ? ` · ${diag.avisChoregraphie.length} conseil(s) chorégraphie` : ""}`;
    const exId = ex16Select.value as IdExemple16_19;
    const resEx = evaluerExemple16_19(exId, undefined, { repli: ex16Repli.checked });
    ex16Res.textContent = resEx.resume;
  };
  dessinerComposition();

  compRacine.addEventListener("click", (ev) => {
    const t = ev.target as Element;
    const btnMode = t.closest<HTMLButtonElement>("[data-comp-mode]");
    if (btnMode) {
      comp = { ...comp, mode: btnMode.dataset.compMode as ModeVueComposition };
      dessinerComposition();
      return;
    }
    const btnRaz = t.closest<HTMLButtonElement>("[data-comp-raz]");
    if (btnRaz) {
      comp = reinitialiserGroupeComposition(comp, btnRaz.dataset.compRaz as "photo" | "titre");
      dessinerComposition();
      dire(`Groupe ${btnRaz.dataset.compRaz} réinitialisé.`);
      return;
    }
    if (t.closest("[data-comp-copier]")) {
      const url = new URL(lien());
      url.searchParams.set("comp", serialiserComposition({ ...comp, contexteSequence: contexte }));
      void copierEt(url.toString(), "Lien de composition");
      return;
    }
    if (t.closest("[data-ex16-raz]")) {
      ex16Repli.checked = false;
      const res = reinitialiserExemple16_19(ex16Select.value as IdExemple16_19);
      ex16Res.textContent = res.resume;
      dire("Exemple réinitialisé.");
    }
  });

  compRacine.addEventListener("change", (ev) => {
    const t = ev.target as HTMLElement;
    if (t.matches("[data-ex16-id], [data-ex16-repli]")) {
      dessinerComposition();
      return;
    }
    const champ = t.closest<HTMLInputElement>("[data-comp-champ]");
    if (!champ) return;
    const [groupe, cle] = (champ.dataset.compChamp ?? "").split(".");
    if (groupe === "photo" && (cle === "lumiere" || cle === "contraste")) {
      comp = modifierParametreComposition(comp, "photo", cle, Number(champ.value));
    } else if (groupe === "titre" && (cle === "taillePx" || cle === "decalageMs")) {
      comp = modifierParametreComposition(comp, "titre", cle, Number(champ.value));
    }
    dessinerComposition();
  });

  addEventListener("hashchange", () => {
    const lu = depuisHash(fiche, location.hash);
    etat = lu.etat;
    inspecteur.rafraichir();
    majSorties();
    majApercu(true);
    signalerCorrectionsLien(lu.corrections);
  });

  /* ── Aperçu ── */
  const hashInitialApercu = versHash(fiche, etat);
  cadreApres.src = srcApercu(hashInitialApercu);
  // Le cadre « avant » ne se charge qu'à la première comparaison.
  // Mode inspecteur d'éléments (src/studio/inspecteur-elements.ts, dans l'aperçu) : surligne les éléments armés.
  let inspection = false;
  const envoyerInspection = () => cadreApres.contentWindow?.postMessage({ type: "studio:inspecter", actif: inspection }, location.origin);
  const basculerInspection = (oui = !inspection, depuisApercu = false) => {
    if (oui && !fiche.demo) return;
    inspection = oui;
    q('[data-action="inspecter"]').setAttribute("aria-pressed", String(inspection));
    racine.classList.toggle("st-inspection", inspection);
    if (!depuisApercu) envoyerInspection();
    if (inspection && !depuisApercu) cadreApres.focus();
    if (!inspection && depuisApercu) q<HTMLButtonElement>('[data-action="inspecter"]').focus();
    dire(inspection ? "Inspecteur : Tab passe d'un élément armé à l'autre, Échap ferme." : "Inspecteur fermé.");
  };
  addEventListener("message", (ev: MessageEvent<{ type?: string; n?: number }>) => {
    if (ev.origin !== location.origin || ev.source !== cadreApres.contentWindow) return;
    if (ev.data?.type === "studio:pret") {
      const premierMontage = racine.dataset.pret !== "oui";
      racine.dataset.pret = "oui";
      // Le lien peut avoir changé pendant le premier montage du cadre.
      if (premierMontage && versHash(fiche, etat) !== hashInitialApercu) majApercu(true);
      if (inspection) envoyerInspection();
    } else if (ev.data?.type === "studio:inspecteur-ferme") basculerInspection(false, true);
    else if (ev.data?.type === "studio:inspecteur-compte") dire(`${ev.data.n ?? 0} élément${(ev.data.n ?? 0) > 1 ? "s" : ""} armé${(ev.data.n ?? 0) > 1 ? "s" : ""} dans l'aperçu.`);
  });

  const rejouer = () => {
    cadreApres.contentWindow?.postMessage({ type: "studio:rejouer" }, location.origin);
    if (compare) cadreAvant.contentWindow?.postMessage({ type: "studio:rejouer" }, location.origin);
    dire("Aperçu rejoué.");
  };
  const basculerComparer = (oui = !compare) => {
    compare = oui;
    racine.classList.toggle("st-compare", compare);
    q('[data-role="avant"]').hidden = !compare;
    q(".st-cadre-titre").hidden = !compare;
    q('[data-action="comparer"]').setAttribute("aria-pressed", String(compare));
    if (compare && !cadreAvant.src) cadreAvant.src = srcApercu(`v=1`);
    dire(compare ? "Comparaison : à gauche les défauts, à droite vos réglages." : "Comparaison fermée.");
  };
  const choisirAppareil = (a: Appareil) => {
    appareil = a;
    racine.dataset.appareil = a;
    const radio = racine.querySelector<HTMLInputElement>(`input[name="st-appareil"][value="${a}"]`);
    if (radio) radio.checked = true;
    const l = APPAREILS.find((x) => x.id === a)!;
    racine.style.setProperty("--st-largeur", l.largeur ? `${l.largeur}px` : "100%");
  };
  const reinitialiser = () => {
    etat = etatInitial(fiche);
    inspecteur.rafraichir();
    majApercu(true);
    majSorties();
    dire("Réglages remis par défaut.");
  };
  const copierEt = async (texte: string, quoi: string) => dire((await copier(texte)) ? `${quoi} copié${quoi.endsWith("s") ? "s" : ""}.` : `Copie refusée par le navigateur : ${quoi.toLowerCase()} est dans le panneau Code.`);
  const ACTIONS: Record<string, () => void> = {
    rejouer,
    comparer: () => basculerComparer(),
    inspecter: () => basculerInspection(),
    reinitialiser,
    "copier-attributs": () => void copierEt(texteAttrs(), "Attributs"),
    "copier-html": () => void copierEt(texteHtml(), "HTML"),
    "copier-json": () => void copierEt(JSON.stringify(versJson(fiche, id, etat), null, 2), "JSON"),
    "copier-lien": () => void copierEt(lien(), "Lien"),
    "ouvrir-bac": () => {
      const hashBac = encoderEtat({ recette: m.id, html: texteHtml(), css: "" });
      window.open(`bac-a-sable.html${hashBac}`, "_blank", "noopener");
      dire("Extrait ouvert dans le bac à sable.");
    },
    aide: () => ouvrirAide(),
    "fermer-aide": () => aide.close(),
  };
  q(".st-barre").addEventListener("click", (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>("button[data-action]");
    if (b) ACTIONS[b.dataset.action!]?.();
  });
  aide.addEventListener("click", (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>("button[data-action]");
    if (b) ACTIONS[b.dataset.action!]?.();
    else if (ev.target === aide) aide.close();
  });
  q(".st-barre-c").addEventListener("change", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.name === "st-appareil") choisirAppareil(t.value as Appareil);
  });
  q<HTMLSelectElement>("#st-effet").addEventListener("change", (ev) => {
    location.href = `studio-effet.html?effet=${encodeURIComponent((ev.target as HTMLSelectElement).value)}`;
  });

  /* ── Onglets du code (flèches gauche / droite) ── */
  const onglets = [q<HTMLButtonElement>("#st-o-html"), q<HTMLButtonElement>("#st-o-json")];
  const choisirOnglet = (o: "html" | "json", focus = false) => {
    onglet = o;
    for (const b of onglets) {
      const oui = b.id === `st-o-${o}`;
      b.setAttribute("aria-selected", String(oui));
      b.tabIndex = oui ? 0 : -1;
      if (oui && focus) b.focus();
    }
    q("#st-code").setAttribute("aria-labelledby", `st-o-${o}`);
    coque.choisirOnglet("code", o);
    majSorties();
  };
  for (const b of onglets) b.addEventListener("click", () => choisirOnglet(b.id === "st-o-html" ? "html" : "json"));
  q(".st-onglets").addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault();
      choisirOnglet(onglet === "html" ? "json" : "html", true);
    }
  });

  /* ── Raccourcis ── */
  const ouvrirAide = () => {
    const groupes = new Map<string, string[]>();
    for (const r of raccourcis.lister()) {
      const g = r.groupe ?? "Général";
      groupes.set(g, [...(groupes.get(g) ?? []), `<div class="st-aide-ligne"><dt>${e(r.libelle)}</dt><dd>${raccourcis
        .touchesDe(r.id)
        .map((t) => `<kbd>${e(t)}</kbd>`)
        .join(" ")}</dd></div>`]);
    }
    q(".st-aide-corps").innerHTML = [...groupes].map(([g, l]) => `<section><h3>${e(g)}</h3><dl>${l.join("")}</dl></section>`).join("");
    aide.showModal();
  };
  const R = (id: string, touches: string, libelle: string, groupe: string, action: () => void, dansChamp = false) => raccourcis.ajouter({ id, touches, libelle, groupe, action, dansChamp, actif: () => !aide.open || id === "aide" });
  R("rejouer", "R", "Rejouer l'aperçu", "Aperçu", rejouer);
  R("comparer", "B", "Comparer avant / après", "Aperçu", () => basculerComparer());
  R("inspecter", "I", "Inspecter les éléments armés", "Aperçu", () => basculerInspection());
  R("bureau", "1", "Aperçu bureau", "Aperçu", () => choisirAppareil("bureau"));
  R("tablette", "2", "Aperçu tablette", "Aperçu", () => choisirAppareil("tablette"));
  R("mobile", "3", "Aperçu téléphone", "Aperçu", () => choisirAppareil("mobile"));
  R("copier-attributs", "Maj+A", "Copier les attributs", "Copier", ACTIONS["copier-attributs"]!);
  R("copier-html", "Maj+H", "Copier le HTML", "Copier", ACTIONS["copier-html"]!);
  R("copier-json", "Maj+J", "Copier le JSON de réglages", "Copier", ACTIONS["copier-json"]!);
  R("copier-lien", "Maj+L", "Copier le lien de partage", "Copier", ACTIONS["copier-lien"]!);
  R("reinitialiser", "Maj+R", "Réinitialiser les réglages", "Réglages", reinitialiser);
  R("aide", "?", "Afficher les raccourcis", "Général", () => (aide.open ? aide.close() : ouvrirAide()));
  raccourcis.ecouter(document);
  // Échap ferme l'inspecteur quand le focus est dans la page (dans l'aperçu, c'est l'aperçu qui l'écoute).
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && inspection && !aide.open) {
      ev.preventDefault();
      basculerInspection(false, true);
      envoyerInspection();
    }
  });

  /* ── Départ ── */
  if (m.rendu.includes("WebGPU")) void majPucesRendu(racine);
  // La puce « Douceur » suit la palette (commande « Douceur : … »).
  addEventListener("douceur:niveau", () => {
    const p = racine.querySelector<HTMLElement>("[data-puce-douceur]");
    if (!p) return;
    const d = puceDouceur();
    p.title = d.titre;
    p.querySelector("span")!.textContent = d.texte;
  });
  choisirAppareil(appareil);
  choisirOnglet(coque.onglet("code") === "json" ? "json" : "html");
  signalerCorrectionsLien(lu.corrections);
  // Pour les essais (Playwright).
  (window as unknown as { __studio: object }).__studio = { etat: () => etat, inspection: () => inspection, fiche, raccourcis, coque, hash: () => versHash(fiche, etat), attributs: () => ligneAttributs(monterDemo(document, m, fiche, etat).attributsRacine) };
}
