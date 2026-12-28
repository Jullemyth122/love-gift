// Bulbasaur: 147-bone Pokémon character driven by the Aphrodite // Bulbasaur IK Rig engine
// (2-Bone Analytical Leg IK + 3-zone Gaussian cat-tail S-curve vines + saved BulbaRig clips).
//
// Current choreography:
//  1. Starts back in the scene and walks smoothly forward toward the viewer using BulbaRig's exact
//     `4-Leg Walk (30f Smooth)` 4-beat quadruped IK cycle (zero foot-skating, 3 paws planted at all times).
//  2. Both green vines stay clearly visible swaying gracefully behind his bulb while walking, while any
//     held flower, pair of flowers, or wrapped bouquet stays completely hidden behind his back (spoiler-proof
//     even while the user orbits left/right/up/down).
//  3. On arrival, smoothly blends into `Idle Breathe (30f)` as his visible vines sweep around his flanks
//     and forward to reveal & present 1 flower (left vine), 2 flowers (one per vine), or a bouquet (both vines).
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Move } from "@/lib/flower-spec";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";
import {
  PRESET_CLIPS,
  WALK_STRIDE_MAYA_PER_CYCLE,
  applyRigPose,
  blendRigPoses,
  evaluateRigClipAtFrame,
  initBulbaIkRig,
  type BulbaIkRig,
  type NormalizedChannelDelta,
  type Vec3Tuple,
} from "./bulbasaur-ik";

const MODEL_URL = "/models/bulbasaur.v2.glb";
/** Stocky hero height in scene units (WALL-E 0.78, Jirachi 0.88, Snowman 0.90, EVE 1.00). */
export const BULBASAUR_HEIGHT = 0.68;
/** Ground footprint clearance radius for staging & obstacle avoidance. */
export const BULBASAUR_ROOM = 0.30;

/* ---------- Shared Model Template ---------- */

type BulbaTemplate = { scene: THREE.Object3D; scale: number; minY: number };
let templatePromise: Promise<BulbaTemplate> | null = null;

function loadBulbasaurTemplate(): Promise<BulbaTemplate> {
  if (!templatePromise) {
    templatePromise = loadModel(MODEL_URL).then(scene => {
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const footBox = new THREE.Box3();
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
        if (/body|nails/i.test(o.name)) {
          tmpBox.setFromObject(o);
          footBox.union(tmpBox);
        }
      });
      if (box.isEmpty()) box.setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const minY = footBox.isEmpty() ? box.min.y : footBox.min.y;
      const scale = BULBASAUR_HEIGHT / Math.max(0.01, size.y);
      share(scene);
      return { scene, scale, minY };
    });
    templatePromise.catch(() => { templatePromise = null; });
  }
  return templatePromise;
}

/* ---------- Verified Forward-Presentation Vine Poses (Maya Deg) ---------- */

type VineTriplet = [Vec3Tuple, Vec3Tuple, Vec3Tuple];

/** Left-vine cat-tail curve sweeping wide around Bulbasaur's cheek to present 1 flower cleanly up front. */
const VINE_L_SINGLE: VineTriplet = [
  [0, -76, 4],
  [0, -46, -32],
  [0, -36, 28],
];

/** Left-vine curve for 2-flower presentation (right vine mirrors Y & Z). */
const VINE_L_PAIR: VineTriplet = [
  [0, -74, 4],
  [0, -38, -32],
  [0, -28, 28],
];

/** Left-vine curve cradling a wrapped bouquet's waist cleanly in front of Bulbasaur's chest (right mirrors). */
const VINE_L_BOUQUET: VineTriplet = [
  [0, -86, -12],
  [0, -46, -34],
  [0, -44, 24],
];

function mirrorVineTriplet(t: VineTriplet): VineTriplet {
  return [
    [t[0][0], -t[0][1], -t[0][2]],
    [t[1][0], -t[1][1], -t[1][2]],
    [t[2][0], -t[2][1], -t[2][2]],
  ];
}

const VINE_R_PAIR = mirrorVineTriplet(VINE_L_PAIR);
const VINE_R_BOUQUET = mirrorVineTriplet(VINE_L_BOUQUET);

const UPPER_EYELIDS_L = [
  "L_eyelid_4_BndJ",
  "L_eyelid_5_BndJ",
  "L_eyelid_6_BndJ",
  "L_eyelid_7_BndJ",
  "L_eyelid_8_BndJ",
];
const UPPER_EYELIDS_R = [
  "R_eyelid_4_BndJ",
  "R_eyelid_5_BndJ",
  "R_eyelid_6_BndJ",
  "R_eyelid_7_BndJ",
  "R_eyelid_8_BndJ",
];

function easeInOutCubic(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutBack(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function lerpTuple(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function setVineTriplet(
  pose: Record<string, NormalizedChannelDelta>,
  side: "L" | "R",
  target: VineTriplet,
  blend: number,
  breatheX = 0,
  breatheY = 0,
  breatheZ = 0,
): void {
  const ids = side === "L" ? ["vineL1", "vineL2", "vineL3"] : ["vineR1", "vineR2", "vineR3"];
  const s = side === "L" ? 1 : -1;
  for (let i = 0; i < 3; i++) {
    const cur = pose[ids[i]]?.rot ?? [0, 0, 0];
    const tgt: Vec3Tuple = [
      target[i][0] + breatheX * (i === 0 ? 0.3 : i === 1 ? 0.6 : 1.0),
      target[i][1] + s * breatheY * (i === 0 ? 0.35 : i === 1 ? 0.7 : 1.0),
      target[i][2] + s * breatheZ * (i === 0 ? 0.4 : i === 1 ? 0.8 : 1.1),
    ];
    pose[ids[i]] = {
      pos: [0, 0, 0],
      rot: lerpTuple(cur, tgt, blend),
      scale: [1, 1, 1],
    };
  }
}

/* ---------- Public Props & Builder ---------- */

export type BulbaProps = {
  /** Single stem offered on Bulbasaur's left vine (or Flower #1 when `flower2` is also given). */
  flower: THREE.Object3D | null;
  /** Optional second stem offered on Bulbasaur's right vine (for two-flower prompts). */
  flower2?: THREE.Object3D | null;
  /** Hand-tied wrapped bouquet cradled cleanly by both vines in front of Bulbasaur. */
  bunch: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[];
  /** Resting yaw facing in radians. */
  facing: number;
  /** Shorter walk-up distance when staged beside another character (WALL-E, EVE, Jirachi, Snowman). */
  hasPartner?: boolean;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
};

type GiftMode = "none" | "single" | "pair" | "bouquet";

const _vTipL = new THREE.Vector3();
const _vTipR = new THREE.Vector3();
const _vDirL = new THREE.Vector3();
const _vDirR = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _qTmp = new THREE.Quaternion();
const _invWalker = new THREE.Matrix4();

/**
 * Compute a vine's live grip point slightly ahead of `*_vine_rib_18_BndJ` (inside the lush leaf tip)
 * expressed in `walker` local space so flowers & bouquets track the animated vine with 0.000mm gap.
 */
function readVineTipInWalker(
  rig: BulbaIkRig,
  side: "L" | "R",
  walker: THREE.Object3D,
  outPos: THREE.Vector3,
  tipAdvanceMaya: number,
): boolean {
  const bone18 = rig.bones[side === "L" ? "L_vine_rib_18_BndJ" : "R_vine_rib_18_BndJ"];
  if (!bone18) return false;
  bone18.getWorldPosition(outPos);
  bone18.getWorldQuaternion(_qTmp);
  const dir = side === "L" ? _vDirL : _vDirR;
  dir.set(side === "L" ? 1 : -1, 0, 0).applyQuaternion(_qTmp).normalize();
  // Advance along the leaf tip scaled by rig world scale
  rig.group.getWorldScale(_vMid);
  outPos.addScaledVector(dir, tipAdvanceMaya * Math.max(0.01, _vMid.y));
  _invWalker.copy(walker.matrixWorld).invert();
  outPos.applyMatrix4(_invWalker);
  return true;
}

export function bulbasaurCast(
  props: BulbaProps,
  onReady: () => void,
  motion = true,
): Critter & { hitObject: THREE.Object3D } {
  const outer = new THREE.Group();
  const walker = new THREE.Group();
  walker.rotation.y = props.facing;
  outer.add(walker);

  const giftMode: GiftMode = props.bunch
    ? "bouquet"
    : props.flower && props.flower2
      ? "pair"
      : props.flower
        ? "single"
        : "none";

  // Dedicated gift slots parented to `walker` (positioned every frame from live vine tip bones)
  const slotL = new THREE.Group();
  const slotR = new THREE.Group();
  const slotBouquet = new THREE.Group();
  walker.add(slotL, slotR, slotBouquet);

  // Prepare flower / bouquet meshes inside their slots
  if (props.flower) {
    const f1 = props.flower;
    f1.scale.setScalar(0.62);
    // Shift stem so the vine tip grips cleanly around the middle of the stem well clear of the floor
    f1.position.set(0, -0.14, 0);
    f1.rotation.set(0.14, 0.12, -0.10);
    slotL.add(f1);
  }
  if (props.flower2) {
    const f2 = props.flower2;
    f2.scale.setScalar(0.62);
    f2.position.set(0, -0.14, 0);
    f2.rotation.set(0.14, -0.12, 0.10);
    slotR.add(f2);
  }
  if (props.bunch) {
    const b = props.bunch.object;
    const bScale = 1.65;
    b.scale.setScalar(bScale);
    // Align the bouquet's tied ribbon waist right onto the origin of slotBouquet
    b.position.set(0, -props.bunch.tie * bScale, 0);
    b.rotation.set(0.20, 0, 0);
    slotBouquet.add(b);
  }

  // Start hidden during walk-up (spoiler-proof behind Bulbasaur's back!)
  slotL.visible = false;
  slotR.visible = false;
  slotBouquet.visible = false;

  let rig: BulbaIkRig | null = null;
  let modelScale = BULBASAUR_HEIGHT / 1.284;
  let dead = false;

  // Entrance & animation state
  const walkDist = motion ? (props.hasPartner ? 0.46 : 0.74) : 0;
  const walkCyclesPerSec = 1.85; // ~55.5 fps on 30f smooth walk -> snappy, joyful ~2.4s approach
  const arrivalBlendDur = 0.42;
  const revealDur = 1.05;

  let startedAt: number | null = null;
  let lastT: number | null = null;
  let walkedDist = 0;
  let walkCyclePhase = 0; // in cycles (0..1 per 30 frames)
  let arrived = !motion || walkDist <= 0.001;
  let arrivedAge = motion ? 0 : 10; // static mode starts fully revealed!
  let stopWalkFrame = 0;

  if (motion && walkDist > 0.001) {
    walker.position.set(
      -Math.sin(props.facing) * walkDist,
      0,
      -Math.cos(props.facing) * walkDist,
    );
  }

  function applyEyelidBlink(r: BulbaIkRig, t: number): void {
    const cycle = t % 4.1;
    let blink = 0;
    if (cycle > 3.88 && cycle < 4.04) {
      blink = Math.sin(((cycle - 3.88) / 0.16) * Math.PI);
    }
    if (blink <= 0.001) return;
    const drop = -0.085 * blink;
    for (let i = 0; i < UPPER_EYELIDS_L.length; i++) {
      const bL = r.bones[UPPER_EYELIDS_L[i]];
      const restL = r.boneMap[UPPER_EYELIDS_L[i]];
      if (bL && restL) bL.position.y = restL.restPos[1] + drop;
      const bR = r.bones[UPPER_EYELIDS_R[i]];
      const restR = r.boneMap[UPPER_EYELIDS_R[i]];
      if (bR && restR) bR.position.y = restR.restPos[1] + drop;
    }
  }

  function evaluateAndApply(t: number, dt: number): void {
    if (!rig) return;

    // Keep Bulbasaur's green vines visible at ALL times (walking + revealing + idle)
    for (let i = 0; i < rig.vineMeshes.length; i++) {
      rig.vineMeshes[i].visible = true;
    }

    const groundPerCycle = WALK_STRIDE_MAYA_PER_CYCLE * modelScale;
    let pose: Record<string, NormalizedChannelDelta>;
    let revealT = 0;

    if (!arrived) {
      // Phase 1: Walk smoothly forward from distance using exact BulbaRig 4-Leg Walk IK!
      const remaining = Math.max(0, walkDist - walkedDist);
      const decelZone = 0.22;
      const speedMul = remaining < decelZone
        ? Math.max(0.22, Math.sin((remaining / decelZone) * (Math.PI * 0.5)))
        : 1.0;

      const dCycles = walkCyclesPerSec * speedMul * dt;
      const dDist = dCycles * groundPerCycle;

      if (walkedDist + dDist >= walkDist) {
        const frac = dDist > 1e-6 ? (walkDist - walkedDist) / dDist : 1;
        walkCyclePhase += dCycles * frac;
        walkedDist = walkDist;
        arrived = true;
        arrivedAge = 0;
        stopWalkFrame = (walkCyclePhase * PRESET_CLIPS.walk.frameCount) % PRESET_CLIPS.walk.frameCount;
      } else {
        walkedDist += dDist;
        walkCyclePhase += dCycles;
      }

      const backOffset = walkDist - walkedDist;
      walker.position.set(
        -Math.sin(props.facing) * backOffset,
        0,
        -Math.cos(props.facing) * backOffset,
      );

      const walkFrame = (walkCyclePhase * PRESET_CLIPS.walk.frameCount) % PRESET_CLIPS.walk.frameCount;
      pose = evaluateRigClipAtFrame(PRESET_CLIPS.walk, walkFrame);

      // When hiding a surprise gift during walk-up, gently bias his visible cat-tail vines slightly
      // rearward behind his round green bulb so they sway playfully while hiding the secret!
      if (giftMode !== "none") {
        pose.vineL1.rot = [pose.vineL1.rot[0], pose.vineL1.rot[1] + 18, pose.vineL1.rot[2]];
        pose.vineR1.rot = [pose.vineR1.rot[0], pose.vineR1.rot[1] - 18, pose.vineR1.rot[2]];
      }
      revealT = 0;
    } else {
      // Arrived at z = 0: Phase 2 (Smooth Idle Blend + Vine Reveal) -> Phase 3 (Living Idle)
      walker.position.set(0, 0, 0);
      arrivedAge += dt;

      const idleFrame = motion
        ? (arrivedAge * PRESET_CLIPS.idle.fps) % PRESET_CLIPS.idle.frameCount
        : 6;
      const idlePose = evaluateRigClipAtFrame(PRESET_CLIPS.idle, idleFrame);

      if (motion && arrivedAge < arrivalBlendDur) {
        const blendA = easeInOutCubic(arrivedAge / arrivalBlendDur);
        const walkPose = evaluateRigClipAtFrame(PRESET_CLIPS.walk, stopWalkFrame);
        if (giftMode !== "none") {
          walkPose.vineL1.rot = [walkPose.vineL1.rot[0], walkPose.vineL1.rot[1] + 18, walkPose.vineL1.rot[2]];
          walkPose.vineR1.rot = [walkPose.vineR1.rot[0], walkPose.vineR1.rot[1] - 18, walkPose.vineR1.rot[2]];
        }
        pose = blendRigPoses(walkPose, idlePose, blendA);
      } else {
        pose = idlePose;
      }

      if (giftMode !== "none") {
        revealT = motion ? easeInOutCubic(Math.min(1, arrivedAge / revealDur)) : 1;

        // Cute cheerful head perk & smile as the vines sweep the surprise flowers forward!
        const cheer = motion ? Math.sin(Math.PI * Math.min(1, arrivedAge / revealDur)) : 0;
        if (cheer > 0.001) {
          pose.head.rot = [pose.head.rot[0] - 5.5 * cheer, pose.head.rot[1], pose.head.rot[2]];
          pose.jaw.rot = [pose.jaw.rot[0] + 9.0 * cheer, pose.jaw.rot[1], pose.jaw.rot[2]];
          pose.earL.rot = [pose.earL.rot[0] - 8.0 * cheer, pose.earL.rot[1], pose.earL.rot[2] + 5 * cheer];
          pose.earR.rot = [pose.earR.rot[0] - 8.0 * cheer, pose.earR.rot[1], pose.earR.rot[2] - 5 * cheer];
        }

        // Subtle organic breathing motion on the presented vine(s)
        const breathePhase = motion ? arrivedAge * 2.1 : 0;
        const bY = Math.sin(breathePhase) * 2.4;
        const bZ = Math.cos(breathePhase * 0.85) * 3.2;

        if (giftMode === "single") {
          setVineTriplet(pose, "L", VINE_L_SINGLE, revealT, 0, bY, bZ);
        } else if (giftMode === "pair") {
          setVineTriplet(pose, "L", VINE_L_PAIR, revealT, 0, bY, bZ);
          setVineTriplet(pose, "R", VINE_R_PAIR, revealT, 0, -bY * 0.8, -bZ * 0.85);
        } else if (giftMode === "bouquet") {
          setVineTriplet(pose, "L", VINE_L_BOUQUET, revealT, 0, bY * 0.55, bZ * 0.75);
          setVineTriplet(pose, "R", VINE_R_BOUQUET, revealT, 0, bY * 0.55, bZ * 0.75);
        }
      }
    }

    // Apply exact BulbaRig 2-bone IK + Gaussian vines
    outer.updateMatrixWorld(true);
    applyRigPose(rig, pose);
    if (motion) applyEyelidBlink(rig, t);
    rig.group.updateMatrixWorld(true);

    // Sync surprise flower(s) / bouquet tightly onto live vine tip bones!
    // During Phase 1 (walk-up) and early Phase 2 (before vines clear his flanks), the gift stays
    // strictly hidden behind his back so even orbiting left/right cannot spoil the surprise!
    const emerge = revealT <= 0.28 ? 0 : easeOutBack(Math.min(1, (revealT - 0.28) / 0.46));

    if (giftMode === "single" && props.flower) {
      if (emerge <= 0.005) {
        slotL.visible = false;
      } else {
        slotL.visible = true;
        slotL.scale.setScalar(Math.max(0.01, emerge));
        if (readVineTipInWalker(rig, "L", walker, _vTipL, 0.14)) {
          slotL.position.copy(_vTipL);
        }
      }
    } else if (giftMode === "pair" && props.flower && props.flower2) {
      if (emerge <= 0.005) {
        slotL.visible = false;
        slotR.visible = false;
      } else {
        slotL.visible = true;
        slotR.visible = true;
        const s = Math.max(0.01, emerge);
        slotL.scale.setScalar(s);
        slotR.scale.setScalar(s);
        if (readVineTipInWalker(rig, "L", walker, _vTipL, 0.14)) {
          slotL.position.copy(_vTipL);
        }
        if (readVineTipInWalker(rig, "R", walker, _vTipR, 0.14)) {
          slotR.position.copy(_vTipR);
        }
      }
    } else if (giftMode === "bouquet" && props.bunch) {
      if (emerge <= 0.005) {
        slotBouquet.visible = false;
      } else {
        slotBouquet.visible = true;
        slotBouquet.scale.setScalar(Math.max(0.01, emerge));
        const okL = readVineTipInWalker(rig, "L", walker, _vTipL, 0.22);
        const okR = readVineTipInWalker(rig, "R", walker, _vTipR, 0.22);
        if (okL && okR) {
          slotBouquet.position.set(
            (_vTipL.x + _vTipR.x) * 0.5,
            (_vTipL.y + _vTipR.y) * 0.5,
            (_vTipL.z + _vTipR.z) * 0.5,
          );
        }
        props.bunch.animate?.(t);
      }
    }
  }

  // Load Bulbasaur GLB asynchronously and bind the BulbaRig IK skeleton
  loadBulbasaurTemplate()
    .then(tpl => {
      if (dead) return;
      modelScale = tpl.scale;
      const cloned = cloneSkinned(tpl.scene);
      const rigWrapper = new THREE.Group();
      rigWrapper.name = "BulbasaurIkWrapper";
      rigWrapper.scale.setScalar(modelScale);
      rigWrapper.position.set(0, -tpl.minY * modelScale, 0);
      rigWrapper.add(cloned);
      walker.add(rigWrapper);

      rig = initBulbaIkRig(rigWrapper);

      // Apply initial pose immediately so the very first rendered frame is 100% posed & grounded!
      evaluateAndApply(0, 0);
      onReady();
    })
    .catch(() => {
      onReady();
    });

  return {
    object: outer,
    hitObject: walker,
    update(t: number) {
      if (!rig) return;
      if (startedAt === null) {
        startedAt = t;
        lastT = t;
        evaluateAndApply(0, 0);
        return;
      }
      const dt = Math.min(0.1, Math.max(0, t - (lastT ?? t)));
      lastT = t;
      evaluateAndApply(t - startedAt, motion ? dt : 0);
    },
    dispose() {
      dead = true;
      rig = null;
    },
  };
}
