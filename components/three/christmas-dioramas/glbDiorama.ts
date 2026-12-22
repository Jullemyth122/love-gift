// Blender 5.1 GLB Loader & Live Animation Driver for the 12 Low-Poly Christmas Dioramas.
// Loads each sculpted, BVH-AO-baked .glb once, shares cached GPU geometries/materials across
// switches (0 redundant downloads, ~15 static draw calls per scene), toggles DIORAMA_BASE via
// showBase, and drives every named ANIM_* node smoothly at 60 FPS with 1-2 warm accent lights.
import * as THREE from "three";
import type { ChristmasDioramaId } from "@/lib/flower-spec";
import { createProceduralFire, type ProceduralFireHandle } from "./proceduralFire";
import type { DioramaInstance, DioramaProps } from "./types";

// Cache-busting version query for all 12 Christmas GLB dioramas (required because next.config.ts
// serves /models/*.glb with `Cache-Control: public, max-age=31536000, immutable`).
const MODEL_VERSION = "v3";

const MODEL_URLS: Partial<Record<ChristmasDioramaId, string>> = {
  cabin: `/models/christmas/cabin.glb?v=${MODEL_VERSION}`,
  plaza: `/models/christmas/plaza.glb?v=${MODEL_VERSION}`,
  sleigh: `/models/christmas/sleigh.glb?v=${MODEL_VERSION}`,
  fireplace: `/models/christmas/fireplace.glb?v=${MODEL_VERSION}`,
  train: `/models/christmas/train.glb?v=${MODEL_VERSION}`,
  gingerbreadCottage: `/models/christmas/gingerbreadCottage.glb?v=${MODEL_VERSION}`,
  market: `/models/christmas/market.glb?v=${MODEL_VERSION}`,
  skatingPond: `/models/christmas/skatingPond.glb?v=${MODEL_VERSION}`,
  workshop: `/models/christmas/workshop.glb?v=${MODEL_VERSION}`,
  windmillBakery: `/models/christmas/windmillBakery.glb?v=${MODEL_VERSION}`,
  nutcracker: `/models/christmas/nutcracker.glb?v=${MODEL_VERSION}`,
  iglooCamp: `/models/christmas/iglooCamp.glb?v=${MODEL_VERSION}`,
  gingerbreadBaker: `/models/christmas/gingerbreadBaker.glb?v=${MODEL_VERSION}`,
};

interface LightSpec {
  pos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
  flicker?: boolean;
}

/** Max 1-2 lightweight warm PointLights per active diorama, calibrated for DIORAMA_SCALE = 0.44 so snow never washes out. */
const SCENE_LIGHTS: Partial<Record<ChristmasDioramaId, LightSpec[]>> = {
  cabin: [
    { pos: [0.3, 1.8, 2.6], color: 0xffaa44, intensity: 1.05, distance: 7.5 },
    { pos: [2.1, 2.2, 2.7], color: 0xffb858, intensity: 0.85, distance: 6.0 },
  ],
  plaza: [
    { pos: [0.0, 3.6, 0.0], color: 0xffc858, intensity: 1.45, distance: 9.5 },
  ],
  sleigh: [
    { pos: [0.2, 1.5, 2.6], color: 0xffb44c, intensity: 1.05, distance: 7.5 },
  ],
  fireplace: [
    { pos: [-0.5, 1.2, -2.5], color: 0xff8c30, intensity: 2.15, distance: 9.5, flicker: true },
    { pos: [2.0, 2.6, -1.6], color: 0xffcf6a, intensity: 0.90, distance: 6.5 },
  ],
  train: [
    { pos: [-2.4, 1.8, 0.6], color: 0xffb84e, intensity: 1.15, distance: 8.0 },
  ],
  gingerbreadCottage: [
    { pos: [0.0, 1.9, 2.5], color: 0xffb24c, intensity: 1.05, distance: 7.5 },
  ],
  market: [
    { pos: [-1.9, 2.0, 0.4], color: 0xffb64e, intensity: 1.15, distance: 7.5 },
    { pos: [1.9, 2.0, 0.4], color: 0xffb64e, intensity: 1.15, distance: 7.5 },
  ],
  skatingPond: [
    { pos: [2.1, 2.2, -2.0], color: 0xffbe5a, intensity: 1.55, distance: 9.0 },
  ],
  workshop: [
    { pos: [-0.5, 2.9, 0.3], color: 0xffb048, intensity: 2.35, distance: 9.5, flicker: true },
  ],
  windmillBakery: [
    { pos: [1.8, 1.7, 2.0], color: 0xffb24c, intensity: 1.05, distance: 7.5 },
  ],
  nutcracker: [
    { pos: [0.0, 2.5, 1.6], color: 0xffba54, intensity: 1.05, distance: 7.5 },
  ],
  iglooCamp: [
    { pos: [-2.28, 0.95, 1.38], color: 0xff8628, intensity: 1.65, distance: 8.0, flicker: true },
    { pos: [0.75, 0.85, 0.95], color: 0xffa842, intensity: 0.85, distance: 5.5 },
  ],
  gingerbreadBaker: [
    { pos: [0.25, 3.85, 2.35], color: 0xffe4b8, intensity: 1.65, distance: 9.5 },
    { pos: [-1.45, 3.20, -0.85], color: 0xffc66e, intensity: 1.05, distance: 6.5 },
  ],
};

const EMISSIVE_MAT_KEYS = [
  "window_glow",
  "lantern_glow",
  "bulb_glow",
  "fire_core",
  "fire_outer",
  "star_glow",
  "igloo_glow",
];

const templateCache = new Map<ChristmasDioramaId, Promise<THREE.Group>>();

async function loadTemplate(id: ChristmasDioramaId): Promise<THREE.Group> {
  let cached = templateCache.get(id);
  if (cached) return cached;

  cached = (async () => {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(MODEL_URLS[id] ?? MODEL_URLS.cabin!);
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);

    scene.traverse((obj) => {
      if (obj.name === "DIORAMA_BASE") obj.userData.quietInk = true;
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.userData.cached = true;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let isNoShadow = false;
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        m.userData.cached = true;
        const mName = m.name || "";

        const isEmissive = EMISSIVE_MAT_KEYS.some((k) => mName.includes(k));
        if (isEmissive) {
          isNoShadow = true;
          // Crisp warm bloom glow without clipping surrounding snow into haze
          if (mName.includes("fire_core")) m.emissiveIntensity = 1.95;
          else if (mName.includes("fire_outer")) m.emissiveIntensity = 1.60;
          else if (mName.includes("star_glow")) m.emissiveIntensity = 1.85;
          else if (mName.includes("lantern_glow") || mName.includes("bulb_glow")) m.emissiveIntensity = 1.70;
          else if (mName.includes("igloo_glow")) { m.emissiveIntensity = 1.05; m.side = THREE.DoubleSide; }
          else m.emissiveIntensity = 1.45;
        } else if (mName.includes("smoke")) {
          isNoShadow = true;
          m.roughness = 0.94;
          m.flatShading = true;
        } else if (mName.includes("ice_pond") || mName.includes("water_stream")) {
          // Upgrade frozen skating ice & creek water to real physical glossy crystal glass!
          const phys = new THREE.MeshPhysicalMaterial({
            color: m.color.clone(),
            vertexColors: m.vertexColors,
            roughness: mName.includes("ice_pond") ? 0.04 : 0.07,
            metalness: 0.08,
            clearcoat: 1.0,
            clearcoatRoughness: 0.03,
            ior: 1.31,
            reflectivity: 0.95,
            envMapIntensity: 1.95,
            transparent: true,
            opacity: mName.includes("ice_pond") ? 0.66 : 0.78,
            depthWrite: false,
          });
          phys.name = m.name;
          phys.userData.cached = true;
          if (Array.isArray(obj.material)) obj.material[mats.indexOf(m)] = phys;
          else obj.material = phys;
          isNoShadow = true;
          continue;
        } else if (mName.includes("ice_sheen")) {
          m.roughness = 0.05;
          m.metalness = 0.10;
          m.transparent = true;
          m.opacity = 0.42;
          m.depthWrite = false;
          isNoShadow = true;
        } else if (mName.includes("ice_deep") || mName.includes("ice_frost")) {
          m.roughness = mName.includes("ice_deep") ? 0.25 : 0.34;
          m.flatShading = false;
        } else if (mName.includes("gumdrop") || mName.includes("candy_red") || mName.includes("icing_")) {
          m.roughness = mName.includes("icing_white") ? 0.36 : 0.24;
          m.flatShading = false;
        } else if (mName.includes("gingy_cookie")) {
          m.roughness = 0.78;
          m.flatShading = false;
        } else {
          // Crisp low-poly faceted shading with baked BVH AO vertex colors!
          m.flatShading = true;
        }
        m.needsUpdate = true;
      }

      obj.castShadow = !isNoShadow;
      obj.receiveShadow = !isNoShadow;
    });

    return scene;
  })().catch((err) => {
    templateCache.delete(id);
    throw err;
  });

  templateCache.set(id, cached);
  return cached;
}

interface SmokeEntry {
  node: THREE.Object3D;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector3;
  phase: number;
  driftX: number;
  driftZ: number;
}

interface FlameEntry {
  node: THREE.Object3D;
  baseScale: THREE.Vector3;
  phase: number;
}

interface ConveyorGiftEntry {
  node: THREE.Object3D;
  baseZ: number;
  baseY: number;
  index: number;
}

interface SparkleEntry {
  node: THREE.Object3D;
  basePos: THREE.Vector3;
  phase: number;
}

/**
 * Mounts a Blender 5.1 crafted GLB diorama asynchronously inside a transform wrapper,
 * returning immediately with a `.ready` Promise so Aphrodite's GiftWorld & renderAt wait
 * cleanly before snapping screenshots, while animating all named ANIM_* nodes at 60 FPS.
 */
export function buildGlbDiorama(
  id: ChristmasDioramaId,
  props: DioramaProps = {},
): DioramaInstance & { ready: Promise<void> } {
  const { position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, showBase = true } = props;

  const root = new THREE.Group();
  root.name = `christmasDiorama_${id}`;
  root.position.set(position[0], position[1], position[2]);
  root.rotation.set(rotation[0], rotation[1], rotation[2]);
  if (typeof scale === "number") root.scale.setScalar(scale);
  else root.scale.set(scale[0], scale[1], scale[2]);

  // Lightweight warm accent lights (1-2 max per active diorama)
  const flickers: { light: THREE.PointLight; base: number; phase: number }[] = [];
  for (const [idx, ls] of (SCENE_LIGHTS[id] ?? []).entries()) {
    const pt = new THREE.PointLight(ls.color, ls.intensity, ls.distance, 2);
    pt.position.set(ls.pos[0], ls.pos[1], ls.pos[2]);
    root.add(pt);
    if (ls.flicker) flickers.push({ light: pt, base: ls.intensity, phase: idx * 2.1 + 0.7 });
  }

  // Live animation handles bound once the GLB mounts
  const smokes: SmokeEntry[] = [];
  const flames: FlameEntry[] = [];
  const proceduralFires: ProceduralFireHandle[] = [];
  const conveyorGifts: ConveyorGiftEntry[] = [];
  const sparkles: SparkleEntry[] = [];
  let sailsNode: THREE.Object3D | null = null;
  let waterwheelNode: THREE.Object3D | null = null;
  let starNode: THREE.Object3D | null = null;
  let starBaseY = 0;
  let skaterA: THREE.Object3D | null = null;
  let skaterB: THREE.Object3D | null = null;
  let sleighRig: THREE.Object3D | null = null;
  let sleighBaseY = 0;
  let reindeerL: THREE.Object3D | null = null;
  let reindeerR: THREE.Object3D | null = null;
  let reindeerIdle: THREE.Object3D | null = null;
  let trainRig: THREE.Object3D | null = null;
  let trainBaseY = 0;
  let nutcrackerL: THREE.Object3D | null = null;
  let nutcrackerR: THREE.Object3D | null = null;
  let gingyNode: THREE.Object3D | null = null;
  let gingyBaseY = 0;
  let waveArmNode: THREE.Object3D | null = null;
  let gingyHeadNode: THREE.Object3D | null = null;
  let bakerLegL: THREE.Object3D | null = null;
  let bakerLegR: THREE.Object3D | null = null;
  let marshmallowsNode: THREE.Object3D | null = null;
  let marshmallowsBaseY = 0;
  const fairyBulbs: { node: THREE.Object3D; baseScale: THREE.Vector3; phase: number }[] = [];
  const steamUniforms: { value: number }[] = [];
  const ownedDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  let disposed = false;

  const ready = loadTemplate(id)
    .then((template) => {
      if (disposed) return;
      const clone = template.clone(true);
      const baseNode = clone.getObjectByName("DIORAMA_BASE");
      if (baseNode) {
        baseNode.visible = showBase;
        baseNode.userData.quietInk = true;
      }

      const flameHosts = new Set<THREE.Object3D>();
      clone.traverse((node) => {
        const n = node.name;
        if (!n) return;
        if (n.startsWith("ANIM_SMOKE_")) {
          const idx = Number.parseInt(n.replace("ANIM_SMOKE_", ""), 10) || 0;
          smokes.push({
            node,
            basePos: node.position.clone(),
            baseScale: node.scale.clone(),
            phase: idx * 0.25,
            driftX: id === "train" ? 0.85 : 0.28,
            driftZ: id === "train" ? 0.06 : -0.16,
          });
        } else if (n.startsWith("ANIM_FLAME_")) {
          // Replace static low-poly plastic flame cones with real-time 3D procedural volumetric fire!
          node.visible = false;
          if (node.parent) flameHosts.add(node.parent);
        } else if (n.startsWith("ANIM_CONVEYOR_GIFT_")) {
          const idx = Number.parseInt(n.replace("ANIM_CONVEYOR_GIFT_", ""), 10) || 0;
          conveyorGifts.push({ node, baseZ: node.position.z, baseY: node.position.y, index: idx });
        } else if (n.startsWith("ANIM_SPARKLE_")) {
          const idx = Number.parseInt(n.replace("ANIM_SPARKLE_", ""), 10) || 0;
          sparkles.push({ node, basePos: node.position.clone(), phase: idx * 1.3 });
        } else if (n === "ANIM_SAILS") {
          sailsNode = node;
        } else if (n === "ANIM_WATERWHEEL") {
          waterwheelNode = node;
        } else if (n === "ANIM_STAR_TOPPER") {
          starNode = node;
          starBaseY = node.position.y;
        } else if (n === "ANIM_SKATER_A") {
          skaterA = node;
        } else if (n === "ANIM_SKATER_B") {
          skaterB = node;
        } else if (n === "ANIM_SLEIGH_RIG") {
          sleighRig = node;
          sleighBaseY = node.position.y;
        } else if (n === "ANIM_REINDEER_L") {
          reindeerL = node;
        } else if (n === "ANIM_REINDEER_R") {
          reindeerR = node;
        } else if (n === "ANIM_REINDEER_IDLE") {
          reindeerIdle = node;
        } else if (n === "ANIM_TRAIN_RIG") {
          trainRig = node;
          trainBaseY = node.position.y;
        } else if (n === "ANIM_NUTCRACKER_L") {
          nutcrackerL = node;
        } else if (n === "ANIM_NUTCRACKER_R") {
          nutcrackerR = node;
        } else if (n === "ANIM_GINGY") {
          gingyNode = node;
          gingyBaseY = node.position.y;
        } else if (n === "ANIM_WAVE_ARM") {
          waveArmNode = node;
        } else if (n === "ANIM_GINGY_HEAD") {
          gingyHeadNode = node;
        } else if (n === "ANIM_LEG_L") {
          bakerLegL = node;
        } else if (n === "ANIM_LEG_R") {
          bakerLegR = node;
        } else if (n === "ANIM_MARSHMALLOWS") {
          marshmallowsNode = node;
          marshmallowsBaseY = node.position.y;
        } else if (n.startsWith("ANIM_FAIRY_BULB_")) {
          const idx = Number.parseInt(n.replace("ANIM_FAIRY_BULB_", ""), 10) || 0;
          fairyBulbs.push({ node, baseScale: node.scale.clone(), phase: idx * 0.68 });
        } else if (n === "ANIM_COCOA_STEAM") {
          // Real-time procedural curling hot cocoa steam wisps rising smoothly from the cream mug!
          const wispCount = 20;
          const posArr = new Float32Array(wispCount * 3);
          const attrArr = new Float32Array(wispCount * 4);
          for (let i = 0; i < wispCount; i++) {
            attrArr[i * 4 + 0] = (i / wispCount) * Math.PI * 2;
            attrArr[i * 4 + 1] = 0.04 + ((i * 37) % 100) / 100 * 0.11;
            attrArr[i * 4 + 2] = i / wispCount;
            attrArr[i * 4 + 3] = 0.24 + ((i * 19) % 100) / 100 * 0.12;
          }
          const steamGeo = new THREE.BufferGeometry();
          steamGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
          steamGeo.setAttribute("aSteam", new THREE.BufferAttribute(attrArr, 4));
          const uTime = { value: 0 };
          steamUniforms.push(uTime);
          const dpr = typeof window !== "undefined" ? Math.min(2.5, Math.max(1, window.devicePixelRatio || 1)) : 1.5;
          const steamMat = new THREE.ShaderMaterial({
            uniforms: { uTime, uScale: { value: 120.0 * dpr } },
            vertexShader: /* glsl */ `
              attribute vec4 aSteam;
              uniform float uTime;
              uniform float uScale;
              varying float vLife;
              void main() {
                float life = fract(uTime * aSteam.w + aSteam.z);
                vLife = life;
                float curl = aSteam.x + life * 3.2;
                float rad = aSteam.y * (0.45 + life * 1.65);
                vec3 pos = vec3(cos(curl) * rad, life * 1.15, sin(curl) * rad);
                vec4 mv = modelViewMatrix * vec4(pos, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = clamp((uScale * (0.55 + life * 1.45)) / max(0.4, -mv.z), 6.0, 52.0);
              }
            `,
            fragmentShader: /* glsl */ `
              varying float vLife;
              void main() {
                vec2 c = gl_PointCoord - 0.5;
                float r = length(c) * 2.0;
                if (r > 1.0) discard;
                float soft = pow(1.0 - r, 2.2);
                float env = smoothstep(0.0, 0.20, vLife) * (1.0 - smoothstep(0.42, 1.0, vLife));
                gl_FragColor = vec4(1.0, 0.97, 0.94, soft * env * 0.28);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending,
          });
          ownedDisposables.push(steamGeo, steamMat);
          const steamPts = new THREE.Points(steamGeo, steamMat);
          steamPts.userData.noAO = true;
          steamPts.userData.noInk = true;
          steamPts.frustumCulled = false;
          steamPts.renderOrder = 3;
          node.add(steamPts);
        }
      });

      // Mount volumetric GPU procedural fire at every campfire / fireplace / workshop stove hearth
      let fireIdx = 0;
      for (const host of flameHosts) {
        const isCampfire = id === "iglooCamp";
        const isWorkshop = id === "workshop";
        const fire = createProceduralFire({
          scale: isCampfire ? 1.06 : isWorkshop ? 0.72 : 0.88,
          sparks: isCampfire ? 38 : isWorkshop ? 14 : 22,
          smoke: isCampfire,
          emberBed: true,
          wind: isCampfire ? [0.24, -0.14] : [0.0, 0.0],
          seed: 1.7 + fireIdx * 3.13 + (isCampfire ? 11.2 : isWorkshop ? 5.4 : 2.1),
        });
        host.add(fire.group);
        proceduralFires.push(fire);
        fireIdx++;
      }

      root.add(clone);
    })
    .catch((err) => {
      console.error(`[christmas-diorama] Failed to load ${id}:`, err);
    });

  const update = (t: number) => {
    // 1. Billowing rising chimney / steam locomotive smoke loop
    if (smokes.length > 0) {
      const origin = smokes[0].basePos;
      for (const s of smokes) {
        const u = (t * 0.28 + s.phase) % 1;
        const ease = Math.sin(u * Math.PI);
        s.node.position.set(
          origin.x + s.driftX * u * 1.9 + Math.sin(t * 1.4 + s.phase * 6) * 0.06,
          origin.y + u * 1.85,
          origin.z + s.driftZ * u * 1.6 + Math.cos(t * 1.2 + s.phase * 5) * 0.05,
        );
        const sc = (0.42 + u * 0.92) * Math.min(1, ease * 2.2);
        s.node.scale.set(s.baseScale.x * sc, s.baseScale.y * sc, s.baseScale.z * sc);
        s.node.rotation.y = t * 0.35 + s.phase * 4;
      }
    }

    // 2. Real-time 3D procedural volumetric flames + flickering warm hearth/campfire light dance
    for (const pf of proceduralFires) {
      pf.update(t);
    }
    for (const f of flames) {
      const flick = 0.86 + 0.22 * Math.sin(t * 9.5 + f.phase) + 0.10 * Math.sin(t * 17.3 + f.phase * 2.1);
      const sway = 0.92 + 0.12 * Math.cos(t * 7.2 + f.phase);
      f.node.scale.set(f.baseScale.x * sway, f.baseScale.y * flick, f.baseScale.z * sway);
      f.node.rotation.y = Math.sin(t * 5.2 + f.phase) * 0.18;
    }
    for (const fl of flickers) {
      fl.light.intensity = fl.base * (0.86 + 0.14 * Math.sin(t * 8.4 + fl.phase) + 0.08 * Math.sin(t * 15.7 + fl.phase * 1.6) + 0.04 * Math.cos(t * 23.1));
    }

    // 3. Rotating Dutch Windmill Sails (spin cleanly in vertical X-Y face around local Z)
    if (sailsNode) {
      sailsNode.rotation.z = -t * 0.52;
    }

    // 4. Slowly Turning Workshop Wooden Waterwheel
    if (waterwheelNode) {
      waterwheelNode.rotation.x = t * 0.78;
    }

    // 5. Santa's Workshop Gift Conveyor Belt Loop
    if (conveyorGifts.length > 0) {
      for (const cg of conveyorGifts) {
        // Belt spans local Z in [-1.65, +1.65] (Blender Y reversed)
        const u = ((t * 0.18 + cg.index * 0.25) % 1);
        const z = -1.62 + u * 3.24;
        const fade = Math.min(1, Math.min(u * 6, (1 - u) * 6));
        cg.node.position.z = z;
        cg.node.position.y = cg.baseY + Math.sin(t * 3 + cg.index) * 0.012;
        cg.node.scale.setScalar(Math.max(0.001, fade));
      }
    }

    // 6. Gliding Ice Skaters tracing two cleanly separated oval arcs strictly upright on the crystal pond!
    if (skaterA) {
      const a = t * 0.52;
      const cx = -0.92 + Math.cos(a) * 0.78;
      const cz = 1.08 + Math.sin(a) * 0.64;
      const dx = -Math.sin(a) * 0.78;
      const dz = Math.cos(a) * 0.64;
      skaterA.position.x = cx;
      skaterA.position.z = cz;
      skaterA.rotation.set(0, Math.atan2(-dz, dx), Math.sin(a * 2) * 0.07);
    }
    if (skaterB) {
      const a = -t * 0.52 + 0.8;
      const cx = 0.58 + Math.cos(a) * 0.72;
      const cz = 0.96 + Math.sin(a) * 0.58;
      const dx = Math.sin(a) * 0.72;
      const dz = -Math.cos(a) * 0.58;
      skaterB.position.x = cx;
      skaterB.position.z = cz;
      skaterB.rotation.set(0, Math.atan2(-dz, dx), Math.cos(a * 2) * 0.07);
    }

    // 7. Santa's Sleigh & Harnessed Prancing Reindeer + Twinkling Sparkles
    if (sleighRig) {
      sleighRig.position.y = sleighBaseY + Math.sin(t * 2.1) * 0.045;
      sleighRig.rotation.z = Math.sin(t * 2.1 - 0.5) * 0.025;
    }
    if (reindeerL) {
      reindeerL.position.y = Math.max(0, Math.sin(t * 3.4) * 0.06);
      reindeerL.rotation.z = Math.sin(t * 3.4) * 0.045;
    }
    if (reindeerR) {
      reindeerR.position.y = Math.max(0, Math.sin(t * 3.4 + 1.4) * 0.06);
      reindeerR.rotation.z = Math.sin(t * 3.4 + 1.4) * 0.045;
    }
    for (const sp of sparkles) {
      const pulse = 0.65 + 0.45 * Math.sin(t * 4.5 + sp.phase);
      sp.node.scale.setScalar(pulse);
      sp.node.position.y = sp.basePos.y + Math.sin(t * 2.4 + sp.phase) * 0.10;
      sp.node.rotation.y = t * 1.6 + sp.phase;
    }

    // 8. Winter Steam Train subtle chug rhythm
    if (trainRig) {
      trainRig.position.y = trainBaseY + Math.abs(Math.sin(t * 7.5)) * 0.018;
      trainRig.rotation.z = Math.sin(t * 7.5) * 0.008;
    }

    // 9. Pulsing Christmas Tree Star Topper
    if (starNode) {
      const s = 0.94 + 0.11 * Math.sin(t * 3.2);
      starNode.scale.setScalar(s);
      starNode.rotation.y = Math.sin(t * 0.9) * 0.28;
      starNode.position.y = starBaseY + Math.sin(t * 2.4) * 0.02;
    }

    // 10. Lone Winter Camp Reindeer calm breathing, Nutcracker poise & cheerful Gingy cookie bounce!
    if (reindeerIdle) {
      reindeerIdle.rotation.set(0, -2.42 + Math.sin(t * 0.75) * 0.06, 0);
    }
    if (nutcrackerL) nutcrackerL.rotation.set(0, 0.18 + Math.sin(t * 1.1) * 0.025, 0);
    if (nutcrackerR) nutcrackerR.rotation.set(0, -0.18 - Math.sin(t * 1.1 + 0.6) * 0.025, 0);
    if (gingyNode) {
      gingyNode.position.y = gingyBaseY + Math.abs(Math.sin(t * 3.1)) * 0.028;
      gingyNode.rotation.set(0, 0.26 + Math.sin(t * 1.6) * 0.12, Math.sin(t * 3.1) * 0.05);
    }

    // 11. Energetic Gingerbread Baking Table: joyful waving arm, head tilt, swinging dangling feet, twinkling fairy bulbs & steaming hot cocoa!
    if (waveArmNode) {
      waveArmNode.rotation.set(0, 0, Math.sin(t * 4.4) * 0.22);
    }
    if (gingyHeadNode) {
      gingyHeadNode.rotation.set(Math.sin(t * 4.4) * 0.045, Math.sin(t * 1.8) * 0.08, Math.sin(t * 2.2) * 0.085);
    }
    if (bakerLegL) {
      bakerLegL.rotation.set(0.08 + Math.sin(t * 3.1) * 0.16, 0, 0);
    }
    if (bakerLegR) {
      bakerLegR.rotation.set(0.08 - Math.sin(t * 3.1) * 0.16, 0, 0);
    }
    if (marshmallowsNode) {
      marshmallowsNode.position.y = marshmallowsBaseY + Math.sin(t * 2.3) * 0.014;
      marshmallowsNode.rotation.y = t * 0.18;
    }
    for (const fb of fairyBulbs) {
      const tw = 0.88 + 0.22 * Math.sin(t * 4.6 + fb.phase);
      fb.node.scale.set(fb.baseScale.x * tw, fb.baseScale.y * tw, fb.baseScale.z * tw);
    }
    for (const su of steamUniforms) {
      su.value = t;
    }
  };

  const dispose = () => {
    disposed = true;
    for (const pf of proceduralFires) pf.dispose();
    proceduralFires.length = 0;
    for (const d of ownedDisposables) d.dispose();
    ownedDisposables.length = 0;
    // Cached geometries and materials belong to templateCache (shared across mounts)
    root.clear();
  };

  return { object: root, update, dispose, ready };
}
