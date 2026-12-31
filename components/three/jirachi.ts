// Jirachi: fully skeletally rigged 74-bone Pokémon character (pm0385) loaded from /models/jirachi.v1.glb.
// Animates every part organically: floating hover & breathing, head gaze & tilt, kicking little feet,
// arms & hands (waving, dancing, flying, holding a single flower in its right hand, or cradling a bouquet
// in both hands), 6-joint billowing back streamer ribbons, fluttering star-tip wish tags, sleeve feelers,
// and live UV sprite-sheet facial expressions (blinking/happy/shy eyes, smiling/laughing/kissing mouth,
// and the iconic True Belly Eye that gently peeks open during magical wishes & pokes!).
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Move } from "@/lib/flower-spec";
import { feelings } from "@/lib/lexicon";
import { smooth } from "./flora";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";
import { createJirachiVoice, JIRACHI_VOICE_CLIPS } from "./jirachi-voice";

const MODEL_URL = "/models/jirachi.v1.glb";
/** Target height in scene units (comparable to WALL-E 0.78, Snowman 0.90, EVE 1.00). */
export const JIRACHI_HEIGHT = 0.88;
/** Ground clearance footprint radius for staging & obstacle avoidance. */
export const JIRACHI_ROOM = 0.24;
/** Natural levitation height above the ground/stage. */
const HOVER_Y = 0.16;

const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

/* ---------- UV Sprite-Sheet Frame Tables ----------
 * glTF loads textures with flipY = false, wrapS = wrapT = RepeatWrapping.
 * Base UVs sit in Row 3 (bottom row, v ∈ [0.75, 1.0], Col 0 u ∈ [0.0, 0.5]).
 * Shifting offset.y by -0.25 moves UP one row in the PNG; offset.x by +0.5 moves to Col 1.
 * Note: face UVs are V-inverted on the mesh, so we verify exact frames in 3D.
 */
type UvFrame = readonly [number, number];

// Material_37 (Face Eyes, 2 cols × 4 rows; NEVER touch Col 1 Row 0 red cell!)
const EYE_FRAMES = {
  open:      [0.0,  0.00] as UvFrame, // Col 0, Row 3: wide open sparkly eyes
  half:      [0.0, -0.25] as UvFrame, // Col 0, Row 2: half-closed blink transition
  closed:    [0.0, -0.50] as UvFrame, // Col 0, Row 1 (V-inverted on mesh -> u_u peaceful closed blink)
  happy:     [0.5, -0.25] as UvFrame, // Col 1, Row 2 (V-inverted on mesh -> ^ ^ joyful smiling eyes)
  shy:       [0.0, -0.75] as UvFrame, // Col 0, Row 0: tightly closed shy / teary eyes
  playful:   [0.5, -0.50] as UvFrame, // Col 1, Row 1: cheerful playful look
  focused:   [0.5,  0.00] as UvFrame, // Col 1, Row 3: focused / determined look
} as const;
type EyeExpr = keyof typeof EYE_FRAMES;

// Material_38 (Mouth, 2 cols × 4 rows; NEVER touch Col 1 Row 0 / Row 1 red cells!)
const MOUTH_FRAMES = {
  smile:     [0.0,  0.00] as UvFrame, // Col 0, Row 3: cute closed smile
  openSmall: [0.0, -0.25] as UvFrame, // Col 0, Row 2: gentle open happy smile
  openWide:  [0.0, -0.50] as UvFrame, // Col 0, Row 1: big joyful open laugh (:D)
  pout:      [0.0, -0.75] as UvFrame, // Col 0, Row 0: soft shy curve
  o:         [0.5,  0.00] as UvFrame, // Col 1, Row 3: cute round (:o) singing / kiss / awe
  soft:      [0.5, -0.25] as UvFrame, // Col 1, Row 2: small gentle curve
} as const;
type MouthExpr = keyof typeof MOUTH_FRAMES;

// Material_36 (Belly Third Eye, 1 col × 4 rows; NEVER touch Row 0 red cell!)
const BELLY_FRAMES = {
  closed: [0.0,  0.00] as UvFrame, // Row 3: sleeping closed belly eye
  half:   [0.0, -0.25] as UvFrame, // Row 2: half-open peeking golden-teal eye
  open:   [0.0, -0.50] as UvFrame, // Row 1: wide-open True Wish Eye
} as const;
type BellyExpr = keyof typeof BELLY_FRAMES;

/* ---------- Shared Template Loading ---------- */

let templatePromise: Promise<{ scene: THREE.Object3D; scale: number; minY: number; centerX: number; centerZ: number }> | null = null;

function loadJirachiTemplate() {
  if (!templatePromise) {
    templatePromise = loadModel(MODEL_URL).then(scene => {
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = JIRACHI_HEIGHT / Math.max(0.01, size.y);
      scene.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const m = o.material as THREE.MeshStandardMaterial;
        if (m && "roughness" in m) {
          m.roughness = 0.72;
          m.metalness = 0.02;
        }
      });
      share(scene);
      return { scene, scale, minY: box.min.y, centerX: center.x, centerZ: center.z };
    });
    templatePromise.catch(() => { templatePromise = null; });
  }
  return templatePromise;
}

/* ---------- Rig Bone Wrapper (World-Axis Rotation Helper) ---------- */

type BoneRec = {
  o: THREE.Object3D;
  q0: THREE.Quaternion;
  p0: THREE.Vector3;
  /** World quaternion of this bone at rest (in model root space). */
  w: THREE.Quaternion;
  wInv: THREE.Quaternion;
};

type JirachiRig = {
  root: THREE.Group;
  bones: Map<string, BoneRec>;
  eyeTex: THREE.Texture | null;
  mouthTex: THREE.Texture | null;
  bellyTex: THREE.Texture | null;
  /** Independent pure-white anime glow intensity (0..1) for the 3 wish paper tags: x=top, y=left, z=right. */
  wishGlow: { value: THREE.Vector3 };
  wishTime: { value: number };
  modelScale: number;
};

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();

/** Resets a bone to its exact rest quaternion. */
function resetBone(b?: BoneRec) {
  if (b) b.o.quaternion.copy(b.q0);
}

/** Rotates a bone around a MODEL-SPACE axis (RIGHT / UP / FWD) without fighting local FBX joint axes! */
function turnBone(b: BoneRec | undefined, modelAxis: THREE.Vector3, radians: number) {
  if (!b || Math.abs(radians) < 1e-6) return;
  tmpQ.setFromAxisAngle(modelAxis, radians);
  // localDelta = wInv * qWorld * w  =>  q = q * localDelta
  tmpQ2.copy(b.wInv).multiply(tmpQ).multiply(b.w);
  b.o.quaternion.multiply(tmpQ2);
}

function buildRig(tpl: { scene: THREE.Object3D; scale: number; minY: number; centerX: number; centerZ: number }): JirachiRig {
  const clone = cloneSkinned(tpl.scene);
  const root = new THREE.Group();
  const inner = new THREE.Group();
  clone.position.set(-tpl.centerX, -tpl.minY, -tpl.centerZ);
  inner.scale.setScalar(tpl.scale);
  inner.add(clone);
  root.add(inner);
  root.updateMatrixWorld(true);

  const bones = new Map<string, BoneRec>();
  clone.traverse(o => {
    if (!(o as THREE.Bone).isBone) return;
    const w = o.getWorldQuaternion(new THREE.Quaternion());
    bones.set(o.name, {
      o,
      q0: o.quaternion.clone(),
      p0: o.position.clone(),
      w,
      wInv: w.clone().invert(),
    });
  });

  // Give this Jirachi instance its own UV-offsettable textures for Belly Eye (#36), Face Eyes (#37), and Mouth (#38),
  // plus a surgical per-vertex 3-tag pure-white anime wish-paper glow on Material_35 (top, left & right tanzaku strips).
  let eyeTex: THREE.Texture | null = null;
  let mouthTex: THREE.Texture | null = null;
  let bellyTex: THREE.Texture | null = null;
  const wishGlow = { value: new THREE.Vector3(0, 0, 0) };
  const wishTime = { value: 0 };

  const cloneFaceTexture = (mesh: THREE.Mesh) => {
    const srcMat = mesh.material as THREE.MeshStandardMaterial;
    const mat = srcMat.clone();
    mat.roughness = 0.65;
    mat.metalness = 0.0;
    let tex: THREE.Texture | null = null;
    if (mat.map) {
      tex = mat.map.clone();
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      // Keep the shared source image alive while allowing per-instance UV offset animation!
      tex.userData.shared = true;
      mat.map = tex;
    }
    mesh.material = mat;
    return tex;
  };

  const attachWishTagGlow = (mesh: THREE.SkinnedMesh) => {
    const geo = mesh.geometry.clone();
    const skinIdx = geo.getAttribute("skinIndex");
    const skinWt = geo.getAttribute("skinWeight");
    const count = geo.getAttribute("position").count;
    const tagWeights = new Float32Array(count * 3);

    if (skinIdx && skinWt && mesh.skeleton) {
      const topSet = new Set<number>();
      const leftSet = new Set<number>();
      const rightSet = new Set<number>();
      mesh.skeleton.bones.forEach((b, idx) => {
        if (/^(?:Feeler[123]_01|EndFeeler3_01)/.test(b.name)) topSet.add(idx);
        else if (/^(?:LFeelerB[123]_0|EndLFeelerB3_0)/.test(b.name)) leftSet.add(idx);
        else if (/^(?:RFeelerB[123]_0|EndRFeelerB3_0)/.test(b.name)) rightSet.add(idx);
      });
      for (let i = 0; i < count; i++) {
        let wt = 0, wl = 0, wr = 0;
        for (let k = 0; k < 4; k++) {
          const j = Math.round(skinIdx.getComponent(i, k));
          const w = skinWt.getComponent(i, k);
          if (topSet.has(j)) wt += w;
          else if (leftSet.has(j)) wl += w;
          else if (rightSet.has(j)) wr += w;
        }
        // Clean sharp edge right where the 3 cyan paper strips meet the yellow star crown tips
        tagWeights[i * 3 + 0] = THREE.MathUtils.smoothstep(wt, 0.22, 0.58);
        tagWeights[i * 3 + 1] = THREE.MathUtils.smoothstep(wl, 0.22, 0.58);
        tagWeights[i * 3 + 2] = THREE.MathUtils.smoothstep(wr, 0.22, 0.58);
      }
    }
    geo.setAttribute("aWishTag", new THREE.BufferAttribute(tagWeights, 3));
    mesh.geometry = geo;

    const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
    mat.customProgramCacheKey = () => "jirachi-wish-tags-v1";
    mat.onBeforeCompile = shader => {
      shader.uniforms.uWishGlow = wishGlow;
      shader.uniforms.uWishTime = wishTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec3 aWishTag;\nvarying vec3 vWishTag;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvWishTag = aWishTag;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uWishGlow;\nuniform float uWishTime;\nvarying vec3 vWishTag;",
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float wishMask = clamp(vWishTag.x * uWishGlow.x + vWishTag.y * uWishGlow.y + vWishTag.z * uWishGlow.z, 0.0, 1.0);
          if (wishMask > 0.001) {
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.996, 0.988), smoothstep(0.0, 0.78, wishMask));
          }`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float wishEmit = clamp(vWishTag.x * uWishGlow.x + vWishTag.y * uWishGlow.y + vWishTag.z * uWishGlow.z, 0.0, 1.0);
          if (wishEmit > 0.001) {
            float wishShimmer = 0.92 + 0.14 * sin(uWishTime * 11.5 + vWishTag.x * 2.1 + vWishTag.y * 4.3);
            totalEmissiveRadiance += vec3(2.05, 2.12, 2.32) * pow(wishEmit, 1.08) * wishShimmer;
          }`,
        );
    };
    mesh.material = mat;
  };

  clone.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const matName = (o.material as THREE.Material)?.name || "";
    const meshName = o.name || "";
    if (/36/.test(matName) || /36/.test(meshName)) {
      bellyTex = cloneFaceTexture(o);
    } else if (/37/.test(matName) || /37/.test(meshName)) {
      eyeTex = cloneFaceTexture(o);
    } else if (/38/.test(matName) || /38/.test(meshName)) {
      mouthTex = cloneFaceTexture(o);
    } else if ((/35/.test(matName) || /35/.test(meshName)) && (o as THREE.SkinnedMesh).isSkinnedMesh) {
      attachWishTagGlow(o as THREE.SkinnedMesh);
    }
  });

  return { root, bones, eyeTex, mouthTex, bellyTex, wishGlow, wishTime, modelScale: tpl.scale };
}

function setUv(tex: THREE.Texture | null, frame: UvFrame) {
  if (!tex) return;
  if (tex.offset.x !== frame[0] || tex.offset.y !== frame[1]) {
    tex.offset.set(frame[0], frame[1]);
  }
}

/** Tiny magical golden wish-star sparkles orbiting gently around Jirachi. */
function buildWishSparkles() {
  const group = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(0.014, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe88a, transparent: true, opacity: 0.85, depthWrite: false });
  const stars: { m: THREE.Mesh; phase: number; r: number; y: number; speed: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(geo, mat);
    group.add(m);
    stars.push({
      m,
      phase: (i / 6) * Math.PI * 2,
      r: 0.28 + (i % 3) * 0.08,
      y: 0.22 + (i % 4) * 0.17,
      speed: 0.65 + (i % 3) * 0.22,
    });
  }
  const goldCol = new THREE.Color(0xffe88a);
  const wishWhiteCol = new THREE.Color(0xffffff);
  const update = (t: number, boost: number, wishLevel = 0) => {
    mat.color.copy(goldCol).lerp(wishWhiteCol, THREE.MathUtils.clamp(wishLevel, 0, 1));
    mat.opacity = 0.85 + wishLevel * 0.15;
    for (const s of stars) {
      const a = t * s.speed * (1 + boost * 0.8 + wishLevel * 0.7) + s.phase;
      const rad = s.r * (1 + boost * 0.22 + wishLevel * 0.16);
      s.m.position.set(Math.cos(a) * rad, s.y + Math.sin(t * 2.1 + s.phase) * 0.06, Math.sin(a) * rad);
      const pulse = 0.55 + 0.45 * Math.sin(t * 4.4 + s.phase * 2.3);
      s.m.scale.setScalar((0.6 + boost * 0.55 + wishLevel * 0.42) * pulse);
      s.m.rotation.y = a * 2;
      s.m.rotation.z = t * 1.6 + s.phase;
    }
  };
  return { group, update };
}

export type JirachiFlightZone = {
  /** Max lateral X excursion from staging anchor (world units). */
  rx: number;
  /** Max backward (-Z) depth excursion into the scene. */
  rzBack: number;
  /** Max forward (+Z) excursion toward the viewer. */
  rzFront: number;
  /** Minimum hover altitude above local ground/stage. */
  yMin: number;
  /** Maximum soar altitude above local ground/stage. */
  yMax: number;
  /** Base cruise speed (world units / sec). */
  speed: number;
  /** Camera-follow strength (0 = stationary camera, 0.45–0.6 = partner framing, 1.0 = full cinematic follow). */
  cameraFollow: number;
};

export type JirachiCritter = Critter & {
  /** World-space point tracked by the smooth cinematic camera while Jirachi is flying. */
  followTarget: THREE.Object3D;
  /** True when this Jirachi is actively running its 3D curved flight simulation. */
  isFlying: boolean;
  /** Scene-adapted camera-follow strength (0..1). */
  followWeight: number;
};

const DEFAULT_FLIGHT_ZONE: JirachiFlightZone = {
  rx: 0.95,
  rzBack: 0.9,
  rzFront: 0.65,
  yMin: 0.22,
  yMax: 0.9,
  speed: 0.68,
  cameraFollow: 0.78,
};

/** Small fast deterministic PRNG (Mulberry32) for organic non-repeating flight curves. */
function makeRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shortest signed angular difference in [-PI, PI] so yaw steering never snaps or spins backwards. */
function wrapAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/** Centripetal Catmull-Rom interpolation (alpha = 0.5): C1-smooth, cusp-free, overshoot-free 3D curves. */
function evalCentripetalCR(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  u: number,
  out: THREE.Vector3,
) {
  const d01 = Math.max(1e-4, Math.sqrt(p0.distanceTo(p1)));
  const d12 = Math.max(1e-4, Math.sqrt(p1.distanceTo(p2)));
  const d23 = Math.max(1e-4, Math.sqrt(p2.distanceTo(p3)));
  const t0 = 0;
  const t1 = d01;
  const t2 = t1 + d12;
  const t3 = t2 + d23;
  const t = t1 + (t2 - t1) * u;

  const l01 = (t1 - t) / (t1 - t0), r01 = (t - t0) / (t1 - t0);
  const l12 = (t2 - t) / (t2 - t1), r12 = (t - t1) / (t2 - t1);
  const l23 = (t3 - t) / (t3 - t2), r23 = (t - t2) / (t3 - t2);

  const a1x = p0.x * l01 + p1.x * r01, a1y = p0.y * l01 + p1.y * r01, a1z = p0.z * l01 + p1.z * r01;
  const a2x = p1.x * l12 + p2.x * r12, a2y = p1.y * l12 + p2.y * r12, a2z = p1.z * l12 + p2.z * r12;
  const a3x = p2.x * l23 + p3.x * r23, a3y = p2.y * l23 + p3.y * r23, a3z = p2.z * l23 + p3.z * r23;

  const lb1 = (t2 - t) / (t2 - t0), rb1 = (t - t0) / (t2 - t0);
  const lb2 = (t3 - t) / (t3 - t1), rb2 = (t - t1) / (t3 - t1);

  const b1x = a1x * lb1 + a2x * rb1, b1y = a1y * lb1 + a2y * rb1, b1z = a1z * lb1 + a2z * rb1;
  const b2x = a2x * lb2 + a3x * rb2, b2y = a2y * lb2 + a3y * rb2, b2z = a2z * lb2 + a3z * rb2;

  return out.set(b1x * l12 + b2x * r12, b1y * l12 + b2y * r12, b1z * l12 + b2z * r12);
}

/**
 * Infinite procedural 3D curved flight generator.
 * Chains randomized organic motifs — sweeping S-curves, spiral curls, meandering waves, and horizon swoops —
 * strictly inside the scene's safe flight envelope so Jirachi never repeats a mechanical pattern.
 */
function createFlightSim(zone: JirachiFlightZone, seed: number, baseFacing: number) {
  const rng = makeRng(seed);
  const clampPoint = (x: number, y: number, z: number) =>
    new THREE.Vector3(
      THREE.MathUtils.clamp(x, -zone.rx, zone.rx),
      THREE.MathUtils.clamp(y, zone.yMin, zone.yMax),
      THREE.MathUtils.clamp(z, -zone.rzBack, zone.rzFront),
    );
  const randRange = (a: number, b: number) => a + rng() * (b - a);

  const yMid = (zone.yMin + zone.yMax) * 0.5;
  const ySpan = Math.max(0.12, (zone.yMax - zone.yMin) * 0.5);
  const zMid = (zone.rzFront - zone.rzBack) * 0.5;
  const zSpan = Math.max(0.15, (zone.rzFront + zone.rzBack) * 0.5);

  const pts: THREE.Vector3[] = [];
  let lastMotif = -1;

  const pushSafe = (x: number, y: number, z: number) => {
    const p = clampPoint(x, y, z);
    const prev = pts[pts.length - 1];
    const minSep = Math.max(0.24, Math.min(zone.rx, zSpan) * 0.36);
    if (prev && prev.distanceTo(p) < minSep) {
      const dx = p.x - prev.x || (rng() > 0.5 ? 1 : -1);
      const dz = p.z - prev.z || (rng() > 0.5 ? 1 : -1);
      const len = Math.hypot(dx, dz) || 1;
      p.x = THREE.MathUtils.clamp(prev.x + (dx / len) * minSep, -zone.rx, zone.rx);
      p.z = THREE.MathUtils.clamp(prev.z + (dz / len) * minSep, -zone.rzBack, zone.rzFront);
    }
    pts.push(p);
  };

  // Start gracefully centered right near the staging spot so frame 0 looks composed, then sweep smoothly out!
  const initSide = rng() > 0.5 ? 1 : -1;
  pts.push(clampPoint(-initSide * zone.rx * 0.28, yMid - ySpan * 0.12, zone.rzFront * 0.25));
  pts.push(clampPoint(0, yMid - ySpan * 0.1, 0));
  pushSafe(initSide * zone.rx * 0.45, yMid + ySpan * 0.22, -zone.rzBack * 0.22);

  const appendMotif = () => {
    const cur = pts[pts.length - 1];
    // Pick one of 4 organic curved motifs without repeating the same motif twice in a row
    let motif = Math.floor(rng() * 4);
    if (motif === lastMotif) motif = (motif + 1 + Math.floor(rng() * 3)) % 4;
    lastMotif = motif;

    if (motif === 0) {
      // Sweeping S-curve across X & Z with graceful climb & dip
      const side = cur.x >= 0 ? -1 : 1;
      const zA = randRange(-zone.rzBack * 0.82, zone.rzFront * 0.45);
      const zB = randRange(-zone.rzBack * 0.72, zone.rzFront * 0.85);
      pushSafe(side * zone.rx * randRange(0.45, 0.92), randRange(zone.yMin + ySpan * 0.4, zone.yMax), zA);
      pushSafe(-side * zone.rx * randRange(0.35, 0.85), randRange(zone.yMin + 0.04, yMid + ySpan * 0.25), (zA + zB) * 0.5);
      pushSafe(side * zone.rx * randRange(0.25, 0.78), randRange(yMid - ySpan * 0.15, zone.yMax * 0.94), zB);
    } else if (motif === 1) {
      // Graceful spiral / curl loop in XZ with rising or descending helix
      const dir = rng() > 0.5 ? 1 : -1;
      const loopR = Math.min(zone.rx, zSpan) * randRange(0.42, 0.72);
      const cx = THREE.MathUtils.clamp(cur.x * 0.45 + randRange(-zone.rx * 0.35, zone.rx * 0.35), -zone.rx + loopR, zone.rx - loopR);
      const cz = THREE.MathUtils.clamp(zMid + randRange(-zSpan * 0.3, zSpan * 0.3), -zone.rzBack + loopR, zone.rzFront - loopR);
      const startA = Math.atan2(cur.z - cz, cur.x - cx);
      const climbDir = cur.y > yMid ? -1 : 1;
      for (let i = 1; i <= 4; i++) {
        const a = startA + dir * (i * Math.PI * 0.52);
        const rShrink = loopR * (1 - i * 0.09);
        const yStep = THREE.MathUtils.clamp(cur.y + climbDir * ySpan * (i * 0.26), zone.yMin + 0.04, zone.yMax);
        pushSafe(cx + Math.cos(a) * rShrink, yStep, cz + Math.sin(a) * rShrink);
      }
    } else if (motif === 2) {
      // Playful meandering curved wave weaving in X, Y & Z
      const stepSign = cur.x > 0 ? -1 : 1;
      const startX = cur.x;
      const targetX = stepSign * zone.rx * randRange(0.55, 0.92);
      for (let i = 1; i <= 3; i++) {
        const f = i / 3;
        const wiggle = (i % 2 === 1 ? 1 : -1) * zSpan * randRange(0.38, 0.68);
        const wx = THREE.MathUtils.lerp(startX, targetX, f);
        const wz = THREE.MathUtils.clamp(zMid + wiggle, -zone.rzBack * 0.88, zone.rzFront * 0.88);
        const wy = i === 2 ? randRange(zone.yMin + 0.04, yMid) : randRange(yMid, zone.yMax);
        pushSafe(wx, wy, wz);
      }
    } else {
      // Scenic horizon swoop: glide deeper into -Z sky, then swoop joyfully forward toward viewer!
      const sideA = cur.x >= 0 ? -1 : 1;
      pushSafe(sideA * zone.rx * randRange(0.35, 0.85), randRange(yMid + ySpan * 0.25, zone.yMax), -zone.rzBack * randRange(0.68, 0.96));
      pushSafe(-sideA * zone.rx * randRange(0.25, 0.72), randRange(yMid + ySpan * 0.1, zone.yMax * 0.95), -zone.rzBack * randRange(0.35, 0.75));
      pushSafe(randRange(-zone.rx * 0.55, zone.rx * 0.55), randRange(zone.yMin + 0.06, yMid + ySpan * 0.1), zone.rzFront * randRange(0.55, 0.92));
    }
  };

  while (pts.length < 8) appendMotif();

  let u = 0;
  let segLen = Math.max(0.25, pts[1].distanceTo(pts[2]));
  let curYaw = baseFacing;
  let curRoll = 0;
  let curPitch = 0.08;
  let curSpeed = zone.speed;

  const pos = pts[1].clone();
  const prevSample = new THREE.Vector3();
  const nextSample = new THREE.Vector3();
  const vel = new THREE.Vector3(0, 0, 1);
  const acc = new THREE.Vector3();

  const sampleAt = (uVal: number, out: THREE.Vector3) => {
    if (uVal < 0) {
      evalCentripetalCR(pts[0], pts[1], pts[2], pts[3], 0, out);
      return out;
    }
    if (uVal > 1) {
      evalCentripetalCR(pts[1], pts[2], pts[3], pts[4], Math.min(1, uVal - 1), out);
      return out;
    }
    return evalCentripetalCR(pts[0], pts[1], pts[2], pts[3], uVal, out);
  };

  const step = (dt: number, t: number) => {
    // Gentle organic speed breathing: glides smoothly slower on tight curls, brisker on open arcs
    const speedPulse = 0.86 + 0.22 * Math.sin(t * 0.73) + 0.1 * Math.cos(t * 1.29);
    const desiredSpeed = zone.speed * speedPulse;
    curSpeed += (desiredSpeed - curSpeed) * (1 - Math.exp(-dt * 3.5));

    if (dt > 0) {
      u += (curSpeed * dt) / Math.max(0.22, segLen);
      while (u >= 1) {
        u -= 1;
        pts.shift();
        while (pts.length < 8) appendMotif();
        segLen = Math.max(0.25, pts[1].distanceTo(pts[2]));
      }
    }

    evalCentripetalCR(pts[0], pts[1], pts[2], pts[3], u, pos);
    const eps = 0.03;
    sampleAt(u - eps, prevSample);
    sampleAt(u + eps, nextSample);

    // Smooth central-difference tangent velocity & curvature acceleration
    vel.subVectors(nextSample, prevSample).multiplyScalar(segLen / (2 * eps));
    const speedMag = vel.length();
    if (speedMag > 1e-4) vel.divideScalar(speedMag);
    else vel.set(0, 0, 1);

    // Second derivative for true aerodynamic turn banking
    acc.copy(nextSample).add(prevSample).addScaledVector(pos, -2).multiplyScalar(1 / (eps * eps));

    // Heading yaw: steer gracefully into curves while keeping Jirachi warmly expressive toward the viewer!
    const travelYaw = Math.atan2(vel.x, vel.z);
    // When swooping near the front or gliding sideways, bias softly toward the camera so Jirachi's face shines;
    // when soaring across a sweeping turn or loop, turn naturally into the flight curve!
    const frontFactor = THREE.MathUtils.smoothstep(pos.z, -zone.rzBack * 0.2, zone.rzFront * 0.7);
    const rawRel = wrapAngle(travelYaw - baseFacing);
    // Keep yaw fluid across the full ±135° arc on deep sweeps, softening gently to ±65° when up front
    const maxYaw = THREE.MathUtils.lerp(2.25, 1.12, frontFactor * 0.65);
    const clampedTargetYaw = baseFacing + THREE.MathUtils.clamp(rawRel, -maxYaw, maxYaw);

    const yawEase = dt > 0 ? 1 - Math.exp(-dt * 4.2) : 1;
    curYaw += wrapAngle(clampedTargetYaw - curYaw) * yawEase;

    // Aerodynamic banking into turns (signed horizontal curvature)
    const horizCross = vel.x * acc.z - vel.z * acc.x;
    const targetRoll = THREE.MathUtils.clamp(-horizCross * 0.16, -0.36, 0.36);
    const rollEase = dt > 0 ? 1 - Math.exp(-dt * 5.2) : 1;
    curRoll += (targetRoll - curRoll) * rollEase;

    // Climb/dive forward lean
    const targetPitch = THREE.MathUtils.clamp(0.14 - vel.y * 0.34, -0.2, 0.34);
    const pitchEase = dt > 0 ? 1 - Math.exp(-dt * 4.8) : 1;
    curPitch += (targetPitch - curPitch) * pitchEase;

    return {
      pos,
      yaw: curYaw,
      roll: curRoll,
      pitch: curPitch,
      speedNorm: THREE.MathUtils.clamp(curSpeed / Math.max(0.2, zone.speed), 0.5, 1.5),
      bank: curRoll,
    };
  };

  return { step };
}

/* ---------- Staging & Live Animation ---------- */

export function jirachiCast(cast: {
  flower?: THREE.Object3D | null;
  bunch?: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[];
  facing?: number;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
  /** Scene-adapted 3D flight envelope for randomized organic curved flight & smooth camera follow. */
  flightZone?: JirachiFlightZone;
  /** Optional scene seed offset so each scene variation gets its own unique flight curve. */
  seed?: number;
  /** Returns true only when this canvas is visible on screen (prevents off-screen canvases from speaking). */
  isAudible?: () => boolean;
  /** Optional 3D shooting star controller so Jirachi's 3 wish papers ignite pure white in sync with each shooting star! */
  shootingStars?: {
    wishPulse(time: number): { active: number; progress: number; skyTarget: THREE.Vector3 | null };
    triggerWishStar(time: number): void;
  };
}, onReady?: () => void, motion = true): JirachiCritter {
  const group = new THREE.Group();
  const followTarget = new THREE.Object3D();
  followTarget.position.set(0, HOVER_Y + 0.34, 0);
  group.add(followTarget);
  const sparkles = buildWishSparkles();
  group.add(sparkles.group);
  // Soft celestial white wish aura light that illuminates Jirachi's hood & nearby blooms when the 3 wish papers blaze white
  const wishLight = new THREE.PointLight(0xf2f8ff, 0, 2.8, 1.8);
  wishLight.position.set(0, HOVER_Y + 0.56, 0.14);
  group.add(wishLight);

  const holding: "bunch" | "stem" | null = cast.bunch ? "bunch" : cast.flower ? "stem" : null;
  const stemHolder = new THREE.Group();
  const bunchHolder = new THREE.Group();
  if (cast.flower) {
    // Sized cleanly to match Jirachi's little hand without blocking its eyes or smile
    cast.flower.scale.setScalar(0.40);
    cast.flower.position.set(0, -0.10, 0);
    stemHolder.add(cast.flower);
    stemHolder.visible = false;
    group.add(stemHolder);
  }
  if (cast.bunch) {
    // Generous hand-tied bouquet cradled cleanly between both star-sleeved hands
    cast.bunch.object.scale.setScalar(1.12);
    cast.bunch.object.position.set(0, -cast.bunch.tie * 1.12, 0);
    bunchHolder.add(cast.bunch.object);
    bunchHolder.visible = false;
    group.add(bunchHolder);
  }
  group.userData.held = cast.flower ? stemHolder : cast.bunch ? bunchHolder : null;

  const asked = cast.moves ?? [];
  const feeling = [...asked].reverse().find(m => feelings.includes(m));
  const actions = asked.filter((m, i) => !feelings.includes(m) && asked.indexOf(m) === i);
  const flying = actions.includes("fly");
  const dancing = actions.includes("dance") || actions.includes("spin");
  const waving = actions.includes("wave") || actions.includes("clap");
  const giving = actions.includes("give") || actions.includes("hug");
  const sniffing = actions.includes("sniff");
  const kissing = actions.includes("kiss");

  const flightZone = cast.flightZone ?? DEFAULT_FLIGHT_ZONE;
  const flightSeed = motion
    ? (((Math.random() * 0x7fffffff) | 0) ^ ((cast.seed ?? 17) * 2654435761)) >>> 0
    : ((cast.seed ?? 17) * 2654435761 + 1337) >>> 0;
  const facing = cast.facing ?? 0;
  const flightSim = flying ? createFlightSim(flightZone, flightSeed, facing) : null;
  const hoverPhase = (flightSeed % 997) * 0.013;
  const voice = createJirachiVoice();
  const voiceRng = makeRng((flightSeed ^ 0x9e3779b9) >>> 0);
  // Random initial greeting delay (1.6s–3.4s), then natural 4.5s–10.5s pauses between utterances
  let nextTalkAt = 1.6 + voiceRng() * 1.8;
  let lastClipIdx = -1;
  const pickNextClip = () => {
    let idx = Math.floor(voiceRng() * JIRACHI_VOICE_CLIPS.length);
    if (idx === lastClipIdx) idx = (idx + 1 + Math.floor(voiceRng() * (JIRACHI_VOICE_CLIPS.length - 1))) % JIRACHI_VOICE_CLIPS.length;
    lastClipIdx = idx;
    return idx;
  };
  const triggerVoice = (animTime: number, elapsedSinceBorn: number) => {
    const audible = Boolean(motion && group.visible && (cast.isAudible ? cast.isAudible() : true));
    const idx = pickNextClip();
    voice.speak(idx, animTime, audible);
    const clipDur = JIRACHI_VOICE_CLIPS[idx].duration;
    // Pause randomly 4.5s–10.5s after this clip finishes so Jirachi chats naturally instead of constantly
    nextTalkAt = elapsedSinceBorn + clipDur + 4.5 + voiceRng() * 6.0;
  };

  let rig: JirachiRig | null = null;
  let disposed = false;
  let born = -1;
  let prevT = -1;
  let pokeStart = -99;

  // Bone groups resolved once the GLB finishes loading
  let bWaist: BoneRec | undefined;
  let bHips: BoneRec | undefined;
  let bLFoot: BoneRec | undefined;
  let bRFoot: BoneRec | undefined;
  let bSpine1: BoneRec | undefined;
  let bSpine2: BoneRec | undefined;
  let bHead: BoneRec | undefined;
  let bHair1: BoneRec | undefined;
  let bHair2: BoneRec | undefined;
  let bTopFeelers: BoneRec[] = [];
  let bLEars: BoneRec[] = [];
  let bREars: BoneRec[] = [];
  let bLHair: BoneRec[] = [];
  let bRHair: BoneRec[] = [];
  let bLTag: BoneRec[] = [];
  let bRTag: BoneRec[] = [];
  let bLRibbon: BoneRec[] = [];
  let bRRibbon: BoneRec[] = [];
  let bLShoulder: BoneRec | undefined;
  let bLArm: BoneRec | undefined;
  let bLForeArm: BoneRec | undefined;
  let bLHand: BoneRec | undefined;
  let bLSleeves: BoneRec[] = [];
  let bRShoulder: BoneRec | undefined;
  let bRArm: BoneRec | undefined;
  let bRForeArm: BoneRec | undefined;
  let bRHand: BoneRec | undefined;
  let bRSleeves: BoneRec[] = [];

  const bindBones = (r: JirachiRig) => {
    const get = (name: string) => r.bones.get(name);
    const list = (names: string[]) => names.map(get).filter((b): b is BoneRec => Boolean(b));
    bWaist = get("Waist_03");
    bHips = get("Hips_04");
    bLFoot = get("LFoot_05");
    bRFoot = get("RFoot_07");
    bSpine1 = get("Spine1_09");
    bSpine2 = get("Spine2_010");
    bHead = get("Head_011");
    bHair1 = get("Hair1_013");
    bHair2 = get("Hair2_014");
    bTopFeelers = list(["Feeler1_016", "Feeler2_017", "Feeler3_018"]);
    bLEars = list(["LEar1_020", "LEar2_021"]);
    bREars = list(["REar1_030", "REar2_032"]);
    bLHair = list(["LHair1_023", "LHair2_024"]);
    bRHair = list(["RHair1_034", "RHair2_035"]);
    bLTag = list(["LFeelerB1_026", "LFeelerB2_027", "LFeelerB3_028"]);
    bRTag = list(["RFeelerB1_037", "RFeelerB2_038", "RFeelerB3_039"]);
    bLRibbon = list(["LFeelerA1_041", "LFeelerA2_042", "LFeelerA3_043", "LFeelerA4_044", "LFeelerA5_045", "LFeelerA6_046"]);
    bRRibbon = list(["RFeelerA1_057", "RFeelerA2_058", "RFeelerA3_059", "RFeelerA4_060", "RFeelerA5_061", "RFeelerA6_062"]);
    bLShoulder = get("LShoulder_048");
    bLArm = get("LArm_049");
    bLForeArm = get("LForeArm_050");
    bLHand = get("LHand_055");
    bLSleeves = list(["LFeelerC_051", "LFeelerD_053"]);
    bRShoulder = get("RShoulder_031");
    bRArm = get("RArm_064");
    bRForeArm = get("RForeArm_065");
    bRHand = get("RHand_070");
    bRSleeves = list(["RFeelerC_066", "RFeelerD_068"]);
  };

  const handLWorld = new THREE.Vector3();
  const handRWorld = new THREE.Vector3();
  const handRQuat = new THREE.Quaternion();
  const groupInvQ = new THREE.Quaternion();
  const holdOffset = new THREE.Vector3();
  const holdEuler = new THREE.Euler();
  const holdTiltQ = new THREE.Quaternion();

  const animateFrame = (e: number, t: number, dt: number) => {
    if (!rig) return;
    const pokeAge = t - pokeStart;
    const pokeEnv = pokeAge >= 0 && pokeAge < 2.6 ? Math.sin((pokeAge / 2.6) * Math.PI) : 0;

    // 0.5 Synchronized Anime Wish State (shooting star overhead, tap/poke wish, or periodic fallback wish)
    const starPulse = cast.shootingStars?.wishPulse(t) ?? { active: 0, progress: 0, skyTarget: null };
    const fallbackCycle = !cast.shootingStars ? (t % 11.0) : -1;
    const fallbackActive = fallbackCycle >= 1.2 && fallbackCycle <= 4.2
      ? smooth(1.2, 1.65, fallbackCycle) * (1 - smooth(3.35, 4.2, fallbackCycle))
      : 0;
    const fallbackProg = fallbackCycle >= 1.2 && fallbackCycle <= 4.2 ? (fallbackCycle - 1.2) / 3.0 : 0;

    const wishIntensity = Math.max(starPulse.active, pokeEnv, fallbackActive);
    // Sequential anime cascade charge (Left -> Right -> Top) as the wish begins, then all 3 blaze radiant pure white!
    const activeProg = starPulse.active >= pokeEnv && starPulse.active >= fallbackActive
      ? starPulse.progress
      : pokeEnv >= fallbackActive
        ? THREE.MathUtils.clamp(pokeAge / 2.6, 0, 1)
        : fallbackProg;
    const cascadeL = wishIntensity * smooth(0.00, 0.14, activeProg);
    const cascadeR = wishIntensity * smooth(0.07, 0.21, activeProg);
    const cascadeT = wishIntensity * smooth(0.14, 0.28, activeProg);
    rig.wishGlow.value.set(
      Math.max(cascadeT, pokeEnv * 0.95),
      Math.max(cascadeL, pokeEnv * 0.95),
      Math.max(cascadeR, pokeEnv * 0.95),
    );
    rig.wishTime.value = t;
    wishLight.intensity = wishIntensity * 1.35;

    // 1. Organic floating & curved 3D flight motion (non-repeating Catmull-Rom spline when flying,
    //    multi-harmonic organic drift when hovering so movement NEVER feels robotic!)
    const entry = smooth(0, 0.9, e);
    let hoverX = Math.sin(t * 0.71 + hoverPhase) * 0.03 + Math.cos(t * 1.13 + hoverPhase * 1.7) * 0.016;
    let hoverY = HOVER_Y + Math.sin(t * 1.87 + hoverPhase) * 0.044 + Math.cos(t * 0.93) * 0.014 + (1 - entry) * 0.25 + pokeEnv * 0.14;
    let hoverZ = Math.cos(t * 0.59 + hoverPhase * 0.8) * 0.024 + Math.sin(t * 1.07) * 0.012;
    let bodyYaw = facing + Math.sin(t * 0.61 + hoverPhase) * 0.09;
    let bodyTiltZ = Math.sin(t * 1.09 + hoverPhase) * 0.065;
    let bodyPitchX = Math.sin(t * 1.49 + hoverPhase) * 0.045;
    let flightSpeedNorm = 0;
    let flightBank = 0;

    if (flightSim) {
      const f = flightSim.step(dt, t);
      hoverX = f.pos.x;
      hoverY = f.pos.y + Math.sin(t * 2.3 + hoverPhase) * 0.028 + pokeEnv * 0.12;
      hoverZ = f.pos.z;
      bodyYaw = f.yaw;
      bodyTiltZ = f.roll;
      bodyPitchX = f.pitch;
      flightSpeedNorm = f.speedNorm;
      flightBank = f.bank;
    } else if (dancing) {
      hoverX = Math.sin(t * 2.4) * 0.08;
      hoverY = HOVER_Y + 0.04 + Math.abs(Math.sin(t * 3.2)) * 0.08 + pokeEnv * 0.1;
      bodyYaw = facing + Math.sin(t * 1.6) * 0.42 + (actions.includes("spin") ? t * 2.4 : 0);
      bodyTiltZ = Math.sin(t * 2.4) * 0.14;
    }
    if (pokeEnv > 0.01) {
      bodyYaw += Math.sin(pokeAge * Math.PI * 2 / 2.4) * 0.55;
    }

    rig.root.position.set(hoverX, hoverY, hoverZ);
    rig.root.rotation.order = "YXZ";
    rig.root.rotation.set(bodyPitchX, bodyYaw, bodyTiltZ);
    followTarget.position.set(hoverX, hoverY + 0.34, hoverZ);
    wishLight.position.set(hoverX, hoverY + 0.56, hoverZ + 0.14);
    sparkles.group.position.set(hoverX, hoverY - HOVER_Y, hoverZ);
    sparkles.update(t, (flying ? 0.55 + flightSpeedNorm * 0.35 : 0) + pokeEnv, wishIntensity);

    // 2. Reset all animated bones to rest before applying clean additive model-space rotations
    for (const b of rig.bones.values()) resetBone(b);

    // 3. Spine & breathing
    const breath = Math.sin(t * 2.05);
    turnBone(bWaist, RIGHT, breath * 0.04);
    turnBone(bSpine1, RIGHT, breath * 0.035);
    turnBone(bSpine2, RIGHT, breath * 0.04 + (giving ? 0.09 : 0));
    turnBone(bHips, RIGHT, -breath * 0.06 + (flying ? 0.18 : 0));

    // 4. Cute dangling / kicking feet while floating
    const kick = Math.sin(t * (dancing ? 5.6 : 2.6));
    turnBone(bLFoot, RIGHT, 0.22 + kick * 0.18 + (flying ? 0.25 : 0));
    turnBone(bRFoot, RIGHT, 0.22 - kick * 0.18 + (flying ? 0.25 : 0));
    turnBone(bLFoot, FWD, 0.06);
    turnBone(bRFoot, FWD, -0.06);

    // 4.5 Live voice scheduler & frame-accurate PCM lip-sync sampling
    if (motion && rig && group.visible && e >= nextTalkAt) {
      triggerVoice(t, e);
    }
    const v = voice.sample(t);

    // 5. Head: friendly gaze, curiosity tilt, vocal head bounce, and occasional loving glance at held flower
    const cycle = (t % 7.2) / 7.2;
    const glanceFlower = holding && cycle > 0.55 && cycle < 0.82 ? Math.sin(((cycle - 0.55) / 0.27) * Math.PI) : 0;
    const waveCycle = !flying && !dancing && (waving || (!holding && cycle > 0.18 && cycle < 0.44))
      ? (waving ? 1 : Math.sin(((cycle - 0.18) / 0.26) * Math.PI))
      : 0;
    const cheer = Math.max(pokeEnv, waveCycle * 0.85, dancing ? 0.8 : 0, giving ? 0.65 : 0);

    let headYaw = Math.sin(t * 0.85) * 0.18 - glanceFlower * (holding === "stem" ? 0.26 : 0.05);
    let headPitch = Math.sin(t * 1.35) * 0.08 + glanceFlower * 0.16 - cheer * 0.06 - v.amp * 0.095 - wishIntensity * 0.18;
    let headRoll = Math.sin(t * 1.1) * 0.11 + (feeling === "shy" ? 0.16 : 0) + glanceFlower * 0.1 + Math.sin(t * 9.0) * v.amp * 0.04;
    if (sniffing && holding) {
      headPitch += 0.22;
      headYaw -= holding === "stem" ? 0.18 : 0;
    }
    if (actions.includes("bow")) headPitch += Math.sin(t * 3.6) * 0.24 + 0.16;

    turnBone(bHead, UP, headYaw);
    turnBone(bHead, RIGHT, headPitch);
    turnBone(bHead, FWD, headRoll);

    // 6. Star points, ears & 3 tanzaku wish tags (soft breeze & bounce)
    turnBone(bHair1, RIGHT, -0.05 + Math.sin(t * 2.1) * 0.05);
    turnBone(bHair2, RIGHT, Math.sin(t * 2.1 - 0.4) * 0.06);
    // Keep top wish tag gently fluttering slightly forward (+Z, negative RIGHT rotation) so it never dips into the yellow star crown
    bTopFeelers.forEach((b, i) => {
      turnBone(b, RIGHT, -0.05 - Math.abs(Math.sin(t * 2.2 - i * 0.5)) * (0.04 + i * 0.02));
      turnBone(b, FWD, Math.cos(t * 1.9 - i * 0.5) * 0.05);
    });
    bLEars.forEach((b, i) => turnBone(b, FWD, Math.sin(t * 2.2 - i * 0.4) * 0.07));
    bREars.forEach((b, i) => turnBone(b, FWD, -Math.sin(t * 2.2 - i * 0.4 + 0.3) * 0.07));
    bLHair.forEach((b, i) => turnBone(b, FWD, Math.sin(t * 1.9 - i * 0.45) * 0.05));
    bRHair.forEach((b, i) => turnBone(b, FWD, -Math.sin(t * 1.9 - i * 0.45) * 0.05));
    bLTag.forEach((b, i) => {
      turnBone(b, FWD, Math.sin(t * 2.6 - i * 0.5) * (0.12 + i * 0.05));
      turnBone(b, RIGHT, Math.cos(t * 2.1 - i * 0.45) * 0.09);
    });
    bRTag.forEach((b, i) => {
      turnBone(b, FWD, -Math.sin(t * 2.6 - i * 0.5 + 0.5) * (0.12 + i * 0.05));
      turnBone(b, RIGHT, Math.cos(t * 2.1 - i * 0.45 + 0.4) * 0.09);
    });

    // 7. 6-joint billowing back streamer ribbons (LFeelerA1..6 & RFeelerA1..6) reacting to flight speed & banking!
    const ribbonAmp = flying ? 0.2 + flightSpeedNorm * 0.08 : dancing ? 0.2 : 0.14;
    const ribbonFreq = flying ? 3.8 + flightSpeedNorm * 0.9 : 2.7;
    const streamLift = flying ? -0.18 - flightSpeedNorm * 0.1 : -0.14;
    const bankTrail = flightBank * 0.32;
    bLRibbon.forEach((b, i) => {
      const wave = Math.sin(t * ribbonFreq - i * 0.62);
      const sway = Math.cos(t * (ribbonFreq * 0.72) - i * 0.55);
      turnBone(b, RIGHT, (i === 0 ? streamLift : 0) + wave * (ribbonAmp * (0.65 + i * 0.16)));
      turnBone(b, UP, (i === 0 ? 0.18 : 0) + bankTrail * (0.4 + i * 0.12) + sway * (0.08 + i * 0.025));
    });
    bRRibbon.forEach((b, i) => {
      const wave = Math.sin(t * ribbonFreq - i * 0.62 + 0.85);
      const sway = Math.cos(t * (ribbonFreq * 0.72) - i * 0.55 + 0.85);
      turnBone(b, RIGHT, (i === 0 ? streamLift : 0) + wave * (ribbonAmp * (0.65 + i * 0.16)));
      turnBone(b, UP, (i === 0 ? -0.18 : 0) + bankTrail * (0.4 + i * 0.12) - sway * (0.08 + i * 0.025));
    });

    // 8. Arms & Hands (Left arm = +X, Right arm = -X)
    const armBreath = Math.sin(t * 2.05) * 0.08;
    if (holding === "bunch") {
      // Cradling a bouquet with BOTH hands gracefully forward in front of chest!
      const sway = Math.sin(t * 1.65) * 0.06;
      const offer = giving ? 0.16 : 0;
      // Left arm (+X) curls forward & inward
      turnBone(bLShoulder, UP, -0.36);
      turnBone(bLArm, FWD, -0.44 + armBreath);
      turnBone(bLArm, UP, -0.64 + offer);
      turnBone(bLForeArm, UP, -0.46 + sway);
      turnBone(bLForeArm, RIGHT, -0.18);
      // Right arm (-X) mirrors forward & inward
      turnBone(bRShoulder, UP, 0.36);
      turnBone(bRArm, FWD, 0.44 - armBreath);
      turnBone(bRArm, UP, 0.64 - offer);
      turnBone(bRForeArm, UP, 0.46 + sway);
      turnBone(bRForeArm, RIGHT, -0.18);
    } else if (holding === "stem") {
      // Right arm (-X) holds the single flower cleanly off to the side so the bloom never hides Jirachi's face!
      const offer = (giving ? 0.16 : 0) + Math.sin(t * 1.8) * 0.05;
      turnBone(bRShoulder, UP, 0.14);
      turnBone(bRArm, FWD, 0.24 - armBreath);
      turnBone(bRArm, UP, 0.34 + offer);
      turnBone(bRForeArm, UP, 0.20);
      turnBone(bRForeArm, RIGHT, -0.24 - (sniffing ? 0.16 : 0));
      turnBone(bRHand, FWD, -0.16);

      // Free Left arm (+X) floats softly or waves cheerfully!
      if (waveCycle > 0.02 || pokeEnv > 0.02) {
        const w = Math.max(waveCycle, pokeEnv);
        turnBone(bLShoulder, FWD, 0.22 * w);
        turnBone(bLArm, FWD, -0.52 * (1 - w) + 0.62 * w);
        turnBone(bLArm, UP, -0.22);
        turnBone(bLForeArm, FWD, Math.sin(t * 8.5) * 0.36 * w);
      } else {
        turnBone(bLArm, FWD, -0.56 + armBreath + (flying ? 0.35 : 0));
        turnBone(bLArm, UP, -0.22 + Math.sin(t * 1.4) * 0.1);
        turnBone(bLForeArm, UP, -0.26);
      }
    } else {
      // Free floating arms: playful wave / dance / gentle levitation pose!
      const w = Math.max(waveCycle, pokeEnv);
      // Right arm waves on greeting/poke
      if (w > 0.02) {
        turnBone(bRShoulder, FWD, -0.22 * w);
        turnBone(bRArm, FWD, 0.54 * (1 - w) - 0.64 * w);
        turnBone(bRArm, UP, 0.24);
        turnBone(bRForeArm, FWD, Math.sin(t * 8.5) * 0.38 * w);
      } else {
        turnBone(bRArm, FWD, 0.54 - armBreath - (flying ? 0.42 : 0) - (dancing ? Math.sin(t * 3.2) * 0.35 : 0));
        turnBone(bRArm, UP, 0.22 + Math.sin(t * 1.35) * 0.12);
        turnBone(bRForeArm, UP, 0.28);
      }
      // Left arm balances & joins in on dance/poke
      turnBone(bLArm, FWD, -0.54 + armBreath + (flying ? 0.42 : 0) + (dancing ? Math.sin(t * 3.2 + 1.2) * 0.35 : 0) + pokeEnv * 0.55);
      turnBone(bLArm, UP, -0.22 - Math.sin(t * 1.35) * 0.12);
      turnBone(bLForeArm, UP, -0.28);
    }

    // Sleeve feelers flutter gently beneath arms
    bLSleeves.forEach((b, i) => turnBone(b, RIGHT, Math.sin(t * 3.0 - i * 0.6) * 0.14));
    bRSleeves.forEach((b, i) => turnBone(b, RIGHT, Math.sin(t * 3.0 - i * 0.6 + 0.5) * 0.14));

    // 9. Facial Expressions (Eyes + Mouth + True Belly Eye via live UV sprite-sheet!)
    const blinkCycle = t % 4.3;
    const isBlinking = blinkCycle > 4.02;
    const blinkHalf = (blinkCycle > 3.96 && blinkCycle <= 4.02) || (blinkCycle > 4.16 && blinkCycle <= 4.22);

    let eye: EyeExpr = "open";
    let mouth: MouthExpr = "smile";
    let belly: BellyExpr = "closed";

    if (feeling === "shy" || feeling === "sad") {
      eye = isBlinking ? "closed" : "shy";
      mouth = "pout";
    } else if (feeling === "surprised") {
      eye = isBlinking ? "closed" : "open";
      mouth = "o";
    } else if (kissing) {
      eye = "happy";
      mouth = "o";
    } else if (pokeEnv > 0.15) {
      eye = "happy";
      mouth = "smile";
      // During a joyful poke/wish, Jirachi's iconic golden-teal Belly Third Eye peeks open!
      belly = pokeEnv > 0.55 ? "open" : "half";
    } else if (cheer > 0.45 || feeling === "happy" || feeling === "love" || glanceFlower > 0.35 || sniffing) {
      eye = isBlinking ? "closed" : (cheer > 0.65 || feeling === "love" || sniffing ? "happy" : "open");
      mouth = "smile";
    } else {
      eye = isBlinking ? "closed" : blinkHalf ? "half" : "open";
      mouth = "smile";
    }

    // Real-time PokéPark voice lip-sync: opens Jirachi's mouth syllable-by-syllable ONLY while speaking!
    if (v.talking) {
      if (v.amp < 0.09) {
        mouth = feeling === "shy" || feeling === "sad" ? "pout" : "smile";
      } else if (v.amp < 0.32) {
        mouth = "openSmall";
      } else if (v.roundPeak) {
        mouth = "o";
      } else {
        mouth = "openWide";
      }
      // Bright joyful chirps crinkle Jirachi's eyes into happy ^ ^ smiles!
      if (v.amp > 0.52 && feeling !== "shy" && feeling !== "sad" && !isBlinking) {
        eye = "happy";
      }
    } else if (pokeEnv > 0.35 && feeling !== "shy" && feeling !== "sad") {
      // Brief joyful open smile right after poke even if voice clip was shorter than the 2.4s poke dance
      mouth = "openSmall";
    }

    // During a shooting star or magical wish pulse, Jirachi's iconic True Belly Eye opens wide in sync with the 3 glowing white wish tags!
    if (belly === "closed" && wishIntensity > 0.18) {
      belly = wishIntensity > 0.50 ? "open" : "half";
    }
    if (wishIntensity > 0.45 && feeling !== "shy" && feeling !== "sad" && !isBlinking) {
      eye = "happy";
    }

    setUv(rig.eyeTex, EYE_FRAMES[eye]);
    setUv(rig.mouthTex, MOUTH_FRAMES[mouth]);
    setUv(rig.bellyTex, BELLY_FRAMES[belly]);

    // 10. Lock held single flower OR bouquet directly onto Jirachi's live hand bone(s) in Jirachi's rotated frame!
    if (holding) {
      group.updateWorldMatrix(true, true);
      group.getWorldQuaternion(groupInvQ).invert();
      if (holding === "stem" && bRHand) {
        bRHand.o.getWorldPosition(handRWorld);
        bRHand.o.getWorldQuaternion(handRQuat);
        // Offset in Jirachi's own rotated frame so the stem stays cleanly gripped at EVERY 3D turn & bank angle!
        group.worldToLocal(tmpV.copy(handRWorld));
        holdOffset.set(-0.055, -0.025, 0.055).applyQuaternion(rig.root.quaternion);
        stemHolder.position.copy(tmpV).add(holdOffset);
        holdEuler.set(0.14 + Math.sin(t * 1.8) * 0.04, 0, 0.28 + Math.cos(t * 1.5) * 0.04, "YXZ");
        holdTiltQ.setFromEuler(holdEuler);
        stemHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
        stemHolder.visible = true;
      } else if (holding === "bunch" && bLHand && bRHand) {
        bLHand.o.getWorldPosition(handLWorld);
        bRHand.o.getWorldPosition(handRWorld);
        tmpV2.copy(handLWorld).add(handRWorld).multiplyScalar(0.5);
        group.worldToLocal(tmpV.copy(tmpV2));
        // Tuck the bouquet cleanly between both hands in Jirachi's local frame so it turns seamlessly during flight
        holdOffset.set(0, -0.04, 0.095).applyQuaternion(rig.root.quaternion);
        bunchHolder.position.copy(tmpV).add(holdOffset);
        holdEuler.set(0.24 + Math.sin(t * 1.65) * 0.04, 0, 0, "YXZ");
        holdTiltQ.setFromEuler(holdEuler);
        bunchHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
        bunchHolder.visible = true;
        cast.bunch?.animate?.(t);
      }
    }
  };

  loadJirachiTemplate().then(tpl => {
    if (disposed) return;
    rig = buildRig(tpl);
    bindBones(rig);
    group.add(rig.root);
    animateFrame(motion ? 0 : 2.2, motion ? 0 : 2.2, 0);
    onReady?.();
  }).catch(() => {
    onReady?.();
  });

  const update = (t: number) => {
    if (born < 0) born = t;
    const dt = prevT < 0 ? 0 : Math.min(0.05, Math.max(0, t - prevT));
    prevT = t;
    if (motion) animateFrame(t - born, t, dt);
    else animateFrame(2.2, 2.2, 0);
  };

  const poke = () => {
    pokeStart = born >= 0 ? Math.max(0, (performance.now() * 0.001)) : 0;
    // Sync pokeStart to the live animation clock on next update via sentinel
    pokePending = true;
  };
  let pokePending = false;

  return {
    object: group,
    followTarget,
    isFlying: flying,
    followWeight: flying ? flightZone.cameraFollow : 0,
    update(t: number) {
      if (pokePending) {
        pokeStart = t;
        pokePending = false;
        if (born < 0) born = t;
        triggerVoice(t, t - born);
        // Keep shooting-star sky animations completely independent when tapping Jirachi (never reset flying stars!).
      }
      update(t);
    },
    poke,
    dispose() {
      disposed = true;
      voice.stop();
    },
  };
}
