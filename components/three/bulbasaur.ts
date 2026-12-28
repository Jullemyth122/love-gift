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

type BulbaRig = {
  root: THREE.Group;
  bones: Map<string, BoneRec>;
};

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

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
  if (cast.flower) {
    cast.flower.scale.setScalar(0.46);
    cast.flower.position.set(0, -0.10, 0);
    stemHolder.add(cast.flower);
    stemHolder.visible = false;
    group.add(stemHolder);
  }
  if (cast.bunch) {
    cast.bunch.object.scale.setScalar(1.05);
    cast.bunch.object.position.set(0, -cast.bunch.tie * 1.05, 0);
    bunchHolder.add(cast.bunch.object);
    bunchHolder.visible = false;
    group.add(bunchHolder);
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
  };

  const vineLWorld = new THREE.Vector3();
  const vineRWorld = new THREE.Vector3();
  const holdOffset = new THREE.Vector3();
  const holdEuler = new THREE.Euler();
  const holdTiltQ = new THREE.Quaternion();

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

    // 6. TWIN 18-JOINT VINE WHIPS (L_vine_rib_1..18 on +X, R_vine_rib_1..18 on -X)
    //    - Holding a single flower: Left vine sweeps gracefully forward holding the bloom, Right vine S-waves!
    //    - Holding a bouquet: BOTH vines curve gracefully forward cradling the wrapped bouquet in front!
    //    - Loving / Poked / Periodic Heart: BOTH vines arch overhead into the ICONIC VINE HEART (Image #5!!)!
    //    - Idle / Wave / Dance: Playful organic traveling S-curves beside Bulbasaur (Images #2, #3, #4)!
    const nL = bLVine.length;
    const nR = bRVine.length;

    if (holding === "bunch") {
      // Both vines curve smoothly forward (+Z) and tightly inward in front of Bulbasaur's paws so both leaf tips physically hug the bouquet!
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        const sway = Math.sin(t * 2.0 - i * 0.22) * 0.012;
        const yawStep = f < 0.28 ? -0.24 : f < 0.68 ? -0.14 : -0.14;
        const arcZ = f < 0.35 ? -0.075 : f < 0.72 ? 0.015 : 0.04;
        turnBone(b, UP, yawStep + sway);
        turnBone(b, FWD, arcZ + Math.cos(t * 1.8 - i * 0.2) * 0.012);
      });
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const sway = Math.sin(t * 2.0 - i * 0.22 + 0.4) * 0.012;
        const yawStep = f < 0.28 ? 0.24 : f < 0.68 ? 0.14 : 0.14;
        const arcZ = f < 0.35 ? 0.075 : f < 0.72 ? -0.015 : -0.04;
        turnBone(b, UP, yawStep - sway);
        turnBone(b, FWD, arcZ - Math.cos(t * 1.8 - i * 0.2) * 0.012);
      });
    } else if (holding === "stem") {
      // Left vine (+X) curves gracefully forward & gently up so its leaf tip presents the single flower clearly!
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        const sway = Math.sin(t * 2.0 - i * 0.28) * 0.022;
        const yawStep = f < 0.35 ? -0.14 : f < 0.75 ? -0.07 : -0.03;
        const liftZ = f < 0.45 ? 0.05 : -0.02;
        turnBone(b, UP, yawStep + sway);
        turnBone(b, FWD, liftZ + Math.cos(t * 1.7 - i * 0.25) * 0.018);
      });
      // Right vine (-X) curls softly (tucked tighter if a friend stands nearby so it never pokes them!)
      const compact = Boolean(cast.friend);
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const wave = Math.sin(t * 2.6 - i * 0.42);
        turnBone(b, UP, (compact ? (f < 0.5 ? 0.16 : 0.10) : (f < 0.4 ? 0.11 : 0.03)) + wave * 0.035);
        turnBone(b, FWD, (compact ? (f < 0.4 ? -0.16 : -0.06) : (f < 0.3 ? -0.12 : 0.06)) + Math.cos(t * 2.2 - i * 0.38) * 0.045);
      });
    } else {
      // Blend smoothly between Playful S-Curve Waves (Images #2-#4) and Iconic Overhead Vine Heart (Image #5!)
      const h = heartPoseBlend;
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        // S-wave pose: sweeping gracefully forward-outward with traveling S-curve
        const waveYaw = (f < 0.35 ? -0.10 : 0.02) + Math.sin(t * 2.7 - i * 0.44) * 0.055;
        const waveArc = (f < 0.25 ? 0.11 : f < 0.65 ? -0.07 : 0.06) + Math.cos(t * 2.3 - i * 0.4) * 0.065;
        // Heart pose (+X vine arches wide UP -> curves over lobe -> dips down neatly into a crisp heart cleft above the bulb!)
        const heartArc = (f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.26 : 0.30) + Math.sin(t * 2.5 - i * 0.22) * 0.010;
        const heartYaw = (f < 0.3 ? -0.02 : 0.008) + Math.cos(t * 2.0 - i * 0.2) * 0.006;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const waveYaw = (f < 0.35 ? 0.10 : -0.02) - Math.sin(t * 2.7 - i * 0.44 + 0.6) * 0.055;
        const waveArc = (f < 0.25 ? -0.11 : f < 0.65 ? 0.07 : -0.06) - Math.cos(t * 2.3 - i * 0.4 + 0.6) * 0.065;
        // Mirror heart pose (-X vine arches wide UP -> curves over lobe -> dips down neatly into the heart cleft!)
        const heartArc = -(f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.26 : 0.30) - Math.sin(t * 2.5 - i * 0.22 + 0.25) * 0.010;
        const heartYaw = (f < 0.3 ? 0.02 : -0.008) - Math.cos(t * 2.0 - i * 0.2) * 0.006;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
    }

    // 7. Attach held single flower (to Left vine tip) OR bouquet (proudly in front of Bulbasaur hugged by BOTH vines!)
    if (holding) {
      group.updateWorldMatrix(true, true);
      const lTip = bLVine[Math.min(15, bLVine.length - 1)];
      const rTip = bRVine[Math.min(15, bRVine.length - 1)];
      if (holding === "stem" && lTip) {
        lTip.o.getWorldPosition(vineLWorld);
        group.worldToLocal(tmpV.copy(vineLWorld));
        holdOffset.set(0.01, 0.02, 0.02).applyQuaternion(rig.root.quaternion);
        stemHolder.position.copy(tmpV).add(holdOffset);
        holdEuler.set(0.12 + Math.sin(t * 2.0) * 0.04, 0, -0.18 + Math.cos(t * 1.8) * 0.04, "YXZ");
        holdTiltQ.setFromEuler(holdEuler);
        stemHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
        stemHolder.visible = true;
      } else if (holding === "bunch" && lTip && rTip) {
        lTip.o.getWorldPosition(vineLWorld);
        rTip.o.getWorldPosition(vineRWorld);
        tmpV2.copy(vineLWorld).add(vineRWorld).multiplyScalar(0.5);
        group.worldToLocal(tmpV.copy(tmpV2));
        // Hold bouquet right where both green vine tips meet, low enough that Bulbasaur's eyes & smile stay 100% unobstructed!
        tmpV.y = Math.min(tmpV.y, 0.17);
        holdOffset.set(0, 0.01, -0.01).applyQuaternion(rig.root.quaternion);
        bunchHolder.position.copy(tmpV).add(holdOffset);
        holdEuler.set(0.24 + Math.sin(t * 1.8) * 0.04, 0, 0, "YXZ");
        holdTiltQ.setFromEuler(holdEuler);
        bunchHolder.quaternion.copy(rig.root.quaternion).multiply(holdTiltQ);
        bunchHolder.visible = true;
        cast.bunch?.animate?.(t);
      }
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
