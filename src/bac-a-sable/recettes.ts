/**
 * Bac à sable Presse — recettes de départ et utilitaires purs (testés sous Node).
 *
 * Chaque recette tient en quelques lignes de HTML lisible et montre un effet Presse
 * réel armé par le registre (`src/registre/effets.ts`), avec un lien direct vers le
 * Studio d'effet correspondant.
 */

export interface Recette {
  id: string;
  nom: string;
  /** Identifiant de l'effet principal dans le registre (pour le bouton « Ouvrir dans le Studio »). */
  effetStudio: string;
  resume: string;
  consigne: string;
  sombre?: boolean;
  fond?: string;
  html: string;
  css: string;
}

export const RECETTES: readonly Recette[] = [
  {
    id: "verre",
    nom: "Verre optique",
    effetStudio: "verre",
    resume: "Boutons et barre en verre réfractif avec fusion optique et encre adaptative.",
    consigne: "Approchez ou cliquez les commandes en verre sur le fond contrasté.",
    sombre: true,
    fond: "radial-gradient(circle at 22% 25%, #ff6b4a, transparent 52%), radial-gradient(circle at 78% 72%, #3a6bff, transparent 56%), #16182c",
    html: `<div class="bas-pile" data-verre-groupe="clair" data-verre-moteur="optique" data-verre-fusion="22" data-verre-encre="auto">
  <nav class="bas-barre" data-verre aria-label="Navigation en verre">
    <button type="button" aria-pressed="true">Explorer</button>
    <button type="button">Matières</button>
    <button type="button">Studio</button>
  </nav>
  <button type="button" class="bas-orbe" data-verre aria-label="Action rapide">+</button>
</div>`,
    css: `.bas-pile {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.bas-barre {
  display: inline-flex;
  gap: 4px;
  padding: 5px;
  border-radius: 999px;
  color: #fff;
}
.bas-barre button {
  min-height: 42px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: 600 14px/1 inherit;
  cursor: pointer;
}
.bas-barre [aria-pressed="true"] {
  background: rgb(255 255 255 / 0.22);
}
.bas-orbe {
  width: 52px;
  height: 52px;
  border: 0;
  border-radius: 50%;
  color: #fff;
  font: 700 22px/1 inherit;
  cursor: pointer;
}`,
  },
  {
    id: "goo",
    nom: "Menu Goo",
    effetStudio: "goo",
    resume: "Des boutons qui fusionnent en pâte liquide WebGPU et s'étirent au clic.",
    consigne: "Cliquez le bouton central pour déployer les gouttes (Échap pour refermer).",
    sombre: false,
    fond: "#efebe1",
    html: `<div class="bas-goo" data-goo data-goo-fill="#16110d" data-goo-fusion="24" data-goo-ressort="rebond">
  <button type="button" class="bas-bille bas-bille--main" data-goo-item data-goo-bascule aria-label="Ouvrir le menu">+</button>
  <button type="button" class="bas-bille" data-goo-item data-goo-x="-92" data-goo-y="-34">A</button>
  <button type="button" class="bas-bille" data-goo-item data-goo-x="0" data-goo-y="-96">B</button>
  <button type="button" class="bas-bille" data-goo-item data-goo-x="92" data-goo-y="-34">C</button>
</div>`,
    css: `.bas-goo {
  position: relative;
  width: 280px;
  height: 220px;
  display: grid;
  place-items: center;
}
.bas-bille {
  width: 54px;
  height: 54px;
  border: 0;
  border-radius: 50%;
  background: #16110d;
  color: #f6f1e4;
  font: 700 16px/1 inherit;
  cursor: pointer;
}
.bas-bille--main {
  width: 62px;
  height: 62px;
  font-size: 24px;
}`,
  },
  {
    id: "metal",
    nom: "Chrome liquide",
    effetStudio: "metal",
    resume: "Bordure, badge et titre en métal chromatique WebGPU réagissant au pointeur.",
    consigne: "Déplacez le pointeur sur les pièces pour tirer les reflets chromatiques.",
    sombre: true,
    fond: "#111114",
    html: `<div class="bas-metal">
  <span class="bas-badge" data-metal-badge="chromatique">WebGPU natif</span>
  <h2 class="bas-titre-metal" data-metal-texte="argent">PRESSE</h2>
  <button type="button" class="bas-cta" data-metal="or" data-metal-epaisseur="4">Essayer l'effet</button>
</div>`,
    css: `.bas-metal {
  display: grid;
  justify-items: center;
  gap: 20px;
}
.bas-badge {
  padding: 8px 16px;
  border-radius: 999px;
  font: 700 13px/1 inherit;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.bas-titre-metal {
  margin: 0;
  font: 900 clamp(44px, 9vw, 84px)/0.95 "Archivo Variable", sans-serif;
  letter-spacing: -0.03em;
}
.bas-cta {
  min-height: 48px;
  padding: 0 26px;
  border: 0;
  border-radius: 999px;
  background: #18181d;
  color: #f6f1e4;
  font: 600 15px/1 inherit;
  cursor: pointer;
}`,
  },
  {
    id: "cinetique",
    nom: "Titre cinétique",
    effetStudio: "cinetique",
    resume: "Entrée lettre par lettre, mot qui roule et emphase dessinée en pur DOM.",
    consigne: "Cliquez « Rejouer » ou modifiez le texte pour voir la typographie s'animer.",
    sombre: false,
    fond: "#f6f1e4",
    html: `<article class="bas-typo">
  <h2 class="bas-h2" data-cinetique="monte" data-cinetique-par="lettre" data-cinetique-quand="chargement">
    HTML d'abord, <mark data-marque="surligneur" data-cinetique-quand="chargement">GPU ensuite</mark>.
  </h2>
  <p class="bas-sous">
    Conçu pour des pages
    <strong data-roule="rapides|accessibles|vivantes|autonomes" data-roule-tempo="1.8">rapides</strong>.
  </p>
</article>`,
    css: `.bas-typo {
  max-width: 560px;
  text-align: center;
  color: #16110d;
}
.bas-h2 {
  margin: 0 0 14px;
  font: 500 clamp(30px, 5vw, 48px)/1.1 "Bodoni Moda Variable", Georgia, serif;
}
.bas-h2 mark {
  --marque-couleur: #f7c948;
  --marque-texte: #16110d;
  padding: 0 6px;
  background: transparent;
}
.bas-sous {
  margin: 0;
  font: 500 18px/1.4 "Archivo Variable", sans-serif;
  color: #4b433b;
}`,
  },
  {
    id: "vague",
    nom: "Vague & Douceur",
    effetStudio: "vague",
    resume: "Transition organique entre deux cartes + micro-interactions tactiles.",
    consigne: "Cliquez le bouton pour basculer d'une vue à l'autre depuis le point pressé.",
    sombre: false,
    fond: "#e8e3d8",
    html: `<section class="bas-vague" data-vague data-vague-type="centre" data-vague-palette="ocean" data-douceur="expressif">
  <div class="bas-vue bas-vue--a" data-vague-vue>
    <h3>Vue A · Édition</h3>
    <p>Du HTML ordinaire, lisible sans GPU.</p>
    <button type="button" class="bas-btn" data-vague-vers="suivante" data-douceur-appui="oui">Basculer →</button>
  </div>
  <div class="bas-vue bas-vue--b" data-vague-vue hidden>
    <h3>Vue B · Aperçu</h3>
    <p>Avec WebGPU, une vague déformante relie les deux états.</p>
    <button type="button" class="bas-btn" data-vague-vers="retour" data-douceur-appui="oui">← Revenir</button>
  </div>
</section>`,
    css: `.bas-vague {
  position: relative;
  width: min(440px, 100%);
  min-height: 220px;
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 0 14px 36px rgb(22 17 13 / 0.14);
}
.bas-vue {
  display: grid;
  gap: 10px;
  align-content: center;
  justify-items: start;
  min-height: 220px;
  padding: 28px;
}
.bas-vue--a { background: #16110d; color: #f6f1e4; }
.bas-vue--b { background: #1c3d5a; color: #eef6ff; }
.bas-vue h3 { margin: 0; font: 700 22px/1.15 inherit; }
.bas-vue p { margin: 0; opacity: 0.86; }
.bas-btn {
  margin-top: 6px;
  min-height: 40px;
  padding: 0 18px;
  border: 1px solid currentColor;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: 600 14px/1 inherit;
  cursor: pointer;
}`,
  },
];

export function recetteParId(id: string | null | undefined): Recette {
  return RECETTES.find((r) => r.id === id) ?? RECETTES[0]!;
}

/** Retire les balises `<script>` et gestionnaires d'événements en ligne (`on*=`) avant montage dans l'aperçu. */
export function nettoyerHtml(brut: string): string {
  return brut
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
}

/** Identifie les effets du registre probablement demandés par un extrait HTML (d'après leurs attributs principaux). */
export function detecterEffetsHtml(
  html: string,
  effets: readonly { id: string; attributs: readonly string[] }[],
): string[] {
  const min = html.toLowerCase();
  const vus: string[] = [];
  for (const e of effets) {
    const premier = e.attributs[0];
    if (premier && new RegExp(`\\b${premier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s=/>]|$)`).test(min)) {
      vus.push(e.id);
    }
  }
  return vus;
}

/** Encode un état personnalisé en fragment partageable (`#code=<base64url>`). */
export function encoderEtat(etat: { recette: string; html: string; css: string }): string {
  const json = JSON.stringify(etat);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `#code=${b64}`;
}

/** Décode un fragment `#code=<base64url>` ; retourne `null` s'il est absent ou invalide. */
export function decoderEtat(hash: string): { recette: string; html: string; css: string } | null {
  const m = hash.match(/^#?code=([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const pad = m[1]!.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((m[1]!.length + 3) % 4);
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (typeof parsed.html !== "string" || typeof parsed.css !== "string") return null;
    return {
      recette: typeof parsed.recette === "string" ? parsed.recette : RECETTES[0]!.id,
      html: parsed.html,
      css: parsed.css,
    };
  } catch {
    return null;
  }
}
