// Bulbasaur: 147-bone Pokémon character driven by the Aphrodite // Bulbasaur IK + 60-Bone Facial Rig engine
// (2-Bone Analytical Leg IK + 60-bone Facial Expression Engine + 3-zone Gaussian cat-tail S-curve vines).
//
// Current choreography:
//  1. Starts back in the scene and walks smoothly forward toward the viewer using BulbaRig's exact
//     `4-Leg Walk + Cute Look-Around (90f)` cycle — looking curiously Left -> Right -> locking onto YOU
//     with a cute head tilt, soft blink, and warm happy smile (zero foot-skating, 3 grounded paws).
//  2. Both green vines stay clearly visible swaying gracefully behind his bulb while walking, while any
//     held flower, pair of flowers, or wrapped bouquet stays completely hidden behind his back (spoiler-proof
//     even while the user orbits left/right/up/down).
//  3. On arrival, smoothly blends into `Idle Breathe + Blink & Smile (60f)`:
//       - With 1 flower, 2 flowers, or a bouquet: his vines sweep around his flanks to reveal & present the gift
//         with a delighted Happy/Joy :D smile and playful cheeky wink!
//       - With no held flower (e.g. "Bulbasaur in love with a vine heart"): both green vines smoothly rise UP
//         and arch into a symmetrical green Vine Heart (`♡`) right above his bulb with a loving Happy/Joy smile!
//  4. On tap (`poke()`): suppresses pink hearts (returns -1), pops a burst of 3D painted botanical green Razor
//     Leaves fluttering upward around him, and plays a joyful stretch-proof BulbaRig hop/bounce reaction!
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Move } from "@/lib/flower-spec";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";
import {
  FACE_PRESETS,
  PRESET_CLIPS,
  WALK_STRIDE_MAYA_PER_CYCLE,
  applyRigPose,
  blendRigPoses,
  defaultFaceExpr,
  evaluateRigClipAtFrame,
  initBulbaIkRig,
  lerpFaceExpr,
  type BulbaIkRig,
  type NormalizedChannelDelta,
  type Vec3Tuple,
} from "./bulbasaur-ik";

const MODEL_URL = "/models/bulbasaur.v2.glb";
/** Stocky hero height in scene units (WALL-E 0.78, Jirachi 0.88, Snowman 0.90, EVE 1.00). */
export const BULBASAUR_HEIGHT = 0.68;
/** Ground footprint clearance radius for staging & obstacle avoidance. */
export const BULBASAUR_ROOM = 0.30;

/* ---------- Shared Model Template & Painted Botanical Leaf Assets ---------- */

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

let sharedLeafGeo: THREE.BufferGeometry | null = null;
let sharedLeafMat: THREE.MeshStandardMaterial | null = null;

/** High-detail painted botanical green Razor-Leaf texture + cupped 3D leaf geometry (cached & shared). */
function getLeafAssets(): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  if (!sharedLeafGeo) {
    const geo = new THREE.PlaneGeometry(0.105, 0.17, 3, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 0.0525;
      const v = (y + 0.085) / 0.17;
      const arch = Math.sin(v * Math.PI) * 0.016;
      const cup = (1 - Math.abs(u)) * -0.009 * Math.sin(v * Math.PI);
      pos.setZ(i, arch + cup);
    }
    geo.computeVertexNormals();
    sharedLeafGeo = geo;
  }

  if (!sharedLeafMat) {
    let map: THREE.CanvasTexture | null = null;
    if (typeof document !== "undefined") {
      const s = 256;
      const cv = document.createElement("canvas");
      cv.width = s;
      cv.height = s;
      const g = cv.getContext("2d");
      if (g) {
        g.clearRect(0, 0, s, s);
        const cx = s * 0.5;
        g.save();
        g.beginPath();
        g.moveTo(cx, s * 0.94);
        g.bezierCurveTo(s * 0.74, s * 0.80, s * 0.88, s * 0.56, s * 0.78, s * 0.34);
        g.quadraticCurveTo(s * 0.70, s * 0.18, cx, s * 0.04);
        g.quadraticCurveTo(s * 0.30, s * 0.18, s * 0.22, s * 0.34);
        g.bezierCurveTo(s * 0.12, s * 0.56, s * 0.26, s * 0.80, cx, s * 0.94);
        g.closePath();

        const fill = g.createLinearGradient(0, s * 0.95, 0, s * 0.04);
        fill.addColorStop(0.0, "#246e34");
        fill.addColorStop(0.32, "#3ea044");
        fill.addColorStop(0.70, "#66c84d");
        fill.addColorStop(1.0, "#9ae65e");
        g.fillStyle = fill;
        g.fill();

        g.clip();
        const halfShade = g.createLinearGradient(s * 0.15, 0, s * 0.85, 0);
        halfShade.addColorStop(0, "rgba(18, 62, 26, 0.28)");
        halfShade.addColorStop(0.48, "rgba(18, 62, 26, 0.08)");
        halfShade.addColorStop(0.52, "rgba(218, 255, 148, 0.18)");
        halfShade.addColorStop(1, "rgba(255, 255, 220, 0.06)");
        g.fillStyle = halfShade;
        g.fillRect(0, 0, s, s);

        g.strokeStyle = "rgba(188, 245, 138, 0.55)";
        g.lineCap = "round";
        for (let k = 0; k < 7; k++) {
          const f = 0.18 + k * 0.105;
          const y0 = s * (1 - f);
          const span = Math.sin(f * Math.PI) * s * 0.31;
          const lift = s * 0.085;
          g.lineWidth = Math.max(1.2, 3.0 - k * 0.24);
          for (const side of [-1, 1]) {
            g.beginPath();
            g.moveTo(cx, y0);
            g.quadraticCurveTo(cx + side * span * 0.55, y0 - lift * 0.42, cx + side * span, y0 - lift);
            g.stroke();
          }
        }

        g.strokeStyle = "rgba(214, 255, 162, 0.82)";
        g.lineWidth = 4.2;
        g.beginPath();
        g.moveTo(cx, s * 0.96);
        g.lineTo(cx, s * 0.08);
        g.stroke();

        g.strokeStyle = "rgba(24, 78, 32, 0.45)";
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(cx, s * 0.94);
        g.bezierCurveTo(s * 0.74, s * 0.80, s * 0.88, s * 0.56, s * 0.78, s * 0.34);
        g.quadraticCurveTo(s * 0.70, s * 0.18, cx, s * 0.04);
        g.quadraticCurveTo(s * 0.30, s * 0.18, s * 0.22, s * 0.34);
        g.bezierCurveTo(s * 0.12, s * 0.56, s * 0.26, s * 0.80, cx, s * 0.94);
        g.stroke();
        g.restore();

        map = new THREE.CanvasTexture(cv);
        map.colorSpace = THREE.SRGBColorSpace;
        map.needsUpdate = true;
      }
    }
    sharedLeafMat = new THREE.MeshStandardMaterial({
      map,
      color: map ? "#ffffff" : "#56bc4a",
      transparent: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      roughness: 0.46,
      metalness: 0.02,
    });
  }
  return { geo: sharedLeafGeo, mat: sharedLeafMat };
}

type LeafParticle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
  baseScale: number;
  flutterPhase: number;
};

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

function bell01(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-0.5 * d * d);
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
  /** Shorter walk-up distance when staged beside another character or inside a dense environment (meadow/pond/vase). */
  hasPartner?: boolean;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
};

type GiftMode = "heart" | "single" | "pair" | "bouquet";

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

  // When not holding flowers or a bouquet, Bulbasaur forms his signature green Vine Heart (`♡`) after walking up!
  const giftMode: GiftMode = props.bunch
    ? "bouquet"
    : props.flower && props.flower2
      ? "pair"
      : props.flower
        ? "single"
        : "heart";

  const slotL = new THREE.Group();
  const slotR = new THREE.Group();
  const slotBouquet = new THREE.Group();
  const leafBurstGroup = new THREE.Group();
  walker.add(slotL, slotR, slotBouquet, leafBurstGroup);

  if (props.flower) {
    const f1 = props.flower;
    f1.scale.setScalar(0.62);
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
    b.position.set(0, -props.bunch.tie * bScale, 0);
    b.rotation.set(0.20, 0, 0);
    slotBouquet.add(b);
  }

  slotL.visible = false;
  slotR.visible = false;
  slotBouquet.visible = false;

  // Botanical Razor-Leaf burst particles (popping up cleanly on tap — ZERO pink hearts!)
  const leaves: LeafParticle[] = [];
  let leafSeed = 17;
  const nextRand = () => {
    leafSeed = (leafSeed * 1664525 + 1013904223) >>> 0;
    return leafSeed / 4294967296;
  };

  function spawnLeafBurst(): void {
    const { geo, mat } = getLeafAssets();
    const count = 18;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / count) * Math.PI * 2 + (nextRand() - 0.5) * 0.42;
      const radius = 0.08 + nextRand() * 0.22;
      mesh.position.set(
        Math.cos(angle) * radius,
        0.34 + nextRand() * 0.24,
        Math.sin(angle) * radius,
      );
      mesh.rotation.set(nextRand() * Math.PI, nextRand() * Math.PI * 2, nextRand() * Math.PI);
      const baseScale = 0.72 + nextRand() * 0.55;
      mesh.scale.setScalar(0.01);
      leafBurstGroup.add(mesh);

      const radialSpeed = 0.42 + nextRand() * 0.62;
      const liftSpeed = 1.05 + nextRand() * 0.85;
      leaves.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * radialSpeed,
          liftSpeed,
          Math.sin(angle) * radialSpeed,
        ),
        rotVel: new THREE.Vector3(
          (nextRand() - 0.5) * 7.5,
          (nextRand() - 0.5) * 8.5,
          (nextRand() - 0.5) * 7.5,
        ),
        age: 0,
        life: 1.15 + nextRand() * 0.55,
        baseScale,
        flutterPhase: nextRand() * Math.PI * 2,
      });
    }
  }

  function stepLeaves(dt: number): void {
    if (!leaves.length || dt <= 0) return;
    for (let i = leaves.length - 1; i >= 0; i--) {
      const p = leaves[i];
      p.age += dt;
      if (p.age >= p.life) {
        leafBurstGroup.remove(p.mesh);
        leaves.splice(i, 1);
        continue;
      }
      const u = p.age / p.life;
      // Air drag + gentle gravity + leaf flutter
      const drag = Math.exp(-dt * 2.1);
      p.vel.x *= drag;
      p.vel.z *= drag;
      p.vel.y = p.vel.y * Math.exp(-dt * 1.1) - 1.75 * dt;

      const flutter = Math.sin(p.age * 9.5 + p.flutterPhase) * 0.16 * dt;
      p.mesh.position.x += p.vel.x * dt + flutter;
      p.mesh.position.y = Math.max(0.02, p.mesh.position.y + p.vel.y * dt);
      p.mesh.position.z += p.vel.z * dt;

      if (p.mesh.position.y <= 0.022) {
        p.vel.y = 0;
        p.vel.x *= 0.82;
        p.vel.z *= 0.82;
      }

      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;

      const popIn = Math.min(1, p.age / 0.11);
      const fadeOut = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1;
      p.mesh.scale.setScalar(Math.max(0.001, p.baseScale * easeOutBack(popIn) * fadeOut));
    }
  }

  let rig: BulbaIkRig | null = null;
  let modelScale = BULBASAUR_HEIGHT / 1.284;
  let dead = false;

  // Entrance, reveal & tap-hop state
  const walkDist = motion ? (props.hasPartner ? 0.48 : 0.74) : 0;
  const walkCyclesPerSec = 1.82;
  const arrivalBlendDur = 0.42;
  const revealDur = 1.05;
  const tapHopDur = 0.88;

  let startedAt: number | null = null;
  let lastT: number | null = null;
  let walkedDist = 0;
  let walkLegCycles = 0;
  let arrived = !motion || walkDist <= 0.001;
  let arrivedAge = motion ? 0 : 10;
  let stopWalkFrame = 78;
  let tapAge = -1; // >= 0 while playing BulbaRig joyful hop reaction on tap!

  if (motion && walkDist > 0.001) {
    walker.position.set(
      -Math.sin(props.facing) * walkDist,
      0,
      -Math.cos(props.facing) * walkDist,
    );
  }

  function evaluateAndApply(t: number, dt: number): void {
    if (!rig) return;

    stepLeaves(dt);

    // Keep Bulbasaur's green vines visible at ALL times (walking + heart/gift reveal + idle)
    for (let i = 0; i < rig.vineMeshes.length; i++) {
      rig.vineMeshes[i].visible = true;
    }

    const groundPerCycle = WALK_STRIDE_MAYA_PER_CYCLE * modelScale;
    let pose: Record<string, NormalizedChannelDelta>;
    let revealT = 0;
    let vineHeartBlend = 0;

    if (!arrived) {
      // Phase 1: Walk smoothly forward from distance using `4-Leg Walk + Cute Look-Around (90f)`!
      const remaining = Math.max(0, walkDist - walkedDist);
      const decelZone = 0.22;
      const speedMul = remaining < decelZone
        ? Math.max(0.24, Math.sin((remaining / decelZone) * (Math.PI * 0.5)))
        : 1.0;

      const dCycles = walkCyclesPerSec * speedMul * dt;
      const dDist = dCycles * groundPerCycle;

      if (walkedDist + dDist >= walkDist) {
        const frac = dDist > 1e-6 ? (walkDist - walkedDist) / dDist : 1;
        walkLegCycles += dCycles * frac;
        walkedDist = walkDist;
        arrived = true;
        arrivedAge = 0;
      } else {
        walkedDist += dDist;
        walkLegCycles += dCycles;
      }

      const backOffset = walkDist - walkedDist;
      walker.position.set(
        -Math.sin(props.facing) * backOffset,
        0,
        -Math.cos(props.facing) * backOffset,
      );

      const walkProgress = walkDist > 1e-4 ? Math.min(1, walkedDist / walkDist) : 1;
      const legSubFrame = (walkLegCycles * 30) % 30;
      const storyFrame = walkProgress * 78;
      stopWalkFrame = storyFrame;

      const legPose = evaluateRigClipAtFrame(PRESET_CLIPS.walk, legSubFrame);
      const storyPose = evaluateRigClipAtFrame(PRESET_CLIPS.walk, storyFrame);

      pose = {
        ...legPose,
        chest: storyPose.chest,
        head: storyPose.head,
        jaw: storyPose.jaw,
        face: storyPose.face,
        eyes: storyPose.eyes,
        earL: storyPose.earL,
        earR: storyPose.earR,
      };

      // Bias visible vines gently behind bulb while hiding surprise flowers/bouquet
      if (giftMode !== "heart") {
        pose.vineL1.rot = [pose.vineL1.rot[0], pose.vineL1.rot[1] + 18, pose.vineL1.rot[2]];
        pose.vineR1.rot = [pose.vineR1.rot[0], pose.vineR1.rot[1] - 18, pose.vineR1.rot[2]];
      }
      revealT = 0;
    } else {
      // Phase 2 (Smooth Idle Blend + Vine Heart OR Gift Reveal) -> Phase 3 (Living Idle + Cute Emotions!)
      walker.position.set(0, 0, 0);
      arrivedAge += dt;

      const idleFrame = motion
        ? (arrivedAge * PRESET_CLIPS.idle.fps) % PRESET_CLIPS.idle.frameCount
        : 48;
      const idlePose = evaluateRigClipAtFrame(PRESET_CLIPS.idle, idleFrame);

      if (motion && arrivedAge < arrivalBlendDur) {
        const blendA = easeInOutCubic(arrivedAge / arrivalBlendDur);
        const walkPose = evaluateRigClipAtFrame(PRESET_CLIPS.walk, stopWalkFrame);
        if (giftMode !== "heart") {
          walkPose.vineL1.rot = [walkPose.vineL1.rot[0], walkPose.vineL1.rot[1] + 18, walkPose.vineL1.rot[2]];
          walkPose.vineR1.rot = [walkPose.vineR1.rot[0], walkPose.vineR1.rot[1] - 18, walkPose.vineR1.rot[2]];
        }
        pose = blendRigPoses(walkPose, idlePose, blendA);
      } else {
        pose = idlePose;
      }

      revealT = motion ? easeInOutCubic(Math.min(1, arrivedAge / revealDur)) : 1;

      // Cute loving/gifting facial expressions using BulbaRig's 60-bone FACE_PRESETS!
      const baseExpr = pose.face?.expr ?? defaultFaceExpr();
      let giftExpr = lerpFaceExpr(baseExpr, FACE_PRESETS.happy.expr, 0.36);

      if (motion) {
        const revealJoy = bell01(arrivedAge, 0.78, 0.44);
        if (revealJoy > 0.01) {
          giftExpr = lerpFaceExpr(giftExpr, FACE_PRESETS.happy.expr, Math.min(1, revealJoy * 0.92));
          pose.head.rot = [
            pose.head.rot[0] - 5.0 * revealJoy,
            pose.head.rot[1],
            pose.head.rot[2] + 5.5 * revealJoy,
          ];
          pose.earL.rot = [pose.earL.rot[0] - 8 * revealJoy, pose.earL.rot[1], pose.earL.rot[2] + 6 * revealJoy];
          pose.earR.rot = [pose.earR.rot[0] - 8 * revealJoy, pose.earR.rot[1], pose.earR.rot[2] - 6 * revealJoy];
        }

        const postReveal = arrivedAge - 1.35;
        if (postReveal > 0) {
          const winkCycle = postReveal % 7.2;
          const winkPeak = bell01(winkCycle, 0.85, 0.28);
          if (winkPeak > 0.01) {
            giftExpr = lerpFaceExpr(giftExpr, FACE_PRESETS.wink.expr, winkPeak * 0.94);
            pose.head.rot = [
              pose.head.rot[0] - 3.5 * winkPeak,
              pose.head.rot[1] + 4.0 * winkPeak,
              pose.head.rot[2] + 7.0 * winkPeak,
            ];
          }
        }
      } else {
        giftExpr = lerpFaceExpr(baseExpr, FACE_PRESETS.happy.expr, 0.75);
      }

      pose.face = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], expr: giftExpr };
      pose.jaw.rot = [Math.max(pose.jaw.rot[0], giftExpr.mouthOpen * 32), pose.jaw.rot[1], pose.jaw.rot[2]];

      if (giftMode === "heart") {
        // After walking up, smoothly lift both green vines into his symmetrical Vine Heart (`♡`) above his bulb!
        vineHeartBlend = revealT;
      } else {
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

    // Playful BulbaRig Hop + Joy reaction when user taps Bulbasaur (runs cleanly alongside leaf burst!)
    if (tapAge >= 0 && motion) {
      tapAge += dt;
      if (tapAge >= tapHopDur) {
        tapAge = -1;
      } else {
        const u = tapAge / tapHopDur; // 0..1
        const jumpFrame = u * (PRESET_CLIPS.jump.frameCount - 1);
        const jumpPose = evaluateRigClipAtFrame(PRESET_CLIPS.jump, jumpFrame);
        // Smooth envelope in/out so tapping blends seamlessly with zero snap!
        const env = Math.sin(Math.PI * Math.min(1, u * 1.05));
        const hopWeight = Math.min(1, env * 1.15);

        // Blend body, chest, head, ears, bulb & 4 IK paws from BulbaRig's exact `jump` clip
        // (keeping Bulbasaur's vines presenting his flower/bouquet/heart uninterrupted!)
        const blended = blendRigPoses(pose, jumpPose, hopWeight * 0.82);
        blended.vineL1 = pose.vineL1;
        blended.vineL2 = pose.vineL2;
        blended.vineL3 = pose.vineL3;
        blended.vineR1 = pose.vineR1;
        blended.vineR2 = pose.vineR2;
        blended.vineR3 = pose.vineR3;

        // Ecstatic happy 😆 Joy face during tap hop!
        const joyExpr = lerpFaceExpr(
          pose.face?.expr ?? defaultFaceExpr(),
          FACE_PRESETS.joy.expr,
          Math.min(1, Math.sin(Math.PI * u) * 1.15),
        );
        blended.face = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], expr: joyExpr };
        blended.jaw.rot = [Math.max(blended.jaw.rot[0], joyExpr.mouthOpen * 34), 0, 0];
        pose = blended;
      }
    }

    // Apply exact BulbaRig 2-bone IK + 60-bone Facial Rig + Gaussian vines / Vine Heart!
    outer.updateMatrixWorld(true);
    applyRigPose(rig, pose, null, {
      vineHeartBlend,
      vineHeartPulse: motion ? arrivedAge * 2.6 : 0,
    });
    rig.group.updateMatrixWorld(true);

    // Sync surprise flower(s) / bouquet tightly onto live vine tip bones!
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
      evaluateAndApply(0, 0);
      onReady();
    })
    .catch(() => {
      onReady();
    });

  return {
    object: outer,
    hitObject: walker,
    poke() {
      // Suppress pink hearts (-1) and pop lush painted green botanical Razor Leaves + joyful BulbaRig hop!
      if (motion) {
        spawnLeafBurst();
        tapAge = 0;
      }
      return -1;
    },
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
      for (const p of leaves) leafBurstGroup.remove(p.mesh);
      leaves.length = 0;
    },
  };
}
