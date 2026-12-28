// Small companions for a scene: frogs and toads, songbirds and hummingbirds, butterflies and koi.
// Built in code from a handful of merged meshes and small shared textures, so they stay cheap on phones.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mix } from "@/lib/flower-spec";
import { leafletGeometry, paint, random, softDisc } from "./flora";

export type PokeHit = {
  /** Normalized screen-space tap offset relative to critter center (-1..+1): +x is right, +y is down. */
  screenDx: number;
  screenDy: number;
  /** World-space push direction away from the tap (horizontal XZ unit vector). */
  pushDir: THREE.Vector3;
};

/**
 * `poke`: tapped by the viewer; reacts and returns seconds until hearts float up, or `-1` if it spawns its own custom burst (no hearts).
 * `hitObject`: optional moving child to hit-test for taps when a critter walks around inside `object`.
 * `onPointer`: optional live pointer ray callback for interactive cursor reactions (e.g. playful dodging).
 */
export type Critter = {
  object: THREE.Object3D;
  hitObject?: THREE.Object3D;
  update(t: number): void;
  poke?(hit?: PokeHit): number | void;
  hearts?(): boolean;
  onPointer?(ray: THREE.Ray | null, camRight: THREE.Vector3, camUp: THREE.Vector3): void;
  dispose?(): void;
};

/* ---------- Shared helpers ---------- */

/** Paints one flat color into a geometry's vertex colors, adding uv/color so pieces can merge. */
export function tinted(geometry: THREE.BufferGeometry, color: THREE.Color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(n * 2).fill(0.5), 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3));
  if (geometry !== g) geometry.dispose();
  return g;
}

/** A capsule spanning two points: limbs, toes, legs and antennae. */
export function segment(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 8) {
  const length = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(radius, Math.max(0.001, length - radius * 2), 3, sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---------- Frogs and toads ---------- */

/** A golden iris with a horizontal black pupil and fine dark flecks, as frogs have. */
function irisTexture(toad: boolean) {
  const rnd = random(toad ? 5 : 6);
  return paint(128, (g, s) => {
    const c = s / 2, iris = g.createRadialGradient(c, c, 0, c, c, c);
    iris.addColorStop(0, toad ? "#c9862a" : "#d6a23a"); iris.addColorStop(0.6, toad ? "#9a5f1c" : "#b7832a"); iris.addColorStop(0.92, "#3a2410"); iris.addColorStop(1, "#140c06");
    g.fillStyle = iris; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 140; i++) { g.fillStyle = "#2a180a55"; const a = rnd() * Math.PI * 2, r = rnd() * c * 0.9; g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 2, 2); }
    g.fillStyle = "#050302"; g.beginPath(); g.ellipse(c, c, s * 0.3, s * 0.17, 0, 0, Math.PI * 2); g.fill();
  });
}

/** Fine skin detail: soft light speckles for a frog, dark warty blotches for a toad. Multiplied over vertex color. */
function skinDetail(toad: boolean) {
  const rnd = random(toad ? 13 : 12);
  return paint(256, (g, s) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < (toad ? 90 : 40); i++) {
      g.fillStyle = toad ? "#5a4a2a66" : "#3f6a2a22";
      g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 3 + rnd() * (toad ? 12 : 7), 3 + rnd() * 8, rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() > 0.5 ? "#ffffff30" : "#00000012"; g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5); }
  });
}

/** A sitting frog (smooth, glossy, lime and cream) or toad (warty, olive, matte), modeled after a real pose. */
export function amphibian(species: string, seed: number, tint?: string): Critter {
  const toad = species === "toad";
  const top = new THREE.Color(tint ?? (toad ? "#6b6534" : "#4fb52c")), flank = new THREE.Color(tint ? mix(tint, "#ffffff", 0.3) : toad ? "#8a7a44" : "#8fd04a");
  const belly = new THREE.Color(toad ? "#d8cc9c" : "#f1ebb4"), pad = new THREE.Color(toad ? "#c9b98a" : "#e9e19a");

  // Body: one sphere shaped into a sitting frog — wide flat head, raised back, flattened belly.
  const body = new THREE.SphereGeometry(1, 56, 36);
  const p = body.attributes.position, colors: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), rnd = random(seed);
  const k = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const front = Math.max(0, v.z);
    let x = v.x * 0.15 * (1 - 0.12 * front), y = v.y * 0.1 * (1 + 0.12 * front), z = v.z * 0.19;
    if (v.y < 0) y *= 0.62;
    y += 0.022 * Math.exp(-(((v.z + 0.25) / 0.45) ** 2)) * Math.max(0, v.y); // the hunch of the back
    if (toad) { const wart = Math.max(0, Math.sin(v.x * 19 + k[0]) * Math.sin(v.y * 17 + k[1]) * Math.sin(v.z * 21 + k[2])); x *= 1 + wart * 0.06; y *= 1 + wart * 0.06; z *= 1 + wart * 0.04; }
    p.setXYZ(i, x, y + 0.115, z);
    c.copy(belly).lerp(flank, THREE.MathUtils.smoothstep(v.y, -0.35, 0.05)).lerp(top, THREE.MathUtils.smoothstep(v.y, 0.15, 0.6));
    colors.push(c.r, c.g, c.b);
  }
  body.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  body.computeVertexNormals();

  // Limbs: thick folded thighs, long feet with five splayed toes; slim arms with four fingers. Toe tips end in pads.
  const limbs: THREE.BufferGeometry[] = [];
  const toes = (from: THREE.Vector3, heading: number, count: number, length: number, side: number) => {
    for (let t = 0; t < count; t++) {
      const a = heading + side * (t / (count - 1) - 0.5) * 1.3;
      const tip = from.clone().add(V(Math.sin(a) * length * side, -0.004, Math.cos(a) * length));
      limbs.push(tinted(segment(from, tip, 0.0055, 6), flank));
      limbs.push(tinted(new THREE.SphereGeometry(0.0085, 8, 6).translate(tip.x, tip.y + 0.002, tip.z), pad));
    }
  };
  for (const side of [-1, 1]) {
    const hip = V(side * 0.1, 0.09, -0.11), knee = V(side * 0.19, 0.07, 0.0), ankle = V(side * 0.12, 0.022, -0.1), foot = V(side * 0.17, 0.012, 0.02);
    limbs.push(tinted(segment(hip, knee, 0.042), flank), tinted(segment(knee, ankle, 0.026), flank), tinted(segment(ankle, foot, 0.016), flank));
    toes(foot, 0.25, 5, 0.06, side);
    const shoulder = V(side * 0.085, 0.085, 0.1), elbow = V(side * 0.14, 0.05, 0.14), wrist = V(side * 0.145, 0.014, 0.2);
    limbs.push(tinted(segment(shoulder, elbow, 0.02), flank), tinted(segment(elbow, wrist, 0.016), flank));
    toes(wrist, 0.35, 4, 0.04, side);
    // The raised lid around each eye, in skin color.
    // Only a cap over the top of the eye, so the golden iris (which faces out and slightly up) stays visible.
    limbs.push(tinted(new THREE.SphereGeometry(0.047, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.3).translate(side * 0.07, 0.172, 0.112), top));
  }
  const skinGeometry = mergeGeometries([body.toNonIndexed(), ...limbs])!;
  body.dispose(); limbs.forEach(l => l.dispose());

  const detail = skinDetail(toad);
  const skin = new THREE.MeshPhysicalMaterial({
    vertexColors: true, map: detail, roughness: toad ? 0.75 : 0.36, clearcoat: toad ? 0.15 : 0.85, clearcoatRoughness: 0.25,
    sheen: 0.3, sheenColor: new THREE.Color(toad ? "#b8a878" : "#d8ff9c"),
  });
  const group = new THREE.Group();
  const skinMesh = new THREE.Mesh(skinGeometry, skin);
  group.add(skinMesh);

  // Eyes: glossy dark eyeballs with a golden iris disc facing outward and a bright catchlight.
  const irisMap = irisTexture(toad);
  const eyeball = new THREE.MeshPhysicalMaterial({ color: "#120c06", roughness: 0.08, clearcoat: 1 });
  const iris = new THREE.MeshPhysicalMaterial({ map: irisMap, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const eyeGeometry = new THREE.SphereGeometry(0.042, 24, 16), irisGeometry = new THREE.CircleGeometry(0.034, 32), glintGeometry = new THREE.SphereGeometry(0.006, 8, 6);
  for (const side of [-1, 1]) {
    const center = V(side * 0.07, 0.18, 0.115);
    const eye = new THREE.Mesh(eyeGeometry, eyeball); eye.position.copy(center); group.add(eye);
    const out = V(side * 0.8, 0.35, 0.55).normalize();
    const disc = new THREE.Mesh(irisGeometry, iris);
    disc.position.copy(center).addScaledVector(out, 0.0405); disc.lookAt(center.clone().addScaledVector(out, 1)); group.add(disc);
    const spark = new THREE.Mesh(glintGeometry, glint); spark.position.copy(center).addScaledVector(V(side * 0.5, 0.75, 0.45).normalize(), 0.041); group.add(spark);
    // The eardrum: a darker disc just behind the eye.
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.022, 24), new THREE.MeshPhysicalMaterial({ color: mix("#" + flank.getHexString(), "#3a2a10", 0.35), roughness: 0.4, clearcoat: 0.6 }));
    ear.position.set(side * 0.128, 0.13, 0.04); ear.lookAt(side * 2, 0.13, 0.1); group.add(ear);
  }
  // The long mouth line wrapping around the snout, and two nostrils.
  const mouth = new THREE.CatmullRomCurve3([V(-0.12, 0.1, 0.07), V(-0.07, 0.085, 0.16), V(0, 0.082, 0.195), V(0.07, 0.085, 0.16), V(0.12, 0.1, 0.07)]);
  const line = new THREE.MeshStandardMaterial({ color: toad ? "#3a3418" : "#2f5a1c", roughness: 0.6 });
  group.add(new THREE.Mesh(new THREE.TubeGeometry(mouth, 24, 0.0028, 5), line));
  for (const side of [-1, 1]) { const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), line); nostril.position.set(side * 0.02, 0.135, 0.19); group.add(nostril); }
  // The throat breathes.
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), new THREE.MeshPhysicalMaterial({ color: belly, roughness: 0.45, clearcoat: 0.5 }));
  throat.scale.set(1, 0.5, 0.7); throat.position.set(0, 0.075, 0.14);
  group.add(throat);
  group.traverse(o => { o.castShadow = true; });
  return {
    object: group,
    update(t) {
      const breath = Math.max(0, Math.sin(t * 3.2));
      throat.scale.set(1 + breath * 0.35, 0.5 + breath * 0.32, 0.7 + breath * 0.25);
      skinMesh.scale.y = 1 + Math.sin(t * 1.6) * 0.012;
    },
  };
}

/** Kept for older callers: a toad is now an amphibian. */
export const toad = (_color: string, seed: number) => amphibian("toad", seed);

/* ---------- Birds ---------- */

/** Overlapping rows of imbricated scale-feathers with fine barbule striations and specular tips, multiplied over each bird's colors. */
function plumageTexture() {
  return paint(512, (g, s) => {
    g.fillStyle = "#e4e4e4"; g.fillRect(0, 0, s, s);
    const rows = 16, cols = 14, w = s / cols, h = s / rows;
    for (let r = rows + 1; r >= -1; r--) {
      for (let c = -1; c <= cols + 1; c++) {
        const x = c * w + ((r & 1) ? w * 0.5 : 0), y = r * h;
        const rx = w * 0.58, ry = h * 0.92;
        const f = g.createRadialGradient(x, y - ry * 0.3, rx * 0.08, x, y, rx * 1.05);
        f.addColorStop(0, "#ffffff");
        f.addColorStop(0.58, "#f0f0f0");
        f.addColorStop(0.84, "#d2d2d2");
        f.addColorStop(1, "#b4b4b4");
        g.fillStyle = f;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
        g.fill();

        // Crisp dark overlap shadow and bright iridescent-like scale rim along each feather tip.
        g.strokeStyle = "rgba(40,40,40,0.22)";
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0.08, Math.PI - 0.08);
        g.stroke();

        g.strokeStyle = "rgba(255,255,255,0.45)";
        g.lineWidth = 1.0;
        g.beginPath();
        g.ellipse(x, y - 1.2, rx * 0.92, ry * 0.88, 0, 0.2, Math.PI - 0.2);
        g.stroke();

        // Fine central rachis and barbule lines.
        g.strokeStyle = "rgba(255,255,255,0.35)";
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(x, y - ry * 0.2);
        g.lineTo(x, y + ry * 0.82);
        g.stroke();
      }
    }
  });
}

/** Catmull-Rom through evenly spaced values: a smooth profile from a handful of numbers. */
function profile(keys: number[], s: number) {
  const f = THREE.MathUtils.clamp(s, 0, 1) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f)), t = f - i;
  const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}

/**
 * A smooth body swept along a curved spine: egg-shaped rings, flatter over the back and fuller underneath.
 * `color` paints each vertex from where it sits along the body (0 at the tail), how far up it faces (-1 to 1), and lateral x (-1 to 1).
 */
function loft(
  spine: THREE.Vector3[],
  radii: number[],
  color: (s: number, up: number, side: number, c: THREE.Color) => void,
  rings = 48,
  sides = 36,
  chestKeel = 1.08,
) {
  const curve = new THREE.CatmullRomCurve3(spine, false, "centripetal");
  const pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [];
  const across = new THREE.Vector3(), up = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const s = i / rings, center = curve.getPointAt(s), tangent = curve.getTangentAt(s);
    across.crossVectors(new THREE.Vector3(0, 1, 0), tangent).normalize(); up.crossVectors(tangent, across);
    const r = Math.max(0, profile(radii, s));
    // Pectoral keel fullness peaks in the upper chest (s ∈ [0.45, 0.82]) for an authentic avian breast profile.
    const pectoral = 1 + (chestKeel - 1) * Math.sin(THREE.MathUtils.clamp((s - 0.25) / 0.65, 0, 1) * Math.PI);
    for (let j = 0; j <= sides; j++) {
      const a = -Math.PI / 2 + (j / sides) * Math.PI * 2, sin = Math.sin(a), cos = Math.cos(a); // the seam runs under the belly
      p.copy(center).addScaledVector(across, cos * r).addScaledVector(up, sin * r * (sin > 0 ? 0.88 : pectoral));
      pos.push(p.x, p.y, p.z); uv.push(j / sides, s);
      color(s, sin, cos, c); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

type Plumage = {
  back: string; belly: string; wing: string; beak: string; legs: string;
  head?: string; cap?: string; throat?: string; breast?: string; collar?: string; flank?: string; mask?: string; tail?: string; wingBar?: string; eyeRing?: string; beakBase?: string;
  crest?: boolean; iridescent?: boolean; postOcular?: boolean; whiteTailTips?: boolean; size?: number;
  bill?: [number, number]; // base radius and length
  wings?: [number, number, number]; // arm span, hand span, chord
  tailLength?: number;
  flight?: "bound" | "steady"; // small birds flap and fold in bursts; doves and hummingbirds beat steadily
};
const plumage: Record<string, Plumage> = {
  nightingale: { back: "#8c6646", belly: "#ece2d4", flank: "#cbb89e", wing: "#6e4b30", tail: "#a85a2c", beak: "#4a3a2e", legs: "#b79c88", eyeRing: "#efe6da", bill: [0.0075, 0.03] },
  songbird: { back: "#8d6a48", belly: "#e5dccf", flank: "#c4b096", wing: "#63452c", cap: "#7d7a76", throat: "#2a2522", collar: "#f2ece2", wingBar: "#f2ece2", beak: "#382e26", legs: "#c9a58c", bill: [0.011, 0.026] },
  robin: { back: "#5a5048", head: "#2c2826", belly: "#f2ede4", breast: "#d4652a", flank: "#d98a56", wing: "#483e37", beak: "#e2b13c", legs: "#5c4d42", eyeRing: "#f4efe6", bill: [0.0085, 0.032] },
  bluebird: { back: "#2d62c4", belly: "#f4f0e8", breast: "#cc7438", flank: "#d48852", wing: "#224ca0", tail: "#2654b0", beak: "#222226", legs: "#343438", bill: [0.0075, 0.026] },
  cardinal: { back: "#bc1d2a", belly: "#cf2e3c", breast: "#d92b38", wing: "#8e1620", mask: "#160b0c", beak: "#f27d24", legs: "#8a5a4c", crest: true, bill: [0.014, 0.028], tailLength: 0.125 },
  // Darker olive wings, as many canaries have: they keep a yellow bird readable on yellow flowers.
  canary: { back: "#e9ad1c", belly: "#fae270", breast: "#f6cc34", wing: "#7d6a22", beak: "#e8b896", legs: "#e0b6a0", bill: [0.009, 0.022] },
  // A red-factor canary, the warm orange-gold breed: the one that shows up against yellow flowers.
  "canary:warm": { back: "#ef8f1f", belly: "#f8c46a", breast: "#f29a2c", wing: "#9c5414", beak: "#e8b896", legs: "#e0b6a0", bill: [0.009, 0.022] },
  // A peach-faced lovebird: green body, rosy-peach face and throat, a blue rump and tail, and a pale coral beak.
  lovebird: { back: "#3f9e4a", head: "#f0866a", throat: "#ef6a55", breast: "#b9d85e", belly: "#a6d25a", flank: "#78bd4e", wing: "#2f8a3e", tail: "#3a78c0", beak: "#f2c9a8", legs: "#9a8a80", bill: [0.012, 0.02] },
  dove: { back: "#eceae4", belly: "#faf9f6", breast: "#f2ece6", wing: "#dcd8ce", beak: "#c99a9a", legs: "#d98c8c", whiteTailTips: true, size: 1.2, bill: [0.006, 0.026], wings: [0.09, 0.13, 0.085], tailLength: 0.12, flight: "steady" },
  hummingbird: {
    back: "#198c5c", head: "#1d9864", belly: "#f2ece0", collar: "#faf8f4", flank: "#249666",
    throat: "#d81648", wing: "#2c242e", tail: "#16282a", beak: "#18161a", beakBase: "#d84032", legs: "#201e22",
    iridescent: true, postOcular: true, whiteTailTips: true, size: 0.68,
    bill: [0.0046, 0.105], wings: [0.038, 0.145, 0.050], tailLength: 0.102, flight: "steady",
  },
};

/** Real hummingbird species palettes (Rufous, Broad-billed Sapphire, Ruby-throated Emerald, Violet-crowned, Fiery Topaz) so un-tinted hummingbirds can be any natural color morph. */
const hummingbirdPalettes: Partial<Plumage>[] = [
  // Rufous / Allen's Hummingbird (matches reference photo: copper-rufous back/flanks/tail, bronze-ruby gorget, snowy white breast collar)
  { back: "#c8581a", head: "#be5016", flank: "#df7834", belly: "#f5ede2", collar: "#ffffff", throat: "#a82814", tail: "#b84a14", beak: "#18161a", beakBase: "#282224" },
  // Broad-billed Sapphire-Emerald Hummingbird (metallic emerald body, cobalt-sapphire gorget, coral-red bill base)
  { back: "#158854", head: "#18945c", flank: "#1c9862", belly: "#e8e2d6", collar: "#f4f2ec", throat: "#144cd0", tail: "#14242c", beak: "#18161a", beakBase: "#e03c2e" },
  // Ruby-throated Emerald Hummingbird (emerald-bronze back, brilliant ruby-crimson gorget, snowy white collar)
  { back: "#1d8c58", head: "#229860", flank: "#5aa074", belly: "#f2ece2", collar: "#ffffff", throat: "#dc1444", tail: "#182828", beak: "#18161a", beakBase: "#242022" },
  // Violet-crowned / Amethyst Hummingbird (royal violet cap & gorget, teal-emerald back, snowy breast)
  { back: "#167c6a", head: "#6828c4", flank: "#248c78", belly: "#f4f0e8", collar: "#ffffff", throat: "#7824d4", tail: "#1c2434", beak: "#18161a", beakBase: "#d84448" },
  // Fiery Topaz / Golden-amber Hummingbird (golden-bronze back, fiery magenta-orange gorget, warm buff flanks)
  { back: "#c46e18", head: "#b85e14", flank: "#da8c32", belly: "#f6efe4", collar: "#ffffff", throat: "#d81e48", tail: "#8c3818", beak: "#18161a", beakBase: "#282022" },
];

/**
 * One piece of a wing — the arm (secondaries + coverts) or the hand (primaries) — built as a subdivided 3D cambered
 * mesh whose trailing edge forms rounded individual feather tips (no alpha cut-outs) and whose interior curves
 * smoothly around the bird's ribcage when folded and arches like an airfoil when spread.
 */
function wingPiece(lead: [number, number][], notches: [number, number][], look: Plumage, hand: boolean, isHummer = false) {
  const V2 = (p: [number, number]) => new THREE.Vector2(p[0], p[1]);
  const leadCurve = new THREE.SplineCurve(lead.map(V2));
  // Reverse notches so they run outward from root (x = 0) to tip (x = span).
  const trail = [...notches].reverse().map(V2);
  const featherCount = trail.length - 1, subCols = 4, cols = featherCount * subCols, rows = 10;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 at leading edge (+z), 1 at scalloped trailing feather tips (-z)
    for (let c = 0; c <= cols; c++) {
      const u = c / cols; // 0 at root, 1 at outer tip
      const fIdx = Math.min(featherCount - 1, Math.floor(c / subCols));
      const fu = (c - fIdx * subCols) / subCols;
      const a = trail[fIdx], b = trail[fIdx + 1], d = b.clone().sub(a);
      const n = new THREE.Vector2(d.y, -d.x).normalize();
      // Sleek, subtle feather-tip serration (not deep accordion bumps).
      const bulge = d.length() * (isHummer ? 0.14 : hand ? 0.32 : 0.24);
      const ctrl = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, bulge);
      const t0 = 1 - fu;
      const trailX = t0 * t0 * a.x + 2 * t0 * fu * ctrl.x + fu * fu * b.x;
      const trailZ = t0 * t0 * a.y + 2 * t0 * fu * ctrl.y + fu * fu * b.y;
      const leadPt = leadCurve.getPoint(u);

      const wx = THREE.MathUtils.lerp(leadPt.x, trailX, v);
      const wz = THREE.MathUtils.lerp(leadPt.y, trailZ, v);
      // 3D dorsal camber: cups outward around the convex flank when folded and arches as an airfoil when spread.
      const camberScale = isHummer ? 0.5 : 1;
      const ribCup = Math.sin(v * Math.PI) * Math.sin(u * Math.PI * 0.85 + 0.15) * (hand ? 0.012 : 0.018) * camberScale;
      const shoulderLift = (1 - v) * Math.sin(u * Math.PI) * (hand ? 0.003 : 0.006) * camberScale;
      const vaneRidge = Math.sin(fu * Math.PI) * (isHummer ? 0.0004 : 0.0012) * THREE.MathUtils.smoothstep(v, 0.3, 1);
      const wy = -(ribCup + shoulderLift + vaneRidge);

      pos.push(wx, wy, wz);
      uv.push(u, 1 - v);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + cols + 1;
    index.push(a, c + 1 + r * (cols + 1), b, b, c + 1 + r * (cols + 1), b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const dark = mix(look.wing, "#0a080e", 0.32), deep = mix(look.wing, "#060408", 0.48);
  const paleWeb = isHummer ? mix(look.wing, "#e6dfd8", 0.36) : mix(look.wing, "#ffffff", 0.18);
  // Hand wing leading edge is dark slate/brown flight feathers; only the inner arm has back-colored shoulder coverts.
  const cover = hand ? mix(look.wing, look.back, 0.15) : mix(look.back, look.wing, 0.25);
  const covertRows = hand ? 1 : 3, covertDepth = hand ? 0.18 : 0.48;
  const map = paint(512, (g, s) => {
    const bg = g.createLinearGradient(0, 0, 0, s);
    bg.addColorStop(0, cover); bg.addColorStop(covertDepth, look.wing); bg.addColorStop(1, dark);
    g.fillStyle = bg; g.fillRect(0, 0, s, s);

    // Individual flight feathers (primaries/secondaries) overlapping cleanly across the span.
    const fw = s / featherCount;
    for (let i = 0; i < featherCount; i++) {
      const x0 = i * fw, cx = x0 + fw * 0.52, topY = s * (covertDepth * 0.45);
      const vane = g.createLinearGradient(x0, topY, x0 + fw, topY);
      vane.addColorStop(0, paleWeb);
      vane.addColorStop(0.58, mix(look.wing, paleWeb, 0.22));
      vane.addColorStop(0.72, dark);
      vane.addColorStop(1, deep);
      g.fillStyle = vane;
      g.beginPath();
      g.moveTo(x0 - fw * 0.06, topY);
      g.lineTo(x0 - fw * 0.02, s * 0.9);
      g.quadraticCurveTo(cx, s * 1.02, x0 + fw * 1.02, s * 0.9);
      g.lineTo(x0 + fw * 0.96, topY);
      g.closePath();
      g.fill();

      // Delicate pale inner-web margin and dark rachis shaft.
      g.strokeStyle = paleWeb; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x0 + fw * 0.06, topY); g.lineTo(x0 + fw * 0.03, s * 0.92); g.stroke();
      g.strokeStyle = deep; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(cx, topY); g.lineTo(cx, s * 0.95); g.stroke();
    }

    // Layered shoulder coverts on the inner arm (and a thin wrist covert cuff on the hand).
    for (let row = covertRows - 1; row >= 0; row--) {
      const q = (row + 1) / covertRows;
      const rowY = s * covertDepth * (0.2 + 0.72 * q);
      const radX = s * (hand ? 0.07 : 0.06), radY = s * covertDepth * (0.42 - row * 0.06);
      const rowBase = !hand && row === 0 ? look.back : cover;
      const tipTone = !hand && row === covertRows - 1 && look.wingBar
        ? look.wingBar
        : mix(rowBase, "#ffffff", 0.08);
      const shadeTone = mix(rowBase, "#000000", 0.2);

      for (let x = (row % 2) * radX * 0.85; x <= s + radX; x += radX * 1.42) {
        // On hummingbirds, taper shoulder coverts off toward the wrist so the outer blade stays sleek dark slate.
        if (isHummer && hand && x > s * 0.45) continue;
        const grad = g.createLinearGradient(x, rowY - radY, x, rowY + radY);
        grad.addColorStop(0, rowBase);
        grad.addColorStop(0.76, mix(rowBase, "#000000", 0.08));
        grad.addColorStop(0.92, tipTone);
        grad.addColorStop(1, shadeTone);
        g.fillStyle = grad;
        g.beginPath();
        g.ellipse(x, rowY - radY * 0.15, radX, radY, 0, 0, Math.PI);
        g.fill();
      }
    }
  });
  return { geometry, map };
}

/** A fanned tail of overlapping rectrices pointing back (-z), with darker central feathers and optional white-tipped outer rectrices. */
function tailFan(length: number, color: string, whiteTips = false, count = 10) {
  const parts: THREE.BufferGeometry[] = [];
  const width = length * 0.33;
  for (let i = 0; i < count; i++) {
    const q = i / (count - 1) - 0.5;
    const outer = Math.abs(q) * 2; // 0 at center pair, 1 at outermost rectrices
    const featherLen = length * (1 - outer * 0.08);
    const s = new THREE.Shape();
    s.moveTo(-width * 0.28, 0);
    s.lineTo(-width * 0.52, featherLen * 0.78);
    s.quadraticCurveTo(0, featherLen * 1.08, width * 0.52, featherLen * 0.78);
    s.lineTo(width * 0.28, 0);
    const g = new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors: number[] = [];
    const baseCol = new THREE.Color(mix(color, "#000000", outer < 0.35 ? 0.22 : 0.04));
    const tipCol = new THREE.Color("#f8f6f2");
    const c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const z = -pos.getZ(k), u = THREE.MathUtils.clamp(z / featherLen, 0, 1);
      // Slight dorsal arch along each rectrix.
      pos.setY(k, pos.getY(k) + Math.sin(u * Math.PI) * 0.0025);
      c.copy(baseCol);
      if (whiteTips && outer > 0.42) {
        const tipBlend = THREE.MathUtils.smoothstep(u, 0.68, 0.86);
        c.lerp(tipCol, tipBlend * THREE.MathUtils.smoothstep(outer, 0.42, 0.75));
      }
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    g.rotateZ(-q * 0.48).rotateY(q * 0.52).translate(0, (0.5 - Math.abs(q)) * 0.0032, 0);
    parts.push(g);
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return merged;
}

/** An angle folded into (-π, π]. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type BirdMode = "perch" | "fly" | "hover";

export type HoverTarget = {
  /** Hover poise position of the hummingbird root (`critter.object.position`) in `companions` space. */
  at: THREE.Vector3;
  /** Horizontal heading (`group.rotation.y`) facing from `at` directly toward the flower's nectar center. */
  yaw: number;
  /** Vertical pitch adjustment (positive = pitch downward) so the needle beak aims straight into low/floating flowers. */
  aimPitch: number;
  /** Unit 3D vector in `companions` space pointing from the poised beak tip straight into the flower's nectar cup. */
  probeVec: THREE.Vector3;
  /** Forward distance (in `companions` units) to advance along `probeVec` during a feeding sip so the beak tip reaches into the blossom. */
  probeDepth: number;
};

/**
 * A small bird with a smooth body, a head that turns, two-part wings that fold, and a fanned tail.
 * Perched, it looks around in quick little glances, flicks its tail and now and then hops to face a new way.
 * Flying, it follows a looping path with banked turns: songbirds in bursts of flaps with wings tucked between
 * (the bounding flight that makes them dip and rise), doves and hummingbirds with steady beats and short glides.
 * Hovering, a hummingbird holds in the air on a blur of wings, probing flowers with its needle beak and arcing from bloom to bloom.
 * `heightAt` tells a flying bird how tall the scene stands at any point, so its path goes over or around it.
 */
/**
 * A nightingale's song, which is what it's for: it sings in phrases (a few seconds of song, then a rest), head raised
 * and beak trilling open and shut, and a ribbon of warm light streams up from the song, drifting and fading. The light
 * is let go into the air (it doesn't follow the bird as it flies on): the motes are the bird's own child, so they go
 * when it does, but drawn in the space the bird stands in.
 */
function nightSong(bird: THREE.Group, bill: THREE.Object3D, lower: THREE.Object3D, billLength: number, rnd: () => number) {
  const N = 110, LIFE = 3.4;
  const positions = new Float32Array(N * 3), colors = new Float32Array(N * 3);
  const age = new Float32Array(N).fill(LIFE), seeds = new Float32Array(N), velocity = Array.from({ length: N }, () => new THREE.Vector3());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const sprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const material = new THREE.PointsMaterial({ map: sprite, size: 0.085, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.color.setScalar(3.2); // bright enough to glow
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; points.matrixAutoUpdate = false;
  points.userData.noAO = true; points.userData.noInk = true;
  bird.add(points);
  const gold = new THREE.Color("#ffd68a"), pale = new THREE.Color("#fff4dc"), tint = new THREE.Color();
  const tip = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3(), worldScale = new THREE.Vector3();
  let singing = false, phraseEnd = 0, restEnd = 0.6 + rnd() * 1.4, owed = 0, next = 0, open = 0;
  const song = {
    /** How far the head is raised to sing (radians). */
    lift: 0,
    update(t: number, dt: number) {
      if (!singing && t >= restEnd) { singing = true; phraseEnd = t + 2 + rnd() * 1.8; }
      else if (singing && t >= phraseEnd) { singing = false; restEnd = t + 1.6 + rnd() * 2.4; }
      const k = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
      song.lift += ((singing ? 0.38 : 0) - song.lift) * k;
      // A trill: the beak opening and closing fast, in little swells.
      const trill = singing ? (0.5 + 0.5 * Math.sin(t * 31)) * (0.55 + 0.45 * Math.sin(t * 4.7)) : 0;
      open += (trill - open) * (dt > 0 ? 1 - Math.exp(-dt * 40) : 1);
      lower.rotation.x = open * 0.42;
      // Drawn in the space the bird stands in: the bird's own placement is undone. (While it's still growing in at no
      // size at all there's nothing to undo, and nothing is drawn.)
      const parent = bird.parent;
      points.visible = !!parent && Math.abs(bird.matrix.determinant()) > 1e-12;
      if (!points.visible || !parent) return;
      points.matrix.copy(bird.matrix).invert();
      // Where the song comes from, and which way the beak points, in that space.
      bill.localToWorld(tip.set(0, 0, billLength)); bill.localToWorld(ahead.set(0, 0, billLength + 1));
      parent.worldToLocal(tip); parent.worldToLocal(ahead); ahead.sub(tip).normalize();
      up.set(0, 1, 0);
      // The bird may stand in a scaled group: the song moves in scene units, whatever that group's size.
      const unit = 1 / (parent.getWorldScale(worldScale).x || 1);
      if (singing) owed += dt * 34 * (0.4 + trill);
      while (owed >= 1) {
        owed -= 1;
        const i = next; next = (next + 1) % N;
        age[i] = 0; seeds[i] = rnd() * 50;
        positions.set([tip.x, tip.y, tip.z], i * 3);
        velocity[i].copy(ahead).multiplyScalar(0.14 + rnd() * 0.08).addScaledVector(up, 0.42 + rnd() * 0.16)
          .add(new THREE.Vector3((rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.06)).multiplyScalar(unit);
      }
      for (let i = 0; i < N; i++) {
        if (age[i] >= LIFE) { colors.set([0, 0, 0], i * 3); continue; }
        age[i] += dt;
        // (Clamped: a mote a frame past its life must not raise a negative number to a power, which is NaN, and one
        // NaN pixel is spread over the whole picture by the bloom.)
        const v = velocity[i], a = Math.min(1, age[i] / LIFE), j = i * 3;
        // Rising on, slowing as it goes, swaying in a ribbon.
        v.multiplyScalar(dt > 0 ? Math.exp(-dt * 0.45) : 1);
        positions[j] += (v.x + Math.sin(age[i] * 3.1 + seeds[i]) * 0.05 * unit) * dt;
        positions[j + 1] += (v.y + 0.03 * unit) * dt;
        positions[j + 2] += (v.z + Math.cos(age[i] * 2.7 + seeds[i]) * 0.05 * unit) * dt;
        // Gold as it leaves the beak, paler as it rises; it twinkles, and fades out.
        const fade = Math.min(1, a * 12) * Math.pow(1 - a, 1.6) * (0.75 + 0.25 * Math.sin(age[i] * 17 + seeds[i]));
        tint.copy(gold).lerp(pale, a);
        colors.set([tint.r * fade, tint.g * fade, tint.b * fade], j);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
  return song;
}

export function bird(
  species: string,
  mode: BirdMode,
  seed: number,
  tint?: string,
  heightAt?: (x: number, z: number) => number,
  hoverTargets?: HoverTarget[],
  /** How far out it flies, as a share of the usual loop: tighter around WALL-E and EVE, who are framed closer. */
  reach = 1,
): Critter {
  const isHummer = species === "hummingbird";
  const base = isHummer
    ? { ...plumage.hummingbird, ...hummingbirdPalettes[seed % hummingbirdPalettes.length] }
    : (plumage[species] ?? plumage.songbird);
  const rnd = random(seed);
  const look: Plumage = tint ? {
    ...base,
    back: tint,
    head: isHummer ? mix(tint, "#ffffff", 0.06) : undefined,
    flank: isHummer ? mix(tint, "#f0b070", 0.22) : undefined,
    wing: isHummer ? "#2c242e" : mix(tint, "#000000", 0.34),
    tail: isHummer ? mix(tint, "#18141c", 0.35) : mix(tint, "#000000", 0.24),
    belly: isHummer ? mix(tint, "#f8f4ec", 0.78) : mix(tint, "#ffffff", 0.62),
    collar: isHummer ? "#ffffff" : base.collar,
    throat: isHummer ? mix(tint, "#d81448", 0.55) : undefined,
    cap: undefined, breast: undefined, mask: undefined, wingBar: undefined,
  } : base;
  const [armSpan, handSpan, chord] = look.wings ?? [0.075, 0.105, 0.07];
  const [billWidth, billLength] = look.bill ?? [0.01, 0.026];
  const C = (hex: string) => new THREE.Color(hex);

  const feathers = plumageTexture(); feathers.wrapS = feathers.wrapT = THREE.RepeatWrapping;
  feathers.repeat.set(isHummer ? 6 : 4, isHummer ? 3 : 2);
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true, map: feathers, roughness: isHummer ? 0.38 : 0.74, metalness: isHummer ? 0.14 : 0.02,
    sheen: 0.85, sheenRoughness: isHummer ? 0.28 : 0.45, sheenColor: new THREE.Color(mix(look.back, "#ffffff", 0.45)),
    ...(look.iridescent ? { iridescence: 1.0, iridescenceIOR: 1.82, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 540 } : {}),
  });
  const group = new THREE.Group(), body = new THREE.Group();
  group.rotation.order = "YXZ"; // heading, then pitch, then bank
  group.add(body);

  // Torso: sleek, streamlined teardrop for hummingbirds (widest at the upper breast/gorget, tapering smoothly to the tail coverts
  // with zero fat belly bulge and zero neck pinch); plump songbird profile for other birds.
  const back = C(look.back), belly = C(look.belly), breast = look.breast ? C(look.breast) : null, throat = look.throat ? C(look.throat) : null;
  const collar = look.collar ? C(look.collar) : null, flank = look.flank ? C(look.flank) : null;
  const headCrown = C(look.head ?? look.back);
  const spine = isHummer
    ? [V(0, 0.008, -0.116), V(0, 0.006, -0.070), V(0, 0.006, -0.020), V(0, 0.016, 0.032), V(0, 0.036, 0.076)]
    : [V(0, 0.015, -0.122), V(0, 0.005, -0.072), V(0, -0.003, -0.018), V(0, 0.009, 0.036), V(0, 0.036, 0.080)];
  const radiiProfile = isHummer
    ? [0, 0.016, 0.024, 0.030, 0.034, 0.037, 0.038, 0.033, 0]
    : [0, 0.025, 0.041, 0.052, 0.055, 0.053, 0.046, 0.037, 0];
  const torso = loft(
    spine,
    radiiProfile,
    (s, up, side, c) => {
      c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(up, -0.18, 0.30));
      // Warm rufous/emerald flank wash along the sides and tail coverts.
      if (flank) {
        const sideBand = (1 - Math.abs(up - 0.05)) * THREE.MathUtils.smoothstep(s, 0.08, 0.68);
        c.lerp(flank, sideBand * (isHummer ? 0.82 : 0.45));
      }
      if (breast) {
        const chest = THREE.MathUtils.smoothstep(s, 0.34, 0.6) * (1 - THREE.MathUtils.smoothstep(s, 0.88, 0.99));
        c.lerp(breast, chest * (1 - THREE.MathUtils.smoothstep(up, -0.02, 0.42)));
      }
      // Crisp snowy-white pectoral breast collar right below the gorget shield (as in the reference hummingbird photo).
      if (collar) {
        const collarBand = THREE.MathUtils.smoothstep(s, 0.46, 0.62) * (1 - THREE.MathUtils.smoothstep(s, 0.74, 0.84));
        c.lerp(collar, collarBand * (1 - THREE.MathUtils.smoothstep(up, -0.02, 0.32)) * 0.96);
      }
      if (throat) {
        const gorgetBand = THREE.MathUtils.smoothstep(s, 0.70, 0.82) * (1 - THREE.MathUtils.smoothstep(up, -0.02, 0.28));
        c.lerp(throat, gorgetBand);
      }
      // Blend the upper nape and neck collar seamlessly into the head plumage.
      c.lerp(headCrown, THREE.MathUtils.smoothstep(s, 0.74, 0.94) * THREE.MathUtils.smoothstep(up, -0.05, 0.40));
    },
    48,
    36,
    isHummer ? 1.04 : 1.08,
  );
  body.add(new THREE.Mesh(torso, bodyMaterial));

  // Head: united directly with the upper chest and flared gorget so there is zero notch under the chin.
  const head = new THREE.Group();
  head.position.set(0, isHummer ? 0.031 : 0.035, isHummer ? 0.058 : 0.068);
  body.add(head);
  const center = V(0, 0.010, 0.020), radii = isHummer ? V(0.031, 0.028, 0.036) : V(0.031, 0.029, 0.036);
  const skull = new THREE.SphereGeometry(1, 36, 28), hp = skull.attributes.position, headColors: number[] = [], c = new THREE.Color();
  const cheek = look.head ? C(mix(look.head, look.back, 0.22)) : belly;
  const chinTone = throat ?? breast ?? belly;
  const loreDark = C(mix(look.back, "#0e0c10", 0.68));
  const gorgetRim = throat ? C(mix(look.throat!, "#1a0608", 0.36)) : null;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    c.copy(cheek).lerp(headCrown, THREE.MathUtils.smoothstep(y, -0.22, 0.22));
    // Softly blend the lower throat/chin into the gorget shield or breast so the head and chest unite seamlessly.
    const underChin = (1 - THREE.MathUtils.smoothstep(y, -0.72, 0.02)) * THREE.MathUtils.smoothstep(z, -0.45, 0.45);
    c.lerp(chinTone, underChin * (throat ? 0.98 : 0.74));
    if (throat) {
      const shield = THREE.MathUtils.smoothstep(z, -0.25, 0.42) * (1 - THREE.MathUtils.smoothstep(y, -0.28, 0.06));
      c.lerp(throat, shield);
      if (gorgetRim && y > -0.35 && y < 0.02 && z > -0.25 && z < 0.48) c.lerp(gorgetRim, 0.35);
    }
    if (collar && z < -0.05 && y < -0.42) {
      c.lerp(collar, THREE.MathUtils.smoothstep(-y, 0.42, 0.82) * 0.85);
    }
    // Dark lores between the eye and the bill base.
    const loreZone = THREE.MathUtils.smoothstep(z, 0.48, 0.85) * (1 - THREE.MathUtils.smoothstep(Math.abs(y - 0.1), 0.12, 0.32));
    c.lerp(loreDark, loreZone * (isHummer ? 0.75 : 0.35));
    // Signature crisp white post-ocular tear spot right behind the eye on hummingbirds.
    if (look.postOcular) {
      const postDist = Math.hypot(Math.abs(x) - 0.82, y - 0.22, z - 0.16);
      if (postDist < 0.24) c.lerp(C("#ffffff"), (1 - postDist / 0.24) * 0.95);
    }
    if (look.cap) c.lerp(C(look.cap), THREE.MathUtils.smoothstep(y, 0.45, 0.72));
    if (look.mask) c.lerp(C(look.mask), THREE.MathUtils.smoothstep(z, 0.35, 0.8) * (1 - THREE.MathUtils.smoothstep(y, 0.2, 0.5)) * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.75, 0.95)));
    headColors.push(c.r, c.g, c.b);

    // Sculpt the sphere into a natural avian skull; on hummingbirds, flare the lower gorget shield slightly downward
    // and backward so the throat and white upper breast form one continuous line like the reference photo.
    const frontSlope = Math.max(0, z);
    const gorgetFlare = isHummer && y < 0.05 && z > -0.35 && z < 0.5 ? 0.16 * Math.max(0, 0.05 - y) * (1 - Math.abs(z - 0.05) * 1.4) : 0;
    const cheekFullness = 1 + 0.08 * Math.max(0, -y) * (1 - frontSlope * 0.45) + gorgetFlare;
    const loreTaper = 1 - 0.16 * Math.pow(frontSlope, 1.6);
    const sy = y * (1 - 0.08 * frontSlope) - 0.03 * Math.pow(frontSlope, 2) - gorgetFlare * 0.35;
    const napeBlend = z < 0 && y < 0.15 ? -z * (0.15 - y) * 0.12 : 0;
    hp.setXYZ(
      i,
      x * radii.x * cheekFullness * loreTaper + center.x,
      (sy - napeBlend * 0.25) * radii.y + center.y,
      (z - napeBlend + gorgetFlare * 0.2) * radii.z + center.z,
    );
  }
  skull.setAttribute("color", new THREE.Float32BufferAttribute(headColors, 3));
  skull.computeVertexNormals();
  head.add(new THREE.Mesh(skull, bodyMaterial));
  if (look.crest) {
    // The cardinal's swept-back crest.
    const crest = tinted(new THREE.ConeGeometry(0.017, 0.05, 14).rotateX(-0.8).translate(0, center.y + 0.032, center.z - 0.01), back);
    head.add(new THREE.Mesh(crest, bodyMaterial));
  }
  // Eyes nestled into the lore/cheek hollow with a dark glossy cornea, catchlight, and delicate broken eye-crescents.
  const eyeMaterial = new THREE.MeshPhysicalMaterial({ color: "#0b0806", roughness: 0.04, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const eyeRingColor = look.eyeRing ?? (isHummer ? "#f5f2ec" : undefined);
  const eyeRingMaterial = eyeRingColor
    ? new THREE.MeshStandardMaterial({ color: mix(eyeRingColor, look.head ?? look.back, 0.12), roughness: 0.72 })
    : null;
  for (const side of [-1, 1]) {
    const d = V(side * 0.78, 0.24, 0.56).normalize();
    const at = center.clone().add(V(d.x * radii.x, d.y * radii.y, d.z * radii.z).multiplyScalar(0.84));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(isHummer ? 0.0072 : 0.0066, 16, 12), eyeMaterial);
    eye.position.copy(at);
    head.add(eye);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.002, 6, 4), glint);
    spark.position.copy(at).addScaledVector(d, 0.006).add(V(0, 0.0018, 0.0016));
    head.add(spark);
    if (eyeRingMaterial) {
      // Two ultra-fine broken crescents (upper and lower eyelid arcs) sitting flush against the cheek feathers.
      for (const arcAngle of [Math.PI * 0.18, Math.PI * 1.18]) {
        const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.00065, 5, 12, Math.PI * 0.62), eyeRingMaterial);
        crescent.position.copy(at).addScaledVector(d, 0.0008);
        crescent.quaternion.setFromUnitVectors(V(0, 0, 1), d);
        crescent.rotateZ(arcAngle);
        crescent.scale.set(1, 1, 0.45);
        head.add(crescent);
      }
    }
  }
  // Sculpted upper and lower mandibles with a feathered lore/operculum base, culmen ridge, and coral-red/obsidian shading.
  const beakMaterial = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.65 });
  const billGroup = new THREE.Group();
  billGroup.position.copy(center).add(V(0, -0.001, radii.z * 0.82));
  // Hummingbirds have a natural craniofacial angle so the bill points forward/horizontally when hovering.
  if (isHummer) billGroup.rotation.x = 0.22;
  head.add(billGroup);
  const beakTipCol = C(look.beak), beakBaseCol = C(look.beakBase ?? look.beak), beakCol = new THREE.Color();
  const sculptBill = (r: number, len: number, yScale: number, arch: number) => {
    const g = new THREE.ConeGeometry(r, len, 16, 10).rotateX(Math.PI / 2);
    const bp = g.attributes.position, cols: number[] = [];
    for (let i = 0; i < bp.count; i++) {
      const z = bp.getZ(i), u = THREE.MathUtils.clamp((z + len / 2) / len, 0, 1);
      const taper = isHummer ? (u < 0.18 ? 1.15 - u * 0.8 : Math.pow(1 - u, 0.18)) : 1;
      bp.setX(i, bp.getX(i) * taper);
      const y = bp.getY(i) * yScale * taper - arch * u * u * len;
      bp.setY(i, y);
      beakCol.copy(beakBaseCol).lerp(beakTipCol, THREE.MathUtils.smoothstep(u, 0.18, 0.72));
      cols.push(beakCol.r, beakCol.g, beakCol.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  };
  const billArch = isHummer ? 0.025 : 0.11;
  const upper = sculptBill(billWidth * 0.96, billLength, 0.76, billArch).translate(0, billWidth * 0.2, billLength * 0.47);
  const lower = sculptBill(billWidth * 0.78, billLength * (isHummer ? 0.96 : 0.88), 0.56, billArch * 0.65).translate(0, -billWidth * 0.22, billLength * (isHummer ? 0.46 : 0.42));
  const lowerBill = new THREE.Mesh(lower, beakMaterial);
  billGroup.add(new THREE.Mesh(upper, beakMaterial), lowerBill);

  // Tail: a broad 10-feather fan emerging seamlessly from the tapered tail-covert cone and aligned along the spine.
  const tail = new THREE.Group();
  tail.position.set(0, isHummer ? 0.008 : 0.012, isHummer ? -0.104 : -0.108);
  tail.add(new THREE.Mesh(
    tailFan(look.tailLength ?? 0.092, look.tail ?? look.wing, look.whiteTailTips),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.68, sheen: 0.55 }),
  ));
  body.add(tail);

  // Wings: an arm and a hand on a wrist joint. Hummingbirds have swept-back falcate (scythe) blades with 10 primary tips.
  const hover = mode === "hover";
  const armLead: [number, number][] = [[0, chord * 0.36], [armSpan * 0.5, chord * 0.4], [armSpan, chord * 0.34]];
  const armTrail = Array.from({ length: 7 }, (_, k) => [armSpan * (1 - k / 6), -chord * (0.58 + 0.05 * Math.sin(Math.PI * k / 6))] as [number, number]);
  const handLead: [number, number][] = isHummer
    ? [[0, chord * 0.34], [handSpan * 0.36, chord * 0.30], [handSpan * 0.76, chord * 0.04], [handSpan, -chord * 0.34]]
    : [[0, chord * 0.34], [handSpan * 0.4, chord * 0.28], [handSpan * 0.82, chord * 0.08], [handSpan, -chord * 0.16]];
  const handFeathers = isHummer ? 10 : 7;
  const handTrail = Array.from({ length: handFeathers + 1 }, (_, k) => {
    const q = k / handFeathers;
    return isHummer
      ? [handSpan * (1 - q), -chord * (0.34 + 0.36 * Math.sin(q * Math.PI * 0.72))] as [number, number]
      : [handSpan * (1 - q), -chord * (0.16 + 0.42 * Math.sin(q * Math.PI / 2))] as [number, number];
  });
  const arm = wingPiece(armLead, armTrail, look, false, isHummer);
  const handPiece = wingPiece(handLead, handTrail, look, true, isHummer);
  const wingMaterial = (map: THREE.Texture, ghost = false) => new THREE.MeshPhysicalMaterial({
    map, side: THREE.DoubleSide, roughness: isHummer ? 0.52 : 0.74, sheen: 0.65,
    sheenColor: new THREE.Color(mix(look.back, "#ffffff", 0.35)),
    ...(isHummer ? { iridescence: 0.45, iridescenceIOR: 1.6 } : {}),
    ...(ghost ? { transparent: true, opacity: 0.24, depthWrite: false } : {}),
  });
  const armMaterial = wingMaterial(arm.map, false), handMaterial = wingMaterial(handPiece.map, false);
  const buildWingPair = (armMat: THREE.Material, handMat: THREE.Material, ghost = false) => [-1, 1].map(side => {
    const shoulder = new THREE.Group(), wrist = new THREE.Group();
    shoulder.rotation.order = "ZYX"; // twist the wing, then sweep it, then raise it
    const armMesh = new THREE.Mesh(arm.geometry, armMat), handMesh = new THREE.Mesh(handPiece.geometry, handMat);
    if (ghost) { armMesh.userData.noAO = true; handMesh.userData.noAO = true; }
    armMesh.scale.x = handMesh.scale.x = side;
    wrist.position.x = side * (armSpan - 0.004);
    wrist.add(handMesh); shoulder.add(armMesh, wrist); body.add(shoulder);
    // Folded: cups outside the rounded flank, leading coverts high along the back, primary tips meeting over the rump.
    const along = V(0, 0, -side), upward = V(0, 1, 0);
    const folded = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, upward.clone().cross(along), upward))
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.34, side * 0.22, side * 0.09)));
    return { side, shoulder, wrist, armMesh, handMesh, folded, spreadAt: V(side * 0.028, 0.032, 0.032), foldAt: V(side * 0.047, 0.025, 0.028) };
  });
  const wings = buildWingPair(armMaterial, handMaterial, false);
  // In hover mode, add a soft translucent motion-blur ghost wing fan trailing in the figure-eight stroke plane.
  const ghostWings = hover ? buildWingPair(wingMaterial(arm.map, true), wingMaterial(handPiece.map, true), true) : null;

  const pose = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, "ZYX");
  /** elev raises the wings (+ up), sweep swings them back, twist pitches the leading edge down, fold and bend flex the wrist. */
  const applyWingRig = (rig: typeof wings, elev: number, sweep: number, twist: number, fold: number, bend: number, tuck: number) => {
    for (const w of rig) {
      pose.setFromEuler(euler.set(twist, w.side * sweep, w.side * elev));
      w.shoulder.quaternion.slerpQuaternions(pose, w.folded, tuck);
      w.shoulder.position.lerpVectors(w.spreadAt, w.foldAt, tuck);
      // When tucked, the hand wing angles gently along the arm coverts and sits slightly inside them so they form one smooth shell.
      w.wrist.rotation.set(0, w.side * fold * (1 - tuck) - w.side * 0.16 * tuck, w.side * bend * (1 - tuck) - w.side * 0.08 * tuck);
      const reach = THREE.MathUtils.lerp(1, 0.56, tuck);
      w.armMesh.scale.x = w.side * reach;
      w.handMesh.scale.x = w.side * THREE.MathUtils.lerp(1, 0.78, tuck);
      w.wrist.position.set(w.side * (armSpan * reach - 0.005), 0.0018 * tuck, -0.003 * tuck);
      w.shoulder.scale.y = THREE.MathUtils.lerp(-0.6, 1, tuck);
      w.shoulder.scale.z = THREE.MathUtils.lerp(1, 0.88, tuck);
    }
  };
  const setWings = (elev: number, sweep: number, twist: number, fold: number, bend: number, tuck: number) => {
    applyWingRig(wings, elev, sweep, twist, fold, bend, tuck);
  };
  /** One wingbeat, p in [0, 1): a full downstroke with the wing spread, then an upstroke with the wrist folded in. */
  const beat = (p: number, tuck: number, glide = 0) => {
    const a = p * Math.PI * 2, upstroke = Math.max(0, -Math.sin(a)), k = 1 - glide;
    if (isHummer) {
      // Hummingbird flight: high, swept figure-eight stroke with supinated upstroke and taut wrist.
      setWings(
        (0.58 + 0.55 * Math.cos(a)) * k + 0.42 * glide,
        (-0.18 + 0.52 * Math.sin(a)) * k - 0.1 * glide,
        (-0.42 + 0.34 * Math.cos(a)) * k - 0.25 * glide,
        0.12 * upstroke * k,
        0.15 * Math.sin(a) * k,
        tuck,
      );
      return Math.cos(a);
    }
    setWings(
      (0.12 + 0.95 * Math.cos(a)) * k + 0.2 * glide, (0.08 + 0.4 * upstroke) * k + 0.05 * glide,
      0.22 * Math.sin(a) * k, 1.15 * upstroke * k + 0.05 * glide, 0.3 * Math.sin(a) * k, tuck,
    );
    return Math.cos(a);
  };

  if (mode === "perch") {
    // Feathered tibiae (thighs) emerging from the belly, angled slender tarsi, and curved toes gripping the flower petals.
    const legs = new THREE.Group(), legParts: THREE.BufferGeometry[] = [], thighParts: THREE.BufferGeometry[] = [];
    legs.position.set(0, -0.026, 0.002); legs.rotation.x = 0.34; // undoes the body's tilt so the tarsi stand naturally
    const thighTone = C(mix(look.belly, look.back, 0.25));
    for (const side of [-1, 1]) {
      const hip = V(side * 0.019, 0.004, -0.004), hock = V(side * 0.02, -0.015, -0.014), foot = V(side * 0.021, -0.038, 0.006);
      thighParts.push(tinted(segment(hip, hock, 0.0065, 8), thighTone));
      legParts.push(segment(hock, foot, 0.0028, 6));
      for (const a of [-0.4, 0, 0.4]) {
        const mid = foot.clone().add(V(Math.sin(a) * 0.013, -0.001, Math.cos(a) * 0.013));
        const tipToe = foot.clone().add(V(Math.sin(a) * 0.024, -0.0045, Math.cos(a) * 0.024));
        legParts.push(segment(foot, mid, 0.0023, 5), segment(mid, tipToe, 0.0018, 5));
      }
      const backToe = foot.clone().add(V(0, -0.003, -0.016));
      legParts.push(segment(foot, backToe, 0.0022, 5));
    }
    legs.add(
      new THREE.Mesh(mergeGeometries(thighParts)!, bodyMaterial),
      new THREE.Mesh(mergeGeometries(legParts.map(l => l.toNonIndexed()))!, new THREE.MeshStandardMaterial({ color: look.legs, roughness: 0.55 })),
    );
    thighParts.forEach(l => l.dispose()); legParts.forEach(l => l.dispose());
    body.add(legs);
  } else {
    // Tucked hovering/flying feet nestled snugly against the streamlined lower belly profile (like Image 2),
    // with fluffy white tibial feather puffs and tiny curled black claws.
    const tucked = new THREE.Group(), puffParts: THREE.BufferGeometry[] = [], clawParts: THREE.BufferGeometry[] = [];
    const puffTone = C("#f8f6f0");
    const baseY = isHummer ? -0.024 : -0.044;
    for (const side of [-1, 1]) {
      const hip = V(side * 0.012, baseY + 0.004, -0.024);
      const puffPos = V(side * 0.013, baseY - 0.002, -0.028);
      puffParts.push(
        tinted(new THREE.SphereGeometry(0.0085, 10, 8).scale(0.9, 0.95, 1.3).translate(puffPos.x, puffPos.y, puffPos.z), puffTone),
        tinted(segment(hip, puffPos, 0.006, 8), puffTone),
      );
      const hock = V(side * 0.013, baseY - 0.006, -0.032);
      const ankle = V(side * 0.012, baseY - 0.012, -0.025);
      clawParts.push(segment(hock, ankle, 0.0022, 6));
      for (const a of [-0.32, 0, 0.32]) {
        const knuckle = ankle.clone().add(V(Math.sin(a) * 0.005, -0.0025, Math.cos(a) * 0.006));
        const clawTip = knuckle.clone().add(V(Math.sin(a) * 0.003, -0.0035, -0.004));
        clawParts.push(segment(ankle, knuckle, 0.0017, 5), segment(knuckle, clawTip, 0.0012, 5));
      }
      const hallux = ankle.clone().add(V(0, -0.0025, -0.007));
      clawParts.push(segment(ankle, hallux, 0.0015, 5));
    }
    tucked.add(
      new THREE.Mesh(mergeGeometries(puffParts)!, bodyMaterial),
      new THREE.Mesh(mergeGeometries(clawParts.map(l => l.toNonIndexed()))!, new THREE.MeshStandardMaterial({ color: look.legs, roughness: 0.4 })),
    );
    puffParts.forEach(p => p.dispose()); clawParts.forEach(p => p.dispose());
    body.add(tucked);
  }

  const scale = look.size ?? 1;
  body.scale.setScalar(scale);
  group.traverse(o => { o.castShadow = true; });

  // Flight: a looping path through a few points around the flowers, at different heights.
  const points = Array.from({ length: 6 }, (_, i) => {
    // Close enough to stay in the frame (wider, they spend half their loop under the buttons at its edges).
    const a = (i / 6) * Math.PI * 2 + (rnd() - 0.5) * 0.6, r = (1.2 + rnd() * 0.4) * reach;
    return V(Math.cos(a) * r, (0.15 + rnd() * 0.5) * reach, Math.sin(a) * r * 0.75);
  });
  if (rnd() > 0.5) points.reverse();
  // Keep the loop clear of the scene: wherever it would pass through something, swing that part of the loop wider
  // and higher until it clears it, with room for the wings and the dips of bounding flight.
  if (heightAt && mode === "fly") {
    for (let pass = 0; pass < 24; pass++) {
      const trial = new THREE.CatmullRomCurve3(points, true, "centripetal");
      let clear = true;
      for (let i = 0; i < 160; i++) {
        const u = i / 160, p = trial.getPointAt(u), need = heightAt(p.x, p.z) + 0.3 - p.y;
        if (need <= 0) continue;
        clear = false;
        const w = points[Math.round(u * points.length) % points.length], out = Math.hypot(w.x, w.z) || 1;
        w.x += (w.x / out) * 0.1; w.z += (w.z / out) * 0.1; w.y += Math.min(need, 0.1) + 0.02;
      }
      if (clear) break;
    }
  }
  const path = new THREE.CatmullRomCurve3(points, true, "centripetal");
  const loop = path.getLength(), speed = 1.05 + rnd() * 0.3, offset = rnd();
  const bounding = (look.flight ?? "bound") === "bound";
  const rate = isHummer ? (hover ? 12.5 : 13.5) : bounding ? 8.5 + rnd() : 5.5;
  let lastT = -1, flap = rnd(), strokes = 3 + Math.floor(rnd() * 4), resting = 0, tuck = mode === "perch" ? 1 : 0, glide = 0;
  let lift = 0, climb = 0, bank = 0;
  // Perched and hovering: where the head is looking, the tail flick, the little hops, the hover darts.
  let lookYaw = 0, lookPitch = 0, nextLook = 0, flick = 0, nextFlick = 1 + rnd() * 3, hopFrom = 0, hopTo = 0, hopStart = -9, nextHop = 4 + rnd() * 4, nextDart = 0;
  const perchY = 0.056 * scale, hoverAt = new THREE.Vector3(), hoverGoal = new THREE.Vector3();
  let targetIdx = 0, foragePhase = 0, prevProbeAmt = 0, inTransit = false, transitDur = 0.8;
  const transitFrom = hoverTargets?.[0]?.at.clone() ?? V(0, 0, 0);
  let transitFromYaw = hoverTargets?.[0]?.yaw ?? 0, transitFromPitch = hoverTargets?.[0]?.aimPitch ?? 0;
  let curAimPitch = hoverTargets?.[0]?.aimPitch ?? 0;
  if (hover && hoverTargets?.length) {
    group.position.copy(hoverTargets[0].at);
    group.rotation.y = hoverTargets[0].yaw;
  }
  const headPitch = mode === "perch" ? 0.24 : hover ? 0.14 + curAimPitch * 0.65 : 0.10;
  body.rotation.order = "YXZ"; // turn first, then tilt, so the legs stay upright through a hop
  if (mode === "perch") {
    body.rotation.x = -0.34; // chest proud, tail angled gently down: balanced songbird stance
    body.position.y = perchY;
    setWings(0, 0, 0, 0, 0, 1);
  }
  const ease = (dt: number, rate: number) => (dt > 0 ? 1 - Math.exp(-dt * rate) : 1);
  const glance = (t: number, dt: number, wide: number) => {
    // Birds move their heads in quick snaps, then hold still.
    if (t >= nextLook) { lookYaw = (rnd() - 0.5) * wide; lookPitch = (rnd() - 0.5) * 0.32; nextLook = t + 0.35 + rnd() * 1.4; }
    head.rotation.y += (lookYaw - head.rotation.y) * ease(dt, 28);
    head.rotation.x += (headPitch + lookPitch - (song?.lift ?? 0) - head.rotation.x) * ease(dt, 28);
  };
  head.rotation.x = headPitch;
  const song = species === "nightingale" ? nightSong(group, billGroup, lowerBill, billLength, rnd) : null;

  return {
    object: group,
    update(t) {
      const dt = lastT < 0 ? 0 : Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      song?.update(t, dt);

      if (mode === "perch") {
        glance(t, dt, 2.2);
        if (t >= nextFlick) { flick = 1; nextFlick = t + 2.5 + rnd() * 4; }
        flick *= Math.exp(-dt * 7);
        tail.rotation.x = 0.08 + flick * 0.45; tail.scale.x = 1 + flick * 0.55;
        if (t >= nextHop) { hopFrom = body.rotation.y; hopTo = THREE.MathUtils.clamp(hopFrom + (rnd() - 0.5) * 1.4, -0.8, 0.8); hopStart = t; nextHop = t + 5 + rnd() * 6; }
        const hop = THREE.MathUtils.clamp((t - hopStart) / 0.24, 0, 1);
        body.rotation.y = THREE.MathUtils.lerp(hopFrom, hopTo, THREE.MathUtils.smootherstep(hop, 0, 1));
        body.position.y = perchY + Math.sin(hop * Math.PI) * 0.032 * scale;
        // Folded wings, lifted a touch with each tail flick and as it hops.
        setWings(0, 0, 0, 0, 0, 1 - flick * 0.1 - Math.sin(hop * Math.PI) * 0.22);
        const breath = 1 + Math.sin(t * 2.4) * 0.012;
        body.scale.setScalar(scale * breath);
        return;
      }

      if (hover) {
        if (hoverTargets?.length) {
          foragePhase += dt;
          if (!inTransit) {
            const cur = hoverTargets[targetIdx];
            const cycle = 1.55, u = (foragePhase % cycle) / cycle;
            let probeAmt = 0;
            if (u >= 0.18 && u < 0.42) probeAmt = THREE.MathUtils.smootherstep(u, 0.18, 0.42);
            else if (u >= 0.42 && u < 0.74) probeAmt = 1 - 0.06 * Math.sin(((u - 0.42) / 0.32) * Math.PI);
            else if (u >= 0.74 && u < 0.94) probeAmt = 1 - THREE.MathUtils.smootherstep(u, 0.74, 0.94);
            const surge = dt > 0 ? (probeAmt - prevProbeAmt) / dt : 0;
            prevProbeAmt = probeAmt;

            hoverGoal.copy(cur.at).addScaledVector(cur.probeVec, cur.probeDepth * probeAmt);
            hoverGoal.y += Math.sin(t * 4.8) * 0.004;
            group.position.lerp(hoverGoal, ease(dt, 14));
            group.rotation.y += wrap(cur.yaw - group.rotation.y) * ease(dt, 12);
            curAimPitch += (cur.aimPitch - curAimPitch) * ease(dt, 12);

            const bodyPitch = -0.36 + curAimPitch * 0.35 + THREE.MathUtils.clamp(surge * 0.035, -0.08, 0.08);
            body.position.set(0, Math.sin(t * 6.4) * 0.003, 0);
            body.rotation.set(bodyPitch, 0, Math.sin(t * 2.3) * 0.028);

            if (u > 0.14 && u < 0.92) {
              lookYaw = 0;
              lookPitch = 0;
            } else if (t >= nextLook) {
              lookYaw = (rnd() - 0.5) * 0.14;
              lookPitch = (rnd() - 0.5) * 0.05;
              nextLook = t + 0.4 + rnd() * 0.8;
            }
            head.rotation.y += (lookYaw - head.rotation.y) * ease(dt, 24);
            head.rotation.x += (0.14 + curAimPitch * 0.65 + lookPitch - head.rotation.x) * ease(dt, 24);

            if (foragePhase >= cycle * 2 && hoverTargets.length > 1) {
              inTransit = true;
              foragePhase = 0;
              prevProbeAmt = 0;
              transitFrom.copy(group.position);
              transitFromYaw = group.rotation.y;
              transitFromPitch = curAimPitch;
              targetIdx = (targetIdx + 1) % hoverTargets.length;
              const dist = transitFrom.distanceTo(hoverTargets[targetIdx].at);
              transitDur = THREE.MathUtils.clamp(dist * 0.75 + 0.48, 0.55, 1.25);
            }
          } else {
            const next = hoverTargets[targetIdx];
            const p = Math.min(1, foragePhase / transitDur);
            const s = THREE.MathUtils.smootherstep(p, 0, 1);
            const arc = Math.sin(p * Math.PI);
            const dist = transitFrom.distanceTo(next.at);

            hoverGoal.lerpVectors(transitFrom, next.at, s);
            hoverGoal.y += arc * (0.12 + 0.08 * Math.min(1.2, dist));
            const rXZ = Math.hypot(hoverGoal.x, hoverGoal.z);
            if (rXZ > 0.04) {
              const bow = arc * Math.min(0.16, dist * 0.18);
              hoverGoal.x += (hoverGoal.x / rXZ) * bow;
              hoverGoal.z += (hoverGoal.z / rXZ) * bow;
            }
            group.position.lerp(hoverGoal, ease(dt, 18));
            const targetYaw = transitFromYaw + wrap(next.yaw - transitFromYaw) * s;
            group.rotation.y += wrap(targetYaw - group.rotation.y) * ease(dt, 16);
            curAimPitch = THREE.MathUtils.lerp(transitFromPitch, next.aimPitch, s);

            const bodyPitch = -0.36 + curAimPitch * 0.35 + arc * 0.08;
            body.position.set(0, Math.sin(t * 6.4) * 0.003, 0);
            body.rotation.set(bodyPitch, 0, THREE.MathUtils.clamp(wrap(next.yaw - group.rotation.y) * -0.18, -0.25, 0.25));
            head.rotation.y += (0 - head.rotation.y) * ease(dt, 24);
            head.rotation.x += (0.14 + curAimPitch * 0.65 - head.rotation.x) * ease(dt, 24);

            if (p >= 1) {
              inTransit = false;
              foragePhase = 0;
            }
          }
        } else {
          if (t >= nextDart) {
            hoverGoal.set((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.10);
            nextDart = t + 1.1 + rnd() * 1.8;
          }
          const before = hoverAt.z;
          hoverAt.lerp(hoverGoal, ease(dt, 5.5));
          const surge = dt > 0 ? (hoverAt.z - before) / dt : 0;
          body.position.set(hoverAt.x, hoverAt.y + Math.sin(t * 3.6) * 0.006, hoverAt.z);
          const bodyPitch = -0.36 + THREE.MathUtils.clamp(surge * 1.1, -0.16, 0.16);
          body.rotation.set(bodyPitch, 0, Math.sin(t * 2.1) * 0.035);

          if (t >= nextLook) { lookYaw = (rnd() - 0.5) * 0.22; lookPitch = (rnd() - 0.5) * 0.08; nextLook = t + 0.5 + rnd() * 1.4; }
          head.rotation.y += (lookYaw - head.rotation.y) * ease(dt, 24);
          head.rotation.x += (0.14 - (bodyPitch + 0.36) * 0.5 + lookPitch - head.rotation.x) * ease(dt, 24);
        }

        const a = t * rate * Math.PI * 2;
        const elev = 0.72 + 0.34 * Math.sin(a * 2);
        const sweep = -0.22 + 0.58 * Math.sin(a);
        const twist = -0.45 + 0.32 * Math.cos(a);
        const bend = 0.16 * Math.cos(a);
        setWings(elev, sweep, twist, 0.05, bend, 0);
        if (ghostWings) {
          const ga = a - 0.85;
          applyWingRig(
            ghostWings,
            0.76 + 0.30 * Math.sin(ga * 2),
            -0.20 + 0.64 * Math.sin(ga),
            -0.42 + 0.28 * Math.cos(ga),
            0.04,
            0.14 * Math.cos(ga),
            0,
          );
        }
        // Keep the tail aligned along the back spine (like Image 2) instead of bent upward horizontally.
        tail.rotation.x = -0.02 + Math.sin(t * 4.5) * 0.04;
        tail.scale.x = 1.24 + Math.sin(t * 4.5) * 0.08;
        return;
      }

      // Wingbeats come in bouts. Between bouts a songbird tucks its wings and coasts; a dove glides on open wings.
      if (resting > 0) {
        resting -= dt;
        if (resting <= 0) strokes = 3 + Math.floor(rnd() * 4);
      } else {
        const before = flap;
        flap += dt * rate;
        if (Math.floor(flap) > Math.floor(before) && --strokes <= 0) {
          if (bounding) { resting = 0.18 + rnd() * 0.2; flap = Math.floor(flap); }
          else if (rnd() < 0.5 && !isHummer) { resting = 0.5 + rnd() * 0.8; flap = Math.floor(flap); }
          else strokes = 3 + Math.floor(rnd() * 4);
        }
      }
      tuck += ((bounding && resting > 0 ? 1 : 0) - tuck) * ease(dt, 22);
      glide += ((!bounding && resting > 0 ? 1 : 0) - glide) * ease(dt, 8);
      const stroke = beat(flap % 1, tuck, glide);

      // Each flap lifts the bird; with wings tucked it falls in a short arc, so the flight rises and dips.
      climb += ((bounding && resting > 0 ? -1.7 : 0.75) - lift * 5 - climb * 2.2) * dt;
      lift += climb * dt;
      body.position.y = -0.008 * stroke * (1 - tuck - glide);

      const u = ((t * speed) / loop + offset) % 1, p = path.getPointAt(u), heading = path.getTangentAt(u), ahead = path.getTangentAt((u + 0.01) % 1);
      const yaw = Math.atan2(heading.x, heading.z), turn = wrap(Math.atan2(ahead.x, ahead.z) - yaw) / ((0.01 * loop) / speed);
      bank += (THREE.MathUtils.clamp(-turn * 0.35, -0.9, 0.9) - bank) * ease(dt, 4);
      group.position.set(p.x, p.y + lift, p.z);
      group.rotation.set(-Math.atan2(heading.y * speed + climb, speed) * 0.7, yaw, bank);
      // The tail fans out in tight turns and while coasting.
      tail.rotation.x = 0.05 + climb * 0.1; tail.scale.x = 1 + Math.abs(bank) * 0.5 + glide * 0.3;
      glance(t, dt, 0.4);
    },
  };
}

/* ---------- Butterflies ---------- */

type WingArt = "morpho" | "monarch" | "eggfly" | "violet" | "moth" | "tint";
export const butterflySpecies: WingArt[] = ["morpho", "monarch", "eggfly", "violet"];

/** Cubic Bezier evaluation in 2D. */
function cubic2D(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], t: number): [number, number] {
  const u = 1 - t, u2 = u * u, t2 = t * t;
  return [
    u2 * u * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t2 * t * p3[0],
    u2 * u * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t2 * t * p3[1],
  ];
}

/**
 * Exact perimeter point on the forewing or hindwing in normalized [0, 1] × [0, 1] canvas coordinates,
 * with delicate natural scalloping along the outer margin (termen) between the wing veins.
 */
function butterflyPerimeterPoint(fore: boolean, u: number): [number, number] {
  if (fore) {
    if (u < 0.38) {
      return cubic2D([0.02, 0.42], [0.3, 0.12], [0.7, 0.04], [0.97, 0.08], u / 0.38);
    } else if (u < 0.74) {
      const q = (u - 0.38) / 0.36;
      const [x, y] = cubic2D([0.97, 0.08], [0.99, 0.35], [0.9, 0.62], [0.66, 0.86], q);
      const scallop = Math.sin(q * Math.PI * 6) * 0.008 * Math.sin(q * Math.PI);
      return [x + scallop, y + scallop * 0.4];
    } else if (u < 0.94) {
      return cubic2D([0.66, 0.86], [0.45, 0.9], [0.2, 0.86], [0.02, 0.74], (u - 0.74) / 0.2);
    }
    const q = (u - 0.94) / 0.06;
    return [0.02, THREE.MathUtils.lerp(0.74, 0.42, q)];
  }
  if (u < 0.34) {
    return cubic2D([0.02, 0.1], [0.4, 0.02], [0.85, 0.12], [0.9, 0.42], u / 0.34);
  } else if (u < 0.74) {
    const q = (u - 0.34) / 0.4;
    const [x, y] = cubic2D([0.9, 0.42], [0.92, 0.7], [0.6, 0.97], [0.3, 0.95], q);
    const scallop = Math.sin(q * Math.PI * 6) * 0.011 * Math.sin(q * Math.PI);
    return [x + scallop * 0.8, y + scallop * 0.8];
  } else if (u < 0.94) {
    return cubic2D([0.3, 0.95], [0.12, 0.9], [0.04, 0.7], [0.02, 0.5], (u - 0.74) / 0.2);
  }
  const q = (u - 0.94) / 0.06;
  return [0.02, THREE.MathUtils.lerp(0.5, 0.1, q)];
}

/**
 * Contoured 3D butterfly wing mesh built directly along the scalloped Bezier silhouette of the forewing or hindwing.
 * Because the geometry ends cleanly at the wing margin (with zero rectangular plane outside the wing) and has a natural
 * 3D dorsal camber, it never casts rectangular AO/shadow planes and curves gracefully in flight.
 */
function butterflyWingGeometry(fore: boolean, side: number) {
  const steps = 64, rings = 7;
  const hubX = 0.02, hubY = fore ? 0.58 : 0.32;
  const span = fore ? 0.205 : 0.165, chord = fore ? 0.205 : 0.165;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let k = 0; k <= steps; k++) {
      const [px, py] = butterflyPerimeterPoint(fore, k / steps);
      const cx = THREE.MathUtils.lerp(hubX, px, t);
      const cy = THREE.MathUtils.lerp(hubY, py, t);
      const x = side * (cx - 0.02) * span;
      const z = (0.5 - cy) * chord;
      // Gentle dorsal camber across the discal cell and costal leading edge, with subtle marginal wave.
      const camber = Math.sin(t * Math.PI) * (fore ? 0.012 : 0.009) + (1 - cy) * Math.sin(cx * Math.PI) * 0.004;
      pos.push(x, camber, z);
      uv.push(cx, 1 - cy);
    }
  }
  for (let r = 0; r < rings; r++) for (let k = 0; k < steps; k++) {
    const a = r * (steps + 1) + k, b = a + steps + 1;
    if (side > 0) index.push(a, a + 1, b, b, a + 1, b + 1);
    else index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Forewing (long, pointed apex) or hindwing (rounded lobe) outline, hinge at the left edge, front at the top. */
function wingPath(s: number, fore: boolean) {
  const path = new Path2D();
  const steps = 64;
  for (let k = 0; k <= steps; k++) {
    const [x, y] = butterflyPerimeterPoint(fore, k / steps);
    if (k === 0) path.moveTo(x * s, y * s);
    else path.lineTo(x * s, y * s);
  }
  path.closePath();
  return path;
}

function veinsFrom(g: CanvasRenderingContext2D, s: number, color: string, width: number, fore: boolean) {
  g.strokeStyle = color; g.lineCap = "round";
  const ends = fore
    ? [[0.97, 0.1], [0.95, 0.28], [0.89, 0.46], [0.78, 0.65], [0.64, 0.83], [0.42, 0.88], [0.2, 0.84]]
    : [[0.88, 0.35], [0.85, 0.55], [0.72, 0.78], [0.52, 0.93], [0.3, 0.95], [0.12, 0.86]];
  for (let i = 0; i < ends.length; i++) {
    const [x, y] = ends[i];
    g.lineWidth = width * (i === 0 ? 1.15 : 0.85);
    g.beginPath();
    g.moveTo(s * 0.02, s * (fore ? 0.56 : 0.28));
    g.quadraticCurveTo(s * (x * 0.46), s * (fore ? 0.44 : 0.34 + y * 0.2), s * x, s * y);
    g.stroke();
  }
}

function marginDots(g: CanvasRenderingContext2D, s: number, color: string, fore: boolean, rows: number) {
  g.fillStyle = color;
  const pts = fore
    ? [[0.93, 0.14], [0.92, 0.26], [0.88, 0.4], [0.82, 0.54], [0.74, 0.67], [0.64, 0.79]]
    : [[0.84, 0.42], [0.81, 0.58], [0.71, 0.74], [0.57, 0.86], [0.41, 0.9], [0.26, 0.88]];
  for (let r = 0; r < rows; r++) for (const [x, y] of pts) {
    const k = 1 - r * 0.065;
    g.beginPath();
    g.arc(s * (x * k + 0.025 * r), s * (y * k + 0.035 * r), s * (r === 0 ? 0.013 : 0.0095), 0, Math.PI * 2);
    g.fill();
  }
}

function wingArt(art: WingArt, fore: boolean, tint = "#c0392b") {
  return paint(512, (g, s) => {
    // Fill the canvas with the dark wing-margin tone so the contoured 3D mesh edge never samples transparent pixels.
    g.fillStyle = art === "moth" ? "#8a7656" : "#0e0a08";
    g.fillRect(0, 0, s, s);
    const shape = wingPath(s, fore);
    g.save(); g.clip(shape);
    if (art === "tint") {
      // Any requested color, painted like a real wing: deep at the body, bright mid-wing, lighter toward the edge.
      const fill = g.createRadialGradient(0, s * 0.5, s * 0.04, 0, s * 0.5, s * 0.95);
      fill.addColorStop(0, mix(tint, "#000000", 0.55)); fill.addColorStop(0.35, tint); fill.addColorStop(0.74, mix(tint, "#ffffff", 0.28)); fill.addColorStop(0.89, mix(tint, "#000000", 0.68));
      g.fillStyle = fill; g.fillRect(0, 0, s, s);
      veinsFrom(g, s, mix(tint, "#000000", 0.72) + "cc", 4.2, fore);
    } else if (art === "morpho") {
      const fill = g.createRadialGradient(0, s * 0.5, s * 0.05, 0, s * 0.5, s * 0.95);
      fill.addColorStop(0, "#153272"); fill.addColorStop(0.28, "#3da8f5"); fill.addColorStop(0.68, "#9be0ff"); fill.addColorStop(0.84, "#2454b5"); fill.addColorStop(0.9, "#110d0b");
      g.fillStyle = fill; g.fillRect(0, 0, s, s);
      veinsFrom(g, s, "#13295c88", 2.8, fore);
      marginDots(g, s, "#f6f8ff", fore, 1);
    } else if (art === "monarch") {
      g.fillStyle = "#e8650e"; g.fillRect(0, 0, s, s);
      const glow = g.createRadialGradient(s * 0.38, s * 0.5, 0, s * 0.38, s * 0.5, s * 0.62);
      glow.addColorStop(0, "#ff9924"); glow.addColorStop(0.7, "#e25d0c"); glow.addColorStop(1, "#b83e06");
      g.fillStyle = glow; g.fillRect(0, 0, s, s);
      veinsFrom(g, s, "#140b06", 9.5, fore);
      if (fore) {
        g.fillStyle = "#140b06"; g.beginPath(); g.ellipse(s * 0.85, s * 0.18, s * 0.22, s * 0.16, -0.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffb84d";
        for (const [x, y] of [[0.78, 0.16], [0.86, 0.22], [0.72, 0.24]]) { g.beginPath(); g.arc(s * x, s * y, s * 0.022, 0, Math.PI * 2); g.fill(); }
      }
    } else if (art === "eggfly") {
      g.fillStyle = "#0b0a12"; g.fillRect(0, 0, s, s);
      const patch = g.createRadialGradient(s * (fore ? 0.55 : 0.45), s * 0.45, 0, s * (fore ? 0.55 : 0.45), s * 0.45, s * 0.26);
      patch.addColorStop(0, "#f5f3ff"); patch.addColorStop(0.45, "#8a7cff"); patch.addColorStop(0.78, "#2a1fb0"); patch.addColorStop(1, "#0b0a1200");
      g.fillStyle = patch; g.fillRect(0, 0, s, s);
      if (fore) { g.fillStyle = "#ffffffdd"; g.beginPath(); g.ellipse(s * 0.84, s * 0.2, s * 0.05, s * 0.025, -0.5, 0, Math.PI * 2); g.fill(); }
    } else if (art === "violet") {
      const fill = g.createLinearGradient(0, 0, s, s);
      fill.addColorStop(0, fore ? "#3b2a9a" : "#ff4fae"); fill.addColorStop(0.6, fore ? "#8a6af0" : "#ff8fd0"); fill.addColorStop(0.9, "#1a1030");
      g.fillStyle = fill; g.fillRect(0, 0, s, s);
      veinsFrom(g, s, "#1a103099", 3.2, fore);
    } else {
      g.fillStyle = "#cdbf9f"; g.fillRect(0, 0, s, s);
      g.strokeStyle = "#8a7656"; g.lineWidth = 9;
      for (const y of [0.35, 0.6]) { g.beginPath(); g.moveTo(0, s * y); g.quadraticCurveTo(s * 0.5, s * (y - 0.1), s, s * (y + 0.05)); g.stroke(); }
      g.fillStyle = "#3a2a1a"; g.beginPath(); g.arc(s * 0.55, s * 0.5, s * 0.06, 0, Math.PI * 2); g.fill();
    }
    // Dark velvet outer border and submarginal spots.
    if (art !== "moth") { g.strokeStyle = "#0e0a08"; g.lineWidth = art === "morpho" ? 24 : 30; g.stroke(shape); }
    if (art === "monarch" || art === "eggfly" || art === "tint") marginDots(g, s, "#ffffff", fore, art === "tint" ? 1 : 2);
    g.restore();
  });
}

/** A butterfly with separate contoured 3D fore and hind wings, a segmented body and clubbed antennae. */
export function butterfly(
  species: string,
  seed: number,
  center: THREE.Vector3,
  reach: number,
  tint?: string,
  scenery?: {
    blocked(p: THREE.Vector3, r: number): boolean;
    heightAt(x: number, z: number, pad: number): number;
    radiusAt(angle: number, y: number, pad: number, ox?: number, oz?: number): number;
  },
  slot = 0,
  total = 1,
): Critter {
  const rnd = random(seed);
  // A named color wins ("red butterfly"); otherwise a named species; otherwise a mix of real species.
  const art: WingArt = tint ? "tint" : (["morpho", "monarch", "eggfly", "violet", "moth"] as WingArt[]).includes(species as WingArt) ? species as WingArt : butterflySpecies[seed % butterflySpecies.length];
  const foreMap = wingArt(art, true, tint), hindMap = wingArt(art, false, tint);
  const wingMaterial = (map: THREE.Texture) => new THREE.MeshPhysicalMaterial({
    map, side: THREE.DoubleSide, roughness: 0.48, sheen: 0.65, sheenRoughness: 0.4, sheenColor: new THREE.Color("#ffffff"),
    ...(art === "morpho" ? { iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600, roughness: 0.28, metalness: 0.12 } : {}),
  });
  const fore = wingMaterial(foreMap), hind = wingMaterial(hindMap);
  const group = new THREE.Group(), wings: { hinge: THREE.Group; side: number; lag: number }[] = [];
  for (const side of [-1, 1]) {
    for (const [isFore, material] of [[true, fore], [false, hind]] as const) {
      const hinge = new THREE.Group();
      const wing = new THREE.Mesh(butterflyWingGeometry(isFore, side), material);
      wing.userData.noAO = true;
      // Forewing sits on the front thorax and overlaps slightly above the hindwing's leading edge.
      wing.position.set(0, isFore ? 0.0025 : 0, isFore ? 0.036 : -0.024);
      hinge.add(wing); group.add(hinge);
      wings.push({ hinge, side, lag: isFore ? 0 : 0.18 });
    }
  }
  // Body: head, fuzzy thorax and a segmented abdomen, plus two antennae with clubbed tips — one merged mesh.
  const parts: THREE.BufferGeometry[] = [
    new THREE.SphereGeometry(0.013, 10, 8).translate(0, 0, 0.06),
    new THREE.CapsuleGeometry(0.014, 0.04, 4, 10).rotateX(Math.PI / 2).translate(0, 0, 0.03),
  ];
  for (let i = 0; i < 6; i++) parts.push(new THREE.SphereGeometry(0.011 - i * 0.0012, 10, 6).scale(1, 1, 1.4).translate(0, 0, -0.005 - i * 0.016));
  for (const side of [-1, 1]) {
    const tip = V(side * 0.035, 0.03, 0.135);
    parts.push(segment(V(side * 0.004, 0.006, 0.07), tip, 0.0012, 4), new THREE.SphereGeometry(0.004, 6, 4).translate(tip.x, tip.y, tip.z));
  }
  const body = new THREE.Mesh(mergeGeometries(parts.map(p => { const flat = p.index ? p.toNonIndexed() : p; flat.deleteAttribute("uv"); return flat; }))!, new THREE.MeshStandardMaterial({ color: "#16141a", roughness: 0.85 }));
  body.userData.noAO = true;
  parts.forEach(p => p.dispose());
  group.add(body);
  group.traverse(o => { o.castShadow = true; });
  group.rotation.order = "YXZ"; // heading, then nose pitch, then bank

  // Precompute a smooth 360° × height clearance envelope around the arrangement occupancy:
  // compact around single stems/vases and wide around full bouquets, with zero sharp kinks.
  const angBins = 32, yBins = 6, yMin = 0.10, yMax = 0.64, wingPad = 0.28;
  const grid = Array.from({ length: yBins }, (_, iy) => {
    const y = yMin + (iy / (yBins - 1)) * (yMax - yMin);
    const row = Array.from({ length: angBins }, (_, ia) => {
      const a = (ia / angBins) * Math.PI * 2;
      return Math.max(0.38 * reach, scenery ? scenery.radiusAt(a, y, wingPad, center.x, center.z) : 0.42 * reach);
    });
    for (let pass = 0; pass < 3; pass++) {
      const prev = row.slice();
      for (let ia = 0; ia < angBins; ia++) {
        const l = prev[(ia - 1 + angBins) % angBins], c = prev[ia], r = prev[(ia + 1) % angBins];
        row[ia] = Math.max(c * 0.94, 0.25 * l + 0.5 * c + 0.25 * r);
      }
    }
    return row;
  });
  for (let iy = 0; iy < yBins; iy++) {
    const down = grid[Math.max(0, iy - 1)], cur = grid[iy].slice(), up = grid[Math.min(yBins - 1, iy + 1)];
    for (let ia = 0; ia < angBins; ia++) {
      grid[iy][ia] = Math.max(cur[ia] * 0.95, 0.2 * down[ia] + 0.6 * cur[ia] + 0.2 * up[ia]);
    }
  }

  const envelope = (angle: number, y: number) => {
    const u = (((angle / (Math.PI * 2)) % 1) + 1) % 1 * angBins;
    const ia0 = Math.floor(u) % angBins, ia1 = (ia0 + 1) % angBins, fa = u - Math.floor(u);
    const v = THREE.MathUtils.clamp((y - yMin) / (yMax - yMin), 0, 1) * (yBins - 1);
    const iy0 = Math.min(yBins - 2, Math.floor(v)), iy1 = iy0 + 1, fy = v - iy0;
    const r0 = THREE.MathUtils.lerp(grid[iy0][ia0], grid[iy0][ia1], fa);
    const r1 = THREE.MathUtils.lerp(grid[iy1][ia0], grid[iy1][ia1], fa);
    return THREE.MathUtils.lerp(r0, r1, fy);
  };

  // Continuous dt-integrated orbital + wandering state (never multiplying elapsed time `t` by a changing state,
  // which previously caused teleport jumps when `glide` toggled).
  const rate = 6.5 + rnd() * 2.5, speed = 0.56 + rnd() * 0.18;
  const dir = slot % 2 === 0 ? 1 : -1;
  const laneR = (slot % 3) * 0.11, laneY = total > 1 ? ((slot / (total - 1)) - 0.5) * 0.14 : 0;
  let theta = wrap((slot / Math.max(1, total)) * Math.PI * 2 + rnd() * 0.45);
  let wPhase = rnd() * Math.PI * 2;
  let curY = THREE.MathUtils.clamp(center.y + laneY + Math.sin(wPhase) * 0.12, 0.16, 0.58);
  let curR = envelope(theta, curY) + 0.08 + laneR;
  const pos = V(center.x + Math.cos(theta) * curR, curY, center.z + Math.sin(theta) * curR);
  const vel = V(-dir * Math.sin(theta) * speed, 0, dir * Math.cos(theta) * speed);
  let yaw = Math.atan2(vel.x, vel.z), pitch = 0.08, bank = 0;
  let beat = 0.2 + rnd() * 0.2, beatsLeft = 3 + Math.floor(rnd() * 5), gliding = 0, glide = 0, lastT = -1;

  // One wingbeat, p in [0, 1): 1 with the wings clapped together above the back, -1 at the bottom of the
  // downstroke. The downstroke is the power stroke, so it takes a little less of the cycle than the upstroke.
  const stroke = (p: number) => {
    const q = p - Math.floor(p), s = q < 0.45 ? (q / 0.45) * 0.5 : 0.5 + ((q - 0.45) / 0.55) * 0.5;
    return Math.cos(s * Math.PI * 2);
  };
  const ease = (dt: number, k: number) => (dt > 0 ? 1 - Math.exp(-dt * k) : 1);

  const stepFlight = (dt: number) => {
    wPhase += dt * (0.85 + (seed % 5) * 0.06);
    const f = stroke(beat), downstroke = Math.sin(((beat % 1) / 0.45) * Math.PI) * (beat % 1 < 0.45 ? 1 : 0);

    // Smoothly vary cruise pace and advance angle strictly by dt so position is 100% continuous.
    const pace = (0.72 + 0.28 * Math.sin(wPhase * 1.1 + seed)) * (1 - 0.22 * glide);
    theta = wrap(theta + (dir * speed * pace * dt) / Math.max(0.45, curR));

    const goalY = THREE.MathUtils.clamp(
      center.y + laneY + Math.sin(wPhase * 1.15 + seed) * 0.14 + Math.cos(wPhase * 1.85 + seed * 1.7) * 0.07,
      0.16,
      0.58,
    );
    curY += (goalY - curY) * ease(dt, 3.2);

    const minR = envelope(theta, curY);
    const wanderR = 0.06 + laneR + (0.5 + 0.5 * Math.sin(wPhase * 1.6 + seed * 1.3)) * 0.14 + (0.5 + 0.5 * Math.cos(wPhase * 2.5 + seed)) * 0.06;
    const goalR = minR + wanderR;
    curR += (goalR - curR) * ease(dt, 4.2);
    if (curR < minR) curR += (minR - curR) * ease(dt, 14);

    const bob = -f * 0.018 * (1 - glide) + Math.sin(wPhase * 3.1 + seed) * 0.014;
    const nextX = center.x + Math.cos(theta) * curR;
    const nextY = curY + bob;
    const nextZ = center.z + Math.sin(theta) * curR;

    if (dt > 1e-4) {
      const vx = (nextX - pos.x) / dt, vy = (nextY - pos.y) / dt, vz = (nextZ - pos.z) / dt;
      vel.x += (vx - vel.x) * ease(dt, 8);
      vel.y += (vy - vel.y) * ease(dt, 8);
      vel.z += (vz - vel.z) * ease(dt, 8);
    }
    pos.set(nextX, nextY, nextZ);
    group.position.copy(pos);

    const goalYaw = Math.atan2(vel.x, vel.z) + Math.sin(wPhase * 3.8 + seed) * 0.08 * (1 - glide * 0.5);
    const dYaw = wrap(goalYaw - yaw);
    yaw = wrap(yaw + dYaw * ease(dt, 10));
    const turnRate = dt > 1e-4 ? dYaw / dt : 0;
    bank += (THREE.MathUtils.clamp(-turnRate * 0.16, -0.42, 0.42) - bank) * ease(dt, 6);

    const horizSpeed = Math.hypot(vel.x, vel.z) || speed;
    const goalPitch = -Math.atan2(vel.y, horizSpeed) * 0.65 + 0.08 - downstroke * 0.12 * (1 - glide);
    pitch += (goalPitch - pitch) * ease(dt, 10);
    group.rotation.set(pitch, yaw, bank);

    for (const w of wings) {
      // Hindwings trail the forewings slightly. Turning about the body's long axis by side × angle lifts both wings together.
      const flap = 0.38 + 0.82 * stroke(beat - w.lag * 0.35) * (w.lag ? 0.94 : 1);
      w.hinge.rotation.z = w.side * THREE.MathUtils.lerp(flap, 0.44, glide);
    }
  };
  stepFlight(0);

  return {
    object: group,
    update(t) {
      const dt = lastT < 0 ? 0 : Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      if (gliding > 0) {
        gliding -= dt;
        if (gliding <= 0) beatsLeft = 4 + Math.floor(rnd() * 5);
      } else {
        const before = beat;
        beat += dt * rate;
        if (Math.floor(beat) > Math.floor(before) && --beatsLeft <= 0) {
          if (rnd() < 0.55) { gliding = 0.22 + rnd() * 0.35; beat = Math.floor(beat); }
          else beatsLeft = 3 + Math.floor(rnd() * 5);
        }
      }
      glide += ((gliding > 0 ? 1 : 0) - glide) * ease(dt, 10);
      stepFlight(dt);
    },
  };
}

/* ---------- Koi ---------- */

function koiTexture(seed: number) {
  const rnd = random(seed);
  return paint(256, (g, s) => {
    g.fillStyle = "#fbf6ee"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = rnd() > 0.3 ? "#f05a1c" : "#1d1d1d";
      g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 20 + rnd() * 40, 14 + rnd() * 26, rnd() * 3, 0, Math.PI * 2); g.fill();
    }
  });
}

export function koi(seed: number, water: { y: number; radius: number; x: number; z: number }): Critter {
  const rnd = random(seed), map = koiTexture(seed);
  const skin = new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
  const fin = new THREE.MeshPhysicalMaterial({ color: "#ffd9bf", transparent: true, opacity: 0.75, roughness: 0.4, side: THREE.DoubleSide });
  const profile = [[0, 0], [0.02, 0.02], [0.045, 0.08], [0.05, 0.14], [0.04, 0.22], [0.02, 0.28], [0.008, 0.31]];
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 20).rotateX(-Math.PI / 2).scale(1, 0.75, 1).translate(0, 0, 0.16), skin);
  const tail = new THREE.Mesh(leafletGeometry(0.12, 0.09, 0, 0).rotateX(Math.PI / 2).rotateZ(Math.PI), fin);
  tail.position.z = -0.15;
  group.add(body, tail);
  for (const side of [-1, 1]) {
    const pectoral = new THREE.Mesh(leafletGeometry(0.06, 0.04, 0, 0), fin);
    pectoral.position.set(side * 0.04, -0.01, 0.08); pectoral.rotation.set(-1.2, 0, side * 1.1);
    group.add(pectoral);
  }
  // The water is a mirror, so a koi shows only at the surface: they glide with their backs just breaking it, as koi do
  // when they come up to be fed.
  group.scale.setScalar(1.45);
  const phase = rnd() * 10, radius = water.radius * (0.4 + rnd() * 0.3), dir = rnd() > 0.5 ? 1 : -1;
  return {
    object: group,
    update(t) {
      const a = dir * t * 0.35 + phase;
      group.position.set(water.x + Math.cos(a) * radius, water.y - 0.012, water.z + Math.sin(a) * radius);
      group.rotation.y = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
      tail.rotation.y = Math.sin(t * 7 + phase) * 0.45;
      body.rotation.y = Math.sin(t * 7 + phase + 1) * 0.06;
    },
  };
}
