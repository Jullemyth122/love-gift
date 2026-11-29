// Mesh toon: the same world drawn as a cozy, inked storybook painting. Every lit surface keeps its own material (so
// fades, glows and EVE's eyes keep working) and gets a small patch to its shader that, while toon is on, paints it: its
// light flattened into a few soft cel steps, shadows leaning warm instead of grey, the color a little muted and warm,
// and an uneven watercolor wash over it that belongs to the object (so it moves with a swaying petal rather than
// swimming over it). The ink and the paper are added after, by the finishing passes.
import * as THREE from "three";

/**
 * Shared by every patched material. `on` blends between the lifelike look (0) and toon (1); `level` is how bright a
 * fully lit surface is under the current lights, so the steps fall in the same places by day and by night; `gain` is how
 * bright the lit step is drawn (lower at night). Each world sets them right before it draws, so worlds sharing a material
 * (the robot models are loaded once) can still be drawn each their own way.
 */
export const toonUniforms = {
  uToon: { value: 0 },
  uToonLevel: { value: 1 },
  uToonGain: { value: 1 },
  /** What the shadow side of a painted surface is multiplied by: a warm plum, the way a painter shades, never grey. */
  uToonShade: { value: new THREE.Color(0.93, 0.79, 0.84) },
  /** Drawn (1): an illustrator's ink drawing instead of a painting: two flat pastel tones, the shade hatched in ink. */
  uToonSketch: { value: 0 },
  /** The illustrator's ink, for the hatching (linear). */
  uToonInk: { value: new THREE.Color(0.027, 0.025, 0.66) },
  /**
   * Clean (1), inside the pop-up book's toon room: true mesh toon, the light read off a ramp in three hard steps as
   * MeshToonMaterial does (so the flowers match the room's furniture), each step one flat color: no wash, no paper.
   */
  uToonClean: { value: 0 },
};
/** The plum shade of the painted look, and the lavender shade of the drawn one. */
export const TOON_SHADE = { painted: new THREE.Color(0.93, 0.79, 0.84), drawn: new THREE.Color(0.8, 0.79, 0.97) };

const luma = /* glsl */`vec3(0.2126, 0.7152, 0.0722)`;

// Runs after the lights are summed and before glass lets light through: the diffuse light becomes four flat steps
// (shadow, shade, lit, rim-lit) in the light's own color, and shine becomes two crisp highlight steps, so metal ribbons
// and glossy satin still read as shiny.
const chunk = /* glsl */`
  if (uToon > 0.0) {
    float albedoL = max(dot(material.diffuseColor, ${luma}), 1e-4);
    float lightL = dot(totalDiffuse, ${luma}) / albedoL;
    float t = lightL / max(uToonLevel, 1e-3);
    if (uToonClean > 0.0) {
      float aa = clamp(fwidth(t) * 1.5, 0.002, 0.05);
      float cel = 0.47 + 0.30 * smoothstep(0.3 - aa, 0.3 + aa, t) + 0.23 * smoothstep(0.64 - aa, 0.64 + aa, t);
      // The surface's own color, a little brighter like a game's palette, its painted-in detail flattened toward a few tones.
      vec3 hue = max(totalDiffuse / max(lightL, 1e-4), 0.0);
      hue = max(mix(vec3(dot(hue, ${luma})), hue, 1.12), 0.0);
      float hueL = max(dot(hue, ${luma}), 1e-4);
      hue *= mix(hueL, max(floor(hueL * 5.0 + 0.5) / 5.0, hueL * 0.8), 0.65) / hueL;
      totalDiffuse = mix(totalDiffuse, hue * cel * uToonGain, uToon);
      float glint = dot(totalSpecular, ${luma});
      totalSpecular = mix(totalSpecular, vec3(smoothstep(0.3, 0.34, glint) * 0.18 * uToonGain), uToon);
    } else {
    // Steps with soft, brushed edges rather than hard digital ones.
    float band = 0.54 + 0.22 * smoothstep(0.3, 0.42, t) + 0.24 * smoothstep(0.64, 0.78, t) + 0.07 * smoothstep(1.12, 1.3, t);
    // Drawn: just two tones, lit and shaded, the way an illustrator flats a drawing.
    band = mix(band, 0.72 + 0.28 * smoothstep(0.36, 0.5, t) + 0.04 * smoothstep(1.1, 1.3, t), uToonSketch);
    // The surface's paint in the light's color, without the light's strength, so a warm sunset still warms it.
    vec3 tint = totalDiffuse / max(lightL, 1e-4);
    // Watercolor: a broad uneven wash with fine pigment granulation in it, fixed to the object.
    float wash = toonNoise(vToonObj * 5.0) * 0.65 + toonNoise(vToonObj * 23.0) * 0.35;
    tint *= 0.9 + 0.16 * wash;
    // Muted a touch and warmed, like paint rather than light.
    tint = mix(vec3(dot(tint, ${luma})), tint, 0.95) * vec3(1.035, 1.0, 0.95);
    // The shaded side leans warm plum; the lit side keeps its own color.
    vec3 shade = mix(uToonShade, vec3(1.0), smoothstep(0.6, 0.98, band));
    vec3 toonDiffuse = tint * band * shade * uToonGain;
    if (uToonSketch > 0.0) {
      // Pastel: lifted toward the paper's white and a touch less saturated; the shaded side hatched with fine diagonal
      // ink lines, fixed to the page.
      // (Dark lines drawn on a surface, ink on paper, keep their strength; the painting's warmth is cooled back to
      // the cleaner light of a drawing.)
      vec3 pastel = mix(toonDiffuse, vec3(dot(toonDiffuse, ${luma})), 0.1) * vec3(0.975, 0.992, 1.04);
      pastel = mix(pastel, vec3(uToonGain * 0.97), 0.22 * smoothstep(0.04, 0.3, dot(toonDiffuse, ${luma}) / max(uToonGain, 0.05)));
      float across = abs(fract((gl_FragCoord.x - gl_FragCoord.y) / 7.0) - 0.5) * 7.0;
      float hatchLine = 1.0 - smoothstep(0.45, 1.25, across);
      float shaded = 1.0 - smoothstep(0.74, 0.9, band);
      pastel = mix(pastel, uToonInk * uToonGain, hatchLine * shaded * 0.3);
      toonDiffuse = mix(toonDiffuse, pastel, uToonSketch);
    }
    float s = dot(totalSpecular, ${luma});
    float shine = mix(s * 0.55, 0.22, smoothstep(0.16, 0.2, s)) + 0.45 * smoothstep(0.62, 0.68, s);
    vec3 toonSpecular = totalSpecular * (shine / max(s, 1e-4)) * uToonGain;
    totalDiffuse = mix(totalDiffuse, toonDiffuse, uToon);
    totalSpecular = mix(totalSpecular, toonSpecular, uToon);
    }
  }
`;

const HOOK = "#include <transmission_fragment>";
const VERTEX_HOOK = "#include <begin_vertex>";

// Smooth value noise in 3D, for the watercolor wash.
const noise = /* glsl */`
  varying vec3 vToonObj;
  float toonHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float toonNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(toonHash(i), toonHash(i + vec3(1, 0, 0)), f.x), mix(toonHash(i + vec3(0, 1, 0)), toonHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(toonHash(i + vec3(0, 0, 1)), toonHash(i + vec3(1, 0, 1)), f.x), mix(toonHash(i + vec3(0, 1, 1)), toonHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

/** Patches one material for toon, once. Only lit standard and physical surfaces have light to flatten. */
export function toonMaterial(material: THREE.Material) {
  const lit = material as THREE.MeshStandardMaterial;
  if (!lit.isMeshStandardMaterial || material.userData.toon) return;
  material.userData.toon = true;
  // Some surfaces already patch their own shader (grass swaying in the wind): theirs runs first, then this.
  const before = material.onBeforeCompile.bind(material);
  // Its program key as it was (by default three keys a program by its patch's source, which is about to change), so two
  // differently patched materials never share one program.
  const custom = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
  const fixed = material.customProgramCacheKey();
  const key = custom ? material.customProgramCacheKey.bind(material) : () => fixed;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    if (!shader.fragmentShader.includes(HOOK) || !shader.vertexShader.includes(VERTEX_HOOK)) return;
    Object.assign(shader.uniforms, toonUniforms);
    // The wash is painted in the object's own space, before it bends, sways or is placed.
    shader.vertexShader = `varying vec3 vToonObj;\n${shader.vertexShader}`.replace(VERTEX_HOOK, `${VERTEX_HOOK}\nvToonObj = position;`);
    shader.fragmentShader = `uniform float uToon, uToonLevel, uToonGain, uToonSketch, uToonClean; uniform vec3 uToonShade, uToonInk;\n${noise}\n${shader.fragmentShader}`.replace(HOOK, `${chunk}\n${HOOK}`);
  };
  material.customProgramCacheKey = () => `${key()}|toon`;
  material.needsUpdate = true;
}

/** Patches everything under `root` that isn't patched yet: new flowers, petals cloned to fade, models that just loaded. */
export function toonSweep(root: THREE.Object3D) {
  root.traverse(o => {
    const material = (o as THREE.Mesh).material;
    if (!material) return;
    if (Array.isArray(material)) material.forEach(toonMaterial); else toonMaterial(material);
  });
}

const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * Sets the shared steps for one world's lights, right before it draws: how bright full light is, and how bright to
 * paint it. `on` is how far toon has blended in (0–1).
 */
export function toonFrame(on: number, lights: { key: THREE.DirectionalLight; hemi: THREE.HemisphereLight; env: number }, darkest = 0.42) {
  toonUniforms.uToon.value = on;
  if (on <= 0) return;
  // What a surface facing the sun receives: the sun, the sky's fill and the room's soft reflections (Lambert's 1/π).
  const level = (lights.key.intensity * lum(lights.key.color) + lights.hemi.intensity * lum(lights.hemi.color)) / Math.PI + lights.env * 0.55;
  toonUniforms.uToonLevel.value = level;
  // Daylight paints colors at their own brightness; night keeps its dark, but never so dark the inked shapes are lost.
  // (A drawing stays a drawing by night: pastel on paper, only a little dimmer, its night in the colors it's drawn in.)
  toonUniforms.uToonGain.value = THREE.MathUtils.clamp(level / 1.05, darkest, 1.08);
}
