// Where things are in an arrangement, so creatures can use it: a real place to perch on top of a flower, and the
// shape of everything that stands, so flying birds go over or around it instead of through it.
// Works on any arrangement by reading its actual geometry, so new settings need nothing extra.
import * as THREE from "three";

/** Solid things only: see-through effects (ripples, glints, splashes) don't stop a bird or hold one up. */
function solid(o: THREE.Object3D): o is THREE.Mesh {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return !materials.every(m => m.transparent && !m.depthWrite);
}

export type Scenery = {
  /** The top of the tallest thing within `pad` of (x, z), or -Infinity where nothing stands. */
  heightAt(x: number, z: number, pad: number): number;
  /** Whether a ball of radius r at p would touch anything or sit inside the arrangement's silhouette at that height. */
  blocked(p: THREE.Vector3, r: number): boolean;
  /** Outer radial reach of everything solid from `(ox, oz)` along horizontal `angle` = atan2(z, x) at height `y`, padded by `pad`. */
  radiusAt(angle: number, y: number, pad: number, ox?: number, oz?: number): number;
};

/** Tight 3D boxes around every solid piece of `root`, sampled from actual vertices in `frame`'s space so tilted sheets never bloat into empty air. */
export function readScenery(root: THREE.Object3D, frame: THREE.Object3D): Scenery {
  root.updateWorldMatrix(true, true); frame.updateWorldMatrix(true, false);
  const toFrame = frame.matrixWorld.clone().invert(), m = new THREE.Matrix4(), instMat = new THREE.Matrix4();
  const cell = 0.16, cells = new Map<string, THREE.Box3>();
  const v = new THREE.Vector3(), bMin = new THREE.Vector3(), bMax = new THREE.Vector3();
  const addPoint = (pt: THREE.Vector3, pad: number) => {
    const key = `${Math.floor(pt.x / cell)},${Math.floor(pt.y / cell)},${Math.floor(pt.z / cell)}`;
    let box = cells.get(key);
    if (!box) { box = new THREE.Box3(); cells.set(key, box); }
    bMin.set(pt.x - pad, pt.y - pad, pt.z - pad);
    bMax.set(pt.x + pad, pt.y + pad, pt.z + pad);
    box.expandByPoint(bMin).expandByPoint(bMax);
  };

  root.traverseVisible(o => {
    if (!solid(o)) return;
    const pos = o.geometry.attributes.position;
    if (!pos) return;
    m.multiplyMatrices(toFrame, o.matrixWorld);
    const instanced = o as THREE.InstancedMesh;
    if (instanced.isInstancedMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const center0 = o.geometry.boundingSphere!.center, rad0 = o.geometry.boundingSphere!.radius;
      const count = instanced.count, step = Math.max(1, Math.floor(count / 180));
      for (let i = 0; i < count; i += step) {
        instanced.getMatrixAt(i, instMat);
        v.copy(center0).applyMatrix4(instMat).applyMatrix4(m);
        const s = Math.max(instMat.elements[0], instMat.elements[5], instMat.elements[10], 0.02);
        addPoint(v, Math.min(0.08, rad0 * Math.abs(s)));
      }
    } else {
      const count = pos.count, step = Math.max(1, Math.floor(count / 120));
      for (let i = 0; i < count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        addPoint(v, 0.025);
      }
    }
  });
  const boxes = Array.from(cells.values());
  const grown = new THREE.Box3();
  return {
    heightAt(x, z, pad) {
      let top = -Infinity;
      for (const b of boxes) if (x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad) top = Math.max(top, b.max.y);
      return top;
    },
    blocked(p, r) {
      return boxes.some(b => grown.copy(b).expandByScalar(r).containsPoint(p));
    },
    radiusAt(angle, y, pad, ox = 0, oz = 0) {
      const ux = Math.cos(angle), uz = Math.sin(angle);
      let maxR = 0;
      for (const b of boxes) {
        const dy = y < b.min.y ? b.min.y - y : y > b.max.y ? y - b.max.y : 0;
        if (dy >= pad) continue;
        const horizPad = Math.sqrt(pad * pad - dy * dy);
        const cx = (b.min.x + b.max.x) * 0.5 - ox, cz = (b.min.z + b.max.z) * 0.5 - oz;
        const halfR = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5;
        const along = cx * ux + cz * uz;
        const perp = Math.abs(cx * uz - cz * ux);
        const span = horizPad + halfR;
        if (perp >= span) continue;
        const reach = along + Math.sqrt(span * span - perp * perp);
        if (reach > maxR) maxR = reach;
      }
      return maxR;
    },
  };
}

/**
 * Where anything of `root` stands between heights `low` and `high` (glass included), as world x, z pairs: the ground a
 * walking creature has to go round. Read from the actual vertices, at most about `most` of them.
 */
export function standingPoints(root: THREE.Object3D, low: number, high: number, most = 5000) {
  root.updateWorldMatrix(true, true);
  const out: number[] = [], m = new THREE.Matrix4(), instance = new THREE.Matrix4(), v = new THREE.Vector3(), box = new THREE.Box3();
  root.traverseVisible(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.attributes.position) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const position = mesh.geometry.attributes.position, instanced = mesh as THREE.InstancedMesh, copies = instanced.isInstancedMesh ? instanced.count : 1;
    const every = Math.max(1, Math.floor(copies / 200)), step = Math.max(1, Math.floor(position.count / 600));
    for (let c = 0; c < copies; c += every) {
      m.copy(mesh.matrixWorld);
      if (instanced.isInstancedMesh) { instanced.getMatrixAt(c, instance); m.multiply(instance); }
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(m);
      if (box.min.y > high || box.max.y < low) continue;
      for (let i = 0; i < position.count; i += step) {
        v.fromBufferAttribute(position, i).applyMatrix4(m);
        if (v.y >= low && v.y <= high) out.push(v.x, v.z);
      }
    }
  });
  const pairs = out.length / 2, thin = Math.max(1, Math.ceil(pairs / most)), points = new Float32Array(Math.ceil(pairs / thin) * 2);
  for (let i = 0, j = 0; i < pairs; i += thin, j += 2) { points[j] = out[i * 2]; points[j + 1] = out[i * 2 + 1]; }
  return points;
}

/**
 * What stands between heights `low` and `high`, as solid round footprints (x, z, radius triples, world): each thing's
 * points gathered into one (a vase is a ring of glass, but nothing can walk through its middle either).
 */
export function standingDiscs(root: THREE.Object3D, low: number, high: number, cell = 0.05) {
  const points = standingPoints(root, low, high);
  const cells = new Map<string, number[]>();
  for (let i = 0; i < points.length; i += 2) {
    const key = `${Math.floor(points[i] / cell)},${Math.floor(points[i + 1] / cell)}`;
    let list = cells.get(key);
    if (!list) cells.set(key, (list = []));
    list.push(i);
  }
  const discs: number[] = [], seen = new Set<string>();
  for (const start of cells.keys()) {
    if (seen.has(start)) continue;
    // One thing: every filled cell touching another.
    const queue = [start], members: number[] = [];
    seen.add(start);
    while (queue.length) {
      const key = queue.pop()!, [cx, cz] = key.split(",").map(Number);
      members.push(...cells.get(key)!);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const next = `${cx + dx},${cz + dz}`;
        if (cells.has(next) && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const i of members) { minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]); minZ = Math.min(minZ, points[i + 1]); maxZ = Math.max(maxZ, points[i + 1]); }
    const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
    let r = 0;
    for (const i of members) r = Math.max(r, Math.hypot(points[i] - x, points[i + 1] - z));
    discs.push(x, z, r + cell / 2);
  }
  return new Float32Array(discs);
}

/**
 * How far forward (toward the viewer: +z in `frame`'s space) someone standing at each of `spots` has to step so that
 * nothing of `root` (glass included: a vase is solid to stand in) is inside the column they take up, from `low` to
 * `high` above where they stand. 0 when they're clear already; never more than `most`. `skip` (themselves) isn't
 * counted. Read from the actual vertices, so any setting works.
 */
export function stepClear(root: THREE.Object3D, frame: THREE.Object3D, spots: { x: number; z: number; r: number }[], low: number, high: number, most: number, skip?: THREE.Object3D) {
  root.updateWorldMatrix(true, true); frame.updateWorldMatrix(true, false);
  const toFrame = frame.matrixWorld.clone().invert(), m = new THREE.Matrix4(), instance = new THREE.Matrix4(), v = new THREE.Vector3(), box = new THREE.Box3();
  const reach = Math.max(...spots.map(s => s.r));
  // The region anyone could stand in, from where they are now to as far forward as they'd go.
  const region = new THREE.Box3(
    new THREE.Vector3(Math.min(...spots.map(s => s.x)) - reach, low, Math.min(...spots.map(s => s.z)) - reach),
    new THREE.Vector3(Math.max(...spots.map(s => s.x)) + reach, high, Math.max(...spots.map(s => s.z)) + reach + most),
  );
  const inside: THREE.Vector3[] = [];
  const skipped = new Set<THREE.Object3D>();
  skip?.traverse(o => { skipped.add(o); });
  root.traverseVisible(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || skipped.has(o) || !mesh.geometry.attributes.position) return;
    const position = mesh.geometry.attributes.position, instanced = mesh as THREE.InstancedMesh, copies = instanced.isInstancedMesh ? instanced.count : 1;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    for (let c = 0; c < copies; c++) {
      m.multiplyMatrices(toFrame, mesh.matrixWorld);
      if (instanced.isInstancedMesh) { instanced.getMatrixAt(c, instance); m.multiply(instance); }
      if (!box.copy(mesh.geometry.boundingBox!).applyMatrix4(m).intersectsBox(region)) continue;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(m);
        if (region.containsPoint(v)) inside.push(v.clone());
      }
    }
  });
  const blocked = (ahead: number) => inside.some(p => spots.some(s => Math.hypot(p.x - s.x, p.z - (s.z + ahead)) < s.r));
  for (let ahead = 0; ahead < most; ahead += 0.03) if (!blocked(ahead)) return ahead;
  return most;
}

export type Perch = { bloom: THREE.Object3D; point: THREE.Vector3; radius: number };

/**
 * The best flower to land on, and the exact spot on top of it (in world space): found by dropping a ray onto each
 * flower and keeping only upward-facing surfaces with nothing just above them, preferring high flowers near the
 * front and middle where the bird will be seen. Flowers marked `userData.drifting` (riding a current) are skipped.
 */
export function findPerch(root: THREE.Object3D, blooms: THREE.Object3D[]): Perch | null {
  root.updateWorldMatrix(true, true);
  const solids: THREE.Object3D[] = [];
  root.traverseVisible(o => { if (solid(o)) solids.push(o); });
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3(), from = new THREE.Vector3(), size = new THREE.Vector3(), center = new THREE.Vector3();
  let best: Perch | null = null, bestScore = -Infinity;
  for (const bloom of blooms) {
    if (bloom.userData.drifting) continue;
    const own = new Set<THREE.Object3D>();
    bloom.traverse(o => { own.add(o); });
    const parts = solids.filter(o => own.has(o));
    if (!parts.length) continue;
    const box = new THREE.Box3().setFromObject(bloom);
    box.getSize(size); box.getCenter(center);
    // The middle of the flower first, then a little off-center if the middle is a hollow or a petal edge.
    for (const [dx, dz] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]]) {
      ray.far = Infinity;
      ray.set(from.set(center.x + dx * size.x, box.max.y + 0.5, center.z + dz * size.z), down);
      const hit = ray.intersectObjects(parts, false)[0];
      if (!hit?.face) continue;
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      if (Math.abs(normal.y) < 0.55) continue; // too steep to stand on (petals are two-sided, so either face counts)
      ray.set(from.copy(hit.point).addScaledVector(up, 0.02), up); ray.far = 0.35;
      if (ray.intersectObjects(solids, false).some(h => !own.has(h.object))) continue; // tucked under another flower
      // A cupped flower (a lotus, a tulip) is hollow in the middle: sit up among the petal tips, not down in the cup.
      const point = hit.point.clone();
      point.y = Math.max(point.y, box.max.y - size.y * 0.22) - 0.008;
      // High, and toward the front: a bird perched at the back is lost among the flowers (a canary among yellow tulips).
      const score = point.y + point.z * 0.9 - Math.abs(point.x) * 0.25;
      if (score > bestScore) { bestScore = score; best = { bloom, point, radius: Math.max(size.x, size.z) / 2 }; }
      break;
    }
  }
  return best;
}

/**
 * How high above `floor` an arrangement reaches, for framing it. One with nothing standing in it yet (the robots'
 * bare stage, where WALL-E and EVE arrive later) has no height of its own, so it's `fallback`, never -Infinity:
 * an infinite height would turn the camera's position into NaN and the whole scene blank.
 */
export function reachOf(object: THREE.Object3D, floor: number, fallback: number) {
  const top = new THREE.Box3().setFromObject(object).max.y - floor;
  return Number.isFinite(top) ? top : fallback;
}
