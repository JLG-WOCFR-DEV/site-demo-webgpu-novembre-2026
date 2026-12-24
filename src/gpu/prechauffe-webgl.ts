/**
 * Compiler un programme WebGL sans figer la page.
 *
 * Les moteurs repris (verre liquide, verre optique, Paper Shaders) lient leur programme puis demandent aussitôt s'il est
 * bon : la page attend la carte graphique, jusqu'à quatre secondes. Ici, le même programme est d'abord compilé dans un
 * Worker ; Chrome le garde en mémoire pour tout l'onglet, et le moteur, lancé ensuite tel quel, le retrouve en quelques
 * millisecondes. Le premier contexte WebGL, qui démarre le pilote, se crée aussi dans le Worker.
 *
 * Seul Chromium partage ses programmes ainsi : ailleurs, ou au moindre refus, on ne fait rien et le moteur compile comme avant.
 */

type Sources = { sommets: string; fragments: string };
type Atelier = { compiler(s: Sources): Promise<void>; precision: number; webgl2: boolean };

/** Envoyée au Worker sous forme de texte : elle ne se sert de rien d'extérieur. */
function travail() {
  const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { antialias: false });
  const suite = gl?.getExtension("KHR_parallel_shader_compile");
  postMessage({ webgl2: !!gl, precision: gl?.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT)?.precision ?? 23 });
  onmessage = async ({ data }: MessageEvent<{ n: number } & Sources>) => {
    if (gl) {
      const programme = gl.createProgram()!;
      for (const [type, source] of [[gl.VERTEX_SHADER, data.sommets], [gl.FRAGMENT_SHADER, data.fragments]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(programme, shader);
      }
      gl.linkProgram(programme);
      // Demander sans attendre : la carte graphique reste libre pour la page.
      while (suite && !gl.isContextLost() && !gl.getProgramParameter(programme, suite.COMPLETION_STATUS_KHR)) await new Promise((ok) => setTimeout(ok, 12));
      gl.getProgramParameter(programme, gl.LINK_STATUS);
    }
    postMessage({ fini: data.n });
  };
}

let atelier: Promise<Atelier | null> | null = null;
function ouvrir(): Promise<Atelier | null> {
  const chromium = typeof navigator !== "undefined" && "userAgentData" in navigator;
  if (!chromium || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return Promise.resolve(null);
  return (atelier ??= new Promise((ok) => {
    const attentes = new Map<number, () => void>();
    let n = 0;
    let repos = 0;
    let ouvrier: Worker;
    const fermer = () => {
      ouvrier.terminate();
      atelier = null;
      for (const fini of attentes.values()) fini();
      ok(null);
    };
    /** Un contexte WebGL ouvert compte dans la limite du navigateur : on le rend dès qu'il ne sert plus. */
    const reposer = () => {
      clearTimeout(repos);
      if (!attentes.size) repos = window.setTimeout(fermer, 3000);
    };
    try {
      const adresse = URL.createObjectURL(new Blob([`(${travail})()`], { type: "text/javascript" }));
      ouvrier = new Worker(adresse);
      URL.revokeObjectURL(adresse);
    } catch {
      return ok(null);
    }
    ouvrier.onerror = fermer;
    ouvrier.onmessage = ({ data }: MessageEvent<{ webgl2?: boolean; precision?: number; fini?: number }>) => {
      if (data.precision !== undefined)
        ok({
          webgl2: data.webgl2!,
          precision: data.precision,
          compiler: (s) => new Promise((fini) => {
            clearTimeout(repos);
            attentes.set(++n, fini);
            ouvrier.postMessage({ n, ...s });
          }),
        });
      else {
        attentes.get(data.fini!)?.();
        attentes.delete(data.fini!);
      }
      reposer();
    };
  }));
}

const ARRET = Symbol("programme relevé");
/** Les sources du premier programme que `creer` lie, relevées sur un faux contexte : rien n'est compilé. */
function relever(creer: () => unknown, precision: number): Sources | null {
  const sources: Sources = { sommets: "", fragments: "" };
  let lie = false;
  const faux = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    getShaderPrecisionFormat: () => ({ precision }),
    pixelStorei() {},
    createShader: (type: number) => ({ type }),
    shaderSource: (s: { type: number }, source: string) => void (sources[s.type === 1 ? "sommets" : "fragments"] = source),
    compileShader() {},
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader() {},
    linkProgram() {
      lie = true;
      throw ARRET;
    },
  };
  const toiles = HTMLCanvasElement.prototype;
  const vrai = toiles.getContext;
  // Le temps d'un appel synchrone : rien d'autre ne peut demander un contexte pendant ce temps.
  toiles.getContext = (() => faux) as never;
  try {
    creer();
  } catch (e) {
    if (e !== ARRET) return null;
  } finally {
    toiles.getContext = vrai;
  }
  return lie ? sources : null;
}

const faits = new Map<string, Promise<void>>();
/**
 * Prépare le programme que `creer` va lier. `creer` est appelée une fois à blanc (elle s'arrête avant de lier), puis
 * l'appelant la rappelle pour de bon. `cle` : un nom par programme. Ne rejette jamais.
 */
export function prechauffer(cle: string, creer: () => unknown): Promise<void> {
  let p = faits.get(cle);
  if (!p) {
    p = ouvrir().then((a) => {
      const sources = a && relever(creer, a.precision);
      return sources ? a.compiler(sources) : undefined;
    }).catch(() => {});
    faits.set(cle, p);
  }
  return p;
}

/** WebGL2 est-il là ? Le Worker répond sans que la page attende le pilote ; null : à la page de regarder. */
export const webgl2Present = (): Promise<boolean | null> => ouvrir().then((a) => a?.webgl2 ?? null);
