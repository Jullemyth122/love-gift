// The pop-up book's nature rooms: a pond, a meadow or a waterfall opened out of the book as a little painted diorama.
// The two walls are one landscape painted across the corner (sky, far mountains, a pine forest, and a cliff with a
// waterfall, a lake shore, or rolling flowered hills), the floor is painted grass (with the river running to the
// front, reeds and stones, or wildflowers), and a few low-poly pines and rocks grow up out of the paper. The flowers'
// own pond, meadow or waterfall stands in the middle. All painted here in soft gouache-like strokes, no ink lines.
// Walls: canvas x runs along the panorama (0 at the left wall's outer edge, 0.5 the corner, 1 the right wall's).
import * as THREE from "three";
import { random } from "./flora";

export type NatureKind = "pond" | "meadow" | "waterfall";
export type NatureSky = "day" | "dawn" | "sunset" | "night";
/** The plain ground the book stands on: a soft sage, like the paper round a painted diorama. */
export const NATURE_BACKDROP = "#dde7df";

const SKIES: Record<NatureSky, { top: string; low: string; far: string; mid: string; glow?: string }> = {
  day: { top: "#8fc0e6", low: "#e6f1ee", far: "#9bb6c4", mid: "#6f9a8d" },
  dawn: { top: "#c9b8e6", low: "#fbe0cf", far: "#b3a9c6", mid: "#7f998c", glow: "#ffe2bf" },
  sunset: { top: "#e98f73", low: "#f9d6a6", far: "#b98f98", mid: "#7c7e72", glow: "#ffd28a" },
  night: { top: "#1c2853", low: "#45588c", far: "#3b4a76", mid: "#2f4a4f" },
};

type Paint = { g: CanvasRenderingContext2D; rnd: () => number; W: number; H: number; u0: number; u1: number };

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A soft hash noise in one dimension, continuous along the panorama (so the two walls meet seamlessly). */
function ridge(u: number, seed: number, scale: number) {
  let v = 0, a = 0.5, f = scale;
  for (let i = 0; i < 4; i++) { v += Math.sin(u * f + seed * (i + 1.7)) * a + Math.sin(u * f * 1.73 + seed * 3.1 + i) * a * 0.5; a *= 0.5; f *= 2.1; }
  return v;
}
const shade = (c: string, l: number, s = 0) => new THREE.Color(c).offsetHSL(0, s, l).getStyle();

/** Brushwork: many short soft dabs in near tones over a region, so a flat fill reads as gouache. */
function dabs(p: Paint, clip: (g: CanvasRenderingContext2D) => void, base: string, count: number, size: number, spread = 0.06) {
  const { g, rnd, W, H } = p;
  g.save(); clip(g); g.clip();
  for (let i = 0; i < count; i++) {
    g.fillStyle = shade(base, (rnd() - 0.5) * spread * 2, (rnd() - 0.5) * 0.08);
    g.globalAlpha = 0.18 + rnd() * 0.25;
    const x = rnd() * W, y = rnd() * H, w = size * (0.6 + rnd()), h = size * (0.25 + rnd() * 0.3);
    g.beginPath(); g.ellipse(x, y, w, h, (rnd() - 0.5) * 0.6, 0, Math.PI * 2); g.fill();
  }
  g.restore(); g.globalAlpha = 1;
}

/** One wall's share of the landscape: `u0`–`u1` of the panorama, across the canvas. */
function paintWall(kind: NatureKind, sky: NatureSky, W: number, H: number, u0: number, u1: number, seed: number) {
  return canvasTexture(W, H, g => {
    const p: Paint = { g, rnd: random(seed), W, H, u0, u1 };
    const s = SKIES[sky], night = sky === "night";
    const U = (x: number) => u0 + (u1 - u0) * (x / W);
    // The sky, a glow low on it at dawn and sunset, soft cloud streaks or stars.
    const grad = g.createLinearGradient(0, 0, 0, H * 0.75);
    grad.addColorStop(0, s.top); grad.addColorStop(1, s.low);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    if (s.glow) { const r = g.createRadialGradient(W * (0.5 - (u0 - 0.25) * 2), H * 0.62, 0, W * 0.5, H * 0.62, W * 0.9); r.addColorStop(0, s.glow); r.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = 0.6; g.fillStyle = r; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (night) {
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,248,220,${0.4 + p.rnd() * 0.6})`; const r = 0.8 + p.rnd() * 1.8; g.beginPath(); g.arc(p.rnd() * W, p.rnd() * H * 0.45, r, 0, Math.PI * 2); g.fill(); }
      if (u0 < 0.5) { g.fillStyle = "#fbf1c8"; g.beginPath(); g.arc(W * 0.3, H * 0.16, H * 0.045, 0, Math.PI * 2); g.fill(); }
    } else {
      for (let i = 0; i < 7; i++) {
        const cx = p.rnd() * W, cy = H * (0.08 + p.rnd() * 0.25), w = W * (0.08 + p.rnd() * 0.12);
        g.fillStyle = "rgba(255,255,255,0.5)";
        for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + (k - 2) * w * 0.28, cy + Math.sin(k) * 4, w * 0.3, H * 0.012, 0, 0, Math.PI * 2); g.fill(); }
      }
    }
    // Far mountains, then nearer ranges, each darker and greener, painted along one continuous ridge.
    const range = (top: number, amp: number, scale: number, color: string, sd: number, snow = false) => {
      const pts: [number, number][] = [];
      for (let x = 0; x <= W; x += 6) pts.push([x, H * (top + ridge(U(x), sd, scale) * amp)]);
      const path = (gg: CanvasRenderingContext2D) => { gg.beginPath(); gg.moveTo(0, H); pts.forEach(([x, y]) => gg.lineTo(x, y)); gg.lineTo(W, H); gg.closePath(); };
      path(g); g.fillStyle = color; g.fill();
      dabs(p, path, color, 260, W * 0.02, 0.05);
      if (snow && !night) {
        g.save(); path(g); g.clip();
        g.fillStyle = "rgba(255,255,255,0.55)";
        pts.forEach(([x, y], i) => { if (i % 3 === 0 && y < H * (top - amp * 0.2)) { g.beginPath(); g.moveTo(x - 10, y + 16); g.lineTo(x, y); g.lineTo(x + 12, y + 18); g.fill(); } });
        g.restore();
      }
    };
    range(0.42, 0.12, 9, s.far, seed, true);
    range(0.55, 0.07, 14, shade(s.mid, 0.06), seed + 4);
    // The near ground of the landscape, per kind.
    const pine = (x: number, base: number, h: number, color: string) => {
      g.fillStyle = color;
      for (let k = 0; k < 5; k++) {
        const y = base - h * (k / 5), w = h * 0.32 * (1 - k / 6);
        g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - h * 0.32); g.lineTo(x + w, y); g.closePath(); g.fill();
      }
      g.fillStyle = shade(color, -0.06); g.fillRect(x - h * 0.02, base, h * 0.04, h * 0.06);
    };
    const forest = (base: number, height: number, density: number, color: string) => {
      for (let x = 0; x < W; x += W * density * (0.6 + p.rnd() * 0.8)) pine(x, H * (base + p.rnd() * 0.03), H * height * (0.6 + p.rnd() * 0.6), shade(color, (p.rnd() - 0.5) * 0.08));
    };
    const green = night ? "#22423c" : sky === "sunset" ? "#4e6a4a" : "#3f7a5a";
    forest(0.7, 0.16, 0.035, shade(green, 0.08));
    if (kind === "waterfall" && u1 > 0.5) {
      // A tall cliff on the right wall, the water falling down a notch in it into the pool below, mist at its foot.
      const cx = W * (0.72 - (u0 > 0.4 ? 0 : 0.5)), top = H * 0.2;
      const cliff = (gg: CanvasRenderingContext2D) => {
        gg.beginPath(); gg.moveTo(cx - W * 0.34, H); gg.lineTo(cx - W * 0.3, H * 0.62); gg.lineTo(cx - W * 0.2, H * 0.4); gg.lineTo(cx - W * 0.08, top + H * 0.04);
        gg.lineTo(cx, top); gg.lineTo(cx + W * 0.12, top + H * 0.02); gg.lineTo(cx + W * 0.3, H * 0.3); gg.lineTo(W + 10, H * 0.42); gg.lineTo(W + 10, H); gg.closePath();
      };
      cliff(g); g.fillStyle = night ? "#2a3a3e" : "#5d6f66"; g.fill();
      dabs(p, cliff, night ? "#2a3a3e" : "#617468", 900, W * 0.018, 0.09);
      // Moss and small pines clinging to the ledges.
      for (let i = 0; i < 26; i++) { const x = cx - W * 0.28 + p.rnd() * W * 0.62, y = H * (0.3 + p.rnd() * 0.5); g.globalAlpha = 0.7; g.fillStyle = shade(green, 0.06); g.beginPath(); g.ellipse(x, y, W * 0.02, H * 0.012, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
      for (let i = 0; i < 5; i++) pine(cx - W * 0.25 + i * W * 0.05, H * (0.45 + i * 0.05), H * 0.12, shade(green, -0.04));
      // The fall: a ribbon of white and pale blue streaks.
      const fall = (gg: CanvasRenderingContext2D) => { gg.beginPath(); gg.moveTo(cx - W * 0.035, top + 4); gg.lineTo(cx + W * 0.035, top + 4); gg.lineTo(cx + W * 0.06, H); gg.lineTo(cx - W * 0.05, H); gg.closePath(); };
      fall(g); g.fillStyle = night ? "#8fa8d0" : "#d7f0f6"; g.fill();
      g.save(); fall(g); g.clip();
      for (let i = 0; i < 70; i++) { const x = cx - W * 0.05 + p.rnd() * W * 0.11; g.strokeStyle = p.rnd() > 0.5 ? "rgba(255,255,255,0.8)" : "rgba(120,170,200,0.45)"; g.lineWidth = 1 + p.rnd() * 3; g.beginPath(); g.moveTo(x, top); g.lineTo(x + (p.rnd() - 0.5) * 8, H); g.stroke(); }
      g.restore();
      const mist = g.createRadialGradient(cx, H * 0.97, 0, cx, H * 0.97, W * 0.16);
      mist.addColorStop(0, "rgba(255,255,255,0.85)"); mist.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = mist; g.fillRect(0, H * 0.75, W, H * 0.25);
    }
    if (kind === "pond") {
      // A still lake reaching to the far shore, its reflections, reeds along the near edge.
      const lake = (gg: CanvasRenderingContext2D) => { gg.beginPath(); gg.rect(0, H * 0.74, W, H * 0.26); };
      lake(g); g.fillStyle = night ? "#2e4778" : "#8ec3cf"; g.fill();
      for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(p.rnd() * W, H * (0.76 + p.rnd() * 0.2), W * (0.03 + p.rnd() * 0.08), 2); }
      for (let x = 0; x < W; x += W * 0.012) {
        if (p.rnd() < 0.35) continue;
        const h = H * (0.05 + p.rnd() * 0.08);
        g.strokeStyle = shade(green, 0.1 + (p.rnd() - 0.5) * 0.1); g.lineWidth = 2 + p.rnd() * 2;
        g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + (p.rnd() - 0.5) * 10, H - h * 0.6, x + (p.rnd() - 0.5) * 16, H - h); g.stroke();
      }
      // A willow at one side.
      const wx = u0 < 0.5 ? W * 0.18 : W * 0.82;
      g.fillStyle = shade(green, 0.12);
      for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI, r = W * 0.09; g.globalAlpha = 0.6; g.fillRect(wx + Math.cos(a) * r - 2, H * 0.48 - Math.sin(a) * H * 0.06, 3, H * (0.12 + p.rnd() * 0.12)); }
      g.globalAlpha = 1;
      g.fillStyle = "#5b4636"; g.fillRect(wx - 4, H * 0.5, 8, H * 0.24);
    }
    if (kind === "meadow" || kind === "waterfall") {
      // Rolling hills down to the floor, flecked with wildflowers.
      const hill = (gg: CanvasRenderingContext2D) => { gg.beginPath(); gg.moveTo(0, H); for (let x = 0; x <= W; x += 8) gg.lineTo(x, H * (0.8 + ridge(U(x), seed + 9, 6) * 0.05)); gg.lineTo(W, H); gg.closePath(); };
      g.save(); if (kind === "waterfall" && u1 > 0.5) { g.beginPath(); g.rect(0, 0, W * 0.38, H); g.clip(); }
      hill(g); g.fillStyle = night ? "#2c4a3a" : "#7fae6a"; g.fill();
      dabs(p, hill, night ? "#2c4a3a" : "#82b06c", 600, W * 0.012, 0.07);
      if (!night) for (let i = 0; i < 160; i++) { g.fillStyle = ["#f7d35c", "#ffffff", "#f39ab8", "#b99af0", "#ff8a6a"][Math.floor(p.rnd() * 5)]; g.beginPath(); g.arc(p.rnd() * W, H * (0.85 + p.rnd() * 0.14), 1.5 + p.rnd() * 2.5, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    // A soft light falling across the whole painting from the upper left.
    const light = g.createLinearGradient(0, 0, W, H);
    light.addColorStop(0, "rgba(255,255,240,0.08)"); light.addColorStop(1, "rgba(0,20,30,0.06)");
    g.fillStyle = light; g.fillRect(0, 0, W, H);
  });
}

/** The floor: painted grass, and per kind a stream to the front, a reedy marsh with stones, or wildflowers. */
function paintFloor(kind: NatureKind, sky: NatureSky, size: number, seed: number) {
  return canvasTexture(size, size, g => {
    const S = size, p: Paint = { g, rnd: random(seed), W: S, H: S, u0: 0, u1: 1 };
    const night = sky === "night", grass = night ? "#2f4f3b" : "#86b36e";
    g.fillStyle = grass; g.fillRect(0, 0, S, S);
    dabs(p, gg => { gg.beginPath(); gg.rect(0, 0, S, S); }, grass, 1600, S * 0.012, 0.08);
    for (let i = 0; i < 900; i++) { g.strokeStyle = shade(grass, (p.rnd() - 0.3) * 0.16); g.lineWidth = 1.5; const x = p.rnd() * S, y = p.rnd() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (p.rnd() - 0.5) * 6, y - 6 - p.rnd() * 6); g.stroke(); }
    if (kind === "waterfall") {
      // The stream: from under the falls on the right wall (the top edge) round the middle and out to the front corner.
      const pts: [number, number][] = [[S * 0.5, -10], [S * 0.46, S * 0.22], [S * 0.62, S * 0.5], [S * 0.8, S * 0.72], [S * 1.05, S * 1.05]];
      g.lineCap = "round"; g.lineJoin = "round";
      for (const [w, c] of [[S * 0.2, night ? "#3a5a6a" : "#c7b48a"], [S * 0.16, night ? "#2b4f7a" : "#69b3c4"], [S * 0.07, night ? "#4b6fa0" : "#a6dbe3"]] as const) {
        g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]);
        for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
        g.lineTo(...pts[pts.length - 1]); g.stroke();
      }
      for (let i = 0; i < 30; i++) { g.fillStyle = "rgba(255,255,255,0.6)"; const t = p.rnd(), x = S * (0.47 + t * 0.5), y = S * (t * 1.0); g.fillRect(x + (p.rnd() - 0.5) * S * 0.06, y, S * 0.03, 2); }
    }
    if (kind === "pond") {
      for (let i = 0; i < 26; i++) { const x = p.rnd() * S, y = p.rnd() * S; if (Math.hypot(x - S / 2, y - S / 2) < S * 0.3) continue; g.fillStyle = shade(night ? "#5c6470" : "#a9a89c", (p.rnd() - 0.5) * 0.1); g.beginPath(); g.ellipse(x, y, S * (0.012 + p.rnd() * 0.02), S * (0.008 + p.rnd() * 0.012), p.rnd() * 3, 0, Math.PI * 2); g.fill(); }
    }
    if (!night) for (let i = 0; i < (kind === "meadow" ? 420 : 160); i++) {
      const x = p.rnd() * S, y = p.rnd() * S;
      g.fillStyle = ["#f7d35c", "#ffffff", "#f39ab8", "#b99af0", "#ff8a6a"][Math.floor(p.rnd() * 5)];
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.57) * 2.5, y + Math.sin(k * 1.57) * 2.5, 2.2, 0, Math.PI * 2); g.fill(); }
    }
  });
}

/** Both walls (the left wall's room face, the right wall's) and the floor, painted for this kind and sky. */
export function natureTextures(kind: NatureKind, sky: NatureSky, width: number, height: number, seed: number) {
  return {
    left: paintWall(kind, sky, width, height, 0, 0.5, seed),
    right: paintWall(kind, sky, width, height, 0.5, 1, seed),
    floor: paintFloor(kind, sky, width, seed + 5),
  };
}

/** A low-poly pine (stacked faceted cones) or a mossy rock, growing up out of the paper floor. */
export function naturePiece(kind: "pine" | "rock", seed: number, night: boolean) {
  const g = new THREE.Group(), rnd = random(seed);
  if (kind === "pine") {
    const green = new THREE.MeshStandardMaterial({ color: night ? "#27463f" : "#3f7a5a", roughness: 0.9, flatShading: true });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 6), new THREE.MeshStandardMaterial({ color: "#6b4a35", roughness: 1, flatShading: true }));
    trunk.position.y = 0.2; g.add(trunk);
    const h = 1.5 + rnd() * 0.7;
    for (let k = 0; k < 4; k++) {
      const r = 0.48 * (1 - k * 0.2), cone = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.38, 7), green);
      cone.position.y = 0.32 + k * h * 0.2 + h * 0.19; cone.rotation.y = rnd() * 3; g.add(cone);
    }
    g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { object: g, r: 0.5 };
  }
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({ color: night ? "#4d5560" : "#8d9289", roughness: 0.95, flatShading: true }));
  rock.scale.set(1.3, 0.7, 1); rock.position.y = 0.12; rock.rotation.set(rnd(), rnd() * 3, rnd()); g.add(rock);
  const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: night ? "#2d4a3a" : "#6d9a56", roughness: 1, flatShading: true }));
  moss.scale.set(1.2, 0.5, 1); moss.position.set(0.12, 0.26, 0.04); g.add(moss);
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Sunk just into the floor, however it's turned: never through the paper.
  g.updateMatrixWorld(true);
  const low = new THREE.Box3().setFromObject(g).min.y;
  for (const child of g.children) child.position.y -= low + 0.02;
  return { object: g, r: 0.4 };
}
