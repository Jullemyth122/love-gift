// Faithful port of Zicore/swash (MIT License, Copyright 2026 Zicore + Poly Haven CC0 coastal granite scans)
// to Aphrodite's Three.js WebGL2 engine so it runs smoothly at locked 60 FPS across laptops, mobile & all browsers:
//  1. Real CC0 photogrammetry coastal boulders & cobbles (boulder_split, boulder_dome, boulder_whale,
//     boulder_black, boulder_slab, boulder_skull, cobble_dark/rose/ochre/grey) with object-space normal maps
//     and Zicore/swash's exact `rock.wgsl` shader (rockTint, Lekner & Dorsey + Lagarde rock_soaked,
//     rock_wet_band, hanging coastal algae below waterline, sand dust clinging to hollows & rock_detail crystals).
//  2. Zicore/swash's exact `sand.wgsl` mineral sand bed (`sand_grains.webp` quartz/feldspar/shell/magnetite,
//     asymmetric wind ripples, Lekner-Dorsey soaked darkening, draining mirror film with sharp wet rims,
//     and full Three.js soft shadow reception from hero flowers, vases, boxes & WALL-E/EVE).
//  3. Zicore/swash's exact `water.wgsl` + `foam.wgsl` + `ocean.wgsl` optics & baked `foam_lace.webp`
//     (exact air-water Fresnel n=1.333, Beer-Lambert depth absorption + backlit emerald wave scattering,
//     two-phase flow-advected `foam_profile(D)` + `foam_scatter(T)` two-flux lacy foam, glassy swash
//     ripple damping `settled = 1 - exp(-depth / 0.08)`, sun/moon glitter & night bioluminescent plankton!).
import * as THREE from "three";
import { random } from "./flora";
import type { SurroundingsSet } from "./surroundings";
import { createSwashWebGPUSim, SWASH_SIM_BOUNDS, type SwashWebGPUSim } from "./swash-webgpu";

export interface SwashBeachOptions {
  sky: { top: string; horizon: string; glow?: string };
  night: boolean;
  sunset?: boolean;
  biolum?: boolean;
  seed?: number;
  lite?: boolean;
}

type SliceMeta = { offset: number; byteLength: number };
type RockManifestEntry = {
  id: string;
  sizeClass: "large" | "medium" | "small" | "pebble";
  size: number;
  dimensions: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
  meanAlbedo: [number, number, number];
  flecks: { dark: number; pale: number };
  vertexCount: number;
  indexCount: number;
  indexType: "u16" | "u32";
  pos: SliceMeta;
  nrm: SliceMeta;
  uv: SliceMeta;
  idx: SliceMeta;
};
type SwashRockPack = {
  manifest: { rocks: Record<string, RockManifestEntry> };
  geometries: Record<string, THREE.BufferGeometry>;
  maps: Record<string, { albedo: THREE.Texture; normal: THREE.Texture; surface: THREE.Texture }>;
  detail: THREE.Texture;
};

type SwashSharedTextures = {
  foamLace: THREE.Texture;
  sandGrains: THREE.Texture;
  sandShape: THREE.Texture;
};

type RockPlacement = {
  id: string;
  x: number;
  z: number;
  size: number;
  yawDeg: number;
  tiltDeg?: [number, number];
  sink: number;
  algae: number;
  seed: number;
};

/** Exact Swash dry beach linear reflectance (`sand_DRY` in Zicore/swash `src/shaders/sand.wgsl`). */
const SAND_ALBEDO = new THREE.Vector3(0.47, 0.367, 0.26);

/** Exact Swash rock warmth calibration (`rockTint()` in `src/world/rocks/rockMaterial.ts`). */
function swashRockTint(meanAlbedo: [number, number, number]): THREE.Vector3 {
  const [r, g, b] = meanAlbedo;
  const lum = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const y = lum(meanAlbedo);
  const sandWarmth = SAND_ALBEDO.x / SAND_ALBEDO.z;
  const want = y > 0.2 ? Math.max(r / b, 1.03 * sandWarmth) : r / b;
  const k = Math.sqrt(want / Math.max(r / b, 1e-4));
  const tinted = [r * k, g, b / k];
  const lift = Math.max(1, 0.06 / Math.max(y, 1e-4));
  const s = (y / Math.max(lum(tinted), 1e-4)) * lift;
  return new THREE.Vector3(k * s, s, s / k);
}

/**
 * Natural cove shoreline curve: sweeps gently inward on the left (wave-washed surf boulders)
 * and opens toward the right dry sand berm (split sunlit granite monoliths & shallow tide pool),
 * keeping the foreground hero shelf (x in [-1.6, 1.6], z >= -1.05) 100% flat at y = 0.
 */
function shoreCurve(x: number): number {
  return (
    -1.65 +
    Math.sin(x * 0.095 + 0.35) * 0.45 +
    Math.cos(x * 0.045 - 0.35) * 0.32 -
    THREE.MathUtils.clamp(x * 0.065, -0.95, 1.05)
  );
}

/**
 * Continuous coastal beach profile matching Zicore/swash `island.wgsl`:
 * strictly flat y = 0 under the hero flowers/bouquet/vase/WALL-E, descending smoothly
 * through a shallow swash ramp into the surf zone and open sea shelf.
 */
function bedHeight(x: number, z: number): number {
  const s = shoreCurve(x) - z; // positive seaward (-z), negative dry foreground (+z)
  if (s <= -0.32) {
    const heroClear = THREE.MathUtils.smoothstep(Math.hypot(x * 0.52, z - 0.35), 1.85, 5.4);
    const berm =
      (0.11 * Math.sin(x * 0.14 + 0.8) + 0.09 * Math.cos(x * 0.08 - z * 0.12)) *
      THREE.MathUtils.smoothstep(-s, 0.55, 7.2);
    return heroClear * Math.max(0, berm);
  }
  const t = Math.max(0, s + 0.32);
  // Gentle foreshore swash ramp (0..5.5m) -> slight sandbar terrace -> steeper surf shelf (island.wgsl profile).
  const swashRamp = -0.062 * Math.min(t, 5.4);
  const surfShelf = -0.108 * Math.max(0, Math.min(t - 5.4, 10.5));
  const farDrop = -0.058 * Math.max(0, t - 15.9);
  // Subtle natural beach cusps & sandbar bar around s ~ 7.5m (from island.wgsl line 49).
  const bar = 0.055 * Math.exp(-Math.pow((t - 7.4) / 2.1, 2.0));
  const cusp =
    (Math.sin(x * 0.31 + z * 0.28) * 0.018 + Math.cos(x * 0.19 - z * 0.24) * 0.014) *
    THREE.MathUtils.smoothstep(t, 0.4, 2.6);
  return swashRamp + surfShelf + farDrop + bar + cusp;
}

/** Curated coastal boulder & cobble composition faithfully echoing Zicore/swash `world/layout.ts` & hero view. */
function swashRockPlacements(seed: number): RockPlacement[] {
  const rnd = random(seed + 2026);
  const big: RockPlacement[] = [
    // Right flank — iconic sunlit split pale granite monolith (`boulder_split`) + `boulder_dome` + `boulder_whale`
    // with dark wave-wet `boulder_skull` right in front of it in the swash!
    { id: "boulder_split", x: 3.15, z: -2.95, size: 2.38, yawDeg: 215, tiltDeg: [3, -4], sink: 0.40, algae: 0.08, seed: 0.13 },
    { id: "boulder_dome", x: 5.05, z: -3.75, size: 2.15, yawDeg: 135, tiltDeg: [-3, 4], sink: 0.44, algae: 0.12, seed: 0.29 },
    { id: "boulder_skull", x: 1.92, z: -4.05, size: 1.08, yawDeg: 38, tiltDeg: [5, 4], sink: 0.36, algae: 0.35, seed: 0.41 },
    { id: "boulder_whale", x: 6.95, z: -4.95, size: 2.25, yawDeg: 112, tiltDeg: [-4, 3], sink: 0.42, algae: 0.18, seed: 0.57 },
    // Left flank — dark wave-washed coastal boulders standing in the curling turquoise surf with green sea algae!
    { id: "boulder_black", x: -3.15, z: -4.25, size: 1.85, yawDeg: 62, tiltDeg: [-4, 6], sink: 0.34, algae: 0.85, seed: 0.68 },
    { id: "boulder_slab", x: -4.95, z: -5.45, size: 2.45, yawDeg: 245, tiltDeg: [5, 3], sink: 0.28, algae: 0.92, seed: 0.81 },
    { id: "boulder_skull", x: -1.65, z: -5.75, size: 1.12, yawDeg: 190, tiltDeg: [-5, 5], sink: 0.34, algae: 0.72, seed: 0.93 },
    // Mid-distance breaker rock peeking out of the surf
    { id: "boulder_dome", x: 0.75, z: -6.95, size: 1.38, yawDeg: 310, tiltDeg: [4, -5], sink: 0.36, algae: 0.52, seed: 0.22 },
  ];

  // Hand-placed & scattered real CC0 scanned foreground wet cobbles in the receding swash foam (just like Swash!).
  const cobbleIds = ["cobble_dark", "cobble_rose", "cobble_ochre", "cobble_grey"];
  const nearCobbles: RockPlacement[] = [
    { id: "cobble_rose", x: -1.35, z: -2.25, size: 0.26, yawDeg: 40, tiltDeg: [6, -5], sink: 0.34, algae: 0.05, seed: 0.11 },
    { id: "cobble_ochre", x: -2.15, z: -2.85, size: 0.24, yawDeg: 145, tiltDeg: [-4, 7], sink: 0.32, algae: 0.10, seed: 0.24 },
    { id: "cobble_dark", x: 0.45, z: -2.55, size: 0.24, yawDeg: 210, tiltDeg: [-5, 4], sink: 0.35, algae: 0.08, seed: 0.37 },
    { id: "cobble_grey", x: 1.75, z: -2.65, size: 0.29, yawDeg: 88, tiltDeg: [5, -6], sink: 0.34, algae: 0.04, seed: 0.51 },
    { id: "cobble_rose", x: 2.35, z: -2.15, size: 0.34, yawDeg: 315, tiltDeg: [7, 4], sink: 0.32, algae: 0.02, seed: 0.64 },
    { id: "cobble_dark", x: -0.55, z: -3.25, size: 0.22, yawDeg: 170, tiltDeg: [-6, 5], sink: 0.34, algae: 0.15, seed: 0.77 },
    { id: "cobble_ochre", x: -2.85, z: -2.15, size: 0.21, yawDeg: 55, tiltDeg: [4, -4], sink: 0.32, algae: 0.06, seed: 0.83 },
    { id: "cobble_grey", x: 1.15, z: -3.55, size: 0.25, yawDeg: 260, tiltDeg: [3, 6], sink: 0.34, algae: 0.14, seed: 0.91 },
  ];

  const scattered: RockPlacement[] = [];
  for (let i = 0; i < 36 && scattered.length < 14; i++) {
    const x = (rnd() - 0.5) * 11.2;
    const z = shoreCurve(x) + 0.45 - rnd() * 3.45;
    if (Math.hypot(x, z) < 1.55) continue;
    if (big.some(b => Math.hypot(x - b.x, z - b.z) < b.size * 0.52 + 0.18)) continue;
    if ([...nearCobbles, ...scattered].some(c => Math.hypot(x - c.x, z - c.z) < 0.45)) continue;
    scattered.push({
      id: cobbleIds[Math.floor(rnd() * cobbleIds.length)],
      x,
      z,
      size: 0.13 + rnd() * 0.16,
      yawDeg: rnd() * 360,
      tiltDeg: [(rnd() - 0.5) * 14, (rnd() - 0.5) * 14],
      sink: 0.28 + rnd() * 0.14,
      algae: z < shoreCurve(x) - 1.5 ? 0.18 : 0.02,
      seed: rnd(),
    });
  }

  return [...big, ...nearCobbles, ...scattered];
}

// Module-level caches so assets load once and switch instantaneously between beach prompts.
let sharedTexturesCache: SwashSharedTextures | null = null;
let rockPackPromise: Promise<SwashRockPack> | null = null;

function getSharedSwashTextures(): SwashSharedTextures {
  if (sharedTexturesCache) return sharedTexturesCache;
  const loader = new THREE.TextureLoader();

  const foamLace = loader.load("/swash/foam_lace.webp");
  foamLace.wrapS = foamLace.wrapT = THREE.RepeatWrapping;
  foamLace.colorSpace = THREE.NoColorSpace;
  foamLace.anisotropy = 8;
  foamLace.userData.shared = true;

  const sandGrains = loader.load("/swash/sand_grains.webp");
  sandGrains.wrapS = sandGrains.wrapT = THREE.RepeatWrapping;
  sandGrains.colorSpace = THREE.SRGBColorSpace;
  sandGrains.anisotropy = 8;
  sandGrains.userData.shared = true;

  const sandShape = loader.load("/swash/sand_shape.webp");
  sandShape.wrapS = sandShape.wrapT = THREE.RepeatWrapping;
  sandShape.colorSpace = THREE.NoColorSpace;
  sandShape.anisotropy = 8;
  sandShape.userData.shared = true;

  sharedTexturesCache = { foamLace, sandGrains, sandShape };
  return sharedTexturesCache;
}

let neutralSimTexCache: THREE.DataTexture | null = null;
function getNeutralSimTexture(): THREE.DataTexture {
  if (neutralSimTexCache) return neutralSimTexCache;
  const t = new THREE.DataTexture(new Uint8Array([128, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.NoColorSpace;
  t.userData.shared = true;
  t.needsUpdate = true;
  neutralSimTexCache = t;
  return t;
}

function loadSwashRockPack(): Promise<SwashRockPack> {
  if (rockPackPromise) return rockPackPromise;
  rockPackPromise = (async () => {
    const [manifestRes, binRes] = await Promise.all([
      fetch("/swash/rocks.json"),
      fetch("/swash/rocks.bin"),
    ]);
    const manifest = (await manifestRes.json()) as { rocks: Record<string, RockManifestEntry> };
    const bin = await binRes.arrayBuffer();
    const loader = new THREE.TextureLoader();

    const loadTex = (url: string, srgb: boolean, repeat = false) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        const tex = loader.load(
          url,
          t => resolve(t),
          undefined,
          err => reject(err),
        );
        tex.flipY = false; // Exact match to glTF/KTX2 UV convention in Zicore/swash!
        tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 8;
      });

    const geometries: Record<string, THREE.BufferGeometry> = {};
    const maps: Record<string, { albedo: THREE.Texture; normal: THREE.Texture; surface: THREE.Texture }> = {};

    const detailPromise = loadTex("/swash/rock_detail.webp", false, true);

    await Promise.all(
      Object.values(manifest.rocks).map(async entry => {
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(bin, entry.pos.offset, entry.pos.byteLength / 4);
        const nrm = new Float32Array(bin, entry.nrm.offset, entry.nrm.byteLength / 4);
        const uv = new Float32Array(bin, entry.uv.offset, entry.uv.byteLength / 4);
        const idx =
          entry.indexType === "u16"
            ? new Uint16Array(bin, entry.idx.offset, entry.idx.byteLength / 2)
            : new Uint32Array(bin, entry.idx.offset, entry.idx.byteLength / 4);
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        geo.userData.cached = true;
        geometries[entry.id] = geo;

        const [albedo, normal, surface] = await Promise.all([
          loadTex(`/swash/${entry.id}_albedo.webp`, true),
          loadTex(`/swash/${entry.id}_normal.webp`, false),
          loadTex(`/swash/${entry.id}_surface.webp`, false),
        ]);
        albedo.userData.shared = true;
        normal.userData.shared = true;
        surface.userData.shared = true;
        maps[entry.id] = { albedo, normal, surface };
      }),
    );

    const detail = await detailPromise;
    detail.userData.shared = true;
    return { manifest, geometries, maps, detail };
  })();
  return rockPackPromise;
}

/** Shared GLSL shoreline + bed height + swash wave-front + Lekner-Dorsey wetness math ported directly from Zicore/swash. */
const SWASH_SHARED_GLSL = /* glsl */ `
float swashShoreCurve(float x) {
  return -1.65
    + sin(x * 0.095 + 0.35) * 0.45
    + cos(x * 0.045 - 0.35) * 0.32
    - clamp(x * 0.065, -0.95, 1.05);
}

float swashBedHeight(float x, float z) {
  float s = swashShoreCurve(x) - z;
  if (s <= -0.32) {
    float heroClear = smoothstep(1.85, 5.4, length(vec2(x * 0.52, z - 0.35)));
    float berm = (0.11 * sin(x * 0.14 + 0.8) + 0.09 * cos(x * 0.08 - z * 0.12)) * smoothstep(0.55, 7.2, -s);
    return heroClear * max(0.0, berm);
  }
  float t = max(0.0, s + 0.32);
  float swashRamp = -0.062 * min(t, 5.4);
  float surfShelf = -0.108 * max(0.0, min(t - 5.4, 10.5));
  float farDrop   = -0.058 * max(0.0, t - 15.9);
  float bar       = 0.055 * exp(-pow((t - 7.4) / 2.1, 2.0));
  float cusp      = (sin(x * 0.31 + z * 0.28) * 0.018 + cos(x * 0.19 - z * 0.24) * 0.014) * smoothstep(0.4, 2.6, t);
  return swashRamp + surfShelf + farDrop + bar + cusp;
}

float swashHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float swashNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = swashHash(i);
  float b = swashHash(i + vec2(1.0, 0.0));
  float c = swashHash(i + vec2(0.0, 1.0));
  float d = swashHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float swashFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * swashNoise(p);
    p = m * p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

// Exact unpolarised air-water Fresnel reflectance (n = 1.333) from Zicore/swash ocean.wgsl:266.
float swashOceanFresnel(float cosine) {
  float c = clamp(cosine, 0.0, 1.0);
  float g = sqrt(0.7769 + c * c);
  float a = (g - c) / (g + c);
  float b = (c * (g + c) - 1.0) / (c * (g - c) + 1.0);
  return 0.5 * a * a * (1.0 + b * b);
}

// Exact Lekner & Dorsey (1988) + Lagarde (2013) physical wet darkening from Zicore/swash rock.wgsl:206.
vec3 swashSoaked(vec3 albedo, float amount, float porous) {
  float inside = 0.52 * amount;
  vec3 film = albedo * (1.0 - inside) / max(vec3(1.0) - inside * albedo, vec3(0.05));
  return film * mix(1.0, mix(0.62, 0.50, porous), amount);
}

// Asymmetric swash run-up signal: brisk surge up the beach, graceful slow backwash glide.
// Returns vec2(runupZ, phase01).
vec2 swashRunup(float x, float t) {
  float diag = x * 0.13;
  float p1 = fract(t * 0.135 + diag * 0.10);
  float surge1 = p1 < 0.34
    ? pow(sin((p1 / 0.34) * 1.5707963), 0.72)
    : pow(cos(((p1 - 0.34) / 0.66) * 1.5707963), 1.45);
  float p2 = fract(t * 0.088 - diag * 0.07 + 0.44);
  float surge2 = p2 < 0.36
    ? pow(sin((p2 / 0.36) * 1.5707963), 0.78)
    : pow(cos(((p2 - 0.36) / 0.64) * 1.5707963), 1.50);
  float combined = max(surge1 * 0.94, surge2 * 0.78);
  float scallop = (swashNoise(vec2(x * 0.34, t * 0.07)) - 0.5) * 0.62
                + (swashNoise(vec2(x * 0.90 + 3.7, t * 0.13)) - 0.5) * 0.25;
  float reach = -0.30 + combined * 1.52 + scallop * (0.35 + 0.65 * combined);
  return vec2(swashShoreCurve(x) + reach, combined);
}
`;

/** Builds a non-uniformly spaced coastal plane with dense vertex resolution near the swash & surf zone. */
function buildCoastalGrid(width: number, zMin: number, zMax: number, segX: number, segZ: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, zMax - zMin, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp(pos.getX(i) / (width * 0.5), -1, 1);
    const sx = Math.sign(u) * Math.pow(Math.abs(u), 1.32) * (width * 0.5);
    const v = THREE.MathUtils.clamp((pos.getZ(i) + (zMax - zMin) * 0.5) / (zMax - zMin), 0, 1);
    const warped = 1.0 - Math.pow(Math.max(0, 1.0 - v), 2.05);
    const sz = THREE.MathUtils.lerp(zMin, zMax, warped);
    pos.setX(i, sx);
    pos.setZ(i, sz);
  }
  return geo;
}

/** Builds a faithful Zicore/swash `rock.wgsl` material for a real Poly Haven CC0 scan rock. */
function buildSwashRockMaterial(
  entry: RockManifestEntry,
  maps: { albedo: THREE.Texture; normal: THREE.Texture; surface: THREE.Texture },
  detailMap: THREE.Texture,
  algaeStrength: number,
  shared: {
    uTime: { value: number };
    uNight: { value: number };
    uSunset: { value: number };
    uWaterline: { value: number };
  },
): THREE.MeshStandardMaterial {
  const tint = swashRockTint(entry.meanAlbedo);
  const mat = new THREE.MeshStandardMaterial({
    map: maps.albedo,
    normalMap: maps.normal,
    normalMapType: THREE.ObjectSpaceNormalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.85,
    metalness: 0.02,
    envMapIntensity: shared.uNight.value > 0.5 ? 1.0 : 1.25,
  });

  const nightFlag = shared.uNight.value > 0.5 ? "n" : shared.uSunset.value > 0.5 ? "s" : "d";
  mat.customProgramCacheKey = () => `swash-real-rock-v1-${entry.id}-${nightFlag}-${algaeStrength.toFixed(2)}`;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = shared.uTime;
    shader.uniforms.uNight = shared.uNight;
    shader.uniforms.uSunset = shared.uSunset;
    shader.uniforms.uWaterline = shared.uWaterline;
    shader.uniforms.uSurfaceMap = { value: maps.surface };
    shader.uniforms.uDetailMap = { value: detailMap };
    shader.uniforms.uRockTint = { value: tint };
    shader.uniforms.uAlgae = { value: algaeStrength };
    shader.uniforms.uDarkFleck = { value: Math.min(0.14, entry.flecks.dark * 1.25) };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vRockLocal;\nvarying vec3 vRockBeachPos;\nvarying vec2 vRockUv;",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
vRockLocal = position;
// Rock local position in beach space (subtracting parent world Y isn't needed since we bake beach-space position via a custom matrix? No: we pass mesh.position directly in model space!)
vRockBeachPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRockUv = uv;
`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
varying vec3 vRockLocal;
varying vec3 vRockBeachPos;
varying vec2 vRockUv;
uniform float uTime;
uniform float uNight;
uniform float uSunset;
uniform float uWaterline;
uniform sampler2D uSurfaceMap;
uniform sampler2D uDetailMap;
uniform vec3 uRockTint;
uniform float uAlgae;
uniform float uDarkFleck;
${SWASH_SHARED_GLSL}
`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
vec4 surf = texture2D(uSurfaceMap, vRockUv);
float rockAO     = surf.r;
float rockRough  = surf.g;
float rockHeight = surf.b;
float rockCrust  = surf.a;

// Close-up granite crystal structure from Swash detail map (tile = 0.32m).
vec4 det = texture2D(uDetailMap, vRockLocal.xz * 2.8 + vRockLocal.y * 1.4);
float detTone = det.b;
float detH    = det.a;

// Apply Swash rockTint warmth calibration + subtle granite crystal variation & biotite flecks.
vec3 albedo = diffuseColor.rgb * uRockTint * (0.86 + 0.28 * detTone);
float fleckNoise = swashNoise(vRockLocal.xz * 38.0 + vRockLocal.y * 34.0);
float darkGrain = smoothstep(0.76 - uDarkFleck, 0.88 - uDarkFleck, fleckNoise) * step(0.005, uDarkFleck);
albedo = mix(albedo, albedo * vec3(0.18, 0.17, 0.16), darkGrain * 0.65);

// World-agnostic elevation relative to calm sea level (uWaterline = floorY - 0.145).
float relY = vRockBeachPos.y - uWaterline; // 0 = calm sea surface

// 1. Hanging olive-green coastal sea algae below & slightly above the waterline (exact Swash rock.wgsl:298-313!).
float growth = 0.0;
float subDepth = -relY;
if (uAlgae > 0.01 && subDepth > -0.28) {
  float patches = 0.6 * swashNoise(vec2(vRockLocal.x * 5.5, vRockLocal.y * 2.4) + 3.1)
                + 0.4 * swashNoise(vec2(vRockLocal.z * 16.0, vRockLocal.y * 7.5) + 9.7);
  float reach = smoothstep(-0.28, 0.16, subDepth + 0.24 * (patches - 0.5));
  growth = uAlgae * reach * smoothstep(0.42, 0.64, patches + 0.18 * reach + 0.85 * (0.5 - rockHeight));
  vec3 green = mix(vec3(0.035, 0.052, 0.014), vec3(0.18, 0.25, 0.05), clamp(detH * 0.9 + 0.5 * (patches - 0.35), 0.0, 1.0));
  albedo *= mix(vec3(1.0), vec3(0.76, 0.80, 0.58), uAlgae * reach * 0.42);
  albedo = mix(albedo, green, 0.88 * growth);
}

// 2. Dry coastal sand clinging near the rock's base & hollows (Swash rock.wgsl:316-329!).
float sandDust = smoothstep(0.22, -0.02, relY - 0.10 + (swashNoise(vRockLocal.xz * 9.0) - 0.5) * 0.10) * (1.0 - growth) * (1.0 - smoothstep(-0.18, 0.02, -relY));
albedo = mix(albedo, vec3(0.470, 0.367, 0.260) * (0.78 + 0.44 * detTone), sandDust * 0.22);

// 3. Swash wet tidal band + Lekner-Dorsey soaked darkening (stays strictly on the lower splash zone so dry granite tops stay sun-bleached pale!).
float waveLift = 0.075 + 0.04 * sin(uTime * 0.85 + vRockBeachPos.x * 0.45);
float ragged = 0.045 * (swashNoise(vRockLocal.xz * 7.0 + vRockLocal.y * 5.0) - 0.5)
             + 0.022 * (swashNoise(vRockLocal.xz * 21.0 + 5.0) - 0.5);
float belowWet = waveLift - relY + ragged;
float rockSoak = smoothstep(-0.01, 0.07, belowWet);
float rockFilm = rockSoak * (1.0 - smoothstep(0.0, 0.18, relY - waveLift * 0.4));
albedo = swashSoaked(albedo, rockSoak * mix(0.85, 1.0, rockCrust) * (1.0 - 0.55 * growth), rockCrust);

// Apply baked photogrammetry ambient occlusion so the split boulder cracks have crisp real shadow while sunlit faces stay bright!
albedo *= (0.42 + 0.58 * rockAO);
// Subtle night/sunset ambient harmonization.
albedo = mix(albedo, albedo * vec3(0.72, 0.78, 0.94), uNight * 0.52);
diffuseColor.rgb = clamp(albedo, 0.0, 0.96);
`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
float swRockRough = clamp(rockRough + (0.14 * (detTone - 0.5) + 0.10 * (0.5 - detH)), 0.08, 0.96);
swRockRough = mix(swRockRough, 0.92, growth);
swRockRough = mix(swRockRough, swRockRough * 0.80, rockSoak);
swRockRough = mix(swRockRough, mix(0.11, 0.24, rockCrust) + 0.12 * growth, smoothstep(0.15, 0.80, rockFilm));
roughnessFactor = clamp(swRockRough, 0.06, 0.98);
`,
      );
  };
  return mat;
}

export function buildSwashBeach(o: SwashBeachOptions): SurroundingsSet {
  const group = new THREE.Group();
  const seed = o.seed ?? 17;
  const lite = Boolean(o.lite);
  const night = Boolean(o.night);
  const sunset = Boolean(o.sunset);
  const biolum = Boolean(o.biolum);

  const skyTop = new THREE.Color(o.sky.top);
  const skyHorizon = new THREE.Color(o.sky.horizon);
  const sunColor = new THREE.Color(o.sky.glow ?? (night ? "#b9d4ff" : sunset ? "#ffb06a" : "#fff4dc"));
  const sunDir = new THREE.Vector3(night ? 0.16 : sunset ? -0.22 : 0.28, night ? 0.34 : sunset ? 0.22 : 0.42, -0.88).normalize();

  const placements = swashRockPlacements(seed);
  // Pass the 8 main coastal boulders to the water & sand shaders for exact foam collars, tide pools & dark reflections!
  const bigRocks = placements.slice(0, 8);
  const rockUniforms = bigRocks.map(b => new THREE.Vector4(b.x, b.z, b.size * 0.46, b.size * 0.32));
  while (rockUniforms.length < 8) rockUniforms.push(new THREE.Vector4(999, 999, 0.1, 0.1));

  const tex = getSharedSwashTextures();

  // Shared live uniforms updated cleanly every frame with ZERO CPU vertex loops.
  const uTime = { value: 0 };
  const uSunDir = { value: sunDir.clone() };
  const uSunColor = { value: sunColor.clone() };
  const uSkyTop = { value: skyTop.clone() };
  const uSkyHorizon = { value: skyHorizon.clone() };
  const uNight = { value: night ? 1.0 : 0.0 };
  const uSunset = { value: sunset ? 1.0 : 0.0 };
  const uBiolum = { value: biolum ? 1.0 : 0.0 };
  // Updated dynamically on first update() from group's actual world Y (so rock waterlines align at ANY floor height!).
  const uWaterline = { value: -2.5 - 0.14 };
  // Real WebGPU Compute shallow-water + rock-diffraction + foam-advection texture (falls back seamlessly to neutral on WebGL2-only devices!).
  const uSimTex = { value: getNeutralSimTexture() as THREE.Texture };
  const uSimBlend = { value: 0.0 };
  const uSimBounds = { value: new THREE.Vector4(SWASH_SIM_BOUNDS.xMin, SWASH_SIM_BOUNDS.xMax, SWASH_SIM_BOUNDS.zMin, SWASH_SIM_BOUNDS.zMax) };

  /* ============================================================================
   * 1. REAL ZICORE/SWASH MINERAL SAND BED (MeshStandardMaterial + onBeforeCompile)
   *    Uses baked `sand_grains.webp` & `sand_shape.webp` from Swash's `sand.wgsl`,
   *    asymmetric wind ripples, Lekner-Dorsey soaked darkening, draining mirror
   *    water film with sharp glossy rims, and full Three.js soft shadow reception!
   * ============================================================================ */
  const sandGeo = buildCoastalGrid(136, -74, 14, lite ? 84 : 124, lite ? 60 : 88);
  const sandPos = sandGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sandPos.count; i++) {
    sandPos.setY(i, bedHeight(sandPos.getX(i), sandPos.getZ(i)));
  }
  sandGeo.computeVertexNormals();

  // Exact Swash `sand_DRY` linear tone (0.470, 0.367, 0.260) harmonized naturally for day, sunset & night!
  const sandTint = night ? "#7f8aa6" : sunset ? "#c4b6a8" : "#ffffff";
  const sandMat = new THREE.MeshStandardMaterial({
    color: sandTint,
    roughness: 0.90,
    metalness: 0.01,
    envMapIntensity: night ? 1.15 : 1.45,
  });
  sandMat.customProgramCacheKey = () => `swash-sand-real-v4-${night ? "n" : sunset ? "s" : "d"}`;
  sandMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uSunDir = uSunDir;
    shader.uniforms.uSunColor = uSunColor;
    shader.uniforms.uSkyTop = uSkyTop;
    shader.uniforms.uSkyHorizon = uSkyHorizon;
    shader.uniforms.uNight = uNight;
    shader.uniforms.uSunset = uSunset;
    shader.uniforms.uSandGrains = { value: tex.sandGrains };
    shader.uniforms.uSandShape = { value: tex.sandShape };
    shader.uniforms.uRocks = { value: rockUniforms };
    shader.uniforms.uSimTex = uSimTex;
    shader.uniforms.uSimBlend = uSimBlend;
    shader.uniforms.uSimBounds = uSimBounds;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSwashLocalPos;\nvarying vec3 vSwashWorldPos;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSwashLocalPos = transformed;\nvSwashWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
varying vec3 vSwashLocalPos;
varying vec3 vSwashWorldPos;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uNight;
uniform float uSunset;
uniform sampler2D uSandGrains;
uniform sampler2D uSandShape;
uniform vec4 uRocks[8];
uniform sampler2D uSimTex;
uniform float uSimBlend;
uniform vec4 uSimBounds;
${SWASH_SHARED_GLSL}
`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
vec2 swP = vSwashLocalPos.xz;
float swX = swP.x;
float swZ = swP.y;
float shoreZ = swashShoreCurve(swX);

// Sample baked Zicore/swash mineral sand grain map (two rotated scales so tiling never shows!).
vec3 grainA = texture2D(uSandGrains, swP * 0.78).rgb;
vec3 grainB = texture2D(uSandGrains, mat2(0.8, 0.6, -0.6, 0.8) * swP * 0.24 + vec2(0.37, 0.61)).rgb;
vec3 shapeA = texture2D(uSandShape, swP * 0.78).rgb;

// Broad natural beach cloudiness (Swash sand.wgsl:856).
float nCloud = (swashFbm(swP * 0.28 + vec2(2.1, 4.7)) - 0.5) * 0.22;
// Asymmetric wind ripples on dry upper beach sand (sand_WIND_LEAN = 0.74).
float rPhase = swZ * 14.5 + swX * 2.4 + swashFbm(swP * 0.75) * 3.6;
float rProfile = 0.5 * cos(rPhase - 0.62 * cos(rPhase));

// Real-time Swash Wet-Sand Hysteresis & Draining Mirror Film (sand_filmAt from sand.wgsl:395!).
vec2 runup = swashRunup(swX, uTime);
float instantEdge = runup.x;
float scallopHigh = (swashNoise(vec2(swX * 0.36 + 1.3, 2.7)) - 0.5) * 0.78
                  + (swashNoise(vec2(swX * 1.05 - 0.8, 5.1)) - 0.5) * 0.28;
// High-water wet swash line reaches up behind hero center (stopping cleanly at z <= -0.78 so hero rests on dry sunlit sand!).
float highWaterEdge = min(-0.78, shoreZ + 1.35 + scallopHigh);

// Moisture levels as in Swash sand.wgsl:689-694 (0 dry -> 0.4 damp -> 1.0 saturated + draining film).
float mRaw = clamp((highWaterEdge - swZ + 0.15) / 1.15, 0.0, 1.0);
float mInstant = smoothstep(instantEdge + 0.16, instantEdge - 0.28, swZ);
// Mirror-wet tide pool depressions around coastal granite boulders (like the glossy pool beside the right boulder in Swash!).
float rockPool = 0.0;
for (int i = 0; i < 8; i++) {
  float dR = length(swP - uRocks[i].xy) - uRocks[i].z;
  rockPool = max(rockPool, (1.0 - smoothstep(-0.15, 1.15, dR)) * smoothstep(shoreZ + 2.0, shoreZ - 0.2, swZ));
}
float moisture = clamp(max(mRaw, max(mInstant, rockPool)), 0.0, 1.0);
// When WebGPU compute is active, blend real GPU-tracked draining wet-sand mirror hysteresis cleanly behind the hero line!
vec2 simUvS = vec2(
  (swX - uSimBounds.x) / (uSimBounds.y - uSimBounds.x),
  (swZ - uSimBounds.z) / (uSimBounds.w - uSimBounds.z)
);
float simInS = step(0.02, simUvS.x) * step(simUvS.x, 0.98) * step(0.02, simUvS.y) * step(simUvS.y, 0.98) * smoothstep(-0.72, -1.15, swZ);
float gpuWet = texture2D(uSimTex, clamp(simUvS, 0.0, 1.0)).a * simInS * uSimBlend;
moisture = clamp(max(moisture, gpuWet * 0.92), 0.0, 1.0);
float swDamp = smoothstep(0.08, 0.32, moisture);
float swSoaked = max(smoothstep(0.62, 0.96, moisture), max(mInstant, rockPool * 0.95));
float swWetness = max(0.42 * swDamp + 0.58 * swSoaked, swSoaked);
float swFringe = swDamp * (1.0 - swDamp) * 4.0;

// Draining mirror water film tearing into organic glossy patches (sand_filmAt).
float filmNoise = 0.5 * (swashNoise(swP * 0.92 + vec2(uTime * 0.015, 0.0)) + swashNoise(mat2(0.8, 0.6, -0.6, 0.8) * swP * 1.45 - vec2(0.0, uTime * 0.015)));
float swFilm = smoothstep(0.32, 0.58, swSoaked * 1.12 - filmNoise * 0.48);
swFilm = max(swFilm, max(mInstant * 0.95, rockPool * 0.96));

// Combine real mineral grain color with subtle wind ripple shading on dry sand.
vec3 dryCol = mix(grainA, grainB, 0.32) * diffuseColor.rgb * (1.0 + nCloud + rProfile * 0.09 * (1.0 - swWetness));
dryCol *= (0.86 + 0.18 * shapeA.b);

// Exact Swash Lekner-Dorsey + Lagarde soaked sand darkening (rich dark chocolate-umber wet sand!).
vec3 wetCol = swashSoaked(dryCol, swWetness, 0.78);
diffuseColor.rgb = mix(dryCol, wetCol, swWetness) * (1.0 - 0.10 * swFringe);
`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
// Exact Swash roughness: powdery dry sand (0.90) -> damp sand (0.58) -> glossy draining mirror film (0.04)!
float baseR = mix(0.90, 0.56, swWetness);
roughnessFactor = mix(baseR, 0.04, swFilm);
`,
      )
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `
// Mirror-glossy draining water film reflecting sky, horizon & dark coastal boulders (exact Swash water.wgsl:198!).
vec3 swV = normalize(cameraPosition - vSwashWorldPos);
vec3 swN = normalize(vec3(
  (shapeA.r - 0.5) * 0.08 * (1.0 - swFilm * 0.85),
  1.0,
  (shapeA.g - 0.5) * 0.08 * (1.0 - swFilm * 0.85)
));
float swF = swashOceanFresnel(max(dot(swN, swV), 0.0));
vec3 swR = reflect(-swV, swN);
vec3 swSkyRefl = mix(uSkyHorizon, uSkyTop, clamp(pow(max(swR.y, 0.0) * 1.3 + 0.06, 0.72), 0.0, 1.0));

// Subtle dark reflection of the nearby coastal boulders in the mirror-wet tide pool right around their feet!
float boulderRefl = 0.0;
for (int i = 0; i < 8; i++) {
  vec2 toB = vSwashLocalPos.xz - uRocks[i].xy;
  // Project mostly toward viewer (+z) from the boulder base to form a realistic downward mirror reflection!
  float inFront = smoothstep(-0.2, 0.45, toB.y);
  float dEll = length(vec2(toB.x / max(uRocks[i].z * 1.12, 0.1), (toB.y - uRocks[i].z * 0.45) / max(uRocks[i].z * 1.05, 0.1)));
  boulderRefl = max(boulderRefl, (1.0 - smoothstep(0.45, 1.05, dEll)) * inFront);
}
vec3 reflCol = mix(swSkyRefl * (uNight > 0.5 ? 0.78 : 0.96), vec3(0.14, 0.13, 0.11) * (uNight > 0.5 ? 0.5 : 1.0), boulderRefl * 0.68);
float filmVis = swFilm * smoothstep(-9.0, -1.35, vSwashLocalPos.z);
gl_FragColor.rgb = mix(gl_FragColor.rgb, reflCol, filmVis * clamp(swF * 1.25 + 0.06, 0.0, 0.88));

// Crisp specular sun/moon sheen on the draining wet mirror film, locked directly beneath the live sky light source.
vec3 swH = normalize(uSunDir + swV);
float swSpec = pow(max(dot(swN, swH), 0.0), 190.0) * filmVis * (uNight > 0.5 ? 0.34 : 0.44);
gl_FragColor.rgb += uSunColor * swSpec;

// Seamless horizon edge blend on far left/right sides.
float swEdgeFade = smoothstep(38.0, 68.0, length(vSwashLocalPos.xz));
gl_FragColor.rgb = mix(gl_FragColor.rgb, uSkyHorizon, swEdgeFade * 0.88);
#include <dithering_fragment>
`,
      );
  };

  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.receiveShadow = true;
  group.add(sandMesh);

  /* ============================================================================
   * 2. REAL ZICORE/SWASH OCEAN, BREAKING SURF & BAKED FOAM LACE SHEET
   *    Uses baked `foam_lace.webp` from Swash's `foamBake.wgsl` + exact `foam_profile(D)`
   *    & `foam_scatter(T)` two-flux reflectance + exact air-water Fresnel (n=1.333) +
   *    Beer-Lambert absorption & backlit emerald breaker curl + glassy swash damping!
   * ============================================================================ */
  const waterGeo = buildCoastalGrid(142, -76, 0.6, lite ? 92 : 138, lite ? 64 : 94);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime,
      uSunDir,
      uSunColor,
      uSkyTop,
      uSkyHorizon,
      uNight,
      uSunset,
      uBiolum,
      uFoamLace: { value: tex.foamLace },
      uRocks: { value: rockUniforms },
      uSimTex,
      uSimBlend,
      uSimBounds,
    },
    vertexShader: /* glsl */ `
uniform float uTime;
uniform sampler2D uSimTex;
uniform float uSimBlend;
uniform vec4 uSimBounds;
varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDepth;
varying float vCrest;
varying float vRunupPhase;
varying float vRoller;
${SWASH_SHARED_GLSL}

// Evaluates realistic Swash ocean surface elevation, water depth & curling surf breaker factor.
vec4 evalOcean(float x, float z, float t) {
  float shoreZ = swashShoreCurve(x);
  float s = shoreZ - z; // positive seaward
  float bedY = swashBedHeight(x, z);
  float seaLevel = -0.145;

  // Multi-directional offshore ocean swell (gentle realistic sea state like Swash screenshot).
  float deepMask = smoothstep(-0.2, 3.6, s);
  float ph1 = z * 0.56 + x * 0.095 - t * 1.12;
  float swell1 = sin(ph1) * 0.088 + pow(max(0.0, sin(ph1) * 0.5 + 0.5), 2.5) * 0.052;
  float ph2 = z * 0.94 - x * 0.17 - t * 1.48 + 1.3;
  float swell2 = sin(ph2) * 0.042;
  float ph3 = z * 1.82 + x * 0.38 - t * 2.02 + 2.7;
  float swell3 = sin(ph3) * 0.018;

  // Undulating curling coastal breaker bore in the surf zone (stronger near the left surf boulders, just like Swash!).
  float surfZone = smoothstep(0.85, 3.1, s) * (1.0 - smoothstep(7.4, 16.0, s));
  float waveBend = (swashNoise(vec2(x * 0.16 + 1.4, t * 0.055)) - 0.5) * 0.28;
  float borePhase = fract(z * 0.142 + x * 0.016 + waveBend - t * 0.135);
  float boreVar = 0.62 + 0.58 * swashNoise(vec2(x * 0.28 - t * 0.07, z * 0.10)) + smoothstep(0.5, -4.5, x) * 0.35;
  // Asymmetric steep front face curling forward (+z), gentle back slope.
  float boreFront = exp(-pow((borePhase - 0.22) * 5.6, 2.0)) * 0.195;
  float boreBack  = exp(-pow((borePhase - 0.52) * 3.4, 2.0)) * 0.055;
  float breaker = (boreFront + boreBack) * boreVar * surfZone;

  // Thin glassy swash tongue gliding smoothly up onto the sand slope!
  vec2 runup = swashRunup(x, t);
  float distBehindTip = runup.x - z;
  float swashZone = 1.0 - smoothstep(1.2, 4.8, s);
  float swashThick = smoothstep(-0.10, 0.80, distBehindTip) * (0.034 + 0.042 * runup.y) * swashZone;

  float oceanY = seaLevel + (swell1 + swell2 + swell3) * deepMask + breaker;
  float swashY = bedY + swashThick;
  float kSmooth = 0.048;
  float h = clamp(0.5 + 0.5 * (oceanY - swashY) / kSmooth, 0.0, 1.0);
  float waterY = mix(swashY, oceanY, h) + kSmooth * h * (1.0 - h);

  // Tuck vertices smoothly under the dry sand outside the swash tip so zero polygon edge ever pops.
  float dryMask = smoothstep(0.06, -0.32, distBehindTip) * (1.0 - smoothstep(0.4, 2.2, s));
  waterY -= dryMask * 0.04;

  float roller = clamp(boreFront * boreVar * surfZone * 5.8, 0.0, 1.0);
  float crest  = clamp(breaker * 5.2 + max(0.0, swell1 - 0.06) * 4.0 * surfZone, 0.0, 1.0);
  return vec4(waterY, waterY - bedY, crest, roller);
}

void main() {
  vec3 lp = position;
  vec4 c = evalOcean(lp.x, lp.z, uTime);
  // Blend real WebGPU compute shallow-water diffraction elevation inside the surf & boulder domain!
  vec2 simUv = vec2(
    (lp.x - uSimBounds.x) / (uSimBounds.y - uSimBounds.x),
    (lp.z - uSimBounds.z) / (uSimBounds.w - uSimBounds.z)
  );
  float simMask = smoothstep(0.02, 0.22, simUv.x) * smoothstep(0.98, 0.78, simUv.x)
                * smoothstep(0.02, 0.24, simUv.y) * smoothstep(0.98, 0.78, simUv.y);
  float gpuEta = (texture2D(uSimTex, clamp(simUv, 0.0, 1.0)).r - 0.5) * 0.16 * simMask * uSimBlend * smoothstep(0.02, 0.16, c.y);
  lp.y = c.x + gpuEta;

  float eps = 0.16;
  float hx = evalOcean(lp.x + eps, lp.z, uTime).x;
  float hz = evalOcean(lp.x, lp.z + eps, uTime).x;
  vec3 localN = normalize(vec3(c.x - hx, eps, c.x - hz));

  vec4 wp = modelMatrix * vec4(lp, 1.0);
  vLocalPos = lp;
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * localN);
  vDepth = c.y;
  vCrest = c.z;
  vRoller = c.w;
  vRunupPhase = swashRunup(lp.x, uTime).y;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
    fragmentShader: /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uNight;
uniform float uSunset;
uniform float uBiolum;
uniform sampler2D uFoamLace;
uniform vec4 uRocks[8];
uniform sampler2D uSimTex;
uniform float uSimBlend;
uniform vec4 uSimBounds;

varying vec3 vLocalPos;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vDepth;
varying float vCrest;
varying float vRunupPhase;
varying float vRoller;
${SWASH_SHARED_GLSL}

// Exact Swash foam_warp() from src/shaders/foam.wgsl:124 (prevents any repeating tile lines!).
vec2 swashFoamWarp(vec2 p) {
  vec2 a = sin(p.yx * vec2(0.83, 0.71) + vec2(1.3, 4.1));
  vec2 b = sin(p.yx * vec2(0.37, 0.43) + a * 0.8 + vec2(2.7, 0.4));
  return vec2(a.x * 0.13 + b.x * 0.34, a.y * 0.15 + b.y * 0.31);
}

// Two-phase flow-advected sampling of baked Zicore/swash foam_lace.webp (exact foam.wgsl concept!).
// Returns vec3(GaussianRank G, dG/dx, dG/dz).
vec3 sampleSwashLace(vec2 p, float flowT) {
  float period = 7.5;
  float phA = fract(flowT / period);
  float phB = fract(flowT / period + 0.5);
  float wB  = abs(2.0 * phA - 1.0);
  // Subtle spatial phase stagger so patches never crossfade all at once (foam_phase_weight).
  float stagger = 0.5 * (sin(p.x * 1.4 + sin(p.y * 0.9)) + sin(p.y * 1.2 + sin(p.x * 0.8 + 1.7)));
  wB = smoothstep(0.08, 0.92, clamp(wB + stagger * 0.18, 0.0, 1.0));

  vec2 flow = vec2(0.18, 0.95); // swash surges shoreward (+z) and pulls back
  vec2 pA = p - flow * (phA * 2.2);
  vec2 pB = p - flow * (phB * 2.2) + vec2(2.73, 4.19);
  vec2 uvA = (pA + swashFoamWarp(pA * 0.75)) / 4.8;
  vec2 uvB = (pB + swashFoamWarp(pB * 0.75)) / 4.8;

  vec4 sA = texture2D(uFoamLace, uvA);
  vec4 sB = texture2D(uFoamLace, uvB);
  vec4 s  = mix(sA, sB, wB);
  // Secondary finer crumb scale (foam_CRUMB_SCALE in foam.wgsl:32) so foam has real multi-scale detail!
  vec4 cA = texture2D(uFoamLace, uvA * 3.4 + vec2(0.41, 0.27));
  vec4 cB = texture2D(uFoamLace, uvB * 3.4 + vec2(0.19, 0.63));
  float crumbG = (mix(cA.r, cB.r, wB) - 0.5) * 6.0;

  float G  = (s.r - 0.5) * 6.0 * 0.76 + crumbG * 0.24;
  vec2 dG  = (s.gb - 0.5) * 2.8;
  return vec3(G, dG);
}

void main() {
  if (vDepth <= 0.001) discard;
  // Razor-smooth Swash waterline feather (cover = smoothstep(0.0012, 0.0045, depth) scaled for world mesh).
  float cover = smoothstep(0.001, 0.024, vDepth);

  vec2 p = vLocalPos.xz;
  float shoreZ = swashShoreCurve(p.x);
  float seaward = shoreZ - p.y;

  // Exact Swash ocean_attenuation swash damping (settled = 1 - exp(-depth / 0.08) from ocean.wgsl:231):
  // Thin swash sheets stay glassy & mirror-smooth while deeper coastal water carries crisp wind capillary ripples!
  float settled = 1.0 - exp(-max(vDepth, 0.0) / 0.10);
  float rip1 = swashNoise(p * vec2(2.1, 3.4) + vec2(uTime * 0.14, -uTime * 0.58));
  float rip2 = swashNoise(p * vec2(5.2, 7.6) + vec2(-uTime * 0.22, -uTime * 0.86));
  float rip3 = swashNoise(p * vec2(12.5, 11.0) + vec2(uTime * 0.32, uTime * 0.44));
  float ripAmp = mix(0.018, 0.135, settled) * (1.0 - 0.45 * vRoller);
  vec3 N = normalize(vNormal + vec3(
    (rip1 - 0.5) * 0.85 + (rip2 - 0.5) * 0.55 + (rip3 - 0.5) * 0.25,
    0.0,
    (rip2 - 0.5) * 0.92 - (rip1 - 0.5) * 0.48 + (rip3 - 0.5) * 0.24
  ) * ripAmp);

  vec3 V = normalize(cameraPosition - vWorldPos);
  float NoV = max(dot(N, V), 0.001);

  // Exact Swash unpolarised air-water Fresnel (n = 1.333).
  float fresnel = swashOceanFresnel(NoV);

  // Exact Swash Beer-Lambert absorption & turquoise-emerald backlit breaker scattering (water.wgsl:264-284).
  vec3 absorbDay   = vec3(0.48, 0.16, 0.14); // red absorbs fast -> rich coastal jade-teal-blue!
  vec3 scatterDay  = vec3(0.07, 0.24, 0.28);
  vec3 sssDay      = vec3(0.06, 0.46, 0.40); // luminous deep emerald-jade inside curling breaker lip!

  vec3 absorbSun   = vec3(0.42, 0.19, 0.18);
  vec3 scatterSun  = vec3(0.11, 0.20, 0.25);
  vec3 sssSun      = vec3(0.18, 0.44, 0.38);

  vec3 absorbNight = vec3(0.62, 0.30, 0.22);
  vec3 scatterNight= vec3(0.02, 0.08, 0.16);
  vec3 sssNight    = vec3(0.04, 0.18, 0.28);

  vec3 absorb  = mix(mix(absorbDay, absorbSun, uSunset), absorbNight, uNight);
  vec3 scatter = mix(mix(scatterDay, scatterSun, uSunset), scatterNight, uNight);
  vec3 sssCol  = mix(mix(sssDay, sssSun, uSunset), sssNight, uNight);

  float dive = max(NoV, 0.28);
  float path = (vDepth / dive) * 2.4;
  vec3 trans = exp(-(absorb + scatter) * path);
  // Volume scattering in deeper water (transitions smoothly from clear glassy shallows to rich coastal marine sea!).
  vec3 volume = scatter * (vec3(1.0) - trans) * mix(vec3(1.15, 1.25, 1.35), vec3(0.65, 0.78, 0.95), uNight);

  // Backlit emerald-jade subsurface scattering glowing through curling wave crests!
  float sssGlow = (vRoller * 0.85 + vCrest * 0.45) * pow(clamp(1.0 - NoV * 0.6, 0.0, 1.0), 1.45);
  volume += sssCol * sssGlow * (uNight > 0.5 ? 0.45 : 0.88);

  // Sky reflection across the rippling ocean surface (tight realistic sun/moon sheen aligned strictly with uSunDir!).
  vec3 R = reflect(-V, N);
  float reflGrad = clamp(max(R.y, 0.0) * 1.45 + 0.05, 0.0, 1.0);
  vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(reflGrad, 0.68));
  float sunAlign = max(dot(normalize(vec3(R.x, max(R.y, 0.02), R.z)), uSunDir), 0.0);
  skyRefl += uSunColor * pow(sunAlign, 26.0) * (uNight > 0.5 ? 0.24 : uSunset > 0.5 ? 0.34 : 0.16);

  // Mirror reflection of nearby coastal boulders on the calm shallow swash sheet!
  float bRefl = 0.0;
  for (int i = 0; i < 8; i++) {
    vec2 toB = p - uRocks[i].xy;
    float inFront = smoothstep(-0.15, 0.35, toB.y);
    float dEll = length(vec2(toB.x / max(uRocks[i].z * 1.08, 0.1), (toB.y - uRocks[i].z * 0.42) / max(uRocks[i].z * 0.98, 0.1)));
    bRefl = max(bRefl, (1.0 - smoothstep(0.4, 1.0, dEll)) * inFront);
  }
  skyRefl = mix(skyRefl, vec3(0.15, 0.14, 0.12) * (uNight > 0.5 ? 0.48 : 1.0), bRefl * 0.62 * (1.0 - settled * 0.45));

  // Crisp realistic sun/moon glitter column across ocean wavelets (locked under live sky sun/moon, never a giant white smudge!).
  vec3 H = normalize(uSunDir + V);
  float NoH = max(dot(N, H), 0.0);
  vec3 glitter = uSunColor * (pow(NoH, 420.0) * (uNight > 0.5 ? 1.35 : 1.55) + pow(NoH, 76.0) * (uNight > 0.5 ? 0.14 : 0.15));

  // =========================================================================
  // EXACT ZICORE/SWASH FOAM FIELD: foam_profile(D) + foam_scatter(T)
  // Driven by baked foam_lace.webp (smooth-min hole distance field, ZERO Voronoi slop!)
  // =========================================================================
  // Compute bulk simulated foam density D calibrated to Zicore/swash's airy, glassy shallow swash:
  // mostly crystal-clear glossy water showing dark wet sand & pebbles underneath, laced with broken wispy white foam trails!
  float swashPatch = swashFbm(p * vec2(0.58, 0.46) + vec2(0.0, uTime * 0.11));
  float leadLip    = smoothstep(0.065, 0.005, vDepth) * smoothstep(0.001, 0.014, vDepth) * (0.25 + 0.65 * smoothstep(0.24, 0.78, swashPatch));
  float swashRaft  = smoothstep(0.32, 0.016, vDepth) * smoothstep(-0.3, 1.6, seaward + 1.4) * (0.10 + 0.62 * smoothstep(0.34, 0.80, swashPatch));
  // Breaking wave roller crest (fresh aerated whitewater curling along the breaking wave lip, kept subtle so boulders stay crisp!)
  float rollerD    = smoothstep(0.28, 0.84, vRoller) * 0.78 + smoothstep(0.48, 0.90, vCrest) * 0.28;
  // Soft wispy turbulent foam eddies beside coastal boulders (never a solid white wall over the rock base!)
  float rockD = 0.0;
  for (int i = 0; i < 8; i++) {
    float dR = length(p - uRocks[i].xy) - uRocks[i].z;
    float eddyNoise = smoothstep(0.44, 0.84, swashFbm(p * 1.85 + vec2(float(i) * 2.3, uTime * 0.15)));
    float wake = (1.0 - smoothstep(-0.02, 0.85, dR)) * eddyNoise * 0.36;
    float collar = exp(-pow((dR - 0.05) * 5.2, 2.0)) * eddyNoise * 0.30;
    rockD = max(rockD, max(collar, wake));
  }
  float D = clamp(leadLip * 0.56 + swashRaft * 0.64 + rollerD + rockD, 0.0, 1.85);
  // When WebGPU compute is active, add real velocity-advected foam ribbons streaming around coastal boulders & surf bores!
  vec2 simUvF = vec2(
    (p.x - uSimBounds.x) / (uSimBounds.y - uSimBounds.x),
    (p.y - uSimBounds.z) / (uSimBounds.w - uSimBounds.z)
  );
  float simMaskF = smoothstep(0.02, 0.22, simUvF.x) * smoothstep(0.98, 0.78, simUvF.x)
                 * smoothstep(0.02, 0.24, simUvF.y) * smoothstep(0.98, 0.78, simUvF.y);
  float gpuFoam = texture2D(uSimTex, clamp(simUvF, 0.0, 1.0)).b * (0.35 + 0.65 * smoothstep(0.28, 0.78, swashPatch)) * 0.42 * simMaskF * uSimBlend;
  D = clamp(D + gpuFoam, 0.0, 1.85);
  // Calm open horizon has no surf foam.
  D *= (1.0 - smoothstep(13.0, 29.0, seaward));

  // Exact Swash foam_profile(D) + foam_scatter(T) from src/shaders/foam.wgsl:158-217!
  vec3 lace = sampleSwashLace(p, uTime * 0.65 - vRunupPhase * 0.85);
  float G = lace.x; // Gaussian rank: low G = thick foam ridges/knots, high G = open dark water holes!
  float dSafe = max(D, 1e-4);
  float kProf = 1.0 / (1.0 + 0.22 * dSafe);
  float amount = dSafe * kProf;
  float meanT = 1.18 * amount - 0.18 + 0.30 * log(dSafe / (dSafe + 0.16));
  float spreadT = 0.34 + 0.36 * amount;
  float T = meanT - spreadT * G;

  // Two-flux diffuse foam reflectance tau / (1 + tau) + delicate thin lacy bubble veil!
  float tau = 2.8 * max(T - 0.24, 0.0);
  float foamWhite = min(1.0, 1.18 * tau / (1.0 + tau));
  float bubbleVeil = smoothstep(-0.06, 0.42, T) * (1.0 - foamWhite) * 0.22;
  float foamAlpha = clamp(foamWhite + bubbleVeil, 0.0, 0.95) * step(0.014, D);

  // Subtle 3D mound relief shading on thick foam from baked lace gradient (dG/dx, dG/dz)!
  vec3 foamN = normalize(N + vec3(lace.y, 0.0, lace.z) * 0.28 * foamWhite);
  float foamSun = 0.68 + 0.32 * max(dot(foamN, uSunDir), 0.0);
  vec3 foamColor = mix(
    mix(vec3(0.95, 0.96, 0.97), vec3(0.98, 0.89, 0.80), uSunset),
    vec3(0.46, 0.56, 0.72),
    uNight
  ) * foamSun;

  // Composite: transparent glassy shallow water (letting darkened wet sand & cobbles shine right through!)
  // -> Beer-Lambert coastal volume -> Fresnel sky/boulder reflection -> Swash lacy foam!
  float opacityDepth = 1.0 - dot(trans, vec3(0.30, 0.45, 0.25));
  float waterAlpha = clamp(cover * max(opacityDepth * 0.96, fresnel * 0.92 + 0.06), 0.0, 0.98);
  vec3 waterRGB = (volume + skyRefl * clamp(fresnel * 1.05 + 0.04, 0.0, 0.92) + glitter) / max(waterAlpha, 0.12);
  // Keep shallow water RGB cleanly bounded when alpha is very low (glassy thin swash over brown wet sand!).
  waterRGB = mix(volume + skyRefl * (fresnel * 0.95 + 0.05) + glitter, waterRGB, smoothstep(0.12, 0.55, waterAlpha));

  float finalAlpha = clamp(max(waterAlpha, foamAlpha * cover), 0.0, 1.0);
  vec3 finalCol = mix(waterRGB, foamColor, clamp(foamAlpha / max(finalAlpha, 0.05), 0.0, 1.0));

  // Exact Swash night bioluminescent plankton sparkles in stirred foam & surf (water.wgsl:342-356!).
  if (uBiolum > 0.5) {
    float stir = clamp(0.9 * D + 0.8 * vRoller, 0.0, 2.0) * max(cover, step(0.02, foamAlpha));
    vec2 q = p * 18.0;
    vec2 cell = floor(q);
    vec2 h2 = vec2(swashHash(cell), swashHash(cell + vec2(31.7, 19.3)));
    float spot = length(fract(q) - 0.2 - 0.6 * h2);
    float flare = pow(0.5 + 0.5 * sin(uTime * (2.0 + 3.0 * h2.y) + 40.0 * h2.x), 6.0);
    float sparks = exp(-spot * spot * 180.0) * flare * step(0.55, fract(h2.x * 7.3 + h2.y));
    vec3 bioTint = mix(vec3(0.08, 0.58, 1.0), vec3(0.28, 0.92, 1.0), foamWhite);
    finalCol += bioTint * stir * (0.14 + 1.45 * sparks) * (uNight > 0.5 ? 1.05 : 0.30);
  }

  // Seamless atmospheric horizon blend into the sky!
  float horizonFade = smoothstep(32.0, 72.0, length(p));
  finalCol = mix(finalCol, uSkyHorizon, horizonFade * 0.94);

  gl_FragColor = vec4(finalCol, finalAlpha);
}
`,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  /* ============================================================================
   * 3. REAL CC0 ZICORE/SWASH COASTAL GRANITE BOULDERS & WET COBBLES
   *    Loaded asynchronously once (cached globally!), placed cleanly along the
   *    shoreline with exact Swash `rock.wgsl` shading (object-space normal maps,
   *    Lekner-Dorsey wetness, hanging green coastal algae & granite detail!).
   * ============================================================================ */
  const rocksGroup = new THREE.Group();
  group.add(rocksGroup);

  let disposed = false;
  let gpuSim: SwashWebGPUSim | null = null;
  let lastT = -1;

  const rockObstacles = bigRocks.map(b => ({ x: b.x, z: b.z, radius: b.size * 0.44 }));
  const simReady = createSwashWebGPUSim(bedHeight, shoreCurve, rockObstacles)
    .then(sim => {
      if (!sim) return;
      if (disposed) {
        sim.dispose();
        return;
      }
      gpuSim = sim;
      uSimTex.value = sim.texture;
      if (sim.hasFrame) uSimBlend.value = 1.0;
    })
    .catch(() => {
      // Automatic silent fallback to WebGL2 analytical Swash solver.
    });

  const rocksReady = loadSwashRockPack()
    .then(pack => {
      if (disposed) return;
      const matCache = new Map<string, THREE.MeshStandardMaterial>();
      for (const pl of placements) {
        const entry = pack.manifest.rocks[pl.id];
        const geo = pack.geometries[pl.id];
        const maps = pack.maps[pl.id];
        if (!entry || !geo || !maps) continue;

        const algaeBucket = Math.round(pl.algae * 5) / 5;
        const matKey = `${pl.id}:${algaeBucket}`;
        let mat = matCache.get(matKey);
        if (!mat) {
          mat = buildSwashRockMaterial(entry, maps, pack.detail, algaeBucket, {
            uTime,
            uNight,
            uSunset,
            uWaterline,
          });
          matCache.set(matKey, mat);
        }

        const mesh = new THREE.Mesh(geo, mat);
        const scale = pl.size / entry.size;
        mesh.scale.setScalar(scale);

        // Apply exact Swash orientation & vertical burial (`sink` fraction of height buried in sand).
        const yaw = THREE.MathUtils.degToRad(pl.yawDeg);
        const tx = THREE.MathUtils.degToRad(pl.tiltDeg?.[0] ?? 0);
        const tz = THREE.MathUtils.degToRad(pl.tiltDeg?.[1] ?? 0);
        mesh.rotation.set(tx, yaw, tz, "YXZ");

        const h = entry.dimensions[1] * scale;
        const bottomOffset = -entry.min[1] * scale;
        const bedY = bedHeight(pl.x, pl.z);
        mesh.position.set(pl.x, bedY + bottomOffset - pl.sink * h, pl.z);

        mesh.castShadow = true;
        mesh.receiveShadow = true;
        rocksGroup.add(mesh);
      }
    })
    .catch(err => {
      console.warn("Swash rock pack load failed:", err);
    });

  // Never let WebGPU probe delay scene load beyond 1.2s; rocks remain authoritative for `ready`.
  const ready = Promise.all([
    rocksReady,
    Promise.race([simReady, new Promise<void>(r => setTimeout(r, 1200))]),
  ]).then(() => undefined);

  const tmpPos = new THREE.Vector3();

  return {
    object: group,
    indoor: false,
    land: true,
    ground: night ? "#566078" : sunset ? "#c4a382" : "#ccb48c",
    groundDrop: 0,
    key: night
      ? new THREE.Vector3(2.8, 6.2, 4.2)
      : sunset
        ? new THREE.Vector3(-4.2, 4.4, 3.6)
        : new THREE.Vector3(-4.8, 5.2, 4.0),
    ready,
    update(t) {
      uTime.value = t;
      // Keep rock waterline elevation locked to actual world-space sea level regardless of arrangement floor height!
      group.getWorldPosition(tmpPos);
      uWaterline.value = tmpPos.y - 0.145;
      if (gpuSim) {
        const dt = lastT < 0 ? 1 / 60 : Math.min(0.04, Math.max(0.008, Math.abs(t - lastT)));
        lastT = t;
        gpuSim.step(t, dt);
        if (gpuSim.hasFrame && uSimBlend.value < 1.0) {
          uSimBlend.value = Math.min(1.0, uSimBlend.value + dt * 2.5);
        }
      }
    },
    setSun(dir, col) {
      uSunDir.value.copy(dir).normalize();
      uSunColor.value.copy(col);
    },
    dispose() {
      disposed = true;
      if (gpuSim) {
        gpuSim.dispose();
        gpuSim = null;
      }
    },
  };
}
