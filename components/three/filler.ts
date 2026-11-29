// Baby's breath the way florists tuck it in: real sprigs, each a thin stem rising out of the filling with a few
// branchlets ending in clusters of tiny white florets. Every sprig is rooted in a surface (nothing floats) and kept clear
// of the flowers, their stems and anything else given, so it never passes through them.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kit } from "./arrangements";

type Ball = { c: THREE.Vector3; r: number };
const STEM = 0.0065;

/** Sprigs rising from these points (on the filling), up to `height`, clear of everything `blocked`. */
export function sprigs(kit: Kit, rnd: () => number, bases: THREE.Vector3[], blocked: Ball[], height: [number, number], lean = 0.35) {
  const group = new THREE.Group();
  const pieces: THREE.BufferGeometry[] = [];
  const florets: Ball[] = [];
  const parts: Ball[] = [];
  const free = (p: THREE.Vector3, r: number) => blocked.every(b => p.distanceTo(b.c) > b.r + r + 0.008);
  const along = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.02));
    for (let i = 0; i <= steps; i++) if (!free(a.clone().lerp(b, i / steps), r)) return false;
    return true;
  };
  for (const base of bases) {
    // Tried tall first, then shorter, until it fits among the flowers; if it never fits, it isn't grown.
    for (let attempt = 0; attempt < 4; attempt++) {
      const h = (height[0] + rnd() * (height[1] - height[0])) * Math.pow(0.72, attempt);
      const dir = new THREE.Vector3((rnd() - 0.5) * lean, 1, (rnd() - 0.5) * lean).normalize();
      const top = base.clone().addScaledVector(dir, h);
      if (!along(base, top, STEM)) continue;
      const segments: [THREE.Vector3, THREE.Vector3][] = [[base, top]];
      const clusters: THREE.Vector3[] = [top];
      // Branching from the upper part of the stem into a fluffy, airy head, as gypsophila grows.
      for (let k = 0, branches = 4 + Math.floor(rnd() * 3); k < branches; k++) {
        const from = base.clone().addScaledVector(dir, h * (0.55 + rnd() * 0.4));
        const out = new THREE.Vector3(rnd() - 0.5, 0.6 + rnd() * 0.5, rnd() - 0.5).normalize();
        const to = from.clone().addScaledVector(out, 0.04 + rnd() * 0.05);
        if (along(from, to, STEM)) { segments.push([from, to]); clusters.push(to); }
      }
      const blooms: Ball[] = [];
      for (const c of clusters) for (let f = 0; f < 9; f++) {
        const r = 0.012 + rnd() * 0.007;
        const p = c.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.055, (rnd() - 0.25) * 0.04, (rnd() - 0.5) * 0.055));
        if (free(p, r)) blooms.push({ c: p, r });
      }
      if (blooms.length < 10) continue;
      for (const [a, b] of segments) {
        const length = a.distanceTo(b);
        const g = new THREE.CylinderGeometry(STEM * 0.8, STEM, length, 5, 1).translate(0, length / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
        g.translate(a.x, a.y, a.z);
        pieces.push(g.toNonIndexed());
        const steps = Math.max(1, Math.ceil(length / 0.02));
        for (let i = 0; i <= steps; i++) parts.push({ c: a.clone().lerp(b, i / steps), r: STEM });
      }
      florets.push(...blooms);
      // Later sprigs keep clear of this one too.
      blocked = [...blocked, ...blooms.map(b => ({ c: b.c, r: b.r + 0.004 }))];
      break;
    }
  }
  if (pieces.length) {
    const stems = new THREE.Mesh(mergeGeometries(pieces), kit.stem);
    pieces.forEach(g => g.dispose());
    group.add(stems);
  }
  if (florets.length) {
    const sphere = new THREE.SphereGeometry(1, 8, 6);
    const mesh = new THREE.InstancedMesh(sphere, kit.floret, florets.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    florets.forEach((f, i) => mesh.setMatrixAt(i, m.compose(f.c, q, s.setScalar(f.r))));
    group.add(mesh);
  }
  // Their spheres, so anything can check they don't pass through a flower.
  group.userData.sprigBalls = [...parts, ...florets];
  return group;
}

/** A crumpled tissue cap closing an opening (a sleeve's mouth, a box's top) at height `y`: what everything goes into. */
export function tissueCap(radius: number, y: number, material: THREE.Material, rnd: () => number, shape?: THREE.Shape) {
  const geometry = shape ? new THREE.ShapeGeometry(shape, 24) : new THREE.RingGeometry(0.0005, radius, 72, 12);
  // Subdivided enough to crumple: a few gentle bumps, never above the given height by more than a hair.
  const position = geometry.getAttribute("position");
  const bumps = Array.from({ length: 9 }, () => ({ x: (rnd() - 0.5) * radius * 1.6, y: (rnd() - 0.5) * radius * 1.6, h: 0.008 + rnd() * 0.014 }));
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getY(i);
    let lift = 0;
    for (const b of bumps) lift += b.h * Math.exp(-((x - b.x) ** 2 + (z - b.y) ** 2) / (radius * radius * 0.08));
    position.setZ(i, lift);
  }
  geometry.computeVertexNormals();
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}
