// The ground under the photos, for the stakes that hold them up: each photo stands on an upright stake planted in the
// ground (the floor, a lawn, grass or snow), never pushed into a flower, a vase, the paper or a character. Read once,
// right when it's made (the caller sets everything at full size first), in the space of `space`: a point there is a
// point in the photos' space, the floor at y = 0.
import * as THREE from "three";

export type GroundProbe = {
  /**
   * Straight down from `from`: the height where a stake of `radius` planted there would meet the ground, or null if
   * anything else (a flower, a leaf, paper, a vase, a character) stands in its way.
   */
  ground(from: THREE.Vector3, radius: number): number | null;
  /** Whether anything at all stands between `bottom` and `top` (heights) at x, z: room for a photo there. */
  clear(x: number, z: number, bottom: number, top: number): boolean;
};

/** Seen, solid and drawn into depth: glows, halos and sparkles (soft cards that write no depth) aren't in the way. */
function solid(mesh: THREE.Mesh) {
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (!o.visible) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some(m => m && m.visible && !(m.transparent && !m.depthWrite) && m.opacity > 0.2);
}

/**
 * `things`: everything in the scene a stake or photo must keep clear of (the flowers, the characters, what stands on
 * the floor). `isGround`: which of their parts are ground a stake may be planted in.
 */
export function groundProbe(things: THREE.Object3D[], space: THREE.Object3D, isGround: (mesh: THREE.Mesh) => boolean): GroundProbe {
  const meshes: THREE.Mesh[] = [];
  for (const root of things) {
    root.updateMatrixWorld(true);
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && mesh.geometry?.getAttribute("position") && solid(mesh)) meshes.push(mesh);
    });
  }
  space.updateMatrixWorld(true);
  const toWorld = space.matrixWorld.clone(), toSpace = toWorld.clone().invert();
  const down = new THREE.Vector3(0, -1, 0).transformDirection(toWorld);
  const raycaster = new THREE.Raycaster();
  const at = new THREE.Vector3();
  /** The first thing straight below (x, y, z), its height, and whether it's ground. */
  const below = (x: number, y: number, z: number) => {
    raycaster.set(at.set(x, y, z).applyMatrix4(toWorld), down);
    const first = raycaster.intersectObjects(meshes, false)[0];
    if (!first) return null;
    return { y: first.point.applyMatrix4(toSpace).y, ground: isGround(first.object as THREE.Mesh) };
  };
  return {
    ground(from, radius) {
      let height = 0;
      // The stake's middle and four sides, so it doesn't graze a petal on its way down either.
      for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
        const hit = below(from.x + dx, from.y, from.z + dz);
        if (hit && !hit.ground && hit.y > 0.01) return null;
        if (dx === 0 && dz === 0 && hit && hit.y > 0) height = hit.y;
      }
      return height;
    },
    clear(x, z, bottom, top) {
      const hit = below(x, top, z);
      return !hit || hit.y < bottom;
    },
  };
}
