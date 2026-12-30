// Post-Processing Volumetric 3D Cloud & Smoke Fog Pass (WebGL2 GLSL3 port of Three.js `webgpu_postprocessing_fog.html`).
// Uses:
//  · Precomputed seamless 3D Fractal Tri-Noise `Data3DTexture` (64^3 hardware-accelerated trilinear `sampler3D`)
//  · Full-resolution hardware depth reconstruction -> world-space Ray-Slab intersection `[groundY, groundY + fogHeight]`
//  · Interleaved Gradient Noise (IGN) ray jitter + dual-octave counter-drifting turbulent 3D cloud/smoke raymarching
//  · Beer-Lambert transmittance + directional volumetric self-lighting & Henyey-Greenstein forward scattering
//  · Half-resolution RTT raymarch + full-resolution 5x5 Joint Bilateral Upsampling (JBU, Kopf et al. 2007)
//    so every flower petal, stem, vase rim, and character silhouette stays razor-sharp at 60fps.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { buildNoise3DTextureWebGPU } from "./volumetric-fog-webgpu";

export type VolumetricFogKind = "mist" | "fog" | "smoke" | "dryice";

export type VolumetricFogOptions = {
  kind: VolumetricFogKind;
  time: number;
  camera: THREE.PerspectiveCamera;
  groundY: number;
  /** World-space center of the fog bank (x, groundY, z) — anchored in the scene, never attached to the camera. */
  fogCenter: THREE.Vector3;
  /** Scene Y-orbit angle (`sky.mesh.rotation.y`) so the 3D volumetric cloud field rotates WITH the world, never glued to the camera! */
  worldTurn: number;
  /** World-space vertical thickness (meters above groundY) tailored to the active scene's physical scale. */
  fogHeight: number;
  /** World-space horizontal radius (meters from fogCenter.xz) tailored to the active scene's footprint. */
  fogRadius: number;
  /** Spatial frequency of 3D fractal cloud/smoke noise scaled to the scene's physical dimensions. */
  cloudScale: number;
  /** World-space focal point of the hero flowers/companion for a pure world-space sightline breathing pocket. */
  subjectPos: THREE.Vector3;
  clearRadius: number;
  sunDirWorld: THREE.Vector3;
  fogColor: THREE.Color;
  shadowColor: THREE.Color;
  night: boolean;
};

type PresetParams = {
  fogDensity: number;
  heightFalloff: number;
  cloudThreshold: number;
  speed: number;
  maxOpacity: number;
  centerKeep: number;
};

const PRESETS: Record<VolumetricFogKind, PresetParams> = {
  mist: {
    fogDensity: 0.72,
    heightFalloff: 1.55,
    cloudThreshold: 0.62,
    speed: 0.032,
    maxOpacity: 0.62,
    centerKeep: 0.14,
  },
  fog: {
    fogDensity: 1.15,
    heightFalloff: 1.25,
    cloudThreshold: 0.58,
    speed: 0.038,
    maxOpacity: 0.80,
    centerKeep: 0.22,
  },
  smoke: {
    fogDensity: 1.38,
    heightFalloff: 1.05,
    cloudThreshold: 0.60,
    speed: 0.062,
    maxOpacity: 0.82,
    centerKeep: 0.24,
  },
  dryice: {
    fogDensity: 2.25,
    heightFalloff: 1.85,
    cloudThreshold: 0.55,
    speed: 0.044,
    maxOpacity: 0.86,
    centerKeep: 0.40,
  },
};

let sharedNoise3D: THREE.Data3DTexture | null = null;

/**
 * Precomputed seamless 3D Fractal Tri-Noise texture (exact algorithm from Three.js `webgpu_postprocessing_fog.html`),
 * cached across scene switches so it is generated only once per session.
 */
function getNoise3DTexture(size = 64): THREE.Data3DTexture {
  if (sharedNoise3D) return sharedNoise3D;
  const data = new Uint8Array(size * size * size);
  let idx = 0;

  const tri = (x: number) => Math.abs((((x % 1.0) + 1.0) % 1.0) - 0.5);
  const tri3 = (x: number, y: number, z: number): [number, number, number] => [
    tri(z + tri(y)),
    tri(z + tri(x)),
    tri(y + tri(x)),
  ];

  const triNoise = (x: number, y: number, z: number) => {
    let px = x, py = y, pz = z;
    let bpx = x, bpy = y, bpz = z;
    let zFactor = 1.4;
    let rz = 0.0;
    for (let i = 0; i < 4; i++) {
      const [dgx, dgy, dgz] = tri3(bpx * 2.0, bpy * 2.0, bpz * 2.0);
      px += dgx;
      py += dgy;
      pz += dgz;

      bpx = bpx * 1.8 + 0.14;
      bpy = bpy * 1.8 + 0.14;
      bpz = bpz * 1.8 + 0.14;

      zFactor *= 1.5;
      px *= 1.2;
      py *= 1.2;
      pz *= 1.2;

      const t = tri(pz + tri(px + tri(py)));
      rz += t / zFactor;
    }
    return rz;
  };

  const inv = 1 / size;
  for (let z = 0; z < size; z++) {
    const w = z * inv;
    for (let y = 0; y < size; y++) {
      const v = y * inv;
      for (let x = 0; x < size; x++) {
        const u = x * inv;
        const n1 = triNoise(u * 4.0, v * 4.0, w * 4.0);
        const n2 = triNoise(u * 8.0 + 1.7, v * 8.0 + 0.9, w * 8.0 + 2.5) * 0.45;
        const val = Math.min(Math.max((n1 + n2) * 1.15 * 255, 0), 255);
        data[idx++] = Math.floor(val);
      }
    }
  }

  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  sharedNoise3D = texture;
  return texture;
}

const FULLSCREEN_VERT_GLSL3 = /* glsl */`
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RAYMARCH_FRAG_GLSL3 = /* glsl */`
precision highp float;
precision highp sampler3D;

uniform sampler2D tDepth;
uniform sampler3D tNoise3D;
uniform mat4 uCamWorld;
uniform mat4 uInvProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogCenter;
uniform vec3 uSubjectPos;
uniform float uWorldTurn;
uniform float uClearRadius;
uniform float uCenterKeep;
uniform float uGroundY;
uniform float uFogHeight;
uniform float uFogRadius;
uniform float uFogDensity;
uniform float uHeightFalloff;
uniform float uCloudScale;
uniform float uCloudThreshold;
uniform float uCloudTime;
uniform float uMaxOpacity;
uniform float uSteps;

in vec2 vUv;
out vec4 fragColor;

// Interleaved Gradient Noise (Jimenez 2014) for band-free low-step volumetric raymarching
float interleavedGradientNoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 viewPosFromDepth(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 view = uInvProj * ndc;
  return view.xyz / max(abs(view.w), 1e-5) * sign(view.w);
}

// Pure world-space 3D cloud/smoke density — 100% anchored to the scene's own turning frame, ZERO camera-following.
float sampleCloudDensity(vec3 pos, out float relHeightOut) {
  float t = uCloudTime;
  vec3 rel = pos - vec3(uFogCenter.x, uGroundY, uFogCenter.z);
  // Inverse Y-rotation by -uWorldTurn maps world coords into the scene's own fixed 3D frame (matching floorGroup/pivot/sky)
  float ct = cos(uWorldTurn);
  float st = sin(uWorldTurn);
  vec3 scenePos = vec3(rel.x * ct - rel.z * st, rel.y, rel.x * st + rel.z * ct);
  vec3 p = scenePos * uCloudScale;

  // Primary sculptural cloud/smoke octave with slow atmospheric wind drift
  vec3 wind1 = vec3(t * 0.28, t * 0.04, t * 0.18);
  float n1 = texture(tNoise3D, p + wind1).r;

  // Secondary turbulent curl octave warped by n1 with opposing counter-current drift
  vec3 wind2 = vec3(-t * 0.14, t * 0.09, t * 0.07);
  vec3 p2 = p * 2.15 + vec3(1.7, 0.9, 2.5) + wind2 + vec3(n1 * 0.50);
  float n2 = texture(tNoise3D, p2).r * 0.5;

  float noise3D = n1 + n2;

  // Organic height profile relative to scene groundY with noise-sculpted billowing ceiling (never a flat shelf line)
  float relHeight = (pos.y - uGroundY) / max(uFogHeight, 0.05);
  relHeightOut = clamp(relHeight, 0.0, 1.0);
  float topEdge = clamp(0.76 + (n1 - 0.5) * 0.36, 0.52, 0.98);
  float heightFactor = pow(clamp(1.0 - relHeight, 0.0, 1.0), uHeightFalloff) * smoothstep(1.0, topEdge * 0.72, relHeight);
  float floorEase = smoothstep(-0.04, 0.06, relHeight);

  // Sculptural cloud/smoke thresholding so distinct billowing wisps & clear valleys form in world space
  float rawCloud = max(noise3D - uCloudThreshold, 0.0) / max(1.0 - uCloudThreshold, 0.15);
  float cloud = pow(rawCloud, 1.32) * heightFactor * floorEase;

  // Smooth radial perimeter feathering anchored to the scene's world-space footprint uFogRadius
  float radialNorm = length(pos.xz - uFogCenter.xz) / max(uFogRadius, 0.5);
  float outerStageFade = 1.0 - smoothstep(0.52, 1.0, radialNorm);

  // Pure world-space sightline pocket around the hero blooms (independent of camera angle/zoom!)
  // Base & stems stay wrapped in billowing fog while the upper flower heads breathe crisply from every angle.
  vec3 toBloom = (pos - uSubjectPos) * vec3(1.0, 0.85, 1.0);
  float bloomDist = length(toBloom);
  float aboveBase = smoothstep(0.18, 0.55, relHeight);
  float bloomClear = mix(uCenterKeep, 1.0, smoothstep(uClearRadius * 0.55, uClearRadius * 1.45, bloomDist));
  float centerMask = mix(1.0, bloomClear, aboveBase);

  return cloud * outerStageFade * centerMask;
}

void main() {
  float depth = texture(tDepth, vUv).r;
  bool isSky = depth >= 0.99995;

  vec3 viewPos = viewPosFromDepth(vUv, isSky ? 0.9998 : depth);
  vec3 targetWorldPos = (uCamWorld * vec4(viewPos, 1.0)).xyz;
  vec3 rayVector = targetWorldPos - uCamPos;
  float surfaceDist = isSky ? 1e5 : length(rayVector);
  vec3 rayDir = rayVector / max(length(rayVector), 1e-5);

  // 1. Exact analytic world-space Ray x Vertical Slab intersection [uGroundY - 0.06, uGroundY + uFogHeight]
  float fogBottomY = uGroundY - 0.06;
  float fogTopY = uGroundY + uFogHeight;
  float tYNear = -1e5;
  float tYFar = 1e5;
  if (abs(rayDir.y) > 1e-5) {
    float ty0 = (fogBottomY - uCamPos.y) / rayDir.y;
    float ty1 = (fogTopY - uCamPos.y) / rayDir.y;
    tYNear = min(ty0, ty1);
    tYFar = max(ty0, ty1);
  } else if (uCamPos.y < fogBottomY || uCamPos.y > fogTopY) {
    fragColor = vec4(0.0, 0.5, 0.0, 1.0);
    return;
  }

  // 2. Exact analytic world-space Ray x Horizontal Cylinder intersection |pos.xz - uFogCenter.xz| <= uFogRadius
  vec2 oXZ = uCamPos.xz - uFogCenter.xz;
  vec2 dXZ = rayDir.xz;
  float a = dot(dXZ, dXZ);
  float tCylNear = -1e5;
  float tCylFar = 1e5;
  if (a > 1e-6) {
    float b = dot(oXZ, dXZ);
    float c = dot(oXZ, oXZ) - uFogRadius * uFogRadius;
    float disc = b * b - a * c;
    if (disc <= 0.0) {
      fragColor = vec4(0.0, 0.5, 0.0, 1.0);
      return;
    }
    float sqrtDisc = sqrt(disc);
    tCylNear = (-b - sqrtDisc) / a;
    tCylFar = (-b + sqrtDisc) / a;
  } else if (dot(oXZ, oXZ) > uFogRadius * uFogRadius) {
    fragColor = vec4(0.0, 0.5, 0.0, 1.0);
    return;
  }

  // 3. Intersect world-space slab, world-space cylinder, and hardware scene depth buffer!
  // Every single raymarch step stays strictly inside the anchored 3D world volume — ZERO camera-following!
  float tStart = max(max(tYNear, tCylNear), 0.05);
  float tEnd = min(min(tYFar, tCylFar), surfaceDist);
  float marchDist = max(tEnd - tStart, 0.0);

  if (marchDist <= 0.002) {
    fragColor = vec4(0.0, 0.5, 0.0, 1.0);
    return;
  }

  float stepCount = max(uSteps, 4.0);
  float stepSize = marchDist / stepCount;
  vec3 stepVector = rayDir * stepSize;

  float ditherOffset = interleavedGradientNoise(gl_FragCoord.xy);
  vec3 positionRay = uCamPos + rayDir * tStart + stepVector * ditherOffset;

  // Henyey-Greenstein forward scattering phase along the world light direction
  float cosTheta = dot(rayDir, normalize(uSunDir));
  float g = 0.42;
  float hgPhase = (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * cosTheta, 0.08), 1.5);
  float forwardGlow = clamp(hgPhase * 0.28, 0.0, 0.72);

  float accumulation = 0.0;
  float lightAccum = 0.0;
  float weightAccum = 0.0;

  int count = int(stepCount + 0.5);
  for (int i = 0; i < 28; i++) {
    if (i >= count) break;
    float relH = 0.0;
    float density = sampleCloudDensity(positionRay, relH);
    float contrib = density * stepSize * uFogDensity;
    // Sculptural 3D cloud self-shadowing: upper billowing crests catch light, deeper folds stay dimensional
    float transmittance = exp(-accumulation * 1.55);
    float crestLit = clamp(0.20 + 0.66 * relH + forwardGlow * 0.50, 0.0, 1.0);
    lightAccum += contrib * transmittance * crestLit;
    weightAccum += contrib;
    accumulation += contrib;
    positionRay += stepVector;
  }

  // Beer-Lambert transmittance: 1 - exp(-accumulation)
  float finalFog = min(1.0 - exp(-accumulation), uMaxOpacity);

  float scatter = weightAccum > 1e-4
    ? clamp((lightAccum / weightAccum) * 1.22 + 0.06, 0.0, 1.0)
    : 0.60;

  fragColor = vec4(finalFog, scatter, 0.0, 1.0);
}
`;

// Joint Bilateral Upsampling (JBU, Kopf et al. 2007) + Volumetric Composite Pass
// Reconstructs crisp full-resolution volumetric fog from low-res RTT using full-resolution scene depth as edge guide.
const JBU_COMPOSITE_FRAG_GLSL3 = /* glsl */`
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tLowResFog;
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform vec2 uLowResTexel;
uniform float uSpatialSigma;
uniform float uDepthSensitivity;
uniform vec3 uFogColor;
uniform vec3 uShadowColor;

in vec2 vUv;
out vec4 fragColor;

float linearViewDepth(vec2 uv) {
  float d = texture(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r;
  vec4 ndc = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 view = uInvProj * ndc;
  float z = -(view.z / max(abs(view.w), 1e-5) * sign(view.w));
  return max(z, 0.001);
}

void main() {
  vec4 base = texture(tDiffuse, vUv);
  float centerDepth = linearViewDepth(vUv);

  float spatialSigmaFactor = -0.5 / max(uSpatialSigma * uSpatialSigma, 0.01);
  float depthSigmaFactor = -0.5 * uDepthSensitivity * uDepthSensitivity;

  vec2 sumFog = vec2(0.0);
  float sumWeight = 0.0;

  // 5x5 Joint Bilateral Upsampling kernel over the low-resolution volumetric fog grid
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec2 offset = vec2(float(x), float(y));
      float spatialDistSq = dot(offset, offset);
      float spatialWeight = exp(spatialDistSq * spatialSigmaFactor);

      vec2 sampleUV = clamp(vUv + offset * uLowResTexel, vec2(0.001), vec2(0.999));
      vec2 sampleFog = texture(tLowResFog, sampleUV).rg;
      float sampleDepth = linearViewDepth(sampleUV);

      // High-resolution depth range weight preserves sharp flower petal, stem & character silhouettes
      float depthDiff = (sampleDepth - centerDepth) / max(centerDepth, 0.1);
      float rangeWeight = exp(depthDiff * depthDiff * depthSigmaFactor);

      float totalWeight = spatialWeight * rangeWeight;
      sumFog += sampleFog * totalWeight;
      sumWeight += totalWeight;
    }
  }

  vec2 fogRG = sumFog / max(sumWeight, 1e-4);
  float fogAlpha = clamp(fogRG.r, 0.0, 0.94);
  float scatter = clamp(fogRG.g, 0.0, 1.0);

  vec3 fogTint = mix(uShadowColor, uFogColor, scatter);
  vec3 composed = mix(base.rgb, fogTint, fogAlpha);
  fragColor = vec4(composed, base.a);
}
`;

export class VolumetricFogPass extends Pass {
  private readonly resolutionScale: number;
  private readonly lowResTarget: THREE.WebGLRenderTarget;
  private readonly raymarchMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly raymarchQuad: FullScreenQuad;
  private readonly compositeQuad: FullScreenQuad;
  private cloudTime = 0;
  private lastTime = 0;
  private fullWidth = 2;
  private fullHeight = 2;

  private disposed = false;

  constructor(depthTexture: THREE.DepthTexture, lite = false) {
    super();
    this.enabled = false;
    this.needsSwap = true;
    this.resolutionScale = lite ? 0.35 : 0.45;

    // Instant non-blocking 48^3 seed texture, immediately upgraded live to a high-detail 96^3
    // hardware WebGPU WGSL compute volume when `navigator.gpu` is available.
    const noise3D = getNoise3DTexture(48);
    this.lowResTarget = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.raymarchMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: depthTexture },
        tNoise3D: { value: noise3D },
        uCamWorld: { value: new THREE.Matrix4() },
        uInvProj: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0.2, 0.7, -0.6) },
        uFogCenter: { value: new THREE.Vector3(0, -1.7, 0) },
        uSubjectPos: { value: new THREE.Vector3(0, 0, 0) },
        uWorldTurn: { value: 0 },
        uClearRadius: { value: 1.5 },
        uCenterKeep: { value: 0.24 },
        uGroundY: { value: -1.7 },
        uFogHeight: { value: 1.6 },
        uFogRadius: { value: 5.5 },
        uFogDensity: { value: 0.9 },
        uHeightFalloff: { value: 1.4 },
        uCloudScale: { value: 0.11 },
        uCloudThreshold: { value: 0.58 },
        uCloudTime: { value: 0 },
        uMaxOpacity: { value: 0.75 },
        uSteps: { value: lite ? 16 : 24 },
      },
      vertexShader: FULLSCREEN_VERT_GLSL3,
      fragmentShader: RAYMARCH_FRAG_GLSL3,
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tLowResFog: { value: this.lowResTarget.texture },
        tDepth: { value: depthTexture },
        uInvProj: { value: new THREE.Matrix4() },
        uLowResTexel: { value: new THREE.Vector2(1 / 320, 1 / 200) },
        uSpatialSigma: { value: 1.2 },
        uDepthSensitivity: { value: 30.0 },
        uFogColor: { value: new THREE.Color("#f6f4ef") },
        uShadowColor: { value: new THREE.Color("#a8b2c4") },
      },
      vertexShader: FULLSCREEN_VERT_GLSL3,
      fragmentShader: JBU_COMPOSITE_FRAG_GLSL3,
    });

    this.raymarchQuad = new FullScreenQuad(this.raymarchMaterial);
    this.compositeQuad = new FullScreenQuad(this.compositeMaterial);

    // Upgrade asynchronously to real WebGPU WGSL-computed 96^3 3D Tri-Noise volume (zero CPU stall).
    void buildNoise3DTextureWebGPU(96).then(gpuTex => {
      if (gpuTex && !this.disposed) {
        this.raymarchMaterial.uniforms.tNoise3D.value = gpuTex;
      }
    });
  }

  get materials(): THREE.Material[] {
    return [this.raymarchMaterial, this.compositeMaterial];
  }

  setSize(width: number, height: number) {
    this.fullWidth = Math.max(2, Math.floor(width));
    this.fullHeight = Math.max(2, Math.floor(height));
    const lw = Math.max(2, Math.round(this.fullWidth * this.resolutionScale));
    const lh = Math.max(2, Math.round(this.fullHeight * this.resolutionScale));
    this.lowResTarget.setSize(lw, lh);
    this.compositeMaterial.uniforms.uLowResTexel.value.set(1 / lw, 1 / lh);
  }

  update(opts?: VolumetricFogOptions) {
    if (!opts) {
      this.enabled = false;
      return;
    }
    this.enabled = true;
    const p = PRESETS[opts.kind];
    const dt = Math.min(0.1, Math.max(0, opts.time - this.lastTime));
    this.lastTime = opts.time;
    this.cloudTime += dt * p.speed;

    opts.camera.updateMatrixWorld();
    const ru = this.raymarchMaterial.uniforms;
    ru.uCamWorld.value.copy(opts.camera.matrixWorld);
    ru.uInvProj.value.copy(opts.camera.projectionMatrixInverse);
    opts.camera.getWorldPosition(ru.uCamPos.value);
    ru.uSunDir.value.copy(opts.sunDirWorld).normalize();
    ru.uFogCenter.value.copy(opts.fogCenter);
    ru.uSubjectPos.value.copy(opts.subjectPos);
    ru.uWorldTurn.value = opts.worldTurn;
    ru.uClearRadius.value = Math.max(0.65, opts.clearRadius);
    ru.uCenterKeep.value = p.centerKeep;
    ru.uGroundY.value = opts.groundY;
    ru.uFogHeight.value = Math.max(0.35, opts.fogHeight);
    ru.uFogRadius.value = Math.max(1.8, opts.fogRadius);
    // Keep optical thickness consistent across compact studio stages vs wide open landscapes
    const radiusComp = THREE.MathUtils.clamp(6.0 / Math.max(opts.fogRadius, 2.5), 0.34, 1.35);
    ru.uFogDensity.value = p.fogDensity * radiusComp;
    ru.uHeightFalloff.value = p.heightFalloff;
    ru.uCloudScale.value = opts.cloudScale;
    ru.uCloudThreshold.value = p.cloudThreshold;
    ru.uCloudTime.value = this.cloudTime;
    ru.uMaxOpacity.value = p.maxOpacity;

    const cu = this.compositeMaterial.uniforms;
    cu.uInvProj.value.copy(opts.camera.projectionMatrixInverse);
    cu.uFogColor.value.copy(opts.fogColor);
    cu.uShadowColor.value.copy(opts.shadowColor);
  }

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ) {
    if (!this.enabled) return;

    // 1. Render low-res 3D volumetric cloud/smoke raymarch pass into RTT
    renderer.setRenderTarget(this.lowResTarget);
    this.raymarchQuad.render(renderer);

    // 2. Full-resolution Joint Bilateral Upsampling (JBU) + linear HDR composite
    this.compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.compositeQuad.render(renderer);
  }

  dispose() {
    this.disposed = true;
    this.lowResTarget.dispose();
    this.raymarchMaterial.dispose();
    this.compositeMaterial.dispose();
    this.raymarchQuad.dispose();
    this.compositeQuad.dispose();
  }
}
