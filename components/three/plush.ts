// Plush toys and satin ribbon, made the way the real things are made.
//
// · A plush body is one soft shape, not balls stuck together: it's modelled as a signed distance field (ellipsoids and
//   limbs melted into each other with smooth unions, the ears cupped by a smooth subtraction) and turned into a single
//   seamless mesh by surface nets, its normals taken from the field so it shades like stuffed fabric.
// · Its fur is shell fur: the body drawn again in thin layers just above itself, each layer keeping only the cross-
//   sections of the hairs that reach that high, so the pile has real depth, a soft fuzzy silhouette and darker roots.
//   Short pile on the muzzle, paw pads and soles; long everywhere else.
// · Ribbon is a flat band swept along a path with a little cup across it (where satin catches the light), so a bow is
//   two real loops, a wrapped knot and two tails cut in a V.
// In local space: y up, the toy facing +z, sitting on y = 0.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* ---------- Signed distance helpers ---------- */

const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
// (Lengths by Math.sqrt, not Math.hypot: these run a few hundred thousand times as a bear is built, and hypot is several
// times slower.)
const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
/** Distance to an ellipsoid centred at the origin (a close, well-behaved estimate). */
function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = length3(x / rx, y / ry, z / rz), k1 = length3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
/** Distance to a tapered limb from a (radius ra) to b (radius rb). */
function limb(x: number, y: number, z: number, a: readonly number[], b: readonly number[], ra: number, rb: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return length3(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
}

/**
 * Surface nets: the zero surface of `field` inside [min, max], sampled every `step`. One vertex per cell the surface
 * crosses (at the mean of its edge crossings), one quad per crossed grid edge; normals from the field's gradient.
 */
function surfaceNets(field: (x: number, y: number, z: number) => number, min: THREE.Vector3, max: THREE.Vector3, step: number) {
  const nx = Math.ceil((max.x - min.x) / step) + 1, ny = Math.ceil((max.y - min.y) / step) + 1, nz = Math.ceil((max.z - min.z) / step) + 1;
  const values = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // (Block by block: a block whose centre is far from the surface is all one side of it, so only its sign is needed,
  // and only blocks near the surface are sampled point by point. Several times faster.)
  const B = 4, far = B * step * 1.2;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const ek = Math.min(nz, bk + B + 1), ej = Math.min(ny, bj + B + 1), ei = Math.min(nx, bi + B + 1);
    const d = field(min.x + (bi + B / 2) * step, min.y + (bj + B / 2) * step, min.z + (bk + B / 2) * step);
    for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++)
      values[at(i, j, k)] = Math.abs(d) > far ? d : field(min.x + i * step, min.y + j * step, min.z + k * step);
  }
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cellAt = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const positions: number[] = [];
  // (Corners and edges as flat tables, and each corner's offset in `values`: this loop visits every cell of the grid.)
  const cx = [0, 1, 0, 1, 0, 1, 0, 1], cy = [0, 0, 1, 1, 0, 0, 1, 1], cz = [0, 0, 0, 0, 1, 1, 1, 1];
  const offset = cx.map((x, c) => x + nx * (cy[c] + ny * cz[c]));
  const edgeA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], edgeB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = at(i, j, k);
    let inside = 0;
    for (let c = 0; c < 8; c++) { v[c] = values[base + offset[c]]; if (v[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const a = edgeA[e], b = edgeB[e];
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += cx[a] + (cx[b] - cx[a]) * t; sy += cy[a] + (cy[b] - cy[a]) * t; sz += cz[a] + (cz[b] - cz[a]) * t; n++;
    }
    cell[cellAt(i, j, k)] = positions.length / 3;
    positions.push(min.x + (i + sx / n) * step, min.y + (j + sy / n) * step, min.z + (k + sz / n) * step);
  }
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, d, c, a, c, b); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = values[at(i, j, k)] < 0; if (a === values[at(i + 1, j, k)] < 0) continue;
    quad(cell[cellAt(i, j - 1, k - 1)], cell[cellAt(i, j, k - 1)], cell[cellAt(i, j, k)], cell[cellAt(i, j - 1, k)], !a);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = values[at(i, j, k)] < 0; if (a === values[at(i, j + 1, k)] < 0) continue;
    quad(cell[cellAt(i - 1, j, k - 1)], cell[cellAt(i - 1, j, k)], cell[cellAt(i, j, k)], cell[cellAt(i, j, k - 1)], !a);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = values[at(i, j, k)] < 0; if (a === values[at(i, j, k + 1)] < 0) continue;
    quad(cell[cellAt(i - 1, j - 1, k)], cell[cellAt(i, j - 1, k)], cell[cellAt(i, j, k)], cell[cellAt(i - 1, j, k)], !a);
  }
  // Normals from the field (smooth as the shape itself), and each triangle wound to face out along them.
  const normals = new Float32Array(positions.length), e = step * 0.5;
  for (let p = 0; p < positions.length; p += 3) {
    const x = positions[p], y = positions[p + 1], z = positions[p + 2];
    const gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e);
    const l = length3(gx, gy, gz) || 1;
    normals[p] = gx / l; normals[p + 1] = gy / l; normals[p + 2] = gz / l;
  }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * normals[a] + fy * normals[a + 1] + fz * normals[a + 2] < 0) { const s = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = s; }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Where a ray from `from` along `dir` (from inside the shape) leaves its surface. */
function surfacePoint(field: (x: number, y: number, z: number) => number, from: THREE.Vector3, dir: THREE.Vector3) {
  let a = 0, b = 0.002;
  const p = new THREE.Vector3();
  while (b < 1 && field(...p.copy(from).addScaledVector(dir, b).toArray() as [number, number, number]) < 0) { a = b; b += 0.002; }
  for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (field(...p.copy(from).addScaledVector(dir, m).toArray() as [number, number, number]) < 0) a = m; else b = m; }
  return p.copy(from).addScaledVector(dir, (a + b) / 2);
}

/* ---------- Ribbon ---------- */

/**
 * A satin band swept along `points`, `across` giving the direction of its width at each one. `width(t)` lets it pinch
 * (where a bow is tied); `cup` bows the cross-section a little; `notch` cuts the far end in a V.
 */
export function ribbonBand(points: THREE.Vector3[], across: THREE.Vector3[], width: (t: number) => number, o: { cup?: number; notch?: number; closed?: boolean } = {}) {
  const U = [-1, -0.5, 0, 0.5, 1], positions: number[] = [], uvs: number[] = [], index: number[] = [];
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), face = new THREE.Vector3(), p = new THREE.Vector3();
  const n = points.length;
  points.forEach((point, i) => {
    const prev = points[o.closed ? (i - 1 + n) % n : Math.max(0, i - 1)], next = points[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    tangent.subVectors(next, prev).normalize();
    side.copy(across[i]).addScaledVector(tangent, -across[i].dot(tangent)).normalize();
    face.crossVectors(tangent, side).normalize();
    const t = i / (n - 1), w = width(t);
    for (const u of U) {
      p.copy(point).addScaledVector(side, (u * w) / 2).addScaledVector(face, (o.cup ?? 0.12) * w * (1 - u * u) * 0.5);
      if (o.notch && i === n - 1) p.addScaledVector(tangent, o.notch * Math.abs(u) * w);
      positions.push(p.x, p.y, p.z); uvs.push((u + 1) / 2, t);
    }
  });
  const rows = o.closed ? n : n - 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < U.length - 1; j++) {
    const a = i * U.length + j, b = ((i + 1) % n) * U.length + j;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Satin: smooth, with a soft sheen that runs along the folds, both faces showing. */
export const satinRibbon = (color: string) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.4), sheenRoughness: 0.3,
  clearcoat: 0.25, clearcoatRoughness: 0.35, side: THREE.DoubleSide,
});

/**
 * A tied bow, centred on its knot, facing +z, `w` the ribbon's width: two loops sweeping out to the sides (each a real
 * loop of ribbon, pinched where it's tied, lifted a little at the tip), the knot wrapped round them, and two tails
 * falling away, cut in a V.
 */
export function ribbonBow(material: THREE.Material, w: number, o: { loop?: number; tail?: number; droop?: number } = {}) {
  const group = new THREE.Group(), L = o.loop ?? w * 3.2, T = o.tail ?? w * 3, droop = o.droop ?? 0.35;
  const add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, material); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  for (const s of [-1, 1]) {
    // A loop: out to the side round the front, back round behind, its width standing up (so its face is what's seen).
    const pts: THREE.Vector3[] = [], across: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, out = (1 - Math.cos(a)) / 2;
      pts.push(new THREE.Vector3(s * L * out * (1 + 0.12 * Math.sin(a)), L * 0.28 * out * out, L * 0.36 * Math.sin(a)));
      across.push(new THREE.Vector3(-s * 0.25 * out, 1, 0));
    }
    const pinch = (t: number) => w * (0.32 + 0.68 * THREE.MathUtils.smoothstep(t, 0, 0.22) * THREE.MathUtils.smoothstep(1 - t, 0, 0.22));
    add(ribbonBand(pts, across, pinch, { cup: 0.16 })).rotation.z = s * 0.12;
    // A tail: down and out, rippling a little, its face toward the viewer, the end cut in a V.
    const tp: THREE.Vector3[] = [], ta: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      tp.push(new THREE.Vector3(s * (w * 0.2 + T * 0.5 * t), -T * t * (0.7 + droop * 0.3), w * 0.25 * Math.sin(t * 3.2)));
      ta.push(new THREE.Vector3(1, s * 0.5, 0.2 * Math.cos(t * 3.2)));
    }
    add(ribbonBand(tp, ta, t => w * (0.62 + 0.38 * THREE.MathUtils.smoothstep(t, 0, 0.3)), { cup: 0.1, notch: 0.55 }));
  }
  // The knot: a short band wrapped round where the loops are pinched.
  const kp: THREE.Vector3[] = [], ka: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; kp.push(new THREE.Vector3(Math.sin(a) * w * 0.34, 0, Math.cos(a) * w * 0.3)); ka.push(new THREE.Vector3(0, 1, 0)); }
  add(ribbonBand(kp, ka, () => w * 0.72, { cup: 0.25, closed: true }));
  return group;
}

/* ---------- The teddy bear ---------- */

/**
 * How a bear is put together, the way the classic plush bears are: a big round head with full cheeks and a muzzle that
 * stands out, round ears cupped in front, a soft pear of a body, thick arms, and legs out in front ending in big round
 * soles that face you. `pose`: arms resting at its sides, or reaching round to hold a heart to its tummy.
 */
type Pose = "sides" | "heart";
const HEAD = { y: 0.6, z: 0.015 }, MUZZLE = { y: 0.528, z: 0.14 }, EYE = { x: 0.088, y: 0.636 }, NOSE_Y = 0.566;
const FOOT = { x: 0.158, y: 0.118, z: 0.27 };

/** Just the body and head (what a ribbon round the neck lies on). */
function bearTorso(x: number, y: number, z: number) {
  const ax = Math.abs(x);
  // (A pear: narrow toward the neck, full and round low down, so the shoulders slope.)
  const d = smin(ellipsoid(x, y - 0.25, z, 0.17, 0.235, 0.16), ellipsoid(x, y - 0.185, z - 0.04, 0.195, 0.17, 0.165), 0.06);
  let head = ellipsoid(x, y - HEAD.y, z - HEAD.z, 0.195, 0.172, 0.17);
  head = smin(head, ellipsoid(ax - 0.075, y - 0.555, z - 0.055, 0.11, 0.09, 0.11), 0.05);                     // cheeks
  head = smin(head, ellipsoid(x, y - MUZZLE.y, z - MUZZLE.z, 0.104, 0.078, 0.086), 0.03);                       // muzzle
  return smin(d, head, 0.07);                                                                                    // a soft neck
}
function bearField(pose: Pose) {
  return (x: number, y: number, z: number) => {
    const ax = Math.abs(x);
    let d = bearTorso(x, y, z);
    const ear = smax(ellipsoid(ax - 0.155, y - 0.745, z + 0.005, 0.08, 0.077, 0.038), -ellipsoid(ax - 0.155, y - 0.74, z - 0.034, 0.054, 0.052, 0.026), 0.012);
    d = smin(d, ear, 0.03);
    const arm = pose === "sides"
      // (Hanging at its sides, the paws resting beside its legs.)
      ? smin(limb(ax, y, z, [0.13, 0.35, 0.03], [0.205, 0.17, 0.16], 0.056, 0.066), ellipsoid(ax - 0.207, y - 0.148, z - 0.175, 0.066, 0.07, 0.068), 0.03)
      // (Reaching round to hold a heart, each paw at its side.)
      : smin(limb(ax, y, z, [0.13, 0.35, 0.04], [0.1, 0.272, 0.215], 0.056, 0.06), ellipsoid(ax - 0.095, y - 0.268, z - 0.228, 0.056, 0.062, 0.056), 0.02);
    // (The arm sewn on low on the side: blended smooth at the shoulder, a crease where it hangs against the body.)
    d = smin(d, arm, THREE.MathUtils.lerp(pose === "sides" ? 0.016 : 0.03, 0.045, THREE.MathUtils.smoothstep(y, 0.26, 0.36)));
    const leg = smin(limb(ax, y, z, [0.105, 0.11, 0.03], [0.15, 0.1, 0.22], 0.094, 0.088), ellipsoid(ax - FOOT.x, y - FOOT.y, z - FOOT.z, 0.088, 0.094, 0.052), 0.035);
    d = smin(d, leg, 0.05);
    return smax(d, -(y - 0.001), 0.012);                                                                          // sitting flat
  };
}

/** How pale (0…1) and how long the pile (0…1) is at a point: the muzzle (short), inner ears (short), soles (bare fabric). */
function bearPatch(x: number, y: number, z: number): [number, number] {
  const ax = Math.abs(x), soft = (d: number, edge = 0.008) => THREE.MathUtils.smoothstep(-d, -edge * 0.3, edge);
  const muzzle = soft(ellipsoid(x, y - MUZZLE.y, z - MUZZLE.z, 0.104, 0.078, 0.086) - 0.006) * THREE.MathUtils.smoothstep(z, 0.1, 0.13);
  const earIn = soft(ellipsoid(ax - 0.155, y - 0.74, z - 0.034, 0.058, 0.056, 0.032)) * THREE.MathUtils.smoothstep(z, 0.0, 0.025);
  const sole = soft(ellipsoid(ax - FOOT.x, y - FOOT.y, z - FOOT.z, 0.082, 0.088, 0.08) - 0.004) * THREE.MathUtils.smoothstep(z, FOOT.z + 0.008, FOOT.z + 0.024);
  return [Math.max(muzzle, earIn, sole), 1 - Math.max(muzzle * 0.82, earIn * 0.75, sole)];
}

const bearMeshes = new Map<Pose, THREE.BufferGeometry>();
/** The bear's one seamless body for a pose (built once, then shared by every bear), with its patches and pile per vertex. */
function bearGeometry(pose: Pose) {
  const known = bearMeshes.get(pose);
  if (known) return known;
  const g = surfaceNets(bearField(pose), new THREE.Vector3(-0.33, -0.02, -0.21), new THREE.Vector3(0.33, 0.85, 0.36), 0.0092);
  const p = g.attributes.position as THREE.BufferAttribute, pale = new Float32Array(p.count), pile = new Float32Array(p.count);
  // (The pile cut short round the eyes and nose, so they sit clear of the fur.)
  const marks = [[-EYE.x, EYE.y], [EYE.x, EYE.y], [0, NOSE_Y]];
  for (let i = 0; i < p.count; i++) {
    const [a, b] = bearPatch(p.getX(i), p.getY(i), p.getZ(i));
    const clear = p.getZ(i) < 0.07 ? 1 : Math.min(...marks.map(([x, y]) => Math.hypot(p.getX(i) - x, p.getY(i) - y)));
    pale[i] = a; pile[i] = b * (0.2 + 0.8 * THREE.MathUtils.smoothstep(clear, 0.028, 0.055));
  }
  g.setAttribute("pale", new THREE.BufferAttribute(pale, 1));
  g.setAttribute("pile", new THREE.BufferAttribute(pile, 1));
  g.userData.cached = true;
  bearMeshes.set(pose, g);
  return g;
}

const FUR_GLSL = /* glsl */`
  float furHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float furNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(furHash(i), furHash(i + vec3(1, 0, 0)), f.x), mix(furHash(i + vec3(0, 1, 0)), furHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(furHash(i + vec3(0, 0, 1)), furHash(i + vec3(1, 0, 1)), f.x), mix(furHash(i + vec3(0, 1, 1)), furHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`;

/**
 * Plush fur, drawn as shells: layer 0 is the body itself (the dark of the roots); each layer above keeps only the cross-
 * sections of the hairs that reach it. Hairs gather in soft tufts that lean together and droop, darker at the root and
 * lighter at the tip, the coat mottled a little like real pile. Where the pile is bare (soles, muzzle) it's smooth fabric.
 */
function plushMaterial(fur: THREE.Color, pale: THREE.Color, length: number, density: number, shells: boolean, tufts = 1) {
  const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: fur.clone().lerp(new THREE.Color("#ffffff"), 0.6) });
  m.onBeforeCompile = shader => {
    shader.uniforms.uFur = { value: fur }; shader.uniforms.uPale = { value: pale };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float pale; attribute float pile; ${shells ? "attribute float shell;" : ""}
        varying vec3 vRoot; varying float vH; varying float vPale; varying float vPile;
        ${FUR_GLSL}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vRoot = position; vPale = pale; vPile = pile; vH = ${shells ? "shell" : "0.0"};
        // (Tufts: neighbouring hairs lean the same way.)
        vec3 lean = vec3(furNoise(position * 34.0), furNoise(position * 34.0 + 17.0), furNoise(position * 34.0 + 31.0)) - 0.5;
        lean -= objectNormal * dot(lean, objectNormal);
        float lift = vH * ${length.toFixed(4)} * (0.08 + 0.92 * pile);
        transformed += normalize(objectNormal + lean * ${(1.3 * tufts).toFixed(2)}) * lift;
        transformed.y -= vH * vH * lift * 0.75;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform vec3 uFur; uniform vec3 uPale;
        varying vec3 vRoot; varying float vH; varying float vPale; varying float vPile;
        ${FUR_GLSL}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        vec3 furQ = vRoot * ${density.toFixed(1)}, furC = floor(furQ);
        float furR = furHash(furC);
        if (vH > 0.0) {
          if (vPile < 0.12) discard; // (bare fabric: no hairs)
          // (Each hair its own height, set a little off its cell's centre, thinner toward its tip.)
          vec3 at = 0.25 + 0.5 * vec3(furHash(furC + 3.1), furHash(furC + 5.7), furHash(furC + 9.3));
          float h = vH / (0.4 + 0.6 * furR);
          if (h > 1.0 || length(fract(furQ) - at) > 0.52 * (1.0 - 0.75 * h)) discard;
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 col = mix(uFur, uPale, vPale);
          float mottle = furNoise(vRoot * 22.0), fine = furNoise(vRoot * 160.0);
          float rootShade = mix(1.0, mix(0.4, 1.0, smoothstep(0.0, 0.85, vH)), smoothstep(0.1, 0.4, vPile));
          col *= rootShade * (0.86 + 0.24 * furR) * (0.88 + 0.24 * mottle);
          col = mix(col, min(col * 1.2 + 0.025, vec3(1.0)), smoothstep(0.65, 1.0, vH));   // (sunlit tips)
          col *= mix(0.95 + 0.08 * fine, 1.0, smoothstep(0.1, 0.3, vPile));               // (the weave of bare fabric)
          diffuseColor.rgb = col;
        }`);
  };
  m.customProgramCacheKey = () => `plush2:${shells}:${length}:${density}:${tufts}`;
  return m;
}

const SHELLS = 16;
const coats = new WeakMap<THREE.BufferGeometry, THREE.InstancedBufferGeometry>();
/**
 * The fur's shells over a body: its own vertex data (shared, never copied), drawn once per shell. Kept for good, like
 * the body, since they share buffers (disposing one would pull them from under the other).
 */
function coatOf(body: THREE.BufferGeometry) {
  const known = coats.get(body);
  if (known) return known;
  const g = new THREE.InstancedBufferGeometry();
  for (const name of ["position", "normal", "pale", "pile"]) g.setAttribute(name, body.getAttribute(name));
  g.setIndex(body.getIndex());
  g.setAttribute("shell", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: SHELLS }, (_, i) => (i + 1) / SHELLS)), 1));
  g.instanceCount = SHELLS;
  body.computeBoundingBox(); body.computeBoundingSphere();
  const floorY = body.boundingBox!.min.y;
  g.boundingBox = body.boundingBox!.clone().expandByScalar(0.03); g.boundingBox.min.y = floorY; // (the fur stands up, not through the floor)
  g.boundingSphere = body.boundingSphere!.clone(); g.boundingSphere.radius += 0.03;
  g.userData.cached = true;
  coats.set(body, g);
  return g;
}

let heartMesh: THREE.BufferGeometry | undefined;
/** A puffy heart, a little cushion about 0.15 across, its point down, facing +z (with the attributes the plush needs). */
function heartGeometry() {
  if (heartMesh) return heartMesh;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.95); shape.bezierCurveTo(-0.2, -0.7, -1, -0.3, -1, 0.25); shape.bezierCurveTo(-1, 0.78, -0.42, 1, 0, 0.58);
  shape.bezierCurveTo(0.42, 1, 1, 0.78, 1, 0.25); shape.bezierCurveTo(1, -0.3, 0.2, -0.7, 0, -0.95);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.34, bevelSize: 0.22, bevelSegments: 10, curveSegments: 32 }).translate(0, 0, -0.025).scale(0.075, 0.075, 0.075);
  const merged = mergeVertices(g.deleteAttribute("uv"), 1e-5); merged.computeVertexNormals();
  const n = merged.attributes.position.count;
  merged.setAttribute("pale", new THREE.BufferAttribute(new Float32Array(n), 1));
  merged.setAttribute("pile", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  merged.userData.cached = true;
  heartMesh = merged;
  return merged;
}

/**
 * The bears there are: each a coat, its paler muzzle, ears and soles, its nose and the thread of its smile, its ribbon,
 * and how long its fur is. A color said in the prompt makes a bear of that color instead.
 */
const BEARS = [
  { name: "honey", fur: "#c48d58", pale: "#f2dfc2", nose: "#1c110b", thread: "#2a1a10", ribbon: "#b3122a", fur_len: 0.022 },
  { name: "peach", fur: "#dd8f66", pale: "#fbe7dd", nose: "#d23c48", thread: "#d23c48", ribbon: "#d23c48", fur_len: 0.026 },
  { name: "baby blue", fur: "#9cc4ea", pale: "#e2f0fb", nose: "#9b6767", thread: "#4d6c8c", ribbon: "#a8cdf0", fur_len: 0.015 },
  { name: "chocolate", fur: "#6b4128", pale: "#dcbd98", nose: "#120a07", thread: "#1c110b", ribbon: "#efe0c6", fur_len: 0.02 },
  { name: "blush", fur: "#eeb0c1", pale: "#fde6ee", nose: "#a8475f", thread: "#a8475f", ribbon: "#fbe3ea", fur_len: 0.017 },
  { name: "cream", fur: "#eee3d1", pale: "#fffaf1", nose: "#24160e", thread: "#3a2a1e", ribbon: "#c41e3a", fur_len: 0.02 },
  { name: "grey", fur: "#a6a09a", pale: "#ebe6e0", nose: "#1b1512", thread: "#2a2420", ribbon: "#3d5f9c", fur_len: 0.018 },
] as const;

/**
 * A big sitting teddy bear, as real as plush gets: one seamless soft body under a coat of fur, a smooth fabric muzzle,
 * shiny safety eyes, a stitched nose and smile, round fabric soles; a satin ribbon round its neck tied in a bow (or a
 * bow tie), and sometimes a plush heart held in its paws. `color` (said in the prompt) or else one of the bears above,
 * and the pose, both chosen by `seed`. About 0.85 tall at scale 1.
 */
export function teddyBear(color: string | undefined, seed: number) {
  const pick = (n: number, salt: number) => Math.floor(((Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453) % 1 + 1) % 1 * n);
  const look = color ? (() => {
    const c = new THREE.Color(color), light = c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.55;
    return { fur: color, pale: c.clone().lerp(new THREE.Color("#fffaf2"), 0.62).getStyle(), nose: "#1c110b", thread: "#2a1a10", ribbon: light ? "#c41e3a" : "#f3e7d3", fur_len: 0.02 };
  })() : BEARS[pick(BEARS.length, 1)];
  const pose: Pose = pick(2, 2) ? "heart" : "sides", bowTie = pose === "sides" && pick(2, 3) === 1;
  const field = bearField(pose), body = bearGeometry(pose);
  const group = new THREE.Group(), fur = new THREE.Color(look.fur), pale = new THREE.Color(look.pale);
  // The body (solid, the dark of the roots) and the fur over it, every shell in one draw.
  const base = new THREE.Mesh(body, plushMaterial(fur, pale, look.fur_len, 420, false));
  base.castShadow = true; base.receiveShadow = true;
  const coat = new THREE.Mesh(coatOf(body), plushMaterial(fur, pale, look.fur_len, 420, true));
  coat.userData.furCoat = true; // (the toon room hides it: a toy drawn smooth, not hair by hair)
  coat.receiveShadow = true; coat.userData.noAO = true;
  group.add(base, coat);

  // The face: safety eyes set into it, a nose and a stitched smile on the muzzle.
  const glossy = new THREE.MeshPhysicalMaterial({ color: "#0b0705", roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 });
  const noseMat = new THREE.MeshPhysicalMaterial({ color: look.nose, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(look.nose).lerp(new THREE.Color("#ffffff"), 0.4) });
  const thread = new THREE.MeshStandardMaterial({ color: look.thread, roughness: 0.85 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, at: THREE.Vector3) => { const o = new THREE.Mesh(g, m); o.position.copy(at); o.castShadow = true; group.add(o); return o; };
  const inside = new THREE.Vector3(), forward = new THREE.Vector3(0, 0, 1);
  for (const s of [-1, 1]) {
    const eye = surfacePoint(field, inside.set(s * EYE.x, EYE.y, 0), forward);
    add(new THREE.SphereGeometry(0.025, 28, 18).scale(1, 1.1, 0.72), glossy, eye.clone().add(new THREE.Vector3(0, 0, 0.005)));
    add(new THREE.SphereGeometry(0.0058, 10, 8), glint, eye.clone().add(new THREE.Vector3(-0.008, 0.01, 0.022)));
  }
  // (The nose: a soft rounded triangle, stitched felt, on the top of the muzzle.)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, -0.55); noseShape.quadraticCurveTo(1.0, -0.05, 0.85, 0.4); noseShape.quadraticCurveTo(0, 0.7, -0.85, 0.4); noseShape.quadraticCurveTo(-1.0, -0.05, 0, -0.55);
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.22, bevelSegments: 6, curveSegments: 16 }).scale(0.029, 0.026, 0.03);
  const tip = surfacePoint(field, inside.set(0, NOSE_Y, 0), new THREE.Vector3(0, 0.2, 1).normalize());
  const nose = add(noseGeo, noseMat, tip.clone().add(new THREE.Vector3(0, 0, -0.004))); nose.rotation.x = -0.3;
  const onFace = (x: number, y: number) => surfacePoint(field, inside.set(x, y, 0), forward).add(new THREE.Vector3(0, 0, 0.0015));
  const stitch = (pts: THREE.Vector3[]) => group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.0034, 6), thread));
  stitch([onFace(0, NOSE_Y - 0.018), onFace(0, NOSE_Y - 0.032), onFace(0, NOSE_Y - 0.044)]);
  for (const s of [-1, 1]) stitch([onFace(0, NOSE_Y - 0.044), onFace(s * 0.018, NOSE_Y - 0.054), onFace(s * 0.038, NOSE_Y - 0.052), onFace(s * 0.054, NOSE_Y - 0.04)]);

  // A plush heart held to its tummy, in the pose that holds one.
  if (pose === "heart") {
    const red = new THREE.Color("#c3172f"), heart = new THREE.Group();
    const heartBody = new THREE.Mesh(heartGeometry(), plushMaterial(red, red, 0.007, 560, false)); heartBody.castShadow = true; heartBody.receiveShadow = true;
    const heartCoat = new THREE.Mesh(coatOf(heartGeometry()), plushMaterial(red, red, 0.007, 560, true, 0.4)); heartCoat.userData.noAO = true;
    heart.add(heartBody, heartCoat); heart.position.set(0, 0.29, 0.205); heart.rotation.x = -0.15; group.add(heart);
  }

  // A satin ribbon round its neck, lying on the fur, tied under its chin: a bow with long tails, or a neat bow tie.
  const ribbon = satinRibbon(look.ribbon);
  const band: THREE.Vector3[] = [], across: THREE.Vector3[] = [];
  const centre = new THREE.Vector3(0, 0.435, 0.01);
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2, dir = new THREE.Vector3(Math.sin(a), -0.1, Math.cos(a)).normalize();
    band.push(surfacePoint(bearTorso, centre, dir).addScaledVector(dir, look.fur_len * 0.45 + 0.004)); // (tied snug, the fur fluffing over it a little)
    across.push(new THREE.Vector3(0, 1, 0));
  }
  const neck = new THREE.Mesh(ribbonBand(band, across, () => 0.034, { cup: 0.18, closed: true }), ribbon);
  neck.castShadow = true; group.add(neck);
  const bow = bowTie ? ribbonBow(ribbon, 0.05, { loop: 0.085, tail: 0.045, droop: 0.1 }) : ribbonBow(ribbon, 0.04, { loop: 0.095, tail: 0.13 });
  bow.position.copy(band[0]).add(new THREE.Vector3(0, 0.004, 0.012)); bow.rotation.x = -0.2;
  group.add(bow);
  return group;
}
