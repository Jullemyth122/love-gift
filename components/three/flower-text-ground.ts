// 1:1 Botanical meadow ground carpet (ported from 2027 in Flowers).
// Five grasses drawn blade-by-blade + five detailed meadow plants (lance rosettes, clover, vetch fronds, briza, foxtail),
// chunked & rank-sorted so any planting mix (Wild meadow, Clover, Blue fescue, Foxtail, Autumn sedge) morphs live in 60 FPS!
import * as THREE from "three";
import { Geo, petal, rng, clamp, mix, smooth } from "./flower-text-models";

const TAU = Math.PI * 2;

function put(
  g: Geo,
  nu: number,
  nv: number,
  P: (u: number, v: number) => [number, number, number],
  at: [number, number, number],
  yaw: number,
  part: number,
  rnd: number,
  flexAt = 0,
) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  g.sheet(
    nu,
    nv,
    (u, v) => {
      const q = P(u, v);
      return [at[0] + q[0] * c - q[2] * s, at[1] + q[1], at[2] + q[0] * s + q[2] * c];
    },
    { part, rnd, phi: flexAt },
  );
}

const leafW = (W: number, k = 0.7) => (u: number) => W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u), k) * 0.97 + 0.03), 0.9);

type PlantKey = "lance" | "clover" | "vetch" | "briza" | "foxtail";

const plants: Record<PlantKey, (R: () => number, v: number) => Geo> = {
  lance(R, v) {
    const g = new Geo();
    if (v % 2 === 0) {
      const n = 7 + ((R() * 3) | 0);
      for (let k = 0; k < n; k++) {
        const L = 0.34 + R() * 0.34, e = 0.9 - R() * 0.35;
        put(g, 6, 2, petal({ len: L, w: leafW(0.2 + R() * 0.08, 0.78), elev: u => mix(e, -0.35 - R() * 0.02, u), cup: 0.5, sway: (R() - 0.5) * 0.3 }), [0, 0.02 + R() * 0.05, 0], (k / n) * TAU + R() * 0.6, 0, R());
      }
    } else {
      const lean = R() * TAU, pts: [number, number, number][] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        pts.push([Math.cos(lean) * t * t * 0.34, t * 0.52, Math.sin(lean) * t * t * 0.34]);
      }
      g.thread(pts, 0.012, 0.007, { part: 2, rnd: R() });
      for (let p = 2; p <= 6; p++) {
        for (let s = 0; s < (p === 6 ? 4 : 2); s++) {
          const L = mix(0.36, 0.2, p / 6) * (0.85 + R() * 0.3);
          put(g, 5, 2, petal({ len: L, w: leafW(0.23, 0.74), elev: u => mix(0.55, -0.3, u), cup: 0.5, sway: (R() - 0.5) * 0.2 }), pts[p], lean + (p * Math.PI) / 2 + s * (p === 6 ? Math.PI / 2 : Math.PI) + (R() - 0.5) * 0.4, 0, R());
        }
      }
    }
    return g;
  },
  clover(R) {
    const g = new Geo(), n = 5 + ((R() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + R(), d = 0.1 + R() * 0.26, h = 0.2 + R() * 0.2;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, sz = 0.125 + R() * 0.05, y0 = R() * TAU, rn = R();
      g.thread([[x * 0.1, 0, z * 0.1], [x * 0.6, h * 0.7, z * 0.6], [x, h, z]], 0.007, 0.006, { part: 2, rnd: rn });
      for (let l = 0; l < 3; l++) {
        put(g, 4, 4, petal({ len: sz, w: u => 0.56 * (0.1 + 0.9 * smooth(0, 0.66, u)) * (1 - 0.1 * u), tip: v => 1 - 0.3 * (1 - Math.sqrt(1 - v * v * 0.98)) - 0.12 * Math.exp(-v * v * 12), elev: u => mix(0.3, -0.15, u), cup: 0.24 }), [x, h, z], y0 + (l / 3) * TAU, 1, rn);
      }
    }
    return g;
  },
  vetch(R) {
    const g = new Geo(), dir = R() < 0.5 ? 1 : -1, pts: [number, number, number][] = [];
    let x = 0, z = 0, a = 0;
    const arch = (t: number) => 0.34 + 0.34 * Math.sin(Math.min(t, 1) * 2.4);
    for (let k = 0; k <= 12; k++) { pts.push([x, arch(k / 14), z]); a += dir * 0.045; x += Math.cos(a) * 0.078; z += Math.sin(a) * 0.078; }
    const stem = pts.slice();
    let st = 0.075;
    for (let k = 0; k < 20; k++) { a += dir * (0.1 + k * 0.034); x += Math.cos(a) * st; z += Math.sin(a) * st; st *= 0.935; pts.push([x, arch(0.9) + 0.03 * Math.sin(k * 0.5) - k * 0.003, z]); }
    g.thread([[-0.1, 0, 0], ...pts], 0.0085, 0.0045, { part: 2, rnd: 0.8 });
    for (let k = 1; k <= 12; k++) {
      const p = stem[k], L = 0.15 * (1 - 0.45 * Math.pow(k / 12, 2)) * (0.9 + R() * 0.2);
      const q = Math.atan2(p[2] - stem[k - 1][2], p[0] - stem[k - 1][0]);
      for (const s of [-1, 1]) put(g, 3, 2, petal({ len: L, w: leafW(0.19, 0.8), elev: u => mix(0.35, -0.1, u), cup: 0.5 }), p, q + s * (1.12 - k * 0.025), 5, R());
    }
    return g;
  },
  briza(R) {
    const g = new Geo();
    for (let s = 0; s < 3; s++) {
      const a = R() * TAU, L = 0.62 + R() * 0.4, pts: [number, number, number][] = [], dir = (R() - 0.5) * 1.6;
      for (let k = 0; k <= 7; k++) { const t = k / 7, b = a + dir * t * t; pts.push([Math.cos(b) * t * L * 0.9, 0.62 * Math.sin(t * 2.1) * (0.8 + R() * 0.04), Math.sin(b) * t * L * 0.9]); }
      g.thread(pts, 0.0062, 0.0032, { part: 2, rnd: 0.9 });
      for (let k = 3; k <= 7; k++) {
        const p = pts[k], n = k === 7 ? 1 : 1 + ((R() * 2) | 0);
        for (let j = 0; j < n; j++) {
          const b = R() * TAU, d = k === 7 ? 0 : 0.05 + R() * 0.06;
          const q: [number, number, number] = [p[0] + Math.cos(b) * d, p[1] + 0.01 - R() * 0.03, p[2] + Math.sin(b) * d];
          const r = 0.017 + R() * 0.013;
          if (d) g.thread([p, q], 0.003, 0.0024, { part: 2, rnd: 0.9, sides: 2 });
          g.bead([q[0], q[1] - r, q[2]], [Math.cos(b) * 0.5, 0.8, Math.sin(b) * 0.5], r, r * 1.9, { part: 3, rnd: R(), u: 0.5, point: 0.2, sides: 5, low: true });
        }
      }
    }
    return g;
  },
  foxtail(R) {
    const g = new Geo(), pts: [number, number, number][] = [], H = 0.78 + R() * 0.22, bend = 0.5 + R() * 0.35;
    for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push([t * t * bend, (H * Math.sin(t * 1.9)) / Math.sin(1.57), 0.05 * Math.sin(t * 3)]); }
    g.thread(pts.slice(0, 8), 0.012, 0.009, { part: 2, rnd: 0.6 });
    const at = (t: number): [number, number, number] => {
      const k = Math.min(9.999, t * 10), i = k | 0, f = k - i;
      return [mix(pts[i][0], pts[i + 1][0], f), mix(pts[i][1], pts[i + 1][1], f), mix(pts[i][2], pts[i + 1][2], f)];
    };
    for (let k = 0; k < 11; k++) {
      const t = 0.64 + (k / 10) * 0.35, p = at(t), q = at(Math.min(1, t + 0.02)), r = 0.034 * Math.sin((Math.PI * (k + 0.9)) / 11.8);
      g.bead(p, [q[0] - p[0] + 1e-4, q[1] - p[1], q[2] - p[2]], r, 0.034, { part: 4, rnd: R(), u: k / 10, sides: 7 });
    }
    const b0 = g.p.length / 3;
    let n = 0;
    for (let k = 0; k < 150; k++) {
      const t = 0.63 + R() * 0.36, p = at(t), q = at(Math.min(1, t + 0.03)), a = R() * TAU;
      const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      const s = new THREE.Vector3(-d.z, 0, d.x).normalize();
      const o = new THREE.Vector3().crossVectors(d, s);
      const out = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(o, Math.sin(a));
      const L = 0.085 + R() * 0.06, w = 0.0042, side = new THREE.Vector3().crossVectors(out, d);
      const e: [number, number, number] = [p[0] + (out.x * 0.78 + d.x * 0.7) * L, p[1] + (out.y * 0.78 + d.y * 0.7) * L, p[2] + (out.z * 0.78 + d.z * 0.7) * L];
      for (const [q2, sg, u] of [[p, 1, 0], [p, -1, 0], [e, 0, 1]] as const) {
        g.p.push(q2[0] + side.x * w * sg, q2[1] + side.y * w * sg, q2[2] + side.z * w * sg);
        g.n.push(out.x, out.y, out.z);
        g.uv.push(u, 0);
        g.h.push(0, 0, 0, 0);
        g.m.push(4, R());
      }
      g.i.push(b0 + n, b0 + n + 1, b0 + n + 2);
      n += 3;
    }
    for (let k = 0; k < 4; k++) put(g, 6, 2, petal({ len: 0.5 + R() * 0.25, w: u => 0.034 * (1 - 0.8 * u), elev: u => mix(1.1, -0.5, u), cup: 0.5 }), [0, 0, 0], R() * TAU, 0, R());
    return g;
  },
};

const VARIANTS: Record<PlantKey, number> = { lance: 4, clover: 2, vetch: 2, briza: 2, foxtail: 2 };

export interface BladeDef {
  key: string;
  tufts: number;
  n: number;
  r: number;
  h: [number, number];
  w: [number, number];
  lean: [number, number];
  droop: [number, number];
  col: [string, string];
  gloss: number;
  patch?: number;
}

export interface PlantDef {
  key: PlantKey;
  per: number;
  size: [number, number];
}

const BLADES: BladeDef[] = [
  { key: "fescue", tufts: 11, n: 10, r: 0.07, h: [0.42, 0.92], w: [0.013, 0.021], lean: [0.5, 0.97], droop: [0.25, 0.75], col: ["#16240f", "#7d9159"], gloss: 0.3 },
  { key: "rye", tufts: 7, n: 7, r: 0.09, h: [0.38, 0.8], w: [0.027, 0.044], lean: [0.35, 0.95], droop: [0.2, 0.7], col: ["#14240f", "#6d8a50"], gloss: 0.55 },
  { key: "cocksfoot", tufts: 2.6, n: 6, r: 0.1, h: [0.45, 0.9], w: [0.055, 0.085], lean: [0.5, 0.97], droop: [0.35, 0.9], col: ["#152813", "#7f9c6b"], gloss: 0.6 },
  { key: "blueFescue", patch: 23, tufts: 5, n: 30, r: 0.1, h: [0.42, 0.76], w: [0.014, 0.022], lean: [0.06, 0.97], droop: [0.1, 0.4], col: ["#22403c", "#b9d8d4"], gloss: 0.35 },
  { key: "sedge", patch: 71, tufts: 4.6, n: 22, r: 0.1, h: [0.5, 1], w: [0.02, 0.034], lean: [0.3, 0.98], droop: [0.4, 0.95], col: ["#4a2c12", "#e0954a"], gloss: 0.6 },
];

const PLANTS: PlantDef[] = [
  { key: "lance", per: 1.9, size: [0.75, 1.35] },
  { key: "clover", per: 6, size: [0.8, 1.25] },
  { key: "vetch", per: 0.62, size: [0.75, 1.2] },
  { key: "briza", per: 0.8, size: [0.75, 1.2] },
  { key: "foxtail", per: 3, size: [0.8, 1.25] },
];

export type MeadowMixId = "wild" | "clover" | "blueFescue" | "foxtail" | "autumnSedge";

export const MEADOW_MIXES: readonly { id: MeadowMixId; name: string; d: readonly number[]; cast: string }[] = [
  { id: "wild", name: "Wild meadow", d: [1, 1, 0.9, 0.24, 0.17, 0.8, 0.3, 0.8, 0.9, 0.2], cast: "#ffffff" },
  { id: "clover", name: "Clover", d: [0.3, 0.25, 0.12, 0, 0, 0.1, 1, 0.35, 0.25, 0], cast: "#f2ffe6" },
  { id: "blueFescue", name: "Blue fescue", d: [0.16, 0.1, 0, 1, 0, 0.22, 0.05, 0.3, 0.5, 0], cast: "#e9f4ff" },
  { id: "foxtail", name: "Foxtail", d: [0.75, 0.7, 0.5, 0, 0, 0.2, 0.08, 0.2, 0, 1], cast: "#fff6dc" },
  { id: "autumnSedge", name: "Autumn sedge", d: [0.22, 0.1, 0, 0, 1, 0.2, 0, 0.25, 0.9, 0.12], cast: "#ffe6c4" },
];

export interface GroundChunk {
  g: THREE.InstancedBufferGeometry;
  ranks: Float32Array;
}

export interface GroundLayer {
  key: string;
  kind: "blade" | "plant";
  bladeDef?: BladeDef;
  plantDef?: PlantDef;
  chunks: GroundChunk[];
  count: number;
}

let cachedPlantGeos: Record<string, THREE.BufferGeometry> | null = null;
let cachedStrip4: THREE.BufferGeometry | null = null;
let cachedStrip6: THREE.BufferGeometry | null = null;

function makeStrip(seg: number) {
  const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = [];
  for (let k = 0; k < seg; k++) { const t = k / seg; p.push(-1, t, 0, 1, t, 0); }
  p.push(0, 1, 0);
  for (let k = 0; k < seg - 1; k++) { const a = k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const a = (seg - 1) * 2;
  ix.push(a, a + 1, a + 2);
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return g;
}

function getPlantBaseGeo(key: PlantKey, v: number): THREE.BufferGeometry {
  if (!cachedPlantGeos) cachedPlantGeos = {};
  const id = `${key}:${v}`;
  if (!cachedPlantGeos[id]) {
    cachedPlantGeos[id] = plants[key](rng(900 + v * 17 + key.length), v).build();
  }
  return cachedPlantGeos[id];
}

export function plantMeadowGround({
  area,
  core,
  near,
  noise,
  seed = 7,
  densityScale = 1,
}: {
  area: { x0: number; x1: number; z0: number; z1: number };
  core: { x0: number; x1: number; z0: number; z1: number };
  near: (x: number, z: number) => number;
  noise: (x: number, z: number) => number;
  seed?: number;
  densityScale?: number;
}): GroundLayer[] {
  const R = rng(seed);
  const NX = Math.max(3, Math.round((area.x1 - area.x0) / 7));
  const NZ = Math.max(2, Math.round((area.z1 - area.z0) / 6));
  const W = area.x1 - area.x0, D = area.z1 - area.z0, size = W * D;
  const layers: GroundLayer[] = [];

  const chunkOf = (x: number, z: number) =>
    clamp(Math.floor(((x - area.x0) / W) * NX), 0, NX - 1) + NX * clamp(Math.floor(((z - area.z0) / D) * NZ), 0, NZ - 1);
  const keep = (x: number, z: number) => {
    const d = Math.max(core.x0 - x, x - core.x1, core.z0 - z, z - core.z1, 0);
    return R() < mix(1, 0.42, smooth(0, 4, d));
  };

  const toMeshes = (geo: THREE.BufferGeometry, list: number[][], per: number): GroundChunk[] => {
    const buckets: number[][][] = Array.from({ length: NX * NZ }, () => []);
    for (const a of list) buckets[chunkOf(a[0], a[1])].push(a);
    return buckets.filter(b => b.length).map(b => {
      b.sort((p, q) => p[per] - q[per]);
      const f = new Float32Array(b.length * 12);
      const ranks = new Float32Array(b.length);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      b.forEach((a, i) => {
        f.set(a, i * 12);
        ranks[i] = a[per];
        x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]);
        z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]);
      });
      const g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      const ib = new THREE.InstancedInterleavedBuffer(f, 12);
      g.setAttribute("iA", new THREE.InterleavedBufferAttribute(ib, 4, 0));
      g.setAttribute("iB", new THREE.InterleavedBufferAttribute(ib, 4, 4));
      g.setAttribute("iC", new THREE.InterleavedBufferAttribute(ib, 4, 8));
      g.instanceCount = b.length;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0.4, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 1.6);
      return { g, ranks };
    });
  };

  if (!cachedStrip4) cachedStrip4 = makeStrip(5);
  if (!cachedStrip6) cachedStrip6 = makeStrip(7);

  for (const L of BLADES) {
    const list: number[][] = [];
    const n = Math.round(size * L.tufts * densityScale);
    for (let t = 0; t < n; t++) {
      const x = area.x0 + R() * W, z = area.z0 + R() * D;
      if (!keep(x, z)) continue;
      const q = near(x, z), low = mix(0.5, 1, smooth(0.35, 1.1, q));
      const clump = noise(x * 0.5, z * 0.5), field = noise(x * 0.13 + 7, z * 0.13 + 3);
      const own = L.key === "rye" || L.key === "fescue" ? mix(0.75, 1.15, field) : 1;
      const th = mix(0.75, 1.2, clump), tint = mix(0.72, 1.28, noise(x * 0.9 + 31, z * 0.9 + 5)) * mix(0.85, 1.1, R()), sw = R() * TAU;
      const m = Math.round(L.n * (0.7 + R() * 0.6));
      let tr = R();
      if (L.patch) tr = clamp(tr * 0.45 + (1 - noise(x * 0.2 + L.patch, z * 0.2 + 17)) * 0.75 - 0.1);
      for (let b = 0; b < m; b++) {
        const a = sw + (b / m) * TAU + (R() - 0.5) * 1.3, d = L.r * Math.sqrt(R()), lean = mix(L.lean[0], L.lean[1], Math.sqrt(R()));
        list.push([
          x + Math.cos(a) * d, z + Math.sin(a) * d, a + (R() - 0.5) * 0.5, mix(L.h[0], L.h[1], R()) * th * low * own,
          mix(L.w[0], L.w[1], R()), lean, mix(L.droop[0], L.droop[1], R()), tr * 0.95 + R() * 0.05,
          tint * mix(0.88, 1.12, R()), R(), mix(0.5, 1, smooth(0.1, 1.3, q)), R(),
        ]);
      }
    }
    layers.push({
      key: L.key,
      kind: "blade",
      bladeDef: L,
      chunks: toMeshes(L.w[1] > 0.05 || L.droop[1] > 0.9 ? cachedStrip6 : cachedStrip4, list, 7),
      count: list.length,
    });
  }

  for (const L of PLANTS) {
    const V = VARIANTS[L.key];
    const chunks: GroundChunk[] = [];
    let count = 0;
    for (let v = 0; v < V; v++) {
      const geo = getPlantBaseGeo(L.key, v);
      const list: number[][] = [];
      const n = Math.round(((size * L.per) / V) * Math.min(1, densityScale + 0.15));
      for (let t = 0; t < n; t++) {
        const x = area.x0 + R() * W, z = area.z0 + R() * D;
        if (!keep(x, z)) continue;
        const q = near(x, z), patch = noise(x * 0.22 + 50 + L.key.length * 9, z * 0.22 + 11);
        let rank = R();
        if (L.key === "clover") rank = clamp(rank * 0.55 + (1 - patch) * 0.55);
        if (L.key === "foxtail") rank = clamp(rank * 0.5 + (1 - patch) * 0.7 - 0.08);
        if (L.key === "lance") rank = clamp(rank * (q < 0.9 ? 0.6 : 1));
        const low = mix(L.key === "lance" ? 0.86 : 0.62, 1, smooth(0.4, 1.1, q));
        list.push([x, z, R() * TAU, mix(L.size[0], L.size[1], R()) * low, rank, mix(0.74, 1.3, noise(x * 0.8 + 3, z * 0.8 + 61)) * mix(0.85, 1.12, R()), R(), R(), mix(0.55, 1, smooth(0.1, 1.3, q)), 0, 0, 0]);
      }
      count += list.length;
      chunks.push(...toMeshes(geo, list, 4));
    }
    layers.push({ key: L.key, kind: "plant", plantDef: L, chunks, count });
  }

  return layers;
}
