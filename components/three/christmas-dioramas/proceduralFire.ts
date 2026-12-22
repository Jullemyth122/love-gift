// Real-time GPU Procedural Volumetric Fire for Aphrodite's Christmas Dioramas.
// Replaces static low-poly flame cones with 3D Simplex-FBM fluid flame tongues,
// grazing-angle-faded radial flame curtains (seamless 360° volume with zero card edges),
// a pulsing cracked charcoal ember bed, convective rising sparks, and wispy wood smoke.
// Fully exempt from GTAO and Mesh Toon ink outlines so fire looks organic in every style.
import * as THREE from "three";

export interface ProceduralFireOptions {
  /** Overall scale multiplier (1.0 ≈ 0.85 diorama units tall). */
  scale?: number;
  /** Number of convective rising ember sparks (default 34). */
  sparks?: number;
  /** Include subtle rising heat-smoke wisps above the flame tips (default true). */
  smoke?: boolean;
  /** Include pulsing glowing coal ember bed nestled beneath the logs (default true). */
  emberBed?: boolean;
  /** Slight horizontal wind lean [x, z] in local diorama coordinates. */
  wind?: [number, number];
  /** Deterministic seed offset so multiple fires never animate identically. */
  seed?: number;
}

export interface ProceduralFireHandle {
  group: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Shared GLSL 3D Ashima Simplex Noise + 3-Octave FBM
// ---------------------------------------------------------------------------
const GLSL_NOISE_3D = /* glsl */ `
vec3 _mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 _mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 _permute(vec4 x) { return _mod289(((x * 34.0) + 1.0) * x); }
vec4 _taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = _mod289(i);
  vec4 p = _permute(_permute(_permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = _taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm3(vec3 p) {
  float f = 0.0;
  f += 0.54 * snoise(p);
  p = p * 2.06 + vec3(13.1, -7.4, 5.2);
  f += 0.29 * snoise(p);
  p = p * 2.03 + vec3(-9.7, 11.3, -4.8);
  f += 0.17 * snoise(p);
  return f;
}
`;

// ---------------------------------------------------------------------------
// 1. Multi-Fin Radial Volumetric Flame Geometry (cached once, 1 draw call!)
// ---------------------------------------------------------------------------
let cachedFlameGeo: THREE.BufferGeometry | null = null;
let cachedCoreGeo: THREE.BufferGeometry | null = null;
let cachedEmberGeo: THREE.BufferGeometry | null = null;

function getFlameVolumeGeometry(): THREE.BufferGeometry {
  if (cachedFlameGeo) return cachedFlameGeo;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const phases: number[] = [];
  const indices: number[] = [];

  const finCount = 7;
  const cols = 6;
  const rows = 14;
  let vBase = 0;

  for (let f = 0; f < finCount; f++) {
    const angle = (f / finCount) * Math.PI;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    // Slight deterministic offset & height variation so the campfire has organic multi-tongue volume
    const offR = (f % 3 === 0 ? 0.0 : (f % 2 === 0 ? 0.055 : -0.055));
    const ox = -sinA * offR;
    const oz = cosA * offR;
    const halfW = 0.34 + (f % 3 === 0 ? 0.05 : -0.02);
    const height = 0.88 + (f % 3 === 0 ? 0.12 : (f % 2 === 0 ? 0.02 : -0.08));
    const phase = f * 1.73 + 0.31;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 (base) -> 1 (tip)
      // Gentle teardrop waist widening near base and tapering gracefully upward
      const widthEnv = (0.72 + 0.38 * Math.sin(Math.min(1, v * 1.15) * Math.PI)) * (1.0 - 0.52 * Math.pow(v, 1.55));
      // Subtle S-curve cup along depth so fins aren't dead-flat planes
      const cup = Math.sin(v * Math.PI) * 0.045 * (f % 2 === 0 ? 1 : -1);

      for (let c = 0; c <= cols; c++) {
        const u = c / cols; // 0..1
        const s = (u - 0.5) * 2.0; // -1..1
        const across = s * halfW * widthEnv;
        const bow = (1.0 - s * s) * cup;

        const px = ox + cosA * across - sinA * bow;
        const py = v * height;
        const pz = oz + sinA * across + cosA * bow;

        positions.push(px, py, pz);
        normals.push(-sinA, 0.08, cosA);
        uvs.push(u, v);
        phases.push(phase);
      }
    }

    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = vBase + r * stride + c;
        const b = a + 1;
        const d = a + stride;
        const e = d + 1;
        indices.push(a, b, e, a, e, d);
      }
    }
    vBase += (rows + 1) * stride;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
  geo.setIndex(indices);
  geo.userData.cached = true;
  cachedFlameGeo = geo;
  return geo;
}

function getInnerCoreGeometry(): THREE.BufferGeometry {
  if (cachedCoreGeo) return cachedCoreGeo;
  // Sculpted plump glowing teardrop heart sitting right at the log combustion zone
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const rad = Math.sin(t * Math.PI) ** 0.78 * (1.0 - 0.32 * t) * 0.21;
    pts.push(new THREE.Vector2(Math.max(0.002, rad), t * 0.48));
  }
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.userData.cached = true;
  cachedCoreGeo = geo;
  return geo;
}

function getEmberBedGeometry(): THREE.BufferGeometry {
  if (cachedEmberGeo) return cachedEmberGeo;
  // Low irregular mound of hot coals tucked cleanly under the crossed logs
  const geo = new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  geo.scale(1.0, 0.28, 1.0);
  geo.userData.cached = true;
  cachedEmberGeo = geo;
  return geo;
}

// ---------------------------------------------------------------------------
// 2. Custom GLSL Shaders (Outer Volumetric Flame, Inner Core, Embers, Sparks, Smoke)
// ---------------------------------------------------------------------------
const FLAME_VERT = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uSeed;
uniform vec2 uWind;

varying vec2 vUv;
varying float vPhase;
varying vec3 vLocalPos;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vPhase = aPhase + uSeed;

  vec3 pos = position;
  float h = clamp(uv.y, 0.0, 1.0);
  float t = uTime * 3.1 + vPhase * 1.9;

  // Convective organic sway + subtle upward licking flicker that grows from root to tip
  float bend = pow(h, 1.55);
  float flutterX = sin(t * 1.45 - h * 5.2) * 0.055 + sin(t * 2.9 - h * 9.0 + vPhase) * 0.022;
  float flutterZ = cos(t * 1.25 - h * 4.7 + vPhase * 0.7) * 0.055 + cos(t * 2.5 - h * 8.1) * 0.022;
  pos.x += (flutterX + uWind.x * 0.14) * bend;
  pos.z += (flutterZ + uWind.y * 0.14) * bend;
  // Gentle breathing pulse in height
  pos.y *= 0.94 + 0.09 * sin(t * 1.9 + vPhase) + 0.04 * sin(t * 3.7);

  vLocalPos = pos;
  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const FLAME_FRAG = /* glsl */ `
${GLSL_NOISE_3D}

uniform float uTime;
uniform float uSeed;

varying vec2 vUv;
varying float vPhase;
varying vec3 vLocalPos;
varying vec3 vViewNormal;
varying vec3 vViewDir;

// Realistic blackbody combustion palette (deep crimson -> vivid orange -> warm gold -> white-hot heart)
vec3 blackbodyFire(float temp) {
  vec3 cSmoke  = vec3(0.28, 0.02, 0.004);
  vec3 cRed    = vec3(0.88, 0.14, 0.012);
  vec3 cOrange = vec3(1.00, 0.44, 0.035);
  vec3 cGold   = vec3(1.00, 0.80, 0.24);
  vec3 cWhite  = vec3(1.18, 1.08, 0.86);

  vec3 col = mix(cSmoke, cRed, smoothstep(0.04, 0.24, temp));
  col = mix(col, cOrange, smoothstep(0.22, 0.50, temp));
  col = mix(col, cGold,   smoothstep(0.48, 0.76, temp));
  col = mix(col, cWhite,  smoothstep(0.76, 0.98, temp));
  return col;
}

void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  float r = abs(vUv.x - 0.5) * 2.0; // 0 at center, 1 at fin edge

  // Grazing-angle dissolve eliminates hard edge-on card seams from every 360° camera angle!
  float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
  float viewFade = smoothstep(0.10, 0.56, ndv);

  // Domain-warped 3D turbulent upward advection
  float t = uTime;
  vec3 sampleP = vec3(vLocalPos.x * 3.1, vLocalPos.y * 2.2 - t * 3.55, vLocalPos.z * 3.1) + vec3(vPhase * 2.3, uSeed * 4.1, vPhase * 1.4);
  vec3 warp = vec3(
    snoise(sampleP * 0.75 + vec3(0.0, -t * 1.4, 3.7)),
    snoise(sampleP * 0.75 + vec3(5.2, -t * 1.8, 1.1)),
    snoise(sampleP * 0.75 + vec3(2.9, -t * 1.2, 8.4))
  );
  float n = fbm3(sampleP + warp * (0.28 + 0.42 * h));
  float detail = snoise(sampleP * 2.15 - vec3(0.0, t * 2.4, 0.0));

  // Tapered teardrop combustion profile with horizontal licking distortion
  float horizWarp = n * (0.16 + 0.44 * pow(h, 1.1));
  float radial = abs((vUv.x - 0.5) * 2.0 + horizWarp);
  float widthProfile = mix(0.92, 0.08, pow(h, 1.22));
  float baseShape = 1.0 - smoothstep(0.0, max(0.08, widthProfile), radial);

  // Carve organic forked flame tongues & licking tips as height rises
  float erode = (0.5 - n * 0.5) * (0.22 + 0.96 * pow(h, 0.82)) + (0.5 - detail * 0.5) * 0.24 * h;
  float density = baseShape * (1.0 - smoothstep(0.76, 1.0, h)) * smoothstep(0.0, 0.08, h) - erode * 0.72;

  // Softly vanish near the outer fin border so no rectangle boundary can ever show
  density *= (1.0 - smoothstep(0.78, 1.0, r));

  float alpha = smoothstep(0.02, 0.34, density) * viewFade;
  if (alpha < 0.01) discard;

  // Temperature peaks near the lower center heart and cools toward licking red-orange tips
  float coreBoost = (1.0 - h * 0.78) * (1.0 - smoothstep(0.0, 0.62, radial));
  float temp = clamp(density * 1.45 + coreBoost * 0.42 + detail * 0.08, 0.0, 1.0);
  vec3 color = blackbodyFire(temp);

  // Boost luminous heart gently so warm campfire glow reads vividly both day and night
  float glowBoost = 1.0 + smoothstep(0.55, 1.0, temp) * 0.45;
  gl_FragColor = vec4(color * glowBoost, alpha * 0.92);
}
`;

const CORE_VERT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec3 vPos;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  vec3 pos = position;
  float h = clamp(pos.y / 0.48, 0.0, 1.0);
  float t = uTime * 5.2 + uSeed * 3.1;
  pos.x += sin(t * 1.3 - h * 4.0) * 0.022 * h;
  pos.z += cos(t * 1.1 - h * 3.5) * 0.022 * h;
  pos.y *= 0.92 + 0.12 * sin(t * 1.7);
  vPos = pos;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vViewNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const CORE_FRAG = /* glsl */ `
${GLSL_NOISE_3D}
uniform float uTime;
uniform float uSeed;
varying vec3 vPos;
varying vec3 vViewNormal;
varying vec3 vViewDir;

void main() {
  float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
  float softEdge = pow(ndv, 1.55);
  float h = clamp(vPos.y / 0.48, 0.0, 1.0);
  float n = snoise(vec3(vPos.x * 5.5, vPos.y * 4.5 - uTime * 5.2, vPos.z * 5.5 + uSeed));
  float intensity = softEdge * (1.0 - smoothstep(0.55, 1.0, h)) * (0.72 + 0.28 * n);
  vec3 col = mix(vec3(1.0, 0.48, 0.08), vec3(1.18, 0.96, 0.62), smoothstep(0.15, 0.85, intensity));
  gl_FragColor = vec4(col * intensity * 0.72, intensity * 0.72);
}
`;

const EMBER_VERT = /* glsl */ `
varying vec3 vPos;
varying vec2 vUv;
void main() {
  vPos = position;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const EMBER_FRAG = /* glsl */ `
${GLSL_NOISE_3D}
uniform float uTime;
uniform float uSeed;
varying vec3 vPos;
varying vec2 vUv;

void main() {
  float dist = length(vPos.xz) / 0.36;
  float edge = 1.0 - smoothstep(0.65, 1.0, dist);
  float crust = fbm3(vPos * 9.5 + vec3(uSeed * 3.0, 0.0, uSeed * 1.7));
  float breath = 0.76 + 0.24 * sin(uTime * 2.4 + crust * 4.0 + uSeed);
  // Dark charred wood with glowing orange-red incandescent veins between coals
  float glow = smoothstep(-0.18, 0.48, crust) * (1.0 - dist * 0.55) * breath;
  vec3 charCol = vec3(0.06, 0.035, 0.025);
  vec3 coalRed = vec3(0.95, 0.16, 0.015);
  vec3 coalHot = vec3(1.15, 0.68, 0.12);
  vec3 col = mix(charCol, coalRed, smoothstep(0.05, 0.48, glow));
  col = mix(col, coalHot, smoothstep(0.50, 0.92, glow));
  gl_FragColor = vec4(col, edge);
}
`;

const SPARK_VERT = /* glsl */ `
attribute vec4 aSpark; // x: angle, y: radius, z: phase, w: speed
uniform float uTime;
uniform float uSeed;
uniform float uPointScale;
uniform vec2 uWind;

varying float vLife;
varying float vTwinkle;

void main() {
  float life = fract(uTime * aSpark.w + aSpark.z);
  vLife = life;

  float swirl = aSpark.x + life * 4.4 + sin(uTime * 2.6 + aSpark.z * 19.0) * 0.55;
  float rad = aSpark.y * (0.45 + life * 1.35);
  vec3 pos = vec3(
    cos(swirl) * rad + uWind.x * life * 0.48,
    0.08 + life * 1.82 + sin(life * 6.2831 + aSpark.z * 11.0) * 0.04,
    sin(swirl) * rad + uWind.y * life * 0.48
  );

  vTwinkle = 0.55 + 0.45 * sin(uTime * 19.0 + aSpark.z * 61.0 + uSeed);
  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  float sizeEnv = smoothstep(0.0, 0.10, life) * (1.0 - smoothstep(0.58, 1.0, life));
  gl_PointSize = clamp((uPointScale * (0.65 + 0.65 * fract(aSpark.z * 7.3)) * sizeEnv) / max(0.35, -mvPos.z), 2.0, 13.0);
}
`;

const SPARK_FRAG = /* glsl */ `
varying float vLife;
varying float vTwinkle;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  float glow = pow(1.0 - d, 2.2);
  // Sparks start incandescent gold-white and cool into glowing red-orange embers as they rise
  vec3 hotCol = vec3(1.25, 0.92, 0.45);
  vec3 coolCol = vec3(0.95, 0.22, 0.03);
  vec3 col = mix(hotCol, coolCol, smoothstep(0.12, 0.85, vLife));
  float alpha = glow * vTwinkle * (1.0 - smoothstep(0.65, 1.0, vLife));
  gl_FragColor = vec4(col * alpha * 1.35, alpha);
}
`;

const SMOKE_VERT = /* glsl */ `
attribute vec4 aWisp; // x: angle, y: radius, z: phase, w: speed
uniform float uTime;
uniform float uPointScale;
uniform vec2 uWind;

varying float vLife;
varying float vPhase;

void main() {
  float life = fract(uTime * aWisp.w + aWisp.z);
  vLife = life;
  vPhase = aWisp.z;

  float driftA = aWisp.x + life * 1.9;
  float rad = aWisp.y * (0.35 + life * 1.6);
  vec3 pos = vec3(
    cos(driftA) * rad + uWind.x * life * 0.72,
    0.58 + life * 1.65,
    sin(driftA) * rad + uWind.y * life * 0.72
  );

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  float expand = 0.65 + life * 1.55;
  gl_PointSize = clamp((uPointScale * expand) / max(0.5, -mvPos.z), 6.0, 48.0);
}
`;

const SMOKE_FRAG = /* glsl */ `
varying float vLife;
varying float vPhase;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  if (r > 1.0) discard;
  float soft = pow(1.0 - r, 2.1);
  float env = smoothstep(0.0, 0.22, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
  // Warm fire-lit grey-amber near the bottom fading to cool translucent winter smoke aloft
  vec3 col = mix(vec3(0.55, 0.42, 0.34), vec3(0.72, 0.76, 0.84), smoothstep(0.0, 0.65, vLife));
  float alpha = soft * env * 0.17;
  gl_FragColor = vec4(col, alpha);
}
`;

function markFireObject(obj: THREE.Object3D) {
  obj.castShadow = false;
  obj.receiveShadow = false;
  obj.frustumCulled = false;
  obj.userData.noAO = true;
  obj.userData.noInk = true;
  obj.userData.quietInk = true;
}

/**
 * Creates a complete, self-contained 3D procedural fire assembly (volumetric 3D FBM flame body,
 * incandescent heart core, glowing cracked charcoal ember bed, convective rising sparks, and
 * subtle wood-smoke wisps) calibrated for Aphrodite's Christmas dioramas.
 */
export function createProceduralFire(options: ProceduralFireOptions = {}): ProceduralFireHandle {
  const {
    scale = 1.0,
    sparks = 34,
    smoke = true,
    emberBed = true,
    wind = [0.22, -0.14],
    seed = 1.37,
  } = options;

  const group = new THREE.Group();
  group.name = "proceduralFire";
  group.scale.setScalar(scale);

  const timeUniform = { value: 0 };
  const windVec = new THREE.Vector2(wind[0], wind[1]);
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  // 1. Glowing charred charcoal ember bed right beneath the logs
  if (emberBed) {
    const emberMat = new THREE.ShaderMaterial({
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      uniforms: {
        uTime: timeUniform,
        uSeed: { value: seed },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    ownedMaterials.push(emberMat);
    const emberMesh = new THREE.Mesh(getEmberBedGeometry(), emberMat);
    emberMesh.position.y = -0.02;
    emberMesh.renderOrder = 1;
    markFireObject(emberMesh);
    group.add(emberMesh);
  }

  // 2. Main 3D volumetric radial-curtain flame body (NormalBlending for rich orange-crimson contrast day & night!)
  const flameMat = new THREE.ShaderMaterial({
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    uniforms: {
      uTime: timeUniform,
      uSeed: { value: seed },
      uWind: { value: windVec },
    },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  ownedMaterials.push(flameMat);
  const flameMesh = new THREE.Mesh(getFlameVolumeGeometry(), flameMat);
  flameMesh.renderOrder = 2;
  markFireObject(flameMesh);
  group.add(flameMesh);

  // 3. Soft additive incandescent inner heart right over the burning logs
  const coreMat = new THREE.ShaderMaterial({
    vertexShader: CORE_VERT,
    fragmentShader: CORE_FRAG,
    uniforms: {
      uTime: timeUniform,
      uSeed: { value: seed },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  ownedMaterials.push(coreMat);
  const coreMesh = new THREE.Mesh(getInnerCoreGeometry(), coreMat);
  coreMesh.position.y = 0.03;
  coreMesh.renderOrder = 3;
  markFireObject(coreMesh);
  group.add(coreMesh);

  // Deterministic pseudo-random helper
  let s = Math.floor((seed * 9301 + 49297) % 233280);
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const dpr = typeof window !== "undefined" ? Math.min(2.5, Math.max(1, window.devicePixelRatio || 1)) : 1.5;

  // 4. Convective rising ember sparks
  if (sparks > 0) {
    const sparkGeo = new THREE.BufferGeometry();
    const posArr = new Float32Array(sparks * 3);
    const attrArr = new Float32Array(sparks * 4);
    for (let i = 0; i < sparks; i++) {
      attrArr[i * 4 + 0] = rnd() * Math.PI * 2;
      attrArr[i * 4 + 1] = 0.06 + rnd() * 0.24;
      attrArr[i * 4 + 2] = rnd();
      attrArr[i * 4 + 3] = 0.34 + rnd() * 0.36;
    }
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    sparkGeo.setAttribute("aSpark", new THREE.BufferAttribute(attrArr, 4));
    ownedGeometries.push(sparkGeo);

    const sparkMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      uniforms: {
        uTime: timeUniform,
        uSeed: { value: seed },
        uPointScale: { value: 30.0 * dpr * Math.max(0.65, scale) },
        uWind: { value: windVec },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    ownedMaterials.push(sparkMat);
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.renderOrder = 4;
    markFireObject(sparkPoints);
    group.add(sparkPoints);
  }

  // 5. Delicate rising heat-smoke wisps above the flame tips
  if (smoke) {
    const wispCount = 12;
    const smokeGeo = new THREE.BufferGeometry();
    const posArr = new Float32Array(wispCount * 3);
    const attrArr = new Float32Array(wispCount * 4);
    for (let i = 0; i < wispCount; i++) {
      attrArr[i * 4 + 0] = rnd() * Math.PI * 2;
      attrArr[i * 4 + 1] = 0.04 + rnd() * 0.16;
      attrArr[i * 4 + 2] = i / wispCount + rnd() * 0.08;
      attrArr[i * 4 + 3] = 0.18 + rnd() * 0.10;
    }
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    smokeGeo.setAttribute("aWisp", new THREE.BufferAttribute(attrArr, 4));
    ownedGeometries.push(smokeGeo);

    const smokeMat = new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      uniforms: {
        uTime: timeUniform,
        uPointScale: { value: 115.0 * dpr * Math.max(0.6, scale) },
        uWind: { value: windVec },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    ownedMaterials.push(smokeMat);
    const smokePoints = new THREE.Points(smokeGeo, smokeMat);
    smokePoints.renderOrder = 1;
    markFireObject(smokePoints);
    group.add(smokePoints);
  }

  return {
    group,
    update(t: number) {
      timeUniform.value = t;
    },
    dispose() {
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
