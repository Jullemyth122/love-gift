// Exact TypeScript port of the Aphrodite // Bulbasaur IK Rig engine (C:\CreativeWeb\BulbaRig).
// Provides:
//  - Stretch-proof 2-Bone Analytical Leg IK (runs in character local space so walking, orbiting, and
//    scaling to BULBASAUR_HEIGHT match BulbaRig 1:1 with zero limb stretch and zero foot slip)
//  - Silky 3-zone Gaussian cat-tail S-curve whip vines (bones 1..3 clear the bulb outward; 4..18 curve cleanly)
//  - C1-continuous Catmull-Rom keyframe clip evaluator + smooth pose blending
//  - All saved BulbaRig PRESET_CLIPS (walk, idle, rapidLeap, jump, vineWhip, roar, rest) ready for reuse
import * as THREE from "three";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export type Vec3Tuple = [number, number, number];

export type RigChannelDelta = {
  pos?: Vec3Tuple;
  rot?: Vec3Tuple;
  scale?: Vec3Tuple;
};

export type NormalizedChannelDelta = {
  pos: Vec3Tuple;
  rot: Vec3Tuple;
  scale: Vec3Tuple;
};

export type RigPose = Record<string, RigChannelDelta>;

export type RigClip = {
  name: string;
  fps: number;
  frameCount: number;
  interpolation?: "smooth" | "linear" | "stepped";
  loop?: boolean;
  showVines?: boolean;
  trackSpeed?: number;
  keyframes: Record<number, RigPose>;
};

export type LegChainId = "pawFL" | "pawFR" | "pawBL" | "pawBR";

export type LegIkChainDef = {
  id: LegChainId;
  label: string;
  upper: string;
  mid: string;
  end: string;
  pole: Vec3Tuple;
  mirrorId: LegChainId;
};

export type RigControlDef = {
  id: string;
  label: string;
  type: "body" | "ik" | "fk";
  restPos?: Vec3Tuple;
  anchorBone?: string;
  mirrorId?: string;
};

export type BoneRest = {
  restPos: Vec3Tuple;
  restRot: Vec3Tuple;
  restScale: Vec3Tuple;
};

export type BulbaIkRig = {
  /** Character-local root wrapper (native Maya scale = 1 inside rig; outer scale wraps this). */
  group: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  boneMap: Record<string, BoneRest>;
  boneIds: string[];
  bodyMeshes: THREE.Mesh[];
  vineMeshes: THREE.Mesh[];
};

/** 4 quadruped leg IK chains matching the exact Maya bind bones in bulbasaur.v2.glb. */
export const LEG_IK_CHAINS: Record<LegChainId, LegIkChainDef> = {
  pawFL: {
    id: "pawFL",
    label: "Front-L Paw (IK)",
    upper: "L_shoulder_BndJ",
    mid: "L_elbow_BndJ",
    end: "L_wrist_BndJ",
    pole: [0.18, 0.0, -1.0],
    mirrorId: "pawFR",
  },
  pawFR: {
    id: "pawFR",
    label: "Front-R Paw (IK)",
    upper: "R_shoulder_BndJ",
    mid: "R_elbow_BndJ",
    end: "R_wrist_BndJ",
    pole: [-0.18, 0.0, -1.0],
    mirrorId: "pawFL",
  },
  pawBL: {
    id: "pawBL",
    label: "Back-L Paw (IK)",
    upper: "L_tigh_BndJ",
    mid: "L_knee_BndJ",
    end: "L_ankle_BndJ",
    pole: [0.22, 0.0, 1.0],
    mirrorId: "pawBR",
  },
  pawBR: {
    id: "pawBR",
    label: "Back-R Paw (IK)",
    upper: "R_tigh_BndJ",
    mid: "R_knee_BndJ",
    end: "R_ankle_BndJ",
    pole: [-0.22, 0.0, 1.0],
    mirrorId: "pawBL",
  },
};

export const RIG_CONTROLS: RigControlDef[] = [
  { id: "body", label: "Body (COG)", type: "body", restPos: [0, 0.56, -0.08] },
  { id: "pawFL", label: "Front-L Paw (IK)", type: "ik", mirrorId: "pawFR", restPos: [0.3893, 0.0587, 0.3942] },
  { id: "pawFR", label: "Front-R Paw (IK)", type: "ik", mirrorId: "pawFL", restPos: [-0.3893, 0.0587, 0.3942] },
  { id: "pawBL", label: "Back-L Paw (IK)", type: "ik", mirrorId: "pawBR", restPos: [0.3885, 0.0433, -0.4313] },
  { id: "pawBR", label: "Back-R Paw (IK)", type: "ik", mirrorId: "pawBL", restPos: [-0.3885, 0.0433, -0.4313] },
  { id: "chest", label: "Chest / Spine", type: "fk", anchorBone: "spine_2_BndJ" },
  { id: "head", label: "Head", type: "fk", anchorBone: "head_BndJ" },
  { id: "jaw", label: "Jaw / Mouth", type: "fk", anchorBone: "jaw_BndJ" },
  { id: "bulb", label: "Back Bulb", type: "fk", anchorBone: "big_vine_2_BndJ" },
  { id: "earL", label: "Ear L", type: "fk", mirrorId: "earR", anchorBone: "L_ear_BndJ" },
  { id: "earR", label: "Ear R", type: "fk", mirrorId: "earL", anchorBone: "R_ear_BndJ" },
  { id: "vineL1", label: "Vine L Base", type: "fk", mirrorId: "vineR1", anchorBone: "L_vine_rib_5_BndJ" },
  { id: "vineL2", label: "Vine L Mid", type: "fk", mirrorId: "vineR2", anchorBone: "L_vine_rib_10_BndJ" },
  { id: "vineL3", label: "Vine L Tip", type: "fk", mirrorId: "vineR3", anchorBone: "L_vine_rib_15_BndJ" },
  { id: "vineR1", label: "Vine R Base", type: "fk", mirrorId: "vineL1", anchorBone: "R_vine_rib_5_BndJ" },
  { id: "vineR2", label: "Vine R Mid", type: "fk", mirrorId: "vineL2", anchorBone: "R_vine_rib_10_BndJ" },
  { id: "vineR3", label: "Vine R Tip", type: "fk", mirrorId: "vineL3", anchorBone: "R_vine_rib_15_BndJ" },
];

export const RIG_CONTROL_MAP: Record<string, RigControlDef> = Object.fromEntries(
  RIG_CONTROLS.map(c => [c.id, c]),
);

// Precomputed 3-zone Gaussian weights for vine bones 4..18 (computed once, zero per-frame alloc)
const VINE_ZONE_WEIGHTS: [number[], number[], number[]] = (() => {
  const centers = [5.8, 10.8, 15.6];
  const sigmas = [1.4, 1.5, 1.45];
  const cols: [number[], number[], number[]] = [[], [], []];
  for (let z = 0; z < 3; z++) {
    let sum = 0;
    for (let i = 4; i <= 18; i++) {
      const d = (i - centers[z]) / sigmas[z];
      const w = Math.exp(-0.5 * d * d);
      cols[z].push(w);
      sum += w;
    }
    for (let k = 0; k < 15; k++) cols[z][k] /= sum;
  }
  return cols;
})();

const VINE_SIDES: ReadonlyArray<readonly [[string, string, string], string, 1 | -1]> = [
  [["vineL1", "vineL2", "vineL3"], "L_vine_rib_", 1],
  [["vineR1", "vineR2", "vineR3"], "R_vine_rib_", -1],
];

// Reusable scratch math objects (zero GC allocations during animation frames)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vT = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vBGoal = new THREE.Vector3();
const _vCGoal = new THREE.Vector3();
const _vRestUpper = new THREE.Vector3();
const _vTargetUpper = new THREE.Vector3();
const _vCurLower = new THREE.Vector3();
const _vTargetLower = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _qDelta = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qWorld = new THREE.Quaternion();
const _qGroupWorld = new THREE.Quaternion();
const _qDesiredWorld = new THREE.Quaternion();
const _eTmp = new THREE.Euler(0, 0, 0, "XYZ");

/**
 * Bind a cloned Bulbasaur GLB scene into a ready-to-pose BulbaIkRig.
 * Captures exact bind-pose transforms of all 147 bones.
 */
export function initBulbaIkRig(group: THREE.Object3D): BulbaIkRig {
  const bones: Record<string, THREE.Bone> = {};
  const boneMap: Record<string, BoneRest> = {};
  const boneIds: string[] = [];
  const bodyMeshes: THREE.Mesh[] = [];
  const vineMeshes: THREE.Mesh[] = [];

  group.traverse(obj => {
    if ((obj as THREE.Bone).isBone) {
      const bone = obj as THREE.Bone;
      const id = bone.name;
      if (id && !bones[id]) {
        bones[id] = bone;
        boneIds.push(id);
        boneMap[id] = {
          restPos: [bone.position.x, bone.position.y, bone.position.z],
          restRot: [bone.rotation.x * RAD2DEG, bone.rotation.y * RAD2DEG, bone.rotation.z * RAD2DEG],
          restScale: [bone.scale.x, bone.scale.y, bone.scale.z],
        };
      }
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      bodyMeshes.push(obj);
      if (/bulbasaur_vines/i.test(obj.name)) {
        vineMeshes.push(obj);
      }
    }
  });

  return { group, bones, boneMap, boneIds, bodyMeshes, vineMeshes };
}

export function resetRigToBindPose(rig: BulbaIkRig): void {
  for (let i = 0; i < rig.boneIds.length; i++) {
    const id = rig.boneIds[i];
    const bone = rig.bones[id];
    const rest = rig.boneMap[id];
    if (!bone || !rest) continue;
    bone.position.set(rest.restPos[0], rest.restPos[1], rest.restPos[2]);
    bone.rotation.set(
      rest.restRot[0] * DEG2RAD,
      rest.restRot[1] * DEG2RAD,
      rest.restRot[2] * DEG2RAD,
      "XYZ",
    );
    bone.scale.set(rest.restScale[0], rest.restScale[1], rest.restScale[2]);
  }
}

function addBoneRot(rig: BulbaIkRig, boneId: string, rx: number, ry: number, rz: number): void {
  const b = rig.bones[boneId];
  const rest = rig.boneMap[boneId];
  if (!b || !rest) return;
  b.rotation.set(
    (rest.restRot[0] + rx) * DEG2RAD,
    (rest.restRot[1] + ry) * DEG2RAD,
    (rest.restRot[2] + rz) * DEG2RAD,
    "XYZ",
  );
}

function addBonePos(rig: BulbaIkRig, boneId: string, dx: number, dy: number, dz: number): void {
  const b = rig.bones[boneId];
  const rest = rig.boneMap[boneId];
  if (!b || !rest) return;
  b.position.set(rest.restPos[0] + dx, rest.restPos[1] + dy, rest.restPos[2] + dz);
}

function setBoneScale(rig: BulbaIkRig, boneId: string, sx: number, sy: number, sz: number): void {
  const b = rig.bones[boneId];
  const rest = rig.boneMap[boneId];
  if (!b || !rest) return;
  b.scale.set(rest.restScale[0] * sx, rest.restScale[1] * sy, rest.restScale[2] * sz);
}

/**
 * Pure rotation-only 2-bone analytical IK solver for a single leg chain.
 * Accepts `targetLocalPos` in `rig.group` character-local space (native Maya units) and transforms
 * into world space cleanly so scaling, walking along Z, and camera orbiting all produce exact
 * 1:1 BulbaRig bone angles with ZERO limb stretch and ZERO paw tilt drift.
 */
export function solveTwoBoneLegIK(
  rig: BulbaIkRig,
  chainDef: LegIkChainDef,
  targetLocalPos: THREE.Vector3,
  pawRotDeg: Vec3Tuple = [0, 0, 0],
): void {
  const upper = rig.bones[chainDef.upper];
  const mid = rig.bones[chainDef.mid];
  const end = rig.bones[chainDef.end];
  if (!upper || !mid || !end || !upper.parent || !mid.parent || !end.parent) return;

  // 1. Reset leg chain to bind rotation (never translate leg bones)
  upper.quaternion.identity();
  mid.quaternion.identity();
  end.quaternion.identity();
  upper.updateMatrixWorld(true);

  upper.getWorldPosition(_vA);
  mid.getWorldPosition(_vB);
  end.getWorldPosition(_vC);

  const L1 = _vA.distanceTo(_vB);
  const L2 = _vB.distanceTo(_vC);
  if (L1 < 1e-4 || L2 < 1e-4) return;

  // Convert character-local target into world space (inherits rig scale, walk position & orbit yaw!)
  _vT.copy(targetLocalPos).applyMatrix4(rig.group.matrixWorld);
  rig.group.getWorldScale(_vScale);
  const worldScale = Math.max(0.01, _vScale.y);

  _vD.subVectors(_vT, _vA);
  const rawDist = _vD.length();
  const minDist = Math.abs(L1 - L2) + 0.015 * worldScale;
  const maxDist = (L1 + L2) * 0.994;
  const dist = Math.max(minDist, Math.min(maxDist, rawDist));

  if (rawDist < 1e-5) {
    _vDir.set(0, -1, 0);
  } else {
    _vDir.copy(_vD).divideScalar(rawDist);
  }

  _vCGoal.copy(_vA).addScaledVector(_vDir, dist);

  const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Rotate pole vector by spine_1 world orientation (follows character facing + orbit automatically)
  _vPole.set(chainDef.pole[0], chainDef.pole[1], chainDef.pole[2]);
  if (rig.bones.spine_1_BndJ) {
    rig.bones.spine_1_BndJ.getWorldQuaternion(_qWorld);
    _vPole.applyQuaternion(_qWorld);
  } else {
    rig.group.getWorldQuaternion(_qWorld);
    _vPole.applyQuaternion(_qWorld);
  }

  _vBend.copy(_vPole).addScaledVector(_vDir, -_vPole.dot(_vDir));
  if (_vBend.lengthSq() < 1e-6) {
    _vBend.set(0, 0, chainDef.pole[2] || -1).applyQuaternion(_qWorld);
    _vBend.addScaledVector(_vDir, -_vBend.dot(_vDir));
  }
  _vBend.normalize();

  _vBGoal
    .copy(_vA)
    .addScaledVector(_vDir, L1 * cosAlpha)
    .addScaledVector(_vBend, L1 * sinAlpha);

  // 2. Solve upper bone rotation
  _vRestUpper.subVectors(_vB, _vA).normalize();
  _vTargetUpper.subVectors(_vBGoal, _vA).normalize();
  _qDelta.setFromUnitVectors(_vRestUpper, _vTargetUpper);

  upper.parent.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  upper.quaternion.copy(_qParentInv).multiply(_qDelta).multiply(_qParentWorld);
  upper.updateMatrixWorld(true);

  // 3. Solve mid bone (elbow / knee) rotation
  mid.getWorldPosition(_vB);
  end.getWorldPosition(_vC);
  _vCurLower.subVectors(_vC, _vB).normalize();
  _vTargetLower.subVectors(_vCGoal, _vB).normalize();
  _qDelta.setFromUnitVectors(_vCurLower, _vTargetLower);

  mid.parent.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  mid.quaternion.copy(_qParentInv).multiply(_qDelta).multiply(_qParentWorld);
  mid.updateMatrixWorld(true);

  // 4. Auto-level paw parallel to ground in rig.group local space + user paw tilt
  end.parent!.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  rig.group.getWorldQuaternion(_qGroupWorld);

  const bodyYaw =
    (rig.bones.root ? rig.bones.root.rotation.y : 0) +
    (rig.bones.spine_1_BndJ ? rig.bones.spine_1_BndJ.rotation.y : 0);
  _eTmp.set(
    (pawRotDeg[0] || 0) * DEG2RAD,
    bodyYaw + (pawRotDeg[1] || 0) * DEG2RAD,
    (pawRotDeg[2] || 0) * DEG2RAD,
    "XYZ",
  );
  _qDesiredWorld.setFromEuler(_eTmp).premultiply(_qGroupWorld);
  end.quaternion.copy(_qParentInv).multiply(_qDesiredWorld);
  end.updateMatrixWorld(true);
}

/**
 * Apply high-level BulbaRig IK Controls pose (and optional raw FK bone overrides)
 * to all 147 Bulbasaur bones cleanly with ZERO limb stretching.
 */
export function applyRigPose(rig: BulbaIkRig, pose: RigPose, rawOverrides: RigPose | null = null): void {
  resetRigToBindPose(rig);

  // 1. Body COG (translates, rotates, squashes/stretches torso while IK feet stay planted)
  const body = pose.body;
  if (body) {
    const bp = body.pos || [0, 0, 0];
    const br = body.rot || [0, 0, 0];
    const bs = body.scale || [1, 1, 1];
    addBonePos(rig, "spine_1_BndJ", bp[0], bp[1], bp[2]);
    addBoneRot(rig, "spine_1_BndJ", br[0], br[1], br[2]);
    if (bs[0] !== 1 || bs[1] !== 1 || bs[2] !== 1) {
      setBoneScale(rig, "spine_1_BndJ", bs[0], bs[1], bs[2]);
    }
  }

  // 2. Chest / Upper Spine (smoothly distributed across spine_2 & spine_3)
  const chest = pose.chest;
  if (chest) {
    if (chest.rot) {
      const [rx, ry, rz] = chest.rot;
      addBoneRot(rig, "spine_2_BndJ", rx * 0.55, ry * 0.55, rz * 0.55);
      addBoneRot(rig, "spine_3_BndJ", rx * 0.45, ry * 0.45, rz * 0.45);
    }
    if (chest.scale && (chest.scale[0] !== 1 || chest.scale[1] !== 1 || chest.scale[2] !== 1)) {
      setBoneScale(rig, "spine_2_BndJ", chest.scale[0], chest.scale[1], chest.scale[2]);
    }
  }

  // 3. Head
  const head = pose.head;
  if (head) {
    if (head.rot) addBoneRot(rig, "head_BndJ", head.rot[0], head.rot[1], head.rot[2]);
    if (head.scale && (head.scale[0] !== 1 || head.scale[1] !== 1 || head.scale[2] !== 1)) {
      setBoneScale(rig, "head_BndJ", head.scale[0], head.scale[1], head.scale[2]);
    }
  }

  // 4. Jaw (with natural subtle tongue follow)
  const jaw = pose.jaw;
  if (jaw) {
    if (jaw.rot) {
      addBoneRot(rig, "jaw_BndJ", jaw.rot[0], jaw.rot[1], jaw.rot[2]);
      addBoneRot(rig, "thongue_1_BndJ", -jaw.rot[0] * 0.25, 0, 0);
      addBoneRot(rig, "thongue_2_BndJ", jaw.rot[0] * 0.3, 0, 0);
    }
    if (jaw.scale && (jaw.scale[0] !== 1 || jaw.scale[1] !== 1 || jaw.scale[2] !== 1)) {
      setBoneScale(rig, "jaw_BndJ", jaw.scale[0], jaw.scale[1], jaw.scale[2]);
    }
  }

  // 5. Ears
  if (pose.earL?.rot) addBoneRot(rig, "L_ear_BndJ", pose.earL.rot[0], pose.earL.rot[1], pose.earL.rot[2]);
  if (pose.earL?.scale) setBoneScale(rig, "L_ear_BndJ", pose.earL.scale[0], pose.earL.scale[1], pose.earL.scale[2]);
  if (pose.earR?.rot) addBoneRot(rig, "R_ear_BndJ", pose.earR.rot[0], pose.earR.rot[1], pose.earR.rot[2]);
  if (pose.earR?.scale) setBoneScale(rig, "R_ear_BndJ", pose.earR.scale[0], pose.earR.scale[1], pose.earR.scale[2]);

  // 6. Back Bulb (smooth cascade across big_vine_1..3 + squash/stretch)
  const bulb = pose.bulb;
  if (bulb) {
    const br = bulb.rot || [0, 0, 0];
    const bs = bulb.scale || [1, 1, 1];
    addBoneRot(rig, "big_vine_1_BndJ", br[0] * 0.55, br[1] * 0.5, br[2] * 0.55);
    addBoneRot(rig, "big_vine_2_BndJ", br[0] * 0.28, br[1] * 0.3, br[2] * 0.28);
    addBoneRot(rig, "big_vine_3_BndJ", br[0] * 0.17, br[1] * 0.2, br[2] * 0.17);
    setBoneScale(rig, "big_vine_1_BndJ", bs[0], bs[1], bs[2]);
  }

  // 7. Whip Vines:
  //    Bones 1..3 clear the bulb outward cleanly; bones 4..18 distribute 3 smooth Gaussian zones.
  for (let s = 0; s < VINE_SIDES.length; s++) {
    const [ids, prefix, side] = VINE_SIDES[s];
    const r0 = pose[ids[0]]?.rot || [0, 0, 0];
    const r1 = pose[ids[1]]?.rot || [0, 0, 0];
    const r2 = pose[ids[2]]?.rot || [0, 0, 0];

    addBoneRot(rig, `${prefix}1_BndJ`, 0, side * 4 + r0[1] * 0.08, side * -6 + r0[2] * 0.06);
    addBoneRot(rig, `${prefix}2_BndJ`, 0, side * 4 + r0[1] * 0.08, side * 3 + r0[2] * 0.08);
    addBoneRot(rig, `${prefix}3_BndJ`, 0, side * 4 + r0[1] * 0.10, side * 5 + r0[2] * 0.10);

    for (let i = 4; i <= 18; i++) {
      const k = i - 4;
      const w0 = VINE_ZONE_WEIGHTS[0][k];
      const w1 = VINE_ZONE_WEIGHTS[1][k];
      const w2 = VINE_ZONE_WEIGHTS[2][k];
      const bx = r0[0] * w0 + r1[0] * w1 + r2[0] * w2;
      const by = r0[1] * 0.74 * w0 + r1[1] * w1 + r2[1] * w2;
      const bz = r0[2] * 0.76 * w0 + r1[2] * w1 + r2[2] * w2;
      addBoneRot(rig, `${prefix}${i}_BndJ`, bx, by, bz);
    }
  }

  // 8. Optional raw FK bone deltas
  if (rawOverrides) {
    for (const [boneId, d] of Object.entries(rawOverrides)) {
      if (!rig.bones[boneId] || !d) continue;
      if (d.rot) addBoneRot(rig, boneId, d.rot[0], d.rot[1], d.rot[2]);
      if (boneId === "root" && d.pos) addBonePos(rig, boneId, d.pos[0], d.pos[1], d.pos[2]);
      if (d.scale && (d.scale[0] !== 1 || d.scale[1] !== 1 || d.scale[2] !== 1)) {
        setBoneScale(rig, boneId, d.scale[0], d.scale[1], d.scale[2]);
      }
    }
  }

  // 9. Solve 2-Bone Analytical Leg IK for all 4 legs in character local space
  rig.group.updateMatrixWorld(true);
  const legIds: LegChainId[] = ["pawFL", "pawFR", "pawBL", "pawBR"];
  for (let i = 0; i < legIds.length; i++) {
    const pawId = legIds[i];
    const chain = LEG_IK_CHAINS[pawId];
    const ctrl = RIG_CONTROL_MAP[pawId];
    const restPos = ctrl.restPos!;
    const pawDelta = pose[pawId];
    const dp = pawDelta?.pos || [0, 0, 0];
    const dr = pawDelta?.rot || [0, 0, 0];

    _vT.set(
      restPos[0] + dp[0],
      Math.max(0.035, restPos[1] + dp[1]),
      restPos[2] + dp[2],
    );
    solveTwoBoneLegIK(rig, chain, _vT, dr);
  }
}

/* ---------- Catmull-Rom Clip Evaluator & Pose Blender ---------- */

export function zeroDelta(): NormalizedChannelDelta {
  return { rot: [0, 0, 0], pos: [0, 0, 0], scale: [1, 1, 1] };
}

export function normalizeDelta(delta?: RigChannelDelta | null): NormalizedChannelDelta {
  return {
    rot: delta?.rot ? [delta.rot[0] ?? 0, delta.rot[1] ?? 0, delta.rot[2] ?? 0] : [0, 0, 0],
    pos: delta?.pos ? [delta.pos[0] ?? 0, delta.pos[1] ?? 0, delta.pos[2] ?? 0] : [0, 0, 0],
    scale: delta?.scale ? [delta.scale[0] ?? 1, delta.scale[1] ?? 1, delta.scale[2] ?? 1] : [1, 1, 1],
  };
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function catmullRom1(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function catmullRom3(a0: Vec3Tuple, a1: Vec3Tuple, a2: Vec3Tuple, a3: Vec3Tuple, t: number): Vec3Tuple {
  return [
    catmullRom1(a0[0], a1[0], a2[0], a3[0], t),
    catmullRom1(a0[1], a1[1], a2[1], a3[1], t),
    catmullRom1(a0[2], a1[2], a2[2], a3[2], t),
  ];
}

function lerp3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// Cache sorted keyframe indices per clip/channel so runtime evaluation is O(log N) with zero sorting
const channelFrameCache = new WeakMap<RigClip, Map<string, number[]>>();

function getChannelKeyFrames(clip: RigClip, id: string): number[] {
  let map = channelFrameCache.get(clip);
  if (!map) {
    map = new Map();
    channelFrameCache.set(clip, map);
  }
  let list = map.get(id);
  if (list) return list;
  list = [];
  const kf = clip.keyframes || {};
  for (const key of Object.keys(kf)) {
    const f = Number(key);
    if (!Number.isFinite(f)) continue;
    if (kf[f]?.[id]) list.push(f);
  }
  list.sort((a, b) => a - b);
  map.set(id, list);
  return list;
}

export function evaluateChannelAtFrame(clip: RigClip, channelId: string, frameFloat: number): NormalizedChannelDelta {
  const frameCount = Math.max(1, clip.frameCount || 30);
  const loop = clip.loop !== false;
  const interp = clip.interpolation || "smooth";
  const kf = clip.keyframes || {};

  const frames = getChannelKeyFrames(clip, channelId);
  if (frames.length === 0) return zeroDelta();

  const f = loop
    ? ((frameFloat % frameCount) + frameCount) % frameCount
    : Math.max(0, Math.min(frameCount - 1, frameFloat));

  if (frames.length === 1) {
    return normalizeDelta(kf[frames[0]][channelId]);
  }

  let prevIdx = -1;
  for (let i = 0; i < frames.length; i++) {
    if (frames[i] <= f + 1e-6) prevIdx = i;
  }

  let span = 1;
  let elapsed = 0;
  let i1 = 0;
  let i2 = 0;

  if (prevIdx === -1) {
    if (loop) {
      i1 = frames.length - 1;
      i2 = 0;
      span = frameCount - frames[i1] + frames[i2];
      elapsed = frameCount - frames[i1] + f;
    } else {
      return normalizeDelta(kf[frames[0]][channelId]);
    }
  } else if (prevIdx === frames.length - 1) {
    i1 = prevIdx;
    if (loop) {
      i2 = 0;
      span = frameCount - frames[i1] + frames[i2];
      elapsed = f - frames[i1];
    } else {
      return normalizeDelta(kf[frames[i1]][channelId]);
    }
  } else {
    i1 = prevIdx;
    i2 = prevIdx + 1;
    span = frames[i2] - frames[i1];
    elapsed = f - frames[i1];
  }

  const a = normalizeDelta(kf[frames[i1]][channelId]);
  if (interp === "stepped" || span <= 1e-6) return a;

  const b = normalizeDelta(kf[frames[i2]][channelId]);
  const t = Math.max(0, Math.min(1, elapsed / span));

  if (interp === "smooth" && frames.length >= 3) {
    const n = frames.length;
    const i0 = loop ? (i1 - 1 + n) % n : Math.max(0, i1 - 1);
    const i3 = loop ? (i2 + 1) % n : Math.min(n - 1, i2 + 1);
    const p0 = normalizeDelta(kf[frames[i0]][channelId]);
    const p3 = normalizeDelta(kf[frames[i3]][channelId]);
    return {
      rot: catmullRom3(p0.rot, a.rot, b.rot, p3.rot, t),
      pos: catmullRom3(p0.pos, a.pos, b.pos, p3.pos, t),
      scale: catmullRom3(p0.scale, a.scale, b.scale, p3.scale, t),
    };
  }

  const u = interp === "smooth" ? smoothstep01(t) : t;
  return {
    rot: lerp3(a.rot, b.rot, u),
    pos: lerp3(a.pos, b.pos, u),
    scale: lerp3(a.scale, b.scale, u),
  };
}

export function evaluateRigClipAtFrame(clip: RigClip, frameFloat: number): Record<string, NormalizedChannelDelta> {
  const rigPose: Record<string, NormalizedChannelDelta> = {};
  for (let i = 0; i < RIG_CONTROLS.length; i++) {
    const ctrl = RIG_CONTROLS[i];
    rigPose[ctrl.id] = evaluateChannelAtFrame(clip, ctrl.id, frameFloat);
  }
  return rigPose;
}

/** Smoothly blend two evaluated IK rig poses (`alpha = 0` -> poseA, `alpha = 1` -> poseB). */
export function blendRigPoses(
  poseA: Record<string, NormalizedChannelDelta>,
  poseB: Record<string, NormalizedChannelDelta>,
  alpha: number,
): Record<string, NormalizedChannelDelta> {
  const t = Math.max(0, Math.min(1, alpha));
  const out: Record<string, NormalizedChannelDelta> = {};
  for (let i = 0; i < RIG_CONTROLS.length; i++) {
    const id = RIG_CONTROLS[i].id;
    const a = poseA[id] ?? zeroDelta();
    const b = poseB[id] ?? zeroDelta();
    out[id] = {
      pos: lerp3(a.pos, b.pos, t),
      rot: lerp3(a.rot, b.rot, t),
      scale: lerp3(a.scale, b.scale, t),
    };
  }
  return out;
}

/* ---------- Exact Saved BulbaRig PRESET_CLIPS ---------- */

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Exact ground travel per full walk cycle in native Maya units (`2 * avgStride / stanceFrac`). */
export const WALK_STRIDE_MAYA_PER_CYCLE = (2 * 0.107) / (1 - 0.32);

function buildSmooth30FrameWalkClip(): RigClip {
  const frameCount = 30;
  const swingFrac = 0.32;
  const strideFront = 0.112;
  const strideBack = 0.102;
  const liftFront = 0.092;
  const liftBack = 0.084;

  const pawPhases: Record<LegChainId, { phase: number; stride: number; lift: number; side: 1 | -1 }> = {
    pawBL: { phase: 0.0, stride: strideBack, lift: liftBack, side: 1 },
    pawFL: { phase: 0.25, stride: strideFront, lift: liftFront, side: 1 },
    pawBR: { phase: 0.5, stride: strideBack, lift: liftBack, side: -1 },
    pawFR: { phase: 0.75, stride: strideFront, lift: liftFront, side: -1 },
  };

  const keyframes: Record<number, RigPose> = {};

  for (let f = 0; f < frameCount; f++) {
    const t = f / frameCount;
    const tau = Math.PI * 2 * t;
    const frameData: RigPose = {};

    for (const [pawId, cfg] of Object.entries(pawPhases) as Array<[LegChainId, typeof pawPhases.pawBL]>) {
      const u = ((t - cfg.phase) % 1 + 1) % 1;
      let dz = 0;
      let dy = 0;
      let dx = 0;
      let rx = 0;

      if (u < swingFrac) {
        const s = u / swingFrac;
        const smoothS = s * s * (3 - 2 * s);
        dz = -cfg.stride + 2 * cfg.stride * smoothS;
        dy = cfg.lift * Math.pow(Math.sin(Math.PI * s), 1.15);
        dx = cfg.side * 0.014 * Math.sin(Math.PI * s);
        rx = -18 * Math.sin(Math.PI * 2 * s);
      } else {
        const s = (u - swingFrac) / (1 - swingFrac);
        dz = cfg.stride - 2 * cfg.stride * s;
      }

      frameData[pawId] = {
        pos: [r3(dx), r3(dy), r3(dz)],
        rot: [r1(rx), 0, 0],
      };
    }

    const bodyX = -0.020 * Math.sin(tau);
    const bodyY = -0.034 + 0.014 * Math.cos(2 * tau);
    const bodyZ = 0.008 * Math.sin(2 * tau);
    const bodyRx = 2.0 * Math.sin(2 * tau);
    const bodyRy = 3.6 * Math.cos(tau);
    const bodyRz = 3.2 * Math.sin(tau);

    frameData.body = {
      pos: [r3(bodyX), r3(bodyY), r3(bodyZ)],
      rot: [r1(bodyRx), r1(bodyRy), r1(bodyRz)],
    };

    frameData.chest = {
      rot: [r1(-1.4 * Math.sin(2 * tau)), r1(-3.0 * Math.cos(tau)), r1(-1.8 * Math.sin(tau))],
    };

    frameData.head = {
      rot: [
        r1(-2.5 + 3.2 * Math.sin(2 * tau - 0.55)),
        r1(-1.8 * Math.cos(tau - 0.3)),
        r1(-1.4 * Math.sin(tau)),
      ],
    };

    frameData.bulb = {
      rot: [
        r1(3.8 * Math.sin(2 * tau - 1.0)),
        r1(-1.5 * Math.cos(tau - 0.5)),
        r1(-4.6 * Math.sin(tau - 0.6)),
      ],
      scale: [
        r3(1 + 0.015 * Math.sin(2 * tau - 0.8)),
        r3(1 - 0.022 * Math.sin(2 * tau - 0.8)),
        r3(1 + 0.015 * Math.sin(2 * tau - 0.8)),
      ],
    };

    const earBounce = r1(-4.0 * Math.sin(2 * tau - 0.8));
    frameData.earL = { rot: [earBounce, 0, r1(2.5 * Math.sin(tau))] };
    frameData.earR = { rot: [earBounce, 0, r1(2.5 * Math.sin(tau))] };

    frameData.vineL1 = { rot: [0, r1(44 + 10 * Math.sin(tau)), r1(58 + 12 * Math.sin(tau - 0.15))] };
    frameData.vineL2 = { rot: [0, r1(-26 + 18 * Math.sin(tau - 1.15)), r1(-116 + 20 * Math.sin(tau - 1.25))] };
    frameData.vineL3 = { rot: [0, r1(28 + 24 * Math.sin(tau - 2.3)), r1(118 + 26 * Math.sin(tau - 2.35))] };

    const tauR = tau + Math.PI;
    frameData.vineR1 = { rot: [0, r1(-44 - 10 * Math.sin(tauR)), r1(-58 - 12 * Math.sin(tauR - 0.15))] };
    frameData.vineR2 = { rot: [0, r1(26 - 18 * Math.sin(tauR - 1.15)), r1(116 - 20 * Math.sin(tauR - 1.25))] };
    frameData.vineR3 = { rot: [0, r1(-28 - 24 * Math.sin(tauR - 2.3)), r1(-118 - 26 * Math.sin(tauR - 2.35))] };

    keyframes[f] = frameData;
  }

  return {
    name: "4-Leg Walk (30f Smooth)",
    fps: 30,
    frameCount,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    trackSpeed: 1.0,
    keyframes,
  };
}

function buildRapidLeapingRun20sClip(): RigClip {
  const fps = 12;
  const leapFrames = 10;
  const leapCount = 24;
  const frameCount = leapFrames * leapCount;

  const laneCycle = [0.0, 0.82, -0.82, 0.22, 0.92, -0.76];
  const getLaneX = (idx: number) => laneCycle[((idx % laneCycle.length) + laneCycle.length) % laneCycle.length];

  const PAW_REST: Record<LegChainId, [number, number]> = {
    pawFL: [0.3893, 0.3942],
    pawFR: [-0.3893, 0.3942],
    pawBL: [0.3885, -0.4313],
    pawBR: [-0.3885, -0.4313],
  };

  const evalZigZagPaw = (
    pawKey: LegChainId,
    u: number,
    phaseStart: number,
    airFrac: number,
    stride: number,
    lift: number,
    isFront: boolean,
    x0: number,
    x1: number,
    yaw0Deg: number,
    yaw1Deg: number,
  ) => {
    const [rx, rz] = PAW_REST[pawKey];
    const p = ((u - phaseStart) % 1 + 1) % 1;
    let dy = 0;
    let localDz = 0;
    let pitch = 0;
    let laneMix = 0;

    if (p < airFrac) {
      const s = p / airFrac;
      const smoothS = s * s * (3 - 2 * s);
      laneMix = smoothS;
      localDz = -stride + 2 * stride * smoothS;
      dy = lift * Math.sin(Math.PI * s);
      pitch = isFront
        ? 22 * Math.sin(Math.PI * s) - 10 * Math.sin(Math.PI * 2 * s)
        : 26 * Math.sin(Math.PI * s);
    } else {
      const s = (p - airFrac) / (1 - airFrac);
      laneMix = u < phaseStart ? 0 : 1;
      localDz = stride - 2 * stride * s;
    }

    const curX = x0 + (x1 - x0) * laneMix;
    const curYawRad = ((yaw0Deg + (yaw1Deg - yaw0Deg) * laneMix) * Math.PI) / 180;
    const cosY = Math.cos(curYawRad);
    const sinY = Math.sin(curYawRad);

    const locZ = rz + localDz;
    const worldX = curX + rx * cosY + locZ * sinY;
    const worldZ = -rx * sinY + locZ * cosY;

    return { dx: worldX - rx, dy, dz: worldZ - rz, pitch };
  };

  const keyframes: Record<number, RigPose> = {};

  for (let f = 0; f < frameCount; f++) {
    const leapIdx = Math.floor(f / leapFrames);
    const u = (f % leapFrames) / leapFrames;
    const tau = Math.PI * 2 * u;

    const xPrev = getLaneX(leapIdx - 1);
    const xStart = getLaneX(leapIdx);
    const xEnd = getLaneX(leapIdx + 1);
    const xNext = getLaneX(leapIdx + 2);

    const dxLeap = xEnd - xStart;
    const dxPrev = xStart - xPrev;
    const dxNext = xNext - xEnd;
    const jumpWidth = Math.abs(dxLeap);
    const powerWave = 0.92 + Math.min(0.32, jumpWidth * 0.22);

    const yawFor = (dx: number) => Math.max(-28, Math.min(28, dx * 16));
    const yawFrom = yawFor(dxPrev);
    const yawFlight = yawFor(dxLeap);
    const yawNext = yawFor(dxNext);

    const airEnd = 0.58;
    let bodyX = xStart;
    let bodyY = 0;
    let bodyZ = 0;
    let bodyPitch = 0;
    let bodyYaw = yawFlight;
    let bodyRoll = 0;
    let squash = 0;
    let lateralVel = 0;

    if (u < airEnd) {
      const s = u / airEnd;
      const smoothS = s * s * (3 - 2 * s);
      bodyX = xStart + dxLeap * smoothS;
      const peakH = 0.36 * powerWave;
      bodyY = 4 * peakH * s * (1 - s);
      bodyPitch = -17 * Math.cos(Math.PI * s);
      bodyZ = 0.06 * Math.sin(Math.PI * s);
      bodyYaw = yawFrom * (1 - smoothS) + yawFlight * smoothS;
      bodyRoll = Math.max(-16, Math.min(16, -dxLeap * 9.5 * Math.sin(Math.PI * s)));
      squash = 0.045 * Math.sin(Math.PI * s);
      lateralVel = dxLeap * Math.sin(Math.PI * s);
    } else {
      const s = (u - airEnd) / (1 - airEnd);
      const settle = Math.sin(Math.PI * s);
      bodyX = xEnd + dxLeap * 0.03 * Math.sin(Math.PI * s) * (1 - s);
      bodyY = -0.12 * settle;
      bodyPitch = 14 * Math.cos(Math.PI * s) * settle + 6 * settle;
      bodyZ = -0.03 * settle;
      const smoothS = s * s * (3 - 2 * s);
      bodyYaw = yawFlight * (1 - smoothS) + yawNext * smoothS;
      bodyRoll = Math.max(-12, Math.min(12, -dxNext * 5.5 * Math.pow(s, 1.6)));
      squash = -0.055 * settle;
      lateralVel = dxLeap * 0.25 * (1 - s);
    }

    const liftFront = 0.31 * powerWave;
    const liftBack = 0.28 * powerWave;
    const fl = evalZigZagPaw("pawFL", u, 0.0, 0.58, 0.16, liftFront, true, xStart, xEnd, yawFrom, yawFlight);
    const fr = evalZigZagPaw("pawFR", u, 0.04, 0.58, 0.16, liftFront, true, xStart, xEnd, yawFrom, yawFlight);
    const bl = evalZigZagPaw("pawBL", u, 0.10, 0.55, 0.15, liftBack, false, xStart, xEnd, yawFrom, yawFlight);
    const br = evalZigZagPaw("pawBR", u, 0.14, 0.55, 0.15, liftBack, false, xStart, xEnd, yawFrom, yawFlight);

    const headLeadYaw = u < airEnd
      ? (yawFlight - bodyYaw) * 0.9 + Math.max(-14, Math.min(14, dxLeap * 6))
      : (yawNext - bodyYaw) * 1.1;
    const chestPitch = -bodyPitch * 0.36;
    const headPitch = -bodyPitch * 0.62 - 4;
    const earSweep = -12 - 14 * Math.max(0, Math.sin(tau));
    const jawOpen = 6 + 14 * Math.max(0, Math.sin(tau - 0.25));

    const bulbPitch = 8 * Math.sin(tau - 1.1);
    const bulbLagRoll = Math.max(-14, Math.min(14, lateralVel * 7.5));
    const bulbStretch = 1 + squash * 1.45;
    const bulbWide = 1 - squash * 1.15;

    const vineTrail = Math.max(-18, Math.min(18, -lateralVel * 11));
    const vineL1Y = 50 + 8 * Math.sin(tau - 0.35) + vineTrail * 0.55;
    const vineL1Z = 58 + 14 * Math.sin(tau - 0.85) + Math.max(-10, Math.min(10, lateralVel * 6));
    const vineL2Y = -24 + 14 * Math.sin(tau - 1.35) + vineTrail * 0.95;
    const vineL2Z = -114 + 20 * Math.sin(tau - 1.75);
    const vineL3Y = 26 + 18 * Math.sin(tau - 2.35) + vineTrail * 1.25;
    const vineL3Z = 116 + 22 * Math.sin(tau - 2.65);

    const vineR1Y = -50 - 8 * Math.sin(tau + 0.35) + vineTrail * 0.55;
    const vineR1Z = -58 - 14 * Math.sin(tau - 0.55) + Math.max(-10, Math.min(10, lateralVel * 6));
    const vineR2Y = 24 - 14 * Math.sin(tau - 0.95) + vineTrail * 0.95;
    const vineR2Z = 114 - 20 * Math.sin(tau - 1.45);
    const vineR3Y = -26 - 18 * Math.sin(tau - 1.95) + vineTrail * 1.25;
    const vineR3Z = -116 - 22 * Math.sin(tau - 2.35);

    keyframes[f] = {
      body: {
        pos: [r3(bodyX), r3(bodyY), r3(bodyZ)],
        rot: [r1(bodyPitch), r1(bodyYaw), r1(bodyRoll)],
        scale: [r3(1 - squash * 0.7), r3(1 + squash), r3(1 - squash * 0.5)],
      },
      chest: { rot: [r1(chestPitch), r1(headLeadYaw * 0.35), r1(-bodyRoll * 0.25)] },
      head: { rot: [r1(headPitch), r1(headLeadYaw * 0.65), r1(-bodyRoll * 0.55)] },
      jaw: { rot: [r1(jawOpen), 0, 0] },
      earL: { rot: [r1(earSweep), 0, r1(-6 - earSweep * 0.2 + bulbLagRoll * 0.3)] },
      earR: { rot: [r1(earSweep), 0, r1(6 + earSweep * 0.2 + bulbLagRoll * 0.3)] },
      bulb: { rot: [r1(bulbPitch), r1(-headLeadYaw * 0.3), r1(bulbLagRoll)], scale: [r3(bulbWide), r3(bulbStretch), r3(bulbWide)] },
      pawFL: { pos: [r3(fl.dx), r3(fl.dy), r3(fl.dz)], rot: [r1(fl.pitch), 0, 0] },
      pawFR: { pos: [r3(fr.dx), r3(fr.dy), r3(fr.dz)], rot: [r1(fr.pitch), 0, 0] },
      pawBL: { pos: [r3(bl.dx), r3(bl.dy), r3(bl.dz)], rot: [r1(bl.pitch), 0, 0] },
      pawBR: { pos: [r3(br.dx), r3(br.dy), r3(br.dz)], rot: [r1(br.pitch), 0, 0] },
      vineL1: { rot: [0, r1(vineL1Y), r1(vineL1Z)] },
      vineL2: { rot: [0, r1(vineL2Y), r1(vineL2Z)] },
      vineL3: { rot: [0, r1(vineL3Y), r1(vineL3Z)] },
      vineR1: { rot: [0, r1(vineR1Y), r1(vineR1Z)] },
      vineR2: { rot: [0, r1(vineR2Y), r1(vineR2Z)] },
      vineR3: { rot: [0, r1(vineR3Y), r1(vineR3Z)] },
    };
  }

  return {
    name: "Zig-Zag Leaping Run (20s / 240f)",
    fps,
    frameCount,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    trackSpeed: 3.2,
    keyframes,
  };
}

export const PRESET_CLIPS: Record<
  "walk" | "idle" | "rapidLeap" | "jump" | "vineWhip" | "roar" | "rest",
  RigClip
> = {
  walk: buildSmooth30FrameWalkClip(),
  rapidLeap: buildRapidLeapingRun20sClip(),
  idle: {
    name: "Idle Breathe (30f)",
    fps: 24,
    frameCount: 30,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    keyframes: {
      0: {
        body: { pos: [0, -0.015, 0], rot: [0, 0, 0] },
        chest: { rot: [0, 0, 0] },
        head: { rot: [2, 0, 0] },
        jaw: { rot: [2, 0, 0] },
        bulb: { rot: [0, 0, 0], scale: [1, 1, 1] },
        earL: { rot: [0, 0, 0] },
        earR: { rot: [0, 0, 0] },
        vineL1: { rot: [0, 42, 56] },
        vineL2: { rot: [0, -24, -112] },
        vineL3: { rot: [0, 26, 114] },
        vineR1: { rot: [0, -42, -56] },
        vineR2: { rot: [0, 24, 112] },
        vineR3: { rot: [0, -26, -114] },
      },
      10: {
        body: { pos: [0, 0.012, 0], rot: [-2.5, 1.5, 0] },
        chest: { rot: [-2, 1.5, 0] },
        head: { rot: [-3, 4, 1.5] },
        bulb: { rot: [-4, 0, 2], scale: [1.03, 1.04, 1.03] },
        earL: { rot: [-8, 0, 6] },
        vineL1: { rot: [0, 52, 66] },
        vineL2: { rot: [0, -38, -128] },
        vineL3: { rot: [0, 44, 132] },
        vineR1: { rot: [0, -34, -46] },
        vineR2: { rot: [0, 14, 98] },
        vineR3: { rot: [0, -14, -98] },
      },
      20: {
        body: { pos: [0, -0.032, 0], rot: [2, -1, 0] },
        chest: { rot: [2, -1, 0] },
        head: { rot: [4, -4, -1.5] },
        jaw: { rot: [7, 0, 0] },
        bulb: { rot: [3.5, 0, -2], scale: [1.02, 0.96, 1.02] },
        earL: { rot: [0, 0, 0] },
        earR: { rot: [-9, 0, -7] },
        vineL1: { rot: [0, 34, 46] },
        vineL2: { rot: [0, -14, -98] },
        vineL3: { rot: [0, 14, 98] },
        vineR1: { rot: [0, -52, -66] },
        vineR2: { rot: [0, 38, 128] },
        vineR3: { rot: [0, -44, -132] },
      },
      25: {
        earR: { rot: [0, 0, 0] },
      },
    },
  },
  jump: {
    name: "Hop / Jump (30f)",
    fps: 30,
    frameCount: 30,
    interpolation: "smooth",
    loop: true,
    showVines: false,
    keyframes: {
      0: {
        body: { pos: [0, -0.01, 0], rot: [0, 0, 0] },
        pawFL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBR: { pos: [0, 0, 0], rot: [0, 0, 0] },
        head: { rot: [0, 0, 0] },
        jaw: { rot: [0, 0, 0] },
        bulb: { rot: [0, 0, 0], scale: [1, 1, 1] },
      },
      7: {
        body: { pos: [0, -0.145, -0.04], rot: [8, 0, 0] },
        chest: { rot: [6, 0, 0] },
        head: { rot: [-16, 0, 0] },
        earL: { rot: [-16, 0, -10] },
        earR: { rot: [-16, 0, 10] },
        bulb: { rot: [8, 0, 0], scale: [1.1, 0.86, 1.1] },
        pawFL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBR: { pos: [0, 0, 0], rot: [0, 0, 0] },
      },
      15: {
        body: { pos: [0, 0.42, 0.05], rot: [-12, 0, 0] },
        chest: { rot: [-6, 0, 0] },
        head: { rot: [8, 0, 0] },
        jaw: { rot: [22, 0, 0] },
        earL: { rot: [-24, 0, -12] },
        earR: { rot: [-24, 0, 12] },
        bulb: { rot: [-10, 0, 0], scale: [0.92, 1.12, 0.92] },
        pawFL: { pos: [0, 0.34, 0.12], rot: [24, 0, 0] },
        pawFR: { pos: [0, 0.34, 0.12], rot: [24, 0, 0] },
        pawBL: { pos: [0, 0.30, -0.14], rot: [32, 0, 0] },
        pawBR: { pos: [0, 0.30, -0.14], rot: [32, 0, 0] },
      },
      23: {
        body: { pos: [0, -0.15, 0.03], rot: [10, 0, 0] },
        chest: { rot: [8, 0, 0] },
        head: { rot: [-12, 0, 0] },
        jaw: { rot: [0, 0, 0] },
        earL: { rot: [10, 0, 8] },
        earR: { rot: [10, 0, -8] },
        bulb: { rot: [12, 0, 0], scale: [1.12, 0.85, 1.12] },
        pawFL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawBR: { pos: [0, 0, 0], rot: [0, 0, 0] },
      },
    },
  },
  vineWhip: {
    name: "Vine Whip (30f)",
    fps: 30,
    frameCount: 30,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    keyframes: {
      0: {
        body: { pos: [0, -0.02, 0], rot: [0, 0, 0] },
        head: { rot: [-4, 0, 0] },
        jaw: { rot: [6, 0, 0] },
        vineL1: { rot: [0, 62, 66] },
        vineL2: { rot: [0, -72, -104] },
        vineL3: { rot: [0, 68, 96] },
        vineR1: { rot: [0, -62, -66] },
        vineR2: { rot: [0, 72, 104] },
        vineR3: { rot: [0, -68, -96] },
      },
      8: {
        body: { pos: [0, -0.09, -0.05], rot: [-6, 10, 0] },
        chest: { rot: [-8, 10, 0] },
        head: { rot: [4, -10, 0] },
        jaw: { rot: [28, 0, 0] },
        bulb: { rot: [-12, 0, 0], scale: [1.06, 0.92, 1.06] },
        vineL1: { rot: [0, 95, 92] },
        vineL2: { rot: [0, -45, -135] },
        vineL3: { rot: [0, -85, -80] },
        vineR1: { rot: [0, -95, -92] },
        vineR2: { rot: [0, 45, 135] },
        vineR3: { rot: [0, 85, 80] },
      },
      16: {
        body: { pos: [0, -0.04, 0.07], rot: [8, -8, 0] },
        chest: { rot: [10, -8, 0] },
        head: { rot: [-8, 8, 0] },
        jaw: { rot: [36, 0, 0] },
        bulb: { rot: [12, 0, 0], scale: [0.95, 1.08, 0.95] },
        vineL1: { rot: [0, -65, 42] },
        vineL2: { rot: [0, -52, -78] },
        vineL3: { rot: [0, 84, 65] },
        vineR1: { rot: [0, 65, -42] },
        vineR2: { rot: [0, 52, 78] },
        vineR3: { rot: [0, -84, -65] },
      },
      23: {
        body: { pos: [0, 0, 0.01], rot: [2, 0, 0] },
        jaw: { rot: [10, 0, 0] },
        vineL1: { rot: [0, 28, 60] },
        vineL2: { rot: [0, -90, -110] },
        vineL3: { rot: [0, 95, 110] },
        vineR1: { rot: [0, -28, -60] },
        vineR2: { rot: [0, 90, 110] },
        vineR3: { rot: [0, -95, -110] },
      },
    },
  },
  roar: {
    name: "Battle Cry / Roar (30f)",
    fps: 30,
    frameCount: 30,
    interpolation: "smooth",
    loop: true,
    showVines: false,
    keyframes: {
      0: {
        body: { pos: [0, -0.01, 0], rot: [0, 0, 0] },
        head: { rot: [0, 0, 0] },
        jaw: { rot: [0, 0, 0] },
      },
      7: {
        body: { pos: [0, -0.09, -0.02], rot: [7, 0, 0] },
        chest: { rot: [8, 0, 0] },
        head: { rot: [12, 0, 0] },
        earL: { rot: [-14, 0, -12] },
        earR: { rot: [-14, 0, 12] },
        bulb: { scale: [1.07, 0.91, 1.07] },
      },
      15: {
        body: { pos: [0, 0.03, -0.02], rot: [-10, 0, 0] },
        chest: { rot: [-12, 0, 0] },
        head: { rot: [-26, 0, 0] },
        jaw: { rot: [42, 0, 0] },
        earL: { rot: [-26, 0, -18] },
        earR: { rot: [-26, 0, 18] },
        bulb: { rot: [-10, 0, 0], scale: [1.12, 1.1, 1.12] },
        pawFL: { pos: [0, 0.09, 0.05], rot: [14, 0, 0] },
        pawFR: { pos: [0, 0.09, 0.05], rot: [14, 0, 0] },
      },
      21: {
        body: { pos: [0, -0.05, 0], rot: [-4, 0, 0] },
        head: { rot: [-18, -6, 4] },
        jaw: { rot: [34, 0, 0] },
        pawFL: { pos: [0, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [0, 0, 0], rot: [0, 0, 0] },
      },
    },
  },
  rest: {
    name: "Rest / Blank Canvas (30f)",
    fps: 30,
    frameCount: 30,
    interpolation: "smooth",
    loop: true,
    showVines: false,
    keyframes: { 0: {} },
  },
};
