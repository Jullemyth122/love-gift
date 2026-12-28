// Bulbasaur: fully skeletally rigged 143-bone Pokémon character loaded from /models/bulbasaur.v1.glb.
// Features grounded 4-legged quadruped walking & roaming, precise 360° acrobatic backflip around center of mass
// with a painted textured botanical leaf vortex burst on tap (no pink hearts), delicate tip-only 3D helical vine IK
// with head/cheek collision avoidance, coupled damped spring-pendulum physics, and playful cursor-dodging holds!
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
/** Center-of-mass pivot height for crisp mid-air 360° somersault flips. */
const FLIP_PIVOT_Y = 0.25;
/** Full acrobatic flip duration (anticipation -> launch -> 360° flip -> cushioned landing -> recovery). */
const FLIP_DURATION = 1.08;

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
      // Measure ONLY body + bulb + nails (excluding T-posed vines that span +-1.03m) so Bulbasaur scales cleanly
      // and his 4 paws rest flush on y = 0.000!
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

/** Builds a high-detail painted botanical Razor-Leaf texture + 3D cupped leaf mesh (cached & shared). */
function getLeafAssets(): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } {
  if (!sharedLeafGeo) {
    const geo = new THREE.PlaneGeometry(0.095, 0.155, 3, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 0.0475; // -1..1 across width
      const v = (y + 0.0775) / 0.155; // 0..1 base to tip
      // Natural botanical arch along length + gentle V-cup across midrib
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
        // Organic pointed lanceolate leaf silhouette with subtle serrated margins
        g.save();
        g.beginPath();
        g.moveTo(cx, s * 0.94);
        // Right edge from base to sharp tip
        g.bezierCurveTo(s * 0.74, s * 0.80, s * 0.88, s * 0.56, s * 0.78, s * 0.34);
        g.quadraticCurveTo(s * 0.70, s * 0.18, cx, s * 0.04);
        // Left edge from tip back to base
        g.quadraticCurveTo(s * 0.30, s * 0.18, s * 0.22, s * 0.34);
        g.bezierCurveTo(s * 0.12, s * 0.56, s * 0.26, s * 0.80, cx, s * 0.94);
        g.closePath();

        // Lush botanical emerald-to-sunlit-lime gradient matching Bulbasaur's green bulb & vines
        const fill = g.createLinearGradient(0, s * 0.95, 0, s * 0.04);
        fill.addColorStop(0.0, "#246e34");
        fill.addColorStop(0.32, "#3ea044");
        fill.addColorStop(0.70, "#66c84d");
        fill.addColorStop(1.0, "#9ae65e");
        g.fillStyle = fill;
        g.fill();

        g.clip();
        // Subtle sunlit right-half sheen & shaded left-half depth across the midrib
        const halfShade = g.createLinearGradient(s * 0.15, 0, s * 0.85, 0);
        halfShade.addColorStop(0, "rgba(18, 62, 26, 0.28)");
        halfShade.addColorStop(0.48, "rgba(18, 62, 26, 0.08)");
        halfShade.addColorStop(0.52, "rgba(218, 255, 148, 0.18)");
        halfShade.addColorStop(1, "rgba(255, 255, 220, 0.06)");
        g.fillStyle = halfShade;
        g.fillRect(0, 0, s, s);

        // Delicate pinnate lateral veins curving toward the tip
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

        // Crisp luminous central midrib vein + tiny stem petiole
        g.strokeStyle = "rgba(214, 255, 162, 0.82)";
        g.lineWidth = 4.2;
        g.beginPath();
        g.moveTo(cx, s * 0.96);
        g.lineTo(cx, s * 0.08);
        g.stroke();

        // Crisp dark botanical margin rim for extra definition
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

/* ---------- Rig Bone & Exact 3D Vine IK Helpers ---------- */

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
  /** Walks across X/Z on the floor and faces Bulbasaur's heading. */
  walker: THREE.Group;
  /** Centered at Bulbasaur's center of mass (0, FLIP_PIVOT_Y, 0) for crisp 360° mid-air somersaults! */
  flipPivot: THREE.Group;
  /** Model root inside flipPivot (offset by -FLIP_PIVOT_Y so feet rest flush at y = 0). */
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

/** Translates a bone in MODEL-SPACE (used for 3D eyelid blinking, upper lip lift & visible fang teeth!). */
function shiftBone(b: BoneRec | undefined, dx: number, dy: number, dz: number) {
  if (!b || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 && Math.abs(dz) < 1e-6)) return;
  tmpV.set(dx, dy, dz).applyQuaternion(b.wInv);
  b.o.position.add(tmpV);
}

function shiftBoneY(b: BoneRec | undefined, deltaY: number) {
  shiftBone(b, 0, deltaY, 0);
}

/** Shortest signed angular delta in (-PI, PI]. */
function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Smooth cubic ease-in-out in [0, 1]. */
function easeInOutCubic(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Guarantees every approach vine joint stays strictly OUTSIDE Bulbasaur's head, cheeks, mouth, ears, and torso
 * ellipsoid (with a clean 3.5cm margin) so the vines NEVER touch or clip through his face from any angle!
 */
/**
 * Smoothly keeps approach vine points strictly OUTSIDE Bulbasaur's head, cheeks, mouth, ears, and torso
 * ellipsoid (blended by `strength` in [0, 1] so the vine emerges cleanly from the back bulb with ZERO kink!).
 */
function pushOutsideHeadAndBody(p: THREE.Vector3, sideSign: 1 | -1, strength = 1) {
  if (strength <= 0) return;
  const rx = 0.33, ry = 0.24, rz = 0.305;
  const cx = 0, cy = 0.275, cz = 0.16;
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
  if (p.y < 0.065) p.y = 0.065;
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
      restDirsParent.push(leafDir.lengthSq() > 0.5 ? leafDir : new THREE.Vector3(1, 0, 0));
    }
  }
  return { bones, segLens, restDirsParent, pts };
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
 * Generates exact arc-length-matched 3D joint positions in rig.root space:
 *  - Segments 0..approachCount-1: smooth cubic Bézier sweeping WIDE & CLEAR outside Bulbasaur's cheeks/face.
 *  - Segments approachCount..17: delicate tip-only cylindrical wrap right around the stem or bouquet ribbon waist.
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
  leafFlare = 0.14,
) {
  const n = chain.bones.length;
  tmpU.copy(coilRefRight).addScaledVector(coilAxis, -coilRefRight.dot(coilAxis));
  if (tmpU.lengthSq() < 1e-5) tmpU.set(1, 0, 0);
  tmpU.normalize();
  tmpW.crossVectors(coilAxis, tmpU).normalize();

  const cos0 = Math.cos(coilStartAngle);
  const sin0 = Math.sin(coilStartAngle);
  tmpBez3.copy(coilCenter)
    .addScaledVector(tmpU, coilRadius * cos0)
    .addScaledVector(tmpW, coilRadius * sin0);

  const segAvg = chain.segLens[Math.min(approachCount, chain.segLens.length - 1)] || 0.0512;
  const dThetaApprox = Math.min(1.6, Math.sqrt(Math.max(1e-5, segAvg * segAvg - coilRisePerSeg * coilRisePerSeg)) / Math.max(0.01, coilRadius));
  tmpV2.set(0, 0, 0)
    .addScaledVector(tmpU, -coilDir * coilRadius * sin0 * dThetaApprox)
    .addScaledVector(tmpW, coilDir * coilRadius * cos0 * dThetaApprox)
    .addScaledVector(coilAxis, coilRisePerSeg)
    .normalize();

  const targetApproachLen = chain.segLens.slice(0, approachCount).reduce((a, b) => a + b, 0);
  const handleBack = Math.min(0.18, targetApproachLen * 0.25);
  tmpBez0.copy(startPt);
  tmpBez2.copy(tmpBez3).addScaledVector(tmpV2, -handleBack);

  const sampleLength = (bulge: number) => {
    tmpBez1.copy(midBias).addScaledVector(bulgeDir, bulge);
    evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, 0, bezSamples[0]);
    for (let s = 1; s < bezSamples.length; s++) {
      evalBezier(tmpBez0, tmpBez1, tmpBez2, tmpBez3, s / (bezSamples.length - 1), bezSamples[s]);
      // Smoothly ramp cheek/head clearance on & off (ZERO sharp notch/kink near the back bulb!)
      const wIn = smooth(2, 14, s);
      const wOut = 1 - smooth(bezSamples.length - 10, bezSamples.length - 2, s);
      pushOutsideHeadAndBody(bezSamples[s], sideSign, wIn * wOut);
    }
    // 2-pass gentle Laplacian smoothing guarantees a silky C2 vine silhouette from root to leaf tip!
    for (let pass = 0; pass < 2; pass++) {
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

  let lo = 0.06;
  let hi = 0.62;
  if (sampleLength(lo) < targetApproachLen) {
    for (let it = 0; it < 7; it++) {
      const mid = 0.5 * (lo + hi);
      if (sampleLength(mid) < targetApproachLen) lo = mid;
      else hi = mid;
    }
    sampleLength(0.5 * (lo + hi));
  }

  // Place approach joints 0..approachCount along exact bone arc lengths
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

  // Place tip joints approachCount+1..n-1 on the delicate cylindrical grip right at the vine tip!
  let theta = coilStartAngle;
  let h = 0;
  for (let i = approachCount; i < n - 1; i++) {
    const L = chain.segLens[i];
    const isLastTip = i === n - 2;
    const dz = isLastTip ? coilRisePerSeg * 0.7 : coilRisePerSeg;
    const rNow = isLastTip ? coilRadius + leafFlare * 0.025 : coilRadius;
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

/** Sequential self-correcting 3D IK aimer orienting every vine bone onto `chain.pts[0..17]`. */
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
  if (radii.length < 6) return 0.042;
  radii.sort((a, b) => a - b);
  return THREE.MathUtils.clamp(radii[Math.floor(radii.length * 0.84)], 0.032, 0.056);
}

function buildRig(tpl: BulbaTemplate): BulbaRig {
  const clone = cloneSkinned(tpl.scene);
  const walker = new THREE.Group();
  const flipPivot = new THREE.Group();
  flipPivot.position.set(0, FLIP_PIVOT_Y, 0);
  const root = new THREE.Group();
  root.position.set(0, -FLIP_PIVOT_Y, 0);

  const inner = new THREE.Group();
  clone.position.set(-tpl.centerX, -tpl.minY, -tpl.centerZ);
  inner.scale.setScalar(tpl.scale);
  inner.add(clone);
  root.add(inner);
  flipPivot.add(root);
  walker.add(flipPivot);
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

  return { walker, flipPivot, root, bones };
}

/* ---------- Textured 3D Botanical Leaf Vortex Burst (replaces hearts on tap!) ---------- */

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
      const radial = 0.65 + ((i * 19 + burstCount * 7) % 13) * 0.085;
      const swirl = (i % 2 === 0 ? 1 : -1) * (0.45 + ((i * 11) % 7) * 0.08);
      const lift = 1.05 + ((i * 23 + burstCount * 3) % 11) * 0.13;

      lf.mesh.position.set(
        origin.x + Math.cos(ang) * 0.14,
        origin.y + 0.28 + ((i % 5) * 0.045),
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
        // Real ballistic gravity + air drag + swirling botanical flutter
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
          // Settle flat on the ground like a real fallen leaf!
          lf.mesh.rotation.x = -Math.PI / 2 + (Math.sin(lf.seed) * 0.12);
          lf.mesh.rotation.z = lf.seed * 2.1;
        }
      }
      // Crisp pop-in on launch, hold full size through flight, then shrink away cleanly at end of life
      const popIn = Math.min(1, lf.age / 0.10);
      const fadeOut = u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1;
      lf.mesh.scale.setScalar(lf.baseScale * popIn * fadeOut);
    }
  };

  return { trigger, step };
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
  const hitProxy = new THREE.Group(); // Tracks Bulbasaur's live walking X/Z so taps always hit wherever he walks!
  group.add(hitProxy);
  const leafBurst = createLeafBurstSystem(group);

  const holding: "bunch" | "stem" | null = cast.bunch ? "bunch" : cast.flower ? "stem" : null;

  const stemHolder = new THREE.Group();
  const bunchHolder = new THREE.Group();
  let bunchWaistRadius = 0.042;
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
  let flipStart = -99;
  let flipPending = false;
  let flipLeafFired = false;
  const baseFacing = cast.facing ?? 0;

  // Grounded quadruped roaming state (walk around smoothly on y = 0, pausing to greet the viewer!)
  const roamRadius = hasFriend ? 0.26 : 0.62;
  let walkX = 0;
  let walkZ = 0;
  let walkYaw = baseFacing;
  let walkGoalX = 0;
  let walkGoalZ = 0;
  let walkPausedUntil = 2.6; // Start calmly greeting the viewer before taking his first cozy stroll!
  let walkPhase = 0;
  let walkSpeed = 0;
  let walkStepIdx = 0;

  // Live cursor-dodging state for held single flower / bouquet!
  let pointerActive = false;
  const pointerOrigin = new THREE.Vector3();
  const pointerDir = new THREE.Vector3();
  const liveCamRight = new THREE.Vector3(1, 0, 0);
  const liveCamUp = new THREE.Vector3(0, 1, 0);
  const dodgeTarget = new THREE.Vector3();
  const dodgeNow = new THREE.Vector3();
  let dodgeBiasSign = 1;
  let dodgeStrength = 0;

  // Bone references (full 4-legged quadruped + face + bulb + twin 18-joint vines)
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
  // Front legs
  let bLShoulder: BoneRec | undefined;
  let bLElbow: BoneRec | undefined;
  let bLWrist: BoneRec | undefined;
  let bRShoulder: BoneRec | undefined;
  let bRElbow: BoneRec | undefined;
  let bRWrist: BoneRec | undefined;
  // Back legs
  let bLThigh: BoneRec | undefined;
  let bLKnee: BoneRec | undefined;
  let bLAnkle: BoneRec | undefined;
  let bRThigh: BoneRec | undefined;
  let bRKnee: BoneRec | undefined;
  let bRAnkle: BoneRec | undefined;

  let lChain: VineChain | null = null;
  let rChain: VineChain | null = null;

  // Damped spring-pendulum physics state for the held flower / bouquet (in rig.root space)
  let prevT = -1;
  let physInit = false;
  const physPos = new THREE.Vector3();
  const physVel = new THREE.Vector3();
  const physTarget = new THREE.Vector3();
  let physPitch = 0;
  let physVPitch = 0;
  let physRoll = 0;
  let physVRoll = 0;
  let prevFlipY = 0;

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
    // Full 22-joint vines (1..18 stem + 19..22 articulated curveable bulbous leaf tip!)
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
  const heldWorldPos = new THREE.Vector3();
  const rayClosest = new THREE.Vector3();
  const evadeWorld = new THREE.Vector3();
  const evadeLocal = new THREE.Vector3();
  const rootWorldQ = new THREE.Quaternion();
  const rootWorldQInv = new THREE.Quaternion();
  const burstOrigin = new THREE.Vector3();

  /** Applies exact quadruped stance/swing kinematics to one leg so grounded feet never float or sink! */
  const driveLeg = (
    upper: BoneRec | undefined,
    mid: BoneRec | undefined,
    lower: BoneRec | undefined,
    phase: number,
    amp: number,
    isFront: boolean,
    crouch: number,
    tuck: number,
  ) => {
    const swing = Math.max(0, Math.sin(phase)); // >0 only while lifting foot forward
    const stride = -Math.cos(phase) * 0.42 * amp;
    const kneeLift = swing * (isFront ? 0.56 : 0.48) * amp;
    const crouchBend = crouch * 0.65;
    const tuckBend = tuck * (isFront ? 0.85 : 0.95);

    // Upper limb swings cleanly forward/back; mid bends upward during swing/crouch/tuck; wrist/ankle levels the paw!
    turnBone(upper, RIGHT, stride - kneeLift * 0.48 - crouchBend * 0.55 - (isFront ? tuckBend * 0.72 : -tuckBend * 0.52));
    turnBone(mid, RIGHT, kneeLift * 0.95 + crouchBend * 1.05 + (isFront ? tuckBend * 0.85 : -tuckBend * 0.75));
    turnBone(lower, RIGHT, -stride * 0.45 - kneeLift * 0.35 - crouchBend * 0.48);
  };

  const animateFrame = (e: number, t: number) => {
    if (!rig) return;
    const dt = prevT < 0 ? 0 : THREE.MathUtils.clamp(t - prevT, 0.001, 0.045);
    prevT = t;

    // 1. Update painted botanical leaf burst physics every frame
    leafBurst.step(dt);

    // 2. Acrobatic 360° backflip state machine (Anticipation -> Ballistic Launch + 360° Flip -> Cushioned Landing -> Recovery)
    const flipAge = t - flipStart;
    const flipping = flipAge >= 0 && flipAge < FLIP_DURATION;
    let flipY = 0;
    let flipAngleX = 0;
    let crouch = 0;
    let airTuck = 0;
    let squashY = 1;
    let squashXZ = 1;

    if (flipping) {
      const p = flipAge / FLIP_DURATION;
      // Trigger the painted textured botanical leaf burst IMMEDIATELY on tap for instant tactile joy!
      if (!flipLeafFired) {
        flipLeafFired = true;
        burstOrigin.set(walkX, 0.08, walkZ);
        leafBurst.trigger(burstOrigin);
      }
      if (p < 0.11) {
        // Phase 1: Snappy anticipation crouch with all 4 feet planted on y = 0!
        const u = smooth(0, 0.11, p);
        crouch = u;
        squashY = 1 - 0.13 * u;
        squashXZ = 1 + 0.08 * u;
        flipY = -0.024 * u;
      } else if (p < 0.80) {
        // Phase 2: Exact parabolic gravity jump + smooth 360° mid-air somersault around center of mass!
        const u = (p - 0.11) / (0.80 - 0.11);
        flipY = 4 * 0.46 * u * (1 - u); // Exact parabolic arc peaking cleanly at 0.46m!
        flipAngleX = -Math.PI * 2 * easeInOutCubic(u); // Crisp 360° backflip!
        airTuck = Math.sin(u * Math.PI);
        const launchStretch = Math.exp(-Math.pow(u * 4.5, 2)) * 0.10;
        squashY = 1 + launchStretch;
        squashXZ = 1 - launchStretch * 0.5;
      } else if (p < 0.93) {
        // Phase 3: Cushioned 4-paw landing compression on y = 0!
        const u = (p - 0.80) / (0.93 - 0.80);
        const impact = Math.sin(u * Math.PI);
        crouch = impact * 0.85;
        squashY = 1 - 0.13 * impact;
        squashXZ = 1 + 0.08 * impact;
        flipY = -0.022 * impact;
      } else {
        // Phase 4: Proud settle right back to grounded stance!
        const u = (p - 0.93) / (1.0 - 0.93);
        const rebound = Math.sin(u * Math.PI) * 0.03;
        squashY = 1 + rebound;
        squashXZ = 1 - rebound * 0.5;
      }
    }

    const flipVelY = dt > 0 ? (flipY - prevFlipY) / dt : 0;
    prevFlipY = flipY;

    // 3. Grounded Quadruped Roaming & Walk Cycle (ONLY when motion is enabled, not flipping, and not actively dodging!)
    const canRoam = motion && !flipping && !dancing && dodgeStrength < 0.12;
    let targetSpeed = 0;

    if (canRoam && dt > 0) {
      if (t >= walkPausedUntil) {
        const dx = walkGoalX - walkX;
        const dz = walkGoalZ - walkZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.045) {
          // Arrived at cozy spot: pause and turn warmly toward the viewer before choosing next stroll!
          walkPausedUntil = t + 2.4 + ((walkStepIdx * 7) % 5) * 0.42;
          walkStepIdx++;
          // Pick next deterministic waypoint inside safe roaming disc (keep front/center friendly!)
          const a = walkStepIdx * 2.39996 + 0.6;
          const r = roamRadius * (0.42 + ((walkStepIdx * 13) % 7) * 0.08);
          walkGoalX = Math.cos(a) * r;
          walkGoalZ = Math.sin(a) * r * 0.55;
        } else {
          const wantYaw = Math.atan2(dx, dz);
          const yawErr = wrapAngle(wantYaw - walkYaw);
          walkYaw += yawErr * Math.min(1, dt * 5.2);
          // Only step forward once mostly aligned so he never crabs sideways!
          const align = Math.max(0, Math.cos(yawErr));
          targetSpeed = Math.min(0.32, dist * 1.45) * align;
          const stepDist = targetSpeed * dt;
          walkX += Math.sin(walkYaw) * stepDist;
          walkZ += Math.cos(walkYaw) * stepDist;
          // Exact distance-locked gait phase (1 full stride = 0.24m -> ZERO foot sliding!)
          walkPhase += stepDist / 0.038;
        }
      } else {
        // Paused: smoothly turn back toward the viewer so he greets you warmly!
        const greetYaw = baseFacing + Math.atan2(-walkX * 0.35, 1.8);
        walkYaw += wrapAngle(greetYaw - walkYaw) * Math.min(1, dt * 3.6);
      }
    } else if (!motion) {
      walkX = 0;
      walkZ = 0;
      walkYaw = baseFacing;
    }

    const speedLerp = dt > 0 ? Math.min(1, dt * 9.0) : 1;
    walkSpeed += (targetSpeed - walkSpeed) * speedLerp;
    const walkBlend = THREE.MathUtils.clamp(walkSpeed / 0.24, 0, 1);

    // 4. Place grounded walker on y = 0 + center-of-mass flipPivot (NO weird idle up-and-down floating!)
    //    When dodging with a bouquet held in BOTH vines, pivot Bulbasaur's torso playfully toward the dodge so
    //    the bouquet evades wide in world space while BOTH vines stay equal length & 100% locked onto the waist!
    const dodgeBodyYaw = holding === "bunch" ? THREE.MathUtils.clamp(dodgeNow.x * 2.5, -0.44, 0.44) : 0;
    const strideRoll = Math.sin(walkPhase) * 0.032 * walkBlend;
    const strideSink = -Math.abs(Math.sin(walkPhase)) * 0.008 * walkBlend; // Tiny realistic weight transfer on planted foot
    rig.walker.position.set(walkX, Math.max(0, flipY + (flipping ? 0 : strideSink)), walkZ);
    rig.walker.rotation.set(0, walkYaw + dodgeBodyYaw + (actions.includes("spin") ? t * 2.2 : 0), strideRoll);
    rig.flipPivot.position.set(0, FLIP_PIVOT_Y + (flipping && flipY < 0 ? flipY : 0), 0);
    rig.flipPivot.rotation.set(flipAngleX, 0, 0);
    rig.flipPivot.scale.set(squashXZ, squashY, squashXZ);

    // Sync tap-hit proxy to Bulbasaur's live walking position so tapping him ALWAYS works!
    hitProxy.position.set(walkX, Math.max(0, flipY), walkZ);

    // 5. Reset all bones to exact bind pose
    for (const b of rig.bones.values()) resetBone(b);

    // 6. Breathing spine, belly & back bulb (gentle, grounded — feet stay glued to floor!)
    const breath = Math.sin(t * 2.1);
    turnBone(bSpine1, RIGHT, breath * 0.022 + crouch * 0.14);
    turnBone(bSpine2, RIGHT, breath * 0.025 + crouch * 0.10);
    turnBone(bSpine3, RIGHT, -breath * 0.018 + (actions.includes("bow") ? 0.28 : 0) - crouch * 0.12);
    if (bBelly) bBelly.o.scale.setScalar(1 + breath * 0.032);

    bBulb.forEach((b, i) => {
      turnBone(b, RIGHT, breath * (0.035 + i * 0.012) - flipVelY * 0.18 + Math.sin(walkPhase * 2) * 0.03 * walkBlend);
      turnBone(b, FWD, Math.sin(t * 1.65 - i * 0.4) * 0.035 - strideRoll * (0.8 + i * 0.3));
    });

    // 7. Grounded 4-Legged Quadruped Gait + Crouch / Mid-Air Flip Tuck / Playful Standing Paw Wave!
    const cycle = (t % 8.4) / 8.4;
    const heartPoseBlend = (holding || flipping || walkBlend > 0.25)
      ? 0
      : loving
        ? 1
        : cycle > 0.52 && cycle < 0.86
          ? Math.sin(((cycle - 0.52) / 0.34) * Math.PI)
          : 0;
    const pawWave = (!flipping && walkBlend < 0.15 && (waving || heartPoseBlend > 0.45))
      ? Math.max(waving ? 0.85 : 0, heartPoseBlend * 0.65)
      : (!holding && !flipping && walkBlend < 0.15 && cycle > 0.16 && cycle < 0.34 ? Math.sin(((cycle - 0.16) / 0.18) * Math.PI) * 0.65 : 0);

    // Diagonal quadruped gait: FL + BR share phase; FR + BL are 180° opposite!
    if (pawWave > 0.02 && walkBlend < 0.15 && !flipping) {
      // Standing playful front-left paw wave while the other 3 paws stay solidly planted on y = 0!
      turnBone(bLShoulder, RIGHT, -0.62 * pawWave);
      turnBone(bLShoulder, FWD, -0.16 * pawWave);
      turnBone(bLElbow, RIGHT, -0.32 * pawWave + Math.sin(t * 7.2) * 0.16 * pawWave);
      turnBone(bLWrist, RIGHT, -0.20 * pawWave);
      driveLeg(bRShoulder, bRElbow, bRWrist, walkPhase + Math.PI, walkBlend, true, crouch, airTuck);
      driveLeg(bLThigh, bLKnee, bLAnkle, walkPhase + Math.PI, walkBlend, false, crouch, airTuck);
      driveLeg(bRThigh, bRKnee, bRAnkle, walkPhase, walkBlend, false, crouch, airTuck);
    } else {
      driveLeg(bLShoulder, bLElbow, bLWrist, walkPhase, walkBlend, true, crouch, airTuck);
      driveLeg(bRShoulder, bRElbow, bRWrist, walkPhase + Math.PI, walkBlend, true, crouch, airTuck);
      driveLeg(bLThigh, bLKnee, bLAnkle, walkPhase + Math.PI, walkBlend, false, crouch, airTuck);
      driveLeg(bRThigh, bRKnee, bRAnkle, walkPhase, walkBlend, false, crouch, airTuck);
    }

    // 8. Head gaze, ear twitches, beaming smile, and real 3D eyelid blinking (glances cheekily when dodging cursor!)
    const dodgeLookYaw = THREE.MathUtils.clamp(dodgeNow.x * 1.15, -0.32, 0.32);
    const dodgeLookPitch = THREE.MathUtils.clamp(-dodgeNow.y * 0.85, -0.22, 0.18);
    const headYaw = Math.sin(t * 0.9) * 0.12 * (1 - walkBlend * 0.6) + (holding === "stem" ? 0.12 : 0) + dodgeLookYaw;
    const headPitch = -0.04 + Math.sin(t * 1.4) * 0.045 - crouch * 0.18 + (sniffing ? 0.14 : 0) + (feeling === "shy" ? 0.12 : 0) + dodgeLookPitch;
    const headRoll = Math.sin(t * 1.1) * 0.06 * (1 - walkBlend * 0.5) - strideRoll * 0.7 - dodgeLookYaw * 0.35;
    turnBone(bHead, UP, headYaw);
    turnBone(bHead, RIGHT, headPitch);
    turnBone(bHead, FWD, headRoll);

    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 2.7)), 6) * 0.18;
    turnBone(bLEar, FWD, 0.05 + earTwitch + Math.sin(t * 1.8) * 0.035 - crouch * 0.22);
    turnBone(bREar, FWD, -0.05 - earTwitch * 0.7 - Math.sin(t * 1.8 + 0.5) * 0.035 + crouch * 0.22);

    // Beaming Pixar smile: wide open mouth, gently lifted upper lip, and BOTH crisp white triangular fangs ALWAYS visible!
    const smileBase = feeling === "shy" || feeling === "sad" || feeling === "sleepy"
      ? 0.14
      : feeling === "happy" || feeling === "love" || feeling === "laugh" || loving
        ? 0.34
        : 0.27;
    const jawOpen = Math.min(0.46, smileBase + Math.sin(t * 2.1) * 0.025 + (flipping ? 0.14 : 0) + dodgeStrength * 0.12 + heartPoseBlend * 0.08);
    turnBone(bJaw, RIGHT, jawOpen);
    // Lift the upper lip gently & seat both crisp white upper fangs FLUSH right underneath the upper lip (zero poking out!)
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
      turnBone(b, RIGHT, -jawOpen * 0.14 + Math.sin(t * 4.4 - i * 0.5) * (0.035 + (flipping ? 0.07 : 0)));
    });

    const gazeYaw = Math.sin(t * 0.75) * 0.10 + dodgeLookYaw * 0.45;
    const gazePitch = Math.sin(t * 1.1) * 0.04 + dodgeLookPitch * 0.4;
    turnBone(bLEye, UP, gazeYaw);
    turnBone(bREye, UP, gazeYaw);
    turnBone(bLEye, RIGHT, gazePitch);
    turnBone(bREye, RIGHT, gazePitch);

    const blinkMod = t % 4.1;
    const blink = blinkMod > 3.92 ? Math.sin(((blinkMod - 3.92) / 0.18) * Math.PI) : 0;
    const happySquint = Math.max(flipping ? 0.45 : 0, dodgeStrength * 0.45, feeling === "happy" || feeling === "laugh" ? 0.35 : 0);
    const upperDrop = -(blink * 0.052 + (feeling === "sleepy" ? 0.028 : 0));
    const lowerLift = blink * 0.026 + happySquint * 0.022;
    for (const b of bLUpLid) shiftBoneY(b, upperDrop);
    for (const b of bRUpLid) shiftBoneY(b, upperDrop);
    for (const b of bLDnLid) shiftBoneY(b, lowerLift);
    for (const b of bRDnLid) shiftBoneY(b, lowerLift);

    // 9. TWIN 18-JOINT VINE WHIPS:
    //    - Holding bouquet / single flower: head-clearance-enforced approach + delicate tip-only wrap + playful cursor dodging!
    //    - Not holding: iconic overhead Vine Heart, playful S-curve waves, or dynamic swirl during his 360° backflip!
    const nL = bLVine.length;
    const nR = bRVine.length;
    rig.walker.updateMatrixWorld(true);

    // Compute smooth cursor-dodge evasion vector whenever the user's pointer approaches his held flower/bouquet!
    if (holding && motion && pointerActive && !flipping) {
      const heldObj = holding === "bunch" ? bunchHolder : stemHolder;
      if (heldObj.visible) {
        heldObj.getWorldPosition(heldWorldPos);
        // Aim at the flower blooms slightly above the grip tie so hovering the petals triggers the playful dodge too!
        heldWorldPos.y += holding === "bunch" ? 0.07 : 0.11;
        // Closest point on the 3D mouse ray to the held flower/bouquet
        const tRay = Math.max(0, tmpV.subVectors(heldWorldPos, pointerOrigin).dot(pointerDir));
        rayClosest.copy(pointerOrigin).addScaledVector(pointerDir, tRay);
        evadeWorld.subVectors(heldWorldPos, rayClosest);
        const dist = evadeWorld.length();
        const DODGE_RADIUS = holding === "bunch" ? 0.31 : 0.28;
        if (dist < DODGE_RADIUS) {
          const proximity = 1 - dist / DODGE_RADIUS;
          const ease = proximity * proximity * (3 - 2 * proximity);
          if (dist < 0.025) {
            // Cursor is dead-center on the flower: smoothly dodge to the alternating side + slightly upward!
            evadeWorld.copy(liveCamRight).multiplyScalar(dodgeBiasSign * 0.85).addScaledVector(liveCamUp, 0.52).normalize();
          } else {
            evadeWorld.divideScalar(dist);
            // Bias slightly upward so Bulbasaur never ducks the flower into the floor!
            evadeWorld.addScaledVector(liveCamUp, 0.24).normalize();
            dodgeBiasSign = evadeWorld.dot(liveCamRight) >= 0 ? 1 : -1;
          }
          // Convert world evasion direction into Bulbasaur's rig.root frame & clamp inside safe vine reach!
          rig.root.getWorldQuaternion(rootWorldQ);
          rootWorldQInv.copy(rootWorldQ).invert();
          evadeLocal.copy(evadeWorld).applyQuaternion(rootWorldQInv);
          const reachX = holding === "bunch" ? 0.135 : 0.24;
          const reachY = 0.18;
          dodgeTarget.set(
            THREE.MathUtils.clamp(evadeLocal.x * reachX * (0.55 + 0.75 * ease), -reachX, reachX),
            THREE.MathUtils.clamp(evadeLocal.y * reachY * (0.55 + 0.75 * ease), -0.03, reachY),
            THREE.MathUtils.clamp(evadeLocal.z * 0.05 * ease, 0.0, 0.05),
          );
          dodgeStrength += (1 - dodgeStrength) * Math.min(1, dt * 11);
        } else {
          dodgeTarget.set(0, 0, 0);
          dodgeStrength += (0 - dodgeStrength) * Math.min(1, dt * 4.5);
        }
      }
    } else {
      dodgeTarget.set(0, 0, 0);
      dodgeStrength += (0 - dodgeStrength) * Math.min(1, dt * 5.0);
    }
    // Buttery-smooth critically-damped dodge response (fast enough to playfully evade the cursor, zero jitter!)
    const dodgeK = dt > 0 ? 1 - Math.exp(-dt * (dodgeStrength > 0.2 ? 12.5 : 5.5)) : 1;
    dodgeNow.lerp(dodgeTarget, dodgeK);

    if (holding === "bunch" && lChain && rChain) {
      // Hold bouquet cleanly forward (z = 0.515m, ~14cm ahead of snout); torso yaw handles lateral dodge while keeping
      // local X tight (+-0.045m) so BOTH vines stay 100% locked onto the bouquet waist at full evasion!
      const localDodgeX = THREE.MathUtils.clamp(dodgeNow.x * 0.32, -0.045, 0.045);
      const basePitch = 0.26 + Math.sin(t * 1.45) * 0.025 + dodgeNow.y * 0.45;
      const baseRoll = Math.sin(t * 1.1) * 0.04 - dodgeNow.x * 0.95;
      physTarget.set(
        Math.sin(t * 1.15) * 0.014 + localDodgeX,
        0.19 + Math.sin(t * 2.1 - 0.5) * 0.010 + dodgeNow.y,
        0.515 + Math.cos(t * 1.6) * 0.010 + dodgeNow.z,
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
        const kPos = 78, cPos = 11.5;
        const ax = (physTarget.x - physPos.x) * kPos - physVel.x * cPos;
        const ay = (physTarget.y - physPos.y) * kPos - physVel.y * cPos - flipVelY * 2.5;
        const az = (physTarget.z - physPos.z) * kPos - physVel.z * cPos;
        physVel.x += ax * dt;
        physVel.y += ay * dt;
        physVel.z += az * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = Math.max(0.135, physPos.y);
        physPos.z = Math.max(0.475, physPos.z); // Always stays safely clear in front of Bulbasaur's snout!

        const kAng = 56, cAng = 8.2;
        const aPitch = (basePitch - physPitch) * kAng - physVPitch * cAng - az * 0.55 - ay * 0.35;
        const aRoll = (baseRoll - physRoll) * kAng - physVRoll * cAng + ax * 0.65;
        physVPitch += aPitch * dt;
        physVRoll += aRoll * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, 0.04, 0.52);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.45, 0.45);
      }

      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      const wrapR = bunchWaistRadius + 0.011;
      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);
      bRVine[0].o.getWorldPosition(vineStartR);
      rig.root.worldToLocal(vineStartR);

      // L_vine (+X): sweeps WIDE & CLEAR outside Bulbasaur's cheek -> ALL 5 articulated tip joints (17..22) curve smoothly
      // around the exact round contour of the bouquet's wrapped paper cone & ribbon waist like a soft flexible hand!
      const lastL = lChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.012);
      midGuide.set(0.43 + Math.max(0, dodgeNow.x * 0.3), 0.25 + dodgeNow.y * 0.25, 0.24);
      bulgeVec.set(0.94, -0.10, 0.32).normalize();
      buildApproachAndCoil(
        lChain, 1, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR, 0.30, -1, 0.0055, 16, 0.0,
      );
      tipFlareDir.subVectors(lChain.pts[lastL], lChain.pts[lastL - 1]).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      // R_vine (-X): mirrors symmetrically — its flexible bulbous green leaf tip curves cleanly around the left-front waist!
      const lastR = rChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, 0.008);
      midGuide.set(-0.43 + Math.min(0, dodgeNow.x * 0.3), 0.25 + dodgeNow.y * 0.25, 0.24);
      bulgeVec.set(-0.94, -0.10, 0.32).normalize();
      buildApproachAndCoil(
        rChain, -1, vineStartR, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        wrapR + 0.002, Math.PI - 0.30, 1, -0.0035, 16, 0.0,
      );
      tipFlareDir.subVectors(rChain.pts[lastR], rChain.pts[lastR - 1]).normalize();
      aimVineChain(rChain, rig.root, tipFlareDir);

      // Lock bouquet holder directly onto rig.root's live world transform (follows walking, flipping & cursor dodging seamlessly!)
      rig.root.updateMatrixWorld(true);
      tmpV.copy(physPos).applyMatrix4(rig.root.matrixWorld);
      group.worldToLocal(tmpV);
      bunchHolder.position.copy(tmpV);
      rig.root.getWorldQuaternion(rootWorldQ);
      group.getWorldQuaternion(tmpQ);
      bunchHolder.quaternion.copy(tmpQ.invert().multiply(rootWorldQ).multiply(holdTiltQ));
      bunchHolder.visible = true;
      cast.bunch?.animate?.(t);
    } else if (holding === "stem" && lChain) {
      // Single flower held cleanly out to his left-front: ONLY the graceful tip of the vine coils ~1 turn around the stem!
      const basePitch = 0.14 + Math.sin(t * 1.65) * 0.03 + dodgeNow.y * 0.45;
      const baseRoll = -0.16 + Math.cos(t * 1.4) * 0.035 - dodgeNow.x * 0.9;
      physTarget.set(
        0.39 + Math.sin(t * 1.3) * 0.018 + dodgeNow.x,
        0.35 + Math.sin(t * 2.1 - 0.4) * 0.014 + dodgeNow.y,
        0.27 + Math.cos(t * 1.7) * 0.014 + dodgeNow.z,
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
        const kPos = 72, cPos = 10.5;
        const ax = (physTarget.x - physPos.x) * kPos - physVel.x * cPos;
        const ay = (physTarget.y - physPos.y) * kPos - physVel.y * cPos - flipVelY * 2.8;
        const az = (physTarget.z - physPos.z) * kPos - physVel.z * cPos;
        physVel.x += ax * dt;
        physVel.y += ay * dt;
        physVel.z += az * dt;
        physPos.addScaledVector(physVel, dt);
        physPos.y = Math.max(0.20, physPos.y);
        // Keep held stem outside Bulbasaur's cheek even when dodging strongly left!
        if (physPos.z < 0.44 && physPos.x < 0.30) physPos.x = 0.30;

        const kAng = 52, cAng = 7.4;
        const aPitch = (basePitch - physPitch) * kAng - physVPitch * cAng - az * 0.65 - ay * 0.42;
        const aRoll = (baseRoll - physRoll) * kAng - physVRoll * cAng + ax * 0.78;
        physVPitch += aPitch * dt;
        physVRoll += aRoll * dt;
        physPitch = THREE.MathUtils.clamp(physPitch + physVPitch * dt, -0.26, 0.52);
        physRoll = THREE.MathUtils.clamp(physRoll + physVRoll * dt, -0.58, 0.38);
      }

      holdEuler.set(physPitch, 0, physRoll, "YXZ");
      holdTiltQ.setFromEuler(holdEuler);
      coilAxis.copy(UP).applyQuaternion(holdTiltQ).normalize();
      coilRefRight.copy(RIGHT).applyQuaternion(holdTiltQ).normalize();

      bLVine[0].o.getWorldPosition(vineStartL);
      rig.root.worldToLocal(vineStartL);

      // Flexible curved leaf-tip wrap (joints 16..22 curve smoothly right around the rose stem cylinder with ZERO elbow overshoot!)
      const lastL = lChain.pts.length - 1;
      coilCenter.copy(physPos).addScaledVector(coilAxis, -0.030);
      midGuide.set(0.35 + Math.max(0, dodgeNow.x * 0.35), 0.25 + dodgeNow.y * 0.25, 0.07);
      bulgeVec.set(0.82, -0.34, 0.46).normalize();
      buildApproachAndCoil(
        lChain, 1, vineStartL, midGuide, bulgeVec,
        coilCenter, coilAxis, coilRefRight,
        0.0285, 0.65, -1, 0.0105, 15, 0.0,
      );
      tipFlareDir.subVectors(lChain.pts[lastL], lChain.pts[lastL - 1]).normalize();
      aimVineChain(lChain, rig.root, tipFlareDir);

      // Lock single flower stem directly onto rig.root's live world transform!
      rig.root.updateMatrixWorld(true);
      tmpV.copy(physPos).applyMatrix4(rig.root.matrixWorld);
      group.worldToLocal(tmpV);
      stemHolder.position.copy(tmpV);
      rig.root.getWorldQuaternion(rootWorldQ);
      group.getWorldQuaternion(tmpQ);
      stemHolder.quaternion.copy(tmpQ.invert().multiply(rootWorldQ).multiply(holdTiltQ));
      stemHolder.visible = true;

      // Right vine (-X) waves gently across all 22 joints (tucked neatly if a friend stands nearby!)
      const compact = Boolean(cast.friend);
      const rScale = 18 / Math.max(18, nR);
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const wave = Math.sin(t * 2.4 - i * 0.36);
        turnBone(b, UP, ((compact ? (f < 0.5 ? 0.16 : 0.10) : (f < 0.4 ? 0.11 : 0.03)) + wave * 0.035) * rScale);
        turnBone(b, FWD, ((compact ? (f < 0.4 ? -0.16 : -0.06) : (f < 0.3 ? -0.12 : 0.06)) + Math.cos(t * 2.0 - i * 0.32) * 0.042) * rScale);
      });
    } else {
      // Blend smoothly between Playful S-Curve Waves, Dynamic Flip Swirl, and Iconic Overhead Vine Heart!
      const h = heartPoseBlend;
      const flipCurl = flipping ? (0.12 + airTuck * 0.14) : 0;
      const lScale = 18 / Math.max(18, nL);
      const rScale = 18 / Math.max(18, nR);
      bLVine.forEach((b, i) => {
        const f = i / Math.max(1, nL - 1);
        const waveYaw = ((f < 0.35 ? -0.10 : 0.02) + Math.sin(t * 2.7 - i * 0.38) * 0.052 + flipCurl * 0.5) * lScale;
        const waveArc = ((f < 0.25 ? 0.11 : f < 0.65 ? -0.07 : 0.06) + Math.cos(t * 2.3 - i * 0.34) * 0.060 + flipCurl) * lScale;
        const heartArc = ((f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.25 : 0.24) + Math.sin(t * 2.5 - i * 0.20) * 0.010) * lScale;
        const heartYaw = ((f < 0.3 ? -0.02 : 0.008) + Math.cos(t * 2.0 - i * 0.18) * 0.006) * lScale;
        turnBone(b, UP, THREE.MathUtils.lerp(waveYaw, heartYaw, h));
        turnBone(b, FWD, THREE.MathUtils.lerp(waveArc, heartArc, h));
      });
      bRVine.forEach((b, i) => {
        const f = i / Math.max(1, nR - 1);
        const waveYaw = ((f < 0.35 ? 0.10 : -0.02) - Math.sin(t * 2.7 - i * 0.38 + 0.6) * 0.052 - flipCurl * 0.5) * rScale;
        const waveArc = ((f < 0.25 ? -0.11 : f < 0.65 ? 0.07 : -0.06) - Math.cos(t * 2.3 - i * 0.34 + 0.6) * 0.060 - flipCurl) * rScale;
        const heartArc = (-(f < 0.22 ? 0.15 : f < 0.50 ? 0.16 : f < 0.78 ? 0.25 : 0.24) - Math.sin(t * 2.5 - i * 0.20 + 0.25) * 0.010) * rScale;
        const heartYaw = ((f < 0.3 ? 0.02 : -0.008) - Math.cos(t * 2.0 - i * 0.18) * 0.006) * rScale;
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

  /** Tap Bulbasaur -> crisp 360° backflip + textured green leaf vortex burst (returns -1 to suppress pink hearts!). */
  const poke = () => {
    flipPending = true;
    return -1;
  };

  const onPointer = (ray: THREE.Ray | null, camRight: THREE.Vector3, camUp: THREE.Vector3) => {
    if (!ray) {
      pointerActive = false;
      return;
    }
    pointerActive = true;
    pointerOrigin.copy(ray.origin);
    pointerDir.copy(ray.direction);
    liveCamRight.copy(camRight);
    liveCamUp.copy(camUp);
  };

  return {
    object: group,
    hitObject: hitProxy,
    update(t: number) {
      if (flipPending) {
        flipStart = t;
        flipLeafFired = false;
        flipPending = false;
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
