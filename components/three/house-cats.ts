// Cats from Sketchfab, moved by their own rigs (credited in lib/credits.ts):
// - "An Animated Cat" by Evil_Katz: a short-haired house cat sitting and washing, its artist's 63-bone rig and 6 s
//   grooming loop. We pause the loop mid-wash, the washing paw set down beside the other, while the cat looks round at a butterfly, a flower,
//   its friend or you, then it goes back to washing.
// - "Chibi Kitten With Bell" by Cato Berg: simplified for the web and given a rig of our own (body, head, ears, a
//   four-bone tail, the raised paw) with a 4 s loop: it breathes, turns and tilts its head, sways its tail, beckons
//   with its paw and flicks an ear. Its head follows what it's watching too.
// Both come in several coats: the artist's fur re-dyed by where each texel sits on the body (built by
// blender/cats/coats.py and kitten_coats.py into public/models/cat-coats).
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { smooth } from "./flora";
import { loadModel, share } from "./robots";
import type { Critter } from "./creatures";

export type CatModel = "shorthair" | "kitten";
export const shorthairCoats = ["black", "gray", "white", "cream", "ginger", "brown-tabby", "silver-tabby", "tuxedo", "calico", "siamese"] as const;
export const kittenCoats = ["white", "ginger", "gray", "black", "cream", "brown"] as const;
export type ShorthairCoat = (typeof shorthairCoats)[number];
export type KittenCoat = (typeof kittenCoats)[number];

const MODELS: Record<CatModel, string> = { shorthair: "/models/cat-shorthair.v1.glb", kitten: "/models/kitten.v1.glb" };
/**
 * Height in scene units, at the scale the other cats use (cats.ts CAT_SCALE, 1.7 per metre): a house cat sitting up is
 * about 31 cm to the tips of its ears, a few-months-old kitten about 22 cm. Small beside the flowers and the people.
 */
const HEIGHT: Record<CatModel, number> = { shorthair: 0.52, kitten: 0.38 };
/** Which way each model faces as made: the house cat looks along +x, the kitten along +z (the scene's front). */
const FACING: Record<CatModel, number> = { shorthair: -Math.PI / 2, kitten: 0 };
/** The coat each model carries in its own file (the others load beside it). */
const BUILT_IN: Record<CatModel, string> = { shorthair: "black", kitten: "white" };
/** The house cat's whiskers and fur tufts, colored for its coat (the cheek tufts sit on the face). */
const TUFTS: Record<ShorthairCoat, string> = {
  black: "#3a3638", gray: "#a3abb7", white: "#f4f1ec", cream: "#f1dcb8", ginger: "#f0b06a", "brown-tabby": "#a58b6d",
  "silver-tabby": "#d8dadc", tuxedo: "#3a3638", calico: "#f3efe8", siamese: "#d9cdb9",
};

/** Seconds into the washing loop where the cat pauses, head up and paw raised, to look round. */
const HOLD = 2.5;
/** The house cat's day: wash up to the pause, look round, finish washing, wash once more. */
const EASE = 0.6, LOOK = 4.5, CLIP = 6;
/** With a butterfly about it stops washing far longer to watch it. */
const WATCH = 9;
const loopOf = (look: number) => (HOLD - EASE / 2) + EASE + look + EASE + (2 * CLIP - (HOLD + EASE / 2));

/** Where in its washing clip the house cat is at `t` seconds, and how much it's looking round (0..1). */
function washing(t: number, look = LOOK) {
  const loop = loopOf(look), u = ((t % loop) + loop) % loop;
  const t1 = HOLD - EASE / 2, t2 = t1 + EASE + look;
  if (u < t1) return { clip: u, look: 0 };
  if (u < t1 + EASE) { const k = u - t1; return { clip: t1 + k - (k * k) / (2 * EASE), look: smooth(0, 1, k / EASE) }; }
  if (u < t2) return { clip: HOLD, look: 1 };
  if (u < t2 + EASE) { const k = u - t2; return { clip: HOLD + (k * k) / (2 * EASE), look: 1 - smooth(0, 1, k / EASE) }; }
  return { clip: (HOLD + EASE / 2 + (u - t2 - EASE)) % CLIP, look: 0 };
}

/* ---------- Loading ---------- */

type Template = { scene: THREE.Object3D; clip: THREE.AnimationClip; scale: number; offset: THREE.Vector3 };
const templates = new Map<CatModel, Promise<Template>>();

/** One shared model each, loaded on first use, measured sitting at rest (a failed download can be retried). */
function template(model: CatModel) {
  if (!templates.has(model)) {
    const promise = loadModel(MODELS[model]).then(scene => {
      scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        const material = mesh.material as THREE.MeshStandardMaterial;
        if (material.name === "Tufts") {
          // Cheek/ear/tail whisker cards must never cast opaque shadow blobs or AO across the face!
          material.transparent = true; material.alphaTest = 0.08; material.depthWrite = false;
          mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
        } else if (material.name === "Eyes") {
          // Crisp wet feline eyes with lively studio catchlights and no hollow dark eye-socket AO.
          material.roughness = 0.06; material.metalness = 0.0; material.envMapIntensity = 1.65;
          mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
        } else {
          mesh.castShadow = true;
          // Prevent shadow-map self-acne on fine curved cat cheeks/ears while keeping clean ground shadows.
          mesh.receiveShadow = false;
          material.roughness = Math.min(material.roughness ?? 0.85, 0.80);
        }
      });
      share(scene);
      const clip = scene.animations[0];
      // Its size as it sits, from its skinned shape at rest.
      const probe = cloneSkinned(scene);
      const mixer = new THREE.AnimationMixer(probe);
      mixer.clipAction(clip).play();
      mixer.setTime(model === "shorthair" ? HOLD : 0);
      probe.updateMatrixWorld(true);
      const box = new THREE.Box3(), part = new THREE.Box3();
      probe.traverse(o => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        mesh.skeleton.update();
        mesh.computeBoundingBox();
        box.union(part.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld));
      });
      mixer.stopAllAction();
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const scale = HEIGHT[model] / size.y;
      return { scene, clip, scale, offset: new THREE.Vector3(-centre.x * scale, -box.min.y * scale, -centre.z * scale) };
    });
    promise.catch(() => templates.delete(model));
    templates.set(model, promise);
  }
  return templates.get(model)!;
}

const coats = new Map<string, Promise<THREE.Texture>>();
/** A coat's texture, shared by every cat wearing it (never freed with a scene). */
function coatTexture(file: string) {
  if (!coats.has(file)) {
    const promise = new THREE.TextureLoader().loadAsync(`/models/cat-coats/${file}.webp`).then(texture => {
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 4;
      texture.userData.shared = true;
      return texture;
    });
    promise.catch(() => coats.delete(file));
    coats.set(file, promise);
  }
  return coats.get(file)!;
}

/* ---------- The cast ---------- */

export type HouseCatCast = {
  model: CatModel;
  coat: string;
  /** A color asked for that no coat has ("a pink kitten"): the pale coat takes it, softly. */
  tint?: string;
  seed: number;
  /** Something fluttering about to watch (a butterfly, a bird in the air). */
  watch?: () => THREE.Object3D | null | undefined;
  /** The flowers, to look at. */
  blooms?: THREE.Object3D[];
  /** Another cat (or anyone) to glance at now and then. */
  friend?: () => THREE.Object3D | null | undefined;
};

/** Roughly where the viewer is, in world space: in front of the scene, at eye height. */
const VIEWER = new THREE.Vector3(0, 0.55, 5);
const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);

/** A cat or kitten beside the flowers. Its model loads in the background; `onReady` runs once it's in. */
export function houseCat(cast: HouseCatCast, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  body.rotation.y = FACING[cast.model];
  const offset = (cast.seed % 97) * 0.37; // so two cats never move in step
  let mixer: THREE.AnimationMixer | null = null, model: THREE.Object3D | null = null;
  let neckBase: THREE.Object3D | null = null, neck: THREE.Object3D | null = null, head: THREE.Object3D | null = null;
  let earL: THREE.Object3D | null = null, earR: THREE.Object3D | null = null;
  let chest: THREE.Object3D | null = null, kittenBody: THREE.Object3D | null = null;
  const kittenRestHead = new THREE.Quaternion();
  /**
   * The house cat's washing leg (right: shoulder through fingers) and the planted one (left), with what turns the
   * left's mirror image into the right's, so the entire washing paw & toes plant cleanly flat beside the other.
   */
  const paws: { right: THREE.Object3D; left: THREE.Object3D; fix: THREE.Quaternion }[] = [];
  /** Across the cat, in the model's own space (the plane the legs mirror in). */
  const across = new THREE.Vector3();
  /**
   * The bones we turn on top of the clip, each with the pose the clip last gave it. The mixer only writes a bone when
   * the clip's value changes, so while the clip holds still (the pause) our turns would pile up frame on frame and
   * wind the head round and round: each frame the clip's own pose goes back first.
   */
  const touched: { bone: THREE.Object3D; clip: THREE.Quaternion }[] = [];
  /** The washing paw and the tongue's tip: as the paw comes up, the head meets it gently so it really licks and washes. */
  let palm: THREE.Object3D | null = null, tongue: THREE.Object3D | null = null;

  const coat = cast.coat === BUILT_IN[cast.model] ? null : cast.model === "kitten" ? `kitten-${cast.coat}` : cast.coat;
  Promise.all([template(cast.model), coat ? coatTexture(coat) : null]).then(([shape, texture]) => {
    model = cloneSkinned(shape.scene);
    model.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (material.name === "Tufts") {
        // THREE.Color.set(hex) already converts sRGB -> linear; avoid double-gamma darkening on white/cream tufts!
        material.color.set(TUFTS[cast.coat as ShorthairCoat] ?? TUFTS.white);
        material.alphaTest = 0.08; material.depthWrite = false;
        mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
      } else if (material.name === "Eyes") {
        material.roughness = 0.06; material.metalness = 0.0; material.envMapIntensity = 1.65;
        mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
      } else {
        if (texture) material.map = texture;
        if (cast.tint) material.color.set(cast.tint).lerp(new THREE.Color(1, 1, 1), 0.45);
        material.roughness = cast.model === "kitten" ? 0.80 : 0.78;
        mesh.receiveShadow = false;
      }
      mesh.material = material;
    });
    model.scale.setScalar(shape.scale);
    model.position.copy(shape.offset);
    body.add(model);
    mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(shape.clip).play();
    model.traverse(o => {
      if (!(o as THREE.Bone).isBone) return;
      if (cast.model === "shorthair") {
        if (/^j_neck_base_/.test(o.name)) neckBase = o;
        if (/^j_neck_1_/.test(o.name)) neck = o;
        if (/^j_head_/.test(o.name)) head = o;
        if (/^j_l_ear_/.test(o.name)) earL = o;
        if (/^j_r_ear_/.test(o.name)) earR = o;
        if (/^j_spine_3_/.test(o.name)) chest = o;
        if (/^j_r_palm_/.test(o.name)) palm = o;
        if (/^j_tongue_tip_/.test(o.name)) tongue = o;
      } else {
        if (o.name === "head") { head = o; kittenRestHead.copy(o.quaternion); }
        if (o.name === "body") kittenBody = o;
        if (o.name === "ear.L") earL = o;
        if (o.name === "ear.R") earR = o;
      }
    });
    if (cast.model === "shorthair") {
      // Measured at rest, before the clip moves anything. Include forearm & finger so toes never curl up backwards!
      const bones = new Map<string, THREE.Object3D>();
      model.traverse(o => { if ((o as THREE.Bone).isBone) bones.set(o.name.replace(/_\d+_\d+$/, ""), o); });
      model.updateMatrixWorld(true);
      const l = bones.get("j_l_humerous"), r = bones.get("j_r_humerous");
      if (l && r) {
        across.subVectors(model.worldToLocal(r.getWorldPosition(new THREE.Vector3())), model.worldToLocal(l.getWorldPosition(new THREE.Vector3()))).normalize();
        for (const part of ["scap", "humerous", "elbow", "forearm", "wrist", "palm", "finger"]) {
          const right = bones.get(`j_r_${part}`), left = bones.get(`j_l_${part}`);
          if (!right || !left) continue;
          const fix = mirrored(inModel(left, new THREE.Quaternion())).invert().multiply(inModel(right, new THREE.Quaternion()));
          paws.push({ right, left, fix });
        }
      }
    }
    for (const bone of [chest, neckBase, neck, head, earL, earR, kittenBody, ...paws.map(p => p.right)]) {
      if (bone) touched.push({ bone, clip: bone.quaternion.clone() });
    }
    frame(0);
  }).catch(() => {}).finally(() => onReady?.());

  // Gaze, eased: how far the head is turned toward what it watches (yaw, pitch), in the cat's own frame.
  const gaze = { yaw: 0, pitch: 0, set: false };
  const target = new THREE.Vector3(), local = new THREE.Vector3(), tmp = new THREE.Vector3();
  const qGroup = new THREE.Quaternion(), qParent = new THREE.Quaternion(), qTurn = new THREE.Quaternion(), qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion(), qModel = new THREE.Quaternion(), qInv = new THREE.Quaternion();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
  /** A bone's turn in the model's own space. */
  const inModel = (bone: THREE.Object3D, out: THREE.Quaternion) => bone.getWorldQuaternion(out).premultiply(model!.getWorldQuaternion(qInv).invert());
  /** The same turn seen in a mirror across the cat (left becomes right). */
  const mirrored = (q: THREE.Quaternion) => {
    const d = q.x * across.x + q.y * across.y + q.z * across.z;
    return q.set(-(q.x - 2 * d * across.x), -(q.y - 2 * d * across.y), -(q.z - 2 * d * across.z), q.w);
  };
  let last = 0, pokedAt = -Infinity;
  const span = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u));

  /** What it looks at during a look round (its `round`-th): a butterfly above all, else you, a flower, or its friend. */
  const lookAt = (round: number) => {
    const flutter = cast.watch?.();
    if (flutter) return flutter.getWorldPosition(target);
    const pick = motion ? round % 3 : 0;
    if (pick === 1 && cast.blooms?.length) {
      const near = cast.blooms.reduce((best, b) => (b.getWorldPosition(tmp).distanceTo(group.getWorldPosition(local)) < best.getWorldPosition(target).distanceTo(local) ? b : best), cast.blooms[0]);
      return near.getWorldPosition(target);
    }
    const friend = pick === 2 ? cast.friend?.() : null;
    if (friend) { friend.getWorldPosition(target); target.y += 0.25; return target; }
    return target.copy(VIEWER);
  };

  /** Turns a bone by `yaw` and `pitch` about the cat's own up and right, on top of the pose the clip gave it. */
  const turn = (bone: THREE.Object3D, yaw: number, pitch: number) => {
    // A turn in world axes, applied in the bone's parent frame: parent⁻¹ · R · parent, before the bone's own rotation.
    group.getWorldQuaternion(qGroup);
    qTurn.setFromAxisAngle(UP, yaw).multiply(qa.setFromAxisAngle(RIGHT, -pitch));
    qTurn.premultiply(qGroup).multiply(qa.copy(qGroup).invert());
    bone.parent!.getWorldQuaternion(qParent);
    bone.quaternion.premultiply(qa.copy(qParent).invert().multiply(qTurn).multiply(qParent));
    bone.updateMatrixWorld(true);
  };

  const frame = (time: number) => {
    if (!mixer || !model) return;
    const t = time + offset, dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    const kitten = cast.model === "kitten";
    const watching = !kitten && !!cast.watch?.();
    const state = kitten ? { clip: motion ? t % 4 : 0, look: 1 } : motion ? washing(t, watching ? WATCH : LOOK) : { clip: HOLD, look: 1 };
    // Tapped: stops washing for a few seconds to look happily at you (kitten gives a cute purr-bounce!).
    const poked = motion ? span((time - pokedAt) / 3.4, 0, 0.15, 0.75, 1) : 0;
    if (!kitten && poked > state.look) state.look = poked;
    for (const { bone, clip } of touched) bone.quaternion.copy(clip);
    mixer.setTime(state.clip);
    for (const { bone, clip } of touched) clip.copy(bone.quaternion);

    // Subtle organic breathing on the shorthair chest & occasional independent ear twitches while paused.
    if (!kitten && motion && chest && state.look > 0.05) {
      const br = Math.sin(t * 2.3) * 0.014 * state.look;
      turn(chest, 0, br);
    }
    if (!kitten && motion && state.look > 0.2) {
      const fL = span(((t + 0.8) % 5.4) / 5.4, 0, 0.03, 0.06, 0.12) * state.look;
      const fR = span(((t + 3.1) % 6.1) / 6.1, 0, 0.03, 0.06, 0.12) * state.look;
      if (earL && fL > 0.005) turn(earL, 0.14 * fL, -0.10 * fL);
      if (earR && fR > 0.005) turn(earR, -0.14 * fR, -0.10 * fR);
    }
    // Kitten purr-wiggle when tapped!
    if (kitten && motion && poked > 0.01 && kittenBody) {
      turn(kittenBody, Math.sin(t * 9) * 0.05 * poked, Math.sin(t * 14) * 0.035 * poked);
    }

    // Washing: gentle subtle head nod toward the raised paw (clamped to 0.18 rad so the head never dives into the chest!).
    if (head && palm && tongue && state.look < 1) {
      model.updateMatrixWorld(true);
      const pivot = head.getWorldPosition(v1), mouth = tongue.getWorldPosition(v2), paw = palm.getWorldPosition(v3);
      const size = pivot.distanceTo(mouth), gap = mouth.distanceTo(paw);
      const pull = (1 - state.look) * (1 - smooth(size * 1.1, size * 2.2, gap));
      if (pull > 0.01) {
        qa.setFromUnitVectors(mouth.sub(pivot).normalize(), paw.sub(pivot).normalize());
        const angle = 2 * Math.acos(Math.min(1, Math.abs(qa.w)));
        qb.identity().slerp(qa, (pull * Math.min(angle, 0.18)) / Math.max(angle, 1e-4));
        head.parent!.getWorldQuaternion(qParent);
        head.quaternion.premultiply(qa.copy(qParent).invert().multiply(qb).multiply(qParent));
      }
    }
    // While it looks round, the entire washing leg (shoulder through fingers) plants cleanly flat beside the left paw!
    if (state.look && paws.length) {
      model.updateMatrixWorld(true);
      model.getWorldQuaternion(qModel);
      for (const { right, left, fix } of paws) {
        qa.copy(mirrored(inModel(left, qb))).multiply(fix).premultiply(qModel);
        right.parent!.getWorldQuaternion(qParent);
        qa.premultiply(qParent.invert());
        right.quaternion.slerp(qa, state.look);
        right.updateMatrixWorld(true);
      }
    }
    if (!state.look || !head) return;

    // Where to look, from its head, in its own frame (+z ahead, +y up).
    group.updateMatrixWorld(true);
    const round = Math.floor(t / (kitten ? 7 : loopOf(watching ? WATCH : LOOK)));
    if (kitten) {
      // Keep the chibi kitten looking naturally toward you, fluttering butterflies, or nearby front flowers (never twisting 90° sideways!).
      const flutter = cast.watch?.();
      if (flutter) flutter.getWorldPosition(target);
      else if (motion && round % 3 === 1 && cast.blooms?.length) {
        const near = cast.blooms.reduce((best, b) => (b.getWorldPosition(tmp).distanceTo(group.getWorldPosition(local)) < best.getWorldPosition(target).distanceTo(local) ? b : best), cast.blooms[0]);
        near.getWorldPosition(target).lerp(VIEWER, 0.35);
      } else target.copy(VIEWER);
    } else {
      lookAt(round);
    }
    if (poked) target.lerp(VIEWER, poked);
    group.worldToLocal(local.copy(target)).sub(tmp.set(0, HEIGHT[cast.model] * 0.82, 0.05));
    const maxYaw = kitten ? 0.40 : 0.65;
    const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, Math.max(0.15, local.z)), -maxYaw, maxYaw);
    const pitch = THREE.MathUtils.clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), kitten ? -0.12 : -0.18, kitten ? 0.26 : 0.22);
    const ease = gaze.set && motion ? 1 - Math.exp(-dt * (cast.watch?.() ? 5.5 : 3.0)) : 1;
    gaze.yaw += (yaw - gaze.yaw) * ease;
    gaze.pitch += (pitch - gaze.pitch) * ease;
    gaze.set = true;

    model.updateMatrixWorld(true);
    if (kitten) {
      // Softly calm the clip's baked head twist so gaze + idle loop harmonize smoothly with zero neck-snapping!
      head.quaternion.slerp(kittenRestHead, 0.45);
      head.updateMatrixWorld(true);
      turn(head, gaze.yaw * 0.85, gaze.pitch * 0.80);
    } else {
      // Spread head turn gracefully along the entire neck chain (base -> mid -> head) for organic feline posture.
      const w = state.look;
      if (neckBase) turn(neckBase, gaze.yaw * 0.22 * w, gaze.pitch * 0.18 * w);
      if (neck) turn(neck, gaze.yaw * 0.35 * w, gaze.pitch * 0.32 * w);
      turn(head, gaze.yaw * 0.43 * w, gaze.pitch * 0.42 * w);
    }
  };

  return { object: group, update(t) { frame(motion ? t : 0); }, poke() { pokedAt = last; return 0.35; } };
}
