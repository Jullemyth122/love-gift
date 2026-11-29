// The snowman: an original character, built entirely here (no model file). Three hand-packed snowballs on a little
// drift of snow, a knitted bobble hat and a chunky striped scarf with fringed tails, twig arms in knitted mittens, coal
// eyes under snow lids, twig brows, a carrot nose, coal buttons, and a big soft mouth that opens wide when he talks.
//
// Everything he does is posed from one set of numbers, each frame, from that frame's pose alone: nothing is carried
// over from one frame to the next, so nothing he holds can ever shake. What he holds is kept clear of him by simple,
// exact geometry (his snowballs are true spheres), and a held stem passes through his closed mitten, so the grip reads
// from every side.
import * as THREE from "three";
import { mix, type Move } from "@/lib/flower-spec";
import { feelings } from "@/lib/lexicon";
import { paint, smooth } from "./flora";
import type { Critter } from "./creatures";

/* ---------- His shape (scene units) ---------- */

/** His snowballs, and his head: centers and radii at rest. The chest and head are given from the snowball below. */
const BASE = { y: 0.185, r: 0.2, sy: 0.93 };
const CHEST = { y: 0.475, r: 0.145, sy: 0.96 };
const HEAD = { y: 0.205, r: 0.112 };
/** How tall he stands, to the top of his hat's bobble. */
export const SNOWMAN_HEIGHT = 0.9;
/** The room he takes on the ground, round where he stands: his bottom snowball and a little more. */
export const SNOWMAN_ROOM = 0.21;
/** His arms: shoulder (his chest's space, his right one; the left mirrors it), and the twig lengths. */
const SHOULDER = new THREE.Vector3(-0.128, 0.035, 0.03);
const UPPER = 0.155, FORE = 0.135, REACH = UPPER + FORE - 0.004;
/** From the wrist to the middle of the mitten, along the fingers. */
const MITT = 0.026;
/** Where his eyes, brows and mouth sit on his head: u across, v up, in head radii from the middle of his face. */
const FACE = { eyeU: 0.34, eyeV: 0.17, browV: 0.4, mouthV: -0.42, noseV: -0.06 };

/** A palette for his knitwear: the main color (hat, mittens, most of the scarf) and the accent (stripes, cuffs, bobble). */
export type Knit = { main: string; accent: string };
const DEFAULT_KNIT: Knit = { main: "#c33340", accent: "#f2e8d5" };
/** At a Christmas present, his knitwear matches it: its paper and its ribbon, as each design is dressed. */
const PRESENT_KNIT: Record<string, Knit> = {
  snowflake: { main: "#c8202e", accent: "#f6efe2" }, tartan: { main: "#1e5a37", accent: "#d6343f" }, candystripe: { main: "#c8202e", accent: "#fbf6ef" },
  starry: { main: "#1c2452", accent: "#d9ad3c" }, kraft: { main: "#2f6b45", accent: "#ecdcc0" }, knit: { main: "#b3202d", accent: "#f4ecdc" },
  ornament: { main: "#4a2b8f", accent: "#d9ad3c" }, santa: { main: "#c8202e", accent: "#f6efe2" }, snowman: { main: "#2f6fb3", accent: "#f6efe2" },
  reindeer: { main: "#8a5430", accent: "#d6343f" }, gingerbread: { main: "#c8202e", accent: "#f6efe2" }, sack: { main: "#2f6b45", accent: "#d9ad3c" },
};
/** His knitwear: a present's colors (or the paper and ribbon colors the prompt names), else his own red and cream. */
export function knitFor(present?: string, paper?: string, ribbon?: string): Knit {
  const own = present ? PRESENT_KNIT[present] ?? DEFAULT_KNIT : DEFAULT_KNIT;
  return { main: paper ?? own.main, accent: ribbon ?? own.accent };
}

/* ---------- Textures (made once, shared by every snowman) ---------- */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shared = <T extends THREE.Texture>(texture: T, repeat?: [number, number]) => {
  texture.userData.shared = true;
  if (repeat) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...repeat); }
  return texture;
};
const textures = new Map<string, THREE.Texture>();
const cachedTexture = (key: string, make: () => THREE.Texture) => { if (!textures.has(key)) textures.set(key, make()); return textures.get(key)!; };

/** Packed snow: soft blotches and fine grain, as bumps (and a whisper of blue-grey in the hollows). */
const snowBump = () => cachedTexture("snow:bump", () => shared(paint(256, (g, size) => {
  const r = rng(7);
  g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = r() * size, y = r() * size, s = 4 + r() * 22, light = r() > 0.5;
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, light ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.2)"); grad.addColorStop(1, "rgba(128,128,128,0)");
    g.fillStyle = grad; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.3)"; g.fillRect(r() * size, r() * size, 1.2, 1.2); }
}, false), [3, 2]));
const snowTint = () => cachedTexture("snow:tint", () => shared(paint(256, (g, size) => {
  const r = rng(11);
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 120; i++) {
    const x = r() * size, y = r() * size, s = 10 + r() * 40, grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, "rgba(200,214,236,0.35)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
}), [3, 2]));
/** Bark: dark lengthwise grain with a few knots. */
const barkMap = () => cachedTexture("bark", () => shared(paint(128, (g, size) => {
  const r = rng(3);
  g.fillStyle = "#5e432f"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) { g.fillStyle = r() > 0.5 ? "rgba(40,26,16,0.5)" : "rgba(140,104,72,0.35)"; g.fillRect(r() * size, 0, 1 + r() * 2.5, size); }
  for (let i = 0; i < 5; i++) { g.fillStyle = "rgba(30,18,10,0.7)"; g.beginPath(); g.ellipse(r() * size, r() * size, 3, 6, 0, 0, Math.PI * 2); g.fill(); }
}), [1, 2]));

/**
 * Knitting: columns of V stitches, each a pair of slanted loops lit from above. Plain (one color) or striped across
 * its length (blocks of `accent` along u), and the same stitches as bumps.
 */
function knitPaint(base: string, accent: string | null) {
  return (g: CanvasRenderingContext2D, size: number) => {
    const cell = size / 8;
    for (let cx = 0; cx < 8; cx++) {
      const color = accent && (cx === 2 || cx === 5) ? accent : base;
      g.fillStyle = mix(color, "#000000", 0.35); g.fillRect(cx * cell, 0, cell, size);
      for (let cy = 0; cy < 8; cy++) for (const side of [-1, 1]) {
        const x = cx * cell + cell / 2 + side * cell * 0.2, y = cy * cell + cell / 2;
        const grad = g.createLinearGradient(x, y - cell * 0.45, x, y + cell * 0.45);
        grad.addColorStop(0, mix(color, "#ffffff", 0.18)); grad.addColorStop(1, mix(color, "#000000", 0.12));
        g.fillStyle = grad; g.beginPath(); g.ellipse(x, y, cell * 0.24, cell * 0.46, side * 0.5, 0, Math.PI * 2); g.fill();
      }
    }
  };
}
const knitMap = (base: string, accent: string | null, repeat: [number, number] = [1, 1]) =>
  cachedTexture(`knit:${base}:${accent}:${repeat}`, () => shared(paint(128, knitPaint(base, accent)), repeat));
const knitBump = (repeat: [number, number] = [1, 1]) => cachedTexture(`knit:bump:${repeat}`, () => shared(paint(128, knitPaint("#909090", null), false), repeat));
/** A fluffy bobble: tufts in every direction. */
const fluffBump = () => cachedTexture("fluff:bump", () => shared(paint(128, (g, size) => {
  const r = rng(5);
  g.fillStyle = "#808080"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI * 2, l = 3 + r() * 6;
    g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}, false), [2, 2]));

/* ---------- Geometry (made once, shared by every snowman) ---------- */

const geometries = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  if (!geometries.has(key)) { const g = make(); g.userData.cached = true; geometries.set(key, g); }
  return geometries.get(key)!;
};

/** Normals averaged where a geometry's seams repeat a point, so a displaced sphere shades smoothly all round. */
function smoothSeams(g: THREE.BufferGeometry) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, sums = new Map<string, THREE.Vector3>(), v = new THREE.Vector3();
  const key = (i: number) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!sums.has(k)) sums.set(k, new THREE.Vector3()); sums.get(k)!.add(v.fromBufferAttribute(n, i)); }
  for (let i = 0; i < p.count; i++) { const s = sums.get(key(i))!.clone().normalize(); n.setXYZ(i, s.x, s.y, s.z); }
  return g;
}
/** A hand-packed ball: a sphere with soft, uneven lumps (the same lumps for the same seed, always). */
function lumpyBall(radius: number, seed: number, lumps: number, fine = 0, w = 48, h = 32) {
  const g = new THREE.SphereGeometry(radius, w, h), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const big = Math.sin(v.x * 4.3 + seed) * Math.sin(v.y * 3.7 + seed * 1.7) * Math.sin(v.z * 4.9 + seed * 0.6);
    const small = Math.sin(v.x * 17 + seed * 2.1) * Math.sin(v.y * 15 + seed) * Math.sin(v.z * 19 + seed * 0.4);
    v.multiplyScalar(radius * (1 + lumps * big + fine * small));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return smoothSeams(g);
}
/** A lump of coal: rough and faceted. */
const coalGeometry = () => cached("coal", () => {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3(), r = rng(19);
  const bumps = Array.from({ length: 9 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let k = 1;
    for (const b of bumps) k -= Math.max(0, v.dot(b) - 0.7) * 0.5;
    v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
});
/** A carrot: tapering to a blunt point with growth rings, bending a little downward at the tip. Points along +z. */
const carrotGeometry = () => cached("carrot", () => {
  const length = 0.078, r0 = 0.0155, points: THREE.Vector2[] = [new THREE.Vector2(0, -0.001)];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    points.push(new THREE.Vector2(Math.max(0.0008, r0 * Math.pow(1 - t, 0.8) * (1 + 0.07 * Math.sin(t * 40))), t * length));
  }
  const g = new THREE.LatheGeometry(points, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / length; p.setZ(i, p.getZ(i) + 0.14 * length * t * t); }
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
});
/** A twig: tapered, slightly crooked, from its base at the origin along +y, `length` long. */
const twigGeometry = (length: number, base: number, tip: number, seed: number) => cached(`twig:${length}:${base}:${tip}:${seed}`, () => {
  const g = new THREE.CylinderGeometry(tip, base, length, 7, 8), p = g.attributes.position;
  g.translate(0, length / 2, 0);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / length;
    p.setX(i, p.getX(i) + Math.sin(t * Math.PI * 1.3 + seed) * 0.004);
    p.setZ(i, p.getZ(i) + Math.sin(t * Math.PI * 0.9 + seed * 2) * 0.003);
  }
  g.computeVertexNormals();
  return g;
});
/**
 * A flat strip of knitting (a scarf's tail) along a curve, `width` across and `thick` thick: a box drawn along it,
 * square to the curve and to `out` (the way its face looks).
 */
function stripGeometry(points: THREE.Vector3[], out: (p: THREE.Vector3) => THREE.Vector3, width: number, thick: number, segments = 18) {
  const curve = new THREE.CatmullRomCurve3(points), positions: number[] = [], uvs: number[] = [], index: number[] = [];
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, c = curve.getPointAt(t), along = curve.getTangentAt(t);
    const face = out(c).addScaledVector(along, -out(c).dot(along)).normalize(), across = new THREE.Vector3().crossVectors(along, face).normalize();
    // (Tapering a touch toward its end, as knitting does when it hangs.)
    const w = width * (1 - 0.12 * t);
    for (const [a, b] of corners) {
      const q = c.clone().addScaledVector(across, a * w / 2).addScaledVector(face, b * thick / 2);
      positions.push(q.x, q.y, q.z); uvs.push(t * 2.2, (a + 1) / 2);
    }
  }
  for (let i = 0; i < segments; i++) for (let k = 0; k < 4; k++) {
    const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return { geometry: g, end: curve.getPointAt(1), endAlong: curve.getTangentAt(1) };
}

/* ---------- Building him ---------- */

type Arm = { side: number; upper: THREE.Object3D; fore: THREE.Object3D; mitten: THREE.Object3D; mittBody: THREE.Object3D; thumb: THREE.Object3D };
type Eye = { at: THREE.Object3D; coal: THREE.Object3D; upper: THREE.Object3D; lower: THREE.Object3D; brow: THREE.Object3D; shut: THREE.Object3D; side: number };
type Rig = {
  body: THREE.Group; stack: THREE.Group; torso: THREE.Group; neck: THREE.Group; head: THREE.Group; hat: THREE.Group; nose: THREE.Object3D;
  tails: THREE.Group; arms: [Arm, Arm]; eyes: [Eye, Eye];
  mouth: { mesh: THREE.Mesh; tongue: THREE.Mesh; corners: THREE.Object3D[] };
  wet: THREE.Mesh;
};

const MOUTH_COLUMNS = 18;

/** A point on his head's surface (head space), from face coordinates in head radii, `lift` above the surface. */
function onHead(u: number, v: number, lift: number, out = new THREE.Vector3()) {
  const z = Math.sqrt(Math.max(0.02, 1 - u * u - v * v));
  return out.set(u, v, z).normalize().multiplyScalar(HEAD.r * (1 + lift));
}
/** Turns `o` so its +z looks out of his head at `at` (head space), its +y up the face. */
function faceOut(o: THREE.Object3D, at: THREE.Vector3) {
  const z = at.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  o.position.copy(at);
}

function build(knit: Knit) {
  const snow = new THREE.MeshStandardMaterial({ color: "#f6f9fd", map: snowTint(), bumpMap: snowBump(), bumpScale: 0.9, roughness: 0.8, metalness: 0 });
  const coal = new THREE.MeshStandardMaterial({ color: "#1b191c", roughness: 0.45, metalness: 0.08 });
  const carrot = new THREE.MeshStandardMaterial({ color: "#f17a27", roughness: 0.55, metalness: 0 });
  const bark = new THREE.MeshStandardMaterial({ color: "#ffffff", map: barkMap(), roughness: 0.92, metalness: 0 });
  const main = new THREE.MeshStandardMaterial({ map: knitMap(knit.main, null), bumpMap: knitBump(), bumpScale: 1.4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const striped = new THREE.MeshStandardMaterial({ map: knitMap(knit.main, knit.accent), bumpMap: knitBump(), bumpScale: 1.4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const accent = new THREE.MeshStandardMaterial({ map: knitMap(knit.accent, null), bumpMap: knitBump(), bumpScale: 1.4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const crownKnit = new THREE.MeshStandardMaterial({ map: knitMap(knit.main, null, [3, 1]), bumpMap: knitBump([3, 1]), bumpScale: 1.4, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const cuffKnit = new THREE.MeshStandardMaterial({ map: knitMap(knit.accent, null, [7, 0.35]), bumpMap: knitBump([7, 0.35]), bumpScale: 1.6, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
  const bobble = new THREE.MeshStandardMaterial({ color: knit.accent, bumpMap: fluffBump(), bumpScale: 2, roughness: 1, metalness: 0 });
  const mouthDark = new THREE.MeshStandardMaterial({ color: "#3a171d", roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tongueRed = new THREE.MeshStandardMaterial({ color: "#e27383", roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const eyeCoal = new THREE.MeshStandardMaterial({ color: "#141215", roughness: 0.22, metalness: 0.1 });
  const water = new THREE.MeshStandardMaterial({ color: "#d4ebf8", roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0, depthWrite: false });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = shadow; m.receiveShadow = true;
    return m;
  };

  const body = new THREE.Group(), stack = new THREE.Group(), torso = new THREE.Group(), neck = new THREE.Group(), head = new THREE.Group();
  body.add(stack);

  // The drift he stands in, and the wet sheen it takes on as he melts.
  const drift = mesh(cached("drift", () => { const g = lumpyBall(1, 3.3, 0.05, 0.02, 40, 16); g.scale(0.25, 0.04, 0.25); return g; }), snow, false);
  const wet = mesh(cached("drift", () => new THREE.BufferGeometry()), water, false);
  wet.scale.set(1.03, 1.12, 1.03); wet.renderOrder = 2;

  // His bottom snowball, and the packed collar of snow where his chest sits on it.
  const base = mesh(cached("ball:base", () => lumpyBall(BASE.r, 1.1, 0.022, 0.006)), snow);
  base.position.y = BASE.y; base.scale.y = BASE.sy;
  const collar = mesh(cached("collar", () => { const g = new THREE.TorusGeometry(0.077, 0.024, 12, 40); g.rotateX(Math.PI / 2); return g; }), snow);
  collar.position.y = 0.357; collar.scale.y = 0.7;
  stack.add(base, collar);
  const FRONT = new THREE.Vector3(0, 0, 1);
  for (const [a, v] of [[0.06, 0.48], [-0.04, 0.16]]) {
    const button = mesh(coalGeometry(), coal), dir = new THREE.Vector3(Math.sin(a) * Math.cos(v), Math.sin(v), Math.cos(a) * Math.cos(v));
    button.position.set(dir.x * BASE.r * 1.005, BASE.y + dir.y * BASE.r * BASE.sy, dir.z * BASE.r * 1.005);
    button.scale.set(0.017, 0.015, 0.011); button.quaternion.setFromUnitVectors(FRONT, dir);
    stack.add(button);
  }

  // His chest, and its coal buttons.
  torso.position.y = CHEST.y; stack.add(torso);
  const chest = mesh(cached("ball:chest", () => lumpyBall(CHEST.r, 2.7, 0.024, 0.006)), snow);
  chest.scale.y = CHEST.sy; torso.add(chest);
  for (const v of [0.32, 0.02, -0.28]) {
    const button = mesh(coalGeometry(), coal);
    button.position.set(0, Math.sin(v) * CHEST.r * CHEST.sy, Math.cos(v) * CHEST.r * 1.005);
    button.scale.set(0.0135, 0.012, 0.009); button.quaternion.setFromUnitVectors(FRONT, button.position.clone().normalize());
    torso.add(button);
  }

  // His scarf: a chunky striped ring round his neck, knotted at his left, two fringed tails hanging over his chest.
  const ring = mesh(cached("scarf:ring", () => { const g = new THREE.TorusGeometry(0.086, 0.03, 16, 56); g.rotateX(Math.PI / 2); return g; }), striped);
  ring.position.y = 0.12; ring.scale.set(1, 0.82, 1); ring.rotation.z = 0.06;
  const knot = mesh(cached("scarf:knot", () => lumpyBall(0.026, 4.1, 0.08, 0.02, 24, 16)), striped);
  knot.position.set(0.05, 0.1, 0.088);
  const tails = new THREE.Group();
  tails.position.copy(knot.position);
  const chestOut = (p: THREE.Vector3) => p.clone().add(tails.position).normalize();
  for (const [k, pts] of ([
    [0, [[0, 0, 0], [0.012, -0.05, 0.05], [0.02, -0.12, 0.055], [0.025, -0.2, 0.045]]],
    [1, [[0.004, 0, 0], [0.045, -0.04, 0.025], [0.075, -0.1, 0.012], [0.09, -0.16, -0.002]]],
  ] as [number, number[][]][])) {
    const strip = stripGeometry(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), chestOut, 0.046, 0.011);
    const tail = mesh(cached(`scarf:tail:${k}`, () => strip.geometry), striped);
    tails.add(tail);
    // Fringe: a row of little tassels at its end.
    for (let f = 0; f < 6; f++) {
      const tassel = mesh(cached("scarf:tassel", () => { const g = new THREE.CylinderGeometry(0.0022, 0.0028, 0.022, 5); g.translate(0, -0.011, 0); return g; }), accent);
      const across = new THREE.Vector3().crossVectors(strip.endAlong, chestOut(strip.end)).normalize();
      tassel.position.copy(strip.end).addScaledVector(across, (f / 5 - 0.5) * 0.038);
      tassel.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), strip.endAlong.clone().normalize());
      tails.add(tassel);
    }
  }
  torso.add(ring, knot, tails);

  // His arms: twigs (with a little side twig each), and knitted mittens with a cuff and a thumb.
  const arm = (side: number): Arm => {
    const upper = new THREE.Group(), fore = new THREE.Group(), mitten = new THREE.Group();
    upper.add(mesh(twigGeometry(UPPER + 0.01, 0.0085, 0.007, 1 + side), bark));
    const spur = mesh(twigGeometry(0.035, 0.003, 0.0012, 4), bark);
    spur.position.y = UPPER * 0.6; spur.rotation.z = -side * 0.8; upper.add(spur);
    fore.add(mesh(twigGeometry(FORE, 0.007, 0.0055, 2 - side), bark));
    const spur2 = mesh(twigGeometry(0.028, 0.0025, 0.001, 5), bark);
    spur2.position.y = FORE * 0.45; spur2.rotation.z = side * 0.9; spur2.rotation.x = 0.4; fore.add(spur2);
    const cuff = mesh(cached("mitten:cuff", () => { const g = new THREE.CylinderGeometry(0.0165, 0.0155, 0.014, 20, 1, false); g.translate(0, 0.004, 0); return g; }), accent);
    const mittBody = mesh(cached("mitten:body", () => lumpyBall(1, 6.2, 0.03, 0, 24, 18)), main);
    mittBody.position.y = MITT; mittBody.scale.set(0.025, 0.032, 0.019);
    const thumb = new THREE.Group(), thumbMesh = mesh(cached("mitten:thumb", () => lumpyBall(1, 8.4, 0.03, 0, 16, 12)), main);
    thumbMesh.scale.set(0.008, 0.016, 0.0085); thumbMesh.position.y = 0.012;
    thumb.add(thumbMesh); thumb.position.set(-side * 0.018, 0.016, 0.006);
    mitten.add(cuff, mittBody, thumb);
    torso.add(upper, fore, mitten);
    return { side, upper, fore, mitten, mittBody, thumb };
  };
  const arms: [Arm, Arm] = [arm(-1), arm(1)];

  // His head: a snowball, with his face and his hat.
  neck.position.y = HEAD.y; torso.add(neck); neck.add(head);
  head.add(mesh(cached("ball:head", () => lumpyBall(HEAD.r, 5.3, 0.02, 0.005)), snow));
  const eye = (side: number): Eye => {
    const at = new THREE.Group();
    faceOut(at, onHead(side * FACE.eyeU, FACE.eyeV, 0));
    const coalEye = mesh(cached("eye", () => lumpyBall(1, 2.2, 0.03, 0, 24, 18)), eyeCoal);
    coalEye.scale.set(0.0165, 0.019, 0.011);
    const shine = mesh(cached("glint", () => new THREE.SphereGeometry(1, 10, 8)), glint, false);
    shine.scale.setScalar(0.0042); shine.position.set(-0.005, 0.007, 0.0095);
    const holder = new THREE.Group(); holder.add(coalEye, shine);
    // His lids are snow: a cap over the top of each eye that comes down to blink, and one from below that rises as he smiles.
    const lidGeometry = cached("lid:upper", () => new THREE.SphereGeometry(0.023, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
    const lowGeometry = cached("lid:lower", () => new THREE.SphereGeometry(0.023, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
    const upperLid = mesh(lidGeometry, snow), lowerLid = mesh(lowGeometry, snow);
    upperLid.scale.set(1, 1, 0.75); lowerLid.scale.set(1, 1, 0.75);
    const shut = mesh(cached("eye:shut", () => new THREE.TorusGeometry(0.0155, 0.0034, 8, 24, Math.PI)), eyeCoal, false);
    shut.position.z = 0.009; shut.visible = false;
    at.add(holder, upperLid, lowerLid, shut);
    head.add(at);
    // His brows: little twigs, set at an easy angle.
    const brow = new THREE.Group(), twig = mesh(twigGeometry(0.038, 0.0035, 0.0028, 7), bark);
    twig.rotation.z = Math.PI / 2; twig.position.x = 0.019;
    // (The same crooked twig on both sides would arch on one and slant crossly on the other: one is its mirror.)
    const mirror = new THREE.Group(); mirror.scale.x = -side; mirror.add(twig);
    brow.add(mirror);
    head.add(brow);
    return { at, coal: holder, upper: upperLid, lower: lowerLid, brow, shut, side };
  };
  const eyes: [Eye, Eye] = [eye(-1), eye(1)];
  const nose = new THREE.Group(), noseMesh = mesh(carrotGeometry(), carrot);
  nose.add(noseMesh);
  faceOut(nose, onHead(0, FACE.noseV, -0.04));
  head.add(nose);

  // His mouth: a soft dark shape drawn onto his head (rebuilt every frame from how open, wide and smiling it is), a
  // tongue inside it, and a coal pebble at each corner.
  const strip = () => {
    const g = new THREE.BufferGeometry(), n = (MOUTH_COLUMNS + 1) * 2, index: number[] = [];
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i < MOUTH_COLUMNS; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setIndex(index);
    return g;
  };
  const mouthMesh = mesh(strip(), mouthDark, false), tongue = mesh(strip(), tongueRed, false);
  mouthMesh.frustumCulled = tongue.frustumCulled = false;
  const corners = [-1, 1].map(() => { const c = mesh(coalGeometry(), coal); c.scale.setScalar(0.0062); head.add(c); return c; });
  head.add(mouthMesh, tongue);

  // His hat: a knitted beanie with a folded, ribbed brim and a fluffy bobble, worn at a jaunty tilt.
  const hat = new THREE.Group();
  const RIM = 0.06, rimR = Math.sqrt(HEAD.r ** 2 - RIM ** 2) * 1.05, TOP = 0.162;
  const crown = mesh(cached("hat:crown", () => {
    // Up from where it rests on his head to a soft, slightly baggy top.
    const points: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, r = (rimR + 0.012 * Math.sin(t * Math.PI)) * Math.pow(Math.cos((t * Math.PI) / 2), 0.7);
      points.push(new THREE.Vector2(Math.max(r, 0.0005), RIM + (TOP - RIM) * Math.sin((t * Math.PI) / 2)));
    }
    return new THREE.LatheGeometry(points, 48);
  }), crownKnit);
  const cuff = mesh(cached("hat:cuff", () => {
    // A folded cuff: a thick ribbed band round his head, a touch wider at its rolled top.
    const points = [new THREE.Vector2(rimR - 0.004, RIM - 0.012), new THREE.Vector2(rimR + 0.006, RIM - 0.009), new THREE.Vector2(rimR + 0.009, RIM + 0.012),
      new THREE.Vector2(rimR + 0.007, RIM + 0.024), new THREE.Vector2(rimR - 0.006, RIM + 0.027)];
    return new THREE.LatheGeometry(points, 56);
  }), cuffKnit);
  const bobbleMesh = mesh(cached("hat:bobble", () => lumpyBall(0.032, 9.1, 0.07, 0.05, 28, 20)), bobble);
  bobbleMesh.position.y = TOP + 0.024;
  hat.add(crown, cuff, bobbleMesh);
  hat.rotation.set(-0.06, 0, -0.08);
  head.add(hat);

  const rig: Rig = { body, stack, torso, neck, head, hat, nose, tails, arms, eyes, mouth: { mesh: mouthMesh, tongue, corners }, wet };
  // His solid snowballs (each a ball of this radius about its own middle, as posed), for measuring what touches him.
  const headBall = head.children[0] as THREE.Mesh;
  base.userData.radius = BASE.r; chest.userData.radius = CHEST.r; headBall.userData.radius = HEAD.r;
  return { rig, drift, wet, solids: [base, chest, headBall] };
}

/* ---------- Poses ---------- */

/**
 * Everything about how he stands at one moment, as plain numbers, so poses can be blended.
 *  - His whole body: `turn` on the spot (radians), `lift` off the ground and `walk` forward, `squash` (negative squats
 *    him, positive stretches him), `lean` forward and `tip` sideways from his base, `melt` (1 is a puddle).
 *  - His chest: `bend` forward, `twist`, lean to the `side`; `apart` lifts it clear of his bottom snowball.
 *  - His head: `nod` (down), `yaw`, `tilt`, how much it keeps `look`ing at what he's watching, and where it is when it
 *    isn't on his neck: `headUp`, `headOut` (to his left), `headFwd`, and `headSpin` (tumbling). `hat`: his hat jumping
 *    up off his head.
 *  - His arms: where each wrist is from its own shoulder, `…x` out to that side, `…y` up, `…z` forward (an arm is
 *    0.29 long), and how closed each mitten is (`rGrip`, `lGrip`). `lFree`: his left mitten lets go of a bouquet.
 *    Holding one stem, his right arm's numbers say where his mitten closes round it.
 *  - Each mitten's own direction, for gestures where it matters: how fully it's set (`rAim`, `lAim`), the way it points
 *    (`rF…`, `lF…`) and the way its palm faces (`rP…`, `lP…`), as x out to that mitten's side, y up, z toward you.
 *  - What he holds: where a bouquet's ribbon is, from his chest (`bx`, `by`, `bz`), how far its top tips toward you
 *    (`bTilt`) and sideways (`bRoll`); a single stem's tip toward you (`sTilt`). `smell`: leaning in to smell it.
 *  - Talking: how much he's chattering (`talk`) and how fast (`pace`).
 *  - His face: `smile` (-1 a frown), `jaw` (his mouth open), `pucker`, lids `lid` (1 shut), a happy `squint`, a `wink`,
 *    brows up (`browUp`), sad (`browSad`), cross (`browMad`) or one cocked (`browSkew`), where his eyes look (`gazeX`,
 *    `gazeY`) and how big they are (`pupil`), his nose twitching (`nose`). `step`: shuffling where he stands.
 */
const REST = {
  turn: 0, lift: 0, walk: 0, squash: 0, lean: 0, tip: 0, melt: 0, bend: 0, twist: 0, side: 0, apart: 0,
  nod: 0, yaw: 0, tilt: 0, look: 1, headUp: 0, headOut: 0, headFwd: 0, headSpin: 0, hat: 0,
  rx: 0.1, ry: -0.19, rz: 0.06, lx: 0.1, ly: -0.19, lz: 0.06, rGrip: 0.25, lGrip: 0.25, lFree: 0,
  rAim: 0, rFx: 0, rFy: 1, rFz: 0.2, rPx: -1, rPy: 0, rPz: 0, lAim: 0, lFx: 0, lFy: 1, lFz: 0.2, lPx: -1, lPy: 0, lPz: 0,
  bx: 0, by: -0.035, bz: 0.25, bTilt: 0.1, bRoll: 0, sTilt: 0.12, smell: 0,
  smile: 0.5, jaw: 0, pucker: 0, talk: 0, pace: 1, lid: 0, squint: 0, wink: 0, browUp: 0, browSad: 0, browMad: 0, browSkew: 0,
  gazeX: 0, gazeY: 0, pupil: 1, nose: 0, step: 0,
};
type Pose = typeof REST;
type Channel = keyof Pose;

function to(pose: Pose, w: number, values: Partial<Pose>) {
  for (const key of Object.keys(values) as Channel[]) pose[key] += (values[key]! - pose[key]) * w;
}
function add(pose: Pose, w: number, values: Partial<Pose>) {
  for (const key of Object.keys(values) as Channel[]) pose[key] += values[key]! * w;
}
const hop = (u: number, a: number, b: number) => (u <= a || u >= b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI));
const during = (u: number, a: number, b: number, ease = 0.08) => smooth(a, a + ease, u) * (1 - smooth(b - ease, b, u));

type Holding = "stem" | "bunch" | null;
type Doing = { move: Move; u: number; env: number };

const MOVE_TIME: Partial<Record<Move, number>> = {
  spin: 3.6, dance: 6, wave: 3.2, jump: 2.6, hug: 5, melt: 6.2, sneeze: 6, sniff: 4.6, kiss: 3.8, bow: 4.4, clap: 3.4, fallapart: 5, give: 4.8,
  happy: 4.2, sad: 5, shy: 4.6, love: 5, surprised: 3, laugh: 4, unimpressed: 4, playful: 4, sleepy: 5.6, angry: 4,
};

const arms = (x: number, y: number, z: number): Partial<Pose> => ({ rx: x, ry: y, rz: z, lx: x, ly: y, lz: z });
const armL = (x: number, y: number, z: number): Partial<Pose> => ({ lx: x, ly: y, lz: z });
const armR = (x: number, y: number, z: number): Partial<Pose> => ({ rx: x, ry: y, rz: z });
type Dir = [number, number, number];
const aimR = (f: Dir, palm: Dir): Partial<Pose> => ({ rAim: 1, rFx: f[0], rFy: f[1], rFz: f[2], rPx: palm[0], rPy: palm[1], rPz: palm[2] });
const aimL = (f: Dir, palm: Dir): Partial<Pose> => ({ lAim: 1, lFx: f[0], lFy: f[1], lFz: f[2], lPx: palm[0], lPy: palm[1], lPz: palm[2] });
const aims = (f: Dir, palm: Dir): Partial<Pose> => ({ ...aimR(f, palm), ...aimL(f, palm) });
/** Mittens up and forward, palms facing: hands together, or clapping. */
const PALMS_TOGETHER: [Dir, Dir] = [[0, 0.8, 0.6], [-1, 0, 0]];

/** A feeling, shown the whole time. Gestures are written as if his mittens were free (holding something, they hold on). */
function feel(p: Pose, move: Move, e: number, t: number, u: number) {
  if (move === "happy") {
    to(p, e, { smile: 1, browUp: 0.6, squint: 0.5, jaw: 0.35 });
    add(p, e, { lift: Math.abs(Math.sin(t * 6)) * 0.012, tip: Math.sin(t * 3) * 0.05, tilt: Math.sin(t * 3) * 0.12, step: 0.5 });
    to(p, e, { rx: 0.2, ry: -0.03 + Math.sin(t * 6) * 0.06, rz: 0.06, lx: 0.2, ly: -0.03 - Math.sin(t * 6) * 0.06, lz: 0.06 });
  } else if (move === "sad") {
    to(p, e, { smile: -0.85, browSad: 1, lid: 0.35, nod: 0.32, look: 0.25, bend: 0.12, gazeY: -0.6, ...arms(0.12, -0.25, 0.01) });
    add(p, e, { squash: Math.sin(t * 0.9) * 0.02, nose: Math.max(0, Math.sin(t * 1.3)) ** 8 });
  } else if (move === "shy") {
    // Head turned away and down, peeking back; mitten tips just touching in front of him, fidgeting.
    to(p, e, { yaw: 0.5, nod: 0.2, tilt: -0.12, look: 0.12, smile: 0.55, browSad: 0.5, lid: 0.2, gazeX: -0.9, gazeY: 0.2 });
    to(p, e, { ...arms(-0.093 + Math.sin(t * 5) * 0.008, -0.145, 0.17), ...aims([-0.75, 0.05, 0.62], [0, -1, 0]), rGrip: 0.3, lGrip: 0.3 });
    add(p, e, { twist: Math.sin(t * 2.2) * 0.14, tip: Math.sin(t * 2.2) * 0.03, step: 0.35 });
  } else if (move === "love") {
    // Dreamy: half-shut eyes, big and dark; head swaying; mittens pressed together under his chin.
    to(p, e, { smile: 0.95, lid: 0.45, browSad: 0.4, browUp: 0.3, pupil: 1.3, nod: -0.06, ...arms(-0.11, 0.065, 0.14), ...aims(...PALMS_TOGETHER), rGrip: 0.15, lGrip: 0.15 });
    add(p, e, { tilt: Math.sin(t * 1.3) * 0.2, side: Math.sin(t * 1.3) * 0.06, tip: Math.sin(t * 1.3) * 0.04, jaw: Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.3 });
  } else if (move === "surprised") {
    const jolt = smooth(0, 0.12, u) * e;
    to(p, jolt, { browUp: 1, jaw: 0.85, pucker: 0.55, pupil: 0.72, smile: -0.1, bend: -0.12, nod: -0.14, hat: 1, ...arms(0.22, 0.12, 0.04), rGrip: 0, lGrip: 0 });
    add(p, 1, { lift: hop(u, 0.02, 0.16) * 0.03 });
  } else if (move === "laugh") {
    // Shaking with laughter: head thrown back, eyes squeezed shut, mittens on his round belly.
    const ha = Math.abs(Math.sin(t * 13));
    to(p, e, { smile: 1, jaw: 0.55 + 0.4 * ha, squint: 1, lid: 1, browUp: 0.4, nod: -0.22, bend: -0.08, ...arms(-0.068, -0.185, 0.11), ...aims([-0.55, -0.55, 0.25], [0, 0, -1]), rGrip: 0.1, lGrip: 0.1 });
    add(p, e, { lift: ha * 0.005, bend: Math.sin(t * 13) * 0.04, tilt: Math.sin(t * 6.5) * 0.08 });
  } else if (move === "unimpressed") {
    to(p, e, { smile: -0.3, lid: 0.5, browMad: 0.25, browSkew: 0.9, tilt: 0.14, yaw: 0.2, look: 0.5, gazeX: -0.6, ...armL(0.042, -0.205, 0.02), ...aimL([-0.25, -0.85, -0.45], [-1, 0, 0]), ...armR(0.14, -0.21, 0.03) });
  } else if (move === "playful") {
    const wink = during((t % 2.6) / 2.6, 0.5, 0.82, 0.1);
    to(p, e, { smile: 0.9, browUp: 0.4, browSkew: 0.5, wink, ...armL(0.2, 0.02 + Math.sin(t * 5) * 0.06, 0.1) });
    add(p, e, { tilt: Math.sin(t * 2.5) * 0.2, tip: Math.sin(t * 2.5) * 0.05, lift: Math.abs(Math.sin(t * 5)) * 0.006 });
  } else if (move === "sleepy") {
    const cycle = (t * 0.3) % 1, droop = smooth(0, 0.8, cycle) * (1 - smooth(0.86, 0.94, cycle)), yawn = during((t % 6.4) / 6.4, 0.55, 0.92, 0.12);
    to(p, e, { lid: 0.72, smile: 0.1, browSad: 0.3, nod: 0.1 + 0.32 * droop, look: 0.1, bend: 0.07, ...arms(0.13, -0.23, 0.02) });
    // A big yawn, his left mitten over his mouth.
    to(p, e * yawn, { jaw: 1, browUp: 0.9, lid: 1, nod: -0.12, ...armL(-0.1, 0.11, 0.15), ...aimL([-0.85, 0.35, 0.1], [0, 0, -1]), lGrip: 0.1 });
  } else if (move === "angry") {
    to(p, e, { smile: -0.75, browMad: 1, lid: 0.2, nod: 0.12, bend: 0.08, pupil: 0.85, ...arms(0.16, -0.21, 0.0), rGrip: 1, lGrip: 1 });
    add(p, e, { turn: Math.sin(t * 22) * 0.025, lift: hop((t % 2.4) / 2.4, 0.7, 0.86) * 0.015, squash: -hop((t % 2.4) / 2.4, 0.84, 0.98) * 0.05 });
  }
}

/** An action, done now and then. `holding` is what's in his mittens; `gift`: the side a present stands on, to show it off. */
function act(p: Pose, d: Doing, t: number, holding: Holding, gift: number) {
  const { move, u, env: e } = d;
  if (move === "spin") {
    const dizzy = during(u, 0.7, 1, 0.1);
    add(p, 1, { turn: smooth(0.06, 0.74, u) * Math.PI * 2 });
    to(p, e, { ...arms(0.27, 0.01, 0.03), smile: 0.95, jaw: 0.35, browUp: 0.5, look: 0 });
    to(p, dizzy, { gazeX: Math.cos(t * 9), gazeY: Math.sin(t * 9) * 0.8, jaw: 0.25, smile: 0.6 });
    add(p, dizzy, { tip: Math.sin(t * 5) * 0.08, tilt: Math.sin(t * 5 + 1) * 0.16 });
  } else if (move === "dance") {
    const beat = t * 4.2, swing = Math.sin(beat / 2);
    to(p, e, { smile: 1, squint: 0.3, browUp: 0.4, rx: 0.2, ry: 0.02 + swing * 0.12, rz: 0.09, lx: 0.2, ly: 0.02 - swing * 0.12, lz: 0.09, look: 0.6 });
    add(p, e, { tip: swing * 0.11, twist: swing * 0.3, lift: Math.abs(Math.sin(beat)) * 0.015, nod: Math.sin(beat) * 0.1, tilt: -swing * 0.14, step: 1 });
  } else if (move === "wave") {
    // Elbow out at his side, forearm up, palm to you, the mitten swinging side to side from the wrist.
    const swing = Math.sin(t * 9);
    to(p, e, { ...armL(0.14 + swing * 0.012, 0.15, 0.06), ...aimL([swing * 0.5, 1, 0.12], [0, 0, 1]), lGrip: 0.05, lFree: 1, smile: 1, browUp: 0.55, jaw: 0.25 + 0.2 * Math.max(0, Math.sin(t * 4.5)), tilt: 0.1 });
    add(p, e, { tip: -0.03 });
  } else if (move === "jump") {
    const up = hop(u, 0.22, 0.56), again = hop(u, 0.64, 0.8);
    add(p, 1, { lift: up * 0.16 + again * 0.035, squash: -0.18 * hop(u, 0.04, 0.24) + 0.12 * up - 0.14 * hop(u, 0.54, 0.68), hat: hop(u, 0.5, 0.75) });
    // (Arms up for the leap and down again gently: a flower in his mitten is swung, never flung.)
    const raise = smooth(0.16, 0.34, u) * (1 - smooth(0.5, 0.8, u));
    to(p, raise, { ...arms(0.14, 0.23, 0.03), ...(holding === "stem" ? armR(0.2, 0.12, 0.07) : {}), rGrip: 0, lGrip: 0, lFree: holding === "bunch" ? 0 : 1 });
    to(p, e, { smile: 1, jaw: 0.3 + 0.5 * up, browUp: 0.8 });
  } else if (move === "hug") {
    const open = during(u, 0.06, 0.56, 0.14), wrap = during(u, 0.52, 1, 0.12);
    if (!holding) to(p, open, { ...arms(0.2, 0.07, 0.1), rGrip: 0, lGrip: 0 });
    to(p, open, { bend: 0.18, smile: 1, browUp: 0.7, jaw: 0.35, walk: 0.03 });
    // (Empty-armed, his arms close round in front of him, as round someone, mittens meeting.)
    to(p, wrap, { ...(holding ? {} : { ...arms(-0.068, -0.015, 0.17), ...aims([-0.92, 0.05, 0.38], [0, 0, -1]), rGrip: 0.35, lGrip: 0.35 }), bx: 0, by: -0.02, bz: 0.25, bTilt: 0.04, bRoll: 0, lid: 1, squint: 1, smile: 1, browSad: 0.35, bend: -0.04 });
    add(p, wrap, { side: Math.sin(t * 2.2) * 0.06, tip: Math.sin(t * 2.2) * 0.035, tilt: Math.sin(t * 2.2) * 0.1 });
    to(p, wrap, { talk: 0 });
  } else if (move === "melt") {
    const m = during(u, 0.12, 0.8, 0.3) * smooth(0.12, 0.5, u), back = hop(u, 0.76, 0.9);
    to(p, during(u, 0, 0.8, 0.1), { smile: 0.95, lid: 0.4, browSad: 0.6, tilt: 0.12, pupil: 1.25 });
    add(p, 1, { melt: m, squash: back * 0.15, yaw: Math.sin(t * 22) * 0.2 * hop(u, 0.84, 0.97), by: 0.03 * m });
    to(p, during(u, 0.82, 1, 0.06), { smile: 1, browUp: 0.6, squint: 0.4 });
    to(p, during(u, 0.3, 0.84, 0.08), { talk: 0 });
  } else if (move === "sneeze") {
    // Ah… ah… ah-CHOO: three gasps, and the sneeze blows his head clean off. It tumbles back down onto him, crooked,
    // and he sets it straight with both mittens, a little sheepish.
    const gasp = hop(u, 0.03, 0.12) * 0.35 + hop(u, 0.12, 0.22) * 0.6 + during(u, 0.22, 0.36, 0.03), fly = hop(u, 0.36, 0.74);
    const fix = during(u, 0.74, 0.92, 0.05), crooked = smooth(0.7, 0.74, u) * (1 - smooth(0.8, 0.9, u));
    to(p, Math.min(1, gasp), { nod: -0.36, jaw: 0.75, lid: 0.8, browSad: 0.9, smile: -0.1, bend: -0.14, look: 0.3 });
    add(p, 1, { nose: during(u, 0, 0.36, 0.04), bend: hop(u, 0.355, 0.5) * 0.5, lift: hop(u, 0.36, 0.46) * 0.02, squash: -hop(u, 0.36, 0.44) * 0.08 });
    add(p, 1, { headUp: fly * 0.5, headSpin: smooth(0.36, 0.72, u) * Math.PI * 2, tilt: crooked * 0.5, headOut: crooked * 0.025 });
    to(p, during(u, 0.4, 0.72, 0.05), { browUp: 1, jaw: 0.7, pupil: 0.72, look: 0, lid: 0 });
    if (!holding) to(p, during(u, 0.44, 0.7, 0.05), { rx: 0.04, ry: 0.16 + Math.sin(t * 12) * 0.04, rz: 0.1, lx: 0.04, ly: 0.16 - Math.sin(t * 12) * 0.04, lz: 0.1 });
    to(p, fix, { ...(holding ? { ...armL(0.002, 0.165, 0.0), ...aimL([-0.2, 1, 0.15], [-1, 0, 0]) } : { ...arms(0.002, 0.165, 0.0), ...aims([-0.2, 1, 0.15], [-1, 0, 0]) }), lFree: 1 });
    to(p, during(u, 0.78, 1, 0.08), { smile: 0.75, browSad: 0.5, squint: 0.5, tilt: 0 });
  } else if (move === "sniff") {
    // The bloom held up just under his carrot nose, eyes shut, a long breath in and a happy sigh.
    const s = during(u, 0.08, 0.92, 0.16), breath = hop(u, 0.26, 0.52);
    to(p, s, { lid: 1, smile: 0.75, browUp: 0.3, look: 0.1, jaw: 0, tilt: 0, side: 0, turn: 0 });
    add(p, 1, { nose: during(u, 0.2, 0.56, 0.05), squash: breath * 0.04, jaw: hop(u, 0.58, 0.8) * 0.25, browSad: hop(u, 0.58, 0.86) * 0.5 });
    if (holding === "stem") to(p, s, { ...armR(-0.12, -0.11, 0.17), sTilt: 0.32, nod: 0.45, yaw: 0, bend: 0.05, smell: 1 });
    else if (holding === "bunch") to(p, s, { by: 0.02, bz: 0.25, bTilt: 0.05, nod: 0.4, bend: 0.08, smell: 1 });
    else to(p, s, { nod: -0.24, bend: -0.06 });
  } else if (move === "kiss") {
    const near = during(u, 0.06, 0.48, 0.14), away = during(u, 0.44, 1, 0.12);
    to(p, near, { ...armL(-0.11, 0.13, 0.14), ...aimL([-0.35, 1, 0.1], [0, 0, -1]), lGrip: 0, lFree: 1, pucker: 1, lid: 1, smile: 0, browUp: 0.3, nod: 0.06 });
    to(p, away, { ...armL(0.08, 0.07, 0.25), ...aimL([0.25, 0.35, 1], [0, 1, 0]), lGrip: 0, lFree: 1, smile: 1, wink: 1, browUp: 0.5, bend: 0.12, tilt: 0.12 });
  } else if (move === "bow") {
    // A deep bow, one arm across his middle and the other swept out behind; his hat tips off his head and he catches it… almost.
    const b = during(u, 0.08, 0.72, 0.22), slide = during(u, 0.44, 0.7, 0.1);
    to(p, b, { bend: 0.85, nod: 0.3, lid: 0.7, smile: 0.65, ...(holding ? {} : armR(-0.11, -0.11, 0.16)), ...armL(0.24, -0.05, -0.12), lFree: 1 });
    add(p, 1, { headFwd: slide * 0.04, hat: slide * 0.6 });
    to(p, slide, { lid: 0, browUp: 1, pupil: 0.72, jaw: 0.45, smile: -0.1 });
    to(p, during(u, 0.76, 1, 0.08), { smile: 0.85, browSad: 0.4, squint: 0.4 });
  } else if (move === "clap") {
    const c = 0.5 + 0.5 * Math.sin(t * 16);
    // Palms facing, meeting just short of each other, and apart again.
    if (!holding) to(p, e, { ...arms(-0.11 + 0.035 * c, -0.005, 0.19), ...aims(...PALMS_TOGETHER), rGrip: 0.05, lGrip: 0.05 });
    // (A flower in his other mitten: he pats his belly with this one.)
    else if (holding === "stem") to(p, e, { ...armL(-0.068, -0.185 + 0.02 * c, 0.11), ...aimL([-0.55, -0.5, 0.3], [0, 0, -1]), lGrip: 0.1 });
    to(p, e, { smile: 1, jaw: 0.4, browUp: 0.6, squint: 0.3 });
    add(p, e, { lift: Math.abs(Math.sin(t * 8)) * 0.01, by: Math.abs(Math.sin(t * 8)) * 0.015, tilt: Math.sin(t * 4) * 0.08 });
  } else if (move === "fallapart") {
    const hang = during(u, 0.06, 0.6, 0.1), back = during(u, 0.66, 1, 0.08);
    add(p, 1, { apart: hang * 0.1, headUp: hang * 0.2, headOut: hang * 0.1, tilt: -hang * 0.5, twist: hang * 0.7, squash: -hop(u, 0.6, 0.72) * 0.1, tip: Math.sin(t * 9) * 0.05 * hop(u, 0.6, 0.9) });
    to(p, hang, { browUp: 1, jaw: 0.65, pupil: 0.72, smile: -0.2, look: 0.2, gazeY: -0.6 });
    if (!holding) to(p, hang, { rx: 0.22, ry: 0.08 + Math.sin(t * 14) * 0.1, rz: 0.03, lx: 0.22, ly: 0.08 - Math.sin(t * 14) * 0.1, lz: 0.03, rGrip: 0, lGrip: 0 });
    to(p, back, { smile: 1, squint: 0.8, jaw: 0.45 + 0.35 * Math.abs(Math.sin(t * 13)), browUp: 0.4 });
    add(p, back, { lift: Math.abs(Math.sin(t * 13)) * 0.004 });
  } else if (move === "give") {
    const g = during(u, 0.08, 0.96, 0.22);
    if (holding) to(p, g, { bend: 0.12, walk: 0.03, smile: 0.85, browUp: 0.5, browSad: 0.55, tilt: 0.1, jaw: 0.15 });
    if (holding === "stem") to(p, g, { ...armR(0.04, -0.01, 0.27), sTilt: 0.38 });
    else if (holding === "bunch") to(p, g, { by: -0.04, bz: 0.28, bTilt: 0.35, bRoll: 0 });
    else if (gift) {
      // Ta-da: an open mitten swept out toward the present beside him, palm up, and a look from it to you.
      const right = gift < 0;
      to(p, g, { ...(right ? armR(0.17, -0.06, 0.15) : armL(0.17, -0.06, 0.15)), ...(right ? aimR([0.9, 0.15, 0.4], [0, 1, 0]) : aimL([0.9, 0.15, 0.4], [0, 1, 0])), ...(right ? { rGrip: 0 } : { lGrip: 0, lFree: 1 }), smile: 1, browUp: 0.7, jaw: 0.3, tilt: -gift * 0.12, gazeX: gift * 0.8 * hop(u, 0.15, 0.55) });
    } else to(p, g, { ...arms(-0.07, -0.04, 0.26), ...aims([-0.2, 0.1, 1], [0, 1, 0]), rGrip: 0.2, lGrip: 0.2, bend: 0.12, smile: 0.85, browUp: 0.5 });
    add(p, g, { lift: Math.abs(Math.sin(t * 3)) * 0.004 });
  }
}

/**
 * Speech, as his mouth makes it, `t` seconds in: words of a few syllables with little gaps, the mouth opening and
 * closing about five times a second, never quite the same twice; some sounds round (oo, o), some wide (ee).
 */
function speech(t: number) {
  const word = smooth(0.22, 0.42, 0.5 + 0.5 * Math.sin(t * 2.7 + Math.sin(t * 1.1) * 1.6));
  const syllable = Math.abs(Math.sin(t * 15.5 + Math.sin(t * 3.7) * 1.3));
  return {
    word,
    open: word * (0.2 + 0.8 * syllable) * (0.75 + 0.25 * Math.sin(t * 6.3) ** 2),
    round: word * Math.max(0, Math.sin(t * 4.1 + 1)) ** 3,
    wide: word * Math.max(0, Math.sin(t * 3.3 + 2.2)) ** 2,
  };
}
const TALKS: Partial<Record<Move, number>> = { wave: 1, give: 1, clap: 0.7, spin: 0.6, dance: 0.45, jump: 0.3, hug: 0.8, bow: 0.5, fallapart: 0.7, melt: 0.7 };
const VOICE: Partial<Record<Move, { talk: number; pace: number }>> = {
  happy: { talk: 1, pace: 1.15 }, sad: { talk: 0.55, pace: 0.7 }, shy: { talk: 0.45, pace: 0.85 }, love: { talk: 0.6, pace: 0.8 },
  surprised: { talk: 0, pace: 1 }, laugh: { talk: 0, pace: 1 }, unimpressed: { talk: 0.45, pace: 0.8 }, playful: { talk: 1, pace: 1.2 },
  sleepy: { talk: 0.25, pace: 0.6 }, angry: { talk: 0.9, pace: 1.35 },
};
const blink = (t: number) => {
  const phase = (t + 0.7) % 4.3, twice = Math.floor((t + 0.7) / 4.3) % 3 === 0;
  return Math.max(hop(phase, 0, 0.18), twice ? hop(phase, 0.3, 0.46) : 0);
};

/* ---------- Posing him ---------- */

const V = () => new THREE.Vector3();
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** His bottom snowball's middle in his chest's space, as he's posed now (the chest bends and lifts over it). */
function baseInChest(rig: Rig, out: THREE.Vector3) {
  return out.set(0, BASE.y, 0).sub(rig.torso.position).applyQuaternion(_q.copy(rig.torso.quaternion).invert());
}
/** His head's middle in his chest's space (wherever it is, even off his neck). */
const headInChest = (rig: Rig, out: THREE.Vector3) => out.copy(rig.head.position).add(rig.neck.position);

/** Moves `p` (his chest's space) out of a ball to `margin` beyond its surface. */
function outOfBall(p: THREE.Vector3, center: THREE.Vector3, radius: number) {
  const d = p.clone().sub(center), length = d.length();
  if (length >= radius) return false;
  p.copy(center).addScaledVector(length < 1e-5 ? new THREE.Vector3(0, 0, 1) : d.divideScalar(length), radius);
  return true;
}
/** Moves a point in his chest's space clear of his snowballs and his head, `margin` out from their surfaces. */
function clear(rig: Rig, p: THREE.Vector3, margin: number, head = true) {
  outOfBall(p, new THREE.Vector3(), CHEST.r + margin);
  outOfBall(p, baseInChest(rig, V()), BASE.r + margin);
  if (head) outOfBall(p, headInChest(rig, V()), HEAD.r + margin);
  return p;
}

/** The way a held thing's top points (his chest's space): up, tipped toward you, and to one side. */
const axisOf = (tilt: number, roll: number, out: THREE.Vector3) => out.set(0, 1, 0).applyEuler(_e.set(tilt, 0, -roll, "XYZ"));

/** Bends an arm (two twigs from its shoulder) so the wrist reaches `target`, the elbow swinging toward `pole`. */
function reach(arm: Arm, target: THREE.Vector3, pole: THREE.Vector3) {
  const shoulder = SHOULDER.clone().setX(SHOULDER.x * -arm.side);
  const d = target.clone().sub(shoulder), far = THREE.MathUtils.clamp(d.length(), 0.04, REACH);
  d.normalize();
  const a = Math.acos(THREE.MathUtils.clamp((UPPER * UPPER + far * far - FORE * FORE) / (2 * UPPER * far), -1, 1));
  const p = pole.clone().addScaledVector(d, -pole.dot(d));
  if (p.lengthSq() < 1e-6) p.set(arm.side, -0.3, 0).addScaledVector(d, -d.x * arm.side);
  p.normalize();
  const upperDir = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(p, Math.sin(a));
  const elbow = shoulder.clone().addScaledVector(upperDir, UPPER), wrist = shoulder.clone().addScaledVector(d, far);
  const foreDir = wrist.clone().sub(elbow).normalize();
  arm.upper.position.copy(shoulder); arm.upper.quaternion.setFromUnitVectors(UP, upperDir);
  arm.fore.position.copy(elbow); arm.fore.quaternion.setFromUnitVectors(UP, foreDir);
  arm.mitten.position.copy(wrist);
  return { wrist, foreDir };
}
/** The wrist an arm can reach toward `target`: within its length, from its shoulder. */
function inReach(arm: Arm, target: THREE.Vector3) {
  const shoulder = SHOULDER.clone().setX(SHOULDER.x * -arm.side), d = target.clone().sub(shoulder);
  if (d.length() > REACH - 0.004) target.copy(shoulder).addScaledVector(d.normalize(), REACH - 0.004);
  return target;
}
/** Turns a mitten so it points along `finger` with its palm facing `palm` (thumb toward his middle). */
function pointMitten(arm: Arm, finger: THREE.Vector3, palm: THREE.Vector3) {
  const y = finger.clone().normalize(), z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
  arm.mitten.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
}
/** How closed a mitten is: open and flat, or round as a fist, its thumb tucked over. */
function closeMitten(arm: Arm, grip: number) {
  const g = THREE.MathUtils.clamp(grip, 0, 1);
  arm.mittBody.scale.set(0.025 + 0.003 * g, 0.032 - 0.007 * g, 0.019 + 0.004 * g);
  arm.mittBody.position.y = MITT - 0.004 * g;
  arm.thumb.rotation.set(0.5 * g, 0, arm.side * (0.35 - 0.55 * g));
}

/**
 * Closes a mitten round a stem at `at` (his chest's space) running along `axis`: the stem passes straight through his
 * closed mitten, the thumb over the top, the mitten pointing forward across it the way his arm comes in.
 */
function graspOf(arm: Arm, at: THREE.Vector3, axis: THREE.Vector3) {
  const shoulder = SHOULDER.clone().setX(SHOULDER.x * -arm.side);
  const across = (v: THREE.Vector3) => v.addScaledVector(axis, -v.dot(axis));
  const finger = across(at.clone().sub(shoulder)).normalize().add(across(new THREE.Vector3(0, 0, 0.8))).normalize();
  // (His thumb sits on the mitten's -side x: turned so that's up the stem, it wraps over the top of his grip.)
  const x = axis.clone().multiplyScalar(-arm.side), palm = new THREE.Vector3().crossVectors(x, finger);
  return { wrist: at.clone().addScaledVector(finger, -MITT), finger, palm };
}
const GRIP_POLE = (side: number) => new THREE.Vector3(side * 0.8, -0.6, -0.1);
function grasp(arm: Arm, at: THREE.Vector3, axis: THREE.Vector3) {
  const g = graspOf(arm, at, axis);
  reach(arm, g.wrist, GRIP_POLE(arm.side));
  arm.mitten.position.copy(g.wrist);
  pointMitten(arm, g.finger, g.palm);
  closeMitten(arm, 1);
}

/** His mouth, drawn onto his head: `open` (0 shut, 1 wide), `smile` (-1..1), `wide`, `round` (an O). */
function shapeMouth(rig: Rig, open: number, smile: number, round: number) {
  const half = 0.27 + 0.06 * Math.max(0, smile) - 0.13 * round + 0.06 * open, drop = 0.03 + 0.55 * open + 0.14 * round;
  const v0 = FACE.mouthV, n = MOUTH_COLUMNS;
  const set = (mesh: THREE.Mesh, lower: (s: number) => number, upper: (s: number) => number, lift: number, width: number) => {
    const position = mesh.geometry.attributes.position as THREE.BufferAttribute, normal = mesh.geometry.attributes.normal as THREE.BufferAttribute, p = V();
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * 2 - 1, u = s * width;
      onHead(u, upper(s), lift, p); position.setXYZ(i * 2, p.x, p.y, p.z); p.normalize(); normal.setXYZ(i * 2, p.x, p.y, p.z);
      onHead(u, lower(s), lift, p); position.setXYZ(i * 2 + 1, p.x, p.y, p.z); p.normalize(); normal.setXYZ(i * 2 + 1, p.x, p.y, p.z);
    }
    position.needsUpdate = true; normal.needsUpdate = true;
  };
  // Upper lip: a gentle curve that lifts at the corners as he smiles (droops as he frowns); the lower lip drops below
  // it as he opens his mouth, most in the middle.
  const upper = (s: number) => v0 + smile * 0.11 * s * s - 0.02 * smile + round * 0.05 * (1 - s * s);
  const lower = (s: number) => upper(s) - drop * Math.pow(Math.max(0, 1 - s * s), 0.7) - 0.028 * (1 - s * s) * (1 - open);
  set(rig.mouth.mesh, lower, upper, 0.004, half);
  // The tongue: in the lower part of an open mouth.
  const show = smooth(0.12, 0.4, open);
  set(rig.mouth.tongue, s => lower(s * 0.62) + 0.006, s => lower(s * 0.62) + (upper(s * 0.62) - lower(s * 0.62)) * 0.42 * show, 0.006, half * 0.62);
  rig.mouth.tongue.visible = show > 0.02;
  rig.mouth.corners.forEach((c, k) => { const s = k ? 1 : -1; onHead(s * half * 1.04, upper(s) - 0.004, 0.012, c.position); });
}

/**
 * Sets everything from a pose. `gaze`: where his eyes turn once his head has turned as far as it will. `held`: what
 * his right mitten (and, with a bouquet, his left too) must hold, worked out from this pose alone.
 */
function apply(rig: Rig, p: Pose, t: number, holding: Holding, gaze: { x: number; y: number }, held: Held | null) {
  const melt = THREE.MathUtils.clamp(p.melt, 0, 1);
  // His whole stack squashes, stretches, leans and melts from the ground up.
  const sy = (1 + p.squash) * (1 - 0.72 * melt), sxz = (1 - p.squash * 0.5) * (1 + 0.55 * melt);
  rig.stack.scale.set(sxz, sy, sxz);
  rig.stack.rotation.set(p.lean, 0, -p.tip);
  (rig.wet.material as THREE.MeshStandardMaterial).opacity = 0.75 * smooth(0.05, 0.5, melt);
  rig.torso.position.set(0, CHEST.y + p.apart / sy, 0);
  rig.torso.rotation.set(p.bend, p.twist, -p.side, "YXZ");
  // His head keeps its round face while the snow under it slumps; melting, it softens a little too.
  rig.head.scale.set((1 + 0.18 * melt) / sxz, (1 - 0.4 * melt) / sy, (1 + 0.18 * melt) / sxz);
  rig.head.position.set(p.headOut, p.headUp, p.headFwd);
  rig.head.quaternion.setFromEuler(_e.set(p.nod + p.headSpin, p.yaw, p.tilt, "YXZ"));
  rig.hat.position.set(0, p.hat * 0.05, p.hat * 0.012);
  rig.hat.rotation.set(-0.12 - p.hat * 0.35, 0, -0.16 + p.hat * 0.2);
  // His scarf's tails swing with him.
  rig.tails.rotation.set(Math.sin(t * 1.6) * 0.04 - p.bend * 0.4 + p.lift * 1.5, 0, Math.sin(t * 1.2) * 0.05 + p.tip * 0.8 + p.twist * 0.3);
  // His face.
  for (const eye of rig.eyes) {
    const shut = THREE.MathUtils.clamp(Math.max(p.lid, eye.side < 0 ? p.wink : 0), 0, 1), squint = THREE.MathUtils.clamp(p.squint, 0, 1);
    faceOut(eye.at, onHead(eye.side * FACE.eyeU + THREE.MathUtils.clamp(gaze.x, -1, 1) * 0.06, FACE.eyeV + THREE.MathUtils.clamp(gaze.y, -1, 1) * 0.05, 0));
    // Lids droop part way (sleepy, sad, dreamy); fully shut, the coal flattens into a curved line instead: bowed up (∩)
    // as he beams or laughs, bowed down (∪) as he blinks or dozes.
    const closed = smooth(0.62, 0.9, shut), size = THREE.MathUtils.clamp(p.pupil, 0.6, 1.4);
    eye.coal.scale.set(size, size * (1 - 0.92 * closed), size);
    eye.coal.visible = closed < 0.98;
    // (Shut, the arc is the eye: the lid tucks back out of its way.)
    eye.upper.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.2, 0.3, Math.min(shut, 0.75) / 0.75), -1.2, closed);
    eye.lower.rotation.x = THREE.MathUtils.lerp(1.25, -0.25, squint * (1 - closed));
    eye.shut.visible = closed > 0.02;
    eye.shut.scale.setScalar(Math.max(0.001, closed));
    eye.shut.rotation.z = squint > 0.45 ? 0 : Math.PI;
    eye.shut.position.y = squint > 0.45 ? -0.006 : 0.006;
    // Brows: up for surprise, inner ends up for sad, down for cross; his left one cocked when he's doubtful.
    const skew = eye.side > 0 ? p.browSkew : -p.browSkew * 0.3;
    faceOut(eye.brow, onHead(eye.side * (FACE.eyeU + 0.02), FACE.browV + 0.07 * p.browUp + 0.07 * skew - 0.05 * p.browMad, 0.01));
    eye.brow.rotateZ(eye.side * (-0.12 - 0.42 * p.browSad + 0.45 * p.browMad));
  }
  rig.nose.rotation.z = Math.sin(t * 19) * 0.08 * p.nose;
  const talk = THREE.MathUtils.clamp(p.talk, 0, 1), say = talk > 0.001 ? speech(t * p.pace) : null;
  const round = THREE.MathUtils.clamp(p.pucker + (say ? talk * say.round * 0.4 : 0), 0, 1);
  const open = THREE.MathUtils.clamp(p.jaw + (say ? talk * say.open : 0), 0, 1);
  shapeMouth(rig, open, THREE.MathUtils.clamp(p.smile + (say ? talk * (say.wide * 0.15 - say.round * 0.1) : 0), -1, 1), round);

  // Arms. Each wrist goes where the pose puts it, clear of his snow; a mitten holding something closes round it.
  for (const arm of rig.arms) {
    const right = arm.side < 0, shoulder = SHOULDER.clone().setX(SHOULDER.x * -arm.side);
    const target = new THREE.Vector3(shoulder.x + arm.side * (right ? p.rx : p.lx), shoulder.y + (right ? p.ry : p.ly), shoulder.z + (right ? p.rz : p.lz));
    const free = () => {
      const { foreDir } = reach(arm, inReach(arm, clear(rig, target.clone(), 0.035)), new THREE.Vector3(arm.side * (0.3 + smooth(-0.05, 0.12, target.y - shoulder.y)), -1, -0.4));
      // Following the arm (palm in toward him), or pointed as the gesture says.
      const palm = new THREE.Vector3(-arm.side, 0, 0.3);
      const finger = foreDir.clone(), aim = THREE.MathUtils.clamp(right ? p.rAim : p.lAim, 0, 1);
      if (aim > 0.001) {
        const f = new THREE.Vector3(arm.side * (right ? p.rFx : p.lFx), right ? p.rFy : p.lFy, right ? p.rFz : p.lFz).normalize();
        const n = new THREE.Vector3(arm.side * (right ? p.rPx : p.lPx), right ? p.rPy : p.lPy, right ? p.rPz : p.lPz);
        finger.lerp(f, aim).normalize(); palm.lerp(n, aim);
      }
      if (Math.abs(palm.clone().normalize().dot(finger)) > 0.97) palm.set(0, 0, 1);
      pointMitten(arm, finger, palm);
      closeMitten(arm, right ? p.rGrip : p.lGrip);
    };
    const letGo = THREE.MathUtils.clamp(p.lFree, 0, 1);
    if (held && right) grasp(arm, held.right, held.axis);
    else if (held && holding === "bunch" && letGo < 0.001) grasp(arm, held.left!, held.axis);
    else if (held && holding === "bunch") {
      // Part way between holding on and its own gesture: wrist, turn and grip all eased between the two.
      const g = graspOf(arm, held.left!, held.axis);
      free();
      const freeTurn = arm.mitten.quaternion.clone(), freeWrist = arm.mitten.position.clone();
      pointMitten(arm, g.finger, g.palm);
      const holdTurn = arm.mitten.quaternion.clone(), wrist = g.wrist.clone().lerp(freeWrist, letGo);
      reach(arm, wrist, GRIP_POLE(arm.side).lerp(new THREE.Vector3(arm.side * 0.4, -1, -0.4), letGo));
      arm.mitten.quaternion.copy(holdTurn).slerp(freeTurn, letGo);
      closeMitten(arm, THREE.MathUtils.lerp(1, p.lGrip, letGo));
    } else free();
  }
}

/** What his mittens hold this frame (his chest's space): where each closes round the stem(s), and which way it points. */
type Held = { at: THREE.Vector3; right: THREE.Vector3; left?: THREE.Vector3; axis: THREE.Vector3 };
/** A held thing's own measurements: its bloom (or bouquet's crown) center and radius above the grip, and its foot below. */
type Shape = { bloom: number; radius: number; foot: number };

/**
 * Where he holds what he holds, from this frame's pose alone (nothing carried over, so it can't jitter): the stem's grip
 * (or a bouquet's ribbon) where the pose says, then moved just far enough that the bloom, the stem and its foot stay
 * clear of his snowballs and his face, and within reach of his arms. (His carrot nose may dip into a bloom he's smelling.)
 */
function solveHeld(rig: Rig, p: Pose, holding: Holding, shape: Shape): Held | null {
  if (!holding) return null;
  const axis = holding === "stem" ? axisOf(p.sTilt, p.side - 0.1, V()) : axisOf(p.bTilt, p.bRoll, V());
  const right = rig.arms[0], left = rig.arms[1];
  const rShoulder = SHOULDER.clone();
  const grip = holding === "stem"
    ? new THREE.Vector3(rShoulder.x - (p.rx), rShoulder.y + p.ry, rShoulder.z + p.rz)
    : new THREE.Vector3(p.bx, p.by, p.bz);
  const hands = holding === "bunch" ? { right: 0.012, left: 0.06 } : { right: 0, left: 0 };
  const chest = new THREE.Vector3(), base = baseInChest(rig, V()), head = headInChest(rig, V());
  const along = (s: number) => grip.clone().addScaledVector(axis, s);
  for (let k = 0; k < 4; k++) {
    // The bloom (or crown) clear of his head and chest; the stem and its foot clear of his snowballs.
    const push = new THREE.Vector3();
    const keep = (point: THREE.Vector3, center: THREE.Vector3, radius: number) => {
      const d = point.clone().sub(center), length = d.length();
      if (length < radius) push.addScaledVector(length < 1e-5 ? new THREE.Vector3(0, 0, 1) : d.divideScalar(length), radius - length);
    };
    const bloom = along(shape.bloom);
    keep(bloom, head, HEAD.r + shape.radius + 0.004);
    keep(bloom, chest, CHEST.r + shape.radius * 0.9);
    for (const s of [shape.foot, shape.foot * 0.5, 0, shape.bloom * 0.5]) { const q = along(s); keep(q, chest, CHEST.r + 0.014); keep(q, base, BASE.r + 0.014); }
    grip.add(push);
    // Both mittens within reach (a bouquet comes back toward him a little if they'd have to stretch too far).
    for (const [arm, off] of [[right, hands.right], ...(holding === "bunch" ? [[left, hands.left] as const] : [])] as [Arm, number][]) {
      const shoulder = SHOULDER.clone().setX(SHOULDER.x * -arm.side), at = along(-off), d = at.clone().sub(shoulder);
      const over = d.length() + MITT * 0.6 - REACH;
      if (over > 0) grip.addScaledVector(d.normalize(), -over);
    }
    if (push.lengthSq() < 1e-8) break;
  }
  return { at: grip.clone(), right: along(-hands.right), left: holding === "bunch" ? along(-hands.left) : undefined, axis };
}

/* ---------- His personal flurry ---------- */

function flurryCloud() {
  const group = new THREE.Group(), cloud = new THREE.Group();
  const puff = new THREE.MeshStandardMaterial({ color: "#f6f9fd", roughness: 1, metalness: 0, emissive: "#8fa3c4", emissiveIntensity: 0.12 });
  const ball = new THREE.SphereGeometry(1, 16, 12);
  for (const [x, y, z, r] of [[0, 0, 0, 0.09], [-0.1, -0.012, 0.01, 0.068], [0.105, -0.014, -0.01, 0.072], [0.045, 0.028, 0.03, 0.064], [-0.045, 0.026, -0.03, 0.062], [-0.17, -0.03, 0, 0.04], [0.18, -0.03, 0.01, 0.044]]) {
    const mesh = new THREE.Mesh(ball, puff);
    mesh.position.set(x, y, z); mesh.scale.set(r, r * 0.78, r * 0.9); mesh.castShadow = true;
    cloud.add(mesh);
  }
  const count = 46, positions = new Float32Array(count * 3), geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const sprite = paint(48, (g, size) => {
    const c = size / 2, flake = g.createRadialGradient(c, c, 0, c, c, c);
    flake.addColorStop(0, "rgba(255,255,255,1)"); flake.addColorStop(0.5, "rgba(255,255,255,0.95)");
    flake.addColorStop(0.68, "rgba(130,150,185,0.4)"); flake.addColorStop(1, "rgba(130,150,185,0)");
    g.fillStyle = flake; g.fillRect(0, 0, size, size);
  });
  const material = new THREE.PointsMaterial({ map: sprite, size: 0.03, transparent: true, depthWrite: false, opacity: 0.95 });
  material.userData.own = true;
  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  group.add(cloud, flakes);
  const seeds = Array.from({ length: count }, (_, i) => ({ a: i * 2.399, r: 0.03 + ((i * 0.618) % 1) * 0.18, speed: 0.16 + ((i * 0.377) % 1) * 0.12, phase: (i * 0.731) % 1 }));
  return {
    object: group,
    update(t: number, x: number, z: number, top: number, fall: number) {
      cloud.position.set(x, top + Math.sin(t * 1.1) * 0.012, z);
      cloud.rotation.y = Math.sin(t * 0.3) * 0.2;
      seeds.forEach((s, i) => {
        const k = (t * s.speed / Math.max(fall, 0.1) + s.phase) % 1;
        positions.set([x + Math.cos(s.a) * s.r + Math.sin(t * 1.4 + i) * 0.012, top - 0.04 - k * fall, z + Math.sin(s.a) * s.r * 0.7], i * 3);
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

/* ---------- The cast ---------- */

type Beat = { move: Move; from: number; to: number };
const GAP = 1.5, ENTRY = 0.16, ENTRY_TIME = 1.4;
const VIEWER = new THREE.Vector3(0, 0.5, 6);
/** A held flower's size (one stem from arrangements.heldFlower, about 0.66 tall: its bloom a little smaller than his head) and where he holds it. */
const STEM_SIZE = 0.32, STEM_GRIP = 0.24;

/** A held thing's measurements (its own space, origin at the grip), for keeping it clear of him. */
function shapeOf(thing: THREE.Object3D, grip: number): Shape {
  thing.updateMatrixWorld(true);
  const toOwn = new THREE.Matrix4().copy(thing.matrixWorld).invert(), m = new THREE.Matrix4(), v = V(), all: THREE.Vector3[] = [];
  thing.traverse(o => {
    const mesh = o as THREE.Mesh, position = mesh.isMesh ? mesh.geometry.attributes.position : null;
    if (!position) return;
    m.multiplyMatrices(toOwn, mesh.matrixWorld);
    const step = Math.max(1, Math.floor(position.count / 400));
    for (let i = 0; i < position.count; i += step) all.push(v.fromBufferAttribute(position, i).applyMatrix4(m).clone());
  });
  if (!all.length) return { bloom: 0.1, radius: 0.04, foot: -0.05 };
  const top = Math.max(...all.map(q => q.y)), bottom = Math.min(...all.map(q => q.y)), height = top - bottom;
  // The bloom: the top third of it, as wide as it spreads there.
  const upper = all.filter(q => q.y > top - height * 0.33);
  const radius = Math.max(0.02, Math.max(...upper.map(q => Math.hypot(q.x, q.z))) * 0.92);
  return { bloom: top - grip - Math.min(radius, height * 0.3), radius, foot: bottom - grip };
}

/**
 * The snowman, standing on his drift of snow at the origin, facing the viewer (turned by `facing`). Built at once (he
 * needs no file to load), so `onReady` is called straight away.
 *
 * He shuffles in, then loops: with a flower he smells it and holds it out to you (with a bouquet, he also gives it a
 * squeeze); with empty mittens he waves and claps, or, beside a Christmas present (`gift`: the side it's on, -1 his
 * right, 1 his left), shows it off. Moves asked for replace that routine, in the order said, and a feeling shows the
 * whole time. `knit`: his hat, scarf and mittens' colors.
 */
export function snowmanCast(cast: {
  flower?: THREE.Object3D | null; bunch?: { object: THREE.Object3D; height: number; tie: number; animate?: (t: number) => void } | null;
  moves?: Move[]; facing?: number; flurry?: boolean; knit?: Knit; gift?: number;
  friend?: () => THREE.Object3D | null | undefined; watch?: () => THREE.Object3D | null | undefined;
}, onReady?: () => void, motion = true): Critter {
  const group = new THREE.Group();
  const { rig, drift, wet, solids } = build(cast.knit ?? DEFAULT_KNIT);
  group.add(drift, wet, rig.body);
  group.userData.solids = solids;
  const facing = cast.facing ?? 0, gift = cast.gift ?? 0;
  const holding: Holding = cast.bunch ? "bunch" : cast.flower ? "stem" : null;
  // What he holds lives in the group (not on his snow), so melting and squashing never flatten it.
  const stem = new THREE.Group(), carried = new THREE.Group();
  let shape: Shape = { bloom: 0.1, radius: 0.04, foot: -0.05 };
  if (cast.flower) {
    cast.flower.scale.setScalar(STEM_SIZE); cast.flower.position.set(0, -STEM_GRIP * STEM_SIZE, 0);
    stem.add(cast.flower); group.add(stem);
    shape = shapeOf(stem, 0);
  }
  if (cast.bunch) {
    // Held by its stems, just under its ribbon.
    cast.bunch.object.position.y = -cast.bunch.tie;
    carried.add(cast.bunch.object); group.add(carried);
    const s = shapeOf(carried, 0);
    shape = { bloom: s.bloom, radius: s.radius, foot: -cast.bunch.tie };
  }
  group.userData.held = cast.flower ? stem : cast.bunch ? carried : null;
  const flurry = cast.flurry ? flurryCloud() : null;
  if (flurry) group.add(flurry.object);

  const asked = cast.moves ?? [], feeling = [...asked].reverse().find(m => feelings.includes(m));
  const actions = asked.filter((m, i) => !feelings.includes(m) && asked.indexOf(m) === i);
  const routine: Move[] = actions.length ? actions
    : holding === "bunch" ? ["sniff", "give", "hug"] : holding === "stem" ? ["sniff", "give"]
    : feeling ? [] : gift ? ["wave", "give", "clap"] : ["wave", "clap"];
  const beats: Beat[] = [];
  let length = 0;
  for (const move of routine) { const time = MOVE_TIME[move] ?? 4; beats.push({ move, from: length, to: length + time }); length += time + GAP; }
  const shown = beats.find(b => b.move === "give") ?? beats[0];
  const still = ENTRY_TIME + 0.6 + (shown ? (shown.from + shown.to) / 2 : 1);

  const pose = { ...REST }, gaze = { x: 0, y: 0 };
  const target = V(), other = V(), seen = V(), top = V(), foot = V(), worldQ = new THREE.Quaternion(), groupQ = new THREE.Quaternion(), axis = V();
  let born = -1;

  const frame = (e: number, t = e) => {
    const p = pose;
    Object.assign(p, REST);
    add(p, 1, { squash: Math.sin(t * 1.7) * 0.01, tip: Math.sin(t * 0.8) * 0.01, tilt: Math.sin(t * 0.6) * 0.03, ry: Math.sin(t * 1.7) * 0.006, ly: Math.sin(t * 1.7 + 0.5) * 0.006, lid: blink(t) });
    // A flower in his right mitten is held up in front of him, beside his face.
    if (holding === "stem") to(p, 1, { ...armR(0.06, -0.06, 0.15) });
    const arriving = 1 - smooth(0, ENTRY_TIME, e);
    add(p, 1, { walk: -ENTRY * arriving });
    add(p, during(e, 0, ENTRY_TIME + 0.2, 0.25), { step: 1, tip: Math.sin(t * 8.4) * 0.06, lift: Math.abs(Math.sin(t * 8.4)) * 0.006 });
    const felt = feeling ? { u: feeling === "surprised" ? Math.min(1, (e % 7) / MOVE_TIME.surprised!) : (e % MOVE_TIME[feeling]!) / MOVE_TIME[feeling]!, env: smooth(0, 0.6, e) } : null;
    if (feeling && felt) feel(p, feeling, feeling === "surprised" ? during(felt.u, 0, 1, 0.15) : felt.env, t, felt.u);
    const at = length ? (e - ENTRY_TIME - 0.6) % length : -1;
    let doing: Doing | null = null;
    for (const b of beats) if (e > ENTRY_TIME + 0.6 && at >= b.from && at < b.to) { const u = (at - b.from) / (b.to - b.from); doing = { move: b.move, u, env: during(u, 0, 1, 0.14) }; }
    const voice = feeling ? VOICE[feeling] ?? { talk: 1, pace: 1 } : { talk: 1, pace: 1 };
    p.pace = voice.pace;
    p.talk = during((e % 5.6) / 5.6, 0.05, 0.66, 0.06) * voice.talk * smooth(0.3, 0.9, e);
    if (doing) p.talk += ((TALKS[doing.move] ?? 0) * voice.talk - p.talk) * doing.env;
    if (doing) act(p, doing, t, holding, gift);
    // Quiet while his nose is in a flower.
    p.talk *= 1 - THREE.MathUtils.clamp(p.smell, 0, 1);
    if (p.talk > 0.01) {
      const say = speech(t * p.pace);
      add(p, p.talk, { nod: say.open * 0.03 - 0.01, browUp: 0.3 * Math.max(0, Math.sin(t * 1.3 * p.pace)) ** 4 * say.word });
    }

    // Where he looks: at you; now and then at what he's holding, at a friend beside him, or after whatever flutters by.
    rig.body.position.set(Math.sin(facing) * p.walk, p.lift, Math.cos(facing) * p.walk);
    rig.body.rotation.y = facing + p.turn;
    group.updateWorldMatrix(true, true);
    rig.body.getWorldPosition(target).add(VIEWER);
    const idle = doing ? 0 : 1;
    if (holding) {
      const glance = during((e % 7.5) / 7.5, 0.62, 0.86, 0.08) * idle;
      (holding === "stem" ? stem : carried).getWorldPosition(other).y += 0.1 * group.getWorldScale(seen).y;
      target.lerp(other, glance);
      if (glance > 0.3) to(p, glance, { browUp: 0.5, smile: 0.8 });
    }
    const friend = cast.friend?.();
    if (friend) { friend.getWorldPosition(other).y += 0.5; target.lerp(other, during((e % 9) / 9, 0.3, 0.6, 0.08) * idle); }
    const flutter = cast.watch?.();
    if (flutter) {
      const follow = during((e % 8) / 8, 0.08, 0.5, 0.1) * idle;
      target.lerp(flutter.getWorldPosition(other), follow);
      to(p, follow, { browUp: 0.7, smile: 0.85, jaw: 0.2 });
    }
    // His head turns most of the way to what he's looking at, and his eyes go the rest.
    apply(rig, p, t, holding, gaze, null);
    group.updateWorldMatrix(true, true);
    rig.torso.worldToLocal(seen.copy(target)).sub(headInChest(rig, V()));
    const yaw = THREE.MathUtils.clamp(Math.atan2(seen.x, seen.z), -1.1, 1.1), pitch = THREE.MathUtils.clamp(-Math.atan2(seen.y, Math.hypot(seen.x, seen.z)), -0.5, 0.6);
    const look = THREE.MathUtils.clamp(p.look, 0, 1);
    gaze.x = p.gazeX + yaw * 0.3 * look * 2.2;
    gaze.y = p.gazeY - pitch * 0.3 * look * 2.2;
    p.yaw += yaw * look * 0.7; p.nod += pitch * look * 0.7;
    const held = solveHeld(rig, p, holding, shape);
    apply(rig, p, t, holding, gaze, held);
    group.updateWorldMatrix(true, true);

    // What he holds sits in his right mitten, pointing the way it was asked to (it moves with his chest).
    const thing = cast.flower ? stem : cast.bunch ? carried : null;
    if (thing && held) {
      group.getWorldQuaternion(groupQ).invert();
      rig.torso.getWorldQuaternion(worldQ);
      group.worldToLocal(rig.torso.localToWorld(thing.position.copy(held.at)));
      thing.quaternion.copy(groupQ).multiply(worldQ).multiply(new THREE.Quaternion().setFromUnitVectors(UP, axis.copy(held.axis)));
      cast.bunch?.animate?.(t);
    }
    if (flurry) {
      group.worldToLocal(rig.head.localToWorld(top.set(0, 0.17, 0)));
      group.worldToLocal(rig.body.getWorldPosition(foot));
      const high = Math.max(top.y, foot.y + SNOWMAN_HEIGHT * 0.6) + 0.22;
      flurry.update(t, top.x, top.z, high, high - foot.y);
    }
  };

  frame(motion ? 0 : still);
  queueMicrotask(() => onReady?.());
  const update = (t: number) => {
    if (born < 0) born = t;
    if (motion) frame(t - born, t); else frame(still);
  };
  return { object: group, update };
}
