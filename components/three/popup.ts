// The pop-up paper book: the gift as a carousel book, the kind that opens all the way round its spine. It waits closed,
// tied with a satin ribbon; opened, its leaves fan out round the spine and two of them become the walls of a little
// room drawn in ink on pastel paper (a window with curtains, frames, a shelf, a garland), its paper floor unfolds
// between them, paper cut-outs (a potted plant, a lamp) fold up off the floor, and the flowers grow up in the middle.
// Every picture is drawn here on canvas, line by line, in an illustrator's blue ink with a slightly wavering hand.
// In floor space: y = 0 is the floor, the room's open corner faces +z (the viewer), its spine at the back corner.
import * as THREE from "three";
import { random } from "./flora";
import { easeOutBack, smoother, softLand } from "./opening";
import { ribbonBand, ribbonBow, satinRibbon } from "./plush";
import { coverHeart, furniture, ROOM_PALETTES, roomFloorMap, roomRug, toonPaint, wallDetails } from "./toon-room";
import { naturePiece, natureTextures, type NatureKind, type NatureSky } from "./nature-book";

/** The illustrator's ink: a deep blue-violet, the way the drawing in a sketchbook is inked. */
export const BOOK_INK = "#2e2bd4";
/** The page the scene is drawn on: a pale warm grey, like good drawing paper. */
export const BOOK_PAPER = "#e4e4e1";

export type PopupBook = {
  object: THREE.Group;
  /** The open book's outline in floor space (left and right reach, how far forward, how tall), for the camera. */
  frame: { minX: number; maxX: number; front: number; back: number; top: number };
  /** How many rooms it opens into round its spine (room 0 faces the viewer, the next a quarter turn to its right…). */
  rooms: number;
  /** Each room's own frame, for the camera while that room faces the viewer (the book turned round its spine). */
  frames: { minX: number; maxX: number; front: number; back: number; top: number }[];
  /** How far the spine is behind the middle of a room's floor, and how tall the walls stand. */
  spine: number; wall: number;
  /** The furthest back anything of the open book reaches, whichever room faces the viewer (for the backdrop). */
  deepest: number;
  /** The closed book's size, for the camera while it waits. */
  closed: { width: number; height: number };
  /** When the flowers start to grow up out of the open book, and when it has finished opening (seconds). */
  growAt: number; end: number;
  /** null: closed, waiting (idle: seconds since it arrived). Otherwise seconds since it was opened. */
  pose(open: number | null, idle: number): void;
};

type Pt = [number, number];
type Pen = ReturnType<typeof pen>;
type Palette = { wall: string; wallDot: string; trim: string; curtain: string; rug: string; rugEdge: string; floor: string; accent: string; leaf: string; pot: string; shade: string };

const PALETTES: Palette[] = [
  // Lavender walls, pink curtains: the sketchbook bedroom.
  { wall: "#dcd8f4", wallDot: "#c3bdea", trim: "#f6f3fc", curtain: "#f5bccb", rug: "#f6c9d3", rugEdge: "#e99aae", floor: "#ecd5ab", accent: "#f7e3a3", leaf: "#a8d8b4", pot: "#f2b591", shade: "#f8e6a6" },
  // Peach walls, sage curtains.
  { wall: "#f7dcc9", wallDot: "#efc3a8", trim: "#fff6ee", curtain: "#bfdcc4", rug: "#c9dcf3", rugEdge: "#9ebde6", floor: "#ead3ad", accent: "#f5c2cf", leaf: "#9fd3ae", pot: "#c9bdf0", shade: "#fbd3dc" },
  // Mint walls, butter-yellow curtains.
  { wall: "#d3ecdf", wallDot: "#b7dcc8", trim: "#f4fbf7", curtain: "#f8e3a0", rug: "#e9cdf2", rugEdge: "#cfa6e3", floor: "#eed8b0", accent: "#f6c0cc", leaf: "#93cfa4", pot: "#f4b898", shade: "#f6c7d2" },
];

/* ---------- Drawing by hand ---------- */

/**
 * A pen that draws like a hand: every line wavers a little along its length (slowly, never jittery), joins are round,
 * and shapes are filled flat under their outline.
 */
function pen(g: CanvasRenderingContext2D, rnd: () => number, unit: number) {
  const phase = () => rnd() * 100;
  /** A line through `pts`, wavering perpendicular to itself by up to `amp` px. */
  const trace = (pts: Pt[], close: boolean, amp = 0.9) => {
    const out: Pt[] = [];
    const n = pts.length, segs = close ? n : n - 1;
    const p1 = phase(), p2 = phase();
    let s = 0;
    for (let i = 0; i < segs; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(len / (4 * unit)));
      const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
      for (let k = 0; k < steps; k++) {
        const t = k / steps, w = (Math.sin((s + len * t) / unit * 0.045 + p1) * 0.6 + Math.sin((s + len * t) / unit * 0.11 + p2) * 0.4) * amp * unit;
        out.push([ax + (bx - ax) * t + nx * w, ay + (by - ay) * t + ny * w]);
      }
      s += len;
    }
    if (!close) out.push(pts[n - 1]);
    return out;
  };
  const shape = (pts: Pt[], o: { fill?: string; stroke?: string | false; width?: number; close?: boolean; amp?: number; alpha?: number } = {}) => {
    const close = o.close ?? true;
    g.save();
    g.globalAlpha = o.alpha ?? 1;
    if (o.fill && close) {
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      g.fillStyle = o.fill; g.fill();
    }
    if (o.stroke !== false) {
      const line = trace(pts, close, o.amp);
      g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath();
      g.strokeStyle = o.stroke ?? BOOK_INK; g.lineWidth = (o.width ?? 2.6) * unit; g.lineJoin = g.lineCap = "round"; g.stroke();
    }
    g.restore();
  };
  const rect = (x: number, y: number, w: number, h: number, o: Parameters<typeof shape>[1] = {}) => shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o);
  const ellipse = (cx: number, cy: number, rx: number, ry: number, o: Parameters<typeof shape>[1] = {}, from = 0, to = Math.PI * 2) => {
    const pts: Pt[] = [], n = Math.max(12, Math.round(Math.max(rx, ry) / unit / 2));
    const whole = Math.abs(to - from) >= Math.PI * 2 - 1e-6;
    for (let i = 0; i <= n - (whole ? 1 : 0); i++) { const a = from + (to - from) * (i / n); pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    shape(pts, { ...o, close: whole ? o.close ?? true : o.close ?? false });
  };
  const line = (pts: Pt[], o: Parameters<typeof shape>[1] = {}) => shape(pts, { ...o, close: false });
  /** A smooth curve through `pts` (Catmull-Rom), as points. */
  const curve = (pts: Pt[], close = false, per = 10): Pt[] => {
    const out: Pt[] = [], n = pts.length;
    const at = (i: number) => (close ? pts[(i + n) % n] : pts[Math.min(n - 1, Math.max(0, i))]);
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as Pt);
      }
    }
    if (!close) out.push(pts[n - 1]);
    return out;
  };
  /** A heart, point down, centered at (cx, cy), `r` its half-width. */
  const heart = (cx: number, cy: number, r: number, o: Parameters<typeof shape>[1] = {}) => {
    const pts: Pt[] = [];
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push([cx + (x / 16) * r, cy - (y / 16) * r]);
    }
    shape(pts, o);
  };
  /** A little four-pointed sparkle. */
  const sparkle = (cx: number, cy: number, r: number, o: Parameters<typeof shape>[1] = {}) => {
    const k = r * 0.28;
    shape([[cx, cy - r], [cx + k, cy - k], [cx + r, cy], [cx + k, cy + k], [cx, cy + r], [cx - k, cy + k], [cx - r, cy], [cx - k, cy - k]], o);
  };
  /** Fine parallel hatching across a region, clipped to it. */
  const hatch = (clip: Pt[], gap: number, angle: number, o: { stroke?: string; width?: number; alpha?: number } = {}) => {
    g.save();
    g.beginPath(); clip.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
    const xs = clip.map(p => p[0]), ys = clip.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const reach = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + gap;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = -reach; d <= reach; d += gap) {
      const ox = cx - dy * d, oy = cy + dx * d;
      line([[ox - dx * reach, oy - dy * reach], [ox + dx * reach, oy + dy * reach]], { stroke: o.stroke, width: o.width ?? 1.2, alpha: o.alpha ?? 0.5, amp: 0.5 });
    }
    g.restore();
  };
  return { shape, rect, ellipse, line, curve, heart, sparkle, hatch, unit };
}

/** A canvas of the given size drawn by `draw`, as a texture. `cut`: what isn't drawn stays see-through. */
function drawing(w: number, h: number, seed: number, draw: (g: CanvasRenderingContext2D, p: Pen, w: number, h: number, rnd: () => number) => void, background?: string) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d")!;
  if (background) { g.fillStyle = background; g.fillRect(0, 0, w, h); }
  const rnd = random(seed);
  draw(g, pen(g, rnd, w / 1024), w, h, rnd);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The paper's own tooth: faint fibers and specks, so a flat fill still reads as paper. */
function paperTooth(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, strength = 1) {
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.07 * strength})` : `rgba(60,50,90,${0.035 * strength})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1);
  }
}

/* ---------- The room's pictures ---------- */

/** Pale wallpaper, a tiny pattern of dots and sparkles, a baseboard along the bottom. `spineLeft`: the spine is on the left. */
function wallPicture(p: Palette, w: number, h: number, seed: number, spineLeft: boolean, extras: (g: CanvasRenderingContext2D, pn: Pen, w: number, h: number, rnd: () => number) => void) {
  return drawing(w, h, seed, (g, pn, W, H, rnd) => {
    paperTooth(g, W, H, rnd);
    const step = 46 * pn.unit;
    for (let y = step * 0.6, row = 0; y < H * 0.9; y += step, row++) {
      for (let x = (row % 2) * step * 0.5 + step * 0.3; x < W; x += step) {
        if ((row + Math.round(x / step)) % 3 === 0) pn.sparkle(x, y, 5 * pn.unit, { fill: p.wallDot, stroke: false });
        else { g.fillStyle = p.wallDot; g.beginPath(); g.arc(x, y, 2.6 * pn.unit, 0, Math.PI * 2); g.fill(); }
      }
    }
    // The baseboard, and the corner line down the spine.
    const base = H * 0.93;
    pn.rect(-10, base, W + 20, H - base + 10, { fill: p.trim, width: 2.4 });
    pn.line([[0, base + (H - base) * 0.35], [W, base + (H - base) * 0.35]], { width: 1.2, alpha: 0.6 });
    const edge = spineLeft ? 3 * pn.unit : W - 3 * pn.unit;
    pn.line([[edge, 0], [edge, H]], { width: 2.2 });
    extras(g, pn, W, H, rnd);
  }, p.wall);
}

/** The window wall's paper layer: a window onto the sky (day with clouds, or night with the moon) and curtains. */
function windowLayer(p: Palette, w: number, h: number, seed: number, night: boolean) {
  return drawing(w, h, seed, (g, pn, W, H, rnd) => {
    const x0 = W * 0.27, x1 = W * 0.6, y0 = H * 0.17, y1 = H * 0.6;
    // The view: a sky, then the frame and its bars over it.
    const sky = g.createLinearGradient(0, y0, 0, y1);
    if (night) { sky.addColorStop(0, "#5e63c9"); sky.addColorStop(1, "#9a8fe0"); } else { sky.addColorStop(0, "#a9cdf3"); sky.addColorStop(1, "#d9ebfb"); }
    g.fillStyle = sky; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (night) {
      pn.ellipse(x0 + (x1 - x0) * 0.68, y0 + (y1 - y0) * 0.3, 26 * pn.unit, 26 * pn.unit, { fill: "#fbefb0", width: 2 });
      pn.ellipse(x0 + (x1 - x0) * 0.68 + 12 * pn.unit, y0 + (y1 - y0) * 0.3 - 7 * pn.unit, 22 * pn.unit, 22 * pn.unit, { fill: "#6c6fd0", stroke: false });
      for (let i = 0; i < 9; i++) pn.sparkle(x0 + (x1 - x0) * (0.1 + rnd() * 0.8), y0 + (y1 - y0) * (0.1 + rnd() * 0.75), (4 + rnd() * 5) * pn.unit, { fill: "#fdf3c4", width: 1.2 });
    } else {
      for (const [cx, cy, s] of [[0.3, 0.32, 1], [0.72, 0.58, 0.8]] as const) {
        const X = x0 + (x1 - x0) * cx, Y = y0 + (y1 - y0) * cy, r = 26 * pn.unit * s;
        pn.shape(pn.curve([[X - r * 2, Y + r * 0.6], [X - r * 1.6, Y - r * 0.2], [X - r * 0.6, Y - r * 0.6], [X + r * 0.3, Y - r * 1.1], [X + r * 1.3, Y - r * 0.4], [X + r * 2, Y + r * 0.6]], false, 8), { fill: "#ffffff", width: 1.8 });
      }
    }
    const bar = 9 * pn.unit;
    pn.rect(x0, y0, x1 - x0, y1 - y0, { fill: undefined, width: 3 });
    pn.rect(x0 - bar, y0 - bar, x1 - x0 + bar * 2, bar, { fill: p.trim, width: 2.4 });
    pn.rect(x0 - bar, y1, x1 - x0 + bar * 2, bar * 1.4, { fill: p.trim, width: 2.4 }); // the sill
    pn.rect(x0 - bar, y0, bar, y1 - y0, { fill: p.trim, width: 2.4 });
    pn.rect(x1, y0, bar, y1 - y0, { fill: p.trim, width: 2.4 });
    pn.rect((x0 + x1) / 2 - bar / 2, y0, bar, y1 - y0, { fill: p.trim, width: 2 });
    pn.rect(x0, (y0 + y1) / 2 - bar / 2, x1 - x0, bar, { fill: p.trim, width: 2 });
    // A little pot on the sill.
    const px = x0 + (x1 - x0) * 0.2, py = y1;
    for (const a of [-0.9, -0.3, 0.35, 0.9]) pn.shape(leafPts(pn, px + Math.sin(a) * 14 * pn.unit, py - 26 * pn.unit, 18 * pn.unit, 9 * pn.unit, -Math.PI / 2 + a), { fill: p.leaf, width: 1.8 });
    pn.shape([[px - 16 * pn.unit, py - 26 * pn.unit], [px + 16 * pn.unit, py - 26 * pn.unit], [px + 11 * pn.unit, py], [px - 11 * pn.unit, py]], { fill: p.pot, width: 2 });
    // Curtains: gathered at the rod, falling in soft folds, tied back.
    const rodY = y0 - bar * 2.4;
    for (const side of [-1, 1]) {
      const inner = side < 0 ? x0 + (x1 - x0) * 0.16 : x1 - (x1 - x0) * 0.16, outer = side < 0 ? x0 - 46 * pn.unit : x1 + 46 * pn.unit;
      const tieY = y0 + (y1 - y0) * 0.62, bottom = y1 + (H - y1) * 0.45;
      const pts: Pt[] = [
        [outer, rodY], [inner, rodY],
        ...pn.curve([[inner, rodY], [inner + side * -4 * pn.unit, y0 + (y1 - y0) * 0.3], [outer + side * 30 * pn.unit, tieY], [inner + (outer - inner) * 0.35, bottom - 6 * pn.unit], [inner + (outer - inner) * 0.2, bottom]], false, 8),
        [outer, bottom + 4 * pn.unit],
      ];
      pn.shape(pts, { fill: p.curtain, width: 2.6 });
      for (let k = 1; k <= 3; k++) {
        const fx = outer + (inner - outer) * (k / 4.5);
        pn.line(pn.curve([[fx, rodY + 6 * pn.unit], [fx + side * 3 * pn.unit, tieY - 30 * pn.unit], [fx - side * 6 * pn.unit, tieY + 4 * pn.unit], [fx - side * 2 * pn.unit, bottom - 4 * pn.unit]], false, 6), { width: 1.3, alpha: 0.7 });
      }
      pn.rect(Math.min(outer, outer + side * 40 * pn.unit) + (side < 0 ? 0 : -0), tieY - 5 * pn.unit, 40 * pn.unit, 10 * pn.unit, { fill: p.accent, width: 1.8 });
    }
    pn.line([[x0 - 70 * pn.unit, rodY], [x1 + 70 * pn.unit, rodY]], { width: 3.4 });
    for (const x of [x0 - 74 * pn.unit, x1 + 74 * pn.unit]) pn.ellipse(x, rodY, 7 * pn.unit, 7 * pn.unit, { fill: p.accent, width: 2 });
    // A heart garland strung along the top, pinned at each end.
    garland(pn, p, [[W * 0.05, H * 0.06], [W * 0.95, H * 0.07]], 0.05 * H, 9);
    // Two frames hung near the spine.
    frame(pn, p, W * 0.72, H * 0.24, 0.12 * W, 0.15 * H, "heart");
    frame(pn, p, W * 0.86, H * 0.44, 0.08 * W, 0.1 * H, "flower");
  });
}

/** The other wall's layer: a shelf with books and a trailing plant, a little gallery of frames, fairy lights. */
function shelfLayer(p: Palette, w: number, h: number, seed: number) {
  return drawing(w, h, seed, (g, pn, W, H, rnd) => {
    // Fairy lights draped across the top.
    const lights: Pt[] = pn.curve([[W * 0.02, H * 0.05], [W * 0.25, H * 0.14], [W * 0.5, H * 0.07], [W * 0.76, H * 0.15], [W * 0.98, H * 0.06]], false, 16);
    pn.line(lights, { width: 1.6 });
    lights.forEach(([x, y], i) => { if (i % 7 === 3) pn.ellipse(x, y + 9 * pn.unit, 6 * pn.unit, 8 * pn.unit, { fill: "#fbe7a4", width: 1.6 }); });
    // The gallery.
    frame(pn, p, W * 0.16, H * 0.3, 0.14 * W, 0.17 * H, "sun");
    frame(pn, p, W * 0.33, H * 0.27, 0.09 * W, 0.11 * H, "heart");
    frame(pn, p, W * 0.33, H * 0.42, 0.09 * W, 0.08 * H, "lines");
    // The shelf, its brackets, books leaning, a jar and a trailing plant.
    const sx0 = W * 0.48, sx1 = W * 0.86, sy = H * 0.42, th = 12 * pn.unit;
    let x = sx0 + 14 * pn.unit;
    const colors = [p.curtain, p.rug, p.accent, "#c9d8f6", p.leaf, p.rugEdge];
    for (let i = 0; i < 6; i++) {
      const bw = (16 + rnd() * 12) * pn.unit, bh = (60 + rnd() * 34) * pn.unit, lean = i === 5 ? 0.25 : 0;
      const pts: Pt[] = [[x, sy], [x + bw, sy], [x + bw + Math.sin(lean) * bh, sy - Math.cos(lean) * bh], [x + Math.sin(lean) * bh, sy - Math.cos(lean) * bh]];
      pn.shape(pts, { fill: colors[i % colors.length], width: 2 });
      pn.line([[x + 4 * pn.unit, sy - bh * 0.25], [x + bw - 4 * pn.unit, sy - bh * 0.25]], { width: 1.2 });
      x += bw + 2 * pn.unit;
    }
    // A jar with a candle.
    const jx = sx1 - 70 * pn.unit;
    pn.rect(jx, sy - 44 * pn.unit, 34 * pn.unit, 44 * pn.unit, { fill: "#f3f0fa", width: 2 });
    pn.line([[jx + 17 * pn.unit, sy - 44 * pn.unit], [jx + 17 * pn.unit, sy - 54 * pn.unit]], { width: 1.6 });
    pn.shape([[jx + 17 * pn.unit, sy - 70 * pn.unit], [jx + 24 * pn.unit, sy - 58 * pn.unit], [jx + 17 * pn.unit, sy - 52 * pn.unit], [jx + 10 * pn.unit, sy - 58 * pn.unit]], { fill: "#fbd78a", width: 1.6 });
    // The trailing plant at the end of the shelf, its vine falling past the shelf.
    const tx = sx1 - 18 * pn.unit;
    pn.shape([[tx - 22 * pn.unit, sy - 38 * pn.unit], [tx + 22 * pn.unit, sy - 38 * pn.unit], [tx + 15 * pn.unit, sy], [tx - 15 * pn.unit, sy]], { fill: p.pot, width: 2 });
    const vine = pn.curve([[tx + 10 * pn.unit, sy - 30 * pn.unit], [tx + 34 * pn.unit, sy + 30 * pn.unit], [tx + 18 * pn.unit, sy + 110 * pn.unit], [tx + 36 * pn.unit, sy + 190 * pn.unit]], false, 12);
    pn.line(vine, { width: 1.6 });
    vine.forEach(([vx, vy], i) => { if (i % 5 === 2) pn.shape(leafPts(pn, vx + (i % 10 < 5 ? -9 : 9) * pn.unit, vy, 13 * pn.unit, 7 * pn.unit, i % 10 < 5 ? Math.PI * 0.85 : Math.PI * 0.15), { fill: p.leaf, width: 1.5 }); });
    for (const a of [-1.1, -0.5, 0.1, 0.7]) pn.shape(leafPts(pn, tx + Math.sin(a) * 18 * pn.unit, sy - 54 * pn.unit + Math.abs(a) * 8 * pn.unit, 20 * pn.unit, 10 * pn.unit, -Math.PI / 2 + a), { fill: p.leaf, width: 1.7 });
    pn.rect(sx0, sy, sx1 - sx0, th, { fill: p.floor, width: 2.4 });
    for (const bx of [sx0 + 30 * pn.unit, sx1 - 30 * pn.unit]) pn.shape([[bx - 4 * pn.unit, sy + th], [bx + 4 * pn.unit, sy + th], [bx + 4 * pn.unit, sy + th + 26 * pn.unit]], { fill: p.trim, width: 1.8 });
    // A wall clock lower down, and a small heart garland near the spine.
    const cx = W * 0.63, cy = H * 0.62, r = 34 * pn.unit;
    pn.ellipse(cx, cy, r, r, { fill: "#fdfbf6", width: 2.6 });
    pn.line([[cx, cy], [cx, cy - r * 0.62]], { width: 2.2 }); pn.line([[cx, cy], [cx + r * 0.45, cy + r * 0.12]], { width: 2.2 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pn.line([[cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8], [cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9]], { width: 1.2 }); }
    garland(pn, p, [[W * 0.04, H * 0.2], [W * 0.42, H * 0.19]], 0.04 * H, 5);
  });
}

function leafPts(pn: Pen, x: number, y: number, len: number, wid: number, angle: number): Pt[] {
  const c = Math.cos(angle), s = Math.sin(angle), pts: Pt[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, a = t * Math.PI * 2, along = (1 - Math.cos(a)) / 2 * len, across = Math.sin(a) * wid * Math.sin(Math.PI * along / len) ** 0.6;
    pts.push([x + c * along - s * across, y + s * along + c * across]);
  }
  return pts;
}

function frame(pn: Pen, p: Palette, x: number, y: number, w: number, h: number, art: "heart" | "flower" | "sun" | "lines") {
  const m = Math.min(w, h) * 0.12;
  pn.rect(x - w / 2, y - h / 2, w, h, { fill: p.trim, width: 2.4 });
  pn.rect(x - w / 2 + m, y - h / 2 + m, w - m * 2, h - m * 2, { fill: "#fffdf8", width: 1.6 });
  pn.line([[x - w * 0.18, y - h / 2], [x, y - h / 2 - m * 2.2], [x + w * 0.18, y - h / 2]], { width: 1.2 });
  const r = Math.min(w, h) * 0.24;
  if (art === "heart") pn.heart(x, y + r * 0.1, r, { fill: p.rugEdge, width: 1.8 });
  else if (art === "sun") {
    pn.ellipse(x, y, r * 0.6, r * 0.6, { fill: p.accent, width: 1.8 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pn.line([[x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85], [x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2]], { width: 1.6 }); }
  } else if (art === "flower") {
    pn.line([[x, y + r * 1.3], [x, y]], { width: 1.6 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; pn.ellipse(x + Math.cos(a) * r * 0.45, y - r * 0.2 + Math.sin(a) * r * 0.45, r * 0.32, r * 0.32, { fill: p.curtain, width: 1.4 }); }
    pn.ellipse(x, y - r * 0.2, r * 0.25, r * 0.25, { fill: p.accent, width: 1.4 });
  } else for (let i = 0; i < 3; i++) pn.line([[x - w * 0.25, y - h * 0.12 + i * h * 0.12], [x + w * 0.25 - i * w * 0.08, y - h * 0.12 + i * h * 0.12]], { width: 1.4 });
}

/** A string sagging between two pins, little paper hearts and pennants hung along it. */
function garland(pn: Pen, p: Palette, [a, b]: [Pt, Pt], sag: number, count: number) {
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * sag]); }
  pn.line(pts, { width: 1.5 });
  const colors = [p.curtain, p.accent, p.rugEdge, p.leaf];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * sag;
    const r = 13 * pn.unit;
    if (i % 2) pn.heart(x, y + r * 0.95, r, { fill: colors[i % colors.length], width: 1.6 });
    else pn.shape([[x - r * 0.8, y], [x + r * 0.8, y], [x, y + r * 2]], { fill: colors[(i + 1) % colors.length], width: 1.6 });
  }
  for (const [x, y] of [a, b]) pn.ellipse(x, y, 5 * pn.unit, 5 * pn.unit, { fill: p.rugEdge, width: 1.4 });
}

/** The floor: pale planks in ink, a rug in the middle where the flowers stand. Canvas: spine top-left, front bottom-right. */
function floorPicture(p: Palette, size: number, seed: number) {
  return drawing(size, size, seed, (g, pn, S, _H, rnd) => {
    paperTooth(g, S, S, rnd);
    const rows = 9, h = S / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * h;
      g.fillStyle = r % 2 ? "rgba(255,255,255,0.12)" : "rgba(120,80,40,0.04)"; g.fillRect(0, y, S, h);
      pn.line([[0, y], [S, y]], { width: 1.8, alpha: 0.85 });
      let x = (r % 3) * S * 0.13 + rnd() * S * 0.08;
      while (x < S) { pn.line([[x, y], [x, y + h]], { width: 1.5, alpha: 0.8 }); x += S * (0.3 + rnd() * 0.18); }
      for (let k = 0; k < 4; k++) { const gx = rnd() * S, gy = y + h * (0.25 + rnd() * 0.5); pn.line([[gx, gy], [gx + S * (0.04 + rnd() * 0.06), gy + (rnd() - 0.5) * 4 * pn.unit]], { width: 1, alpha: 0.35 }); }
    }
    // The rug, its border stripes, a pattern of hearts, fringe at the ends.
    const x0 = S * 0.16, x1 = S * 0.84, y0 = S * 0.2, y1 = S * 0.8;
    pn.rect(x0, y0, x1 - x0, y1 - y0, { fill: p.rug, width: 2.8 });
    pn.rect(x0 + S * 0.03, y0 + S * 0.03, x1 - x0 - S * 0.06, y1 - y0 - S * 0.06, { fill: undefined, stroke: p.rugEdge, width: 5 });
    pn.rect(x0 + S * 0.05, y0 + S * 0.05, x1 - x0 - S * 0.1, y1 - y0 - S * 0.1, { fill: undefined, width: 1.4 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const cx = x0 + (x1 - x0) * (0.2 + i * 0.2), cy = y0 + (y1 - y0) * (0.2 + j * 0.2);
      if ((i + j) % 2) pn.heart(cx, cy, 12 * pn.unit, { fill: p.rugEdge, width: 1.4 });
      else pn.sparkle(cx, cy, 9 * pn.unit, { fill: "#fff6f8", width: 1.2 });
    }
    for (let k = 0; k <= 16; k++) {
      const y = y0 + (y1 - y0) * (k / 16);
      pn.line([[x0, y], [x0 - S * 0.025, y + 2 * pn.unit]], { width: 1.3 });
      pn.line([[x1, y], [x1 + S * 0.025, y + 2 * pn.unit]], { width: 1.3 });
    }
  }, p.floor);
}

/** The other pages' pictures (other rooms of the book, glimpsed as its leaves fan out): drawn lighter, hatched. */
function pagePicture(w: number, h: number, seed: number, variant: number) {
  return drawing(w, h, seed, (g, pn, W, H, rnd) => {
    paperTooth(g, W, H, rnd, 1.4);
    const soft = { width: 1.6, alpha: 0.55 };
    pn.rect(W * 0.03, H * 0.04, W * 0.94, H * 0.92, { ...soft, fill: undefined });
    if (variant % 3 === 0) {
      // Tiles and an arch.
      for (let i = 1; i < 8; i++) pn.line([[W * 0.03 + i * W * 0.117, H * 0.62], [W * 0.03 + i * W * 0.117, H * 0.96]], soft);
      for (let j = 1; j < 3; j++) pn.line([[W * 0.03, H * 0.62 + j * H * 0.11], [W * 0.97, H * 0.62 + j * H * 0.11]], soft);
      pn.line([[W * 0.03, H * 0.62], [W * 0.97, H * 0.62]], soft);
      const ax = W * 0.55, aw = W * 0.18;
      pn.shape([[ax - aw, H * 0.6], ...pn.curve([[ax - aw, H * 0.3], [ax, H * 0.14], [ax + aw, H * 0.3]], false, 10), [ax + aw, H * 0.6]], { ...soft, close: false });
      pn.hatch([[ax - aw, H * 0.3], [ax + aw, H * 0.3], [ax + aw, H * 0.6], [ax - aw, H * 0.6]], 9 * pn.unit, 0.8, { alpha: 0.35 });
    } else if (variant % 3 === 1) {
      // Wainscoting, hatched, and a door.
      pn.hatch([[W * 0.03, H * 0.58], [W * 0.97, H * 0.58], [W * 0.97, H * 0.96], [W * 0.03, H * 0.96]], 8 * pn.unit, -0.7, { alpha: 0.3 });
      pn.line([[W * 0.03, H * 0.58], [W * 0.97, H * 0.58]], soft);
      pn.rect(W * 0.18, H * 0.22, W * 0.22, H * 0.74, { ...soft, fill: "#f4f2ee" });
      pn.ellipse(W * 0.36, H * 0.6, 5 * pn.unit, 5 * pn.unit, soft);
      for (let i = 0; i < 3; i++) pn.rect(W * (0.55 + i * 0.12), H * 0.3, W * 0.08, H * 0.1, soft);
    } else {
      // A starry hatched sky over rooftops.
      pn.hatch([[W * 0.03, H * 0.04], [W * 0.97, H * 0.04], [W * 0.97, H * 0.55], [W * 0.03, H * 0.55]], 6 * pn.unit, 0, { alpha: 0.28 });
      for (let i = 0; i < 10; i++) pn.sparkle(W * (0.08 + rnd() * 0.84), H * (0.08 + rnd() * 0.4), (5 + rnd() * 6) * pn.unit, { fill: "#f4f2ee", ...soft });
      const roofs: Pt[] = [[W * 0.03, H * 0.7]];
      for (let x = 0.03; x < 0.97; x += 0.12) roofs.push([W * (x + 0.06), H * (0.52 + rnd() * 0.1)], [W * (x + 0.12), H * 0.7]);
      pn.line(roofs, soft);
    }
  }, "#f3f1ec");
}

/** The book's cloth cover, outside: a fine weave with a drawn frame and a heart, in pale gold. */
function coverPicture(w: number, h: number, seed: number, cloth: string) {
  return drawing(w, h, seed, (g, pn, W, H, rnd) => {
    for (let i = 0; i < W; i += 3) { g.fillStyle = `rgba(255,255,255,${0.025 + rnd() * 0.03})`; g.fillRect(i, 0, 1, H); }
    for (let j = 0; j < H; j += 3) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.03})`; g.fillRect(0, j, W, 1); }
    const gold = "#fff3c4";
    pn.rect(W * 0.08, H * 0.08, W * 0.84, H * 0.84, { stroke: gold, width: 2.4 });
    pn.rect(W * 0.1, H * 0.1, W * 0.8, H * 0.8, { stroke: gold, width: 1.2 });
    pn.heart(W * 0.5, H * 0.48, Math.min(W, H) * 0.16, { fill: "#f6c3cf", stroke: gold, width: 3 });
    for (const [x, y, r] of [[0.28, 0.3, 14], [0.73, 0.33, 10], [0.7, 0.68, 13], [0.3, 0.66, 9]] as const) pn.sparkle(W * x, H * y, r * pn.unit, { fill: gold, stroke: false });
  }, cloth);
}

/** The endpapers inside the covers: little hearts on pink. */
function endpaper(w: number, h: number, seed: number, p: Palette) {
  return drawing(w, h, seed, (_g, pn, W, H) => {
    const step = 60 * pn.unit;
    for (let y = step / 2, r = 0; y < H; y += step, r++) for (let x = (r % 2) * step / 2 + step / 4; x < W; x += step) pn.heart(x, y, 9 * pn.unit, { fill: p.rugEdge, width: 1.2 });
  }, p.rug);
}

/** A paper cut-out standing on the floor: a potted plant, or a floor lamp. Drawn on a see-through sheet. */
function cutoutPicture(kind: "plant" | "lamp", p: Palette, seed: number) {
  const [w, h] = kind === "plant" ? [512, 640] : [256, 768];
  return drawing(w, h, seed, (_g, pn, W, H, rnd) => {
    if (kind === "plant") {
      const cx = W / 2, potTop = H * 0.68;
      // Big leaves on stems, fanning up and out, monstera-like: a midrib and a few splits in each.
      const leaves = [-1.05, -0.62, -0.2, 0.22, 0.64, 1.05];
      leaves.forEach((a, i) => {
        const len = H * (0.26 + rnd() * 0.08), sx = cx + a * W * 0.04, tipX = cx + Math.sin(a) * len * 0.9, tipY = potTop - Math.cos(a) * len;
        pn.line(pn.curve([[sx, potTop], [cx + Math.sin(a) * len * 0.45, potTop - Math.cos(a) * len * 0.6], [tipX, tipY]], false, 8), { width: 3 });
        const leafLen = H * (0.24 + (i % 2) * 0.04), leafWid = leafLen * 0.42, ang = -Math.PI / 2 + a * 1.1;
        pn.shape(leafPts(pn, tipX, tipY, leafLen, leafWid, ang), { fill: p.leaf, width: 4 });
        const ex = tipX + Math.cos(ang) * leafLen * 0.92, ey = tipY + Math.sin(ang) * leafLen * 0.92;
        pn.line([[tipX, tipY], [ex, ey]], { width: 2.2 });
        for (const t of [0.3, 0.52, 0.72]) {
          const bx = tipX + (ex - tipX) * t, by = tipY + (ey - tipY) * t, reach = leafWid * 0.75 * Math.sin(Math.PI * t);
          for (const side of [-1, 1]) pn.line([[bx, by], [bx - Math.sin(ang) * side * reach + Math.cos(ang) * reach * 0.3, by + Math.cos(ang) * side * reach + Math.sin(ang) * reach * 0.3]], { width: 1.8, alpha: 0.85 });
        }
      });
      pn.shape([[cx - W * 0.26, potTop], [cx + W * 0.26, potTop], [cx + W * 0.19, H * 0.985], [cx - W * 0.19, H * 0.985]], { fill: p.pot, width: 4.5 });
      pn.rect(cx - W * 0.29, potTop - H * 0.04, W * 0.58, H * 0.055, { fill: p.pot, width: 4 });
      pn.line([[cx - W * 0.22, H * 0.82], [cx + W * 0.22, H * 0.82]], { width: 2.2, alpha: 0.7 });
      for (let k = 0; k < 4; k++) pn.heart(cx - W * 0.12 + k * W * 0.08, H * 0.9, W * 0.022, { fill: p.rugEdge, width: 1.6 });
    } else {
      const cx = W / 2;
      pn.shape([[cx - W * 0.44, H * 0.22], [cx + W * 0.44, H * 0.22], [cx + W * 0.3, H * 0.02], [cx - W * 0.3, H * 0.02]], { fill: p.shade, width: 5 });
      for (let i = 1; i < 4; i++) pn.line([[cx - W * 0.3 + i * W * 0.15, H * 0.03], [cx - W * 0.44 + i * W * 0.22, H * 0.215]], { width: 2, alpha: 0.6 });
      pn.rect(cx - W * 0.045, H * 0.22, W * 0.09, H * 0.72, { fill: "#f6f3ee", width: 4 });
      pn.shape([[cx - W * 0.34, H * 0.99], [cx + W * 0.34, H * 0.99], [cx + W * 0.22, H * 0.935], [cx - W * 0.22, H * 0.935]], { fill: p.accent, width: 4.5 });
      pn.line([[cx + W * 0.16, H * 0.22], [cx + W * 0.16, H * 0.3]], { width: 2.6 });
      pn.ellipse(cx + W * 0.16, H * 0.31, W * 0.035, W * 0.035, { fill: p.accent, width: 2.4 });
    }
  });
}

/* ---------- Geometry ---------- */

/**
 * One face of a leaf, in the leaf's own space (spine along y at x = 0, the leaf out along +x, `side` the way it faces
 * along z). `curl` bows a loose page a little; `flipU` runs the picture from the outer edge to the spine.
 */
function leafFace(L: number, H: number, side: 1 | -1, offset: number, curl: number, flipU: boolean) {
  const nx = 18, pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= 1; j++) for (let i = 0; i <= nx; i++) {
    const t = i / nx;
    pos.push(t * L, j * H, side * offset + curl * Math.sin(Math.PI * t * 0.9) * t);
    uv.push(flipU ? 1 - t : t, j);
  }
  for (let i = 0; i < nx; i++) {
    const a = i, b = i + 1, c = i + nx + 1, d = i + nx + 2;
    if (side > 0) index.push(a, b, d, a, d, c); else index.push(a, d, b, a, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function paperMaterial(map: THREE.Texture, o: { cut?: boolean; side?: THREE.Side } = {}) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0, side: o.side ?? THREE.FrontSide, ...(o.cut ? { alphaTest: 0.5 } : {}) });
  // (A cut-out's ink follows its drawing: see the ink pass.)
  if (o.cut) material.userData.cutout = true;
  return material;
}

/* ---------- The book ---------- */

type Leaf = { pivot: THREE.Group; open: number; stack: number };

/**
 * Builds the book round a scene that reaches `reach` from the middle of its floor (a disc), with things standing on the
 * floor at `around` (kept clear of the cut-outs), its flowers `top` tall.
 */
export function popupBook(o: { reach: number; top: number; around: { x: number; z: number; r: number }[]; seed: number; night: boolean; lite?: boolean; toon?: boolean; nature?: NatureKind; sky?: NatureSky; rooms?: number }): PopupBook {
  const rnd = random(o.seed * 7 + 11);
  const p = PALETTES[o.seed % PALETTES.length];
  // The toon room (`toon`): the same book, its room built from real 3D furniture in mesh toon (see toon-room.ts), a
  // little larger to make room for the bed and the desk.
  const rp = ROOM_PALETTES[o.seed % ROOM_PALETTES.length];
  const nature = o.nature;
  const toon = !!o.toon && !nature;
  // The room: a square floor turned corner-on to the viewer, the spine at its back corner. D: from the middle of the
  // floor to each corner; L: each wall's length.
  // (The toon room's furniture is sized to the flowers' height, and the room grows to hold it.)
  const fit = THREE.MathUtils.clamp(o.top / 2.4, 1, 1.45);
  const D = Math.max(2.3, o.reach * Math.SQRT2 + 0.35) + (toon ? 1.45 * fit : nature ? 0.8 : 0), L = D * Math.SQRT2, H = Math.max(L * 0.64, o.top * 1.12 + 0.2);
  const res = o.lite ? 768 : 1024, tall = Math.round((res * H) / L);
  const group = new THREE.Group();
  const book = new THREE.Group(); // the whole book, which moves from its closed place to its open one
  group.add(book);
  // Soft book cloth: periwinkle, rose or sage.
  const cloth = toon ? rp.cloth : nature ? "#7fa58c" : ["#8a98e6", "#e58fa6", "#93c6aa"][o.seed % 3];
  // The nature room: its two walls one landscape painted across the corner, its floor painted grass (nature-book.ts).
  const scenery = nature ? natureTextures(nature, o.sky ?? (o.night ? "night" : "day"), res, tall, o.seed) : null;
  const plainPage = nature ? new THREE.MeshStandardMaterial({ color: "#eef1ea", roughness: 0.95 }) : null;

  // The rooms round the spine (`rooms`, 1 to 4), a quarter turn each: room 0 faces the viewer, the others follow round to
  // its right (+x), then behind. A wall stands between each two, at -45° + 90°·j from the viewer's way (0). Whatever of
  // the round isn't room holds the covers, a few loose pages fanned between them; with four rooms the book opens all the
  // way round and its covers meet, each the wall of the room beside it.
  const N = THREE.MathUtils.clamp(Math.round(o.rooms ?? 1), 1, 4);
  const wallAngles = Array.from({ length: N + 1 }, (_, j) => -45 + 90 * j);
  const loose = N === 4 ? 0 : N === 3 ? 1 : 2;
  let degrees: number[];
  if (N === 4) degrees = wallAngles;
  else {
    const gap = 360 - 90 * N, mid = wallAngles[N] + gap / 2, cover = Math.min(14, gap * 0.08), step = Math.min(20, (gap / 2 - cover) / (loose + 1));
    const front = mid + cover - 360, back = mid - cover;
    degrees = [front, ...Array.from({ length: loose }, (_, i) => front + step * (i + 1)), ...wallAngles, ...Array.from({ length: loose }, (_, i) => back - step * (loose - i)), back];
  }
  // The leaves, from the front cover (0) round to the back cover. Open, each points out from the spine at its angle.
  const M = degrees.length;
  const wallLeaf = wallAngles.map((_, j) => (N === 4 ? j : 1 + loose + j));
  const opens = degrees.map((a, k) => THREE.MathUtils.degToRad(a) + (wallLeaf.includes(k) ? 0 : (rnd() - 0.5) * 0.1));
  /** The rooms a leaf is a wall of: the one on its lower side sees its +z face (its right wall), the other its -z face. */
  const roomsOf = (k: number) => {
    const j = wallLeaf.indexOf(k);
    const out: { room: number; side: 1 | -1 }[] = [];
    if (j > 0) out.push({ room: j - 1, side: 1 });
    if (j >= 0 && j < N) out.push({ room: j, side: -1 });
    return out;
  };
  // Room 0 is drawn as it always was; the others each in a palette of their own, a little lighter on the page.
  const lowRes = o.lite ? 512 : 768, lowTall = Math.round((lowRes * H) / L);
  // (In a painted landscape the other rooms open onto a plain meadow under the same sky: no second waterfall or pond.)
  const meadow = scenery && N > 1 ? natureTextures("meadow", o.sky ?? (o.night ? "night" : "day"), lowRes, lowTall, o.seed + 101) : null;
  const lookOf = (r: number) => r === 0 ? { p, rp, res, tall, seed: o.seed } : { p: PALETTES[(o.seed + r) % PALETTES.length], rp: ROOM_PALETTES[(o.seed + r) % ROOM_PALETTES.length], res: lowRes, tall: lowTall, seed: o.seed + r * 101 };
  const floorMaps: THREE.Texture[] = [];
  const floorOf = (r: number) => {
    if (floorMaps[r]) return floorMaps[r];
    const look = lookOf(r);
    const map = scenery ? (r && meadow ? meadow.floor : scenery.floor) : toon ? roomFloorMap(look.rp, look.res, look.seed + 3) : floorPicture(look.p, look.res, look.seed + 3);
    if (toon) map.repeat.set(1, 1);
    return (floorMaps[r] = map);
  };
  const roomWall = (r: number, left: boolean) => {
    const look = lookOf(r);
    if (scenery) { const land = r && meadow ? meadow : scenery; return paperMaterial(left ? land.left : land.right); }
    if (toon) return toonPaint(look.rp.wall);
    return paperMaterial(wallPicture(look.p, look.res, look.tall, look.seed + (left ? 15 : 20), !left, () => {}));
  };
  const pageTex = toon || nature ? [] : [0, 1, 2].map(v => pagePicture(512, Math.round((512 * H) / L), o.seed + v * 17, v + o.seed));
  const pagePaint = toon ? [toonPaint("#fbf5ec"), toonPaint(rp.rugEdge), toonPaint(rp.wall)] : [];
  /** The toon room's 3D pieces on its walls, popped out as the book opens. */
  const wallBits: THREE.Object3D[] = [];
  const leaves: Leaf[] = [];
  const thick = (k: number) => (k === 0 || k === M - 1 ? 0.05 : 0.012);
  let stack = 0;
  for (let k = 0; k < M; k++) { stack += thick(k) / 2 + (k ? thick(k - 1) / 2 + 0.006 : 0); leaves.push({ pivot: new THREE.Group(), open: opens[k], stack }); }
  const middle = stack / 2;
  leaves.forEach(l => { l.stack = middle - l.stack; }); // front cover (+z) to back
  const wallLayers: { mesh: THREE.Mesh; side: 1 | -1; base: number }[] = [];
  const floors: { fold: THREE.Group; side: 1 | -1 }[] = [];
  const slabs: { slab: THREE.Group; shift: number }[] = [];

  leaves.forEach((leaf, k) => {
    book.add(leaf.pivot);
    const cover = k === 0 || k === M - 1, walls = roomsOf(k);
    // (All the way round, the two covers meet back to back: each stands to its own room's side of the seam as it opens.)
    const sheet = cover && N === 4 ? new THREE.Group() : leaf.pivot;
    if (sheet !== leaf.pivot) { leaf.pivot.add(sheet); slabs.push({ slab: sheet, shift: (k === 0 ? -1 : 1) * thick(k) / 2 }); }
    if (cover) {
      // A cover: a stiff board in book cloth, a little bigger than the pages, the endpaper inside.
      const outside = toon ? toonPaint(cloth) : paperMaterial(coverPicture(512, Math.round((512 * H) / L), o.seed + k, cloth));
      const inside = toon ? toonPaint(rp.rugEdge) : paperMaterial(endpaper(512, Math.round((512 * H) / L), o.seed + k * 3, p));
      const edge = toon ? toonPaint(cloth) : new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.9 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(L + 0.08, H + 0.1, thick(k)), k === 0 ? [edge, edge, edge, edge, outside, inside] : [edge, edge, edge, edge, inside, outside]);
      board.position.set((L + 0.08) / 2, (H + 0.1) / 2 - 0.05, 0);
      board.castShadow = board.receiveShadow = true;
      sheet.add(board);
      if (toon && k === 0 && N < 4) {
        // A puffy heart on the front cover.
        const heart = coverHeart(Math.min(L, H) * 0.12, rp.rug);
        heart.position.set(L * 0.5, H * 0.52, thick(k) / 2 + 0.005);
        leaf.pivot.add(heart);
      }
    } else {
      // A loose page bows a little away from the rooms (both its faces together); a wall stands straight.
      const curl = walls.length ? 0 : (k < wallLeaf[0] ? 1 : -1) * 0.12 * (1 + rnd());
      for (const side of [1, -1] as const) {
        if (walls.some(w => w.side === side)) continue; // (a room's wall: drawn below)
        const material = scenery ? plainPage! : toon ? pagePaint[(k + (side > 0 ? 0 : 1)) % pagePaint.length] : paperMaterial(pageTex[(k + (side > 0 ? 0 : 1)) % pageTex.length]);
        const face = new THREE.Mesh(leafFace(L, H, side, 0.004, curl, false), material);
        face.castShadow = face.receiveShadow = true;
        leaf.pivot.add(face);
      }
    }
    // The room faces: each room's left wall is a leaf's -z face, its right wall the next leaf's +z face. (On a cover, the
    // room's paper is laid over the endpaper.)
    for (const { room, side } of walls) {
      const left = side === -1, look = lookOf(room), lift = cover ? thick(k) / 2 + 0.003 : 0.004;
      const face = new THREE.Mesh(leafFace(L, H, side, lift, 0, left), roomWall(room, left));
      face.castShadow = face.receiveShadow = true;
      sheet.add(face);
      if (nature) {
        // (The painting is the whole wall: nothing stands off it.)
      } else if (toon) {
        // The toon room's walls: a real window with curtains, a shelf of books, frames, a clock (built facing +z,
        // turned to face the room).
        const bits = wallDetails(left ? "window" : "shelf", L, H, look.rp, o.night, look.seed + (left ? 3 : 4));
        bits.scale.z = side;
        bits.position.z = side * (lift - 0.004);
        if (left) { bits.scale.x = -1; bits.position.x = L; } // (the window wall reads from its outer edge)
        sheet.add(bits);
        wallBits.push(bits);
      } else {
        // Its paper layer, standing off the wall a little: the window and curtains, or the shelf and frames.
        const layerMap = left ? windowLayer(look.p, look.res, look.tall, look.seed + 41, o.night) : shelfLayer(look.p, look.res, look.tall, look.seed + 43);
        const layer = new THREE.Mesh(leafFace(L, H, side, 0, 0, left), paperMaterial(layerMap, { cut: true, side: THREE.DoubleSide }));
        layer.castShadow = true; layer.receiveShadow = true;
        sheet.add(layer);
        wallLayers.push({ mesh: layer, side, base: lift - 0.004 });
      }
      // Half the room's floor, folded against this wall while the book is shut: it unfolds flat as the walls swing apart.
      const fold = new THREE.Group();
      const tri = new THREE.BufferGeometry();
      const y = 0.008, floorMap = floorOf(room);
      if (side < 0) {
        tri.setAttribute("position", new THREE.Float32BufferAttribute([0, y, 0, L, y, 0, L, y, -L], 3));
        tri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0], 2));
      } else {
        tri.setAttribute("position", new THREE.Float32BufferAttribute([0, y, 0, L, y, L, L, y, 0], 3));
        tri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 0, 1, 1], 2));
      }
      tri.computeVertexNormals();
      const floorMesh = new THREE.Mesh(tri, toon ? toonPaint("#ffffff", { map: floorMap }) : paperMaterial(floorMap));
      floorMesh.receiveShadow = true;
      fold.add(floorMesh);
      sheet.add(fold);
      floors.push({ fold, side });
    }
  });

  // The spine: a rounded back of book cloth at the back corner.
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, H + 0.1, 16, 1, false, 0, Math.PI * 2), new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.9 }));
  spine.position.y = (H + 0.1) / 2 - 0.05;
  book.add(spine);

  // Paper cut-outs folding up off the floor, by the walls, clear of whatever stands there: a potted plant, a lamp.
  // (In the toon room, real furniture instead, growing up out of the floor: `grow`.)
  const cutouts: { pivot: THREE.Group; at: number; grow?: boolean }[] = [];
  const along = (wall: "left" | "right", f: number, d: number) => {
    // f: how far from the spine along the wall (0–1); d: how far out from the wall into the room.
    const s = wall === "left" ? -1 : 1;
    return new THREE.Vector3(s * (f * D) - s * d / Math.SQRT2 * 1, 0, -D + f * D + d / Math.SQRT2);
  };
  const clear = (v: THREE.Vector3, r: number) => o.around.every(a => Math.hypot(v.x - a.x, v.z - a.z) >= a.r + r + 0.08);
  const pieces: { kind: "plant" | "lamp"; size: [number, number]; spots: [("left" | "right"), number, number][] }[] = [
    { kind: "plant", size: [0.95, 1.2], spots: [["left", 0.62, 0.45], ["left", 0.45, 0.4], ["right", 0.62, 0.45], ["left", 0.78, 0.45]] },
    { kind: "lamp", size: [0.5, 1.5], spots: [["right", 0.38, 0.4], ["right", 0.6, 0.38], ["left", 0.3, 0.4], ["right", 0.8, 0.4]] },
  ];
  const taken: { x: number; z: number; r: number }[] = [];
  if (toon) {
    // Against a wall, its back to it, facing into the room: the bed and the desk. Standing free: the plant and the lamp.
    // Each in the first place along its walls that's clear of the flowers, the gifts and the pieces already placed.
    const set: { kind: "bed" | "desk" | "plant" | "lamp"; spots: [("left" | "right"), number][] }[] = [
      { kind: "bed", spots: [["left", 0.4], ["left", 0.3], ["left", 0.52], ["right", 0.4], ["left", 0.64], ["right", 0.3], ["right", 0.55], ["left", 0.22]] },
      { kind: "desk", spots: [["right", 0.42], ["right", 0.3], ["right", 0.58], ["left", 0.42], ["right", 0.72], ["left", 0.62]] },
      { kind: "plant", spots: [["left", 0.1], ["right", 0.1], ["left", 0.82], ["right", 0.82], ["left", 0.2], ["right", 0.2]] },
      { kind: "lamp", spots: [["right", 0.86], ["left", 0.86], ["right", 0.16], ["left", 0.16], ["right", 0.7], ["left", 0.7]] },
    ];
    for (const item of set) {
      const piece = furniture(item.kind, rp, o.seed + item.kind.length * 7);
      piece.object.scale.setScalar(fit);
      piece.r *= fit;
      const back = (item.kind === "bed" ? 0.93 : item.kind === "desk" ? 0.34 : piece.r / fit + 0.04) * fit;
      const reach = (item.kind === "desk" ? 0.36 : 0) * fit; // (the desk's chair sits out in front of it)
      let spot: { w: "left" | "right"; f: number; v: THREE.Vector3 } | undefined;
      for (const [w, f] of item.spots) {
        const v = along(w, f, back + reach);
        if (clear(v, piece.r) && taken.every(t => Math.hypot(v.x - t.x, v.z - t.z) > t.r + piece.r)) { spot = { w, f, v }; break; }
      }
      if (!spot) continue;
      taken.push({ x: spot.v.x, z: spot.v.z, r: piece.r });
      const pivot = new THREE.Group();
      pivot.position.copy(along(spot.w, spot.f, back)).setY(0.02);
      pivot.rotation.y = spot.w === "left" ? Math.PI / 4 : -Math.PI / 4;
      const grow = new THREE.Group();
      grow.add(piece.object);
      pivot.add(grow);
      group.add(pivot);
      cutouts.push({ pivot: grow, at: 1.2 + cutouts.length * 0.12, grow: true });
    }
    // The rug under the flowers.
    const rug = roomRug(THREE.MathUtils.clamp((o.around[0]?.r ?? 1) * 0.95, 0.9, D * 0.42), rp);
    const rugPivot = new THREE.Group();
    rugPivot.add(rug);
    group.add(rugPivot);
    cutouts.push({ pivot: rugPivot, at: 1.05, grow: true });
  }
  if (nature) {
    // A few low-poly pines and mossy rocks by the walls, where there's room clear of the flowers' own ground.
    const set: { kind: "pine" | "rock"; spots: [("left" | "right"), number][] }[] = [
      { kind: "pine", spots: [["left", 0.18], ["left", 0.32], ["right", 0.15], ["left", 0.78]] },
      { kind: "pine", spots: [["left", 0.48], ["right", 0.3], ["left", 0.64], ["right", 0.82]] },
      { kind: "rock", spots: [["right", 0.62], ["left", 0.9], ["right", 0.45], ["right", 0.88]] },
      { kind: "rock", spots: [["left", 0.6], ["right", 0.75], ["left", 0.4]] },
    ];
    set.forEach((item, i) => {
      const piece = naturePiece(item.kind, o.seed + i * 13, o.night);
      for (const [w, f] of item.spots) {
        const v = along(w, f, piece.r + 0.1);
        if (!clear(v, piece.r) || !taken.every(t => Math.hypot(v.x - t.x, v.z - t.z) > t.r + piece.r)) continue;
        taken.push({ x: v.x, z: v.z, r: piece.r });
        const grow = new THREE.Group();
        grow.add(piece.object);
        grow.position.copy(v).setY(0.01);
        group.add(grow);
        cutouts.push({ pivot: grow, at: 1.2 + cutouts.length * 0.1, grow: true });
        return;
      }
    });
  }
  for (const piece of toon || nature ? [] : pieces) {
    const spot = piece.spots.map(([w, f, d]) => along(w, f, d)).find(v => clear(v, piece.size[0] * 0.5) && taken.every(t => Math.hypot(v.x - t.x, v.z - t.z) > t.r + piece.size[0] * 0.5));
    if (!spot) continue;
    taken.push({ x: spot.x, z: spot.z, r: piece.size[0] * 0.5 });
    const sheet = new THREE.PlaneGeometry(piece.size[0], piece.size[1]).translate(0, piece.size[1] / 2, 0);
    const mesh = new THREE.Mesh(sheet, paperMaterial(cutoutPicture(piece.kind, p, o.seed + piece.kind.length), { cut: true, side: THREE.DoubleSide }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const pivot = new THREE.Group();
    pivot.position.copy(spot).setY(0.01);
    pivot.rotation.y = THREE.MathUtils.clamp(-spot.x * 0.08, -0.25, 0.25);
    const hinge = new THREE.Group();
    hinge.add(mesh);
    pivot.add(hinge);
    group.add(pivot);
    cutouts.push({ pivot: hinge, at: 1.25 + cutouts.length * 0.12 });
  }

  // The ribbon round the closed book, and its bow on the front cover: it slips off as the book opens.
  const ribbon = new THREE.Group();
  const satin = satinRibbon(["#d23c48", "#f3d98e", "#f7b9c8"][o.seed % 3]);
  const rx = L * 0.72, front = leaves[0].stack + thick(0) / 2 + 0.012, rear = leaves[M - 1].stack - thick(M - 1) / 2 - 0.012;
  const loop: THREE.Vector3[] = [], acrossDirs: THREE.Vector3[] = [];
  const corners: [number, number][] = [[front, -0.06], [front, H + 0.06], [rear, H + 0.06], [rear, -0.06]];
  for (let i = 0; i < 4; i++) {
    const [z0, y0] = corners[i], [z1, y1] = corners[(i + 1) % 4];
    for (let k = 0; k < 8; k++) { const t = k / 8; loop.push(new THREE.Vector3(rx, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t)); acrossDirs.push(new THREE.Vector3(1, 0, 0)); }
  }
  const band = new THREE.Mesh(ribbonBand(loop, acrossDirs, () => 0.2, { closed: true }), satin);
  ribbon.add(band);
  const bow = ribbonBow(satin, 0.2, { loop: 0.42, tail: 0.55 });
  bow.position.set(rx, H * 0.56, front + 0.02);
  ribbon.add(bow);
  book.add(ribbon);
  ribbon.traverse(m => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });

  // Where the book is closed (standing in the middle, its cover turned a little toward the viewer) and open.
  const closedAt = new THREE.Vector3(-L / 2, 0, 0.2), openAt = new THREE.Vector3(0, 0, -D);
  const setLeaves = (k: number, angle: number, spread: number) => {
    const leaf = leaves[k];
    leaf.pivot.rotation.y = angle - Math.PI / 2;
    // Shut, the leaves lie stacked side by side; open, they all turn about the spine.
    leaf.pivot.position.set(0, 0, leaf.stack * (1 - spread));
  };

  // Frames: the open book's reach (its fanned leaves' tips, the floor's corners) with each room turned to face the
  // viewer, kept even about the middle so that room stands centered. Turned, the whole book swings round its spine.
  let deepest = -D;
  const frames = Array.from({ length: N }, (_, i) => {
    let side = D, back = -D;
    for (const a of opens) { const b = a - (i * Math.PI) / 2, x = Math.sin(b) * L, z = -D + Math.cos(b) * L; side = Math.max(side, Math.abs(x)); back = Math.min(back, z); }
    for (let r = 0; r < N; r++) deepest = Math.min(deepest, back, -D + Math.cos(((r - i) * Math.PI) / 2) * 2 * D);
    return { minX: -side, maxX: side, front: D, back, top: H + 0.1 };
  });
  const { minX, maxX, back } = frames[0];

  // Timings, in seconds from the moment it's opened.
  const RIBBON = 0.4, SWING = [0.3, 1.45] as const, FLOOR = [0.85, 1.55] as const, LAYERS = [1.15, 1.75] as const;
  const span = (t: number, [a, b]: readonly [number, number]) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  const pose = (open: number | null, idle: number) => {
    const t = open ?? -1;
    // The drop in: it falls onto the floor and settles, then breathes a little while it waits.
    const land = softLand(Math.min(1, idle / 0.8));
    const swing = smoother(span(t, SWING));
    book.position.lerpVectors(closedAt, openAt, swing);
    book.position.y = (1 - land) * 2.2 + (open === null ? Math.max(0, Math.sin(idle * 2.2)) * 0.015 * land : 0);
    book.rotation.y = (1 - swing) * (-0.38 + (open === null ? Math.sin(idle * 1.1) * 0.04 : 0));
    leaves.forEach((_, k) => {
      // Each leaf swings out a moment after the one before it, from the walls outward, settling with a small spring.
      const order = Math.abs(k - (wallLeaf[0] + wallLeaf[1]) / 2) - 0.5;
      const q = easeOutBack(span(t, [SWING[0] + order * 0.05, SWING[1] - (3 - order) * 0.03]));
      setLeaves(k, Math.PI / 2 + (leaves[k].open - Math.PI / 2) * q, swing);
      // A loose page lies flat in the shut book, and takes its bow as it fans out.
      if (k !== 0 && k !== M - 1) leaves[k].pivot.scale.z = 0.02 + 0.98 * swing;
    });
    // The ribbon slips off: the bow lifts, then all of it shrinks away.
    const r = span(t, [0, RIBBON]);
    ribbon.visible = r < 1;
    ribbon.scale.setScalar(Math.max(0.001, 1 - smoother(r)));
    const floorQ = smoother(span(t, FLOOR));
    // (What waits folded away is shrunk to nothing rather than hidden, so it's compiled with the rest before it shows.)
    const gone = 1e-4;
    for (const f of floors) {
      f.fold.rotation.x = f.side * -(1 - floorQ) * Math.PI / 2;
      f.fold.scale.set(floorQ > 0.01 ? 1 : gone, 1, 0.25 + 0.75 * floorQ);
    }
    const layerQ = easeOutBack(span(t, LAYERS));
    for (const l of wallLayers) { l.mesh.scale.setScalar(layerQ > 0.01 ? 1 : gone); l.mesh.position.z = l.side * (l.base + 0.01 + 0.08 * layerQ); }
    for (const s of slabs) s.slab.position.z = s.shift * swing;
    for (const c of cutouts) {
      const q = easeOutBack(span(t, [c.at, c.at + 0.55]));
      if (c.grow) { c.pivot.scale.setScalar(Math.max(gone, q)); continue; } // (furniture grows up out of the floor)
      c.pivot.scale.setScalar(q > 0.01 ? 1 : gone);
      c.pivot.rotation.x = -(1 - q) * Math.PI / 2;
    }
    for (const bits of wallBits) bits.scale.y = Math.max(gone, layerQ);
  };
  pose(null, 99);

  return {
    object: group,
    frame: { minX, maxX, front: D, back, top: H + 0.1 },
    rooms: N, frames, spine: D, wall: H, deepest,
    closed: { width: L + 0.1, height: H + 0.1 },
    growAt: 1.3, end: 2.45,
    pose,
  };
}
