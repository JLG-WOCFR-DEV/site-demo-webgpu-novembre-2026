/**
 * Un appareil WebGPU partagé par tous les composants d'une page (un liquide et une grille ne doublent pas la mémoire).
 *
 * Perte de l'appareil (D11) : pilote réinitialisé, GPU repris par le système, onglet longtemps en arrière-plan sur
 * mobile. Le prochain `getDevice()` en redemande un ; les abonnés de `onDeviceLost` sont prévenus (le registre des
 * composants les remonte, voir src/presse/components.ts). Une destruction volontaire (`device.destroy()`, raison
 * « destroyed ») n'est pas une perte.
 */
// État partagé par toutes les copies du module (en développement, Vite peut en réimporter une seconde, horodatée) :
// une page = un appareil, une liste d'abonnés.
type Session = { appareil: Promise<GPUDevice>; moteurs: number; composants: boolean; pertes: Set<(raison: string) => void> };
type DeviceState = { session: Session | null; listeners: Set<(reason: string) => void> };
const S: DeviceState = ((globalThis as { __presseDevice?: DeviceState }).__presseDevice ??= { session: null, listeners: new Set() });
const lostListeners = S.listeners;

function perdre(session: Session, raison: string) {
  if (S.session !== session) return;
  S.session = null;
  for (const fn of [...session.pertes, ...lostListeners]) {
    try { fn(raison); } catch (e) { console.warn("[presse] reprise après perte", e); }
  }
}

function sessionPartagee(moteur: boolean) {
  if (S.session) return S.session;
  const appareil = (async () => {
    if (!navigator.gpu) throw new Error("WebGPU absent");
    const adapter = await navigator.gpu.requestAdapter(moteur ? { powerPreference: "high-performance" } : {});
    if (!adapter) throw new Error("Aucun adaptateur WebGPU");
    return adapter.requestDevice({ requiredFeatures: adapter.features.has("timestamp-query") ? ["timestamp-query"] : [] });
  })();
  const session: Session = { appareil, moteurs: 0, composants: false, pertes: new Set() };
  S.session = session;
  void appareil.then(device => device.lost.then(info => {
    if (info.reason === "destroyed") {
      if (S.session === session) S.session = null;
      return;
    }
    console.warn("[presse] appareil WebGPU perdu :", info.message || info.reason);
    perdre(session, info.message || String(info.reason));
  }), () => {
    if (S.session === session) S.session = null;
  });
  return session;
}

export function getDevice() {
  const session = sessionPartagee(false);
  session.composants = true;
  return session.appareil;
}

/** Le dernier moteur rend l'appareil si aucun composant ne l'a demandé. Sinon seuls ses propres objets sont libérés. */
export async function appareilMoteur(perdu: (raison: string) => void) {
  const session = sessionPartagee(true);
  session.moteurs++;
  session.pertes.add(perdu);
  const device = await session.appareil;
  return {
    device,
    liberer() {
      if (!session.pertes.delete(perdu)) return;
      session.moteurs--;
      if (S.session !== session || session.moteurs || session.composants) return;
      S.session = null;
      device.destroy();
    },
  };
}

/** Prévient quand l'appareil partagé est perdu ; renvoie de quoi se désabonner. */
export function onDeviceLost(fn: (reason: string) => void) {
  lostListeners.add(fn);
  return () => lostListeners.delete(fn);
}

/**
 * Test et démonstration : perd l'appareil courant comme le ferait le pilote (`destroy()` donne la raison
 * « destroyed », que l'on ignore ; on prévient donc les abonnés à la main).
 */
export async function simulateDeviceLoss() {
  const session = S.session;
  if (!session) return false;
  const device = await session.appareil;
  if (S.session !== session) return false;
  perdre(session, "simulée");
  device.destroy();
  return true;
}

/**
 * Un montage GPU hors du registre des composants (une section de page montée à la main), rendu résistant à la perte
 * de l'appareil : `start` monte, `ready` reçoit chaque instance (la première, puis celle d'après chaque reprise : c'est
 * là qu'on rebranche l'interface sur l'instance courante). Reprise dès que la page est visible, au plus trois fois par
 * minute, comme les composants.
 */
export function recoverable<T extends { stop?(): void }>(start: () => Promise<T>, ready: (inst: T) => void, fail?: (e: unknown) => void) {
  let inst: T | null = null;
  let stopped = false;
  const times: number[] = [];
  const run = () =>
    start()
      .then((i) => {
        if (stopped) return i.stop?.();
        inst = i;
        ready(i);
      })
      .catch((e) => fail?.(e));
  const off = onDeviceLost(() => {
    inst?.stop?.();
    inst = null;
    const now = performance.now();
    while (times.length && now - times[0]! > 60_000) times.shift();
    if (stopped || times.length >= 3) return;
    times.push(now);
    const resume = () => {
      if (stopped) return;
      if (document.hidden) return void document.addEventListener("visibilitychange", resume, { once: true });
      void run();
    };
    setTimeout(resume, 250);
  });
  void run();
  return {
    stop() {
      stopped = true;
      off();
      inst?.stop?.();
      inst = null;
    },
  };
}
