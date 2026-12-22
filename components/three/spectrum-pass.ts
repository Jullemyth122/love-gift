// Camera-locked 4-slice Multi-Spectrum Quadrant Pipelines & 20 Individual Artistic Shader Looks
// Ported faithfully from CreativeWeb SceneGraph2_1 through SceneGraph2_5 and tuned for Aphrodite's 3D flowers & worlds:
//   1. Futuristic 4-Horizontal-Slice (SceneGraph2_1): Holographic Prism / Quantum Plasma / Solar Singularity / Cyber Glitch
//   2. Japanese Byōbu 4-Vertical-Slice (SceneGraph2_2): Sumi-e / Kintsugi / Torii Vermilion / Aizome & Sakura Ukiyo-e
//   3. Slanted Comic / Anime 4-Panel (SceneGraph2_3): Spider-Verse CMYK / Shōnen Manga Speedlines / Sakuga Cel / Kirby Krackle
//   4. Diagonal X-Slice 4-Girly Aesthetic (SceneGraph2_4): Rose Quartz Glitter / Y2K Barbiecore / Fairycore / Coquette Satin
//   5. Chaotic Aurora 4-Vertical-Slice (SceneGraph2_5): Liquid Aurora Melt / Shattered Prism / Light-Pillar Smear / Plasma Shockwave
// Plus every single one of the 20 looks available individually full-screen, and keys 1-4 / 0 to solo any quadrant slice!
import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { SpectrumMode } from "@/lib/flower-spec";

export const SPECTRUM_MODE_VALUE: Record<SpectrumMode, number> = {
  // 5 camera-locked 4-slice quadrant suites
  futuristic: 1,
  byobu: 2,
  comic: 3,
  girly: 4,
  chaotic: 5,
  // 20 individual full-screen looks (10..29 -> suite*4 + slice)
  holoPrism: 10,
  quantumPlasma: 11,
  solarGold: 12,
  cyberGlitch: 13,
  sumie: 14,
  kintsugi: 15,
  vermilion: 16,
  ukiyoe: 17,
  spiderverse: 18,
  manga: 19,
  sakuga: 20,
  kirby: 21,
  roseQuartz: 22,
  barbiecore: 23,
  fairycore: 24,
  coquette: 25,
  liquidAurora: 26,
  prismShards: 27,
  lightPillar: 28,
  plasmaShock: 29,
};

const SpectrumShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1024, 1024) },
    pixelRatio: { value: 1 },
    time: { value: 0 },
    spectrumMode: { value: 0 },
    soloSlice: { value: -1 },
    night: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float pixelRatio;
    uniform float time;
    uniform float spectrumMode;
    uniform float soloSlice;
    uniform float night;
    varying vec2 vUv;

    // Fast clean 3D value noise & 3-octave FBM (compact GLSL equivalent of mx_noise_float / mx_fractal_noise_float)
    float hash31(vec3 p) {
      p = fract(p * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yxz + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float noise3(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
      float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
      float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
      float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
      float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
      float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
      float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
      float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
      float nx00 = mix(n000, n100, f.x);
      float nx10 = mix(n010, n110, f.x);
      float nx01 = mix(n001, n101, f.x);
      float nx11 = mix(n011, n111, f.x);
      float nxy0 = mix(nx00, nx10, f.y);
      float nxy1 = mix(nx01, nx11, f.y);
      return mix(nxy0, nxy1, f.z) * 2.0 - 1.0;
    }

    float fbm3(vec3 p) {
      float v = 0.0;
      float a = 0.52;
      for (int i = 0; i < 3; i++) {
        v += a * noise3(p);
        p = p * 2.03 + vec3(13.1, 7.7, 5.3);
        a *= 0.5;
      }
      return v;
    }

    // Sample tDiffuse using top-down suv coordinates (y=0 top -> y=1 bottom, matching WebGPU screenUV!)
    vec3 sampleScene(vec2 suv) {
      vec2 glUv = vec2(clamp(suv.x, 0.001, 0.999), clamp(1.0 - suv.y, 0.001, 0.999));
      return texture2D(tDiffuse, glUv).rgb;
    }

    float lumaOf(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    // Flower-aware contrast energy curve:
    // Keeps empty night/studio backgrounds deep & dramatic (like SceneGraph2_1–2_5's dark void or Washi/Manga paper)
    // while making every 3D flower petal, dandelion filament, leaf, and character glow across the full spectrum ramp!
    float evalGraded(vec2 suv, out float edgeAmt, out vec3 rawCol) {
      vec2 stepUv = (1.35 * max(pixelRatio, 1.0)) / max(resolution, vec2(1.0));
      rawCol = sampleScene(suv);
      vec3 cR = sampleScene(suv + vec2(stepUv.x, 0.0));
      vec3 cL = sampleScene(suv - vec2(stepUv.x, 0.0));
      vec3 cU = sampleScene(suv - vec2(0.0, stepUv.y));
      vec3 cD = sampleScene(suv + vec2(0.0, stepUv.y));

      edgeAmt = clamp((length(cR - cL) + length(cU - cD)) * 0.82, 0.0, 1.0);
      float lum = lumaOf(rawCol);
      float chroma = max(rawCol.r, max(rawCol.g, rawCol.b)) - min(rawCol.r, min(rawCol.g, rawCol.b));

      // Detect smooth empty background/sky vs detailed 3D flower petals/leaves/characters:
      // Smooth sky gradients & studio walls have low edge detail + low chroma; flowers have crisp edges, high chroma, or bright speculars!
      float skyQuiet = (1.0 - smoothstep(0.025, 0.14, edgeAmt)) * (1.0 - smoothstep(0.10, 0.30, chroma));

      // Night/aurora/dark scenes: crush hazy mid-bright night sky into deep void so flowers & moon/aurora highlights pop!
      float nightCore = pow(smoothstep(0.22, 0.96, lum), 1.35) * 1.15 + chroma * 0.72 + edgeAmt * 0.68;
      float nightEnergy = mix(nightCore, nightCore * 0.24, skyQuiet * (1.0 - smoothstep(0.72, 0.94, lum)));

      // Daylight/studio scenes: keep flat bright studio wall / sky clean near 0 so Sumi-e/Manga paper stays pure and flowers pop!
      float flatBrightBg = smoothstep(0.52, 0.82, lum) * skyQuiet;
      float dayCore = (1.0 - lum) * 0.45 + pow(smoothstep(0.28, 0.95, lum), 1.4) * 0.48 + chroma * 1.05 + edgeAmt * 0.74;
      float dayEnergy = mix(dayCore, 0.02, flatBrightBg * 0.96);

      float baseE = mix(dayEnergy, nightEnergy, step(0.5, night));
      float lift = (baseE / (baseE + 0.46)) * 1.62;
      return pow(clamp(smoothstep(0.015, 1.24, lift), 0.0001, 1.8), 0.95);
    }

    // =========================================================================
    // SUITE 1 (SceneGraph2_1): FUTURISTIC MULTI-SPECTRUM (Looks 0..3)
    // =========================================================================
    vec3 lookHoloPrism(vec2 suv, float graded, vec2 px) {
      float holoPhase = graded * 4.2 + suv.x * 2.5 - time * 0.8;
      float prismR = sin(holoPhase) * 0.5 + 0.5;
      float prismG = sin(holoPhase + 2.094) * 0.5 + 0.5;
      float prismB = sin(holoPhase + 4.188) * 0.5 + 0.5;
      float holoScan = sin(px.y * 0.65 - time * 8.0) * 0.1 + 0.95;
      vec3 prismColor = vec3(prismR * 0.95 + 0.15, prismG * 0.75 + 0.15, prismB * 1.1 + 0.25);
      return (mix(vec3(0.027, 0.008, 0.078), prismColor * (graded * 1.45), smoothstep(0.02, 0.85, graded))
        + vec3(pow(graded, 2.4) * 0.75)) * holoScan;
    }

    vec3 lookQuantumPlasma(vec2 suv, float graded) {
      float sweepWave = pow(sin(suv.x * 14.0 - time * 3.2) * 0.5 + 0.5, 3.0);
      float qVal = clamp(graded * (sweepWave * 0.35 + 0.95), 0.0, 1.6);
      vec3 qMix1 = mix(vec3(0.004, 0.024, 0.071), vec3(0.0, 0.22, 1.0), smoothstep(0.02, 0.28, qVal));
      vec3 qMix2 = mix(qMix1, vec3(0.0, 0.941, 1.0), smoothstep(0.28, 0.72, qVal));
      return mix(qMix2, vec3(0.91, 1.0, 1.0), smoothstep(0.72, 1.25, qVal));
    }

    vec3 lookSolarGold(vec2 suv, float graded) {
      vec2 fromCenter = suv - vec2(0.5, 0.5);
      float radialDist = max(length(fromCenter), 0.001);
      vec2 caShift = (fromCenter / radialDist) * (radialDist * 0.0085);
      float rCA = lumaOf(sampleScene(suv + caShift));
      float bCA = lumaOf(sampleScene(suv - caShift));
      float solarTone = clamp(graded * 1.05 + abs(rCA - bCA) * 0.35, 0.0, 1.6);
      vec3 sMix1 = mix(vec3(0.051, 0.008, 0.0), vec3(0.722, 0.114, 0.075), smoothstep(0.02, 0.3, solarTone));
      vec3 sMix2 = mix(sMix1, vec3(1.0, 0.667, 0.0), smoothstep(0.3, 0.75, solarTone));
      vec3 solarBase = mix(sMix2, vec3(1.0, 0.965, 0.839), smoothstep(0.75, 1.25, solarTone));
      return solarBase + vec3(abs(rCA - bCA) * 0.55, 0.0, abs(bCA - rCA) * 0.42);
    }

    vec3 lookCyberGlitch(vec2 suv, float graded, vec2 px) {
      float glitchBand = floor(suv.y * 45.0 + time * 3.5);
      float glitchJitter = noise3(vec3(glitchBand, time * 6.0, 1.0));
      float glitchOffset = step(0.68, abs(glitchJitter)) * glitchJitter * 0.025;
      vec2 glitchUV = vec2(clamp(suv.x + glitchOffset, 0.001, 0.999), suv.y);
      float gLuma = lumaOf(sampleScene(glitchUV));
      float gTone = clamp(mix(graded, (gLuma / (gLuma + 0.45)) * 1.6, step(0.68, abs(glitchJitter)) * 0.65), 0.0, 1.5);
      vec3 gMix1 = mix(vec3(0.035, 0.0, 0.071), vec3(1.0, 0.0, 0.498), smoothstep(0.02, 0.35, gTone));
      vec3 gMix2 = mix(gMix1, vec3(0.0, 1.0, 0.667), smoothstep(0.35, 0.78, gTone));
      float fineGrain = noise3(vec3(px * 0.35, time * 12.0)) * 0.045;
      return mix(gMix2, vec3(0.941, 1.0, 0.973), smoothstep(0.78, 1.25, gTone)) + fineGrain * smoothstep(0.05, 0.4, gTone);
    }

    // =========================================================================
    // SUITE 2 (SceneGraph2_2): JAPANESE BYŌBU FOLDING SCREEN (Looks 4..7)
    // =========================================================================
    vec3 lookSumie(float graded, float edgeAmt, vec2 px) {
      float washiFiber = fbm3(vec3(px * 0.018, 1.5)) * 0.045 + noise3(vec3(px * 0.14, 3.2)) * 0.025;
      vec3 washiPaper = vec3(0.941, 0.906, 0.835) + vec3(washiFiber);
      vec3 sumiMid = vec3(0.29, 0.275, 0.259);
      vec3 sumiInk = vec3(0.067, 0.063, 0.063);
      float inkDensity = pow(clamp(graded + edgeAmt * 0.35, 0.0, 1.25), 0.85);
      vec3 inkMix1 = mix(washiPaper, sumiMid, smoothstep(0.06, 0.44, inkDensity));
      return mix(inkMix1, sumiInk, smoothstep(0.40, 0.92, inkDensity));
    }

    vec3 lookKintsugi(float graded, float edgeAmt, vec2 px) {
      float goldShimmer = sin(px.x * 0.08 + px.y * 0.05 - time * 2.5) * 0.14 + 0.94;
      float kVal = clamp((graded + edgeAmt * 0.25) * goldShimmer, 0.0, 1.6);
      vec3 kMix1 = mix(vec3(0.027, 0.024, 0.024), vec3(0.431, 0.278, 0.063), smoothstep(0.02, 0.28, kVal));
      vec3 kMix2 = mix(kMix1, vec3(0.949, 0.718, 0.22), smoothstep(0.28, 0.72, kVal));
      return mix(kMix2, vec3(1.0, 0.965, 0.82), smoothstep(0.72, 1.25, kVal));
    }

    vec3 lookVermilion(float graded, vec2 px) {
      float woodGrain = noise3(vec3(px.x * 0.02, px.y * 0.18, time * 0.2)) * 0.04;
      float vVal = clamp(graded + woodGrain * smoothstep(0.05, 0.5, graded), 0.0, 1.6);
      vec3 vMix1 = mix(vec3(0.035, 0.012, 0.016), vec3(0.478, 0.047, 0.071), smoothstep(0.02, 0.3, vVal));
      vec3 vMix2 = mix(vMix1, vec3(0.902, 0.196, 0.118), smoothstep(0.3, 0.75, vVal));
      return mix(vMix2, vec3(1.0, 0.91, 0.839), smoothstep(0.75, 1.28, vVal));
    }

    vec3 lookUkiyoe(float graded) {
      float banded = floor(graded * 7.0) / 7.0;
      float aVal = clamp(mix(graded, banded, 0.35), 0.0, 1.5);
      vec3 aMix1 = mix(vec3(0.02, 0.051, 0.122), vec3(0.086, 0.239, 0.451), smoothstep(0.02, 0.28, aVal));
      vec3 aMix2 = mix(aMix1, vec3(0.298, 0.588, 0.722), smoothstep(0.28, 0.58, aVal));
      vec3 aMix3 = mix(aMix2, vec3(1.0, 0.792, 0.831), smoothstep(0.58, 0.92, aVal));
      return mix(aMix3, vec3(1.0, 0.973, 0.961), smoothstep(0.92, 1.3, aVal));
    }

    // =========================================================================
    // SUITE 3 (SceneGraph2_3): SLANTED COMIC / ANIME MULTI-STYLE (Looks 8..11)
    // =========================================================================
    vec3 lookSpiderverse(vec2 suv, float graded, vec2 px) {
      vec2 cOffset = vec2(0.0045, -0.003);
      vec2 mOffset = vec2(-0.0045, 0.003);
      float lumaC = lumaOf(sampleScene(suv + cOffset));
      float lumaM = lumaOf(sampleScene(suv + mOffset));
      float toneC = clamp(mix(graded, (lumaC / (lumaC + 0.45)) * 1.55, 0.55), 0.0, 1.4);
      float toneM = clamp(mix(graded, (lumaM / (lumaM + 0.45)) * 1.55, 0.55), 0.0, 1.4);

      vec2 rotPx = vec2(px.x * 0.866 - px.y * 0.5, px.x * 0.5 + px.y * 0.866);
      float dotScale = 6.5 * max(pixelRatio, 1.0);
      vec2 dotCell = fract(rotPx / dotScale) - 0.5;
      float dotDist = length(dotCell);
      float dotRadius = clamp(graded * 0.48, 0.0, 0.48);
      float halftoneMask = 1.0 - smoothstep(dotRadius - 0.05, dotRadius + 0.05, dotDist);

      vec3 svBg = vec3(0.043, 0.02, 0.094);
      float celStep = floor(graded * 4.0) / 4.0;
      vec3 svPop = mix(svBg, vec3(1.0, 0.0, 0.431), smoothstep(0.05, 0.35, toneM))
        + vec3(0.0, 0.961, 1.0) * (smoothstep(0.18, 0.65, toneC) * 0.75)
        + vec3(1.0, 0.902, 0.0) * (smoothstep(0.55, 0.95, celStep) * 0.7);
      return mix(svBg, svPop, clamp(halftoneMask * 0.8 + smoothstep(0.65, 0.9, graded), 0.0, 1.0))
        + vec3(1.0) * (smoothstep(0.95, 1.35, graded) * 0.85);
    }

    vec3 lookManga(vec2 suv, float graded, float edgeAmt, vec2 px) {
      vec2 fromCenter = suv - vec2(0.5, 0.5);
      float radialDist = max(length(fromCenter), 0.001);
      float radialAngle = atan(fromCenter.y, fromCenter.x);
      float speedNoise = noise3(vec3(cos(radialAngle) * 18.0, sin(radialAngle) * 18.0, floor(time * 12.0) * 0.35));
      float speedSpikes = step(0.42, speedNoise) * smoothstep(0.24, 0.48, radialDist);

      vec2 toneCell = fract(px / (4.2 * max(pixelRatio, 1.0))) - 0.5;
      float screenTone = step(0.32, length(toneCell));

      vec3 mangaPaper = vec3(0.961, 0.949, 0.922);
      vec3 mangaInk = vec3(0.035, 0.035, 0.051);
      float g = graded + edgeAmt * 0.32;
      float inkCore = step(0.52, g);
      float inkMid = step(0.16, g) * (1.0 - inkCore) * (1.0 - screenTone);
      float inkTotal = max(max(inkCore, inkMid), speedSpikes * 0.82);
      float impactWhite = step(1.08, graded);
      return mix(mangaPaper, mangaInk, inkTotal * (1.0 - impactWhite));
    }

    vec3 lookSakuga(float graded, vec3 rawCol) {
      float celLuma = floor(graded * 4.5) / 4.5;
      vec3 aBand1 = mix(vec3(0.043, 0.02, 0.114), vec3(0.851, 0.016, 0.239), step(0.12, celLuma));
      vec3 aBand2 = mix(aBand1, vec3(1.0, 0.42, 0.0), step(0.38, celLuma));
      vec3 aBand3 = mix(aBand2, vec3(1.0, 0.941, 0.486), step(0.68, celLuma));
      vec3 aBand4 = mix(aBand3, vec3(1.0), step(0.95, graded));
      return aBand4 + rawCol * vec3(0.55, 0.22, 0.10) * smoothstep(0.4, 1.0, graded);
    }

    vec3 lookKirby(float graded, vec2 px) {
      float kCel = floor(graded * 5.0) / 5.0;
      vec3 kBase1 = mix(vec3(0.047, 0.012, 0.141), vec3(0.086, 0.322, 1.0), smoothstep(0.04, 0.3, kCel));
      vec3 kBase2 = mix(kBase1, vec3(1.0, 0.118, 0.478), smoothstep(0.3, 0.62, kCel));
      vec3 kBase3 = mix(kBase2, vec3(1.0, 0.882, 0.098), smoothstep(0.62, 0.92, kCel));
      vec3 kComicColor = mix(kBase3, vec3(1.0, 0.992, 0.941), smoothstep(0.92, 1.3, graded));

      vec2 krackleGrid = px / (11.0 * max(pixelRatio, 1.0));
      vec2 cellId = floor(krackleGrid);
      vec2 cellLocal = fract(krackleGrid) - 0.5;
      float steppedTime = floor(time * 10.0) * 0.15;
      float jitterX = noise3(vec3(cellId, steppedTime)) * 0.28;
      float jitterY = noise3(vec3(cellId + vec2(17.3, 9.1), steppedTime)) * 0.28;
      float krackleSize = (noise3(vec3(cellId * 0.65, steppedTime + 4.2)) * 0.5 + 0.5) * 0.44;
      float krackleDist = length(cellLocal - vec2(jitterX, jitterY));
      float isBlackBlob = 1.0 - smoothstep(krackleSize - 0.04, krackleSize + 0.04, krackleDist);
      float auraZone = smoothstep(0.12, 0.32, graded) * (1.0 - smoothstep(0.75, 1.05, graded));
      float krackleMask = isBlackBlob * step(0.25, auraZone);
      return mix(kComicColor, vec3(0.016, 0.008, 0.031), krackleMask);
    }

    // =========================================================================
    // SUITE 4 (SceneGraph2_4): DIAGONAL X-SLICE GIRLY AESTHETIC (Looks 12..15)
    // =========================================================================
    vec3 lookRoseQuartz(float graded, vec2 px) {
      vec2 glitterGrid = floor(px / (3.0 * max(pixelRatio, 1.0)));
      float glitterNoise = noise3(vec3(glitterGrid * 0.85, floor(time * 6.0) * 0.4));
      float sparkle = smoothstep(0.58, 0.88, glitterNoise) * smoothstep(0.08, 0.55, graded);
      vec3 rq1 = mix(vec3(0.086, 0.027, 0.067), vec3(0.71, 0.325, 0.486), smoothstep(0.02, 0.3, graded));
      vec3 rq2 = mix(rq1, vec3(1.0, 0.651, 0.788), smoothstep(0.3, 0.72, graded));
      return mix(rq2, vec3(1.0, 0.949, 0.973), smoothstep(0.72, 1.22, graded)) + vec3(sparkle * 1.35);
    }

    vec3 lookBarbiecore(vec2 suv, float graded) {
      float glossWave = sin(suv.x * 12.0 + suv.y * 8.0 - time * 2.8) * 0.14 + 0.95;
      float y2kVal = clamp(graded * glossWave, 0.0, 1.6);
      vec3 b1 = mix(vec3(0.09, 0.008, 0.078), vec3(1.0, 0.0, 0.498), smoothstep(0.02, 0.28, y2kVal));
      vec3 b2 = mix(b1, vec3(1.0, 0.467, 0.784), smoothstep(0.28, 0.68, y2kVal));
      return mix(b2, vec3(1.0, 0.941, 0.98), smoothstep(0.68, 1.18, y2kVal));
    }

    vec3 lookFairycore(vec2 suv, float graded) {
      float fairyShift = sin(graded * 3.5 + suv.x * 4.0 - time * 1.2) * 0.5 + 0.5;
      vec3 fMidTint = mix(vec3(0.847, 0.659, 1.0), vec3(0.608, 0.965, 1.0), fairyShift * 0.65);
      vec3 f1 = mix(vec3(0.051, 0.031, 0.11), vec3(0.486, 0.424, 1.0), smoothstep(0.02, 0.3, graded));
      vec3 f2 = mix(f1, fMidTint, smoothstep(0.3, 0.75, graded));
      return mix(f2, vec3(0.973, 0.961, 1.0), smoothstep(0.75, 1.25, graded));
    }

    vec3 lookCoquette(float graded, vec2 px) {
      float satinShimmer = noise3(vec3(px * 0.04, time * 0.8)) * 0.1 + 0.95;
      float cVal = clamp(graded * satinShimmer, 0.0, 1.6);
      vec3 c1 = mix(vec3(0.102, 0.039, 0.047), vec3(0.831, 0.463, 0.416), smoothstep(0.02, 0.3, cVal));
      vec3 c2 = mix(c1, vec3(1.0, 0.749, 0.639), smoothstep(0.3, 0.72, cVal));
      return mix(c2, vec3(1.0, 0.961, 0.922), smoothstep(0.72, 1.22, cVal));
    }

    // =========================================================================
    // SUITE 5 (SceneGraph2_5): CHAOTIC AURORA 4-SLICE (Looks 16..19)
    // =========================================================================
    vec3 lookLiquidAurora(vec2 suv, float graded) {
      vec3 meltCoord = vec3(suv.x * 10.0, suv.y * 4.5 - time * 0.6, time * 0.25);
      float meltX = fbm3(meltCoord) * 0.035;
      float meltY = fbm3(meltCoord + vec3(11.3, 4.7, 2.1)) * 0.055;
      float s1Luma = lumaOf(sampleScene(suv + vec2(meltX, meltY)));
      float s1Energy = mix(graded, (s1Luma / (s1Luma + 0.45)) * 1.6, 0.65);

      float curtainWave = sin(suv.x * 36.0 + meltX * 45.0 + time * 1.8) * 0.5 + 0.5;
      float curtainRibbons = abs(fbm3(vec3(suv.x * 18.0 + meltX * 12.0, suv.y * 2.2 - time * 0.45, time * 0.2))) * 2.2;
      float ribbonMask = pow(clamp(1.0 - curtainRibbons, 0.0001, 1.0), 2.6) * (curtainWave * 0.6 + 0.4);
      vec3 curtainCol = mix(vec3(0.0, 1.0, 0.667), mix(vec3(0.0, 0.784, 1.0), vec3(0.541, 0.169, 0.886), suv.y), smoothstep(0.15, 0.85, suv.y));
      return curtainCol * (ribbonMask * 0.55 + s1Energy * 1.18) + vec3(pow(s1Energy, 2.2) * 0.72);
    }

    vec3 lookPrismShards(vec2 suv, float graded) {
      vec2 shardUV = vec2(suv.x * 14.0 + suv.y * 5.0, suv.y * 10.0 - suv.x * 4.0);
      vec2 shardId = floor(shardUV);
      vec2 shardLocal = fract(shardUV);
      float st = floor(time * 2.0) * 0.15;
      float rx = noise3(vec3(shardId, st)) * 0.045;
      float ry = noise3(vec3(shardId + vec2(19.1, 7.3), st)) * 0.045;
      vec2 shardOffset = vec2(rx, ry);

      float rVal = lumaOf(sampleScene(suv + shardOffset * 1.35));
      float gVal = lumaOf(sampleScene(suv + shardOffset));
      float bVal = lumaOf(sampleScene(suv + shardOffset * 0.65));

      float edgeX = min(shardLocal.x, 1.0 - shardLocal.x);
      float edgeY = min(shardLocal.y, 1.0 - shardLocal.y);
      float fracture = 1.0 - smoothstep(0.0, 0.045, min(edgeX, edgeY));

      vec3 prismCol = vec3(
        mix(graded, (rVal / (rVal + 0.4)) * 1.75, 0.72),
        mix(graded, (gVal / (gVal + 0.4)) * 1.65, 0.72),
        mix(graded, (bVal / (bVal + 0.4)) * 1.95, 0.72)
      );
      vec3 shardGlow = mix(vec3(0.0, 0.961, 1.0), vec3(1.0, 0.165, 0.522), fract(rx * 18.0 + time * 0.5));
      return prismCol + shardGlow * (fracture * 0.45);
    }

    vec3 lookLightPillar(vec2 suv, float graded) {
      float tearRow = floor(suv.y * 32.0 + time * 4.0);
      float tearNoise = noise3(vec3(tearRow, time * 5.0, 3.1));
      float tearShift = step(0.62, abs(tearNoise)) * tearNoise * 0.045;
      float streakAmp = abs(noise3(vec3(suv.x * 28.0, time * 0.6, 7.7))) * 0.08 + 0.02;
      vec2 baseUV = vec2(clamp(suv.x + tearShift, 0.001, 0.999), suv.y);

      vec3 t0 = sampleScene(baseUV);
      vec3 t1 = sampleScene(baseUV + vec2(0.0, streakAmp * 0.4));
      vec3 t2 = sampleScene(baseUV + vec2(0.0, streakAmp * 0.9));
      vec3 t3 = sampleScene(baseUV - vec2(0.0, streakAmp * 0.4));
      vec3 t4 = sampleScene(baseUV - vec2(0.0, streakAmp * 0.9));
      vec3 smeared = max(t0, max(max(t1 * 0.85, t2 * 0.65), max(t3 * 0.85, t4 * 0.65)));
      float s3Luma = lumaOf(smeared);
      float s3Tone = clamp(mix(graded, (s3Luma / (s3Luma + 0.42)) * 1.65, 0.72), 0.0, 1.6);

      vec3 pMix1 = mix(vec3(0.016, 0.008, 0.071), vec3(0.0, 1.0, 0.733), smoothstep(0.04, 0.42, s3Tone));
      vec3 pMix2 = mix(pMix1, vec3(1.0, 0.816, 0.0), smoothstep(0.42, 0.85, s3Tone));
      return mix(pMix2, vec3(1.0), smoothstep(0.85, 1.35, s3Tone));
    }

    vec3 lookPlasmaShock(vec2 suv, float graded, vec2 center) {
      vec2 toCenter = suv - center;
      float distC = max(length(toCenter), 0.001);
      vec2 dirC = toCenter / distC;
      float shockWave = sin(distC * 48.0 - time * 6.5) * noise3(vec3(suv * 10.0, time * 1.5)) * 0.026;
      float s4Luma = lumaOf(sampleScene(suv + dirC * shockWave));
      float s4Tone = mix(graded, (s4Luma / (s4Luma + 0.45)) * 1.65, 0.65);

      float interference = sin(s4Tone * 22.0 - time * 4.5 + distC * 18.0) * 0.5 + 0.5;
      float sharpContour = smoothstep(0.68, 0.96, interference) * smoothstep(0.05, 0.35, s4Tone);
      vec3 mBase = mix(vec3(0.039, 0.004, 0.094), vec3(1.0, 0.0, 0.6), smoothstep(0.03, 0.45, s4Tone));
      vec3 mGlow = mix(mBase, vec3(0.0, 0.898, 1.0), sharpContour);
      return mix(mGlow, vec3(1.0, 0.961, 1.0), smoothstep(0.9, 1.4, s4Tone));
    }

    // Dispatch one of the 20 individual aesthetic looks (0..19) cleanly per pixel
    vec3 evalLook(float lookIdx, vec2 suv, float graded, float edgeAmt, vec3 rawCol, vec2 px, vec2 shockCenter) {
      if (lookIdx < 3.5) {
        if (lookIdx < 0.5) return lookHoloPrism(suv, graded, px);
        if (lookIdx < 1.5) return lookQuantumPlasma(suv, graded);
        if (lookIdx < 2.5) return lookSolarGold(suv, graded);
        return lookCyberGlitch(suv, graded, px);
      }
      if (lookIdx < 7.5) {
        if (lookIdx < 4.5) return lookSumie(graded, edgeAmt, px);
        if (lookIdx < 5.5) return lookKintsugi(graded, edgeAmt, px);
        if (lookIdx < 6.5) return lookVermilion(graded, px);
        return lookUkiyoe(graded);
      }
      if (lookIdx < 11.5) {
        if (lookIdx < 8.5) return lookSpiderverse(suv, graded, px);
        if (lookIdx < 9.5) return lookManga(suv, graded, edgeAmt, px);
        if (lookIdx < 10.5) return lookSakuga(graded, rawCol);
        return lookKirby(graded, px);
      }
      if (lookIdx < 15.5) {
        if (lookIdx < 12.5) return lookRoseQuartz(graded, px);
        if (lookIdx < 13.5) return lookBarbiecore(suv, graded);
        if (lookIdx < 14.5) return lookFairycore(suv, graded);
        return lookCoquette(graded, px);
      }
      if (lookIdx < 16.5) return lookLiquidAurora(suv, graded);
      if (lookIdx < 17.5) return lookPrismShards(suv, graded);
      if (lookIdx < 18.5) return lookLightPillar(suv, graded);
      return lookPlasmaShock(suv, graded, shockCenter);
    }

    void main() {
      vec2 suv = vec2(vUv.x, 1.0 - vUv.y);
      vec2 px = suv * resolution;
      float pr = max(pixelRatio, 1.0);
      float edgeAmt;
      vec3 rawCol;
      float graded = evalGraded(suv, edgeAmt, rawCol);

      // Individual full-screen look (spectrumMode 10..29 -> look 0..19)
      if (spectrumMode >= 9.5) {
        float lookIdx = spectrumMode - 10.0;
        vec3 col = evalLook(lookIdx, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        return;
      }

      // 4-Slice Quadrant Suites (1..5), with optional keyboard solo (1..4)
      float suiteIdx = floor(spectrumMode + 0.5) - 1.0; // 0..4
      if (soloSlice >= -0.5) {
        vec3 col = evalLook(suiteIdx * 4.0 + soloSlice, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        return;
      }

      float sliceId = 0.0;
      vec3 col = vec3(0.0);

      if (spectrumMode < 1.5) {
        // 1. Futuristic 4-Horizontal-Slice (SceneGraph2_1) + glowing horizontal laser dividers
        sliceId = step(0.25, suv.y) + step(0.50, suv.y) + step(0.75, suv.y);
        col = evalLook(sliceId, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));

        float d1 = abs(suv.y - 0.25) * resolution.y;
        float d2 = abs(suv.y - 0.50) * resolution.y;
        float d3 = abs(suv.y - 0.75) * resolution.y;
        float minD = min(d1, min(d2, d3));
        float line = 1.0 - smoothstep(0.4 * pr, 1.5 * pr, minD);
        float edgeFade = pow(clamp(1.0 - abs(suv.x - 0.5) * 1.6, 0.0, 1.0), 0.6);
        col = mix(col, vec3(0.95, 0.98, 1.0), line * edgeFade * 0.62);
      } else if (spectrumMode < 2.5) {
        // 2. Japanese Byōbu 4-Vertical-Slice (SceneGraph2_2) + lacquer seam & gold leaf trim
        sliceId = step(0.25, suv.x) + step(0.50, suv.x) + step(0.75, suv.x);
        col = evalLook(4.0 + sliceId, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));

        float minDx = min(abs(suv.x - 0.25), min(abs(suv.x - 0.50), abs(suv.x - 0.75))) * resolution.x;
        float seamMask = 1.0 - smoothstep(1.5 * pr, 2.8 * pr, minDx);
        float trimMask = 1.0 - smoothstep(0.3 * pr, 1.1 * pr, minDx);
        col = mix(col, vec3(0.039, 0.031, 0.024), seamMask * 0.85);
        col = mix(col, vec3(0.851, 0.659, 0.306), trimMask * 0.78);
      } else if (spectrumMode < 3.5) {
        // 3. Slanted 4-Panel Comic / Anime (SceneGraph2_3) + bold black ink & white gutters
        float slantX = suv.x + (suv.y - 0.5) * 0.14;
        sliceId = step(0.25, slantX) + step(0.50, slantX) + step(0.75, slantX);
        col = evalLook(8.0 + sliceId, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));

        float minDist = min(abs(slantX - 0.25), min(abs(slantX - 0.50), abs(slantX - 0.75))) * resolution.x;
        float whiteBorder = 1.0 - smoothstep(4.0 * pr, 5.2 * pr, minDist);
        float blackGutter = 1.0 - smoothstep(2.2 * pr, 3.2 * pr, minDist);
        col = mix(col, vec3(0.98), whiteBorder);
        col = mix(col, vec3(0.02, 0.02, 0.028), blackGutter);
      } else if (spectrumMode < 4.5) {
        // 4. Diagonal X-Slice 4-Girly Aesthetic (SceneGraph2_4) + glowing champagne-pearl X dividers
        float d1 = suv.y - suv.x;
        float d2 = suv.y + suv.x - 1.0;
        float s1 = step(0.0, d1);
        float s2 = step(0.0, d2);
        // Top=0 (Rose Quartz), Right=1 (Barbiecore), Bottom=2 (Fairycore), Left=3 (Coquette)
        if (s1 < 0.5 && s2 < 0.5) sliceId = 0.0;
        else if (s1 < 0.5 && s2 >= 0.5) sliceId = 1.0;
        else if (s1 >= 0.5 && s2 >= 0.5) sliceId = 2.0;
        else sliceId = 3.0;

        col = evalLook(12.0 + sliceId, suv, graded, edgeAmt, rawCol, px, vec2(0.5, 0.5));

        float distDiag1 = abs(d1) * resolution.y * 0.7071;
        float distDiag2 = abs(d2) * resolution.y * 0.7071;
        float xCore = max(1.0 - smoothstep(0.5 * pr, 1.8 * pr, distDiag1), 1.0 - smoothstep(0.5 * pr, 1.8 * pr, distDiag2));
        float xHalo = max(pow(1.0 - smoothstep(0.0, 8.0 * pr, distDiag1), 2.5), pow(1.0 - smoothstep(0.0, 8.0 * pr, distDiag2), 2.5)) * 0.35;
        col += vec3(1.0, 0.839, 0.91) * xHalo;
        col = mix(col, vec3(1.0, 0.969, 0.98), xCore * 0.82);
      } else {
        // 5. Chaotic Aurora 4-Vertical-Slice (SceneGraph2_5) + electric mint-white glowing dividers
        sliceId = step(0.25, suv.x) + step(0.50, suv.x) + step(0.75, suv.x);
        col = evalLook(16.0 + sliceId, suv, graded, edgeAmt, rawCol, px, vec2(0.875, 0.5));

        float minDx = min(abs(suv.x - 0.25), min(abs(suv.x - 0.50), abs(suv.x - 0.75))) * resolution.x;
        float divCore = 1.0 - smoothstep(0.4 * pr, 1.4 * pr, minDx);
        float divGlow = pow(1.0 - smoothstep(0.0, 9.0 * pr, minDx), 2.4) * 0.40;
        col += vec3(0.267, 1.0, 0.8) * divGlow;
        col = mix(col, vec3(1.0), divCore * 0.85);
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export interface SpectrumPassHandle {
  pass: ShaderPass;
  setSize(width: number, height: number, pixelRatio: number): void;
  update(opts: { time: number; mode?: SpectrumMode; soloSlice?: number; night: boolean }): void;
  dispose(): void;
}

export function createSpectrumPass(): SpectrumPassHandle {
  const pass = new ShaderPass(SpectrumShader);
  pass.enabled = false;

  return {
    pass,
    setSize(width: number, height: number, pixelRatio: number) {
      const w = Math.max(1, Math.round(width * pixelRatio));
      const h = Math.max(1, Math.round(height * pixelRatio));
      pass.uniforms.resolution.value.set(w, h);
      pass.uniforms.pixelRatio.value = pixelRatio;
    },
    update({ time, mode, soloSlice = -1, night }) {
      const modeVal = mode ? SPECTRUM_MODE_VALUE[mode] : 0;
      const on = modeVal > 0;
      pass.enabled = on;
      if (!on) return;
      pass.uniforms.time.value = time % 1000;
      pass.uniforms.spectrumMode.value = modeVal;
      pass.uniforms.soloSlice.value = soloSlice;
      pass.uniforms.night.value = night ? 1 : 0;
    },
    dispose() {
      pass.dispose();
    },
  };
}
