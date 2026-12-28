// PokéPark Jirachi voice clips (`/audio/jirachi-voice.mp3`) with precomputed 50fps PCM amplitude envelopes
// for zero-latency, frame-accurate mouth lip-sync across every Jirachi scene.

const VOICE_URL = "/audio/jirachi-voice.mp3";
const BIN_SEC = 0.02; // 50 Hz envelope resolution (20ms bins)

/** Exact clip windows inside `/audio/jirachi-voice.mp3` (verified by PCM silence analysis). */
export const JIRACHI_VOICE_CLIPS = [
  { start: 0.16, duration: 1.56 }, // Playful multi-syllable phrase
  { start: 2.40, duration: 0.70 }, // Cute quick chirp
  { start: 4.28, duration: 1.10 }, // Cheerful melodic call
] as const;

type DecodedVoice = {
  buffer: AudioBuffer;
  /** Normalized 0..1 RMS amplitude per 20ms bin across the full audio buffer. */
  envelope: Float32Array;
};

let sharedCtx: AudioContext | null = null;
let decoded: DecodedVoice | null = null;
let loadingPromise: Promise<DecodedVoice | null> | null = null;
let unlockArmed = false;

// Single active playback slot so rapid pokes or dual canvases never stack overlapping Jirachi voices.
let activeSource: AudioBufferSourceNode | null = null;
let activeOwner: symbol | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  return sharedCtx;
}

function buildEnvelope(buf: AudioBuffer): Float32Array {
  const ch = buf.getChannelData(0);
  const win = Math.max(1, Math.floor(buf.sampleRate * BIN_SEC));
  const bins = Math.ceil(ch.length / win);
  const env = new Float32Array(bins);
  let peak = 1e-4;
  for (let b = 0; b < bins; b++) {
    const start = b * win;
    const end = Math.min(ch.length, start + win);
    let sum = 0;
    for (let i = start; i < end; i++) sum += ch[i] * ch[i];
    const rms = Math.sqrt(sum / Math.max(1, end - start));
    env[b] = rms;
    if (rms > peak) peak = rms;
  }
  // Normalize with gentle soft-knee boost so quiet consonant tails still articulate cleanly
  const inv = 1 / peak;
  for (let b = 0; b < bins; b++) {
    env[b] = Math.min(1, Math.pow(env[b] * inv, 0.72));
  }
  return env;
}

function preloadVoice(): Promise<DecodedVoice | null> {
  if (decoded) return Promise.resolve(decoded);
  if (loadingPromise) return loadingPromise;
  const ctx = getAudioContext();
  if (!ctx || typeof fetch === "undefined") return Promise.resolve(null);
  loadingPromise = fetch(VOICE_URL)
    .then(res => (res.ok ? res.arrayBuffer() : null))
    .then(arr => (arr ? ctx.decodeAudioData(arr) : null))
    .then(buffer => {
      if (!buffer) return null;
      decoded = { buffer, envelope: buildEnvelope(buffer) };
      return decoded;
    })
    .catch(() => null);
  return loadingPromise;
}

/** Arms Web Audio unlock on first user interaction and starts preloading Jirachi's voice buffer. */
export function armJirachiVoice() {
  if (typeof window === "undefined") return;
  void preloadVoice();
  if (unlockArmed) return;
  unlockArmed = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    void preloadVoice();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

export type JirachiVoiceHandle = {
  /** Triggers one of the 3 Jirachi voice clips (syncs exact lip-sync envelope even if audio is not yet unlocked). */
  speak(clipIndex: number, animTime: number, audible: boolean, volume?: number): void;
  /** Returns live 0..1 vocal amplitude + whether a syllable peak is rounded (:o) at the current animation frame. */
  sample(animTime: number): { talking: boolean; amp: number; roundPeak: boolean };
  /** Immediately stops this Jirachi's active voice playback (called on scene switch / dispose). */
  stop(): void;
};

/** Fallback synthetic syllable envelope used only during the brief moment before the MP3 finishes decoding. */
function fallbackAmplitude(elapsed: number, duration: number): number {
  if (elapsed < 0 || elapsed >= duration) return 0;
  const u = elapsed / Math.max(0.05, duration);
  const env = Math.sin(u * Math.PI);
  const syll = 0.55 + 0.45 * Math.sin(elapsed * 21);
  return Math.max(0, Math.min(1, env * syll));
}

export function createJirachiVoice(): JirachiVoiceHandle {
  armJirachiVoice();
  const owner = Symbol("jirachi-voice");

  let clipIdx = -1;
  let animStart = -99;
  let audioStart = -1;
  let playingAudio = false;

  let speakToken = 0;

  const stop = () => {
    speakToken++;
    if (activeOwner === owner && activeSource) {
      try { activeSource.stop(); } catch { /* already ended */ }
      try { activeSource.disconnect(); } catch { /* ignore */ }
      activeSource = null;
      activeOwner = null;
    }
    playingAudio = false;
    audioStart = -1;
  };

  const speak = (clipIndex: number, animTime: number, audible: boolean, volume = 0.62) => {
    const idx = ((clipIndex % JIRACHI_VOICE_CLIPS.length) + JIRACHI_VOICE_CLIPS.length) % JIRACHI_VOICE_CLIPS.length;
    const clip = JIRACHI_VOICE_CLIPS[idx];
    const token = ++speakToken;
    clipIdx = idx;
    animStart = animTime;
    playingAudio = false;
    audioStart = -1;

    if (!audible || typeof window === "undefined") return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const startPlayback = (voiceData: DecodedVoice | null) => {
      if (token !== speakToken || !voiceData || ctx.state !== "running") return;

      // Stop any previous Jirachi clip cleanly before starting the new one
      if (activeSource) {
        try { activeSource.stop(); } catch { /* ignore */ }
        try { activeSource.disconnect(); } catch { /* ignore */ }
        activeSource = null;
        activeOwner = null;
      }

      try {
        const src = ctx.createBufferSource();
        src.buffer = voiceData.buffer;
        // Tiny subtle pitch variation (±3.5%) keeps repeated visits feeling organic & cute
        src.playbackRate.value = 0.97 + Math.random() * 0.06;

        const gain = ctx.createGain();
        const now = ctx.currentTime;
        const dur = clip.duration / src.playbackRate.value;
        // Soft 12ms fade-in/out avoids any digital click at slice boundaries
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.012);
        gain.gain.setValueAtTime(volume, Math.max(now + 0.014, now + dur - 0.018));
        gain.gain.linearRampToValueAtTime(0.0001, now + dur);

        src.connect(gain).connect(ctx.destination);
        src.start(now, clip.start, clip.duration);
        activeSource = src;
        activeOwner = owner;
        audioStart = now;
        playingAudio = true;

        src.onended = () => {
          if (activeSource === src) {
            activeSource = null;
            activeOwner = null;
          }
          if (audioStart === now) {
            playingAudio = false;
          }
        };
      } catch {
        playingAudio = false;
      }
    };

    if (decoded && ctx.state === "running") {
      startPlayback(decoded);
      return;
    }

    const readyCtx = ctx.state === "suspended" ? ctx.resume().catch(() => {}) : Promise.resolve();
    void Promise.all([readyCtx, preloadVoice()]).then(([, voiceData]) => {
      startPlayback(voiceData);
    });
  };

  const sample = (animTime: number) => {
    if (clipIdx < 0) return { talking: false, amp: 0, roundPeak: false };
    const clip = JIRACHI_VOICE_CLIPS[clipIdx];

    // Prefer exact Web Audio hardware clock when sound is actively playing for zero-drift lip-sync!
    let elapsed = animTime - animStart;
    if (playingAudio && sharedCtx && audioStart >= 0) {
      elapsed = sharedCtx.currentTime - audioStart;
    }

    if (elapsed < 0 || elapsed > clip.duration + 0.04) {
      return { talking: false, amp: 0, roundPeak: false };
    }

    let amp = 0;
    let prevAmp = 0;
    if (decoded) {
      const absTime = clip.start + Math.min(clip.duration, elapsed);
      const exactBin = absTime / BIN_SEC;
      const b0 = Math.max(0, Math.min(decoded.envelope.length - 1, Math.floor(exactBin)));
      const b1 = Math.min(decoded.envelope.length - 1, b0 + 1);
      const frac = exactBin - b0;
      amp = decoded.envelope[b0] * (1 - frac) + decoded.envelope[b1] * frac;
      prevAmp = b0 > 0 ? decoded.envelope[b0 - 1] : amp;
    } else {
      amp = fallbackAmplitude(elapsed, clip.duration);
      prevAmp = fallbackAmplitude(elapsed - 0.02, clip.duration);
    }

    // Crisp bright vowel/chirp peak where amplitude rises sharply into a high peak -> cute round ":o"
    const roundPeak = amp > 0.68 && (amp - prevAmp) > -0.02 && ((Math.floor(elapsed / 0.14) + clipIdx) % 3 === 0);
    return { talking: true, amp, roundPeak };
  };

  return { speak, sample, stop };
}
