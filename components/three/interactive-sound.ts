// Procedural Web Audio sound synthesizer for Aphrodite's 12 interactive 3D gift toys.
// Zero external audio asset fetches — every chime, wax crack, petal pluck, vinyl waltz,
// water pour, and candle breath is synthesized cleanly on demand after user gesture unlock.

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let musicTimer: number | null = null;
let musicPlaying = false;
let musicMode: "vinyl" | "musicbox" = "vinyl";
let musicStep = 0;
let musicStartTime = 0;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function whiteNoise(ac: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  const len = ac.sampleRate * 1.5;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

/** Musical glass wind chime in D-major pentatonic so any swipe across prisms sounds harmonious. */
const CHIME_HZ = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51];
export function playPentatonicChime(index: number, strength = 1) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const f = CHIME_HZ[((index % CHIME_HZ.length) + CHIME_HZ.length) % CHIME_HZ.length];
  const vol = Math.min(0.18, 0.08 + strength * 0.07);
  for (const [mult, amp, decay] of [[1, 1.0, 1.85], [2.756, 0.34, 0.95], [5.404, 0.12, 0.42]] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f * mult, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol * amp, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(g).connect(ac.destination);
    osc.start(now);
    osc.stop(now + decay + 0.03);
  }
}

/** Delicate metallic charm tinkle when swiping a dangling ribbon charm. */
export function playCharmTinkle(pitch = 1) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  for (const [freq, delay] of [[1760 * pitch, 0], [2349.3 * pitch, 0.045]] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + delay);
    g.gain.setValueAtTime(0.0001, now + delay);
    g.gain.linearRampToValueAtTime(0.075, now + delay + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.55);
    osc.connect(g).connect(ac.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.58);
  }
}

/** Soft satin rustle + airy major-9th bloom chord when untying the ribbon bow. */
export function playRibbonUntie(opening: boolean) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = whiteNoise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(opening ? 900 : 1500, now);
  filter.frequency.exponentialRampToValueAtTime(opening ? 2400 : 750, now + 0.32);
  filter.Q.value = 1.8;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0.0001, now);
  ng.gain.linearRampToValueAtTime(0.06, now + 0.05);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
  src.connect(filter).connect(ng).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.38);

  const chord = opening ? [523.25, 659.25, 783.99, 987.77] : [783.99, 659.25, 523.25];
  chord.forEach((f, i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, now + i * 0.055);
    g.gain.setValueAtTime(0.0001, now + i * 0.055);
    g.gain.linearRampToValueAtTime(0.06, now + i * 0.055 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.95);
    osc.connect(g).connect(ac.destination);
    osc.start(now + i * 0.055);
    osc.stop(now + i * 0.055 + 1.0);
  });
}

/** Crisp dry wax-seal crack followed by a paper slide whisper. */
export function playWaxCrack() {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  // Crisp wax snap
  const snap = ac.createBufferSource();
  snap.buffer = whiteNoise(ac);
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1800;
  const sg = ac.createGain();
  sg.gain.setValueAtTime(0.16, now);
  sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
  snap.connect(hp).connect(sg).connect(ac.destination);
  snap.start(now);
  snap.stop(now + 0.065);
  // Paper slide
  const slide = ac.createBufferSource();
  slide.buffer = whiteNoise(ac);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1200, now + 0.07);
  bp.frequency.linearRampToValueAtTime(2200, now + 0.34);
  const pg = ac.createGain();
  pg.gain.setValueAtTime(0.0001, now + 0.07);
  pg.gain.linearRampToValueAtTime(0.045, now + 0.14);
  pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
  slide.connect(bp).connect(pg).connect(ac.destination);
  slide.start(now + 0.07);
  slide.stop(now + 0.4);
  playPentatonicChime(3, 0.7);
}

/** Gentle plucked harp note when plucking a petal with a secret note. */
export function playPetalPluck(step: number) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const notes = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77];
  const f = notes[step % notes.length];
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(f, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.09, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.8);
}

/** Cardstock flip whisper when inspecting/flipping an orbiting Polaroid. */
export function playPolaroidFlip() {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = whiteNoise(ac);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1600, now);
  bp.frequency.exponentialRampToValueAtTime(600, now + 0.12);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.09, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  src.connect(bp).connect(g).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.16);
}

/** Woody tap / rattle when shaking the mini keepsake gift box before it pops open. */
export function playBoxShake(tapCount: number) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(220 + tapCount * 85, now);
  osc.frequency.exponentialRampToValueAtTime(130 + tapCount * 40, now + 0.11);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.12, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

/** Celebratory pop + sparkling arpeggio when the mini gift box opens on tap 3. */
export function playBoxPop() {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const pop = ac.createOscillator();
  const pg = ac.createGain();
  pop.type = "sine";
  pop.frequency.setValueAtTime(180, now);
  pop.frequency.exponentialRampToValueAtTime(640, now + 0.08);
  pg.gain.setValueAtTime(0.14, now);
  pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  pop.connect(pg).connect(ac.destination);
  pop.start(now);
  pop.stop(now + 0.14);
  [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(f, now + 0.05 + i * 0.055);
    g.gain.setValueAtTime(0.0001, now + 0.05 + i * 0.055);
    g.gain.linearRampToValueAtTime(0.08, now + 0.065 + i * 0.055);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8 + i * 0.055);
    o.connect(g).connect(ac.destination);
    o.start(now + 0.05 + i * 0.055);
    o.stop(now + 0.85 + i * 0.055);
  });
}

/** Gentle breath whoosh + wish sparkle when blowing out a candle, sparkler, or wish dandelion. */
export function playBlowWhoosh() {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = whiteNoise(ac);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(950, now);
  lp.frequency.exponentialRampToValueAtTime(260, now + 0.42);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.11, now + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
  src.connect(lp).connect(g).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.48);
  setTimeout(() => playPentatonicChime(5, 0.9), 140);
  setTimeout(() => playPentatonicChime(6, 0.7), 260);
}

/** Soft water trickle droplet tick while watering buds to bloom. */
export function playWaterDrop(progress: number) {
  const ac = audio();
  if (!ac || ac.state !== "running") return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  const base = 520 + progress * 480 + Math.random() * 140;
  osc.type = "sine";
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.065);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.045, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

/* ---------- Spinning Mini Vinyl / Music Box Waltz Synthesizer ---------- */

// Tender 3/4 waltz melody (D major / B minor) for the interactive mini vinyl & music box.
const WALTZ_MELODY = [
  587.33, 739.99, 880.0, 1174.66, 987.77, 880.0,
  739.99, 659.25, 587.33, 659.25, 739.99, 880.0,
  987.77, 880.0, 739.99, 659.25, 587.33, 493.88,
  587.33, 739.99, 880.0, 739.99, 659.25, 587.33,
];
const WALTZ_BASS = [293.66, 293.66, 293.66, 246.94, 246.94, 246.94, 196.0, 196.0, 196.0, 220.0, 220.0, 220.0];
const STEP_MS = 460;

function tickMusicStep() {
  const ac = audio();
  if (!ac || ac.state !== "running" || !musicPlaying) return;
  const now = ac.currentTime;
  const idx = musicStep++;
  const mel = WALTZ_MELODY[idx % WALTZ_MELODY.length];
  const bass = WALTZ_BASS[Math.floor(idx / 2) % WALTZ_BASS.length];

  // Lead voice (celesta/music-box bell OR warm Rhodes-vinyl electric piano)
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = musicMode === "musicbox" ? "sine" : "triangle";
  osc.frequency.setValueAtTime(musicMode === "musicbox" ? mel * 2 : mel, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(musicMode === "musicbox" ? 0.055 : 0.05, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, now + (musicMode === "musicbox" ? 0.85 : 0.62));
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.9);

  // Soft harmonic shimmer / warm bass accompaniment every downbeat
  if (idx % 3 === 0) {
    const bOsc = ac.createOscillator();
    const bg = ac.createGain();
    bOsc.type = "sine";
    bOsc.frequency.setValueAtTime(bass, now);
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.042, now + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    bOsc.connect(bg).connect(ac.destination);
    bOsc.start(now);
    bOsc.stop(now + 1.2);
  }
}

export function setVinylMusicPlaying(on: boolean, mode: "vinyl" | "musicbox" = "vinyl") {
  musicMode = mode;
  if (on === musicPlaying) return;
  musicPlaying = on;
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (on && typeof window !== "undefined") {
    audio();
    musicStartTime = performance.now();
    tickMusicStep();
    musicTimer = window.setInterval(tickMusicStep, STEP_MS);
  }
}

export function stopInteractiveAudio() {
  setVinylMusicPlaying(false);
}

/** Returns a smooth [0..1] beat pulse synced to the spinning vinyl / music box tempo. */
export function interactiveBeatPulse(): number {
  if (!musicPlaying || typeof performance === "undefined") return 0;
  const phase = ((performance.now() - musicStartTime) % STEP_MS) / STEP_MS;
  return Math.pow(Math.max(0, 1 - phase * 1.45), 2);
}
