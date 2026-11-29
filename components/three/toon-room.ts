// The pop-up book's toon room: the same carousel book, but the room inside is built from real 3D furniture in mesh toon
// (MeshToonMaterial: every surface lit in three hard flat steps, outlined in dark ink by the ink pass), like a little
// cutaway dollhouse room: a bed with pillows, a desk and chair with a lamp, a potted plant, a floor lamp, a rug, a window
// with curtains, a shelf of books, frames and a clock. No paper, no drawing. In each piece's own space: y = 0 is the
// floor; a piece that stands against a wall has its back at -z and faces +z, into the room.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { paint, random } from "./flora";
import { heartShape } from "./gifts";

/** The room's colors: bright game pastels, a little stronger than the paper book's. */
export type RoomPalette = { wall: string; trim: string; floor: string; seam: string; rug: string; rugEdge: string; blanket: string; sheet: string; wood: string; accent: string; leaf: string; pot: string; curtain: string; lamp: string; cloth: string };
export const ROOM_PALETTES: RoomPalette[] = [
  { wall: "#f7d8c6", trim: "#fff6ee", floor: "#dcaa78", seam: "#b98455", rug: "#f48fab", rugEdge: "#fcd3de", blanket: "#86b4f2", sheet: "#ffffff", wood: "#b98055", accent: "#ffd166", leaf: "#5fb86c", pot: "#ea7e5c", curtain: "#ff9fb6", lamp: "#ffe29a", cloth: "#8a98e6" },
  { wall: "#cfe3f8", trim: "#ffffff", floor: "#e0b282", seam: "#bd8a5b", rug: "#ffd166", rugEdge: "#fff0c2", blanket: "#f6a1b8", sheet: "#ffffff", wood: "#c58c5f", accent: "#9b8cf2", leaf: "#58b375", pot: "#f2a65e", curtain: "#ffd166", lamp: "#fbd0da", cloth: "#e58fa6" },
  { wall: "#d6f0d6", trim: "#fbfff9", floor: "#d8a473", seam: "#b37f51", rug: "#c5a7f2", rugEdge: "#ece0ff", blanket: "#ffb37e", sheet: "#ffffff", wood: "#a9744c", accent: "#ff8fa8", leaf: "#4faa64", pot: "#8fa8ef", curtain: "#c5a7f2", lamp: "#ffe29a", cloth: "#93c6aa" },
];
/** What the room stands on: a soft warm ground, plain, with no paper in it. */
export const ROOM_BACKDROP = "#f1e4da";

/** Mesh toon's ramp: three hard steps of light, as MeshToonMaterial reads it. Shared by every toon surface. */
let ramp: THREE.DataTexture | null = null;
function toonRamp() {
  if (ramp) return ramp;
  const steps = [120, 196, 255];
  ramp = new THREE.DataTexture(new Uint8Array(steps.flatMap(v => [v, v, v, 255])), steps.length, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  ramp.userData.shared = true; // (never disposed with a room: every room shares it)
  return ramp;
}

/** A mesh toon surface: one flat color (or a clean picture) lit in hard steps. */
export function toonPaint(color: string, o: { map?: THREE.Texture; emissive?: string; side?: THREE.Side } = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...(o.map ? { map: o.map } : {}), ...(o.emissive ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: 1 } : {}), side: o.side ?? THREE.FrontSide });
}

const solid = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const at = (mesh: THREE.Object3D, x: number, y: number, z: number) => { mesh.position.set(x, y, z); return mesh; };

/** Clean wooden planks: alternating tones, a darker seam between boards, staggered ends. No grain lines, no ink. */
export function roomFloorMap(p: RoomPalette, size: number, seed: number) {
  const rnd = random(seed);
  const map = paint(size, (g, s) => {
    const rows = 9, h = s / rows, base = new THREE.Color(p.floor);
    for (let r = 0; r < rows; r++) {
      let x = -(r % 3) * s * 0.12;
      while (x < s) {
        const w = s * (0.28 + rnd() * 0.2);
        g.fillStyle = base.clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.05).getStyle();
        g.fillRect(x, r * h, w, h);
        g.fillStyle = p.seam; g.fillRect(x + w - 3, r * h, 3, h);
        x += w;
      }
      g.fillStyle = p.seam; g.fillRect(0, r * h, s, 3);
    }
  });
  return map;
}

/* ---------- On the walls ---------- */

/**
 * What hangs on a wall, in the wall's own space (x along the wall from the spine, y up, the room at +z): a window with
 * curtains, frames and a baseboard on the window wall; a shelf of books, a clock and a frame on the other.
 */
export function wallDetails(kind: "window" | "shelf", L: number, H: number, p: RoomPalette, night: boolean, seed: number) {
  const group = new THREE.Group(), rnd = random(seed);
  const trim = toonPaint(p.trim), wood = toonPaint(p.wood);
  group.add(at(solid(new THREE.BoxGeometry(L, 0.1, 0.04), trim), L / 2, 0.05, 0.02)); // the baseboard
  const frame = (x: number, y: number, w: number, h: number, art: string) => {
    const g = new THREE.Group();
    g.add(solid(rbox(w, h, 0.05, 0.015), trim));
    g.add(at(solid(new THREE.BoxGeometry(w * 0.78, h * 0.78, 0.02), toonPaint(art)), 0, 0, 0.022));
    const heart = new THREE.ExtrudeGeometry(heartShape(Math.min(w, h) * 0.18), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 8 });
    g.add(at(solid(heart, toonPaint(p.rug)), 0, 0, 0.03));
    return at(g, x, y, 0.03);
  };
  if (kind === "window") {
    const cx = L * 0.52, cy = H * 0.58, w = L * 0.32, h = H * 0.36, bar = 0.07;
    // The view out: a clear sky with two puffy clouds, or the night with a moon.
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: night ? "#3e4fae" : "#9fd2ff" }));
    group.add(at(sky, cx, cy, 0.006));
    if (night) {
      group.add(at(new THREE.Mesh(new THREE.CircleGeometry(h * 0.12, 24), new THREE.MeshBasicMaterial({ color: "#fff3b8" })), cx + w * 0.22, cy + h * 0.2, 0.01));
      for (let i = 0; i < 6; i++) group.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.018, 6), new THREE.MeshBasicMaterial({ color: "#fff8d6" })), cx + (rnd() - 0.5) * w * 0.85, cy + (rnd() - 0.3) * h * 0.7, 0.01));
    } else {
      const cloud = new THREE.MeshBasicMaterial({ color: "#ffffff" });
      for (const [dx, dy, s] of [[-0.22, 0.18, 1], [0.2, -0.12, 0.75]]) for (const [ox, oy, r] of [[-0.09, 0, 0.07], [0, 0.03, 0.09], [0.09, 0, 0.065]]) {
        const puff = new THREE.Mesh(new THREE.CircleGeometry(r * s * h * 2.2, 20), cloud);
        group.add(at(puff, cx + dx * w + ox * s * h * 2, cy + dy * h + oy * s * h * 2, 0.008));
      }
    }
    // Its frame, the cross bars and the sill.
    group.add(at(solid(new THREE.BoxGeometry(w + bar * 2, bar, 0.1), trim), cx, cy + h / 2 + bar / 2, 0.05));
    group.add(at(solid(new THREE.BoxGeometry(w + bar * 2, bar, 0.1), trim), cx, cy - h / 2 - bar / 2, 0.05));
    group.add(at(solid(new THREE.BoxGeometry(bar, h, 0.1), trim), cx - w / 2 - bar / 2, cy, 0.05));
    group.add(at(solid(new THREE.BoxGeometry(bar, h, 0.1), trim), cx + w / 2 + bar / 2, cy, 0.05));
    group.add(at(solid(new THREE.BoxGeometry(bar * 0.6, h, 0.06), trim), cx, cy, 0.03));
    group.add(at(solid(new THREE.BoxGeometry(w, bar * 0.6, 0.06), trim), cx, cy, 0.03));
    group.add(at(solid(rbox(w + bar * 4, 0.06, 0.24, 0.02), trim), cx, cy - h / 2 - bar - 0.03, 0.12));
    // A little potted cactus on the sill.
    const potX = cx - w * 0.28, sillTop = cy - h / 2 - bar;
    group.add(at(solid(new THREE.CylinderGeometry(0.075, 0.06, 0.13, 16), toonPaint(p.pot)), potX, sillTop + 0.065, 0.14));
    group.add(at(solid(new THREE.CapsuleGeometry(0.045, 0.1, 6, 12), toonPaint(p.leaf)), potX, sillTop + 0.2, 0.14));
    // Curtains, gathered in soft folds, hanging from a rod.
    const rodY = cy + h / 2 + bar + 0.12;
    group.add(at(solid(new THREE.CylinderGeometry(0.022, 0.022, w + 0.9, 10).rotateZ(Math.PI / 2), wood), cx, rodY, 0.1));
    for (const s of [-1, 1]) group.add(at(solid(new THREE.SphereGeometry(0.045, 12, 10), wood), cx + s * (w / 2 + 0.45), rodY, 0.1));
    const curtainMat = toonPaint(p.curtain, { side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const cw = w * 0.36, ch = h + 0.45;
      const geometry = new THREE.PlaneGeometry(cw, ch, 24, 8);
      const pos = geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), down = 0.5 - y / ch; // 0 at the top, 1 at the bottom
        // Folds, and the curtain drawn back to the side lower down, where it's tied.
        pos.setZ(i, Math.sin((x / cw) * Math.PI * 5) * 0.035);
        pos.setX(i, x - s * Math.sin(Math.min(1, down / 0.7) * Math.PI * 0.5) * cw * 0.22 * (0.5 + x / cw * s * 0.5));
      }
      geometry.computeVertexNormals();
      group.add(at(solid(geometry, curtainMat), cx + s * (w / 2 + cw * 0.3), rodY - ch / 2 - 0.02, 0.13));
    }
    group.add(frame(L * 0.18, H * 0.62, L * 0.11, H * 0.15, p.accent));
    group.add(frame(L * 0.86, H * 0.66, L * 0.09, H * 0.12, p.rugEdge));
  } else {
    // A shelf on two brackets, books leaning along it, a little trailing plant at the end.
    const sx = L * 0.58, sy = H * 0.56, sw = L * 0.36, depth = 0.26;
    group.add(at(solid(rbox(sw, 0.06, depth, 0.015), wood), sx, sy, depth / 2));
    for (const s of [-1, 1]) group.add(at(solid(new THREE.BoxGeometry(0.04, 0.18, 0.16), wood), sx + s * sw * 0.38, sy - 0.12, 0.08));
    const colors = [p.blanket, p.accent, p.curtain, p.rug, p.leaf, p.pot];
    let x = sx - sw / 2 + 0.06;
    for (let i = 0; i < 7; i++) {
      const bw = 0.05 + rnd() * 0.04, bh = 0.2 + rnd() * 0.12;
      const book = solid(rbox(bw, bh, 0.19, 0.01), toonPaint(colors[i % colors.length]));
      book.position.set(x + bw / 2, sy + 0.03 + bh / 2, 0.12);
      if (i === 6) { book.rotation.z = -0.3; book.position.x += 0.04; }
      group.add(book); x += bw + 0.008;
    }
    const px = sx + sw / 2 - 0.12;
    group.add(at(solid(new THREE.CylinderGeometry(0.075, 0.06, 0.14, 16), toonPaint(p.pot)), px, sy + 0.1, 0.13));
    const vine = toonPaint(p.leaf);
    for (let i = 0; i < 5; i++) group.add(at(solid(new THREE.SphereGeometry(0.06, 10, 8).scale(1, 0.55, 1), vine), px + (i % 2 ? 0.05 : -0.04), sy + 0.18 - i * 0.12 + (i ? -0.08 : 0), 0.16 + (i % 2) * 0.03));
    // The clock.
    const clock = new THREE.Group();
    clock.add(solid(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 32).rotateX(Math.PI / 2), toonPaint(p.trim)));
    clock.add(solid(new THREE.TorusGeometry(0.24, 0.025, 8, 32), toonPaint(p.accent)));
    clock.add(at(solid(new THREE.BoxGeometry(0.022, 0.15, 0.015), toonPaint("#3a2b22")), 0, 0.06, 0.04));
    const hand = at(solid(new THREE.BoxGeometry(0.11, 0.02, 0.015), toonPaint("#3a2b22")), 0.04, 0, 0.045); clock.add(hand);
    group.add(at(clock, L * 0.24, H * 0.7, 0.04));
    group.add(frame(L * 0.86, H * 0.6, L * 0.1, H * 0.14, p.accent));
    group.add(frame(L * 0.24, H * 0.42, L * 0.08, H * 0.1, p.blanket));
  }
  group.traverse(o => { if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material & { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

/* ---------- On the floor ---------- */

export type RoomPiece = { object: THREE.Group; r: number; wall: boolean };

/** One piece of furniture: a bed, a desk with its chair, a potted plant, a floor lamp. */
export function furniture(kind: "bed" | "desk" | "plant" | "lamp", p: RoomPalette, seed: number): RoomPiece {
  const g = new THREE.Group(), rnd = random(seed);
  const wood = toonPaint(p.wood);
  if (kind === "bed") {
    // Head against the wall (-z), the foot toward the room.
    for (const x of [-0.5, 0.5]) for (const z of [-0.78, 0.78]) g.add(at(solid(new THREE.BoxGeometry(0.08, 0.12, 0.08), wood), x, 0.06, z));
    g.add(at(solid(rbox(1.16, 0.22, 1.74, 0.05), wood), 0, 0.22, 0));
    g.add(at(solid(rbox(1.08, 0.2, 1.64, 0.08), toonPaint(p.sheet)), 0, 0.42, 0));
    g.add(at(solid(rbox(1.14, 0.13, 1.12, 0.06), toonPaint(p.blanket)), 0, 0.5, 0.29));
    g.add(at(solid(rbox(1.14, 0.07, 0.18, 0.03), toonPaint(p.sheet)), 0, 0.555, -0.28));
    for (const x of [-0.25, 0.25]) {
      const pillow = solid(rbox(0.44, 0.15, 0.3, 0.07), toonPaint(p.sheet));
      pillow.position.set(x, 0.59, -0.6); pillow.rotation.set(-0.25, x * 0.3, 0); g.add(pillow);
    }
    g.add(at(solid(rbox(1.24, 0.95, 0.1, 0.05), wood), 0, 0.475, -0.86));
    g.add(at(solid(new THREE.ExtrudeGeometry(heartShape(0.11), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 8 }), toonPaint(p.rug)), 0, 0.72, -0.8));
    return { object: g, r: 0.98, wall: true };
  }
  if (kind === "desk") {
    g.add(at(solid(rbox(1.15, 0.07, 0.6, 0.02), wood), 0, 0.75, 0));
    for (const x of [-0.52, 0.52]) for (const z of [-0.24, 0.24]) g.add(at(solid(new THREE.BoxGeometry(0.06, 0.72, 0.06), wood), x, 0.36, z));
    g.add(at(solid(rbox(0.38, 0.46, 0.54, 0.02), toonPaint(p.trim)), 0.3, 0.45, 0));
    for (const y of [0.33, 0.56]) g.add(at(solid(new THREE.BoxGeometry(0.1, 0.03, 0.03), toonPaint(p.accent)), 0.3, y, 0.28));
    // A desk lamp, a stack of books and a mug on top.
    g.add(at(solid(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 18), toonPaint(p.accent)), -0.38, 0.8, -0.05));
    const arm = solid(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 8), toonPaint(p.accent)); arm.position.set(-0.38, 0.99, -0.05); arm.rotation.z = 0.25; g.add(arm);
    const shade = solid(new THREE.ConeGeometry(0.13, 0.17, 20, 1, true), toonPaint(p.lamp, { side: THREE.DoubleSide })); shade.position.set(-0.3, 1.18, -0.05); shade.rotation.z = -0.5; g.add(shade);
    g.add(at(solid(rbox(0.3, 0.06, 0.22, 0.01), toonPaint(p.blanket)), 0.05, 0.81, -0.08));
    g.add(at(solid(rbox(0.28, 0.05, 0.2, 0.01), toonPaint(p.curtain)), 0.06, 0.865, -0.08));
    g.add(at(solid(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 16), toonPaint(p.sheet)), 0.38, 0.835, 0.12));
    // The chair, tucked in, its back to the room.
    const chair = new THREE.Group(), seat = toonPaint(p.blanket);
    chair.add(at(solid(rbox(0.46, 0.06, 0.44, 0.03), seat), 0, 0.46, 0));
    chair.add(at(solid(rbox(0.46, 0.48, 0.06, 0.03), seat), 0, 0.72, 0.21));
    for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) chair.add(at(solid(new THREE.BoxGeometry(0.04, 0.44, 0.04), wood), x, 0.22, z));
    chair.position.set(-0.05, 0, 0.5); chair.rotation.y = (rnd() - 0.5) * 0.3; g.add(chair);
    return { object: g, r: 0.78, wall: true };
  }
  if (kind === "plant") {
    g.add(at(solid(new THREE.CylinderGeometry(0.22, 0.17, 0.38, 22), toonPaint(p.pot)), 0, 0.19, 0));
    g.add(at(solid(new THREE.TorusGeometry(0.215, 0.03, 8, 24).rotateX(Math.PI / 2), toonPaint(p.pot)), 0, 0.38, 0));
    const leaf = toonPaint(p.leaf), stem = toonPaint(new THREE.Color(p.leaf).offsetHSL(0, 0, -0.12).getStyle());
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rnd() * 0.4, lean = 0.35 + rnd() * 0.45, len = 0.45 + rnd() * 0.3;
      const dir = new THREE.Vector3(Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean));
      const s = solid(new THREE.CylinderGeometry(0.012, 0.016, len, 6), stem);
      s.position.set(0, 0.38, 0).addScaledVector(dir, len / 2);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(s);
      const blade = solid(new THREE.SphereGeometry(1, 14, 10).scale(0.12, 0.03, 0.22), leaf);
      blade.position.set(0, 0.38, 0).addScaledVector(dir, len + 0.12);
      blade.lookAt(blade.position.clone().add(dir.clone().setY(dir.y * 0.3)));
      blade.rotateX(-0.4); g.add(blade);
    }
    return { object: g, r: 0.45, wall: false };
  }
  // The floor lamp: a round base, a slim pole, a drum shade glowing a little.
  g.add(at(solid(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 24), toonPaint(p.wood)), 0, 0.025, 0));
  g.add(at(solid(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 10), toonPaint(p.trim)), 0, 0.75, 0));
  g.add(at(solid(new THREE.CylinderGeometry(0.2, 0.28, 0.32, 24, 1, true), toonPaint(p.lamp, { emissive: new THREE.Color(p.lamp).multiplyScalar(0.35).getStyle(), side: THREE.DoubleSide })), 0, 1.55, 0));
  return { object: g, r: 0.32, wall: false };
}

/** The rug under the flowers: an oval in two colors, a contrasting border round it. */
export function roomRug(radius: number, p: RoomPalette) {
  const g = new THREE.Group();
  const outer = solid(new THREE.CylinderGeometry(radius, radius, 0.012, 48), toonPaint(p.rugEdge));
  outer.position.y = 0.014; g.add(outer);
  const inner = solid(new THREE.CylinderGeometry(radius * 0.84, radius * 0.84, 0.012, 48), toonPaint(p.rug));
  inner.position.y = 0.017; g.add(inner);
  g.scale.set(1.18, 1, 0.92);
  g.traverse(o => { o.castShadow = false; });
  return g;
}

/** A small puffy heart on the front cover, in place of the paper book's drawn one. */
export function coverHeart(size: number, color: string) {
  const geometry = new THREE.ExtrudeGeometry(heartShape(size), { depth: size * 0.25, bevelEnabled: true, bevelThickness: size * 0.12, bevelSize: size * 0.1, bevelSegments: 3, curveSegments: 12 });
  return solid(geometry, toonPaint(color));
}
