/**
 * Vitrine — les pages de démonstration (vitrine-maison.html, vitrine-district.html, vitrine-tribus.html) :
 * `<div class="vitrine" data-vitrine="maison">` reçoit le préréglage du même nom, rendu par le même moteur que l'éditeur.
 * La construction a déjà écrit la boutique dans la page (prerendu.ts) : il ne reste qu'à l'armer. Seuls les produits vus
 * récemment, gardés par le navigateur, se rendent ici.
 */
import { mountPagesNav } from "../pages-nav.ts";
import { documentDe } from "./modele.ts";
import { monter } from "./page.ts";
import { prereglage } from "./prereglages.ts";

mountPagesNav();
for (const racine of document.querySelectorAll<HTMLElement>("[data-vitrine]")) {
  const p = prereglage(racine.dataset.vitrine ?? "");
  if (!p) {
    console.warn(`[vitrine] préréglage inconnu : « ${racine.dataset.vitrine} » (maison, district, tribus, atelier)`);
    continue;
  }
  const doc = documentDe(p.plan, p.jetons, p.id);
  const m = monter(racine, doc, { prerendu: !!racine.querySelector(":scope > main") });
  if (m.ctx.recents.length) for (const s of doc.plan.sections) if (s.variante === "recents" && !s.masque) m.majSection(s, doc.plan);
  (window as unknown as { vitrine?: unknown }).vitrine = m;
}
