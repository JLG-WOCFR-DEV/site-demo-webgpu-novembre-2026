/**
 * Vitrine — le contexte de rendu par défaut, à part du rendu des sections : le script d'un site exporté
 * (`site-client.ts`) en a besoin sans emporter toutes les sections.
 */
import type { Devise } from "./donnees.ts";
import type { Contexte, Plan } from "./types.ts";

/** Le contexte de rendu par défaut (phase 1) : liens produit vers l'aperçu rapide, liens de collection en ancres. */
export function contexte(plan: Plan, o: Partial<Contexte> = {}): Contexte {
  return {
    marque: plan.marque,
    devise: "EUR" as Devise,
    base: "",
    lienProduit: (p) => `#apercu-${p.id}`,
    lienCollection: (id) => `#collection-${id.replace(":", "-")}`,
    recents: [],
    edition: false,
    plan,
    ...o,
  };
}
