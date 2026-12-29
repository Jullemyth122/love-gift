// Procedural Web Audio ambient soundscapes tailored to each 3D scene (fireworks crackle, celestial chimes for
// Jirachi & shooting stars, soft rainfall, or gentle evening breeze) plus festive chimes for the New Year countdown.
// Zero external audio files; strictly opt-in (starts only on explicit user click) with gentle, non-intrusive levels.
import type { FlowerSpec } from "./flower-spec";

export type AmbienceKind = "fireworks" | "celestial" | "rain" | "breeze";

export function ambienceForSpec(spec: FlowerSpec): AmbienceKind {
  if (spec.effects.includes("fireworks")) return "fireworks";
  if (
    spec.effects.includes("shootingstars") ||
    spec.effects.includes("skylanterns") ||
    spec.creatures.some(c => c.species === "Jirachi")
  ) return "celestial";
  if (spec.weather.includes("rain")) return "rain";
  return "breeze";
}

function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function makeNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 2.8;
  }
  return buf;
}

export class SceneAmbience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseSrc: AudioBufferSourceNode | null = null;
  private timer: number | null = null;
  private active = false;
  private kind: AmbienceKind = "breeze";

  start(kind: AmbienceKind) {
    this.kind = kind;
    this.stopNodes();
    const ctx = this.ctx ?? createAudioContext();
    if (!ctx) return;
    this.ctx = ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.7);
    master.connect(ctx.destination);
    this.master = master;
    this.active = true;

    // Soft filtered air/rain bed
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, 4);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const bedGain = ctx.createGain();
    if (kind === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1150;
      filter.Q.value = 0.7;
      bedGain.gain.value = 0.32;
    } else if (kind === "fireworks") {
      filter.type = "lowpass";
      filter.frequency.value = 420;
      bedGain.gain.value = 0.14;
    } else if (kind === "celestial") {
      filter.type = "lowpass";
      filter.frequency.value = 540;
      bedGain.gain.value = 0.12;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 620;
      bedGain.gain.value = 0.18;
    }
    src.connect(filter);
    filter.connect(bedGain);
    bedGain.connect(master);
    src.start();
    this.noiseSrc = src;

    // Gentle periodic scene accents
    const scheduleAccent = () => {
      if (!this.active || !this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      if (this.kind === "fireworks") {
        this.playFireworkAccent(this.ctx, this.master, now);
        this.timer = window.setTimeout(scheduleAccent, 2100 + Math.random() * 2100);
      } else if (this.kind === "celestial") {
        this.playChimeAccent(this.ctx, this.master, now);
        this.timer = window.setTimeout(scheduleAccent, 2400 + Math.random() * 2600);
      } else if (this.kind === "breeze") {
        if (Math.random() < 0.55) this.playChimeAccent(this.ctx, this.master, now, 0.45);
        this.timer = window.setTimeout(scheduleAccent, 3800 + Math.random() * 3200);
      }
    };
    if (kind !== "rain") {
      this.timer = window.setTimeout(scheduleAccent, 650);
    }
  }

  private playChimeAccent(ctx: AudioContext, dest: GainNode, now: number, scale = 1) {
    // Pentatonic C6/D6/E6/G6/A6/C7 airy crystal bell
    const notes = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
    const freq = notes[Math.floor(Math.random() * notes.length)];
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.14;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * scale, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    osc.connect(g);
    overtone.connect(overGain);
    overGain.connect(g);
    g.connect(dest);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 2.5);
    overtone.stop(now + 2.5);
  }

  private playFireworkAccent(ctx: AudioContext, dest: GainNode, now: number) {
    // Distant muffled bass boom
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(115 + Math.random() * 35, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.38);
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    boom.connect(boomGain);
    boomGain.connect(dest);
    boom.start(now);
    boom.stop(now + 0.55);

    // Delicate starry crackle shower
    const crackleCount = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < crackleCount; i++) {
      const t0 = now + 0.1 + Math.random() * 0.45;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1800 + Math.random() * 2400, t0);
      osc.frequency.exponentialRampToValueAtTime(600, t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.045, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    }
  }

  private stopNodes() {
    this.active = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.noiseSrc) {
      try { this.noiseSrc.stop(); } catch { /* already stopped */ }
      try { this.noiseSrc.disconnect(); } catch { /* ignore */ }
      this.noiseSrc = null;
    }
    if (this.master && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
        this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      } catch { /* ignore */ }
      const old = this.master;
      this.master = null;
      window.setTimeout(() => { try { old.disconnect(); } catch { /* ignore */ } }, 240);
    }
  }

  stop() {
    this.stopNodes();
  }

  dispose() {
    this.stopNodes();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/** Crisp, gentle crystal chimes for the New Year 3 · 2 · 1 · Happy New Year 2027! countdown reveal. */
export function playCountdownChime(step: 3 | 2 | 1 | 0) {
  const ctx = createAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = 0.12;
  master.connect(ctx.destination);

  const freqs = step === 0 ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [step === 3 ? 523.25 : step === 2 ? 587.33 : 659.25];
  freqs.forEach((f, idx) => {
    const t0 = now + idx * (step === 0 ? 0.045 : 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(step === 0 ? 0.22 : 0.26, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (step === 0 ? 1.8 : 0.65));
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + (step === 0 ? 1.9 : 0.7));
  });
  window.setTimeout(() => { ctx.close().catch(() => {}); }, 2200);
}
