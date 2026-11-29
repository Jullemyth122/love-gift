// Flowers that touch like real ones: each head is a cluster of small spheres hugging its real petals, and a short
// physics settle pushes heads apart wherever spheres overlap, while a pull draws each toward where it wants to rest
// (into its cone, down onto the pile, onto the box's dome). They end nestled against each other, rims at different
// heights, never passing through. Deterministic: the same gift settles the same way for sender and recipient.
import * as THREE from "three";

type Ball = { c: THREE.Vector3; r: number };
/** Something fixed flowers settle against: its spheres, and the flower it belongs to (a cone holds its own flower). */
export type Fixed = Ball & { owner?: THREE.Object3D };
type Shape = { balls: Ball[]; center: THREE.Vector3; bound: number; reach: number; low: THREE.Vector3 };

const shapes = new Map<string, Shape>();

/**
 * A head's shape at scale 1 and no turn: ~28 spheres that together hold every vertex (each sphere is a cluster of
 * nearby vertices, sized to its farthest one), its overall center and bounding radius, and its reach sideways (the
 * widest it spreads from its upright axis).
 */
export function headShape(head: THREE.Object3D, key: string): Shape {
  const known = shapes.get(key);
  if (known) return known;
  head.updateMatrixWorld(true);
  const points: THREE.Vector3[] = [];
  head.traverse(o => {
    const mesh = o as THREE.Mesh;
    const position = mesh.isMesh ? (mesh.geometry as THREE.BufferGeometry).getAttribute("position") : null;
    if (!position) return;
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  });
  const box = new THREE.Box3().setFromPoints(points), center = box.getCenter(new THREE.Vector3());
  // Cluster centers: spread out over the shape (each new one the point farthest from those chosen), then refined.
  const k = Math.min(28, points.length);
  const sample = points.filter((_, i) => i % Math.max(1, Math.floor(points.length / 2500)) === 0);
  const centers = [sample[0].clone()];
  const nearest = sample.map(p => p.distanceToSquared(centers[0]));
  while (centers.length < k) {
    let far = 0;
    for (let i = 1; i < sample.length; i++) if (nearest[i] > nearest[far]) far = i;
    centers.push(sample[far].clone());
    for (let i = 0; i < sample.length; i++) nearest[i] = Math.min(nearest[i], sample[i].distanceToSquared(centers.at(-1)!));
  }
  const owner = (p: THREE.Vector3) => { let best = 0, d = Infinity; centers.forEach((c, i) => { const e = p.distanceToSquared(c); if (e < d) { d = e; best = i; } }); return best; };
  for (let round = 0; round < 4; round++) {
    const sums = centers.map(() => ({ p: new THREE.Vector3(), n: 0 }));
    for (const p of sample) { const s = sums[owner(p)]; s.p.add(p); s.n++; }
    sums.forEach((s, i) => { if (s.n) centers[i].copy(s.p.divideScalar(s.n)); });
  }
  // Every vertex (not just the sample) is held by its nearest center's sphere.
  const radii = centers.map(() => 0);
  for (const p of points) { const i = owner(p); radii[i] = Math.max(radii[i], p.distanceTo(centers[i])); }
  const balls = centers.map((c, i) => ({ c, r: radii[i] + 0.002 })).filter(b => b.r > 0.002);
  let bound = 0, reach = 0;
  for (const p of points) { bound = Math.max(bound, p.distanceTo(center)); reach = Math.max(reach, Math.hypot(p.x - center.x, p.z - center.z)); }
  // Its base: the lowest point on its upright axis, where its stem joins it.
  const low = new THREE.Vector3(center.x, box.min.y, center.z);
  const shape = { balls, center, bound, reach: Math.max(reach, 0.05), low };
  shapes.set(key, shape);
  return shape;
}

/** One flower being settled: where it is, how it's turned and sized, where it wants to be, and where it may go. */
export type Body = {
  head: THREE.Object3D;
  shape: Shape;
  /** Its shape's center, in the parent's space. */
  at: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
  /** Where it's drawn toward (into its cone, down onto the pile, onto the dome). */
  rest: THREE.Vector3;
  /** Keeps a position within where this flower may be (along its cone, inside the box…). */
  keep(p: THREE.Vector3): void;
  /** Where its stem leaves the flower and where it goes in (into the filling, down its cone): part of it, so nothing passes through it. */
  stem?: { into: (b: Body) => THREE.Vector3; radius: number; shows?: (b: Body) => number };
};

/**
 * A flower ready to settle at this scale (callers size every kind in its natural proportion to a rose, so a tulip
 * stays a slim tulip), facing `dir`, spun, and starting at `at`.
 */
export function body(head: THREE.Object3D, key: string, scale: number, dir: THREE.Vector3, spin: number, at: THREE.Vector3, rest: THREE.Vector3, keep: (p: THREE.Vector3) => void, stem?: Body["stem"]): Body {
  const shape = headShape(head, key);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin));
  const b: Body = { head, shape, at: at.clone(), quaternion, scale, rest: rest.clone(), keep, stem };
  keep(b.at);
  return b;
}

/** How far a flower's head reaches below its center as it's turned now (its lowest petal, not counting its stem). */
export function dropOf(b: Body) {
  let low = Infinity;
  for (const ball of b.shape.balls) low = Math.min(low, world(b, ball.c, new THREE.Vector3()).y - ball.r * b.scale);
  return b.at.y - low;
}

/** Where a flower's stem joins it (the bottom of its head), where it stands now. */
export function baseOf(b: Body) {
  return b.shape.low.clone().sub(b.shape.center).multiplyScalar(b.scale).applyQuaternion(b.quaternion).add(b.at);
}

/** Spheres along a stem from `a` to `b`. */
export function stemBalls(a: THREE.Vector3, b: THREE.Vector3, radius: number): Ball[] {
  const out: Ball[] = [], steps = Math.max(1, Math.ceil(a.distanceTo(b) / (radius * 1.2)));
  for (let i = 0; i <= steps; i++) out.push({ c: a.clone().lerp(b, i / steps), r: radius });
  return out;
}

const world = (b: Body, local: THREE.Vector3, out: THREE.Vector3) =>
  out.copy(local).sub(b.shape.center).multiplyScalar(b.scale).applyQuaternion(b.quaternion).add(b.at);

/** Every sphere of a body where it stands now: its head, and its stem's visible run. */
export function ballsOf(b: Body): Ball[] {
  const head = b.shape.balls.map(ball => ({ c: world(b, ball.c, new THREE.Vector3()), r: ball.r * b.scale }));
  if (!b.stem) return head;
  const base = baseOf(b), into = b.stem.into(b);
  // Only the part that shows: from the head down to where it goes in (`shows` trims the hidden end).
  const end = base.clone().lerp(into, THREE.MathUtils.clamp(b.stem.shows?.(b) ?? 1, 0, 1));
  return [...head, ...stemBalls(base, end, b.stem.radius).map(s => ({ ...s, stem: true }))];
}

/** How far two bodies (or a body and fixed spheres) overlap, and which way to push the second out of the first. */
function contact(a: Ball[], b: Ball[], push: THREE.Vector3) {
  push.set(0, 0, 0);
  let deepest = 0;
  const d = new THREE.Vector3();
  for (const x of a) for (const y of b) {
    d.subVectors(y.c, x.c);
    const gap = d.length(), depth = x.r + y.r - gap;
    if (depth <= 0) continue;
    if (gap > 1e-6) push.addScaledVector(d.divideScalar(gap), depth); else push.y += depth;
    deepest = Math.max(deepest, depth);
  }
  if (deepest > 0) push.normalize();
  return deepest;
}

/**
 * Settles the flowers: each step draws every flower a little toward where it rests, then pushes apart every pair that
 * overlaps (and pushes flowers out of anything fixed, like the cones), keeping each where it may be. Anything that
 * still overlaps at the end is shrunk a touch and settled again, so the result never overlaps.
 */
export function settle(bodies: Body[], fixed: Fixed[] = [], steps = 140) {
  const push = new THREE.Vector3();
  // What each flower may not pass through: every fixed thing but its own (its cone holds it).
  const against = bodies.map(b => fixed.filter(f => f.owner !== b.head));
  const resolve = () => {
    let any = false;
    const balls = bodies.map(ballsOf);
    const bound = bodies.map(b => b.shape.bound * b.scale + 0.01);
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        if (bodies[i].at.distanceTo(bodies[j].at) > bound[i] + bound[j]) continue;
        const depth = contact(balls[i], balls[j], push);
        if (depth <= 0) continue;
        any = true;
        const shift = depth / 2 + 0.002;
        bodies[i].at.addScaledVector(push, -shift); bodies[i].keep(bodies[i].at);
        bodies[j].at.addScaledVector(push, shift); bodies[j].keep(bodies[j].at);
        balls[i] = ballsOf(bodies[i]); balls[j] = ballsOf(bodies[j]);
      }
      if (against[i].length) {
        const depth = contact(against[i], balls[i], push);
        if (depth > 0) { any = true; bodies[i].at.addScaledVector(push, depth + 0.002); bodies[i].keep(bodies[i].at); balls[i] = ballsOf(bodies[i]); }
      }
    }
    return any;
  };
  for (let step = 0; step < steps; step++) {
    // The pull fades as it settles, so the last steps only part what still touches.
    const pull = 0.18 * (1 - step / steps);
    for (const b of bodies) { b.at.lerp(b.rest, pull); b.keep(b.at); }
    for (let pass = 0; pass < 3; pass++) if (!resolve()) break;
  }
  // Whatever still overlaps (held in place by its limits) is made a touch smaller until nothing does.
  for (let round = 0; round < 40; round++) {
    const overlapping = new Set<Body>();
    const balls = bodies.map(ballsOf);
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) if (contact(balls[i], balls[j], push) > 0) { overlapping.add(bodies[i]); overlapping.add(bodies[j]); }
      if (against[i].length && contact(against[i], balls[i], push) > 0) overlapping.add(bodies[i]);
    }
    if (!overlapping.size) break;
    for (const b of overlapping) b.scale *= 0.96;
    for (let pass = 0; pass < 12; pass++) if (!resolve()) break;
  }
  // Placed as settled. Each keeps its spheres (in the parent's space) so anything can check nothing overlaps.
  for (const b of bodies) {
    b.head.quaternion.copy(b.quaternion);
    b.head.scale.setScalar(b.scale);
    b.head.position.copy(b.at).sub(b.shape.center.clone().multiplyScalar(b.scale).applyQuaternion(b.quaternion));
    b.head.userData.room = { balls: ballsOf(b) };
  }
}

/** Fixed spheres along a cone's open top (its paper), so flowers settle against it rather than through it. */
export function coneBalls(base: THREE.Vector3, dir: THREE.Vector3, length: number, r0: number, r1: number, owner?: THREE.Object3D, from = 0.45): Fixed[] {
  const out: Fixed[] = [];
  // Evenly from `from` to the very mouth (t = 1 included: the rim is where neighbours come closest).
  const steps = Math.max(1, Math.ceil((1 - from) / 0.015));
  for (let i = 0; i <= steps; i++) { const t = from + ((1 - from) * i) / steps; out.push({ c: base.clone().addScaledVector(dir, length * t), r: r0 + (r1 - r0) * t, owner }); }
  return out;
}
