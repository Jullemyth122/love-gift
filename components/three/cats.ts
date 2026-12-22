// Cats beside the flowers, all real artists' models: the short-haired house cat and the kitten (house-cats.ts), and
// Fripouille, the ginger cat who walks about (below). A "Maine Coon" or "Persian" is the house cat in a fitting coat.
// The breed code further down drove our own homemade long-haired models (blender/cat_breeds.py), no longer shown since
// 2026-11-28; its rig and Poser (bone by bone, every frame) now move Fripouille. Every cat breathes, follows what
// interests it with its head (a butterfly above all, else the flowers, a friend, or you) and plays with butterflies.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { smooth } from "./flora";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";
import { houseCat, type CatModel } from "./house-cats";

export type CatBreed = "siamese" | "maine-coon" | "persian";
export const catBreeds: CatBreed[] = ["siamese", "maine-coon", "persian"];

/**
 * Scene units per metre. The flowers are shown far larger than life (a vase stands about 1.6 tall); a cat stays small
 * beside them (2026-11-28: "cat should be small"), well under the snowman (0.95) and the blocky people (1.12).
 */
export const CAT_SCALE = 1.7;
const SCALE = CAT_SCALE;
/** Roughly where the viewer is, in world space: in front of the scene, at eye height. */
const VIEWER = new THREE.Vector3(0, 0.55, 5);

/* ---------- Loading ---------- */

const templates = new Map<CatBreed, Promise<THREE.Object3D>>();

/** One shared model per breed, loaded on first use (a failed download can be retried by the next scene). */
function template(breed: CatBreed) {
  if (!templates.has(breed)) {
    const promise = loadModel(`/models/cat-${breed}.v1.glb`).then(scene => {
      scene.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      share(scene);
      return scene;
    });
    promise.catch(() => templates.delete(breed));
    templates.set(breed, promise);
  }
  return templates.get(breed)!;
}

/** The coat a cat named by its color wears: a cat's, or a kitten's (fewer, as its painted markings allow). */
const NAMED: Record<string, { model: CatModel; coat: string }> = {
  "black cat": { model: "shorthair", coat: "black" }, "gray cat": { model: "shorthair", coat: "gray" },
  "ginger cat": { model: "shorthair", coat: "ginger" }, "brown cat": { model: "shorthair", coat: "brown-tabby" },
  tabby: { model: "shorthair", coat: "brown-tabby" }, "white cat": { model: "shorthair", coat: "white" },
  "cream cat": { model: "shorthair", coat: "cream" }, "silver tabby": { model: "shorthair", coat: "silver-tabby" },
  "tuxedo cat": { model: "shorthair", coat: "tuxedo" }, "calico cat": { model: "shorthair", coat: "calico" },
  siamese: { model: "shorthair", coat: "siamese" },
  kitten: { model: "kitten", coat: "white" }, "black kitten": { model: "kitten", coat: "black" },
  "gray kitten": { model: "kitten", coat: "gray" }, "ginger kitten": { model: "kitten", coat: "ginger" },
  "brown kitten": { model: "kitten", coat: "brown" }, "white kitten": { model: "kitten", coat: "white" },
  "cream kitten": { model: "kitten", coat: "cream" },
  // The coat names gifts made before 2026-11-28 carry.
  black: { model: "shorthair", coat: "black" }, gray: { model: "shorthair", coat: "gray" },
  ginger: { model: "shorthair", coat: "ginger" }, brown: { model: "shorthair", coat: "brown-tabby" },
};
/** A plain "cat" wears one of these, in turn from the scene's seed: the coats people have at home. */
const HOUSE_COATS = ["ginger", "brown-tabby", "black", "tuxedo", "gray", "calico", "silver-tabby", "white", "cream"];
/** A flower color said before "cat" or "kitten" ("an orange cat"), as the nearest real coat. */
const TINT_COATS: Record<string, [string, string]> = {
  orange: ["ginger", "ginger"], peach: ["ginger", "ginger"], coral: ["ginger", "ginger"], gold: ["ginger", "ginger"], yellow: ["cream", "cream"],
  white: ["white", "white"], ivory: ["white", "white"], cream: ["cream", "cream"], champagne: ["cream", "cream"],
  silver: ["silver-tabby", "gray"], gray: ["gray", "gray"], black: ["black", "black"], brown: ["brown-tabby", "brown"], chocolate: ["brown-tabby", "brown"],
};

export type CatLook = { breed: CatBreed; coat?: string } | { model: CatModel; coat: string; tint?: string } | { walker: "fripouille"; coat?: WalkerCoat };
/** Fripouille's coats: its own ginger and white, and its ginger re-dyed (cat-coats/fripouille-<coat>.webp). */
export type WalkerCoat = "ginger" | "black" | "gray" | "cream" | "brown";
/** The walking cat's coat nearest each house-cat coat (white, calico and Siamese have none: they stay house cats). */
export const WALKER_COATS: Record<string, WalkerCoat> = {
  ginger: "ginger", black: "black", tuxedo: "black", gray: "gray", "silver-tabby": "gray", cream: "cream", "brown-tabby": "brown",
};

/**
 * Which cat to show. A Maine Coon or a Persian is its own long-haired model (a coat color asked for tints it); every
 * other cat is the rigged short-haired cat or the kitten, in the coat named ("black cat", "calico", "ginger kitten"), the
 * coat nearest a color said before it ("an orange cat"), or, for a plain "cat", one of the house coats in turn.
 */
export function catLook(species: string, index: number, tint?: { name: string; hex: string }): CatLook {
  const look = houseLook(species, index, tint);
  // A ginger (or orange) grown cat is Fripouille, the ginger-and-white cat who walks about.
  return "model" in look && look.model === "shorthair" && look.coat === "ginger" && !look.tint ? { walker: "fripouille" } : look;
}
function houseLook(species: string, index: number, tint?: { name: string; hex: string }): CatLook {
  // A Maine Coon or a Persian is the real rigged house cat (2026-11-28: the user chose real models over our homemade
  // long-haired ones): a brown tabby, or a white cat, or the coat nearest a color said with it.
  if (species === "maine-coon" || species === "persian") {
    const near = tint ? TINT_COATS[tint.name] : undefined;
    return { model: "shorthair", coat: near?.[0] ?? (species === "maine-coon" ? "brown-tabby" : "white") };
  }
  const named = NAMED[species];
  const model: CatModel = named?.model ?? "shorthair";
  if (named && (species !== "kitten" || !tint)) return named;
  if (tint) {
    const near = TINT_COATS[tint.name];
    if (near) return { model, coat: near[model === "kitten" ? 1 : 0] };
    return { model, coat: "white", tint: tint.hex };
  }
  return { model, coat: HOUSE_COATS[((index % HOUSE_COATS.length) + HOUSE_COATS.length) % HOUSE_COATS.length] };
}

/* ---------- The rig ---------- */

/** A bone at rest: its own rotation and place, and how it sits in the cat's model space. */
type Bone = { o: THREE.Object3D; q0: THREE.Quaternion; p0: THREE.Vector3; w: THREE.Quaternion; wInv: THREE.Quaternion; at: THREE.Vector3 };

/**
 * The model's axes (glTF, as exported): the cat looks along -z, up is +y, its own right is +x. So turning about +x
 * lifts the nose (and swings a hanging leg forward), turning about +y looks to its left.
 */
const RIGHT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1);

function measureRig(model: THREE.Object3D) {
  model.updateMatrixWorld(true);
  const bones = new Map<string, Bone>();
  model.traverse(o => {
    if (!(o as THREE.Bone).isBone) return;
    const w = o.getWorldQuaternion(new THREE.Quaternion());
    bones.set(o.name, { o, q0: o.quaternion.clone(), p0: o.position.clone(), w, wInv: w.clone().invert(), at: o.getWorldPosition(new THREE.Vector3()) });
  });
  // glTF strips dots from node names ("spine.01" arrives as "spine01"); look bones up by their Blender names.
  const bone = (name: string) => bones.get(name.replace(/[.:/[\]]/g, ""));
  // How the root bone's parent (the armature) sits in model space, to move the whole cat by a model-space offset.
  const rootParent = bone("root")?.o.parent;
  const armature = { qInv: rootParent?.getWorldQuaternion(new THREE.Quaternion()).invert() ?? new THREE.Quaternion(), scale: rootParent?.getWorldScale(new THREE.Vector3()) ?? new THREE.Vector3(1, 1, 1) };
  // The eyes: their own meshes riding on the head bone. A blink squashes each along its own most upright axis.
  const eyes: { o: THREE.Object3D; s0: THREE.Vector3; axis: "x" | "y" | "z" }[] = [];
  model.traverse(o => {
    if (!(o as THREE.Mesh).isMesh || !/^Eye_/i.test(o.name)) return;
    const m = new THREE.Matrix4().extractRotation(o.matrixWorld);
    const cols = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    m.extractBasis(cols[0], cols[1], cols[2]);
    const k = cols.map(c => Math.abs(c.y)).reduce((best, v, i, all) => (v > all[best] ? i : best), 0);
    eyes.push({ o, s0: o.scale.clone(), axis: (["x", "y", "z"] as const)[k] });
  });
  return { bones, bone, eyes, armature };
}

type Rig = ReturnType<typeof measureRig>;

/** One frame's pose: rotations in model space, gathered per bone, then set relative to each bone's rest. */
class Poser {
  private turns = new Map<Bone, THREE.Quaternion>();
  private lift = new THREE.Vector3();
  private q = new THREE.Quaternion();
  constructor(private rig: Rig) {}

  /** Turns a bone `angle` radians about `axis` (model space), after whatever it was given already this frame. */
  turn(name: string, axis: THREE.Vector3, angle: number) {
    const b = this.rig.bone(name);
    if (!b || !angle) return;
    const q = this.turns.get(b) ?? new THREE.Quaternion();
    q.premultiply(this.q.setFromAxisAngle(axis, angle));
    this.turns.set(b, q);
  }

  /** Moves the whole cat (its root bone) by `offset`, in model space. */
  shift(offset: THREE.Vector3) { this.lift.copy(offset); }

  commit() {
    for (const b of this.rig.bones.values()) {
      const t = this.turns.get(b);
      b.o.quaternion.copy(b.q0);
      if (t) b.o.quaternion.multiply(this.q.copy(b.wInv).multiply(t).multiply(b.w));
      b.o.position.copy(b.p0);
    }
    const root = this.rig.bone("root");
    if (root && this.lift.lengthSq()) root.o.position.add(this.lift.applyQuaternion(this.rig.armature.qInv).divide(this.rig.armature.scale));
    this.turns.clear();
    this.lift.set(0, 0, 0);
  }
}

/* ---------- Moves ---------- */

/** A hop of a curve: 0 before a, rising to 1 by b, holding, falling back to 0 between c and d. */
const span = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u));

/**
 * A paw swat with the cat's front leg on `side` (1 = its right, -1 = its left), `u` 0..1 through it, aimed `aim`
 * radians to its left: the paw lifts with the elbow and wrist curled, then whips out and down, and settles.
 */
function swat(p: Poser, side: number, u: number, aim: number, reach = 1) {
  const s = side > 0 ? ".R" : ".L";
  const lift = span(u, 0, 0.32, 0.78, 1), strike = span(u, 0.34, 0.46, 0.52, 0.72);
  p.turn(`upper_arm${s}`, RIGHT, (1.15 * lift + 0.45 * strike) * reach);
  p.turn(`upper_arm${s}`, UP, aim * 0.45 * lift);
  p.turn(`forearm${s}`, RIGHT, (-1.35 * lift + 1.05 * strike) * reach);
  p.turn(`front_foot${s}`, RIGHT, (0.9 * lift - 0.7 * strike) * reach);
  p.turn(`front_paw${s}`, RIGHT, 0.5 * lift - 0.5 * strike);
  // The weight goes onto the other three legs: the shoulders lean a touch away from the lifted paw.
  p.turn("spine.04", AHEAD, -side * 0.05 * lift);
  p.turn("spine.05", AHEAD, -side * 0.06 * lift);
}

/** Up on the hind legs (`up` 0..1): the body pivots back over the hind paws, which stay flat on the ground. */
function rear(p: Poser, rig: Rig, up: number) {
  // (A gentle stretch up, not a full rear: past ~25° the procedural body folds badly.)
  const a = 0.42 * up;
  if (!a) return;
  const pawR = rig.bone("hind_paw.R"), pawL = rig.bone("hind_paw.L"), root = rig.bone("root");
  if (!pawR || !pawL || !root) return;
  const pivot = pawR.at.clone().add(pawL.at).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromAxisAngle(RIGHT, a);
  p.turn("root", RIGHT, a);
  p.shift(root.at.clone().sub(pivot).applyQuaternion(q).add(pivot).sub(root.at));
  for (const s of [".L", ".R"]) {
    // The hind legs stay nearly upright under the body, and the feet flat.
    p.turn(`thigh${s}`, RIGHT, -a * 0.55);
    p.turn(`shin${s}`, RIGHT, -a * 0.15);
    p.turn(`hind_foot${s}`, RIGHT, -a * 0.2);
    p.turn(`hind_paw${s}`, RIGHT, -a * 0.1);
  }
  // A cat standing up arches its back the other way and holds its head level.
  p.turn("spine.02", RIGHT, a * 0.12);
  p.turn("spine.04", RIGHT, -a * 0.1);
}

/* ---------- The cast ---------- */

type CatCompany = {
  seed: number;
  /** Something fluttering about to play with (a butterfly, a bird in the air). */
  watch?: () => THREE.Object3D | null | undefined;
  /** The flowers, to sniff and bat at. */
  blooms?: THREE.Object3D[];
  /** Another cat (or anyone) to glance at now and then. */
  friend?: () => THREE.Object3D | null | undefined;
  /** Which way the walking cat may stroll, in the scene (and back); without it, it stays put. */
  wander?: THREE.Vector3;
  /** Someone the walking cat goes to and rubs against (a blocky person), instead of strolling. */
  cling?: () => THREE.Object3D | null | undefined;
  /** What stands that a walking cat goes round (the flowers, the vase): solid footprints, world x, z, radius triples. */
  keepOff?: (low: number, high: number) => Float32Array | null | undefined;
};
export type CatCast = CatLook & CatCompany;

/** What a cat does by itself, in a loop (seconds): look at you, sniff the flowers, bat at one, look round. */
const ALONE = { length: 15, sniff: [3.2, 6.4], bat: [6.4, 7.8], friend: [10.5, 12.5] } as const;
/** With a butterfly about: how often it swats or rears up at it. */
/** (Every 6.5 s: a swat or a stretch up at it, then a while just watching it, so it never looks frantic.) */
const PLAY_EVERY = 6.5, SWAT_TIME = 1.35, REAR_TIME = 2.4;

/** A cat beside the flowers. Its model loads in the background; `onReady` runs once it's in. */
export function catCast(cast: CatCast, onReady?: () => void, motion = true): Critter {
  const critter = "walker" in cast ? walkingCat(cast, onReady, motion) : "model" in cast ? houseCat(cast, onReady, motion) : breedCat(cast, onReady, motion);
  critter.object.userData.isCat = true;
  return critter;
}

/** A Maine Coon or a Persian, posed bone by bone. */
function breedCat(cast: { breed: CatBreed; coat?: string } & CatCompany, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  body.rotation.y = Math.PI; // the model looks along -z; the scene's front is +z
  let rig: Rig | null = null, poser: Poser | null = null, model: THREE.Object3D | null = null;
  const offset = (cast.seed % 97) * 0.37; // so two cats never move in step

  template(cast.breed).then(scene => {
    model = cloneSkinned(scene);
    if (cast.coat) recolor(model, cast.coat);
    // Its bones are measured at rest and unscaled: everything the cat works out is in metres, in its own axes.
    rig = measureRig(model);
    poser = new Poser(rig);
    model.scale.setScalar(SCALE);
    body.add(model);
    if (!motion) frame(0);
  }).catch(() => {}).finally(() => onReady?.());

  // Gaze, eased: where the head is turned (yaw, pitch).
  const gaze = { yaw: 0, pitch: 0, set: false };
  const target = new THREE.Vector3(), headAt = new THREE.Vector3(), tmp = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3();
  let last = 0, sniffAt: THREE.Object3D | null = null;

  /** The point in world space the cat wants to look at, and what it's doing about it, at `t` seconds. */
  const plan = (t: number) => {
    const flutter = cast.watch?.();
    if (flutter) {
      flutter.getWorldPosition(target);
      const k = t % PLAY_EVERY;
      return { look: target, act: k < REAR_TIME ? "play" as const : "watch" as const, u: k / REAR_TIME };
    }
    const k = t % ALONE.length;
    if (k >= ALONE.sniff[0] && k < ALONE.bat[1] && cast.blooms?.length) {
      // The nearest flower to its nose, chosen as it starts to sniff.
      if (!sniffAt) {
        model!.updateMatrixWorld(true);
        const head = rig!.bone("head")!.o.getWorldPosition(headAt);
        sniffAt = cast.blooms.reduce((best, b) => (b.getWorldPosition(tmp).distanceTo(head) < best.getWorldPosition(target).distanceTo(head) ? b : best), cast.blooms[0]);
      }
      sniffAt.getWorldPosition(target);
      return { look: target, act: k < ALONE.bat[0] ? "sniff" as const : "bat" as const, u: k < ALONE.bat[0] ? (k - ALONE.sniff[0]) / (ALONE.sniff[1] - ALONE.sniff[0]) : (k - ALONE.bat[0]) / (ALONE.bat[1] - ALONE.bat[0]) };
    }
    sniffAt = null;
    const friend = k >= ALONE.friend[0] && k < ALONE.friend[1] ? cast.friend?.() : null;
    if (friend) { friend.getWorldPosition(target); target.y += 0.25; return { look: target, act: "look" as const, u: 0 }; }
    return { look: target.copy(VIEWER), act: "look" as const, u: 0 };
  };

  const frame = (time: number) => {
    if (!rig || !poser || !model) return;
    const t = time + offset, dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    const p = poser, intent = plan(motion ? t : offset);

    // Where to look, as seen from its head, in the model's own axes.
    model.updateMatrixWorld(true);
    const head = rig.bone("head")!;
    model.localToWorld(headAt.copy(head.at));
    model.worldToLocal(d.copy(intent.look)).sub(head.at);
    const sniffing = intent.act === "sniff" ? span(intent.u, 0, 0.2, 0.8, 1) : 0;
    let yaw = THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z), -1.15, 1.15);
    // (Looking up stops short of craning: past ~33° the long procedural neck stretched like a giraffe's.)
    let pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.75, 0.58);
    // A curious tilt now and then while it watches you.
    const tilt = intent.act === "look" ? 0.22 * span((t % 7) / 7, 0.3, 0.42, 0.62, 0.74) : 0;
    const ease = gaze.set && motion ? 1 - Math.exp(-dt * (intent.act === "play" || intent.act === "watch" ? 7 : 3.5)) : 1;
    gaze.yaw += (yaw - gaze.yaw) * ease;
    gaze.pitch += (pitch - gaze.pitch) * ease;
    gaze.set = true;
    yaw = gaze.yaw; pitch = gaze.pitch;

    // Breathing.
    const breath = Math.sin(t * 2.4) * 0.018;
    p.turn("spine.03", RIGHT, breath);
    p.turn("spine.04", RIGHT, -breath * 0.6);

    // Neck and head share the look: pitch first (in its own frame), then the turn.
    p.turn("neck.01", RIGHT, pitch * 0.2 - sniffing * 0.25);
    p.turn("neck.01", UP, yaw * 0.25);
    p.turn("neck.02", RIGHT, pitch * 0.3 - sniffing * 0.15);
    p.turn("neck.02", UP, yaw * 0.3);
    p.turn("head", RIGHT, pitch * 0.5 + sniffing * 0.2);
    p.turn("head", AHEAD, tilt);
    p.turn("head", UP, yaw * 0.45);
    // Sniffing: the neck reaches toward the flower, and the nose twitches.
    if (sniffing) p.turn("head", RIGHT, Math.sin(t * 22) * 0.03 * sniffing);

    // The tail: carried high and happy with a soft hook at the tip, swaying slowly; quick and twitchy while it plays.
    const playing = intent.act === "play" || intent.act === "watch";
    const raise = 0.75 + 0.15 * Math.sin(t * 0.35);
    const lifts = [-0.55, -0.42, -0.3, -0.18, -0.05, 0.12, 0.22, 0.26].map(l => l * raise * (playing ? 0.75 : 1));
    let up = 0;
    lifts.forEach((l, i) => {
      const name = `tail.${String(i + 1).padStart(2, "0")}`;
      p.turn(name, RIGHT, l);
      up -= l;
      // Sideways sway, about the axis that is sideways for this part of the tail as it now points.
      side.set(0, Math.cos(up), -Math.sin(up));
      const swing = playing ? Math.sin(t * 7 - i * 0.6) * 0.09 * (i / 7) : Math.sin(t * 1.3 - i * 0.45) * 0.07 * (0.3 + i / 7);
      p.turn(name, side, swing);
    });

    // Ears: pricked forward when it's interested, and a flick every few seconds.
    const flick = (phase: number) => span(((t + phase) % 5.3) / 5.3, 0.0, 0.03, 0.06, 0.12);
    for (const [s, sign, phase] of [[".R", 1, 0], [".L", -1, 2.4]] as const) {
      p.turn(`ear${s}`, AHEAD, sign * (0.28 * flick(phase) - (playing || sniffing ? 0.1 : 0)));
      p.turn(`ear${s}`, RIGHT, -0.1 * flick(phase));
    }

    // Play.
    const aim = THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z) - yaw, -1, 1);
    if (intent.act === "bat") swat(p, d.x > 0 ? 1 : -1, intent.u, aim, 0.85);
    if (intent.act === "play" && cast.watch?.()) {
      // High above its head: up on its hind legs, both paws batting. Otherwise one quick swat with the nearer paw.
      const high = d.y > 0.12 / SCALE;
      if (high) {
        const u = intent.u, upness = span(u, 0, 0.22, 0.8, 1);
        // (Only a small lift of the chest: the paws do the reaching. A full rear folded the procedural body badly.)
        rear(p, rig, upness * 0.45);
        swat(p, 1, THREE.MathUtils.clamp((u - 0.15) / 0.5, 0, 1), 0, 0.7);
        swat(p, -1, THREE.MathUtils.clamp((u - 0.4) / 0.5, 0, 1), 0, 0.7);
      } else {
        const u = THREE.MathUtils.clamp(intent.u * (REAR_TIME / SWAT_TIME), 0, 1);
        swat(p, d.x > 0 ? 1 : -1, u, aim);
      }
    }

    // A blink every few seconds (a slow, contented one now and then).
    const bt = (t + 1.3) % 4.1, slow = Math.floor((t + 1.3) / 4.1) % 3 === 2;
    const shut = slow ? span(bt / 4.1, 0, 0.08, 0.16, 0.26) : span(bt / 4.1, 0, 0.02, 0.03, 0.05);
    for (const e of rig.eyes) { e.o.scale.copy(e.s0); e.o.scale[e.axis] *= 1 - 0.88 * shut; }

    p.commit();
  };

  return { object: group, update(t) { frame(motion ? t : 0); } };
}

/**
 * Gives a cat's coat a color asked for: each point takes the hue, keeping its own lightness so the markings, the pale
 * underside and the points still show. On the cat's own copy of the body (freed with the scene); the shared model is
 * untouched.
 */
function recolor(model: THREE.Object3D, tint: string) {
  const hue = new THREE.Color(tint), c = new THREE.Color();
  model.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.geometry.attributes.color) return;
    const g = mesh.geometry.clone();
    g.userData = {};
    const color = g.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < color.count; i++) {
      c.setRGB(color.getX(i), color.getY(i), color.getZ(i));
      const light = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      c.copy(hue).multiplyScalar(0.25 + 1.25 * light);
      color.setXYZ(i, Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
    }
    color.needsUpdate = true;
    mesh.geometry = g;
  });
}

/* ---------- Fripouille, the walking cat ---------- */

// "3d modelling my cat: Fripouille" by guillaume bolis (Sketchfab, CC BY 4.0): a ginger-and-white cat standing on all
// fours, rigged (34 bones) but with no animation of its own (blender/cats/pack_fripouille.py). We move it here, bone by
// bone: it strolls out from the flowers and back, turning round at the end, sniffs the ground, then stands and looks
// round, its tail up and swaying as it walks.

const FRIP_FILE = "/models/cat-fripouille.v1.glb";
/** Standing, to the tips of its ears: a little over 30 cm. */
const FRIP_HEIGHT = 0.5;
/** How far each leg swings forward and back from upright as it walks (radians). */
const WALK_SWING = 0.3;
/** The share of each step a paw spends planted on the ground. */
const STANCE = 0.62;
/** Its bones (as glTF names them). Each leg: shoulder or hip, then down to the toes. */
const FRIP = {
  pelvis: "Bone_01", spine: "Bone001_02", chest: "Bone002_03", neck: "Bone003_04", head: "Bone004_05",
  tail: ["Bone005_014", "Bone006_015", "Bone007_016", "Bone008_017", "Bone009_018", "Bone010_019"],
  rf: ["Bone015_06", "Bone016_07", "Bone017_08", "Bone018_09"], lf: ["Bone019_010", "Bone020_011", "Bone021_012", "Bone022_013"],
  rh: ["Bone011_020", "Bone012_021", "Bone013_022", "Bone014_023"], lh: ["Bone023_024", "Bone024_00", "Bone025_025", "Bone026_026"],
} as const;

let fripTemplate: Promise<THREE.Object3D> | null = null;
function fripouille() {
  if (!fripTemplate) {
    // (Its coat comes in on its own, like the house cat's coats: the copy inside the model drew dark in the scene.)
    const coat = new THREE.TextureLoader().loadAsync("/models/cat-coats/fripouille.webp").then(texture => {
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.userData.shared = true;
      return texture;
    });
    fripTemplate = Promise.all([loadModel(FRIP_FILE), coat]).then(([scene, texture]) => {
      scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        const material = mesh.material as THREE.MeshStandardMaterial;
        if (/^eye/i.test(mesh.name) || /^eye/i.test(material.name)) {
          // Glossy wet feline eyes with lively catchlights and zero hollow dark AO.
          material.roughness = 0.05; material.metalness = 0.0; material.envMapIntensity = 1.8;
          mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
        } else {
          mesh.castShadow = true;
          material.roughness = 0.78;
          if (material.map) { material.map = texture; material.needsUpdate = true; }
        }
      });
      share(scene);
      return scene;
    });
    fripTemplate.catch(() => { fripTemplate = null; });
  }
  return fripTemplate;
}

const walkerCoats = new Map<string, Promise<THREE.Texture>>();
/** A re-dyed coat for the walking cat, shared by every cat wearing it. */
function walkerCoat(coat: WalkerCoat) {
  if (!walkerCoats.has(coat)) {
    const promise = new THREE.TextureLoader().loadAsync("/models/cat-coats/fripouille-" + coat + ".webp").then(texture => {
      texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.userData.shared = true;
      return texture;
    });
    promise.catch(() => walkerCoats.delete(coat));
    walkerCoats.set(coat, promise);
  }
  return walkerCoats.get(coat)!;
}

/**
 * Its day with someone it loves, in seconds, besides its walks (which take as long as the way is long): wait, walk over,
 * rub along their legs (a slow pass, a little loop out and round, another pass), walk back home and round to face you,
 * look up at them.
 */
const CLING = { wait: 1.6, look: 2.4 };
/** How long a cat that's going to someone waits first, while the scene grows in (it reads the way round the flowers then). */
const SETTLE_IN = 3;
/** Rubbing: half the length of a pass along their legs, and how far out its loop round goes (its own units). */
const RUB_HALF = 0.1, RUB_LOOP = 0.3;

/**
 * Its day, in seconds, besides its walks: look at you, (walk out), stop and look round, (turn back on a little loop, walk
 * home and round to face you), sniff, chase its tail, look round.
 */
const STROLL = { wait: 2.4, pause: 1.6, sniff: 2.4, chase: 5.6, look: 4.4 };
const AHEAD_Z = new THREE.Vector3(0, 0, 1);
/** How wide its turn round is, at the far end of a stroll. */
const TURN_WIDTH = 0.22;
/** The handles that make a cubic curve a round half circle `width` across (a U-turn as round as a cat walks it). */
const uTurn = (width: number) => (4 / 3) * (width / 2);
/**
 * A cat's unhurried walk (its own units a second, about a third of its length): on its way, rubbing past someone's legs,
 * and turning round at home. Faster than this and a cat is trotting.
 */
const WALK_SPEED = 0.13, RUB_SPEED = 0.085, HOME_TURN_SPEED = 0.09;
/** How tight its turn round at home is: it walks it, round a little circle, its body curved along it. */
const HOME_TURN = 0.15;
/** How long a walk of `length` takes at `speed`, easing into its stride and out of it (see `pace`). */
const walkTime = (length: number, speed: number) => Math.max(0.8, length / (speed * (1 - PACE_RAMP)));

/**
 * Where a cat walks: smooth curves (cubic Beziers, in the ground plane) measured out by distance. A cat only ever walks
 * forward along one, facing the way it goes: it never slides sideways or backward.
 */
class WalkPath {
  private pieces: number[][] = [];
  private sums: Float32Array[] = [];
  length = 0;
  clear() { this.pieces.length = 0; this.sums.length = 0; this.length = 0; return this; }
  /** A piece from (x0, z0) to (x3, z3), leaving toward (x1, z1) and arriving from (x2, z2). */
  add(x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number) {
    const piece = [x0, z0, x1, z1, x2, z2, x3, z3], sums = new Float32Array(PATH_STEPS + 1);
    let px = x0, pz = z0;
    for (let i = 1; i <= PATH_STEPS; i++) {
      const u = i / PATH_STEPS, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      const x = a * x0 + b * x1 + c * x2 + d * x3, z = a * z0 + b * z1 + c * z2 + d * z3;
      sums[i] = sums[i - 1] + Math.hypot(x - px, z - pz);
      px = x; pz = z;
    }
    this.pieces.push(piece); this.sums.push(sums); this.length += sums[PATH_STEPS];
    return this;
  }
  /** The place `s` along it (into `out`), returning the way it heads there (a turn about up: 0 faces +z). */
  at(s: number, out: THREE.Vector3) {
    let i = 0;
    s = Math.max(0, Math.min(this.length, s));
    while (i < this.pieces.length - 1 && s > this.sums[i][PATH_STEPS]) { s -= this.sums[i][PATH_STEPS]; i++; }
    const p = this.pieces[i], sums = this.sums[i];
    if (!p) { out.set(0, 0, 0); return 0; }
    let j = 1;
    while (j < PATH_STEPS && sums[j] < s) j++;
    const u = (j - 1 + (s - sums[j - 1]) / Math.max(1e-9, sums[j] - sums[j - 1])) / PATH_STEPS, v = 1 - u;
    out.set(v * v * v * p[0] + 3 * v * v * u * p[2] + 3 * v * u * u * p[4] + u * u * u * p[6], 0, v * v * v * p[1] + 3 * v * v * u * p[3] + 3 * v * u * u * p[5] + u * u * u * p[7]);
    // The way it heads: the curve's own direction (a hair along, where that's still).
    const w = Math.min(1, Math.max(0, u)), q = 1 - w;
    let dx = 3 * q * q * (p[2] - p[0]) + 6 * q * w * (p[4] - p[2]) + 3 * w * w * (p[6] - p[4]);
    let dz = 3 * q * q * (p[3] - p[1]) + 6 * q * w * (p[5] - p[3]) + 3 * w * w * (p[7] - p[5]);
    if (Math.hypot(dx, dz) < 1e-6) { dx = p[6] - p[0]; dz = p[7] - p[1]; }
    return Math.atan2(dx, dz);
  }
}
const PATH_STEPS = 40;

/**
 * Through a walk from a standstill to a standstill, `u` 0..1 of its time: how far along it is (0..1) and how fast it's
 * going (0..1): it eases into its stride and out of it.
 */
const PACE_RAMP = 0.2;
function pace(u: number, ramp = PACE_RAMP): [number, number] {
  u = Math.max(0, Math.min(1, u));
  const rise = (x: number) => x * x * x - (x * x * x * x) / 2; // (the distance covered, easing up to speed)
  let far: number, speed: number;
  if (u < ramp) { far = ramp * rise(u / ramp); speed = smooth(0, ramp, u); }
  else if (u > 1 - ramp) { far = 1 - ramp - ramp * rise((1 - u) / ramp); speed = smooth(0, ramp, 1 - u); }
  else { far = ramp / 2 + (u - ramp); speed = 1; }
  return [far / (1 - ramp), speed];
}
/** The difference between two headings, the short way round. */
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** How far it strolls out (scene units, at its own size) — stays gracefully framed beside the flowers. */
export const STROLL_REACH = 0.34;

/** The walking cat beside the flowers. It strolls along `wander` (a direction in the scene) and back; without one it stays put. */
function walkingCat(cast: CatCompany & { coat?: WalkerCoat }, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group(), body = new THREE.Group(), facing = new THREE.Group();
  group.add(body);
  body.add(facing);
  // (Where the cat really is as it walks about, for those it visits to look down at it.)
  group.userData.body = body;
  let rig: Rig | null = null, poser: Poser | null = null, model: THREE.Object3D | null = null;
  const offset = (cast.seed % 97) * 0.37;
  // Its own axes, in model space: ahead (level), up, and to its right.
  const ahead = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** Its legs' stride (scene units), and where its head is (in the facing frame), set once it's measured. */
  let stride = 0.2;
  const headAt = new THREE.Vector3(), tmpSide = new THREE.Vector3();

  Promise.all([fripouille(), cast.coat && cast.coat !== "ginger" ? walkerCoat(cast.coat) : null]).then(([scene, coat]) => {
    model = cloneSkinned(scene);
    // A re-dyed coat: its own copy of the fur material (the model's is shared).
    if (coat) model.traverse(o => {
      const mesh = o as THREE.SkinnedMesh;
      const material = mesh.isSkinnedMesh ? (mesh.material as THREE.MeshStandardMaterial) : null;
      if (material?.map) { const own = material.clone(); own.map = coat; mesh.material = own; }
    });
    rig = measureRig(model);
    poser = new Poser(rig);
    const at = (name: string) => rig!.bone(name)?.at ?? new THREE.Vector3();
    ahead.subVectors(at(FRIP.head), at(FRIP.pelvis)).setY(0).normalize();
    right.crossVectors(ahead, up).normalize();
    // Feet on the ground, ears FRIP_HEIGHT up, its middle over the group's origin, looking along +z. Measured from the
    // body itself as it stands (its skeleton's end bones reach below the paws: measured by them it floated).
    const bounds = new THREE.Box3(), part = new THREE.Box3();
    model.updateMatrixWorld(true);
    model.traverse(o => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.computeBoundingBox();
      bounds.union(part.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld));
    });
    const floor = bounds.min.y, top = bounds.max.y;
    const s = FRIP_HEIGHT / (top - floor);
    const mid = at(FRIP.pelvis).clone().add(at(FRIP.chest)).multiplyScalar(0.5);
    model.scale.setScalar(s);
    model.position.set(-mid.x * s, -floor * s, -mid.z * s);
    facing.rotation.y = -Math.atan2(ahead.x, ahead.z);
    facing.add(model);
    headAt.copy(at(FRIP.head)).multiplyScalar(s).add(model.position);
    for (const bones of [FRIP.rf, FRIP.lf, FRIP.rh, FRIP.lh]) legSide.set(bones[0], Math.sign(tmpSide.subVectors(at(bones[0]), mid).dot(right)) || 1);
    const leg = at(FRIP.rf[0]).y - at(FRIP.rf[3]).y;
    // How far a paw travels under the body from the front of its swing to the back.
    stride = 2 * leg * s * Math.sin(WALK_SWING);
    frame(0);
  }).catch(() => {}).finally(() => onReady?.());

  const target = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), dir = new THREE.Vector3();
  const across = new THREE.Vector3(), front = new THREE.Vector3(), personAt = new THREE.Vector3(), homeAt = new THREE.Vector3(), toPerson = new THREE.Vector3(), stopAt = new THREE.Vector3(), local = new THREE.Vector3(), tmpV = new THREE.Vector3();
  const gaze = { yaw: 0, pitch: 0, set: false };
  let last = 0, tailPace = 1.3, tailPhase = 0, swatting = 0, swatSide = 1, gait = 0, lastYaw = 0, pokedAt = -Infinity;
  const lastAt = new THREE.Vector3();
  const eased = { walking: 0, sniff: 0, rub: 0, bend: 0 };
  const path = new WalkPath();
  /** How far its walks there and back bow out to keep clear, worked out once for where it's going. */
  const bows = { goTrip: -1, backTrip: -1, go: 0, back: 0, arrive: 0 };
  const probe = new THREE.Vector3();
  /**
   * The least bow (out toward you) that keeps a walk clear of everything standing in the scene (its body: its middle
   * and a little before and behind it); a fair one when nothing is clear.
   */
  const clearBow = (build: (bow: number) => unknown) => {
    group.updateMatrixWorld(true);
    const size = group.getWorldScale(probe).x, floor = group.getWorldPosition(probe).y;
    const keep = cast.keepOff?.(floor + 0.03 * size, floor + 0.5 * size);
    if (!keep?.length) return 0.12;
    const reach = 0.075 * size;
    const blocked = () => {
      for (let s = 0; s <= path.length; s += 0.025) {
        const heading = path.at(s, tmpV);
        for (const off of [-0.15, 0, 0.15]) {
          probe.set(tmpV.x + Math.sin(heading) * off, 0, tmpV.z + Math.cos(heading) * off);
          group.localToWorld(probe);
          for (let i = 0; i < keep.length; i += 3) if (Math.hypot(keep[i] - probe.x, keep[i + 1] - probe.z) < keep[i + 2] + reach) return true;
        }
      }
      return false;
    };
    for (let bow = 0; bow <= 0.72; bow += 0.08) { build(bow); if (!blocked()) return bow; }
    return 0.4;
  };
  /** Which side each leg is on (1: its right), for keeping its paws in a narrow line under it. */
  const legSide = new Map<string, number>();

  const frame = (time: number) => {
    if (!rig || !poser || !model) return;
    const p = poser, R = right;
    const t = motion ? time + offset : 0, dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    // The way out across the scene, and the way toward you, in the group's own frame.
    group.getWorldQuaternion(q).invert();
    dir.copy(cast.wander ?? AHEAD_Z).applyQuaternion(q).setY(0).normalize();
    front.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    let yaw = 0, walking = 0, sniff = 0, chase = 0, bend = 0;
    body.position.set(0, 0, 0);
    /** Walks `u` 0..1 of the way along the path: where it is, the way it faces, how fast it steps, how it bends into a turn. */
    const walk = (u: number) => {
      const [far, speed] = pace(u);
      const at = far * path.length;
      yaw = path.at(at, body.position);
      // (How sharply the way turns just ahead: its body curves along it.)
      bend = THREE.MathUtils.clamp(turnBetween(yaw, path.at(Math.min(path.length, at + 0.08), tmpV)) / 0.8, -1, 1) * Math.min(1, speed * 3);
      walking = speed;
      return at;
    };
    /**
     * Walking home from (x, z): the way it comes in, and where it stops to walk the last little curve round to face you
     * (a turn of `turn`), ending just at home.
     */
    const homeward = (x: number, z: number) => {
      const arrive = Math.atan2(-x, -z), turn = turnBetween(arrive, 0), side = Math.sign(turn) || 1;
      return { arrive, turn, ex: side * HOME_TURN * (1 - Math.cos(arrive)), ez: side * HOME_TURN * Math.sin(arrive) };
    };
    /**
     * Home, it walks round to face you on a little curve, `u` 0..1 through it: forward all the way, its body curved along
     * it, never turning on the spot.
     */
    const turnHome = (from: number, u: number) => {
      const turn = turnBetween(from, 0), side = Math.sign(turn) || 1, [far, speed] = pace(u);
      const h = from + turn * far;
      body.position.set(side * HOME_TURN * (1 - Math.cos(h)), 0, side * HOME_TURN * Math.sin(h));
      yaw = h; walking = speed * Math.min(1, Math.abs(turn) * 1.5);
      bend = side * Math.min(1, Math.abs(turn) * 2) * Math.min(1, speed * 3);
    };
    const homeTurnTime = (from: number) => walkTime(HOME_TURN * Math.abs(turnBetween(from, 0)), HOME_TURN_SPEED);
    /** The last piece of a walk home, from (x, z) leaving the way (dx, dz) points. */
    const toHome = (x: number, z: number, dx: number, dz: number) => {
      const home = homeward(x, z);
      return path.add(x, z, x + dx, z + dz, home.ex - Math.sin(home.arrive) * 0.2, home.ez - Math.cos(home.arrive) * 0.2, home.ex, home.ez);
    };

    // On its own: out, a stop to look round, then back home on a little loop that turns it round toward you.
    const S = STROLL;
    const px = dir.x * STROLL_REACH, pz = dir.z * STROLL_REACH;
    let sx = dir.z, sz = -dir.x;
    if (sx * front.x + sz * front.z < 0) { sx = -sx; sz = -sz; }
    const qx = px + sx * TURN_WIDTH, qz = pz + sz * TURN_WIDTH;
    const outWay = () => path.clear().add(0, 0, 0, 0.16, px - dir.x * 0.2, pz - dir.z * 0.2, px, pz);
    const backWay = () => {
      const u = uTurn(TURN_WIDTH);
      path.clear().add(px, pz, px + dir.x * u, pz + dir.z * u, qx + dir.x * u, qz + dir.z * u, qx, qz);
      toHome(qx, qz, -dir.x * 0.22, -dir.z * 0.22);
    };
    const roams = !!cast.wander && !cast.cling;
    const tOut = roams ? walkTime(outWay().length, WALK_SPEED) : 0, tBack = roams ? (backWay(), walkTime(path.length, WALK_SPEED)) : 0;
    const strollArrive = homeward(qx, qz).arrive, tHome = roams ? homeTurnTime(strollArrive) : 0;
    const roam = roams ? tOut + S.pause + tBack + tHome : 0;
    let k = motion ? t % (S.wait + roam + S.sniff + S.chase + S.look) : 0;
    if (k >= S.wait && k < S.wait + roam) {
      k -= S.wait;
      if (k < tOut) { outWay(); walk(k / tOut); }
      else if ((k -= tOut) < S.pause) { body.position.set(px, 0, pz); yaw = Math.atan2(dir.x, dir.z); }
      else if ((k -= S.pause) < tBack) { backWay(); walk(k / tBack); }
      else turnHome(strollArrive, (k - tBack) / tHome);
    } else if (k >= S.wait + roam) {
      k -= S.wait + roam;
      if (k < S.sniff) sniff = span(k / S.sniff, 0, 0.25, 0.7, 1);
      else if ((k -= S.sniff) < S.chase) {
        // Once round after its tail, starting and stopping gently, on a little circle about its hips, its body curled
        // round into the turn, head to tail.
        const u = k / S.chase;
        chase = span(u, 0, 0.12, 0.88, 1);
        yaw = Math.PI * 2 * smooth(0.06, 0.94, u);
        walking = 0.6 * chase;
        bend = chase;
      }
    }
    body.rotation.y = yaw;
    if (chase) body.position.add(tmpV.set(Math.sin(yaw) * 0.07, 0, (Math.cos(yaw) - 1) * 0.07));

    // With someone it loves about: it walks over, rubs along their legs (cheek first, its body curving round them, its
    // tail wrapping them), loops round and rubs again, then walks back home and stands looking up at them.
    let rub = 0, personSide = 0;
    const person = cast.cling?.();
    if (person) {
      walking = 0; sniff = 0; chase = 0; bend = 0; yaw = 0;
      body.position.set(0, 0, 0);
      const C = CLING;
      group.updateMatrixWorld(true);
      // Its pass: across the front of their legs (between them and you), its side brushing their shins; visiting a cat,
      // past the front of its face. Out of it, it loops round toward you.
      const ps = person.getWorldScale(tmpV).x, cs = group.getWorldScale(local).x, visitingCat = !!person.userData.isCat;
      ((person.userData.body as THREE.Object3D | undefined) ?? person).getWorldPosition(personAt);
      group.getWorldPosition(homeAt);
      toPerson.set(VIEWER.x - personAt.x, 0, VIEWER.z - personAt.z).normalize(); // (from them toward you)
      stopAt.copy(personAt).addScaledVector(toPerson, (visitingCat ? 0.3 : 0.075) * ps + 0.07 * cs).setY(homeAt.y);
      across.set(toPerson.z, 0, -toPerson.x);
      if (across.dot(local.subVectors(stopAt, homeAt)) < 0) across.negate(); // (on, away from home)
      /** A direction in the scene, in the group's own frame. */
      const inGroup = (d: THREE.Vector3) => {
        group.worldToLocal(tmpV.copy(stopAt));
        return group.worldToLocal(d.add(stopAt)).sub(tmpV).setY(0).normalize();
      };
      inGroup(across); inGroup(toPerson);
      group.worldToLocal(stopAt).setY(0);
      const ax = across.x, az = across.z;
      const h = RUB_HALF, ox = toPerson.x * RUB_LOOP, oz = toPerson.z * RUB_LOOP;
      const Ax = stopAt.x - ax * h, Az = stopAt.z - az * h, Bx = stopAt.x + ax * h, Bz = stopAt.z + az * h;
      const Tx = Bx + ox, Tz = Bz + oz, Nx = Ax + ox, Nz = Az + oz, third = (2 * h) / 3, u = uTurn(RUB_LOOP);
      // There and back it goes round in front of the flowers (bowing out toward you, as little as it can), never through
      // them or the vase.
      /** The walk there, by way of a point bowed `bow` out toward you halfway. */
      const goVia = (bow: number) => {
        const wx = Ax / 2 + front.x * bow, wz = Az / 2 + front.z * bow, dl = Math.hypot(Ax, Az) || 1, dx = Ax / dl, dz = Az / dl, k = dl * 0.22;
        return path.clear().add(0, 0, 0, 0.2, wx - dx * k, wz - dz * k, wx, wz).add(wx, wz, wx + dx * k, wz + dz * k, Ax - ax * 0.2, Az - az * 0.2, Ax, Az);
      };
      /** Rubbing: a pass along their legs, a round loop out toward you and back (two half circles), and another pass. */
      const rubWay = () => path.clear()
        .add(Ax, Az, Ax + ax * third, Az + az * third, Bx - ax * third, Bz - az * third, Bx, Bz)
        .add(Bx, Bz, Bx + ax * u, Bz + az * u, Tx + ax * u, Tz + az * u, Tx, Tz)
        .add(Tx, Tz, Tx - ax * third, Tz - az * third, Nx + ax * third, Nz + az * third, Nx, Nz)
        .add(Nx, Nz, Nx - ax * u, Nz - az * u, Ax - ax * u, Az - az * u, Ax, Az)
        .add(Ax, Az, Ax + ax * third, Az + az * third, Bx - ax * third, Bz - az * third, Bx, Bz);
      /** The walk back: on from the last pass, turning out toward you, round to home by way of a point bowed out halfway. */
      const backVia = (bow: number) => {
        const wx = Tx / 2 + front.x * bow, wz = Tz / 2 + front.z * bow, dl = Math.hypot(Tx, Tz) || 1, dx = -Tx / dl, dz = -Tz / dl, k = dl * 0.22;
        path.clear()
          .add(Bx, Bz, Bx + ax * u, Bz + az * u, Tx + ax * u, Tz + az * u, Tx, Tz)
          .add(Tx, Tz, Tx - ax * 0.2, Tz - az * 0.2, wx - dx * k, wz - dz * k, wx, wz);
        toHome(wx, wz, dx * k, dz * k);
        return homeward(wx, wz).arrive;
      };
      // How long each part takes (from a usual bow, so its day keeps one steady length whatever the bows turn out).
      const tGo = walkTime(goVia(0.24).length, WALK_SPEED), tRub = walkTime(rubWay().length, RUB_SPEED);
      const tBack = walkTime((backVia(0.24), path.length), WALK_SPEED), tHome = homeTurnTime(backVia(0.24));
      const day = C.wait + tGo + tRub + tBack + tHome + C.look;
      // (It waits at home while the scene comes in, so that it sets off with everything in place.)
      const own = motion ? Math.max(0, time - SETTLE_IN) : 0;
      let c = own % day;
      // (Its bows: worked out as it sets off each way, and kept for the trip.)
      const trip = Math.floor(own / day);
      const homeWay = () => {
        if (bows.backTrip !== trip) { bows.backTrip = trip; bows.back = clearBow(backVia); }
        bows.arrive = backVia(bows.back);
      };
      if (c < C.wait) { /* (at home) */ }
      else if ((c -= C.wait) < tGo) {
        if (bows.goTrip !== trip) { bows.goTrip = trip; bows.go = clearBow(goVia); }
        goVia(bows.go); walk(c / tGo);
      }
      else if ((c -= tGo) < tRub) {
        rubWay();
        const at = walk(c / tRub), L = 2 * h, all = path.length;
        rub = Math.max(1 - smooth(L - 0.05, L + 0.02, at), smooth(all - L - 0.02, all - L + 0.05, at));
      }
      else if ((c -= tRub) < tBack) {
        // Home: on past them, it turns out toward you on a little loop and walks back.
        homeWay();
        walk(c / tBack);
      }
      else if ((c -= tBack) < tHome) { homeWay(); turnHome(bows.arrive, c / tHome); }
      body.rotation.y = yaw;
      // Which side of it they're on (1: its right).
      group.worldToLocal(local.copy(personAt)).sub(body.position);
      personSide = Math.sign(-Math.cos(yaw) * local.x + Math.sin(yaw) * local.z) || 1;
    }

    if (motion) {
      const k2 = 1 - Math.exp(-dt * 5);
      eased.walking += (walking - eased.walking) * k2; eased.sniff += (sniff - eased.sniff) * k2; eased.rub += (rub - eased.rub) * k2; eased.bend += (bend - eased.bend) * k2;
      walking = eased.walking; sniff = eased.sniff; rub = eased.rub; bend = eased.bend;
    }
    // The legs: a walk, each paw in turn (left hind, left fore, right hind, right fore), the cadence matching the pace.
    // The steps go with the ground it really covers (and its turning): a planted paw moves back under the body exactly as
    // fast as the body moves forward, so it stays put on the ground instead of skating.
    if (motion) {
      const moved = Math.hypot(body.position.x - lastAt.x, body.position.z - lastAt.z);
      const turned = Math.abs(((((body.rotation.y - lastYaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (dt > 0 && dt < 0.2) gait += (Math.max(moved, turned * 0.16) * STANCE) / stride;
      lastAt.copy(body.position); lastYaw = body.rotation.y;
    }
    const cycle = gait;
    const step = (bones: readonly string[], phase: number, front: boolean) => {
      const u = (((cycle + phase) % 1) + 1) % 1, stance = STANCE;
      let swing: number, fold = 0, flick = 0;
      if (u < stance) swing = WALK_SWING * (1 - 2 * (u / stance));
      else {
        const v = (u - stance) / (1 - stance);
        swing = WALK_SWING * (-1 + 2 * smooth(0, 1, v));
        // The leg folds as it lifts (most just after it leaves the ground) and opens out again to reach for the next step;
        // the paw curls back first and straightens before it lands.
        fold = Math.sin(Math.PI * Math.pow(v, 0.75));
        flick = span(v, 0, 0.28, 0.5, 0.88);
      }
      swing *= walking; fold *= walking; flick *= walking;
      // Subtle relaxed feline standing flex so the cat never looks rigid like broomsticks when paused.
      const standFlex = (1 - walking) * 0.035;
      // Its paws go down nearly in one line under it, as a cat's do (each leg leans in a little; the paw stays flat).
      const inward = (legSide.get(bones[0]) ?? 0) * (0.025 + 0.035 * walking);
      p.turn(bones[0], ahead, inward); p.turn(bones[3], ahead, -inward);
      // (About its right: a positive turn swings a hanging leg forward and lifts the nose.)
      if (front) {
        // Fore: graceful soft wrist curl (never snapping toes backwards) and natural reach.
        p.turn(bones[0], R, swing + 0.08 * fold + standFlex);
        p.turn(bones[1], R, 0.08 * fold - standFlex * 1.4);
        p.turn(bones[2], R, 0.36 * fold + standFlex * 0.4);
        p.turn(bones[3], R, -0.55 * flick);
      } else {
        // Hind: natural hock bend when standing and smooth follow-through during stride.
        p.turn(bones[0], R, swing + 0.12 * fold + standFlex * 1.1);
        p.turn(bones[1], R, -0.46 * fold - standFlex * 1.6);
        p.turn(bones[2], R, 0.28 * fold + standFlex * 0.6);
        p.turn(bones[3], R, -0.38 * flick);
      }
    };
    step(FRIP.lh, 0, false); step(FRIP.lf, 0.25, true); step(FRIP.rh, 0.5, false); step(FRIP.rf, 0.75, true);
    // Subtle organic stride-bob glide & breathing along spine/chest so walking feels alive and grounded.
    const walkBob = Math.sin(cycle * Math.PI * 4) * 0.014 * walking;
    const roll = Math.sin(cycle * Math.PI * 2) * 0.022 * walking, sway = Math.sin(cycle * Math.PI * 2 + 0.8) * 0.032 * walking;
    p.turn(FRIP.spine, ahead, roll); p.turn(FRIP.chest, ahead, -roll);
    p.turn(FRIP.spine, up, sway); p.turn(FRIP.chest, up, -sway * 0.6); p.turn(FRIP.neck, up, -sway * 0.4);
    if (bend) {
      // Smooth C-curve into turns, gently capped so the neck never over-twists.
      p.turn(FRIP.pelvis, up, -0.12 * bend); p.turn(FRIP.spine, up, 0.24 * bend); p.turn(FRIP.chest, up, 0.20 * bend);
      p.turn(FRIP.neck, up, 0.16 * bend); p.turn(FRIP.head, up, 0.10 * bend);
    }
    // Proud, alert feline head carriage while strolling (no diving chin-into-chest!).
    p.turn(FRIP.neck, R, -0.06 * walking * (1 - rub) + walkBob); p.turn(FRIP.head, R, 0.05 * walking * (1 - rub) - walkBob * 0.6);
    // Rubbing: its body curves round their legs, its cheek pressed to them, its back arching a little up under their hand.
    if (rub) {
      const press = rub * (0.7 + 0.3 * Math.sin(t * 5.2));
      p.turn(FRIP.spine, up, -personSide * 0.1 * rub); p.turn(FRIP.chest, up, -personSide * 0.1 * rub);
      p.turn(FRIP.neck, up, -personSide * 0.18 * press); p.turn(FRIP.head, up, -personSide * 0.14 * press);
      p.turn(FRIP.head, ahead, personSide * 0.22 * press);
      p.turn(FRIP.spine, R, 0.05 * rub);
    }
    const breath = Math.sin(t * 2.2) * 0.014;
    p.turn(FRIP.spine, R, breath);
    p.turn(FRIP.chest, R, -breath * 0.55);
    // Tapped: for a few seconds it purrs (its breath quick and deep), lifts its tail and looks round at you.
    const pokeW = motion ? span((time - pokedAt) / 3.2, 0, 0.12, 0.75, 1) : 0;
    if (pokeW) p.turn(FRIP.spine, R, Math.sin(t * 11) * 0.012 * pokeW);
    const raise = 0.22 + 0.72 * Math.max(walking, rub, pokeW);
    tailPace += ((walking > 0.3 ? 3.0 : 1.35) - tailPace) * (motion ? 1 - Math.exp(-dt * 2) : 1);
    tailPhase += tailPace * dt;
    FRIP.tail.forEach((name, i) => {
      // Graceful feline S-curve tail carriage (uplifted base, soft relaxed tip curl) with smooth traveling wave sway.
      const curvePitch = i === 0 ? -raise * 0.82 : i < 3 ? -0.14 * raise : 0.15 * raise;
      p.turn(name, R, curvePitch);
      p.turn(name, up, Math.sin(tailPhase - i * 0.55) * (0.055 + 0.028 * i) + personSide * 0.12 * rub * (i > 1 ? 1 : 0.3) - (i < 3 ? 0.14 : 0.06) * bend);
      if (Math.max(rub, pokeW) && i > 2) p.turn(name, up, Math.sin(t * 18 + i) * 0.045 * Math.max(rub, pokeW));
    });

    // The head: ahead as it walks, gently down to sniff, otherwise toward what interests it (a butterfly above
    // all, its friend now and then, or you). Fix poke order: lerp toward VIEWER BEFORE transforming to local space!
    const flutter = person ? null : cast.watch?.(), friend = Math.floor(t / 24) % 2 ? cast.friend?.() : null;
    if (person) { target.copy(personAt); target.y += (person.userData.isCat ? 0.3 : 0.95) * person.getWorldScale(tmpV).x; }
    else if (flutter) flutter.getWorldPosition(target);
    else if (friend) { friend.getWorldPosition(target); target.y += 0.3; }
    else target.copy(VIEWER);
    const pr = pokeW;
    if (pr) target.lerp(VIEWER, pr);
    group.updateMatrixWorld(true);
    facing.worldToLocal(d.copy(target)).sub(headAt);
    const look = Math.max(pr, rub ? 1 : 1 - Math.max(walking * 0.85, sniff, chase));
    const yawTo = THREE.MathUtils.clamp(Math.atan2(-d.dot(R), d.dot(ahead)), -0.78, 0.78);
    const pitchTo = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.dot(R), d.dot(ahead))), -0.24, person ? 0.38 : 0.26);
    const ease = gaze.set && motion ? 1 - Math.exp(-dt * 3.2) : 1;
    gaze.yaw += (yawTo * look - gaze.yaw) * ease; gaze.pitch += (pitchTo * look - gaze.pitch) * ease; gaze.set = true;
    const totalNeckYaw = THREE.MathUtils.clamp(gaze.yaw * 0.45 + 0.22 * chase, -0.55, 0.55);
    const totalHeadYaw = THREE.MathUtils.clamp(gaze.yaw * 0.55 + 0.22 * chase, -0.55, 0.55);
    p.turn(FRIP.neck, up, totalNeckYaw); p.turn(FRIP.head, up, totalHeadYaw);
    if (pr) p.turn(FRIP.head, ahead, 0.18 * pr); // cute curious head tilt when tapped
    if (chase) {
      FRIP.tail.forEach((name, i) => p.turn(name, up, -(0.11 + 0.045 * i) * chase));
    }
    // A butterfly fluttering low and near while it stands: a playful swat at it now and then, with the nearer paw.
    const near = Math.hypot(d.dot(R), d.dot(ahead)), standing = 1 - Math.max(walking, sniff);
    const wantSwat = flutter && standing > 0.5 && near < 0.75 && d.y < 0.45 ? 1 : 0;
    swatting += (wantSwat - swatting) * (motion ? 1 - Math.exp(-dt * 4) : 1);
    if (swatting > 0.01) {
      const u = ((t % 3.4) / 1.4);
      if (u >= 1 || u < 0.02) swatSide = d.dot(R) > 0 ? 1 : -1;
      const side = swatSide;
      if (u < 1) {
        const leg = side > 0 ? FRIP.rf : FRIP.lf, lift = span(u, 0, 0.32, 0.78, 1) * standing * swatting, strike = span(u, 0.34, 0.46, 0.52, 0.72) * standing * swatting;
        p.turn(leg[0], R, 0.85 * lift + 0.30 * strike);
        p.turn(leg[0], up, THREE.MathUtils.clamp(gaze.yaw, -0.55, 0.55) * 0.38 * lift);
        p.turn(leg[1], R, -1.05 * lift + 0.80 * strike);
        p.turn(leg[2], R, 0.65 * lift - 0.50 * strike);
        p.turn(FRIP.chest, ahead, -side * 0.05 * lift);
      }
    }
    // Gentle anatomically natural ground sniff (no folding chin into chest!) with soft nose-sniff bob.
    const sniffBob = sniff ? Math.sin(t * 14) * 0.022 * sniff : 0;
    p.turn(FRIP.neck, R, gaze.pitch * 0.48 - 0.34 * sniff + 0.02 * Math.sin(cycle * Math.PI * 4) * walking);
    p.turn(FRIP.head, R, gaze.pitch * 0.52 - 0.22 * sniff + sniffBob);
    p.commit();
  };
  return { object: group, update(t) { frame(motion ? t : 0); }, poke() { pokedAt = last; return 0.35; } };
}
