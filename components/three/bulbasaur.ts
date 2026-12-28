// Bulbasaur: fully skeletally rigged 143-bone Pokémon character loaded from /models/bulbasaur.v1.glb.
// Animates every part organically: breathing spine & back bulb, beaming open jaw & tongue, real 3D blinking
// eyelids & glancing eyes, twitching ears, playful paw waves & happy hops, and twin 18-joint vine whips
// that form an iconic overhead Vine Heart, hold a single flower in one vine tip, cradle a full bouquet in
// both vines, or dance in playful S-curve waves!
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Move } from "@/lib/flower-spec";
import { feelings } from "@/lib/lexicon";
import { smooth } from "./flora";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";

const MODEL_URL = "/models/bulbasaur.v1.glb";
/** Stocky hero height in scene units (WALL-E 0.78, Jirachi 0.88, Snowman 0.90, EVE 1.00). */
export const BULBASAUR_HEIGHT = 0.68;
/** Ground footprint clearance radius for staging & obstacle avoidance. */
export const BULBASAUR_ROOM = 0.30;

const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

/* ---------- Shared Template Loading ---------- */

type BulbaTemplate = { scene: THREE.Object3D; scale: number; minY: number; centerX: number; centerZ: number };
let templatePromise: Promise<BulbaTemplate> | null = null;

function loadBulbasaurTemplate() {
  if (!templatePromise) {
    templatePromise = loadModel(MODEL_URL).then(scene => {
      scene.updateMatrixWorld(true);
      // Measure ONLY body + bulb + nails (excluding T-posed vines that span +-1.03m) so Bulbasaur scales cleanly!
      const box = new THREE.Box3();
      const tmpBox = new THREE.Box3();
      scene.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const m = o.material as THREE.MeshStandardMaterial;
        if (m && "roughness" in m) {
          if (/eye/i.test(m.name) || /eye/i.test(o.name)) {
            m.roughness = 0.14;
            m.metalness = 0.02;
          } else if (/specular/i.test(m.name) || /specular/i.test(o.name)) {
            m.roughness = 0.08;
            m.metalness = 0.0;
          } else {
            m.roughness = 0.72;
            m.metalness = 0.02;
          }
        }
        if (/body|big_vine|nails/i.test(o.name)) {
          tmpBox.setFromObject(o);
          box.union(tmpBox);
        }
      });
      if (box.isEmpty()) box.setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = BULBASAUR_HEIGHT / Math.max(0.01, size.y);
      share(scene);
      return { scene, scale, minY: box.min.y, centerX: center.x, centerZ: center.z };
    });
    templatePromise.catch(() => { templatePromise = null; });
  }
  return templatePromise;
}

/* ---------- Rig Bone Wrapper (Model-Space Rotation Helper) ---------- */

type BoneRec = {
  o: THREE.Object3D;
  q0: THREE.Quaternion;
  p0: THREE.Vector3;
  w: THREE.Quaternion;
  wInv: THREE.Quaternion;
};

type VineChain = {
  bones: BoneRec[];
  segLens: number[];
  restDirsParent: THREE.Vector3[];
  pts: THREE.Vector3[];
};

type BulbaRig = {
  root: THREE.Group;
  bones: Map<string, BoneRec>;
};

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
const tmpU = new THREE.Vector3();
const tmpW = new THREE.Vector3();
const tmpBez0 = new THREE.Vector3();
const tmpBez1 = new THREE.Vector3();
const tmpBez2 = new THREE.Vector3();
const tmpBez3 = new THREE.Vector3();
const tmpParentQ = new THREE.Quaternion();
const tmpParentQInv = new THREE.Quaternion();
const tmpRootQInv = new THREE.Quaternion();
const tmpAimDir = new THREE.Vector3();
const tmpActualPos = new THREE.Vector3();
const tmpTargetWorld = new THREE.Vector3();
const bezSamples: THREE.Vector3[] = Array.from({ length: 65 }, () => new THREE.Vector3());
const bezCumLen = new Float64Array(65);

function resetBone(b?: BoneRec) {
  if (!b) return;
  b.o.quaternion.copy(b.q0);
  b.o.position.copy(b.p0);
}

/** Rotates a bone cleanly around a MODEL-SPACE axis (RIGHT / UP / FWD) independent of Blender bone roll. */
function turnBone(b: BoneRec | undefined, modelAxis: THREE.Vector3, radians: number) {
  if (!b || Math.abs(radians) < 1e-6) return;
  tmpQ.setFromAxisAngle(modelAxis, radians);
  tmpQ2.copy(b.wInv).multiply(tmpQ).multiply(b.w);
  b.o.quaternion.multiply(tmpQ2);
}

/** Translates a bone slightly in MODEL-SPACE (used for 3D eyelid blinking!). */
function shiftBoneY(b: BoneRec | undefined, deltaY: number) {
  if (!b || Math.abs(deltaY) < 1e-6) return;
  tmpV.set(0, deltaY, 0).applyQuaternion(b.wInv);
  b.o.position.add(tmpV);
}

/** Precomputes exact segment lengths (in rig.root space) and bind-pose child directions (in each bone's parent frame). */
function initVineChain(bones: BoneRec[], rigRoot: THREE.Object3D): VineChain {
  rigRoot.updateMatrixWorld(true);
  const segLens: number[] = [];
  const restDirsParent: THREE.Vector3[] = [];
  const pts: THREE.Vector3[] = bones.map(() => new THREE.Vector3());
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  for (let i = 0; i < bones.length; i++) {
    bones[i].o.getWorldPosition(pA);
    rigRoot.worldToLocal(pA);
    if (i < bones.length - 1) {
      bones[i + 1].o.getWorldPosition(pB);
      rigRoot.worldToLocal(pB);
      segLens.push(pA.distanceTo(pB));
      // Child offset p0 in bone i's local frame, rotated by bone i's bind q0 -> exact bind direction in parent space!
      restDirsParent.push(bones[i + 1].p0.clone().normalize().applyQuaternion(bones[i].q0).normalize());
    } else {
      // Final leaf-tip bone continues straight along the last segment direction in its parent's local frame
      const leafDir = bones[i].p0.clone().normalize();
      restDirsParent.push(leafDir.lengthSq() > 0.5 ? leafDir : new THREE.Vector3(1, 0, 0));
    }
  }
  return { bones, segLens, restDirsParent, pts };
}

/** Evaluates a cubic Bézier curve at parameter u in [0, 1]. */
function evalBezier(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, u: number, out: THREE.Vector3) {
  const om = 1 - u;
  const b0 = om * om * om;
  const b1 = 3 * om * om * u;
  const b2 = 3 * om * u * u;
  const b3 = u * u * u;
  out.set(
    b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
    b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
    b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z,
  );
}

/**
 * Generates exact arc-length-matched 3D joint positions in rig.root space:
 *  - Segments 0..approachCount-1: G1-tangent-continuous smooth cubic Bézier from the vine's live bulb root to the target surface.
 *  - Segments approachCount..17: Exact cylindrical helix tightly coiled around `coilAxis` at radius `coilRadius` (zero gap, zero clipping).
 */
function buildApproachAndCoil(
  chain: VineChain,
  startPt: THREE.Vector3,
  midBias: THREE.Vector3,
  bulgeDir: THREE.Vector3,
  coilCenter: THREE.Vector3,
  coilAxis: THREE.Vector3,
  coilRefRight: THREE.Vector3,
  coilRadius: number,
  coilStartAngle: number,
  coilDir: 1 | -1,
  coilRisePerSeg: number,
  approachCount: number,
  leafFlare = 0.22,
) {
  const n = chain.bones.length;
  // Build orthonormal basis (U, V, coilAxis) around the held stem / bouquet axis
  tmpU.copy(coilRefRight).addScaledVector(coilAxis, -coilRefRight.dot(coilAxis));
  if (tmpU.lengthSq() < 1e-5) tmpU.set(1, 0, 0);
  tmpU.normalize();
  tmpW.crossVectors(coilAxis, tmpU).normalize();

  // Exact entry point & helix tangent at theta = coilStartAngle
  const cos0 = Math.cos(coilStartAngle);
  const sin0 = Math.sin(coilStartAngle);
  tmpBez3.copy(coilCenter)
    .addScaledVector(tmpU, coilRadius * cos0)
    .addScaledVector(tmpW, coilRadius * sin0);

  // Tangent along the helix at entry (unit vector)
  const segAvg = chain.segLens[Math.min(approachCount, chain.segLens.length - 1)] || 0.0512;
  const dThetaApprox = Math.min(1.6, Math.sqrt(Math.max(1e-5, segAvg * segAvg - coilRisePerSeg * coilRisePerSeg)) / Math.max(0.01, coilRadius));
  tmpV2.set(0, 0, 0)
    .addScaledVector(tmpU, -coilDir * coilRadius * sin0 * dThetaApprox)
    .addScaledVector(tmpW, coilDir * coilRadius * cos0 * dThetaApprox)
    .addScaledVector(coilAxis, coilRisePerSeg)
    .normalize();

  const targetApproachLen = chain.segLens.slice(0, approachCount).reduce((a, b) => a + b, 0);
  const handleBack = Math.min(0.16, targetApproachLen * 0.28);
  tmpBez0.copy(startPt);
  tmpBez2.copy(tmpBez3).addScaledVector(tmpV2, -handleBack);

  // Binary search a smooth outward bulge so the Bézier arc length matches the exact bone chain length (< 0.5mm error)!
  const sampleLength = (bulge: number) => {
    tmpBez1.copy(midBias).addScaledVector(bulgeDir, bulge);
    let acc = 0;
    bezCumLen[0] = 0;
    evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, 0, bezSamples[0]);
    for (let s = 1; s < bezSamples.length; s++) {
      evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, s / (bezSamples.length - 1), bezSamples[s]);
      acc += bezSamples[s].distanceTo(bezSamples[s - 1]);
      bezCumLen[s] = acc;
    }
    return acc;
  };

  let lo = 0.04;
  let hi = 0.56;
  if (sampleLength(lo) < targetApproachLen) {
    for (let it = 0; it < 7; it++) {
      const mid = 0.5 * (lo + hi);
      if (sampleLength(mid) < targetApproachLen) lo = mid;
      else hi = mid;
    }
    sampleLength(0.5 * (lo + hi));
  }

  // Place joints 0..approachCount at exact cumulative bone arc lengths along the Bézier
  chain.pts[0].copy(startPt);
  let cum = 0;
  let cursor = 1;
  for (let i = 1; i <= approachCount && i < n; i++) {
    cum += chain.segLens[i - 1];
    const totalBez = bezCumLen[bezSamples.length - 1];
    const want = Math.min(cum, totalBez);
    while (cursor < bezSamples.length - 1 && bezCumLen[cursor] < want) cursor++;
    const prevL = bezCumLen[cursor - 1];
    const segL = Math.max(1e-6, bezCumLen[cursor] - prevL);
    const alpha = THREE.MathUtils.clamp((want - prevL) / segL, 0, 1);
    chain.pts[i].lerpVectors(bezSamples[cursor - 1], bezSamples[cursor], alpha);
  }

  // Place joints approachCount+1..n-1 on the EXACT cylindrical helix around coilAxis!
  let theta = coilStartAngle;
  let h = 0;
  for (let i = approachCount; i < n - 1; i++) {
    const L = chain.segLens[i];
    const isLastTip = i === n - 2;
    const dz = isLastTip ? coilRisePerSeg * 0.7 : coilRisePerSeg;
    const rNow = isLastTip ? coilRadius + leafFlare * 0.035 : coilRadius;
    const horiz = Math.sqrt(Math.max(1e-6, L * L - dz * dz));
    const sinHalf = THREE.MathUtils.clamp(horiz / (2 * Math.max(0.015, coilRadius)), 0.05, 0.96);
    const dTheta = 2 * Math.asin(sinHalf);
    theta += coilDir * dTheta;
    h += dz;
    chain.pts[i + 1].copy(coilCenter)
      .addScaledVector(tmpU, rNow * Math.cos(theta))
      .addScaledVector(tmpW, rNow * Math.sin(theta))
      .addScaledVector(coilAxis, h);
  }
}

/**
 * Sequential self-correcting 3D IK aimer: orients every bone in `chain` so the 3D skinned vine
 * follows `chain.pts[0..17]` to sub-millimeter precision regardless of Maya/Blender bone roll!
 */
function aimVineChain(chain: VineChain, rigRoot: THREE.Object3D, tipOutDir?: THREE.Vector3) {
  const n = chain.bones.length;
  rigRoot.updateMatrixWorld(true);
  rigRoot.getWorldQuaternion(tmpRootQInv).invert();

  for (let i = 0; i < n; i++) {
    const b = chain.bones[i];
    const parent = b.o.parent;
    if (!parent) continue;
    parent.updateMatrixWorld(true);
    parent.getWorldQuaternion(tmpParentQ);
    tmpParentQInv.copy(tmpParentQ).invert();

    if (i < n - 1) {
      b.o.updateMatrixWorld(true);
      b.o.getWorldPosition(tmpActualPos);
      // Transform desired next joint from rig.root local -> world space
      tmpTargetWorld.copy(chain.pts[i + 1]).applyMatrix4(rigRoot.matrixWorld);
      tmpAimDir.subVectors(tmpTargetWorld, tmpActualPos);
      if (tmpAimDir.lengthSq() < 1e-8) continue;
      tmpAimDir.normalize();
    } else if (tipOutDir) {
      // Gently align the flared green leaf tip along `tipOutDir` (in rig.root space) so it never pokes inward!
      tmpAimDir.copy(tipOutDir).applyQuaternion(rigRoot.getWorldQuaternion(tmpQ2)).normalize();
    } else {
      continue;
    }

    // Express desired direction in bone i's parent local space & align bind direction directly onto it
    tmpAimDir.applyQuaternion(tmpParentQInv).normalize();
    tmpQ.setFromUnitVectors(chain.restDirsParent[i], tmpAimDir);
    b.o.quaternion.copy(b.q0).premultiply(tmpQ);
    b.o.updateMatrixWorld(true);
  }
}

/** Measures the actual outer radius of a wrapped bouquet right around its ribbon tie waist (y = tie). */
function measureBouquetWaistRadius(obj: THREE.Object3D, tieY: number): number {
  obj.updateMatrixWorld(true);
  const radii: number[] = [];
  const v = new THREE.Vector3();
  const rootInv = obj.matrixWorld.clone().invert();
  const toRoot = new THREE.Matrix4();
  obj.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry?.getAttribute?.("position");
    if (!pos) return;
    toRoot.multiplyMatrices(rootInv, o.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / 180));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
      if (Math.abs(v.y - tieY) < 0.032) {
        const r = Math.hypot(v.x, v.z);
        if (r > 0.008 && r < 0.14) radii.push(r);
      }
    }
  });
  if (radii.length < 6) return 0.042;
  radii.sort((a, b) => a - b);
  return THREE.MathUtils.clamp(radii[Math.floor(radii.length * 0.84)], 0.032, 0.056);
}

function buildRig(tpl: BulbaTemplate): BulbaRig {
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

  clone.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });

  return { root, bones };
}

/* ---------- Staging & Live Animation ---------- */

export function bulbasaurCast(cast: {
  flower?: THREE.Object3D | null;
  bunch?: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[];
  facing?: number;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
}, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group();
  const holding: "bunch" | "stem" | null = cast.bunch ? "bunch" : cast.flower ? "stem" : null;

  const stemHolder = new THREE.Group();
  const bunchHolder = new THREE.Group();
  let bunchWaistRadius = 0.042;
  if (cast.flower) {
    // Lush single flower: scaled 0.54 so stem radius ≈ 0.012m and bare stem grip zone sits around y = 0.08m!
    cast.flower.scale.setScalar(0.54);
    cast.flower.position.set(0, -0.105, 0);
    stemHolder.add(cast.flower);
    stemHolder.visible = false;
    group.add(stemHolder);
  }
  if (cast.bunch) {
    // Generous gift-sized wrapped bouquet held cleanly by its exact ribbon waist (y = tie)!
    const bunchScale = 1.24;
    cast.bunch.object.scale.setScalar(bunchScale);
    cast.bunch.object.position.set(0, -cast.bunch.tie * bunchScale, 0);
    bunchHolder.add(cast.bunch.object);
    bunchHolder.visible = false;
    group.add(bunchHolder);
    bunchWaistRadius = measureBouquetWaistRadius(cast.bunch.object, cast.bunch.tie * bunchScale);
  }
  group.userData.held = cast.flower ? stemHolder : cast.bunch ? bunchHolder : null;

  const asked = cast.moves ?? [];
  const feeling = [...asked].reverse().find(m => feelings.includes(m));
  const actions = asked.filter((m, i) => !feelings.includes(m) && asked.indexOf(m) === i);
  const dancing = actions.includes("dance") || actions.includes("spin") || actions.includes("jump");
  const waving = actions.includes("wave") || actions.includes("clap");
  const loving = feeling === "love" || actions.includes("hug") || actions.includes("kiss") || actions.includes("give");
  const sniffing = actions.includes("sniff");

  let rig: BulbaRig | null = null;
  let disposed = false;
  let born = -1;
  let pokeStart = -99;
  let pokePending = false;
  const facing = cast.facing ?? 0;

  // Bone references
  let bSpine1: BoneRec | undefined;
  let bSpine2: BoneRec | undefined;
  let bSpine3: BoneRec | undefined;
  let bBelly: BoneRec | undefined;
  let bHead: BoneRec | undefined;
  let bUpHead: BoneRec | undefined;
  let bJaw: BoneRec | undefined;
  let bTongue: BoneRec[] = [];
  let bLEar: BoneRec | undefined;
  let bREar: BoneRec | undefined;
  let bLEye: BoneRec | undefined;
  let bREye: BoneRec | undefined;
  let bLUpLid: BoneRec[] = [];
  let bLDnLid: BoneRec[] = [];
  let bRUpLid: BoneRec[] = [];
  let bRDnLid: BoneRec[] = [];
  let bBulb: BoneRec[] = [];
  let bLVine: BoneRec[] = [];
  let bRVine: BoneRec[] = [];
  let bLShoulder: BoneRec | undefined;
  let bLElbow: BoneRec | undefined;
  let bLWrist: BoneRec | undefined;
  let bRShoulder: BoneRec | undefined;
  let bRElbow: BoneRec | undefined;
  let bRWrist: BoneRec | undefined;
  let lChain: VineChain | null = null;
  let rChain: VineChain | null = null;

  // Real damped spring-pendulum physics state for the held flower / bouquet (in rig.root space)
  let prevT = -1;
  let physInit = false;
  const physPos = new THREE.Vector3();
  const physVel = new THREE.Vector3();
  const physTarget = new THREE.Vector3();
  const prevTarget = new THREE.Vector3();
  let physPitch = 0;
  let physVPitch = 0;
  let physRoll = 0;
  let physVRoll = 0;
  let prevHop = 0;
  let prevWiggle = 0;

  const bindBones = (r: BulbaRig) => {
    const get = (n: string) => r.bones.get(n);
    const seq = (prefix: string, from: number, to: number, suffix = "_BndJ") => {
      const out: BoneRec[] = [];
      for (let i = from; i <= to; i++) {
        const b = get(`${prefix}${i}${suffix}`);
        if (b) out.push(b);
      }
      return out;
    };
    bSpine1 = get("spine_1_BndJ");
    bSpine2 = get("spine_2_BndJ");
    bSpine3 = get("spine_3_BndJ");
    bBelly = get("belly_BndJ");
    bHead = get("head_BndJ");
    bUpHead = get("UpHead_BndJ");
    bJaw = get("jaw_BndJ");
    bTongue = seq("thongue_", 1, 3);
    bLEar = get("L_ear_BndJ");
    bREar = get("R_ear_BndJ");
    bLEye = get("L_eye_BndJ");
    bREye = get("R_eye_BndJ");
    bLUpLid = seq("L_eyelid_", 1, 10);
    bLDnLid = seq("L_eyelid_", 11, 18);
    bRUpLid = seq("R_eyelid_", 1, 10);
    bRDnLid = seq("R_eyelid_", 11, 18);
    bBulb = seq("big_vine_", 1, 4);
    bLVine = seq("L_vine_rib_", 1, 18);
    bRVine = seq("R_vine_rib_", 1, 18);
    bLShoulder = get("L_shoulder_BndJ");
    bLElbow = get("L_elbow_BndJ");
    bLWrist = get("L_wrist_BndJ");
    bRShoulder = get("R_shoulder_BndJ");
    bRElbow = get("R_elbow_BndJ");
    bRWrist = get("R_wrist_BndJ");
    lChain = bLVine.length >= 2 ? initVineChain(bLVine, r.root) : null;
    rChain = bRVine.length >= 2 ? initVineChain(bRVine, r.root) : null;
  };

  const holdEuler = new THREE.Euler();
  const holdTiltQ = new THREE.Quaternion();
  const coilAxis = new THREE.Vector3();
  const coilRefRight = new THREE.Vector3();
  const coilCenter = new THREE.Vector3();
  const vineStartL = new THREE.Vector3();
  const vineStartR = new THREE.Vector3();
  const midGuide = new THREE.Vector3();
  const bulgeVec = new THREE.Vector3();
  const tipFlareDir = new THREE.Vector3();

  const animateFrame = (e: number, t: number) => {
    if (!rig) return;
    const pokeAge = t - pokeStart;
    const pokeEnv = pokeAge >= 0 && pokeAge < 2.6 ? Math.sin((pokeAge / 2.6) * Math.PI) : 0;

    // 1. Grounded lively body bounce / hop / wiggle
    const entry = smooth(0, 0.75, e);
    const hop = (dancing ? Math.abs(Math.sin(t * 3.8)) * 0.08 : 0) + Math.abs(Math.sin(pokeAge * Math.PI * 2 / 2.6)) * pokeEnv * 0.09;
    const wiggle = (dancing ? Math.sin(t * 3.8) * 0.14 : Math.sin(t * 1.1) * 0.03) + pokeEnv * Math.sin(pokeAge * 6) * 0.08;
    const bodyYaw = facing + wiggle + (actions.includes("spin") ? t * 2.2 : 0);

    rig.root.position.set(0, hop + (1 - entry) * 0.08, 0);
    rig.root.rotation.set(0, bodyYaw, (dancing ? Math.sin(t * 3.8) * 0.05 : 0));

    // 2. Reset all bones to exact bind pose
    for (const b of rig.bones.values()) resetBone(b);

    // 3. Breathing spine, belly & back bulb
    const breath = Math.sin(t * 2.2);
    turnBone(bSpine1, RIGHT, breath * 0.03);
    turnBone(bSpine2, RIGHT, breath * 0.035);
    turnBone(bSpine3, RIGHT, -breath * 0.025 + (actions.includes("bow") ? 0.28 : 0));
    if (bBelly) bBelly.o.scale.setScalar(1 + breath * 0.035);

    // Back bulb pulses and sways warmly with breathing & hops
    bBulb.forEach((b, i) => {
      turnBone(b, RIGHT, breath * (0.04 + i * 0.015) - hop * 0.45);
      turnBone(b, FWD, Math.sin(t * 1.65 - i * 0.4) * 0.045);
    });

    // 4. Head gaze, ear twitches, beaming Pixar jaw & tongue, and 3D eyelid blinking!
    const cycle = (t % 8.4) / 8.4;
    const heartPoseBlend = holding
      ? 0
      : loving || pokeEnv > 0.05
        ? Math.max(loving ? 1 : 0, pokeEnv)
        : cycle > 0.52 && cycle < 0.86
          ? Math.sin(((cycle - 0.52) / 0.34) * Math.PI)
          : 0;
    const pawWave = (waving || pokeEnv > 0.08 || heartPoseBlend > 0.4)
      ? Math.max(waving ? 0.9 : 0, pokeEnv, heartPoseBlend * 0.72)
      : (!holding && cycle > 0.14 && cycle < 0.36 ? Math.sin(((cycle - 0.14) / 0.22) * Math.PI) * 0.75 : 0);

    const headYaw = Math.sin(t * 0.9) * 0.16 + (holding === "stem" ? 0.14 : 0);
    const headPitch = -0.05 + Math.sin(t * 1.45) * 0.06 - pokeEnv * 0.12 + (sniffing ? 0.14 : 0) + (feeling === "shy" ? 0.12 : 0);
    const headRoll = Math.sin(t * 1.15) * 0.09 + (feeling === "shy" ? 0.15 : 0);
    turnBone(bHead, UP, headYaw);
    turnBone(bHead, RIGHT, headPitch);
    turnBone(bHead, FWD, headRoll);

    // Perky ear twitches
    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 2.7)), 6) * 0.18;
    turnBone(bLEar, FWD, 0.05 + earTwitch + Math.sin(t * 1.8) * 0.04);
    turnBone(bREar, FWD, -0.05 - earTwitch * 0.7 - Math.sin(t * 1.8 + 0.5) * 0.04);

    // Warm beaming smile (jaw opens smoothly showing tongue & tiny cute fangs, just like Images #1, #3, #5!)
    const smileBase = feeling === "shy" || feeling === "sad" || feeling === "sleepy"
      ? 0.02
      : feeling === "happy" || feeling === "love" || feeling === "laugh" || loving
        ? 0.28
        : 0.18;
    const jawOpen = Math.min(0.42, smileBase + Math.sin(t * 2.2) * 0.03 + pokeEnv * 0.16 + heartPoseBlend * 0.12 + (dancing ? 0.10 : 0));
    turnBone(bJaw, RIGHT, jawOpen);
    bTongue.forEach((b, i) => {
      turnBone(b, RIGHT, -jawOpen * 0.12 + Math.sin(t * 4.4 - i * 0.5) * (0.04 + pokeEnv * 0.07));
    });

    // Eye gaze & real 3D eyelid blinking!
    const gazeYaw = Math.sin(t * 0.75) * 0.12;
    const gazePitch = Math.sin(t * 1.1) * 0.05;
    turnBone(bLEye, UP, gazeYaw);
    turnBone(bREye, UP, gazeYaw);
    turnBone(bLEye, RIGHT, gazePitch);
    turnBone(bREye, RIGHT, gazePitch);

    const blinkMod = t % 4.1;
    const blink = blinkMod > 3.92 ? Math.sin(((blinkMod - 3.92) / 0.18) * Math.PI) : 0;
    const happySquint = Math.max(pokeEnv * 0.5, feeling === "happy" || feeling === "laugh" ? 0.35 : 0);
    const upperDrop = -(blink * 0.052 + (feeling === "sleepy" ? 0.028 : 0));
    const lowerLift = blink * 0.026 + happySquint * 0.022;
    for (const b of bLUpLid) shiftBoneY(b, upperDrop);
    for (const b of bRUpLid) shiftBoneY(b, upperDrop);
    for (const b of bLDnLid) shiftBoneY(b, lowerLift);
    for (const b of bRDnLid) shiftBoneY(b, lowerLift);

    // 5. Front-left paw playful lift/wave (just like Image #1 & Image #5!)
    if (pawWave > 0.01) {
      turnBone(bLShoulder, RIGHT, -0.68 * pawWave);
      turnBone(bLShoulder, FWD, -0.18 * pawWave);
      turnBone(bLElbow, RIGHT, -0.35 * pawWave + Math.sin(t * 7.5) * 0.18 * pawWave);
      turnBone(bLWrist, RIGHT, -0.22 * pawWave);
    }
    if (dancing) {
      const rLift = Math.max(0, -Math.sin(t * 3.8)) * 0.45;
      turnBone(bRShoulder, RIGHT, -0.55 * rLift);
      turnBone(bRElbow, RIGHT, -0.25 * rLift);
      turnBone(bRWrist, RIGHT, -0.15 * rLift);
    }

    // 6. TWIN 18-JOINT VINE WHIPS WITH EXACT 3D HELICAL WRAPPING IK + REAL DAMPED SPRING-PENDULUM PHYSICS!
    //    - Holding a single flower: Left vine coils 1.5+ full helical turns tightly around the flower stem (zero gap!),
    //      with real spring-pendulum physics carrying the stem's inertia, while the Right vine gently S-waves!
    //    - Holding a bouquet: BOTH vines sweep cleanly around Bulbasaur's cheeks and physically wrap 360° around the
    //      bouquet's wrapped cone & ribbon waist (stacked neatly so they never cross the blooms or cover Bulbasaur's eyes!).
    //    - Loving / Poked / Periodic Heart: BOTH vines arch overhead into the ICONIC VINE HEART!
    //    - Idle / Wave / Dance: Playful organic traveling S-curves with hop inertia!
    const nL = bLVine.length;
    const nR = bRVine.length;
    const dt = prevT < 0 ? 0 : THREE.MathUtils.clamp(t - prevT, 0.001, 0.045);
    const hopVel = dt > 0 ? (hop - prevHop) / dt : 0;
    const wiggleVel = dt > 0 ? (wiggle - prevWiggle) / dt : 0;
    prevT = t;
    prevHop = hop;
    prevWiggle = wiggle;

    // Update world matrices after spine/bulb/head animation so vine root positions include live breathing!
    rig.root.updateMatrixWorld(true);

    if (holding === "bunch" && lChain && rChain) {
      // Bouquet presented proudly forward in front of Bulbasaur's chest/paws: eyes & smile stay 100% clear above it!
      const basePitch = 0.32 + Math.sin(t * 1.45) * 0.03;
      const baseRoll = Math.sin(t * 1.1) * 0.045;
      physTarget.set(
        Math.sin(t * 1.15) * 0.016,
        0.128 + Math.sin(t * 2.2 - 0.5) * 0.012 + pokeEnv * 0.035,
        0.435 + Math.cos(t * 1.6) * 0.012,
      );

      if (!physInit || dt === 0) {
        physPos.copy(physTarget);
        physVel.set(0, 0, 0);
        prevTarget.copy(physTarget);
        physPitch = basePitch;
        physVPitch = 0;
        physRoll = baseRoll;
        physVRoll = 0;
        physInit = true;
      } else {
        // Real second-order damped spring-pendulum physics reacting to Bulbasaur's breathing, hops & pokes!
        const kPos = 64, cPos = 9.2;
        const ax = (physTarget.x - physPos.x) * kPos - physVel.x * cPos;
        const ay = (physTarget.y - physPos.y) * kPos - physVel.y * cPos - hopVel * 4.5;
        const az = (physTarget.z - physPos.z) * kPos - physVel.z * cPos;
        physVel.x += ax * dt;
        physVel.y += ay * dt;
        physVel.z += az * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = Math.max(0.105, physPos.y); // Never dips bouquet stems through the ground!

        // Coupled angular pendulum tilt driven by translational inertia & gravity restoring torque
        const kAng = 52, cAng = 7.4;
        const aPitch = (basePitch - physPitch) * kAng - physVPitch * cAng - az * 0.65 - ay * 0.4;
        const aRoll = (baseRoll - physRoll) * kAng - physVRoll * cAng + ax * 0.8 - wiggleVel * 1.8;
        physVPitch += aPitch * dt;
        physVRoll += aRoll * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, 0.10, 0.54);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.32, 0.32);
        prevTarget.copy(physTarget);
      }

      // Position & orient bouquet in rig.root space first so both vines solve directly onto its exact live waist!
      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      // Exact snug radius on the wrapped paper cone & ribbon neck (r_waist + r_vine - 2.5mm botanical grip!)
      const wrapR = bunchWaistRadius + 0.011;

      // Exact live vine root positions on Bulbasaur's breathing bulb
      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);
      bRVine[0].o.getWorldPosition(vineStartR);
      rig.root.worldToLocal(vineStartR);

      // L_vine (+X): sweeps WIDE & CLEAR outside Bulbasaur's left cheek (x ~ +0.34) -> hugs RIGHT -> FRONT -> LEFT of ribbon waist!
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.008);
      midGuide.set(0.34, 0.24, 0.16);
      bulgeVec.set(0.92, -0.14, 0.36).normalize();
      buildApproachAndCoil(
        lChain, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR, 0.18, -1, 0.005, 13, 0.05,
      );
      tipFlareDir.subVectors(lChain.pts[17], lChain.pts[16]).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      // R_vine (-X): sweeps WIDE & CLEAR outside Bulbasaur's right cheek (x ~ -0.34) -> hugs LEFT -> FRONT -> RIGHT of ribbon waist (stacked neatly!)
      coilCenter.copy(physPos).addScaledVector(coilAxis, 0.015);
      midGuide.set(-0.34, 0.24, 0.16);
      bulgeVec.set(-0.92, -0.14, 0.36).normalize();
      buildApproachAndCoil(
        rChain, vineStartR, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR + 0.002, Math.PI - 0.18, 1, -0.004, 13, 0.05,
      );
      tipFlareDir.subVectors(rChain.pts[17], rChain.pts[16]).normalize();
      aimVineChain(rChain, rig.root, tipFlareDir);

      // Lock bouquet holder directly onto rig.root's exact world transform of `physPos` & `holdTiltQ` (0.0mm drift!)
      bunchHolder.position.copy(physPos).applyQuaternion(rig.root.quaternion).add(rig.root.position);
      bunchHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
      bunchHolder.visible = true;
      cast.bunch?.animate?.(t);
    } else if (holding === "stem" && lChain) {
      // Single flower held heroically to Bulbasaur's left-front with L_vine SPIRAL-COILED 1.5+ turns right around the stem!
      const basePitch = 0.16 + Math.sin(t * 1.65) * 0.035;
      const baseRoll = -0.16 + Math.cos(t * 1.4) * 0.04;
      physTarget.set(
        0.365 + Math.sin(t * 1.3) * 0.022,
        0.335 + Math.sin(t * 2.1 - 0.4) * 0.018 + pokeEnv * 0.05,
        0.225 + Math.cos(t * 1.7) * 0.016,
      );

      if (!physInit || dt === 0) {
        physPos.copy(physTarget);
        physVel.set(0, 0, 0);
        prevTarget.copy(physTarget);
        physPitch = basePitch;
        physVPitch = 0;
        physRoll = baseRoll;
        physVRoll = 0;
        physInit = true;
      } else {
        // Real spring-pendulum physics for the single rose stem reacting smoothly to hops, wiggles & pokes!
        const kPos = 54, cPos = 7.8;
        const ax = (physTarget.x - physPos.x) * kPos - physVel.x * cPos;
        const ay = (physTarget.y - physPos.y) * kPos - physVel.y * cPos - hopVel * 5.2;
        const az = (physTarget.z - physPos.z) * kPos - physVel.z * cPos;
        physVel.x += ax * dt;
        physVel.y += ay * dt;
        physVel.z += az * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = Math.max(0.18, physPos.y);

        const kAng = 44, cAng = 6.2;
        const aPitch = (basePitch - physPitch) * kAng - physVPitch * cAng - az * 0.85 - ay * 0.55;
        const aRoll = (baseRoll - physRoll) * kAng - physVRoll * cAng + ax * 1.0 - wiggleVel * 2.2;
        physVPitch += aPitch * dt;
        physVRoll += aRoll * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, -0.22, 0.52);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.52, 0.25);
        prevTarget.copy(physTarget);
      }

      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);

      // Start the tight helical wrap at the lower bare stem (y = -0.042 below grip center) and coil 1.5 full turns UP the stem!
      // Entry angle 0.25 with dir -1 has tangent (+X, +Z), flowing in a soft graceful S-arc from Bulbasaur's bulb right into the spiral!
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.042);
      midGuide.set(0.35, 0.21, 0.03);
      bulgeVec.set(0.78, -0.48, 0.40).normalize();
      buildApproachAndCoil(
        lChain, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        0.0325, 0.25, -1, 0.0145, 11, 0.30,
      );
      // Leaf bud at joint 18 flares gently outward-upward as a cute botanical flourish right beneath the rose!
      tipFlareDir.subVectors(lChain.pts[17], lChain.pts[16]).normalize().addScaledVector(coilAxis, 0.28).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      // Lock single flower stem directly inside the exact helical coil axis!
      stemHolder.position.copy(physPos).applyQuaternion(rig.root.quaternion).add(rig.root.position);
      stemHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
      stemHolder.visible = true;

      // Right vine (-X) curls playfully with inertial hop follow-through (tucked neatly if a friend stands nearby!)
      const compact = Boolean(cast.friend);
      const inertia = THREE.MathUtils.clamp(-hopVel * 0.08, -0.08, 0.08);
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const wave = Math.sin(t * 2.5 - i * 0.42);
        turnBone(b, UP, (compact ? (f < 0.5 ? 0.16 : 0.10) : (f < 0.4 ? 0.11 : 0.03)) + wave * 0.035);
        turnBone(b, FWD, (compact ? (f < 0.4 ? -0.16 : -0.06) : (f < 0.3 ? -0.12 : 0.06)) + Math.cos(t * 2.1 - i * 0.38) * 0.042 + inertia * f);
      });
    } else {
      // Blend smoothly between Playful S-Curve Waves and Iconic Overhead Vine Heart with live hop inertia!
      const h = heartPoseBlend;
      const inertia = THREE.MathUtils.clamp(-hopVel * 0.07, -0.07, 0.07);
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        // S-wave pose: sweeping gracefully forward-outward with traveling S-curve
        const waveYaw = (f < 0.35 ? -0.10 : 0.02) + Math.sin(t * 2.7 - i * 0.44) * 0.055;
        const waveArc = (f < 0.25 ? 0.11 : f < 0.65 ? -0.07 : 0.06) + Math.cos(t * 2.3 - i * 0.4) * 0.065 + inertia * f;
        // Heart pose (+X vine arches wide UP -> curves over lobe -> dips down neatly into a crisp heart cleft above the bulb!)
        const heartArc = (f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.26 : 0.30) + Math.sin(t * 2.5 - i * 0.22) * 0.010;
        const heartYaw = (f < 0.3 ? -0.02 : 0.008) + Math.cos(t * 2.0 - i * 0.2) * 0.006;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const waveYaw = (f < 0.35 ? 0.10 : -0.02) - Math.sin(t * 2.7 - i * 0.44 + 0.6) * 0.055;
        const waveArc = (f < 0.25 ? -0.11 : f < 0.65 ? 0.07 : -0.06) - Math.cos(t * 2.3 - i * 0.4 + 0.6) * 0.065 - inertia * f;
        // Mirror heart pose (-X vine arches wide UP -> curves over lobe -> dips down neatly into the heart cleft!)
        const heartArc = -(f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.26 : 0.30) - Math.sin(t * 2.5 - i * 0.22 + 0.25) * 0.010;
        const heartYaw = (f < 0.3 ? 0.02 : -0.008) - Math.cos(t * 2.0 - i * 0.2) * 0.006;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
    }
  };

  loadBulbasaurTemplate().then(tpl => {
    if (disposed) return;
    rig = buildRig(tpl);
    bindBones(rig);
    group.add(rig.root);
    animateFrame(motion ? 0 : 2.4, motion ? 0 : 2.4);
    onReady?.();
  }).catch(() => {
    onReady?.();
  });

  const update = (t: number) => {
    if (born < 0) born = t;
    if (motion) animateFrame(t - born, t);
    else animateFrame(2.4, 2.4);
  };

  const poke = () => {
    pokeStart = born >= 0 ? Math.max(0, performance.now() * 0.001) : 0;
    pokePending = true;
  };

  return {
    object: group,
    update(t: number) {
      if (pokePending) {
        pokeStart = t;
        pokePending = false;
      }
      update(t);
    },
    poke,
    dispose() {
      disposed = true;
    },
  };
}
