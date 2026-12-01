/** Studio — le rendu d'un effet dit pour une puce : ce qu'il faut au navigateur, et si on l'a ici. */
import { EFFETS, type Manifeste } from "../registre/effets.ts";

export function puceRendu(m: Pick<Manifeste, "rendu" | "repliWebGPU" | "moteurOptionnel">, gpu: boolean): { texte: string; classe: string; titre: string } {
  if (m.moteurOptionnel) return { texte: `${m.rendu} · ${m.moteurOptionnel} en option`, classe: "st-puce-dom", titre: `Rendu principal en ${m.rendu}. Le moteur ${m.moteurOptionnel} peut être activé dans les réglages.` };
  if (m.repliWebGPU) return {
    texte: gpu ? `${m.rendu} · fonctionne sans WebGPU` : "Repli sans WebGPU",
    classe: gpu ? "st-puce-gpu" : "st-puce-gpu st-puce-repli",
    titre: `Fonctionne sans WebGPU. ${m.repliWebGPU}`,
  };
  if (m.rendu === "DOM") return { texte: "DOM", classe: "st-puce-dom", titre: "Rendu DOM : marche partout, sans carte graphique." };
  if (m.rendu === "canvas 2D") return { texte: "Canvas 2D", classe: "st-puce-dom", titre: "Rendu canvas 2D : marche partout." };
  if (m.rendu === "WebGL2") return { texte: "WebGL2", classe: "st-puce-gpu", titre: "Rendu WebGL2." };
  const requis = m.rendu === "WebGPU" ? "WebGPU requis" : "DOM + WebGPU";
  return gpu
    ? { texte: requis, classe: "st-puce-gpu", titre: "Rendu WebGPU, disponible dans ce navigateur." }
    : { texte: `${requis} · repli`, classe: "st-puce-gpu st-puce-repli", titre: "WebGPU est absent de ce navigateur : l'aperçu montre le repli DOM de l'effet." };
}


let promesse: Promise<boolean> | null = null;
/**
 * WebGPU est-il vraiment là ? `navigator.gpu` ne suffit pas (Chromium sans carte : l'objet existe, aucun adaptateur).
 * Une seule demande d'adaptateur par page, bornée à 1,5 s.
 */
export function gpuDisponible(): Promise<boolean> {
  if (promesse) return promesse;
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
  if (!gpu) return (promesse = Promise.resolve(false));
  promesse = Promise.race([
    gpu.requestAdapter().then(
      (a) => !!a,
      () => false,
    ),
    new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
  ]);
  return promesse;
}

/** Repose les puces de rendu (`[data-puce-rendu]`, avec `data-rendu`) une fois WebGPU sondé. */
export async function majPucesRendu(racine: ParentNode): Promise<void> {
  const ok = await gpuDisponible();
  for (const el of racine.querySelectorAll<HTMLElement>("[data-puce-rendu]")) {
    const m = EFFETS.find((effet) => effet.id === el.dataset.puceRendu);
    if (!m) continue;
    const r = puceRendu(m, ok);
    el.className = `st-puce ${r.classe}`;
    el.title = r.titre;
    const t = el.querySelector("span");
    if (t) t.textContent = r.texte;
  }
}

/** Un nombre de ko à la française (« 18,4 ko »). */
export const ko = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: n < 10 ? 1 : 0 })} ko`;

/** La puce de coût d'un effet : GPU estimé, JS mesuré (gzip), et ce qui vient plus tard. */
export function puceCout(m: Pick<Manifeste, "cout">): { texte: string; titre: string; classe: string } {
  const { gpu, js, differe } = m.cout;
  const poids = js === null ? "non mesuré" : ko(js);
  const plus = differe ? ` (+ ${ko(differe)} chargés à la demande)` : "";
  return {
    texte: `GPU ${gpu} · ${poids}`,
    titre: `Coût GPU estimé : ${gpu}. JavaScript de l'effet : ${js === null ? "pas encore mesuré (node tools/mesurer-effets.mjs après le build)" : `${ko(js)} gzip`}${plus}.`,
    classe: `st-puce-cout st-cout-${gpu === "léger" ? "leger" : gpu}`,
  };
}
