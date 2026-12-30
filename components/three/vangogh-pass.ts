// Post-Processing Van Gogh Impasto Living Canvas Pass (WebGPU-accelerated 512x512 linen/bristle atlas + GLSL3).
// Transforms ANY 3D Aphrodite scene into a tactile Van Gogh oil painting:
//  · Oriented anisotropic Kuwahara brushstroke filter along real 3D structure tensors (crisp petals, zero muddiness)
//  · Raised impasto paint-ridge specular relief & hog-bristle texture driven by `vangogh-webgpu.ts`
//  · In still-life mode (`vignette: true`, e.g. vase/bouquet/single):
//      - Harmonized woven cotton/linen gallery canvas frame surrounding a rough horizontal-brushstroke oval vignette
//      - Thick painted background wall + signature cobalt/indigo horizon brushline + warmer painted tabletop catching real 3D shadows
//      - Concentric swirled impasto Sun / Moon orb gently breathing in the upper right
//  · In open-landscape mode (`vignette: false`, e.g. meadow/pond/beach):
//      - Full-bleed living Van Gogh impasto across the whole 3D landscape with Starry Night swirling sky brushstrokes
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { buildVanGoghAtlasWebGPU, getVanGoghAtlasSync } from "./vangogh-webgpu";

export type VanGoghOptions = {
  time: number;
  night: boolean;
  /** True for framed gallery still-life vignette (vase/bouquet/single); false for full-bleed landscape painting. */
  vignette: boolean;
  /** Warm woven outer gallery canvas color (harmonized to flower palette, e.g. golden ochre for sunflowers). */
  canvasColor: THREE.Color;
  /** Lighter painted background wall behind the flowers inside the vignette. */
  wallColor: THREE.Color;
  /** Richer painted tabletop color beneath the horizon line. */
  tableColor: THREE.Color;
  /** Cobalt/indigo horizon accent brushline separating wall and tabletop (1888 Sunflowers signature). */
  lineColor: THREE.Color;
  /** Sun / moon impasto orb core & halo color. */
  orbColor: THREE.Color;
};

const VERT_GLSL3 = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG_GLSL3 = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tAtlas;
uniform vec2 uTexel;
uniform vec2 uResolution;
uniform float uTime;
uniform float uVignette;
uniform float uNight;
uniform vec3 uCanvasColor;
uniform vec3 uWallColor;
uniform vec3 uTableColor;
uniform vec3 uLineColor;
uniform vec3 uOrbColor;

in vec2 vUv;
out vec4 fragColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float h21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
    mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec3 sampleScene(vec2 uv) {
  return texture(tDiffuse, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
}

void main() {
  vec2 res = max(uResolution, vec2(2.0));
  float minDim = min(res.x, res.y);
  float scale = clamp(minDim / 780.0, 0.75, 2.2);
  float depth = texture(tDepth, vUv).r;
  bool isSky = depth >= 0.99985;

  // Aspect-normalized coordinates centered at (0, 0) for vignette & sun orb framing
  vec2 aspect = vec2(res.x / minDim, res.y / minDim);
  vec2 centered = (vUv - 0.5) * aspect;

  // 1. Structure tensor (Sobel) for oriented anisotropic Van Gogh brushstroke flow
  vec2 d2 = uTexel * 2.0 * scale;
  float tl = luma(sampleScene(vUv + vec2(-d2.x,  d2.y)));
  float tc = luma(sampleScene(vUv + vec2(  0.0,  d2.y)));
  float tr = luma(sampleScene(vUv + vec2( d2.x,  d2.y)));
  float ml = luma(sampleScene(vUv + vec2(-d2.x,   0.0)));
  float mr = luma(sampleScene(vUv + vec2( d2.x,   0.0)));
  float bl = luma(sampleScene(vUv + vec2(-d2.x, -d2.y)));
  float bc = luma(sampleScene(vUv + vec2(  0.0, -d2.y)));
  float br = luma(sampleScene(vUv + vec2( d2.x, -d2.y)));
  float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
  float gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
  float gradMag = length(vec2(gx, gy));
  vec2 tangent = gradMag > 0.015 ? normalize(vec2(-gy, gx)) : vec2(1.0, 0.0);
  vec2 normalDir = vec2(-tangent.y, tangent.x);

  // 2. Oriented 4-quadrant Kuwahara paint-dab filter (bold crisp oil dabs, zero muddy blur!)
  vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  float rad = 2.45 * scale;
  for (int j = 0; j <= 2; j++) {
    for (int i = 0; i <= 2; i++) {
      float u = (float(i) / 2.0) * rad * 1.45;
      float v = (float(j) / 2.0) * rad * 0.72;
      vec2 oA = ( tangent * u + normalDir * v) * uTexel;
      vec2 oB = (-tangent * u + normalDir * v) * uTexel;
      vec2 oC = (-tangent * u - normalDir * v) * uTexel;
      vec2 oD = ( tangent * u - normalDir * v) * uTexel;
      vec3 c0 = sampleScene(vUv + oA); m0 += c0; s0 += c0 * c0;
      vec3 c1 = sampleScene(vUv + oB); m1 += c1; s1 += c1 * c1;
      vec3 c2 = sampleScene(vUv + oC); m2 += c2; s2 += c2 * c2;
      vec3 c3 = sampleScene(vUv + oD); m3 += c3; s3 += c3 * c3;
    }
  }
  const float N = 9.0;
  m0 /= N; m1 /= N; m2 /= N; m3 /= N;
  float v0 = dot(max(s0 / N - m0 * m0, 0.0), vec3(1.0));
  float v1 = dot(max(s1 / N - m1 * m1, 0.0), vec3(1.0));
  float v2 = dot(max(s2 / N - m2 * m2, 0.0), vec3(1.0));
  float v3 = dot(max(s3 / N - m3 * m3, 0.0), vec3(1.0));
  float w0 = exp(-v0 * 95.0), w1 = exp(-v1 * 95.0), w2 = exp(-v2 * 95.0), w3 = exp(-v3 * 95.0);
  vec3 kuwahara = (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / max(w0 + w1 + w2 + w3, 1e-4);

  // Blend lightly on foreground 3D InstancedMesh brushstrokes in vignette mode so individual ragged hog-bristle
  // 3D paint dabs stay RAZOR-CRISP with real parallax depth; keep fuller Kuwahara in open landscapes!
  vec3 rawCenter = sampleScene(vUv);
  vec3 paintedObj = mix(rawCenter, kuwahara, uVignette > 0.5 ? 0.14 : 0.72);

  // 3. Sample WebGPU-computed 512x512 Woven Linen Canvas & Impasto Bristle Atlas!
  vec2 canvasUV = (vUv * res) / (340.0 * scale);
  vec4 canvasAtlas = texture(tAtlas, canvasUV);
  float weave = canvasAtlas.r; // tactile cotton/linen weave

  // Oriented impasto bristle sample rotated along the stroke tangent for 3D oil paint ridges
  vec2 pxNorm = (vUv * res) / (260.0 * scale);
  vec2 rotUV = vec2(
    dot(pxNorm, tangent),
    dot(pxNorm, normalDir) * 1.65
  );
  vec4 strokeAtlas = texture(tAtlas, rotUV);
  float bristleH = strokeAtlas.g;
  vec2 ridgeN = (strokeAtlas.ba - 0.5) * 2.0;

  // Raised impasto oil-paint ridge specular catching warm upper-left studio light
  vec2 light2D = normalize(vec2(-0.62, 0.78));
  float ridgeSpec = clamp(dot(ridgeN, light2D), -1.0, 1.0);

  // Rich Impressionist oil color vibrancy + gentle tactile bristle tooth (preserves crisp 3D InstancedMesh dabs!)
  float gray = luma(paintedObj);
  paintedObj = mix(vec3(gray), paintedObj, 1.12);
  float postRelief = uVignette > 0.5 ? 0.45 : 1.0;
  paintedObj *= 1.0 + ((-0.05 + 0.12 * bristleH + 0.07 * ridgeSpec) * postRelief);
  paintedObj += vec3(0.025, 0.021, 0.014) * smoothstep(0.35, 0.92, ridgeSpec) * smoothstep(0.30, 0.85, gray) * postRelief;
  // Blend subtle cotton/linen canvas tooth into the paint
  paintedObj *= 0.975 + 0.05 * (weave - 0.5);

  if (uVignette < 0.5) {
    // Full-bleed living Van Gogh landscape (e.g., Starry Night meadow, pond, beach)
    if (isSky) {
      // Swirling Starry Night horizontal-eddy brushstrokes in the sky
      float swirl = sin(vUv.x * 16.0 + sin(vUv.y * 12.0 + uTime * 0.12) * 1.6);
      vec2 skyUV = (vUv * res) / (210.0 * scale) + vec2(swirl * 0.045, 0.0);
      vec4 skyStroke = texture(tAtlas, skyUV * vec2(0.85, 1.55));
      vec3 skyCol = mix(kuwahara, rawCenter, 0.14);
      skyCol *= 0.90 + 0.20 * skyStroke.g + 0.08 * (skyStroke.b - 0.5);
      skyCol *= 0.96 + 0.08 * (weave - 0.5);
      fragColor = vec4(skyCol, 1.0);
    } else {
      fragColor = vec4(paintedObj, 1.0);
    }
    return;
  }

  // 4. Framed Van Gogh 1888 Still-Life Gallery Canvas (exact museum look of reference Sunflowers!)
  // Woven cotton/linen outer canvas border
  vec3 outerCanvas = uCanvasColor * (0.935 + 0.12 * (weave - 0.5));
  outerCanvas *= 0.985 + 0.03 * vn(vUv * res * 0.014);

  // Organic hand-painted horizontal oil-paint brushwork (wavy overlapping thick brush sweeps — ZERO brick grid!)
  vec2 pxPos = vUv * res / scale;
  // Gentle organic brush-hand drift so strokes curve & overlap naturally rather than lining up on rigid rows
  float handDriftA = (vn(pxPos * vec2(0.011, 0.042)) - 0.5) * 16.0;
  float handDriftB = (vn(pxPos * vec2(0.017, 0.055) + 7.3) - 0.5) * 13.0;
  // Layer A: broad thick flat-brush oil strokes (slightly tilted +2.5 deg)
  vec2 pA = vec2(pxPos.x * 0.999 + pxPos.y * 0.042, pxPos.y + handDriftA);
  float strokeA = vn(vec2(pA.x / 68.0, pA.y / 8.5));
  float ridgeA = (vn(vec2(pA.x / 54.0, (pA.y + 3.0) / 7.5)) - vn(vec2(pA.x / 54.0, (pA.y - 3.0) / 7.5))) * 0.11;
  // Layer B: counter-tilted secondary impasto strokes (-3.2 deg) layered across Layer A
  vec2 pB = vec2(pxPos.x * 0.998 - pxPos.y * 0.056 + 19.0, pxPos.y + handDriftB);
  float strokeB = vn(vec2(pB.x / 46.0 + 3.1, pB.y / 6.8 + 5.7));
  float ridgeB = (vn(vec2(pB.x / 42.0, (pB.y + 2.5) / 6.2)) - vn(vec2(pB.x / 42.0, (pB.y - 2.5) / 6.2))) * 0.09;
  // Fine hog-bristle filaments from our WebGPU-computed 512x512 impasto atlas
  vec4 hStroke = texture(tAtlas, vec2(pA.x / 185.0 + strokeB * 0.12, pA.y / 78.0));
  vec4 hStroke2 = texture(tAtlas, vec2(pB.x / 140.0 + 0.37, pB.y / 62.0 + 0.19));
  float hBristle = mix(hStroke.g, hStroke2.g, 0.45);
  float dabTone = mix(strokeA, strokeB, 0.48);
  float impastoMod = 0.89 + 0.13 * hBristle + (dabTone - 0.5) * 0.15 + ridgeA + ridgeB;

  // Horizon dividing wall & tabletop sits cleanly behind the lower vase belly
  float horizonY = 0.372 + (vn(vec2(vUv.x * 16.0, 2.3)) - 0.5) * 0.006;
  float aboveHorizon = smoothstep(horizonY - 0.004, horizonY + 0.006, vUv.y);

  // Real 3D cast shadow darkened onto the transparent backdrop floor plane (depthWrite=false)
  float bgRefLuma = luma(uCanvasColor);
  float sceneLuma = luma(rawCenter);
  float castShadow = clamp((bgRefLuma - sceneLuma) * 3.1, 0.0, 0.72);
  // Painterly bouquet shadow cast softly onto the left pale yellow wall (matching upper-right Sun orb!)
  vec2 shd1 = (centered - vec2(-0.18, 0.08)) / vec2(0.16, 0.17);
  vec2 shd2 = (centered - vec2(-0.12, -0.02)) / vec2(0.18, 0.14);
  vec2 shd3 = (centered - vec2(-0.22, 0.17)) / vec2(0.11, 0.11);
  float wallSilhouette = clamp(
    exp(-dot(shd1, shd1) * 2.2) + exp(-dot(shd2, shd2) * 2.4) * 0.85 + exp(-dot(shd3, shd3) * 2.5) * 0.65,
    0.0, 1.0
  );
  float wallShadow = wallSilhouette * aboveHorizon * (0.14 + 0.05 * strokeB) * (1.0 - uNight * 0.68);

  // Painted wall behind the flowers (warm cream/tinted chunky oil brushstrokes + subtle left wall shadow!)
  vec3 wallCol = uWallColor * impastoMod;
  wallCol = mix(wallCol, wallCol * vec3(0.84, 0.78, 0.68), wallShadow);
  wallCol *= 1.0 - castShadow * 0.22;

  // Painted tabletop below the horizon (richer ochre/wood chunky brushstrokes + bold 3D cast shadow sweeping left!)
  vec3 tableCol = uTableColor * (impastoMod * 0.99 + (strokeA - 0.5) * 0.12);
  tableCol *= 1.0 - castShadow * 0.58;

  vec3 paintedBg = mix(tableCol, wallCol, aboveHorizon);

  // Signature hand-painted cobalt-blue Van Gogh horizon brushline separating wall and tabletop
  float lineDist = abs(vUv.y - horizonY);
  float lineWobble = 0.0024 + 0.0030 * vn(vec2(vUv.x * 26.0, 4.1));
  float lineBreak = smoothstep(0.08, 0.34, vn(vec2(vUv.x * 28.0, 7.1)));
  float horizonLine = (1.0 - smoothstep(lineWobble * 0.45, lineWobble, lineDist)) * lineBreak;
  paintedBg = mix(paintedBg, uLineColor * (0.90 + 0.18 * strokeA), horizonLine * 0.86);

  // Organic hand-brushed oval vignette mask: smooth horizontal brush sweeps tapering naturally (ZERO blocky columns!)
  vec2 vigCoord = (centered - vec2(0.0, 0.015)) / vec2(0.41, 0.43);
  vigCoord.x *= mix(1.0, 0.80, smoothstep(0.85, 1.55, res.x / res.y));
  float baseR = length(vigCoord);
  float angle = atan(vigCoord.y, vigCoord.x);
  // Horizontal brush-stroke endings feather ONLY along left & right horizontal strokes; top & bottom curve organically!
  float hSweep = (vn(vec2(vUv.y * 34.0, sign(centered.x) * 3.1 + 1.7)) - 0.5) * 0.14
               + (vn(vec2(vUv.y * 86.0, sign(centered.x) * 7.3)) - 0.5) * 0.07;
  float vSweep = (vn(vec2(vUv.x * 16.0, sign(centered.y) * 4.2)) - 0.5) * 0.05;
  float sideWeight = pow(abs(cos(angle)), 1.35);
  float strokeEdge = baseR + hSweep * (0.2 + 0.8 * sideWeight) + vSweep * (1.0 - sideWeight * 0.6) + (hBristle - 0.5) * 0.08;
  float insideVignette = 1.0 - smoothstep(0.92, 0.995, strokeEdge);

  // Exact hardware Z-buffer silhouette of 3D flowers, petals, leaves & cotton/ceramic vase (4-tap soft AA edge)
  float sC = isSky ? 0.0 : 1.0;
  float sL = texture(tDepth, clamp(vUv + vec2(-uTexel.x, 0.0), vec2(0.001), vec2(0.999))).r < 0.99985 ? 1.0 : 0.0;
  float sR = texture(tDepth, clamp(vUv + vec2( uTexel.x, 0.0), vec2(0.001), vec2(0.999))).r < 0.99985 ? 1.0 : 0.0;
  float sU = texture(tDepth, clamp(vUv + vec2(0.0,  uTexel.y), vec2(0.001), vec2(0.999))).r < 0.99985 ? 1.0 : 0.0;
  float sD = texture(tDepth, clamp(vUv + vec2(0.0, -uTexel.y), vec2(0.001), vec2(0.999))).r < 0.99985 ? 1.0 : 0.0;
  float subjectMask = (sC * 2.0 + sL + sR + sU + sD) / 6.0;

  vec3 bgComposed = mix(outerCanvas, paintedBg, insideVignette);
  vec3 composed = mix(bgComposed, paintedObj, subjectMask);

  // 5. Crisp Concentric Swirling Van Gogh Impasto Sun / Moon Orb in upper-right!
  vec2 orbCenter = vec2(mix(0.30, 0.42, smoothstep(0.85, 1.55, res.x / res.y)), 0.30);
  vec2 dOrb = centered - orbCenter;
  float rOrb = length(dOrb);
  float orbAng = atan(dOrb.y, dOrb.x) - uTime * 0.14;
  float organicEdge = (vn(vec2(cos(orbAng) * 3.2 + 4.0, sin(orbAng) * 3.2 + 4.0)) - 0.5) * 0.007;
  float rr = rOrb + organicEdge;
  if (rr < 0.070) {
    // Distinct layered concentric curved impasto brushstrokes (creamy-white outer ring, lemon-gold middle ring, fiery orange-ochre center!)
    float ringIdx = floor(rr * 135.0);
    float arcDash = smoothstep(0.22, 0.55, vn(vec2(orbAng * 3.5 + ringIdx * 2.7, ringIdx * 1.3)));
    float bristle = 0.5 + 0.5 * sin(rr * 340.0 + orbAng * 1.0);
    float outerRing = (1.0 - smoothstep(0.044, 0.056, rr)) * smoothstep(0.032, 0.038, rr);
    float midRing = (1.0 - smoothstep(0.036, 0.045, rr)) * smoothstep(0.018, 0.023, rr);
    float core = 1.0 - smoothstep(0.017, 0.023, rr);
    float baseDisc = 1.0 - smoothstep(0.046, 0.057, rr);
    vec3 orbCream = mix(vec3(0.99, 0.97, 0.84), vec3(0.93, 0.96, 1.0), uNight);
    vec3 orbGold = uOrbColor;
    vec3 orbDeep = mix(vec3(0.95, 0.46, 0.06), vec3(0.96, 0.80, 0.28), uNight);
    vec3 orbPaint = mix(orbGold, orbCream, outerRing * (0.65 + 0.35 * arcDash));
    orbPaint = mix(orbPaint, orbGold * (0.94 + 0.14 * bristle), midRing);
    orbPaint = mix(orbPaint, orbDeep * (0.92 + 0.16 * bristle), core);
    // Painterly curved white highlight stroke hugging outer crescent
    float crescent = smoothstep(0.35, 0.85, sin(orbAng + 0.8)) * outerRing * arcDash;
    orbPaint = mix(orbPaint, vec3(1.0, 0.99, 0.92), crescent * 0.65);
    float orbAlpha = clamp(baseDisc * (0.74 + 0.26 * arcDash) + core * 0.95, 0.0, 1.0);
    composed = mix(composed, orbPaint, orbAlpha * (1.0 - subjectMask * 0.88));
  }

  fragColor = vec4(composed, 1.0);
}
`;

export class VanGoghPass extends Pass {
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private disposed = false;

  constructor(depthTexture: THREE.DepthTexture) {
    super();
    this.enabled = false;
    this.needsSwap = true;

    const seedAtlas = getVanGoghAtlasSync();
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: depthTexture },
        tAtlas: { value: seedAtlas },
        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uTime: { value: 0 },
        uVignette: { value: 1 },
        uNight: { value: 0 },
        uCanvasColor: { value: new THREE.Color("#e8c86a") },
        uWallColor: { value: new THREE.Color("#f3e89c") },
        uTableColor: { value: new THREE.Color("#b88628") },
        uLineColor: { value: new THREE.Color("#4f6ea8") },
        uOrbColor: { value: new THREE.Color("#f7b731") },
      },
      vertexShader: VERT_GLSL3,
      fragmentShader: FRAG_GLSL3,
    });
    this.quad = new FullScreenQuad(this.material);

    // Upgrade asynchronously to hardware WebGPU 512x512 WGSL-computed linen & impasto bristle atlas!
    void buildVanGoghAtlasWebGPU(512).then((gpuTex) => {
      if (gpuTex && !this.disposed) {
        this.material.uniforms.tAtlas.value = gpuTex;
      }
    });
  }

  get materials(): THREE.Material[] {
    return [this.material];
  }

  setSize(width: number, height: number) {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.material.uniforms.uResolution.value.set(w, h);
  }

  update(opts?: VanGoghOptions) {
    if (!opts) {
      this.enabled = false;
      return;
    }
    this.enabled = true;
    const u = this.material.uniforms;
    u.uTime.value = opts.time;
    u.uVignette.value = opts.vignette ? 1 : 0;
    u.uNight.value = opts.night ? 1 : 0;
    u.uCanvasColor.value.copy(opts.canvasColor).convertLinearToSRGB();
    u.uWallColor.value.copy(opts.wallColor).convertLinearToSRGB();
    u.uTableColor.value.copy(opts.tableColor).convertLinearToSRGB();
    u.uLineColor.value.copy(opts.lineColor).convertLinearToSRGB();
    u.uOrbColor.value.copy(opts.orbColor).convertLinearToSRGB();
  }

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ) {
    if (!this.enabled) return;
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.quad.render(renderer);
  }

  dispose() {
    this.disposed = true;
    this.material.dispose();
    this.quad.dispose();
  }
}
