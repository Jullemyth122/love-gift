// Star glints: the soft four-point sparkle a star-filter lens draws on the brightest lights at night (a candle flame,
// a fairy bulb, a firefly at the top of its flash, the moon). Only true highlights are bright enough to make one.
//
// How: the brightest pixels are gathered at a quarter of the screen's size, each is drawn out into a streak along two
// crossed axes (Kawase's light streaks: three short passes per axis, each reaching four times further than the last,
// fading as it goes), and just the streaks are added back over the picture. Eight small passes at quarter size: about
// the cost of one full-screen pass.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const vertexShader = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The brightest pixels, gathered four by four. A firefly's spark is a pixel or two, so the brightest of the block is
 * kept (an average would lose it), and only what's above the threshold, easing in so a glint never pops on.
 * A glint belongs to a point of light: a pixel only throws one when it's far brighter than a ring around it (about
 * 12 screen pixels out), so a bulb, a flame's tip or a firefly sparkles while the moon's whole disc, a lamp's wide
 * halo or a sunlit petal never turn into a cross. */
const BrightShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, texel: { value: new THREE.Vector2() }, threshold: { value: 2 } },
  vertexShader,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 texel; uniform float threshold; varying vec2 vUv;
    float luma(vec3 c) { return max(c.r, max(c.g, c.b)); }
    vec3 brightest(vec3 a, vec3 b) { return luma(a) > luma(b) ? a : b; }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv + texel * vec2(-1.0, -1.0)).rgb;
      c = brightest(c, texture2D(tDiffuse, vUv + texel * vec2(1.0, -1.0)).rgb);
      c = brightest(c, texture2D(tDiffuse, vUv + texel * vec2(-1.0, 1.0)).rgb);
      c = brightest(c, texture2D(tDiffuse, vUv + texel * vec2(1.0, 1.0)).rgb);
      float l = luma(c);
      // The ring: eight samples 12 pixels out. Its brightest sample is what this pixel must stand well above.
      float ring = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853982;
        ring = max(ring, luma(texture2D(tDiffuse, vUv + texel * 12.0 * vec2(cos(a), sin(a))).rgb));
      }
      float point = smoothstep(0.75, 0.4, ring / max(l, 1e-4));
      gl_FragColor = vec4(c * smoothstep(threshold, threshold * 1.8, l) * point / max(l, 1e-4) * min(l, threshold * 3.0), 1.0);
    }`,
};

/** One streak step: four taps each way along the axis, each weaker than the one before (weight attenuation^(reach·i)). */
const StreakShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, dir: { value: new THREE.Vector2() }, reach: { value: 1 }, attenuation: { value: 0.9 } },
  vertexShader,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 dir; uniform float reach, attenuation; varying vec2 vUv;
    void main() {
      vec3 sum = texture2D(tDiffuse, vUv).rgb;
      for (int i = 1; i <= 4; i++) {
        float w = pow(attenuation, reach * float(i));
        sum += (texture2D(tDiffuse, vUv + dir * float(i)).rgb + texture2D(tDiffuse, vUv - dir * float(i)).rgb) * w;
      }
      gl_FragColor = vec4(sum, 1.0);
    }`,
};

/** The picture, with the two streaks added (less the bright point they started from, which is already there). */
const CompositeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null }, tBright: { value: null as THREE.Texture | null },
    tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null },
    strength: { value: 0.5 }, tint: { value: new THREE.Color(1, 0.96, 0.9) },
  },
  vertexShader,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tBright, tA, tB; uniform float strength; uniform vec3 tint; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 bright = texture2D(tBright, vUv).rgb;
      vec3 streaks = max(texture2D(tA, vUv).rgb + texture2D(tB, vUv).rgb - 2.0 * bright, 0.0);
      gl_FragColor = vec4(c.rgb + streaks * strength * tint, c.a);
    }`,
};

export class GlintPass extends Pass {
  /** How bright a pixel must be (in the scene's linear light, before tone mapping) to throw a glint. */
  threshold = 2;
  strength = 0.5;
  /** Turned from the screen's axes, so the star doesn't look drawn with a ruler (radians). */
  angle = 0.32;
  private readonly iterations: number;
  private readonly targets: THREE.WebGLRenderTarget[];
  private readonly bright = new THREE.ShaderMaterial(BrightShader);
  private readonly streak = new THREE.ShaderMaterial(StreakShader);
  private readonly composite = new THREE.ShaderMaterial(CompositeShader);
  private readonly quad = new FullScreenQuad();
  private readonly texel = new THREE.Vector2(1, 1);

  /** `lite` (phones, small GPUs): shorter streaks in two passes per axis instead of three. */
  constructor(lite = false) {
    super();
    this.iterations = lite ? 2 : 3;
    const make = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    // [bright, axis A ping, axis A pong, axis B ping, axis B pong]
    this.targets = [make(), make(), make(), make(), make()];
    for (const m of [this.bright, this.streak, this.composite]) { m.depthTest = false; m.depthWrite = false; }
  }

  setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width / 4)), h = Math.max(1, Math.round(height / 4));
    for (const t of this.targets) t.setSize(w, h);
    this.texel.set(1 / w, 1 / h);
    this.bright.uniforms.texel.value.set(1 / width, 1 / height);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const [brightTarget, a1, a2, b1, b2] = this.targets;
    this.bright.uniforms.tDiffuse.value = readBuffer.texture;
    this.bright.uniforms.threshold.value = this.threshold;
    this.draw(renderer, this.bright, brightTarget);
    const axis = (angle: number, ping: THREE.WebGLRenderTarget, pong: THREE.WebGLRenderTarget) => {
      let source = brightTarget, target = ping;
      for (let n = 0; n < this.iterations; n++) {
        const reach = Math.pow(4, n);
        this.streak.uniforms.tDiffuse.value = source.texture;
        this.streak.uniforms.dir.value.set(Math.cos(angle) * this.texel.x * reach, Math.sin(angle) * this.texel.y * reach);
        this.streak.uniforms.reach.value = reach;
        this.streak.uniforms.attenuation.value = 0.72;
        this.draw(renderer, this.streak, target);
        source = target; target = target === ping ? pong : ping;
      }
      return source;
    };
    const A = axis(this.angle, a1, a2), B = axis(this.angle + Math.PI / 2, b1, b2);
    const u = this.composite.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tBright.value = brightTarget.texture; u.tA.value = A.texture; u.tB.value = B.texture;
    u.strength.value = this.strength;
    this.draw(renderer, this.composite, this.renderToScreen ? null : writeBuffer);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  dispose() {
    for (const t of this.targets) t.dispose();
    this.bright.dispose(); this.streak.dispose(); this.composite.dispose(); this.quad.dispose();
  }
}
