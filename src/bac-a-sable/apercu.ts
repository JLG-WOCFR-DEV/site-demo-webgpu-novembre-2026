/**
 * Bac à sable — cadre d'aperçu isolé (`bac-a-sable-apercu.html`).
 *
 * Reçoit `{ type: "bas:rendre", html, css, sombre, fond }` depuis la page parente,
 * monte le fragment HTML nettoyé dans `#scene`, puis arme à la demande chaque effet
 * du registre (`EFFETS`) dont le sélecteur correspond.
 */
import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import "../studio/apercu.css";
import { EFFETS } from "../registre/effets.ts";
import { nettoyerHtml } from "./recettes.ts";

type MessageEntrant = {
  type: "bas:rendre";
  html: string;
  css: string;
  sombre?: boolean;
  fond?: string;
};

const scene = document.getElementById("scene")!;
document.documentElement.removeAttribute("data-douceur-defaut");

let styleEl: HTMLStyleElement | null = null;
const modules = new Map<string, unknown>();
let webgpuActif: boolean | null = null;

async function testerWebGpu(): Promise<boolean> {
  if (webgpuActif !== null) return webgpuActif;
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    webgpuActif = !!(gpu && (await gpu.requestAdapter()));
  } catch {
    webgpuActif = false;
  }
  return webgpuActif;
}

async function rendre(msg: MessageEntrant) {
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.dataset.bas = "css";
    document.head.append(styleEl);
  }
  styleEl.textContent = msg.css || "";
  if (msg.fond) document.body.style.setProperty("--apercu-fond", msg.fond);
  else document.body.style.removeProperty("--apercu-fond");
  document.body.toggleAttribute("data-sombre", !!msg.sombre);

  scene.innerHTML = nettoyerHtml(msg.html);

  const armes: { id: string; nom: string; rendu: string }[] = [];
  for (const e of EFFETS) {
    if (!document.querySelector(e.selecteur)) continue;
    try {
      let mod = modules.get(e.id);
      if (!mod) {
        mod = await e.charger();
        modules.set(e.id, mod);
      }
      e.armer(mod, document);
      armes.push({ id: e.id, nom: e.nom, rendu: e.rendu });
    } catch (err) {
      console.warn(`[bac-a-sable] armement de ${e.id} impossible :`, err);
    }
  }

  const webgpu = await testerWebGpu();
  if (parent !== window) {
    parent.postMessage({ type: "bas:pret", effets: armes, webgpu }, location.origin);
  }
}

addEventListener("message", (ev: MessageEvent<MessageEntrant>) => {
  if (ev.origin !== location.origin || ev.source !== parent) return;
  if (ev.data?.type === "bas:rendre") void rendre(ev.data);
});

if (parent !== window) {
  void testerWebGpu().then((webgpu) => {
    parent.postMessage({ type: "bas:charge", webgpu }, location.origin);
  });
}
