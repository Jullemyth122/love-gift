// Flower heads for every kind the prompt reader knows, plus the textures their settings need.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FlowerForm, FlowerKind, Sky, Tone } from "@/lib/flower-spec";
import { leafletGeometry, paint, PEONY_HEART, peonyHeadGeometry, petalGeometry, random, roseHeadGeometry, softDisc } from "./flora";
import { dandelionHead } from "./dandelion";
import { isMythicForm, MYTHIC_FORM_SCALE, MYTHIC_STEM_WEIGHT, mythicFlowerHead } from "./mythic-heads";

/* ---------- Textures ---------- */

/** A tiling normal map of soft, interfering ripples for water. */
export function waterNormal() {
  const size = 256, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!, image = g.createImageData(size, size);
  const k = (Math.PI * 2) / size;
  const height = (x: number, y: number) =>
    Math.sin(x * k * 3 + Math.sin(y * k * 2) * 1.5) + Math.sin(y * k * 4 + x * k) * 0.7 + Math.sin((x + y) * k * 7) * 0.25;
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    n.set(-(height(x + 1, y) - height(x - 1, y)), -(height(x, y + 1) - height(x, y - 1)), 2).normalize();
    const i = (y * size + x) * 4;
    image.data[i] = (n.x * 0.5 + 0.5) * 255; image.data[i + 1] = (n.y * 0.5 + 0.5) * 255; image.data[i + 2] = (n.z * 0.5 + 0.5) * 255; image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** A waxy lily pad with veins radiating from its center. */
export function lilyPadTexture() {
  const rnd = random(23);
  return paint(256, (g, s) => {
    const body = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    body.addColorStop(0, "#628d40"); body.addColorStop(0.82, "#3e6a33"); body.addColorStop(1, "#7d913c");
    g.fillStyle = body; g.fillRect(0, 0, s, s);
    g.strokeStyle = "#a3c47f50"; g.lineWidth = 1.5;
    for (let a = 0; a < 26; a++) {
      const angle = (a / 26) * Math.PI * 2;
      g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(angle) * s * 0.5, s / 2 + Math.sin(angle) * s * 0.5); g.stroke();
    }
    for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() > 0.5 ? "#ffffff0c" : "#0000000f"; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
  });
}

/** A sunflower's seed head: ~2,600 florets on the golden-angle spiral. Closed and near-black at the heart,
 *  purple-brown through the middle, open and golden with pollen at the rim. Paired with a relief map. */
function florets(g: CanvasRenderingContext2D, size: number, relief: boolean, palette: "sunflower" | "daisy") {
  const rnd = random(palette === "sunflower" ? 41 : 43), c = size / 2, n = palette === "sunflower" ? 2600 : 900;
  g.fillStyle = relief ? "#000000" : palette === "sunflower" ? "#140a04" : "#b8860b";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt(i / n), r = t * c * 0.98, a = i * 2.39996;
    const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, dot = (palette === "sunflower" ? 3.2 : 5.4) * (0.75 + t * 0.5);
    if (relief) {
      const bump = g.createRadialGradient(x - dot * 0.3, y - dot * 0.3, 0, x, y, dot);
      bump.addColorStop(0, "#ffffff"); bump.addColorStop(1, "#000000");
      g.fillStyle = bump; g.beginPath(); g.arc(x, y, dot, 0, Math.PI * 2); g.fill();
      continue;
    }
    let base: string;
    if (palette === "daisy") base = t < 0.35 ? "#d9a514" : t < 0.8 ? "#f2bf1d" : "#ffd84a";
    else base = t < 0.22 ? "#2c3214" : t < 0.7 ? (rnd() > 0.5 ? "#2a1408" : "#3a1c0c") : t < 0.84 ? "#6b3a12" : "#c98a12";
    const shade = g.createRadialGradient(x - dot * 0.35, y - dot * 0.35, 0, x, y, dot);
    shade.addColorStop(0, palette === "sunflower" && t < 0.84 ? "#6a4a2c" : "#fff2b0"); shade.addColorStop(0.45, base); shade.addColorStop(1, "#0a0502");
    g.fillStyle = shade; g.beginPath(); g.arc(x, y, dot, 0, Math.PI * 2); g.fill();
    // Open florets at the rim carry tiny golden pollen grains.
    if (palette === "sunflower" && t > 0.8 && rnd() > 0.35) { g.fillStyle = "#ffd447"; g.fillRect(x + (rnd() - 0.5) * dot, y + (rnd() - 0.5) * dot, 1.6, 1.6); }
  }
}

export function seedHeadTexture() { return paint(1024, (g, s) => florets(g, s, false, "sunflower")); }
export function seedHeadRelief() { return paint(1024, (g, s) => florets(g, s, true, "sunflower"), false); }
export function daisyDiscTexture() { return paint(512, (g, s) => florets(g, s, false, "daisy")); }
export function daisyDiscRelief() { return paint(512, (g, s) => florets(g, s, true, "daisy"), false); }

/**
 * A floating heart: light pink at the center deepening to `color` at the edge, with a soft white glow around it, so
 * it reads against any sky (a red sunset, pale day, or night).
 */
export function heartSprite(color: string) {
  return paint(128, (g, s) => {
    const heart = () => {
      g.beginPath();
      g.moveTo(s / 2, s * 0.84);
      g.bezierCurveTo(s * 0.06, s * 0.56, s * 0.1, s * 0.14, s / 2, s * 0.32);
      g.bezierCurveTo(s * 0.9, s * 0.14, s * 0.94, s * 0.56, s / 2, s * 0.84);
    };
    g.shadowColor = "rgba(255, 255, 255, 0.95)"; g.shadowBlur = 14;
    g.fillStyle = "#ffffff"; heart(); g.fill();
    g.shadowBlur = 0;
    const fill = g.createRadialGradient(s * 0.4, s * 0.38, s * 0.02, s / 2, s * 0.5, s * 0.42);
    fill.addColorStop(0, "#ffd3de"); fill.addColorStop(0.45, "#ff7f9f"); fill.addColorStop(1, color);
    g.save(); g.translate(s / 2, s / 2); g.scale(0.9, 0.9); g.translate(-s / 2, -s / 2);
    g.fillStyle = fill; heart(); g.fill();
    g.restore();
  });
}

/* ---------- Heads ---------- */

export type HeadPart = "petal" | "green" | "stem" | "bark" | "pod" | "stamen" | "anther" | "disc" | "center"
  | "dandelionCore" | "achene" | "beak" | "pappusRays" | "pappus";
export type FlowerHead = { part: HeadPart; geometry: THREE.BufferGeometry }[];

/** Brings parts to one attribute layout so they can be merged into a single draw call (and records per-petal ranges). */
function unify(geometries: THREE.BufferGeometry[]) {
  const ranges: { start: number; count: number }[] = [];
  let cursor = 0;
  const ready = geometries.map(geometry => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const count = flat.attributes.position.count;
    if (!flat.attributes.uv) flat.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(count * 2).fill(0.5), 2));
    if (!flat.attributes.color) flat.setAttribute("color", new THREE.Float32BufferAttribute(new Array(count * 3).fill(1), 3));
    if (!flat.attributes.normal) flat.computeVertexNormals();
    ranges.push({ start: cursor, count });
    cursor += count;
    return flat;
  });
  const merged = mergeGeometries(ready)!;
  merged.userData.petalRanges = ranges;
  geometries.forEach(g => g.dispose()); ready.forEach(g => g.dispose());
  return merged;
}

const ring = (count: number, make: (k: number) => THREE.BufferGeometry) => Array.from({ length: count }, (_, k) => make(k));

function domedDisc(radius: number, height: number) {
  const g = new THREE.CircleGeometry(radius, 72, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)) / radius;
    p.setY(i, height * Math.pow(Math.max(0, 1 - r * r), 0.7));
  }
  g.computeVertexNormals();
  return g;
}

/** A heart-shaped, serrated leaf with a petiole stalk and a folded midrib: sunflower foliage. */
export function heartLeafGeometry(length = 0.58, width = 0.48) {
  const su = 12, sv = 20, pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const petioleLen = 0.16;
  for (let j = 0; j <= sv; j++) {
    const v = j / sv;
    const teeth = 0.055 * ((v * 15) % 1) * THREE.MathUtils.smoothstep(v, 0.08, 0.22) * (1 - 0.45 * v);
    // Cordate (heart-shaped) outline: broad basal lobes near v = 0.14 tapering to an acuminate point at v = 1.
    const env = Math.pow(Math.sin(Math.PI * (0.03 + 0.97 * v)), 0.62) * (1 + 0.42 * Math.exp(-(((v - 0.14) / 0.13) ** 2))) * (1 - 0.32 * v * v);
    const half = width * 0.5 * env * (1 + teeth);
    for (let i = 0; i <= su; i++) {
      const u = i / su, s = u * 2 - 1, edge = Math.abs(s), x = s * half;
      // Basal lobes dip back on either side of the petiole junction to form the heart notch.
      const notch = -0.048 * Math.sin(edge * Math.PI) * Math.pow(Math.max(0, 1 - v / 0.26), 1.6);
      const y = petioleLen + length * (v * 0.88) + notch;
      // The blade bends outward (-z) from the petiole so when pitched out at ~45°, the blade spreads horizontally and droops at the tip.
      const arch = -length * (0.42 * v + 0.26 * v * v) + 0.14 * Math.abs(x) + 0.012 * Math.sin(v * 8) * edge;
      pos.push(x, y, arch);
      uv.push(u, v);
      const shade = 0.88 + 0.12 * THREE.MathUtils.smoothstep(v, 0, 0.5);
      color.push(shade, shade, shade);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const blade = new THREE.BufferGeometry();
  blade.setIndex(index);
  blade.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  blade.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  blade.computeVertexNormals();

  // Petiole stalk from the stem node (0, 0, 0) up into the heart notch and continuing as a raised midrib underneath.
  const petioleCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, -0.01, 0),
    new THREE.Vector3(0, petioleLen * 0.65, 0.008),
    new THREE.Vector3(0, petioleLen + length * 0.35, -length * 0.17 + 0.006),
  );
  const petiole = new THREE.TubeGeometry(petioleCurve, 8, 0.01, 5);
  return unify([blade, petiole]);
}

function sepals(count: number, length: number, radius: number) {
  const rnd = random(count * 7);
  return unify([
    ...ring(count, k => {
      const s = leafletGeometry(length, length * 0.25, 0.1, 0.4);
      s.rotateX(2.1 + rnd() * 0.3); s.translate(0, -0.02, radius); s.rotateY((k / count) * Math.PI * 2);
      return s;
    }),
    new THREE.SphereGeometry(0.055, 14, 10).scale(1, 1.25, 1).translate(0, -0.06, 0),
  ]);
}

/**
 * A closed bud facing +y, as it grows on a branching stem: a round green calyx whose sepals wrap up around it, with
 * a sliver of the flower's color showing at the tip, about to open.
 */
export function budGeometry(seed = 3): FlowerHead {
  const rnd = random(seed);
  const calyx = new THREE.SphereGeometry(0.062, 16, 12).scale(1, 1.15, 1).translate(0, 0.055, 0);
  const wrap = ring(6, k => {
    const s = leafletGeometry(0.13, 0.055, 0.12, 0.05);
    s.rotateX(-0.28 - rnd() * 0.12); s.translate(0, 0.01, 0.05); s.rotateY((k / 6) * Math.PI * 2 + rnd() * 0.2);
    return s;
  });
  const neck = new THREE.CylinderGeometry(0.018, 0.012, 0.05, 8).translate(0, 0.0, 0);
  const tip = new THREE.SphereGeometry(0.046, 14, 10).scale(1, 1.55, 1).translate(0, 0.12, 0);
  return [{ part: "petal", geometry: unify([tip]) }, { part: "green", geometry: unify([calyx, neck, ...wrap]) }];
}

/** A ring of curving stamens; `segments` and `sides` set how finely each is drawn (tiny blossoms need very little). */
function filaments(count: number, from: number, length: number, spread: number, width: number, seed: number, segments = 6, sides = 4) {
  const rnd = random(seed);
  return unify(ring(count, k => {
    const a = (k / count) * Math.PI * 2 + rnd() * 0.3, reach = spread * (0.8 + rnd() * 0.4);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.sin(a) * from, 0, Math.cos(a) * from),
      new THREE.Vector3(Math.sin(a) * (from + reach * 0.3), length * 0.6, Math.cos(a) * (from + reach * 0.3)),
      new THREE.Vector3(Math.sin(a) * (from + reach), length, Math.cos(a) * (from + reach)),
    );
    return new THREE.TubeGeometry(curve, segments, width, sides);
  }));
}

/* ---------- Forms: flowers with a head of their own on another kind's stem ---------- */

/**
 * How stout a flower's stem is, against a rose's: delicate flowers (blossom clusters, orchids, poppies, spikes) stand on
 * slender stems and heavy ones (sunflowers, lotuses) on thick ones, so a tiny blossom never sits on a sunflower's stalk.
 */
export function stemWeight(kind: FlowerKind, form?: FlowerForm) {
  if (form) return ({ blossom: 0.45, twig: 0.5, spike: 0.6, orchid: 0.5, poppy: 0.55, carnation: 0.6, daffodil: 0.65, hibiscus: 0.75, dahlia: 0.85, hydrangea: 0.9,
    phalaenopsis: 0.5, protea: 0.95, wisteria: 0.5, gypsophila: 0.35, iris: 0.65, dandelion: 0.44, spiderlily: 0.54, ...MYTHIC_STEM_WEIGHT } as Record<FlowerForm, number>)[form];
  return ({ rose: 0.85, peony: 0.95, tulip: 0.8, lotus: 1, sunflower: 1.15, daisy: 0.6, lily: 0.8 } as Record<FlowerKind, number>)[kind];
}

/** How big each form sits beside the kind whose stem it borrows. */
export const formScale: Record<FlowerForm, number> = { hydrangea: 1.2, carnation: 0.95, dahlia: 1.05, orchid: 1, blossom: 0.95, poppy: 1, hibiscus: 1.05, daffodil: 0.9, spike: 1, twig: 1,
  phalaenopsis: 0.82, protea: 1.15, wisteria: 1, gypsophila: 1, iris: 1, dandelion: 0.95, spiderlily: 1.22, ...MYTHIC_FORM_SCALE };

const UP = new THREE.Vector3(0, 1, 0);

/** A petal laid open by `open` (0 upright, π/2 flat), stepped out from the center, turned to `angle` round it. */
function laid(geometry: THREE.BufferGeometry, open: number, out: number, angle: number) {
  return geometry.rotateX(open).translate(0, 0, out).rotateY(angle);
}

/** A form's head, facing +y like every other head. */
/**
 * A flowering branch, the way small flowers really grow, never one to a stem: a twig that zig-zags a little as it grows
 * (green, like every stem; "twig" is the branch of a flowering tree or shrub, "blossom" of jasmine, sampaguita and
 * forget-me-nots), a side twig or two, and at every node along every twig one to three blossoms, each on a short stalk
 * of its own and facing its own way, with buds at the tips. Each blossom is five round, notched petals around a dark
 * heart and a spray of long stamens, like the cherry blossom in a photograph of a branch in spring.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * One moth-orchid bloom facing +y: three narrow sepals (one up, two low at the sides), two broad round petals over them,
 * a small frilled lip below in a deeper shade, and the column at the heart.
 */
function orchidBloom(rnd: () => number) {
  const sepal = (angle: number) => laid(petalGeometry({ width: 0.2, length: 0.36, cup: 0.4, curl: 0, reflex: 0.05, roll: 0, seed: rnd() * 10, shade: 0.9, tip: 0.55, baseWidth: 0.3, ripple: 0.01 }, 12, 12), 1.3, 0.02, angle);
  const petal = (angle: number) => laid(petalGeometry({ width: 0.42, length: 0.34, cup: 0.5, curl: 0.02, reflex: 0.02, roll: 0, seed: rnd() * 10, shade: 1, tip: 0, baseWidth: 0.18, ripple: 0.01 }, 12, 12), 1.35, 0.025, angle);
  const lip = laid(petalGeometry({ width: 0.16, length: 0.16, cup: 0.06, curl: 0.2, reflex: 0, roll: 0.3, seed: 3, shade: 0.62, tip: 0.2, baseWidth: 0.4, ripple: 0.03 }, 10, 10), 0.9, 0.03, Math.PI);
  return {
    petals: unify([sepal(0), sepal(2.25), sepal(-2.25), petal(1.15), petal(-1.15), lip]),
    column: new THREE.CapsuleGeometry(0.018, 0.05, 4, 8).rotateX(-0.6).translate(0, 0.04, -0.01),
  };
}

/** `woody`: a tree's flowering branch (cherry, plumeria) in brown bark; otherwise a shrub's green stems (jasmine). */
function blossomBranch(rnd: () => number, seed: number, floating = false, woody = false): FlowerHead {
  const petals: THREE.BufferGeometry[] = [], stamens: THREE.BufferGeometry[] = [], hearts: THREE.BufferGeometry[] = [], bark: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion();
  /**
   * A piece of twig from a to b, tapering from radius ra to rb, with a rounded joint at b so the next piece, turning
   * a little, carries on smoothly instead of showing a seam. Its texture runs along it, as on every stem.
   */
  const segment = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number) => {
    const d = b.clone().sub(a), length = d.length();
    const piece = new THREE.CylinderGeometry(rb, ra, length, 7, 2).translate(0, length / 2, 0);
    const uv = piece.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); // lengthwise, like a tube's
    bark.push(piece.applyQuaternion(q.setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z));
    if (rb > 0.004) bark.push(new THREE.SphereGeometry(rb, 7, 5).translate(b.x, b.y, b.z));
  };
  let blooms = 0;
  /** One open blossom at `at`, facing `facing`, at relative size `s`. */
  const blossom = (at: THREE.Vector3, facing: THREE.Vector3, s: number) => {
    const face = new THREE.Quaternion().setFromUnitVectors(UP, facing);
    const place = (g: THREE.BufferGeometry) => g.scale(s, s, s).applyQuaternion(face).translate(at.x, at.y, at.z);
    for (let k = 0; k < 5; k++) {
      petals.push(place(laid(petalGeometry({ width: 0.2, length: 0.17, cup: 0.3, curl: 0, reflex: 0.05, roll: 0.04, seed: rnd() * 10, shade: k % 2 ? 0.92 : 1, tip: 0, baseWidth: 0.25, ripple: 0.02 }, 6, 6),
        1.15 + (rnd() - 0.5) * 0.12, 0.015, (k / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.1)));
    }
    stamens.push(place(filaments(12, 0.012, 0.095, 0.065, 0.0022, seed + blooms, 2, 3)));
    hearts.push(place(domedDisc(0.03, 0.014)));
    blooms++;
  };
  /** A blossom or bud on its own short stalk, sprouting from the twig at `at` toward `out`. */
  const sprout = (at: THREE.Vector3, out: THREE.Vector3, bud: boolean) => {
    const length = (bud ? 0.03 : 0.04) + rnd() * 0.035, tip = at.clone().addScaledVector(out, length);
    segment(at, tip, 0.0035, 0.0025);
    if (bud) petals.push(new THREE.SphereGeometry(0.022, 10, 8).scale(1, 1.4, 1).applyQuaternion(q.setFromUnitVectors(UP, out)).translate(tip.x, tip.y, tip.z));
    else blossom(tip, out, 0.5 + rnd() * 0.14);
  };
  /** Grows a twig of `nodes` nodes from `from` along `heading`, flowering as it goes; returns its nodes. */
  const grow = (from: THREE.Vector3, heading: THREE.Vector3, length: number, radius: number, nodes: number) => {
    const points = [from.clone()], dir = heading.clone().normalize(), side = new THREE.Vector3(), step = length / nodes;
    for (let n = 1; n <= nodes; n++) {
      dir.add(new THREE.Vector3((rnd() - 0.5) * 0.45, 0, (rnd() - 0.5) * 0.45)).normalize();
      const next = points[n - 1].clone().addScaledVector(dir, step);
      segment(points[n - 1], next, radius * (1 - 0.6 * (n - 1) / nodes), radius * (1 - 0.6 * n / nodes));
      points.push(next);
      // At each node, one to three blossoms, each turned its own way around the twig and a little forward.
      const many = n === nodes ? 0 : 1 + Math.floor(rnd() * 2.6);
      for (let k = 0; k < many; k++) {
        const around = rnd() * Math.PI * 2;
        side.set(Math.cos(around), 0, Math.sin(around)).projectOnPlane(dir).normalize();
        sprout(next, side.clone().lerp(dir, 0.3 + rnd() * 0.2).normalize(), n > nodes - 2 && k === many - 1);
      }
    }
    // The tip: a blossom just opening and a bud or two.
    const tip = points[nodes];
    sprout(tip, dir.clone(), false);
    sprout(tip, dir.clone().add(new THREE.Vector3(0.6, 0.2, 0.2)).normalize(), true);
    sprout(tip, dir.clone().add(new THREE.Vector3(-0.5, 0.2, -0.3)).normalize(), true);
    return points;
  };
  if (floating) {
    // Fallen blossoms afloat: three open flowers face-up on the water, touching, with no twig.
    blossom(new THREE.Vector3(0, 0, 0), UP, 1.5);
    for (let k = 0; k < 2; k++) {
      const a = k * 2.4 + rnd() * 0.6, d = 0.2 + rnd() * 0.04;
      blossom(new THREE.Vector3(Math.cos(a) * d, -0.01, Math.sin(a) * d), new THREE.Vector3((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3).normalize(), 1.15 + rnd() * 0.2);
    }
    return [
      { part: "petal", geometry: unify(petals) },
      { part: "stamen", geometry: unify(stamens) },
      { part: "anther", geometry: unify(hearts) },
    ];
  }
  const main = grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3((rnd() - 0.5) * 0.25, 1, (rnd() - 0.5) * 0.25), 0.56, 0.013, 5);
  // A side twig or two, angling away from the main one.
  for (const [node, turn, length] of [[2, 0.75, 0.24], [3, -0.85, 0.19]] as const) {
    const out = main[node + 1].clone().sub(main[node]).normalize();
    out.applyAxisAngle(new THREE.Vector3(out.z, 0, -out.x).normalize().lengthSq() > 0 ? new THREE.Vector3(out.z, 0, -out.x).normalize() : new THREE.Vector3(1, 0, 0), turn);
    grow(main[node], out, length, 0.0075, 3);
  }
  bark.push(new THREE.SphereGeometry(0.014, 8, 6)); // the cut end, where it joins its stem
  return [
    { part: "petal", geometry: unify(petals) },
    { part: "stamen", geometry: unify(stamens) },
    { part: "anther", geometry: unify(hearts) },
    { part: woody ? "bark" : "stem", geometry: unify(bark) },
  ];
}

function formHead(form: FlowerForm, variant: number, seed: number): FlowerHead {
  if (isMythicForm(form)) return mythicFlowerHead(form, variant, seed);
  const rnd = random(seed);
  switch (form) {
    case "hydrangea": {
      // A dome of four-petaled florets, each facing out from the dome and turned a little at random, over a shaded
      // heart that fills the gaps between them.
      const n = new THREE.Vector3(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), florets: THREE.BufferGeometry[] = [];
      const count = 42;
      for (let i = 0; i < count; i++) {
        const polar = Math.acos(1 - ((i + 0.5) / count) * 1.05), azimuth = i * 2.39996;
        n.set(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth));
        q.setFromUnitVectors(UP, n).multiply(spin.setFromAxisAngle(UP, rnd() * Math.PI));
        const size = 0.85 + rnd() * 0.3, shade = 0.82 + rnd() * 0.18;
        for (let k = 0; k < 4; k++) {
          const p = laid(petalGeometry({ width: 0.11 * size, length: 0.1 * size, cup: 0.25, curl: 0, reflex: 0.04, roll: 0, seed: rnd() * 10, shade, baseWidth: 0.35, ripple: 0.01 }, 5, 6), 1.25, 0.008, (k * Math.PI) / 2);
          florets.push(p.applyQuaternion(q).translate(n.x * 0.27, n.y * 0.27 - 0.05, n.z * 0.27));
        }
      }
      // The heart is the florets' own color in shadow, so the gaps between them read as depth, not as a hole.
      const heart = new THREE.SphereGeometry(0.23, 18, 12).scale(1, 0.75, 1).translate(0, -0.06, 0);
      heart.setAttribute("color", new THREE.Float32BufferAttribute(new Array(heart.attributes.position.count * 3).fill(0.5), 3));
      return [{ part: "petal", geometry: unify([...florets, heart]) }];
    }
    case "carnation": {
      // Frilled petals packed into a domed cup over a long green calyx, as carnations and marigolds grow.
      const count = 44;
      const petals = ring(count, i => {
        const t = i / (count - 1), size = 0.45 + 0.6 * Math.pow(t, 0.7);
        return laid(petalGeometry({ width: 0.34 * size, length: 0.3 * size, cup: 0.16 + 0.2 * t, curl: 0.05 * (1 - t), reflex: 0.08 * t, roll: 0.1, seed: rnd() * 10, shade: 0.78 + 0.22 * t, ripple: 0.16, baseWidth: 0.2 }, 14, 10),
          0.35 + Math.pow(t, 0.9) + (rnd() - 0.5) * 0.15, 0.01 + 0.07 * t, i * 2.39996 + (rnd() - 0.5) * 0.3).translate(0, 0.06 - 0.05 * t, 0);
      });
      return [
        { part: "petal", geometry: unify(petals) },
        { part: "green", geometry: unify([new THREE.CylinderGeometry(0.075, 0.05, 0.2, 18).translate(0, -0.06, 0), sepals(5, 0.12, 0.06)]) },
      ];
    }
    case "dahlia": {
      // Rings of pointed, rolled (quilled) petals, from a tight upright heart out to a wide flat ring: dahlias and mums.
      const rings = 7, petals: THREE.BufferGeometry[] = [];
      for (let r = 0; r < rings; r++) {
        const t = r / (rings - 1), n = Math.round(8 + t * 14);
        for (let k = 0; k < n; k++) {
          petals.push(laid(petalGeometry({ width: 0.09 + 0.08 * t, length: 0.12 + 0.24 * t, cup: 0.035 + 0.03 * t, curl: 0.04 * (1 - t), reflex: 0.06 * t, roll: 0, seed: rnd() * 10, shade: 0.72 + 0.28 * t, tip: 0.75, baseWidth: 0.35, ripple: 0.004 }, 8, 10),
            0.2 + 1.3 * Math.pow(t, 1.1) + (rnd() - 0.5) * 0.06, 0.012 + 0.05 * t, (k / n) * Math.PI * 2 + r * 0.45).translate(0, 0.07 * (1 - t), 0));
        }
      }
      return [{ part: "petal", geometry: unify(petals) }, { part: "green", geometry: sepals(8, 0.14, 0.05) }];
    }
    case "orchid": {
      const bloom = orchidBloom(rnd);
      return [{ part: "petal", geometry: bloom.petals }, { part: "stamen", geometry: bloom.column }];
    }
    case "phalaenopsis": {
      // An orchid as florists sell it: one arching stalk carrying a row of blooms, largest nearest the stem, each facing
      // out to the viewer, with buds at the tip. A single bloom on a stem reads as a pansy.
      const stalk = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.32, 0.02), V(0, 0.54, 0.11), V(0, 0.64, 0.25), V(0, 0.64, 0.36)]);
      const petals: THREE.BufferGeometry[] = [], columns: THREE.BufferGeometry[] = [], at = new THREE.Vector3(), q = new THREE.Quaternion();
      const face = new THREE.Vector3(0, 0.45, 1).normalize();
      [0.36, 0.52, 0.66, 0.78, 0.88].forEach((t, i) => {
        const s = 1.05 - i * 0.1, side = i % 2 ? 1 : -1, b = orchidBloom(rnd);
        stalk.getPointAt(t, at);
        q.setFromUnitVectors(UP, face.clone().add(new THREE.Vector3(side * 0.25, 0, 0)).normalize());
        const place = (g: THREE.BufferGeometry) => g.scale(s, s, s).applyQuaternion(q).translate(at.x + side * 0.09, at.y - 0.06, at.z + 0.11);
        petals.push(place(b.petals)); columns.push(place(b.column));
      });
      for (const t of [0.94, 1]) {
        stalk.getPointAt(t, at);
        petals.push(new THREE.SphereGeometry(0.03 * (t === 1 ? 0.75 : 1), 10, 8).scale(1, 0.8, 1.2).translate(at.x, at.y - 0.03, at.z));
      }
      return [
        { part: "petal", geometry: unify(petals) },
        { part: "stamen", geometry: unify(columns) },
        { part: "green", geometry: new THREE.TubeGeometry(stalk, 32, 0.008, 6) },
      ];
    }
    case "protea": {
      // A king protea: a broad cup of stiff, pointed bracts in three rows (short and upright inside, long and flaring
      // outside) around a domed, silky crown of florets.
      const bract = (n: number, length: number, width: number, lean: number, out: number, shade: number, offset: number) =>
        ring(n, k => laid(petalGeometry({ width, length, cup: 0.14, curl: 0.04, reflex: 0.02, roll: 0, seed: rnd() * 10, shade, tip: 0.92, baseWidth: 0.42, ripple: 0.006 }, 8, 12),
          lean + (rnd() - 0.5) * 0.08, out, ((k + offset) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.06));
      const crown = new THREE.SphereGeometry(0.15, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(0, 0.02, 0);
      return [
        // The crown in the bracts' own color, paler: a silky dome, not a daisy's golden eye.
        { part: "petal", geometry: unify([...bract(12, 0.3, 0.1, 0.18, 0.13, 0.86, 0), ...bract(14, 0.4, 0.13, 0.36, 0.15, 0.94, 0.5), ...bract(16, 0.44, 0.14, 0.6, 0.17, 1, 0.25), crown]) },
        { part: "stamen", geometry: filaments(46, 0.02, 0.07, 0.1, 0.003, seed, 4, 3).translate(0, 0.07, 0) },
        { part: "green", geometry: new THREE.CylinderGeometry(0.12, 0.05, 0.08, 18).translate(0, -0.03, 0) },
      ];
    }
    case "wisteria": {
      // Wisteria hangs: long, tapering chains of pea-flowers dangling from an arching sprig, fullest at the top and
      // ending in buds. Never an upright spike.
      const florets: THREE.BufferGeometry[] = [], buds: THREE.BufferGeometry[] = [], q = new THREE.Quaternion(), n = new THREE.Vector3();
      const sprig = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.05, 0.12, 0.06), V(0.02, 0.18, 0.18), V(-0.06, 0.16, 0.3)]);
      [0.25, 0.5, 0.72, 0.95].map(t => sprig.getPointAt(t)).forEach((top, r) => {
        const length = 0.42 + rnd() * 0.18 - r * 0.03, count = 30;
        for (let i = 0; i < count; i++) {
          const t = i / (count - 1), y = top.y - t * length, around = i * 2.39996 + r, reach = 0.06 * (1 - 0.75 * t) + 0.008;
          const x = top.x + Math.sin(around) * reach + Math.sin(t * 2.4 + r) * 0.012, z = top.z + Math.cos(around) * reach;
          if (t > 0.8) { buds.push(new THREE.SphereGeometry(0.016 * (1.3 - t), 8, 6).scale(1, 1.4, 1).translate(x, y, z)); continue; }
          const size = 0.9 - 0.4 * t;
          n.set(Math.sin(around), -0.35, Math.cos(around)).normalize();
          q.setFromUnitVectors(UP, n);
          for (let k = 0; k < 3; k++) {
            const p = laid(petalGeometry({ width: 0.06 * size, length: 0.055 * size, cup: 0.18, curl: 0.05, reflex: 0.04, roll: 0, seed: rnd() * 10, shade: 0.78 + rnd() * 0.22, baseWidth: 0.35, ripple: 0.01 }, 5, 6), 0.9, 0.004, (k * Math.PI * 2) / 3 + rnd() * 0.3);
            florets.push(p.applyQuaternion(q).translate(x, y, z));
          }
        }
      });
      return [
        { part: "petal", geometry: unify([...florets, ...buds]) },
        { part: "stem", geometry: new THREE.TubeGeometry(sprig, 16, 0.009, 6) },
      ];
    }
    case "gypsophila": {
      // Baby's breath as itself: a fine, branching spray ending in clouds of tiny white florets.
      const florets: THREE.BufferGeometry[] = [], twigs: THREE.BufferGeometry[] = [];
      for (let b = 0; b < 9; b++) {
        const a = rnd() * Math.PI * 2, lean = 0.25 + rnd() * 0.7, h = 0.22 + rnd() * 0.16;
        const tip = V(Math.cos(a) * Math.sin(lean) * h, Math.cos(lean) * h, Math.sin(a) * Math.sin(lean) * h);
        twigs.push(new THREE.TubeGeometry(new THREE.LineCurve3(V(0, 0, 0), tip), 2, 0.003, 4));
        for (let f = 0; f < 11; f++) {
          const o = V((rnd() - 0.5) * 0.09, (rnd() - 0.3) * 0.06, (rnd() - 0.5) * 0.09);
          florets.push(new THREE.IcosahedronGeometry(0.011 + rnd() * 0.005, 1).translate(tip.x + o.x, tip.y + o.y, tip.z + o.z));
        }
      }
      return [{ part: "petal", geometry: unify(florets) }, { part: "stem", geometry: unify(twigs) }];
    }
    case "spike": {
      // A tall spike of small four-petaled florets spiralling up a green stalk: open and full at the bottom, smaller
      // toward the top, and still in bud at the tip, as lavender, snapdragons, delphiniums, hyacinths and stock grow.
      const florets: THREE.BufferGeometry[] = [], buds: THREE.BufferGeometry[] = [], q = new THREE.Quaternion(), n = new THREE.Vector3();
      const count = 46, height = 0.9;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1), y = 0.05 + t * height, around = i * 2.39996, reach = 0.07 * (1 - 0.65 * t) + 0.012;
        if (t > 0.82) {
          buds.push(new THREE.SphereGeometry(0.024 * (1.25 - t), 8, 6).scale(1, 1.45, 1).translate(Math.sin(around) * reach * 0.5, y, Math.cos(around) * reach * 0.5));
          continue;
        }
        const size = 0.95 - 0.45 * t;
        n.set(Math.sin(around), 0.4 + 0.45 * t, Math.cos(around)).normalize();
        q.setFromUnitVectors(UP, n);
        for (let k = 0; k < 4; k++) {
          const petal = laid(petalGeometry({ width: 0.075 * size, length: 0.07 * size, cup: 0.2, curl: 0, reflex: 0.05, roll: 0, seed: rnd() * 10, shade: 0.8 + rnd() * 0.2, baseWidth: 0.35, ripple: 0.01 }, 5, 6), 1.1, 0.006, (k * Math.PI) / 2 + rnd() * 0.3);
          florets.push(petal.applyQuaternion(q).translate(Math.sin(around) * reach, y, Math.cos(around) * reach));
        }
      }
      const stalk = new THREE.CylinderGeometry(0.011, 0.017, height + 0.08, 7).translate(0, height / 2, 0);
      return [{ part: "petal", geometry: unify([...florets, ...buds]) }, { part: "green", geometry: unify([stalk]) }];
    }
    case "blossom":
    case "twig":
      return blossomBranch(rnd, seed, variant === FLOATING_BLOSSOMS, form === "twig");
    case "poppy":
      // Four broad, crinkled, papery petals in a loose cup around a dark crown of stamens and a capped seed pod.
      return [
        { part: "petal", geometry: unify(ring(4, k => {
          const inner = k % 2 === 1;
          return laid(petalGeometry({ width: 0.56, length: 0.42, cup: 0.3, curl: 0.04, reflex: 0.06, roll: 0.06, seed: rnd() * 10, shade: inner ? 0.88 : 1, tip: 0, baseWidth: 0.2, ripple: 0.07 }, 14, 12),
            (inner ? 0.55 : 0.75) + 0.25 * variant, inner ? 0.03 : 0.05, (k * Math.PI) / 2 + (inner ? 0.2 : 0));
        })) },
        { part: "anther", geometry: filaments(46, 0.045, 0.06, 0.05, 0.004, seed) },
        { part: "pod", geometry: unify([new THREE.SphereGeometry(0.055, 16, 10).scale(1, 0.9, 1).translate(0, 0.05, 0), domedDisc(0.05, 0.012).translate(0, 0.095, 0)]) },
      ];
    case "hibiscus": {
      // Five broad petals flared wide, each turned a little like a pinwheel, and a long column tipped with pollen.
      const lean = 0.25;
      return [
        { part: "petal", geometry: unify(ring(5, k => laid(petalGeometry({ width: 0.5, length: 0.48, cup: 0.45, curl: 0, reflex: 0.12, roll: 0.1, seed: rnd() * 10, shade: k % 2 ? 0.92 : 1, tip: 0, baseWidth: 0.12, ripple: 0.05, twist: 0.25 }, 14, 14),
          1.05 + 0.1 * variant, 0.02, (k / 5) * Math.PI * 2))) },
        { part: "stamen", geometry: unify([
          new THREE.CylinderGeometry(0.008, 0.012, 0.38, 6).translate(0, 0.19, 0),
          ...ring(14, k => { const a = (k / 14) * Math.PI * 2; return new THREE.SphereGeometry(0.012, 6, 4).translate(Math.sin(a) * 0.025, 0.24 + (k % 3) * 0.03, Math.cos(a) * 0.025); }),
        ]).rotateX(lean) },
        { part: "anther", geometry: unify(ring(5, k => { const a = (k / 5) * Math.PI * 2; return new THREE.SphereGeometry(0.014, 8, 6).translate(Math.sin(a) * 0.02, 0.38, Math.cos(a) * 0.02); })).rotateX(lean) },
      ];
    }
    case "iris": {
      // An iris: three broad falls arching out and down, each with a golden beard along its throat; three standards
      // standing up and folding in over the heart, ruffled; and three narrow style arms lying out over the falls.
      const falls = ring(3, k => laid(petalGeometry({ width: 0.36, length: 0.46, cup: 0.34, curl: -0.04, reflex: 0.32 + 0.06 * variant, roll: 0.12, seed: rnd() * 10, shade: 1, tip: 0.12, baseWidth: 0.14, ripple: 0.05 }, 14, 14),
        1.38 + 0.08 * variant, 0.03, (k * Math.PI * 2) / 3));
      const standards = ring(3, k => laid(petalGeometry({ width: 0.3, length: 0.4, cup: 0.2, curl: 0.16, reflex: 0, roll: 0.18, seed: rnd() * 10, shade: 0.9, tip: 0.05, baseWidth: 0.16, ripple: 0.07 }, 12, 14),
        0.32, 0.02, (k * Math.PI * 2) / 3 + Math.PI / 3));
      const styles = ring(3, k => laid(petalGeometry({ width: 0.1, length: 0.24, cup: 0.12, curl: 0, reflex: 0.08, roll: 0, seed: rnd() * 10, shade: 0.82, tip: 0.3, baseWidth: 0.5, ripple: 0.01 }, 8, 10),
        1.05, 0.02, (k * Math.PI * 2) / 3));
      // The beard: a soft row of golden hairs down the start of each fall.
      const beard = ring(3, k => unify([0.06, 0.09, 0.12, 0.15].map((d, i) => {
        const open = 1.38 + 0.08 * variant;
        return new THREE.CapsuleGeometry(0.012 - i * 0.0015, 0.018, 3, 6).rotateX(open).translate(0, d * Math.cos(open) + 0.012, d * Math.sin(open) + 0.03);
      })).rotateY((k * Math.PI * 2) / 3));
      return [
        { part: "petal", geometry: unify([...falls, ...standards, ...styles]) },
        { part: "stamen", geometry: unify(beard) },
        { part: "green", geometry: sepals(3, 0.12, 0.03) },
      ];
    }
    case "daffodil": {
      // Six pointed tepals spread flat behind a trumpet with a ruffled rim.
      const trumpet = new THREE.LatheGeometry([new THREE.Vector2(0.035, 0), new THREE.Vector2(0.06, 0.05), new THREE.Vector2(0.072, 0.12), new THREE.Vector2(0.1, 0.17)], 28, 0, Math.PI * 2);
      const p = trumpet.attributes.position;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < 0.15) continue;
        const k = 1 + 0.08 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 10);
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      }
      trumpet.computeVertexNormals();
      trumpet.setAttribute("color", new THREE.Float32BufferAttribute(new Array(p.count * 3).fill(0.86), 3)); // a shade deeper than the tepals
      return [{ part: "petal", geometry: unify([
        ...ring(6, k => laid(petalGeometry({ width: 0.22, length: 0.34, cup: 0.4, curl: 0, reflex: 0.04, roll: 0, seed: rnd() * 10, shade: k % 2 ? 0.92 : 1, tip: 0.6, baseWidth: 0.3, ripple: 0.012 }, 10, 12), 1.35, 0.04, (k * Math.PI) / 3)),
        trumpet,
      ]) }];
    }
    case "dandelion":
      return dandelionHead(variant, seed);
    case "spiderlily": {
      // Iconic Lycoris radiata (Spider Lily / Higanbana): an umbel crown of 6 radiating florets, each with 6 long,
      // slender, dramatically recurved & ruffled ribbon tepals plus a sweeping ethereal halo of 36 upward-curling
      // filamentous stamens tipped with tiny glowing anthers!
      const petals: THREE.BufferGeometry[] = [];
      const stamens: THREE.BufferGeometry[] = [];
      const anthers: THREE.BufferGeometry[] = [];
      const florets = 6;
      const q = new THREE.Quaternion();
      const dir = new THREE.Vector3();
      // 6 radial florets splayed in a lush rosette crown so the signature 6-petal curved ribbon pinwheels read crisply!
      for (let f = 0; f < florets; f++) {
        const az = (f / florets) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
        const elev = 0.56 + (f % 2) * 0.20 + (rnd() - 0.5) * 0.06;
        dir.set(Math.sin(elev) * Math.sin(az), Math.cos(elev), Math.sin(elev) * Math.cos(az)).normalize();
        q.setFromUnitVectors(UP, dir);
        const origin = dir.clone().multiplyScalar(0.062);
        origin.y += 0.02;

        // 6 bold, undulating, dramatically recurved ribbon tepals (crisp Lycoris silhouette matching Reference Image 3!)
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + (k % 2) * 0.10 + (rnd() - 0.5) * 0.09;
          const p = petalGeometry({
            width: 0.092 + (k % 2) * 0.016,
            length: 0.37 + (rnd() - 0.5) * 0.05,
            cup: 0.14,
            curl: -0.05,
            reflex: 0.84 + (rnd() - 0.5) * 0.12,
            roll: 0.28,
            seed: rnd() * 20,
            shade: k % 2 ? 0.88 : 1.0,
            tip: 0.86,
            baseWidth: 0.24,
            ripple: 0.115,
            twist: (rnd() - 0.5) * 0.48,
            frill: 0.042,
          }, 8, 16);
          p.rotateX(1.16 + (k % 2) * 0.14 + (rnd() - 0.5) * 0.08);
          p.translate(0, 0.01, 0.02);
          p.rotateY(a);
          p.applyQuaternion(q);
          p.translate(origin.x, origin.y, origin.z);
          petals.push(p);
        }

        // 6 graceful crescent-arched stamens flaring WIDE outward first, then curling elegantly up into luminous tips!
        for (let s = 0; s < 6; s++) {
          const sa = (s / 6) * Math.PI * 2 + 0.26 + (rnd() - 0.5) * 0.18;
          const reach = 0.36 + rnd() * 0.12;
          const len = 0.32 + rnd() * 0.10;
          const c0 = new THREE.Vector3(Math.sin(sa) * 0.016, 0.01, Math.cos(sa) * 0.016);
          const c1 = new THREE.Vector3(Math.sin(sa) * (reach * 0.55), len * 0.24, Math.cos(sa) * (reach * 0.55));
          const c2 = new THREE.Vector3(Math.sin(sa) * (reach * 1.10), len * 0.58, Math.cos(sa) * (reach * 1.10));
          const c3 = new THREE.Vector3(Math.sin(sa) * (reach * 1.04), len * 1.02, Math.cos(sa) * (reach * 1.04));
          for (const pt of [c0, c1, c2, c3]) {
            pt.applyQuaternion(q).add(origin);
          }
          // Gentle synchronized crescent upturn (keeps tips gracefully inside frame like Reference Image 3!)
          c2.y += 0.05;
          c3.y += 0.14 + rnd() * 0.05;
          const curve = new THREE.CubicBezierCurve3(c0, c1, c2, c3);
          stamens.push(new THREE.TubeGeometry(curve, 14, 0.0046, 4, false));
          const anth = new THREE.CapsuleGeometry(0.0085, 0.018, 3, 5);
          anth.rotateZ(Math.PI * 0.38);
          anth.rotateY(sa);
          anth.translate(c3.x, c3.y, c3.z);
          anthers.push(anth);
        }
      }
      // Hero center facing starburst floret so the front rosette reads immediately like Reference Image 3!
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.24;
        const p = petalGeometry({
          width: 0.098, length: 0.39, cup: 0.16, curl: -0.04, reflex: 0.72, roll: 0.26,
          seed: rnd() * 20, shade: 1.0, tip: 0.86, baseWidth: 0.24, ripple: 0.105, twist: (rnd() - 0.5) * 0.38, frill: 0.038,
        }, 8, 16);
        p.rotateX(1.06 + (k % 2) * 0.12);
        p.translate(0, 0.06, 0.018);
        p.rotateY(a);
        petals.push(p);
      }
      return [
        { part: "petal", geometry: unify(petals) },
        { part: "stamen", geometry: unify(stamens) },
        { part: "anther", geometry: unify(anthers) },
        { part: "green", geometry: unify([new THREE.SphereGeometry(0.046, 12, 8).scale(1, 0.8, 1).translate(0, 0.01, 0), sepals(4, 0.14, 0.025)]) },
      ];
    }
  }
}

/**
 * The rose a single stem shows: as open as a florist's rose, its outer petals flaring out and curling back rather than
 * hanging. It sits outside the usual variants, which stay as they are for bouquets (seen from above, they look right).
 */
export const HERO_ROSE = 9; // a peony's single stem shows its open bloom by the same number

/** Plump, rounded goblet tulip bowl for the lantern-lit twilight hillside (Reference Image 4!). */
export const LANTERN_TULIP = 7;

/** A flowering branch's blossoms as they float on a pond: fallen, face-up, with no twig (plumeria, sakura, kalachuchi). */
export const FLOATING_BLOSSOMS = 8;

/** How many open-ness variants each kind has; variant 0 is the most closed. */
export const headVariants: Record<FlowerKind, number> = { rose: 3, peony: 2, tulip: 2, lotus: 3, sunflower: 1, daisy: 1, lily: 2 };

/** Relative size so different kinds sit together naturally in one arrangement. */
export const headScale: Record<FlowerKind, number> = { rose: 1, peony: 1.05, tulip: 1.05, lotus: 1, sunflower: 1.05, daisy: 1.35, lily: 0.95 };

/** Builds one flower head facing +y: the form's own when it has one, otherwise the kind's. */
export function flowerHead(kind: FlowerKind, variant: number, seed: number, form?: FlowerForm): FlowerHead {
  if (form) return formHead(form, variant, seed);
  const rnd = random(seed);
  switch (kind) {
    case "peony":
      if (variant === HERO_ROSE) {
        // The single bloom: a bowl of petals round a crown of golden stamens and a few crimson-tipped carpels.
        const carpels = ring(5, k => {
          const a = (k / 5) * Math.PI * 2;
          return new THREE.CapsuleGeometry(0.016, 0.04, 4, 8).rotateX(0.35).rotateY(a).translate(Math.sin(a) * 0.022, PEONY_HEART + 0.07, Math.cos(a) * 0.022);
        });
        // A cushion of stamens heaped round the carpels, and a fringe of longer ones spilling over the petals.
        const heap = new THREE.SphereGeometry(0.15, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0, PEONY_HEART - 0.01, 0);
        return [
          { part: "petal", geometry: peonyHeadGeometry(1, seed, true) },
          { part: "stamen", geometry: unify([heap, filaments(80, 0.06, 0.09, 0.1, 0.005, seed, 5, 4).translate(0, PEONY_HEART - 0.03, 0), filaments(60, 0.03, 0.075, 0.06, 0.005, seed + 1, 5, 4).translate(0, PEONY_HEART - 0.03, 0)]) },
          { part: "anther", geometry: unify(carpels) },
          { part: "green", geometry: sepals(5, 0.22, 0.04) },
        ];
      }
      return [{ part: "petal", geometry: peonyHeadGeometry(0.4 + variant * 0.5, seed) }, { part: "green", geometry: sepals(5, 0.22, 0.04) }];
    case "tulip": {
      if (variant === LANTERN_TULIP) {
        // Plump, rounded, slightly-open goblet tulip cup (Reference Image 4!) so warm fairy-bulb glow shines out of the bowl!
        return [
          { part: "petal", geometry: unify(ring(6, k => {
            const inner = k % 2 === 0;
            const p = petalGeometry({
              width: inner ? 0.46 : 0.49,
              length: inner ? 0.42 : 0.44,
              cup: 0.145,
              curl: 0.22,
              reflex: 0.04,
              roll: 0.03,
              seed: rnd() * 10,
              shade: inner ? 0.88 : 1.0,
              tip: 0.14,
              baseWidth: 0.42,
              ripple: 0.012,
            }, 12, 14);
            p.rotateX(inner ? 0.34 : 0.46);
            p.translate(0, -0.01, inner ? 0.042 : 0.072);
            p.rotateY((k * Math.PI) / 3 + (inner ? 0 : 0.05));
            return p;
          })) },
          { part: "green", geometry: new THREE.SphereGeometry(0.052, 10, 8).scale(1, 0.72, 1) },
        ];
      }
      const open = variant * 0.5;
      return [
        { part: "petal", geometry: unify(ring(6, k => {
          const inner = k % 2 === 0;
          const p = petalGeometry({ width: 0.4, length: 0.62, cup: 0.15, curl: 0.12 * (1 - open), reflex: 0.1 * open, roll: 0.05, seed: rnd() * 10, shade: inner ? 0.82 : 1, tip: 0.35, baseWidth: 0.45, ripple: 0.008 });
          p.rotateX((inner ? 0.1 : 0.18) + open * 0.35); p.translate(0, 0, inner ? 0.04 : 0.075); p.rotateY((k * Math.PI) / 3);
          return p;
        })) },
        { part: "green", geometry: new THREE.SphereGeometry(0.05, 12, 8).scale(1, 0.8, 1) },
      ];
    }
    case "lotus": {
      // A real lotus is a deep bowl: broad, boat-shaped petals curving inward, the outer ring opening wider.
      const rings = variant === 0
        ? [{ n: 5, l: 0.46, w: 0.32, open: 0.08, curl: 0.18 }, { n: 6, l: 0.52, w: 0.36, open: 0.16, curl: 0.14 }]
        : [{ n: 7, l: 0.4, w: 0.3, open: 0.18 + 0.1 * variant, curl: 0.16 }, { n: 8, l: 0.5, w: 0.36, open: 0.42 + 0.14 * variant, curl: 0.12 },
           { n: 9, l: 0.55, w: 0.38, open: 0.7 + 0.18 * variant, curl: 0.08 }, { n: 9, l: 0.5, w: 0.36, open: 1.0 + 0.2 * variant, curl: 0.03 }];
      const head: FlowerHead = [{ part: "petal", geometry: unify(rings.flatMap((r, ri) => ring(r.n, k => {
        const p = petalGeometry({ width: r.w, length: r.l, cup: 0.1 + ri * 0.012, curl: r.curl, reflex: ri === 3 ? 0.06 : 0, roll: 0, seed: rnd() * 10, shade: 0.82 + ri * 0.05, tip: 0.42, baseWidth: 0.28, ripple: 0.008 }, 14, 18);
        p.rotateX(r.open + (rnd() - 0.5) * 0.07); p.translate(0, ri * -0.012, 0.045 + ri * 0.03); p.rotateY((k / r.n) * Math.PI * 2 + ri * 0.35 + (rnd() - 0.5) * 0.08);
        return p;
      }))) }];
      if (variant > 0) {
        head.push({ part: "pod", geometry: new THREE.CylinderGeometry(0.075, 0.05, 0.08, 28).translate(0, 0.07, 0) });
        head.push({ part: "stamen", geometry: filaments(44, 0.075, 0.08, 0.06, 0.004, seed) });
      }
      return head;
    }
    case "sunflower": {
      // 34 ray petals (a Fibonacci number, as real heads have) in two staggered rows, each twisted and drooping a little.
      const rays = ring(34, k => {
        const back = k % 2;
        const p = petalGeometry({
          width: 0.1, length: 0.41 - back * 0.03, cup: 0.32, curl: -0.02, reflex: 0.1 + rnd() * 0.1, roll: 0.06,
          seed: rnd() * 10, shade: back ? 0.86 : 1, tip: 0.55, baseWidth: 0.32, ripple: 0.028, twist: (rnd() - 0.5) * 0.6,
        }, 8, 14);
        p.rotateX(1.4 + back * 0.12 + (rnd() - 0.5) * 0.14);
        p.translate(0, 0.012 - back * 0.012, 0.19);
        p.rotateY((k / 34) * Math.PI * 2 + (rnd() - 0.5) * 0.06);
        return p;
      });
      // Pointed green bracts in three layers behind the rays, and the cupped green back of the head.
      const bracts = [0, 1, 2].flatMap(layer => ring(16, k => {
        const b = petalGeometry({ width: 0.075, length: 0.15 - layer * 0.015, cup: 0.18, curl: 0, reflex: 0.18, roll: 0, seed: k + layer * 20, shade: 0.9 + layer * 0.05, tip: 1, baseWidth: 0.45 }, 6, 8);
        b.rotateX(1.62 + layer * 0.28); b.translate(0, -0.015 - layer * 0.018, 0.175 - layer * 0.035); b.rotateY(((k + layer * 0.5) / 16) * Math.PI * 2);
        return b;
      }));
      const back = new THREE.SphereGeometry(0.2, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.32, 1);
      return [
        { part: "petal", geometry: unify(rays) },
        { part: "disc", geometry: domedDisc(0.2, 0.05).translate(0, 0.005, 0) },
        { part: "green", geometry: unify([...bracts, back]) },
      ];
    }
    case "daisy":
      return [
        { part: "petal", geometry: unify(ring(30, k => {
          const p = petalGeometry({ width: 0.05, length: 0.26, cup: 0.5, curl: 0, reflex: 0.06 + rnd() * 0.06, roll: 0, seed: rnd() * 10, shade: k % 2 ? 0.92 : 1, tip: 0.3, baseWidth: 0.6, ripple: 0.012, twist: (rnd() - 0.5) * 0.4 }, 6, 12);
          p.rotateX(1.42 + (rnd() - 0.5) * 0.15); p.translate(0, 0, 0.065); p.rotateY((k / 30) * Math.PI * 2);
          return p;
        })) },
        { part: "center", geometry: domedDisc(0.075, 0.04) },
        { part: "green", geometry: new THREE.CylinderGeometry(0.07, 0.03, 0.05, 16).translate(0, -0.02, 0) },
      ];
    case "lily": {
      const heroLily = variant === HERO_ROSE;
      return [
        { part: "petal", geometry: unify(ring(6, k => {
          const inner = k % 2 === 1;
          const p = petalGeometry({
            width: heroLily ? (inner ? 0.48 : 0.41) : 0.26,
            length: heroLily ? (inner ? 0.90 : 0.86) : 0.66,
            cup: heroLily ? 0.28 : 0.3,
            curl: 0,
            reflex: heroLily ? (inner ? 0.56 : 0.72) : 0.5 + 0.1 * variant,
            roll: heroLily ? 0.20 : 0.12,
            seed: rnd() * 10,
            shade: inner ? 0.96 : 1,
            tip: 0.92,
            baseWidth: heroLily ? 0.24 : 0.18,
            ripple: heroLily ? 0.055 : 0.024,
            twist: heroLily ? (k % 2 ? 0.16 : -0.14) : 0,
            frill: heroLily ? 0.022 : 0,
          }, heroLily ? 18 : 12, heroLily ? 22 : 16);
          p.rotateX((heroLily ? 0.78 : 0.5) + (k % 2) * 0.12);
          p.translate(0, 0, 0.024);
          p.rotateY((k * Math.PI) / 3 + (k % 2) * 0.06);
          return p;
        })) },
        { part: "stamen", geometry: unify([
          filaments(6, 0.022, heroLily ? 0.52 : 0.42, heroLily ? 0.22 : 0.16, 0.0065, seed, 8, 5),
          new THREE.CylinderGeometry(0.0085, 0.012, heroLily ? 0.62 : 0.46, 7).translate(0, heroLily ? 0.31 : 0.23, 0),
          new THREE.SphereGeometry(0.022, 10, 8).scale(1.05, 1.55, 1.05).translate(0, heroLily ? 0.64 : 0.47, 0),
        ]) },
        { part: "anther", geometry: unify(ring(6, k => {
          const a = (k / 6) * Math.PI * 2;
          const r = heroLily ? 0.23 : 0.18;
          const h = heroLily ? 0.53 : 0.43;
          return new THREE.CapsuleGeometry(0.016, 0.062, 4, 8).rotateZ(Math.PI / 2).rotateY(a).translate(Math.sin(a) * r, h, Math.cos(a) * r);
        })) },
      ];
    }
    default:
      if (variant === HERO_ROSE) return [{ part: "petal", geometry: roseHeadGeometry(0.72, seed, false, 0.96, 42) }, { part: "green", geometry: sepals(5, 0.2, 0.03) }];
      return [{ part: "petal", geometry: roseHeadGeometry([0.45, 0.72, 0.95][variant] ?? 0.72, seed) }, { part: "green", geometry: sepals(5, 0.2, 0.03) }];
  }
}

/** Long, arching strap leaf (tulips, lilies) or a broad leaf (sunflowers). */
export function strapLeafGeometry(broad = false) {
  return broad ? leafletGeometry(0.62, 0.42, 0.2, 0.25) : leafletGeometry(0.95, 0.16, 0.5, 0.45);
}

type ExtractedPetal = {
  geometry: THREE.BufferGeometry;
  anchor: THREE.Vector3;
  centroid: THREE.Vector3;
  outDir: THREE.Vector3;
  radialDist: number;
};

/**
 * Splits a flower head's merged `"petal"` BufferGeometry back into every individual real 3D petal mesh
 * (100% original curvature, UVs, normals, and vertex shading), recentered around each petal's true botanical claw!
 */
function splitRealPetals(geo: THREE.BufferGeometry): ExtractedPetal[] {
  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  const colAttr = geo.attributes.color;
  if (!posAttr) return [];

  const idxAttr = geo.index;
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount <= 0) return [];

  // Build union-find over triangles: topological index connectivity when indexed (roses, peonies),
  // exact (position + UV) vertex hashing when non-indexed (hibiscus/gumamela, tulips, sunflowers, lilies, daisies…).
  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  if (idxAttr) {
    const vertOwner = new Int32Array(posAttr.count).fill(-1);
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const vi = idxAttr.getX(t * 3 + k);
        if (vertOwner[vi] === -1) vertOwner[vi] = t;
        else unite(t, vertOwner[vi]);
      }
    }
  } else {
    const keyOwner = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        const qx = Math.round(posAttr.getX(vi) * 10000);
        const qy = Math.round(posAttr.getY(vi) * 10000);
        const qz = Math.round(posAttr.getZ(vi) * 10000);
        const qu = uvAttr ? Math.round(uvAttr.getX(vi) * 1000) : 0;
        const qv = uvAttr ? Math.round(uvAttr.getY(vi) * 1000) : 0;
        const key = `${qx},${qy},${qz}|${qu},${qv}`;
        const prev = keyOwner.get(key);
        if (prev === undefined) keyOwner.set(key, t);
        else unite(t, prev);
      }
    }
  }

  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    let list = groups.get(r);
    if (!list) { list = []; groups.set(r, list); }
    list.push(t);
  }

  const centerRef = new THREE.Vector3(0, 0.04, 0);
  const vTmp = new THREE.Vector3();
  const petals: ExtractedPetal[] = [];

  for (const tris of groups.values()) {
    const vertCount = tris.length * 3;
    const pos = new Float32Array(vertCount * 3);
    const nrm = nrmAttr ? new Float32Array(vertCount * 3) : null;
    const uv = uvAttr ? new Float32Array(vertCount * 2) : null;
    const col = colAttr ? new Float32Array(vertCount * 3) : null;

    const centroid = new THREE.Vector3();
    const anchor = new THREE.Vector3();
    let bestAnchorDist = Infinity;

    let outI = 0;
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const vi = idxAttr ? idxAttr.getX(t * 3 + k) : t * 3 + k;
        const x = posAttr.getX(vi), y = posAttr.getY(vi), z = posAttr.getZ(vi);
        pos[outI * 3] = x; pos[outI * 3 + 1] = y; pos[outI * 3 + 2] = z;
        centroid.x += x; centroid.y += y; centroid.z += z;
        const d2 = (x - centerRef.x) ** 2 + (y - centerRef.y) ** 2 + (z - centerRef.z) ** 2;
        if (d2 < bestAnchorDist) { bestAnchorDist = d2; anchor.set(x, y, z); }
        if (nrm && nrmAttr) { nrm[outI * 3] = nrmAttr.getX(vi); nrm[outI * 3 + 1] = nrmAttr.getY(vi); nrm[outI * 3 + 2] = nrmAttr.getZ(vi); }
        if (uv && uvAttr) { uv[outI * 2] = uvAttr.getX(vi); uv[outI * 2 + 1] = uvAttr.getY(vi); }
        if (col && colAttr) { col[outI * 3] = colAttr.getX(vi); col[outI * 3 + 1] = colAttr.getY(vi); col[outI * 3 + 2] = colAttr.getZ(vi); }
        outI++;
      }
    }

    centroid.multiplyScalar(1 / Math.max(1, vertCount));
    // Recenter vertices around the petal's exact botanical attachment claw so position=anchor restores the exact original bloom!
    for (let i = 0; i < vertCount; i++) {
      pos[i * 3] -= anchor.x;
      pos[i * 3 + 1] -= anchor.y;
      pos[i * 3 + 2] -= anchor.z;
    }

    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (nrm) pg.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    else pg.computeVertexNormals();
    if (uv) pg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    if (col) pg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));

    const outDir = vTmp.copy(centroid).sub(centerRef);
    const radialDist = Math.hypot(centroid.x, centroid.z);
    if (outDir.lengthSq() < 1e-6) outDir.set(0, 1, 0);
    else outDir.normalize();

    petals.push({ geometry: pg, anchor, centroid, outDir: outDir.clone(), radialDist });
  }

  return petals;
}

/**
 * Builds a LIVE, physically shedding 3D flower head for ANY species (rose, gumamela/hibiscus, tulip, peony,
 * sunflower, lily, daisy, poppy, lotus, iris, orchid, etc.):
 * - Extracts the flower's OWN real full-sized 3D petals directly from `flowerHead()` (ZERO fake separate small petals!).
 * - Real outer windward petals visibly tremble on the bloom, hinge open from their real claw, physically DETACH off
 *   the flower (leaving real visible empty gaps & exposing the inner petals / golden stamens / seed disc!), sail away
 *   at exact 1:1 full size in continuous overlapping wind waves, and smoothly unfurl back once off-screen!
 */
export function makeLiveSheddingFlowerHead(options: {
  kind: FlowerKind;
  form?: FlowerForm;
  variant: number;
  seed: number;
  tone: Tone;
  sky: Sky;
  petalMaterial: THREE.Material | THREE.Material[];
  partMaterial: (part: Exclude<HeadPart, "petal" | "pappusRays" | "pappus">) => THREE.Material;
  direction?: 1 | -1;
}) {
  const { kind, form, variant, seed, tone, sky, petalMaterial, partMaterial, direction = -1 } = options;
  const rnd = random(seed + 701);
  const group = new THREE.Group();
  group.userData.kind = kind;

  const headParts = flowerHead(kind, variant, seed, form);
  const extracted: ExtractedPetal[] = [];
  for (const { part, geometry } of headParts) {
    if (part === "petal") {
      extracted.push(...splitRealPetals(geometry));
      geometry.dispose();
    } else if (part !== "pappusRays" && part !== "pappus") {
      const mesh = new THREE.Mesh(geometry, partMaterial(part));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // Coherent 3D wind vector sweeping diagonally upward & across into the golden-hour sunbeams.
  const windDir = new THREE.Vector3(direction * 0.85, 0.42, 0.14).normalize();

  type LivePetalMesh = {
    mesh: THREE.Mesh;
    anchor: THREE.Vector3;
    peelDir: THREE.Vector3;
    hingeAxis: THREE.Vector3;
    sheds: boolean;
    tDetach: number;
    speed: number;
    buoyancy: number;
    ribbonY: number;
    ribbonZ: number;
    flutterFreq: number;
    spinRate: number;
    ph: number;
  };

  const N = extracted.length;
  // Choose outer windward REAL petals to peel (keeping inner heart/bud petals anchored so the bloom never looks stripped bare!).
  const byOuter = extracted.map((_, i) => i).sort((a, b) => extracted[b].radialDist - extracted[a].radialDist);
  const outerPoolSize = N >= 14 ? Math.ceil(N * 0.56) : N;
  const outerPool = byOuter.slice(0, outerPoolSize);
  // Sort the outer pool by physical wind exposure so the windward flank peels first!
  outerPool.sort((a, b) => {
    const ea = extracted[a].outDir.dot(windDir) + extracted[a].outDir.y * 0.25;
    const eb = extracted[b].outDir.dot(windDir) + extracted[b].outDir.y * 0.25;
    return eb - ea;
  });

  // Multi-whorl blooms shed ~46% of their real outer petals in continuous waves; 4-6 petal flowers (gumamela, tulip, lily)
  // shed 2-3 real full-sized petals in gentle staggered turns so 1-2 fly at a time while the rest stay lushly attached!
  const shedCount = N >= 14 ? Math.min(outerPool.length, Math.max(6, Math.round(N * 0.44))) : Math.min(N, Math.max(2, Math.round(N * 0.55)));
  const shedRank = new Map<number, number>();
  for (let r = 0; r < shedCount; r++) shedRank.set(outerPool[r], r);

  const CYCLE_DUR = N < 10 ? 12.6 : 11.4;
  const WAVE_COUNT = N < 10 ? Math.max(2, shedCount) : 3;
  const WAVE_GAP = CYCLE_DUR / WAVE_COUNT;
  const FLY_DUR = 5.4;
  const PRE_WINDOW = 0.62;
  const REGROW_START = FLY_DUR + 0.4;
  const REGROW_DUR = 1.65;
  const DRAG_TAU = 0.72;

  const livePetals: LivePetalMesh[] = [];
  for (let i = 0; i < N; i++) {
    const p = extracted[i];
    const pMat = Array.isArray(petalMaterial) ? petalMaterial[i % petalMaterial.length] : petalMaterial;
    const mesh = new THREE.Mesh(p.geometry, pMat);
    mesh.position.copy(p.anchor);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.noFrame = true;
    group.add(mesh);

    const rank = shedRank.get(i);
    const sheds = rank !== undefined;
    const wave = sheds ? rank % WAVE_COUNT : 0;
    const perWave = Math.max(1, Math.ceil(shedCount / WAVE_COUNT));
    const posInWave = sheds ? Math.floor(rank / WAVE_COUNT) / Math.max(1, perWave - 1) : 0;
    const micro = (rnd() - 0.5) * 0.18;
    const tDetach = sheds
      ? ((wave * WAVE_GAP + posInWave * Math.min(2.6, WAVE_GAP * 0.72) + micro) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR
      : 99;

    const peelDir = p.outDir.clone().lerp(windDir, 0.58).normalize();
    // Hinge axis perpendicular to petal outward direction & UP so pre-release curls the petal cleanly outward from its claw!
    const hingeAxis = new THREE.Vector3().crossVectors(UP, p.outDir);
    if (hingeAxis.lengthSq() < 1e-4) hingeAxis.set(1, 0, 0);
    else hingeAxis.normalize();

    livePetals.push({
      mesh,
      anchor: p.anchor,
      peelDir,
      hingeAxis,
      sheds,
      tDetach,
      speed: 0.86 + rnd() * 0.26,
      buoyancy: 0.14 + rnd() * 0.34,
      ribbonY: (rnd() - 0.42) * 0.48,
      ribbonZ: (rnd() - 0.5) * 0.85,
      flutterFreq: 1.85 + rnd() * 0.95,
      spinRate: (rnd() > 0.5 ? 1 : -1) * (0.48 + rnd() * 0.72),
      ph: rnd() * Math.PI * 2,
    });
  }

  // Subtle backlit pollen/nectar dust shimmer drifting strictly along the same coherent wind stream.
  const night = sky === "night", sunset = sky === "sunset";
  const moteCount = 24;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = Array.from({ length: moteCount }, () => [rnd(), rnd() - 0.5, rnd() - 0.5, rnd() * Math.PI * 2, 0.55 + rnd() * 0.45]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteSprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const rimCol = new THREE.Color(tone.edge).lerp(new THREE.Color(night ? "#d4c4ff" : sunset ? "#ffd99c" : "#fff9e6"), 0.52);
  const moteMat = new THREE.PointsMaterial({
    map: moteSprite,
    size: night ? 0.085 : sunset ? 0.072 : 0.058,
    transparent: true,
    opacity: night ? 0.68 : sunset ? 0.42 : 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: rimCol.multiplyScalar(night ? 1.45 : 1.15),
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  motes.userData.noFrame = true;
  group.add(motes);

  const gustStrengthAt = (t: number) => 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * ((Math.PI * 2) / WAVE_GAP) - 0.45));
  const qHinge = new THREE.Quaternion(), qFly = new THREE.Quaternion(), eTmp = new THREE.Euler(), detachPos = new THREE.Vector3();

  const update = (t: number) => {
    const cycleT = ((t + 2.2) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR;
    const gust = gustStrengthAt(t);

    for (let i = 0; i < livePetals.length; i++) {
      const s = livePetals[i];
      if (!s.sheds) {
        // Anchored inner petals breathe and quiver subtly in the wind.
        const trem = (0.014 + 0.024 * gust) * Math.sin(t * 2.3 + s.ph);
        s.mesh.visible = true;
        s.mesh.position.copy(s.anchor);
        s.mesh.quaternion.setFromAxisAngle(s.hingeAxis, trem);
        s.mesh.scale.setScalar(1);
        continue;
      }

      const localAge = ((cycleT - s.tDetach) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR;

      if (localAge < FLY_DUR) {
        // Detached REAL full-sized petal soaring smoothly off its exact botanical socket!
        const age = localAge;
        const sDrag = age - DRAG_TAU * (1 - Math.exp(-age / DRAG_TAU));
        const along = sDrag * s.speed;
        const spreadRamp = THREE.MathUtils.smoothstep(age, 0, 1.7);

        const wave1 = Math.sin(t * 1.02 - along * 1.0) * 0.24 * spreadRamp;
        const wave2 = Math.cos(t * 0.62 - along * 0.58 + 1.1) * 0.14 * spreadRamp;
        const flutterY = Math.sin(t * s.flutterFreq + s.ph) * 0.06 * spreadRamp;
        const thermalRise = sDrag * s.buoyancy * 0.22;

        detachPos.copy(s.anchor).addScaledVector(s.peelDir, 0.036);
        s.mesh.visible = true;
        s.mesh.position.set(
          detachPos.x + windDir.x * along,
          detachPos.y + windDir.y * along + thermalRise + s.ribbonY * spreadRamp + wave1 + flutterY,
          detachPos.z + windDir.z * along + s.ribbonZ * spreadRamp + wave2 * 1.12,
        );

        // Smooth C1 hand-off from hinged release pose -> graceful aerodynamic leaf-flutter tumble!
        qHinge.setFromAxisAngle(s.hingeAxis, 0.34);
        const rollZ = direction * (-0.38 - 0.28 * Math.sin(t * s.flutterFreq + s.ph) - 0.14 * gust);
        const pitchX = 0.45 + Math.cos(t * s.flutterFreq * 0.85 + s.ph) * 0.36;
        const yaw = age * s.spinRate;
        eTmp.set(pitchX, yaw, rollZ, "YXZ");
        qFly.setFromEuler(eTmp).multiply(qHinge);
        const orientT = THREE.MathUtils.smoothstep(age, 0, 0.9);
        s.mesh.quaternion.copy(qHinge).slerp(qFly, orientT);

        // Keep exact 1:1 REAL petal size across the entire visible screen; dissolve smoothly ONLY far off-screen!
        const fadeOut = 1 - THREE.MathUtils.smoothstep(age, FLY_DUR - 1.25, FLY_DUR);
        s.mesh.scale.setScalar(Math.max(0.0001, fadeOut));
      } else if (localAge < REGROW_START) {
        // Off-screen clear before unfurling silently back from the calyx.
        s.mesh.visible = false;
      } else if (localAge < REGROW_START + REGROW_DUR) {
        // Silky botanical unfurl right from its exact attachment claw (scale 0 -> 1, gently opening outward!).
        const grow = THREE.MathUtils.smoothstep(localAge, REGROW_START, REGROW_START + REGROW_DUR);
        s.mesh.visible = grow > 0.002;
        s.mesh.position.copy(s.anchor);
        // Starts slightly curled inward toward bud center (-0.28 rad), smoothly opening to natural 0.0 pose
        s.mesh.quaternion.setFromAxisAngle(s.hingeAxis, -0.28 * (1 - grow));
        s.mesh.scale.setScalar(Math.max(0.0001, grow));
      } else {
        // Rooted on the flower; right before peeling, visibly trembles, hinges outward, and lifts cleanly off the receptacle!
        const pre = THREE.MathUtils.smoothstep(localAge, CYCLE_DUR - PRE_WINDOW, CYCLE_DUR);
        const quiver = Math.sin(t * 14.5 + s.ph) * 0.055 * pre + Math.sin(t * 2.4 + s.ph) * 0.018 * gust;
        s.mesh.visible = true;
        s.mesh.position.copy(s.anchor).addScaledVector(s.peelDir, pre * pre * 0.036);
        s.mesh.quaternion.setFromAxisAngle(s.hingeAxis, pre * 0.34 + quiver);
        s.mesh.scale.setScalar(1);
      }
    }

    for (let i = 0; i < moteCount; i++) {
      const [u0, laneY, laneZ, ph, sp] = moteSeeds[i];
      const k = (u0 + t * (0.052 * sp)) % 1;
      const along = 0.16 + k * 4.2;
      const ramp = THREE.MathUtils.smoothstep(k, 0, 0.35);
      const wave = Math.sin(t * 1.02 - along * 1.0) * 0.2 * ramp;
      motePos[i * 3] = windDir.x * along;
      motePos[i * 3 + 1] = 0.14 + windDir.y * along + laneY * 0.65 * ramp + wave;
      motePos[i * 3 + 2] = windDir.z * along + laneZ * 0.9 * ramp + Math.cos(t * 0.6 + ph) * 0.1 * ramp;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  update(0);

  return {
    object: group,
    update,
    gustAt: (t: number) => gustStrengthAt(t),
    dispose() {
      for (const s of livePetals) s.mesh.geometry.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      moteSprite.dispose();
    },
  };
}
