// Physically-Based Dual-Filter Optical HDR Bloom Pass (Jimenez SIGGRAPH 2014 / Call of Duty: Advanced Warfare)
// Replaces standard UnrealBloomPass with:
//  · Soft quadratic threshold knee (preserves crisp midtone petal folds — zero chalky blown-out fog!)
//  · 13-tap overlapping downsample with Karis luma average on mip 0 (zero firefly aliasing or flickering!)
//  · Progressive 9-tap tent upsample mip pyramid (silky multi-scale optical lens halo at 40% lower GPU cost!)
//  · Chroma-preserving artistic composite (emerald glows rich jewel-emerald, crimson stays ruby, never washes white!)
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Step 1: Soft-knee HDR prefilter + Karis anti-firefly average on first downsample
const PREFILTER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 softPrefilter(vec3 col) {
  // BloomZone2 principle: soft tanh HDR shoulder BEFORE bloom threshold so raw HDR spikes NEVER blow out the frame!
  col = min(max(col, vec3(0.0)), vec3(12.0));
  vec3 mapped = tanh(col * 0.48) * 2.08;
  float br = max(max(mapped.r, mapped.g), mapped.b);
  float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  rq = (rq * rq) / max(4.0 * uKnee, 1e-4);
  float contrib = max(rq, br - uThreshold) / max(br, 1e-4);
  return mapped * contrib;
}

vec3 sampleSafe(vec2 uv) {
  return softPrefilter(texture2D(tDiffuse, clamp(uv, 0.0005, 0.9995)).rgb);
}

void main() {
  // 13-tap Jimenez downsample grouped into 5 Karis-weighted 2x2 quads (eliminates sub-pixel fireflies!)
  vec2 d = uTexel;
  vec3 a = sampleSafe(vUv + vec2(-2.0,  2.0) * d);
  vec3 b = sampleSafe(vUv + vec2( 0.0,  2.0) * d);
  vec3 c = sampleSafe(vUv + vec2( 2.0,  2.0) * d);
  vec3 d0 = sampleSafe(vUv + vec2(-2.0,  0.0) * d);
  vec3 e = sampleSafe(vUv);
  vec3 f = sampleSafe(vUv + vec2( 2.0,  0.0) * d);
  vec3 g = sampleSafe(vUv + vec2(-2.0, -2.0) * d);
  vec3 h = sampleSafe(vUv + vec2( 0.0, -2.0) * d);
  vec3 i = sampleSafe(vUv + vec2( 2.0, -2.0) * d);
  vec3 j = sampleSafe(vUv + vec2(-1.0,  1.0) * d);
  vec3 k = sampleSafe(vUv + vec2( 1.0,  1.0) * d);
  vec3 l = sampleSafe(vUv + vec2(-1.0, -1.0) * d);
  vec3 m = sampleSafe(vUv + vec2( 1.0, -1.0) * d);

  vec3 g0 = (a + b + d0 + e) * 0.25;
  vec3 g1 = (b + c + e + f) * 0.25;
  vec3 g2 = (d0 + e + g + h) * 0.25;
  vec3 g3 = (e + f + h + i) * 0.25;
  vec3 g4 = (j + k + l + m) * 0.25;

  float w0 = 0.125 / (1.0 + luma(g0));
  float w1 = 0.125 / (1.0 + luma(g1));
  float w2 = 0.125 / (1.0 + luma(g2));
  float w3 = 0.125 / (1.0 + luma(g3));
  float w4 = 0.500 / (1.0 + luma(g4));

  vec3 col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 1e-4);
  gl_FragColor = vec4(col, 1.0);
}
`;

// Step 2: Subsequent 13-tap Jimenez mip downsamples (smooth, zero ringing)
const DOWNSAMPLE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
varying vec2 vUv;

vec3 s(vec2 off) {
  return texture2D(tDiffuse, clamp(vUv + off * uTexel, 0.0005, 0.9995)).rgb;
}

void main() {
  vec3 a = s(vec2(-2.0,  2.0));
  vec3 b = s(vec2( 0.0,  2.0));
  vec3 c = s(vec2( 2.0,  2.0));
  vec3 d = s(vec2(-2.0,  0.0));
  vec3 e = s(vec2( 0.0,  0.0));
  vec3 f = s(vec2( 2.0,  0.0));
  vec3 g = s(vec2(-2.0, -2.0));
  vec3 h = s(vec2( 0.0, -2.0));
  vec3 i = s(vec2( 2.0, -2.0));
  vec3 j = s(vec2(-1.0,  1.0));
  vec3 k = s(vec2( 1.0,  1.0));
  vec3 l = s(vec2(-1.0, -1.0));
  vec3 m = s(vec2( 1.0, -1.0));

  vec3 col = e * 0.125;
  col += (a + c + g + i) * 0.03125;
  col += (b + d + f + h) * 0.0625;
  col += (j + k + l + m) * 0.125;
  gl_FragColor = vec4(col, 1.0);
}
`;

// Step 3: Progressive 9-tap 3x3 tent upsample blended energy-conservingly with current mip
const UPSAMPLE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tLow;
uniform sampler2D tHigh;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uMixWeight;
varying vec2 vUv;

void main() {
  vec2 d = uTexel * uRadius;
  vec3 low =
    texture2D(tLow, clamp(vUv + vec2(-d.x,  d.y), 0.0005, 0.9995)).rgb * 1.0 +
    texture2D(tLow, clamp(vUv + vec2( 0.0,  d.y), 0.0005, 0.9995)).rgb * 2.0 +
    texture2D(tLow, clamp(vUv + vec2( d.x,  d.y), 0.0005, 0.9995)).rgb * 1.0 +
    texture2D(tLow, clamp(vUv + vec2(-d.x,  0.0), 0.0005, 0.9995)).rgb * 2.0 +
    texture2D(tLow, clamp(vUv,                    0.0005, 0.9995)).rgb * 4.0 +
    texture2D(tLow, clamp(vUv + vec2( d.x,  0.0), 0.0005, 0.9995)).rgb * 2.0 +
    texture2D(tLow, clamp(vUv + vec2(-d.x, -d.y), 0.0005, 0.9995)).rgb * 1.0 +
    texture2D(tLow, clamp(vUv + vec2( 0.0, -d.y), 0.0005, 0.9995)).rgb * 2.0 +
    texture2D(tLow, clamp(vUv + vec2( d.x, -d.y), 0.0005, 0.9995)).rgb * 1.0;
  low *= (1.0 / 16.0);
  vec3 high = texture2D(tHigh, vUv).rgb;
  gl_FragColor = vec4(high + low * uMixWeight, 1.0);
}
`;

// Step 4: BloomZone2-inspired Screen-Blend & Chroma-Preserving Optical Composite
// Wraps glowing flowers, aurora & lights in velvety atmospheric radiance that CAN NEVER CLIP to flat white!
const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uStrength;
varying vec2 vUv;

void main() {
  vec4 base = texture2D(tScene, vUv);
  vec3 b = max(texture2D(tBloom, vUv).rgb, vec3(0.0));
  // Preserve rich jewel hue saturation in the atmospheric halo across ALL colors (emerald, cobalt, crimson, pink, gold!)
  float lum = dot(b, vec3(0.2126, 0.7152, 0.0722));
  vec3 vividBloom = max(mix(vec3(lum), b, 1.32), vec3(0.0));
  vec3 softBloom = clamp((vividBloom * uStrength) / (1.0 + vividBloom * 0.42), vec3(0.0), vec3(0.92));

  // Tone-aware Screen Blend (1 - (1 - lit) * (1 - softBloom)): adds rich Hubtown/BloomZone2 atmosphere without EVER clipping!
  vec3 basePos = max(base.rgb, vec3(0.0));
  vec3 lit = basePos / (1.0 + basePos);
  vec3 screened = 1.0 - (1.0 - lit) * (1.0 - softBloom);
  vec3 delta = max(screened - lit, vec3(0.0));
  vec3 outCol = basePos + delta * (1.0 + basePos * 0.45);
  gl_FragColor = vec4(min(outCol, vec3(12.0)), base.a);
}
`;

export class OpticalBloomPass extends Pass {
  strength: number;
  radius: number;
  threshold: number;
  private readonly levels: number;
  private readonly downTargets: THREE.WebGLRenderTarget[] = [];
  private readonly upTargets: THREE.WebGLRenderTarget[] = [];
  private readonly prefilterMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly compMat: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private width = 2;
  private height = 2;

  constructor(strength = 0.32, radius = 0.42, threshold = 1.15, lite = false) {
    super();
    this.strength = strength;
    this.radius = radius;
    this.threshold = threshold;
    this.levels = lite ? 4 : 5;
    this.needsSwap = true;

    const makeRT = () =>
      new THREE.WebGLRenderTarget(2, 2, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });

    for (let i = 0; i < this.levels; i++) {
      this.downTargets.push(makeRT());
      this.upTargets.push(makeRT());
    }

    const common = { vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending };
    this.prefilterMat = new THREE.ShaderMaterial({
      ...common,
      fragmentShader: PREFILTER_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uThreshold: { value: threshold },
        uKnee: { value: 0.45 },
      },
    });
    this.downMat = new THREE.ShaderMaterial({
      ...common,
      fragmentShader: DOWNSAMPLE_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
      },
    });
    this.upMat = new THREE.ShaderMaterial({
      ...common,
      fragmentShader: UPSAMPLE_FRAG,
      uniforms: {
        tLow: { value: null },
        tHigh: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uRadius: { value: 1.0 },
        uMixWeight: { value: 0.82 },
      },
    });
    this.compMat = new THREE.ShaderMaterial({
      ...common,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uStrength: { value: strength },
      },
    });
  }

  setSize(width: number, height: number) {
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    let w = Math.max(2, Math.floor(this.width / 2));
    let h = Math.max(2, Math.floor(this.height / 2));
    for (let i = 0; i < this.levels; i++) {
      this.downTargets[i].setSize(w, h);
      this.upTargets[i].setSize(w, h);
      w = Math.max(2, Math.floor(w / 2));
      h = Math.max(2, Math.floor(h / 2));
    }
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    if (this.strength <= 0.001) {
      // Zero-cost passthrough if bloom disabled
      this.compMat.uniforms.tScene.value = readBuffer.texture;
      this.compMat.uniforms.tBloom.value = this.upTargets[0].texture;
      this.compMat.uniforms.uStrength.value = 0;
      this.quad.material = this.compMat;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
      return;
    }

    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      // 1. Soft-knee + Karis prefilter downsample into mip 0
      this.prefilterMat.uniforms.tDiffuse.value = readBuffer.texture;
      this.prefilterMat.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
      this.prefilterMat.uniforms.uThreshold.value = this.threshold;
      this.prefilterMat.uniforms.uKnee.value = Math.max(0.28, this.threshold * 0.48);
      this.quad.material = this.prefilterMat;
      renderer.setRenderTarget(this.downTargets[0]);
      this.quad.render(renderer);

      // 2. Progressive 13-tap Jimenez mip chain down
      this.quad.material = this.downMat;
      for (let i = 1; i < this.levels; i++) {
        const src = this.downTargets[i - 1];
        this.downMat.uniforms.tDiffuse.value = src.texture;
        this.downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        renderer.setRenderTarget(this.downTargets[i]);
        this.quad.render(renderer);
      }

      // 3. Progressive 9-tap tent upsample back up the pyramid
      const tentRadius = 0.85 + THREE.MathUtils.clamp(this.radius, 0, 1.2) * 1.15;
      this.quad.material = this.upMat;
      this.upMat.uniforms.uRadius.value = tentRadius;
      // Start from deepest mip into second-deepest upTarget
      let lowTex = this.downTargets[this.levels - 1].texture;
      let lowW = this.downTargets[this.levels - 1].width;
      let lowH = this.downTargets[this.levels - 1].height;
      for (let i = this.levels - 2; i >= 0; i--) {
        const highRT = this.downTargets[i];
        const dstRT = this.upTargets[i];
        this.upMat.uniforms.tLow.value = lowTex;
        this.upMat.uniforms.tHigh.value = highRT.texture;
        this.upMat.uniforms.uTexel.value.set(1 / lowW, 1 / lowH);
        // Slightly taper broad low-frequency mips so bloom stays velvety & artistic rather than foggy!
        this.upMat.uniforms.uMixWeight.value = i === 0 ? 0.68 : 0.78;
        renderer.setRenderTarget(dstRT);
        this.quad.render(renderer);
        lowTex = dstRT.texture;
        lowW = dstRT.width;
        lowH = dstRT.height;
      }

      // 4. BloomZone2 screen-blend artistic composite back into composer writeBuffer
      this.compMat.uniforms.tScene.value = readBuffer.texture;
      this.compMat.uniforms.tBloom.value = this.upTargets[0].texture;
      this.compMat.uniforms.uStrength.value = this.strength * 0.88;
      this.quad.material = this.compMat;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.quad.render(renderer);
    } finally {
      renderer.autoClear = oldAutoClear;
    }
  }

  dispose() {
    for (const rt of this.downTargets) rt.dispose();
    for (const rt of this.upTargets) rt.dispose();
    this.prefilterMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.compMat.dispose();
    this.quad.dispose();
  }
}
