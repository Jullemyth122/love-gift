// Exact TypeScript port of the Aphrodite // Bulbasaur IK + 60-Bone Facial Rig engine (C:\CreativeWeb\BulbaRig).
// Provides:
//  - Stretch-proof 2-Bone Analytical Leg IK (runs in character local space so walking, orbiting, and
//    scaling to BULBASAUR_HEIGHT match BulbaRig 1:1 with zero limb stretch and zero foot slip)
//  - Full 60-bone Facial Expression Engine (Jaw, Tongue, Dewlap, 16 Lips, Cheeks, 36 spherical-hugging
//    Eyelids, Eyeball Aim, Iris & Pupil Dilation) + 7 1-click FACE_PRESETS
//  - Silky 3-zone Gaussian cat-tail S-curve whip vines (bones 1..3 clear the bulb outward; 4..18 curve cleanly)
//  - C1-continuous Catmull-Rom keyframe clip evaluator (including smooth facial expression interpolation)
//  - All saved BulbaRig PRESET_CLIPS (`walk` 90f Cute Look-Around, `idle` 60f Blink & Smile, `rapidLeap`,
//    `jump`, `vineWhip`, `roar`, `rest`)
import * as THREE from "three";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export type Vec3Tuple = [number, number, number];

export type FaceExpr = {
  mouthOpen: number;
  smile: number;
  blinkL: number;
  blinkR: number;
  happyEye: number;
  brow: number;
  pupil: number;
};

export type RigChannelDelta = {
  pos?: Vec3Tuple;
  rot?: Vec3Tuple;
  scale?: Vec3Tuple;
  expr?: Partial<FaceExpr>;
};

export type NormalizedChannelDelta = {
  pos: Vec3Tuple;
  rot: Vec3Tuple;
  scale: Vec3Tuple;
  expr?: FaceExpr;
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
  type: "body" | "ik" | "fk" | "face";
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
  { id: "face", label: "Face / Emoji", type: "face", anchorBone: "C_up_lip_BndJ" },
  { id: "eyes", label: "Eyes Look", type: "fk", anchorBone: "L_eye_BndJ" },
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

export const FACE_PRESETS: Record<
  "neutral" | "happy" | "joy" | "fierce" | "impact" | "surprised" | "wink",
  { label: string; expr: FaceExpr }
> = {
  neutral: {
    label: "Neutral",
    expr: { mouthOpen: 0.0, smile: 0.1, blinkL: 0.0, blinkR: 0.0, happyEye: 0.0, brow: 0.0, pupil: 1.0 },
  },
  happy: {
    label: "Happy",
    expr: { mouthOpen: 0.55, smile: 0.9, blinkL: 0.12, blinkR: 0.12, happyEye: 0.72, brow: -0.25, pupil: 1.18 },
  },
  joy: {
    label: "Joy",
    expr: { mouthOpen: 0.85, smile: 1.0, blinkL: 0.55, blinkR: 0.55, happyEye: 1.0, brow: -0.35, pupil: 1.25 },
  },
  fierce: {
    label: "Fierce",
    expr: { mouthOpen: 0.72, smile: -0.75, blinkL: 0.18, blinkR: 0.18, happyEye: 0.15, brow: 0.95, pupil: 0.78 },
  },
  impact: {
    label: "Impact",
    expr: { mouthOpen: 0.18, smile: -0.45, blinkL: 0.88, blinkR: 0.88, happyEye: 0.78, brow: 0.65, pupil: 0.85 },
  },
  surprised: {
    label: "Whoa",
    expr: { mouthOpen: 0.78, smile: -0.15, blinkL: 0.0, blinkR: 0.0, happyEye: 0.0, brow: -0.9, pupil: 0.72 },
  },
  wink: {
    label: "Wink",
    expr: { mouthOpen: 0.42, smile: 0.88, blinkL: 0.92, blinkR: 0.06, happyEye: 0.65, brow: -0.2, pupil: 1.15 },
  },
};

export function defaultFaceExpr(): FaceExpr {
  return { mouthOpen: 0, smile: 0, blinkL: 0, blinkR: 0, happyEye: 0, brow: 0, pupil: 1 };
}

export function lerpFaceExpr(a: FaceExpr, b: FaceExpr, t: number): FaceExpr {
  const u = Math.max(0, Math.min(1, t));
  return {
    mouthOpen: a.mouthOpen + (b.mouthOpen - a.mouthOpen) * u,
    smile: a.smile + (b.smile - a.smile) * u,
    blinkL: a.blinkL + (b.blinkL - a.blinkL) * u,
    blinkR: a.blinkR + (b.blinkR - a.blinkR) * u,
    happyEye: a.happyEye + (b.happyEye - a.happyEye) * u,
    brow: a.brow + (b.brow - a.brow) * u,
    pupil: a.pupil + (b.pupil - a.pupil) * u,
  };
}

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

const UPPER_EYELID_WEIGHTS: ReadonlyArray<readonly [number, number, number]> = [
  [3, 0.32, -0.85],
  [4, 0.68, -0.80],
  [5, 0.94, -0.50],
  [6, 1.00, -0.12],
  [7, 0.96, 0.18],
  [8, 0.78, 0.28],
  [9, 0.48, 0.15],
  [10, 0.20, 0.05],
];

const LOWER_EYELID_WEIGHTS: ReadonlyArray<readonly [number, number]> = [
  [11, 0.20],
  [12, 0.45],
  [13, 0.72],
  [14, 0.92],
  [15, 1.00],
  [16, 1.00],
  [17, 0.88],
  [18, 0.52],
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
 * Drives Bulbasaur's 60+ real Maya facial bind bones (jaw, 16 lips, tongue, dewlap,
 * cheeks, 36 spherical-hugging eyelids, eyeballs, iris, pupils) cleanly in unison.
 */
function applyFacialExpression(
  rig: BulbaIkRig,
  faceDelta?: RigChannelDelta,
  jawDelta?: RigChannelDelta,
  eyesDelta?: RigChannelDelta,
): void {
  const expr: FaceExpr = { ...defaultFaceExpr(), ...(faceDelta?.expr || {}) };
  const manualJawDeg = jawDelta?.rot?.[0] || 0;
  const open = Math.max(0, Math.min(1.25, expr.mouthOpen + Math.max(0, manualJawDeg) / 42));
  const smile = Math.max(-1, Math.min(1, expr.smile));
  const brow = Math.max(-1, Math.min(1, expr.brow));
  const happyEye = Math.max(0, Math.min(1, expr.happyEye));
  const pupil = Math.max(0.55, Math.min(1.45, expr.pupil || 1));

  // 1. Jaw + Tongue + Dewlap
  const jawDeg = Math.max(manualJawDeg, open * 40);
  addBoneRot(rig, "jaw_BndJ", jawDeg, jawDelta?.rot?.[1] || 0, jawDelta?.rot?.[2] || 0);
  if (jawDelta?.scale && (jawDelta.scale[0] !== 1 || jawDelta.scale[1] !== 1 || jawDelta.scale[2] !== 1)) {
    setBoneScale(rig, "jaw_BndJ", jawDelta.scale[0], jawDelta.scale[1], jawDelta.scale[2]);
  }
  addBoneRot(rig, "thongue_1_BndJ", -jawDeg * 0.28, 0, 0);
  addBoneRot(rig, "thongue_2_BndJ", jawDeg * 0.32 + open * 10, 0, 0);
  addBoneRot(rig, "thongue_3_BndJ", open * 12, 0, 0);
  addBonePos(rig, "dewlap_BndJ", 0, -open * 0.055, -open * 0.025);

  // 2. All 16 lip bones + cheeks
  const dropCenter = open * 0.185;
  const backShift = open * 0.045;
  const upLift = open * 0.036 + Math.max(0, -smile) * 0.028;
  const cornerUp = smile * 0.068;
  const cornerOut = smile * 0.036;
  const cornerBack = -smile * 0.032;

  addBonePos(rig, "C_down_lip_BndJ", 0, -dropCenter, -backShift);
  const sides: ReadonlyArray<readonly ["L" | "R", 1 | -1]> = [["L", 1], ["R", -1]];
  for (let i = 0; i < sides.length; i++) {
    const [side, s] = sides[i];
    addBonePos(rig, `${side}_A_down_lip_BndJ`, s * cornerOut * 0.2, -dropCenter * 0.86 + cornerUp * 0.12, -backShift * 0.85);
    addBonePos(rig, `${side}_B_down_lip_BndJ`, s * cornerOut * 0.55, -dropCenter * 0.56 + cornerUp * 0.45, -backShift * 0.5 + cornerBack * 0.4);
    addBonePos(rig, `${side}_C_down_lip_BndJ`, s * cornerOut, -dropCenter * 0.22 + cornerUp, cornerBack);

    addBonePos(rig, `${side}_A_up_lip_BndJ`, s * cornerOut * 0.15, upLift * 0.9 + Math.max(0, smile) * 0.015, open * 0.012);
    addBonePos(rig, `${side}_B_up_lip_BndJ`, s * cornerOut * 0.5, upLift * 0.65 + cornerUp * 0.48, cornerBack * 0.35);
    addBonePos(rig, `${side}_C_up_lip_BndJ`, s * cornerOut, upLift * 0.25 + cornerUp, cornerBack);
    addBonePos(rig, `${side}_up_lip_BndJ`, s * cornerOut * 1.05, cornerUp * 1.05, cornerBack * 1.05);

    const cheekLift = Math.max(0, smile) * 0.055 + happyEye * 0.032;
    addBonePos(rig, `${side}_cheek_BndJ`, s * cheekLift * 0.45, cheekLift, cheekLift * 0.2);
  }
  addBonePos(rig, "C_up_lip_BndJ", 0, upLift, open * 0.016);

  // 3. All 36 spherical-hugging eyelid bones
  const blinkSides: ReadonlyArray<readonly ["L" | "R", 1 | -1, number]> = [
    ["L", 1, Math.max(0, Math.min(1, expr.blinkL))],
    ["R", -1, Math.max(0, Math.min(1, expr.blinkR))],
  ];
  for (let bIdx = 0; bIdx < blinkSides.length; bIdx++) {
    const [side, s, blink] = blinkSides[bIdx];
    const lowerRatio = Math.min(0.85, blink * 0.42 + happyEye * 0.58);
    const upperDropMax = 0.135 - lowerRatio * 0.042;

    for (let u = 0; u < UPPER_EYELID_WEIGHTS.length; u++) {
      const [idx, w, slant] = UPPER_EYELID_WEIGHTS[u];
      const blinkDrop = -blink * upperDropMax * w;
      const browDelta = brow >= 0 ? brow * 0.048 * slant : -brow * 0.042 * w;
      const dy = blinkDrop + browDelta;
      const bulge = Math.sin(Math.min(1, Math.abs(dy) / 0.13) * Math.PI) * 0.042 * w;
      const dz = bulge + Math.max(0, -dy) * 0.26;
      const dx = s * bulge * 0.42;
      addBonePos(rig, `${side}_eyelid_${idx}_BndJ`, dx, dy, dz);
    }

    for (let l = 0; l < LOWER_EYELID_WEIGHTS.length; l++) {
      const [idx, w] = LOWER_EYELID_WEIGHTS[l];
      const dy = lowerRatio * 0.088 * w;
      const bulge = Math.sin(Math.min(1, dy / 0.09) * Math.PI) * 0.032 * w;
      const dz = bulge + dy * 0.28;
      const dx = s * bulge * 0.35;
      addBonePos(rig, `${side}_eyelid_${idx}_BndJ`, dx, dy, dz);
    }
  }

  // 4. Eyeball aim + pupil & iris dilation
  const eyeRx = Math.max(-10, Math.min(10, eyesDelta?.rot?.[0] || 0));
  const eyeRy = Math.max(-11, Math.min(11, eyesDelta?.rot?.[1] || 0));
  const eyeScale = eyesDelta?.scale ? eyesDelta.scale[0] : 1;
  const finalPupil = Math.max(0.65, Math.min(1.32, pupil * eyeScale));

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? "L" : "R";
    addBoneRot(rig, `${side}_eye_BndJ`, eyeRx, eyeRy, 0);
    setBoneScale(rig, `${side}_eye_pupil_BndJ`, finalPupil, finalPupil, 1);
    setBoneScale(rig, `${side}_eye_iris_BndJ`, 0.94 + 0.06 * finalPupil, 0.94 + 0.06 * finalPupil, 1);
  }
}

/**
 * Pure rotation-only 2-bone analytical IK solver for a single leg chain.
 * Runs in character local space (native Maya units) and transforms cleanly into world space.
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

  _vRestUpper.subVectors(_vB, _vA).normalize();
  _vTargetUpper.subVectors(_vBGoal, _vA).normalize();
  _qDelta.setFromUnitVectors(_vRestUpper, _vTargetUpper);

  upper.parent.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  upper.quaternion.copy(_qParentInv).multiply(_qDelta).multiply(_qParentWorld);
  upper.updateMatrixWorld(true);

  mid.getWorldPosition(_vB);
  end.getWorldPosition(_vC);
  _vCurLower.subVectors(_vC, _vB).normalize();
  _vTargetLower.subVectors(_vCGoal, _vB).normalize();
  _qDelta.setFromUnitVectors(_vCurLower, _vTargetLower);

  mid.parent.getWorldQuaternion(_qParentWorld);
  _qParentInv.copy(_qParentWorld).invert();
  mid.quaternion.copy(_qParentInv).multiply(_qDelta).multiply(_qParentWorld);
  mid.updateMatrixWorld(true);

  end.parent.getWorldQuaternion(_qParentWorld);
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
 * Exact 18-bone cumulative Z angles (deg) for Bulbasaur's symmetrical Vine Heart (`♡`) above his bulb.
 * Smooth <= 23 deg per bone -> zero kinks, zero bulb clipping, pointed leaf tips kissing at center cleft!
 */
const VINE_HEART_DELTA_Z: ReadonlyArray<number> = (() => {
  const cum = [16, 28, 38, 46, 53, 60, 68, 78, 91, 108, 128, 151, 174, 195, 214, 229, 240, 246];
  return cum.map((v, i) => (i === 0 ? v : v - cum[i - 1]));
})();

export type ApplyRigOptions = {
  /** 0..1 blend from current clip vine angles into Bulbasaur's symmetrical Vine Heart (`♡`) above his bulb. */
  vineHeartBlend?: number;
  /** Subtle living heartbeat pulse (radians) while holding the Vine Heart. */
  vineHeartPulse?: number;
};

/**
 * Apply high-level BulbaRig IK + Facial Controls pose (and optional raw FK overrides)
 * to all 147 Bulbasaur bones cleanly with ZERO limb stretching.
 */
export function applyRigPose(
  rig: BulbaIkRig,
  pose: RigPose,
  rawOverrides: RigPose | null = null,
  options?: ApplyRigOptions,
): void {
  resetRigToBindPose(rig);

  // 1. Body COG + weighty belly jiggle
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
    const bellyDrop = bp[1] < 0 ? bp[1] * 0.32 : bp[1] * 0.04;
    addBonePos(rig, "belly_BndJ", 0, bellyDrop, 0);
  }

  // 2. Chest / Upper Spine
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

  // 4. Full 60-bone Facial Expression Engine (Jaw, 16 Lips, Tongue, Dewlap, Cheeks, 36 Eyelids, Eyes & Pupils)
  applyFacialExpression(rig, pose.face, pose.jaw, pose.eyes);

  // 5. Ears
  if (pose.earL?.rot) addBoneRot(rig, "L_ear_BndJ", pose.earL.rot[0], pose.earL.rot[1], pose.earL.rot[2]);
  if (pose.earL?.scale) setBoneScale(rig, "L_ear_BndJ", pose.earL.scale[0], pose.earL.scale[1], pose.earL.scale[2]);
  if (pose.earR?.rot) addBoneRot(rig, "R_ear_BndJ", pose.earR.rot[0], pose.earR.rot[1], pose.earR.rot[2]);
  if (pose.earR?.scale) setBoneScale(rig, "R_ear_BndJ", pose.earR.scale[0], pose.earR.scale[1], pose.earR.scale[2]);

  // 6. Back Bulb
  const bulb = pose.bulb;
  if (bulb) {
    const br = bulb.rot || [0, 0, 0];
    const bs = bulb.scale || [1, 1, 1];
    addBoneRot(rig, "big_vine_1_BndJ", br[0] * 0.55, br[1] * 0.5, br[2] * 0.55);
    addBoneRot(rig, "big_vine_2_BndJ", br[0] * 0.28, br[1] * 0.3, br[2] * 0.28);
    addBoneRot(rig, "big_vine_3_BndJ", br[0] * 0.17, br[1] * 0.2, br[2] * 0.17);
    setBoneScale(rig, "big_vine_1_BndJ", bs[0], bs[1], bs[2]);
  }

  // 7. Whip Vines (3-zone Gaussian cat-tail S-curves strictly outside bulb, optionally blending into Vine Heart!)
  const heartBlend = Math.max(0, Math.min(1, options?.vineHeartBlend ?? 0));
  const heartPulse = options?.vineHeartPulse ?? 0;

  for (let s = 0; s < VINE_SIDES.length; s++) {
    const [ids, prefix, side] = VINE_SIDES[s];
    const r0 = pose[ids[0]]?.rot || [0, 0, 0];
    const r1 = pose[ids[1]]?.rot || [0, 0, 0];
    const r2 = pose[ids[2]]?.rot || [0, 0, 0];

    for (let i = 1; i <= 18; i++) {
      let bx = 0;
      let by = 0;
      let bz = 0;
      if (i === 1) {
        by = side * 4 + r0[1] * 0.08;
        bz = side * -6 + r0[2] * 0.06;
      } else if (i === 2) {
        by = side * 4 + r0[1] * 0.08;
        bz = side * 3 + r0[2] * 0.08;
      } else if (i === 3) {
        by = side * 4 + r0[1] * 0.10;
        bz = side * 5 + r0[2] * 0.10;
      } else {
        const k = i - 4;
        const w0 = VINE_ZONE_WEIGHTS[0][k];
        const w1 = VINE_ZONE_WEIGHTS[1][k];
        const w2 = VINE_ZONE_WEIGHTS[2][k];
        bx = r0[0] * w0 + r1[0] * w1 + r2[0] * w2;
        by = r0[1] * 0.74 * w0 + r1[1] * w1 + r2[1] * w2;
        bz = r0[2] * 0.76 * w0 + r1[2] * w1 + r2[2] * w2;
      }

      if (heartBlend > 1e-4) {
        // Gentle living pulse widens/breathes the heart lobes organically
        const pulseScale = 1 + Math.sin(heartPulse) * 0.018;
        const hZ = side * VINE_HEART_DELTA_Z[i - 1] * pulseScale;
        // Slight subtle forward tilt (+Z) on bones 1..4 so the heart frames cleanly above his head
        const hY = i <= 4 ? -side * 2.2 : i >= 12 ? side * 0.6 : 0;
        bx = bx * (1 - heartBlend);
        by = by + (hY - by) * heartBlend;
        bz = bz + (hZ - bz) * heartBlend;
      }

      addBoneRot(rig, `${prefix}${i}_BndJ`, bx, by, bz);
    }
  }

  // 8. Optional raw FK overrides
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

  // 9. Solve 2-Bone Analytical Leg IK for all 4 legs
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

/* ---------- Catmull-Rom Clip Evaluator & Pose Blender (with Facial Expr) ---------- */

const EXPR_KEYS: ReadonlyArray<keyof FaceExpr> = [
  "mouthOpen",
  "smile",
  "blinkL",
  "blinkR",
  "happyEye",
  "brow",
  "pupil",
];

export function zeroDelta(): NormalizedChannelDelta {
  return { rot: [0, 0, 0], pos: [0, 0, 0], scale: [1, 1, 1] };
}

export function normalizeDelta(delta?: RigChannelDelta | null): NormalizedChannelDelta {
  const out: NormalizedChannelDelta = {
    rot: delta?.rot ? [delta.rot[0] ?? 0, delta.rot[1] ?? 0, delta.rot[2] ?? 0] : [0, 0, 0],
    pos: delta?.pos ? [delta.pos[0] ?? 0, delta.pos[1] ?? 0, delta.pos[2] ?? 0] : [0, 0, 0],
    scale: delta?.scale ? [delta.scale[0] ?? 1, delta.scale[1] ?? 1, delta.scale[2] ?? 1] : [1, 1, 1],
  };
  if (delta?.expr) {
    out.expr = { ...defaultFaceExpr(), ...delta.expr };
  }
  return out;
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

function interpExpr(
  e0: FaceExpr | undefined,
  e1: FaceExpr | undefined,
  e2: FaceExpr | undefined,
  e3: FaceExpr | undefined,
  t: number,
  useCatmull: boolean,
): FaceExpr | undefined {
  if (!e1 && !e2) return undefined;
  const def = defaultFaceExpr();
  const a1: FaceExpr = e1 ? { ...def, ...e1 } : def;
  const a2: FaceExpr = e2 ? { ...def, ...e2 } : def;
  const res = defaultFaceExpr();
  if (useCatmull && e0 && e3) {
    const a0: FaceExpr = { ...def, ...e0 };
    const a3: FaceExpr = { ...def, ...e3 };
    for (let i = 0; i < EXPR_KEYS.length; i++) {
      const k = EXPR_KEYS[i];
      res[k] = catmullRom1(a0[k], a1[k], a2[k], a3[k], t);
    }
  } else {
    for (let i = 0; i < EXPR_KEYS.length; i++) {
      const k = EXPR_KEYS[i];
      res[k] = a1[k] + (a2[k] - a1[k]) * t;
    }
  }
  return res;
}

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
    const out: NormalizedChannelDelta = {
      rot: catmullRom3(p0.rot, a.rot, b.rot, p3.rot, t),
      pos: catmullRom3(p0.pos, a.pos, b.pos, p3.pos, t),
      scale: catmullRom3(p0.scale, a.scale, b.scale, p3.scale, t),
    };
    const expr = interpExpr(p0.expr, a.expr, b.expr, p3.expr, t, true);
    if (expr) out.expr = expr;
    return out;
  }

  const u = interp === "smooth" ? smoothstep01(t) : t;
  const out: NormalizedChannelDelta = {
    rot: lerp3(a.rot, b.rot, u),
    pos: lerp3(a.pos, b.pos, u),
    scale: lerp3(a.scale, b.scale, u),
  };
  const expr = interpExpr(undefined, a.expr, b.expr, undefined, u, false);
  if (expr) out.expr = expr;
  return out;
}

export function evaluateRigClipAtFrame(clip: RigClip, frameFloat: number): Record<string, NormalizedChannelDelta> {
  const rigPose: Record<string, NormalizedChannelDelta> = {};
  for (let i = 0; i < RIG_CONTROLS.length; i++) {
    const ctrl = RIG_CONTROLS[i];
    rigPose[ctrl.id] = evaluateChannelAtFrame(clip, ctrl.id, frameFloat);
  }
  return rigPose;
}

/** Smoothly blend two evaluated IK + Facial poses (`alpha = 0` -> poseA, `alpha = 1` -> poseB). */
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
    const blended: NormalizedChannelDelta = {
      pos: lerp3(a.pos, b.pos, t),
      rot: lerp3(a.rot, b.rot, t),
      scale: lerp3(a.scale, b.scale, t),
    };
    if (a.expr || b.expr) {
      blended.expr = lerpFaceExpr(a.expr ?? defaultFaceExpr(), b.expr ?? defaultFaceExpr(), t);
    }
    out[id] = blended;
  }
  return out;
}

/* ---------- Exact Saved BulbaRig PRESET_CLIPS (with 60-Bone Facial Acting!) ---------- */

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Exact ground travel per single 30-frame 4-beat leg cycle in native Maya units. */
export const WALK_STRIDE_MAYA_PER_CYCLE = (2 * 0.107) / (1 - 0.32);

/**
 * 90-frame (3.0s @ 30fps) 4-beat quadruped walk with living facial acting:
 *  - Legs execute 3 seamless 30-frame lateral-sequence walk cycles (BL -> FL -> BR -> FR)
 *  - F00..28: Curious gentle smile, slowly looking LEFT
 *  - F29..58: Smoothly looks around to the RIGHT
 *  - F59..89: Turns to look right AT YOU with a cute head tilt, soft blink, and warm happy :D smile!
 */
function buildSmooth90FrameCuteWalkClip(): RigClip {
  const stepFrames = 30;
  const cycles = 3;
  const frameCount = stepFrames * cycles; // 90 frames @ 30fps = 3.0s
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

  const bell = (f: number, c: number, w: number) => {
    let d = Math.abs(f - c);
    d = Math.min(d, frameCount - d);
    return Math.exp(-0.5 * (d / w) * (d / w));
  };

  const keyframes: Record<number, RigPose> = {};

  for (let f = 0; f < frameCount; f++) {
    const t = (f % stepFrames) / stepFrames;
    const tau = Math.PI * 2 * t;
    const tStory = f / frameCount;
    const storyTau = Math.PI * 2 * tStory;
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

    const lookLeft = bell(f, 16, 11);
    const lookRight = bell(f, 44, 11);
    const lookAtYou = bell(f, 75, 11);

    const headLookYaw = 17 * lookLeft - 17 * lookRight;
    const headCuteTilt = 7.5 * lookAtYou + 3 * lookLeft - 3 * lookRight;
    const headLookPitch = -6.5 * lookAtYou - 2 * lookLeft - 1.5 * lookRight;

    frameData.chest = {
      rot: [
        r1(-1.4 * Math.sin(2 * tau)),
        r1(-3.0 * Math.cos(tau) + headLookYaw * 0.25),
        r1(-1.8 * Math.sin(tau)),
      ],
    };

    frameData.head = {
      rot: [
        r1(-2.5 + 3.0 * Math.sin(2 * tau - 0.55) + headLookPitch),
        r1(-1.5 * Math.cos(tau - 0.3) + headLookYaw),
        r1(-1.2 * Math.sin(tau) + headCuteTilt),
      ],
    };

    const eyeYaw = 9.0 * lookLeft - 9.0 * lookRight;
    const eyePitch = -3.5 * lookAtYou + 1.5 * Math.sin(storyTau);
    frameData.eyes = { rot: [r1(eyePitch), r1(eyeYaw), 0] };

    const cuteBlink = bell(f, 70, 2.2);
    const casualBlink = bell(f, 30, 1.6);
    const blinkAmt = Math.min(0.94, cuteBlink * 0.94 + casualBlink * 0.85);

    const cuteSmilePeak = bell(f, 78, 7.5);
    const mouthOpen = 0.08 + 0.07 * (lookLeft + lookRight) + 0.42 * cuteSmilePeak * (1 - 0.5 * cuteBlink);
    const smile = 0.38 + 0.18 * (lookLeft + lookRight) + 0.56 * cuteSmilePeak;
    const happyEye = 0.12 + 0.65 * cuteSmilePeak + 0.22 * cuteBlink;
    const brow = -0.15 * (lookLeft + lookRight) - 0.28 * cuteSmilePeak;
    const pupil = 1.04 + 0.20 * lookAtYou;

    frameData.jaw = { rot: [r1(mouthOpen * 34), 0, 0] };
    frameData.face = {
      expr: {
        mouthOpen: r3(mouthOpen),
        smile: r3(Math.min(1, smile)),
        blinkL: r3(blinkAmt),
        blinkR: r3(blinkAmt),
        happyEye: r3(Math.min(1, happyEye)),
        brow: r3(brow),
        pupil: r3(pupil),
      },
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

    const earBounce = -4.0 * Math.sin(2 * tau - 0.8) - 6.0 * cuteSmilePeak;
    frameData.earL = { rot: [r1(earBounce - 5 * lookLeft), 0, r1(2.5 * Math.sin(tau) + 6 * cuteSmilePeak)] };
    frameData.earR = { rot: [r1(earBounce - 5 * lookRight), 0, r1(2.5 * Math.sin(tau) - 6 * cuteSmilePeak)] };

    frameData.vineL1 = { rot: [0, r1(44 + 10 * Math.sin(tau)), r1(58 + 12 * Math.sin(tau - 0.15) + 8 * cuteSmilePeak)] };
    frameData.vineL2 = { rot: [0, r1(-26 + 18 * Math.sin(tau - 1.15)), r1(-116 + 20 * Math.sin(tau - 1.25))] };
    frameData.vineL3 = { rot: [0, r1(28 + 24 * Math.sin(tau - 2.3)), r1(118 + 26 * Math.sin(tau - 2.35) + 12 * cuteSmilePeak)] };

    const tauR = tau + Math.PI;
    frameData.vineR1 = { rot: [0, r1(-44 - 10 * Math.sin(tauR)), r1(-58 - 12 * Math.sin(tauR - 0.15) - 8 * cuteSmilePeak)] };
    frameData.vineR2 = { rot: [0, r1(26 - 18 * Math.sin(tauR - 1.15)), r1(116 - 20 * Math.sin(tauR - 1.25))] };
    frameData.vineR3 = { rot: [0, r1(-28 - 24 * Math.sin(tauR - 2.3)), r1(-118 - 26 * Math.sin(tauR - 2.35) - 12 * cuteSmilePeak)] };

    keyframes[f] = frameData;
  }

  return {
    name: "4-Leg Walk + Cute Look-Around (90f)",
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
  const cycleFrames = 20;
  const cycleCount = 12;
  const frameCount = cycleFrames * cycleCount;
  const lateralAmp = 0.84;

  const PAW_REST: Record<LegChainId, [number, number]> = {
    pawFL: [0.3893, 0.3942],
    pawFR: [-0.3893, 0.3942],
    pawBL: [0.3885, -0.4313],
    pawBR: [-0.3885, -0.4313],
  };

  const groundedAirCurve = (s2: number) => {
    const t = Math.max(0, (s2 - 0.16) / 0.84);
    const s = t * t * (3 - 2 * t);
    return Math.pow(s, 0.78);
  };

  const evalWeightedLeapPaw = (
    pawKey: LegChainId,
    theta: number,
    phaseLag: number,
    stride: number,
    lift: number,
    isFront: boolean,
    bodyYawRad: number,
    impactSquash: number,
  ) => {
    const [rx, rz] = PAW_REST[pawKey];
    const side = rx >= 0 ? 1 : -1;
    const th = theta - phaseLag;
    const s = Math.sin(th);
    const c = Math.cos(th);
    const air = groundedAirCurve(s * s);
    const flatC = Math.sign(c) * Math.pow(Math.abs(c), 0.74);
    const pawCenterX = lateralAmp * flatC;
    const splayX = side * 0.032 * impactSquash;
    const localDz = isFront
      ? stride * (2 * air - 1) - 0.035 * Math.sin(2 * th)
      : -stride * (2 * air - 1) + 0.035 * Math.sin(2 * th);
    const dy = lift * air;
    const pitch = isFront
      ? 24 * air - 12 * Math.sin(2 * th) * air
      : 28 * air + 10 * Math.sin(2 * th) * air;

    const cosY = Math.cos(bodyYawRad);
    const sinY = Math.sin(bodyYawRad);
    const locX = rx + splayX;
    const locZ = rz + localDz;
    const worldX = pawCenterX + locX * cosY + locZ * sinY;
    const worldZ = -locX * sinY + locZ * cosY;

    return { dx: worldX - rx, dy, dz: worldZ - rz, pitch };
  };

  const keyframes: Record<number, RigPose> = {};

  for (let f = 0; f < frameCount; f++) {
    const cycleIdx = Math.floor(f / cycleFrames);
    const localF = f % cycleFrames;
    const theta = (Math.PI * 2 * localF) / cycleFrames;
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const s2 = Math.sin(2 * theta);
    const air = groundedAirCurve(s * s);
    const landWeight = Math.pow(Math.abs(c), 2.8);

    const bodyX = lateralAmp * Math.sign(c) * Math.pow(Math.abs(c), 0.74);
    const bodyY = 0.44 * air - 0.155 * landWeight;
    const bodyZ = 0.07 * air - 0.045 * landWeight;
    const bodyPitch = -19 * s2 * (0.45 + 0.55 * air) + 8 * landWeight;
    const bodyYaw = -26 * s;
    const bodyRoll = 13 * s;
    const squash = 0.065 * air - 0.105 * landWeight;
    const bodyYawRad = (bodyYaw * Math.PI) / 180;

    const fl = evalWeightedLeapPaw("pawFL", theta, -0.10, 0.14, 0.35, true, bodyYawRad, landWeight);
    const fr = evalWeightedLeapPaw("pawFR", theta, -0.06, 0.14, 0.35, true, bodyYawRad, landWeight);
    const bl = evalWeightedLeapPaw("pawBL", theta, 0.10, 0.13, 0.32, false, bodyYawRad, landWeight);
    const br = evalWeightedLeapPaw("pawBR", theta, 0.14, 0.13, 0.32, false, bodyYawRad, landWeight);

    const headLead = -12 * Math.sin(theta + 0.42);
    const chestPitch = -bodyPitch * 0.3 + 5 * landWeight;
    const headPitch = -bodyPitch * 0.55 - 2 + 9 * landWeight;
    const earSweep = -10 - 20 * air + 14 * landWeight;
    const bulbPitch = 12 * Math.sin(2 * theta - 0.75) + 8 * landWeight;
    const bulbLagRoll = -12 * Math.sin(theta - 0.42);
    const bulbStretch = 1 + squash * 1.85;
    const bulbWide = 1 - squash * 1.45;

    const isWinkCycle = cycleIdx === 2 || cycleIdx === 8;
    const isJoyCycle = cycleIdx === 3 || cycleIdx === 9;
    const isWhoaCycle = cycleIdx === 4 || cycleIdx === 10;
    const isFierceCycle = cycleIdx === 5 || cycleIdx === 11;

    const mouthOpen = 0.12 * landWeight + (isFierceCycle ? 0.84 : isJoyCycle ? 0.86 : isWhoaCycle ? 0.78 : 0.66) * air;
    const smile = -0.28 * landWeight + (isFierceCycle ? -0.58 : isWhoaCycle ? -0.10 : isJoyCycle ? 1.0 : 0.92) * air;
    const blinkL = 0.84 * landWeight + (isWinkCycle ? 0.90 * air : isJoyCycle ? 0.52 * air : 0.06 * air);
    const blinkR = 0.84 * landWeight + (isJoyCycle ? 0.52 * air : isFierceCycle ? 0.16 * air : 0.06 * air);
    const happyEye = 0.74 * landWeight + (isFierceCycle ? 0.14 : isWhoaCycle ? 0.0 : isJoyCycle ? 0.95 : 0.68) * air;
    const brow = 0.60 * landWeight + (isFierceCycle ? 0.92 : isWhoaCycle ? -0.88 : -0.26) * air;
    const pupil = 0.84 * landWeight + (isFierceCycle ? 0.78 : isWhoaCycle ? 0.72 : 1.24) * air;

    const eyeYaw = -8.5 * Math.sin(theta + 0.35);
    const eyePitch = -4.5 * Math.sin(2 * theta) + 4 * landWeight;

    const vineTrail = 16 * Math.sin(theta - 0.35);
    const vineL1Y = 50 + 8 * Math.sin(2 * theta - 0.3) + vineTrail * 0.55;
    const vineL1Z = 58 + 16 * Math.sin(2 * theta - 0.7) - 6 * Math.sin(theta - 0.3) - 10 * landWeight;
    const vineL2Y = -24 + 14 * Math.sin(2 * theta - 1.1) + vineTrail * 0.95;
    const vineL2Z = -114 + 22 * Math.sin(2 * theta - 1.5);
    const vineL3Y = 26 + 18 * Math.sin(2 * theta - 2.0) + vineTrail * 1.25;
    const vineL3Z = 116 + 24 * Math.sin(2 * theta - 2.3);

    const vineR1Y = -50 - 8 * Math.sin(2 * theta + 0.2) + vineTrail * 0.55;
    const vineR1Z = -58 - 16 * Math.sin(2 * theta - 0.4) - 6 * Math.sin(theta - 0.3) + 10 * landWeight;
    const vineR2Y = 24 - 14 * Math.sin(2 * theta - 0.8) + vineTrail * 0.95;
    const vineR2Z = 114 - 22 * Math.sin(2 * theta - 1.2);
    const vineR3Y = -26 - 18 * Math.sin(2 * theta - 1.7) + vineTrail * 1.25;
    const vineR3Z = -116 - 24 * Math.sin(2 * theta - 2.0);

    keyframes[f] = {
      body: {
        pos: [r3(bodyX), r3(bodyY), r3(bodyZ)],
        rot: [r1(bodyPitch), r1(bodyYaw), r1(bodyRoll)],
        scale: [r3(1 - squash * 0.85), r3(1 + squash), r3(1 - squash * 0.65)],
      },
      chest: { rot: [r1(chestPitch), r1(headLead * 0.35), r1(-bodyRoll * 0.25)] },
      head: { rot: [r1(headPitch), r1(headLead * 0.75), r1(-bodyRoll * 0.5)] },
      jaw: { rot: [r1(mouthOpen * 38), 0, 0] },
      face: {
        expr: {
          mouthOpen: r3(mouthOpen),
          smile: r3(smile),
          blinkL: r3(blinkL),
          blinkR: r3(blinkR),
          happyEye: r3(happyEye),
          brow: r3(brow),
          pupil: r3(pupil),
        },
      },
      eyes: { rot: [r1(eyePitch), r1(eyeYaw), 0] },
      earL: { rot: [r1(earSweep), 0, r1(-6 - earSweep * 0.22 + bulbLagRoll * 0.3)] },
      earR: { rot: [r1(earSweep), 0, r1(6 + earSweep * 0.22 + bulbLagRoll * 0.3)] },
      bulb: { rot: [r1(bulbPitch), r1(-headLead * 0.3), r1(bulbLagRoll)], scale: [r3(bulbWide), r3(bulbStretch), r3(bulbWide)] },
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
    name: "Left-Right Expressive Leap (20s / 240f)",
    fps,
    frameCount,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    trackSpeed: 3.0,
    keyframes,
  };
}

export const PRESET_CLIPS: Record<
  "walk" | "idle" | "rapidLeap" | "jump" | "vineWhip" | "roar" | "rest",
  RigClip
> = {
  walk: buildSmooth90FrameCuteWalkClip(),
  rapidLeap: buildRapidLeapingRun20sClip(),
  idle: {
    name: "Idle Breathe + Blink & Smile (60f)",
    fps: 24,
    frameCount: 60,
    interpolation: "smooth",
    loop: true,
    showVines: true,
    keyframes: {
      0: {
        body: { pos: [0, -0.015, 0], rot: [0, 0, 0] },
        chest: { rot: [0, 0, 0] },
        head: { rot: [1, 0, 0] },
        jaw: { rot: [4, 0, 0] },
        eyes: { rot: [0, 0, 0] },
        face: { expr: { mouthOpen: 0.12, smile: 0.45, blinkL: 0, blinkR: 0, happyEye: 0.18, brow: -0.1, pupil: 1.05 } },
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
      15: {
        body: { pos: [0, 0.012, 0], rot: [-2.5, 1.5, 0] },
        chest: { rot: [-2, 2.5, 0] },
        head: { rot: [-3, 12, 3] },
        eyes: { rot: [-1, 8, 0] },
        face: { expr: { mouthOpen: 0.22, smile: 0.58, blinkL: 0.04, blinkR: 0.04, happyEye: 0.24, brow: -0.18, pupil: 1.08 } },
        bulb: { rot: [-4, 0, 2], scale: [1.03, 1.04, 1.03] },
        earL: { rot: [-10, 0, 6] },
        vineL1: { rot: [0, 52, 66] },
        vineL2: { rot: [0, -38, -128] },
        vineL3: { rot: [0, 44, 132] },
        vineR1: { rot: [0, -34, -46] },
        vineR2: { rot: [0, 14, 98] },
        vineR3: { rot: [0, -14, -98] },
      },
      26: {
        head: { rot: [1, 2, 2] },
        eyes: { rot: [0, 1, 0] },
        face: { expr: { mouthOpen: 0.14, smile: 0.55, blinkL: 0.05, blinkR: 0.05, happyEye: 0.25, brow: -0.1, pupil: 1.08 } },
      },
      29: {
        face: { expr: { mouthOpen: 0.10, smile: 0.65, blinkL: 0.92, blinkR: 0.92, happyEye: 0.65, brow: -0.15, pupil: 1.12 } },
      },
      33: {
        body: { pos: [0, -0.030, 0], rot: [2, -1, 0] },
        chest: { rot: [2, -2, 0] },
        head: { rot: [2, -11, -3] },
        eyes: { rot: [1, -8, 0] },
        face: { expr: { mouthOpen: 0.20, smile: 0.55, blinkL: 0.05, blinkR: 0.05, happyEye: 0.22, brow: -0.15, pupil: 1.08 } },
        bulb: { rot: [3.5, 0, -2], scale: [1.02, 0.96, 1.02] },
        earL: { rot: [0, 0, 0] },
        earR: { rot: [-10, 0, -7] },
        vineL1: { rot: [0, 34, 46] },
        vineL2: { rot: [0, -14, -98] },
        vineL3: { rot: [0, 14, 98] },
        vineR1: { rot: [0, -52, -66] },
        vineR2: { rot: [0, 38, 128] },
        vineR3: { rot: [0, -44, -132] },
      },
      48: {
        body: { pos: [0, 0.008, 0], rot: [-1.5, 0, 0] },
        head: { rot: [-5, 0, 6] },
        eyes: { rot: [-3, 0, 0] },
        jaw: { rot: [20, 0, 0] },
        face: { expr: { mouthOpen: 0.56, smile: 0.95, blinkL: 0.10, blinkR: 0.10, happyEye: 0.72, brow: -0.28, pupil: 1.22 } },
        earL: { rot: [-8, 0, 8] },
        earR: { rot: [-8, 0, -8] },
      },
    },
  },
  jump: {
    name: "Hop / Jump + Joy & Impact (30f)",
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
        head: { rot: [-3, 0, 0] },
        jaw: { rot: [4, 0, 0] },
        eyes: { rot: [-4, 0, 0] },
        face: { expr: { mouthOpen: 0.15, smile: 0.55, blinkL: 0, blinkR: 0, happyEye: 0.2, brow: -0.2, pupil: 1.08 } },
        bulb: { rot: [0, 0, 0], scale: [1, 1, 1] },
      },
      7: {
        body: { pos: [0, -0.145, -0.04], rot: [8, 0, 0], scale: [1.08, 0.88, 1.07] },
        chest: { rot: [6, 0, 0] },
        head: { rot: [-14, 0, 0] },
        eyes: { rot: [-6, 0, 0] },
        face: { expr: { mouthOpen: 0.10, smile: -0.35, blinkL: 0.75, blinkR: 0.75, happyEye: 0.65, brow: 0.7, pupil: 0.84 } },
        earL: { rot: [-16, 0, -10] },
        earR: { rot: [-16, 0, 10] },
        bulb: { rot: [8, 0, 0], scale: [1.14, 0.82, 1.14] },
        pawFL: { pos: [0.02, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [-0.02, 0, 0], rot: [0, 0, 0] },
        pawBL: { pos: [0.02, 0, 0], rot: [0, 0, 0] },
        pawBR: { pos: [-0.02, 0, 0], rot: [0, 0, 0] },
      },
      15: {
        body: { pos: [0, 0.44, 0.05], rot: [-12, 0, 0], scale: [0.94, 1.07, 0.96] },
        chest: { rot: [-6, 0, 0] },
        head: { rot: [6, 0, 0] },
        jaw: { rot: [32, 0, 0] },
        eyes: { rot: [3, 0, 0] },
        face: { expr: { mouthOpen: 0.82, smile: 1.0, blinkL: 0.42, blinkR: 0.42, happyEye: 0.92, brow: -0.35, pupil: 1.24 } },
        earL: { rot: [-24, 0, -12] },
        earR: { rot: [-24, 0, 12] },
        bulb: { rot: [-10, 0, 0], scale: [0.9, 1.14, 0.9] },
        pawFL: { pos: [0, 0.36, 0.12], rot: [24, 0, 0] },
        pawFR: { pos: [0, 0.36, 0.12], rot: [24, 0, 0] },
        pawBL: { pos: [0, 0.32, -0.14], rot: [32, 0, 0] },
        pawBR: { pos: [0, 0.32, -0.14], rot: [32, 0, 0] },
      },
      23: {
        body: { pos: [0, -0.155, 0.03], rot: [10, 0, 0], scale: [1.11, 0.84, 1.09] },
        chest: { rot: [8, 0, 0] },
        head: { rot: [-10, 0, 0] },
        jaw: { rot: [4, 0, 0] },
        eyes: { rot: [4, 0, 0] },
        face: { expr: { mouthOpen: 0.14, smile: -0.40, blinkL: 0.88, blinkR: 0.88, happyEye: 0.80, brow: 0.65, pupil: 0.82 } },
        earL: { rot: [12, 0, 8] },
        earR: { rot: [12, 0, -8] },
        bulb: { rot: [12, 0, 0], scale: [1.16, 0.80, 1.16] },
        pawFL: { pos: [0.03, 0, 0], rot: [0, 0, 0] },
        pawFR: { pos: [-0.03, 0, 0], rot: [0, 0, 0] },
        pawBL: { pos: [0.03, 0, 0], rot: [0, 0, 0] },
        pawBR: { pos: [-0.03, 0, 0], rot: [0, 0, 0] },
      },
    },
  },
  vineWhip: {
    name: "Vine Whip + Fierce & Wink (30f)",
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
        eyes: { rot: [0, 0, 0] },
        face: { expr: { mouthOpen: 0.18, smile: -0.15, blinkL: 0.08, blinkR: 0.08, happyEye: 0.1, brow: 0.45, pupil: 0.92 } },
        vineL1: { rot: [0, 48, 60] },
        vineL2: { rot: [0, -32, -110] },
        vineL3: { rot: [0, 34, 110] },
        vineR1: { rot: [0, -48, -60] },
        vineR2: { rot: [0, 32, 110] },
        vineR3: { rot: [0, -34, -110] },
      },
      8: {
        body: { pos: [0, -0.09, -0.05], rot: [-6, 10, 0] },
        chest: { rot: [-8, 10, 0] },
        head: { rot: [4, -10, 0] },
        jaw: { rot: [28, 0, 0] },
        eyes: { rot: [0, -6, 0] },
        face: { expr: { mouthOpen: 0.65, smile: -0.65, blinkL: 0.18, blinkR: 0.18, happyEye: 0.15, brow: 0.92, pupil: 0.78 } },
        bulb: { rot: [-12, 0, 0], scale: [1.06, 0.92, 1.06] },
        vineL1: { rot: [0, 72, 76] },
        vineL2: { rot: [0, -24, -124] },
        vineL3: { rot: [0, -42, 85] },
        vineR1: { rot: [0, -72, -76] },
        vineR2: { rot: [0, 24, 124] },
        vineR3: { rot: [0, 42, -85] },
      },
      16: {
        body: { pos: [0, -0.04, 0.07], rot: [8, -8, 0] },
        chest: { rot: [10, -8, 0] },
        head: { rot: [-8, 8, 0] },
        jaw: { rot: [36, 0, 0] },
        eyes: { rot: [0, 5, 0] },
        face: { expr: { mouthOpen: 0.88, smile: -0.75, blinkL: 0.15, blinkR: 0.15, happyEye: 0.18, brow: 1.0, pupil: 0.74 } },
        bulb: { rot: [12, 0, 0], scale: [0.95, 1.08, 0.95] },
        vineL1: { rot: [0, -52, 42] },
        vineL2: { rot: [0, -45, -76] },
        vineL3: { rot: [0, 68, 65] },
        vineR1: { rot: [0, 52, -42] },
        vineR2: { rot: [0, 45, 76] },
        vineR3: { rot: [0, -68, -65] },
      },
      23: {
        body: { pos: [0, 0, 0.01], rot: [2, 0, 0] },
        head: { rot: [-3, 0, 5] },
        jaw: { rot: [14, 0, 0] },
        eyes: { rot: [0, 0, 0] },
        face: { expr: { mouthOpen: 0.38, smile: 0.88, blinkL: 0.90, blinkR: 0.06, happyEye: 0.62, brow: -0.18, pupil: 1.15 } },
        vineL1: { rot: [0, 28, 56] },
        vineL2: { rot: [0, -56, -108] },
        vineL3: { rot: [0, 62, 108] },
        vineR1: { rot: [0, -28, -56] },
        vineR2: { rot: [0, 56, 108] },
        vineR3: { rot: [0, -62, -108] },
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
        eyes: { rot: [0, 0, 0] },
        face: { expr: { mouthOpen: 0.05, smile: -0.1, blinkL: 0, blinkR: 0, happyEye: 0.05, brow: 0.35, pupil: 0.92 } },
      },
      7: {
        body: { pos: [0, -0.10, -0.02], rot: [7, 0, 0], scale: [1.06, 0.91, 1.05] },
        chest: { rot: [8, 0, 0] },
        head: { rot: [12, 0, 0] },
        eyes: { rot: [3, 0, 0] },
        face: { expr: { mouthOpen: 0.08, smile: -0.45, blinkL: 0.78, blinkR: 0.78, happyEye: 0.62, brow: 0.88, pupil: 0.78 } },
        earL: { rot: [-14, 0, -12] },
        earR: { rot: [-14, 0, 12] },
        bulb: { scale: [1.09, 0.88, 1.09] },
      },
      15: {
        body: { pos: [0, 0.04, -0.02], rot: [-10, 0, 0], scale: [0.96, 1.06, 0.98] },
        chest: { rot: [-12, 0, 0] },
        head: { rot: [-24, 0, 0] },
        jaw: { rot: [42, 0, 0] },
        eyes: { rot: [-4, 0, 0] },
        face: { expr: { mouthOpen: 1.0, smile: -0.72, blinkL: 0.12, blinkR: 0.12, happyEye: 0.15, brow: 1.0, pupil: 0.72 } },
        earL: { rot: [-26, 0, -18] },
        earR: { rot: [-26, 0, 18] },
        bulb: { rot: [-10, 0, 0], scale: [1.14, 1.12, 1.14] },
        pawFL: { pos: [0, 0.09, 0.05], rot: [14, 0, 0] },
        pawFR: { pos: [0, 0.09, 0.05], rot: [14, 0, 0] },
      },
      22: {
        body: { pos: [0, -0.05, 0], rot: [-4, 0, 0] },
        head: { rot: [-12, -5, 4] },
        jaw: { rot: [22, 0, 0] },
        eyes: { rot: [0, 3, 0] },
        face: { expr: { mouthOpen: 0.45, smile: 0.72, blinkL: 0.55, blinkR: 0.55, happyEye: 0.55, brow: 0.15, pupil: 1.08 } },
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
    keyframes: {
      0: {
        face: { expr: { mouthOpen: 0, smile: 0.1, blinkL: 0, blinkR: 0, happyEye: 0, brow: 0, pupil: 1 } },
      },
    },
  },
};
