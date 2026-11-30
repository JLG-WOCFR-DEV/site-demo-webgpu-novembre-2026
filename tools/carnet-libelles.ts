import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import * as textes from "../src/carnet/textes.ts";

export function libelle(cle: string): string {
  const [groupe, nom, suite] = cle.split(".");
  const catalogue = textes[groupe as keyof typeof textes];
  if (suite === undefined && catalogue && nom && Object.hasOwn(catalogue, nom)) {
    const valeur = Reflect.get(catalogue, nom);
    if (typeof valeur === "string") return valeur;
  }
  throw new Error(`Libellé Carnet inconnu : ${cle}`);
}

export function htmlCarnet(html: string): string {
  return html.replace(/\{\{([\w.]+)\}\}/g, (_, cle: string) =>
    libelle(cle).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("'", "&#39;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"));
}

const manifeste = new URL("../design/carnet.webmanifest", import.meta.url);
const cheminManifeste = "carnet/manifest.webmanifest";

export function manifesteCarnet(): string {
  return readFileSync(manifeste, "utf8").replace(/"\{\{([\w.]+)\}\}"/g, (_, cle: string) => JSON.stringify(libelle(cle)));
}

export function textesCarnet(): Plugin {
  return {
    name: "carnet-libelles",
    enforce: "pre",
    configureServer(server) {
      server.middlewares.use("/" + cheminManifeste, (_req, res) => {
        res.setHeader("Content-Type", "application/manifest+json");
        res.end(manifesteCarnet());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: cheminManifeste, source: manifesteCarnet() });
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (/\/carnet(?:-[\w-]+)?\.html$/.test(ctx.filename)) return htmlCarnet(html);
      },
    },
    transform(code, id) {
      if (/\/src\/carnet\/.*\.css(?:\?|$)/.test(id) && code.includes("carnet-texte(")) {
        return code.replace(/carnet-texte\(([\w.]+)\)/g, (_, cle: string) => JSON.stringify(libelle(cle)));
      }
    },
  };
}
