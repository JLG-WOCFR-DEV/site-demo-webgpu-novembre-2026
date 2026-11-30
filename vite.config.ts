import { textesCarnet } from "./tools/carnet-libelles.ts";
import { defineConfig } from "vite";
import { presseImages } from "./presse/build/images.ts";
import { presseComponents } from "./presse/build/plugin.ts";
import { presseFlight } from "./presse/build/flight.ts";
import { presseWgsl } from "./presse/build/wgsl.ts";
import { presseHead } from "./presse/build/head.ts";
import { presseExport } from "./presse/build/export.ts";

// Chemins relatifs : le build tourne tel quel sur n'importe quel hébergeur
// statique, y compris un artifact claude.ai.
export default defineConfig({
  base: "./",
  // Presse : les balises <x-…> sont déroulées en HTML statique, puis les
  // images préparées (tools/images.py) passent en AVIF/WebP aux bonnes tailles.
  plugins: [textesCarnet(), presseComponents(), presseImages(import.meta.dirname), presseFlight({ transition: "ascii" }), presseWgsl(), presseHead(), presseExport()],
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    // Deux pages : la démo PLI et l'idée Kerguéhennec, 1910.
    rollupOptions: { input: { main: "index.html", kerguehennec: "kerguehennec.html", regards: "kerguehennec-styles.html", sampler: "sampler.html", liquide: "liquide.html", grille: "grille.html", galerie: "galerie.html", atelier: "atelier.html", presse: "presse.html", orbite: "orbite.html", matieres: "matieres.html", defilement: "defilement.html", fluide: "fluide.html", createur: "createur.html", "createur-apercu": "createur-apercu.html", "createur-site": "createur-site.html", carnet: "carnet.html", "carnet-manuel": "carnet-manuel.html", "carnet-banc": "carnet-banc.html", "carnet-recette": "carnet-recette.html" } },
  },
});
