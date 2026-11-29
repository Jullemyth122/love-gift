// Christmas gifts: a wrapped present standing on a little round plate of snow, the way a toy-shop window shows one.
// Twelve designs: six wrapped boxes (snowflake paper, a tall tartan tower, a candy-striped hat box, navy with gold
// stars, kraft with pine trees, a knitted sweater) and six dressed as something (Santa's suit, a snowman, a reindeer,
// a hexagonal ornament box, a gingerbread house, Santa's sack of presents). Their papers are painted on canvases.
// Flowers come only when the prompt names them, nestled in the snow round the front of the plate.
// Built standing on y = 0, facing +z, centered on x = 0. Everything is a standard material, so mesh toon inks it too.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FlowerSpec, Present, Trim } from "@/lib/flower-spec";
import { buildArrangement, flower, picker, singleStem, type Arrangement, type Kit } from "./arrangements";
import { easeOutBack, smoother, softLand } from "./opening";
import { canvasTexture } from "./photo-bouquet";
import { headShape } from "./packing";
import { random } from "./flora";
import { headScale } from "./heads";

/* ---------- Materials and painted papers ---------- */

type Rnd = () => number;
const paint = (color: string, roughness = 0.62, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const mapped = (map: THREE.Texture, roughness = 0.7, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ map, roughness, ...extra });
/** A canvas texture that tiles. */
function tile(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat: [number, number] = [1, 1], height = size) {
  const t = canvasTexture(size, height, g => draw(g, size));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}
/** Specks and flecks, for paper, fur and gingerbread: fine grain that doesn't look printed. */
function speckle(g: CanvasRenderingContext2D, w: number, h: number, rnd: Rnd, colors: string[], count: number, size: [number, number]) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[i % colors.length];
    const r = size[0] + rnd() * (size[1] - size[0]);
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * (0.4 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2); g.fill();
  }
}
function starPath(g: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, turn = 0) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? inner : outer, a = turn - Math.PI / 2 + (k * Math.PI) / 5;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}
function snowflakePath(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = turn + (k * Math.PI) / 3, cx = Math.cos(a), sy = Math.sin(a);
    g.moveTo(x, y); g.lineTo(x + cx * r, y + sy * r);
    for (const f of [0.45, 0.72]) {
      const bx = x + cx * r * f, by = y + sy * r * f, b = r * (f < 0.5 ? 0.3 : 0.22);
      for (const s of [-1, 1]) { const ba = a + s * 0.75; g.moveTo(bx, by); g.lineTo(bx + Math.cos(ba) * b, by + Math.sin(ba) * b); }
    }
  }
  g.stroke();
}
/** Scattered without crowding: a jittered grid, so prints spread evenly like real wrapping paper. */
function scatter(rnd: Rnd, cells: number, s: number, each: (x: number, y: number, i: number) => void) {
  let i = 0;
  for (let row = 0; row < cells; row++) for (let col = 0; col < cells; col++) {
    const step = s / cells;
    each((col + 0.5 + (rnd() - 0.5) * 0.55 + (row % 2) * 0.5) * step % s, (row + 0.5 + (rnd() - 0.5) * 0.55) * step, i++);
  }
}

const papers = {
  snowflakes(base: string, rnd: Rnd) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, ["rgba(0,0,0,0.05)", "rgba(255,255,255,0.05)"], 600, [1, 3]);
      g.strokeStyle = "#fbf7f2"; g.lineCap = "round";
      scatter(rnd, 4, s, (x, y, i) => { g.lineWidth = i % 3 ? 5 : 6; snowflakePath(g, x, y, i % 3 ? 26 : 36, rnd()); });
      g.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rnd() * s, rnd() * s, 2.5 + rnd() * 2, 0, Math.PI * 2); g.fill(); }
    });
  },
  tartan(base: string) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      // The sett: broad dark bands, a red over-check and fine gold lines, woven in both directions.
      const bands: [number, number, string][] = [[0, 120, "rgba(10,30,18,0.5)"], [168, 40, "rgba(190,30,40,0.75)"], [232, 10, "rgba(240,196,70,0.9)"],
        [300, 120, "rgba(10,30,18,0.5)"], [440, 40, "rgba(190,30,40,0.75)"], [500, 6, "rgba(255,248,230,0.7)"]];
      for (const [at, width, color] of bands) { g.fillStyle = color; g.fillRect(at, 0, width, s); g.fillRect(0, at, s, width); }
      // Twill: a faint diagonal weave over everything.
      g.strokeStyle = "rgba(0,0,0,0.08)"; g.lineWidth = 2;
      for (let k = -s; k < s * 2; k += 6) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s, s); g.stroke(); }
    });
  },
  candyStripes(stripe: string) {
    // Diagonal stripes that join seamlessly all the way round the box.
    return canvasTexture(1024, 512, g => {
      g.fillStyle = "#fbf6ef"; g.fillRect(0, 0, 1024, 512);
      const period = 1024 / 12, slant = 340;
      g.fillStyle = stripe;
      for (let k = -6; k < 18; k++) {
        const x = k * period;
        g.beginPath(); g.moveTo(x, 512); g.lineTo(x + period * 0.5, 512); g.lineTo(x + period * 0.5 + slant, 0); g.lineTo(x + slant, 0); g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.18)";
      for (let k = -6; k < 18; k++) { const x = k * period + period * 0.08; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 8, 512); g.lineTo(x + 8 + slant, 0); g.lineTo(x + slant, 0); g.fill(); }
    });
  },
  dots(base: string, dot: string, repeat: [number, number] = [1, 1]) {
    return tile(256, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      g.fillStyle = dot;
      for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) {
        g.beginPath(); g.arc((col + (row % 2) * 0.5) * (s / 6), (row + 0.5) * (s / 6), 7, 0, Math.PI * 2); g.fill();
      }
    }, repeat);
  },
  stars(base: string, gold: string, rnd: Rnd, repeat: [number, number] = [1, 1]) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, ["rgba(255,255,255,0.05)"], 300, [1, 2]);
      scatter(rnd, 4, s, (x, y, i) => {
        g.fillStyle = i % 4 === 3 ? "#fbf7ee" : gold;
        starPath(g, x, y, i % 4 === 3 ? 16 : 30 + rnd() * 10, i % 4 === 3 ? 7 : 13, rnd()); g.fill();
      });
      g.fillStyle = "rgba(255,248,225,0.9)";
      for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(rnd() * s, rnd() * s, 2 + rnd() * 2, 0, Math.PI * 2); g.fill(); }
    }, repeat);
  },
  kraftTrees(base: string, rnd: Rnd) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, ["rgba(90,55,20,0.18)", "rgba(255,240,210,0.15)"], 1400, [0.8, 2.2]);
      scatter(rnd, 3, s, (x, y) => {
        g.fillStyle = "#2f7a3e";
        for (let tier = 0; tier < 3; tier++) {
          const w = 34 - tier * 8, top = y - 30 + tier * 16;
          g.beginPath(); g.moveTo(x, top - 14); g.lineTo(x + w, top + 18); g.lineTo(x - w, top + 18); g.closePath(); g.fill();
        }
        g.fillStyle = "#6e4320"; g.fillRect(x - 5, y + 36, 10, 10);
      });
      g.fillStyle = "rgba(255,252,240,0.9)";
      for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rnd() * s, rnd() * s, 3, 0, Math.PI * 2); g.fill(); }
    });
  },
  /** A fair-isle sweater: rows of knitted V stitches, in bands of dots, zigzags, snowflake stars and little trees. */
  knit(main: string) {
    const cream = "#f4ecdc", green = "#2f7d43";
    const star = ["...#...", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "...#..."];
    const tree = ["...#...", "..###..", ".#####.", "..###..", ".#####.", "#######", "...#..."];
    const colorAt = (row: number, col: number): string => {
      const r = row % 32;
      if (r < 2) return green;
      if (r === 2) return col % 2 ? cream : green;
      if (r < 5) return main;
      if (r < 12) return star[r - 5][col % 8] === "#" ? cream : main;
      if (r < 14) return main;
      if (r === 14) return Math.abs((col % 6) - 3) === 1 ? main : cream;
      if (r < 22) return tree[r - 15]?.[col % 8] === "#" ? green : cream;
      if (r < 24) return cream;
      if (r < 26) return main;
      if (r === 26) return col % 4 === 1 ? cream : main;
      return main;
    };
    return tile(512, (g, s) => {
      const n = 32, c = s / n;
      g.fillStyle = "#2a1414"; g.fillRect(0, 0, s, s);
      for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
        const x = col * c + c / 2, y = row * c + c / 2;
        g.fillStyle = colorAt(row, col);
        // Each stitch is a V of two slanted loops.
        for (const side of [-1, 1]) {
          g.beginPath(); g.ellipse(x + side * c * 0.22, y, c * 0.27, c * 0.5, side * -0.55, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "rgba(255,255,255,0.12)";
        g.beginPath(); g.ellipse(x - c * 0.22, y - c * 0.1, c * 0.08, c * 0.25, 0.55, 0, Math.PI * 2); g.fill();
      }
    });
  },
  /** Fur, felt and snow: a base color with soft clumps and short strokes. */
  fluff(base: string, rnd: Rnd, light: string, dark: string, strokes = 1600) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, [light, dark], 260, [10, 26]);
      g.lineCap = "round"; g.lineWidth = 2;
      for (let i = 0; i < strokes; i++) {
        const x = rnd() * s, y = rnd() * s, a = 1.2 + rnd() * 0.7, l = 5 + rnd() * 7;
        g.strokeStyle = i % 2 ? light : dark;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    });
  },
  baubles(base: string, rnd: Rnd) {
    return tile(512, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, ["rgba(255,255,255,0.05)"], 300, [1, 2]);
      const colors = ["#e0313f", "#f0b62f", "#ef7fb4", "#e0313f"];
      scatter(rnd, 3, s, (x, y, i) => {
        g.strokeStyle = "rgba(250,220,150,0.8)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y - 60); g.lineTo(x, y - 26); g.stroke();
        g.fillStyle = colors[i % colors.length]; g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,0.45)"; g.beginPath(); g.arc(x - 8, y - 8, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f2c14a"; g.fillRect(x - 7, y - 30, 14, 8);
      });
      g.fillStyle = "rgba(255,226,140,0.9)";
      for (let i = 0; i < 36; i++) { g.beginPath(); g.arc(rnd() * s, rnd() * s, 2.5, 0, Math.PI * 2); g.fill(); }
    });
  },
  icing(rnd: Rnd) {
    return tile(512, (g, s) => {
      g.fillStyle = "#fbf8f3"; g.fillRect(0, 0, s, s);
      const colors = ["#e0313f", "#f0b62f", "#3aa35a", "#3d7de0", "#ef7fb4", "#8a5cd6"];
      for (let i = 0; i < 220; i++) {
        g.save(); g.translate(rnd() * s, rnd() * s); g.rotate(rnd() * Math.PI);
        g.fillStyle = colors[i % colors.length]; g.beginPath(); g.roundRect(-7, -2.5, 14, 5, 2.5); g.fill(); g.restore();
      }
    });
  },
  burlap(rnd: Rnd) {
    // Wraps round the sack: its front (u = 0, at the canvas's left and right edges) carries a sewn-on star patch.
    return canvasTexture(1024, 512, g => {
      g.fillStyle = "#b98d56"; g.fillRect(0, 0, 1024, 512);
      for (let x = 0; x < 1024; x += 6) { g.fillStyle = (x / 6) % 2 ? "rgba(255,235,190,0.18)" : "rgba(80,50,20,0.2)"; g.fillRect(x, 0, 3, 512); }
      for (let y = 0; y < 512; y += 6) { g.fillStyle = (y / 6) % 2 ? "rgba(255,235,190,0.14)" : "rgba(80,50,20,0.18)"; g.fillRect(0, y, 1024, 3); }
      speckle(g, 1024, 512, rnd, ["rgba(70,40,15,0.25)", "rgba(255,240,200,0.2)"], 900, [1, 3]);
      for (const cx of [0, 1024]) {
        const w = 120, h = 104, cy = 250;
        g.fillStyle = "#c8202e"; g.fillRect(cx - w / 2, cy - h / 2, w, h);
        g.strokeStyle = "#f6e7c8"; g.lineWidth = 4; g.setLineDash([10, 8]); g.strokeRect(cx - w / 2 + 9, cy - h / 2 + 9, w - 18, h - 18); g.setLineDash([]);
        g.fillStyle = "#f2b72c"; starPath(g, cx, cy + 3, 34, 15); g.fill();
      }
    });
  },
  gingerbread(rnd: Rnd) {
    return tile(512, (g, s) => {
      g.fillStyle = "#b8743a"; g.fillRect(0, 0, s, s);
      speckle(g, s, s, rnd, ["rgba(110,60,20,0.35)", "rgba(240,190,120,0.3)"], 1600, [1, 3.5]);
    });
  },
  bricks() {
    return tile(128, (g, s) => {
      g.fillStyle = "#f3ece6"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#c63b32";
      for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) g.fillRect(col * 64 + (row % 2) * 32 + 3, row * 32 + 3, 58, 26);
    });
  },
  canes() {
    return tile(256, (g, s) => {
      g.fillStyle = "#fbf6ef"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#d42a33";
      for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 26, 0); g.lineTo(k * 64 + 26 + 60, s); g.lineTo(k * 64 + 60, s); g.fill(); }
    }, [8, 1]);
  },
  scarf() {
    return tile(256, (g, s) => {
      const colors = ["#d42a33", "#fbf6ef", "#2f8a3e", "#fbf6ef"];
      for (let k = 0; k < 8; k++) { g.fillStyle = colors[k % 4]; g.fillRect((k * s) / 8, 0, s / 8, s); }
      g.fillStyle = "rgba(0,0,0,0.08)";
      for (let y = 0; y < s; y += 8) g.fillRect(0, y, s, 3);
    }, [4, 1]);
  },
  tag() {
    return canvasTexture(256, 340, g => {
      g.fillStyle = "#fbf3e0"; g.fillRect(0, 0, 256, 340);
      g.strokeStyle = "#c8202e"; g.lineWidth = 12; g.strokeRect(14, 14, 228, 312);
      g.fillStyle = "#c8202e"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = 'italic 700 58px Georgia, "Times New Roman", serif';
      g.fillText("Merry", 128, 150); g.fillText("Xmas!", 128, 220);
      g.fillStyle = "#8a6a3a"; g.beginPath(); g.arc(128, 52, 12, 0, Math.PI * 2); g.fill();
    });
  },
};

/* ---------- Shapes ---------- */

const rbox = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, at?: [number, number, number]) {
  const m = new THREE.Mesh(geometry, material);
  if (at) m.position.set(...at);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** A satin bow of two plump loops standing up from a knot, sized to sit on a lid. */
function bow(material: THREE.Material, size = 1, tails = true) {
  const group = new THREE.Group();
  const a = 0.25, b = 0.13, lean = 0.6;
  const center = new THREE.Vector2(Math.cos(lean) * a, Math.sin(lean) * a);
  const points = Array.from({ length: 24 }, (_, k) => {
    const phi = (k / 24) * Math.PI * 2 + Math.PI;
    const x = Math.cos(phi) * a, y = Math.sin(phi) * b;
    return new THREE.Vector3(center.x + x * Math.cos(lean) - y * Math.sin(lean), center.y + x * Math.sin(lean) + y * Math.cos(lean), 0);
  });
  const loop = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 64, 0.05, 10, true);
  loop.scale(1, 1, 2.3); // a flat, wide ribbon rather than a rope
  for (const side of [0, Math.PI]) {
    const m = mesh(loop, material);
    m.rotation.set(0, side, 0); m.rotateX(-0.12);
    group.add(m);
  }
  group.add(mesh(new THREE.SphereGeometry(0.1, 20, 14).scale(1, 0.85, 1.2), material, [0, 0.02, 0]));
  if (tails) for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.1, -0.03, 0.14), new THREE.Vector3(side * 0.2, -0.06, 0.3)]);
    const tail = new THREE.TubeGeometry(curve, 16, 0.035, 8, false);
    tail.scale(2, 0.7, 1);
    group.add(mesh(tail, material));
  }
  group.scale.setScalar(size);
  return group;
}

/**
 * A lidded box: its body, a slightly larger lid on top, and a ribbon round both ways. Returns the height of the lid's
 * top. `ribbon` null leaves it untied.
 */
function lidded(group: THREE.Group, o: { w: number; h: number; d: number; lid: number; body: THREE.Material; lidMaterial?: THREE.Material; ribbon: THREE.Material | null; band?: number; r?: number }) {
  const { w, h, d, lid } = o, band = o.band ?? 0.15, lidBottom = h - lid + 0.04, top = h + 0.04;
  group.add(mesh(rbox(w, h, d, o.r ?? 0.04), o.body, [0, h / 2, 0]));
  group.add(mesh(rbox(w + 0.08, lid, d + 0.08, 0.035), o.lidMaterial ?? o.body, [0, top - lid / 2, 0]));
  if (o.ribbon) {
    group.add(mesh(new THREE.BoxGeometry(band, lidBottom, d + 0.02), o.ribbon, [0, lidBottom / 2, 0]));
    group.add(mesh(new THREE.BoxGeometry(w + 0.02, lidBottom, band), o.ribbon, [0, lidBottom / 2, 0]));
    group.add(mesh(new THREE.BoxGeometry(band, lid + 0.02, d + 0.1), o.ribbon, [0, top - lid / 2, 0]));
    group.add(mesh(new THREE.BoxGeometry(w + 0.1, lid + 0.02, band), o.ribbon, [0, top - lid / 2, 0]));
  }
  return top;
}

function hollyLeaf() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  const tips = 4;
  for (let k = 1; k <= tips; k++) { const y = (k / tips) * 0.24; s.lineTo(0.06 + (k % 2) * 0.02, y - 0.03); s.lineTo(0.035, y); }
  s.lineTo(0, 0.27);
  for (let k = tips; k >= 1; k--) { const y = (k / tips) * 0.24; s.lineTo(-0.035, y); s.lineTo(-0.06 - (k % 2) * 0.02, y - 0.03); }
  s.lineTo(0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
}
/** A sprig of holly: glossy leaves fanned out and a cluster of red berries. */
function holly(leaves = 3, size = 1) {
  const group = new THREE.Group(), leaf = hollyLeaf();
  const green = paint("#1f6b34", 0.4), berry = paint("#d8232f", 0.3);
  for (let k = 0; k < leaves; k++) {
    const m = mesh(leaf, green);
    m.rotation.set(-Math.PI / 2 + 0.25, 0, (k - (leaves - 1) / 2) * 1.1 + Math.PI);
    group.add(m);
  }
  [[0, 0.03, 0.02], [0.045, 0.035, -0.02], [-0.04, 0.035, -0.025]].forEach(p => group.add(mesh(new THREE.SphereGeometry(0.035, 14, 10), berry, p as [number, number, number])));
  group.scale.setScalar(size);
  return group;
}
function candyCane(height = 0.75) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, height * 0.6, 0), new THREE.Vector3(0, height * 0.9, 0), new THREE.Vector3(0.05, height * 1.02, 0),
    new THREE.Vector3(0.14, height * 1.04, 0), new THREE.Vector3(0.2, height * 0.95, 0), new THREE.Vector3(0.21, height * 0.86, 0),
  ]);
  return mesh(new THREE.TubeGeometry(curve, 64, 0.04, 12, false), mapped(papers.canes(), 0.35));
}
function star3d(material: THREE.Material, outer = 0.26, inner = 0.11) {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? inner : outer, a = Math.PI / 2 + (k * Math.PI) / 5;
    if (k) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 });
  g.translate(0, 0, -0.03);
  return mesh(g, material);
}
/** Round coal-black eyes with a bright catch-light, set into a face at `z`. */
function eyes(group: THREE.Group, y: number, z: number, spread: number, size: number, whites = false) {
  const black = paint("#17151c", 0.3), white = paint("#ffffff", 0.3);
  for (const side of [-1, 1]) {
    if (whites) group.add(mesh(new THREE.SphereGeometry(size * 1.45, 20, 14).scale(1, 1.15, 0.45), white, [side * spread, y, z]));
    group.add(mesh(new THREE.SphereGeometry(size, 18, 12).scale(1, 1.1, 0.55), black, [side * spread + (whites ? side * -size * 0.2 : 0), y - (whites ? size * 0.2 : 0), z + size * (whites ? 0.55 : 0.25)]));
    group.add(mesh(new THREE.SphereGeometry(size * 0.32, 10, 8), white, [side * spread - size * 0.3, y + size * 0.3, z + size * (whites ? 0.95 : 0.65)]));
  }
}
function cheeks(group: THREE.Group, y: number, z: number, spread: number, r = 0.075) {
  const pink = paint("#f59fb4", 0.6, { polygonOffset: true, polygonOffsetFactor: -2 });
  for (const side of [-1, 1]) {
    const m = mesh(new THREE.CircleGeometry(r, 24), pink, [side * spread, y, z]);
    m.castShadow = false; group.add(m);
  }
}

/* ---------- The twelve designs. Each builds into `g` on y = 0 and returns its top. ---------- */

/* ---------- Explosion boxes: the wrapped designs open, every side falling flat, the gift standing inside ---------- */

/**
 * A wrapped box that opens like a pop-up "explosion box": its lid comes off and every side, hinged at its foot, falls
 * outward flat onto the snow, leaving what's inside standing on the box's floor. `hinges` are the sides (each turns
 * about its own x axis to fall); `floor` is the height of the floor's top; `inner` is half the floor's width, for
 * sizing what stands on it. `topple`: things leaning on the box that tip over onto the snow when it opens.
 */
type Explosion = { hinges: THREE.Group[]; floor: number; inner: number; lid: Lid; topple: THREE.Group[] };
type Lid = { group: THREE.Group; W: number; H: number; closed: number };
const WALL = 0.04, COLLAR = 0.17;

/** One side, hinged at its foot (the hinge's origin): it stands up along +y, its outside facing +z, and falls outward. */
function hinged(g: THREE.Group, hinges: THREE.Group[], x: number, z: number, turn: number, build: (hinge: THREE.Group) => void) {
  const hinge = new THREE.Group();
  hinge.position.set(x, 0, z);
  hinge.rotation.order = "YXZ"; // turned to face out, then falling about its own foot
  hinge.rotation.y = turn;
  build(hinge);
  g.add(hinge); hinges.push(hinge);
}
const body = (m: THREE.Mesh) => { m.userData.body = true; return m; };

/**
 * A square box: a floor and four sides, each with a collar of the lid's paper along its top and the ribbon running
 * down its middle. The side walls sit between the front and back, so no corner overlaps. `extra` dresses a side.
 */
function squareBox(g: THREE.Group, o: { w: number; h: number; d: number; body: THREE.Material; collar: THREE.Material; ribbon: THREE.Material | null; band?: number; extra?: (hinge: THREE.Group, span: number, k: number) => void }) {
  const { w, h, d } = o, band = o.band ?? 0.15, hinges: THREE.Group[] = [];
  g.add(body(mesh(new THREE.BoxGeometry(w, WALL, d), o.body, [0, WALL / 2, 0])));
  // Front, right, back, left.
  ([[0, d / 2, 0, w], [w / 2, 0, Math.PI / 2, d - 2 * WALL], [0, -d / 2, Math.PI, w], [-w / 2, 0, -Math.PI / 2, d - 2 * WALL]] as const).forEach(([x, z, turn, span], k) =>
    hinged(g, hinges, x, z, turn, hinge => {
      hinge.add(body(mesh(rbox(span, h, WALL, 0.012), o.body, [0, h / 2, -WALL / 2])));
      hinge.add(mesh(rbox(span + 0.006, COLLAR, 0.02, 0.008), o.collar, [0, h - COLLAR / 2, 0.006]));
      if (o.ribbon) hinge.add(mesh(new THREE.BoxGeometry(band, h - COLLAR, 0.012), o.ribbon, [0, (h - COLLAR) / 2, 0.004]));
      o.extra?.(hinge, span, k);
    }));
  return { hinges, floor: WALL, inner: Math.min(w, d) / 2 - WALL, topple: [] as THREE.Group[] };
}
/**
 * A round box, its wall cut into `n` curved sides that fall open like petals; or a box of `n` flat sides (`flat`,
 * the six-sided one). Side `k` faces out at angle `turn + k·2π/n`.
 */
function roundBox(g: THREE.Group, o: { R: number; H: number; n: number; flat?: boolean; turn?: number; body: THREE.Material; collar: THREE.Material; inside: THREE.Material; extra?: (hinge: THREE.Group, k: number, span: number) => void }) {
  const { R, H, n } = o, hinges: THREE.Group[] = [], half = Math.PI / n, turn = o.turn ?? 0;
  const floor = body(mesh(new THREE.CylinderGeometry(R, R, WALL, o.flat ? n : 64), o.inside, [0, WALL / 2, 0]));
  floor.rotation.y = o.flat ? turn + half : 0; // a flat-sided floor's corners sit between the sides
  g.add(floor);
  const apothem = R * Math.cos(half);
  for (let k = 0; k < n; k++) {
    const mid = turn + k * 2 * half, x = Math.sin(mid) * apothem, z = Math.cos(mid) * apothem;
    hinged(g, hinges, x, z, mid, hinge => {
      const span = 2 * R * Math.sin(half);
      if (o.flat) {
        hinge.add(body(mesh(rbox(span, H, WALL, 0.01), o.body, [0, H / 2, -WALL / 2])));
        hinge.add(mesh(rbox(span + 0.004, COLLAR, 0.02, 0.008), o.collar, [0, H - COLLAR / 2, 0.006]));
      } else {
        // A curved piece of the drum, moved so its foot's chord is the hinge.
        const piece = (r: number, height: number, y: number) => {
          const geometry = new THREE.CylinderGeometry(r, r, height, 14, 1, true, mid - half, 2 * half).translate(0, y, 0);
          // Its texture continues from its neighbours': u runs round the whole drum, not across each piece alone.
          const uv = geometry.attributes.uv as THREE.BufferAttribute;
          for (let i = 0; i < uv.count; i++) uv.setX(i, (mid - half) / (Math.PI * 2) + uv.getX(i) / n);
          return geometry.translate(-x, 0, -z).rotateY(-mid);
        };
        hinge.add(body(mesh(piece(R, H, H / 2), o.body)));
        hinge.add(mesh(piece(R + 0.012, COLLAR, H - COLLAR / 2), o.collar));
      }
      o.extra?.(hinge, k, span);
    });
  }
  return { hinges, floor: WALL, inner: apothem - WALL, topple: [] as THREE.Group[] };
}

/**
 * A box's lid, built on its own so it can fly off when the box opens: the lid, the ribbon over it, and whatever sits
 * on top (a bow, a pom-pom, a bauble, a sprig of holly). Its origin is the middle of its underside, which sits at
 * `closed` when the lid is on (covering the collar).
 */
function squareLid(g: THREE.Group, o: { w: number; d: number; h: number; material: THREE.Material; ribbon: THREE.Material | null; band?: number; H?: number }): Lid {
  const H = o.H ?? 0.22, W = o.w + 0.08, D = o.d + 0.08, band = o.band ?? 0.15, group = new THREE.Group();
  group.add(mesh(rbox(W, H, D, 0.035), o.material, [0, H / 2, 0]));
  if (o.ribbon) group.add(mesh(new THREE.BoxGeometry(band, H + 0.02, D + 0.02), o.ribbon, [0, H / 2, 0]), mesh(new THREE.BoxGeometry(W + 0.02, H + 0.02, band), o.ribbon, [0, H / 2, 0]));
  g.add(group);
  return { group, W, H, closed: o.h + 0.04 - H };
}
function drumLid(g: THREE.Group, o: { R: number; h: number; sides?: number; turn?: number; side: THREE.Material; top: THREE.Material; ribbon: THREE.Material | null; band?: number; H?: number }): Lid {
  const H = o.H ?? 0.2, n = o.sides ?? 72, r = o.R + 0.06, band = o.band ?? 0.14, group = new THREE.Group();
  const cap = mesh(new THREE.CylinderGeometry(r, r, H, n), [o.side, o.top, o.top] as unknown as THREE.Material, [0, H / 2, 0]);
  cap.rotation.y = o.turn ?? 0; group.add(cap);
  const across = n === 6 ? r * Math.cos(Math.PI / 6) : r;
  if (o.ribbon) for (const turn of n === 6 ? [0, Math.PI / 3] : [0, Math.PI / 2]) {
    const m = mesh(new THREE.BoxGeometry(band, 0.03, 2 * across + 0.01), o.ribbon, [0, H + 0.005, 0]); m.rotation.y = turn; group.add(m);
  }
  g.add(group);
  return { group, W: 2 * r, H, closed: o.h + 0.04 - H };
}
/** What the bouquet inside is wrapped in, to match its box (the prompt's own colors win). */
const trim = (name: string, hex: string, metallic = false): Trim => ({ name, hex, metallic });
const dressed = (g: THREE.Group, box: Explosion, wrap: Trim, ribbon: Trim) => { g.userData.box = box; g.userData.dress = { wrap, ribbon }; };

type Dress = { paper?: string; ribbon?: string; metallic: boolean; rnd: Rnd; lights: Lights };
/** Says where a design's own lights shine from (in its own space), when its light is part of it. */
const shines = (g: THREE.Group, at: [number, number, number], color: string, power: number) => { g.userData.light = { at: new THREE.Vector3(...at), color, power }; };
const ribbonOf = (color: string, metallic: boolean) => paint(color, metallic ? 0.3 : 0.42, { metalness: metallic ? 0.55 : 0.08 });
const designs: Record<Present, (g: THREE.Group, o: Dress) => number> = {
  snowflake(g, o) {
    const ribbon = ribbonOf(o.ribbon ?? "#f0b429", o.metallic), paper = mapped(papers.snowflakes(o.paper ?? "#c8202e", o.rnd));
    const w = 1.2, h = 0.95, d = 1.2, box = squareBox(g, { w, h, d, body: paper, collar: paper, ribbon });
    const lid = squareLid(g, { w, d, h, material: paper, ribbon });
    const b = bow(ribbon, 1.25); b.position.y = lid.H; lid.group.add(b);
    dressed(g, { ...box, lid }, trim("red", o.paper ?? "#c8202e"), trim("gold", o.ribbon ?? "#d9ad3c", !o.ribbon || o.metallic));
    return h + 0.46;
  },
  tartan(g, o) {
    const ribbon = ribbonOf(o.ribbon ?? "#f3ead2", o.metallic), plaid = mapped(papers.tartan(o.paper ?? "#1e5a37"), 0.75);
    const w = 0.85, h = 1.4, d = 0.85;
    const box = squareBox(g, { w, h, d, body: plaid, collar: plaid, ribbon, band: 0.13, extra: (hinge, _span, k) => {
      if (k !== 1) return;
      // A gift tag on a string, hanging on the right-hand side.
      const tag = mesh(rbox(0.22, 0.3, 0.012, 0.01), new THREE.MeshStandardMaterial({ map: papers.tag(), roughness: 0.8 }), [-0.2, 0.72, 0.014]);
      tag.rotation.z = 0.12;
      hinge.add(tag, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.03, 1.1, 0.012), new THREE.Vector3(-0.12, 0.98, 0.016), new THREE.Vector3(-0.2, 0.85, 0.014)]), 12, 0.006, 5), paint("#8a6a3a")));
    } });
    const lid = squareLid(g, { w, d, h, material: plaid, ribbon, band: 0.13, H: 0.2 });
    const b = bow(ribbon, 1.05); b.position.y = lid.H; lid.group.add(b);
    dressed(g, { ...box, lid }, trim("green", o.paper ?? "#1e5a37"), trim("cream", o.ribbon ?? "#f3ead2", o.metallic));
    return h + 0.4;
  },
  candystripe(g, o) {
    const stripe = o.paper ?? "#d42a33", ribbon = ribbonOf(o.ribbon ?? stripe, o.metallic);
    const R = 0.62, H = 0.8, n = 8;
    // (The stripes and dots run on round the whole drum, across every piece of its wall.)
    const stripes = mapped(papers.candyStripes(stripe), 0.45); stripes.side = THREE.DoubleSide; stripes.map!.wrapS = THREE.RepeatWrapping;
    const mint = mapped(papers.dots("#74d6b4", "#ffffff", [10, 0.47]), 0.5); mint.side = THREE.DoubleSide;
    // Rainbow fairy lights wound twice round the box: each side carries its own stretch, so they fall open with it, lit.
    // Falling open, a side lands outside-down, which would bury its lights in the snow: so each side has a second
    // stretch on its inside face, which switches on as it lands (and the buried one goes dark), and the opened box
    // lies twinkling on the snow.
    const box = roundBox(g, { R, H, n, body: stripes, collar: mint, inside: paint("#fbf6ef"), extra: (hinge, k) => {
      const mid = (k / n) * Math.PI * 2, half = Math.PI / n, apothem = R * Math.cos(half), rise = (H - COLLAR - 0.2) / 2;
      const toLocal = new THREE.Matrix4().makeRotationY(-mid).multiply(new THREE.Matrix4().makeTranslation(-Math.sin(mid) * apothem, 0, -Math.cos(mid) * apothem));
      const outside = new THREE.Group(), inside = new THREE.Group();
      inside.visible = false;
      for (const lap of [0, 1]) {
        const colors = [rainbow[(k * 3 + lap) % 5], rainbow[(k * 3 + lap + 1) % 5], rainbow[(k * 3 + lap + 2) % 5]];
        for (const [group, r] of [[outside, R + 0.03], [inside, R - 0.035]] as const) {
          const points = Array.from({ length: 13 }, (_, j) => {
            const t = j / 12, a = mid - half + t * 2 * half, y = 0.12 + ((k + t) / n + lap) * rise;
            return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r).applyMatrix4(toLocal);
          });
          group.add(o.lights.string(new THREE.CatmullRomCurve3(points), 3, colors));
        }
      }
      hinge.add(outside, inside);
      hinge.userData.lights = { outside, inside };
    } });
    // The mint lid with white dots, the ribbon over it and a bow on top.
    const lid = drumLid(g, { R, h: H, side: mapped(papers.dots("#74d6b4", "#ffffff", [10, 0.47]), 0.5), top: mapped(papers.dots("#74d6b4", "#ffffff", [3, 3]), 0.5), ribbon });
    const b = bow(ribbon, 1.2); b.position.y = lid.H; lid.group.add(b);
    shines(g, [0.1, H * 0.6, R + 0.5], "#ffe3bd", 0.9);
    // A candy cane leaning on the front, which tips over onto the snow when the box opens.
    const cane = new THREE.Group(), stick = candyCane(0.6);
    stick.rotation.y = Math.PI / 2; cane.add(stick);
    const leaning = new THREE.Group(); leaning.position.set(Math.sin(0.35) * (R + 0.05), 0, Math.cos(0.35) * (R + 0.05)); leaning.rotation.y = 0.35;
    cane.rotation.x = -0.08; leaning.add(cane); g.add(leaning);
    dressed(g, { ...box, lid, topple: [cane] }, trim("white", "#fbf6ef"), trim("red", o.ribbon ?? stripe, o.metallic));
    return H + 0.44;
  },
  starry(g, o) {
    const gold = o.ribbon ?? "#f0b429", ribbon = ribbonOf(gold, o.metallic), stars = mapped(papers.stars(o.paper ?? "#1c2452", "#f2b72c", o.rnd), 0.6);
    const w = 1.45, h = 0.7, d = 1.25, box = squareBox(g, { w, h, d, body: stars, collar: stars, ribbon });
    const lid = squareLid(g, { w, d, h, material: stars, ribbon, H: 0.18 });
    const b = bow(ribbon, 1.15); b.position.y = lid.H; lid.group.add(b);
    // The star on top glows like a lamp. It stays when the lid comes off, and rises to shine over the bouquet.
    const star = new THREE.Group();
    const shape = star3d(paint("#ffd75e", 0.3, { metalness: 0.2, emissive: "#ffc23a", emissiveIntensity: 3.1 }));
    shape.rotation.x = -0.1; shape.userData.noInk = true;
    const glow = o.lights.halo("#ffd36a", 0.72, 0.42); glow.position.z = 0.03;
    star.add(shape, glow); star.position.set(0, h + 0.04 + 0.36, 0.02);
    g.add(star); g.userData.star = star;
    dressed(g, { ...box, lid }, trim("navy", o.paper ?? "#1c2452"), trim("gold", gold, !o.ribbon || o.metallic));
    return h + 0.68;
  },
  kraft(g, o) {
    // Baker's twine: thin red-and-white strands, three down each side and three each way over the lid.
    const twine = mapped(papers.canes(), 0.6);
    if (o.ribbon) twine.color.set(o.ribbon);
    const w = 1.3, h = 1.0, d = 1.3, kraftPaper = mapped(papers.kraftTrees(o.paper ?? "#c99a62", o.rnd), 0.85);
    const strand = (from: THREE.Vector3, to: THREE.Vector3) => mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 2, 0.014, 6), twine);
    const box = squareBox(g, { w, h, d, body: kraftPaper, collar: kraftPaper, ribbon: null, extra: hinge => {
      for (const off of [-0.06, 0, 0.06]) hinge.add(strand(new THREE.Vector3(off, 0.01, 0.014), new THREE.Vector3(off, h - COLLAR, 0.014)));
    } });
    const lid = squareLid(g, { w, d, h, material: kraftPaper, ribbon: null });
    for (const off of [-0.06, 0, 0.06]) {
      lid.group.add(strand(new THREE.Vector3(off, lid.H + 0.012, -lid.W / 2), new THREE.Vector3(off, lid.H + 0.012, lid.W / 2)));
      lid.group.add(strand(new THREE.Vector3(-lid.W / 2, lid.H + 0.012, off), new THREE.Vector3(lid.W / 2, lid.H + 0.012, off)));
    }
    // A sprig of pine and holly with berries where the twine crosses on the lid.
    const sprig = holly(4, 1.8); sprig.position.y = lid.H + 0.03; lid.group.add(sprig);
    const needles = paint("#2a5e33", 0.7);
    for (let k = 0; k < 3; k++) {
      const branch = new THREE.Group(), a = -0.6 + k * 1.1;
      for (let n = 0; n < 16; n++) {
        const needle = mesh(new THREE.ConeGeometry(0.012, 0.14, 5), needles, [0.04 + (n >> 1) * 0.04, 0, 0]);
        needle.rotation.set(0, 0, (n % 2 ? 1 : -1) * 0.9 - Math.PI / 2);
        branch.add(needle);
      }
      branch.rotation.set(0, a + Math.PI, 0.12); branch.position.y = lid.H + 0.03; branch.scale.setScalar(1.5); lid.group.add(branch);
    }
    dressed(g, { ...box, lid }, trim("kraft", o.paper ?? "#b48c5e"), trim("red", o.ribbon ?? "#c8202e", o.metallic));
    return h + 0.2;
  },
  knit(g, o) {
    const ribbon = ribbonOf(o.ribbon ?? "#2f8a3e", o.metallic);
    const knitted = mapped(papers.knit(o.paper ?? "#c4202c"), 0.95);
    const w = 1.25, h = 1.05, d = 1.25, box = squareBox(g, { w, h, d, body: knitted, collar: knitted, ribbon, band: 0.17 });
    const lid = squareLid(g, { w, d, h, material: knitted, ribbon, band: 0.17 });
    // A white pom-pom of wool on the lid.
    const wool = paint("#f7f3ec", 1), pom = new THREE.Group();
    pom.add(mesh(new THREE.SphereGeometry(0.16, 20, 14), wool));
    for (let k = 0; k < 34; k++) {
      const y = 1 - (k / 33) * 2, r = Math.sqrt(1 - y * y), a = k * 2.4;
      pom.add(mesh(new THREE.SphereGeometry(0.065, 10, 8), wool, [Math.cos(a) * r * 0.17, y * 0.15, Math.sin(a) * r * 0.17]));
    }
    pom.position.y = lid.H + 0.15; lid.group.add(pom);
    dressed(g, { ...box, lid }, trim("cream", "#f4ecdc"), trim("green", o.ribbon ?? "#2f8a3e", o.metallic));
    return h + 0.36;
  },
  santa(g, o) {
    const velvet = mapped(papers.fluff("#d01f2a", o.rnd, "rgba(255,90,90,0.12)", "rgba(90,0,10,0.12)", 400), 0.85);
    const fur = mapped(papers.fluff("#fbf8f4", o.rnd, "rgba(255,255,255,0.6)", "rgba(170,180,200,0.25)"), 1);
    const w = 1.2, h = 0.95, d = 1.2;
    g.add(mesh(rbox(w, h, d, 0.06), velvet, [0, h / 2, 0]));
    // The black belt with gold buckles on the two faces turned to the viewer.
    const belt = paint("#1b1a20", 0.35), gold = paint("#f0b429", 0.3, { metalness: 0.4 });
    g.add(mesh(rbox(w + 0.03, 0.17, d + 0.03, 0.02), belt, [0, h * 0.32, 0]));
    const frame = new THREE.Shape(); frame.moveTo(-0.13, -0.12); frame.lineTo(0.13, -0.12); frame.lineTo(0.13, 0.12); frame.lineTo(-0.13, 0.12); frame.closePath();
    const hole = new THREE.Path(); hole.moveTo(-0.07, -0.06); hole.lineTo(-0.07, 0.06); hole.lineTo(0.07, 0.06); hole.lineTo(0.07, -0.06); hole.closePath();
    frame.holes.push(hole);
    const buckle = new THREE.ExtrudeGeometry(frame, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    for (const turn of [0, Math.PI / 2]) {
      const m = mesh(buckle, gold); m.rotation.y = turn;
      m.position.set(Math.sin(turn) * (w / 2 + 0.02), h * 0.32, Math.cos(turn) * (d / 2 + 0.02)); g.add(m);
    }
    // White fur heaped on top, spilling a little over the edges.
    g.add(mesh(rbox(w + 0.12, 0.22, d + 0.12, 0.1), fur, [0, h + 0.05, 0]));
    const top = h + 0.16;
    // Santa's hat: a soft red cone that flops over, a fur brim and a pom-pom.
    const cone = new THREE.ConeGeometry(0.3, 0.62, 32, 12, true);
    const p = cone.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 0.31) / 0.62; p.setX(i, p.getX(i) + t * t * 0.22); p.setY(i, p.getY(i) - t * t * 0.08); }
    cone.computeVertexNormals();
    const hat = new THREE.Group();
    hat.add(mesh(cone, new THREE.MeshStandardMaterial({ map: velvet.map, roughness: 0.85, side: THREE.DoubleSide }), [0, 0.36, 0]));
    const brim = mesh(new THREE.TorusGeometry(0.3, 0.075, 14, 40), fur, [0, 0.06, 0]); brim.rotation.x = Math.PI / 2; hat.add(brim);
    hat.add(mesh(new THREE.SphereGeometry(0.085, 16, 12), fur, [0.22, 0.6, 0]));
    hat.position.set(0, top - 0.04, 0); hat.rotation.y = -0.6; g.add(hat);
    return top + 0.7;
  },
  snowman(g, o) {
    const snow = mapped(papers.fluff("#f8fafd", o.rnd, "rgba(255,255,255,0.7)", "rgba(170,190,225,0.1)", 300), 0.9);
    const w = 1.15, h = 1.05, d = 1.15, z = d / 2;
    g.add(mesh(rbox(w, h, d, 0.16), snow, [0, h / 2, 0]));
    eyes(g, h * 0.68, z, 0.2, 0.065);
    const nose = mesh(new THREE.ConeGeometry(0.065, 0.36, 18), paint("#f2862a", 0.5), [0.02, h * 0.53, z + 0.17]);
    nose.rotation.set(Math.PI / 2, 0, 0.15); g.add(nose);
    const coal = paint("#1d1b22", 0.45);
    for (let k = 0; k < 5; k++) { const a = -0.55 + (k / 4) * 1.1; g.add(mesh(new THREE.SphereGeometry(0.032, 10, 8), coal, [Math.sin(a) * 0.2, h * 0.43 - Math.cos(a) * 0.06 + 0.06, z + 0.01])); }
    cheeks(g, h * 0.5, z + 0.003, 0.33);
    // A striped scarf wrapped round, its end hanging down the front.
    const scarf = mapped(papers.scarf(), 0.9);
    g.add(mesh(rbox(w + 0.07, 0.17, d + 0.07, 0.07), scarf, [0, h * 0.24, 0]));
    // Its end hangs down the front, knitted in bands across it.
    ["#d42a33", "#fbf6ef", "#2f8a3e"].forEach((color, k) =>
      g.add(mesh(rbox(0.17, 0.056, 0.05, 0.015), paint(color, 0.9), [-0.3 + k * 0.01, h * 0.24 - 0.085 - 0.028 - k * 0.055, z + 0.07])));
    // A black top hat with a red band and holly.
    const hat = new THREE.Group(), black = paint("#1e1d26", 0.45);
    hat.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 48), black, [0, 0.02, 0]));
    hat.add(mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.46, 40), black, [0, 0.25, 0]));
    hat.add(mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.09, 40), paint("#c8202e", 0.5), [0, 0.09, 0]));
    const sprig = holly(3, 0.7); sprig.position.set(0.17, 0.12, 0.26); sprig.rotation.set(Math.PI / 2 - 0.2, 0, 0.3); hat.add(sprig);
    hat.position.y = h; hat.rotation.set(0.05, 0.4, -0.06); g.add(hat);
    return h + 0.5;
  },
  reindeer(g, o) {
    const furTone = mapped(papers.fluff("#8d5a2e", o.rnd, "rgba(200,150,95,0.16)", "rgba(60,30,10,0.18)"), 0.95);
    const w = 1.15, h = 1.0, d = 1.15, z = d / 2;
    g.add(mesh(rbox(w, h, d, 0.12), furTone, [0, h / 2, 0]));
    eyes(g, h * 0.66, z, 0.22, 0.06, true);
    g.add(mesh(new THREE.SphereGeometry(0.13, 24, 16).scale(1.15, 0.9, 0.8), paint("#2a1c1c", 0.25), [0, h * 0.42, z + 0.06]));
    cheeks(g, h * 0.46, z + 0.003, 0.36);
    // Ears out to the sides, and branching antlers.
    for (const side of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(0.15, 18, 12).scale(1, 0.5, 0.3), furTone, [side * (w / 2 + 0.04), h * 0.92, 0.05]);
      ear.rotation.z = side * -0.4; g.add(ear);
      const antler = paint("#e3c08a", 0.6);
      const beam = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.25, h - 0.02, 0), new THREE.Vector3(side * 0.3, h + 0.25, -0.02), new THREE.Vector3(side * 0.42, h + 0.5, -0.05), new THREE.Vector3(side * 0.45, h + 0.62, -0.06)]);
      g.add(mesh(new THREE.TubeGeometry(beam, 24, 0.045, 10), antler));
      g.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), antler, [side * 0.45, h + 0.62, -0.06]));
      for (const [t, len, out] of [[0.35, 0.2, 0.3], [0.65, 0.18, -0.5]] as const) {
        const from = beam.getPoint(t), to = from.clone().add(new THREE.Vector3(side * out * len, len, 0.02));
        g.add(mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 4, 0.036, 8), antler), mesh(new THREE.SphereGeometry(0.036, 8, 6), antler, [to.x, to.y, to.z]));
      }
    }
    // Fairy lights strung from antler to antler, and in a swag along the top of the face.
    const tine = (side: number, t: number) => new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.25, h - 0.02, 0), new THREE.Vector3(side * 0.3, h + 0.25, -0.02), new THREE.Vector3(side * 0.42, h + 0.5, -0.05), new THREE.Vector3(side * 0.45, h + 0.62, -0.06)]).getPoint(t);
    const across = new THREE.CatmullRomCurve3([tine(-1, 0.75).add(new THREE.Vector3(0, 0, 0.05)), new THREE.Vector3(-0.2, h + 0.22, 0.08), new THREE.Vector3(0, h + 0.15, 0.1), new THREE.Vector3(0.2, h + 0.22, 0.08), tine(1, 0.75).add(new THREE.Vector3(0, 0, 0.05))]);
    g.add(o.lights.string(across, 9, rainbow));
    const swag = new THREE.CatmullRomCurve3([new THREE.Vector3(-w / 2 - 0.02, h - 0.04, -0.3), new THREE.Vector3(-w / 2 - 0.02, h - 0.03, z - 0.05), new THREE.Vector3(-0.25, h - 0.1, z + 0.02),
      new THREE.Vector3(0, h - 0.13, z + 0.025), new THREE.Vector3(0.25, h - 0.1, z + 0.02), new THREE.Vector3(w / 2 + 0.02, h - 0.03, z - 0.05), new THREE.Vector3(w / 2 + 0.02, h - 0.04, -0.3)]);
    g.add(o.lights.string(swag, 14, rainbow));
    shines(g, [0, h + 0.3, z + 0.35], "#ffd9a6", 1);
    // A green collar with a gold jingle bell.
    g.add(mesh(rbox(w + 0.05, 0.13, d + 0.05, 0.05), paint("#2f8a3e", 0.5), [0, 0.14, 0]));
    const gold = paint("#f0b429", 0.25, { metalness: 0.5 });
    g.add(mesh(new THREE.SphereGeometry(0.09, 20, 14), gold, [-0.05, 0.1, z + 0.1]));
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.012, 0.02), paint("#5a3a10"), [-0.05, 0.08, z + 0.185]));
    return h + 0.65;
  },
  ornament(g, o) {
    const gold = o.ribbon ?? "#f0b429", ribbon = ribbonOf(gold, o.metallic);
    const R = 0.74, H = 0.78;
    const baubles = mapped(papers.baubles(o.paper ?? "#4a2b8f", o.rnd));
    const teal = mapped(papers.stars("#1f9e8f", "#f2b72c", o.rnd, [1, 0.4]));
    // Six flat sides, one facing the front; gold ribbon down the middle of four of them.
    const box = roundBox(g, { R, H, n: 6, flat: true, body: baubles, collar: teal, inside: paint("#5a3a9e", 0.7), extra: (hinge, k) => {
      if (k === 2 || k === 5) return;
      hinge.add(mesh(new THREE.BoxGeometry(0.13, H - COLLAR, 0.012), ribbon, [0, (H - COLLAR) / 2, 0.004]));
    } });
    // The teal starry lid, gold ribbons over it, and a pink bauble on top, banded and capped in gold.
    const lid = drumLid(g, { R, h: H, sides: 6, turn: Math.PI / 6, side: mapped(papers.stars("#1f9e8f", "#f2b72c", o.rnd, [3, 0.4])), top: mapped(papers.stars("#1f9e8f", "#f2b72c", o.rnd, [1.5, 1.5])), ribbon, band: 0.13 });
    const bauble = new THREE.Group();
    bauble.add(mesh(new THREE.SphereGeometry(0.24, 32, 22), paint("#ef7fb4", 0.28, { metalness: 0.1 })));
    const band = mesh(new THREE.TorusGeometry(0.242, 0.025, 10, 48), ribbon); band.rotation.x = Math.PI / 2; bauble.add(band);
    bauble.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 20), ribbon, [0, 0.25, 0]));
    bauble.add(mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 20), ribbon, [0, 0.32, 0]));
    bauble.position.y = lid.H + 0.23; lid.group.add(bauble);
    dressed(g, { ...box, lid }, trim("purple", o.paper ?? "#4a2b8f"), trim("gold", gold, !o.ribbon || o.metallic));
    return H + 0.6;
  },
  gingerbread(g, o) {
    const ginger = mapped(papers.gingerbread(o.rnd), 0.8), icing = mapped(papers.icing(o.rnd), 0.55), white = paint("#fdfbf7", 0.5);
    // Walls: a box with a gable at each end, the ridge running left to right.
    const L = 1.1, D = 0.85, wallH = 0.62, peak = 0.38;
    const gable = new THREE.Shape();
    gable.moveTo(-D / 2, 0); gable.lineTo(D / 2, 0); gable.lineTo(D / 2, wallH); gable.lineTo(0, wallH + peak); gable.lineTo(-D / 2, wallH); gable.closePath();
    const walls = new THREE.ExtrudeGeometry(gable, { depth: L, bevelEnabled: false });
    walls.translate(0, 0, -L / 2); walls.rotateY(Math.PI / 2); // the gable's x runs to the back (−z), the depth along x
    const house = mesh(walls, ginger);
    g.add(house);
    // The roof: two thick slabs of icing with sprinkles, overhanging, with drips along the eaves.
    const slope = Math.atan2(peak, D / 2), len = Math.hypot(D / 2, peak) + 0.16;
    for (const side of [1, -1]) {
      const slab = mesh(rbox(L + 0.22, 0.09, len, 0.035), icing);
      slab.rotation.x = side * slope;
      slab.position.set(0, wallH + peak / 2 + 0.03, side * (D / 4 + 0.02));
      g.add(slab);
      const eaveZ = side * (D / 2 + 0.08), eaveY = wallH - 0.04;
      for (let k = 0; k < 11; k++) {
        const x = -L / 2 - 0.06 + (k / 10) * (L + 0.12), drip = 0.05 + ((k * 7) % 3) * 0.025;
        g.add(mesh(new THREE.SphereGeometry(0.04, 10, 8).scale(1, drip / 0.04, 1), white, [x, eaveY - drip * 0.5, eaveZ]));
      }
    }
    // Christmas lights along the ridge.
    const bulbs = ["#e0313f", "#f6c12f", "#3aa35a", "#3d7de0", "#ef7fb4"];
    for (let k = 0; k < 7; k++) {
      const color = bulbs[k % bulbs.length];
      g.add(mesh(new THREE.SphereGeometry(0.05, 14, 10).scale(1, 1.3, 1), paint(color, 0.25, { emissive: color, emissiveIntensity: 7 }), [-L / 2 + 0.05 + (k / 6) * (L - 0.1), wallH + peak + 0.11, 0]));
    }
    // A brick chimney with snow on it.
    g.add(mesh(rbox(0.17, 0.34, 0.17, 0.02), mapped(papers.bricks(), 0.8), [0.3, wallH + peak - 0.02, -0.2]));
    g.add(mesh(rbox(0.22, 0.07, 0.22, 0.03), white, [0.3, wallH + peak + 0.17, -0.2]));
    // A door and windows on the front, iced round; a window in the right-hand gable.
    const z = D / 2;
    g.add(mesh(rbox(0.24, 0.38, 0.04, 0.02), paint("#6b3a1c", 0.6), [-0.22, 0.19, z]));
    g.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), paint("#f0b429", 0.3, { metalness: 0.4 }), [-0.15, 0.19, z + 0.03]));
    const glow = paint("#ffd96a", 0.4, { emissive: "#ffb43a", emissiveIntensity: 2.2 });
    const window = (x: number, y: number, zz: number, turn: number) => {
      const w = new THREE.Group();
      w.add(mesh(new THREE.BoxGeometry(0.22, 0.22, 0.02), glow));
      w.add(mesh(new THREE.BoxGeometry(0.26, 0.03, 0.035), white), mesh(new THREE.BoxGeometry(0.03, 0.26, 0.035), white));
      w.add(mesh(new THREE.BoxGeometry(0.26, 0.025, 0.035), white, [0, 0.12, 0]), mesh(new THREE.BoxGeometry(0.26, 0.025, 0.035), white, [0, -0.12, 0]));
      w.position.set(x, y, zz); w.rotation.y = turn; g.add(w);
    };
    window(0.25, 0.36, z + 0.01, 0);
    window(L / 2 + 0.01, 0.4, 0, Math.PI / 2);
    // Gumdrops round the base.
    [[-0.5, 0.52, "#e0313f"], [0.48, 0.5, "#3aa35a"], [0.62, -0.1, "#3d7de0"], [-0.66, 0.1, "#f6c12f"]].forEach(([x, zz, color]) =>
      g.add(mesh(new THREE.SphereGeometry(0.07, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint(color as string, 0.35), [x as number, 0, zz as number])));
    return wallH + peak + 0.2;
  },
  sack(g, o) {
    // A burlap sack: round at the bottom, gathered at the neck by a rope, its mouth open with presents peeking out.
    const profile = [[0, 0], [0.42, 0.02], [0.66, 0.12], [0.77, 0.32], [0.77, 0.55], [0.66, 0.76], [0.46, 0.92], [0.33, 1.0], [0.34, 1.05], [0.44, 1.13], [0.52, 1.2], [0.5, 1.23]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const sack = mesh(new THREE.LatheGeometry(profile, 72), new THREE.MeshStandardMaterial({ map: papers.burlap(o.rnd), roughness: 0.95, side: THREE.DoubleSide }));
    g.add(sack);
    const rope = paint("#d9b77a", 0.85);
    const tie = mesh(new THREE.TorusGeometry(0.345, 0.045, 10, 48), rope, [0, 1.02, 0]); tie.rotation.x = Math.PI / 2; g.add(tie);
    for (const side of [-1, 1]) {
      const end = new THREE.CatmullRomCurve3([new THREE.Vector3(0.05 * side, 1.02, 0.35), new THREE.Vector3(0.1 * side, 0.92, 0.42), new THREE.Vector3(0.14 * side, 0.8, 0.47)]);
      g.add(mesh(new THREE.TubeGeometry(end, 12, 0.03, 8), rope));
    }
    g.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), rope, [0, 1.02, 0.36]));
    // A garland of big retro C9 bulbs swagged round its belly.
    const garland = new THREE.CatmullRomCurve3(Array.from({ length: 72 }, (_, k) => {
      const a = (k / 72) * Math.PI * 2, y = 0.56 + 0.08 * Math.sin(a + 0.8) - 0.06 * Math.abs(Math.sin(a * 3.5));
      const r = 0.8 - Math.max(0, y - 0.55) * 0.55 + 0.015;
      return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    }), true);
    g.add(o.lights.string(garland, 14, ["#ff3b4e", "#ffc22e", "#3fdc78", "#3f9bff", "#ff8a3d"], "c9", true));
    shines(g, [0, 0.75, 1.0], "#ffd2a0", 1);
    // Presents in the mouth: red with a gold ribbon, green with a red one, and a candy cane.
    const peek = (size: number, paper: string, tie: string, at: [number, number, number], turn: [number, number, number]) => {
      const box = new THREE.Group(), ribbon = ribbonOf(tie, false);
      const top = lidded(box, { w: size, h: size * 0.9, d: size, lid: size * 0.22, body: paint(paper, 0.55), ribbon, band: size * 0.18 });
      const b = bow(ribbon, size * 0.9, false); b.position.y = top; box.add(b);
      box.position.set(...at); box.rotation.set(...turn); g.add(box);
    };
    peek(0.36, "#c8202e", "#f0b429", [0.05, 1.02, 0.02], [0.15, 0.4, -0.12]);
    peek(0.28, "#2f8a3e", "#d42a33", [-0.2, 1.0, -0.12], [-0.1, -0.3, 0.2]);
    const cane = candyCane(0.55); cane.position.set(0.22, 1.0, -0.1); cane.rotation.set(0, 2.4, -0.2); g.add(cane);
    return 1.75;
  },
};




/* ---------- Lights: candles, lamps and strings of bulbs, each glowing for real ---------- */

/** Where a gift's own light shines from (in the space it was built in), its color, and how strong it is. */
type Lit = { at: THREE.Vector3; color: string; power: number };
function softDot(inner: string, outer: string) {
  return canvasTexture(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
}
/** Everything that glows in one gift: flames that flicker, bulbs that twinkle, and a soft halo round each. */
function lightKit(rnd: Rnd) {
  const ticks: ((t: number) => void)[] = [];
  const dot = softDot("rgba(255,255,255,0.95)", "rgba(255,255,255,0)");
  const halo = (color: string, size: number, opacity = 0.6) => {
    const material = new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    material.userData.own = true;
    const sprite = new THREE.Sprite(material);
    sprite.scale.setScalar(size); sprite.userData.noInk = true;
    return sprite;
  };
  /** A candle flame: a bright teardrop round a white-hot core, in a warm halo, flickering. */
  const flame = (size = 1) => {
    const group = new THREE.Group();
    const outer = paint("#ffcf73", 0.4, { emissive: "#ffa63a", emissiveIntensity: 7 });
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10).scale(1, 2.1, 1).translate(0, 0.03, 0), outer);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6).translate(0, 0.022, 0), paint("#fff8e6", 0.4, { emissive: "#ffffff", emissiveIntensity: 9 }));
    tongue.userData.noInk = core.userData.noInk = true;
    const glow = halo("#ffa947", 0.34, 0.75); glow.position.y = 0.035;
    group.add(tongue, core, glow); group.scale.setScalar(size);
    const phase = rnd() * 50;
    ticks.push(t => {
      const k = 0.86 + 0.14 * Math.sin(t * 9.3 + phase) * Math.sin(t * 5.1 + phase * 2);
      tongue.scale.set(1, k, 1); tongue.rotation.z = Math.sin(t * 3.7 + phase) * 0.08;
      outer.emissiveIntensity = 7 * k; glow.material.opacity = 0.75 * k;
    });
    return group;
  };
  /** Bulbs strung along a curve on a thin green wire: mini fairy lights, or big retro C9 bulbs. */
  const string = (curve: THREE.Curve<THREE.Vector3>, count: number, colors: string[], kind: "mini" | "c9" = "mini", closed = false) => {
    const group = new THREE.Group();
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(32, count * 8), kind === "c9" ? 0.008 : 0.005, 5, closed), paint("#1d3a24", 0.6));
    wire.userData.quietInk = true;
    group.add(wire);
    const shape = kind === "c9" ? new THREE.SphereGeometry(0.03, 14, 10).scale(1, 1.6, 1) : new THREE.SphereGeometry(0.021, 10, 8).scale(1, 1.4, 1);
    const bulbs: { material: THREE.MeshStandardMaterial; glow: THREE.Sprite; phase: number; speed: number }[] = [];
    for (let i = 0; i < count; i++) {
      const u = closed ? i / count : (i + 0.5) / count, color = colors[i % colors.length];
      const material = paint(color, 0.2, { emissive: color, emissiveIntensity: 8 });
      const bulb = new THREE.Mesh(shape, material);
      bulb.position.copy(curve.getPointAt(u)); bulb.position.y -= kind === "c9" ? 0.04 : 0.016;
      bulb.userData.noInk = true;
      const glow = halo(color, kind === "c9" ? 0.22 : 0.12, 0.55); glow.position.copy(bulb.position);
      group.add(bulb, glow);
      bulbs.push({ material, glow, phase: rnd() * Math.PI * 2, speed: 0.8 + rnd() * 1.4 });
    }
    ticks.push(t => { for (const b of bulbs) { const k = 0.7 + 0.3 * Math.sin(t * b.speed + b.phase); b.material.emissiveIntensity = 8 * k; b.glow.material.opacity = 0.55 * k; } });
    return group;
  };
  return { halo, flame, string, tick: (t: number) => { for (const f of ticks) f(t); } };
}
type Lights = ReturnType<typeof lightKit>;
const rainbow = ["#ff3b4e", "#ffc22e", "#3fdc78", "#3f9bff", "#ff6fcf"];

const brass = () => paint("#d9a640", 0.3, { metalness: 0.6 });
const blackIron = () => paint("#1f1e24", 0.45, { metalness: 0.3 });
function glass(opacity = 0.22) {
  const material = new THREE.MeshStandardMaterial({ color: "#eaf3ff", roughness: 0.05, transparent: true, opacity, side: THREE.DoubleSide });
  material.userData.inkGlass = true;
  return material;
}
function candle(lights: Lights, height: number, color: string, radius = 0.045) {
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(radius, radius, height, 20), paint(color, 0.55), [0, height / 2, 0]));
  group.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5), paint("#2a2420"), [0, height + 0.012, 0]));
  const f = lights.flame(); f.position.y = height + 0.012; group.add(f);
  return group;
}

/**
 * The little light that stands on the snow beside each gift, as on a shop-window table: how wide it stands (to keep
 * clear of the present and the flowers), where it prefers to stand (angles round the plate, 0 the front, negative the
 * left), and its light. Designs whose light is part of them (lights wound round the box, on the antlers, round the
 * sack) have none here.
 */
type Lamp = { group: THREE.Group; radius: number; prefer: number[]; light?: Lit; faces?: true };
const left = [-1.3, -1.75, -0.9, 1.3, -2.3, 2.3];
const lamps: Partial<Record<Present, (lights: Lights) => Lamp>> = {
  // A trio of candles on a brass tray, with a sprig of holly.
  snowflake(lights) {
    const group = new THREE.Group(), tray = brass();
    group.add(mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.025, 40), tray, [0, 0.0125, 0]));
    const lip = mesh(new THREE.TorusGeometry(0.245, 0.012, 8, 48), tray, [0, 0.026, 0]); lip.rotation.x = Math.PI / 2; group.add(lip);
    for (const [x, z, h, color] of [[-0.08, 0.02, 0.26, "#fbf1dc"], [0.08, -0.05, 0.2, "#c8202e"], [0.04, 0.1, 0.14, "#fbf1dc"]] as const) {
      const c = candle(lights, h, color); c.position.set(x, 0.025, z); group.add(c);
    }
    const sprig = holly(3, 0.6); sprig.position.set(-0.1, 0.03, 0.15); group.add(sprig);
    return { group, radius: 0.27, prefer: left, light: { at: new THREE.Vector3(0, 0.36, 0), color: "#ffb24f", power: 1 } };
  },
  // A Victorian street lamp, its lantern lit.
  tartan(lights) {
    const group = new THREE.Group(), iron = blackIron();
    group.add(mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.06, 20), iron, [0, 0.03, 0]));
    group.add(mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.8, 12), iron, [0, 0.46, 0]));
    group.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), iron, [0, 0.86, 0]));
    const pane = paint("#fff1c8", 0.3, { emissive: "#ffc864", emissiveIntensity: 2.4 });
    group.add(mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.18, 4, 1, true), pane, [0, 0.97, 0]).rotateY(Math.PI / 4));
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; group.add(mesh(new THREE.BoxGeometry(0.012, 0.19, 0.012), iron, [Math.sin(a) * 0.07, 0.97, Math.cos(a) * 0.07])); }
    group.add(mesh(new THREE.ConeGeometry(0.12, 0.1, 4), iron, [0, 1.11, 0]).rotateY(Math.PI / 4));
    group.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), iron, [0, 1.17, 0]));
    const glow = lights.halo("#ffc35c", 0.55, 0.65); glow.position.y = 0.97; group.add(glow);
    return { group, radius: 0.12, prefer: left, light: { at: new THREE.Vector3(0, 0.97, 0), color: "#ffcb70", power: 1.25 } };
  },
  // Tea lights in little silver cups on the snow (the star topper is the main light).
  starry(lights) {
    const group = new THREE.Group(), cup = paint("#d6dbe2", 0.25, { metalness: 0.7 }), wax = paint("#fbf6ec", 0.5);
    for (const [x, z] of [[0, 0], [0.15, 0.05], [-0.05, 0.14]]) {
      const t = new THREE.Group();
      t.add(mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.035, 24), cup, [0, 0.0175, 0]), mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.005, 24), wax, [0, 0.034, 0]));
      const f = lights.flame(0.8); f.position.y = 0.04; t.add(f);
      t.position.set(x, 0, z); group.add(t);
    }
    return { group, radius: 0.22, prefer: [0.95, 1.35, -1.3, 0.5, 2.2] };
  },
  // A mason jar full of warm fairy lights.
  kraft(lights) {
    const group = new THREE.Group();
    group.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.27, 28, 1, true), glass(0.25), [0, 0.135, 0]));
    group.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.01, 28), glass(0.3), [0, 0.005, 0]));
    group.add(mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.045, 28), paint("#c8ccd3", 0.3, { metalness: 0.7 }), [0, 0.29, 0]));
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, k) => {
      const a = k * 1.7, r = 0.05 + (k % 3) * 0.015;
      return new THREE.Vector3(Math.cos(a) * r, 0.04 + (k / 17) * 0.2, Math.sin(a) * r);
    }));
    group.add(lights.string(coil, 16, ["#ffd27a", "#ffe6a8"]));
    const glow = lights.halo("#ffcf7a", 0.6, 0.5); glow.position.y = 0.15; group.add(glow);
    return { group, radius: 0.13, prefer: left, light: { at: new THREE.Vector3(0, 0.16, 0), color: "#ffcf73", power: 0.9 } };
  },
  // A Scandinavian candle lantern: a black frame, glass sides, a pointed roof and a ring to carry it by.
  knit(lights) {
    const group = new THREE.Group(), iron = blackIron();
    group.add(mesh(new THREE.BoxGeometry(0.24, 0.03, 0.24), iron, [0, 0.015, 0]), mesh(new THREE.BoxGeometry(0.24, 0.03, 0.24), iron, [0, 0.36, 0]));
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) group.add(mesh(new THREE.BoxGeometry(0.02, 0.33, 0.02), iron, [x * 0.11, 0.19, z * 0.11]));
    group.add(mesh(new THREE.BoxGeometry(0.21, 0.31, 0.21), glass(0.18), [0, 0.19, 0]));
    group.add(mesh(new THREE.ConeGeometry(0.17, 0.12, 4), iron, [0, 0.435, 0]).rotateY(Math.PI / 4));
    group.add(mesh(new THREE.TorusGeometry(0.045, 0.01, 8, 20), iron, [0, 0.53, 0]));
    const c = candle(lights, 0.12, "#fbf1dc", 0.05); c.position.y = 0.03; group.add(c);
    return { group, radius: 0.17, prefer: left, light: { at: new THREE.Vector3(0, 0.2, 0), color: "#ffb75a", power: 0.95 } };
  },
  // A brass hurricane oil lamp, its flame inside a tall glass chimney.
  santa(lights) {
    const group = new THREE.Group(), metal = brass();
    const base = [[0, 0], [0.12, 0], [0.13, 0.02], [0.09, 0.05], [0.11, 0.11], [0.07, 0.15], [0.05, 0.17]].map(([r, y]) => new THREE.Vector2(r, y));
    group.add(mesh(new THREE.LatheGeometry(base, 32), metal));
    const chimney = [[0.05, 0.17], [0.075, 0.21], [0.1, 0.29], [0.085, 0.37], [0.055, 0.46], [0.055, 0.48]].map(([r, y]) => new THREE.Vector2(r, y));
    group.add(mesh(new THREE.LatheGeometry(chimney, 32), glass(0.24)));
    const handle = mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI * 1.4), metal, [0.13, 0.08, 0]); handle.rotation.z = -0.5; group.add(handle);
    const f = lights.flame(1.5); f.position.y = 0.2; group.add(f);
    return { group, radius: 0.14, prefer: left, light: { at: new THREE.Vector3(0, 0.27, 0), color: "#ffa646", power: 1 } };
  },
  // A snowball lantern: a little pyramid of snowballs glowing from the candle inside.
  snowman(lights) {
    const group = new THREE.Group();
    const lit = paint("#fff6ea", 0.8, { emissive: "#ffb867", emissiveIntensity: 0.5 });
    const ring = (n: number, r: number, y: number, turn: number) => { for (let k = 0; k < n; k++) { const a = turn + (k / n) * Math.PI * 2; group.add(mesh(new THREE.SphereGeometry(0.07, 16, 12), lit, [Math.sin(a) * r, y, Math.cos(a) * r])); } };
    ring(6, 0.13, 0.06, 0); ring(4, 0.085, 0.17, 0.4);
    group.add(mesh(new THREE.SphereGeometry(0.07, 16, 12), lit, [0, 0.27, 0]));
    const glow = lights.halo("#ffae55", 0.62, 0.7); glow.position.y = 0.13; group.add(glow);
    const f = lights.flame(1.2); f.position.set(0, 0.08, 0.12); group.add(f);
    return { group, radius: 0.2, prefer: left, light: { at: new THREE.Vector3(0, 0.16, 0.05), color: "#ffb062", power: 0.9 } };
  },
  // A red desk lamp, its shade turned to shine on the gift like a spotlight.
  ornament(lights) {
    const group = new THREE.Group(), red = paint("#d42a33", 0.35, { metalness: 0.2 }), steel = paint("#c8ccd3", 0.3, { metalness: 0.7 });
    group.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.035, 28), red, [0, 0.0175, 0]));
    const arm = (from: THREE.Vector3, to: THREE.Vector3) => {
      const m = mesh(new THREE.CylinderGeometry(0.014, 0.014, from.distanceTo(to), 8), steel);
      m.position.copy(from).lerp(to, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      group.add(m, mesh(new THREE.SphereGeometry(0.025, 10, 8), red, [to.x, to.y, to.z]));
    };
    const elbow = new THREE.Vector3(-0.08, 0.4, 0), head = new THREE.Vector3(0.1, 0.55, 0);
    arm(new THREE.Vector3(0, 0.035, 0), elbow); arm(elbow, head);
    // The shade, open toward the gift (+x) and tipped down onto it.
    const shade = new THREE.Group();
    shade.add(mesh(new THREE.ConeGeometry(0.1, 0.16, 28, 1, true).rotateZ(Math.PI / 2).translate(0.06, 0, 0), new THREE.MeshStandardMaterial({ color: "#d42a33", roughness: 0.35, side: THREE.DoubleSide })));
    const bulb = mesh(new THREE.SphereGeometry(0.04, 14, 10), paint("#fff3d6", 0.3, { emissive: "#fff0cc", emissiveIntensity: 8 }), [0.11, 0, 0]);
    bulb.userData.noInk = true; shade.add(bulb);
    const glow = lights.halo("#fff0cc", 0.4, 0.6); glow.position.x = 0.14; shade.add(glow);
    shade.position.copy(head); shade.rotation.z = -0.75; group.add(shade);
    // (Its footprint reaches as far as the shade's lip, toward the gift.)
    return { group, radius: 0.26, prefer: left, faces: true, light: { at: new THREE.Vector3(0.24, 0.42, 0), color: "#fff1d8", power: 1.3 } };
  },
  // A little lamp post by the gingerbread house's door (its windows glow too).
  gingerbread(lights) {
    const group = new THREE.Group(), iron = blackIron();
    group.add(mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.04, 14), iron, [0, 0.02, 0]), mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.42, 10), iron, [0, 0.25, 0]));
    group.add(mesh(new THREE.SphereGeometry(0.055, 18, 14), paint("#fff1c8", 0.3, { emissive: "#ffc864", emissiveIntensity: 3.2 }), [0, 0.5, 0]));
    group.add(mesh(new THREE.ConeGeometry(0.07, 0.05, 14), iron, [0, 0.575, 0]));
    const glow = lights.halo("#ffc35c", 0.42, 0.65); glow.position.y = 0.5; group.add(glow);
    return { group, radius: 0.07, prefer: [0.85, 1.25, -1.25, 0.45, 2.2], light: { at: new THREE.Vector3(0, 0.5, 0.02), color: "#ffc76a", power: 0.8 } };
  },
};

/** A puff of gold sparkles rising out of a box as its lid comes off, drifting up and out and fading. */
function sparklePuff(from: THREE.Vector3, rnd: Rnd) {
  const count = 46, start = new Float32Array(count * 3), positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const velocity = Array.from({ length: count }, () => {
    const a = rnd() * Math.PI * 2, out = 0.25 + rnd() * 0.55;
    return new THREE.Vector3(Math.cos(a) * out, 0.9 + rnd() * 1.1, Math.sin(a) * out);
  });
  for (let i = 0; i < count; i++) start.set([from.x + (rnd() - 0.5) * 0.4, from.y, from.z + (rnd() - 0.5) * 0.4], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({ size: 0.07, map: softDot("rgba(255,255,255,1)", "rgba(255,255,255,0)"), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.userData.own = true;
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const gold = new THREE.Color("#ffd36a");
  const tick = (u: number) => {
    const on = u > 0 && u < 1.6;
    points.visible = on;
    if (!on) return;
    for (let i = 0; i < count; i++) {
      const v = velocity[i], k = Math.max(0, 1 - u / 1.6) * (0.6 + 0.4 * Math.sin(u * 20 + i));
      positions[i * 3] = start[i * 3] + v.x * u;
      positions[i * 3 + 1] = start[i * 3 + 1] + v.y * u - 0.35 * u * u;
      positions[i * 3 + 2] = start[i * 3 + 2] + v.z * u;
      colors[i * 3] = gold.r * k; colors[i * 3 + 1] = gold.g * k; colors[i * 3 + 2] = gold.b * k;
    }
    geometry.attributes.position.needsUpdate = true; geometry.attributes.color.needsUpdate = true;
  };
  tick(-1);
  return { points, tick };
}

/** Glints in the snow: tiny points that catch the light one at a time. */
function snowGlints(R: number, P: number, rnd: Rnd) {
  const count = 70, positions = new Float32Array(count * 3), glint = new Float32Array(count * 3), phases: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (R - 0.08);
    positions.set([Math.sin(a) * r, P + 0.012, Math.cos(a) * r], i * 3);
    phases.push(rnd() * 20);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(glint, 3));
  const material = new THREE.PointsMaterial({ size: 0.05, map: softDot("rgba(255,255,255,1)", "rgba(255,255,255,0)"), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.userData.own = true;
  const points = new THREE.Points(geometry, material);
  const tick = (t: number) => {
    for (let i = 0; i < count; i++) glint[i * 3] = glint[i * 3 + 1] = glint[i * 3 + 2] = Math.max(0, Math.sin(t * 1.3 + phases[i])) ** 12;
    geometry.attributes.color.needsUpdate = true;
  };
  tick(0);
  return { points, tick };
}

/* ---------- The snowy plate, the present, its light, and any flowers ---------- */

export function christmasGift(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec);
  const design = spec.present ?? "snowflake";
  const P = 0.17; // the plate's top
  const lights = lightKit(rnd);
  const present = new THREE.Group();
  let top = designs[design](present, { paper: spec.wrap?.hex, ribbon: spec.ribbon?.hex, metallic: Boolean(spec.ribbon?.metallic), rnd, lights }) + P;
  const box = present.userData.box as Explosion | undefined;
  const lid = box?.lid, star = present.userData.star as THREE.Group | undefined;

  /*
   * What stands inside a box once it opens: a hand-tied bouquet, wrapped in paper and ribbon to match the box (unless
   * the prompt colors them), or, for "a single" flower, one long stem. Any flowers the prompt names.
   */
  const content = new THREE.Group();
  content.userData.content = true;
  const inside: THREE.Object3D[] = [];
  let accent = pick(0).tone, contentTop = 0;
  let growing: ((t: number, camera?: THREE.Camera) => void) | undefined;
  if (box && spec.count > 0) {
    const dress = present.userData.dress as { wrap: Trim; ribbon: Trim };
    const made = spec.count === 1 ? singleStem(spec, kit)
      : buildArrangement({ ...spec, setting: "bouquet", wrap: spec.wrap ?? dress.wrap, ribbon: spec.ribbon ?? dress.ribbon, creatures: [], unbox: undefined, bursts: undefined, burstTints: undefined, wrapShape: undefined, sleeve: undefined, studio: undefined, tie: spec.tie === "long" ? undefined : spec.tie }, kit);
    made.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(made.group), size = bounds.getSize(new THREE.Vector3());
    // The gift once the box is open: standing tall over the opened box, as wide as a little past its floor.
    const scale = Math.min((spec.count === 1 ? 1.5 : 1.7) / size.y, (box.inner * 2.8) / Math.max(size.x, size.z));
    made.group.scale.setScalar(scale);
    made.group.position.y = box.floor - bounds.min.y * scale;
    // A bouquet stands in the middle of the floor (its own model isn't built round its center).
    if (spec.count > 1) { const mid = bounds.getCenter(new THREE.Vector3()); made.group.position.x = -mid.x * scale; made.group.position.z = -mid.z * scale; }
    content.add(made.group);
    present.add(content);
    contentTop = box.floor + size.y * scale;
    inside.push(...made.blooms);
    accent = made.accent;
    growing = made.animate;
    top = Math.max(top, P + contentTop);
  }

  // With WALL-E or EVE named, the present stands back on a wider plate and they stand on the snow in front of it.
  const robots = spec.creatures.some(c => c.kind === "robot"), back = robots ? -0.45 : 0;
  present.position.set(0, P, back);
  // Turned so two faces show, the way it would sit in a shop window; faces turn less so their eyes meet the viewer.
  const character = design === "snowman" || design === "reindeer" || design === "santa" || design === "sack";
  present.rotation.y = character ? -0.32 : -0.6;

  /*
   * The opening, as a pose at `u` seconds in (0: closed and waiting): the box gives a little shake; the lid pops up
   * and away, tumbling and shrinking off; the sides tip outward one after another and land flat on the snow with a soft
   * bounce; a puff of gold sparkles rises; and the bouquet grows up from the floor of the box. A starry box's star
   * stays, rising to shine over the bouquet; a candy cane leaning on the box tips over onto the snow.
   */
  const starFrom = star?.position.clone(), starTo = star ? new THREE.Vector3(0, Math.max(contentTop, box?.floor ?? 0) + 0.3, 0.05) : undefined;
  const leans = box?.topple.map(o => o.rotation.x) ?? [];
  const puff = box ? sparklePuff(new THREE.Vector3(0, (lid?.closed ?? 0.8) + 0.1, 0), rnd) : null;
  if (puff) present.add(puff.points);
  const pose = (u: number) => {
    if (!box || !lid) return;
    present.rotation.z = u > 0 && u < 0.4 ? Math.sin(u * 48) * 0.035 * (1 - u / 0.4) : 0;
    // The lid.
    const flight = u - 0.3;
    if (flight <= 0) { lid.group.position.set(0, lid.closed, 0); lid.group.rotation.set(0, 0, 0); lid.group.scale.setScalar(1); lid.group.visible = true; }
    else {
      const lift = smoother(flight / 0.06), fade = 1 - smoother((flight - 0.45) / 0.55);
      lid.group.position.set(flight * lid.W * 0.75, lid.closed + (3.1 * flight - 3.4 * flight * flight) * 1.1 * lift, -flight * 0.35);
      lid.group.rotation.set(flight * 0.9, flight * 0.6, -flight * 1.7);
      lid.group.scale.setScalar(Math.max(0.001, fade));
      lid.group.visible = fade > 0.002;
    }
    // The sides, one after another.
    box.hinges.forEach((hinge, k) => {
      const land = softLand((u - 0.42 - k * 0.06) / 0.6);
      hinge.rotation.x = (Math.PI / 2 - 0.004) * land;
      // A side whose lights would end up face-down swaps to the string on its inside as it lands.
      const lights = hinge.userData.lights as { outside: THREE.Object3D; inside: THREE.Object3D } | undefined;
      if (lights) { lights.inside.visible = land > 0.9; lights.outside.visible = !lights.inside.visible; }
    });
    box.topple.forEach((o, k) => { o.rotation.x = leans[k] + (Math.PI / 2 - 0.06 - leans[k]) * softLand((u - 0.5) / 0.6); o.position.y = WALL * 1.2 * softLand((u - 0.5) / 0.6); });
    // What's inside grows up from the floor.
    const grow = THREE.MathUtils.clamp((u - 0.6) / 1.1, 0, 1), size = 0.06 + 0.94 * easeOutBack(grow);
    content.visible = grow > 0;
    content.scale.setScalar(size);
    content.position.y = box.floor * (1 - size);
    if (star && starFrom && starTo) star.position.lerpVectors(starFrom, starTo, smoother((u - 0.35) / 1.0));
    puff?.tick(u - 0.4);
  };
  // Measured open, as it will mostly be seen: the plate, the lamp and the camera make room for the fallen sides. (The
  // lid is measured sitting on the box: once off, it flies away and shrinks to nothing, and must not stretch the plate.)
  pose(4);
  if (lid) { lid.group.position.set(0, lid.closed, 0); lid.group.rotation.set(0, 0, 0); lid.group.scale.setScalar(1); }

  // Where the gift reaches across the snow (its low parts: the box's fallen sides, its foot), as points round its center.
  present.updateMatrixWorld(true);
  const footprint = new THREE.Box3().setFromObject(present);
  const low: THREE.Vector2[] = [];
  let reachOut = 0;
  present.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return;
    // (The bouquet inside stands within the box's floor: the box and its fallen sides are what reach out.)
    for (let up: THREE.Object3D | null = o; up && up !== present; up = up.parent) if (up.userData.content) return;
    // Sampled across every face, not only at its corners: a fallen side is one broad flat face with few vertices.
    const p = o.geometry.attributes.position as THREE.BufferAttribute, index = o.geometry.index;
    const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], v = new THREE.Vector3();
    const triangles = (index ? index.count : p.count) / 3;
    for (let t = 0; t < triangles; t++) {
      for (let c = 0; c < 3; c++) corner[c].fromBufferAttribute(p, index ? index.getX(t * 3 + c) : t * 3 + c).applyMatrix4(o.matrixWorld);
      if (Math.min(corner[0].y, corner[1].y, corner[2].y) >= P + 0.5) continue;
      const m = Math.min(12, Math.ceil(Math.max(corner[0].distanceTo(corner[1]), corner[1].distanceTo(corner[2]), corner[2].distanceTo(corner[0])) / 0.08));
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        v.copy(corner[0]).multiplyScalar(1 - (i + j) / m).addScaledVector(corner[1], i / m).addScaledVector(corner[2], j / m);
        if (v.y >= P + 0.5) continue;
        low.push(new THREE.Vector2(v.x, v.z - back));
        reachOut = Math.max(reachOut, Math.hypot(v.x, v.z - back));
      }
    }
  });
  /** How far out along angle `a` something `r` wide must stand to clear the gift (it can sit in a gap between sides). */
  const clearAt = (a: number, r: number) => {
    const dir = new THREE.Vector2(Math.sin(a), Math.cos(a));
    let need = 0;
    for (const v of low) {
      const along = v.dot(dir), across = Math.abs(v.x * dir.y - v.y * dir.x);
      if (along > 0 && across < r) need = Math.max(need, along + Math.sqrt(r * r - across * across));
    }
    return need;
  };

  /* Flowers in the snow, round a gift that isn't a box (and only when asked for): an arc of heads in front. */
  const n = box ? 0 : spec.count;
  const blooms: THREE.Object3D[] = [];
  const heads: { head: THREE.Object3D; reach: number }[] = [];
  let ringR = 0, size = 0;
  if (n > 0) {
    size = Math.min(0.2, 2.7 / (2.3 * n));
    ringR = reachOut + size + 0.06;
    const step = 2 * Math.asin(Math.min(1, (size * 2.15) / (2 * ringR)));
    const span = Math.min(2.6, (n - 1) * step);
    // Where each flower lies round the present: an arc across the front, or (with the robots in front) down both sides.
    const angleOf = (i: number) => {
      if (!robots) return n === 1 ? 0 : -span / 2 + (i / (n - 1)) * span;
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
      return side * (1.05 + k * Math.max(step, 0.01));
    };
    const roseReach = headShape(flower(kit, "rose", pick(0).tone, 1), "rose::1").reach;
    for (let i = 0; i < n; i++) {
      const { kind, tone, form } = pick(i);
      const variant = kind === "rose" ? (rnd() < 0.75 ? 1 : 0) : 0, key = `${kind}:${form ?? ""}:${variant}`;
      const head = flower(kit, kind, tone, variant, form);
      const shape = headShape(head, key);
      // Each kind in its natural proportion to a rose (a tulip stays slim, not shrunk), never wider than its place.
      const scale = Math.min(size / shape.reach, (size / roseReach) * (headScale[kind] / headScale.rose) * 1.1) * 0.95;
      head.scale.setScalar(scale);
      const a = angleOf(i);
      head.position.set(Math.sin(a) * ringR, 0, back + Math.cos(a) * ringR);
      // Face up and out toward the viewer, as if laid in the snow; cups (tulips, lilies) stay nearly upright.
      const tilt = kind === "tulip" || kind === "lily" || kind === "lotus" ? 0.3 : kind === "daisy" || kind === "sunflower" ? 0.95 : 0.75;
      // (Down the sides, they turn back toward the viewer rather than away to the side.)
      head.rotation.set(tilt, (robots ? a * 0.35 : a) + (rnd() - 0.5) * 0.3, 0, "YXZ");
      head.updateMatrixWorld(true);
      const lowest = new THREE.Box3().setFromObject(head).min.y;
      head.position.y = P - lowest - 0.03;
      group.add(head);
      heads.push({ head, reach: shape.reach * scale });
    }
  }

  /*
   * Its light on the snow beside it: the first place it prefers that's clear of every flower (and of the robots), as
   * close in as the gift allows there (beside an opened box, in the gap between two fallen sides).
   */
  const lamp = lamps[design]?.(lights);
  const lampGroup = new THREE.Group();
  if (lamp) {
    // Sized to sit with the gift the way a real one would (the street lamp is already life-size beside it).
    const grow = design === "tartan" ? 1 : design === "gingerbread" ? 1.25 : 1.45;
    lamp.group.scale.setScalar(grow); lamp.radius *= grow; lamp.light?.at.multiplyScalar(grow);
    const at = (a: number) => Math.max(clearAt(a, lamp.radius + 0.05), 0.3) + 0.02;
    const clear = (a: number) => {
      const r = at(a), x = Math.sin(a) * r, z = back + Math.cos(a) * r;
      return !heads.some(h => Math.hypot(h.head.position.x - x, h.head.position.z - z) < h.reach + lamp.radius + 0.05) && !(robots && z > 0 && Math.abs(x) < 0.85);
    };
    const a = lamp.prefer.find(clear) ?? Math.PI, r = at(a);
    lampGroup.position.set(Math.sin(a) * r, P, back + Math.cos(a) * r);
    // A desk lamp turns its shade to the gift; the rest turn a little toward the viewer.
    lampGroup.rotation.y = lamp.faces ? Math.atan2(lampGroup.position.z - back, -lampGroup.position.x) : -a * 0.3;
    lampGroup.add(lamp.group);
  }
  const lampReach = lamp ? Math.hypot(lampGroup.position.x, lampGroup.position.z) + lamp.radius + 0.1 : 0;
  const plateR = Math.max(robots ? 1.62 : 1.28, lampReach, reachOut + 0.12, ...heads.map(h => Math.hypot(h.head.position.x, h.head.position.z) + h.reach + 0.1),
    Math.max(Math.abs(footprint.min.x), footprint.max.x, Math.abs(footprint.min.z), footprint.max.z) + 0.22);

  /* The plate: a soft round cushion of snow, with a few drifts heaped on it. */
  const snow = paint("#f3f6fb", 0.85);
  const profile = [[0, 0], [plateR - 0.12, 0], [plateR - 0.03, 0.03], [plateR, 0.085], [plateR - 0.03, 0.14], [plateR - 0.12, P], [0, P]].map(([r, y]) => new THREE.Vector2(r, y));
  const plate = mesh(new THREE.LatheGeometry(profile, 96), snow);
  plate.userData.ground = true; // photo stakes may be planted in the snow
  group.add(plate);
  const drifts = new THREE.Group();
  drifts.userData.ground = true;
  const drift = new THREE.SphereGeometry(1, 24, 16);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.4 + rnd() * 0.4, s = 0.11 + rnd() * 0.07;
    // Out past the gift (and its fallen sides) where there's room, else in close to it.
    const r = Math.min(plateR - s * 1.5 - 0.06, clearAt(a, s * 1.4) + s * 0.6);
    const x = Math.sin(a) * r, z = back + Math.cos(a) * r;
    if (Math.hypot(x, z) > plateR - s * 1.3 || r < clearAt(a, s * 1.4)) continue;
    // Not where a flower lies or the light stands.
    if (heads.some(h => Math.hypot(h.head.position.x - x, h.head.position.z - z) < h.reach + s * 1.6 + 0.03)) continue;
    if (lamp && Math.hypot(lampGroup.position.x - x, lampGroup.position.z - z) < lamp.radius + s * 1.5 + 0.03) continue;
    if (robots && z > 0.1 && Math.abs(x) < 0.85) continue; // where WALL-E and EVE stand
    const m = mesh(drift, snow, [x, P - s * 0.12, z]); m.scale.set(s * 1.35, s * 0.95, s * 1.1); m.rotation.y = a;
    // Mesh toon draws the drifts as soft bumps of snow, not ringed in ink like holes.
    m.userData.quietInk = true;
    drifts.add(m);
  }
  group.add(drifts, present, lampGroup);

  /*
   * The light itself: one warm point light where the flame or bulb is, so the gift and the snow round it are really lit
   * by it (warm on the near faces, a pool of light on the snow), not just glowing. Designs that carry their own lights
   * say where it shines from; a starry box's star shines from where it comes to rest; otherwise it's the lamp's.
   */
  present.updateMatrix(); lampGroup.updateMatrix();
  const own = present.userData.light as Lit | undefined;
  const lit: Lit = star && starTo ? { at: starTo.clone().applyMatrix4(present.matrix), color: "#ffdc80", power: 1.2 }
    : own ? { ...own, at: own.at.clone().applyMatrix4(present.matrix) }
    : lamp?.light ? { ...lamp.light, at: lamp.light.at.clone().applyMatrix4(lampGroup.matrix) }
    : { at: new THREE.Vector3(0, top, back + 0.8), color: "#ffd9a0", power: 0.8 };
  const night = spec.sky === "night";
  const glowLight = new THREE.PointLight(lit.color, lit.power * (night ? 1.7 : 1.1), 3.4, 2);
  glowLight.position.copy(lit.at);
  group.add(glowLight);
  // The pool of light on the snow, kept on the plate (drawn past its edge it would glow on thin air).
  const poolAt = new THREE.Vector2(lit.at.x, lit.at.z).multiplyScalar(0.7);
  const poolR = Math.max(0.3, Math.min(0.8, plateR - 0.06 - poolAt.length()));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(poolR, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: lit.color, map: softDot("rgba(255,255,255,0.3)", "rgba(255,255,255,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.position.set(poolAt.x, P + 0.006, poolAt.y);
  group.add(pool);
  const glints = snowGlints(plateR, P, rnd);
  group.add(glints.points);
  const base = glowLight.intensity, phase = rnd() * 10;

  // The plate and the present arrive first, then the light beside it, then each flower (in the box, or in the snow).
  blooms.push(present, lampGroup, ...inside, ...heads.map(h => h.head));
  group.userData.inside = inside;
  group.userData.plate = plateR; // (the camera frames an opened box closer than the plate's rim)
  // Where things stand once it's open: how far its fallen sides reach from its middle, and where its light is, so a
  // snowman beside it stands on clear snow.
  group.userData.open = { reach: box ? reachOut : 0, back, lamp: lamp ? { x: lampGroup.position.x, z: lampGroup.position.z, r: lamp.radius } : null };
  // Mesh toon keeps the flat snow quiet: the plate's rim is outlined by its silhouette, not every bump of it.
  plate.userData.quietInk = true;

  // Its height, open or closed (the camera fits both), then closed, to wait for its opening.
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  // The camera is told the opened gift's own outline (the bouquet at full height, the opened box, its light), not
  // what it would measure as the gift arrives: then the box is still closed and the bouquet hidden in it, and once
  // grown the bouquet would rise out of the picture. The snow plate's rim may run off the edges.
  const outline = new THREE.Box3();
  for (const o of [present, lampGroup, ...heads.map(h => h.head)]) outline.expandByObject(o);
  if (box) { pose(0); group.updateMatrixWorld(true); bounds.union(new THREE.Box3().setFromObject(present)); }
  const height = Math.max(top, bounds.max.y);
  const clock = () => performance.now() / 1000;
  const state = { at: -1, speed: 1, reopen: -1 };
  return {
    group, base: 0, floats: true, pedestal: false,
    // An opening box is framed on the gift itself (the opened box, its bouquet and its light), the plate's rim running
    // off the edges, so the gift fills the screen on a wide monitor and a phone alike; others take in the whole plate.
    view: { above: height * 0.46, distance: 6.4, elevation: 1.1, radius: box ? Math.max(1.15, reachOut * 0.82, lampReach - 0.12) : plateR + 0.05 },
    // (In world units from the floor: the gift floats 0.35 above it.)
    ...(box ? { frame: { top: Math.max(height, outline.max.y) + 0.35, minX: outline.min.x, maxX: outline.max.x, front: outline.max.z } } : {}),
    // Looked at from a little above, so the bow, the lid and the plate of snow all read (an opened box, a bit more).
    pitch: box ? 0.42 : 0.34,
    blooms, accent, top: new THREE.Vector3(0, height, 0),
    animate: (t, camera) => {
      lights.tick(t); glints.tick(t);
      // A flame's light breathes with it.
      glowLight.intensity = base * (0.93 + 0.07 * Math.sin(t * 7.1 + phase) * Math.sin(t * 3.3));
      if (box) {
        if (state.reopen > 0 && clock() >= state.reopen) { state.reopen = -1; state.at = clock(); }
        pose(state.at < 0 ? 0 : Math.min((clock() - state.at) * state.speed, 4));
        if (content.visible) growing?.(t, camera);
      }
    },
    // Flames and bulbs glow; the snow, lit bright, stays under the threshold and never blooms.
    glow: { strength: night ? 0.85 : 0.5, radius: 0.5, threshold: 3 },
    spots: [new THREE.Vector3(-plateR * 0.62, P, plateR * 0.5), new THREE.Vector3(plateR * 0.66, P, plateR * 0.42)],
    ...(robots ? { stage: new THREE.Vector3(0, P, plateR * 0.5) } : {}),
    // A wrapped box waits closed, and opens when tapped (or after a moment); without motion it's simply open.
    ...(box ? {
      bloom: {
        open(fast: boolean) { if (state.at < 0 && state.reopen < 0) { state.speed = fast ? 0.95 : 0.8; state.at = clock(); } },
        waiting: () => state.at < 0 && state.reopen < 0,
        replay() { state.at = -1; pose(0); state.reopen = clock() + 0.6; },
        settle() { state.reopen = -1; state.at = clock() - 100; pose(4); },
      },
    } : {}),
  };
}
