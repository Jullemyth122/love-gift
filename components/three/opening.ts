// How a gift can open, when its description asks for it: a wrapped box that drops in, wiggles, then pops (the lid
// flies off and its four sides fall flat, like a real pop-up "explosion box") while the flowers rise out of it; and
// bursts that fly out as the gift appears: the flowers' own petals, confetti, little hearts, soap bubbles or sparkles.
import * as THREE from "three";
import type { Burst } from "@/lib/flower-spec";
import { petalGeometry, random, softDisc } from "./flora";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeOutBack = (x: number) => { const k = clamp01(x) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };
/** Starts and ends at rest: 0 → 1 with no jolt at either end. */
export const smoother = (x: number) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
/**
 * Falling, then landing: speeds up from rest like a real fall, touches down at 62% of the way, then one small soft
 * bounce and a tiny settle (a big box doesn't bounce like a ball). 0 → 1.
 */
export function softLand(x: number) {
  x = clamp01(x);
  if (x < 0.62) { const k = x / 0.62; return k * k; }
  if (x < 0.86) return 1 - 0.075 * Math.sin(((x - 0.62) / 0.24) * Math.PI);
  return 1 - 0.018 * Math.sin(((x - 0.86) / 0.14) * Math.PI);
}
/** How hard something squashes as it lands (softLand's two touchdowns), smooth on both sides. */
const impact = (x: number) => 0.085 * Math.exp(-(((x - 0.64) / 0.06) ** 2)) + 0.025 * Math.exp(-(((x - 0.87) / 0.045) ** 2));

/**
 * The opening, in seconds from the moment the box is opened: the burst flies out as the lid leaves, the gift grows
 * out over `growFor`, and the flattened box folds away into the floor by `end`.
 */
export const OPENING = { burstAt: 0.36, growAt: 0.4, growFor: 1.2, foldFrom: 1.45, end: 2.25 } as const;
/** How long the box takes to drop in and land, before it starts to wiggle. */
export const LANDING = 0.9;

/** A small puffy 3D heart, about 0.2 across, centered, facing +z. Shared by every heart in a scene. */
export function heartGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.5, 0.18);
  shape.bezierCurveTo(-0.46, 0.46, -0.12, 0.55, 0, 0.28);
  shape.bezierCurveTo(0.12, 0.55, 0.46, 0.46, 0.5, 0.18);
  shape.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
  // Low-poly on purpose (~170 triangles): at this size the facets don't show, and every heart shares it.
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 1, curveSegments: 5 });
  geometry.center();
  geometry.scale(0.2, 0.2, 0.2);
  return geometry;
}

/** Something standing on the floor beside the box: a disc at (x, z) of radius r, in the box's own floor space. */
export type Footprint = { x: number; z: number; r: number };

/**
 * Where the box stands and how wide it is, so it never cuts through anything on the floor (WALL-E and EVE, a frog):
 * as wide as `desired` if it fits, otherwise set back (toward −z, away from the camera) and narrower, never below
 * `least`. The gift grows from the floor's center, so that always stays inside the box.
 */
export function fitBox(desired: number, around: Footprint[], least = 0.9, gap = 0.1) {
  const clear = (half: number, z: number) => Math.abs(z) + 0.15 <= half
    && around.every(o => Math.hypot(Math.max(Math.abs(o.x) - half, 0), Math.max(Math.abs(o.z - z) - half, 0)) >= o.r + gap);
  const widest = (z: number) => {
    if (clear(desired / 2, z)) return desired;
    let lo = 0, hi = desired / 2;
    for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (clear(mid, z)) lo = mid; else hi = mid; }
    return lo * 2;
  };
  const centered = { z: 0, width: widest(0) };
  if (centered.width >= desired * 0.85) return centered;
  const best = [-0.25, -0.5, -0.75].map(z => ({ z, width: widest(z) })).reduce((a, b) => (b.width > a.width + 0.05 ? b : a), centered);
  return { z: best.z, width: Math.max(least, best.width) };
}

export type BoxLook = { paper: string; ribbon: string; metallicPaper?: boolean; metallicRibbon?: boolean };
export type GiftBox = {
  object: THREE.Group;
  width: number;
  height: number;
  /** Seconds after opening when the flattened box has folded away. */
  end: number;
  /**
   * Lays the box out. `open` is seconds since it was opened (null while it's still closed); `idle` is seconds since it
   * started dropping in, for the landing and the little wiggle that says "open me".
   */
  pose(open: number | null, idle: number): void;
  dispose(): void;
};

/**
 * A wrapped gift box `width` across, standing on y = 0, with a ribbon cross, a bow on the lid and a cream lining.
 * `quick`: the scene grows up from the ground around it (a pond, a meadow, a waterfall), so its flattened sides fold
 * away sooner instead of lying over the ground as it grows.
 */
export function giftBox(width: number, look: BoxLook, quick = false): GiftBox {
  const foldFrom = quick ? 0.9 : OPENING.foldFrom, end = quick ? 1.5 : OPENING.end;
  const w = width, h = w * 0.78, t = w * 0.03, lidH = h * 0.2, over = w * 0.045, band = w * 0.16;
  // Metal (gold, silver) on big flat faces mostly mirrors the darker room around it and reads brown, so it's made a
  // little lighter and less mirror-like than the color itself: gold stays gold from every side.
  const metal = (hex: string) => new THREE.Color(hex).lerp(new THREE.Color("#fff4cf"), 0.28);
  const paper = new THREE.MeshPhysicalMaterial({
    color: look.metallicPaper ? metal(look.paper) : look.paper, roughness: look.metallicPaper ? 0.36 : 0.55, metalness: look.metallicPaper ? 0.5 : 0,
    sheen: 0.35, sheenColor: new THREE.Color("#ffffff"), clearcoat: 0.25, clearcoatRoughness: 0.4,
  });
  const liner = new THREE.MeshStandardMaterial({ color: "#fbf3ea", roughness: 0.85 });
  const ribbon = new THREE.MeshPhysicalMaterial({
    color: look.metallicRibbon ? metal(look.ribbon) : look.ribbon, roughness: 0.3, metalness: look.metallicRibbon ? 0.5 : 0, sheen: 1,
    sheenColor: new THREE.Color(look.ribbon).lerp(new THREE.Color("#ffffff"), 0.5), sheenRoughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.25,
    side: THREE.DoubleSide,
  });
  const geometries: THREE.BufferGeometry[] = [];
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) => {
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  };

  const object = new THREE.Group();
  const body = new THREE.Group();
  object.add(body);
  // The floor of the box: lined inside (its top face), so it reads as an open box once the sides fall.
  const floor = part(new THREE.BoxGeometry(w, t, w), [paper, paper, liner, paper, paper, paper]);
  floor.position.y = t / 2;
  body.add(floor);
  // Four sides, each hinged at its bottom outer edge so it can fall outward. Built as the front side (outside +z,
  // lining -z) and turned into place; a falling side rotates about its hinge's x axis.
  const hinges: THREE.Group[] = [];
  for (let k = 0; k < 4; k++) {
    const slot = new THREE.Group();
    slot.rotation.y = (k * Math.PI) / 2;
    body.add(slot);
    const hinge = new THREE.Group();
    hinge.position.set(0, 0, w / 2);
    slot.add(hinge);
    const span = k % 2 ? w - 2 * t : w; // the side walls sit between the front and back, so corners never overlap
    const side = part(new THREE.BoxGeometry(span, h, t), [paper, paper, paper, paper, paper, liner]);
    side.position.set(0, h / 2, -t / 2);
    const strip = part(new THREE.BoxGeometry(band, h, t * 0.5), ribbon);
    strip.position.set(0, h / 2, t * 0.3);
    hinge.add(side, strip);
    hinges.push(hinge);
  }

  // The lid, slightly larger than the box, with the ribbon crossing it and a bow on top.
  const lid = new THREE.Group();
  body.add(lid);
  const size = w + over * 2, capY = lidH / 2 - lidH * 0.45;
  const cap = part(new THREE.BoxGeometry(size, lidH, size), paper);
  cap.position.y = capY;
  lid.add(cap);
  for (const turn of [0, Math.PI / 2]) {
    const cross = part(new THREE.BoxGeometry(size * 1.004, lidH * 1.03, band), ribbon);
    cross.position.y = capY; cross.rotation.y = turn;
    lid.add(cross);
  }
  const bow = new THREE.Group();
  bow.position.y = lidH * 0.55;
  lid.add(bow);
  const loopGeometry = new THREE.TorusGeometry(w * 0.14, w * 0.042, 14, 36);
  geometries.push(loopGeometry);
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeometry, ribbon);
    loop.castShadow = true;
    loop.position.set(side * w * 0.13, w * 0.085, 0);
    loop.rotation.set(0, side * 0.35, side * 0.5);
    loop.scale.set(1, 0.72, 0.6);
    const tail = part(new THREE.BoxGeometry(w * 0.075, w * 0.24, t * 0.35), ribbon);
    tail.position.set(side * w * 0.09, 0.004, w * 0.11);
    tail.rotation.set(-Math.PI / 2, 0, side * 0.55);
    bow.add(loop, tail);
  }
  const knot = part(new THREE.SphereGeometry(w * 0.058, 18, 12), ribbon);
  knot.scale.set(1.2, 0.85, 0.9);
  knot.position.y = w * 0.05;
  bow.add(knot);

  const rest = () => {
    lid.position.set(0, h, 0); lid.rotation.set(0, 0, 0); lid.scale.setScalar(1); lid.visible = true;
    for (const hinge of hinges) hinge.rotation.x = 0;
    body.scale.setScalar(1); body.rotation.set(0, 0, 0);
    object.scale.setScalar(1); object.position.y = 0;
  };
  rest();

  return {
    object, width: w, height: h, end,
    pose(open, idle) {
      rest();
      // Dropping in from above: a real fall, squashing a little as it lands, one soft bounce.
      const drop = idle / LANDING;
      object.position.y = (1 - softLand(drop)) * h * 2.4;
      let wide = 1 + impact(drop) * 0.6, tall = 1 - impact(drop), lean = 0;
      // "Open me": a little hop and wiggle every couple of seconds, easing away as soon as it opens.
      const k = idle > LANDING + 0.5 ? ((idle - LANDING - 0.5) % 1.9) / 1.9 : 1;
      const calm = open === null ? 1 : 1 - smoother(open / 0.16);
      if (k < 0.3 && calm > 0) {
        const s = Math.sin((k / 0.3) * Math.PI) * calm;
        object.position.y += s * h * 0.07;
        lean = Math.sin((k / 0.3) * Math.PI * 3) * 0.05 * s;
        wide += 0.03 * s; tall -= 0.04 * s;
      }
      if (open !== null) {
        // Anticipation: it gathers itself in a squash, then springs up as the lid lets go.
        if (open < 0.2) { const s = smoother(open / 0.2); wide *= 1 + 0.06 * s; tall *= 1 - 0.12 * s; }
        else if (open < 0.5) { const s = easeOutBack((open - 0.2) / 0.3); wide *= 1.06 - 0.06 * s; tall *= 0.88 + 0.12 * s; }
      }
      body.scale.set(wide, tall, wide);
      body.rotation.z = lean;
      if (open === null) return;
      // The lid pops up and off to the side, tumbling as it goes, and shrinks away before it could fall through anything.
      const flight = open - 0.2;
      if (flight > 0) {
        const lift = smoother(flight / 0.06); // takes off over a few frames rather than in one
        lid.position.set(flight * w * 0.95, h + (3.1 * flight - 3.4 * flight * flight) * w * lift, -flight * w * 0.25);
        lid.rotation.set(flight * 0.9, flight * 0.6, -flight * 1.7);
        const fade = 1 - smoother((flight - 0.4) / 0.55);
        lid.scale.setScalar(Math.max(0.001, fade));
        lid.visible = fade > 0.002;
      }
      // The sides tip outward one after another, gathering speed as they fall, and settle flat with a soft bounce.
      hinges.forEach((hinge, k) => { hinge.rotation.x = (Math.PI / 2 - 0.004) * softLand((open - 0.28 - k * 0.06) / 0.6); });
      // Then the whole flattened box folds gently away into the floor, under the gift.
      const away = smoother((open - foldFrom) / (end - foldFrom));
      object.scale.setScalar(Math.max(0.001, 1 - away));
      object.position.y = -away * t;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      paper.dispose(); liner.dispose(); ribbon.dispose();
    },
  };
}

/* ---------- Bursts ---------- */

export type Spray = {
  object: THREE.Object3D;
  /** Steps the burst on by `dt` seconds; false once every piece has landed and faded. A held burst just waits. */
  update(dt: number): boolean;
  /**
   * Lets a held burst go, from `origin` if given. A box's burst is built (and drawn, invisibly) while the box drops in,
   * so nothing has to be made or compiled in the instant the lid pops, which is what made it stutter.
   */
  launch(origin?: THREE.Vector3): void;
  dispose(): void;
};

type Physics = { gravity: number; drag: number; flutter: number; speed: number; life: number; spin: number; size: number };
const physics: Record<Burst, Physics> = {
  petals: { gravity: 2.2, drag: 1.6, flutter: 0.7, speed: 1, life: 3.2, spin: 4, size: 1 },
  confetti: { gravity: 2.6, drag: 1.9, flutter: 1, speed: 1.05, life: 3.4, spin: 9, size: 1 },
  hearts: { gravity: 1.5, drag: 1.5, flutter: 0.35, speed: 0.9, life: 3.2, spin: 2.2, size: 1 },
  bubbles: { gravity: -0.35, drag: 2.2, flutter: 0.5, speed: 0.5, life: 3.4, spin: 0, size: 1 },
  sparkles: { gravity: 0.6, drag: 2.4, flutter: 0.25, speed: 1.15, life: 2.2, spin: 0, size: 1 },
};
/** How many pieces each burst throws, before sharing between kinds and lighter devices. */
export const burstCounts: Record<Burst, number> = { petals: 70, confetti: 110, hearts: 34, bubbles: 30, sparkles: 110 };
const palettes: Record<Exclude<Burst, "petals">, string[]> = {
  confetti: ["#f4a6b8", "#f6cf3a", "#8fb2ff", "#c0a1d4", "#7fd1b9", "#ff9b73", "#ffffff", "#e6c27a"],
  hearts: ["#e0496b", "#f27a96", "#ff9db2", "#c92f55", "#ffc2d1"],
  bubbles: ["#ffffff", "#eaf6ff", "#fff0fa", "#f0fff6"],
  sparkles: ["#fff3c4", "#ffffff", "#ffd27a", "#cfe2ff"],
};

/**
 * One burst: `count` pieces of one `kind` thrown from `origin` (up and out of a box's mouth, or all around a gift as
 * it blooms), tumbling down under gravity and air drag, landing on the floor at `floor`, and fading away.
 * `colors` are the flowers' own, for petals. Everything is drawn in one call per burst, nothing allocated per frame.
 */
export function burstSpray(kind: Burst, o: { colors: string[]; tint?: string[]; origin: THREE.Vector3; floor: number; scale: number; spread: "up" | "around" | "fall"; count: number; seed: number; held?: boolean }): Spray {
  // Thrown all around a gift as it blooms (no box to fountain out of), pieces drift out gently and hang in the air
  // longer, so they stay in view around the flowers instead of dropping straight out of the frame.
  // "fall": petals softly detach from a tapped/waved flower and flutter gently downward to the floor (zero pop!).
  const around = o.spread === "around";
  const falling = o.spread === "fall";
  const p = falling
    ? { ...physics[kind], gravity: 1.18, drag: 2.15, flutter: 1.35, speed: 0.28, life: 4.2, spin: 2.2 }
    : around
      ? { ...physics[kind], gravity: physics[kind].gravity * 0.3, speed: physics[kind].speed * 0.95, life: physics[kind].life * 1.25 }
      : physics[kind];
  const rnd = random(o.seed), count = Math.max(4, o.count);
  const pos = new Float32Array(count * 3), vel = new Float32Array(count * 3);
  const age = new Float32Array(count), life = new Float32Array(count), delay = new Float32Array(count), size = new Float32Array(count), phase = new Float32Array(count);
  const spinAxis: THREE.Vector3[] = [], start: THREE.Quaternion[] = [], lying: THREE.Quaternion[] = [], landed = new Uint8Array(count);
  // Colors said for the burst win ("pink petals", "gold confetti"), each in a few lighter and deeper shades so it
  // doesn't read flat; otherwise petals are the flowers' own colors and the rest their usual mix.
  const said = (o.tint ?? []).flatMap(hex => [hex, `#${new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), 0.3).getHexString()}`, `#${new THREE.Color(hex).multiplyScalar(0.82).getHexString()}`]);
  const palette = said.length ? said : kind === "petals" ? (o.colors.length ? o.colors : ["#f4a6b8"]) : palettes[kind];
  const colors = Array.from({ length: count }, (_, i) => new THREE.Color(palette[i % palette.length]).lerp(new THREE.Color("#ffffff"), kind === "petals" ? rnd() * 0.18 : 0));
  for (let i = 0; i < count; i++) {
    const dir = new THREE.Vector3();
    if (o.spread === "up") {
      // A fountain out of the box's mouth: within ~55° of straight up, all the way round.
      const theta = Math.sqrt(rnd()) * 0.95, phi = rnd() * Math.PI * 2;
      dir.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
    } else if (o.spread === "fall") {
      // Detach gently outward & downward from the bloom rim — zero upward confetti pop!
      const phi = rnd() * Math.PI * 2;
      dir.set(Math.cos(phi) * (0.45 + rnd() * 0.55), -(0.35 + rnd() * 0.65), Math.sin(phi) * (0.45 + rnd() * 0.55)).normalize();
    } else {
      // All around the flowers, leaning upward, and never straight at the camera.
      const phi = rnd() * Math.PI * 2;
      dir.set(Math.cos(phi), 0.35 + rnd() * 0.9, Math.sin(phi) * 0.75 - 0.25).normalize();
    }
    const speed = falling
      ? (0.22 + rnd() * 0.38) * o.scale
      : (2.1 + rnd() * 2.5) * p.speed * o.scale;
    vel.set([dir.x * speed, dir.y * speed, dir.z * speed], i * 3);
    if (falling) {
      const a = rnd() * Math.PI * 2, r = (0.12 + rnd() * 0.22) * o.scale;
      pos.set([o.origin.x + Math.cos(a) * r, o.origin.y - 0.04 + (rnd() - 0.5) * 0.14 * o.scale, o.origin.z + Math.sin(a) * r], i * 3);
      delay[i] = rnd() * 0.32;
    } else {
      pos.set([o.origin.x + (rnd() - 0.5) * 0.25 * o.scale, o.origin.y + (rnd() - 0.5) * 0.1, o.origin.z + (rnd() - 0.5) * 0.25 * o.scale], i * 3);
      delay[i] = rnd() * (kind === "bubbles" ? 0.5 : 0.18);
    }
    life[i] = p.life * (0.75 + rnd() * 0.5);
    size[i] = (0.7 + rnd() * 0.6) * o.scale;
    phase[i] = rnd() * 20;
    spinAxis.push(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
    start.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)));
    lying.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, phase[i], 0)));
  }

  const ground = o.floor + 0.012;
  let held = Boolean(o.held);
  const launch = (origin?: THREE.Vector3) => {
    if (origin) for (let i = 0; i < count; i++) {
      pos[i * 3] += origin.x - o.origin.x; pos[i * 3 + 1] += origin.y - o.origin.y; pos[i * 3 + 2] += origin.z - o.origin.z;
    }
    held = false;
  };
  /** Moves every piece on by dt; returns whether any is still in the air or fading. */
  const step = (dt: number) => {
    if (held) return true;
    let alive = false;
    const drag = Math.exp(-p.drag * dt);
    for (let i = 0; i < count; i++) {
      age[i] += dt;
      const t = age[i] - delay[i];
      if (t < life[i]) alive = true;
      if (t <= 0 || t >= life[i] || landed[i]) continue;
      const k = i * 3;
      vel[k + 1] -= p.gravity * dt;
      vel[k] *= drag; vel[k + 1] *= drag; vel[k + 2] *= drag;
      // Light things flutter side to side as they fall.
      pos[k] += (vel[k] + Math.sin(t * 4 + phase[i]) * p.flutter * 0.35) * dt;
      pos[k + 1] += vel[k + 1] * dt;
      pos[k + 2] += (vel[k + 2] + Math.cos(t * 3.3 + phase[i]) * p.flutter * 0.25) * dt;
      if (pos[k + 1] <= ground && vel[k + 1] < 0) { pos[k + 1] = ground; landed[i] = 1; }
    }
    return alive;
  };
  /** 0 → 1 as a piece appears, 1 → 0 as it fades at the end of its life (bubbles swell a little, then pop). */
  const presence = (i: number) => {
    const t = age[i] - delay[i];
    if (t <= 0 || t >= life[i]) return 0;
    if (kind === "bubbles") { const end = life[i] - t; return Math.min(1, t / 0.25) * (end < 0.09 ? 1.25 : 1); }
    return Math.min(1, t / 0.12, (life[i] - t) / 0.55);
  };

  if (kind === "sparkles") {
    const positions = new Float32Array(count * 3), tints = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(tints, 3));
    const sprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
    const material = new THREE.PointsMaterial({ map: sprite, size: 0.16 * o.scale, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending });
    material.color.setScalar(1.8);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false; points.userData.noAO = true;
    const draw = () => {
      for (let i = 0; i < count; i++) {
        const t = age[i] - delay[i], twinkle = 0.55 + 0.45 * Math.sin(t * 18 + phase[i]);
        const glow = presence(i) * twinkle;
        positions.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], i * 3);
        tints.set([colors[i].r * glow, colors[i].g * glow, colors[i].b * glow], i * 3);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    };
    draw();
    return {
      object: points,
      update(dt) { const alive = step(dt); draw(); return alive; },
      launch,
      dispose() { geometry.dispose(); material.dispose(); sprite.dispose(); },
    };
  }

  let geometry: THREE.BufferGeometry, material: THREE.Material;
  if (kind === "petals") {
    geometry = petalGeometry({ width: 0.3, length: 0.34, cup: 0.75, curl: 0.02, reflex: 0.03, roll: 0.08, seed: 5, shade: 1 });
    geometry.scale(0.55, 0.55, 0.55);
    material = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide, vertexColors: Boolean(geometry.getAttribute("color")) });
  } else if (kind === "confetti") {
    geometry = new THREE.PlaneGeometry(0.06, 0.1);
    material = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide });
  } else if (kind === "hearts") {
    geometry = heartGeometry();
    material = new THREE.MeshStandardMaterial({ roughness: 0.38 });
  } else {
    geometry = new THREE.SphereGeometry(0.068, 22, 16);
    // Physically grounded thin-film iridescent soap bubble: crystal-clear center, rainbow interference rim & sharp sky glints!
    material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */`
        varying vec3 vNormalW;
        varying vec3 vViewW;
        varying vec3 vLocalP;
        void main() {
          #ifdef USE_INSTANCING
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            mat3 nm = mat3(modelMatrix) * mat3(instanceMatrix);
          #else
            vec4 wp = modelMatrix * vec4(position, 1.0);
            mat3 nm = mat3(modelMatrix);
          #endif
          vNormalW = normalize(nm * normal);
          vViewW = normalize(cameraPosition - wp.xyz);
          vLocalP = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform float uTime;
        varying vec3 vNormalW;
        varying vec3 vViewW;
        varying vec3 vLocalP;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(vViewW);
          float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 3.2);
          // Thin-film soap interference rainbow shifting delicately across the curved film!
          float film = (1.0 - ndv) * 4.8 + sin(vLocalP.y * 5.2 + vLocalP.x * 3.4 + uTime * 1.4) * 0.75;
          vec3 irid = 0.56 + 0.44 * cos(vec3(0.0, 2.094, 4.188) + film * 1.65);
          // Dual sharp sky/studio specular glints
          vec3 L1 = normalize(vec3(-0.45, 0.80, 0.40));
          vec3 L2 = normalize(vec3(0.55, 0.45, 0.70));
          float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 180.0);
          float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 64.0);
          vec3 col = irid * (0.28 + fresnel * 1.05) + vec3(1.5, 1.55, 1.65) * (s1 * 1.6 + s2 * 0.55);
          float alpha = clamp(0.04 + fresnel * 0.62 + s1 * 0.92 + s2 * 0.38, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false; // the pieces move every frame
  mesh.userData.noAO = true;
  colors.forEach((c, i) => mesh.setColorAt(i, c));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3();
  const draw = () => {
    for (let i = 0; i < count; i++) {
      const t = Math.max(0, age[i] - delay[i]);
      at.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (kind === "bubbles") { q.identity(); at.y += Math.sin(t * 2.6 + phase[i]) * 0.02; }
      else {
        q.copy(start[i]).multiply(spin.setFromAxisAngle(spinAxis[i], t * p.spin));
        // Landed pieces lie flat on the floor (hearts stay upright, like little dropped charms).
        if (landed[i] && kind !== "hearts") q.slerp(lying[i], 0.85);
      }
      scale.setScalar(Math.max(0.0001, size[i] * presence(i)));
      mesh.setMatrixAt(i, m.compose(at, q, scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  draw();
  return {
    object: mesh,
    update(dt) {
      const alive = step(dt);
      if (kind === "bubbles" && material instanceof THREE.ShaderMaterial) material.uniforms.uTime.value += dt;
      draw();
      return alive;
    },
    launch,
    dispose() { geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}
