// Real 3D Sky Shooting Stars — World-Locked Triangles/Scene7.tsx Architecture + WebGPU Cosmic Stardust Trails!
// Strictly anchored in fixed 3D sky-dome world coordinates (NEVER follows camera angle/tilt/orbit!).
// Combines:
//  1. True 3D cylindrical tapered laser-beam tubes (Scene7 Triangle Formation) + razor-thin electric-violet/white
//     AfterImage light-echo filaments with hairline chromatic RGB shimmer (zero flat toothpaste ribbons!).
//  2. Scene7's razor-needle vertical & horizontal diffraction cross-hair star flares + optical comb + pinpoint white core.
//  3. Real WebGPU WGSL Compute-driven 1,200-particle swirling 3D cosmic stardust wake + 36 twinkling mini 4-point star flares!
//  4. Live synchronization with Jirachi's 3 pure-white glowing wish papers & True Belly Eye.
import * as THREE from "three";
import type { Layer } from "./nature";
import { createWebGPUStardustSimulator, STARDUST_COUNT } from "./shooting-stars-webgpu";

export type ShootingStarsLayer = Layer & {
  /** Immediately launches the blazing Scene7 3-beam triangle formation across the fixed 3D night sky. */
  triggerWishStar(time: number): void;
  /** Returns the current synchronized wish pulse (0..1) and live 3D sky position of the lead hero star. */
  wishPulse(time: number): { active: number; progress: number; skyTarget: THREE.Vector3 | null };
};

const TUBE_SEGMENTS = 64;
const TUBE_RADIAL = 6; // Real 3D cylindrical tube cross-section so beams have true 3D volume at EVERY orbit angle!
const MAX_STARS = 5;   // 3 Scene7 triangle-formation hero beams + 2 distant solo sky meteors
const MINI_STAR_COUNT = 36; // Scene7's 36 twinkling mini cross-star flares glittering along the wake!

// Exact Scene7.tsx Triangle Formation offsets (top lead + bottom-left + bottom-right)
const TRIANGLE_FORMATION: readonly [number, number, number][] = [
  [0.0, 1.35, 0.0],     // Top lead star
  [-1.45, -0.78, 0.04], // Bottom-left wingman
  [1.42, -0.82, 0.09],  // Bottom-right wingman
];

function makeRng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type StarSlot = {
  active: boolean;
  hero: boolean;
  formationIndex: number;
  startTime: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  tailSpan: number;
  coreRadiusHead: number;
  coreRadiusTail: number;
  haloHalfWHead: number;
  haloHalfWTail: number;
  flareSize: number;
  wavePhase: number;
  // Real 3D cylindrical razor-white laser beam tube (NEVER twists or follows camera!)
  tubeGeo: THREE.BufferGeometry;
  tubeMat: THREE.ShaderMaterial;
  tubeMesh: THREE.Mesh;
  // Subtle additive glowing electric-violet AfterImage sheath & fine parallel ghost lines hugging the 3D tube
  sheathGeo: THREE.BufferGeometry;
  sheathMat: THREE.ShaderMaterial;
  sheathMesh: THREE.Mesh;
  // Scene7 4-layer needle-sharp chromatic cross-hair flare (world-anchored at the star tip!)
  headMat: THREE.ShaderMaterial;
  headMesh: THREE.Mesh;
  curPos: THREE.Vector3;
  prevPos: THREE.Vector3;
  dustAccum: number;
};

function evalQuadBezier(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, t: number, out: THREE.Vector3) {
  const it = 1 - t;
  out.set(
    it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x,
    it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y,
    it * it * p0.z + 2 * it * t * p1.z + t * t * p2.z,
  );
  return out;
}

const COMMON_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// 1. Real 3D Cylindrical Razor Laser Core Shader (Scene7.tsx lines 658-680):
//    Pure blinding white-hot headSpark melting cleanly into luminous electric-lavender -> deep violet trail!
const TUBE_FRAG = /* glsl */`
  uniform float uAlpha;
  uniform float uNight;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTailColor;
  varying vec2 vUv;

  void main() {
    // vUv.x: 0 = tail end -> 1 = blazing laser head
    float along = clamp(vUv.x, 0.0, 1.0);
    float trailNorm = 1.0 - along;
    float headSpark = smoothstep(0.84, 1.0, along);
    float pathVis = smoothstep(0.0, 0.16, along) * mix(0.28, 1.0, pow(along, 0.85));

    vec3 grad = mix(uMidColor, uTailColor, pow(trailNorm, 1.35));
    vec3 col = mix(grad, uCoreColor, clamp(headSpark * 0.9 + 0.45, 0.0, 1.0));
    vec3 outCol = col * pathVis * uAlpha * mix(0.95, 1.35, uNight);

    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak < 0.004) discard;
    if (peak > 1.90) outCol *= (1.90 / peak);
    gl_FragColor = vec4(outCol, clamp(pathVis * uAlpha, 0.0, 1.0));
  }
`;

// 2. Scene7 AfterImage Fine Parallel Laser Echo Sheath + Hairline Chromatic Edge Shimmer:
//    Tight, crisp electric-violet & white ghost lines hugging the 3D laser tube — NO thick pastel rainbow stripes!
const SHEATH_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uAlpha;
  uniform float uNight;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTailColor;
  varying vec2 vUv;

  float echoProfile(float x, float along, float t) {
    float ax = abs(x);
    // Razor white-hot central filament + soft neon electric-violet aura
    float core = exp(-ax * ax * 56.0);
    float innerAura = exp(-ax * ax * 9.5) * 0.52;
    float outerBloom = exp(-ax * ax * 2.4) * 0.22;

    // Fine delicate Scene7 AfterImage parallel laser echoes (tight crisp harmonic lines, NOT wide rainbow bands!)
    float harmonic = pow(0.5 + 0.5 * cos(x * mix(16.0, 10.0, along) * 3.14159265), 4.0);
    float echoes = harmonic * exp(-ax * ax * 5.2) * (1.0 - smoothstep(0.75, 1.0, along)) * 0.48;

    return core * 1.1 + innerAura + outerBloom + echoes;
  }

  void main() {
    float along = clamp(vUv.x, 0.0, 1.0);
    float signedX = (vUv.y - 0.5) * 2.0;
    float edgeWin = 1.0 - smoothstep(0.72, 1.0, abs(signedX));
    if (edgeWin < 0.002 || uAlpha < 0.002) discard;

    // Hairline, optical-grade RGBShift dispersion (subtle & classy just like Scene7!)
    float disp = mix(0.036, 0.012, along);
    float rE = echoProfile(signedX - disp, along, uTime);
    float gE = echoProfile(signedX, along, uTime);
    float bE = echoProfile(signedX + disp, along, uTime);

    float tailFade = smoothstep(0.0, 0.22, along) * pow(along, 0.85);
    float trailNorm = 1.0 - along;

    vec3 baseGrad = mix(uMidColor, uTailColor, pow(trailNorm, 1.25));
    float whiteMix = clamp(exp(-signedX * signedX * 72.0) * 0.92 + smoothstep(0.82, 1.0, along) * 0.55, 0.0, 1.0);
    vec3 col = mix(baseGrad, uCoreColor, whiteMix);

    vec3 rgbMod = vec3(rE, gE, bE);
    // Subtle electric-rose / cyan hairline edge glint only where dispersion separates
    vec3 edgeGlint = vec3(max(0.0, rE - gE) * 1.15, 0.0, max(0.0, bE - gE) * 1.35);

    vec3 outCol = (col * rgbMod + edgeGlint) * tailFade * edgeWin * uAlpha * mix(0.92, 1.32, uNight);
    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak < 0.003) discard;
    if (peak > 1.88) outCol *= (1.88 / peak);

    gl_FragColor = vec4(outCol, clamp(peak, 0.0, 1.0));
  }
`;

// 3. Exact Triangles/Scene7.tsx Razor-Needle 4-Layer Cross-Hair Star Flare:
//    Ultra-sharp needle-thin vertical spire (|) & horizontal streak (-) + fine parallel optical diffraction comb
//    + tight blinding pure-white solar core orb + electric-violet halo + crisp hairline RGB prism split!
const FLARE_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uAlpha;
  uniform float uNight;
  uniform float uPulse;
  uniform vec3 uCoreColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;

  float evalNeedleFlare(vec2 p, float pulse) {
    float ax = abs(p.x);
    float ay = abs(p.y);
    float r = length(p);

    // 1. Ultra-razor-thin Horizontal Streak (-) — Scene7 PlaneGeometry(24, 0.16) proportions!
    float hWin = clamp(1.0 - ax, 0.0, 1.0);
    float hNeedle = exp(-ax * 3.8) * hWin * (exp(-ay * 310.0) * 1.35 + exp(-ay * 75.0) * 0.22);

    // 2. Ultra-razor-thin Towering Vertical Spire (|) — Scene7 PlaneGeometry(0.15, 20) proportions!
    float vWin = clamp(1.0 - ay, 0.0, 1.0);
    float vNeedle = exp(-ay * 3.2) * vWin * (exp(-ax * 320.0) * 1.42 + exp(-ax * 78.0) * 0.22);

    // 3. Crisp tight 4-Point Diamond Star Center (+) — Scene7 lines 761-763
    float crossH = exp(-ax * 16.0) * exp(-ay * 95.0);
    float crossV = exp(-ay * 15.0) * exp(-ax * 95.0);
    float crossStar = (crossH + crossV) * 0.92;

    // 4. Delicate Scene7 optical diffraction grating comb lines flanking the hot center
    float combH = pow(0.5 + 0.5 * cos(p.y * 240.0), 6.0) * exp(-ax * 14.0) * exp(-ay * 32.0) * 0.34;
    float combV = pow(0.5 + 0.5 * cos(p.x * 240.0), 6.0) * exp(-ay * 13.0) * exp(-ax * 32.0) * 0.30;

    // 5. Compact Blazing White-Hot Solar Core Orb (NO giant blurry diamond blob!)
    float coreOrb = exp(-r * 24.0) * 2.15 + exp(-r * 58.0) * 2.6 + exp(-r * 9.5) * 0.26;

    return (hNeedle + vNeedle + crossStar + combH + combV + coreOrb) * (0.94 + pulse * 0.12);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float edgeMask = (1.0 - smoothstep(0.84, 1.0, abs(p.x))) * (1.0 - smoothstep(0.84, 1.0, abs(p.y)));
    if (edgeMask < 0.002 || uAlpha < 0.002) discard;

    // Hairline chromatic RGB diffraction dispersion on the needle spikes (exact Scene7 optical prism look!)
    vec2 shift = vec2(0.0075, 0.006);
    float rCh = evalNeedleFlare(p - vec2(shift.x, 0.0), uPulse);
    float gCh = evalNeedleFlare(p, uPulse);
    float bCh = evalNeedleFlare(p + vec2(shift.x, shift.y * 0.35), uPulse);

    vec3 rgbEnergy = vec3(rCh, gCh, bCh);
    float center = gCh;

    vec3 tint = mix(uAccentColor, uCoreColor, clamp(pow(center, 1.25), 0.0, 1.0));
    vec3 prismNeedle = vec3(rCh * 1.15, gCh * 1.02, bCh * 1.24);
    vec3 col = mix(tint * rgbEnergy, uCoreColor * prismNeedle, 0.55);

    float twinkle = 0.96 + 0.04 * sin(uTime * 15.0);
    col *= edgeMask * uAlpha * twinkle * mix(1.0, 1.38, uNight);

    float peak = max(col.r, max(col.g, col.b));
    if (peak < 0.003) discard;
    if (peak > 1.94) col *= (1.94 / peak);

    gl_FragColor = vec4(col, clamp(peak, 0.0, 1.0));
  }
`;

// 4. WebGPU-Computed Cosmic Stardust Wake Shader (1,200 sparkling diamond dust motes lingering behind the beams!)
const DUST_VERT = /* glsl */`
  attribute float aAlpha;
  attribute float aSize;
  attribute float aTint;
  varying float vAlpha;
  varying float vTint;
  void main() {
    vAlpha = aAlpha;
    vTint = aTint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * (760.0 / max(-mv.z, 1.0)), 2.2, 20.0);
  }
`;

const DUST_FRAG = /* glsl */`
  uniform float uNight;
  varying float vAlpha;
  varying float vTint;
  void main() {
    if (vAlpha < 0.008) discard;
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    // Fine pinpoint cosmic stardust core + crisp micro 4-point star glint!
    float pinpoint = exp(-r * r * 20.0) + exp(-r * 5.5) * 0.24;
    float miniCross = (exp(-abs(p.x) * 4.2) * exp(-abs(p.y) * 22.0) + exp(-abs(p.y) * 4.2) * exp(-abs(p.x) * 22.0)) * 0.55;
    float mask = (pinpoint + miniCross) * (1.0 - smoothstep(0.72, 1.0, r));

    // Blend across Scene7 cosmic palette: electric violet (0) -> pure diamond starlight white (0.5) -> warm wish gold/cyan (1)
    vec3 violetDust = vec3(1.15, 0.65, 2.25);
    vec3 whiteDust = vec3(1.92, 1.88, 2.15);
    vec3 cyanGoldDust = vec3(1.45, 1.78, 2.35);
    vec3 col = vTint < 0.5
      ? mix(violetDust, whiteDust, vTint * 2.0)
      : mix(whiteDust, cyanGoldDust, (vTint - 0.5) * 2.0);

    vec3 outCol = col * mask * vAlpha * mix(0.95, 1.38, uNight);
    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak < 0.003) discard;
    if (peak > 1.85) outCol *= (1.85 / peak);

    gl_FragColor = vec4(outCol, clamp(mask * vAlpha, 0.0, 1.0));
  }
`;

// 5. Scene7's 36 Sparkling Mini Cross-Star Lens Flares (twinkling around the beams!)
const MINI_STAR_VERT = /* glsl */`
  attribute float aAlpha;
  attribute float aSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * (680.0 / max(-mv.z, 1.0)), 3.0, 28.0);
  }
`;

const MINI_STAR_FRAG = /* glsl */`
  uniform float uNight;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float crossH = exp(-abs(p.x) * 3.4) * exp(-abs(p.y) * 26.0);
    float crossV = exp(-abs(p.y) * 3.4) * exp(-abs(p.x) * 26.0);
    float orb = exp(-r * 6.5) * 0.9;
    float mask = clamp(crossH + crossV + orb, 0.0, 1.0) * (1.0 - smoothstep(0.78, 1.0, r));
    vec3 col = mix(vec3(1.25, 0.85, 2.35), vec3(2.0, 1.95, 2.2), clamp(orb, 0.0, 1.0)) * mask * vAlpha * mix(0.95, 1.35, uNight);
    float peak = max(col.r, max(col.g, col.b));
    if (peak > 1.88) col *= (1.88 / peak);
    gl_FragColor = vec4(col, clamp(mask * vAlpha, 0.0, 1.0));
  }
`;

function createTubeBufferGeometry(): THREE.BufferGeometry {
  const ringVerts = TUBE_RADIAL + 1;
  const vertCount = (TUBE_SEGMENTS + 1) * ringVerts;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];
  for (let s = 0; s <= TUBE_SEGMENTS; s++) {
    const u = s / TUBE_SEGMENTS;
    for (let r = 0; r <= TUBE_RADIAL; r++) {
      const idx = s * ringVerts + r;
      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = r / TUBE_RADIAL;
      if (s < TUBE_SEGMENTS && r < TUBE_RADIAL) {
        const a = idx;
        const b = a + 1;
        const c = a + ringVerts;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createSheathBufferGeometry(): THREE.BufferGeometry {
  const vertCount = (TUBE_SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];
  for (let s = 0; s <= TUBE_SEGMENTS; s++) {
    const u = s / TUBE_SEGMENTS;
    uvs[s * 4 + 0] = u;
    uvs[s * 4 + 1] = 0;
    uvs[s * 4 + 2] = u;
    uvs[s * 4 + 3] = 1;
    if (s < TUBE_SEGMENTS) {
      const a = s * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createShootingStars(options: {
  centerY: number;
  skyTopY?: number;
  radius: number;
  night: boolean;
  jirachiMode?: boolean;
  camera?: THREE.PerspectiveCamera;
  seed?: number;
}): ShootingStarsLayer {
  const group = new THREE.Group();
  const rng = makeRng((options.seed ?? 385) ^ 0x51a7c0de);

  // Real WebGPU Compute stardust simulator (1,200 physical 3D cosmic dust motes with curl-noise swirl!)
  const dustSim = createWebGPUStardustSimulator();

  const flareQuadGeo = new THREE.PlaneGeometry(1, 1);

  // Scene7.tsx signature White-to-Electric-Violet palette variations for the 3 Triangle Beams!
  const beamPalettes = [
    { core: new THREE.Vector3(2.35, 2.32, 2.65), mid: new THREE.Vector3(1.38, 0.78, 2.55), tail: new THREE.Vector3(0.55, 0.14, 1.75), accent: new THREE.Vector3(1.05, 0.42, 2.55) },
    { core: new THREE.Vector3(2.40, 2.25, 2.55), mid: new THREE.Vector3(1.62, 0.74, 2.35), tail: new THREE.Vector3(0.72, 0.14, 1.55), accent: new THREE.Vector3(1.32, 0.42, 2.35) },
    { core: new THREE.Vector3(2.25, 2.38, 2.68), mid: new THREE.Vector3(1.12, 0.92, 2.60), tail: new THREE.Vector3(0.42, 0.22, 1.85), accent: new THREE.Vector3(0.88, 0.58, 2.60) },
  ];

  const slots: StarSlot[] = [];
  for (let i = 0; i < MAX_STARS; i++) {
    const pal = beamPalettes[i % beamPalettes.length];
    const tubeGeo = createTubeBufferGeometry();
    const tubeMat = new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT,
      fragmentShader: TUBE_FRAG,
      uniforms: {
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
        uCoreColor: { value: pal.core.clone() },
        uMidColor: { value: pal.mid.clone() },
        uTailColor: { value: pal.tail.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    tubeMesh.visible = false;
    tubeMesh.frustumCulled = false;
    tubeMesh.renderOrder = 3;
    tubeMesh.userData.noAO = true;
    tubeMesh.userData.noInk = true;
    group.add(tubeMesh);

    const sheathGeo = createSheathBufferGeometry();
    const sheathMat = new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT,
      fragmentShader: SHEATH_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
        uCoreColor: { value: pal.core.clone() },
        uMidColor: { value: pal.mid.clone() },
        uTailColor: { value: pal.tail.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const sheathMesh = new THREE.Mesh(sheathGeo, sheathMat);
    sheathMesh.visible = false;
    sheathMesh.frustumCulled = false;
    sheathMesh.renderOrder = 2;
    sheathMesh.userData.noAO = true;
    sheathMesh.userData.noInk = true;
    group.add(sheathMesh);

    const headMat = new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT,
      fragmentShader: FLARE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
        uPulse: { value: 0 },
        uCoreColor: { value: pal.core.clone() },
        uAccentColor: { value: pal.accent.clone() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const headMesh = new THREE.Mesh(flareQuadGeo, headMat);
    headMesh.visible = false;
    headMesh.frustumCulled = false;
    headMesh.renderOrder = 4;
    headMesh.userData.noAO = true;
    headMesh.userData.noInk = true;
    group.add(headMesh);

    slots.push({
      active: false,
      hero: false,
      formationIndex: -1,
      startTime: -99,
      duration: 3.4,
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      tailSpan: 0.72,
      coreRadiusHead: 0.04,
      coreRadiusTail: 0.09,
      haloHalfWHead: 0.16,
      haloHalfWTail: 0.44,
      flareSize: 6.2,
      wavePhase: 0,
      tubeGeo,
      tubeMat,
      tubeMesh,
      sheathGeo,
      sheathMat,
      sheathMesh,
      headMat,
      headMesh,
      curPos: new THREE.Vector3(),
      prevPos: new THREE.Vector3(),
      dustAccum: 0,
    });
  }

  // 1,200 WebGPU-Simulated Cosmic Stardust Trail Motes (world-locked 3D points!)
  const dustPos = new Float32Array(STARDUST_COUNT * 3);
  const dustAlpha = new Float32Array(STARDUST_COUNT);
  const dustSize = new Float32Array(STARDUST_COUNT);
  const dustTint = new Float32Array(STARDUST_COUNT);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("aAlpha", new THREE.BufferAttribute(dustAlpha, 1));
  dustGeo.setAttribute("aSize", new THREE.BufferAttribute(dustSize, 1));
  dustGeo.setAttribute("aTint", new THREE.BufferAttribute(dustTint, 1));

  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uNight: { value: options.night ? 1 : 0 } },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 3;
  dustPoints.userData.noAO = true;
  dustPoints.userData.noInk = true;
  group.add(dustPoints);

  // 36 Scene7 Twinkling Mini Cross-Star Flares glittering around the shooting-star beams!
  const miniData = Array.from({ length: MINI_STAR_COUNT }, (_, i) => ({
    parent: i % 3,
    trailBack: 0.03 + (i / MINI_STAR_COUNT) * 0.56,
    radial: 0.55 + ((i * 7) % 11) * 0.22,
    angle: i * 2.399963,
    orbitSpeed: (0.45 + (i % 4) * 0.22) * (i % 2 === 0 ? 1 : -1),
    pulseFreq: 9.0 + (i % 5) * 3.5,
    phase: i * 1.7,
    size: 0.42 + (i % 4) * 0.14,
  }));
  const miniPos = new Float32Array(MINI_STAR_COUNT * 3);
  const miniAlpha = new Float32Array(MINI_STAR_COUNT);
  const miniSize = new Float32Array(MINI_STAR_COUNT);
  const miniGeo = new THREE.BufferGeometry();
  miniGeo.setAttribute("position", new THREE.BufferAttribute(miniPos, 3));
  miniGeo.setAttribute("aAlpha", new THREE.BufferAttribute(miniAlpha, 1));
  miniGeo.setAttribute("aSize", new THREE.BufferAttribute(miniSize, 1));

  const miniMat = new THREE.ShaderMaterial({
    uniforms: { uNight: { value: options.night ? 1 : 0 } },
    vertexShader: MINI_STAR_VERT,
    fragmentShader: MINI_STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const miniPoints = new THREE.Points(miniGeo, miniMat);
  miniPoints.frustumCulled = false;
  miniPoints.renderOrder = 4;
  miniPoints.userData.noAO = true;
  miniPoints.userData.noInk = true;
  group.add(miniPoints);

  // FIXED 3D SKY-DOME ANCHOR COORDINATES — completely independent of live camera orbit/tilt/follow!
  // Computed once from the scene's base floor/centerY so shooting stars stay 100% locked to the real 3D starry sky!
  const skyAnchorY = options.centerY + 4.8;
  let sweepDir = 1;

  const spawnScene7Trio = (now: number) => {
    sweepDir = -sweepDir;
    const dir = sweepDir;
    // Fixed deep astronomical sky corridor (well behind Jirachi/trees, well inside the 60m sky dome!)
    const zNear = -21.0;
    const zMid = -29.0;
    const zFar = -39.0;

    const spanNearX = 14.5;
    const spanFarX = 19.5;
    const baseYLow = skyAnchorY + 0.6;
    const baseYMid = skyAnchorY + 3.2;
    const baseYHigh = skyAnchorY + 6.4;

    for (let idx = 0; idx < 3; idx++) {
      const slot = slots[idx];
      const [ox, oy, delay] = TRIANGLE_FORMATION[idx];

      // Real 3D Triangle Formation sweeping gracefully across the fixed deep sky dome!
      slot.p0.set(-dir * spanNearX + ox * 1.45, baseYLow + oy * 1.05, zNear);
      slot.p1.set(dir * 0.4 + ox * 1.15, baseYMid + oy * 0.95, zMid);
      slot.p2.set(dir * spanFarX + ox * 0.95, baseYHigh + oy * 0.85, zFar);

      slot.active = true;
      slot.hero = idx === 0;
      slot.formationIndex = idx;
      slot.startTime = now + delay;
      slot.duration = 3.55;
      slot.tailSpan = 0.74;
      // Razor-sleek Scene7 3D laser cylinder + tight AfterImage sheath!
      slot.coreRadiusHead = idx === 0 ? 0.042 : 0.032;
      slot.coreRadiusTail = idx === 0 ? 0.088 : 0.068;
      slot.haloHalfWHead = idx === 0 ? 0.14 : 0.11;
      slot.haloHalfWTail = idx === 0 ? 0.42 : 0.34;
      // Towering razor-needle Scene7 chromatic cross-hair flare!
      slot.flareSize = idx === 0 ? 7.2 : 5.8;
      slot.wavePhase = idx * 2.1 + rng() * 2.0;
      slot.prevPos.copy(slot.p0);
      slot.dustAccum = 0;

      slot.tubeMesh.visible = true;
      slot.sheathMesh.visible = true;
      slot.headMesh.visible = true;
    }
  };

  const spawnAmbientStar = (now: number) => {
    const slot = slots.slice(3).find(s => !s.active) ?? slots[3];
    const zPlane = -(33 + rng() * 8);
    const dir = rng() > 0.5 ? 1 : -1;
    const startX = -dir * (14 + rng() * 6);
    const endX = dir * (12 + rng() * 6);
    const startY = skyAnchorY + 4.5 + rng() * 3.5;
    const endY = skyAnchorY + 1.2 + rng() * 2.8;

    slot.p0.set(startX, startY, zPlane + 2.5);
    slot.p1.set((startX + endX) * 0.5, (startY + endY) * 0.5 + 1.2, zPlane);
    slot.p2.set(endX, endY, zPlane - 3.0);

    slot.active = true;
    slot.hero = false;
    slot.formationIndex = -1;
    slot.startTime = now;
    slot.duration = 1.9 + rng() * 0.55;
    slot.tailSpan = 0.54;
    slot.coreRadiusHead = 0.025;
    slot.coreRadiusTail = 0.05;
    slot.haloHalfWHead = 0.09;
    slot.haloHalfWTail = 0.24;
    slot.flareSize = 3.8;
    slot.wavePhase = rng() * 6.28;
    slot.prevPos.copy(slot.p0);
    slot.dustAccum = 0;

    slot.tubeMesh.visible = true;
    slot.sheathMesh.visible = true;
    slot.headMesh.visible = true;
  };

  let born = -1;
  let nextHeroAt = 0;
  let nextAmbientAt = 0;
  let lastWishTrigger = -99;
  let latestTime = 0;

  const tmpPos = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpBinormal = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpView = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpLocalCam = new THREE.Vector3();
  const tmpWorldQuat = new THREE.Quaternion();
  const tmpInvGroupQuat = new THREE.Quaternion();
  const activeHeroTarget = new THREE.Vector3();

  const easeU = (raw: number) => {
    const c = THREE.MathUtils.clamp(raw, 0, 1);
    return c * (0.72 + 0.28 * c);
  };

  const update = (t: number, dt: number) => {
    latestTime = t;
    if (born < 0) {
      born = t;
      nextHeroAt = t + (options.jirachiMode ? 0.55 : 0.40);
      nextAmbientAt = t + (options.jirachiMode ? 5.2 : 4.2);
    }
    const safeDt = Math.min(0.06, Math.max(0, dt));

    if (t >= nextHeroAt) {
      spawnScene7Trio(t);
      lastWishTrigger = t;
      nextHeroAt = t + (options.jirachiMode ? 7.6 + rng() * 1.8 : 6.2 + rng() * 1.8);
      nextAmbientAt = Math.max(nextAmbientAt, t + 4.0);
    }

    if (t >= nextAmbientAt) {
      spawnAmbientStar(t);
      nextAmbientAt = t + (options.jirachiMode ? 6.0 + rng() * 2.5 : 4.6 + rng() * 2.2);
    }

    // Camera local coordinates used ONLY to face the star cross-flare sprites & thin outer sheath cleanly —
    // the 3D beam trajectories & 3D cylindrical tubes themselves stay 100% locked in fixed world space!
    group.updateWorldMatrix(true, false);
    const cam = options.camera;
    if (cam) {
      tmpLocalCam.copy(cam.position);
      group.worldToLocal(tmpLocalCam);
      group.getWorldQuaternion(tmpInvGroupQuat).invert();
      tmpWorldQuat.copy(tmpInvGroupQuat).multiply(cam.quaternion);
    } else {
      tmpLocalCam.set(0, options.centerY, 8);
      tmpWorldQuat.identity();
    }

    const ringVerts = TUBE_RADIAL + 1;

    for (const s of slots) {
      if (!s.active) continue;
      const u = (t - s.startTime) / s.duration;
      if (u < 0) {
        s.tubeMesh.visible = false;
        s.sheathMesh.visible = false;
        s.headMesh.visible = false;
        continue;
      }
      if (u >= 1 + s.tailSpan * 0.55) {
        s.active = false;
        s.tubeMesh.visible = false;
        s.sheathMesh.visible = false;
        s.headMesh.visible = false;
        continue;
      }
      s.tubeMesh.visible = true;
      s.sheathMesh.visible = true;
      s.headMesh.visible = u <= 1.02;

      const headU = easeU(Math.min(1, u));
      const tailU = easeU(Math.max(0, u - s.tailSpan));
      const env =
        THREE.MathUtils.smoothstep(u, 0.0, 0.08) *
        (1 - THREE.MathUtils.smoothstep(u, 0.85, 1.0 + s.tailSpan * 0.5));

      s.prevPos.copy(s.curPos);
      evalQuadBezier(s.p0, s.p1, s.p2, headU, s.curPos);

      // Update BOTH the real 3D cylindrical laser tube AND the subtle glowing AfterImage sheath along the fixed 3D curve!
      const tubePos = s.tubeGeo.attributes.position as THREE.BufferAttribute;
      const sheathPos = s.sheathGeo.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i <= TUBE_SEGMENTS; i++) {
        const frac = i / TUBE_SEGMENTS;
        const sampleU = THREE.MathUtils.lerp(tailU, headU, frac);
        evalQuadBezier(s.p0, s.p1, s.p2, sampleU, tmpPos);
        evalQuadBezier(s.p0, s.p1, s.p2, Math.min(1, sampleU + 0.01), tmpNext);

        tmpTan.subVectors(tmpNext, tmpPos);
        if (tmpTan.lengthSq() < 1e-8) tmpTan.set(-1, 0.25, -0.4);
        else tmpTan.normalize();

        // World-space orthonormal frame for the real 3D cylindrical laser tube (completely camera-independent!)
        tmpNormal.crossVectors(tmpTan, tmpUp);
        if (tmpNormal.lengthSq() < 1e-5) tmpNormal.set(1, 0, 0);
        else tmpNormal.normalize();
        tmpBinormal.crossVectors(tmpNormal, tmpTan).normalize();

        // Subtle Scene7 organic wave deflection along the mid-trail
        const waveEnv = frac * (1 - frac) * 4.0;
        const wave = Math.sin(frac * 7.5 - t * 4.5 + s.wavePhase) * 0.06 * waveEnv;
        tmpPos.addScaledVector(tmpBinormal, wave);

        // 3D cylindrical laser core ring
        const rad = THREE.MathUtils.lerp(s.coreRadiusTail, s.coreRadiusHead, Math.pow(frac, 0.8));
        for (let r = 0; r <= TUBE_RADIAL; r++) {
          const ang = (r / TUBE_RADIAL) * Math.PI * 2;
          const ca = Math.cos(ang) * rad;
          const sa = Math.sin(ang) * rad;
          const vi = i * ringVerts + r;
          tubePos.setXYZ(
            vi,
            tmpPos.x + tmpNormal.x * ca + tmpBinormal.x * sa,
            tmpPos.y + tmpNormal.y * ca + tmpBinormal.y * sa,
            tmpPos.z + tmpNormal.z * ca + tmpBinormal.z * sa,
          );
        }

        // Outer electric-violet AfterImage glow sheath
        tmpView.subVectors(tmpLocalCam, tmpPos).normalize();
        tmpSide.crossVectors(tmpTan, tmpView);
        if (tmpSide.lengthSq() < 1e-6) tmpSide.copy(tmpBinormal);
        else tmpSide.normalize();
        const hw = THREE.MathUtils.lerp(s.haloHalfWTail, s.haloHalfWHead, Math.pow(frac, 0.78));
        sheathPos.setXYZ(i * 2, tmpPos.x - tmpSide.x * hw, tmpPos.y - tmpSide.y * hw, tmpPos.z - tmpSide.z * hw);
        sheathPos.setXYZ(i * 2 + 1, tmpPos.x + tmpSide.x * hw, tmpPos.y + tmpSide.y * hw, tmpPos.z + tmpSide.z * hw);
      }
      tubePos.needsUpdate = true;
      sheathPos.needsUpdate = true;

      s.tubeMat.uniforms.uAlpha.value = env;
      s.sheathMat.uniforms.uTime.value = t;
      s.sheathMat.uniforms.uAlpha.value = env;

      const headAlpha = u <= 1.0
        ? THREE.MathUtils.smoothstep(u, 0.0, 0.07) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 1.0))
        : 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + s.wavePhase);

      s.headMesh.position.copy(s.curPos);
      s.headMesh.quaternion.copy(tmpWorldQuat);
      s.headMesh.scale.set(s.flareSize * 1.15, s.flareSize, 1);
      s.headMat.uniforms.uTime.value = t;
      s.headMat.uniforms.uAlpha.value = headAlpha;
      s.headMat.uniforms.uPulse.value = pulse;

      // Emit lush glittering WebGPU-computed 3D cosmic stardust right behind the blazing star head & along the beam wake!
      if (u > 0.03 && u < 0.96 && safeDt > 0) {
        const rate = s.formationIndex >= 0 ? 115 : 46; // ~345 stardust motes/sec across the 3 Scene7 beams!
        s.dustAccum += rate * safeDt;
        const countNow = Math.min(18, Math.floor(s.dustAccum));
        s.dustAccum -= countNow;
        for (let k = 0; k < countNow; k++) {
          // Scatter slightly behind the head along the trail so the whole beam shimmers with drifting cosmic stardust!
          const back = Math.pow(rng(), 1.6) * s.tailSpan * 0.62;
          const emitU = easeU(Math.max(0, Math.min(1, u - back)));
          evalQuadBezier(s.p0, s.p1, s.p2, emitU, tmpPos);
          const spread = (s.formationIndex >= 0 ? 1.15 : 0.55) * (0.35 + back * 2.4);
          const px = tmpPos.x + (rng() - 0.5) * spread * 2.0;
          const py = tmpPos.y + (rng() - 0.5) * spread * 1.6;
          const pz = tmpPos.z + (rng() - 0.5) * spread * 1.4;
          const vx = (rng() - 0.5) * 0.95;
          const vy = (rng() - 0.5) * 0.82 - 0.14;
          const vz = (rng() - 0.5) * 0.55;
          const life = 1.6 + rng() * 2.1;
          const size = (s.formationIndex >= 0 ? 0.52 : 0.34) * (0.48 + Math.pow(rng(), 1.8) * 1.35);
          dustSim.emit(px, py, pz, vx, vy, vz, life, size, rng() * 6.283, rng());
        }
      }
    }

    // Step all 1,200 cosmic stardust particles via WebGPU WGSL Compute (or CPU fallback)!
    dustSim.step(t, safeDt, dustPos, dustAlpha, dustSize, dustTint);
    (dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (dustGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (dustGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (dustGeo.attributes.aTint as THREE.BufferAttribute).needsUpdate = true;

    // Update Scene7's 36 twinkling mini 4-point cross-stars orbiting & sparkling along the active 3-beam wake!
    for (let k = 0; k < MINI_STAR_COUNT; k++) {
      const cfg = miniData[k];
      const s = slots[cfg.parent];
      if (!s || !s.active) {
        miniAlpha[k] = 0;
        continue;
      }
      const u = (t - s.startTime) / s.duration;
      const sampleRaw = u - cfg.trailBack;
      if (sampleRaw <= 0.02 || sampleRaw >= 0.98) {
        miniAlpha[k] = 0;
        continue;
      }
      const su = easeU(sampleRaw);
      evalQuadBezier(s.p0, s.p1, s.p2, su, tmpPos);
      const orbit = cfg.angle + t * cfg.orbitSpeed;
      const rNow = cfg.radial * (0.75 + cfg.trailBack * 1.4);
      miniPos[k * 3 + 0] = tmpPos.x + Math.cos(orbit) * rNow;
      miniPos[k * 3 + 1] = tmpPos.y + Math.sin(orbit) * rNow * 0.78;
      miniPos[k * 3 + 2] = tmpPos.z + Math.sin(orbit * 0.7 + cfg.phase) * rNow * 0.6;
      const env = THREE.MathUtils.smoothstep(sampleRaw, 0.02, 0.14) * (1 - THREE.MathUtils.smoothstep(sampleRaw, 0.78, 0.98));
      const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * cfg.pulseFreq + cfg.phase), 2.0);
      miniAlpha[k] = env * twinkle * 0.92;
      miniSize[k] = cfg.size * (0.75 + 0.35 * twinkle);
    }
    (miniGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (miniGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (miniGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  };

  return {
    object: group,
    update,
    triggerWishStar(time: number) {
      const now = time > 0 ? time : latestTime;
      // Never interrupt or reset shooting stars that are already mid-flight!
      const heroBusy = slots.slice(0, 3).some(s => s.active);
      if (heroBusy) {
        const freeAmbient = slots.slice(3).find(s => !s.active);
        if (freeAmbient) spawnAmbientStar(now);
        return;
      }
      spawnScene7Trio(now);
      lastWishTrigger = now;
      nextHeroAt = Math.max(nextHeroAt, now + 7.2);
      nextAmbientAt = Math.max(nextAmbientAt, now + 4.2);
    },
    wishPulse(time: number) {
      const elapsed = time - lastWishTrigger;
      if (elapsed < 0 || elapsed > 4.1) {
        return { active: 0, progress: 0, skyTarget: null };
      }
      const progress = elapsed / 4.1;
      const up = THREE.MathUtils.smoothstep(elapsed, 0.0, 0.45);
      const down = 1 - THREE.MathUtils.smoothstep(elapsed, 2.95, 4.1);
      const leadSlot = slots[0].active ? slots[0] : slots.find(s => s.active);
      if (leadSlot) activeHeroTarget.copy(leadSlot.curPos);
      return { active: up * down, progress, skyTarget: leadSlot ? activeHeroTarget : null };
    },
    dispose() {
      dustSim.dispose();
      for (const s of slots) {
        s.tubeGeo.dispose();
        s.tubeMat.dispose();
        s.sheathGeo.dispose();
        s.sheathMat.dispose();
        s.headMat.dispose();
      }
      flareQuadGeo.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      miniGeo.dispose();
      miniMat.dispose();
    },
  };
}
