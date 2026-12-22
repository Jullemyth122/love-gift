// WALL-E and EVE (characters © Disney/Pixar), from real 3D models (CC-BY-4.0, credited on the site from lib/credits.ts).
// The models are only fetched when a prompt names them, are loaded once and cloned per scene, and are reduced at load
// to a few merged meshes per material, keeping apart only the pieces that move: WALL-E's head, right arm and fingers;
// EVE's head and arms.
import * as THREE from "three";
import type { Move, RobotMove } from "@/lib/flower-spec";
import { feelings } from "@/lib/lexicon";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { smooth } from "./flora";
import type { Critter } from "./creatures";
import { buildChristmasRobotDisplay, buildSantaCape, buildSantaHat, type RobotCapeAnchor, type RobotFestiveOptions, type RobotHatAnchor } from "./christmas-robots";

/** Where WALL-E's tracks sit, measured from his own links (the distance between them sets how they run when he turns). */
type TreadPrint = { lateral: number; width: number; back: number; front: number; pitch: number };

const MODELS = { wallE: "/models/wall-e.v1.glb", eve: "/models/eve.v1.glb" } as const;
/** Height in scene units; EVE stands a head taller than WALL-E, as in the film. */
const HEIGHT = { wallE: 0.78, eve: 1.0 };
/** Turn that makes each model face +z (its front toward the viewer before staging). */
const FACING = { wallE: -Math.PI / 2, eve: 0 }; // the WALL-E file faces +x
const HOVER = 0.1;
const LOOP = 10;

/* ---------- Loading ---------- */

type Rig = THREE.Group;
const rigs = new Map<string, Promise<Rig>>();

/** Loads a model's scene (a meshopt-compressed GLB), drawn solid. the snowman (snowman.ts) loads through it too. */
export async function loadModel(url: string) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/libs/meshopt_decoder.module.js"),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  // Sketchfab exports these solid models as alpha-blended. Blending can't sort triangles within a merged mesh (the
  // inside would show through the shell) and costs more, so draw them solid, cutting out only truly clear texels.
  gltf.scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.Material;
    if (material.transparent) { material.transparent = false; material.alphaTest = 0.5; material.depthWrite = true; }
  });
  // Its animation clips travel with it (a rigged cat's own loop), and so do its copies'.
  gltf.scene.animations = gltf.animations;
  return gltf.scene;
}

/** The model's own part name: the nearest named node above a mesh (Sketchfab meshes are all "defaultMaterial"). */
function partName(mesh: THREE.Object3D) {
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (o.name && !/^defaultMaterial/.test(o.name)) return o.name;
  return "";
}

/** A mesh's geometry in model space, as plain floats (the file stores quantized attributes), without tangents. */
function bake(mesh: THREE.Mesh) {
  const source = mesh.geometry, g = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) {
    const a = source.getAttribute(name);
    if (!a) continue;
    const array = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize));
  }
  const index = source.index ? Array.from(source.index.array) : Array.from({ length: source.attributes.position.count }, (_, i) => i);
  // A mirrored part (negative scale) would turn inside out once baked: reverse its triangles to keep them facing out.
  if (mesh.matrixWorld.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  g.setIndex(index);
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/** A baked piece of a model, waiting to be merged with others that share its material. */
type Piece = { geometry: THREE.BufferGeometry; material: THREE.Material };

function piece(mesh: THREE.Mesh): Piece {
  const material = mesh.material as THREE.MeshStandardMaterial;
  // Without stored tangents three derives them from screen space, which reads the normal map's green channel the
  // other way round; flip it once per material so the surface detail stays lit correctly.
  if (material.normalMap && mesh.geometry.attributes.tangent && !material.userData.derivedTangents) {
    material.normalScale.y *= -1;
    material.userData.derivedTangents = true;
  }
  return { geometry: bake(mesh), material };
}

/** Splits a piece's triangles in two by where each triangle's center lies: [those that pass, the rest]. */
function split(p: Piece, test: (center: THREE.Vector3) => boolean): [Piece, Piece] {
  const position = p.geometry.attributes.position, index = p.geometry.index!.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const pass: number[] = [], rest: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(position, index[i]); b.fromBufferAttribute(position, index[i + 1]); c.fromBufferAttribute(position, index[i + 2]);
    (test(a.add(b).add(c).divideScalar(3)) ? pass : rest).push(index[i], index[i + 1], index[i + 2]);
  }
  const make = (triangles: number[]) => {
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(p.geometry.attributes)) g.setAttribute(name, attribute);
    g.setIndex(triangles);
    return { geometry: g, material: p.material };
  };
  return [make(pass), make(rest)];
}

/** The bounds of the triangles actually used by some pieces. */
function bounds(pieces: Piece[]) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const p of pieces) {
    const position = p.geometry.attributes.position, index = p.geometry.index!.array;
    for (let i = 0; i < index.length; i++) box.expandByPoint(v.fromBufferAttribute(position, index[i]));
  }
  return box;
}

/** Merges pieces that share a material: one draw per material. */
function mergeByMaterial(pieces: Piece[]) {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const p of pieces) {
    if (!p.geometry.index?.count) continue;
    if (!byMaterial.has(p.material)) byMaterial.set(p.material, []);
    byMaterial.get(p.material)!.push(p.geometry);
  }
  const group = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    const geometry = mergeGeometries(geometries);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * A named pivot at `at` (model space) holding `part` (also built in model space), so rotating the pivot turns the part
 * about that point. `parentAt` is where an enclosing pivot sits, for pivots inside pivots.
 */
function pivot(name: string, at: THREE.Vector3, part?: THREE.Object3D, parentAt = new THREE.Vector3()) {
  const holder = new THREE.Group();
  holder.name = name;
  holder.position.copy(at).sub(parentAt);
  if (part) { part.position.copy(at).negate(); holder.add(part); }
  return holder;
}

const centerOf = (box: THREE.Box3) => box.getCenter(new THREE.Vector3());

/** Scales a rig to `height`, standing on y = 0 and centered, turned to face +z. Remembers the scale for held props. */
function stand(rig: THREE.Group, height: number, facing: number) {
  rig.rotation.y = facing;
  rig.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const scale = height / size.y;
  const outer = new THREE.Group(), inner = new THREE.Group();
  rig.position.set(-center.x, -box.min.y, -center.z);
  inner.add(rig);
  inner.scale.setScalar(scale);
  outer.add(inner);
  outer.userData.scale = scale;
  return outer;
}

/** Marks everything a rig shares between its clones, so a scene's cleanup never frees it. */
export function share(rig: THREE.Object3D) {
  rig.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.userData.cached = true;
    for (const value of Object.values(o.material as THREE.Material)) if (value instanceof THREE.Texture) value.userData.shared = true;
  });
}

/** Splits a piece into its separate solid parts: triangles joined by shared corners or by vertices in the same spot. */
function components(p: Piece): Piece[] {
  const position = p.geometry.attributes.position, index = p.geometry.index!.array;
  const parent = Int32Array.from({ length: position.count }, (_, i) => i);
  const find = (i: number) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a: number, b: number) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  for (let i = 0; i < index.length; i += 3) { join(index[i], index[i + 1]); join(index[i], index[i + 2]); }
  const seen = new Map<string, number>(), v = new THREE.Vector3();
  for (let i = 0; i < index.length; i++) {
    const key = v.fromBufferAttribute(position, index[i]).toArray().map(x => Math.round(x * 10)).join();
    const other = seen.get(key);
    if (other === undefined) seen.set(key, index[i]); else join(index[i], other);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const root = find(index[i]);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(index[i], index[i + 1], index[i + 2]);
  }
  return [...groups.values()].map(triangles => {
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(p.geometry.attributes)) g.setAttribute(name, attribute);
    g.setIndex(triangles);
    return { geometry: g, material: p.material };
  });
}

/* ---------- WALL-E's tracks ---------- */

/** A closed loop through points (x, y), walked by distance. */
type Belt = { xs: number[]; ys: number[]; at: number[]; length: number; z: number; s: number[] };

/** Point, direction of travel, and outward normal at distance `s` along a belt (the loop runs counter-clockwise). */
function beltFrame(belt: Belt, s: number, point: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3) {
  const sample = (d: number, target: THREE.Vector3) => {
    d = ((d % belt.length) + belt.length) % belt.length;
    let i = 0;
    while (i < belt.at.length - 2 && belt.at[i + 1] < d) i++;
    const j = (i + 1) % belt.xs.length, f = (d - belt.at[i]) / (belt.at[i + 1] - belt.at[i] || 1);
    return target.set(belt.xs[i] + (belt.xs[j] - belt.xs[i]) * f, belt.ys[i] + (belt.ys[j] - belt.ys[i]) * f, belt.z);
  };
  sample(s, point);
  // Direction from just behind to just ahead: smooth around the wheels.
  const behind = sample(s - 10, new THREE.Vector3()), ahead = sample(s + 10, new THREE.Vector3());
  along.subVectors(ahead, behind).setZ(0).normalize();
  out.set(along.y, -along.x, 0);
}

const BINORMAL = new THREE.Vector3(0, 0, -1); // along × out, so each link's frame stays right-handed

/**
 * One side's track: its separate links become instances of a single link, each placed by its distance around the
 * belt. Moving every link by the same distance makes the track run: the bottom stays planted while the top moves.
 */
function track(links: Piece[], material: THREE.Material, name: string) {
  const centers = links.map(l => centerOf(bounds([l])));
  const cx = centers.reduce((s, c) => s + c.x, 0) / centers.length, cy = centers.reduce((s, c) => s + c.y, 0) / centers.length;
  const order = centers.map((_, i) => i).sort((a, b) => Math.atan2(centers[a].y - cy, centers[a].x - cx) - Math.atan2(centers[b].y - cy, centers[b].x - cx));
  const belt: Belt = { xs: [], ys: [], at: [0], length: 0, z: centers.reduce((s, c) => s + c.z, 0) / centers.length, s: [] };
  for (const i of order) { belt.xs.push(centers[i].x); belt.ys.push(centers[i].y); }
  for (let k = 0; k < order.length; k++) {
    const j = (k + 1) % order.length;
    belt.at.push(belt.at[k] + Math.hypot(belt.xs[j] - belt.xs[k], belt.ys[j] - belt.ys[k]));
  }
  belt.length = belt.at[order.length];
  belt.s = belt.at.slice(0, order.length);
  // The model link: the lowest one, lying flat on the ground. Its shape is stored in its own belt frame.
  const lowest = order.reduce((best, i, k) => (centers[i].y < centers[order[best]].y ? k : best), 0);
  const model = links[order[lowest]], origin = centers[order[lowest]];
  const point = new THREE.Vector3(), along = new THREE.Vector3(), out = new THREE.Vector3();
  beltFrame(belt, belt.s[lowest], point, along, out);
  const used = [...new Set(Array.from(model.geometry.index!.array))], remap = new Map(used.map((v, i) => [v, i]));
  const shape = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const project = (name: string, translate: boolean) => {
    const a = model.geometry.getAttribute(name);
    if (!a) return;
    const array = new Float32Array(used.length * a.itemSize);
    used.forEach((vi, i) => {
      if (a.itemSize !== 3) { for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = a.getComponent(vi, k); return; }
      v.fromBufferAttribute(a, vi);
      if (translate) v.sub(origin);
      array.set([v.dot(along), v.dot(out), v.dot(BINORMAL)], i * 3);
    });
    shape.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize));
  };
  project("position", true); project("normal", false); project("uv", false);
  shape.setIndex(Array.from(model.geometry.index!.array, i => remap.get(i)!));
  const mesh = new THREE.InstancedMesh(shape, material, order.length);
  mesh.name = name;
  mesh.userData.belt = belt;
  mesh.castShadow = true;
  mesh.frustumCulled = false; // the links move every frame
  runTrack(mesh, 0);
  return mesh;
}

/** Moves every link of a track `distance` along its belt (model units; positive runs the bottom backward). */
function runTrack(mesh: THREE.InstancedMesh, distance: number) {
  const belt = mesh.userData.belt as Belt, m = new THREE.Matrix4();
  const point = new THREE.Vector3(), along = new THREE.Vector3(), out = new THREE.Vector3();
  belt.s.forEach((s, i) => {
    beltFrame(belt, s - distance, point, along, out);
    mesh.setMatrixAt(i, m.makeBasis(along, out, BINORMAL).setPosition(point));
  });
  mesh.instanceMatrix.needsUpdate = true;
}

/* ---------- WALL-E ---------- */

/**
 * WALL-E, rigged from the model's named parts. In the file he faces +x, up is +y and his right side is +z.
 *  - Tracks: 33 separate links per side, re-laid as instances that run around the belt.
 *  - Wheels: the front and rear cogs and five idlers, each spinning about its own axle (parallel to z).
 *  - Right arm: a rail from an elbow joint at the back, forward to the wrist. The hand (hinge, two jointed fingers on
 *    top, a thumb below) grips along a line across the wrist, so it rolls 90° to hold a stem upright between its jaws.
 */
async function wallERig(): Promise<Rig> {
  const scene = await loadModel(MODELS.wallE);
  const right = (c: THREE.Vector3) => c.z > 0;
  const parts = { body: [] as Piece[], head: [] as Piece[], arm: [] as Piece[], hand: [] as Piece[], fingers: [] as Piece[], fingerTips: [] as Piece[], thumb: [] as Piece[], wheels: [] as Piece[], tread: [] as Piece[] };
  // His left arm's parts: the same named parts, on the other side.
  const left = { arm: [] as Piece[], hand: [] as Piece[], fingers: [] as Piece[], fingerTips: [] as Piece[], thumb: [] as Piece[] };
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = partName(o), p = piece(o);
    if (/^(Head_|Eye_)/.test(name)) parts.head.push(p);
    else if (/^Tread/.test(name)) parts.tread.push(p);
    else if (/^(Cog_|Small_Wheels)/.test(name)) parts.wheels.push(p);
    else {
      const key = /^Arm_(Elbow|Forearm|Wrist)$/.test(name) ? "arm" : /^Arm_(Wrist_Hinge|Wrist_02)/.test(name) ? "hand"
        : /^Arm_Fingers_01/.test(name) ? "fingers" : /^Arm_Fingers_02/.test(name) ? "fingerTips" : /^Arm_Thumb/.test(name) ? "thumb" : null;
      if (!key) { parts.body.push(p); return; }
      const [his, other] = split(p, right);
      parts[key].push(his); left[key].push(other);
    }
  });

  // A left arm missing any part stays fixed to his body.
  const leftArm = left.arm.length > 0 && left.hand.length > 0 && left.fingers.length > 0 && left.thumb.length > 0;
  if (!leftArm) parts.body.push(...left.arm, ...left.hand, ...left.fingers, ...left.fingerTips, ...left.thumb);
  const rig = new THREE.Group();
  rig.add(mergeByMaterial(parts.body));

  // Head: turns about the bottom of the goggles. Yaw first, then pitch (nodding about z), then a little roll.
  const headBox = bounds(parts.head);
  const headCenter = centerOf(headBox), headSize = headBox.getSize(new THREE.Vector3());
  const head = pivot("head", new THREE.Vector3(headCenter.x, headBox.min.y, headCenter.z), mergeByMaterial(parts.head));
  head.rotation.order = "YZX";
  head.userData.hatAnchor = {
    x: -headSize.x * 0.14,
    y: headSize.y * 0.88,
    z: 0,
    rx: headSize.z * 0.36,
    rz: headSize.x * 0.36,
    forward: "+x",
    tiltBack: 0.22,
  } satisfies RobotHatAnchor;
  rig.add(head);

  const bodyBox = bounds(parts.body);
  const bodyCenter = centerOf(bodyBox), bodySize = bodyBox.getSize(new THREE.Vector3());
  // WALL-E's body mesh includes his neck stalk rising above his cube torso: anchor the cape cleanly on the TOP deck
  // rim of his yellow cube (just ABOVE his side arm rails!) so the plush fur collar never clips his arms!
  rig.userData.capeAnchor = {
    topY: bodyBox.max.y - bodySize.y * 0.305,
    bottomY: bodyBox.min.y + bodySize.y * 0.18,
    cx: bodyCenter.x,
    cz: bodyCenter.z,
    backOffset: (bodyBox.min.x - bodyCenter.x) * 0.96,
    frontOffset: (bodyBox.max.x - bodyCenter.x) * 0.94,
    halfWidth: bodySize.z * 0.44,
    forward: "+x",
    shape: "box",
  } satisfies RobotCapeAnchor;

  // Tracks.
  const links = parts.tread.flatMap(components);
  if (links.length) {
    rig.add(track(links.filter(l => right(centerOf(bounds([l])))), parts.tread[0].material, "trackRight"));
    rig.add(track(links.filter(l => !right(centerOf(bounds([l])))), parts.tread[0].material, "trackLeft"));
  }

  // Wheels: pieces sharing an axle on the same side turn together (the two sides run opposite ways when he turns on
  // the spot).
  const axles = new Map<string, { at: THREE.Vector3; radius: number; side: number; pieces: Piece[] }>();
  for (const w of parts.wheels.flatMap(components)) {
    const box = bounds([w]), c = centerOf(box), size = box.getSize(new THREE.Vector3()), side = right(c) ? 1 : -1;
    const key = `${Math.round(c.x / 3)},${Math.round(c.y / 3)},${side}`;
    if (!axles.has(key)) axles.set(key, { at: new THREE.Vector3(c.x, c.y, 0), radius: 0, side, pieces: [] });
    const axle = axles.get(key)!;
    axle.radius = Math.max(axle.radius, Math.max(size.x, size.y) / 2);
    axle.pieces.push(w);
  }
  for (const axle of axles.values()) {
    const wheel = pivot("wheel", axle.at, mergeByMaterial(axle.pieces));
    wheel.userData.radius = axle.radius;
    wheel.userData.side = axle.side;
    rig.add(wheel);
  }

  // Arms. Joints are measured from each arm's own parts; the right one also has the grip that holds a stem.
  const buildArm = (p: typeof left, suffix: string, grip: boolean) => {
    const armBox = bounds(p.arm), handBox = bounds(p.hand), fingerBox = bounds(p.fingers), thumbBox = bounds(p.thumb);
    const axisY = centerOf(armBox).y, axisZ = centerOf(armBox).z;
    const elbowAt = new THREE.Vector3(armBox.min.x + 13, axisY, axisZ);  // the round joint at the back of the rail
    const wristAt = new THREE.Vector3(handBox.min.x, axisY, axisZ);       // where the hand meets the forearm, on its axis
    const hingeAt = new THREE.Vector3(fingerBox.min.x + 10, fingerBox.max.y - 11, axisZ); // the pin the fingers swing on
    const thumbAt = new THREE.Vector3(thumbBox.min.x + 2, thumbBox.max.y - 3, axisZ);     // the pin the thumb swings on
    const arm = pivot(`arm${suffix}`, elbowAt, mergeByMaterial(p.arm));
    const hand = pivot(`hand${suffix}`, wristAt, mergeByMaterial(p.hand), elbowAt);
    hand.add(pivot(`fingers${suffix}`, hingeAt, mergeByMaterial([...p.fingers, ...p.fingerTips]), wristAt));
    hand.add(pivot(`thumb${suffix}`, thumbAt, mergeByMaterial(p.thumb), wristAt));
    if (grip) {
      // Where a stem is held: centered between his two side-by-side fingers (their gap lies on the arm's axis), just in
      // front of the thumb's tip, at the height where fingertips and thumb meet.
      const tipBox = bounds(p.fingerTips);
      hand.add(pivot("grip", new THREE.Vector3(thumbBox.max.x + 3, (centerOf(tipBox).y + centerOf(thumbBox).y) / 2, axisZ), undefined, wristAt));
    }
    arm.add(hand);
    return arm;
  };
  rig.add(buildArm(parts, "", true));
  if (leftArm) rig.add(buildArm(left, "L", false));

  // Where his treads meet the ground: the bottom run of each track, measured from his own links, in
  // model units about his center. His front is +x, his sides ±z.
  if (links.length) {
    const mid = centerOf(new THREE.Box3().setFromObject(rig));
    const right = links.map(l => bounds([l])).filter(b => centerOf(b).z > 0);
    const low = Math.min(...right.map(b => centerOf(b).y));
    const ground = right.filter(b => centerOf(b).y < low + 12);
    const xs = ground.map(b => centerOf(b).x).sort((a, b) => a - b);
    rig.userData.treadPrint = {
      lateral: ground.reduce((sum, b) => sum + centerOf(b).z, 0) / ground.length - mid.z,
      width: ground.reduce((sum, b) => sum + (b.max.z - b.min.z), 0) / ground.length,
      back: xs[0] - mid.x - 6, front: xs[xs.length - 1] - mid.x + 6,
      pitch: (xs[xs.length - 1] - xs[0]) / Math.max(1, xs.length - 1),
    } satisfies TreadPrint;
  }
  const staged = stand(rig, HEIGHT.wallE, FACING.wallE);
  staged.userData.treadPrint = rig.userData.treadPrint;
  share(staged);
  return staged;
}

/* ---------- EVE ---------- */

/** EVE: a body, a floating head, and two floating arms, each on its own pivot. In the file she faces +z. */
async function eveRig(): Promise<Rig> {
  const scene = await loadModel(MODELS.eve);
  const meshes: THREE.Mesh[] = [];
  scene.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
  const boxes = meshes.map(m => new THREE.Box3().setFromObject(m));
  // Head: the HeadR mesh. Body: the largest of the rest. The other two are her arms, told apart by side.
  const headIndex = meshes.findIndex(m => /Head/i.test((m.material as THREE.Material).name) || /Head/i.test(m.name));
  const rest = meshes.map((_, i) => i).filter(i => i !== headIndex);
  const volume = (b: THREE.Box3) => { const s = b.getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
  rest.sort((a, b) => volume(boxes[b]) - volume(boxes[a]));
  const [bodyIndex, ...armIndexes] = rest;
  const rig = new THREE.Group();
  rig.add(mergeByMaterial([piece(meshes[bodyIndex])]));
  if (headIndex >= 0) {
    const b = boxes[headIndex];
    const hc = centerOf(b), hs = b.getSize(new THREE.Vector3());
    const head = pivot("head", new THREE.Vector3(hc.x, b.min.y + hs.y * 0.3, hc.z), mergeByMaterial([piece(meshes[headIndex])]));
    head.rotation.order = "YXZ"; // yaw, then pitch
    head.userData.hatAnchor = {
      x: 0,
      y: hs.y * 0.62,
      z: -hs.z * 0.08,
      rx: hs.x * 0.37,
      rz: hs.z * 0.37,
      forward: "+z",
      tiltBack: 0.26,
    } satisfies RobotHatAnchor;
    rig.add(head);
  }
  const bodyBox = boxes[bodyIndex], middle = centerOf(bodyBox), bs = bodyBox.getSize(new THREE.Vector3());
  // Where she holds something close: in front of her chest. Stored for the cast, which places her floating arms.
  rig.userData.chest = [middle.x, bodyBox.max.y - bs.y * 0.32, bodyBox.max.z];
  rig.userData.capeAnchor = {
    topY: bodyBox.max.y - bs.y * 0.025,
    bottomY: bodyBox.min.y + bs.y * 0.16,
    cx: middle.x,
    cz: middle.z,
    backOffset: (bodyBox.min.z - middle.z) * 1.03,
    frontOffset: (bodyBox.max.z - middle.z) * 1.04,
    halfWidth: bs.x * 0.51,
    forward: "+z",
    shape: "oval",
  } satisfies RobotCapeAnchor;
  for (const i of armIndexes) {
    const b = boxes[i], shoulder = new THREE.Vector3(centerOf(b).x, b.max.y, centerOf(b).z), arm3 = piece(meshes[i]);
    const length = b.max.y - b.min.y;
    // Facing +z, her right arm is on the -x side.
    const arm = pivot(centerOf(b).x < middle.x ? "armRight" : "armLeft", shoulder, mergeByMaterial([arm3]));
    arm.rotation.order = "YXZ";
    arm.userData.rest = shoulder.toArray();
    arm.userData.length = length;
    arm.userData.side = Math.sign(centerOf(b).x - middle.x) || 1;
    // Her hand is the arm's own rounded tip (the model has no fingers). It touches what she holds; the cast brings
    // the tip up to a stem's side, or both tips together around it in front of her chest.
    arm.userData.reach = shoulder.y - b.min.y; // shoulder to the very end of the tip, along the arm
    rig.add(arm);
  }
  if (headIndex >= 0) rig.userData.eyes = clearPaintedEyes(meshes[headIndex].material as THREE.MeshStandardMaterial);
  const staged = stand(rig, HEIGHT.eve, FACING.eve);
  staged.userData.eyes = rig.userData.eyes;
  share(staged);
  return staged;
}

/* ---------- EVE's eyes ---------- */

type EyeMap = { boxes: [number, number, number, number][]; width: number; height: number };

/**
 * Her eyes come painted into the model's head texture (glowing blue ovals in the emissive map, blue in the color map).
 * Finds them (the two clusters of blue pixels) and paints them out of the color map with the visor's own black, so the
 * cast can draw living eyes in their place. Returns where they were, in texture pixels.
 */
function clearPaintedEyes(material: THREE.MeshStandardMaterial): EyeMap | undefined {
  const glow = material.emissiveMap?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  const color = material.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!glow || !color || !material.map) return undefined;
  const read = (image: CanvasImageSource & { width: number; height: number }) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.width; canvas.height = image.height;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(image, 0, 0);
    return { canvas, g, data: g.getImageData(0, 0, image.width, image.height).data };
  };
  const { data, canvas: glowCanvas } = read(glow);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < glowCanvas.height; y++) for (let x = 0; x < glowCanvas.width; x++) {
    const i = (y * glowCanvas.width + x) * 4;
    if (data[i + 2] > 90 && data[i + 2] > data[i] + 30) { xs.push(x); ys.push(y); }
  }
  if (xs.length < 20) return undefined;
  // Two eyes: split where the gap between blue columns is widest.
  const columns = [...new Set(xs)].sort((a, b) => a - b);
  let gap = 0, cut = columns[0];
  for (let k = 1; k < columns.length; k++) if (columns[k] - columns[k - 1] > gap) { gap = columns[k] - columns[k - 1]; cut = columns[k - 1]; }
  const boxes: EyeMap["boxes"] = [];
  for (const left of [true, false]) {
    const ix = xs.map((x, k) => ((x <= cut) === left ? k : -1)).filter(k => k >= 0);
    if (!ix.length) return undefined;
    boxes.push([Math.min(...ix.map(k => xs[k])), Math.min(...ix.map(k => ys[k])), Math.max(...ix.map(k => xs[k])), Math.max(...ix.map(k => ys[k]))]);
  }
  // Paint them out of the color map with the visor color just beside each eye.
  const base = read(color);
  for (const [x0, y0, x1, y1] of boxes) {
    const i = ((((y0 + y1) >> 1) * base.canvas.width) + Math.max(0, x0 - 6)) * 4;
    base.g.fillStyle = `rgb(${base.data[i]}, ${base.data[i + 1]}, ${base.data[i + 2]})`;
    base.g.fillRect(x0 - 3, y0 - 3, x1 - x0 + 7, y1 - y0 + 7);
  }
  const map = new THREE.CanvasTexture(base.canvas);
  map.flipY = material.map.flipY; map.colorSpace = material.map.colorSpace;
  map.wrapS = material.map.wrapS; map.wrapT = material.map.wrapT; map.channel = material.map.channel;
  material.map = map;
  material.needsUpdate = true;
  return { boxes, width: glowCanvas.width, height: glowCanvas.height };
}

/** Which way is up on her face in the texture: 1 means up is toward larger texture y. */
const EYE_UP = 1;

/** What her eyes show. */
type Expression = "normal" | "happy" | "shy" | "love" | "sad" | "surprised" | "laugh" | "unimpressed" | "wink" | "sleepy" | "angry";

/**
 * Her living eyes, drawn into her own copy of the glow texture: blue ovals of scanlines that blink, glance, and turn into
 * happy crescents (^ ^). Redrawn only when the expression actually changes, so it costs next to nothing.
 */
function eyeDisplay(head: THREE.Object3D, map: EyeMap) {
  const canvas = document.createElement("canvas");
  canvas.width = map.width; canvas.height = map.height;
  const g = canvas.getContext("2d")!, texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace;
  head.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !(o.material as THREE.MeshStandardMaterial).emissiveMap) return;
    const own = (o.material as THREE.MeshStandardMaterial).clone(); // her own copy; the shared model is untouched
    own.emissiveMap = texture;
    o.material = own;
  });
  let drawn = "";
  // The middle between her eyes in the texture, so "outer" means away from it.
  const middle = map.boxes.reduce((sum, [x0, , x1]) => sum + (x0 + x1) / 2, 0) / map.boxes.length;
  return {
    /**
     * open 0..1 (0 = shut), happy 0..1, glance -1..1 (sideways), and an expression: ∩ crescents (happy), ^ ^ (laughing),
     * crescents with a blush (shy), hearts (in love), droopy lids (sad), slanted lids in red (angry), heavy lids
     * (sleepy), flat lines -_- (unimpressed), one eye winking (playful), wide ovals (surprised).
     */
    show(open: number, happy: number, glance: number, expression: Expression = "normal") {
      const o = Math.round(THREE.MathUtils.clamp(open, 0, 1) * 6), l = Math.round(THREE.MathUtils.clamp(glance, -1, 1) * 3);
      const look = expression === "normal" && happy > 0.5 ? "happy" : expression;
      const key = `${o}:${look}:${l}`;
      if (key === drawn) return;
      drawn = key;
      g.fillStyle = "#000000"; g.fillRect(0, 0, canvas.width, canvas.height);
      const glow = look === "angry" ? "#ff5a4a" : "#5ab4ff";
      g.lineCap = "round"; g.lineJoin = "round";
      map.boxes.forEach(([x0, y0, x1, y1], index) => {
        const grow = look === "surprised" ? 1.2 : 1;
        const rx = ((x1 - x0) / 2) * grow, ry = ((y1 - y0) / 2) * grow, cx = (x0 + x1) / 2 + (l / 3) * rx * 0.22, cy = (y0 + y1) / 2;
        const outer = Math.sign((x0 + x1) / 2 - middle) || 1;
        /** Texture y `d` above the eye's center on her face (negative: below). */
        const above = (d: number) => cy + EYE_UP * d;
        g.fillStyle = g.strokeStyle = glow;
        const oval = () => {
          if (o <= 0) return;
          g.beginPath(); g.ellipse(cx, cy, rx, Math.max(1, ry * (o / 6)), 0, 0, Math.PI * 2); g.fill();
        };
        // ∩: the top of an oval set a little low, thick.
        const crescent = () => {
          g.beginPath(); g.lineWidth = ry * 0.6;
          const from = EYE_UP < 0 ? Math.PI * 1.1 : Math.PI * 0.1, to = EYE_UP < 0 ? Math.PI * 1.9 : Math.PI * 0.9;
          g.ellipse(cx, above(-ry * 0.35), rx * 0.85, ry * 0.95, 0, from, to); g.stroke();
        };
        // A lid covering the top of the eye, its edge at these heights above center at the outer and inner corners.
        const lid = (outerEdge: number, innerEdge: number) => {
          g.fillStyle = "#000000"; g.beginPath();
          const ox = cx + outer * (rx + 4), ix = cx - outer * (rx + 4);
          g.moveTo(ox, above(ry + 6)); g.lineTo(ix, above(ry + 6)); g.lineTo(ix, above(innerEdge)); g.lineTo(ox, above(outerEdge));
          g.closePath(); g.fill(); g.fillStyle = glow;
        };
        switch (look) {
          case "love": {
            // A heart, point down: two round lobes and a tip, each filled on its own so they always join cleanly, sized
            // to fit the eye.
            const r = Math.min(rx * 0.5, ry * 0.62), lobe = above(ry * 0.28);
            g.fillStyle = "#ff5c8f";
            for (const side of [-1, 1]) { g.beginPath(); g.arc(cx + side * r * 0.92, lobe, r, 0, Math.PI * 2); g.fill(); }
            g.beginPath();
            g.moveTo(cx - r * 1.85, above(ry * 0.28 - r * 0.4));
            g.lineTo(cx, above(ry * 0.28 - r * 2.55));
            g.lineTo(cx + r * 1.85, above(ry * 0.28 - r * 0.4));
            g.lineTo(cx, lobe);
            g.closePath(); g.fill();
            break;
          }
          case "happy": crescent(); break;
          case "shy":
            crescent();
            g.fillStyle = "#ff7fa8"; g.beginPath(); g.ellipse(cx + outer * rx * 0.35, above(-ry * 1.25), rx * 0.5, ry * 0.22, 0, 0, Math.PI * 2); g.fill();
            break;
          case "laugh":
            // ^ ^
            g.beginPath(); g.lineWidth = ry * 0.55;
            g.moveTo(cx - rx * 0.85, above(-ry * 0.3)); g.lineTo(cx, above(ry * 0.55)); g.lineTo(cx + rx * 0.85, above(-ry * 0.3)); g.stroke();
            break;
          case "unimpressed":
            // -_-
            g.beginPath(); g.lineWidth = ry * 0.36;
            g.moveTo(cx - rx * 0.9, above(-ry * 0.1)); g.lineTo(cx + rx * 0.9, above(-ry * 0.1)); g.stroke();
            break;
          case "wink": if (index === 1) crescent(); else oval(); break;
          case "sad": oval(); lid(ry * 0.05, ry * 0.6); break;       // droops at the outer corner
          case "angry": oval(); lid(ry * 0.6, ry * 0.05); break;     // slants down toward the middle
          case "sleepy": oval(); lid(-ry * 0.15, -ry * 0.15); break; // heavy, half shut
          default: oval();
        }
      });
      // Her eyes are made of horizontal light bars.
      g.fillStyle = "#000000";
      for (let y = 0; y < canvas.height; y += 3) g.fillRect(0, y, canvas.width, 1);
      texture.needsUpdate = true;
    },
  };
}

/** A blink every few seconds: 1 open, dipping to 0 for a fifth of a second. */
const blinkOpen = (t: number) => {
  const phase = (t + 0.7) % 4.3;
  return phase < 0.2 ? 1 - Math.sin((phase / 0.2) * Math.PI) : 1;
};

/** One shared rig per model, created on first use. A failed download can be retried by the next scene. */
function rig(which: "wallE" | "eve") {
  if (!rigs.has(which)) {
    const promise = which === "wallE" ? wallERig() : eveRig();
    promise.catch(() => rigs.delete(which));
    rigs.set(which, promise);
  }
  return rigs.get(which)!;
}

/* ---------- Looking and reaching ---------- */

const _local = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion();

/** `target` (world) as seen from `joint`, in the joint's parent space (the model's own axes). */
function seen(joint: THREE.Object3D, target: THREE.Vector3) {
  joint.parent!.updateWorldMatrix(true, false);
  return joint.parent!.worldToLocal(_local.copy(target)).sub(joint.position);
}

/** Turns WALL-E's head (front +x) to look at `target`: yaw about y, then pitch about z. */
function lookWallE(head: THREE.Object3D, target: THREE.Vector3, amount: number, roll: number) {
  const d = seen(head, target);
  const yaw = THREE.MathUtils.clamp(Math.atan2(-d.z, d.x), -1.2, 1.2), pitch = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.6);
  head.rotation.set(roll, yaw * amount, pitch * amount);
}

/** Turns EVE's head (front +z) to look at `target`: yaw about y, then pitch about x (positive looks down). */
function lookEve(head: THREE.Object3D, target: THREE.Vector3, amount: number, roll: number) {
  const d = seen(head, target);
  const yaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -1.2, 1.2), pitch = THREE.MathUtils.clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.6, 0.6);
  head.rotation.set(pitch * amount, yaw * amount, roll);
}

const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);

/**
 * Places one of EVE's floating arms so its rounded tip comes to rest just touching `target` (in her rig's space),
 * blended from rest by `amount`. Her arms aren't attached, so the arm moves as well as turns: it comes in from a point
 * beside and in front of her shoulder, which keeps the blade outside her body all the way to the target.
 */
function placeArm(arm: THREE.Object3D, target: THREE.Vector3, amount: number, rest: THREE.Euler) {
  const touch = (arm.userData.length as number) * 0.045; // the tip stops this short, so it rests against a stem
  const home = new THREE.Vector3().fromArray(arm.userData.rest as number[]);
  const length = arm.userData.length as number, side = arm.userData.side as number;
  const clear = home.clone().add(new THREE.Vector3(side * length * 0.42, length * 0.08, length * 0.12));
  const along = target.clone().sub(clear).normalize();
  const at = target.clone().addScaledVector(along, -((arm.userData.reach as number) + touch));
  arm.position.lerpVectors(home, at, amount);
  arm.quaternion.slerpQuaternions(new THREE.Quaternion().setFromEuler(rest), new THREE.Quaternion().setFromUnitVectors(DOWN, along), amount);
}

/**
 * One of EVE's arms cradling something at `target` (her rig's space) with the other, the way she carries things in the
 * film: the arm comes out a little from her side and reaches forward, its tip resting against the stem from its own
 * side, the two tips meeting in front of her chest. Fitted against her actual body and head: every part of the arm
 * stays clear of both by about 5% of its length, and the two tips just miss each other. Blended from rest by `amount`.
 */
function cradleArm(arm: THREE.Object3D, target: THREE.Vector3, amount: number, rest: THREE.Euler) {
  const home = new THREE.Vector3().fromArray(arm.userData.rest as number[]);
  const length = arm.userData.length as number, side = arm.userData.side as number;
  const tip = target.clone().add(new THREE.Vector3(side * length * 0.11, 0, 0));
  const anchor = home.clone().add(new THREE.Vector3(side * length * 0.16, 0, length * 0.15));
  const along = tip.clone().sub(anchor).normalize();
  const at = tip.addScaledVector(along, -((arm.userData.reach as number) + length * 0.02));
  // Turned a little about its own length, so the blade's edge stays off her body.
  const aim = new THREE.Quaternion().setFromUnitVectors(DOWN, along).multiply(_p.setFromAxisAngle(UP, -side * 0.5));
  arm.position.lerpVectors(home, at, amount);
  arm.quaternion.slerpQuaternions(new THREE.Quaternion().setFromEuler(rest), aim, amount);
}


/** A point in world space, in an arm's parent (her rig's) space. */
function inRig(arm: THREE.Object3D, world: THREE.Vector3) {
  arm.parent!.updateWorldMatrix(true, false);
  return arm.parent!.worldToLocal(world.clone());
}

/**
 * Keeps a held flower standing straight up whatever the arm and wrist are doing, turned the way `body` faces (the
 * robot's upright outer group, which only ever turns about y).
 */
function upright(anchor: THREE.Object3D, body: THREE.Object3D) {
  anchor.parent!.updateWorldMatrix(true, false);
  const want = body.getWorldQuaternion(_q), parent = anchor.parent!.getWorldQuaternion(_p);
  anchor.quaternion.copy(parent.invert().multiply(want));
}

/* ---------- The cast ---------- */

/**
 * Puts a flower in a hand: upright, `height` tall in scene units, its stem gripped near the bottom so the bloom
 * stands clear above the fingers. Sized against the rig's own scale (never the scene's), so a scene that is
 * mid-transition can't distort it.
 */
function hold(flower: THREE.Object3D, anchor: THREE.Object3D, rigScale: number, height: number) {
  const scale = height / rigScale;
  const stem = new THREE.Group();
  flower.scale.setScalar(scale);
  flower.position.set(0, -0.08 * scale, 0);
  stem.name = "stem";
  stem.add(flower);
  anchor.add(stem);
  flower.visible = true;
  return stem;
}

/** A held flower's height, in scene units: a tiny rose. */
const FLOWER_HEIGHT = 0.18;
/** How far WALL-E drives in, in scene units. */
const DRIVE = 0.24;
/** Where the viewer is, roughly, from a robot standing in the scene: in front, at eye height. */
const VIEWER = new THREE.Vector3(0, 0.5, 6);
/** Where on a held flower's stem EVE takes it (flower units: 0 is the cut end, 0.6 the bloom). */
const STEM_POINT = new THREE.Vector3(0, 0.24, 0);
/** The handoff, in seconds from when both robots are in place. It plays once, then they stay together. */
const STORY = { driveIn: [0, 1.6], raise: [1.2, 2.8], reach: [2.6, 4.2], close: [4.0, 4.6], handoff: 4.7, release: [4.7, 5.2], draw: [4.9, 6.4], lower: [5.2, 6.6] } as const;
/** Without motion, the pair rests on the handoff itself: her fingers closing on the stem while he still holds it. */
const STILL_AT = 4.55;

/* ---------- Moves ---------- */

/** How long each move lasts, in seconds. */
const MOVE_TIME: Record<Move, number> = { fly: 6.5, spin: 3.2, dance: 6, wave: 3.4, jump: 2.8, happy: 4.2, sad: 5, shy: 4.6, love: 5, surprised: 3,
  laugh: 4, unimpressed: 4, playful: 4, sleepy: 5, angry: 4,
  // the snowman's own moves (snowman.ts times and plays them): the robots are never given these.
  hug: 5, melt: 6.2, sneeze: 6, sniff: 4.6, kiss: 3.8, bow: 4.4, clap: 3.4, fallapart: 5, give: 4.8,
};
/** When the pair's moves first start (seconds from when both are in place: after the handoff and her happy bob), and the pause before they repeat. */
const ROUTINE_FROM = 7.4, ROUTINE_REST = 2;
const DOWN_AXIS = new THREE.Vector3(0, -1, 0);
/** EVE's wave: where her arm's tip points, and the turn that puts it there (its flat face then faces the viewer). */
const waveTip = new THREE.Vector3(), waveAim = new THREE.Quaternion();

/** One move in a routine: when it runs (seconds into the routine) and which robots do it. */
type Beat = { move: Move; from: number; to: number; wallE: boolean; eve: boolean };
/** A move being done: how far through it (`u`, 0..1), and how fully (`env`, easing in at the start and out at the end). */
type Doing = { move: Move; u: number; env: number };

/**
 * The actions asked for, one after another in the order the prompt says them (an action both robots do, they do
 * together), and each robot's feeling (the last one named), which it shows the whole time.
 */
function routine(moves: RobotMove[], actions: boolean) {
  const beats: Beat[] = [];
  const feeling: { wallE?: Move; eve?: Move } = {};
  for (const m of moves) if (feelings.includes(m.move)) feeling[m.robot === "WALL-E" ? "wallE" : "eve"] = m.move;
  let at = 0;
  for (const { move } of actions ? moves : []) {
    if (feelings.includes(move) || beats.some(b => b.move === move)) continue;
    const by = moves.filter(m => m.move === move);
    beats.push({ move, from: at, to: at + MOVE_TIME[move], wallE: by.some(m => m.robot === "WALL-E"), eve: by.some(m => m.robot === "EVE") });
    at += MOVE_TIME[move];
  }
  return { beats, length: at, feeling };
}

/**
 * A robot's feeling, `elapsed` seconds into the scene: from the first moment, looping. Surprise comes as a jolt now and
 * then (it can't last); the others stay on.
 */
function feelingAt(move: Move | undefined, elapsed: number): Doing | null {
  if (!move) return null;
  if (move === "surprised") {
    const u = Math.min(1, (elapsed % 7) / MOVE_TIME.surprised);
    return { move, u, env: smooth(0, 0.15, u) * (1 - smooth(0.85, 1, u)) };
  }
  return { move, u: (elapsed % MOVE_TIME[move]) / MOVE_TIME[move], env: smooth(0, 0.6, elapsed) };
}

/** What a robot is doing `t` seconds into its routine, if anything. */
function doing(beats: Beat[], t: number, who: "wallE" | "eve"): Doing | null {
  for (const b of beats) {
    if (!b[who] || t < b.from || t >= b.to) continue;
    const u = (t - b.from) / (b.to - b.from);
    return { move: b.move, u, env: smooth(0, 0.15, u) * (1 - smooth(0.85, 1, u)) };
  }
  return null;
}

/** The shortest turn from angle `a` to angle `b`. */
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** A hop over the stretch a..b of a move: 0 → 1 → 0, quick off the ground and quick to land. */
const hop = (u: number, a: number, b: number) => (u <= a || u >= b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI));

/** A WALL-E pose (see wallEPose). */
type Pose = ReturnType<typeof wallEPose>;

/** Between two poses: `k` of the way from `a` to `b`. */
function mixPose(a: Pose, b: Pose, k: number): Pose {
  const out = { ...a };
  for (const key of Object.keys(a) as (keyof Pose)[]) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

/**
 * WALL-E's part in a move: `turn` on the spot (radians, left positive; his tracks run opposite ways), `rock` back and
 * forth on his tracks (scene units), `lift` off the ground (a jump), `tilt` of his body (forward positive), each arm
 * raised (`arm`, `armL`), each claw's openness (`claw`, `clawL`: 0 shut tight, 0.45 relaxed, 1 wide), each wrist's roll
 * (`wrist`, `wristL`), his head's `nod` (up positive), `roll` and `yaw` (turning away), and `look`, how much he keeps
 * looking at whoever he was looking at.
 */
function wallEPose(d: Doing | null, t: number) {
  const pose = { turn: 0, rock: 0, lift: 0, tilt: 0, arm: 0, armL: 0, claw: 0.45, clawL: 0.45, wrist: 0, wristL: 0, nod: 0, roll: 0, yaw: 0, look: 1 };
  if (!d) return pose;
  const { move, u, env } = d;
  /** Both claws: `right` and `left` openness, eased in with the move. */
  const claws = (right: number, left = right) => { pose.claw = 0.45 + (right - 0.45) * env; pose.clawL = 0.45 + (left - 0.45) * env; };
  if (move === "spin") {
    // A full turn on the spot, easing in and out, looking straight ahead and a little up the whole way round.
    pose.turn = smooth(0.08, 0.92, u) * Math.PI * 2;
    pose.nod = 0.12 * env; pose.look = 1 - env;
    pose.armL = 0.3 * env; claws(0.85);
  } else if (move === "dance") {
    // Swivelling side to side and rocking on his tracks to the beat, head bobbing, arm pumping.
    const beat = t * 4.2;
    pose.turn = Math.sin(beat / 2) * 0.5 * env;
    pose.rock = Math.sin(beat / 2) * 0.05 * env;
    pose.tilt = Math.sin(beat) * 0.045 * env; // bobbing forward and back on the beat
    pose.roll = Math.sin(beat / 2) * 0.12 * env;
    pose.arm = (0.08 + Math.max(0, Math.sin(beat)) * 0.16) * env;
    pose.nod = Math.sin(beat) * 0.1 * env; pose.look = 1 - 0.6 * env;
    // His other arm pumps on the off-beat, claws snapping and wrists twisting to the beat.
    pose.armL = (0.08 + Math.max(0, Math.sin(beat + Math.PI)) * 0.16) * env;
    claws(0.45 + 0.42 * Math.sin(beat * 2), 0.45 + 0.42 * Math.sin(beat * 2 + Math.PI));
    pose.wrist = Math.sin(beat) * 0.4 * env; pose.wristL = -Math.sin(beat) * 0.4 * env;
  } else if (move === "wave") {
    // His arm up high, waving.
    pose.arm = (0.5 + Math.sin(t * 9) * 0.16) * env;
    pose.nod = 0.06 * env;
    pose.armL = 0.15 * env; claws(0.45 + 0.45 * Math.sin(t * 9), 0.6); pose.wrist = Math.sin(t * 9) * 0.25 * env;
  } else if (move === "jump") {
    // He leans in to get ready, springs up with his head and arm thrown high, lands, and bounces once more.
    const up = hop(u, 0.22, 0.56), again = hop(u, 0.62, 0.78);
    pose.lift = up * 0.2 + again * 0.06;
    pose.tilt = 0.12 * hop(u, 0.05, 0.24) - 0.1 * up + 0.07 * hop(u, 0.54, 0.66);
    pose.arm = 0.55 * up + 0.2 * again; pose.nod = 0.3 * up - 0.12 * hop(u, 0.52, 0.64);
    pose.look = 1 - 0.7 * up;
    pose.armL = 0.6 * up + 0.2 * again; pose.claw = pose.clawL = 0.45 + 0.55 * up;
  } else if (move === "happy") {
    // Little hops, swivelling side to side, head rocking, arm waggling.
    pose.lift = Math.abs(Math.sin(t * 6)) * 0.045 * env;
    pose.turn = Math.sin(t * 3) * 0.2 * env;
    pose.roll = Math.sin(t * 6) * 0.14 * env; pose.nod = 0.12 * env;
    pose.arm = (0.3 + Math.sin(t * 10) * 0.14) * env;
    pose.armL = (0.3 + Math.sin(t * 10 + Math.PI) * 0.14) * env;
    claws(0.45 + 0.45 * Math.sin(t * 12)); pose.wrist = Math.sin(t * 6) * 0.3 * env; pose.wristL = -pose.wrist; // clapping
  } else if (move === "sad") {
    // Head drooping, arm dropping, easing back on his tracks, a slow sigh.
    pose.nod = (-0.45 + Math.sin(t * 0.9) * 0.04) * env; pose.roll = 0.08 * env;
    pose.arm = -0.12 * env; pose.rock = -0.035 * env; pose.tilt = 0.05 * env;
    pose.look = 1 - 0.85 * env;
    pose.armL = -0.12 * env; claws(0.3); pose.wrist = pose.wristL = 0.25 * env; // limp
  } else if (move === "shy") {
    // Head turned away and down, fidgeting back and forth on his tracks.
    pose.yaw = 0.6 * env; pose.nod = -0.22 * env; pose.roll = -0.1 * env;
    pose.turn = Math.sin(t * 2.4) * 0.1 * env; pose.rock = Math.sin(t * 2.4) * 0.012 * env;
    pose.arm = 0.08 * env; pose.look = 1 - env;
    // His left hand up near his face, claw fidgeting, wrist twisting.
    pose.armL = 0.32 * env; claws(0.2, 0.3 + 0.25 * Math.sin(t * 11)); pose.wristL = Math.sin(t * 3) * 0.45 * env;
  } else if (move === "love") {
    // Dreamy: head tilted and swaying, a slow sway on his tracks, arm raised a little.
    pose.roll = Math.sin(t * 1.3) * 0.22 * env; pose.nod = 0.1 * env;
    pose.turn = Math.sin(t * 1.3) * 0.12 * env; pose.arm = 0.18 * env;
    pose.armL = 0.22 * env; claws(0.6, 0.45 + 0.3 * Math.sin(t * 1.5)); pose.wristL = Math.sin(t * 1.3) * 0.3 * env;
  } else if (move === "surprised") {
    // A jolt: a little jump back, head shooting up, arm flung up; then frozen, staring.
    const jolt = smooth(0, 0.12, u) * env;
    pose.lift = hop(u, 0.02, 0.16) * 0.07;
    pose.rock = -0.06 * jolt; pose.tilt = -0.08 * jolt;
    pose.nod = 0.32 * jolt; pose.arm = 0.45 * jolt;
    pose.armL = 0.5 * jolt; pose.claw = pose.clawL = 0.45 + 0.55 * jolt; // claws flung open
  } else if (move === "laugh") {
    // Shaking with laughter: little bounces, leaning back, head thrown up, claws clapping.
    pose.lift = Math.abs(Math.sin(t * 14)) * 0.02 * env;
    pose.tilt = (-0.05 + Math.sin(t * 14) * 0.03) * env; pose.nod = 0.2 * env; pose.roll = Math.sin(t * 7) * 0.1 * env;
    pose.arm = Math.abs(Math.sin(t * 7)) * 0.2 * env; pose.armL = (0.15 + Math.abs(Math.sin(t * 7 + 1)) * 0.25) * env;
    claws(0.45 + 0.45 * Math.sin(t * 16));
  } else if (move === "unimpressed") {
    // Quite still: head tilted, a flat side-eye, arms down, claws shut.
    pose.nod = -0.05 * env; pose.roll = 0.12 * env; pose.yaw = 0.25 * env; pose.look = 1 - 0.5 * env;
    pose.arm = -0.04 * env; pose.armL = -0.06 * env; claws(0.12);
  } else if (move === "playful") {
    // Bobbing and tilting his head, waggling his free arm, claws snapping.
    pose.roll = Math.sin(t * 2.5) * 0.2 * env; pose.nod = 0.1 * env; pose.turn = Math.sin(t * 2.5) * 0.15 * env;
    pose.rock = Math.sin(t * 5) * 0.01 * env;
    pose.armL = (0.2 + Math.sin(t * 5) * 0.2) * env; claws(0.45 + 0.4 * Math.sin(t * 7), 0.45 + 0.4 * Math.sin(t * 7 + 1.5));
    pose.wristL = Math.sin(t * 2.5) * 0.4 * env;
  } else if (move === "sleepy") {
    // Head drooping and bobbing as he nods off, arms hanging, claws loose.
    pose.nod = (-0.35 + Math.sin(t * 0.6) * 0.08) * env; pose.roll = 0.15 * env; pose.tilt = 0.04 * env; pose.look = 1 - 0.9 * env;
    pose.arm = -0.1 * env; pose.armL = -0.1 * env; claws(0.62); pose.wrist = pose.wristL = 0.2 * env;
  } else if (move === "angry") {
    // Trembling, head lowered in a glare, arm raised, claws snapping.
    pose.turn = Math.sin(t * 22) * 0.04 * env; pose.rock = Math.sin(t * 22) * 0.006 * env;
    pose.nod = -0.12 * env; pose.tilt = 0.06 * env;
    pose.armL = 0.35 * env; claws(0.45 + 0.5 * Math.sin(t * 14));
  }
  return pose;
}

/**
 * EVE's part in a feeling or a jump (flying, spinning, dancing and waving are placed in the cast): how high she
 * rises, how she leans, twirls and banks, how her head drops (positive down) and turns away, and what her eyes show.
 */
function eveFeeling(d: Doing | null, t: number) {
  const pose = { rise: 0, lean: 0, twirl: 0, bank: 0, headDown: 0, headAway: 0, roll: 0, expression: "normal" as Expression };
  if (!d) return pose;
  const { move, u, env } = d;
  if (move === "jump") {
    pose.rise = hop(u, 0.2, 0.6) * 0.32 + hop(u, 0.64, 0.8) * 0.08; pose.lean = -0.12 * hop(u, 0.2, 0.6); pose.expression = "happy";
  } else if (move === "happy") {
    pose.rise = Math.abs(Math.sin(t * 6)) * 0.06 * env; pose.twirl = Math.sin(t * 3) * 0.4 * env; pose.expression = "happy";
  } else if (move === "sad") {
    pose.rise = -0.05 * env; pose.lean = 0.14 * env; pose.headDown = 0.4 * env; pose.expression = "sad";
  } else if (move === "shy") {
    pose.twirl = Math.sin(t * 1.6) * 0.32 * env; pose.headDown = 0.28 * env; pose.headAway = 0.45 * env; pose.expression = "shy";
  } else if (move === "love") {
    pose.bank = Math.sin(t * 1.4) * 0.1 * env; pose.roll = Math.sin(t * 1.4) * 0.12 * env;
    pose.rise = Math.sin(t * 2) * 0.03 * env; pose.expression = "love";
  } else if (move === "surprised") {
    const jolt = smooth(0, 0.12, u) * env;
    pose.rise = hop(u, 0.02, 0.18) * 0.12 + 0.03 * jolt; pose.lean = -0.16 * jolt; pose.expression = "surprised";
  } else if (move === "laugh") {
    pose.rise = Math.abs(Math.sin(t * 9)) * 0.035 * env; pose.lean = -0.08 * env; pose.roll = Math.sin(t * 9) * 0.05 * env; pose.expression = "laugh";
  } else if (move === "unimpressed") {
    pose.roll = 0.15 * env; pose.headAway = 0.2 * env; pose.expression = "unimpressed";
  } else if (move === "playful") {
    pose.roll = Math.sin(t * 2.5) * 0.18 * env; pose.twirl = Math.sin(t * 2.5) * 0.2 * env;
    pose.rise = Math.abs(Math.sin(t * 5)) * 0.03 * env; pose.expression = "wink";
  } else if (move === "sleepy") {
    pose.rise = -0.03 * env; pose.lean = 0.08 * env; pose.headDown = (0.25 + Math.sin(t * 0.6) * 0.06) * env; pose.roll = 0.1 * env; pose.expression = "sleepy";
  } else if (move === "angry") {
    pose.lean = 0.1 * env; pose.twirl = Math.sin(t * 22) * 0.03 * env; pose.headDown = 0.1 * env; pose.expression = "angry";
  }
  if (env < 0.3) pose.expression = "normal";
  return pose;
}

/**
 * EVE's feeling pose under whatever action she's doing: the feeling's body fades while an action leads, a jump adds its
 * own hop, and her eyes keep showing the feeling the whole time.
 */
function feelingPose(action: Doing | null, feeling: Doing | null, t: number) {
  const a = eveFeeling(action, t), f = eveFeeling(feeling, t), k = 1 - (action?.env ?? 0);
  return {
    rise: a.rise + f.rise * k, lean: a.lean + f.lean * k, twirl: a.twirl + f.twirl * k, bank: a.bank + f.bank * k,
    headDown: a.headDown + f.headDown * k, headAway: a.headAway + f.headAway * k, roll: a.roll + f.roll * k,
    expression: feeling && f.expression !== "normal" ? f.expression : a.expression,
  };
}

/* ---------- The cast ---------- */

/**
 * Whichever robots were named, standing on the floor at the origin. The models arrive asynchronously; `onReady` is
 * called once they're in place (for scenes that only redraw on demand, `motion` false).
 * Together, once: WALL-E drives up to EVE and raises the flower; she watches it, her arm floats out to it and her
 * fingers unfold and close on the stem; he lets go; she draws it to her chest, looks at it, then back at him with a
 * happy bob. Then they stay, looking at each other, doing the moves asked for every so often.
 * Alone, on a loop: WALL-E drives forward, does his moves and offers the flower to the viewer; EVE hovers, looks
 * around and twirls, or does her moves.
 * `room` scales how far EVE flies (smaller among an arrangement than on the open floor).
 */
export function robotCast(cast: { wallE: boolean; eve: boolean; flower: THREE.Object3D | null; moves?: RobotMove[]; room?: number; facing?: number; festive?: RobotFestiveOptions }, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group();
  const pair = cast.wallE && cast.eve;
  const festiveUpdates: ((t: number) => void)[] = [];
  if (cast.festive?.display) {
    const disp = buildChristmasRobotDisplay(1225);
    group.add(disp.object);
    festiveUpdates.push(disp.update);
  }
  // Only their own moves (the snowman's are played by snowman.ts).
  cast = { ...cast, moves: cast.moves?.filter(m => m.robot === "WALL-E" || m.robot === "EVE") };
  // Still scenes show the plain pose, not a frozen move.
  // Still scenes show the feelings, but no action caught mid-way.
  const plan = routine(cast.moves ?? [], motion), room = cast.room ?? 1;
  // The flower lives in the group from the start, so the scene's cleanup frees it even if a model never arrives.
  if (cast.flower) { cast.flower.visible = false; group.add(cast.flower); }
  type WallE = {
    object: THREE.Object3D; home: THREE.Vector3; heading: number; scale: number; head?: THREE.Object3D; arm?: THREE.Object3D; hand?: THREE.Object3D;
    fingers?: THREE.Object3D; thumb?: THREE.Object3D; stem?: THREE.Object3D; tracks: THREE.InstancedMesh[]; wheels: THREE.Object3D[];
    armL?: THREE.Object3D; handL?: THREE.Object3D; fingersL?: THREE.Object3D; thumbL?: THREE.Object3D;
    /** How far he has driven, his turn on the spot, all his turning added up, how far it has run his tracks, and half the distance between them. */
    driven: number; turned: number; spun: number; rolled: number; halfTrack: number;

  };
  type Eve = {
    object: THREE.Object3D; body: THREE.Object3D; home: THREE.Vector3; facing: number; head?: THREE.Object3D; reach?: THREE.Object3D; other?: THREE.Object3D;
    carry: THREE.Object3D; hold: THREE.Vector3; stem?: THREE.Object3D; scale: number;
    eyes?: ReturnType<typeof eyeDisplay>;
  };
  let wallE: WallE | null = null, eve: Eve | null = null;
  // Staged on a slight diagonal (WALL-E a little behind, EVE a little in front), so that facing each other still shows
  // his lenses to the viewer. He faces her exactly (tracks only drive the way they point); she floats, so she can turn
  // her body a little toward the viewer while her head keeps looking at him.
  const wallEHome = new THREE.Vector3(-0.62, 0, -0.12), eveHome = new THREE.Vector3(0.45, HOVER, 0.1);
  const toEve = Math.atan2(eveHome.x - wallEHome.x, eveHome.z - wallEHome.z), toWallE = toEve + Math.PI;
  const toWallEDir = new THREE.Vector3(wallEHome.x - eveHome.x, 0, wallEHome.z - eveHome.z).normalize();

  const pending: Promise<unknown>[] = [];
  if (cast.wallE) pending.push(rig("wallE").then(template => {
    const object = template.clone(true);
    object.rotation.order = "YXZ"; // heading, then leaning forward or back
    // (`facing`: one robot standing beside the snowman turns toward him.)
    if (pair) object.position.copy(wallEHome); object.rotation.y = pair ? toEve : cast.facing ?? 0.35;
    group.add(object);
    const find = (n: string) => object.getObjectByName(n);
    const tracks: THREE.InstancedMesh[] = [], wheels: THREE.Object3D[] = [];
    object.traverse(o => {
      if (o instanceof THREE.InstancedMesh && /^track/.test(o.name)) tracks.push(o);
      if (o.name === "wheel") wheels.push(o);
    });
    const scale = template.userData.scale as number, measured = template.userData.treadPrint as TreadPrint | undefined;
    wallE = {
      object, home: object.position.clone(), heading: object.rotation.y, scale, head: find("head"), arm: find("arm"), hand: find("hand"), fingers: find("fingers"), thumb: find("thumb"),
      armL: find("armL"), handL: find("handL"), fingersL: find("fingersL"), thumbL: find("thumbL"),
      tracks, wheels, driven: 0, turned: 0, spun: 0, rolled: 0, halfTrack: measured ? Math.abs(measured.lateral) * scale : 0.16,
    };
    const grip = find("grip");
    if (cast.flower && grip) wallE.stem = hold(cast.flower, grip, scale, FLOWER_HEIGHT);
    if (cast.festive?.hat && wallE.head?.userData.hatAnchor) {
      const hat = buildSantaHat(wallE.head.userData.hatAnchor as RobotHatAnchor);
      wallE.head.add(hat.object);
      festiveUpdates.push(hat.update);
    }
    const wallERigNode = wallE.head?.parent;
    if (cast.festive?.cape && wallERigNode?.userData.capeAnchor) {
      const cape = buildSantaCape(wallERigNode.userData.capeAnchor as RobotCapeAnchor);
      wallERigNode.add(cape.object);
      festiveUpdates.push(cape.update);
    }
  }));
  if (cast.eve) pending.push(rig("eve").then(template => {
    const object = template.clone(true), body = new THREE.Group();
    body.add(...object.children);
    object.add(body);
    object.position.copy(pair ? eveHome : new THREE.Vector3(0, HOVER, 0)); object.rotation.y = pair ? toWallE + 0.3 : cast.facing ?? -0.2;
    group.add(object);
    // Facing WALL-E she reaches with her right arm, the one on his side; alone, a held flower is in her left.
    const reach = object.getObjectByName(pair ? "armRight" : "armLeft"), other = object.getObjectByName(pair ? "armLeft" : "armRight");
    // What she holds rides on a carry point in front of her; her arm tips close around it from either side, the way she
    // cradles things in the film. It sits centered in front of her chest, just under her head, so the bloom shows.
    const rigSpace = reach?.parent ?? object, length = (reach?.userData.length as number | undefined) ?? 0;
    const chest = new THREE.Vector3().fromArray((rigSpace.userData.chest as number[] | undefined) ?? [0, 0, 0]);
    const shoulder = new THREE.Vector3().fromArray((reach?.userData.rest as number[] | undefined) ?? chest.toArray());
    const carry = new THREE.Object3D();
    rigSpace.add(carry);
    const holdAt = new THREE.Vector3(chest.x, shoulder.y - length * 0.32, shoulder.z + length * 1.1);
    eve = { object, body, home: object.position.clone(), facing: object.rotation.y, head: object.getObjectByName("head"), reach, other, carry, hold: holdAt, scale: template.userData.scale as number };
    const eyeMap = template.userData.eyes as EyeMap | undefined, head = object.getObjectByName("head");
    if (eyeMap && head) eve.eyes = eyeDisplay(head, eyeMap);
    if (cast.flower && !cast.wallE) {
      carry.position.copy(holdAt);
      eve.stem = hold(cast.flower, carry, eve.scale, FLOWER_HEIGHT);
      eve.stem.children[0].position.y = -STEM_POINT.y * eve.stem.children[0].scale.y; // held mid-stem
    }
    if (cast.festive?.hat && eve.head?.userData.hatAnchor) {
      const hat = buildSantaHat(eve.head.userData.hatAnchor as RobotHatAnchor);
      eve.head.add(hat.object);
      festiveUpdates.push(hat.update);
    }
    if (cast.festive?.cape && rigSpace.userData.capeAnchor) {
      const cape = buildSantaCape(rigSpace.userData.capeAnchor as RobotCapeAnchor);
      rigSpace.add(cape.object);
      festiveUpdates.push(cape.update);
    }
  }));

  let ready = false, start = -1, handed = false, born = -1;
  const handedAt = new THREE.Vector3();
  Promise.allSettled(pending).then(() => {
    ready = true;
    if (!motion) { if (pair) story(STILL_AT, STILL_AT); else alone(LOOP * 0.5); }
    onReady?.();
  });

  const eyes = new THREE.Vector3(), bloom = new THREE.Vector3(), viewer = new THREE.Vector3(), stemPoint = new THREE.Vector3();
  const took = new THREE.Vector3(), tookTurn = new THREE.Quaternion();
  const spot = new THREE.Vector3(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), further = new THREE.Vector3();
  const restRight = new THREE.Euler(0, 0, -0.05, "YXZ"), restLeft = new THREE.Euler(0, 0, 0.05, "YXZ");
  const rest = (arm: THREE.Object3D) => (arm.name === "armRight" ? restRight : restLeft);

  /**
   * WALL-E's tracks and wheels, after driving `distance` (scene units) from home along his heading, turned `turn` on
   * the spot and rocked `rock` along the way he now faces, `lift` off the ground and leaning `tilt` (forward positive).
   */
  const driveTo = (w: WallE, distance: number, turn = 0, rock = 0, lift = 0, tilt = 0) => {
    // Turning on the spot runs his two tracks opposite ways: the right one forward to turn left. Counted frame by
    // frame, the short way round, so a full turn carries straight on into the next.
    const turning = turnTo(w.turned, turn);
    w.turned = turn; w.spun += turning; w.rolled += turning * w.halfTrack;
    const along = distance + rock;
    w.driven = along;
    const facing = w.heading + turn;
    w.object.rotation.y = facing;
    w.object.rotation.x = tilt;
    w.object.position.set(
      w.home.x + Math.sin(w.heading) * distance + Math.sin(facing) * rock, lift,
      w.home.z + Math.cos(w.heading) * distance + Math.cos(facing) * rock,
    );
    for (const track of w.tracks) runTrack(track, (along + (track.name === "trackRight" ? w.rolled : -w.rolled)) / w.scale);
    for (const wheel of w.wheels) wheel.rotation.z = -(along + (wheel.userData.side as number) * w.rolled) / w.scale / (wheel.userData.radius as number);
  };

  /**
   * Where EVE flies on a move's way round, `θ` of the way (0..1): round `around` (WALL-E), in front of him first, a
   * little wider than where she started; or, alone, a figure of eight through her own spot.
   */
  const flightAt = (θ: number, env: number, around: THREE.Vector3 | null, out: THREE.Vector3) => {
    if (around) {
      const a = Math.atan2(spot.x - around.x, spot.z - around.z) - θ * Math.PI * 2;
      const r = Math.hypot(spot.x - around.x, spot.z - around.z) + 0.25 * env;
      return out.set(around.x + Math.sin(a) * r, spot.y, around.z + Math.cos(a) * r);
    }
    const s = θ * Math.PI * 2;
    return out.set(spot.x + Math.sin(s) * 0.75 * room, spot.y, spot.z + Math.sin(2 * s) * 0.32 * room);
  };

  /**
   * EVE's part in a move, from `spot` facing `facing`: places her (flying, she rises off her spot, turns the way she's
   * going, leans into it and banks round the turns) and returns how her body leans, twirls and banks.
   */
  const eveMove = (v: Eve, d: Doing | null, t: number, facing: number, around: THREE.Vector3 | null) => {
    v.object.position.copy(spot); v.object.rotation.y = facing;
    const pose = { lean: 0, twirl: 0, bank: 0 };
    if (!d) return pose;
    const { move, u, env } = d;
    if (move === "fly") {
      const θ = smooth(0, 1, u);
      flightAt(θ, env, around, here); flightAt(θ + 0.004, env, around, ahead); flightAt(θ + 0.008, env, around, further);
      const way = Math.atan2(ahead.x - here.x, ahead.z - here.z), next = Math.atan2(further.x - ahead.x, further.z - ahead.z);
      v.object.position.copy(here).y += 0.3 * room * env;
      v.object.rotation.y = facing + turnTo(facing, way) * smooth(0, 0.12, u) * (1 - smooth(0.88, 1, u));
      pose.lean = 0.32 * env;
      pose.bank = THREE.MathUtils.clamp((-turnTo(way, next) / 0.004) * 0.06, -0.5, 0.5) * env;
    } else if (move === "spin") {
      // Two twirls, rising a little.
      pose.twirl = smooth(0.06, 0.94, u) * Math.PI * 4;
      v.object.position.y += 0.06 * env;
    } else if (move === "dance") {
      // Swaying side to side to the same beat as him (gliding across and back, banking into each sway), bouncing on it.
      const sway = Math.sin(t * 2.1);
      pose.twirl = sway * 0.55 * env;
      pose.bank = -sway * 0.22 * env;
      v.object.position.x += Math.cos(facing) * sway * 0.14 * room * env;
      v.object.position.z -= Math.sin(facing) * sway * 0.14 * room * env;
      v.object.position.y += Math.abs(Math.sin(t * 4.2)) * 0.07 * env;
    } else if (move === "wave") {
      // Turning partly toward the viewer to wave.
      v.object.rotation.y = facing + turnTo(facing, Math.atan2(-spot.x, VIEWER.z - spot.z)) * 0.55 * env;
    }
    return pose;
  };

  /**
   * EVE's arms. Holding something, both tips cradle it (`gather` brings in the second), one keeping it while the other
   * waves. Free, they hang and sway, sweep back in flight, open wide in a twirl, swing up by turns in a dance, or wave.
   */
  const eveArms = (v: Eve, holding: boolean, d: Doing | null, t: number, gather = 1) => {
    const waving = d?.move === "wave" ? d.env : 0;
    const free = (arm: THREE.Object3D, phase: number) => {
      const side = arm.userData.side as number;
      let x = Math.sin(t * 1.6 + phase) * 0.08, z = rest(arm).z;
      if (d?.move === "fly") x += 0.6 * d.env;
      if (d?.move === "spin") z += side * 0.9 * d.env;
      if (d?.move === "dance") z += side * (0.25 + 0.55 * Math.max(0, Math.sin(t * 4.2 + phase * Math.PI))) * d.env;
      // Feelings: arms flung up (jump, surprised), swinging up by turns (happy), hanging limp (sad), tucked in (shy).
      if (d?.move === "jump" || d?.move === "surprised") z += side * 1.1 * d.env;
      if (d?.move === "happy") z += side * (0.3 + 0.6 * Math.max(0, Math.sin(t * 6 + phase * Math.PI))) * d.env;
      if (d?.move === "sad") { z -= side * 0.08 * d.env; x -= 0.1 * d.env; }
      if (d?.move === "shy") { x -= 0.35 * d.env; z -= side * 0.12 * d.env; }
      if (d?.move === "laugh") z += side * (0.2 + 0.3 * Math.abs(Math.sin(t * 9 + phase))) * d.env;
      if (d?.move === "playful") z += side * (0.15 + 0.35 * Math.max(0, Math.sin(t * 5 + phase * Math.PI))) * d.env;
      if (d?.move === "sleepy") { x -= 0.05 * d.env; z -= side * 0.06 * d.env; }
      if (d?.move === "angry") { z += side * (0.35 + Math.sin(t * 22) * 0.04) * d.env; x += 0.2 * d.env; }
      arm.position.fromArray(arm.userData.rest as number[]);
      arm.rotation.set(x, 0, z);
    };
    // Waving hello: the arm raised in front of her toward the viewer and a little out to the side (never up over her
    // head), its flat face turned to the viewer like an open hand, the tip swaying side to side. Still joined at the
    // shoulder: it turns there, it doesn't move out.
    const wave = (arm: THREE.Object3D) => {
      if (!waving) return;
      const side = arm.userData.side as number;
      waveTip.set(side * (0.4 + Math.sin(t * 7) * 0.24), 0.42, 0.78).normalize();
      waveAim.setFromUnitVectors(DOWN_AXIS, waveTip);
      arm.quaternion.slerp(waveAim, waving);
    };
    if (holding) {
      if (v.reach) {
        // Just after taking it, her arm settles from where it took the stem into the cradle.
        if (gather < 1) { placeArm(v.reach, v.carry.position, 1, rest(v.reach)); took.copy(v.reach.position); tookTurn.copy(v.reach.quaternion); }
        cradleArm(v.reach, v.carry.position, 1, rest(v.reach));
        if (gather < 1) { v.reach.position.lerpVectors(took, v.reach.position, gather); v.reach.quaternion.slerpQuaternions(tookTurn, v.reach.quaternion.clone(), gather); }
      }
      if (v.other) { cradleArm(v.other, v.carry.position, gather * (1 - waving), rest(v.other)); wave(v.other); }
    } else {
      if (v.reach) free(v.reach, 0);
      if (v.other) { free(v.other, 1); wave(v.other); }
    }
  };

  /**
   * WALL-E's arms: the right one raised by `raise` plus the pose. Its claw holds the flower, opening by `release`, until
   * `free` (0..1) hands it over to the pose's gestures, along with the wrist (rolled `roll`). His left arm always
   * gestures. Between moves both claws fidget now and then and the arms bob, so he's never stiff.
   */
  const wallEArms = (w: WallE, pose: Pose, t: number, raise: number, free: number, roll: number, release = 0) => {
    const fidget = (phase: number) => { const c = (t + phase) % 3.9; return c < 0.55 ? Math.sin((c / 0.55) * Math.PI) * 0.4 : 0; };
    if (w.arm) w.arm.rotation.z = raise + pose.arm + Math.sin(t * 1.3) * 0.012;
    if (w.hand) w.hand.rotation.x = roll + (pose.wrist + Math.sin(t * 0.8) * 0.12) * free;
    const claw = THREE.MathUtils.lerp(release + Math.sin(t * 5.3) * 0.02, pose.claw + fidget(0), free);
    if (w.fingers) w.fingers.rotation.z = -0.14 + claw * 0.32;
    if (w.thumb) w.thumb.rotation.z = 0.2 - claw * 0.38;
    if (w.armL) w.armL.rotation.z = 0.04 + pose.armL + Math.sin(t * 1.1 + 1) * 0.03;
    if (w.handL) w.handL.rotation.x = -(pose.wristL + Math.sin(t * 0.7 + 2) * 0.15); // mirrored
    const clawL = pose.clawL + fidget(1.9) - 0.45;
    if (w.fingersL) w.fingersL.rotation.z = clawL * 0.32;
    if (w.thumbL) w.thumbL.rotation.z = -clawL * 0.38;
  };

  /** The pair: the handoff, `e` seconds in, then an idle loop with their moves. */
  const story = (e: number, t: number) => {
    const s = (span: readonly [number, number]) => smooth(span[0], span[1], e);
    const offer = s(STORY.raise) * (1 - s(STORY.lower)), reach = s(STORY.reach);
    const release = s(STORY.release), draw = s(STORY.draw);
    const given = e >= STORY.handoff;
    if (!wallE || !eve) return;
    const w = wallE, v = eve;
    // Their moves, once she has the flower, repeating after a pause.
    const cycle = plan.length + ROUTINE_REST;
    const at = e < ROUTINE_FROM || !plan.length ? -1 : (e - ROUTINE_FROM) % cycle;
    const his = doing(plan.beats, at, "wallE"), hers = doing(plan.beats, at, "eve");
    // Their feelings show from the first moment; an action takes over his body while it lasts (her eyes keep the feeling).
    const hisFeeling = feelingAt(plan.feeling.wallE, e), herFeeling = feelingAt(plan.feeling.eve, e);
    // Once the flower is hers they ease apart, so every move after has room and neither reaches into the other.
    const apart = smooth(6.2, ROUTINE_FROM, e);
    // Where she floats: she glides in to meet him as she reaches, so her floating arm stays near her side, then drifts
    // back a little past where she started.
    spot.copy(eveHome).addScaledVector(toWallEDir, 0.2 * reach * (1 - 0.35 * draw) - 0.2 * apart);
    // Every other pause between their moves (or now and then, with none asked for) they both glance out at the viewer.
    const resting = e > ROUTINE_FROM ? (plan.length ? ((e - ROUTINE_FROM) % cycle - plan.length) / ROUTINE_REST : ((e - ROUTINE_FROM) % 9) / 9) : -1;
    const glance = plan.length && Math.floor((e - ROUTINE_FROM) / cycle) % 2 === 0 ? 0 : plan.length ? hop(resting, 0.08, 0.92) : hop(resting, 0.5, 0.78);
    // Watching the other do a move, each cheers them on: he bounces and claps, she bobs with happy eyes.
    const cheerHim = hers && !his && hers.move !== "fly" ? hers.env : 0, cheerHer = his && !hers ? his.env : 0;
    // A robot with a named feeling cheats toward the viewer, as actors do on a stage: its face is the feeling, and
    // side-on (looking only at the other) the viewer would never see it. It still glances at its partner.
    const showHer = plan.feeling.eve ? 0.62 : 0, showHim = plan.feeling.wallE ? 0.5 : 0;

    // WALL-E drives up, raises the flower in his upside-down hand, then opens his claw and lowers his arm. While she
    // flies round him he turns on the spot to keep facing her.
    const base = mixPose(wallEPose(hisFeeling, t), wallEPose(cheerHim ? { move: "happy", u: 0, env: 1 } : null, t), cheerHim * 0.6);
    const pose = mixPose(base, wallEPose(his, t), his?.env ?? 0);
    let turn = pose.turn;
    if (hers?.move === "fly") {
      const toHer = Math.atan2(spot.x - w.object.position.x, spot.z - w.object.position.z);
      turn = turnTo(w.heading, toHer) * hers.env - smooth(0, 1, hers.u) * Math.PI * 2;
    }
    driveTo(w, s(STORY.driveIn) * DRIVE * (1 - 0.5 * apart), turn, pose.rock, pose.lift, pose.tilt);
    // Once he has lowered his arm, his hand turns back the right way up and gestures with the rest of him.
    const lowered = s(STORY.lower);
    wallEArms(w, pose, t, offer * 0.36, lowered, Math.PI * (1 - lowered), release);

    // The handoff: the flower moves from his grip to her, staying exactly where it is: her carry point takes the place on
    // the stem her arm tip is touching. Seated at a fixed size (not carried over from the current pose), so it can't
    // drift or jump in size.
    if (given && !handed && w.stem && v.reach && cast.flower) {
      handedAt.copy(inRig(v.reach, cast.flower.localToWorld(stemPoint.copy(STEM_POINT))));
      v.carry.position.copy(handedAt);
      const flower = w.stem.children[0], size = FLOWER_HEIGHT / v.scale;
      v.carry.add(w.stem);
      w.stem.position.set(0, 0, 0);
      flower.scale.setScalar(size);
      flower.position.set(0, -STEM_POINT.y * size, 0);
      v.stem = w.stem; w.stem = undefined; handed = true;
    }
    if (w.stem) upright(w.stem, w.object);

    // Holding it, she turns a little more toward the viewer, so the flower at her chest shows.
    const her = eveMove(v, hers, t, toWallE + 0.3 + 0.3 * apart + 0.45 * showHer, w.object.position), feel = feelingPose(hers, herFeeling, t);
    // She leans in while reaching, then a happy bob once it's hers. She floats, so she always bobs a little.
    const joy = smooth(5.8, 6.3, e) * (1 - smooth(6.8, ROUTINE_FROM, e));
    // Her eyes: blinking all along; happy crescents from the moment the flower is hers, now and then after, and
    // through every move; a feeling shows its own.
    const happy = (e > STORY.handoff + 0.2 && e < ROUTINE_FROM - 0.2) || (e > ROUTINE_FROM && (e - ROUTINE_FROM) % 11 < 1.8) || (hers?.env ?? 0) > 0.5 || cheerHer > 0.5 || glance > 0.5 ? 1 : 0;
    v.eyes?.show(feel.expression === "surprised" ? 1 : blinkOpen(t), happy, Math.sin(t * 0.4) * 0.5, feel.expression);
    if (v.other && !handed && herFeeling) eveArms(v, false, herFeeling, t); // her free arm shows the feeling too
    v.body.position.y = Math.sin(t * 1.6) * 0.04 + Math.max(joy, cheerHer) * Math.max(0, Math.sin(t * 7)) * 0.03 + feel.rise;
    v.body.rotation.set(reach * 0.08 * (1 - draw * 0.6) + her.lean + feel.lean, her.twirl + feel.twirl, her.bank + feel.bank);
    // Before the handoff her near arm's tip comes to the stem's side. After, the flower floats in to her chest and her
    // other arm comes in too, the two tips meeting around the stem, as she holds things close in the film.
    if (!handed) {
      if (v.reach && cast.flower) placeArm(v.reach, inRig(v.reach, cast.flower.localToWorld(stemPoint.copy(STEM_POINT))), reach, rest(v.reach));
      if (v.other && !herFeeling) v.other.rotation.set(Math.sin(t * 1.6) * 0.06, 0, rest(v.other).z);
    } else {
      v.carry.position.lerpVectors(handedAt, v.hold, draw).y += Math.sin(t * 1.4) * 0.002 * draw;
      eveArms(v, true, hers ?? herFeeling, t, draw);
    }
    if (v.stem) upright(v.stem, v.object);

    // Where they look: at each other, except that she watches the flower from when it rises until it's hers, and they
    // both look out at the viewer to wave.
    const atFlower = smooth(2.3, 2.9, e) * (1 - smooth(6.6, 7.4, e));
    if (w.head && v.head) {
      v.head.getWorldPosition(eyes);
      if (his?.move === "wave") eyes.lerp(w.object.getWorldPosition(viewer).add(VIEWER), his.env);
      if (glance) eyes.lerp(w.object.getWorldPosition(viewer).add(VIEWER), glance * 0.85);
      if (showHim) eyes.lerp(w.object.getWorldPosition(viewer).add(VIEWER), showHim * (1 - glance));
      lookWallE(w.head, eyes, Math.max(pose.look, glance, showHim), Math.sin(t * 0.9) * 0.04 + draw * 0.1 * Math.sin(t * 0.6));
      w.head.rotation.z += pose.nod; w.head.rotation.x += pose.roll; w.head.rotation.y += pose.yaw;
    }
    if (v.head && w.head && cast.flower) {
      w.head.getWorldPosition(eyes);
      cast.flower.localToWorld(bloom.set(0, 0.55, 0));
      eyes.lerp(bloom, atFlower);
      if (hers?.move === "wave") eyes.lerp(v.object.getWorldPosition(viewer).add(VIEWER), hers.env);
      if (glance) eyes.lerp(v.object.getWorldPosition(viewer).add(VIEWER), glance * 0.85);
      if (showHer) eyes.lerp(v.object.getWorldPosition(viewer).add(VIEWER), showHer * (1 - 0.6 * atFlower) * (1 - glance));
      lookEve(v.head, eyes, hers?.move === "spin" ? 1 - hers.env : 1, Math.sin(t * 0.8) * 0.04 - joy * 0.12 + feel.roll + (hers?.move === "dance" ? Math.sin(t * 4.2) * 0.12 * hers.env : 0));
      v.head.rotation.x += feel.headDown; v.head.rotation.y += feel.headAway;
    }
  };

  /** WALL-E alone, on a loop: drives in, raises the flower, does his moves, offers it to the viewer, and backs off. */
  const aloneWallE = (w: WallE, t: number) => {
    // His moves take the middle of the loop, once the flower is up; a long routine stretches the middle.
    const extra = Math.max(0, plan.length + 0.6 - 4), at = (t - born) % (LOOP + extra);
    const o = at < 3.4 ? at : at < 7.4 + extra ? 3.4 + ((at - 3.4) * 4) / (4 + extra) : at - extra;
    const k = o / LOOP;
    const drive = smooth(0.02, 0.18, k) * (1 - smooth(0.84, 0.98, k)); // WALL-E drives in, and back at the end
    const offer = smooth(0.16, 0.32, k) * (1 - smooth(0.76, 0.9, k));   // his arm rises with the flower
    const action = doing(plan.beats, at - 3.6, "wallE");
    const pose = mixPose(wallEPose(feelingAt(plan.feeling.wallE, t - born), t), wallEPose(action, t), action?.env ?? 0);
    const { object, head, stem } = w;
    driveTo(w, drive * DRIVE, pose.turn, pose.rock, pose.lift, pose.tilt);
    // The rose rises to just below his eyes; giving it, his hand turns upside down (thumb on top, the two fingers below,
    // the stem rising between them). His other arm and claw gesture all the while.
    wallEArms(w, pose, t, offer * 0.36, 0, Math.PI);
    if (stem) upright(stem, object);
    if (head) {
      if (cast.flower) {
        // He watches the flower as he raises it, then looks out at whoever he's giving it to.
        const atFlower = smooth(0.14, 0.24, k) * (1 - smooth(0.36, 0.46, k));
        cast.flower.getWorldPosition(bloom);
        object.getWorldPosition(viewer).add(VIEWER);
        lookWallE(head, viewer.lerp(bloom, atFlower), pose.look, Math.sin(t * 0.9) * 0.04 + offer * 0.08);
      } else head.rotation.set(Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.45) * 0.12 * pose.look, Math.sin(t * 0.9) * 0.03);
      head.rotation.z += pose.nod; head.rotation.x += pose.roll; head.rotation.y += pose.yaw;
    }
  };

  /** EVE alone, on a loop: hovering and looking around with a little twirl, or doing her moves. */
  const aloneEve = (v: Eve, t: number) => {
    const span = plan.length ? Math.max(LOOP, plan.length + 3.5) : LOOP, at = (t - born) % span, k = at / LOOP;
    const action = doing(plan.beats, at - 1.5, "eve"), herFeeling = feelingAt(plan.feeling.eve, t - born);
    const d = action ?? herFeeling;
    spot.copy(v.home);
    const her = eveMove(v, action, t, v.facing, null), feel = feelingPose(action, herFeeling, t);
    const { body, head, stem } = v;
    body.position.y = Math.sin(t * 1.6) * 0.04 + feel.rise;
    // Without moves of her own, a little twirl once per loop; otherwise she looks around. Happy while she twirls, and
    // through every move.
    const twirl = plan.length || herFeeling ? 0 : smooth(0.55, 0.72, k) * Math.PI * 2;
    const happy = plan.length ? (action?.env ?? 0) > 0.5 : k > 0.55 && k < 0.78;
    v.eyes?.show(feel.expression === "surprised" ? 1 : blinkOpen(t), happy ? 1 : 0, Math.sin(t * 0.5) * 0.6, feel.expression);
    body.rotation.set(her.lean + feel.lean, her.twirl + twirl + feel.twirl, her.bank + feel.bank);
    // Looking around, less so while flying (she looks where she's going) or waving (she looks at the viewer).
    const around = 1 - (d && d.move !== "dance" ? d.env : 0);
    head?.rotation.set(Math.sin(t * 0.7) * 0.06 * around - (d?.move === "fly" ? 0.12 * d.env : 0) + feel.headDown, Math.sin(t * 0.5) * 0.25 * around + feel.headAway, Math.sin(t * 0.8) * 0.05 + feel.roll + (d?.move === "dance" ? Math.sin(t * 4.2) * 0.12 * d.env : 0));
    // Holding a flower, both arm tips cradle its stem in front of her chest.
    if (cast.flower) v.carry.position.copy(v.hold).y += Math.sin(t * 1.4) * 0.002;
    eveArms(v, Boolean(cast.flower), d, t);
    if (stem) upright(stem, v.object);
  };

  /** One robot alone, on a loop. */
  const alone = (t: number) => {
    if (wallE) aloneWallE(wallE, t);
    if (eve) aloneEve(eve, t);
  };

  const update = (t: number) => {
    if (!ready) return;
    if (born < 0) born = t;
    if (!pair) alone(t);
    else {
      if (start < 0) start = t;
      story(t - start, t);
    }
    if (festiveUpdates.length) {
      group.updateMatrixWorld(true);
      for (const fn of festiveUpdates) fn(t);
    }
  };
  return { object: group, update };
}
