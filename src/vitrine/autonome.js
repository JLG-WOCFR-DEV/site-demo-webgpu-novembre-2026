// Le document porte déjà tout le HTML de la boutique. Seuls les comportements sont à monter.
import { armer, devisePreferee } from "./armer.ts";
import { contexte } from "./rendu.ts";
import { poserMatiereBoutique } from "./matiere.ts";

const racine = document.querySelector(".vitrine");
const donnees = JSON.parse(document.getElementById("v-document").textContent);
const ctx = contexte(donnees.plan, { base: donnees.base, catalogue: donnees.catalogue, devise: devisePreferee() });
armer(racine, ctx);
const matiere = () => poserMatiereBoutique(racine, donnees.jetons);
racine.addEventListener("vitrine:vue", matiere);
matiere();
