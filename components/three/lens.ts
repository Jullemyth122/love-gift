// The camera's lens: depth of field and sun rays, in linear light before the picture is toned.
//
// Depth comes from the scene's own drawing (`ScenePass`), not from the occlusion pass: that one leaves out everything
// cut out by a texture or kept out of it on purpose (tree leaves, grass blades, a robot's cut-out parts), so those used
// to stay crisp in a soft background, and a blurred tree crown or grass at the horizon kept a hard edge on the sky.
//
// Depth of field, one gather over a golden-angle spiral (after Dennis Gustafsson's single-pass bokeh), per pixel:
//  · A sample in front spreads over this pixel by its own blur, so a soft foreground flower or blade of grass melts
//    over the sharp subject's edge, the way a real lens draws it, instead of being cut off by it.
//  · A sample behind is gathered only within this pixel's own blur, so a sharp subject never takes on the soft
//    background behind it, and a soft foreground's edge turns see-through onto what lies behind.
//  · The sky (nothing drawn there) has no blur of its own (stars, moon and sun stay crisp), but takes the blur of
//    whatever is seen against it, so a hill, a tree crown or a grass tip meets the sky in a soft edge.
// Sun rays: the open sky round the sun, streaked out toward the viewer; whatever stands in front of it (now leaves and
// grass too) blocks its rays.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

const vertexShader = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function quadMaterial(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
  return new THREE.ShaderMaterial({ ...shader, vertexShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
}

/**
 * Draws the scene (into its own multisampled buffer, keeping the depth) and hands the picture on to the effects.
 * The depth is what the lens reads.
 */
export class ScenePass extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  private readonly copy = quadMaterial({
    uniforms: { tDiffuse: { value: null } },
    fragmentShader: /* glsl */`
      precision highp float;
      uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec3 safe = vec3(
          (c.r >= 0.0 && c.r < 60000.0) ? min(c.r, 12.0) : 0.0,
          (c.g >= 0.0 && c.g < 60000.0) ? min(c.g, 12.0) : 0.0,
          (c.b >= 0.0 && c.b < 60000.0) ? min(c.b, 12.0) : 0.0
        );
        gl_FragColor = vec4(safe, 1.0);
      }`,
  });
  private readonly quad = new FullScreenQuad(this.copy);
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  constructor(scene: THREE.Scene, camera: THREE.Camera, samples: number) {
    super();
    this.scene = scene; this.camera = camera;
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(2, 2) });
  }

  get depthTexture() { return this.target.depthTexture!; }

  setSize(width: number, height: number) { this.target.setSize(width, height); }

  render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.setRenderTarget(this.target);
      renderer.clear();
      renderer.render(this.scene, this.camera);
      this.copy.uniforms.tDiffuse.value = this.target.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
      this.quad.render(renderer);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

// Step 1: the picture with each pixel's distance from the camera beside it (negative: open sky), so the gather reads
// both in one look-up. A smoothed edge pixel takes its color from both sides but its depth from one: where that one
// is the sky, the pixel takes the distance of the nearest thing beside it, or each leaf of a soft tree crown would
// keep a crisp, dotted outline against the sky. (A star, with no neighbor drawn, stays sky.)
const PrepShader = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, near: { value: 0.1 }, far: { value: 140 }, texel: { value: new THREE.Vector2(1, 1) } },
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tDepth; uniform float near, far; uniform vec2 texel;
    varying vec2 vUv;
    void main() {
      float d = texture2D(tDepth, vUv).x;
      if (d >= 0.99999) {
        for (int i = 0; i < 8; i++) {
          vec2 o = vec2(i < 3 ? -1.0 : i < 5 ? 0.0 : 1.0, i == 0 || i == 3 || i == 5 ? -1.0 : i == 1 || i == 6 ? 0.0 : 1.0);
          d = min(d, texture2D(tDepth, vUv + o * texel).x);
        }
      }
      float z = d >= 0.99999 ? -1.0 : -perspectiveDepthToViewZ(d, near, far);
      gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, z);
    }`,
};

// Step 2: the gather (see the top of this file), then the sun rays.
const GatherShader = {
  uniforms: {
    tPrep: { value: null }, tDiffuse: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1 },
    focus: { value: 10 }, range: { value: 2 }, blur: { value: 0 }, stride: { value: 1 }, bokehPop: { value: 0 },
    sun: { value: new THREE.Vector2(0.5, 0.5) }, rays: { value: 0 }, sunColor: { value: new THREE.Color() },
  },
  fragmentShader: /* glsl */`
    uniform sampler2D tPrep, tDiffuse; uniform vec2 texel, sun; uniform float aspect, focus, range, blur, stride, bokehPop, rays; uniform vec3 sunColor;
    varying vec2 vUv;
    // How blurred a point at distance z is, in pixels: none within the subject's depth, then growing with how far it lies
    // outside it, relative to its distance (as a lens does), faster in front than behind.
    float blurAt(float z) {
      float off = abs(z - focus) - range;
      return clamp(off / (z * (z < focus ? 0.35 : 0.5)), 0.0, 1.0) * blur;
    }
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec4 here = texture2D(tPrep, vUv);
      vec3 col = here.rgb;
      if (blur > 0.5) {
        bool open = here.a < 0.0;
        float z0 = open ? 1e6 : here.a;
        float own = open ? 0.0 : blurAt(z0);
        vec3 sum = col; float total = 1.0;
        float r = stride, angle = 0.0;
        for (int i = 0; i < 56; i++) {
          if (r > blur + 0.5) break;
          vec2 tapUv = clamp(vUv + vec2(cos(angle), sin(angle)) * r * texel, 0.001, 0.999);
          // Read exact depth from nearest-filtered tPrep (zero bleed), and color from bilinear tDiffuse (zero shimmer/flicker!)
          float tapZ = texture2D(tPrep, tapUv).a;
          vec3 tapCol = texture2D(tDiffuse, tapUv).rgb;
          float z = tapZ < 0.0 ? 1e6 : tapZ;
          // In front: spreads by its own blur. Behind: gathered within this pixel's blur only.
          float reach = z > z0 * 1.01 ? own : (tapZ < 0.0 ? 0.0 : blurAt(z));
          float m = smoothstep(r - 0.65, r + 0.65, reach);
          // Cinema aperture bokeh pop: softly compressed so individual moving blades/highlights never sparkle-flicker!
          float tapLum = dot(tapCol, vec3(0.2126, 0.7152, 0.0722));
          float hl = bokehPop > 0.0 ? 1.0 + bokehPop * 1.35 * smoothstep(0.58, 1.48, tapLum) * m : 1.0;
          sum += mix(sum / total, tapCol, m) * hl; total += hl;
          angle += 2.39996323; r += stride / r;
        }
        col = sum / total;
      }
      if (rays > 0.0) {
        // GPU Gems 3 volumetric crepuscular light scattering with IGN dithering (zero banding) and true foreground occlusion:
        // solid objects (petals, stems, trees, grass) block the light and cast real volumetric shafts behind them!
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        const int STEPS = 40;
        vec2 toSun = sun - vUv;
        float toLen = length(toSun);
        vec2 marchVec = toLen > 1.15 ? toSun * (1.15 / toLen) : toSun;
        vec2 delta = marchVec * (0.94 / float(STEPS));
        vec2 uv = vUv + delta * ign;
        float light = 0.0, decay = 1.0;
        for (int i = 0; i < STEPS; i++) {
          uv += delta;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          float sky = texture2D(tPrep, uv).a < 0.0 ? 1.0 : 0.0;
          vec2 off = (uv - sun) * vec2(aspect, 1.0);
          float rf = exp(-length(off) * 2.15);
          light += sky * rf * decay;
          decay *= 0.962;
        }
        // Volumetric foreground attenuation: open sky & distant misty hills receive full rays, while close solid foreground
        // geometry (e.g. a rose directly in front of the sun) blocks the shafts and only catches delicate atmospheric air-wrap!
        float hereZ = here.a;
        float airWrap = hereZ < 0.0 ? 1.0 : mix(0.10, 0.78, smoothstep(2.0, 22.0, hereZ));
        col += sunColor * (light / float(STEPS)) * rays * 1.15 * airWrap;
      }
      gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(12.0)), 1.0);
    }`,
};

/** Depth of field and sun rays, reading the depth `ScenePass` kept. */
export class LensPass extends Pass {
  /** Where the camera focuses, and how deep the sharp zone round it is (scene units). */
  focus = 10;
  range = 2;
  /** The sun's place on screen (0…1), or null when it's not ahead; its color; how strong its rays are. */
  sun: THREE.Vector2 | null = null;
  readonly sunColor = new THREE.Color();
  rays = 0;
  /** False: no blur at all (the sun rays still show). */
  blurOn = true;
  /** Aperture multiplier (>1 gives shallow telephoto cinema bokeh) and highlight disc boost. */
  aperture = 1;
  bokehPop = 0;
  private readonly prep = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly prepMaterial = quadMaterial(PrepShader);
  private readonly gather = quadMaterial(GatherShader);
  private readonly quad = new FullScreenQuad();
  private height = 1;
  private readonly depth: THREE.DepthTexture;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(depth: THREE.DepthTexture, camera: THREE.PerspectiveCamera) {
    super();
    this.depth = depth; this.camera = camera;
    this.prep.texture.minFilter = this.prep.texture.magFilter = THREE.NearestFilter;
  }

  setSize(width: number, height: number) {
    this.prep.setSize(width, height);
    this.height = height;
    this.gather.uniforms.texel.value.set(1 / width, 1 / height);
    this.prepMaterial.uniforms.texel.value.set(1 / width, 1 / height);
    this.gather.uniforms.aspect.value = width / height;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const p = this.prepMaterial.uniforms;
    p.tDiffuse.value = readBuffer.texture; p.tDepth.value = this.depth;
    p.near.value = this.camera.near; p.far.value = this.camera.far;
    this.draw(renderer, this.prepMaterial, this.prep);

    const u = this.gather.uniforms;
    u.tPrep.value = this.prep.texture; u.tDiffuse.value = readBuffer.texture;
    u.focus.value = this.focus; u.range.value = this.range;
    // Smooth 4K-safe telephoto bokeh (56-tap golden-angle spiral with scaled stride keeps 60fps on high-DPI displays!)
    const blur = this.blurOn ? Math.min(12.5, (this.height / 110) * this.aperture) : 0;
    u.blur.value = blur;
    u.stride.value = Math.max(0.55, (blur * blur) / 108);
    u.bokehPop.value = this.bokehPop;
    u.rays.value = this.sun ? this.rays : 0;
    if (this.sun) u.sun.value.copy(this.sun);
    u.sunColor.value.copy(this.sunColor);
    this.draw(renderer, this.gather, this.renderToScreen ? null : writeBuffer);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  dispose() { this.prep.dispose(); this.prepMaterial.dispose(); this.gather.dispose(); this.quad.dispose(); }
}
