// Real 3D Sky Shooting Stars & Genshin-style Wish Meteors
// Combines analytical optical diffraction star-beam flares (anamorphic streak + chromatic 4-point rays + ciliary corona),
// camera-billboarded curved ribbon trails with razor-thin incandescent core + flowing energy halo,
// and twinkling stardust sparks soaring high in the deep starry sky dome behind Jirachi.
import * as THREE from "three";
import type { Layer } from "./nature";

export type ShootingStarsLayer = Layer & {
  /** Immediately launches a dazzling 5-star golden Genshin-style wish meteor high across the sky. */
  triggerWishStar(time: number): void;
  /** Returns the current synchronized wish pulse (0..1) and live 3D sky position of the active hero shooting star. */
  wishPulse(time: number): { active: number; progress: number; skyTarget: THREE.Vector3 | null };
};

const TRAIL_SEGMENTS = 64;
const MAX_STARS = 6;
const SPARKS_PER_STAR = 26;
const TOTAL_SPARKS = MAX_STARS * SPARKS_PER_STAR;

// 0 = 3★ celestial blue-white, 1 = 4★ violet-lavender, 2 = 5★ Genshin golden wish meteor
type StarTier = 0 | 1 | 2;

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
  tier: StarTier;
  startTime: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  tailSpan: number;
  width: number;
  flareSize: number;
  ribbonGeo: THREE.BufferGeometry;
  ribbonMat: THREE.ShaderMaterial;
  ribbonMesh: THREE.Mesh;
  headMat: THREE.ShaderMaterial;
  headMesh: THREE.Mesh;
  curPos: THREE.Vector3;
  sparkEmitClock: number;
};

type SparkParticle = {
  alive: boolean;
  born: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  size: number;
  phase: number;
  color: THREE.Color;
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

const RIBBON_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Ribbon shader inspired by Scene11 + Scene8 + Scene4:
// razor-thin incandescent white-hot core + glowing energy sheath + broad atmospheric halo + traveling luminous wave.
const RIBBON_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uAlpha;
  uniform float uNight;
  uniform float uProgress;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTailColor;
  uniform float uGoldShift;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    // vUv.x: 0 = tail tip -> 1 = comet head; vUv.y: 0..1 across width
    float along = clamp(vUv.x, 0.0, 1.0);
    float across = abs(vUv.y - 0.5) * 2.0;

    // Sleek width taper from tail to head so the trail feels razor-sharp and long
    float taper = mix(0.24, 1.0, pow(along, 0.65));
    float a = across / max(taper, 0.02);

    // Three-tier optical cross-section: razor incandescent filament + lush glowing golden/celestial energy sheath + soft halo
    float core = exp(-a * a * 72.0);
    float sheath = exp(-a * a * 11.0) * 0.68;
    float halo = exp(-a * a * 3.2) * 0.26;

    // Smooth power-law tail fade & gentle blend right into the optical star flare head
    float tailFade = smoothstep(0.0, 0.14, along) * pow(along, 1.32);
    float headCap = 1.0 - smoothstep(0.975, 1.0, along) * 0.18;

    // Subtle flowing plasma/starlight wave along the ribbon (Scene11 flow)
    float flow = sin(along * 64.0 - uTime * 13.0) * 0.07 + 0.93;

    // Very subtle micro-shimmer along the inner wake (zero grid blocks!)
    float shimmer = 0.92 + 0.08 * sin(along * 140.0 - uTime * 22.0 + vUv.y * 12.0);

    // Genshin 5-star wish transition: starts cool celestial blue-white, then ignites quickly into blazing golden amber!
    float goldMix = uGoldShift * smoothstep(0.05, 0.22, uProgress);
    vec3 coolMid = vec3(1.15, 2.05, 4.1);
    vec3 coolTail = vec3(0.42, 0.88, 2.6);
    vec3 midCol = mix(coolMid, uMidColor, uGoldShift > 0.5 ? goldMix : 1.0);
    vec3 tailCol = mix(coolTail, uTailColor, uGoldShift > 0.5 ? goldMix : 1.0);

    float trailNorm = 1.0 - along;
    vec3 grad = mix(midCol, tailCol, pow(trailNorm, 1.05));
    // Keep rich golden/violet hue in the sheath & outer core so the trail reads unmistakably vibrant!
    vec3 col = mix(grad, uCoreColor, clamp(core * 0.95 + smoothstep(0.84, 1.0, along) * 0.35, 0.0, 1.0));

    float hdrGain = mix(0.95, 1.32, uNight);
    float energy = (core * 1.15 + sheath + halo) * flow * shimmer;
    float alpha = energy * tailFade * headCap * uAlpha;
    if (alpha < 0.003) discard;

    // Soft-compress peak linear emission cleanly under GlintPass threshold (2.0) so OpticalBloomPass creates lush
    // golden bloom along the entire sweeping tail with ZERO discrete vertical glint ticks!
    vec3 outCol = col * alpha * hdrGain;
    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak > 1.85) outCol *= (1.85 / peak);
    gl_FragColor = vec4(outCol, clamp(alpha, 0.0, 1.0));
  }
`;

// Analytical optical diffraction star-beam flare (Scene12 starBeam + Scene8 anamorphic streak + Scene11 flare):
// Zero blurry canvas blobs — pinpoint solar core + razor anamorphic horizontal wings + chromatic 4-point rays + ciliary corona!
const FLARE_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLARE_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uAlpha;
  uniform float uNight;
  uniform float uFlash;
  uniform float uTilt;
  uniform vec3 uCoreColor;
  uniform vec3 uSpikeColor;
  uniform vec3 uWingColor;
  varying vec2 vUv;

  float sq(float x) { return x * x; }

  // Power-law optical diffraction ray from Scene12: thin sharp core + soft glowing sheath with long realistic taper
  float diffRay(float along, float across, float len, float w) {
    float falloff = pow(along / max(len, 0.001) + 1.0, -1.78);
    float coreW = along * 0.011 + w;
    float core = exp(-sq(across / coreW));
    float sheath = exp(-sq(across / (coreW * 4.4))) * 0.28;
    return (core + sheath) * falloff;
  }

  void main() {
    // Aspect-stretched quad coordinates: p in [-1, 1], with horizontal aspect stretch handled by mesh scale (2.8 x 1.0)
    vec2 p = (vUv - 0.5) * 2.0;
    // Soft elliptical edge window so zero quad border is ever visible
    float edgeFade = (1.0 - smoothstep(0.68, 1.0, abs(p.x))) * (1.0 - smoothstep(0.68, 1.0, abs(p.y)));
    if (edgeFade < 0.002 || uAlpha < 0.002) discard;

    // Account for 2.2:1 quad aspect so circular core, vertical spire & diagonals stay optically true
    vec2 d = vec2(p.x * 2.2, p.y);
    float r = length(d);

    // Subtle rotation for the 4-point star spikes while keeping the horizontal anamorphic lens streak level
    float cs = cos(uTilt);
    float sn = sin(uTilt);
    vec2 dr = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    float ax = abs(dr.x);
    float ay = abs(dr.y);

    // 1. Sleek horizontal anamorphic cinema lens-flare streak (Scene8 + Scene11)
    float hCore = exp(-abs(d.y) * 38.0) * exp(-abs(d.x) * 1.45);
    float hSheath = exp(-abs(d.y) * 11.0) * exp(-abs(d.x) * 1.25) * 0.28;
    float hAnamorphic = (hCore + hSheath) * (1.0 + uFlash * 0.65);

    // 2. Chromatic 4-point optical diffraction cross (Scene12): R reaches slightly further than B
    float rayLen = 0.22 + uFlash * 0.14;
    float spR = diffRay(ax, ay, rayLen * 1.10, 0.0075) * 1.02 + diffRay(ay, ax, rayLen * 0.84, 0.0068) * 0.85;
    float spG = diffRay(ax, ay, rayLen * 0.98, 0.0070) * 1.02 + diffRay(ay, ax, rayLen * 0.76, 0.0064) * 0.85;
    float spB = diffRay(ax, ay, rayLen * 0.90, 0.0066) * 1.02 + diffRay(ay, ax, rayLen * 0.70, 0.0060) * 0.85;
    vec3 spikes = vec3(spR, spG, spB);

    // 3. Delicate 45-degree secondary diamond rays
    vec2 q = vec2(dr.x + dr.y, dr.y - dr.x) * 0.70710678;
    float diag = (diffRay(abs(q.x), abs(q.y), rayLen * 0.34, 0.005) + diffRay(abs(q.y), abs(q.x), rayLen * 0.34, 0.005)) * 0.28;

    // 4. Fine ciliary corona rays hugging the pinpoint core (Scene12)
    float ang = atan(dr.y, dr.x);
    float ciliary = pow(abs(sin(ang * 23.0 + sin(ang * 5.0) * 1.5)), 12.0) * exp(-r * 9.5) * 0.38;

    // 5. Pinpoint incandescent solar core (tiny blinding heart — NEVER a puffy orb!)
    float pinpoint = exp(-r * 24.0) * 3.1 + (1.0 / (sq(r / 0.048) + 1.0)) * 0.42;

    // 6. Subtle Genshin wish-ignition shockwave ring right as a 5-star meteor blooms into gold!
    float ringR = 0.14 + uFlash * 0.30;
    float ring = exp(-sq((r - ringR) / 0.025)) * uFlash * 0.48;

    float twinkle = 1.0 + sin(uTime * 11.5) * 0.05 + sin(uTime * 23.0) * 0.03;
    float hdrGain = mix(0.85, 1.24, uNight);

    vec3 col =
      uWingColor * (hAnamorphic * 1.05 + ring) +
      uSpikeColor * ((spikes + vec3(diag)) * 0.90 + vec3(ciliary * 0.65)) +
      uCoreColor * (pinpoint * 0.88 + hCore * 0.48);

    col *= edgeFade * uAlpha * twinkle * hdrGain;
    float maxC = max(col.r, max(col.g, col.b));
    if (maxC < 0.003) discard;
    // Keep analytical diffraction spikes silky-smooth (under GlintPass grid threshold) while still triggering lush OpticalBloom!
    if (maxC > 1.92) col *= (1.92 / maxC);

    gl_FragColor = vec4(col, clamp(maxC, 0.0, 1.0));
  }
`;

// Sparkle motes using Scene11's pinpoint exponential profile
const SPARK_VERT = /* glsl */`
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * (340.0 / max(-mv.z, 1.0)), 1.5, 11.0);
  }
`;

const SPARK_FRAG = /* glsl */`
  uniform float uNight;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    // Pure delicate pinpoint stardust mote (no thick cross bars that stack under optical bokeh!)
    float dotCore = exp(-r * r * 14.0) + exp(-r * 5.0) * 0.12;
    float mask = dotCore * (1.0 - smoothstep(0.65, 1.0, r));
    float boost = mix(0.75, 1.05, uNight);
    gl_FragColor = vec4(vColor * mask * vAlpha * boost, clamp(mask * vAlpha, 0.0, 1.0));
  }
`;

function paletteForTier(tier: StarTier) {
  if (tier === 2) {
    // 5★ Genshin Impact Golden Wish Meteor (rich electric gold + amber wake!)
    return {
      core: new THREE.Vector3(4.6, 4.15, 2.55),
      mid: new THREE.Vector3(4.5, 2.65, 0.28),
      tail: new THREE.Vector3(2.85, 0.92, 0.08),
      spike: new THREE.Vector3(3.9, 2.55, 0.62),
      wing: new THREE.Vector3(3.8, 2.05, 0.26),
      spark: new THREE.Color().setRGB(2.2, 1.55, 0.45),
      goldShift: 1.0,
    };
  }
  if (tier === 1) {
    // 4★ Genshin Violet-Starlight Meteor (inspired by Scene4 & Scene11 violet-white beams)
    return {
      core: new THREE.Vector3(4.3, 4.2, 4.9),
      mid: new THREE.Vector3(1.55, 0.82, 3.4),
      tail: new THREE.Vector3(0.62, 0.18, 2.2),
      spike: new THREE.Vector3(1.85, 1.15, 3.5),
      wing: new THREE.Vector3(1.35, 0.58, 3.0),
      spark: new THREE.Color().setRGB(1.65, 1.2, 2.7),
      goldShift: 0.0,
    };
  }
  // 3★ Celestial Sapphire / Diamond-White Sky Meteor
  return {
    core: new THREE.Vector3(4.1, 4.4, 4.9),
    mid: new THREE.Vector3(0.92, 1.95, 3.8),
    tail: new THREE.Vector3(0.28, 0.72, 2.2),
    spike: new THREE.Vector3(1.25, 2.15, 3.7),
    wing: new THREE.Vector3(0.75, 1.55, 3.2),
    spark: new THREE.Color().setRGB(1.35, 2.05, 2.8),
    goldShift: 0.0,
  };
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

  const flareQuadGeo = new THREE.PlaneGeometry(1, 1);

  const slots: StarSlot[] = [];
  for (let i = 0; i < MAX_STARS; i++) {
    const vertCount = (TRAIL_SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];
    for (let s = 0; s <= TRAIL_SEGMENTS; s++) {
      const u = s / TRAIL_SEGMENTS;
      uvs[s * 4 + 0] = u;
      uvs[s * 4 + 1] = 0;
      uvs[s * 4 + 2] = u;
      uvs[s * 4 + 3] = 1;
      if (s < TRAIL_SEGMENTS) {
        const a = s * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    ribbonGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    ribbonGeo.setIndex(indices);

    const pal = paletteForTier(2);
    const ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
        uProgress: { value: 0 },
        uCoreColor: { value: pal.core.clone() },
        uMidColor: { value: pal.mid.clone() },
        uTailColor: { value: pal.tail.clone() },
        uGoldShift: { value: pal.goldShift },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.visible = false;
    ribbonMesh.frustumCulled = false;
    ribbonMesh.renderOrder = 2;
    ribbonMesh.userData.noAO = true;
    ribbonMesh.userData.noInk = true;
    group.add(ribbonMesh);

    const headMat = new THREE.ShaderMaterial({
      vertexShader: FLARE_VERT,
      fragmentShader: FLARE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uNight: { value: options.night ? 1 : 0 },
        uFlash: { value: 0 },
        uTilt: { value: 0 },
        uCoreColor: { value: pal.core.clone() },
        uSpikeColor: { value: pal.spike.clone() },
        uWingColor: { value: pal.wing.clone() },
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
    headMesh.renderOrder = 3;
    headMesh.userData.noAO = true;
    headMesh.userData.noInk = true;
    group.add(headMesh);

    slots.push({
      active: false,
      hero: false,
      tier: 2,
      startTime: -99,
      duration: 2.35,
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      tailSpan: 0.44,
      width: 0.42,
      flareSize: 2.8,
      ribbonGeo,
      ribbonMat,
      ribbonMesh,
      headMat,
      headMesh,
      curPos: new THREE.Vector3(),
      sparkEmitClock: 0,
    });
  }

  // Twinkling stardust sparks shed smoothly along the meteor's curved sky wake
  const sparks: SparkParticle[] = Array.from({ length: TOTAL_SPARKS }, () => ({
    alive: false,
    born: -99,
    life: 1.1,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    size: 0.45,
    phase: rng() * Math.PI * 2,
    color: new THREE.Color(1, 0.92, 0.7),
  }));
  let nextSparkIdx = 0;
  const sparkPos = new Float32Array(TOTAL_SPARKS * 3);
  const sparkAlpha = new Float32Array(TOTAL_SPARKS);
  const sparkSize = new Float32Array(TOTAL_SPARKS);
  const sparkColor = new Float32Array(TOTAL_SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute("aAlpha", new THREE.BufferAttribute(sparkAlpha, 1));
  sparkGeo.setAttribute("aSize", new THREE.BufferAttribute(sparkSize, 1));
  sparkGeo.setAttribute("aColor", new THREE.BufferAttribute(sparkColor, 3));

  const sparkMat = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: options.night ? 1 : 0 },
    },
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 2;
  sparkPoints.userData.noAO = true;
  sparkPoints.userData.noInk = true;
  group.add(sparkPoints);

  // Scratch vectors (zero per-frame heap allocations!)
  const tmpPos = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpView = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpLocalCam = new THREE.Vector3();
  const tmpWorldQuat = new THREE.Quaternion();
  const tmpInvGroupQuat = new THREE.Quaternion();
  const activeHeroTarget = new THREE.Vector3();

  /** Computes the live visible sky-frustum coordinates deep in the sky dome (z = -30..-40) in group-local space! */
  const computeSkyCanvas = (zPlane: number) => {
    const cam = options.camera;
    if (cam) {
      cam.updateMatrixWorld();
      const camPos = cam.position;
      cam.getWorldDirection(tmpFwd);
      const dist = Math.max(16, camPos.z - zPlane);
      const halfFov = THREE.MathUtils.degToRad(cam.fov * 0.5);
      const halfH = dist * Math.tan(halfFov);
      const aspect = Math.max(0.55, Math.min(2.2, cam.aspect || 1.6));
      const halfW = halfH * aspect;
      // Vertical sky center along camera's true view ray at zPlane
      const slopeY = tmpFwd.y / Math.max(0.25, -tmpFwd.z);
      const centerSkyY = camPos.y + dist * slopeY;
      return { centerSkyY, halfH, halfW, dist };
    }
    const dist = Math.max(24, Math.abs(zPlane) + 7);
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(14));
    const centerSkyY = (options.skyTopY ?? (options.centerY + 4.2)) - halfH * 0.35;
    return { centerSkyY, halfH, halfW: halfH * 1.6, dist };
  };

  let heroSideToggle = 1;

  const spawnStar = (now: number, hero: boolean, forcedTier?: StarTier) => {
    const slot = slots.find(s => !s.active) ?? slots[0];
    const tier: StarTier = forcedTier ?? (hero ? 2 : (rng() < 0.48 ? 1 : 0));
    const pal = paletteForTier(tier);

    // Deep in the starry sky dome (well behind Jirachi, flowers & trees, well inside the 60m sky sphere!)
    const zPlane = hero ? -(30 + rng() * 4.5) : -(33 + rng() * 8.5);
    const sky = computeSkyCanvas(zPlane);
    const dir = hero ? (heroSideToggle = -heroSideToggle) : (rng() > 0.5 ? 1 : -1);

    // Sweep high across the starry sky dome in a graceful diagonal descending arc (Genshin Wish Star silhouette!)
    const startX = -dir * sky.halfW * (hero ? 0.94 + rng() * 0.12 : 0.74 + rng() * 0.36);
    const endX = dir * sky.halfW * (hero ? 0.82 + rng() * 0.14 : 0.42 + rng() * 0.48);
    const midX = (startX + endX) * 0.5 + dir * sky.halfW * (hero ? 0.06 : (rng() - 0.5) * 0.16);

    const startY = sky.centerSkyY + sky.halfH * (hero ? 0.86 + rng() * 0.10 : 0.62 + rng() * 0.32);
    const endY = sky.centerSkyY + sky.halfH * (hero ? 0.16 + rng() * 0.10 : 0.12 + rng() * 0.28);
    // Gentle celestial dome arch upward at the midpoint
    const midY = (startY + endY) * 0.5 + sky.halfH * (hero ? 0.16 : 0.10 + rng() * 0.08);

    slot.p0.set(startX, startY, zPlane - 2.6);
    slot.p1.set(midX, midY, zPlane);
    slot.p2.set(endX, endY, zPlane + 2.2);

    slot.active = true;
    slot.hero = hero;
    slot.tier = tier;
    slot.startTime = now;
    // Majestic Genshin-style sweep pace (~2.35s for hero 5★ wish star, ~1.55-2.05s for ambient sky meteors)
    slot.duration = hero ? 2.35 : 1.55 + rng() * 0.55;
    slot.tailSpan = hero ? 0.54 : 0.36 + rng() * 0.10;
    // Sleek luminous golden comet ribbon + tight crisp optical diffraction star head!
    const distScale = sky.dist / 36;
    slot.width = (hero ? 0.64 : 0.32 + rng() * 0.10) * distScale;
    slot.flareSize = (hero ? 2.45 : 1.35 + rng() * 0.42) * distScale;
    slot.sparkEmitClock = now;

    slot.ribbonMat.uniforms.uCoreColor.value.copy(pal.core);
    slot.ribbonMat.uniforms.uMidColor.value.copy(pal.mid);
    slot.ribbonMat.uniforms.uTailColor.value.copy(pal.tail);
    slot.ribbonMat.uniforms.uGoldShift.value = pal.goldShift;

    slot.headMat.uniforms.uCoreColor.value.copy(pal.core);
    slot.headMat.uniforms.uSpikeColor.value.copy(pal.spike);
    slot.headMat.uniforms.uWingColor.value.copy(pal.wing);

    slot.ribbonMesh.visible = true;
    slot.headMesh.visible = true;
  };

  let born = -1;
  let nextHeroAt = 0;
  let nextAmbientAt = 0;
  let lastWishTrigger = -99;
  let latestTime = 0;

  const update = (t: number, dt: number) => {
    latestTime = t;
    if (born < 0) {
      born = t;
      nextHeroAt = t + (options.jirachiMode ? 0.85 : 0.55);
      nextAmbientAt = t + (options.jirachiMode ? 4.4 : 3.2);
    }
    const safeDt = Math.min(0.08, Math.max(0, dt));

    // Scheduled hero 5★ Genshin wish star — clean solo celestial sweep so it never crowds or collides with ambient meteors!
    if (t >= nextHeroAt) {
      spawnStar(t, true, 2);
      lastWishTrigger = t;
      nextHeroAt = t + (options.jirachiMode ? 6.8 + rng() * 2.2 : 5.0 + rng() * 2.2);
      // Keep ambient meteors cleanly spaced after the hero 5★ sweep
      nextAmbientAt = Math.max(nextAmbientAt, t + 2.6 + rng() * 1.4);
    }

    // Secondary distant 3★/4★ shooting star streaking across a quiet interval in the deep starry sky
    if (t >= nextAmbientAt) {
      spawnStar(t, false);
      nextAmbientAt = t + (options.jirachiMode ? 5.6 + rng() * 3.4 : 3.8 + rng() * 2.6);
    }

    // Compute camera position & orientation in `group` local space (handles orbit / weatherGroup rotation cleanly!)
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

    for (const s of slots) {
      if (!s.active) continue;
      const u = (t - s.startTime) / s.duration;
      if (u < 0) {
        s.ribbonMesh.visible = false;
        s.headMesh.visible = false;
        continue;
      }
      if (u >= 1 + s.tailSpan * 0.7) {
        s.active = false;
        s.ribbonMesh.visible = false;
        s.headMesh.visible = false;
        continue;
      }
      s.ribbonMesh.visible = true;
      s.headMesh.visible = u <= 1.02;

      // Gentle Genshin-like acceleration easing along the sky arc (sleek glide across the stars)
      const easeU = (raw: number) => {
        const c = THREE.MathUtils.clamp(raw, 0, 1);
        return c * c * (1.28 - 0.28 * c);
      };
      const headU = easeU(Math.min(1, u));
      const tailU = easeU(Math.max(0, u - s.tailSpan));

      const env =
        THREE.MathUtils.smoothstep(u, 0.0, 0.10) *
        (1 - THREE.MathUtils.smoothstep(u, 0.86, 1.0 + s.tailSpan * 0.65));

      evalQuadBezier(s.p0, s.p1, s.p2, headU, s.curPos);

      // Update curved 3D ribbon geometry billboarded strictly toward the live camera (Scene11 math!)
      const posAttr = s.ribbonGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
        const frac = i / TRAIL_SEGMENTS;
        const sampleU = THREE.MathUtils.lerp(tailU, headU, frac);
        evalQuadBezier(s.p0, s.p1, s.p2, sampleU, tmpPos);
        evalQuadBezier(s.p0, s.p1, s.p2, Math.min(1, sampleU + 0.012), tmpNext);
        tmpTan.subVectors(tmpNext, tmpPos);
        if (tmpTan.lengthSq() < 1e-8) tmpTan.set(1, -0.25, 0);
        else tmpTan.normalize();

        tmpView.subVectors(tmpLocalCam, tmpPos).normalize();
        tmpSide.crossVectors(tmpTan, tmpView);
        if (tmpSide.lengthSq() < 1e-6) tmpSide.set(0, 1, 0);
        else tmpSide.normalize();

        const halfW = s.width * (0.25 + 0.75 * Math.pow(frac, 0.55));
        posAttr.setXYZ(i * 2, tmpPos.x - tmpSide.x * halfW, tmpPos.y - tmpSide.y * halfW, tmpPos.z - tmpSide.z * halfW);
        posAttr.setXYZ(i * 2 + 1, tmpPos.x + tmpSide.x * halfW, tmpPos.y + tmpSide.y * halfW, tmpPos.z + tmpSide.z * halfW);
      }
      posAttr.needsUpdate = true;

      s.ribbonMat.uniforms.uTime.value = t;
      s.ribbonMat.uniforms.uAlpha.value = env;
      s.ribbonMat.uniforms.uProgress.value = Math.min(1, u);

      // Genshin 5★ gold ignition flash pulse around u = 0.14..0.38
      const goldFlash = s.tier === 2
        ? Math.sin(THREE.MathUtils.clamp((u - 0.10) / 0.30, 0, 1) * Math.PI)
        : 0;
      const headAlpha = u <= 1.0
        ? THREE.MathUtils.smoothstep(u, 0.0, 0.08) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 1.0))
        : 0;

      // Update analytical optical diffraction star-beam flare quad facing camera cleanly
      const flareScale = s.flareSize * (0.88 + goldFlash * 0.38);
      s.headMesh.position.copy(s.curPos);
      s.headMesh.quaternion.copy(tmpWorldQuat);
      // 2.2:1 aspect ratio for crisp sweeping horizontal anamorphic lens-flare wings!
      s.headMesh.scale.set(flareScale * 2.2, flareScale, 1);
      s.headMat.uniforms.uTime.value = t;
      s.headMat.uniforms.uAlpha.value = headAlpha;
      s.headMat.uniforms.uFlash.value = goldFlash;
      s.headMat.uniforms.uTilt.value = Math.sin(t * 1.4 + s.startTime) * 0.12;

      // Shift 5★ head flare smoothly from celestial diamond-blue to blazing Genshin gold on ignition!
      if (s.tier === 2) {
        const gMix = THREE.MathUtils.smoothstep(u, 0.05, 0.22);
        s.headMat.uniforms.uSpikeColor.value.set(
          THREE.MathUtils.lerp(1.4, 3.9, gMix),
          THREE.MathUtils.lerp(2.2, 2.55, gMix),
          THREE.MathUtils.lerp(4.0, 0.62, gMix),
        );
        s.headMat.uniforms.uWingColor.value.set(
          THREE.MathUtils.lerp(0.85, 3.8, gMix),
          THREE.MathUtils.lerp(1.75, 2.05, gMix),
          THREE.MathUtils.lerp(3.6, 0.26, gMix),
        );
      }

      // Shed fine organic glittering stardust motes scattered around the deep sky wake
      if (u > 0.06 && u < 0.94 && t - s.sparkEmitClock >= (s.hero ? 0.065 : 0.095)) {
        s.sparkEmitClock = t + rng() * 0.04;
        const p = sparks[nextSparkIdx];
        nextSparkIdx = (nextSparkIdx + 1) % TOTAL_SPARKS;
        const pal = paletteForTier(s.tier);
        p.alive = true;
        p.born = t;
        p.life = 0.75 + rng() * 0.85;
        p.pos.copy(s.curPos).add(new THREE.Vector3((rng() - 0.5) * 1.4, (rng() - 0.5) * 1.25, (rng() - 0.5) * 0.6));
        p.vel.set((rng() - 0.5) * 0.65, -0.45 - rng() * 0.65, (rng() - 0.5) * 0.25);
        p.size = (s.hero ? 0.36 : 0.24) * (0.6 + rng() * 0.75);
        p.color.copy(pal.spark);
      }
    }

    // Update detached twinkling sky stardust motes
    const spAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
    const saAttr = sparkGeo.attributes.aAlpha as THREE.BufferAttribute;
    const ssAttr = sparkGeo.attributes.aSize as THREE.BufferAttribute;
    const scAttr = sparkGeo.attributes.aColor as THREE.BufferAttribute;
    for (let i = 0; i < TOTAL_SPARKS; i++) {
      const p = sparks[i];
      if (!p.alive) {
        saAttr.setX(i, 0);
        continue;
      }
      const age = (t - p.born) / p.life;
      if (age < 0 || age >= 1) {
        p.alive = false;
        saAttr.setX(i, 0);
        continue;
      }
      p.pos.addScaledVector(p.vel, safeDt);
      const twinkle = 0.52 + 0.48 * Math.sin(t * 15.0 + p.phase);
      const fade = THREE.MathUtils.smoothstep(age, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(age, 0.38, 1.0));
      spAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
      saAttr.setX(i, fade * twinkle);
      ssAttr.setX(i, p.size * (1 - age * 0.32));
      scAttr.setXYZ(i, p.color.r, p.color.g, p.color.b);
    }
    spAttr.needsUpdate = true;
    saAttr.needsUpdate = true;
    ssAttr.needsUpdate = true;
    scAttr.needsUpdate = true;
  };

  return {
    object: group,
    update,
    triggerWishStar(time: number) {
      const now = time > 0 ? time : latestTime;
      spawnStar(now, true, 2);
      lastWishTrigger = now;
      nextHeroAt = Math.max(nextHeroAt, now + 6.5);
      nextAmbientAt = Math.max(nextAmbientAt, now + 2.8);
    },
    wishPulse(time: number) {
      const elapsed = time - lastWishTrigger;
      // 3.5-second synchronized anime wish glow envelope matching the 2.35s sky sweep!
      if (elapsed < 0 || elapsed > 3.5) {
        return { active: 0, progress: 0, skyTarget: null };
      }
      const progress = elapsed / 3.5;
      const up = THREE.MathUtils.smoothstep(elapsed, 0.0, 0.45);
      const down = 1 - THREE.MathUtils.smoothstep(elapsed, 2.35, 3.5);
      const heroSlot = slots.find(s => s.active && s.hero);
      if (heroSlot) activeHeroTarget.copy(heroSlot.curPos);
      return { active: up * down, progress, skyTarget: heroSlot ? activeHeroTarget : null };
    },
    dispose() {
      for (const s of slots) {
        s.ribbonGeo.dispose();
        s.ribbonMat.dispose();
        s.headMat.dispose();
      }
      flareQuadGeo.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
    },
  };
}
