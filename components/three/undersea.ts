// Under the sea: below the surface of clear, sunlit water. Light comes down through the waves as a moving net of
// caustics (cells of light, drawn on the graphics card) over the sand, the rocks, the fish and the flowers, and as soft
// shafts slanting down through the water; the surface shimmers overhead. Schools of fish in aqua, turquoise and cobalt
// (a few of clear glass) swim slow loops round the middle, bubbles rise in strings from the seabed, seagrass and kelp
// sway in the current, and specks drift in the light. Everything here is built from code.
//
// The sea itself (sand, surface, light, plants, fish, bubbles) is a place: it stands still while the gift grows in, and
// turns with the scene. In floor space: y = 0 is the sand under the gift, +z toward the viewer.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toneFor, type ColorName, type FlowerSpec, type Sky } from "@/lib/flower-spec";
import { random } from "./flora";
import type { SkyLook } from "./environment";
import type { SurroundingsSet } from "./surroundings";
import type { Arrangement } from "./arrangements";

/* ---------- The water's color, by the time of day above it ---------- */
/**
 * The water seen all round (the sky dome becomes it): pale and bright toward the surface, clear turquoise level with
 * the eye, a deeper blue below. Light and clear by day, so everything in it reads a long way off.
 */
const waters: Record<Sky, SkyLook> = {
  day: { top: "#b4f2fb", horizon: "#35b6d2", bottom: "#127a9a", glow: "#f2feff", glowDir: [0.28, 0.93, -0.22], glowSize: 0.18, stars: 0, haze: 0.38 },
  dawn: { top: "#ffe3dc", horizon: "#45aecb", bottom: "#17739a", glow: "#fff0ea", glowDir: [0.3, 0.9, -0.3], glowSize: 0.2, stars: 0, haze: 0.38 },
  sunset: { top: "#ffd9b0", horizon: "#3a9fb8", bottom: "#135f80", glow: "#ffd9a8", glowDir: [-0.3, 0.88, -0.36], glowSize: 0.24, stars: 0, haze: 0.4 },
  night: { top: "#5d88bf", horizon: "#15507e", bottom: "#0a2a4c", glow: "#e3ecff", glowDir: [0.25, 0.92, -0.3], glowSize: 0.14, stars: 0, haze: 0.36 },
};
export const seaSky = (sky: Sky): SkyLook => waters[sky];
/** The sand, for the light thrown back up from below. */
export const SAND = "#cdb68a";

/* ---------- The light through the waves, shared by everything lit down here ---------- */
/**
 * One clock and one frame for every surface the caustics fall on: `frame` takes a world position into the sea's own
 * floor space (it turns with the scene), `sun` is how far the light slants per unit of depth, `top` the surface's height.
 */
export const seaUniforms = {
  uSeaTime: { value: 0 },
  uSeaFrame: { value: new THREE.Matrix4() },
  uSeaSun: { value: new THREE.Vector2(-0.18, 0.12) },
  uSeaTop: { value: 4.2 },
  uSeaTint: { value: new THREE.Color("#fffbe8") },
  uSeaStrength: { value: 1 },
};

/** Cells of light, the way waves focus sunlight on the bottom: the bright edges between moving cells. */
const CAUSTIC_GLSL = /* glsl */`
  vec2 seaHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float seaCells(vec2 p, float t) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), o = seaHash(i + g);
      o = 0.5 + 0.42 * sin(t + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return sqrt(d2) - sqrt(d1);
  }
  float seaCaustic(vec2 p, float t) {
    p += 0.24 * vec2(sin(p.y * 1.9 + t * 0.7), sin(p.x * 1.7 - t * 0.6));
    p += 0.08 * vec2(sin(p.y * 4.7 - t * 1.1), sin(p.x * 5.1 + t * 0.9));
    float a = seaCells(p, t * 0.8), b = seaCells(p * 1.37 + vec2(5.2, 1.3), t * 0.62 + 2.0);
    float ca = 1.0 - smoothstep(0.0, 0.13, a), cb = 1.0 - smoothstep(0.0, 0.1, b);
    return 1.25 * (ca * ca * ca) + 0.7 * (cb * cb * cb);
  }
`;
const SEA_VERTEX_PARS = /* glsl */`uniform mat4 uSeaFrame;\nvarying vec3 vSeaPos;\n`;
/** After the vertex is placed: where it is in the sea's floor space. */
const SEA_VERTEX = /* glsl */`
  {
    vec4 seaP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      seaP = instanceMatrix * seaP;
    #endif
    vSeaPos = (uSeaFrame * modelMatrix * seaP).xyz;
  }`;
const SEA_FRAGMENT_PARS = /* glsl */`uniform float uSeaTime, uSeaTop, uSeaStrength; uniform vec2 uSeaSun; uniform vec3 uSeaTint; varying vec3 vSeaPos;\n${CAUSTIC_GLSL}`;
/**
 * The caustics land as light on the surface: strongest on what faces up, a little on the sides, none underneath. With
 * `split`, each color is focused a hair apart, as real caustics fringe into rainbows at their edges.
 */
const seaLight = (scale: number, split: boolean) => /* glsl */`
  {
    vec3 seaUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float seaFacing = clamp(dot(normal, seaUp) * 0.75 + 0.25, 0.0, 1.0);
    vec2 seaQ = (vSeaPos.xz + uSeaSun * (uSeaTop - vSeaPos.y)) * ${scale.toFixed(3)};
    float seaT = uSeaTime * 0.55;
    ${split
      ? "vec3 seaC = vec3(seaCaustic(seaQ + vec2(0.035, 0.0), seaT), seaCaustic(seaQ, seaT), seaCaustic(seaQ - vec2(0.035, 0.0), seaT));"
      : "vec3 seaC = vec3(seaCaustic(seaQ, seaT));"}
    // (None in a shadow: what stands in the sunlight's way blocks the caustics too.)
    float seaShade = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      seaShade = receiveShadow ? getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
    #endif
    reflectedLight.directDiffuse += diffuseColor.rgb * uSeaTint * seaC * seaFacing * uSeaStrength * seaShade;
  }`;

/**
 * Lets the light through the waves fall on a lit material, after whatever else it does to its shader (a petal's
 * glow, grass swaying). Its program is keyed apart from the plain one's.
 */
export function drenchMaterial(material: THREE.Material, o: { scale?: number; split?: boolean } = {}) {
  const lit = material as THREE.MeshStandardMaterial;
  if (!lit.isMeshStandardMaterial || material.userData.sea) return;
  material.userData.sea = true;
  const before = material.onBeforeCompile.bind(material);
  const custom = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
  const fixed = material.customProgramCacheKey();
  const key = custom ? material.customProgramCacheKey.bind(material) : () => fixed;
  const scale = o.scale ?? 1.9, split = !!o.split;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    if (!shader.fragmentShader.includes("#include <lights_fragment_end>") || !shader.vertexShader.includes("#include <worldpos_vertex>")) return;
    Object.assign(shader.uniforms, seaUniforms);
    shader.vertexShader = SEA_VERTEX_PARS + shader.vertexShader.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\n${SEA_VERTEX}`);
    shader.fragmentShader = SEA_FRAGMENT_PARS + shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${seaLight(scale, split)}`);
  };
  material.customProgramCacheKey = () => `${key()}|sea${scale}${split ? "s" : ""}`;
  material.needsUpdate = true;
}

/**
 * The light through the waves on everything under `root` (the flowers set down on the sand): each lit material is
 * copied once for this scene, so the same flowers elsewhere stay dry.
 */
export function drench(root: THREE.Object3D) {
  const copies = new Map<THREE.Material, THREE.Material>();
  const wet = (m: THREE.Material) => {
    if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m;
    let copy = copies.get(m);
    if (!copy) {
      copy = m.clone();
      // (A copy doesn't carry the original's own shader patch: it runs the original's, then the light.)
      copy.onBeforeCompile = m.onBeforeCompile;
      copy.customProgramCacheKey = m.customProgramCacheKey;
      copy.userData = { ...m.userData, seaCopy: true };
      delete copy.userData.shared;
      drenchMaterial(copy);
      copies.set(m, copy);
    }
    return copy;
  };
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(wet) : wet(mesh.material);
  });
  // (The dry originals are let go with the scene: the copies share their pictures.)
  root.userData.dryMaterials = [...copies.keys()];
}

/* ---------- Small helpers ---------- */
const smoothstep = THREE.MathUtils.smoothstep;
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Smooth value noise (0…1) on the plane, seeded. */
function noise2(seed: number) {
  const hash = (x: number, z: number) => { const h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453; return h - Math.floor(h); };
  return (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
/** Smooth value noise in space (0…1), seeded, and a few octaves of it. */
function noise3(seed: number) {
  const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 269.5 + z * 113.5 + seed * 74.7) * 43758.5453; return h - Math.floor(h); };
  const one = (x: number, y: number, z: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    return lerp(
      lerp(lerp(hash(ix, iy, iz), hash(ix + 1, iy, iz), u), lerp(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), u), v),
      lerp(lerp(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), u), lerp(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), u), v), w);
  };
  return (x: number, y: number, z: number, octaves = 4) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let i = 0; i < octaves; i++) { sum += amp * one(x, y, z); norm += amp; x = x * 2.07 + 5.3; y = y * 2.07 + 1.7; z = z * 2.07 + 9.2; amp *= 0.5; }
    return sum / norm;
  };
}

/**
 * A sea boulder `w` wide, `h` tall and `d` deep: lumpy and faceted where it has broken, worn smooth elsewhere, with dark
 * cracks and hollows, grey-brown stone furred green with algae on top and spotted with pink coralline crust.
 */
function boulder(w: number, h: number, d: number, seed: number, night: boolean) {
  const n = noise3(seed);
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 5).deleteAttribute("normal").deleteAttribute("uv"));
  const p = g.attributes.position, hollow = new Float32Array(p.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const big = n(v.x * 1.1, v.y * 1.1, v.z * 1.1, 3), fine = n(v.x * 3.6 + 9, v.y * 3.6, v.z * 3.6, 3);
    // Broken faces: the big lumps quantized a little, so it has flats and edges rather than a pillow's curve.
    const lump = big + (Math.round(big * 5) / 5 - big) * 0.45;
    const r = 0.72 + lump * 0.55 + (fine - 0.5) * 0.12;
    hollow[i] = fine;
    v.multiplyScalar(r);
    // (Sitting flat on the sand underneath.)
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.3;
    p.setXYZ(i, v.x * w, v.y * h, v.z * d);
  }
  g.computeVertexNormals();
  const normal = g.attributes.normal, colors = new Float32Array(p.count * 3), c = new THREE.Color();
  const stoneA = new THREE.Color("#8a857a"), stoneB = new THREE.Color("#5c564d"), crack = new THREE.Color("#2f2b27");
  const algae = new THREE.Color(night ? "#36574a" : "#5f8a45"), crust = new THREE.Color(night ? "#6a5a66" : "#b98a90");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w, y = p.getY(i) / h, z = p.getZ(i) / d;
    const m = n(x * 3 + 2, y * 3, z * 3, 3), spot = n(x * 5.5 + 7, y * 5.5, z * 5.5 + 3, 2);
    c.copy(stoneA).lerp(stoneB, THREE.MathUtils.clamp(m * 1.3 - 0.2, 0, 1));
    c.lerp(crack, smoothstep(0.42 - hollow[i], 0, 0.2) * 0.7);
    c.lerp(algae, smoothstep(normal.getY(i), 0.25, 0.85) * smoothstep(m, 0.3, 0.6) * 0.85);
    c.lerp(crust, smoothstep(spot, 0.66, 0.72) * 0.55);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/* ---------- The fish: Quaternius's Animated Fish Pack (CC0), with eyes added (blender/fish/fish_eyes.py) ---------- */
export type FishKind = "tang" | "snapper" | "clownfish";
const fishFiles: Record<FishKind, string> = { tang: "/models/fish/tang.v1.glb", snapper: "/models/fish/snapper.v1.glb", clownfish: "/models/fish/clownfish.v1.glb" };
/** Each model's own colors (baked from its materials, linear), by the part of the fish they paint. */
const fishRegions: Record<FishKind, Record<string, [number, number, number]>> = {
  snapper: { bottom: [0.6846, 0.8, 0.7279], top: [0.8, 0.3587, 0.2407], fins: [0.8, 0.656, 0.4017] },
  tang: { front: [0.2323, 0.492, 1.0], fins: [0.723, 0.6816, 0.3823], body: [0.0743, 0.1136, 0.8] },
  clownfish: { body: [0.8, 0.1362, 0.0186], stripes: [0.8, 0.758, 0.6398], outline: [0.047, 0.047, 0.047] },
};
type FishModel = { scene: THREE.Object3D; mesh: THREE.SkinnedMesh; clip: THREE.AnimationClip; length: number; middle: THREE.Vector3 };
const fishModels = new Map<FishKind, Promise<FishModel>>();
/** One fish model, loaded once and kept (nose toward +z, its Swim clip). */
function loadFish(kind: FishKind) {
  let found = fishModels.get(kind);
  if (!found) {
    found = (async () => {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const gltf = await new GLTFLoader().loadAsync(fishFiles[kind]);
      let mesh: THREE.SkinnedMesh | undefined;
      gltf.scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
      if (!mesh) throw new Error(`no fish in ${fishFiles[kind]}`);
      mesh.geometry.userData.cached = true; // (shared by every fish of this kind, in every scene)
      const box = new THREE.Box3().setFromObject(gltf.scene);
      return { scene: gltf.scene, mesh, clip: gltf.animations[0], length: box.max.z - box.min.z, middle: box.getCenter(new THREE.Vector3()) };
    })();
    found.catch(() => fishModels.delete(kind));
    fishModels.set(kind, found);
  }
  return found;
}
export type SwimmingFish = { object: THREE.Object3D; swim(dt: number, pace: number): void };
export type FishLook = { kind: FishKind; colors: Partial<Record<string, string>>; glass?: boolean };

/** A copy of a fish's shape with its parts repainted: each part's own color swapped for the one given. */
function repaint(geometry: THREE.BufferGeometry, kind: FishKind, colors: Partial<Record<string, string>>) {
  const copy = geometry.clone();
  copy.userData = {};
  const attr = copy.attributes.color;
  if (!attr) return copy;
  const regions = fishRegions[kind];
  const swaps = Object.entries(colors).flatMap(([part, hex]) => regions[part] && hex ? [{ from: regions[part], to: new THREE.Color(hex) }] : []);
  for (let i = 0; i < attr.count; i++) {
    const r = attr.getX(i), g = attr.getY(i), b = attr.getZ(i);
    for (const s of swaps) if (Math.abs(r - s.from[0]) + Math.abs(g - s.from[1]) + Math.abs(b - s.from[2]) < 0.03) { attr.setXYZ(i, s.to.r, s.to.g, s.to.b); break; }
  }
  return copy;
}

/**
 * Every look of fish a scene needs, ready to make swimming fish from: each its own posable copy of the model (its own
 * skeleton and swim), sharing the shape and material of its look. Flat-shaded, as the artist made them, a little glossy;
 * the glass ones clear.
 */
export async function fishKit(looks: Record<string, FishLook>) {
  const kinds = [...new Set(Object.values(looks).map(l => l.kind))];
  const [models, { clone }] = await Promise.all([Promise.all(kinds.map(loadFish)), import("three/examples/jsm/utils/SkeletonUtils.js")]);
  const byKind = new Map(kinds.map((k, i) => [k, models[i]]));
  const own: { dispose(): void }[] = [];
  const painted = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; model: FishModel; glass: boolean }>();
  for (const [name, look] of Object.entries(looks)) {
    const model = byKind.get(look.kind)!;
    const geometry = Object.keys(look.colors).length ? repaint(model.mesh.geometry, look.kind, look.colors) : model.mesh.geometry;
    if (geometry !== model.mesh.geometry) own.push(geometry);
    const material = look.glass
      ? new THREE.MeshPhysicalMaterial({ vertexColors: true, flatShading: true, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.6 })
      : new THREE.MeshPhysicalMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.3, sheen: 0.2, sheenRoughness: 0.5, sheenColor: new THREE.Color("#d6f8ff") });
    drenchMaterial(material);
    own.push(material);
    painted.set(name, { geometry, material, model, glass: !!look.glass });
  }
  return {
    /** A fish of this look, `length` long, its middle at its origin, nose toward +z. */
    make(look: string, length: number, rnd: () => number): SwimmingFish {
      const p = painted.get(look)!;
      const body = clone(p.model.scene);
      body.traverse(o => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        m.geometry = p.geometry; m.material = p.material;
        m.castShadow = !p.glass; m.receiveShadow = false; m.frustumCulled = false;
        m.userData.noAO = true;
        if (p.glass) m.renderOrder = 21;
      });
      body.position.copy(p.model.middle).negate();
      const object = new THREE.Group();
      object.add(body);
      object.scale.setScalar(length / p.model.length);
      const mixer = new THREE.AnimationMixer(body);
      const action = mixer.clipAction(p.model.clip);
      action.play();
      action.time = rnd() * p.model.clip.duration;
      mixer.update(0);
      let beat = 1;
      return {
        object,
        // An easy beat cruising, quicker as it hurries (pace: body lengths a second).
        swim(dt, pace) { beat += ((0.7 + Math.min(pace, 3) * 0.3) - beat) * Math.min(1, dt * 2); mixer.update(dt * beat); },
      };
    },
    dispose() { for (const d of own) d.dispose(); },
  };
}

/** Fish asked for in a color ("pink fish"): a lighter and a deeper shade of it, for their parts. */
const tintedFish: Record<Exclude<ColorName, "blue">, { light: string[]; deep: string[] }> = {
  red: { light: ["#ff9a9a", "#ff7f86"], deep: ["#e04450", "#c9283c"] },
  pink: { light: ["#ffc6dc", "#ffb0cc"], deep: ["#f2709f", "#e0568c"] },
  white: { light: ["#f6fafc", "#e9f1f6"], deep: ["#d3e0ea", "#c3d4e2"] },
  lavender: { light: ["#e2d4ff", "#d0bcff"], deep: ["#9e82e6", "#8468d4"] },
  yellow: { light: ["#fff0a0", "#ffe27a"], deep: ["#f5c232", "#eaa91e"] },
  orange: { light: ["#ffc89a", "#ffb27a"], deep: ["#f5832e", "#e86a1c"] },
};

type School = {
  /** The loop its middle swims: an ellipse round the middle, rising and falling as it goes. */
  rx: number; rz: number; cz: number; y0: number; ay: number; speed: number; start: number; dir: 1 | -1;
  /** Each fish's place in it (ahead, across, up), how long it is, and which mesh draws it. */
  fish: { ahead: number; across: number; up: number; length: number; kind: FishKind; look: string; wander: number }[];
};

/** The school's middle at time t: where it is, along its loop. */
function schoolAt(s: School, t: number, out: THREE.Vector3) {
  const a = s.start + s.dir * s.speed * t;
  return out.set(s.rx * Math.sin(a), s.y0 + s.ay * Math.cos(a) + 0.1 * Math.sin(a * 2.3 + s.start), s.cz + s.rz * Math.cos(a));
}

/**
 * Places in a school, loose but never touching: each a fish-length and a bit ahead of the next, or a body-width beside it,
 * or a body's height (`tall`, as a share of its length: a tang is deep, fins and all) and a bit above it.
 */
function schoolPlaces(count: number, length: number, rnd: () => number, room: { ahead: number; across: number; up: number }, tall = 0.5) {
  const places: { ahead: number; across: number; up: number }[] = [];
  for (let guard = 0; places.length < count && guard < 4000; guard++) {
    const p = { ahead: (rnd() * 2 - 1) * room.ahead, across: (rnd() * 2 - 1) * room.across, up: (rnd() * 2 - 1) * room.up };
    if ((p.ahead / room.ahead) ** 2 + (p.across / room.across) ** 2 + (p.up / room.up) ** 2 > 1) continue;
    const clear = places.every(q => ((p.ahead - q.ahead) / (length * 1.25)) ** 2 + ((p.across - q.across) / (length * 0.62)) ** 2 + ((p.up - q.up) / (length * (tall + 0.25))) ** 2 > 1);
    if (clear) places.push(p);
  }
  return places;
}

/* ---------- The sea ---------- */
export type SeaOptions = {
  sky: Sky; seed: number; lite: boolean;
  /** How far the gift in the middle reaches, and how tall it stands: the fish swim round it, the plants keep clear. */
  clear: number; top: number;
  /** The fish's color, when one was asked for. */
  fish?: ColorName;
};

/**
 * How high the surface is over the sand, for a gift `top` tall: well above the fish, near enough that it shimmers in
 * the top of the picture.
 */
export const surfaceFor = (top: number) => Math.max(3.9, top + 2.1);

export function undersea(o: SeaOptions): SurroundingsSet & { dispose(): void } {
  const object = new THREE.Group();
  const look = waters[o.sky];
  const rnd = random(o.seed + 913);
  const H = surfaceFor(o.top);
  const clear = Math.max(o.clear, 0.6);
  const night = o.sky === "night";
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { own.push(x); return x; };

  // The light slants the way the key light falls (from up front and to one side): the caustics, the shafts and the sun.
  const sunDir = new THREE.Vector3(...look.glowDir).normalize();
  seaUniforms.uSeaSun.value.set(-sunDir.x / sunDir.y, -sunDir.z / sunDir.y).multiplyScalar(0.6);
  seaUniforms.uSeaTop.value = H;
  seaUniforms.uSeaTint.value.set(night ? "#9fb8ff" : o.sky === "sunset" ? "#ffd9a8" : "#fffbe6");
  seaUniforms.uSeaStrength.value = night ? 0.55 : o.sky === "day" ? 0.9 : 0.75;

  /* The sand: flat round the gift, in gentle dunes beyond, rippled close up, with a grain of light and dark specks. */
  const land = noise2(o.seed + 3);
  const sandGeo = new THREE.PlaneGeometry(110, 110, o.lite ? 110 : 190, o.lite ? 110 : 190).rotateX(-Math.PI / 2);
  {
    const p = sandGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      const lift = smoothstep(r, clear + 1.4, clear + 9);
      const dunes = (land(x * 0.11, z * 0.11) - 0.45) * 1.1 + (land(x * 0.33 + 7, z * 0.33) - 0.5) * 0.25;
      p.setY(i, lift * dunes - smoothstep(r, 26, 50) * 2.5);
    }
    sandGeo.computeVertexNormals();
  }
  // (By night the sand takes the water's dark blue: only the moonlight's net of light stays pale on it.)
  const sandMat = keep(new THREE.MeshStandardMaterial({ color: night ? new THREE.Color(SAND).lerp(new THREE.Color("#1d3a62"), 0.62) : SAND, roughness: 1, metalness: 0 }));
  sandMat.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec3 vSandPos;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSandPos = position;");
    shader.fragmentShader = `varying vec3 vSandPos;
      float sandHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float sandNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(sandHash(i), sandHash(i + vec2(1, 0)), f.x), mix(sandHash(i + vec2(0, 1)), sandHash(i + vec2(1, 1)), f.x), f.y); }
      ${shader.fragmentShader}`
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        {
          vec2 sp = vSandPos.xz;
          float n = sandNoise(sp * 0.7) * 0.6 + sandNoise(sp * 2.3) * 0.4;
          float speck = step(0.93, sandHash(floor(sp * 70.0)));
          diffuseColor.rgb *= 0.9 + n * 0.16 - speck * 0.12;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.94), sandNoise(sp * 0.18));
        }`)
      .replace("#include <normal_fragment_maps>", /* glsl */`#include <normal_fragment_maps>
        {
          // Ripples the current left in the sand: long, wavering ridges, softer far off.
          vec2 sp = vSandPos.xz;
          float warp = sandNoise(sp * 0.35) * 5.0 + sandNoise(sp * 1.1) * 1.2;
          float ridge = sin(sp.x * 6.5 + sp.y * 2.2 + warp * 2.0);
          float bumpH = (ridge * 0.5 + 0.5) * 0.02 + sandNoise(sp * 9.0) * 0.006;
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float dhx = dFdx(bumpH), dhy = dFdy(bumpH);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          float fade = 1.0 - smoothstep(6.0, 22.0, length(vViewPosition));
          normal = normalize(abs(det) * normal - grad * 1.4 * fade);
        }`);
  };
  sandMat.customProgramCacheKey = () => "seasand";
  drenchMaterial(sandMat, { scale: 1.9, split: !o.lite });
  const sand = new THREE.Mesh(keep(sandGeo), sandMat);
  sand.receiveShadow = true;
  sand.userData.quietInk = true;
  object.add(sand);

  /* The surface overhead, seen from below: bright where it opens to the sky, silvery beyond, glinting as it moves. */
  const surfaceMat = keep(new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(look.top) }, uHorizon: { value: new THREE.Color(look.horizon) },
      uBright: { value: new THREE.Color(night ? "#c9dcff" : o.sky === "sunset" ? "#fff0d8" : "#f4ffff") },
      uHaze: { value: new THREE.Color(look.horizon).lerp(new THREE.Color(look.bottom), look.haze ?? 0.3) },
      uTime: seaUniforms.uSeaTime,
    },
    vertexShader: /* glsl */`varying vec3 vWorld, vLocal; void main() { vLocal = position; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uHorizon, uBright, uHaze; uniform float uTime; varying vec3 vWorld, vLocal;
      ${CAUSTIC_GLSL}
      void main() {
        vec3 v = normalize(vWorld - cameraPosition);
        float h = max(v.y, 0.0);
        // What the water itself shows that way (as the sky dome does), for the far surface to melt into.
        vec3 water = mix(uHaze, mix(uHorizon, uTop, pow(clamp(h * 1.6, 1e-4, 1.0), 0.6)), smoothstep(0.0, 0.09, h));
        vec2 p = vLocal.xz;
        float swell = sin(p.x * 0.8 + uTime * 0.7) * 0.5 + sin(p.y * 0.65 - uTime * 0.55 + p.x * 0.3) * 0.5;
        // Straight up, the sky shows through (a bright window); further out the surface mirrors the water below.
        float window = smoothstep(0.6, 0.82, h + swell * 0.05);
        vec3 col = mix(water * 1.05, uBright, window);
        float glint = seaCaustic(p * 0.32, uTime * 0.5);
        col += uBright * glint * (0.5 + 0.4 * window);
        float d = length(vWorld - cameraPosition);
        col = mix(col, water, smoothstep(7.0, 36.0, d));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  const surface = new THREE.Mesh(keep(new THREE.PlaneGeometry(260, 260).rotateX(Math.PI / 2)), surfaceMat);
  surface.position.y = H;
  surface.renderOrder = -0.5;
  surface.userData.noAO = true; surface.userData.noInk = true;
  object.add(surface);

  /* Shafts of light, slanting down through the water: the same cells of light, carried down along the sun's slant. */
  const box = { min: new THREE.Vector3(-16, 0, -20), max: new THREE.Vector3(16, H, 6) };
  const camLocal = new THREE.Vector3();
  const raysMat = keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, transparent: true, blending: THREE.AdditiveBlending, fog: false,
    uniforms: {
      uCam: { value: camLocal }, uMin: { value: box.min }, uMax: { value: box.max }, uTime: seaUniforms.uSeaTime, uSun: seaUniforms.uSeaSun,
      uTopY: { value: H }, uColor: { value: new THREE.Color(night ? "#5d7bb8" : o.sky === "sunset" ? "#ffd2a0" : "#dffcff") },
      uStrength: { value: night ? 0.04 : o.sky === "day" ? 0.11 : 0.08 },
    },
    defines: { STEPS: o.lite ? 6 : 26 },
    vertexShader: /* glsl */`varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCam, uMin, uMax, uColor; uniform vec2 uSun; uniform float uTime, uTopY, uStrength; varying vec3 vLocal;
      float rHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(rHash(i), rHash(i + vec2(1, 0)), f.x), mix(rHash(i + vec2(0, 1)), rHash(i + vec2(1, 1)), f.x), f.y); }
      vec2 cHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // Soft cells: bright along the edges between slowly moving cells, blurred (the shafts are the caustics, out of focus).
      float cells(vec2 p, float t) {
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y)), o = cHash(i + g);
          o = 0.5 + 0.4 * sin(t + 6.2831 * o);
          vec2 r = g + o - f; float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return sqrt(d2) - sqrt(d1);
      }
      void main() {
        vec3 ro = uCam, rd = normalize(vLocal - uCam);
        vec3 safeRd = vec3(
          abs(rd.x) < 1e-5 ? 1e-5 : rd.x,
          abs(rd.y) < 1e-5 ? 1e-5 : rd.y,
          abs(rd.z) < 1e-5 ? 1e-5 : rd.z
        );
        vec3 inv = 1.0 / safeRd;
        vec3 t0 = (uMin - ro) * inv, t1 = (uMax - ro) * inv;
        vec3 tn = min(t0, t1), tf = max(t0, t1);
        float near = max(max(max(tn.x, tn.y), tn.z), 0.0);
        float far = min(min(tf.x, tf.y), tf.z);
        // (They end at the sand.)
        if (rd.y < -1e-5) far = min(far, (0.0 - ro.y) / rd.y);
        near = max(near, 2.0); far = min(far, near + 20.0);
        if (far <= near) discard;
        float len = far - near, stepLen = len / float(STEPS);
        float jitter = rHash(gl_FragCoord.xy);
        float sum = 0.0;
        for (int i = 0; i < STEPS; i++) {
          float tt = near + (float(i) + jitter) * stepLen;
          vec3 p = ro + rd * tt;
          vec2 q = (p.xz + uSun * (uTopY - p.y)) * 0.24;
          float e = cells(q, uTime * 0.22);
          float sh = 1.0 - smoothstep(0.0, 0.3, e);
          float shaft = (sh * sh * sh) * (0.4 + 0.6 * rNoise(q * 0.7 + uTime * 0.04));
          // Brighter toward the surface, fading into the distance.
          float w = mix(0.2, 1.0, smoothstep(0.0, uTopY, p.y)) * exp(-tt * 0.05);
          sum += shaft * w;
        }
        gl_FragColor = vec4(uColor * sum * stepLen * uStrength, 1.0);
      }`,
  }));
  const rays = new THREE.Mesh(keep(new THREE.BoxGeometry(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)
    .translate((box.max.x + box.min.x) / 2, (box.max.y + box.min.y) / 2, (box.max.z + box.min.z) / 2)), raysMat);
  rays.renderOrder = 40; rays.frustumCulled = false;
  rays.userData.noAO = true; rays.userData.noInk = true;
  rays.onBeforeRender = (_r, _s, camera) => { camLocal.copy(camera.position); object.worldToLocal(camLocal); };
  object.add(rays);

  /* Rocks: rounded boulders half sunk in the sand, mottled, mossy where they face up. */
  const rockMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }));
  drenchMaterial(rockMat);
  const rocks: { x: number; z: number; r: number; h: number }[] = [];
  const rockSpots: [number, number, number][] = [[-2.9, -2.1, 0.75], [3.3, -2.8, 0.95], [-4.8, -5.6, 1.3], [5.6, -6.4, 1.6], [-1.2, -5.2, 0.55], [2.0, -4.4, 0.42], [-3.6, 0.6, 0.38], [4.1, 0.2, 0.5], [0.9, -7.5, 1.1]];
  for (const [x0, z0, size] of rockSpots) {
    const x = x0 * Math.max(1, clear / 1.1), z = z0 * Math.max(1, clear / 1.1);
    const g = boulder(size, size * 0.62, size * 0.9, o.seed + x * 3.1 + z, night);
    const rock = new THREE.Mesh(keep(g), rockMat);
    rock.position.set(x, -size * 0.06, z);
    rock.rotation.y = rnd() * Math.PI * 2;
    rock.castShadow = rock.receiveShadow = true;
    object.add(rock);
    rocks.push({ x, z, r: size, h: size * 0.62 * 0.82 });
  }

  /* Starfish on the sand, at the front either side. */
  {
    const star = new THREE.Shape();
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) star.moveTo(px, py);
      else {
        const a0 = ((i - 0.5) / 10) * Math.PI * 2 + Math.PI / 2, rc = i % 2 ? 0.62 : 0.62;
        star.quadraticCurveTo(Math.cos(a0) * rc, Math.sin(a0) * rc, px, py);
      }
    }
    const starGeo = keep(new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 4, curveSegments: 6 }).rotateX(-Math.PI / 2));
    const starMat = keep(new THREE.MeshStandardMaterial({ color: "#f27a52", roughness: 0.75 }));
    drenchMaterial(starMat);
    for (const [x, z, s, turn, color] of [[-(clear + 0.75), 1.05, 0.11, 0.4, "#f27a52"], [clear + 1.05, 1.5, 0.085, 1.7, "#f2a23c"]] as const) {
      const m = color === "#f27a52" ? starMat : keep(starMat.clone());
      if (m !== starMat) { (m as THREE.MeshStandardMaterial).color.set(color); drenchMaterial(m); }
      const mesh = new THREE.Mesh(starGeo, m);
      mesh.scale.setScalar(s); mesh.position.set(x, 0.012, z); mesh.rotation.y = turn;
      mesh.castShadow = mesh.receiveShadow = true;
      object.add(mesh);
    }
  }

  /* Seagrass in clumps and tall kelp at the back, swaying in the current. */
  const plants = (blade: THREE.BufferGeometry, spots: { x: number; z: number; h: number; w: number; turn: number; color: THREE.Color }[], sway: number) => {
    const material = keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62, metalness: 0 }));
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uSeaTime: seaUniforms.uSeaTime });
      shader.vertexShader = `uniform float uSeaTime;\n${shader.vertexShader}`.replace("#include <project_vertex>", /* glsl */`
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          vec3 root = instanceMatrix[3].xyz;
          float tall = length(instanceMatrix[1].xyz);
        #else
          vec3 root = vec3(0.0); float tall = 1.0;
        #endif
        {
          // The current leans every blade the same way, in slow gusts, each swinging on its own as well.
          float k = position.y * position.y * tall;
          float phase = root.x * 0.7 + root.z * 0.45;
          mvPosition.x += (sin(uSeaTime * 0.8 + phase) * 0.55 + 0.35 + sin(uSeaTime * 1.9 + phase * 2.3) * 0.18) * k * ${sway.toFixed(3)};
          mvPosition.z += (cos(uSeaTime * 0.6 + phase * 1.3) * 0.4 + 0.1) * k * ${sway.toFixed(3)};
          mvPosition.y -= abs(sin(uSeaTime * 0.8 + phase)) * k * ${(sway * 0.25).toFixed(3)};
        }
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    material.customProgramCacheKey = () => `seaplant${sway}`;
    drenchMaterial(material, { scale: 1.9 });
    const mesh = new THREE.InstancedMesh(keep(blade), material, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((s, i) => {
      q.setFromEuler(e.set((rnd() - 0.5) * 0.25, s.turn, (rnd() - 0.5) * 0.25));
      m.compose(new THREE.Vector3(s.x, -0.02, s.z), q, new THREE.Vector3(s.w, s.h, s.w));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, s.color);
    });
    mesh.frustumCulled = false;
    mesh.userData.noAO = true;
    mesh.castShadow = false; mesh.receiveShadow = true;
    object.add(mesh);
  };
  const bladeGeometry = (segments: number, wave: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 1, segments).translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), side = Math.sign(p.getX(i));
      // Tapering to a soft point; kelp's edges ruffled.
      const width = (1 - y ** 1.6 * 0.9) * (1 + Math.sin(y * 40) * wave);
      p.setX(i, side * 0.5 * width);
      p.setZ(i, Math.sin(y * 3) * 0.08);
    }
    g.computeVertexNormals();
    return g;
  };
  const clearOf = (x: number, z: number, room: number) => {
    const r = Math.hypot(x, z), angle = Math.abs(Math.atan2(x, z));
    if (r < clear + 0.6 + room) return false;
    // (Never in front, between the viewer and the gift.)
    if (z > 0 && angle < 0.75 && r < 7) return false;
    return rocks.every(k => Math.hypot(k.x - x, k.z - z) > k.r * 0.85 + room);
  };
  const grass: Parameters<typeof plants>[1] = [];
  const greens = night ? ["#2d5a48", "#3a6a4e", "#2a4f44"] : ["#4f9a5a", "#6aac4e", "#3f8a58", "#7fb84f", "#5aa070"];
  for (let clump = 0, guard = 0; clump < (o.lite ? 26 : 48) && guard < 3000; guard++) {
    const a = rnd() * Math.PI * 2, r = clear + 1 + rnd() ** 0.8 * 9;
    const cx = Math.sin(a) * r, cz = Math.cos(a) * r - 1.5;
    if (!clearOf(cx, cz, 0.3)) continue;
    clump++;
    const blades = 9 + Math.floor(rnd() * 12);
    for (let b = 0; b < blades; b++) {
      const ba = rnd() * Math.PI * 2, br = rnd() * 0.26;
      grass.push({ x: cx + Math.sin(ba) * br, z: cz + Math.cos(ba) * br, h: 0.28 + rnd() * 0.5, w: 0.028 + rnd() * 0.022, turn: rnd() * Math.PI, color: new THREE.Color(greens[Math.floor(rnd() * greens.length)]).multiplyScalar(0.85 + rnd() * 0.3) });
    }
  }
  // Seagrass round the rocks' feet too.
  for (const k of rocks) for (let b = 0; b < 14; b++) {
    const ba = rnd() * Math.PI * 2, br = k.r * (0.85 + rnd() * 0.3);
    const x = k.x + Math.sin(ba) * br, z = k.z + Math.cos(ba) * br;
    if (Math.hypot(x, z) < clear + 0.5 || (z > 0 && Math.abs(Math.atan2(x, z)) < 0.75 && Math.hypot(x, z) < 7)) continue;
    grass.push({ x, z, h: 0.22 + rnd() * 0.35, w: 0.03 + rnd() * 0.02, turn: rnd() * Math.PI, color: new THREE.Color(greens[Math.floor(rnd() * greens.length)]) });
  }
  plants(bladeGeometry(7, 0), grass, 0.32);
  const kelp: Parameters<typeof plants>[1] = [];
  const browns = night ? ["#3a5a3a", "#4a5a34"] : ["#9a8a30", "#b0902c", "#7f8a32", "#a69a3c"];
  for (let i = 0, guard = 0; i < (o.lite ? 8 : 16) && guard < 2000; guard++) {
    const x = (rnd() * 2 - 1) * 13, z = -10.2 - rnd() * 5;
    if (!clearOf(x, z, 0.2)) continue;
    i++;
    const h = (H - 0.4) * (0.7 + rnd() * 0.4);
    for (let s = 0; s < 3; s++) kelp.push({ x: x + (rnd() - 0.5) * 0.3, z: z + (rnd() - 0.5) * 0.3, h: h * (0.75 + rnd() * 0.3), w: 0.13 + rnd() * 0.07, turn: rnd() * Math.PI, color: new THREE.Color(browns[Math.floor(rnd() * browns.length)]) });
  }
  plants(bladeGeometry(18, 0.12), kelp, 0.09);

  /* Bubbles rising in strings from the seabed, wobbling, swelling as they rise, gone at the surface. */
  const vents = rocks.filter((_, i) => i < 4).map(k => new THREE.Vector3(k.x + k.r * 0.3, k.h * 0.9, k.z + k.r * 0.2));
  vents.push(new THREE.Vector3(-0.9 * Math.max(1, clear), 0, -3.6));
  const PER = o.lite ? 9 : 16;
  const bubbles = vents.flatMap((v, s) => Array.from({ length: PER }, (_, i) => ({ vent: v, rise: 0.32 + rnd() * 0.22, offset: (i + rnd() * 0.6) / PER, size: 0.010 + rnd() ** 2 * 0.020, phase: rnd() * 6.28, stream: s })));
  const bubbleMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRim: { value: new THREE.Color("#ffffff") }, uWater: { value: new THREE.Color(look.horizon) } }]),
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vN, vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uRim, uWater; varying vec3 vN, vV;
      void main() {
        vec3 n = normalize(vN);
        float ndv = clamp(abs(dot(n, vV)), 0.0, 1.0);
        float f = 0.03 + 0.97 * pow(1.0 - ndv, 3.4);
        // Real underwater air-pocket refraction: dark Snell band below, shimmering sunlit top cap & sharp highlight!
        vec3 l = normalize(vec3(0.28, 0.92, 0.28));
        float topCap = smoothstep(0.0, 0.85, n.y);
        float glint = pow(clamp(dot(reflect(-vV, n), l), 1e-4, 1.0), 140.0);
        vec3 refr = mix(uWater * 0.45, uWater * 1.45, topCap);
        vec3 col = mix(refr, mix(uWater * 1.35, uRim, 0.68), f) + uRim * glint * 1.8;
        gl_FragColor = vec4(col, clamp(0.06 + f * 0.78 + glint * 0.95, 0.0, 0.94));
        #include <fog_fragment>
      }`,
  }));
  const bubbleMesh = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 14, 10)), bubbleMat, bubbles.length);
  bubbleMesh.frustumCulled = false; bubbleMesh.renderOrder = 20;
  bubbleMesh.userData.noAO = true; bubbleMesh.userData.noInk = true;
  object.add(bubbleMesh);

  /* Specks drifting in the water, catching the light. */
  const SPECKS = o.lite ? 260 : 600;
  const speckPos = new Float32Array(SPECKS * 3), speckSeed = new Float32Array(SPECKS);
  for (let i = 0; i < SPECKS; i++) { speckPos.set([(rnd() * 2 - 1) * 9, rnd() * H, -11 + rnd() * 15], i * 3); speckSeed[i] = rnd(); }
  const speckGeo = keep(new THREE.BufferGeometry());
  speckGeo.setAttribute("position", new THREE.BufferAttribute(speckPos, 3));
  speckGeo.setAttribute("seed", new THREE.BufferAttribute(speckSeed, 1));
  const speckMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uTop: { value: H }, uScale: { value: 1 }, uColor: { value: new THREE.Color(night ? "#a9c4ff" : "#f4fff8") } }]),
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      attribute float seed; uniform float uTime, uTop, uScale; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * (0.015 + seed * 0.02), uTop);
        p.x += sin(uTime * 0.13 + seed * 40.0) * 0.35;
        p.z += cos(uTime * 0.11 + seed * 23.0) * 0.25;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = (0.7 + seed * 1.5) * uScale / max(-mvPosition.z, 0.5);
        vA = (0.14 + 0.32 * seed) * smoothstep(0.0, 0.4, p.y) * smoothstep(uTop, uTop - 0.5, p.y) * (0.6 + 0.4 * sin(uTime * 1.3 + seed * 90.0));
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(uColor, vA * smoothstep(0.5, 0.1, d));
        #include <fog_fragment>
      }`,
  }));
  const specks = new THREE.Points(speckGeo, speckMat);
  specks.frustumCulled = false; specks.renderOrder = 19;
  specks.userData.noAO = true; specks.userData.noInk = true;
  specks.onBeforeRender = renderer => { speckMat.uniforms.uScale.value = renderer.getSize(new THREE.Vector2()).y * renderer.getPixelRatio() * 0.06; };
  object.add(specks);

  /* The fish: a school of aqua fish circling low in front and high behind (a few of them clear as glass beads), a
     school of blue tangs circling the other way, wider and higher, and a few big tangs cruising far behind. They're
     the artist's models (see loadFish), arriving a moment after the sea. */
  const loopX = Math.max(1.85, clear + 1.25);
  const schools: School[] = [];
  {
    const length = 0.32;
    const places = schoolPlaces(o.lite ? 10 : 14, length, rnd, { ahead: 0.7, across: 0.45, up: 0.26 }, 0.36);
    schools.push({ rx: loopX, rz: loopX * 0.8, cz: 0, y0: 1.15, ay: -0.5, speed: 0.13 / loopX * 1.15, start: rnd() * 6.28, dir: 1,
      fish: places.map((p, i) => ({ ...p, length: length * (0.88 + rnd() * 0.24), kind: "snapper" as const, look: i % 5 === 2 ? "glass" : `light${i % 3}`, wander: rnd() * 6.28 })) });
  }
  {
    const length = 0.3, rx = loopX + 1.2;
    const places = schoolPlaces(o.lite ? 7 : 11, length, rnd, { ahead: 0.8, across: 0.55, up: 0.34 }, 0.65);
    schools.push({ rx, rz: rx * 0.72, cz: -0.6, y0: 1.25 + o.top * 0.2, ay: 0.55, speed: 0.12 / rx * 1.2, start: rnd() * 6.28, dir: -1,
      fish: places.map(p => ({ ...p, length: length * (0.88 + rnd() * 0.24), kind: "tang" as const, look: "deep", wander: rnd() * 6.28 })) });
  }
  for (let k = 0; k < 3; k++) {
    const rx = 5.2 + k * 0.9;
    schools.push({ rx, rz: 1.9, cz: -5.4 - k * 0.7, y0: H * (0.48 + k * 0.12), ay: 0.25, speed: 0.11 / rx, start: rnd() * 6.28, dir: k % 2 ? 1 : -1,
      fish: [{ ahead: 0, across: 0, up: 0, length: 0.5 + rnd() * 0.12, kind: "tang", look: "deep", wander: rnd() * 6.28 }] });
  }
  const all = schools.flatMap(s => s.fish.map(f => ({ school: s, f, yaw: 0, rate: 0, ready: false, body: null as SwimmingFish | null })));
  let alive = true;
  // Their colors: the artist's own blue tangs; the aqua school repainted from the slim fish's coat in three shades.
  const tint = o.fish && o.fish !== "blue" ? tintedFish[o.fish] : null;
  const looks: Record<string, { kind: FishKind; colors: Partial<Record<string, string>>; glass?: boolean }> = {
    light0: { kind: "snapper", colors: { top: tint?.light[0] ?? "#2fb8d8", bottom: "#eefcff", fins: tint?.light[1] ?? "#8fe0ee" } },
    light1: { kind: "snapper", colors: { top: tint?.light[1] ?? "#45cde0", bottom: "#f2fdff", fins: tint?.light[0] ?? "#a9ecf2" } },
    light2: { kind: "snapper", colors: { top: tint?.deep[0] ?? "#3aa6e6", bottom: "#eaf8ff", fins: tint?.light[1] ?? "#9adcf2" } },
    glass: { kind: "snapper", colors: { top: "#cdf6ff", bottom: "#ffffff", fins: "#e6fbff" }, glass: true },
    deep: { kind: "tang", colors: tint ? { body: tint.deep[0], front: tint.light[0], fins: tint.light[1] } : {} },
  };
  const swimmers: SwimmingFish[] = [];

  // Each fish at time t: its place in its school, carried round the school's loop, drifting a little in its place.
  const centre = new THREE.Vector3(), ahead = new THREE.Vector3(), across = new THREE.Vector3(), here = new THREE.Vector3(), next = new THREE.Vector3();
  const fishAt = (a: (typeof all)[number], t: number, out: THREE.Vector3) => {
    const s = a.school, f = a.f;
    schoolAt(s, t, centre);
    schoolAt(s, t + 0.3, ahead).sub(centre).setY(0).normalize();
    across.set(ahead.z, 0, -ahead.x);
    const w = f.wander;
    const da = Math.sin(t * 0.31 + w) * 0.05, ds = Math.sin(t * 0.23 + w * 1.7) * 0.035, du = Math.sin(t * 0.27 + w * 2.3) * 0.03;
    return out.copy(centre).addScaledVector(ahead, f.ahead + da).addScaledVector(across, f.across + ds).setY(centre.y + f.up + du);
  };
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  let last = -1, lastT = 0;
  const swimFish = (t: number, jump = false) => {
    const dt = last < 0 || jump ? 0 : THREE.MathUtils.clamp(t - last, 0, 0.1);
    last = lastT = t;
    for (const a of all) {
      const body = a.body;
      fishAt(a, t, here); fishAt(a, t + 0.25, next);
      const dx = next.x - here.x, dy = next.y - here.y, dz = next.z - here.z, flat = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz), speed = Math.hypot(flat, dy) / 0.25;
      const turn = a.ready && dt > 0 ? turnBetween(a.yaw, yaw) / dt : 0;
      a.rate += (turn - a.rate) * Math.min(1, dt * 3);
      a.yaw = yaw; a.ready = true;
      if (!body) continue;
      body.object.position.copy(here);
      // Nose up or down as it climbs or dives, leaning into its turns.
      euler.set(-Math.atan2(dy, flat) * 0.8, yaw, THREE.MathUtils.clamp(-a.rate * 0.35, -0.3, 0.3));
      body.object.quaternion.setFromEuler(euler);
      // The tail beats with how fast it goes, in body lengths a second.
      body.swim(dt, speed / a.f.length);
    }
  };

  void (async () => {
    const kit = await fishKit(looks);
    if (!alive) { kit.dispose(); return; }
    own.push(kit);
    for (const a of all) {
      const body = kit.make(a.f.look, a.f.length, rnd);
      a.body = body;
      swimmers.push(body);
      object.add(body.object);
    }
    swimFish(lastT, true);
  })();

  const bubbleAt = new THREE.Matrix4();
  const update = (t: number) => {
    seaUniforms.uSeaTime.value = t;
    speckMat.uniforms.uTime.value = t;
    object.updateWorldMatrix(true, false);
    seaUniforms.uSeaFrame.value.copy(object.matrixWorld).invert();
    swimFish(t);
    bubbles.forEach((b, i) => {
      const rise = (H - b.vent.y - 0.05);
      const life = (t * b.rise / rise + b.offset) % 1;
      const y = b.vent.y + life * rise;
      const wob = Math.sin(t * 3.2 + b.phase + life * 9) * 0.025 * (0.3 + life);
      const s = b.size * (0.75 + life * 0.6) * smoothstep(life, 0, 0.04) * (1 - smoothstep(life, 0.93, 1));
      bubbleAt.makeScale(s * (1 + Math.sin(t * 9 + b.phase) * 0.06), s * 0.88, s);
      bubbleAt.setPosition(b.vent.x + wob + Math.sin(life * 4 + b.phase) * 0.06 * life, y, b.vent.z + Math.cos(t * 2.7 + b.phase) * 0.02);
      bubbleMesh.setMatrixAt(i, bubbleAt);
    });
    bubbleMesh.instanceMatrix.needsUpdate = true;
  };
  update(0);

  return {
    object, indoor: false, ground: SAND, land: true,
    key: new THREE.Vector3(sunDir.x * 8, sunDir.y * 8, sunDir.z * 8 + 4),
    update,
    dispose() { alive = false; for (const d of own) d.dispose(); },
  };
}

/* ---------- With no flowers named: a little reef in the middle for the fish to circle ---------- */
/** Swaying in the current, like the sea's own plants: bent more the higher up each part is (`reach` its height). */
function swaying(material: THREE.MeshStandardMaterial, reach: number, amount: number, key: string) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uSeaTime: seaUniforms.uSeaTime });
    shader.vertexShader = `uniform float uSeaTime;\n${shader.vertexShader}`.replace("#include <begin_vertex>", /* glsl */`#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        float k = clamp(position.y / ${reach.toFixed(3)}, 0.0, 1.0);
        k *= k;
        float phase = root.x * 3.0 + root.z * 2.0;
        transformed.x += (sin(uSeaTime * 0.9 + phase) * 0.6 + 0.25) * k * ${amount.toFixed(3)};
        transformed.z += cos(uSeaTime * 0.7 + phase * 1.3) * k * ${(amount * 0.5).toFixed(3)};
      }`);
  };
  material.customProgramCacheKey = () => key;
  drenchMaterial(material);
  return material;
}

/**
 * A little reef: a low mound of boulders crowned with branching coral in coral pink, orange, rose and gold, two round
 * brain corals, a pink sea anemone waving its arms, a purple sea fan and tufts of seagrass. Something for the eye to
 * rest on and for the fish to circle. In floor space, centered, about 0.9 tall.
 */
export function reef(spec: FlowerSpec): Arrangement {
  const group = new THREE.Group();
  const rnd = random(spec.seed + 41);
  const night = spec.sky === "night";
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  drenchMaterial(rockMat);
  const mound = (x: number, z: number, w: number, h: number, turn: number) => {
    const mesh = new THREE.Mesh(boulder(w, h, w * 0.85, spec.seed + x * 7 + z * 3, night), rockMat);
    mesh.position.set(x, -h * 0.05, z);
    mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { x, z, top: h * 0.62 };
  };
  const rocks = [mound(0, -0.2, 0.62, 0.36, 0.3), mound(-0.62, 0.05, 0.36, 0.24, 1.2), mound(0.58, 0.12, 0.32, 0.2, 2.1), mound(0.28, -0.62, 0.42, 0.3, 0.8), mound(-0.35, -0.6, 0.3, 0.22, 2.6)];

  // Branching coral: tapering limbs that fork and curl upward, each tip rounded off.
  const branching = (base: THREE.Vector3, size: number, color: string, forks: number) => {
    const pieces: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number) => {
      const to = from.clone().addScaledVector(dir, length);
      const limb = new THREE.CylinderGeometry(radius * 0.74, radius, length, 9, 1, true).translate(0, length / 2, 0);
      limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(from.x, from.y, from.z);
      pieces.push(limb.toNonIndexed());
      pieces.push(new THREE.SphereGeometry(radius * 0.74, 9, 7).translate(to.x, to.y, to.z).toNonIndexed());
      if (depth <= 0) return;
      for (let k = 0; k < forks; k++) {
        const spin = (k / forks) * Math.PI * 2 + rnd() * 1.4;
        const lean = 0.3 + rnd() * 0.4;
        const d = dir.clone().multiplyScalar(1.3).add(new THREE.Vector3(Math.cos(spin) * lean, 0.45, Math.sin(spin) * lean)).normalize();
        grow(to, d, length * (0.7 + rnd() * 0.18), radius * 0.74, depth - 1);
      }
    };
    grow(base, new THREE.Vector3((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3).normalize(), size * 0.3, size * 0.075, 3);
    const merged = mergeGeometries(pieces.map(g => { g.deleteAttribute("uv"); return g; }), false)!;
    for (const g of pieces) g.dispose();
    merged.computeVertexNormals();
    const material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.7, sheenColor: new THREE.Color("#fff0ea"), sheenRoughness: 0.5 });
    drenchMaterial(material);
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const on = (rock: { x: number; z: number; top: number }, dx: number, dz: number) => new THREE.Vector3(rock.x + dx, rock.top - 0.05, rock.z + dz);
  branching(on(rocks[0], -0.12, 0.04), 0.62, "#ff8a80", 2);
  branching(on(rocks[0], 0.16, -0.06), 0.46, "#f78ac0", 2);
  branching(on(rocks[1], 0.03, 0.02), 0.4, "#ffae5c", 2);
  branching(on(rocks[3], -0.05, 0.02), 0.5, "#ffd062", 2);
  // (Not on the third rock: that is the anemone's.)

  // Brain coral: round domes ridged all over with winding grooves.
  const brain = (at: THREE.Vector3, r: number, color: string, groove: string) => {
    const n = noise3(spec.seed + at.x * 13);
    const g = mergeVertices(new THREE.SphereGeometry(1, 72, 40, 0, Math.PI * 2, 0, Math.PI * 0.56).deleteAttribute("normal").deleteAttribute("uv"));
    const p = g.attributes.position, colors = new Float32Array(p.count * 3), c = new THREE.Color(), dark = new THREE.Color(groove), base = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ridge = Math.abs(Math.sin(n(x * 1.6, y * 1.6, z * 1.6, 3) * 34));
      const k = 1 + (ridge - 0.5) * 0.06;
      p.setXYZ(i, x * k, y * k * 0.72, z * k);
      c.copy(dark).lerp(base, smoothstep(ridge, 0.15, 0.7));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.scale(r, r, r);
    g.computeVertexNormals();
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    drenchMaterial(material);
    const mesh = new THREE.Mesh(g, material);
    mesh.position.copy(at);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  brain(new THREE.Vector3(-0.58, 0.02, 0.38), 0.17, night ? "#8f8a6a" : "#d8c26a", "#6a5a2a");
  brain(new THREE.Vector3(0.62, 0.02, -0.36), 0.14, night ? "#7a8a70" : "#a9c478", "#4a5a2a");

  // A sea anemone: a ring of soft arms, rose pink with pale tips, waving in the current.
  const anemone = on(rocks[2], 0.02, 0.04);
  {
    const arm = new THREE.CylinderGeometry(0.006, 0.011, 0.16, 6, 6).translate(0, 0.08, 0);
    const material = swaying(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.45, sheen: 0.6, sheenColor: new THREE.Color("#ffe6f0") }), 0.16, 0.05, "anemone");
    const at = anemone;
    const arms = 46;
    const mesh = new THREE.InstancedMesh(arm, material, arms);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < arms; i++) {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / arms) * 0.07;
      q.setFromEuler(e.set(Math.cos(a) * (0.25 + r * 7), 0, -Math.sin(a) * (0.25 + r * 7)));
      m.compose(new THREE.Vector3(at.x + Math.sin(a) * r, at.y, at.z + Math.cos(a) * r), q, new THREE.Vector3(1, 0.8 + rnd() * 0.5, 1));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(night ? "#c07aa0" : "#ff8fbf").lerp(new THREE.Color("#ffd6e8"), rnd() * 0.5));
    }
    mesh.castShadow = true; mesh.userData.noAO = true;
    group.add(mesh);
  }

  // A sea fan behind: a lacy purple fan of fine branches, standing up from the back rock.
  {
    const material = new THREE.MeshStandardMaterial({ color: night ? "#6b4f9a" : "#a46fd6", roughness: 0.7 });
    drenchMaterial(material);
    const pieces: THREE.BufferGeometry[] = [];
    const twig = (x0: number, y0: number, a: number, length: number, r: number, depth: number) => {
      const x1 = x0 + Math.sin(a) * length, y1 = y0 + Math.cos(a) * length;
      pieces.push(new THREE.CylinderGeometry(r * 0.75, r, length, 5, 1).translate(0, length / 2, 0).rotateZ(-a).translate(x0, y0, 0).toNonIndexed());
      if (depth <= 0) return;
      twig(x1, y1, a - 0.3 - rnd() * 0.22, length * 0.8, r * 0.76, depth - 1);
      twig(x1, y1, a + 0.3 + rnd() * 0.22, length * 0.8, r * 0.76, depth - 1);
    };
    twig(0, 0, -0.05, 0.17, 0.013, 6);
    const merged = mergeGeometries(pieces.map(g => { g.deleteAttribute("uv"); return g; }), false)!;
    for (const g of pieces) g.dispose();
    merged.computeVertexNormals();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.position.copy(on(rocks[3], 0.14, -0.08));
    mesh.rotation.y = 0.3;
    group.add(mesh);
  }

  // Seagrass tufts at the rocks' feet.
  {
    const blade = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, Math.sign(p.getX(i)) * 0.5 * (1 - y ** 1.6 * 0.9)); p.setZ(i, Math.sin(y * 3) * 0.1); }
    blade.computeVertexNormals();
    const material = swaying(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), 1, 0.35, "reefgrass");
    const spots: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
    for (const r of [[-0.92, 0.3], [0.86, 0.36], [-0.25, 0.44], [0.7, -0.55], [-0.7, -0.5], [0.1, -0.95]]) for (let b = 0; b < 11; b++) {
      const a = rnd() * Math.PI * 2, d = rnd() * 0.14;
      spots.push(new THREE.Matrix4().compose(new THREE.Vector3(r[0] + Math.sin(a) * d, -0.02, r[1] + Math.cos(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * Math.PI, (rnd() - 0.5) * 0.3)), new THREE.Vector3(0.03, 0.2 + rnd() * 0.28, 0.03)));
      colors.push(new THREE.Color(night ? "#2f5a48" : ["#4f9a5a", "#6aac4e", "#3f8a58"][b % 3]));
    }
    const mesh = new THREE.InstancedMesh(blade, material, spots.length);
    spots.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, colors[i]); });
    mesh.userData.noAO = true;
    group.add(mesh);
  }

  // A pair of clownfish at home in the anemone: weaving slow loops just over its arms, never far from it.
  const clowns: { fish: SwimmingFish; phase: number; radius: number; speed: number; yaw: number }[] = [];
  let lastT = -1;
  void fishKit({ clown: { kind: "clownfish", colors: {} } }).then(kit => {
    for (let i = 0; i < 2; i++) {
      const fish = kit.make("clown", 0.17 - i * 0.02, rnd);
      group.add(fish.object);
      clowns.push({ fish, phase: i * Math.PI, radius: 0.15 + i * 0.03, speed: 0.55 - i * 0.08, yaw: 0 });
    }
    if (lastT >= 0) animate(lastT);
  }).catch(() => {});
  const animate = (t: number) => {
    const dt = lastT < 0 ? 0 : THREE.MathUtils.clamp(t - lastT, 0, 0.1);
    lastT = t;
    for (const c of clowns) {
      // A figure-of-eight over the anemone, bobbing gently.
      const a = c.phase + t * c.speed;
      const x = anemone.x + Math.sin(a) * c.radius, z = anemone.z + Math.sin(a * 2) * c.radius * 0.55, y = anemone.y + 0.2 + Math.sin(a * 1.5) * 0.035;
      const dx = Math.cos(a) * c.radius, dz = Math.cos(a * 2) * c.radius * 1.1;
      c.fish.object.position.set(x, y, z);
      c.fish.object.rotation.set(0, Math.atan2(dx, dz), 0);
      c.fish.swim(dt, (Math.hypot(dx, dz) * c.speed) / 0.16);
    }
  };

  const top = 1.9;
  return {
    animate,
    group, base: 0, floats: false, pedestal: false,
    view: { above: 0.95, distance: 6.4, elevation: 0.55, radius: 1.95 },
    frame: { top, minX: -1.9, maxX: 1.9, front: 0.9 },
    blooms: [], accent: toneFor(spec.fish ?? "blue", spec.shade, "rose"),
    spots: [], top: new THREE.Vector3(0, top, 0),
  };
}
