import "./presse.css";
import { mountDebugPanel, setDebugCaps } from "../debug-panel.ts";
import { createEngine, type Engine } from "../gpu/engine.ts";
import { setQualityMode, type ModeQualite } from "../gpu/governor.ts";
import { setMotionLevel, type MotionLevel } from "../motion-scale.ts";
import { CUI_EFFECTS, type CuiEffect } from "../gpu/cui.ts";
import { mountComponents } from "./components.ts";
import { cycleMoteur } from "./cycle-moteur.ts";
import { settings, TRANSITIONS } from "../state.ts";
import { signesUtiles } from "./police.ts";

/**
 * Presse : un « Webflow » WebGPU, sous forme de bibliothèque à attributs.
 *
 * On écrit une page HTML ordinaire ; quelques attributs disent ce que le GPU
 * doit en faire (data-gl-text, data-gl-img, data-gl-material, data-gl-print,
 * data-gl-morph…). Une ligne de script lance le moteur. Le HTML reste la
 * source de vérité : mise en page, liens, lecteurs d'écran, sélection,
 * recherche dans la page, tout vient du navigateur. Le GPU le relit à chaque
 * image et le repeint ; sans WebGPU, la page reste son HTML.
 *
 * Voir PRESSE.md pour la liste des attributs et le fonctionnement.
 */

export type Effect = "loupe" | "rvb" | "trame" | "bloom" | "grain" | "courbure";
export type PresseOptions = {
  /** Transition d'impression des sections [data-gl-print] (par nom : buvard, trame, pli, tri…). */
  transition?: (typeof TRANSITIONS)[number];
  /** Passes de la chaîne, par nom. Par défaut : loupe, bloom, grain. */
  effects?: Effect[];
  /** Intensité du mouvement de tous les effets. */
  motion?: MotionLevel;
  /** Mode de qualité du gouverneur GPU (auto, eco, standard ou fixe). */
  quality?: ModeQualite;
  /** Panneau de débogage (fil de fer, grille, capture). */
  debug?: boolean;
  /** Canvas à utiliser ; sinon, Presse en crée un, fixe, derrière la page. */
  canvas?: HTMLCanvasElement;
  /** Un effet d'après Canvas UI sur toute la page (voir CUI_EFFECTS : ondes, vhs, glitch, pli, tuiles, ascii, éclats, sable, tissu…). */
  canvasUi?: CuiEffect;
  /** Polices à attendre avant de mesurer les lettres (descripteurs CSS font). */
  fonts?: string[];
};
export type Presse = {
  engine: Engine | null;
  /** Réglages du moteur, modifiables à chaud. */
  settings: typeof settings;
  /** Relire le DOM (après un changement de contenu). */
  relayout: () => void;
  /** Rejouer l'impression des sections. */
  replay: () => void;
  /**
   * Démonter le moteur : la page revient à son HTML, le canvas créé par Presse est retiré, observateurs et écouteurs
   * sont défaits. Les composants (<x-liquide>…) restent montés. Sans effet au second appel ; presse() peut être
   * rappelé ensuite.
   */
  destroy: () => void;
};

const EFFECT_KEYS: Record<Effect, keyof typeof settings.chain> = { loupe: "distort", rvb: "rgb", trame: "trame", bloom: "bloom", grain: "grain", courbure: "bend" };

export async function presse(o: PresseOptions = {}): Promise<Presse> {
  const root = document.documentElement;
  // Réglages : on part d'un moteur sobre, puis on applique les options.
  const fx = new Set<Effect>(o.effects ?? ["loupe", "bloom", "grain"]);
  for (const [name, key] of Object.entries(EFFECT_KEYS) as [Effect, keyof typeof settings.chain][]) {
    (settings.chain as Record<string, boolean>)[key] = fx.has(name);
  }
  settings.chain.print = !!document.querySelector("[data-gl-print], .chapter");
  const ti = TRANSITIONS.indexOf(o.transition ?? "impression");
  settings.transition.style = ti >= 0 ? ti : 0;
  root.dataset.transition = TRANSITIONS[settings.transition.style];
  if (o.motion) setMotionLevel(o.motion);
  if (o.quality) setQualityMode(o.quality, false);
  settings.cui.effect = Math.max(0, CUI_EFFECTS.indexOf(o.canvasUi ?? "aucun"));
  if (o.debug) mountDebugPanel();

  // Les composants (<x-liquide>, <x-grille>…) ont leur propre rendu et leur
  // repli sans WebGPU : ils démarrent quoi qu'il arrive au moteur.
  void mountComponents();

  // Ce que cette instance installe, défait par destroy() (les composants restent : ils ont leur propre cycle).
  const nettoyages: (() => void)[] = [];
  let cycle: ReturnType<typeof cycleMoteur<Engine>> | null = null;
  const api: Presse = {
    engine: null,
    settings,
    relayout: () => {},
    replay: () => {},
    destroy: () => {
      cycle?.detruire();
      for (const fn of nettoyages.splice(0).reverse()) fn();
    },
  };
  if (!navigator.gpu) return api;

  let canvas = o.canvas;
  if (!canvas) {
    const cree = (canvas = document.createElement("canvas"));
    cree.className = "presse-canvas";
    cree.setAttribute("aria-hidden", "true");
    document.body.prepend(cree);
    nettoyages.push(() => cree.remove());
  }
  const cv = canvas;
  // Perte du GPU : la page revient aussitôt à son HTML, puis une relance (voir perte-gpu.ts et cycle-moteur.ts).
  const c = (cycle = cycleMoteur<Engine>({
    creer: (perdu) => createEngine(cv, { onLost: perdu }),
    allumer: (engine) => {
      api.engine = engine;
      root.classList.add("gl-on");
    },
    eteindre: () => {
      api.engine = null;
      root.classList.remove("gl-on");
    },
  }));
  try {
    await Promise.all((o.fonts ?? []).map((f) => document.fonts.load(f, signesUtiles()))).catch(() => undefined);
    await document.fonts.ready;
    // null : le cycle a été détruit entre-temps, rien à brancher.
    if (!(await c.demarrer())) return api;
    // Ce qui suit vise le moteur courant (api.engine) : il change après une reprise.
    let pending = 0;
    const relayout = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => api.engine?.relayout());
    };
    api.relayout = relayout;
    api.replay = () => api.engine?.replayPrint();
    // Un observateur de taille prévient toujours une première fois, même si rien n'a changé : le moteur vient de mesurer
    // la page à cette taille, une seconde mesure la figerait pour rien.
    const taille = () => {
      const r = document.body.getBoundingClientRect();
      return `${r.width} ${r.height}`;
    };
    let mesuree = taille();
    const resize = new ResizeObserver(() => {
      const t = taille();
      if (t === mesuree) return;
      mesuree = t;
      relayout();
    });
    resize.observe(document.body);
    document.fonts.addEventListener("loadingdone", relayout);
    addEventListener("pli:relayout", relayout);
    // Une transition à deux images demandée par un module de la page (la vague entre deux vues, src/presse/vague.ts) :
    // le moteur garde l'image en cours ; le module change le DOM quand la promesse rendue dans le détail est tenue.
    // Sans moteur (GPU perdu), pas de promesse : le module fait son fondu HTML.
    const onTransition = (e: Event) => {
      const d = (e as CustomEvent<{ style: string; dur: number; opts?: unknown; promise?: Promise<void> }>).detail;
      const engine = api.engine;
      if (engine) d.promise = engine.slideTransition(d.style, d.dur, d.opts as Parameters<typeof engine.slideTransition>[2]);
    };
    addEventListener("presse:transition", onTransition);
    // Le contenu change (CMS, script) : on relit le DOM.
    const mutations = new MutationObserver(relayout);
    mutations.observe(document.body, { subtree: true, childList: true, characterData: true });
    nettoyages.push(() => {
      cancelAnimationFrame(pending);
      resize.disconnect();
      mutations.disconnect();
      document.fonts.removeEventListener("loadingdone", relayout);
      removeEventListener("pli:relayout", relayout);
      removeEventListener("presse:transition", onTransition);
      api.relayout = () => {};
      api.replay = () => {};
    });
    setDebugCaps({
      wire: (on) => (settings.debug.wire = on),
      grid: (g) => {
        Object.assign(settings.debug, g);
        return true;
      },
      record: (r) => api.engine?.record(r) ?? false,
      stopRecord: () => api.engine?.stopRecording(),
      snapshot: (cb) => (api.engine ? api.engine.snapshot(cb) : cb(null)),
    });
  } catch (e) {
    console.warn("[presse]", e);
    c.detruire();
  }
  return api;
}

/**
 * Démarrage déclaratif : les options se lisent sur <html>.
 *   <html data-presse-transition="buvard" data-presse-effects="bloom grain" data-presse-motion="sobre" data-presse-debug>
 */
export function presseFromHtml() {
  const d = document.documentElement.dataset;
  return presse({
    transition: (d.presseTransition as PresseOptions["transition"]) ?? undefined,
    effects: d.presseEffects ? (d.presseEffects.split(/\s+/).filter(Boolean) as Effect[]) : undefined,
    motion: (d.presseMotion as MotionLevel) ?? undefined,
    quality: (d.presseQuality as ModeQualite) ?? undefined,
    debug: d.presseDebug !== undefined,
    canvasUi: (d.presseCanvasUi as CuiEffect) ?? undefined,
  });
}
