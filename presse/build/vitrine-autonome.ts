import { build, type Plugin } from "vite";
import { resolve } from "node:path";

/** Un seul code marchand pour la démo et le HTML téléchargé, y compris au serveur de développement. */
export function vitrineAutonome(racine: string): Plugin {
  const nom = "virtual:vitrine-autonome";
  return {
    name: "vitrine-autonome",
    resolveId(id) { return id === nom ? "\0" + nom : null; },
    async load(id) {
      if (id !== "\0" + nom) return;
      const resultat = await build({
        root: racine, configFile: false, publicDir: false, logLevel: "silent",
        build: { write: false, target: "es2022", lib: { entry: resolve(racine, "src/vitrine/autonome.js"), name: "VitrineAutonome", formats: ["iife"] } },
      });
      const fichiers = (Array.isArray(resultat) ? resultat[0]! : resultat);
      if (!("output" in fichiers)) throw new Error("Compilation du script Vitrine interrompue.");
      const script = fichiers.output.find(f => f.type === "chunk");
      if (!script || script.type !== "chunk") throw new Error("Script Vitrine introuvable.");
      for (const f of Object.keys(script.modules)) if (!f.startsWith("\0")) this.addWatchFile(f);
      const css = fichiers.output.filter(f => f.type === "asset" && f.fileName.endsWith(".css")).map(f => f.type === "asset" ? String(f.source) : "").join("\n");
      return `export default ${JSON.stringify(script.code)}; export const styles = ${JSON.stringify(css)};`;
    },
  };
}
