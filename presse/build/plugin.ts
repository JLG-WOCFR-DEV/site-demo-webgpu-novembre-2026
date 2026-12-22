import { basename, dirname } from "node:path";
import { parse, type HTMLElement as Node } from "node-html-parser";
import type { Plugin } from "vite";
import { COMPONENTS, STYLES, nodeCtx } from "./components.ts";
import { validate } from "./validate.ts";

/** Déroule les balises <x-…> d'un document ; `prevenir` reçoit les fautes d'attributs, avec leur place dans la source. */
export function deroulerComposants(html: string, base: string, prevenir: (composant: string, message: string, place: number) => void = () => {}) {
  const root = parse(html, { comment: true, blockTextElements: { script: true, style: true, pre: true, textarea: true } });
  const employes = new Set<string>();
  const rctx = nodeCtx(base);
  // Les composants peuvent en contenir d'autres : on déroule jusqu'à épuisement.
  for (let tour = 0; tour < 6; tour++) {
    const tags = root.querySelectorAll("*").filter((n) => n.rawTagName?.toLowerCase().startsWith("x-"));
    if (!tags.length) break;
    for (const el of tags) {
      const nom = el.rawTagName.toLowerCase().slice(2);
      const render = COMPONENTS[nom];
      if (!render) throw new Error(`Presse : composant inconnu <x-${nom}>`);
      employes.add(nom);
      for (const msg of validate(nom, el.attributes)) prevenir(nom, msg, el.range?.[0] ?? 0);
      el.replaceWith(render(el.attributes, el.childNodes.filter((c): c is Node => c.nodeType === 1), rctx));
    }
  }
  return { root, employes };
}

/**
 * Plugin Vite : déroule les balises <x-…> de chaque page, en développement
 * (rechargement à chaud compris) comme à la construction.
 */
export function presseComponents(): Plugin {
  return {
    name: "presse-components",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (!/<x-[a-z]/.test(html)) return html;
        // Fautes d'attributs : prévenir avec la ligne de la page (la construction continue).
        const { root, employes: used } = deroulerComposants(html, dirname(ctx.filename), (name, msg, place) => {
          const line = html.slice(0, Math.max(0, place)).split("\n").length;
          console.warn(`\x1b[33m[presse]\x1b[0m <x-${name}> ${basename(ctx.filename)}:${line} — ${msg}`);
        });
        // La feuille de style de chaque composant employé, dans le <head> : la
        // page est mise en forme avant tout script (Vite la regroupe à la construction).
        const head = root.querySelector("head");
        const links = [...used].flatMap((n) => (STYLES[n] ? [`<link rel="stylesheet" href="${STYLES[n]}" data-presse-style="${n}" />`] : []));
        if (head && links.length) {
          const first = head.querySelector("script, link[rel=stylesheet]");
          if (first) first.insertAdjacentHTML("beforebegin", `${links.join("\n    ")}\n    `);
          else head.insertAdjacentHTML("beforeend", links.join("\n"));
        }
        return root.toString();
      },
    },
  };
}
