// Dedicated 1:1 Photorealistic Flower Meadow Text Engine for Aphrodite (inspired by 2027 in Flowers).
// Blooms ANY custom name, date, heart, or short multi-line sentence in real 3D botanical flowers over an interactive
// wind-swept meadow (Wild meadow, Clover, Blue fescue, Foxtail, Autumn sedge) with scattered 3D Polaroid photos,
// procedural Aphrodite petal finishes (broken, flame, autumn, kintsugi, frosted, galaxy, marbled, pressed),
// and full device-adaptive thermal/FPS scaling!
import * as THREE from "three";
import type { FlowerSpec, PetalFinish } from "@/lib/flower-spec";
import type { CollageInput, GiftWorld, Stage } from "./gift-world";
import { detectDeviceGpuProfile } from "./device-profile";
import { createPetalFinishTextures } from "./petal-textures";
import {
  buildTextMeadowLayout,
  clamp,
  getMeadowSpecies,
  initialSpeciesForGlyphs,
  mix,
  rng,
  scatterGlyphFlowers,
  smooth,
  type FlowerSpot,
  type GlyphGroup,
  type MeadowSpecies,
  type TextMeadowLayout,
} from "./flower-text-models";
import { MEADOW_MIXES, plantMeadowGround, type GroundLayer, type MeadowMixId } from "./flower-text-ground";
import * as S from "./flower-text-shaders";

export type MeadowHudState = {
  mixIndex: number;
  mixNames: string[];
  turning: boolean;
  hoveredFlower: { name: string; latin: string; x: number; y: number } | null;
};

export interface FlowerTextWorldOptions {
  spec: FlowerSpec;
  stage: Stage;
  motion: boolean;
  collage?: CollageInput | null;
  onPhoto?: (index: number) => void;
  onOpened?: () => void;
  onShown?: () => void;
  onSwitching?: (switching: boolean) => void;
  onMeadowHud?: (hud: MeadowHudState) => void;
}

const V3 = THREE.Vector3;
const lerp = THREE.MathUtils.lerp;

let cachedNoiseTex: THREE.DataTexture | null = null;
let cachedNoiseData: Uint8Array | null = null;
const NS = 256;

function getSharedMeadowNoise(): { tex: THREE.DataTexture; data: Uint8Array } {
  if (cachedNoiseTex && cachedNoiseData) return { tex: cachedNoiseTex, data: cachedNoiseData };
  const out = new Uint8Array(NS * NS * 4);
  const oct = (cells: number, seed: number) => {
    const r = rng(seed);
    const g = Float32Array.from({ length: cells * cells }, r);
    const f = new Float32Array(NS * NS);
    for (let y = 0; y < NS; y++) {
      for (let x = 0; x < NS; x++) {
        const u = (x / NS) * cells, v = (y / NS) * cells;
        const i = u | 0, j = v | 0;
        const a = smooth(0, 1, u - i), b = smooth(0, 1, v - j);
        const i1 = (i + 1) % cells, j1 = (j + 1) % cells;
        f[y * NS + x] = mix(mix(g[j * cells + i], g[j * cells + i1], a), mix(g[j1 * cells + i], g[j1 * cells + i1], a), b);
      }
    }
    return f;
  };
  const fbm = (c0: number, n: number, seed: number) => {
    const o = Array.from({ length: n }, (_, k) => oct(c0 << k, seed + k));
    const f = new Float32Array(NS * NS);
    let lo = 9, hi = -9;
    for (let i = 0; i < f.length; i++) {
      let a = 0.5, s = 0;
      for (const q of o) { s += q[i] * a; a *= 0.5; }
      f[i] = s;
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
    const span = hi - lo || 1;
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - lo) / span;
    return f;
  };
  const ch = [fbm(4, 4, 1), fbm(8, 4, 9), fbm(24, 3, 21), fbm(64, 2, 33)];
  for (let i = 0; i < NS * NS; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = (ch[c][i] * 255) | 0;
  const tex = new THREE.DataTexture(out, NS, NS);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedNoiseTex = tex;
  cachedNoiseData = out;
  return { tex, data: out };
}

let cachedStemGeo: THREE.BufferGeometry | null = null;
function getStemGeo() {
  if (cachedStemGeo) return cachedStemGeo;
  const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = [], n = 6;
  for (let k = 0; k <= n; k++) p.push(-1, k / n, 0, 1, k / n, 0);
  for (let k = 0; k < n; k++) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  cachedStemGeo = g;
  return g;
}

let cachedFallbackWhiteTex: THREE.DataTexture | null = null;
function getFallbackWhiteTex() {
  if (cachedFallbackWhiteTex) return cachedFallbackWhiteTex;
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.needsUpdate = true;
  cachedFallbackWhiteTex = tex;
  return tex;
}

function mixIndexFromId(id?: MeadowMixId): number {
  const idx = MEADOW_MIXES.findIndex(m => m.id === id);
  return idx >= 0 ? idx : 0;
}

export function createFlowerTextWorld(host: HTMLElement, options: FlowerTextWorldOptions): GiftWorld & {
  setMeadowMix(index: number): void;
  toggleMeadowTurn(): void;
} {
  const calm = !options.motion || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const R = rng(options.spec.seed || 2027);

  // Resilient WebGL2 renderer matching GiftWorld's safe fallback chain (preserveDrawingBuffer ensures PNG & 3D HTML keepsake captures are always crisp)
  const createResilientRenderer = (): THREE.WebGLRenderer => {
    const attempts: THREE.WebGLRendererParameters[] = [
      { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: options.stage === "studio" ? "default" : "high-performance" },
      { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: false },
      { antialias: false, alpha: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
    ];
    let lastErr: unknown;
    for (const opts of attempts) {
      try {
        const r = new THREE.WebGLRenderer(opts);
        if (r.getContext()) return r;
        r.dispose();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("WebGL unavailable");
  };

  const renderer = createResilientRenderer();
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = true;
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D flower meadow spelling your message");
  host.appendChild(canvas);

  const gpuProfile = detectDeviceGpuProfile(renderer, options.stage);
  canvas.dataset.gpuTier = gpuProfile.tier;
  canvas.dataset.gpuMode = gpuProfile.backendMode;

  // Map Aphrodite GPU tier to meadow blade/shadow/AO budgets (respects Auto / High / Medium / Low selector!)
  const qualityConfig = (() => {
    if (gpuProfile.forced && gpuProfile.preset === "high") {
      return { px: 2.8e6, blades: 0.92, shadow: 2048, samples: gpuProfile.isMobileTileGpu ? 0 : 4, shade: 0.55, ao: true, shadowEvery: 1 };
    }
    if (gpuProfile.tier === "ultra") {
      return { px: 2.2e6, blades: 0.80, shadow: 1536, samples: gpuProfile.isMobileTileGpu ? 0 : 2, shade: 0.45, ao: true, shadowEvery: 2 };
    }
    if (gpuProfile.tier === "high") {
      return { px: 1.5e6, blades: 0.64, shadow: 1024, samples: 0, shade: 0.40, ao: true, shadowEvery: 2 };
    }
    if (gpuProfile.tier === "balanced") {
      return { px: 1.1e6, blades: 0.50, shadow: 1024, samples: 0, shade: 0.34, ao: false, shadowEvery: 3 };
    }
    return { px: 0.78e6, blades: 0.36, shadow: 768, samples: 0, shade: 0.28, ao: false, shadowEvery: 4 };
  })();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 120);

  const { tex: noiseTex, data: noiseData } = getSharedMeadowNoise();
  const sampleNoise = (u: number, v: number, c: number) => {
    const x = (u - Math.floor(u)) * NS, y = (v - Math.floor(v)) * NS;
    const i = x | 0, j = y | 0, a = x - i, b = y - j;
    const i1 = (i + 1) % NS, j1 = (j + 1) % NS;
    const g = (p: number, q: number) => noiseData[(q * NS + p) * 4 + c];
    return mix(mix(g(i, j), g(i1, j), a), mix(g(i, j1), g(i1, j1), a), b) / 255;
  };
  const noise2 = (x: number, z: number) => sampleNoise(x * 0.06, z * 0.06, 1);

  const u = <T,>(value: T) => ({ value });
  const sun = new V3(-0.60, 0.66, -0.42).normalize();
  const U = {
    uTime: u(0), uNoise: u(noiseTex), uWind: u(calm ? 0.35 : 1), uWindDir: u(new THREE.Vector2(0.91, 0.41)),
    uSun: u(sun), uSunCol: u(new THREE.Color(1.34, 1.2, 0.98)), uSky: u(new THREE.Color(0.19, 0.235, 0.265)),
    uBounce: u(new THREE.Color(0.05, 0.075, 0.04)), uFog: u(new THREE.Color(0.006, 0.011, 0.008)),
    uFogR: u(new THREE.Vector2(13, 24)), uShadow: u<THREE.DepthTexture | null>(null),
    uShadowMat: u(new THREE.Matrix4()), uShadowR: u(new V3()), uPix: u(0.001),
    uField: u<THREE.DataTexture | null>(null), uFieldBox: u(new THREE.Vector4()), uCast: u(new THREE.Color(1, 1, 1)),
  };

  const applySkyAtmosphere = (spec: FlowerSpec) => {
    if (spec.sky === "night") {
      U.uSunCol.value.setRGB(0.68, 0.80, 1.18);
      U.uSky.value.setRGB(0.09, 0.13, 0.22);
      U.uBounce.value.setRGB(0.025, 0.04, 0.05);
      U.uFog.value.setRGB(0.004, 0.008, 0.018);
    } else if (spec.sky === "sunset") {
      U.uSunCol.value.setRGB(1.52, 0.96, 0.62);
      U.uSky.value.setRGB(0.24, 0.19, 0.24);
      U.uBounce.value.setRGB(0.08, 0.055, 0.035);
      U.uFog.value.setRGB(0.014, 0.009, 0.008);
    } else if (spec.sky === "dawn") {
      U.uSunCol.value.setRGB(1.42, 1.12, 0.96);
      U.uSky.value.setRGB(0.24, 0.22, 0.27);
      U.uBounce.value.setRGB(0.06, 0.065, 0.05);
      U.uFog.value.setRGB(0.01, 0.011, 0.012);
    } else {
      U.uSunCol.value.setRGB(1.34, 1.2, 0.98);
      U.uSky.value.setRGB(0.19, 0.235, 0.265);
      U.uBounce.value.setRGB(0.05, 0.075, 0.04);
      U.uFog.value.setRGB(0.006, 0.011, 0.008);
    }
  };
  applySkyAtmosphere(options.spec);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const mat = (vertexShader: string, fragmentShader: string, extra: Record<string, { value: unknown }> = {}, o: THREE.ShaderMaterialParameters = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...extra }, side: THREE.DoubleSide, ...o });
    ownedMaterials.push(m);
    return m;
  };

  type ManagedMesh = THREE.Mesh & {
    userData: {
      material: THREE.Material;
      depth?: THREE.Material | null;
      noShadow?: boolean;
      cull?: boolean;
      ranks?: Float32Array;
      blade?: boolean;
      n?: number;
      photoIndex?: number;
    };
  };

  const add = (geo: THREE.BufferGeometry, material: THREE.Material, depth?: THREE.Material | null, o: Record<string, unknown> = {}): ManagedMesh => {
    const m = new THREE.Mesh(geo, material) as unknown as ManagedMesh;
    m.frustumCulled = !!geo.boundingSphere && !!o.cull;
    m.matrixAutoUpdate = Boolean(o.dynamicMatrix);
    m.userData = { material, depth: depth ?? null, ...o };
    scene.add(m);
    return m;
  };

  // Interactive spring wind field over the meadow
  const FW = gpuProfile.lite ? 112 : 168;
  const FH = gpuProfile.lite ? 72 : 104;
  const fx = new Float32Array(FW * FH), fz = new Float32Array(FW * FH);
  const vx = new Float32Array(FW * FH), vz = new Float32Array(FW * FH);
  const half = new Uint16Array(FW * FH * 4);
  const fieldTex = new THREE.DataTexture(half, FW, FH, THREE.RGBAFormat, THREE.HalfFloatType);
  fieldTex.magFilter = fieldTex.minFilter = THREE.LinearFilter;
  U.uField.value = fieldTex;
  ownedTextures.push(fieldTex);

  const rings: { x: number; z: number; a: number; t: number }[] = [];
  let box = { x0: -20, z0: -14.5, w: 40, d: 24 };
  const pointer = { on: false, fresh: false, x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, amt: 0, sx: 0, sy: 0, nx: 0, ny: 0, moved: -9 };

  const stepField = (dt: number) => {
    const k = 46, damp = Math.exp(-5.2 * dt), cw = box.w / FW, cd = box.d / FH, r = 1.5;
    const pw = clamp(Math.hypot(pointer.vx, pointer.vz) / 14);
    for (let i = 0; i < fx.length; i++) { vx[i] = (vx[i] - k * fx[i] * dt) * damp; vz[i] = (vz[i] - k * fz[i] * dt) * damp; }
    if (pointer.amt > 0.01) {
      const i0 = clamp(((pointer.x - r - box.x0) / cw) | 0, 0, FW - 1);
      const i1 = clamp((((pointer.x + r - box.x0) / cw) + 1) | 0, 0, FW - 1);
      const j0 = clamp(((pointer.z - r - box.z0) / cd) | 0, 0, FH - 1);
      const j1 = clamp((((pointer.z + r - box.z0) / cd) + 1) | 0, 0, FH - 1);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = box.x0 + (i + 0.5) * cw - pointer.x, dz = box.z0 + (j + 0.5) * cd - pointer.z, d = Math.hypot(dx, dz);
          if (d > r) continue;
          const q = 1 - d / r, f = q * q * (3 - 2 * q) * pointer.amt, n = j * FW + i, g = 46 * dt * f;
          vx[n] += ((dx / (d + 0.12)) * 1.05 + pointer.vx * 0.055 * pw) * g;
          vz[n] += ((dz / (d + 0.12)) * 1.05 + pointer.vz * 0.055 * pw) * g;
        }
      }
    }
    for (const w of rings) {
      w.t += dt;
      const rad = w.t * 7.5, amp = w.a * Math.exp(-w.t * 1.5);
      if (w.t > 2.4) continue;
      for (let j = 0, n = 0; j < FH; j++) {
        for (let i = 0; i < FW; i++, n++) {
          const dx = box.x0 + (i + 0.5) * cw - w.x, dz = box.z0 + (j + 0.5) * cd - w.z, d = Math.hypot(dx, dz);
          const e = (d - rad) / 0.8;
          if (e > 2 || e < -2) continue;
          const g = (Math.exp(-e * e) * amp * 34 * dt) / (d + 0.1);
          vx[n] += dx * g;
          vz[n] += dz * g;
        }
      }
    }
    while (rings.length && rings[0].t > 2.4) rings.shift();
    const H = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < fx.length; i++) {
      fx[i] = clamp(fx[i] + vx[i] * dt, -1.6, 1.6);
      fz[i] = clamp(fz[i] + vz[i] * dt, -1.6, 1.6);
      half[i * 4] = H(Math.abs(fx[i]) < 1e-4 ? 0 : fx[i]);
      half[i * 4 + 1] = H(Math.abs(fz[i]) < 1e-4 ? 0 : fz[i]);
    }
    fieldTex.needsUpdate = true;
  };
  const readField = (x: number, z: number): [number, number] => {
    const i = clamp((((x - box.x0) / box.w) * FW) | 0, 0, FW - 1);
    const j = clamp((((z - box.z0) / box.d) * FH) | 0, 0, FH - 1);
    const n = j * FW + i;
    return [fx[n], fz[n]];
  };
  const windAt = (x: number, z: number, t: number): [number, number] => {
    const d = U.uWindDir.value;
    const g = sampleNoise(x * 0.021 - d.x * t * 0.03, z * 0.021 - d.y * t * 0.03, 0);
    const f = sampleNoise(x * 0.083 - d.x * t * 0.085, z * 0.083 - d.y * t * 0.085, 1);
    const a = U.uWind.value * (0.05 + 0.42 * smooth(0.36, 0.78, g)) * (0.55 + 0.9 * f);
    const b = U.uWind.value * (f - 0.5) * 0.22;
    return [d.x * a - d.y * b, d.y * a + d.x * b];
  };

  // Species materials (supporting our procedural Aphrodite petal finishes globally!)
  const SPECIES = getMeadowSpecies();
  const stemGeo = getStemGeo();
  const flowerDepth = mat(S.flowerDepthVert, S.depthFrag);
  const stemMat = mat(S.stemVert(), S.stemFrag);
  const stemDepth = mat(S.stemVert(), S.depthFrag);
  const fallbackTex = getFallbackWhiteTex();

  const speciesMats = SPECIES.map(sp =>
    mat(S.flowerVert, S.flowerFrag, {
      ...sp.uniforms,
      uPetalTex: u(fallbackTex),
      uUseFinish: u(0),
      uAlphaCut: u(0),
      uPetalEmit: u(new THREE.Color(0, 0, 0)),
    }),
  );

  let activeFinishTextures: THREE.Texture[] = [];
  let appliedFinishKey = "";
  const applyPetalFinish = (finish: PetalFinish | undefined, seed: number) => {
    // Always dress meadow flowers with Aphrodite's own procedural petal textures:
    // rich botanical texture blend (0.42) by default, and full vivid artistic finish (0.90 + alpha cutouts/glow) when requested!
    const effectiveFinish: PetalFinish = finish ?? "randomized";
    const key = `${finish ?? "botanical"}:${seed}`;
    if (key === appliedFinishKey) return;
    appliedFinishKey = key;
    activeFinishTextures.forEach(t => t.dispose());
    activeFinishTextures = [];
    const blend = finish ? 0.90 : 0.42;
    SPECIES.forEach((sp, idx) => {
      const m = speciesMats[idx];
      const tone = { base: sp.c[0], body: sp.c[1], edge: sp.c[2], vein: sp.c[0], sheen: sp.c[2] };
      const specTex = createPetalFinishTextures(tone, effectiveFinish, idx % 3, seed + idx * 13);
      activeFinishTextures.push(specTex.map, specTex.bumpMap);
      m.uniforms.uPetalTex.value = specTex.map;
      m.uniforms.uUseFinish.value = blend;
      m.uniforms.uAlphaCut.value = finish && specTex.alphaTest > 0.05 ? 1 : 0;
      (m.uniforms.uPetalEmit.value as THREE.Color)
        .copy(specTex.emissive)
        .multiplyScalar(finish ? specTex.emissiveIntensity * 0.55 : specTex.emissiveIntensity * 0.14);
    });
  };
  applyPetalFinish(options.spec.petalFinish, options.spec.seed);

  // Loose petals pool
  const LN = gpuProfile.lite ? 120 : 220;
  type LoosePetal = { s: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; rest: number; ph: number; ax: THREE.Vector3; w: number; q: THREE.Quaternion; c: THREE.Color };
  const loose: LoosePetal[] = Array.from({ length: LN }, () => ({
    s: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, rest: 0, ph: 0, ax: new V3(0, 1, 0), w: 0, q: new THREE.Quaternion(), c: new THREE.Color(1, 1, 1),
  }));
  const lp = new Float32Array(LN * 4), lq = new Float32Array(LN * 4), lc = new Float32Array(LN * 3);
  let li = 0;

  const looseAttrs: THREE.InstancedBufferAttribute[] = [];
  const looseMesh = (() => {
    const g = new THREE.InstancedBufferGeometry();
    const b = new THREE.PlaneGeometry(1, 1, 5, 4);
    const p = b.attributes.position, uv = b.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + 0.5, v = p.getY(i) * 2;
      const w = 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(a * 0.94 + 0.03, 0.75)), 0.7);
      p.setXYZ(i, a - 0.5, 0.16 * (a - 0.5) ** 2 * 2 + 0.1 * v * v * w * 2, v * w);
      uv.setXY(i, a, v);
    }
    b.computeVertexNormals();
    g.index = b.index;
    for (const k in b.attributes) g.setAttribute(k, b.attributes[k]);
    const at = (name: string, arr: Float32Array, size: number) => {
      const q = new THREE.InstancedBufferAttribute(arr, size);
      q.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, q);
      looseAttrs.push(q);
      return q;
    };
    at("iP", lp, 4); at("iQ", lq, 4); at("iCol", lc, 3);
    g.instanceCount = LN;
    ownedGeos.push(g, b);
    return add(g, mat(S.looseVert, S.looseFrag), mat(S.looseVert, S.depthFrag));
  })();

  const qa = new THREE.Quaternion(), axVec = new V3(), V3Y = new V3(0, 1, 0);
  const shed = (x: number, y: number, z: number, sp: MeadowSpecies, n: number, wx: number, wz: number) => {
    for (let k = 0; k < n; k++) {
      const q = loose[li = (li + 1) % LN];
      const c = sp.alt && R() < 0.5 ? (sp.uniforms.uA1.value as THREE.Color) : sp.petalColor;
      q.s = sp.R * (0.42 + R() * 0.3);
      q.x = x + (R() - 0.5) * 0.2;
      q.y = y + 0.08;
      q.z = z + (R() - 0.5) * 0.2;
      q.vx = wx * 0.1 + (R() - 0.5) * 1.1;
      q.vy = 1 + R() * 1.2;
      q.vz = wz * 0.1 + (R() - 0.5) * 1.1;
      q.t = 0; q.rest = 0; q.ph = R() * 9;
      q.ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      q.w = 3 + R() * 5;
      q.q.setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6));
      q.c.copy(c);
    }
  };
  const stepLoose = (dt: number, t: number) => {
    for (let i = 0; i < LN; i++) {
      const q = loose[i], k = i * 4;
      if (!q.s) { lp[k + 3] = 0; continue; }
      q.t += dt;
      const floorY = 0.5 + 0.14 * Math.sin(q.ph * 7);
      if (!q.rest) {
        const w = windAt(q.x, q.z, t), dr = Math.exp(-2.2 * dt);
        q.vx = (q.vx + (w[0] * 7 + Math.sin(q.t * 3.4 + q.ph) * 2.2) * dt) * dr;
        q.vz = (q.vz + (w[1] * 7 + Math.cos(q.t * 2.9 + q.ph) * 2.2) * dt) * dr;
        q.vy = (q.vy - 2.9 * dt) * Math.exp(-2.6 * dt);
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        q.q.premultiply(qa.setFromAxisAngle(axVec.copy(q.ax).addScaledVector(V3Y, Math.sin(q.t * 2)).normalize(), q.w * dt));
        if (q.y < floorY) { q.y = floorY; q.rest = 1e-3; }
      } else {
        q.rest += dt;
        if (q.rest > 5) { q.s = 0; lp[k + 3] = 0; continue; }
      }
      lp[k] = q.x; lp[k + 1] = q.y; lp[k + 2] = q.z; lp[k + 3] = q.s * (1 - smooth(4, 5, q.rest));
      lq[k] = q.q.x; lq[k + 1] = q.q.y; lq[k + 2] = q.q.z; lq[k + 3] = q.q.w;
      lc[i * 3] = q.c.r; lc[i * 3 + 1] = q.c.g; lc[i * 3 + 2] = q.c.b;
    }
    looseAttrs.forEach(a => { a.needsUpdate = true; });
  };

  // Floating pollen motes
  const motes = (() => {
    const n = gpuProfile.lite ? 130 : 220;
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = R();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(a, 4));
    ownedGeos.push(g);
    const mMat = mat(S.moteVert, S.moteFrag, { uPx: u(1000), uBox: u(new V3(28, 2.6, 18)), uPtr: u(new THREE.Vector4()) }, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Points(g, mMat);
    m.frustumCulled = false;
    m.userData = { material: mMat, noShadow: true };
    scene.add(m);
    return m;
  })();

  // Flower bed class (one botanical species per glyph or wild grass scatter)
  type FlowerItem = {
    x: number; z: number; r: number; o: number; h: number; bx: number; bz: number; full: number; rnd: number; hue: number;
    sx: number; sz: number; spin: number; turn: number; sv: number; ox: number; oz: number; vx: number; vz: number;
    tx: number; tz: number; wx: number; wz: number; lift: number; lv: number; at: number; off: number; open: number; shed: boolean;
  };

  class Bed {
    sp: MeadowSpecies;
    wild: boolean;
    live = false;
    f: FlowerItem[];
    data: Float32Array;
    ib: THREE.InstancedInterleavedBuffer;
    heads: ManagedMesh;
    stems: ManagedMesh;

    constructor(list: FlowerSpot[], sp: MeadowSpecies, seed: number, wild = false) {
      this.sp = sp;
      this.wild = wild;
      const r = rng(seed);
      this.f = list.map(f => {
        const a = r() * 6.283, lean = 0.1 + Math.pow(r(), 1.6) * 0.48, bud = !wild && r() < 0.06;
        return {
          x: f.x, z: f.z, r: f.r, o: f.o || 0, h: wild ? 0.6 + r() * 0.22 : 0.78 + r() * 0.3 + f.r * 0.35,
          bx: Math.cos(a) * lean - 0.1, bz: Math.sin(a) * lean + 0.05, full: bud ? 0.45 + r() * 0.2 : 0.86 + r() * 0.17,
          rnd: r(), hue: r() * 2 - 1, sx: f.x + (r() - 0.5) * 0.22, sz: f.z + (r() - 0.5) * 0.22,
          spin: r() * 6.283, turn: (r() < 0.5 ? -1 : 1) * sp.turn * (0.6 + r() * 0.8), sv: 0,
          ox: 0, oz: 0, vx: 0, vz: 0, tx: 0, tz: 0, wx: 0, wz: 0, lift: 0, lv: 0, at: 1e9, off: 1e9, open: 0, shed: false,
        };
      });
      this.data = new Float32Array(Math.max(1, this.f.length) * 16);
      this.ib = new THREE.InstancedInterleavedBuffer(this.data, 16);
      this.ib.setUsage(THREE.DynamicDrawUsage);
      const inst = (geo: THREE.BufferGeometry) => {
        const g = new THREE.InstancedBufferGeometry();
        g.index = geo.index;
        for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
        (["iPos", "iDir", "iMis", "iBase"] as const).forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
        g.instanceCount = 0;
        return g;
      };
      this.heads = add(inst(sp.geometry), speciesMats[sp.id], flowerDepth);
      this.stems = add(inst(stemGeo), stemMat, stemDepth);
      this.show(wild);
    }
    show(v: boolean) { this.live = v; this.heads.visible = this.stems.visible = v; }
    open(start: number, origin: { x: number; z: number } | null, span = 1.45) {
      this.show(true);
      for (const f of this.f) {
        f.at = start + (origin ? Math.hypot(f.x - origin.x, f.z - origin.z) / 5.2 : f.o * span) + f.rnd * 0.25;
        f.off = 1e9;
        f.shed = false;
        f.sv = 2.2 * Math.sign(f.turn);
      }
    }
    close(start: number, origin: { x: number; z: number } | null, span = 1.45) {
      for (const f of this.f) {
        f.off = start + (origin ? Math.hypot(f.x - origin.x, f.z - origin.z) / 5.2 : f.o * span) + f.rnd * 0.15;
      }
    }
    update(t: number, dt: number) {
      const D = this.data, spinOn = calm ? 0 : 1, damp = Math.exp(-4.6 * dt), pa = pointer.amt;
      let alive = this.wild, k = -16;
      for (let i = 0; i < this.f.length; i++) {
        const f = this.f[i];
        if (this.wild) {
          if (t > f.off + 0.7) f.at = f.off = 1e9;
          if (f.at > 1e8 && pa > 0.4 && (f.x - pointer.x) ** 2 + (f.z - pointer.z) ** 2 < 0.95) this.wake(f, t);
        }
        const grow = clamp((t - f.at) / 1.1), shut = clamp((t - f.off) / 0.62);
        if (shut < 1) alive = true;
        if (grow <= 0 || shut >= 1) { f.open = 0; continue; }
        k += 16;
        if (shut > 0.25 && !f.shed) { f.shed = true; if (R() < (this.wild ? 0.12 : 0.28)) shed(f.x + f.ox, f.h, f.z + f.oz, this.sp, 1, 0, 0); }
        const dx = f.x - pointer.x, dz = f.z - pointer.z, d2 = dx * dx + dz * dz, d = Math.sqrt(d2) + 1e-4;
        const near = Math.exp(-d2 / 1.1) * pa, wide = Math.exp(-d2 / 7) * pa;
        const w = windAt(f.x, f.z, t), g = readField(f.x, f.z), fl = Math.sin(t * (2 + f.rnd * 2) + f.rnd * 40) * 0.012;
        const swayScale = this.wild ? 1 : clamp(f.r / 0.28, 0.36, 1);
        const gx = (w[0] * 0.34 + g[0] * 0.22 + (dx / d) * near * 0.16 + fl) * swayScale;
        const gz = (w[1] * 0.34 + g[1] * 0.22 + (dz / d) * near * 0.16 - fl) * swayScale;
        f.vx = (f.vx + (gx - f.ox) * 60 * dt) * damp;
        f.vz = (f.vz + (gz - f.oz) * 60 * dt) * damp;
        f.ox += f.vx * dt; f.oz += f.vz * dt;
        const face = wide * Math.min(1, d * 1.4) * 0.62;
        const ax = f.bx * (1 - wide * 0.75) + f.ox * 0.7 - (dx / d) * face;
        const az = f.bz * (1 - wide * 0.75) + f.oz * 0.7 - (dz / d) * face;
        f.wx = (f.wx + (ax - f.tx) * 48 * dt) * damp;
        f.wz = (f.wz + (az - f.tz) * 48 * dt) * damp;
        f.tx += f.wx * dt; f.tz += f.wz * dt;
        f.lv = (f.lv + (near - f.lift) * 90 * dt) * Math.exp(-7 * dt);
        f.lift += f.lv * dt;
        f.sv += f.turn * 22 * near * dt; f.sv *= Math.exp(-1.5 * dt);
        f.spin += (f.turn * spinOn + f.sv) * dt;
        const q = 1 - Math.pow(1 - clamp(grow * 1.5), 3), p = clamp((grow - 0.22) / 0.78);
        const back = 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2), e = shut * shut * (3 - 2 * shut);
        const open = Math.max(0, back) * f.full * (1 - e) + f.lift * 0.1;
        const sc = f.r * (0.18 + 0.82 * q) * (1 + f.lift * 0.34) * (1 - Math.pow(clamp((shut - 0.3) / 0.7), 2)) * Math.min(1, grow * 8);
        const h = f.h * (0.55 + 0.45 * q) * (1 - e * 0.25) + f.lift * 0.42 - (f.ox * f.ox + f.oz * f.oz) * 0.5;
        const nx = f.tx, nz = f.tz, l = 1 / Math.hypot(nx, 1, nz);
        D[k] = f.x + f.ox; D[k + 1] = h; D[k + 2] = f.z + f.oz; D[k + 3] = sc;
        D[k + 4] = nx * l; D[k + 5] = l; D[k + 6] = nz * l; D[k + 7] = f.spin;
        D[k + 8] = open; D[k + 9] = f.rnd; D[k + 10] = f.lift; D[k + 11] = f.hue;
        D[k + 12] = f.sx; D[k + 13] = f.sz;
        f.open = open;
        if (near > 0.3 && !this.wild && R() < dt * 0.9 * clamp(Math.hypot(pointer.vx, pointer.vz) / 9)) {
          shed(D[k], h, D[k + 2], this.sp, 1, pointer.vx, pointer.vz);
        }
      }
      const count = k / 16 + 1;
      (this.heads.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
      (this.stems.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
      this.ib.needsUpdate = true;
      if (!alive) this.show(false);
    }
    wake(f: FlowerItem, t: number) { f.at = t + f.rnd * 0.22; f.off = t + 3.2 + f.rnd * 3.4; f.shed = false; f.sv = 2 * Math.sign(f.turn); }
    dispose() {
      scene.remove(this.heads, this.stems);
      this.heads.geometry.dispose();
      this.stems.geometry.dispose();
    }
  }

  type DigitSlot = { i: number; glyph: GlyphGroup; beds: (Bed | undefined)[]; sp: MeadowSpecies | null; bed: Bed | null; since: number };
  let digits: DigitSlot[] = [];
  let wilds: Bed[] = [];
  let ground: (GroundLayer & { i: number; den: { value: number }; last: number; meshes: ManagedMesh[] })[] = [];
  let soil: ManagedMesh | null = null;
  let photoMeshes: ManagedMesh[] = [];
  let photoTexDisposables: THREE.Texture[] = [];
  let photoMatDisposables: THREE.Material[] = [];
  let photoGeo: THREE.PlaneGeometry | null = null;
  const photoDepthMat = mat(S.photoDepthVert, S.depthFrag);
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin("anonymous");

  let latestSpec = options.spec;
  let currentCollage: CollageInput | null = options.collage ?? null;
  let currentText = (options.spec.meadowText?.text || "2027").trim() || "2027";
  let currentLayout: TextMeadowLayout | null = null;
  let layoutMode: "row" | "stack" | null = null;
  let nearFn: (x: number, z: number) => number = () => 9;

  let mixNow = mixIndexFromId(options.spec.meadowText?.mix);
  const density = Array.from(MEADOW_MIXES[mixNow].d);
  const cast = new THREE.Color(MEADOW_MIXES[mixNow].cast);
  U.uCast.value.copy(cast);

  const lastUsed = SPECIES.map(() => -1);
  let useCount = 0;
  let turning = !calm;
  let clock = 0;
  let nextTurn = 7.5;
  let turnOf = 0;

  const pickNextSpecies = (d: DigitSlot): MeadowSpecies => {
    const now = digits.map(x => x.sp);
    const side = [digits[d.i - 1], digits[d.i + 1]].filter(Boolean).map(x => x.sp?.hue);
    const ok = SPECIES.filter(s => !now.includes(s) && s.hue !== d.sp?.hue && !side.includes(s.hue)).sort((a, b) => lastUsed[a.id] - lastUsed[b.id]);
    return ok[0] || SPECIES[((d.sp?.id ?? 0) + 1) % SPECIES.length];
  };

  const setDigitSpecies = (d: DigitSlot, sp: MeadowSpecies, t: number, origin: { x: number; z: number } | null, span = 1.4) => {
    if (d.bed && d.bed.live) d.bed.close(t, origin, span);
    const iconic = currentText === "2027";
    const b = (d.beds[sp.id] ||= new Bed(scatterGlyphFlowers(d.glyph, sp, 500 + d.i * 61 + sp.id * 7, iconic), sp, 900 + d.i * 61 + sp.id * 7));
    b.open(t + (d.sp ? 0.1 : 0), origin, span);
    d.bed = b;
    d.sp = sp;
    d.since = t;
    lastUsed[sp.id] = ++useCount;
  };

  const clearPhotos = () => {
    for (const m of photoMeshes) scene.remove(m);
    photoMeshes = [];
    photoTexDisposables.forEach(t => t.dispose());
    photoTexDisposables = [];
    photoMatDisposables.forEach(m => m.dispose());
    photoMatDisposables = [];
  };

  const plantPhotos = () => {
    clearPhotos();
    if (!currentCollage || !currentCollage.photos.length || !currentLayout) return;
    const { span, glyphs, isWide } = currentLayout;
    const photos = currentCollage.photos.slice(0, 8);
    if (!photoGeo) {
      // Unit 1x1 plane scaled per photo's true orientation (landscape / square / portrait) for zero stretching
      photoGeo = new THREE.PlaneGeometry(1, 1);
      photoGeo.rotateX(-Math.PI / 2);
      ownedGeos.push(photoGeo);
    }

    // 1. Guaranteed-visible safe bounds inside the camera frustum so NO photo ever clips off top/bottom/side edges!
    const baseScale = isWide ? (photos.length > 4 ? 0.88 : 0.98) : (photos.length > 4 ? 0.70 : 0.78);
    const cardRadius = 1.28 * baseScale;
    const safeHalfX = Math.max(3.2, span[0] * 0.445 - cardRadius);
    const safeHalfZ = Math.max(2.6, span[1] * 0.425 - cardRadius);

    // 2. Group glyphs into horizontal text rows so photos naturally hug the left & right flanks beside each row!
    type RowBand = { z: number; minX: number; maxX: number; minZ: number; maxZ: number };
    const rows: RowBand[] = [];
    for (const g of glyphs) {
      let band = rows.find(b => Math.abs(b.z - g.cz) < 1.8);
      if (!band) {
        band = { z: g.cz, minX: g.cx - g.halfW, maxX: g.cx + g.halfW, minZ: g.cz - g.halfH, maxZ: g.cz + g.halfH };
        rows.push(band);
      } else {
        band.minX = Math.min(band.minX, g.cx - g.halfW);
        band.maxX = Math.max(band.maxX, g.cx + g.halfW);
        band.minZ = Math.min(band.minZ, g.cz - g.halfH);
        band.maxZ = Math.max(band.maxZ, g.cz + g.halfH);
      }
    }
    rows.sort((a, b) => a.z - b.z);

    const textMinZ = rows.length ? Math.min(...rows.map(r => r.minZ)) : -2;
    const textMaxZ = rows.length ? Math.max(...rows.map(r => r.maxZ)) : 2;

    // 3. Score open meadow spots strictly inside the safe visible viewport, prioritizing cozy sides right beside the letters!
    const pr = rng((latestSpec.seed || 7) + 409);
    const minLetterGap = isWide ? 1.52 * baseScale : 1.30 * baseScale;
    const minPhotoSep = isWide ? 2.85 * baseScale : 2.35 * baseScale;

    type Candidate = { x: number; z: number; score: number; side: "left" | "right" | "top" | "bottom" };
    const candidates: Candidate[] = [];
    const stepX = isWide ? 0.50 : 0.42;
    const stepZ = isWide ? 0.50 : 0.42;

    for (let x = -safeHalfX; x <= safeHalfX; x += stepX) {
      for (let z = -safeHalfZ; z <= safeHalfZ; z += stepZ) {
        const dLetter = nearFn(x, z);
        if (dLetter < minLetterGap) continue;
        // Never squeeze a Polaroid into the narrow gap between adjacent letters inside the same text row!
        if (rows.some(r => z >= r.minZ - 0.35 && z <= r.maxZ + 0.35 && x >= r.minX - 0.25 && x <= r.maxX + 0.25)) continue;

        let nearestRow = rows[0];
        let bestRowDz = 1e9;
        for (const r of rows) {
          const dz = Math.abs(z - r.z);
          if (dz < bestRowDz) { bestRowDz = dz; nearestRow = r; }
        }

        // Cozy hugging distance beside letter strokes (~2.15 world units: right beside letters, never touching!)
        const idealDist = isWide ? 2.15 : 1.90;
        let score = -Math.abs(dLetter - idealDist) * 2.5;

        let side: Candidate["side"] = z < (textMinZ + textMaxZ) * 0.5 ? "top" : "bottom";
        if (nearestRow && Math.abs(z - nearestRow.z) <= (nearestRow.maxZ - nearestRow.minZ) * 0.68) {
          if (x < nearestRow.minX - 0.55) {
            side = "left";
            score += isWide ? 3.5 : 1.4;
          } else if (x > nearestRow.maxX + 0.55) {
            side = "right";
            score += isWide ? 3.5 : 1.4;
          }
        }
        if (!isWide && (z < textMinZ - 0.35 || z > textMaxZ + 0.35)) {
          score += 2.3;
        }
        // Keep away from extreme viewport corners & UI controls (top-left pill, top-right icons, bottom-left grass bar)
        const edgeMarginX = (safeHalfX - Math.abs(x)) / Math.max(1, safeHalfX);
        const edgeMarginZ = (safeHalfZ - Math.abs(z)) / Math.max(1, safeHalfZ);
        score += Math.min(edgeMarginX, 0.35) * 1.4 + Math.min(edgeMarginZ, 0.35) * 1.8;
        if (x > safeHalfX * 0.52 && z < -safeHalfZ * 0.52) score -= 2.4;
        if (x < -safeHalfX * 0.52 && z < -safeHalfZ * 0.58) score -= 1.8;
        if (x < -safeHalfX * 0.38 && z > safeHalfZ * 0.60) score -= 2.2;
        score += (pr() - 0.5) * 0.22;

        candidates.push({ x, z, score, side });
      }
    }
    candidates.sort((a, b) => b.score - a.score);

    // 4. Pick balanced placements alternating left/right flanks beside letters so photos frame the text naturally!
    const placed: { x: number; z: number; side: Candidate["side"] }[] = [];
    const desiredOrder: Candidate["side"][] = isWide
      ? ["left", "right", "right", "left", "left", "right", "top", "bottom"]
      : ["top", "bottom", "top", "bottom", "left", "right", "top", "bottom"];

    const pickSpot = (preferSide: Candidate["side"], strictSep: number): Candidate | null => {
      for (const c of candidates) {
        if (c.side !== preferSide) continue;
        if (placed.some(q => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < strictSep * strictSep)) continue;
        return c;
      }
      for (const c of candidates) {
        if (placed.some(q => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < strictSep * strictSep)) continue;
        return c;
      }
      return null;
    };

    const applyCardDimensions = (mesh: ManagedMesh, matRef: THREE.ShaderMaterial, imgAspect: number, scaleMul: number) => {
      const clampedAspect = clamp(imgAspect || 1, 0.55, 2.0);
      // Match Polaroid card shape cleanly to the photo's natural orientation + exact object-fit: cover in shader:
      // Landscape -> Instax Wide (2.14 x 1.86), Square -> Classic Polaroid (1.76 x 2.06), Portrait -> Tall Polaroid (1.58 x 2.16)
      let cardW = 1.76;
      let cardH = 2.06;
      if (clampedAspect > 1.18) {
        cardW = 2.14;
        cardH = 1.86;
      } else if (clampedAspect < 0.85) {
        cardW = 1.58;
        cardH = 2.16;
      }
      const frameAspect = (cardW * 0.864) / (cardH * 0.753);
      matRef.uniforms.uImgAspect.value = clampedAspect;
      matRef.uniforms.uFrameAspect.value = frameAspect;
      mesh.scale.set(cardW * scaleMul, 1, cardH * scaleMul);
      mesh.updateMatrix();
    };

    for (let idx = 0; idx < photos.length; idx++) {
      const p = photos[idx];
      const pref = desiredOrder[idx % desiredOrder.length];
      const chosen = pickSpot(pref, minPhotoSep) || pickSpot(pref, minPhotoSep * 0.78);
      if (!chosen) continue;
      placed.push({ x: chosen.x, z: chosen.z, side: chosen.side });

      const initAspect = typeof p.ratio === "number" && p.ratio > 0.2 && p.ratio < 5 ? p.ratio : 1.0;
      const photoMat = new THREE.ShaderMaterial({
        vertexShader: S.photoVert,
        fragmentShader: S.photoFrag,
        uniforms: {
          ...U,
          uPhoto: u(fallbackTex),
          uHasPhoto: u(0),
          uImgAspect: u(initAspect),
          uFrameAspect: u(0.98),
        },
        side: THREE.DoubleSide,
      });
      photoMatDisposables.push(photoMat);

      const mesh = add(photoGeo, photoMat, photoDepthMat, { dynamicMatrix: true, photoIndex: idx });
      const s = baseScale * (0.96 + pr() * 0.08);
      const inwardTilt = (chosen.x < 0 ? 1 : -1) * (0.05 + pr() * 0.11) * (idx % 2 === 0 ? 1 : -0.85);
      mesh.position.set(chosen.x, 0.78 + pr() * 0.04, chosen.z);
      mesh.rotation.set(0, inwardTilt, 0);
      applyCardDimensions(mesh, photoMat, initAspect, s);
      photoMeshes.push(mesh);

      if (!p.video && p.url) {
        const bindLoadedTex = (tex: THREE.Texture) => {
          if (disposed) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          photoTexDisposables.push(tex);
          photoMat.uniforms.uPhoto.value = tex;
          photoMat.uniforms.uHasPhoto.value = 1;
          const img = tex.image as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number } | undefined;
          const nw = img?.naturalWidth || img?.width || 0;
          const nh = img?.naturalHeight || img?.height || 0;
          if (nw > 0 && nh > 0) {
            applyCardDimensions(mesh, photoMat, nw / nh, s);
          }
          shadowDirty = true;
        };
        texLoader.load(
          p.url,
          bindLoadedTex,
          undefined,
          () => {
            if (p.backup) texLoader.load(p.backup, bindLoadedTex);
          },
        );
      }
    }
  };

  const thin = (force = false) => {
    for (const l of ground) {
      const d = density[l.i];
      if (!force && Math.abs(d - l.last) < 1e-4) continue;
      l.last = d;
      l.den.value = d;
      for (const m of l.meshes) {
        const r = m.userData.ranks!;
        const lim = d * 1.14 + 0.03;
        let a = 0, b = r.length;
        while (a < b) { const c = (a + b) >> 1; if (r[c] < lim) a = c + 1; else b = c; }
        m.userData.n = d < 0.004 ? 0 : Math.floor(a * (l.kind === "blade" ? qualityConfig.blades : Math.min(1, qualityConfig.blades + 0.2)));
      }
    }
  };

  const plantAll = (kind: "row" | "stack") => {
    layoutMode = kind;
    for (const d of digits) d.beds.forEach(b => b?.dispose());
    ground.forEach(l => l.meshes.forEach(m => { scene.remove(m); m.geometry.dispose(); }));
    if (soil) { scene.remove(soil); soil.geometry.dispose(); soil = null; }
    wilds.forEach(b => b.dispose());
    wilds = [];

    const wide = kind === "row";
    const built = buildTextMeadowLayout(currentText, wide);
    currentLayout = built;
    const { core, area, glyphs } = built;

    box = { x0: area.x0, z0: area.z0, w: area.x1 - area.x0, d: area.z1 - area.z0 };
    U.uFieldBox.value.set(box.x0, box.z0, 1 / box.w, 1 / box.d);
    fx.fill(0); fz.fill(0); vx.fill(0); vz.fill(0);
    U.uFogR.value.set(wide ? 12.5 : 11, wide ? 23 : 20);

    digits = glyphs.map((glyph, i) => ({ i, glyph, beds: [], sp: null, bed: null, since: 0 }));

    // Bake distance field to all glyph strokes so grass parts cleanly around every letter and photos never collide!
    const gw = 240, gh = Math.max(40, Math.round((gw * box.d) / box.w));
    const dist = new Float32Array(gw * gh).fill(9);
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const x = box.x0 + ((i + 0.5) / gw) * box.w;
        const z = box.z0 + ((j + 0.5) / gh) * box.d;
        let m = 1e9;
        for (const d of digits) {
          if (Math.abs(x - d.glyph.cx) > d.glyph.halfW + 1.8 || Math.abs(z - d.glyph.cz) > d.glyph.halfH + 1.8) continue;
          const pts = d.glyph.points;
          const stride = pts.length > 140 ? 3 : 2;
          for (let k = 0; k < pts.length; k += stride) {
            const p = pts[k], q = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (q < m) m = q;
          }
        }
        dist[j * gw + i] = Math.sqrt(Math.min(m, 81)) / 1.08;
      }
    }
    nearFn = (x: number, z: number) =>
      dist[clamp((((z - box.z0) / box.d) * gh) | 0, 0, gh - 1) * gw + clamp((((x - box.x0) / box.w) * gw) | 0, 0, gw - 1)];

    const densityScale = gpuProfile.lite ? 0.65 : 1.0;
    ground = plantMeadowGround({ area, core, near: nearFn, noise: noise2, seed: (latestSpec.seed || 7), densityScale }).map((l, i) => {
      const den = { uDensity: u(0) };
      const ex: Record<string, { value: unknown }> = l.kind === "blade" && l.bladeDef
        ? { uRoot: u(new THREE.Color(l.bladeDef.col[0])), uTip: u(new THREE.Color(l.bladeDef.col[1])), uGloss: u(l.bladeDef.gloss), ...den }
        : den;
      const m = l.kind === "blade" ? mat(S.bladeVert, S.bladeFrag, ex) : mat(S.plantVert, S.plantFrag, ex);
      const dm = l.kind === "blade" ? mat(S.bladeDepthVert, S.depthFrag, den) : mat(S.plantDepthVert, S.depthFrag, den);
      return {
        ...l,
        i,
        den: den.uDensity,
        last: -1,
        meshes: l.chunks.map(c => add(c.g, m, dm, { cull: true, ranks: c.ranks, blade: l.kind === "blade" })),
      };
    });

    // Sleeping wildflowers that wake up where the cursor or finger brushes the grass
    const wr = rng(77);
    const maxWilds = gpuProfile.lite ? 280 : 480;
    const spots: FlowerSpot[] = [];
    for (let t = 0; t < 3200 && spots.length < maxWilds; t++) {
      const x = mix(core.x0, core.x1, wr()), z = mix(core.z0, core.z1, wr());
      if (nearFn(x, z) > 0.82 && spots.every(q => (q.x - x) ** 2 + (q.z - z) ** 2 > 0.15)) {
        spots.push({ x, z, r: 0.1 + wr() * 0.075, o: 0 });
      }
    }
    wilds = ([[8, 0.1], [0, -0.005], [1, 0.04], [9, 0.03]] as const).map(([id, more], i) =>
      new Bed(spots.filter((_, k) => k % 4 === i).map(q => ({ ...q, r: q.r + more * 0.4 })), SPECIES[id], 300 + i, true),
    );

    const sg = new THREE.PlaneGeometry(90, 90);
    sg.rotateX(-Math.PI / 2);
    soil = add(sg, mat(S.soilVert, S.soilFrag), null, { noShadow: true });

    const initialIds = initialSpeciesForGlyphs(digits.length, latestSpec.colors.length ? latestSpec.colors : undefined);
    digits.forEach((d, i) => {
      const stagger = Math.min(1.6, i * (digits.length > 6 ? 0.09 : 0.18));
      setDigitSpecies(d, SPECIES[initialIds[i] % SPECIES.length], clock + 0.02 + stagger, null, 1.1);
    });

    plantPhotos();
    thin(true);
    shadowDirty = true;
  };

  // Camera state
  const view = { tilt: 13, az: 0, zoom: 1, tx: 0, tz: 0, gt: 13, ga: 0, gz: 1, gx: 0, gy: 0, px: 0, py: 0, intro: calm ? 1 : 0 };
  let fit = 30, W = 1, H = 1, insetRight = 0, insetNow = 0;

  const aim = (dt: number) => {
    const e = 1 - Math.exp(-5 * dt);
    view.tilt += (view.gt - view.tilt) * e;
    view.az += (view.ga - view.az) * e;
    view.zoom += (view.gz - view.zoom) * e;
    view.tx += (view.gx - view.tx) * e;
    view.tz += (view.gy - view.tz) * e;
    insetNow += (insetRight - insetNow) * e;

    const s = calm ? 0 : 1, pe = 1 - Math.exp(-2.6 * dt);
    view.px += ((pointer.on ? pointer.nx : 0) * s - view.px) * pe;
    view.py += ((pointer.on ? pointer.ny : 0) * s - view.py) * pe;
    if (view.intro < 1) view.intro = Math.min(1, view.intro + dt / 2.8);
    const k = 1 - Math.pow(1 - view.intro, 3), q = 1 - k;
    const tilt = ((view.tilt + view.py * 2.4 + q * 34) * Math.PI) / 180;
    const az = ((view.az - view.px * 3.4 - q * 22) * Math.PI) / 180;
    const dist = fit * view.zoom * lerp(0.48, 1, k);
    // Shift camera gently right when a fullscreen love note covers the right side so the text stays framed in the visible left area!
    const insetShift = W > 0 ? (insetNow / W) * (currentLayout?.span[0] ?? 24) * 0.36 * view.zoom : 0;
    const x = view.tx + insetShift - q * (layoutMode === "row" ? 4.4 : 0.9);
    const z = view.tz + 0.12 + q * 1.0;
    const y = 0.5;
    camera.position.set(
      x + Math.sin(az) * Math.sin(tilt) * dist,
      y + Math.cos(tilt) * dist,
      z + Math.cos(az) * Math.sin(tilt) * dist,
    );
    camera.up.set(-Math.sin(az), 0.001, -Math.cos(az));
    camera.lookAt(x, y, z);
    camera.near = Math.max(0.4, dist * 0.3);
    camera.far = dist * 2.6 + 12;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    U.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, H * renderer.getPixelRatio());
    return { tilt, dist, q };
  };

  // Post-processing targets (exact 2027 in Flowers pipeline: MSAA main + half-res AO + quarter-res bloom + crisp botanical final)
  const RT = (w: number, h: number, o: THREE.RenderTargetOptions = {}) =>
    new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  let mainTarget: THREE.WebGLRenderTarget | null = null;
  let aoA: THREE.WebGLRenderTarget | null = null;
  let aoB: THREE.WebGLRenderTarget | null = null;
  let blA: THREE.WebGLRenderTarget | null = null;
  let blB: THREE.WebGLRenderTarget | null = null;
  let shadowTarget: THREE.WebGLRenderTarget | null = null;

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  ownedGeos.push(quadGeo);
  const quad = new THREE.Mesh(quadGeo);
  quad.frustumCulled = false;
  const qs = new THREE.Scene(), qc = new THREE.Camera();
  qs.add(quad);

  const pass = (f: string, un: Record<string, { value: unknown }>) => {
    const m = new THREE.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: f, uniforms: un, depthTest: false, depthWrite: false });
    ownedMaterials.push(m);
    return m;
  };
  const NF = u(new THREE.Vector2());
  const P = {
    ao: pass(S.aoFrag, { tDepth: u(null), uNF: NF, uTan: u(new THREE.Vector2()), uUp: u(new V3()), uFocal: u(1) }),
    aoBlur: pass(S.aoBlurFrag, { tAO: u(null), uStep: u(new THREE.Vector2()) }),
    bright: pass(S.brightFrag, { tCol: u(null), uStep: u(new THREE.Vector2()) }),
    blur: pass(S.blurFrag, { tCol: u(null), uStep: u(new THREE.Vector2()) }),
    final: pass(S.finalFrag, {
      tCol: u(null), tAO: u(null), tBloom: u(null), tDepth: u(null), uNF: NF, uPx: u(new THREE.Vector2()),
      uFocus: u(new V3()), uTime: U.uTime, uAspect: u(1), uExpo: u(1), uAoOn: u(qualityConfig.ao ? 1 : 0),
    }),
  };
  const drawQuad = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(t);
    renderer.render(qs, qc);
  };

  let resScale = 1.0;
  let shadowTick = 0;
  let shadowDirty = true;
  let shown = false;
  let disposed = false;

  const resize = () => {
    const nextW = host.clientWidth, nextH = host.clientHeight;
    if (!nextW || !nextH) return;
    W = nextW; H = nextH;
    const baseCap = Math.min(window.devicePixelRatio || 1, gpuProfile.maxDpr);
    const budgetDpr = Math.sqrt(qualityConfig.px / (W * H));
    const pr = Math.max(resScale < 0.85 ? 0.82 : 1.0, Math.min(baseCap, budgetDpr) * resScale);
    renderer.setPixelRatio(pr);
    renderer.setSize(W, H, false);
    const w = Math.max(2, (W * pr) | 0), h = Math.max(2, (H * pr) | 0);
    [mainTarget, aoA, aoB, blA, blB].forEach(t => { if (t) { t.depthTexture?.dispose(); t.dispose(); } });
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    mainTarget = RT(w, h, { depthBuffer: true, depthTexture: dt, samples: qualityConfig.samples });
    aoA = RT(Math.max(2, w >> 1), Math.max(2, h >> 1));
    aoB = RT(Math.max(2, w >> 1), Math.max(2, h >> 1));
    blA = RT(Math.max(2, w >> 2), Math.max(2, h >> 2));
    blB = RT(Math.max(2, w >> 2), Math.max(2, h >> 2));

    if (!shadowTarget || shadowTarget.width !== qualityConfig.shadow) {
      if (shadowTarget) { shadowTarget.depthTexture?.dispose(); shadowTarget.dispose(); }
      const d = new THREE.DepthTexture(qualityConfig.shadow, qualityConfig.shadow, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      shadowTarget = new THREE.WebGLRenderTarget(qualityConfig.shadow, qualityConfig.shadow, { depthTexture: d });
      U.uShadow.value = d;
    }

    camera.aspect = W / H;
    const kind: "row" | "stack" = W / H > 1.08 ? "row" : "stack";
    if (kind !== layoutMode) plantAll(kind);
    else thin(true);
    const span = currentLayout?.span ?? (kind === "row" ? [25.6, 11.2] : [12.8, 17.6]);
    const th = Math.tan((camera.fov * Math.PI) / 360);
    fit = Math.max(span[0] / (2 * th * camera.aspect), span[1] / (2 * th));
    shadowDirty = true;
  };

  const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 60);
  const ray = new THREE.Raycaster(), tmp = new V3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  const castShadows = () => {
    if (!shadowTarget) return;
    const right = new V3(1, 0, 0).addScaledVector(sun, -sun.x).normalize();
    sunCam.up.crossVectors(sun, right).normalize();
    sunCam.position.copy(sun).multiplyScalar(28);
    sunCam.lookAt(0, 0, 0);
    sunCam.updateMatrixWorld();
    const inv = sunCam.matrixWorldInverse.copy(sunCam.matrixWorld).invert();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      for (const h of [0, 1.3]) {
        tmp.set(a, b, 0.5).unproject(camera).sub(camera.position).normalize();
        const t = tmp.y < -0.05 ? Math.min((h - camera.position.y) / tmp.y, 60) : 60;
        tmp.multiplyScalar(t).add(camera.position);
        tmp.x = clamp(tmp.x, box.x0, box.x0 + box.w);
        tmp.z = clamp(tmp.z, box.z0, box.z0 + box.d);
        tmp.y = h;
        tmp.applyMatrix4(inv);
        x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x);
        y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y);
      }
    }
    sunCam.left = x0 - 0.6; sunCam.right = x1 + 0.6; sunCam.bottom = y0 - 0.6; sunCam.top = y1 + 0.6;
    sunCam.near = 5; sunCam.far = 52;
    sunCam.updateProjectionMatrix();
    U.uShadowMat.value.copy(bias).multiply(sunCam.projectionMatrix).multiply(inv);
    const ew = x1 - x0 + 1.2, eh = y1 - y0 + 1.2;
    U.uShadowR.value.set(0.062 / ew, 0.062 / eh, (0.02 + (0.9 * Math.max(ew, eh)) / qualityConfig.shadow) / 47);

    const hid: THREE.Object3D[] = [];
    for (const obj of scene.children) {
      const m = obj as ManagedMesh;
      const d = m.userData;
      if (!m.visible || d?.noShadow || !d?.depth) {
        if (m.visible) { hid.push(m); m.visible = false; }
        continue;
      }
      m.material = d.depth;
      if (d.ranks && typeof d.n === "number") {
        (m.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(d.n * (d.blade ? qualityConfig.shade : 1));
      }
    }
    renderer.setRenderTarget(shadowTarget);
    renderer.render(scene, sunCam);
    hid.forEach(m => { m.visible = true; });
    for (const obj of scene.children) {
      const m = obj as ManagedMesh;
      if (m.userData?.material) m.material = m.userData.material;
      if (m.userData?.ranks && typeof m.userData.n === "number") {
        (m.geometry as THREE.InstancedBufferGeometry).instanceCount = m.userData.n;
      }
    }
  };

  let frameDt = 1 / 60;
  const render = (forceShadow = false) => {
    if (!mainTarget || !aoA || !aoB || !blA || !blB) return;
    const cam = aim(frameDt);
    for (const l of ground) for (const m of l.meshes) m.visible = (m.userData.n ?? 0) > 0;
    shadowTick++;
    if (forceShadow || shadowDirty || shadowTick % qualityConfig.shadowEvery === 0) {
      shadowDirty = false;
      castShadows();
    }
    renderer.setClearColor(0x050a06);
    const pr = renderer.getPixelRatio();
    (motes.material as THREE.ShaderMaterial).uniforms.uPx.value = (H * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    (motes.material as THREE.ShaderMaterial).uniforms.uPtr.value.set(pointer.x, pointer.z, pointer.amt, 0);

    renderer.setRenderTarget(mainTarget);
    renderer.render(scene, camera);

    const th = Math.tan((camera.fov * Math.PI) / 360);
    NF.value.set(camera.near, camera.far);
    if (qualityConfig.ao) {
      P.ao.uniforms.tDepth.value = mainTarget.depthTexture;
      P.ao.uniforms.uTan.value.set(th * camera.aspect, th);
      P.ao.uniforms.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      P.ao.uniforms.uFocal.value = 1 / th;
      drawQuad(P.ao, aoA);
      P.aoBlur.uniforms.tAO.value = aoA.texture;
      P.aoBlur.uniforms.uStep.value.set(1 / aoA.width, 1 / aoA.height);
      drawQuad(P.aoBlur, aoB);
    }

    P.bright.uniforms.tCol.value = mainTarget.texture;
    P.bright.uniforms.uStep.value.set(1 / mainTarget.width, 1 / mainTarget.height);
    drawQuad(P.bright, blA);
    for (const s of [1, 2.4]) {
      P.blur.uniforms.tCol.value = blA.texture;
      P.blur.uniforms.uStep.value.set(s / blA.width, 0);
      drawQuad(P.blur, blB);
      P.blur.uniforms.tCol.value = blB.texture;
      P.blur.uniforms.uStep.value.set(0, s / blB.height);
      drawQuad(P.blur, blA);
    }

    const f = P.final.uniforms;
    f.tCol.value = mainTarget.texture;
    f.tAO.value = aoB.texture;
    f.tBloom.value = blA.texture;
    f.tDepth.value = mainTarget.depthTexture;
    f.uPx.value.set(1 / mainTarget.width, 1 / mainTarget.height);
    f.uAspect.value = camera.aspect;
    const nearZoom = 1 - smooth(0.3, 0.85, cam.dist / fit);
    const deepTilt = smooth(0.45, 0.8, cam.tilt);
    f.uFocus.value.set(cam.dist - 0.35, qualityConfig.ao ? Math.max(nearZoom * 0.9, deepTilt) * 2.1 : 0, (7 * pr * H) / 900);
    drawQuad(P.final, null);
    if (!shown) {
      shown = true;
      options.onShown?.();
      options.onOpened?.();
    }
  };

  // Pointer & touch interactivity (brush grass/flowers, tap a letter to re-bloom it, tap a Polaroid photo to view it!)
  const plane = new THREE.Plane(new V3(0, 1, 0), -0.85);
  const ndc = new THREE.Vector2(), hit = new V3();
  const toGround = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    if (!rect.width || !rect.height) return null;
    ndc.set((x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit);
  };

  const touches = new Map<number, [number, number]>();
  let drag: { x: number; y: number; t: number; far: boolean } | null = null;
  let pinch: { d: number; z: number } | null = null;
  let lastHudEmit = 0;
  let lastHoveredKey = "";

  const emitHud = (hovered: { name: string; latin: string; x: number; y: number } | null, force = false) => {
    const key = hovered ? `${hovered.name}:${Math.round(hovered.x / 6)}:${Math.round(hovered.y / 6)}` : "";
    const now = performance.now();
    if (!force && key === lastHoveredKey && now - lastHudEmit < 80) return;
    lastHoveredKey = key;
    lastHudEmit = now;
    options.onMeadowHud?.({
      mixIndex: mixNow,
      mixNames: MEADOW_MIXES.map(m => m.name),
      turning,
      hoveredFlower: hovered,
    });
  };

  const track = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
    pointer.sx = e.clientX; pointer.sy = e.clientY;
    pointer.nx = (lx / Math.max(1, rect.width)) * 2 - 1;
    pointer.ny = (ly / Math.max(1, rect.height)) * 2 - 1;
    if (!pointer.on) pointer.fresh = true;
    pointer.on = true;
    pointer.moved = clock;
  };

  const press = (x: number, z: number) => {
    rings.push({ x, z, a: 1, t: 0 });
    for (const b of wilds) {
      for (const f of b.f) {
        const q = Math.hypot(f.x - x, f.z - z);
        if (q < 2.5 && f.at > 1e8) b.wake(f, clock + q / 7);
      }
    }
    let best: DigitSlot | null = null, minD = 1.35;
    for (const d of digits) {
      for (const p of d.glyph.points) {
        const q = Math.hypot(p.x - x, p.z - z);
        if (q < minD) { minD = q; best = d; }
      }
    }
    if (best && clock - best.since > 0.65) {
      if (best.bed) {
        for (const f of best.bed.f) {
          if (Math.hypot(f.x - x, f.z - z) < 1.1 && R() < 0.6) {
            shed(f.x, f.h, f.z, best.sp!, 1, (f.x - x) * 9, (f.z - z) * 9);
          }
        }
      }
      setDigitSpecies(best, pickNextSpecies(best), clock, { x, z });
      nextTurn = Math.max(nextTurn, clock + 3);
    }
  };

  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    track(e);
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), far: false };
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.gz };
    }
  };

  const onMove = (e: PointerEvent) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    track(e);
    if (pinch && touches.size === 2) {
      const [a, b] = [...touches.values()];
      view.gz = clamp((pinch.z * pinch.d) / Math.max(30, Math.hypot(a[0] - b[0], a[1] - b[1])), 0.25, 1.08);
      if (drag) drag.far = true;
      return;
    }
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.far = true;
  };

  const onUp = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (drag && !drag.far && e.type === "pointerup" && performance.now() - drag.t < 600) {
      // First check if user tapped a scattered 3D Polaroid photo!
      if (photoMeshes.length && options.onPhoto) {
        const rect = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, 1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2);
        ray.setFromCamera(ndc, camera);
        const hits = ray.intersectObjects(photoMeshes, false);
        if (hits.length) {
          const idx = (hits[0].object as ManagedMesh).userData.photoIndex;
          if (typeof idx === "number") {
            options.onPhoto(idx);
            drag = null;
            return;
          }
        }
      }
      const g = toGround(e.clientX, e.clientY);
      if (g) press(g.x, g.z);
    }
    if (!touches.size) drag = null;
    if (e.pointerType !== "mouse") {
      window.setTimeout(() => { if (!touches.size) pointer.on = false; }, 260);
    }
  };

  const onLeave = () => { if (!touches.size) { pointer.on = false; emitHud(null, true); } };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const g = toGround(e.clientX, e.clientY);
    const a = view.gz, b = clamp(a * Math.exp(clamp(e.deltaY, -80, 80) * 0.0022), 0.25, 1.05);
    view.gz = b;
    if (g) { const k = 1 - b / a; view.gx += (g.x - view.gx) * k; view.gy += (g.z - view.gy) * k; }
    const o = smooth(0.25, 1, b);
    const lx = mix(layoutMode === "row" ? 10 : 5, 0, o), lz = mix(layoutMode === "row" ? 4 : 6.5, 0, o);
    view.gx = clamp(view.gx, -lx, lx); view.gy = clamp(view.gy, -lz, lz);
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  // Snapshot & keepsake capture listeners
  const onCapture = (ev: Event) => {
    const detail = (ev as CustomEvent<{ resolve?: (url: string) => void }>).detail;
    if (!detail?.resolve || W < 32 || H < 32) return;
    try {
      render(true);
      detail.resolve(canvas.toDataURL("image/png"));
    } catch { /* ignore */ }
  };
  const onSnapshot = (ev: Event) => {
    if (W < 32 || H < 32) return;
    try {
      render(true);
      const out = document.createElement("canvas");
      out.width = canvas.width; out.height = canvas.height;
      const ctx = out.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(canvas, 0, 0);
      const title = (ev as CustomEvent<{ title?: string }>).detail?.title || currentText;
      const pad = Math.round(out.width * 0.036);
      const brandSize = Math.max(18, Math.round(out.width * 0.026));
      ctx.save();
      ctx.textAlign = "right";
      ctx.shadowColor = "rgba(8, 12, 26, 0.58)";
      ctx.shadowBlur = Math.max(8, brandSize * 0.45);
      ctx.fillStyle = "rgba(255, 252, 246, 0.92)";
      ctx.font = `italic 500 ${brandSize}px Georgia, "Times New Roman", serif`;
      ctx.fillText("aphrodite.", out.width - pad, out.height - pad);
      ctx.restore();
      const a = document.createElement("a");
      a.download = `aphrodite-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meadow"}.png`;
      a.href = out.toDataURL("image/png");
      a.click();
    } catch { /* ignore */ }
  };
  window.addEventListener("aphrodite:capture", onCapture);
  window.addEventListener("aphrodite:snapshot", onSnapshot);

  let visible = true;
  const watcher = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; });
  watcher.observe(host);
  let resizeFrame = 0;
  const resizer = new ResizeObserver(() => {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; resize(); render(true); });
  });
  resizer.observe(host);

  // Initial mount & warm-up frame
  resize();
  emitHud(null, true);

  let last = 0, gust = 9;
  const slowFrames = { sum: 0, count: 0 };

  const tick = (now: number) => {
    if (disposed) return;
    if (!visible || document.hidden) { last = now; return; }
    const interacting = pointer.on || touches.size > 0 || rings.length > 0 || view.intro < 1;
    const desiredFps = interacting ? gpuProfile.targetFps : gpuProfile.idleFps;
    if (desiredFps < 58 && last > 0 && now - last < 1000 / desiredFps - 1.5) return;

    const dt = clamp((now - (last || now)) / 1000, 0.004, 0.05);
    last = now;
    frameDt = dt;
    clock += dt;
    U.uTime.value = clock;

    // Step pointer ground coords & spring velocity
    if (pointer.on) {
      const g = toGround(pointer.sx, pointer.sy);
      if (g) {
        if (pointer.fresh) { pointer.px = g.x; pointer.pz = g.z; pointer.fresh = false; }
        pointer.x = g.x; pointer.z = g.z;
      }
    }
    const pk = 1 - Math.exp(-16 * dt);
    pointer.vx += ((pointer.x - pointer.px) / dt - pointer.vx) * pk;
    pointer.vz += ((pointer.z - pointer.pz) / dt - pointer.vz) * pk;
    pointer.px = pointer.x; pointer.pz = pointer.z;
    pointer.amt += ((pointer.on ? 1 : 0) - pointer.amt) * (1 - Math.exp(-(pointer.on ? 9 : 3) * dt));

    const steps = Math.min(2, Math.max(1, Math.ceil(dt / 0.02)));
    for (let s = 0; s < steps; s++) stepField(dt / steps);

    if (turning && clock > nextTurn && digits.length) {
      const d = digits[turnOf++ % digits.length];
      if (d && clock - d.since > 4) setDigitSpecies(d, pickNextSpecies(d), clock, null, 1.4);
      nextTurn = clock + 3.3;
    }
    for (const d of digits) for (const b of d.beds) if (b && b.live) b.update(clock, dt);
    for (const b of wilds) b.update(clock, dt);
    stepLoose(dt, clock);

    const m = MEADOW_MIXES[mixNow];
    const mk = 1 - Math.exp(-2.1 * dt);
    for (let i = 0; i < density.length; i++) {
      density[i] += (m.d[i] - density[i]) * mk;
      if (Math.abs(m.d[i] - density[i]) < 0.002) density[i] = m.d[i];
    }
    U.uCast.value.lerp(cast.set(m.cast), mk);
    thin(false);

    if (!calm && clock > gust && clock - pointer.moved > 6) {
      rings.push({ x: box.x0 + R() * 4, z: (R() - 0.5) * 8, a: 0.5, t: 0 });
      gust = clock + 9;
    }

    // Hover flower botanical label
    let hovered: { name: string; latin: string; x: number; y: number } | null = null;
    if (pointer.on && view.intro >= 0.95) {
      let bestSp: MeadowSpecies | null = null, minD = 0.78;
      for (const d of digits) {
        if (!d.bed || !d.sp) continue;
        for (const f of d.bed.f) {
          if (f.open < 0.5) continue;
          const q = Math.hypot(f.x + f.ox - pointer.x, f.z + f.oz - pointer.z);
          if (q < minD) { minD = q; bestSp = d.sp; }
        }
      }
      if (bestSp) {
        const rect = canvas.getBoundingClientRect();
        hovered = { name: bestSp.name, latin: bestSp.latin, x: pointer.sx - rect.left, y: pointer.sy - rect.top };
      }
      canvas.style.cursor = bestSp ? "pointer" : "default";
    }
    emitHud(hovered);

    // Gentle thermal resolution watchdog (skipped when Force High is selected!)
    if (!(gpuProfile.forced && gpuProfile.preset === "high") && dt > 0 && dt < 0.048) {
      slowFrames.sum += dt; slowFrames.count++;
      if (slowFrames.count >= 40) {
        const avg = slowFrames.sum / slowFrames.count;
        const slowThresh = Math.max(gpuProfile.targetFrameMs / 1000, (1 / Math.max(20, desiredFps)) * 1.32);
        if (avg > slowThresh && resScale > gpuProfile.minResScale + 0.02) {
          resScale = resScale > 0.86 ? 0.80 : gpuProfile.minResScale;
          resize();
        }
        slowFrames.sum = 0; slowFrames.count = 0;
      }
    }

    render(false);
  };

  if (options.motion) {
    render(true);
    renderer.setAnimationLoop(tick);
  } else {
    for (const d of digits) for (const b of d.beds) if (b && b.live) b.update(3.5, 0.016);
    render(true);
  }

  return {
    setSpec(spec: FlowerSpec) {
      latestSpec = spec;
      applySkyAtmosphere(spec);
      applyPetalFinish(spec.petalFinish, spec.seed);
      const nextText = (spec.meadowText?.text || "2027").trim() || "2027";
      const nextMix = mixIndexFromId(spec.meadowText?.mix);
      if (spec.meadowText?.mix && nextMix !== mixNow) {
        mixNow = nextMix;
        emitHud(null, true);
      }
      if (nextText !== currentText) {
        currentText = nextText;
        plantAll(layoutMode || "row");
        const span = currentLayout?.span ?? (layoutMode === "stack" ? [12.8, 17.6] : [25.6, 11.2]);
        const th = Math.tan((camera.fov * Math.PI) / 360);
        fit = Math.max(span[0] / (2 * th * Math.max(0.4, camera.aspect)), span[1] / (2 * th));
        render(true);
      }
    },
    setCollage(collage: CollageInput | null) {
      currentCollage = collage;
      plantPhotos();
      shadowDirty = true;
      if (!options.motion) render(true);
    },
    setCarvedLabel() { /* unused in meadow text */ },
    setInsetRight(px: number) { insetRight = px; },
    open() { options.onOpened?.(); },
    replay() {
      view.intro = calm ? 1 : 0;
      const ids = initialSpeciesForGlyphs(digits.length, latestSpec.colors.length ? latestSpec.colors : undefined);
      digits.forEach((d, i) => {
        setDigitSpecies(d, SPECIES[ids[i] % SPECIES.length], clock + 0.05 + i * 0.14, null, 1.15);
      });
    },
    look(yawDeg: number, tiltDeg: number) {
      view.ga = clamp(view.ga + yawDeg, -36, 36);
      view.gt = clamp(view.gt + tiltDeg, 6, 48);
    },
    zoomBy(factor: number) {
      view.gz = clamp(view.gz * factor, 0.28, 1.12);
    },
    resetView() {
      view.ga = 0; view.gt = 13; view.gz = 1; view.gx = 0; view.gy = 0;
    },
    turnPage() { /* no-op */ },
    untieBouquet() { /* no-op */ },
    retieBouquet() { /* no-op */ },
    returnBouquetFlower() { /* no-op */ },
    restoreBouquetPetals() { /* no-op */ },
    setMeadowMix(index: number) {
      mixNow = clamp(index, 0, MEADOW_MIXES.length - 1);
      emitHud(null, true);
    },
    toggleMeadowTurn() {
      turning = !turning;
      if (turning) nextTurn = clock + 0.3;
      emitHud(null, true);
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      watcher.disconnect();
      resizer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("aphrodite:capture", onCapture);
      window.removeEventListener("aphrodite:snapshot", onSnapshot);
      for (const d of digits) d.beds.forEach(b => b?.dispose());
      wilds.forEach(b => b.dispose());
      ground.forEach(l => l.meshes.forEach(m => { scene.remove(m); m.geometry.dispose(); }));
      if (soil) { scene.remove(soil); soil.geometry.dispose(); }
      clearPhotos();
      activeFinishTextures.forEach(t => t.dispose());
      ownedGeos.forEach(g => g.dispose());
      ownedMaterials.forEach(m => m.dispose());
      ownedTextures.forEach(t => t.dispose());
      [mainTarget, aoA, aoB, blA, blB, shadowTarget].forEach(t => { if (t) { t.depthTexture?.dispose(); t.dispose(); } });
      renderer.dispose();
      canvas.remove();
    },
  };
}
