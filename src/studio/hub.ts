/**
 * Studio — sélecteur unifié des ateliers (Lot A3).
 *
 * Relie les sept ateliers Web de Presse (Créateur, Vitrine, Diapo-créateur, Catalogue,
 * Studio d'effet, Variations, Courbes) par un bouton compact et un panneau `popover`
 * natif : zéro perte de hauteur d'aperçu, navigation clavier complète (↑ / ↓ / Échap),
 * thème clair/sombre accordé au Studio, aucune animation déclenchée par le clavier.
 *
 * Les données (`ATELIERS_STUDIO`, `atelierCourant`) sont pures et testées sous Node
 * contre `src/nav/taxonomie.ts` (`src/studio/hub.test.ts`).
 */

export type GroupeAtelier = "construire" | "regler";

export interface AtelierStudio {
  id: string;
  nom: string;
  resume: string;
  href: string;
  groupe: GroupeAtelier;
}

export const ATELIERS_STUDIO: readonly AtelierStudio[] = [
  { id: "createur", nom: "Site", resume: "Composer un site Presse par blocs", href: "createur.html", groupe: "construire" },
  { id: "vitrine", nom: "Boutique", resume: "Éditer une boutique par sections", href: "vitrine.html", groupe: "construire" },
  { id: "diapo-createur", nom: "Diaporama", resume: "Monter un diaporama WebGPU", href: "diapo-createur.html", groupe: "construire" },
  { id: "sampler-presse", nom: "Catalogue", resume: "Parcourir les effets du registre", href: "sampler-presse.html", groupe: "regler" },
  { id: "bac-a-sable", nom: "Bac à sable", resume: "Essayer du HTML Presse en direct", href: "bac-a-sable.html", groupe: "regler" },
  { id: "studio-effet", nom: "Effet", resume: "Régler un effet en direct", href: "studio-effet.html", groupe: "regler" },
  { id: "variations", nom: "Variations", resume: "Générer un système de design", href: "variations.html", groupe: "regler" },
  { id: "courbes", nom: "Courbes", resume: "Régler ressorts et courbes", href: "courbes.html", groupe: "regler" },
];

export const NOMS_GROUPES_ATELIER: Readonly<Record<GroupeAtelier, string>> = {
  construire: "Construire",
  regler: "Régler et explorer",
};

/** Retrouve l'atelier correspondant à un chemin ou nom de fichier (`createur.html`, `/vitrine.html`…). */
export function atelierCourant(chemin: string): AtelierStudio | undefined {
  const fichier = chemin.split("?")[0]!.split("#")[0]!.split("/").pop() ?? "";
  return ATELIERS_STUDIO.find((a) => a.href === fichier);
}

const CSS_HUB = `
@layer presse-hub {
  .st-hub-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 0 10px;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    border-radius: 6px;
    background: color-mix(in srgb, currentColor 6%, transparent);
    color: inherit;
    font: 600 13px/1 "Archivo Variable", "Archivo", system-ui, sans-serif;
    cursor: pointer;
    white-space: nowrap;
  }
  @media (hover: hover) and (pointer: fine) {
    .st-hub-btn:hover {
      background: color-mix(in srgb, currentColor 13%, transparent);
    }
  }
  .st-hub-btn:focus-visible {
    outline: 2px solid #c8321c;
    outline-offset: 2px;
  }
  .st-hub-btn svg {
    flex: none;
  }
  .st-hub-pop {
    --hb-fond: #f6f1e4;
    --hb-encre: #16110d;
    --hb-doux: #5a5047;
    --hb-filet: rgba(22, 17, 13, 0.16);
    --hb-survol: rgba(127, 127, 127, 0.14);
    --hb-actif: rgba(200, 50, 28, 0.11);
    --hb-accent: #c8321c;
    inset: auto;
    margin: 0;
    padding: 8px;
    width: min(300px, calc(100vw - 16px));
    border: 1px solid var(--hb-filet);
    border-radius: 10px;
    background: var(--hb-fond);
    color: var(--hb-encre);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.24);
    font: 14px/1.3 "Archivo Variable", "Archivo", system-ui, sans-serif;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-presse-theme="clair"]) .st-hub-pop {
      --hb-fond: #1d1915;
      --hb-encre: #efe6d2;
      --hb-doux: #b9ae9c;
      --hb-filet: rgba(239, 230, 210, 0.18);
      --hb-actif: rgba(255, 122, 92, 0.15);
      --hb-accent: #ff7a5c;
      color-scheme: dark;
    }
  }
  :root[data-presse-theme="sombre"] .st-hub-pop {
    --hb-fond: #1d1915;
    --hb-encre: #efe6d2;
    --hb-doux: #b9ae9c;
    --hb-filet: rgba(239, 230, 210, 0.18);
    --hb-actif: rgba(255, 122, 92, 0.15);
    --hb-accent: #ff7a5c;
    color-scheme: dark;
  }
  .st-hub-groupe + .st-hub-groupe {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--hb-filet);
  }
  .st-hub-titre {
    margin: 2px 8px 4px;
    font: 700 11px/1.2 "IBM Plex Mono", ui-monospace, monospace;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--hb-doux);
  }
  .st-hub-liste {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }
  .st-hub-lien {
    display: grid;
    gap: 1px;
    padding: 7px 10px;
    border-radius: 6px;
    color: inherit;
    text-decoration: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .st-hub-lien:hover {
      background: var(--hb-survol);
    }
  }
  .st-hub-lien[aria-current="page"] {
    background: var(--hb-actif);
    box-shadow: inset 3px 0 0 var(--hb-accent);
  }
  .st-hub-lien:focus-visible {
    outline: 2px solid var(--hb-accent);
    outline-offset: 1px;
  }
  .st-hub-nom {
    font-weight: 700;
    font-size: 14px;
  }
  .st-hub-desc {
    font-size: 12px;
    color: var(--hb-doux);
  }
}
`;

export interface OptionsHubStudio {
  /** Identifiant de l'atelier courant (`createur`, `vitrine`, `studio-effet`…). Déduit de `location.pathname` sinon. */
  courant?: string;
  /** Préfixe relatif vers la racine (`"./"` par défaut). */
  base?: string;
  /** Position d'insertion dans `hote` (`"apres"` insère juste après `hote` ; `"debut"` / `"fin"` dedans). */
  position?: "apres" | "debut" | "fin";
}

const echap = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Monte le sélecteur d'ateliers du Studio à côté ou dans `hote`. */
export function monterHubStudio(hote: Element | null, options: OptionsHubStudio = {}): HTMLButtonElement | null {
  if (!hote || typeof document === "undefined") return null;
  if (document.getElementById("presse-studio-hub-pop")) return null;

  if (!document.getElementById("presse-studio-hub-css")) {
    const st = document.createElement("style");
    st.id = "presse-studio-hub-css";
    st.textContent = CSS_HUB;
    document.head.append(st);
  }

  const base = options.base ?? "./";
  const actif =
    (options.courant ? ATELIERS_STUDIO.find((a) => a.id === options.courant) : undefined) ??
    atelierCourant(location.pathname);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "st-hub-btn";
  btn.setAttribute("popovertarget", "presse-studio-hub-pop");
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("aria-controls", "presse-studio-hub-pop");
  btn.setAttribute("aria-expanded", "false");
  btn.title = "Changer d'atelier dans le Studio Presse";
  btn.innerHTML =
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>` +
    `<span>Studio${actif ? ` · ${echap(actif.nom)}` : ""}</span>` +
    `<span aria-hidden="true">▾</span>`;

  const pop = document.createElement("nav");
  pop.id = "presse-studio-hub-pop";
  pop.className = "st-hub-pop";
  pop.setAttribute("popover", "");
  pop.setAttribute("aria-label", "Ateliers du Studio Presse");

  const groupes: GroupeAtelier[] = ["construire", "regler"];
  pop.innerHTML = groupes
    .map((g) => {
      const items = ATELIERS_STUDIO.filter((a) => a.groupe === g)
        .map(
          (a) =>
            `<li><a class="st-hub-lien" href="${echap(base + a.href)}"${actif?.id === a.id ? ' aria-current="page"' : ""}>` +
            `<span class="st-hub-nom">${echap(a.nom)}</span>` +
            `<span class="st-hub-desc">${echap(a.resume)}</span>` +
            `</a></li>`,
        )
        .join("");
      return `<div class="st-hub-groupe"><p class="st-hub-titre">${echap(NOMS_GROUPES_ATELIER[g])}</p><ul class="st-hub-liste">${items}</ul></div>`;
    })
    .join("");

  const placer = () => {
    const r = btn.getBoundingClientRect();
    const w = Math.min(300, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(r.bottom + 6)}px`;
  };

  pop.addEventListener("toggle", (ev) => {
    const ouvert = (ev as ToggleEvent).newState === "open";
    btn.setAttribute("aria-expanded", String(ouvert));
    if (ouvert) {
      placer();
      const premier = pop.querySelector<HTMLAnchorElement>('[aria-current="page"], .st-hub-lien');
      premier?.focus();
    }
  });

  pop.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp" && ev.key !== "Home" && ev.key !== "End") return;
    const liens = [...pop.querySelectorAll<HTMLAnchorElement>(".st-hub-lien")];
    if (!liens.length) return;
    ev.preventDefault();
    const i = liens.indexOf(document.activeElement as HTMLAnchorElement);
    const next =
      ev.key === "Home"
        ? 0
        : ev.key === "End"
          ? liens.length - 1
          : (i + (ev.key === "ArrowDown" ? 1 : -1) + liens.length) % liens.length;
    liens[next]!.focus();
  });

  const pos = options.position ?? "apres";
  if (pos === "apres") hote.after(btn);
  else if (pos === "debut") hote.prepend(btn);
  else hote.append(btn);
  document.body.append(pop);
  return btn;
}
