// Bulbasaur: fully skeletally rigged 151-bone Pokémon character loaded from /models/bulbasaur.v1.glb.
// Features:
//  - Lively, non-robotic quadruped walk (0.46 m/s) with head-leads-turn anticipation, snappy asymmetric gait,
//    grounded flat-foot contact on y = 0, weight shift, floppy ears, springy bulb follow-through & organic idle beats.
//  - Annoyed tumble / tip-over on tap (NO jumping / NO backflip!): flinches, rolls sideways onto his round green
//    bulb with all 4 chunky paws kicking in the air + painted green Razor Leaf burst, then heaves right back upright
//    and shakes himself off. Non-interruptible state-machine clip!
//  - Clean, smooth, un-twisted symmetrical vine cradling on bouquets & single roses (0.0mm detachment).
//  - Committed one-shot non-interruptible cursor dodge: smoothly turns left or right (~53°, not a full spin) and
//    raises his vine(s) high away from the cursor, holds cleanly with ZERO jitter, then settles back smoothly.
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
/** Committed annoyed tip-over & get-back-up duration on tap (non-interruptible!). */
const TUMBLE_DURATION = 1.66;
/** Committed cheeky turn-away & vine-raise cursor dodge duration (non-interruptible!). */
const DODGE_DURATION = 1.65;
/** Pivot height for rolling sideways onto his round back bulb while staying flush on y = 0. */
const ROLL_PIVOT_Y = 0.255;

const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

/* ---------- Shared Template & Textured Botanical Leaf Assets ---------- */

type BulbaTemplate = { scene: THREE.Object3D; scale: number; minY: number; centerX: number; centerZ: number };
let templatePromise: Promise<BulbaTemplate> | null = null;

function loadBulbasaurTemplate() {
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
      const center = box.getCenter(new THREE.Vector3());
      const minY = footBox.isEmpty() ? box.min.y : footBox.min.y;
      const scale = BULBASAUR_HEIGHT / Math.max(0.01, size.y);
      share(scene);
      return { scene, scale, minY, centerX: center.x, centerZ: center.z };
    });
    templatePromise.catch(() => { templatePromise = null; });
  }
  return templatePromise;
}

let sharedLeafGeo: THREE.BufferGeometry | null = null;
let sharedLeafMat: THREE.MeshStandardMaterial | null = null;

/** High-detail painted botanical Razor-Leaf texture + 3D cupped leaf mesh (cached & shared). */
function getLeafAssets(): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  if (!sharedLeafGeo) {
    const geo = new THREE.PlaneGeometry(0.095, 0.155, 3, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 0.0475;
      const v = (y + 0.0775) / 0.155;
      const arch = Math.sin(v * Math.PI) * 0.014;
      const cup = (1 - Math.abs(u)) * -0.008 * Math.sin(v * Math.PI);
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

/* ---------- Rig Bone & Smooth Un-Twisted 3D Vine IK Helpers ---------- */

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
  entryRadial: THREE.Vector3;
};

type BulbaRig = {
  /** Moves across X/Z on y = 0 and faces Bulbasaur's heading (including smooth turn-away dodge). */
  walker: THREE.Group;
  /** Centered at Bulbasaur's torso core so tipping over onto his round bulb rolls flush on y = 0! */
  rollPivot: THREE.Group;
  /** Squash/stretch & grounded body frame inside rollPivot. */
  root: THREE.Group;
  bones: Map<string, BoneRec>;
};

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpU = new THREE.Vector3();
const tmpW = new THREE.Vector3();
const tmpBez0 = new THREE.Vector3();
const tmpBez1 = new THREE.Vector3();
const tmpBez2 = new THREE.Vector3();
const tmpBez3 = new THREE.Vector3();
const tmpParentQ = new THREE.Quaternion();
const tmpParentQInv = new THREE.Quaternion();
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

/** Translates a bone in MODEL-SPACE (used for 3D eyelid blinking, upper lip lift & visible white fangs!). */
function shiftBone(b: BoneRec | undefined, dx: number, dy: number, dz: number) {
  if (!b || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 && Math.abs(dz) < 1e-6)) return;
  tmpV.set(dx, dy, dz).applyQuaternion(b.wInv);
  b.o.position.add(tmpV);
}

function shiftBoneY(b: BoneRec | undefined, deltaY: number) {
  shiftBone(b, 0, deltaY, 0);
}

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function easeInOutCubic(x: number) {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutCubic(x: number) {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(x: number) {
  const c = THREE.MathUtils.clamp(x, 0, 1);
  const c1 = 1.35;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

/**
 * Smoothly keeps approach vine points outside Bulbasaur's head, cheeks, mouth, and torso
 * without abrupt bends or face clipping.
 */
function pushOutsideHeadAndBody(p: THREE.Vector3, sideSign: 1 | -1, strength = 1) {
  if (strength <= 0) return;
  const rx = 0.285, ry = 0.220, rz = 0.265;
  const cx = 0, cy = 0.275, cz = 0.145;
  const hx = (p.x - cx) / rx;
  const hy = (p.y - cy) / ry;
  const hz = (p.z - cz) / rz;
  const hDist2 = hx * hx + hy * hy + hz * hz;
  if (hDist2 < 1.0 && hDist2 > 1e-6) {
    const inv = 1 / Math.sqrt(hDist2);
    const ox = p.x, oy = p.y, oz = p.z;
    const pushX = Math.abs(hx) < 0.24 ? sideSign * rx : hx * inv * rx;
    let tx = THREE.MathUtils.lerp(ox, pushX, 0.88);
    let ty = cy + hy * inv * ry;
    let tz = cz + hz * inv * rz;
    const nx = (tx - cx) / rx;
    const ny = (ty - cy) / ry;
    const nz = (tz - cz) / rz;
    const nd = Math.hypot(nx, ny, nz);
    if (nd < 1.03 && nd > 1e-5) {
      const k = 1.03 / nd;
      tx = cx + nx * k * rx;
      ty = cy + ny * k * ry;
      tz = cz + nz * k * rz;
    }
    p.set(
      THREE.MathUtils.lerp(ox, tx, strength),
      THREE.MathUtils.lerp(oy, ty, strength),
      THREE.MathUtils.lerp(oz, tz, strength),
    );
  }
  if (p.y < 0.07) p.y = 0.07;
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
      restDirsParent.push(bones[i + 1].p0.clone().normalize().applyQuaternion(bones[i].q0).normalize());
    } else {
      const leafDir = bones[i].p0.clone().normalize();
      restDirsParent.push(leafDir.lengthSq() > 0.5 ? leafDir : new THREE.Vector3(0, 1, 0));
    }
  }
  return { bones, segLens, restDirsParent, pts, entryRadial: new THREE.Vector3() };
}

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
 * Generates silky, untwisted arc-length-matched 3D joint positions in rig.root space:
 *  - Segments 0..approachCount-1: smooth 4-pass Laplacian-relaxed C2 Bézier sweeping cleanly around the lower cheeks.
 *  - Segments approachCount..21: gentle curved green leaf-tip hug around the bouquet waist or flower stem (ZERO kinks!).
 */
function buildApproachAndCoil(
  chain: VineChain,
  sideSign: 1 | -1,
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
  handleScale = 0.16,
) {
  const n = chain.bones.length;
  tmpU.copy(coilRefRight).addScaledVector(coilAxis, -coilRefRight.dot(coilAxis));
  if (tmpU.lengthSq() < 1e-5) tmpU.set(1, 0, 0);
  tmpU.normalize();
  tmpW.crossVectors(coilAxis, tmpU).normalize();

  const cos0 = Math.cos(coilStartAngle);
  const sin0 = Math.sin(coilStartAngle);
  chain.entryRadial.set(0, 0, 0)
    .addScaledVector(tmpU, coilRadius * cos0)
    .addScaledVector(tmpW, coilRadius * sin0);
  tmpBez3.copy(coilCenter).add(chain.entryRadial);

  const segAvg = chain.segLens[Math.min(approachCount, chain.segLens.length - 1)] || 0.04;
  const dThetaApprox = Math.min(1.5, Math.sqrt(Math.max(1e-5, segAvg * segAvg - coilRisePerSeg * coilRisePerSeg)) / Math.max(0.01, coilRadius));
  tmpV2.set(0, 0, 0)
    .addScaledVector(tmpU, -coilDir * coilRadius * sin0 * dThetaApprox)
    .addScaledVector(tmpW, coilDir * coilRadius * cos0 * dThetaApprox)
    .addScaledVector(coilAxis, coilRisePerSeg)
    .normalize();

  const targetApproachLen = chain.segLens.slice(0, approachCount).reduce((a, b) => a + b, 0);
  const handleBack = Math.min(handleScale, targetApproachLen * 0.22);
  tmpBez0.copy(startPt);
  tmpBez2.copy(tmpBez3).addScaledVector(tmpV2, -handleBack);

  const sampleLength = (bulge: number) => {
    tmpBez1.copy(midBias).addScaledVector(bulgeDir, bulge);
    evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, 0, bezSamples[0]);
    for (let s = 1; s < bezSamples.length; s++) {
      evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, s / (bezSamples.length - 1), bezSamples[s]);
      const wIn = smooth(2, 14, s);
      const wOut = 1 - smooth(bezSamples.length - 10, bezSamples.length - 2, s);
      pushOutsideHeadAndBody(bezSamples[s], sideSign, wIn * wOut);
    }
    // 4-pass Laplacian relaxation guarantees silky curvature with ZERO sharp elbows or vine twists!
    for (let pass = 0; pass < 4; pass++) {
      for (let s = 1; s < bezSamples.length - 1; s++) {
        bezSamples[s].x = 0.25 * bezSamples[s - 1].x + 0.5 * bezSamples[s].x + 0.25 * bezSamples[s + 1].x;
        bezSamples[s].y = 0.25 * bezSamples[s - 1].y + 0.5 * bezSamples[s].y + 0.25 * bezSamples[s + 1].y;
        bezSamples[s].z = 0.25 * bezSamples[s - 1].z + 0.5 * bezSamples[s].z + 0.25 * bezSamples[s + 1].z;
      }
    }
    let acc = 0;
    bezCumLen[0] = 0;
    for (let s = 1; s < bezSamples.length; s++) {
      acc += bezSamples[s].distanceTo(bezSamples[s - 1]);
      bezCumLen[s] = acc;
    }
    return acc;
  };

  let lo = 0.02;
  let hi = 0.62;
  if (sampleLength(lo) < targetApproachLen) {
    for (let it = 0; it < 7; it++) {
      const mid = 0.5 * (lo + hi);
      if (sampleLength(mid) < targetApproachLen) lo = mid;
      else hi = mid;
    }
    sampleLength(0.5 * (lo + hi));
  }

  chain.pts[0].copy(startPt);
  let cum = 0;
  let cursor = 1;
  const totalBez = bezCumLen[bezSamples.length - 1];
  for (let i = 1; i <= approachCount && i < n; i++) {
    cum += chain.segLens[i - 1];
    const want = Math.min(cum, totalBez);
    while (cursor < bezSamples.length - 1 && bezCumLen[cursor] < want) cursor++;
    const prevL = bezCumLen[cursor - 1];
    const segL = Math.max(1e-6, bezCumLen[cursor] - prevL);
    const alpha = THREE.MathUtils.clamp((want - prevL) / segL, 0, 1);
    chain.pts[i].lerpVectors(bezSamples[cursor - 1], bezSamples[cursor], alpha);
  }

  // Anchor curve directly to where joint `approachCount` ACTUALLY landed (0.000mm continuous grip!)
  const actualCoilOriginX = chain.pts[approachCount].x - chain.entryRadial.x;
  const actualCoilOriginY = chain.pts[approachCount].y - chain.entryRadial.y;
  const actualCoilOriginZ = chain.pts[approachCount].z - chain.entryRadial.z;
  let theta = coilStartAngle;
  let h = 0;
  for (let i = approachCount; i < n - 1; i++) {
    const L = chain.segLens[i];
    const dz = coilRisePerSeg;
    const horiz = Math.sqrt(Math.max(1e-6, L * L - dz * dz));
    const sinHalf = THREE.MathUtils.clamp(horiz / (2 * Math.max(0.015, coilRadius)), 0.05, 0.96);
    const dTheta = 2 * Math.asin(sinHalf);
    theta += coilDir * dTheta;
    h += dz;
    chain.pts[i + 1].set(actualCoilOriginX, actualCoilOriginY, actualCoilOriginZ)
      .addScaledVector(tmpU, coilRadius * Math.cos(theta))
      .addScaledVector(tmpW, coilRadius * Math.sin(theta))
      .addScaledVector(coilAxis, h);
  }
}

/** Sequential twist-minimized 3D IK aimer orienting every vine bone smoothly onto `chain.pts[0..21]`. */
function aimVineChain(chain: VineChain, rigRoot: THREE.Object3D, tipOutDir?: THREE.Vector3) {
  const n = chain.bones.length;
  rigRoot.updateMatrixWorld(true);
  const rootWorldQ = rigRoot.getWorldQuaternion(tmpQ2);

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
      tmpTargetWorld.copy(chain.pts[i + 1]).applyMatrix4(rigRoot.matrixWorld);
      tmpAimDir.subVectors(tmpTargetWorld, tmpActualPos);
      if (tmpAimDir.lengthSq() < 1e-8) continue;
      tmpAimDir.normalize();
    } else if (tipOutDir) {
      tmpAimDir.copy(tipOutDir).applyQuaternion(rootWorldQ).normalize();
    } else {
      continue;
    }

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
  if (radii.length < 6) return 0.044;
  radii.sort((a, b) => a - b);
  return THREE.MathUtils.clamp(radii[Math.floor(radii.length * 0.84)], 0.034, 0.056);
}

function buildRig(tpl: BulbaTemplate): BulbaRig {
  const clone = cloneSkinned(tpl.scene);
  const walker = new THREE.Group();
  const rollPivot = new THREE.Group();
  rollPivot.position.set(0, ROLL_PIVOT_Y, 0);
  const root = new THREE.Group();
  root.position.set(0, -ROLL_PIVOT_Y, 0);

  const inner = new THREE.Group();
  clone.position.set(-tpl.centerX, -tpl.minY, -tpl.centerZ);
  inner.scale.setScalar(tpl.scale);
  inner.add(clone);
  root.add(inner);
  rollPivot.add(root);
  walker.add(rollPivot);
  walker.updateMatrixWorld(true);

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

  return { walker, rollPivot, root, bones };
}

/* ---------- Textured 3D Botanical Leaf Vortex Burst (replaces pink hearts on tap!) ---------- */

type LeafParticle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  seed: number;
  baseScale: number;
  landed: boolean;
};

function createLeafBurstSystem(parent: THREE.Group) {
  const { geo, mat } = getLeafAssets();
  const LEAF_COUNT = 34;
  const leaves: LeafParticle[] = [];
  const holder = new THREE.Group();
  parent.add(holder);

  for (let i = 0; i < LEAF_COUNT; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    holder.add(mesh);
    leaves.push({
      mesh,
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      age: 99,
      life: 1,
      seed: i * 1.7321 + 0.4,
      baseScale: 0.72 + (i % 5) * 0.14,
      landed: false,
    });
  }

  let burstCount = 0;
  const trigger = (origin: THREE.Vector3) => {
    burstCount++;
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const ang = (i / leaves.length) * Math.PI * 2 + burstCount * 0.7 + ((i * 37) % 10) * 0.05;
      const radial = 0.62 + ((i * 19 + burstCount * 7) % 13) * 0.085;
      const swirl = (i % 2 === 0 ? 1 : -1) * (0.48 + ((i * 11) % 7) * 0.08);
      const lift = 0.88 + ((i * 23 + burstCount * 3) % 11) * 0.11;

      lf.mesh.position.set(
        origin.x + Math.cos(ang) * 0.14,
        origin.y + 0.24 + ((i % 5) * 0.045),
        origin.z + Math.sin(ang) * 0.14,
      );
      lf.vel.set(
        Math.cos(ang) * radial - Math.sin(ang) * swirl,
        lift,
        Math.sin(ang) * radial + Math.cos(ang) * swirl,
      );
      lf.spin.set(
        (i % 2 ? 1 : -1) * (4.2 + (i % 5) * 1.2),
        (i % 3 ? -1 : 1) * (5.0 + (i % 4) * 1.4),
        (i % 2 ? -1 : 1) * (3.6 + (i % 6) * 1.1),
      );
      lf.mesh.rotation.set(ang, ang * 1.7, ang * 0.6);
      lf.mesh.scale.setScalar(0.01);
      lf.mesh.visible = true;
      lf.age = 0;
      lf.life = 1.85 + (i % 7) * 0.16;
      lf.landed = false;
    }
  };

  const step = (dt: number) => {
    if (dt <= 0) return;
    const drag = Math.exp(-dt * 1.45);
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      if (!lf.mesh.visible) continue;
      lf.age += dt;
      if (lf.age >= lf.life) {
        lf.mesh.visible = false;
        continue;
      }
      const u = lf.age / lf.life;
      if (!lf.landed) {
        lf.vel.y -= 2.45 * dt;
        lf.vel.x *= drag;
        lf.vel.z *= drag;
        const flutter = Math.sin(lf.age * 10.5 + lf.seed) * 0.32;
        lf.mesh.position.x += (lf.vel.x + Math.cos(lf.seed) * flutter) * dt;
        lf.mesh.position.y += lf.vel.y * dt;
        lf.mesh.position.z += (lf.vel.z + Math.sin(lf.seed) * flutter) * dt;

        lf.mesh.rotation.x += lf.spin.x * dt;
        lf.mesh.rotation.y += lf.spin.y * dt;
        lf.mesh.rotation.z += lf.spin.z * dt;

        if (lf.mesh.position.y <= 0.014) {
          lf.mesh.position.y = 0.014;
          lf.landed = true;
          lf.mesh.rotation.x = -Math.PI / 2 + (Math.sin(lf.seed) * 0.12);
          lf.mesh.rotation.z = lf.seed * 2.1;
        }
      }
      const popIn = Math.min(1, lf.age / 0.10);
      const fadeOut = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1;
      lf.mesh.scale.setScalar(lf.baseScale * popIn * fadeOut);
    }
  };

  return { trigger, step };
}

/* ---------- Staging & Handcrafted State-Machine Animation ---------- */

export function bulbasaurCast(cast: {
  flower?: THREE.Object3D | null;
  bunch?: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[];
  facing?: number;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
}, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group();
  const hitProxy = new THREE.Group();
  group.add(hitProxy);
  const leafBurst = createLeafBurstSystem(group);

  const holding: "bunch" | "stem" | null = cast.bunch ? "bunch" : cast.flower ? "stem" : null;

  const stemHolder = new THREE.Group();
  const bunchHolder = new THREE.Group();
  let bunchWaistRadius = 0.044;
  if (cast.flower) {
    cast.flower.scale.setScalar(0.54);
    cast.flower.position.set(0, -0.105, 0);
    stemHolder.add(cast.flower);
    stemHolder.visible = false;
    group.add(stemHolder);
  }
  if (cast.bunch) {
    const bunchScale = 1.20;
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
  const hasFriend = Boolean(cast.friend);

  let rig: BulbaRig | null = null;
  let disposed = false;
  let born = -1;
  const baseFacing = cast.facing ?? 0;

  // Non-interruptible Animation State Machine:
  //  - "tumble": poked -> annoyed flinch, tips sideways onto round back bulb, kicks paws in air, rolls right back up + shake-off!
  //  - "dodge": cursor nears held flower -> commits a single smooth turn-left/right + vine-raise clip (ZERO jitter/interruptions!).
  //  - "roam": lively quadruped trot with head-leads-turn anticipation & expressive idle beats.
  let tumbleStart = -99;
  let tumblePending = false;
  let tumbleLeafFired = false;
  let tumbleSide: 1 | -1 = 1;

  let dodgeStart = -99;
  let dodgeCooldownUntil = -99;
  let dodgeSide: 1 | -1 = 1;
  let pointerActive = false;
  const pointerOrigin = new THREE.Vector3();
  const pointerDir = new THREE.Vector3();
  const liveCamRight = new THREE.Vector3(1, 0, 0);

  // Lively Grounded Quadruped Roaming State (head looks toward next waypoint BEFORE legs step!)
  const roamRadius = hasFriend ? 0.34 : 0.72;
  let walkX = 0;
  let walkZ = 0;
  let walkYaw = baseFacing;
  let walkGoalX = 0;
  let walkGoalZ = 0;
  let walkPausedUntil = 1.9;
  let walkPhase = 0;
  let walkSpeed = 0;
  let walkStepIdx = 0;
  let idleBeatKind: "look" | "sniff" | "earperk" = "look";

  // Smoothly interpolated pose blends (eliminates every single snap/pop!)
  let heartBlend = 0;
  let pawWaveBlend = 0;
  let headYawNow = 0;
  let headPitchNow = 0;
  let headRollNow = 0;

  // Bone references
  let bSpine1: BoneRec | undefined;
  let bSpine2: BoneRec | undefined;
  let bSpine3: BoneRec | undefined;
  let bBelly: BoneRec | undefined;
  let bHead: BoneRec | undefined;
  let bJaw: BoneRec | undefined;
  let bLTeeth: BoneRec | undefined;
  let bRTeeth: BoneRec | undefined;
  let bUpLipMid: BoneRec[] = [];
  let bUpLipSide: BoneRec[] = [];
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
  let bLThigh: BoneRec | undefined;
  let bLKnee: BoneRec | undefined;
  let bLAnkle: BoneRec | undefined;
  let bRThigh: BoneRec | undefined;
  let bRKnee: BoneRec | undefined;
  let bRAnkle: BoneRec | undefined;

  let lChain: VineChain | null = null;
  let rChain: VineChain | null = null;

  // Critically-damped spring state for held flower / bouquet (in rig.root space)
  let prevT = -1;
  let physInit = false;
  const physPos = new THREE.Vector3();
  const physVel = new THREE.Vector3();
  const physTarget = new THREE.Vector3();
  let physPitch = 0;
  let physVPitch = 0;
  let physRoll = 0;
  let physVRoll = 0;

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
    bJaw = get("jaw_BndJ");
    bLTeeth = get("L_teeth_BndJ");
    bRTeeth = get("R_teeth_BndJ");
    bUpLipMid = [get("C_up_lip_BndJ"), get("L_A_up_lip_BndJ"), get("R_A_up_lip_BndJ")].filter((b): b is BoneRec => Boolean(b));
    bUpLipSide = [get("L_B_up_lip_BndJ"), get("R_B_up_lip_BndJ"), get("L_C_up_lip_BndJ"), get("R_C_up_lip_BndJ")].filter((b): b is BoneRec => Boolean(b));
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
    bLVine = seq("L_vine_rib_", 1, 22);
    bRVine = seq("R_vine_rib_", 1, 22);
    bLShoulder = get("L_shoulder_BndJ");
    bLElbow = get("L_elbow_BndJ");
    bLWrist = get("L_wrist_BndJ");
    bRShoulder = get("R_shoulder_BndJ");
    bRElbow = get("R_elbow_BndJ");
    bRWrist = get("R_wrist_BndJ");
    bLThigh = get("L_tigh_BndJ");
    bLKnee = get("L_knee_BndJ");
    bLAnkle = get("L_ankle_BndJ");
    bRThigh = get("R_tigh_BndJ");
    bRKnee = get("R_knee_BndJ");
    bRAnkle = get("R_ankle_BndJ");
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
  const restWorldPos = new THREE.Vector3();
  const rayClosest = new THREE.Vector3();
  const cursorDelta = new THREE.Vector3();
  const actualCenterL = new THREE.Vector3();
  const actualCenterR = new THREE.Vector3();
  const rootWorldQ = new THREE.Quaternion();
  const burstOrigin = new THREE.Vector3();

  /**
   * Snappy, asymmetric quadruped gait (NOT a robotic sine wave!):
   *  - Quick paw-lift & crisp forward reach during swing (`pow(sin, 0.72)`).
   *  - Grounded flat-foot push-off during stance (`wrist/ankle` counter-rotates flat onto `y = 0`).
   */
  const driveLeg = (
    upper: BoneRec | undefined,
    mid: BoneRec | undefined,
    lower: BoneRec | undefined,
    phase: number,
    amp: number,
    crouch: number,
    kickBoost = 0,
  ) => {
    if (amp < 1e-4 && crouch < 1e-4 && kickBoost < 1e-4) return;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const swing = s > 0 ? Math.pow(s, 0.72) : 0; // snappy upward paw lift
    const strideFwd = -c * 0.42 * amp;
    const liftBend = swing * 0.64 * amp;
    const crouchBend = crouch * 0.42;
    const kick = kickBoost * (Math.sin(phase * 1.15) * 0.52);

    turnBone(upper, RIGHT, strideFwd - liftBend * 0.46 - crouchBend * 0.55 + kick);
    turnBone(mid, RIGHT, liftBend * 0.96 + crouchBend * 0.95 + Math.abs(kick) * 0.65);
    turnBone(lower, RIGHT, -strideFwd * 0.84 - liftBend * 0.36 - crouchBend * 0.40 - kick * 0.45);
  };

  const animateFrame = (_e: number, t: number) => {
    if (!rig) return;
    const dt = prevT < 0 ? 0 : THREE.MathUtils.clamp(t - prevT, 0.001, 0.045);
    prevT = t;

    // 1. Step painted botanical leaf burst physics
    leafBurst.step(dt);

    // 2. Non-Interruptible Committed "Tumble" Clip (poked -> annoyed tip-over on round bulb -> kick legs -> get right back up!)
    const tumbleAge = t - tumbleStart;
    const tumbling = tumbleAge >= 0 && tumbleAge < TUMBLE_DURATION;
    let tumbleRoll = 0;
    let tumbleSlideX = 0;
    let tumblePivotLiftY = 0;
    let tumbleKick = 0;
    let tumbleAnnoyed = 0;
    let tumbleShake = 0;
    let crouch = 0;
    let squashY = 1;
    let squashXZ = 1;

    if (tumbling) {
      const p = tumbleAge / TUMBLE_DURATION;
      if (!tumbleLeafFired) {
        tumbleLeafFired = true;
        burstOrigin.set(walkX, 0.08, walkZ);
        leafBurst.trigger(burstOrigin);
      }
      const maxRoll = 2.62; // ~150° — tipped right over onto his chunky green back bulb!
      if (p < 0.21) {
        // Phase 1: Startled flinch & sideways roll/tip over onto his bulb (NO jumping!)
        const u = easeInOutCubic(p / 0.21);
        tumbleRoll = tumbleSide * maxRoll * u;
        tumbleSlideX = tumbleSide * 0.095 * u;
        tumbleAnnoyed = smooth(0, 0.08, p);
        squashY = 1 - 0.06 * Math.sin(u * Math.PI);
        squashXZ = 1 + 0.05 * Math.sin(u * Math.PI);
      } else if (p < 0.58) {
        // Phase 2: Tipped upside-down on his round bulb, rocking side-to-side like a turtle & kicking all 4 stubby legs!
        const u = (p - 0.21) / (0.58 - 0.21);
        const rock = Math.sin(u * Math.PI * 3.0) * 0.26;
        tumbleRoll = tumbleSide * (maxRoll + rock);
        tumbleSlideX = tumbleSide * (0.095 + Math.sin(u * Math.PI * 3.0) * 0.022);
        tumbleKick = Math.sin(u * Math.PI);
        tumbleAnnoyed = 1;
      } else if (p < 0.80) {
        // Phase 3: Heaves with momentum & rolls smoothly right back upright onto all 4 paws!
        const u = easeInOutCubic((p - 0.58) / (0.80 - 0.58));
        tumbleRoll = tumbleSide * maxRoll * (1 - u);
        tumbleSlideX = tumbleSide * 0.095 * (1 - u);
        tumbleKick = (1 - u) * 0.45;
        tumbleAnnoyed = 1 - u * 0.4;
        if (u > 0.72) {
          const land = Math.sin(((u - 0.72) / 0.28) * Math.PI);
          crouch = land * 0.52;
          squashY = 1 - 0.09 * land;
          squashXZ = 1 + 0.06 * land;
        }
      } else {
        // Phase 4: Planted firmly on all 4 feet — cute rapid dog/puppy head & ear shake-off!
        const u = (p - 0.80) / (1.0 - 0.80);
        tumbleShake = Math.sin(u * Math.PI * 5.0) * (1 - u);
        tumbleAnnoyed = (1 - u) * 0.55;
      }
      // Keep round bulb / flank resting flush right on top of y = 0 throughout the roll (ZERO floor clipping, ZERO air jump!)
      tumblePivotLiftY = Math.sin(Math.min(Math.PI, Math.abs(tumbleRoll)) * 0.5) * 0.128;
    }

    // 3. Committed One-Shot Non-Interruptible Cursor Dodge Clip:
    //    Only triggers when idle/walking and cooldown expired. Plays smoothly to completion (turns left or right ~53°
    //    and raises vine(s) high away — ZERO continuous hover fighting, ZERO jitter, NOT a full 360° spin!).
    let dodgeAge = t - dodgeStart;
    let dodging = !tumbling && dodgeAge >= 0 && dodgeAge < DODGE_DURATION;

    if (holding && motion && pointerActive && !tumbling && !dodging && t >= dodgeCooldownUntil) {
      group.updateMatrixWorld(true);
      if (holding === "bunch") restWorldPos.set(0, 0.22, 0.44);
      else restWorldPos.set(0.36, 0.42, 0.25);
      restWorldPos.applyAxisAngle(UP, walkYaw);
      restWorldPos.x += walkX;
      restWorldPos.z += walkZ;
      restWorldPos.applyMatrix4(group.matrixWorld);

      const tRest = Math.max(0, tmpV.subVectors(restWorldPos, pointerOrigin).dot(pointerDir));
      rayClosest.copy(pointerOrigin).addScaledVector(pointerDir, tRest);
      const distRest = restWorldPos.distanceTo(rayClosest);

      const triggerR = holding === "bunch" ? 0.31 : 0.28;
      if (distRest < triggerR) {
        cursorDelta.subVectors(rayClosest, restWorldPos);
        const sideDot = cursorDelta.dot(liveCamRight);
        // Turn cleanly AWAY from whichever side the cursor came from (alternating if dead center)
        if (Math.abs(sideDot) > 0.04) dodgeSide = sideDot > 0 ? -1 : 1;
        else dodgeSide = dodgeSide > 0 ? -1 : 1;
        dodgeStart = t;
        dodgeCooldownUntil = t + DODGE_DURATION + 0.65;
        dodgeAge = 0;
        dodging = true;
      }
    }

    // Smooth non-interruptible dodge envelope (0 -> 1 hold -> 0)
    let dodgeEnv = 0;
    let dodgeStepPatter = 0;
    if (dodging) {
      const p = dodgeAge / DODGE_DURATION;
      if (p < 0.24) {
        // Smooth turn left/right + lift vine(s) away with playful overshoot
        const u = p / 0.24;
        dodgeEnv = easeOutBack(u);
        dodgeStepPatter = Math.sin(u * Math.PI);
      } else if (p < 0.74) {
        // Steady, cheeky hold away from cursor (ZERO jitter!)
        const u = (p - 0.24) / (0.74 - 0.24);
        dodgeEnv = 1 + Math.sin(u * Math.PI * 2) * 0.03;
      } else {
        // Smooth return to front cradle
        const u = (p - 0.74) / (1.0 - 0.74);
        dodgeEnv = 1 - easeInOutCubic(u);
        dodgeStepPatter = Math.sin(u * Math.PI) * 0.65;
      }
    }

    // 4. Lively Grounded Quadruped Walking & Expressive Roaming (2x livelier than before + head-leads-turn anticipation!)
    const canRoam = motion && !tumbling && !dodging && !dancing;
    let targetSpeed = 0;
    let lookAheadYaw = 0;

    if (canRoam && dt > 0) {
      const dx = walkGoalX - walkX;
      const dz = walkGoalZ - walkZ;
      const dist = Math.hypot(dx, dz);
      const timeUntilWalk = walkPausedUntil - t;

      if (timeUntilWalk <= 0) {
        if (dist < 0.045) {
          // Arrived! Pick a crisp short pause (1.5 - 2.6s) & choose next destination + expressive idle beat
          walkPausedUntil = t + 1.55 + ((walkStepIdx * 7) % 5) * 0.26;
          walkStepIdx++;
          idleBeatKind = walkStepIdx % 3 === 0 ? "sniff" : walkStepIdx % 3 === 1 ? "earperk" : "look";
          const a = walkStepIdx * 2.39996 + 0.65;
          const r = roamRadius * (0.48 + ((walkStepIdx * 13) % 7) * 0.075);
          walkGoalX = Math.cos(a) * r;
          walkGoalZ = Math.sin(a) * r * 0.56;
        } else {
          const wantYaw = Math.atan2(dx, dz);
          const yawErr = wrapAngle(wantYaw - walkYaw);
          walkYaw += yawErr * Math.min(1, dt * 6.4);
          lookAheadYaw = THREE.MathUtils.clamp(yawErr * 0.55, -0.35, 0.35);
          const align = Math.max(0, Math.cos(yawErr));
          // Brisk, purposeful cute quadruped trot (0.46 m/s — never sluggish!)
          targetSpeed = Math.min(0.46, dist * 1.95) * align;
          const stepDist = targetSpeed * dt;
          walkX += Math.sin(walkYaw) * stepDist;
          walkZ += Math.cos(walkYaw) * stepDist;
          // Exact distance-locked stride phase (zero foot skating!)
          walkPhase += stepDist / 0.044;
        }
      } else {
        // Head-leads-turn Disney anticipation during last 0.42s before starting a walk!
        if (timeUntilWalk < 0.42 && dist > 0.08) {
          const wantYaw = Math.atan2(dx, dz);
          lookAheadYaw = THREE.MathUtils.clamp(wrapAngle(wantYaw - walkYaw) * 0.6, -0.42, 0.42) * smooth(0.42, 0.0, timeUntilWalk);
        } else {
          const greetYaw = baseFacing + Math.atan2(-walkX * 0.32, 1.7);
          walkYaw += wrapAngle(greetYaw - walkYaw) * Math.min(1, dt * 3.8);
        }
      }
    } else if (!motion) {
      walkX = 0;
      walkZ = 0;
      walkYaw = baseFacing;
    }

    const speedLerp = dt > 0 ? 1 - Math.exp(-dt * 9.5) : 1;
    walkSpeed += (targetSpeed - walkSpeed) * speedLerp;
    const walkBlend = THREE.MathUtils.clamp(walkSpeed / 0.38, 0, 1);

    // 5. Place grounded walker & rollPivot cleanly on y = 0:
    //    - During dodge: smoothly rotates LEFT or RIGHT (~±53°, NEVER full 360°!) so user can't touch the flower!
    //    - During walk: lively subtle trot bounce + lateral weight shift!
    //    - During tumble: rolls cleanly around torso core right on the floor!
    const dodgeBodyYaw = dodgeSide * 0.94 * dodgeEnv;
    const strideRoll = Math.sin(walkPhase) * 0.052 * walkBlend;
    const trotBounce = Math.abs(Math.sin(walkPhase)) * 0.022 * walkBlend;

    rig.walker.position.set(walkX + tumbleSlideX, trotBounce, walkZ);
    rig.walker.rotation.set(0, walkYaw + dodgeBodyYaw + (actions.includes("spin") ? t * 2.0 : 0), strideRoll);
    rig.rollPivot.position.set(0, ROLL_PIVOT_Y + tumblePivotLiftY, 0);
    rig.rollPivot.rotation.set(0, 0, tumbleRoll + tumbleShake * 0.08);
    rig.root.scale.set(squashXZ, squashY, squashXZ);
    hitProxy.position.set(walkX + tumbleSlideX, 0, walkZ);

    // 6. Reset all bones cleanly to exact bind pose
    for (const b of rig.bones.values()) resetBone(b);

    // 7. Organic breathing, spine flexibility, belly & springy back-bulb follow-through!
    const breath = Math.sin(t * 2.15) * 0.72 + Math.sin(t * 4.30) * 0.14;
    const breathLag = Math.sin(t * 2.15 - 0.42);
    const walkPitch = Math.sin(walkPhase * 2 - 0.35) * 0.045 * walkBlend;
    const dodgeLean = -0.08 * dodgeEnv;

    turnBone(bSpine1, RIGHT, breath * 0.022 + crouch * 0.12 + walkPitch + dodgeLean);
    turnBone(bSpine2, RIGHT, breath * 0.024 + crouch * 0.10 - walkPitch * 0.4);
    turnBone(bSpine3, RIGHT, -breath * 0.018 + (actions.includes("bow") ? 0.28 : 0) - crouch * 0.08);
    turnBone(bSpine2, UP, Math.cos(walkPhase) * 0.075 * walkBlend - dodgeSide * 0.14 * dodgeEnv);
    turnBone(bSpine2, FWD, tumbleShake * 0.14);
    if (bBelly) bBelly.o.scale.setScalar(1 + breath * 0.032);

    bBulb.forEach((b, i) => {
      turnBone(b, RIGHT, breathLag * (0.032 + i * 0.012) + Math.sin(walkPhase * 2 - i * 0.42) * 0.048 * walkBlend - dodgeLean * 0.6);
      turnBone(b, FWD, Math.sin(t * 1.6 - i * 0.38) * 0.026 - strideRoll * (0.9 + i * 0.3) - tumbleShake * (0.18 + i * 0.06));
    });

    // 8. Smoothly blended Vine Heart & Idle Paw Wave (ZERO snaps!)
    const cycle = (t % 9.2) / 9.2;
    const wantHeart = (holding || tumbling || dodging || walkBlend > 0.20)
      ? 0
      : loving
        ? 1
        : cycle > 0.56 && cycle < 0.86
          ? Math.sin(((cycle - 0.56) / 0.30) * Math.PI)
          : 0;
    const wantPawWave = (!holding && !tumbling && !dodging && walkBlend < 0.12 && (waving || wantHeart > 0.5))
      ? Math.max(waving ? 0.82 : 0, wantHeart * 0.58)
      : 0;

    const poseK = dt > 0 ? 1 - Math.exp(-dt * 7.0) : 1;
    heartBlend += (wantHeart - heartBlend) * poseK;
    pawWaveBlend += (wantPawWave - pawWaveBlend) * poseK;

    // 9. Crisp Quadruped Trot / Turtle Kick / Dodge Sidestep Paws!
    const legAmp = Math.max(walkBlend, dodgeStepPatter * 0.62);
    const legPhase = tumbling ? t * 18.5 : dodging ? t * 13.5 : walkPhase;

    if (pawWaveBlend > 0.01 && legAmp < 0.12 && !tumbling) {
      turnBone(bLShoulder, RIGHT, -0.58 * pawWaveBlend);
      turnBone(bLShoulder, FWD, -0.14 * pawWaveBlend);
      turnBone(bLElbow, RIGHT, -0.28 * pawWaveBlend + Math.sin(t * 6.4) * 0.14 * pawWaveBlend);
      turnBone(bLWrist, RIGHT, -0.18 * pawWaveBlend);
      driveLeg(bRShoulder, bRElbow, bRWrist, legPhase + Math.PI, legAmp, crouch, tumbleKick);
      driveLeg(bLThigh, bLKnee, bLAnkle, legPhase + Math.PI, legAmp, crouch, tumbleKick);
      driveLeg(bRThigh, bRKnee, bRAnkle, legPhase, legAmp, crouch, tumbleKick);
    } else {
      driveLeg(bLShoulder, bLElbow, bLWrist, legPhase, legAmp, crouch, tumbleKick);
      driveLeg(bRShoulder, bRElbow, bRWrist, legPhase + Math.PI, legAmp, crouch, tumbleKick * 1.08);
      driveLeg(bLThigh, bLKnee, bLAnkle, legPhase + Math.PI * 0.88, legAmp, crouch, tumbleKick * 0.95);
      driveLeg(bRThigh, bRKnee, bRAnkle, legPhase + 0.12, legAmp, crouch, tumbleKick * 1.12);
    }

    // 10. Expressive Pixar Head, Floppy Ears, Cheeky White Fangs & Double-Blink Eyelids!
    const idleSniff = (!holding && !tumbling && !dodging && walkBlend < 0.08 && idleBeatKind === "sniff")
      ? Math.max(0, Math.sin(t * 1.3)) : 0;
    const idleLook = (!tumbling && !dodging && walkBlend < 0.10)
      ? Math.sin(t * 0.65) * 0.14 * Math.pow(Math.abs(Math.sin(t * 0.32)), 0.5) : 0;

    // During dodge: glances mischievously back over his shoulder at the viewer!
    const dodgePeekYaw = -dodgeSide * 0.44 * dodgeEnv;
    const dodgePeekPitch = -0.11 * dodgeEnv;
    const dodgePeekRoll = dodgeSide * 0.14 * dodgeEnv;

    const wantHeadYaw = lookAheadYaw + idleLook + dodgePeekYaw + (holding === "stem" ? 0.08 : 0) + tumbleShake * 0.42;
    const wantHeadPitch = -0.04 + walkPitch * 0.6 + idleSniff * 0.17 + dodgePeekPitch - crouch * 0.12 + (sniffing ? 0.15 : 0) + (feeling === "shy" ? 0.12 : 0) - tumbleAnnoyed * 0.10;
    const wantHeadRoll = -strideRoll * 0.65 + dodgePeekRoll + tumbleShake * 0.34 + Math.sin(t * 0.9) * 0.045 * (1 - walkBlend);

    const headK = dt > 0 ? 1 - Math.exp(-dt * 9.0) : 1;
    headYawNow += (wantHeadYaw - headYawNow) * headK;
    headPitchNow += (wantHeadPitch - headPitchNow) * headK;
    headRollNow += (wantHeadRoll - headRollNow) * headK;
    turnBone(bHead, UP, headYawNow);
    turnBone(bHead, RIGHT, headPitchNow);
    turnBone(bHead, FWD, headRollNow);

    // Expressive ears: pin back when annoyed/tumbled, perk up when cheeky-dodging, bounce on walk steps!
    const earStepBounce = Math.sin(walkPhase * 2 - 0.5) * 0.11 * walkBlend;
    const earFlick = Math.pow(Math.max(0, Math.sin(t * 2.8)), 10) * 0.22;
    const earPin = -tumbleAnnoyed * 0.38;
    const earPerk = dodgeEnv * 0.18;
    turnBone(bLEar, FWD, 0.04 + earFlick + earStepBounce + earPerk + earPin + tumbleShake * 0.32);
    turnBone(bREar, FWD, -0.04 - earFlick * 0.7 - earStepBounce - earPerk - earPin + tumbleShake * 0.32);

    // Beaming smile (or cute grumpy "Bulba!" gasp when tumbled) with crisp always-visible white fangs!
    const smileBase = feeling === "shy" || feeling === "sad" || feeling === "sleepy"
      ? 0.14
      : feeling === "happy" || feeling === "love" || feeling === "laugh" || loving
        ? 0.34
        : 0.27;
    const jawOpen = Math.min(0.46, smileBase + Math.sin(t * 2.15) * 0.02 + tumbleAnnoyed * 0.16 + dodgeEnv * 0.08 + heartBlend * 0.06);
    turnBone(bJaw, RIGHT, jawOpen);
    const lipLift = 0.011 + jawOpen * 0.022;
    for (const b of bUpLipMid) shiftBone(b, 0, lipLift, 0.004);
    for (const b of bUpLipSide) shiftBone(b, 0, lipLift * 0.72, 0.003);
    if (bLTeeth) {
      shiftBone(bLTeeth, 0.001, -0.011, 0.014);
      bLTeeth.o.scale.setScalar(1.04);
    }
    if (bRTeeth) {
      shiftBone(bRTeeth, -0.001, -0.011, 0.014);
      bRTeeth.o.scale.setScalar(1.04);
    }
    bTongue.forEach((b, i) => {
      turnBone(b, RIGHT, -jawOpen * 0.14 + Math.sin(t * 4.4 - i * 0.45) * 0.032);
    });

    const gazeYaw = Math.sin(t * 0.75) * 0.08 - dodgeSide * 0.22 * dodgeEnv;
    const gazePitch = Math.sin(t * 1.1) * 0.03 - dodgeEnv * 0.06;
    turnBone(bLEye, UP, gazeYaw);
    turnBone(bREye, UP, gazeYaw);
    turnBone(bLEye, RIGHT, gazePitch);
    turnBone(bREye, RIGHT, gazePitch);

    // Natural occasional double-blink + annoyed squint on tumble + cheeky smile-squint on dodge!
    const blinkMod = t % 4.6;
    const blink1 = blinkMod > 4.22 && blinkMod < 4.38 ? Math.sin(((blinkMod - 4.22) / 0.16) * Math.PI) : 0;
    const blink2 = blinkMod > 4.42 && blinkMod < 4.58 ? Math.sin(((blinkMod - 4.42) / 0.16) * Math.PI) * 0.9 : 0;
    const blink = Math.max(blink1, blink2, tumbleAnnoyed * 0.68);
    const happySquint = Math.max(dodgeEnv * 0.45, tumbleAnnoyed * 0.55, feeling === "happy" || feeling === "laugh" ? 0.32 : 0);
    const upperDrop = -(blink * 0.052 + (feeling === "sleepy" ? 0.028 : 0));
    const lowerLift = blink * 0.026 + happySquint * 0.024;
    for (const b of bLUpLid) shiftBoneY(b, upperDrop);
    for (const b of bRUpLid) shiftBoneY(b, upperDrop);
    for (const b of bLDnLid) shiftBoneY(b, lowerLift);
    for (const b of bRDnLid) shiftBoneY(b, lowerLift);

    // 11. SMOOTH, UN-TWISTED 22-JOINT VINES WITH 0.0mm EXACT FLOWER/BOUQUET WELDING!
    const nL = bLVine.length;
    const nR = bRVine.length;
    rig.walker.updateMatrixWorld(true);

    if (holding === "bunch" && lChain && rChain) {
      // Smooth, clean, symmetrical cradle grip:
      //  - At rest: calm, steady front cradle with gentle breathing (ZERO twisting, ZERO erratic bobbing!).
      //  - On dodge: raises bouquet smoothly UP (+0.16m) while Bulbasaur turns ~53° left or right away from cursor!
      const dodgeLiftY = 0.165 * dodgeEnv;
      const dodgeShiftX = dodgeSide * 0.028 * dodgeEnv;
      const basePitch = 0.22 + breath * 0.014 - 0.12 * dodgeEnv;
      const baseRoll = Math.sin(t * 0.95) * 0.018 - dodgeSide * 0.18 * dodgeEnv;

      physTarget.set(
        dodgeShiftX,
        0.195 + breath * 0.006 + dodgeLiftY,
        0.435 + 0.018 * dodgeEnv,
      );

      if (!physInit || dt === 0) {
        physPos.copy(physTarget);
        physVel.set(0, 0, 0);
        physPitch = basePitch;
        physVPitch = 0;
        physRoll = baseRoll;
        physVRoll = 0;
        physInit = true;
      } else {
        const kPos = 72, cPos = 16.5;
        physVel.x += ((physTarget.x - physPos.x) * kPos - physVel.x * cPos) * dt;
        physVel.y += ((physTarget.y - physPos.y) * kPos - physVel.y * cPos) * dt;
        physVel.z += ((physTarget.z - physPos.z) * kPos - physVel.z * cPos) * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = THREE.MathUtils.clamp(physPos.y, 0.15, 0.39);
        physPos.z = THREE.MathUtils.clamp(physPos.z, 0.415, 0.475);

        const kAng = 56, cAng = 14.0;
        physVPitch += ((basePitch - physPitch) * kAng - physVPitch * cAng) * dt;
        physVRoll += ((baseRoll - physRoll) * kAng - physVRoll * cAng) * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, 0.02, 0.42);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.34, 0.34);
      }

      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      const wrapR = bunchWaistRadius + 0.008;
      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);
      bRVine[0].o.getWorldPosition(vineStartR);
      rig.root.worldToLocal(vineStartR);

      // Symmetrical gentle front-cupped cradle:
      //  - Segments 0..17 sweep smoothly in relaxed, wide C-arcs below eye level (ZERO cheek/eye clipping, ZERO kinks!)
      //  - Segments 18..21 (curved green leaf tips!) hug ~110° smoothly around each side to meet gently at the front ribbon bow
      //    WITHOUT crisscrossing or twisting into a pretzel!
      const approachBunch = 18;
      const lastL = lChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.008);
      midGuide.set(0.32, 0.185 + dodgeLiftY * 0.45, 0.22);
      bulgeVec.set(0.94, -0.18, 0.28).normalize();
      buildApproachAndCoil(
        lChain, 1, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR, -0.12, -1, 0.003, approachBunch, 0.095,
      );
      tipFlareDir.subVectors(lChain.pts[lastL], lChain.pts[lastL - 1]).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      const lastR = rChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, 0.009);
      midGuide.set(-0.32, 0.185 + dodgeLiftY * 0.45, 0.22);
      bulgeVec.set(-0.94, -0.18, 0.28).normalize();
      buildApproachAndCoil(
        rChain, -1, vineStartR, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR + 0.002, Math.PI + 0.12, 1, -0.002, approachBunch, 0.095,
      );
      tipFlareDir.subVectors(rChain.pts[lastR], rChain.pts[lastR - 1]).normalize();
      aimVineChain(rChain, rig.root, tipFlareDir);

      // WELD bouquet directly to the exact live solved center of BOTH curved vine tips (0.000mm gap ALWAYS!)
      rig.root.updateMatrixWorld(true);
      bLVine[approachBunch].o.getWorldPosition(actualCenterL);
      rig.root.worldToLocal(actualCenterL);
      actualCenterL.sub(lChain.entryRadial).addScaledVector(coilAxis, 0.008);

      bRVine[approachBunch].o.getWorldPosition(actualCenterR);
      rig.root.worldToLocal(actualCenterR);
      actualCenterR.sub(rChain.entryRadial).addScaledVector(coilAxis, -0.009);

      tmpV.copy(actualCenterL).add(actualCenterR).multiplyScalar(0.5).applyMatrix4(rig.root.matrixWorld);
      group.worldToLocal(tmpV);
      bunchHolder.position.copy(tmpV);
      rig.root.getWorldQuaternion(rootWorldQ);
      group.getWorldQuaternion(tmpQ);
      bunchHolder.quaternion.copy(tmpQ.invert().multiply(rootWorldQ).multiply(holdTiltQ));
      bunchHolder.visible = true;
      cast.bunch?.animate?.(t);
    } else if (holding === "stem" && lChain) {
      // Single flower: smoothly raises vine high & proud while turning left/right on dodge (0.0mm detachment!)
      const dodgeLiftY = 0.19 * dodgeEnv;
      const dodgeSwingX = (dodgeSide > 0 ? 0.08 : -0.04) * dodgeEnv;
      const basePitch = 0.12 + breath * 0.016 - 0.14 * dodgeEnv;
      const baseRoll = -0.14 + Math.cos(t * 1.1) * 0.02 - dodgeSide * 0.24 * dodgeEnv;

      physTarget.set(
        0.365 + Math.sin(t * 1.1) * 0.010 + dodgeSwingX,
        0.345 + breath * 0.008 + dodgeLiftY,
        0.255 + Math.cos(t * 1.3) * 0.008 - 0.04 * dodgeEnv,
      );

      if (!physInit || dt === 0) {
        physPos.copy(physTarget);
        physVel.set(0, 0, 0);
        physPitch = basePitch;
        physVPitch = 0;
        physRoll = baseRoll;
        physVRoll = 0;
        physInit = true;
      } else {
        const kPos = 70, cPos = 16.0;
        physVel.x += ((physTarget.x - physPos.x) * kPos - physVel.x * cPos) * dt;
        physVel.y += ((physTarget.y - physPos.y) * kPos - physVel.y * cPos) * dt;
        physVel.z += ((physTarget.z - physPos.z) * kPos - physVel.z * cPos) * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = Math.max(0.20, physPos.y);
        if (physPos.z < 0.44 && physPos.x < 0.30) physPos.x = 0.30;

        const kAng = 54, cAng = 13.5;
        physVPitch += ((basePitch - physPitch) * kAng - physVPitch * cAng) * dt;
        physVRoll += ((baseRoll - physRoll) * kAng - physVRoll * cAng) * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, -0.26, 0.44);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.48, 0.32);
      }

      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);
      tmpV.subVectors(physPos, vineStartL);
      const reachDist = tmpV.length();
      if (reachDist > 0.57) {
        physPos.copy(vineStartL).addScaledVector(tmpV, 0.57 / reachDist);
      }

      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      const approachStem = 17;
      const lastL = lChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.024);
      midGuide.set(0.34, 0.24 + dodgeLiftY * 0.42, 0.08);
      bulgeVec.set(0.82, -0.34, 0.46).normalize();
      buildApproachAndCoil(
        lChain, 1, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        0.0265, 0.55, -1, 0.0085, approachStem, 0.12,
      );
      tipFlareDir.subVectors(lChain.pts[lastL], lChain.pts[lastL - 1]).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      // WELD single flower stem directly to the live solved coil center (0.000mm gap ALWAYS!)
      rig.root.updateMatrixWorld(true);
      bLVine[approachStem].o.getWorldPosition(actualCenterL);
      rig.root.worldToLocal(actualCenterL);
      actualCenterL.sub(lChain.entryRadial).addScaledVector(coilAxis, 0.024);

      tmpV.copy(actualCenterL).applyMatrix4(rig.root.matrixWorld);
      group.worldToLocal(tmpV);
      stemHolder.position.copy(tmpV);
      rig.root.getWorldQuaternion(rootWorldQ);
      group.getWorldQuaternion(tmpQ);
      stemHolder.quaternion.copy(tmpQ.invert().multiply(rootWorldQ).multiply(holdTiltQ));
      stemHolder.visible = true;

      // Free right vine waves naturally (or braces playfully on tumble/dodge!)
      const compact = Boolean(cast.friend);
      const rScale = 18 / Math.max(18, nR);
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const wave = Math.sin(t * 2.3 - i * 0.34);
        const flail = tumbleKick * Math.sin(t * 14.0 - i * 0.4) * 0.07;
        turnBone(b, UP, ((compact ? (f < 0.5 ? 0.16 : 0.10) : (f < 0.4 ? 0.11 : 0.03)) + wave * 0.030 + flail) * rScale);
        turnBone(b, FWD, ((compact ? (f < 0.4 ? -0.16 : -0.06) : (f < 0.3 ? -0.12 : 0.06)) + Math.cos(t * 2.0 - i * 0.30) * 0.036 + flail) * rScale);
      });
    } else {
      // Smoothly blended Playful S-Curve Waves, Tipped-Over Vine Brace Flail, and Iconic Overhead Vine Heart!
      const h = heartBlend;
      const lScale = 18 / Math.max(18, nL);
      const rScale = 18 / Math.max(18, nR);
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        const flail = tumbleKick * Math.sin(t * 15.0 - i * 0.38) * 0.095;
        const walkLag = Math.sin(walkPhase - i * 0.28) * 0.038 * walkBlend;
        const waveYaw = ((f < 0.35 ? -0.10 : 0.02) + Math.sin(t * 2.4 - i * 0.36) * 0.044 + walkLag + flail) * lScale;
        const waveArc = ((f < 0.25 ? 0.11 : f < 0.65 ? -0.07 : 0.06) + Math.cos(t * 2.0 - i * 0.32) * 0.048 - tumbleKick * 0.045) * lScale;
        const heartArc = ((f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.25 : 0.24) + Math.sin(t * 2.2 - i * 0.20) * 0.008) * lScale;
        const heartYaw = ((f < 0.3 ? -0.02 : 0.008) + Math.cos(t * 1.8 - i * 0.18) * 0.005) * lScale;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const flail = tumbleKick * Math.cos(t * 15.0 - i * 0.38) * 0.095;
        const walkLag = -Math.sin(walkPhase - i * 0.28) * 0.038 * walkBlend;
        const waveYaw = ((f < 0.35 ? 0.10 : -0.02) - Math.sin(t * 2.4 - i * 0.36 + 0.6) * 0.044 + walkLag - flail) * rScale;
        const waveArc = ((f < 0.25 ? -0.11 : f < 0.65 ? 0.07 : -0.06) - Math.cos(t * 2.0 - i * 0.32 + 0.6) * 0.048 + tumbleKick * 0.045) * rScale;
        const heartArc = (-(f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.25 : 0.24) - Math.sin(t * 2.2 - i * 0.20 + 0.25) * 0.008) * rScale;
        const heartYaw = ((f < 0.3 ? 0.02 : -0.008) - Math.cos(t * 1.8 - i * 0.18) * 0.005) * rScale;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
    }
  };

  loadBulbasaurTemplate().then(tpl => {
    if (disposed) return;
    rig = buildRig(tpl);
    bindBones(rig);
    group.add(rig.walker);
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

  /**
   * Tap/poke Bulbasaur -> annoyed tip-over onto his round back bulb, kicks stubby legs in the air,
   * rolls right back upright & shakes off + painted green leaf burst (returns -1 to suppress pink hearts!).
   * Never interrupts an in-progress tumble!
   */
  const poke = () => {
    tumblePending = true;
    return -1;
  };

  const onPointer = (ray: THREE.Ray | null, camRight: THREE.Vector3) => {
    if (!ray) {
      pointerActive = false;
      return;
    }
    pointerActive = true;
    pointerOrigin.copy(ray.origin);
    pointerDir.copy(ray.direction);
    liveCamRight.copy(camRight);
  };

  return {
    object: group,
    hitObject: hitProxy,
    update(t: number) {
      if (tumblePending) {
        tumblePending = false;
        // Never interrupt a tumble that is already playing!
        if (t - tumbleStart >= TUMBLE_DURATION) {
          tumbleStart = t;
          tumbleLeafFired = false;
          tumbleSide = tumbleSide > 0 ? -1 : 1;
          // Cancel dodge cleanly if poked directly
          dodgeStart = -99;
        }
      }
      update(t);
    },
    poke,
    onPointer,
    dispose() {
      disposed = true;
    },
  };
}
