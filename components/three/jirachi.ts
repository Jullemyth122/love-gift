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

  // Give this Jirachi instance its own UV-offsettable textures for Belly Eye (#36), Face Eyes (#37), and Mouth (#38).
  let eyeTex: THREE.Texture | null = null;
  let mouthTex: THREE.Texture | null = null;
  let bellyTex: THREE.Texture | null = null;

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
    }
  });

  return { root, bones, eyeTex, mouthTex, bellyTex, modelScale: tpl.scale };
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
  const update = (t: number, boost: number) => {
    for (const s of stars) {
      const a = t * s.speed * (1 + boost * 0.8) + s.phase;
      const rad = s.r * (1 + boost * 0.22);
      s.m.position.set(Math.cos(a) * rad, s.y + Math.sin(t * 2.1 + s.phase) * 0.06, Math.sin(a) * rad);
      const pulse = 0.55 + 0.45 * Math.sin(t * 4.4 + s.phase * 2.3);
      s.m.scale.setScalar((0.6 + boost * 0.55) * pulse);
      s.m.rotation.y = a * 2;
      s.m.rotation.z = t * 1.6 + s.phase;
    }
  };
  return { group, update };
}

/* ---------- Staging & Live Animation ---------- */

export function jirachiCast(cast: {
  flower?: THREE.Object3D | null;
  bunch?: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[];
  facing?: number;
  friend?: () => THREE.Object3D | null | undefined;
  watch?: () => THREE.Object3D | null | undefined;
}, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group();
  const sparkles = buildWishSparkles();
  group.add(sparkles.group);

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

  let rig: JirachiRig | null = null;
  let disposed = false;
  let born = -1;
  let pokeStart = -99;
  const facing = cast.facing ?? 0;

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

  const animateFrame = (e: number, t: number) => {
    if (!rig) return;
    const pokeAge = t - pokeStart;
    const pokeEnv = pokeAge >= 0 && pokeAge < 2.4 ? Math.sin((pokeAge / 2.4) * Math.PI) : 0;

    // 1. Floating body motion (smooth levitation, joyful flying loop, or playful dance spin)
    const entry = smooth(0, 0.9, e);
    let hoverX = Math.sin(t * 0.9) * 0.035;
    let hoverY = HOVER_Y + Math.sin(t * 2.05) * 0.048 + (1 - entry) * 0.25 + pokeEnv * 0.14;
    let hoverZ = Math.cos(t * 0.72) * 0.025;
    let bodyYaw = facing + Math.sin(t * 0.65) * 0.09;
    let bodyTiltZ = Math.sin(t * 1.15) * 0.065;
    let bodyPitchX = Math.sin(t * 1.55) * 0.045;

    if (flying) {
      const fa = t * 1.15 + (cast.friend ? 1.8 : 0);
      hoverX = Math.sin(fa) * (cast.friend ? 0.20 : 0.30);
      hoverY = HOVER_Y + 0.22 + Math.sin(fa * 2) * 0.10 + pokeEnv * 0.12;
      hoverZ = Math.sin(fa * 2) * 0.10;
      bodyYaw = facing + Math.cos(fa) * 0.32;
      bodyTiltZ = -Math.cos(fa) * 0.18;
      bodyPitchX = 0.12 + Math.sin(fa * 2) * 0.06;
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
    rig.root.rotation.set(bodyPitchX, bodyYaw, bodyTiltZ);
    sparkles.group.position.set(hoverX, hoverY - HOVER_Y, hoverZ);
    sparkles.update(t, (flying ? 0.6 : 0) + pokeEnv);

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

    // 5. Head: friendly gaze, curiosity tilt, and occasional loving glance at held flower
    const cycle = (t % 7.2) / 7.2;
    const glanceFlower = holding && cycle > 0.55 && cycle < 0.82 ? Math.sin(((cycle - 0.55) / 0.27) * Math.PI) : 0;
    const waveCycle = !flying && !dancing && (waving || (!holding && cycle > 0.18 && cycle < 0.44))
      ? (waving ? 1 : Math.sin(((cycle - 0.18) / 0.26) * Math.PI))
      : 0;
    const cheer = Math.max(pokeEnv, waveCycle * 0.85, dancing ? 0.8 : 0, giving ? 0.65 : 0);

    let headYaw = Math.sin(t * 0.85) * 0.18 - glanceFlower * (holding === "stem" ? 0.26 : 0.05);
    let headPitch = Math.sin(t * 1.35) * 0.08 + glanceFlower * 0.16 - cheer * 0.06;
    let headRoll = Math.sin(t * 1.1) * 0.11 + (feeling === "shy" ? 0.16 : 0) + glanceFlower * 0.1;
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

    // 7. 6-joint billowing back streamer ribbons (LFeelerA1..6 & RFeelerA1..6)
    const ribbonAmp = flying ? 0.24 : dancing ? 0.2 : 0.14;
    const ribbonFreq = flying ? 4.2 : 2.7;
    bLRibbon.forEach((b, i) => {
      const wave = Math.sin(t * ribbonFreq - i * 0.62);
      const sway = Math.cos(t * (ribbonFreq * 0.72) - i * 0.55);
      turnBone(b, RIGHT, (i === 0 ? -0.14 : 0) + wave * (ribbonAmp * (0.65 + i * 0.16)));
      turnBone(b, UP, (i === 0 ? 0.18 : 0) + sway * (0.08 + i * 0.025));
    });
    bRRibbon.forEach((b, i) => {
      const wave = Math.sin(t * ribbonFreq - i * 0.62 + 0.85);
      const sway = Math.cos(t * (ribbonFreq * 0.72) - i * 0.55 + 0.85);
      turnBone(b, RIGHT, (i === 0 ? -0.14 : 0) + wave * (ribbonAmp * (0.65 + i * 0.16)));
      turnBone(b, UP, (i === 0 ? -0.18 : 0) - sway * (0.08 + i * 0.025));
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
      mouth = "openWide";
      // During a joyful poke/wish, Jirachi's iconic golden-teal Belly Third Eye peeks open!
      belly = pokeEnv > 0.55 ? "open" : "half";
    } else if (cheer > 0.45 || feeling === "happy" || feeling === "love" || glanceFlower > 0.35 || sniffing) {
      eye = isBlinking ? "closed" : (cheer > 0.65 || feeling === "love" || sniffing ? "happy" : "open");
      mouth = cheer > 0.65 ? "openWide" : "openSmall";
    } else {
      eye = isBlinking ? "closed" : blinkHalf ? "half" : "open";
      // Subtle cheerful breathing smile cadence (alternates cute closed smile & gentle open smile)
      const talkBeat = (t % 5.4);
      mouth = talkBeat > 1.6 && talkBeat < 2.5 ? "openSmall" : "smile";
    }

    // Also let the True Belly Eye gently peek once every ~14 seconds while making a wish!
    const wishCycle = t % 14.0;
    if (belly === "closed" && wishCycle > 11.4 && wishCycle < 13.0) {
      belly = wishCycle > 11.7 && wishCycle < 12.7 ? "open" : "half";
    }

    setUv(rig.eyeTex, EYE_FRAMES[eye]);
    setUv(rig.mouthTex, MOUTH_FRAMES[mouth]);
    setUv(rig.bellyTex, BELLY_FRAMES[belly]);

    // 10. Lock held single flower OR bouquet directly onto Jirachi's live hand bone(s)!
    if (holding) {
      group.updateWorldMatrix(true, true);
      group.getWorldQuaternion(groupInvQ).invert();
      if (holding === "stem" && bRHand) {
        bRHand.o.getWorldPosition(handRWorld);
        bRHand.o.getWorldQuaternion(handRQuat);
        // Sit the stem naturally inside Jirachi's right hand, slightly outward (-X) & forward (+Z) so the bloom clears its face!
        group.worldToLocal(tmpV.copy(handRWorld));
        tmpV.x -= 0.055;
        tmpV.z += 0.055;
        tmpV.y -= 0.025;
        stemHolder.position.copy(tmpV);
        // Lean slightly outward (+Z tilts +Y toward -X) so rose/tulip/sunflower never overlaps Jirachi's right eye
        stemHolder.rotation.set(0.14 + Math.sin(t * 1.8) * 0.04, 0, 0.28 + Math.cos(t * 1.5) * 0.04);
        stemHolder.visible = true;
      } else if (holding === "bunch" && bLHand && bRHand) {
        bLHand.o.getWorldPosition(handLWorld);
        bRHand.o.getWorldPosition(handRWorld);
        tmpV2.copy(handLWorld).add(handRWorld).multiplyScalar(0.5);
        group.worldToLocal(tmpV.copy(tmpV2));
        // Tuck the bouquet cleanly between both hands, slightly forward so blooms show lushly without clipping the smile
        tmpV.z += 0.095;
        tmpV.y -= 0.04;
        bunchHolder.position.copy(tmpV);
        bunchHolder.rotation.set(0.24 + Math.sin(t * 1.65) * 0.04, bodyYaw * 0.35, bodyTiltZ * 0.6);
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
    animateFrame(motion ? 0 : 2.2, motion ? 0 : 2.2);
    onReady?.();
  }).catch(() => {
    onReady?.();
  });

  const update = (t: number) => {
    if (born < 0) born = t;
    if (motion) animateFrame(t - born, t);
    else animateFrame(2.2, 2.2);
  };

  const poke = () => {
    pokeStart = born >= 0 ? Math.max(0, (performance.now() * 0.001)) : 0;
    // Sync pokeStart to the live animation clock on next update via sentinel
    pokePending = true;
  };
  let pokePending = false;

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
  };
}
