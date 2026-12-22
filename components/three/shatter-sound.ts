// Real studio-recorded acoustic glass-shatter sound effect (`/audio/glass-shatter.mp3`), preloaded into a Web Audio
// AudioBuffer for instant zero-latency playback synced to the broken-glass shader fracture wave.

const SHATTER_URL = "/audio/glass-shatter.mp3";

let sharedCtx: AudioContext | null = null;
let decodedBuffer: AudioBuffer | null = null;
let loadingPromise: Promise<AudioBuffer | null> | null = null;
let unlockArmed = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  return sharedCtx;
}

function preloadShatterBuffer(): Promise<AudioBuffer | null> {
  if (decodedBuffer) return Promise.resolve(decodedBuffer);
  if (loadingPromise) return loadingPromise;
  const ctx = getAudioContext();
  if (!ctx || typeof fetch === "undefined") return Promise.resolve(null);
  loadingPromise = fetch(SHATTER_URL)
    .then(res => (res.ok ? res.arrayBuffer() : null))
    .then(arr => (arr ? ctx.decodeAudioData(arr) : null))
    .then(buf => {
      if (buf) decodedBuffer = buf;
      return decodedBuffer;
    })
    .catch(() => null);
  return loadingPromise;
}

/** Preloads the real glass-shatter sample and unlocks Web Audio on the visitor's first interaction. */
export function armShatterAudio() {
  if (typeof window === "undefined" || unlockArmed) return;
  unlockArmed = true;
  void preloadShatterBuffer();
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    void preloadShatterBuffer();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

/** Plays the real acoustic glass-shatter recording synced with the visual fracture impact. */
export function playGlassShatterSound(volume = 0.72) {
  if (typeof window === "undefined") return;
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const fire = (buf: AudioBuffer | null) => {
      if (!buf || ctx.state !== "running") return false;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain).connect(ctx.destination);
      src.start(0);
      return true;
    };
    if (decodedBuffer) {
      if (fire(decodedBuffer)) return;
    } else {
      void preloadShatterBuffer().then(buf => { fire(buf); });
      return;
    }
  }
  // Fallback via HTMLAudioElement if Web Audio isn't running yet
  try {
    const el = new Audio(SHATTER_URL);
    el.volume = Math.min(1, Math.max(0, volume));
    el.play().catch(() => {});
  } catch {
    /* ignore autoplay block */
  }
}
