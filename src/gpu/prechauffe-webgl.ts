/**
 * Compiler un programme WebGL sans figer la page.
 *
 * Les moteurs repris (verre liquide, verre optique, Paper Shaders) lient leur programme puis demandent aussitôt s'il est
 * bon : la page attend la carte graphique, jusqu'à quatre secondes. Ici, le même programme est d'abord compilé dans un
 * Worker ; Chrome le garde en mémoire pour tout l'onglet, et le moteur, lancé ensuite tel quel, le retrouve en quelques
 * millisecondes. Le premier contexte WebGL, qui démarre le pilote, se crée aussi dans le Worker.
 *
 * Seul Chromium partage ses programmes ainsi : ailleurs, ou au moindre refus, `prechauffer` ne fait rien et le moteur
 * compile comme avant. `creerSansFiger`, elle, évite l'attente partout : dans Firefox et Safari, le programme se lie à
 * l'avance dans le contexte même du moteur, un moteur après l'autre.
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

const estChromium = () => typeof navigator !== "undefined" && "userAgentData" in navigator;

let atelier: Promise<Atelier | null> | null = null;
function ouvrir(): Promise<Atelier | null> {
  if (!estChromium() || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return Promise.resolve(null);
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
/** Hors Chromium, la file des moteurs de `creerSansFiger` : demander un autre contexte pendant un lien figerait la page. */
let lienEnCours: Promise<void> = Promise.resolve();
/**
 * Prépare le programme que `creer` va lier. `creer` est appelée une fois à blanc (elle s'arrête avant de lier), puis
 * l'appelant la rappelle pour de bon. `cle` : un nom par programme. Ne rejette jamais.
 */
export function prechauffer(cle: string, creer: () => unknown): Promise<void> {
  let p = faits.get(cle);
  if (!p) {
    p = ouvrir().then((a) => {
      const sources = a && relever(creer, a.precision);
      return sources ? a.compiler(sources) : lienEnCours;
    }).catch(() => {});
    faits.set(cle, p);
  }
  return p;
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Le programme est lié ? On regarde sans attendre : la question directe (`LINK_STATUS`) figerait la page. */
async function finDuLien(gl: WebGL2RenderingContext, programme: WebGLProgram) {
  const suite = gl.getExtension("KHR_parallel_shader_compile");
  // Firefox n'a pas l'extension. Il exécute les ordres WebGL hors de la page, dans l'ordre : une barrière posée après le
  // lien se lève quand il est fait. (Safari la lève trop tôt : à lui, l'extension.) `clientWaitSync` figerait la page, même avec une attente nulle ; et
  // Firefox se plaint après cent questions : on les espace peu à peu.
  const barriere = suite ? null : gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const fini = () =>
    gl.isContextLost() || (suite ? gl.getProgramParameter(programme, suite.COMPLETION_STATUS_KHR) : !barriere || gl.getSyncParameter(barriere, gl.SYNC_STATUS) === gl.SIGNALED);
  let ms = 8;
  for (const limite = performance.now() + 30000; !fini() && performance.now() < limite; ) await pause((ms = Math.min(250, ms * 1.2)));
  if (barriere) gl.deleteSync(barriere);
}

type Prepare = { toile: HTMLCanvasElement; gl: WebGL2RenderingContext; programme: WebGLProgram; shaders: WebGLShader[] };
/** Lance `creer` jusqu'au lien de son premier programme, pour de vrai, et l'arrête là. `null` : elle n'a rien lié. */
function lancer(creer: () => unknown): Prepare | null {
  const toiles = HTMLCanvasElement.prototype;
  const vrai = toiles.getContext;
  const shaders: WebGLShader[] = [];
  let prepare: Prepare | null = null;
  let pris: WebGL2RenderingContext | null = null;
  toiles.getContext = function (this: HTMLCanvasElement, ...a: [string, unknown?]) {
    const gl = vrai.apply(this, a as never) as WebGL2RenderingContext | null;
    if (a[0] !== "webgl2" || !gl || pris) return gl;
    pris = gl;
    gl.getExtension("KHR_parallel_shader_compile"); // avant de compiler : demandée après, Safari attend quand même
    gl.createShader = (type) => {
      const s = WebGL2RenderingContext.prototype.createShader.call(gl, type);
      if (s) shaders.push(s);
      return s;
    };
    gl.getShaderParameter = () => true; // la réponse aussi se ferait attendre ; une erreur se verra au lien
    gl.linkProgram = (programme) => {
      WebGL2RenderingContext.prototype.linkProgram.call(gl, programme);
      prepare = { toile: this, gl, programme, shaders };
      throw ARRET;
    };
    return gl;
  } as never;
  try {
    creer();
  } catch (e) {
    if (e !== ARRET) return null;
  } finally {
    toiles.getContext = vrai;
    if (pris) rendre(pris);
  }
  return prepare;
}

const PRETES = ["createShader", "shaderSource", "compileShader", "createProgram", "attachShader", "linkProgram", "getShaderParameter"] as const;
/** Le contexte retrouve ses propres méthodes. */
const rendre = (gl: WebGL2RenderingContext) => PRETES.forEach((nom) => delete (gl as Partial<WebGL2RenderingContext>)[nom]);

/** Relance `creer` avec la toile et le programme déjà prêts : elle croit les faire elle-même. */
function achever<T>({ toile, gl, programme, shaders }: Prepare, creer: () => T): T {
  const rien = () => {};
  Object.assign(gl, {
    createShader: () => shaders.shift() ?? null,
    shaderSource: rien,
    compileShader: rien,
    createProgram: () => programme,
    attachShader: rien,
    linkProgram: () => rendre(gl),
  });
  document.createElement = ((nom: string, options?: ElementCreationOptions) => {
    if (nom !== "canvas") return Document.prototype.createElement.call(document, nom, options);
    delete (document as Partial<Document>).createElement;
    return toile;
  }) as typeof document.createElement;
  try {
    return creer();
  } finally {
    delete (document as Partial<Document>).createElement;
    rendre(gl);
  }
}

/**
 * Crée un moteur WebGL2 sans figer la page pendant que son programme se compile. `creer` fait sa toile (la première
 * qu'elle demande), un contexte « webgl2 » et un programme. `aBlanc`, lancée d'abord et arrêtée au lien, fait la même chose
 * sans toucher à la page ; par défaut, c'est `creer`. `cle` : un nom par programme.
 */
export async function creerSansFiger<T>(cle: string, creer: () => T, aBlanc: () => unknown = creer): Promise<T> {
  if (estChromium()) {
    await prechauffer(cle, aBlanc);
    return creer();
  }
  // L'un après l'autre, création comprise : elle interroge la carte graphique, qui finirait d'abord le lien suivant.
  const tour = lienEnCours.then(async () => {
    const prepare = lancer(aBlanc);
    if (prepare) await finDuLien(prepare.gl, prepare.programme);
    return prepare && !prepare.gl.isContextLost() ? achever(prepare, creer) : creer();
  });
  lienEnCours = tour.then(() => {}, () => {});
  return tour;
}

/** WebGL2 est-il là ? Le Worker répond sans que la page attende le pilote ; null : à la page de regarder. */
export const webgl2Present = (): Promise<boolean | null> => ouvrir().then((a) => a?.webgl2 ?? null);
