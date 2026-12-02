type Cue = "page" | "check" | "stamp";

// Bruits filtrés : froissement du feuillet, trait de crayon, choc mat sur le papier.
const shapes = {
  page: { duration: 0.19, attack: 0.04, from: 1250, to: 2550, q: 0.65, peak: 0.12 },
  check: { duration: 0.055, attack: 0.005, from: 3100, to: 1900, q: 1.4, peak: 0.14 },
  stamp: { duration: 0.105, attack: 0.003, from: 480, to: 155, q: 0.85, peak: 0.22 },
} satisfies Record<Cue, { duration: number; attack: number; from: number; to: number; q: number; peak: number }>;

export function paperSounds() {
  let enabled = false;
  let audio: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let resuming = false;
  let queued: { cue: Cue; until: number } | null = null;
  let nextSound = 0;

  function emit(context: AudioContext, cue: Cue) {
    const time = context.currentTime;
    if (document.hidden || time < nextSound) return;
    nextSound = time + 0.035;
    const { duration, attack, from, to, q, peak } = shapes[cue];
    if (!noise) {
      noise = context.createBuffer(1, Math.ceil(shapes.page.duration * context.sampleRate), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }

    const source = context.createBufferSource();
    const color = context.createBiquadFilter();
    const level = context.createGain();
    source.buffer = noise;
    color.type = "bandpass";
    color.Q.value = q;
    color.frequency.setValueAtTime(from, time);
    color.frequency.exponentialRampToValueAtTime(to, time + duration);
    level.gain.setValueAtTime(0.001, time);
    level.gain.exponentialRampToValueAtTime(peak, time + attack);
    level.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(color).connect(level).connect(context.destination);
    source.onended = () => {
      source.disconnect();
      color.disconnect();
      level.disconnect();
    };
    source.start(time, 0, duration);
  }

  function finishResume(context: AudioContext) {
    if (audio !== context) return;
    resuming = false;
    const pending = queued;
    queued = null;
    if (context.state === "running" && pending && performance.now() < pending.until) emit(context, pending.cue);
  }

  // Appelé dans le geste. Après un pli animé, le changement de date arrive dans une image ultérieure.
  function prepare() {
    if (!enabled || document.hidden || typeof AudioContext !== "function") return null;
    try {
      const context = audio ??= new AudioContext({ latencyHint: "interactive" });
      if (context.state !== "running" && !resuming) {
        resuming = true;
        const done = () => finishResume(context);
        void context.resume().then(done, done);
      }
      return context;
    } catch {
      return null;
    }
  }

  return {
    setEnabled(on: boolean) {
      enabled = on;
      if (on || !audio) return;
      const context = audio;
      audio = null;
      noise = null;
      queued = null;
      resuming = false;
      nextSound = 0;
      void context.close().catch(() => undefined);
    },
    prepare,
    play(cue: Cue) {
      const context = prepare();
      if (!context) return;
      if (context.state === "running") {
        queued = null;
        emit(context, cue);
      } else {
        queued = { cue, until: performance.now() + 180 };
      }
    },
  };
}
