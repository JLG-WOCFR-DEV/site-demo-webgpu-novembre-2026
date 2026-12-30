import { vitrineAutonome } from "./presse/build/vitrine-autonome.ts";
import { readdirSync } from "node:fs";
import { defineConfig } from "vite";
import { presseImages } from "./presse/build/images.ts";
import { presseComponents } from "./presse/build/plugin.ts";
import { presseFlight } from "./presse/build/flight.ts";
import { presseWgsl } from "./presse/build/wgsl.ts";
import { presseHead } from "./presse/build/head.ts";
import { pressePolicesRepli } from "./presse/build/polices-repli.ts";
import { presseExport } from "./presse/build/export.ts";
import { presseCatalog } from "./presse/build/catalog.ts";
import { presseRedirections } from "./presse/build/redirections.ts";
import { remplirSansScript } from "./src/boutique/sans-script.ts";
import { remplirVitrine } from "./src/vitrine/prerendu.ts";
import { modePrechargement, pressePrechargement } from "./presse/build/prechargement.ts";

// Chemins relatifs : le build tourne tel quel sur n'importe quel hébergeur
// statique, y compris un artifact claude.ai.
export default defineConfig(({ command }) => ({
  base: "./",
  // Les captures présentes de la conférence : le site construit ne cherche pas celles qui manquent (quarante requêtes en
  // 404). En développement, la page les cherche, pour qu'un fichier déposé apparaisse sans relancer le serveur.
  define: { __CAPTURES__: command === "build" ? JSON.stringify(readdirSync("public/conference")) : "null" },
  // Essai du lot 4a (docs/ROADMAP-FRAMEWORK.md) : PRESSE_PRECHARGER=survol (ou appui) pose les règles de spéculation
  // qui préchargent le HTML des pages liées ; sans la variable, le HTML construit ne change pas.
  // Presse : les balises <x-…> sont déroulées en HTML statique, puis les
  // images préparées (tools/images.py) passent en AVIF/WebP aux bonnes tailles.
  plugins: [vitrineAutonome(import.meta.dirname), { name: "boutique-sans-script", transformIndexHtml: { order: "pre", handler: remplirSansScript } }, presseComponents(), presseImages(import.meta.dirname), { name: "vitrine-prerendue", transformIndexHtml: remplirVitrine }, presseFlight({ transition: "ascii" }), presseWgsl(), presseHead(), pressePolicesRepli(), presseExport(), presseCatalog(import.meta.dirname), presseRedirections(), pressePrechargement(modePrechargement(process.env.PRESSE_PRECHARGER))],
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // Le manifeste du build (dist/.vite/manifest.json) : lu par tools/mesurer-effets.mjs et tools/valider/budget.ts.
    manifest: true,
    // Deux pages : la démo PLI et l'idée Kerguéhennec, 1910.
    rollupOptions: { input: { main: "index.html", experiences: "experiences.html", "bac-a-sable": "bac-a-sable.html", "bac-a-sable-apercu": "bac-a-sable-apercu.html", kerguehennec: "kerguehennec.html", regards: "kerguehennec-styles.html", sampler: "sampler.html", liquide: "liquide.html", grille: "grille.html", galerie: "galerie.html", atelier: "atelier.html", presse: "presse.html", orbite: "orbite.html", matieres: "matieres.html", defilement: "defilement.html", parallaxe: "parallaxe.html", fluide: "fluide.html", tissu: "tissu.html", lave: "lave.html", createur: "createur.html", "createur-apercu": "createur-apercu.html", "createur-site": "createur-site.html", conference: "conference.html", "diapo-demos": "diapo-demos.html", "bris-de-verre": "bris-de-verre.html", "diapo-createur": "diapo-createur.html", goo: "goo.html", metal: "metal.html", texture: "texture.html", fonds: "fonds.html", voix: "voix.html", ruban: "ruban.html", folio: "folio.html", "verre-optique": "verre-optique.html", typo: "typo.html", rouleau: "rouleau.html", boutique: "boutique.html", cinetique: "cinetique.html", couloir: "couloir.html", espace: "espace.html", cimaise: "cimaise.html", logos: "logos.html", variations: "variations.html", vitrine: "vitrine.html", "vitrine-apercu": "vitrine-apercu.html", "vitrine-maison": "vitrine-maison.html", "vitrine-district": "vitrine-district.html", "vitrine-tribus": "vitrine-tribus.html", courbes: "courbes.html", "sampler-presse": "sampler-presse.html", "studio-effet": "studio-effet.html", "studio-apercu": "studio-apercu.html" } },
  },
}));
