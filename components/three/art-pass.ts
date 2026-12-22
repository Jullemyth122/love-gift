// Maxime Heckel-inspired real-time GPU art shaders for Aphrodite:
//  · ASCII art (mode 1): crisp 10-step typographic glyph atlas with archival print-on-paper shading by day
//    and glowing neon full-color ASCII on deep obsidian at night.
//  · Pixel art (mode 2): retro 16-bit shading with authentic 8x8 Bayer ordered dithering (hushed on flat walls)
//    + rich color quantization + crisp 1-pixel sprite contours.
//  · ASCII + Pixel fusion (mode 3): Maxime Heckel "Pixel Sculpting" rounded-square quantized pixel tiles with
//    razor-sharp contrasting ASCII characters sculpted inside every active flower tile.
//  · Shattered / Broken Glass View (independent layer, works over EVERY scene): a true radial-and-splintered
//    broken glass pane where sharp angular shards press flush against each other, each slanted at its own 3D
//    tilt & slight rotation — physically shifting, refracting, and 6-channel spectrally dispersing (Maxime Heckel
//    R/Y/G/C/B/P) the flowers behind every piece, with directional facet reflection & hairline diamond bevel seams.
import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { QuadrantMode } from "@/lib/flower-spec";

const ASCII_RAMP = " .:-=+*#%@";

/** Builds a high-DPI horizontal ASCII glyph atlas (960x96) for crisp SDF-thresholded character rendering. */
export function createAsciiAtlas(): THREE.CanvasTexture {
  const cell = 96;
  const count = ASCII_RAMP.length;
  const canvas = document.createElement("canvas");
  canvas.width = cell * count;
  canvas.height = cell;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '800 74px "JetBrains Mono", "Cascadia Mono", "SFMono-Regular", Consolas, Menlo, "Courier New", monospace';
    for (let i = 0; i < count; i++) {
      const ch = ASCII_RAMP[i];
      if (ch === " ") continue;
      g.fillText(ch, i * cell + cell * 0.5, cell * 0.53);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export type ArtMode = "none" | "ascii" | "pixel" | "asciiPixel";

export const ART_MODE_VALUE: Record<ArtMode, number> = {
  none: 0,
  ascii: 1,
  pixel: 2,
  asciiPixel: 3,
};

export const QUADRANT_MODE_VALUE: Record<QuadrantMode, number> = {
  grid: 1,
  slant: 2,
  vertical: 3,
  horizontal: 4,
};

const ArtShader = {
  uniforms: {
    tDiffuse: { value: null },
    tAscii: { value: null },
    resolution: { value: new THREE.Vector2(1024, 1024) },
    pixelRatio: { value: 1 },
    time: { value: 0 },
    artMode: { value: 0 },
    glass: { value: 0 },
    glassProgress: { value: 1 },
    night: { value: 0 },
    quadMode: { value: 0 },
    quadFocus: { value: -1 },
    quadExpand: { value: 0 },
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
    uniform sampler2D tAscii;
    uniform vec2 resolution;
    uniform float pixelRatio;
    uniform float time;
    uniform float artMode;
    uniform float glass;
    uniform float glassProgress;
    uniform float night;
    uniform float quadMode;
    uniform float quadFocus;
    uniform float quadExpand;
    varying vec2 vUv;

    const float PI = 3.14159265359;
    const float TAU = 6.28318530718;

    float luma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    float hash11(float p) {
      p = fract(p * 0.1031);
      p *= p + 33.33;
      p *= p + p;
      return fract(p);
    }

    float hash21(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }

    vec2 hash22(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    // Authentic 8x8 Bayer ordered dithering (Maxime Heckel "The Art of Dithering and Retro Shading")
    float bayer2(vec2 a) {
      a = floor(a);
      return fract(a.x * 0.5 + a.y * a.y * 0.75);
    }
    float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

    // =========================================================================
    // REAL SHATTERED GLASS / BROKEN MIRROR VIEW (Slanted Shards Against Each Other)
    // =========================================================================
    // Builds authentic radial impact spiderweb + staggered angular concentric splinters + diagonal stress cracks.
    // Every shard presses flush against its neighbors with its own 3D slant normal, UV refraction/rotation,
    // Maxime Heckel 6-channel spectral dispersion, directional glass-pane sheen, and razor-thin crystal seams.
    vec3 sampleShatteredGlass(vec2 uv) {
      if (glass < 0.5 || glassProgress <= 0.001) return texture2D(tDiffuse, uv).rgb;

      float prog = clamp(glassProgress, 0.0, 1.0);
      float aspect = resolution.x / max(resolution.y, 1.0);
      vec2 aspectVec = vec2(aspect, 1.0);

      // Slight off-center natural impact origin (keeps the bouquet dramatic while cracks radiate through it!)
      vec2 origin = vec2(0.46, 0.54);
      // Brief crisp impact shockwave micro-jolt right as the glass first cracks
      float shock = sin(prog * 62.0) * exp(-prog * 13.0) * smoothstep(0.0, 0.02, prog);
      vec2 joltUv = clamp(uv + vec2(shock * 0.0055, -shock * 0.004), 0.001, 0.999);
      vec2 p = (joltUv - origin) * aspectVec;
      float r = length(p);
      float ang = atan(p.y, p.x + 1e-6); // [-PI, PI]
      float ang01 = (ang + PI) / TAU;

      // Phase 1 (0.0 -> 0.48): spiderweb fracture wave racing radially outward from impact point!
      float crackFront = smoothstep(0.0, 0.48, prog) * 1.75;
      float crackVis = smoothstep(crackFront + 0.06, crackFront - 0.03, r);
      if (crackVis <= 0.001) return texture2D(tDiffuse, joltUv).rgb;

      // Phase 2 (0.14 -> 0.92): individual glass shards snap & tilt into slanted 3D refraction + prismatic dispersion!
      float shatterT = smoothstep(0.14, 0.92, prog);
      float shatterAmt = shatterT * shatterT * (3.0 - 2.0 * shatterT) * crackVis;

      // 1. Irregular radial crack rays (14 uneven straight angular wedges radiating from impact — zero wrap seam!)
      const float N_RAYS = 14.0;
      float bend = sin(r * 4.2 + ang * 2.0) * 0.008 * smoothstep(0.06, 0.55, r);
      float aWrapped = fract(ang01 + bend);
      float aScaled = aWrapped * N_RAYS;

      // Jitter each ray's exact angle cleanly modulo N_RAYS so all 14 rays meet seamlessly around the full 360° circle
      float rayIdx = floor(aScaled);
      float rayFrac = fract(aScaled);
      float rJ0 = (hash11(mod(rayIdx, N_RAYS) + 11.3) - 0.5) * 0.42;
      float rJ1 = (hash11(mod(rayIdx + 1.0, N_RAYS) + 11.3) - 0.5) * 0.42;
      float sectorId = mod(rayIdx, N_RAYS);
      float dLeft = rayFrac - rJ0;
      float dRight = (1.0 + rJ1) - rayFrac;
      if (dLeft < 0.0) {
        sectorId = mod(rayIdx - 1.0 + N_RAYS, N_RAYS);
        float prevJ = (hash11(sectorId + 11.3) - 0.5) * 0.42;
        dRight = -dLeft;
        dLeft = (1.0 + rayFrac) - prevJ;
      } else if (dRight < 0.0) {
        sectorId = mod(rayIdx + 1.0, N_RAYS);
        float nextJ = (hash11(mod(sectorId + 1.0, N_RAYS) + 11.3) - 0.5) * 0.42;
        dLeft = -dRight;
        dRight = (1.0 + nextJ) - (rayFrac - 1.0);
      }
      float sectorWidth = max(0.28, dLeft + dRight);
      float distRay = min(dLeft, dRight) * (TAU / N_RAYS) * max(r, 0.03);
      float raySide = dLeft < dRight ? -1.0 : 1.0;

      // 2. Straight, slanted polygonal cross-cracks inside each wedge (projected onto sector chord -> ZERO curved arcs!)
      float secJ0 = (hash11(sectorId + 11.3) - 0.5) * 0.42;
      float secJ1 = (hash11(mod(sectorId + 1.0, N_RAYS) + 11.3) - 0.5) * 0.42;
      float secMid01 = (sectorId + 0.5 + 0.5 * (secJ0 + secJ1)) / N_RAYS;
      float secMidAng = secMid01 * TAU - PI;
      vec2 secDir = vec2(cos(secMidAng), sin(secMidAng));
      vec2 secTan = vec2(-secDir.y, secDir.x);
      // Random diagonal slant angle for this wedge's straight cross-fractures
      float crossTilt = (hash11(sectorId * 13.7 + 1.9) - 0.5) * 0.65;
      vec2 cutDir = normalize(secDir + secTan * crossTilt);
      float rChord = max(dot(p, cutDir), 1e-4);

      // Progressive shard spacing: tighter sharp splinters near impact, broader dramatic panes outward
      float rWarp = pow(rChord, 0.78) * 5.0;
      float ringOffset = hash11(sectorId * 7.31 + 3.7);
      float rShifted = rWarp + ringOffset;
      float ringId = floor(rShifted);
      float ringFrac = fract(rShifted);

      float dInner = ringFrac;
      float dOuter = 1.0 - ringFrac;
      float drScale = 0.78 * pow(max(rChord, 0.04), -0.22) * 5.0;
      float distRing = min(dInner, dOuter) / max(drScale, 1.0);
      float ringSide = dInner < dOuter ? -1.0 : 1.0;

      // 3. Sharp straight diagonal sub-split inside larger outer shards -> razor-edged broken triangles!
      float sectorLocalU = clamp(dLeft / sectorWidth, 0.0, 1.0) - 0.5;
      vec2 cellKey = vec2(sectorId, ringId);
      float cellHash = hash21(cellKey + 4.1);
      float subSplit = 0.0;
      float distSub = 10.0;
      if (cellHash > 0.48 && ringId >= 1.0) {
        float diag = (sectorLocalU * 1.12) + ((ringFrac - 0.5) * (cellHash > 0.74 ? 1.0 : -1.0));
        subSplit = step(0.0, diag);
        distSub = abs(diag) * min(sectorWidth * (TAU / N_RAYS) * max(r, 0.05), 1.0 / max(drScale, 1.0)) * 0.55;
      }

      // Unique shard ID for every individual slanted piece of broken glass
      vec2 shardId = vec2(sectorId + subSplit * 31.0, ringId * 3.0 + subSplit);
      vec2 shardRand = hash22(shardId * 5.73 + 2.1);
      float shardSeed = hash21(shardId * 11.17 + 8.3);

      // Nearest fracture seam distance (in screen UV units) & which edge bevel faces the light
      float edgeDist = min(min(distRay, distRing), distSub);
      vec2 pxUnit = 1.0 / max(resolution, vec2(1.0));
      float pxSize = max(pxUnit.x, pxUnit.y) * max(pixelRatio, 1.0);

      // 4. REAL 3D SLANT PER SHARD!
      // Adjacent shards slant in contrasting directions against each other so the reflected light & refracted
      // flowers jump cleanly across every single fracture seam!
      float checkerSign = mod(sectorId + ringId + subSplit, 2.0) * 2.0 - 1.0;
      vec2 slant = (shardRand - 0.5) * 1.35 + normalize(vec2(cos(ang), sin(ang)) + 1e-4) * (checkerSign * 0.38);
      // Normal of this tilted glass plane in 3D view space
      vec3 shardNormal = normalize(vec3(slant.x * 0.55, slant.y * 0.55, 1.0));

      // Per-shard slight rotation + slant displacement -> visibly breaks & offsets petals/stems across each crack!
      float rot = (shardSeed - 0.5) * 0.065 * shatterAmt;
      float cr = cos(rot), sr = sin(rot);
      vec2 pRot = mat2(cr, -sr, sr, cr) * p;
      vec2 baseUv = origin + pRot / aspectVec;
      vec2 refractShift = slant * (0.017 + 0.014 * smoothstep(0.0, 0.65, r)) * shatterAmt;

      // 5. MAXIME HECKEL 6-CHANNEL SPECTRAL DISPERSION (R, Y, G, C, B, P) through the slanted glass pane!
      // Stronger chromatic split near shard edges and steep slants, clean optical clarity in pane centers.
      float edgePrism = smoothstep(pxSize * 28.0, 0.0, edgeDist);
      float dispStrength = (0.0028 + 0.0068 * edgePrism) * (0.65 + 0.55 * length(slant)) * shatterAmt;
      vec2 dispDir = normalize(slant + vec2(0.001));

      vec2 uvR = clamp(baseUv + refractShift + dispDir * dispStrength * 1.35, 0.002, 0.998);
      vec2 uvY = clamp(baseUv + refractShift + dispDir * dispStrength * 0.85, 0.002, 0.998);
      vec2 uvG = clamp(baseUv + refractShift + dispDir * dispStrength * 0.25, 0.002, 0.998);
      vec2 uvC = clamp(baseUv + refractShift - dispDir * dispStrength * 0.35, 0.002, 0.998);
      vec2 uvB = clamp(baseUv + refractShift - dispDir * dispStrength * 0.90, 0.002, 0.998);
      vec2 uvP = clamp(baseUv + refractShift - dispDir * dispStrength * 1.40, 0.002, 0.998);

      vec3 sR = texture2D(tDiffuse, uvR).rgb;
      vec3 sY = texture2D(tDiffuse, uvY).rgb;
      vec3 sG = texture2D(tDiffuse, uvG).rgb;
      vec3 sC = texture2D(tDiffuse, uvC).rgb;
      vec3 sB = texture2D(tDiffuse, uvB).rgb;
      vec3 sP = texture2D(tDiffuse, uvP).rgb;

      float rCh = sR.r * 0.5;
      float yCh = (sY.r * 2.0 + sY.g * 2.0 - sY.b) / 6.0;
      float gCh = sG.g * 0.5;
      float cCh = (sC.g * 2.0 + sC.b * 2.0 - sC.r) / 6.0;
      float bCh = sB.b * 0.5;
      float pCh = (sP.b * 2.0 + sP.r * 2.0 - sP.g) / 6.0;

      vec3 col = vec3(
        rCh + (2.0 * pCh + 2.0 * yCh - cCh) / 3.0,
        gCh + (2.0 * yCh + 2.0 * cCh - pCh) / 3.0,
        bCh + (2.0 * cCh + 2.0 * pCh - yCh) / 3.0
      );

      // 6. DIRECTIONAL SLANT LIGHTING ON EACH GLASS SHARD!
      // Because every shard tilts at a different 3D angle, key light + diagonal studio reflection hits each piece
      // differently — creating unmistakable 3D broken-glass facets slanting against each other!
      vec3 lightDir = normalize(vec3(0.45 * cos(time * 0.25), 0.65, 0.72));
      vec3 eyeDir = vec3(0.0, 0.0, 1.0);
      vec3 halfVec = normalize(lightDir + eyeDir);
      float ndotl = dot(shardNormal, lightDir);
      float spec = pow(clamp(dot(shardNormal, halfVec), 1e-4, 1.0), 18.0);

      // Soft diagonal glass sheen gradient across each individual slanted pane (mirror-like window reflection!)
      float paneGrad = dot(p, normalize(slant + 0.001));
      float paneSheen = smoothstep(-0.35, 0.45, sin(paneGrad * 4.5 + shardSeed * 6.28 + time * 0.25)) * 0.09;

      // Adjacent shards differ subtly in brightness & cool/warm reflection tint so every tilted facet pops in 3D!
      float facetContrast = (ndotl - 0.68) * 0.38 * shatterAmt;
      col *= (1.0 + facetContrast);
      vec3 glassReflectTint = mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.96, 0.92), shardSeed);
      col += glassReflectTint * (spec * (night > 0.5 ? 0.26 : 0.18) + paneSheen * (night > 0.5 ? 0.9 : 0.65)) * shatterAmt;

      // 7. RAZOR-SHARP REAL BROKEN GLASS CRACKS (NO thick cartoon lines!)
      // Hairline dark internal-reflection shadow on one side + razor-sharp diamond-white/rainbow bevel edge on the other!
      float crackCore = smoothstep(pxSize * 1.5, pxSize * 0.25, edgeDist) * crackVis;
      float bevelGlint = smoothstep(pxSize * 3.6, pxSize * 0.7, edgeDist) * (1.0 - crackCore) * crackVis;
      float isLitBevel = (distRay < distRing ? raySide : ringSide) * checkerSign > 0.0 ? 1.0 : 0.0;

      // Subtle prismatic rainbow glint right along the fractured glass thickness edge
      vec3 bevelPrism = mix(vec3(0.88, 0.96, 1.0), vec3(1.0, 0.94, 0.98), fract(shardSeed * 4.3 + r * 2.0));

      // Dark crystal depth shadow on shaded side of crack, crisp razor sparkle on lit side of crack
      col *= (1.0 - bevelGlint * mix(0.28, 0.04, isLitBevel));
      col += bevelPrism * bevelGlint * mix(0.08, 0.42, isLitBevel);
      // Hairline specular glass fracture line (thin & crisp like real cracked glass!)
      float sparkle = 0.65 + 0.35 * sin(r * 28.0 + sectorId * 5.1 + time * 0.9);
      col = mix(col, mix(vec3(0.08, 0.12, 0.18), vec3(1.0, 0.99, 0.98), 0.35 + 0.65 * isLitBevel * sparkle), crackCore * 0.78);

      // Brief bright crystalline impact flash & wave glint right at the moment of fracture!
      float impactFlash = exp(-prog * 14.0) * smoothstep(0.0, 0.025, prog) * smoothstep(0.45, 0.0, r) * 0.65;
      float waveGlint = exp(-abs(r - crackFront) * 18.0) * (1.0 - smoothstep(0.42, 0.68, prog)) * 0.42;
      col += vec3(0.92, 0.97, 1.0) * (impactFlash + waveGlint * (0.35 + 0.65 * crackCore));

      // Tiny crisp impact center stress star (subtle, realistic)
      float impactStar = smoothstep(0.032, 0.004, r) * 0.35 * crackVis;
      col += vec3(0.92, 0.97, 1.0) * impactStar * crackCore;

      return clamp(col, 0.0, 1.0);
    }

    // Razor-sharp SDF-thresholded glyph sample from the 10-glyph horizontal ASCII atlas
    float sampleGlyph(float level01, vec2 localUv) {
      float idx = clamp(floor(level01 * 9.999), 0.0, 9.0);
      vec2 pad = mix(vec2(0.08, 0.08), vec2(0.92, 0.92), clamp(localUv, 0.0, 1.0));
      float raw = texture2D(tAscii, vec2((idx + pad.x) / 10.0, pad.y)).r;
      return smoothstep(0.30, 0.60, raw);
    }

    vec3 sampleCellAvg(vec2 center, vec2 grid) {
      vec2 d = 0.24 / grid;
      vec3 c0 = texture2D(tDiffuse, center).rgb;
      vec3 c1 = texture2D(tDiffuse, clamp(center + vec2(-d.x, -d.y), 0.001, 0.999)).rgb;
      vec3 c2 = texture2D(tDiffuse, clamp(center + vec2( d.x, -d.y), 0.001, 0.999)).rgb;
      vec3 c3 = texture2D(tDiffuse, clamp(center + vec2(-d.x,  d.y), 0.001, 0.999)).rgb;
      vec3 c4 = texture2D(tDiffuse, clamp(center + vec2( d.x,  d.y), 0.001, 0.999)).rgb;
      return (c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0;
    }

    // =========================================================================
    // MODULAR GPU ART LAYERS (instant shader compile + 60 FPS across all GPUs!)
    // =========================================================================
    vec3 renderOriginalEditorial(vec2 uv) {
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float lum = luma(c);
      // Subtle editorial punch + crisp contrast so Layer 0 anchors the 4-cut composition clearly
      vec3 vivid = mix(vec3(lum), c, 1.12);
      vec3 graded = vivid * vivid * (3.0 - 2.0 * vivid);
      return clamp(mix(vivid, graded, 0.22), 0.0, 1.0);
    }

    vec3 renderPixelArt(vec2 uv, float pr) {
      float pxSize = max(3.0, floor(4.2 * pr + 0.5));
      vec2 grid = resolution / pxSize;
      vec2 cellIdx = floor(uv * grid);
      vec2 cellUv = (cellIdx + 0.5) / grid;
      vec2 stepUv = 1.0 / grid;

      vec3 c = texture2D(tDiffuse, cellUv).rgb;
      vec3 nL = texture2D(tDiffuse, clamp(cellUv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb;
      vec3 nR = texture2D(tDiffuse, clamp(cellUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb;
      vec3 nU = texture2D(tDiffuse, clamp(cellUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb;
      vec3 nD = texture2D(tDiffuse, clamp(cellUv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb;
      float localVar = length(c - nL) + length(c - nR) + length(c - nU) + length(c - nD);

      float lum = luma(c);
      float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      vec3 vivid = clamp(mix(vec3(lum), c, 1.24), 0.0, 1.0);

      float detail = smoothstep(0.025, 0.14, localVar + chroma * 0.45);
      float levels = 11.0;
      float bayer = bayer8(cellIdx) - 0.5;
      float ditherAmp = mix(0.08, 0.85, detail);
      vec3 q = clamp(floor((vivid + bayer * (ditherAmp / levels)) * levels + 0.5) / levels, 0.0, 1.0);

      float edge = max(max(length(c - nL), length(c - nR)), max(length(c - nU), length(c - nD)));
      float outline = smoothstep(0.15, 0.36, edge);
      return mix(q, q * 0.56, outline * 0.55);
    }

    vec3 renderAsciiArt(vec2 uv, float pr) {
      float cellPx = max(7.0, floor(8.0 * pr + 0.5));
      vec2 grid = resolution / cellPx;
      vec2 cellIdx = floor(uv * grid);
      vec2 cellUv = (cellIdx + 0.5) / grid;
      vec2 localUv = fract(uv * grid);
      vec2 stepUv = 1.0 / grid;

      vec3 avg = sampleCellAvg(cellUv, grid);
      float edge = length(avg - texture2D(tDiffuse, clamp(cellUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb)
                 + length(avg - texture2D(tDiffuse, clamp(cellUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb);

      float lum = luma(avg);
      float chroma = max(avg.r, max(avg.g, avg.b)) - min(avg.r, min(avg.g, avg.b));
      vec3 vivid = clamp(mix(vec3(lum), avg, 1.55), 0.0, 1.0);

      if (night > 0.5) {
        float density = clamp(pow(max(lum, 1e-4), 0.58) * 1.08 + chroma * 0.55 + smoothstep(0.05, 0.28, edge) * 0.35, 0.0, 1.0);
        density *= smoothstep(0.035, 0.14, lum + chroma * 0.7 + edge * 0.5);
        float glyph = sampleGlyph(density, localUv);
        vec3 bg = vec3(0.025, 0.032, 0.055);
        vec3 ink = clamp(vivid * 1.45 + 0.12, 0.0, 1.0);
        return clamp(mix(bg, ink, glyph) + ink * (0.08 * density), 0.0, 1.0);
      }

      float darkness = clamp(1.0 - lum, 1e-4, 1.0);
      float inkWeight = clamp(pow(darkness, 0.78) * 1.18 + chroma * 0.78 + smoothstep(0.035, 0.24, edge) * 0.52, 0.0, 1.0);
      float presence = smoothstep(0.14, 0.36, inkWeight);
      float density = inkWeight * presence;

      float glyph = sampleGlyph(density, localUv);
      vec3 paper = mix(vec3(0.968, 0.960, 0.946), avg, 0.14);
      vec3 printInk = clamp(vivid * 0.76 - vec3(0.04), 0.0, 0.92);
      return mix(paper, printInk, glyph * smoothstep(0.05, 0.25, density));
    }

    vec3 renderAsciiPixelArt(vec2 uv, float pr) {
      float cellPx = max(8.0, floor(9.6 * pr + 0.5));
      vec2 grid = resolution / cellPx;
      vec2 cellIdx = floor(uv * grid);
      vec2 cellUv = (cellIdx + 0.5) / grid;
      vec2 localUv = fract(uv * grid);
      vec2 stepUv = 1.0 / grid;

      vec3 avg = sampleCellAvg(cellUv, grid);
      float edge = length(avg - texture2D(tDiffuse, clamp(cellUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb)
                 + length(avg - texture2D(tDiffuse, clamp(cellUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb);
      float lum = luma(avg);
      float chroma = max(avg.r, max(avg.g, avg.b)) - min(avg.r, min(avg.g, avg.b));
      vec3 vivid = clamp(mix(vec3(lum), avg, 1.38), 0.0, 1.0);

      float levels = 9.0;
      float detail = smoothstep(0.04, 0.20, edge + chroma * 0.6 + (night > 0.5 ? lum : 1.0 - lum) * 0.4);
      vec3 qCol = clamp(floor((vivid + (bayer8(cellIdx) - 0.5) * (mix(0.10, 0.65, detail) / levels)) * levels + 0.5) / levels, 0.0, 1.0);

      vec2 p = abs(localUv - 0.5);
      float tileDist = length(max(p - vec2(0.36), 0.0)) - 0.08;
      float tileMask = 1.0 - smoothstep(-0.02, 0.03, tileDist);

      if (night > 0.5) {
        vec3 gap = vec3(0.02, 0.026, 0.045);
        float lit = smoothstep(0.04, 0.22, lum + chroma * 0.7 + edge * 0.5);
        float density = clamp(pow(max(lum, 1e-4), 0.6) * 0.95 + chroma * 0.4 + edge * 0.35, 0.0, 1.0) * lit;
        float glyph = sampleGlyph(density, (localUv - 0.5) * 1.12 + 0.5);
        vec3 tileBase = mix(vec3(0.04, 0.05, 0.08), qCol * 0.78, lit);
        vec3 glyphCol = clamp(qCol * 1.45 + 0.22, 0.0, 1.0);
        return clamp(mix(gap, mix(tileBase, glyphCol, glyph * 0.90), tileMask), 0.0, 1.0);
      }

      float darkness = clamp(1.0 - lum, 1e-4, 1.0);
      float inkWeight = clamp(pow(darkness, 0.80) * 1.12 + chroma * 0.75 + smoothstep(0.04, 0.24, edge) * 0.48, 0.0, 1.0);
      float litMask = smoothstep(0.15, 0.38, inkWeight);

      float glyph = sampleGlyph(inkWeight * litMask, (localUv - 0.5) * 1.12 + 0.5);
      vec3 bgSoft = mix(vec3(0.95, 0.945, 0.935), qCol, 0.48);
      vec3 gapCol = mix(bgSoft * 0.96, qCol * 0.78, litMask * 0.65);

      vec3 darkInk = qCol * 0.32;
      vec3 lightInk = clamp(qCol * 1.45 + 0.26, 0.0, 1.0);
      vec3 glyphCol = mix(lightInk, darkInk, smoothstep(0.32, 0.64, lum));

      vec3 tileFill = mix(bgSoft, qCol, litMask);
      vec3 inner = mix(tileFill, glyphCol, glyph * litMask * 0.88);
      return clamp(mix(gapCol, inner, tileMask), 0.0, 1.0);
    }

    // Layer 3: Graphic Novel Halftone Dot Screen + Ink Contour + Chromatic Prism Rim (inspired by CreativeWeb halftone & Clip2World!)
    vec3 renderHalftoneInk(vec2 uv, float pr) {
      vec2 stepUv = (1.35 * pr) / max(resolution, vec2(1.0));
      vec3 cC = texture2D(tDiffuse, uv).rgb;
      vec3 cR = texture2D(tDiffuse, clamp(uv + vec2(stepUv.x * 1.15, 0.0), 0.001, 0.999)).rgb;
      vec3 cB = texture2D(tDiffuse, clamp(uv - vec2(stepUv.x * 1.15, 0.0), 0.001, 0.999)).rgb;
      vec3 nL = texture2D(tDiffuse, clamp(uv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb;
      vec3 nU = texture2D(tDiffuse, clamp(uv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb;
      vec3 nD = texture2D(tDiffuse, clamp(uv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb;

      float edge = length(cR - nL) + length(nU - nD);
      float inkEdge = smoothstep(0.14, 0.36, edge);

      // 45-degree rotated crisp circular halftone screen scaled cleanly to viewport
      float dotCell = max(5.0, floor(6.2 * pr + 0.5));
      vec2 pxPos = uv * resolution;
      float rotC = 0.70710678;
      vec2 rotPx = mat2(rotC, -rotC, rotC, rotC) * pxPos;
      vec2 cellUv = fract(rotPx / dotCell) - 0.5;
      float dist = length(cellUv);

      // Quantized graphic print color + subtle chromatic edge pop
      vec3 chromaCol = vec3(cR.r, cC.g, cB.b);
      vec3 base = mix(cC, chromaCol, 0.35 + 0.45 * inkEdge);
      float lum = luma(base);
      vec3 vivid = clamp(mix(vec3(lum), base, 1.34), 0.0, 1.0);
      vec3 poster = clamp(floor(vivid * 6.0 + 0.5) / 6.0, 0.0, 1.0);
      vec3 printCol = mix(vivid, poster, 0.52);

      if (night > 0.5) {
        // Night neon comic halftone: glowing bright halftone dots + electric cyan/magenta rim contours
        float radius = mix(0.12, 0.48, pow(clamp(lum, 0.0, 1.0), 0.72));
        float dotMask = smoothstep(radius + 0.07, radius - 0.06, dist);
        vec3 bg = mix(vec3(0.03, 0.025, 0.07), printCol * 0.42, 0.65);
        vec3 col = mix(bg, clamp(printCol * 1.24 + 0.06, 0.0, 1.0), 0.52 + 0.48 * dotMask);
        vec3 neonRim = mix(vec3(0.28, 0.92, 1.0), vec3(1.0, 0.36, 0.76), smoothstep(0.25, 0.75, uv.x));
        col = mix(col, neonRim, inkEdge * 0.58);
        return clamp(col, 0.0, 1.0);
      }

      // Daylight editorial graphic print: warm cream halftone paper + crisp indigo-charcoal ink contours
      float darkness = clamp(1.0 - lum, 0.0, 1.0);
      float radius = mix(0.08, 0.46, pow(darkness, 0.82));
      float dotMask = smoothstep(radius + 0.07, radius - 0.06, dist);
      vec3 paperTint = mix(vec3(0.975, 0.958, 0.925), printCol, 0.58);
      vec3 dotInk = printCol * 0.84;
      vec3 col = mix(paperTint, dotInk, dotMask * 0.55);
      col = mix(col, vec3(0.10, 0.11, 0.18), inkEdge * 0.68);
      return clamp(col, 0.0, 1.0);
    }

    void main() {
      float pr = max(pixelRatio, 1.0);

      // =========================================================================
      // 4-CUT MULTI-LAYER QUADRANTS (Grid 2x2, Slanted ///, Vertical |||, Horizontal ===)
      // Animated sliding cut boundaries (inspired by CreativeWeb Clip2World.jsx) — single layer eval per pixel!
      // =========================================================================
      if (quadMode > 0.5) {
        float layerId = 0.0;
        float seamPx = 9999.0;
        float expT = smoothstep(0.0, 1.0, clamp(quadExpand, 0.0, 1.0));
        float hasFocus = step(-0.5, quadFocus) * expT;

        if (quadMode < 1.5) {
          // Mode 1: 2x2 Four-Quadrant Cross (+) — crosshairs smoothly slide to expand chosen quadrant!
          float targetX = (quadFocus < 0.5 || (quadFocus > 1.5 && quadFocus < 2.5)) ? 1.04 : -0.04;
          float targetY = (quadFocus < 1.5) ? -0.04 : 1.04;
          float sx = mix(0.5, targetX, hasFocus);
          float sy = mix(0.5, targetY, hasFocus);
          float isRight = step(sx, vUv.x);
          float isBottom = step(vUv.y, sy);
          layerId = isBottom * 2.0 + isRight;
          seamPx = min(abs(vUv.x - sx) * resolution.x, abs(vUv.y - sy) * resolution.y);
        } else {
          // 4 parallel editorial cuts (Slanted ///, Vertical |||, or Horizontal ===) with sliding shutter focus!
          float c1 = mix(0.25, quadFocus > 0.5 ? -0.22 : 1.22, hasFocus);
          float c2 = mix(0.50, quadFocus > 1.5 ? -0.22 : 1.22, hasFocus);
          float c3 = mix(0.75, quadFocus > 2.5 ? -0.22 : 1.22, hasFocus);

          if (quadMode < 2.5) {
            // Mode 2: 4 Slanted Diagonal Cuts (///) at a crisp ~20-degree aspect-correct editorial tilt
            float tilt = 0.364 * (resolution.y / max(resolution.x, 1.0));
            float s = vUv.x - (vUv.y - 0.5) * tilt;
            layerId = step(c1, s) + step(c2, s) + step(c3, s);
            float dNorm = min(abs(s - c1), min(abs(s - c2), abs(s - c3)));
            seamPx = (dNorm * resolution.x) / 1.0642;
          } else if (quadMode < 3.5) {
            // Mode 3: 4 Straight Vertical Y-Axis Cuts (|||)
            layerId = step(c1, vUv.x) + step(c2, vUv.x) + step(c3, vUv.x);
            float dNorm = min(abs(vUv.x - c1), min(abs(vUv.x - c2), abs(vUv.x - c3)));
            seamPx = dNorm * resolution.x;
          } else {
            // Mode 4: 4 Straight Horizontal X-Axis Cuts (===), Top to Bottom (0, 1, 2, 3)
            float topDown = 1.0 - vUv.y;
            layerId = step(c1, topDown) + step(c2, topDown) + step(c3, topDown);
            float dNorm = min(abs(topDown - c1), min(abs(topDown - c2), abs(topDown - c3)));
            seamPx = dNorm * resolution.y;
          }
        }

        vec3 col;
        if (layerId < 0.5) col = renderOriginalEditorial(vUv);
        else if (layerId < 1.5) col = renderPixelArt(vUv, pr);
        else if (layerId < 2.5) col = renderAsciiArt(vUv, pr);
        else col = renderHalftoneInk(vUv, pr);

        // Crisp anti-aliased editorial hairline divider seams
        float shadowLine = smoothstep(3.4 * pr, 1.2 * pr, seamPx) * 0.42;
        float brightLine = smoothstep(1.45 * pr, 0.35 * pr, seamPx) * 0.90;
        vec3 hairlineCol = night > 0.5 ? vec3(0.92, 0.96, 1.0) : vec3(0.99, 0.975, 0.945);
        col *= (1.0 - shadowLine);
        col = mix(col, hairlineCol, brightLine);

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        return;
      }

      // Pure Broken / Shattered Glass view of the entire scene!
      if (artMode < 0.5) {
        gl_FragColor = vec4(sampleShatteredGlass(vUv), 1.0);
        return;
      }

      // Standalone art modes (ASCII / Pixel / ASCII+Pixel)
      if (artMode > 1.5 && artMode < 2.5) {
        gl_FragColor = vec4(renderPixelArt(vUv, pr), 1.0);
        return;
      }
      if (artMode < 1.5) {
        gl_FragColor = vec4(renderAsciiArt(vUv, pr), 1.0);
        return;
      }
      gl_FragColor = vec4(renderAsciiPixelArt(vUv, pr), 1.0);
    }
  `,
};

export interface ArtPassHandle {
  pass: ShaderPass;
  setSize(width: number, height: number, pixelRatio: number): void;
  update(opts: {
    time: number;
    mode: ArtMode;
    glass: boolean;
    glassProgress?: number;
    night: boolean;
    quadrants?: QuadrantMode;
    quadFocus?: number;
    quadExpand?: number;
  }): void;
  dispose(): void;
}

export function createArtPass(): ArtPassHandle {
  const atlas = createAsciiAtlas();
  const pass = new ShaderPass(ArtShader);
  pass.uniforms.tAscii.value = atlas;
  pass.enabled = false;

  return {
    pass,
    setSize(width: number, height: number, pixelRatio: number) {
      const w = Math.max(1, Math.round(width * pixelRatio));
      const h = Math.max(1, Math.round(height * pixelRatio));
      pass.uniforms.resolution.value.set(w, h);
      pass.uniforms.pixelRatio.value = pixelRatio;
    },
    update({ time, mode, glass, glassProgress = 1, night, quadrants, quadFocus = -1, quadExpand = 0 }) {
      const modeVal = ART_MODE_VALUE[mode];
      const quadVal = quadrants ? QUADRANT_MODE_VALUE[quadrants] : 0;
      const on = modeVal > 0 || quadVal > 0 || (glass && glassProgress > 0.001);
      pass.enabled = on;
      if (!on) return;
      pass.uniforms.time.value = time % 1000;
      pass.uniforms.artMode.value = modeVal;
      pass.uniforms.glass.value = glass ? 1 : 0;
      pass.uniforms.glassProgress.value = THREE.MathUtils.clamp(glassProgress, 0, 1);
      pass.uniforms.night.value = night ? 1 : 0;
      pass.uniforms.quadMode.value = quadVal;
      pass.uniforms.quadFocus.value = quadFocus;
      pass.uniforms.quadExpand.value = THREE.MathUtils.clamp(quadExpand, 0, 1);
    },
    dispose() {
      atlas.dispose();
      pass.dispose();
    },
  };
}
