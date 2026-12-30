import type { Plugin } from "vite";
import { facesRepli, pileAvecRepli, REPLIS } from "../../src/presse/police-repli.ts";

/**
 * Plugin Vite : dans chaque feuille de style, chaque police servie par le site est suivie de son repli à la bonne taille
 * (src/presse/police-repli.ts), et la feuille qui charge la police reçoit les règles de ce repli.
 */
export function pressePolicesRepli(): Plugin {
  return {
    name: "presse-polices-repli",
    config: () => ({
      css: {
        postcss: {
          plugins: [
            {
              postcssPlugin: "presse-polices-repli",
              OnceExit(racine, { postcss }) {
                const chargees = new Set<string>();
                racine.walkDecls((d) => {
                  const parent = d.parent;
                  if (parent?.type === "atrule" && "name" in parent && parent.name === "font-face") {
                    const nom = d.prop === "font-family" ? d.value.replace(/["']/g, "") : "";
                    if (nom in REPLIS) chargees.add(nom);
                  } else if (d.prop === "font" || d.prop === "font-family" || d.prop.startsWith("--")) d.value = pileAvecRepli(d.value);
                });
                for (const nom of chargees) racine.append(postcss.parse(facesRepli(nom)));
              },
            },
          ],
        },
      },
    }),
  };
}
