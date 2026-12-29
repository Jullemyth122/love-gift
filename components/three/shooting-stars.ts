// Real 3D Sky Shooting Stars — faithful GLSL port of Triangles/Scene7.tsx!
// Features the signature 3-beam Triangle Formation sweeping in dramatic 3D perspective across the deep starry sky,
// with Scene7's prismatic RGB-dispersed striated light-beam trails (afterImage + rgbShift multi-strand glow),
// towering razor-crisp chromatic vertical + horizontal cross-hair diffraction flares, incandescent white-to-violet cores,
// twinkling mini cross-stars, and live synchronization with Jirachi's 3 pure-white glowing wish papers.
import * as THREE from "three";
import type { Layer } from "./nature";

export type ShootingStarsLayer = Layer & {
  /** Immediately launches the blazing Scene7 3-star triangle wish formation across the sky behind Jirachi. */
  triggerWishStar(time: number): void;
  /** Returns the current synchronized wish pulse (0..1) and live 3D sky position of the lead hero star. */
  wishPulse(time: number): { active: number; progress: number; skyTarget: THREE.Vector3 | null };
};

const TRAIL_SEGMENTS = 72;
const MAX_STARS = 6; // 3 hero Scene7 triangle-formation beams + up to 3 staggered ambient sky streaks
const SPARKS_PER_STAR = 24;
const TOTAL_SPARKS = MAX_STARS * SPARKS_PER_STAR;

// Exact Scene7.tsx Triangle Formation offsets (top lead + bottom-left + bottom-right)
const TRIANGLE_FORMATION: readonly [number, number, number][] = [
  [0.0, 1.15, 0.0],     // Top lead star
  [-1.25, -0.68, 0.05], // Bottom-left wingman (slight stagger)
  [1.20, -0.78, 0.11],  // Bottom-right wingman
];

type StarPaletteKind = "scene7-violet" | "scene7-rose" | "scene7-cyan";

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
  formationIndex: number; // 0..2 for Scene7 triangle trio, -1 for solo ambient
  startTime: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  tailSpan: number;
  widthHead: number;
  widthTail: number;
  flareSize: number;
  wavePhase: number;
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

// Faithful GLSL port of Scene7's laser beam + AfterImage striated multi-strand echo + RGBShift chromatic prism edges!
// Razor-bright incandescent pure white core -> luminous rose-lavender parallel striations -> electric violet-indigo outer plasma!
const RIBBON_FRAG = /* glsl */`
  uniform float uTime;
  uniform float uAlpha;
  uniform float uNight;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTailColor;
  varying vec2 vUv;

  // Evaluates the Scene7 striated laser profile at a signed cross-ribbon coordinate x in [-1, 1]
  float beamProfile(float x, float along, float time) {
    float ax = abs(x);
    // Razor incandescent center core + luminous body envelope
    float core = exp(-ax * ax * 28.0);
    float body = exp(-ax * ax * 4.2);
    float outerHalo = exp(-ax * ax * 1.45) * 0.42;

    // Scene7 AfterImage parallel glowing light-echo striations (6-8 luminous harp-string strands along the beam!)
    float freq = mix(9.5, 5.5, along);
    float wave = 0.5 + 0.5 * cos(x * freq * 3.14159265 + sin(along * 10.0 - time * 4.5) * 0.35);
    float strands = mix(0.32, 1.0, pow(wave, 2.2));

    // Near the blazing star head, strands converge tightly into a solid blinding white laser core
    float strandMix = mix(strands, 1.0, smoothstep(0.76, 1.0, along));
    return (core * 1.15 + body * 0.85 * strandMix + outerHalo * (0.65 + 0.35 * strandMix));
  }

  void main() {
    // vUv.x: 0 = far tail end -> 1 = blazing star head; vUv.y: 0..1 across width
    float along = clamp(vUv.x, 0.0, 1.0);
    float signedX = (vUv.y - 0.5) * 2.0;

    // Soft edge window so the quad boundary never clips visibly
    float edgeMask = 1.0 - smoothstep(0.76, 1.0, abs(signedX));
    if (edgeMask < 0.002 || uAlpha < 0.002) discard;

    // Scene7 RGBShift chromatic dispersion across the beam width (red/rose shifted one way, cyan/violet the other!)
    float disp = mix(0.115, 0.032, pow(along, 0.8));
    float pR = beamProfile(signedX - disp, along, uTime);
    float pG = beamProfile(signedX, along, uTime);
    float pB = beamProfile(signedX + disp, along, uTime);

    // Smooth longitudinal fade from far tail into the blazing head
    float tailFade = smoothstep(0.0, 0.24, along) * mix(0.35, 1.0, pow(along, 0.72));
    float headBlend = 1.0 - smoothstep(0.985, 1.0, along) * 0.12;

    // Chromatic RGB-separated intensity + Scene7 white -> lavender-rose -> electric violet color ramp
    vec3 prismMask = vec3(pR, pG, pB);
    float centerLuma = pG;
    float trailNorm = 1.0 - along;

    vec3 grad = mix(uMidColor, uTailColor, pow(trailNorm, 1.15));
    // Hot pure-white incandescent core right along the beam spine and approaching the star head
    float hotCore = clamp(exp(-signedX * signedX * 36.0) * 0.92 + smoothstep(0.78, 1.0, along) * 0.55, 0.0, 1.0);
    vec3 baseCol = mix(grad, uCoreColor, hotCore);

    // Subtle prismatic cyan/magenta tint on the dispersed fringes just like Scene7's RGBShiftNode!
    vec3 prismShift = vec3(
      max(0.0, pR - pG) * 1.45,
      max(0.0, pG - 0.5 * (pR + pB)) * 0.55,
      max(0.0, pB - pG) * 1.65
    );
    vec3 outCol = (baseCol * prismMask + prismShift * vec3(1.25, 0.75, 1.45)) * tailFade * headBlend * edgeMask * uAlpha;
    outCol *= mix(0.95, 1.38, uNight);

    // Compress cleanly below GlintPass's 2.0 grid threshold so OpticalBloomPass creates lush silky glow with ZERO vertical ticks!
    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak < 0.003) discard;
    if (peak > 1.88) outCol *= (1.88 / peak);

    gl_FragColor = vec4(outCol, clamp(peak, 0.0, 1.0));
  }
`;

// Faithful GLSL port of Scene7's 4-layer Cross-Hair Star Flare + RGBShift chromatic diffraction fringes:
// 1. Towering razor-thin Vertical Spire (|) with prismatic R/G/B parallel optical split
// 2. Wide razor-thin Horizontal Streak (-) with prismatic R/G/B optical split
// 3. Sharp 4-point Star Center (+) with subtle fine parallel diffraction grating comb lines
// 4. Blazing pure-white-to-violet Incandescent Core Glow Orb!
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
  uniform float uPulse;
  uniform vec3 uCoreColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;

  // Evaluates Scene7's razor cross-hair flare (hStreak + vSpire + crossStar + orb) at offset coordinate p in [-1, 1]
  float evalScene7Flare(vec2 p, float pulse) {
    float ax = abs(p.x);
    float ay = abs(p.y);
    float r = length(p);

    // 1. Wide razor-thin Horizontal Streak (-) — Scene7 lines 706-708
    float hWin = clamp(1.0 - ax, 0.0, 1.0);
    float hStreak = exp(-ax * 4.2) * hWin * (exp(-ay * 145.0) + exp(-ay * 34.0) * 0.24);

    // 2. Towering razor-thin Vertical Spire (|) — Scene7 lines 733-735 (tall & dramatic just like the screenshot!)
    float vWin = clamp(1.0 - ay, 0.0, 1.0);
    float vSpire = exp(-ay * 3.6) * vWin * (exp(-ax * 150.0) + exp(-ax * 36.0) * 0.24);

    // 3. Crisp 4-Point Diamond Star Center (+) — Scene7 lines 761-763
    float crossH = exp(-ax * 11.0) * exp(-ay * 52.0);
    float crossV = exp(-ay * 10.0) * exp(-ax * 52.0);
    float crossStar = (crossH + crossV) * 0.95;

    // 4. Fine optical diffraction comb ripples flanking the vertical/horizontal axis near the bright core (exact Scene7 look!)
    float combH = pow(0.5 + 0.5 * cos(p.y * 190.0), 4.0) * exp(-ax * 10.5) * exp(-ay * 26.0) * 0.28;
    float combV = pow(0.5 + 0.5 * cos(p.x * 190.0), 4.0) * exp(-ay * 9.5) * exp(-ax * 26.0) * 0.26;

    // 5. Blazing Incandescent Core Glow Orb — Scene7 lines 785-793
    float orb = exp(-r * 16.0) * 1.65 + exp(-r * 42.0) * 2.25;

    return (hStreak * 1.15 + vSpire * 1.25 + crossStar + combH + combV + orb) * (0.94 + pulse * 0.14);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float edgeMask = (1.0 - smoothstep(0.84, 1.0, abs(p.x))) * (1.0 - smoothstep(0.84, 1.0, abs(p.y)));
    if (edgeMask < 0.002 || uAlpha < 0.002) discard;

    // Exact Scene7 RGBShift chromatic dispersion: red/magenta & cyan/green split crisply along the tall vertical spire & horizontal wings!
    vec2 shiftX = vec2(0.0115, 0.0);
    vec2 shiftY = vec2(0.0, 0.0095);

    float rCh = evalScene7Flare(p - shiftX - shiftY * 0.4, uPulse);
    float gCh = evalScene7Flare(p, uPulse);
    float bCh = evalScene7Flare(p + shiftX + shiftY * 0.4, uPulse);

    vec3 rgbEnergy = vec3(rCh, gCh, bCh);
    float coreEnergy = gCh;

    // Scene7 color ramp: electric violet-lavender wings melting into blinding pure white core!
    vec3 wingTint = mix(uAccentColor, uCoreColor, clamp(pow(coreEnergy, 1.35), 0.0, 1.0));
    // Amplify prismatic R/G/B separation on the razor thin spires (just like the rainbow edges in the screenshot!)
    vec3 chromaticSpire = vec3(
      rCh * 1.18,
      gCh * 1.04,
      bCh * 1.26
    );
    vec3 col = mix(wingTint * rgbEnergy, uCoreColor * chromaticSpire, 0.58);

    float twinkle = 0.96 + 0.04 * sin(uTime * 14.0);
    col *= edgeMask * uAlpha * twinkle * mix(1.0, 1.38, uNight);

    float peak = max(col.r, max(col.g, col.b));
    if (peak < 0.003) discard;
    if (peak > 1.94) col *= (1.94 / peak);

    gl_FragColor = vec4(col, clamp(peak, 0.0, 1.0));
  }
`;

// Mini twinkling 4-point cross-stars from Scene7.tsx lines 804-827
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
    gl_PointSize = clamp(aSize * (420.0 / max(-mv.z, 1.0)), 2.0, 14.0);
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
    float crossH = exp(-abs(p.x) * 3.8) * exp(-abs(p.y) * 18.0);
    float crossV = exp(-abs(p.y) * 3.8) * exp(-abs(p.x) * 18.0);
    float orb = exp(-r * 5.2);
    float mask = clamp(crossH + crossV + orb, 0.0, 1.0) * (1.0 - smoothstep(0.75, 1.0, r));
    vec3 outCol = vColor * mask * vAlpha * mix(0.85, 1.2, uNight);
    float peak = max(outCol.r, max(outCol.g, outCol.b));
    if (peak > 1.7) outCol *= (1.7 / peak);
    gl_FragColor = vec4(outCol, clamp(mask * vAlpha, 0.0, 1.0));
  }
`;

function paletteForKind(kind: StarPaletteKind) {
  if (kind === "scene7-rose") {
    // Scene7 Warm Rose-Lavender / White-Hot Wish Star
    return {
      core: new THREE.Vector3(2.4, 2.25, 2.55),
      mid: new THREE.Vector3(1.95, 1.05, 2.25),
      tail: new THREE.Vector3(1.15, 0.25, 1.65),
      accent: new THREE.Vector3(1.75, 0.62, 2.35),
      spark: new THREE.Color().setRGB(1.8, 1.35, 2.1),
    };
  }
  if (kind === "scene7-cyan") {
    // Scene7 Starlight Cyan-Lavender Companion
    return {
      core: new THREE.Vector3(2.3, 2.4, 2.65),
      mid: new THREE.Vector3(1.05, 1.35, 2.55),
      tail: new THREE.Vector3(0.42, 0.35, 1.95),
      accent: new THREE.Vector3(0.95, 1.05, 2.55),
      spark: new THREE.Color().setRGB(1.35, 1.7, 2.2),
    };
  }
  // Exact Scene7.tsx signature White-to-Electric-Violet palette!
  return {
    core: new THREE.Vector3(2.45, 2.4, 2.7),
    mid: new THREE.Vector3(1.55, 0.88, 2.6),
    tail: new THREE.Vector3(0.68, 0.16, 1.85),
    accent: new THREE.Vector3(1.25, 0.48, 2.6),
    spark: new THREE.Color().setRGB(1.65, 1.3, 2.35),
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

    const pal = paletteForKind("scene7-violet");
    const ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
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
    headMesh.renderOrder = 3;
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
      widthHead: 0.14,
      widthTail: 1.05,
      flareSize: 6.2,
      wavePhase: 0,
      ribbonGeo,
      ribbonMat,
      ribbonMesh,
      headMat,
      headMesh,
      curPos: new THREE.Vector3(),
      sparkEmitClock: 0,
    });
  }

  // Scattered twinkling Scene7 mini cross-stars trailing gently behind the trio
  const sparks: SparkParticle[] = Array.from({ length: TOTAL_SPARKS }, () => ({
    alive: false,
    born: -99,
    life: 1.1,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    size: 0.35,
    phase: rng() * Math.PI * 2,
    color: new THREE.Color(1.6, 1.35, 2.2),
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

  /** Computes the visible sky frustum in group-local space at a given sky depth plane zPlane. */
  const computeSkyCanvas = (zPlane: number) => {
    const cam = options.camera;
    if (cam) {
      cam.updateMatrixWorld();
      const camPos = cam.position;
      cam.getWorldDirection(tmpFwd);
      const dist = Math.max(14, camPos.z - zPlane);
      const halfFov = THREE.MathUtils.degToRad(cam.fov * 0.5);
      const halfH = dist * Math.tan(halfFov);
      const aspect = Math.max(0.55, Math.min(2.2, cam.aspect || 1.6));
      const halfW = halfH * aspect;
      const slopeY = tmpFwd.y / Math.max(0.25, -tmpFwd.z);
      const centerSkyY = camPos.y + dist * slopeY;
      return { centerSkyY, halfH, halfW, dist };
    }
    const dist = Math.max(22, Math.abs(zPlane) + 7);
    const halfH = dist * Math.tan(THREE.MathUtils.degToRad(14));
    const centerSkyY = (options.skyTopY ?? (options.centerY + 4.2)) - halfH * 0.35;
    return { centerSkyY, halfH, halfW: halfH * 1.6, dist };
  };

  let sweepDir = 1; // Starts sweeping from open upper-right sky -> deep upper-left sky above the treeline!

  /** Spawns the iconic Scene7 3-Beam Triangle Formation soaring in 3D perspective across the starry sky behind Jirachi! */
  const spawnScene7Trio = (now: number) => {
    sweepDir = -sweepDir;
    const dir = sweepDir;
    // Near entry plane (closer -> trails fan out boldly in 3D perspective!) to deep cosmic sky plane behind Jirachi
    const zNear = -17.5;
    const zMid = -26.5;
    const zFar = -36.5;
    const skyNear = computeSkyCanvas(zNear);
    const skyMid = computeSkyCanvas(zMid);
    const skyFar = computeSkyCanvas(zFar);

    const kinds: StarPaletteKind[] = ["scene7-violet", "scene7-rose", "scene7-cyan"];
    const baseDuration = 3.5;

    for (let idx = 0; idx < 3; idx++) {
      const slot = slots[idx];
      const [ox, oy, delay] = TRIANGLE_FORMATION[idx];
      const pal = paletteForKind(kinds[idx]);

      // Dramatic 3D perspective fanning: tight triangle formation at the heads, sweeping widely back across the open sky!
      const formScaleNear = skyNear.halfH * 0.22;
      const formScaleMid = skyMid.halfH * 0.17;
      const formScaleFar = skyFar.halfH * 0.13;

      // Keep the entire 3-beam trajectory cleanly HIGH in the open starry sky above treetops & behind Jirachi!
      const startX = -dir * skyNear.halfW * 1.12 + ox * formScaleNear * 1.1;
      const startY = skyNear.centerSkyY + skyNear.halfH * 0.34 + oy * formScaleNear * 0.72;

      const midX = dir * skyMid.halfW * 0.04 + ox * formScaleMid;
      const midY = skyMid.centerSkyY + skyMid.halfH * 0.56 + oy * formScaleMid * 0.85;

      const endX = dir * skyFar.halfW * 1.08 + ox * formScaleFar;
      const endY = skyFar.centerSkyY + skyFar.halfH * 0.82 + oy * formScaleFar * 0.85;

      slot.p0.set(startX, startY, zNear);
      slot.p1.set(midX, midY, zMid);
      slot.p2.set(endX, endY, zFar);

      slot.active = true;
      slot.hero = idx === 0;
      slot.formationIndex = idx;
      slot.startTime = now + delay;
      slot.duration = baseDuration;
      // Long sweeping dramatic 3D perspective beam trails just like Scene7!
      slot.tailSpan = 0.76;
      const distScale = skyMid.dist / 32;
      // Razor-narrow right at the star head, fanning cleanly wider with taut parallel prism stripes down the tail!
      slot.widthHead = (idx === 0 ? 0.13 : 0.11) * distScale;
      slot.widthTail = (idx === 0 ? 0.68 : 0.56) * distScale;
      // Tall dramatic Scene7 chromatic cross-hair star flare!
      slot.flareSize = (idx === 0 ? 6.2 : 5.0) * distScale;
      slot.wavePhase = idx * 2.1 + rng() * 2.0;
      slot.sparkEmitClock = now + delay;

      slot.ribbonMat.uniforms.uCoreColor.value.copy(pal.core);
      slot.ribbonMat.uniforms.uMidColor.value.copy(pal.mid);
      slot.ribbonMat.uniforms.uTailColor.value.copy(pal.tail);
      slot.headMat.uniforms.uCoreColor.value.copy(pal.core);
      slot.headMat.uniforms.uAccentColor.value.copy(pal.accent);

      slot.ribbonMesh.visible = true;
      slot.headMesh.visible = true;
    }
  };

  /** Spawns a sleek solo distant ambient Scene7 shooting star during the quiet breath between hero trio sweeps. */
  const spawnAmbientStar = (now: number) => {
    const slot = slots.slice(3).find(s => !s.active) ?? slots[3];
    const kind: StarPaletteKind = rng() < 0.5 ? "scene7-cyan" : "scene7-violet";
    const pal = paletteForKind(kind);
    const zPlane = -(31 + rng() * 7);
    const sky = computeSkyCanvas(zPlane);
    const dir = rng() > 0.5 ? 1 : -1;

    const startX = -dir * sky.halfW * (0.85 + rng() * 0.25);
    const endX = dir * sky.halfW * (0.7 + rng() * 0.35);
    const startY = sky.centerSkyY + sky.halfH * (0.62 + rng() * 0.30);
    const endY = sky.centerSkyY + sky.halfH * (0.24 + rng() * 0.28);

    slot.p0.set(startX, startY, zPlane + 2.5);
    slot.p1.set((startX + endX) * 0.5, (startY + endY) * 0.5 + sky.halfH * 0.14, zPlane);
    slot.p2.set(endX, endY, zPlane - 3.0);

    slot.active = true;
    slot.hero = false;
    slot.formationIndex = -1;
    slot.startTime = now;
    slot.duration = 1.9 + rng() * 0.6;
    slot.tailSpan = 0.56;
    const distScale = sky.dist / 34;
    slot.widthHead = 0.09 * distScale;
    slot.widthTail = 0.44 * distScale;
    slot.flareSize = 3.2 * distScale;
    slot.wavePhase = rng() * 6.28;
    slot.sparkEmitClock = now;

    slot.ribbonMat.uniforms.uCoreColor.value.copy(pal.core);
    slot.ribbonMat.uniforms.uMidColor.value.copy(pal.mid);
    slot.ribbonMat.uniforms.uTailColor.value.copy(pal.tail);
    slot.headMat.uniforms.uCoreColor.value.copy(pal.core);
    slot.headMat.uniforms.uAccentColor.value.copy(pal.accent);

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
      nextHeroAt = t + (options.jirachiMode ? 0.55 : 0.40);
      nextAmbientAt = t + (options.jirachiMode ? 5.2 : 4.2);
    }
    const safeDt = Math.min(0.08, Math.max(0, dt));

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

    // Live camera position & quaternion in group-local space (tracks orbit & tilt seamlessly!)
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
      if (u >= 1 + s.tailSpan * 0.55) {
        s.active = false;
        s.ribbonMesh.visible = false;
        s.headMesh.visible = false;
        continue;
      }
      s.ribbonMesh.visible = true;
      s.headMesh.visible = u <= 1.02;

      // Smooth cinematic Scene7 cruise easing across the starry sky
      const easeU = (raw: number) => {
        const c = THREE.MathUtils.clamp(raw, 0, 1);
        return c * (0.72 + 0.28 * c);
      };
      const headU = easeU(Math.min(1, u));
      const tailU = easeU(Math.max(0, u - s.tailSpan));

      const env =
        THREE.MathUtils.smoothstep(u, 0.0, 0.09) *
        (1 - THREE.MathUtils.smoothstep(u, 0.85, 1.0 + s.tailSpan * 0.5));

      evalQuadBezier(s.p0, s.p1, s.p2, headU, s.curPos);

      // Build camera-billboarded 3D ribbon widening smoothly from razor-tight head to dramatic fanned striated tail!
      const posAttr = s.ribbonGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
        const frac = i / TRAIL_SEGMENTS; // 0 = far tail -> 1 = star head
        const sampleU = THREE.MathUtils.lerp(tailU, headU, frac);
        evalQuadBezier(s.p0, s.p1, s.p2, sampleU, tmpPos);
        evalQuadBezier(s.p0, s.p1, s.p2, Math.min(1, sampleU + 0.01), tmpNext);

        // Subtle taut Scene7 laser wave shimmer along the beam (keeps the perspective beam straight & dramatic!)
        const waveEnv = frac * (1 - frac) * 4.0;
        const wave = Math.sin(frac * 7.5 - t * 4.5 + s.wavePhase) * 0.055 * waveEnv;

        tmpTan.subVectors(tmpNext, tmpPos);
        if (tmpTan.lengthSq() < 1e-8) tmpTan.set(-1, 0.25, -0.5);
        else tmpTan.normalize();

        tmpView.subVectors(tmpLocalCam, tmpPos).normalize();
        tmpSide.crossVectors(tmpTan, tmpView);
        if (tmpSide.lengthSq() < 1e-6) tmpSide.set(0, 1, 0);
        else tmpSide.normalize();

        tmpPos.addScaledVector(tmpSide, wave);

        // Exact Scene7 perspective fan: narrow razor laser at the head, fanning wider & striated back down the wake!
        const halfW = THREE.MathUtils.lerp(s.widthTail, s.widthHead, Math.pow(frac, 0.78));
        posAttr.setXYZ(i * 2, tmpPos.x - tmpSide.x * halfW, tmpPos.y - tmpSide.y * halfW, tmpPos.z - tmpSide.z * halfW);
        posAttr.setXYZ(i * 2 + 1, tmpPos.x + tmpSide.x * halfW, tmpPos.y + tmpSide.y * halfW, tmpPos.z + tmpSide.z * halfW);
      }
      posAttr.needsUpdate = true;

      s.ribbonMat.uniforms.uTime.value = t;
      s.ribbonMat.uniforms.uAlpha.value = env;

      const headAlpha = u <= 1.0
        ? THREE.MathUtils.smoothstep(u, 0.0, 0.08) * (1 - THREE.MathUtils.smoothstep(u, 0.86, 1.0))
        : 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + s.wavePhase);

      // Update towering Scene7 cross-hair star flare billboarded strictly to the camera!
      s.headMesh.position.copy(s.curPos);
      s.headMesh.quaternion.copy(tmpWorldQuat);
      // Tall 1.15 : 1.0 cross-hair silhouette so BOTH the towering vertical spire and wide horizontal streak shine!
      s.headMesh.scale.set(s.flareSize * 1.15, s.flareSize, 1);
      s.headMat.uniforms.uTime.value = t;
      s.headMat.uniforms.uAlpha.value = headAlpha;
      s.headMat.uniforms.uPulse.value = pulse;

      // Shed delicate twinkling Scene7 mini cross-stars around the wake
      if (u > 0.06 && u < 0.92 && t - s.sparkEmitClock >= (s.formationIndex >= 0 ? 0.095 : 0.14)) {
        s.sparkEmitClock = t + rng() * 0.05;
        const p = sparks[nextSparkIdx];
        nextSparkIdx = (nextSparkIdx + 1) % TOTAL_SPARKS;
        const pal = paletteForKind(s.formationIndex === 1 ? "scene7-rose" : s.formationIndex === 2 ? "scene7-cyan" : "scene7-violet");
        p.alive = true;
        p.born = t;
        p.life = 0.85 + rng() * 0.85;
        p.pos.copy(s.curPos).add(new THREE.Vector3((rng() - 0.5) * 2.2, (rng() - 0.5) * 1.8, (rng() - 0.5) * 1.2));
        p.vel.set((rng() - 0.5) * 0.55, -0.35 - rng() * 0.5, (rng() - 0.5) * 0.25);
        p.size = (s.formationIndex >= 0 ? 0.42 : 0.28) * (0.6 + rng() * 0.7);
        p.color.copy(pal.spark);
      }
    }

    // Update detached twinkling mini cross-stars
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
      const twinkle = 0.48 + 0.52 * Math.sin(t * 16.0 + p.phase);
      const fade = THREE.MathUtils.smoothstep(age, 0, 0.14) * (1 - THREE.MathUtils.smoothstep(age, 0.42, 1.0));
      spAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
      saAttr.setX(i, fade * twinkle);
      ssAttr.setX(i, p.size * (1 - age * 0.3));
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
      spawnScene7Trio(now);
      lastWishTrigger = now;
      nextHeroAt = Math.max(nextHeroAt, now + 7.2);
      nextAmbientAt = Math.max(nextAmbientAt, now + 4.2);
    },
    wishPulse(time: number) {
      const elapsed = time - lastWishTrigger;
      // 4.1-second synchronized anime wish glow matching the grand 3.6s Scene7 trio sweep!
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
