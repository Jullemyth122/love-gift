// 1:1 Botanical flower models + universal text/name/sentence-to-flowers layout engine.
// Every petal, floret, stamen, and sepal is real 3D geometry that unfolds smoothly from a closed bud!
import * as THREE from "three";
import type { ColorName } from "@/lib/flower-spec";

const TAU = Math.PI * 2;
const GOLD = Math.PI * (3 - Math.sqrt(5));

export const rng = (s: number) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const round = (k: number, v: number) => 1 - k * (1 - Math.sqrt(Math.max(0, 1 - v * v)));

export class Geo {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  h: number[] = [];
  m: number[] = [];
  i: number[] = [];

  sheet(
    nu: number,
    nv: number,
    P: (u: number, v: number) => [number, number, number],
    o: { phi?: number; r0?: number; y0?: number; close?: number; part?: number; rnd?: number; even?: boolean } = {},
  ) {
    const { phi = 0, r0 = 0, y0 = 0, close = 0, part = 0, rnd = 0, even = false } = o;
    const base = this.p.length / 3;
    const e = 2e-3;
    for (let a = 0; a <= nu; a++) {
      for (let b = 0; b <= nv; b++) {
        const u = a / nu;
        const v = even ? -1 + (2 * b) / nv : -Math.cos((Math.PI * b) / nv);
        const q = P(u, v);
        const un = Math.min(u, 0.96);
        const A = P(un + e, v);
        const B = P(Math.max(un - e, 0), v);
        const C = P(un, Math.min(v + 0.02, 1));
        const D = P(un, Math.max(v - 0.02, -1));
        const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
        const ex = C[0] - D[0], ey = C[1] - D[1], ez = C[2] - D[2];
        let nx = ey * dz - ez * dy, ny = ez * dx - ex * dz, nz = ex * dy - ey * dx;
        const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) { nx = 0; ny = 1; nz = 0; } else { nx /= l; ny /= l; nz /= l; }
        this.p.push(q[0], q[1], q[2]);
        this.n.push(nx, ny, nz);
        this.uv.push(u, v);
        this.h.push(phi, r0, y0, close);
        this.m.push(part, rnd);
      }
    }
    const w = nv + 1;
    for (let a = 0; a < nu; a++) {
      for (let b = 0; b < nv; b++) {
        const k = base + a * w + b;
        this.i.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
      }
    }
  }

  bead(
    c: [number, number, number],
    n: [number, number, number],
    r: number,
    h: number,
    o: { sides?: number; part?: number; u?: number; rnd?: number; point?: number; low?: boolean } = {},
  ) {
    const { sides = 6, part = 1, u = 0, rnd = 0, point = 0.25, low = false } = o;
    const N = new THREE.Vector3(...n).normalize();
    const T = new THREE.Vector3(Math.abs(N.y) > 0.9 ? 1 : 0, Math.abs(N.y) > 0.9 ? 0 : 1, 0).cross(N).normalize();
    const B = new THREE.Vector3().crossVectors(N, T);
    const base = this.p.length / 3;
    const rings = low ? [[0.05, 0.95, 0.1], [0.72, 0.8, 0.7]] : [[0, 0.82, -0.1], [0.45, 1, 0.35], [0.86, 0.62, 0.8]];
    const top = (rings.length - 1) * sides;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      this.p.push(x, y, z);
      this.n.push(nx, ny, nz);
      this.uv.push(u, rnd * 2 - 1);
      this.h.push(0, 0, 0, 0);
      this.m.push(part, rnd);
    };
    for (const [t, rr, up] of rings) {
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const dx = T.x * ca + B.x * sa, dy = T.y * ca + B.y * sa, dz = T.z * ca + B.z * sa;
        const l = Math.hypot(1, up);
        put(
          c[0] + dx * r * rr + N.x * h * t,
          c[1] + dy * r * rr + N.y * h * t,
          c[2] + dz * r * rr + N.z * h * t,
          (dx + N.x * up) / l,
          (dy + N.y * up) / l,
          (dz + N.z * up) / l,
        );
      }
    }
    put(c[0] + N.x * h * (1 + point), c[1] + N.y * h * (1 + point), c[2] + N.z * h * (1 + point), N.x, N.y, N.z);
    for (let k = 0; k < rings.length - 1; k++) {
      for (let s = 0; s < sides; s++) {
        const a = base + k * sides + s, b = base + k * sides + ((s + 1) % sides);
        this.i.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
    for (let s = 0; s < sides; s++) {
      this.i.push(base + top + s, base + top + sides, base + top + ((s + 1) % sides));
    }
  }

  thread(
    pts: [number, number, number][],
    r0: number,
    r1: number,
    o: { part?: number; rnd?: number; sides?: number } = {},
  ) {
    const { part = 2, rnd = 0, sides = 3 } = o;
    const base = this.p.length / 3;
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], t = k / (n - 1), r = mix(r0, r1, t);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l; ty /= l; tz /= l;
      let sx = -tz, sz = tx;
      const m = Math.hypot(sx, sz);
      if (m < 0.05) { sx = 1; sz = 0; } else { sx /= m; sz /= m; }
      const qx = ty * sz, qy = tz * sx - tx * sz, qz = -ty * sx;
      for (let s = 0; s < sides; s++) {
        const g = (s / sides) * TAU, c = Math.cos(g), d = Math.sin(g);
        const nx = sx * c + qx * d, ny = qy * d, nz = sz * c + qz * d;
        this.p.push(pts[k][0] + nx * r, pts[k][1] + ny * r, pts[k][2] + nz * r);
        this.n.push(nx, ny, nz);
        this.uv.push(t * 0.85, rnd * 2 - 1);
        this.h.push(0, 0, 0, 0);
        this.m.push(part, rnd);
      }
    }
    for (let k = 0; k < n - 1; k++) {
      for (let s = 0; s < sides; s++) {
        const a = base + k * sides + s, b = base + k * sides + ((s + 1) % sides);
        this.i.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aHinge", new THREE.Float32BufferAttribute(this.h, 4));
    g.setAttribute("aPart", new THREE.Float32BufferAttribute(this.m, 2));
    g.setIndex(this.i);
    return g;
  }
}

export function petal(o: {
  len?: number;
  w: (u: number) => number;
  tip?: (v: number) => number;
  elev?: (u: number) => number;
  cup?: number;
  pleat?: number;
  pleatN?: number;
  ruffle?: number;
  ruffN?: number;
  ph?: number;
  roll?: number;
  sway?: number;
}): (u: number, v: number) => [number, number, number] {
  const { len = 1, w, tip = () => 1, elev = () => 0, cup = 0, pleat = 0, pleatN = 3, ruffle = 0, ruffN = 4, ph = 0, roll = 0, sway = 0 } = o;
  const N = 24, xs = [0], ys = [0];
  for (let k = 0; k < N; k++) {
    const a = elev((k + 0.5) / N);
    xs.push(xs[k] + (Math.cos(a) * len) / N);
    ys.push(ys[k] + (Math.sin(a) * len) / N);
  }
  return (u, v) => {
    const s = clamp(u * tip(v)) * N;
    const i = Math.min(N - 1, s | 0);
    const f = s - i;
    const hw = w(u) * len;
    const z = hw * v;
    let y = mix(ys[i], ys[i + 1], f);
    y += cup * hw * v * v + pleat * Math.cos(v * Math.PI * pleatN) * Math.sin(Math.PI * Math.min(u * 0.92 + 0.04, 1)) * len;
    y += ruffle * len * u * u * (Math.sin(v * ruffN + ph + u * 2.1) + 0.5 * Math.sin(v * ruffN * 2.3 + ph * 1.7)) + roll * z;
    return [mix(xs[i], xs[i + 1], f), y, z + sway * u * u * len];
  };
}

const ray = (W: number) => (u: number) => W * (0.34 + 0.66 * smooth(0, 0.34, u)) * (1 - 0.1 * u);
const spoon = (W: number, neck = 0.16, k = 0.6) => (u: number) => W * (neck + (1 - neck) * smooth(0, k, u)) * (1 - 0.1 * smooth(0.7, 1, u));
const lance = (W: number, k = 0.8) => (u: number) => W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u), k) * 0.985 + 0.012), 0.85);

function disc(g: Geo, R: () => number, o: { n: number; r: number; dome: number; y?: number; size: number; h: number; dimple?: number; sides?: number }) {
  const { n, r, dome, y = 0, size, h, dimple = 0, sides = 6 } = o;
  g.sheet(5, 14, (u, v) => {
    const a = v * Math.PI, q = u * r * 1.02;
    return [Math.cos(a) * q, y - 0.012 + dome * (1 - u * u) - dimple * Math.exp(-u * u * 9), -Math.sin(a) * q];
  }, { part: 1, even: true, rnd: 0.5 });
  for (let k = 0; k < n; k++) {
    const t = Math.sqrt((k + 0.5) / n), a = k * GOLD, q = t * r;
    const yy = y + dome * (1 - t * t) - dimple * Math.exp(-t * t * 9), sl = ((2 * dome * t) / r) * 0.8;
    const rr = size * (0.72 + 0.4 * t) * (0.9 + R() * 0.2);
    g.bead([Math.cos(a) * q, yy, Math.sin(a) * q], [Math.cos(a) * sl, 1, Math.sin(a) * sl], rr, h * (0.7 + 0.5 * t) * (0.85 + R() * 0.3), { u: t, rnd: R(), sides, low: n > 60 });
  }
}

function stamens(g: Geo, R: () => number, o: { n: number; r0: number; r1: number; h: number; thick?: number; bead?: number; y?: number }) {
  const { n, r0, r1, h, thick = 0.006, bead = 0.022, y = 0 } = o;
  for (let k = 0; k < n; k++) {
    const a = k * GOLD + R() * 0.3, t = Math.sqrt((k + 0.5) / n);
    const rr = mix(r0, r1, t) * (0.9 + R() * 0.2), hh = h * (1.15 - 0.5 * t) * (0.8 + R() * 0.4);
    const c = Math.cos(a), s = Math.sin(a), b = r0 * 0.55;
    g.thread([[c * b, y, s * b], [c * mix(b, rr, 0.55), y + hh * 0.65, s * mix(b, rr, 0.55)], [c * rr, y + hh, s * rr]], thick, thick * 0.7, { rnd: R() });
    g.bead([c * rr, y + hh, s * rr], [c * 0.8, 0.6, s * 0.8], bead * (0.8 + R() * 0.4), bead * 1.3, { part: 2, u: 1, rnd: R(), sides: 4, low: true });
  }
}

function sepals(g: Geo, R: () => number, n: number, len: number, W: number, y = -0.075) {
  for (let k = 0; k < n; k++) {
    g.sheet(3, 2, petal({ len, w: lance(W), elev: u => mix(-0.3, 0.05, u), cup: 0.3 }), { phi: ((k + R() * 0.2) / n) * TAU, y0: y, r0: 0.03, close: 1.1, part: 3, rnd: R() });
  }
}

type SpeciesKey = "forgetMeNot" | "daisy" | "calendula" | "poppy" | "cornflower" | "cosmos" | "rudbeckia" | "anemone" | "primrose" | "aster" | "dahlia" | "viola";

const models: Record<SpeciesKey, (g: Geo, R: () => number) => void> = {
  forgetMeNot(g, R) {
    for (let k = 0; k < 5; k++) g.sheet(6, 6, petal({ len: 0.93 + R() * 0.07, w: spoon(0.5 + R() * 0.03, 0.2, 0.62), tip: v => round(0.4, v), elev: u => mix(0.3, -0.12, u), cup: 0.1, roll: 0.1, ruffle: 0.012, ph: R() * 6 }), { phi: (k / 5) * TAU + R() * 0.06, r0: 0.07, close: 1.25, rnd: R() });
    for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU; g.bead([Math.cos(a) * 0.105, 0.03, Math.sin(a) * 0.105], [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 0.062, 0.06, { u: 0.9, rnd: R() }); }
    g.bead([0, -0.01, 0], [0, 1, 0], 0.07, 0.025, { u: 0, rnd: 0 });
    sepals(g, R, 5, 0.42, 0.22);
  },
  daisy(g, R) {
    const n = 21;
    for (let k = 0; k < n; k++) {
      const l = k % 2, L = (0.74 - l * 0.03) * (0.93 + R() * 0.11), e = R() * 0.2 - 0.1;
      g.sheet(6, 4, petal({ len: L, w: ray(0.145 + R() * 0.03), tip: v => round(0.1, v) - 0.018 * Math.cos(v * 9.4), elev: u => mix(0.2 + l * 0.09, -0.16 + e, u), cup: -0.28, pleat: 0.007, pleatN: 2, sway: (R() - 0.5) * 0.1 }), { phi: ((k + (R() - 0.5) * 0.42) / n) * TAU, r0: 0.245, y0: -l * 0.018, close: 1.2, rnd: R() });
    }
    disc(g, R, { n: 130, r: 0.275, dome: 0.1, y: 0.012, size: 0.021, h: 0.034, dimple: 0.035, sides: 5 });
    sepals(g, R, 11, 0.34, 0.16);
  },
  calendula(g, R) {
    [[17, 0.98, 0.205, 0.02, 0], [16, 0.84, 0.21, 0.24, 0.03], [14, 0.67, 0.215, 0.48, 0.06], [11, 0.48, 0.23, 0.78, 0.085], [7, 0.3, 0.25, 1.06, 0.1]].forEach(([n, L, W, e, y], q) => {
      for (let k = 0; k < n; k++) g.sheet(5, 4, petal({ len: L * (0.9 + R() * 0.16) * 0.93, w: u => W * (0.95 + q * 0.1) * (0.3 + 0.7 * smooth(0, 0.42, u)) * (1 - 0.88 * Math.pow(smooth(0.5, 1, u), 1.15)), elev: u => mix(e + 0.22, e - 0.2 + (R() - 0.5) * 0.02, u), cup: 0.42, sway: (R() - 0.5) * 0.12, pleat: 0.006, pleatN: 2 }), { phi: ((k + q * 0.5 + (R() - 0.5) * 0.34) / n) * TAU, r0: 0.05, y0: y, close: 1.15 - e * 0.6, rnd: R() });
    });
    disc(g, R, { n: 30, r: 0.12, dome: 0.05, y: 0.13, size: 0.022, h: 0.05, sides: 5 });
    sepals(g, R, 11, 0.36, 0.15);
  },
  poppy(g, R) {
    for (let k = 0; k < 4; k++) {
      const o = k % 2;
      g.sheet(11, 16, petal({ len: (o ? 0.9 : 1) * (0.95 + R() * 0.08), w: spoon(0.78 - o * 0.08, 0.1, 0.74), tip: v => round(0.3, v) + 0.018 * Math.sin(v * 14 + k), elev: u => mix(0.95, 0.02 + o * 0.12, smooth(0, 0.75, u)), cup: 0.1, ruffle: 0.032, ruffN: 6.5, ph: R() * 6, pleat: 0.006, pleatN: 7 }), { phi: (k / 4) * TAU + R() * 0.12, r0: 0.04, y0: o * 0.02, close: 0.72, rnd: R() });
    }
    g.bead([0, 0.04, 0], [0, 1, 0], 0.105, 0.17, { part: 3, sides: 10, rnd: 0.4, point: 0 });
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; g.thread([[0, 0.215, 0], [Math.cos(a) * 0.06, 0.217, Math.sin(a) * 0.06], [Math.cos(a) * 0.115, 0.196, Math.sin(a) * 0.115]], 0.012, 0.009, { part: 2, rnd: 1 }); }
    stamens(g, R, { n: 88, r0: 0.13, r1: 0.33, h: 0.19, bead: 0.024, y: 0.05 });
  },
  cornflower(g, R) {
    for (let l = 0; l < 2; l++) {
      const n = l ? 7 : 10;
      for (let k = 0; k < n; k++) {
        const lobes = 5 + ((R() * 2) | 0);
        g.sheet(6, lobes * 2, petal({ len: (l ? 0.72 : 0.97) * (0.9 + R() * 0.15), w: u => 0.035 + (0.3 + R() * 0.01) * Math.pow(smooth(0.3, 1.02, u), 1.25), tip: v => { const q = (v * 0.5 + 0.5) * lobes; return 1 - 0.36 * Math.abs(2 * (q - Math.floor(q)) - 1) - 0.1 * v * v; }, elev: u => mix(0.62 + l * 0.3, 0.12 + l * 0.28, u), cup: 0.85, sway: (R() - 0.5) * 0.16 }), { phi: ((k + l * 0.5 + (R() - 0.5) * 0.35) / n) * TAU, r0: 0.06, y0: l * 0.04, close: 0.95 - l * 0.3, rnd: R(), even: true });
      }
    }
    for (let k = 0; k < 34; k++) {
      const a = k * GOLD, t = Math.sqrt((k + 0.5) / 34), q = 0.24 * t, c = Math.cos(a), s = Math.sin(a), hh = 0.25 * (1.1 - 0.35 * t);
      g.thread([[c * q * 0.5, 0.04, s * q * 0.5], [c * q, hh * 0.7 + 0.04, s * q], [c * (q + 0.05 * t), hh + 0.04, s * (q + 0.05 * t)], [c * (q + 0.1 * t + 0.02), hh + 0.035, s * (q + 0.1 * t + 0.02)]], 0.017, 0.009, { rnd: R() });
      g.bead([c * (q + 0.1 * t + 0.02), hh + 0.035, s * (q + 0.1 * t + 0.02)], [c, 0.5, s], 0.016, 0.02, { part: 2, u: 1, rnd: R(), sides: 4, low: true });
    }
    g.bead([0, -0.24, 0], [0, 1, 0], 0.13, 0.26, { part: 3, sides: 9, rnd: 0.6, point: 0 });
  },
  cosmos(g, R) {
    for (let k = 0; k < 8; k++) g.sheet(8, 9, petal({ len: 0.86 * (0.95 + R() * 0.08), w: spoon(0.36 + R() * 0.03, 0.2, 0.7), tip: v => round(0.15, v) - 0.05 * (0.5 - 0.5 * Math.cos((v + 1) * Math.PI * 3)) * (1 - Math.abs(v) * 0.5), elev: u => mix(0.26 + (k % 2) * 0.1, -0.08, u), cup: 0.06, pleat: 0.013, pleatN: 4, ruffle: 0.012, ph: R() * 6 }), { phi: (k / 8) * TAU + (R() - 0.5) * 0.1, r0: 0.13, y0: (k % 2) * 0.014, close: 1.15, rnd: R() });
    disc(g, R, { n: 48, r: 0.165, dome: 0.055, y: 0.02, size: 0.021, h: 0.062, sides: 5 });
    sepals(g, R, 8, 0.36, 0.14);
  },
  rudbeckia(g, R) {
    for (let k = 0; k < 14; k++) g.sheet(7, 4, petal({ len: 0.76 * (0.92 + R() * 0.13), w: u => 0.2 * (0.3 + 0.7 * smooth(0, 0.4, u)) * (1 - 0.5 * smooth(0.6, 1, u)), tip: v => round(0.14, v) - 0.02 * Math.cos(v * 7), elev: u => mix(0.16 + (k % 2) * 0.09, -0.3, u), cup: -0.2, pleat: 0.01, pleatN: 2, sway: (R() - 0.5) * 0.12 }), { phi: ((k + (R() - 0.5) * 0.3) / 14) * TAU, r0: 0.2, close: 1.25, rnd: R() });
    disc(g, R, { n: 110, r: 0.25, dome: 0.23, y: 0, size: 0.023, h: 0.046, sides: 5 });
    sepals(g, R, 10, 0.42, 0.17);
  },
  anemone(g, R) {
    for (let l = 0; l < 2; l++) for (let k = 0; k < (l ? 5 : 7); k++) g.sheet(8, 8, petal({ len: (l ? 0.84 : 0.98) * (0.94 + R() * 0.1), w: u => (0.41 + R() * 0.004) * (0.22 + 0.78 * smooth(0, 0.52, u)) * (1 - 0.32 * smooth(0.62, 1, u)), tip: v => round(0.22, v), elev: u => mix(0.5 + l * 0.2, 0.0 + l * 0.2, u), cup: 0.2, ruffle: 0.016, ph: R() * 6, pleat: 0.004, pleatN: 5 }), { phi: ((k + l * 0.5 + (R() - 0.5) * 0.18) / (l ? 5 : 7)) * TAU, r0: 0.05, y0: l * 0.03, close: 1, rnd: R() });
    for (let k = 0; k < 60; k++) { const t = Math.sqrt((k + 0.5) / 60), a = k * GOLD, y = 0.05 + 0.12 * Math.sqrt(1 - t * t * 0.9); g.bead([Math.cos(a) * t * 0.125, y, Math.sin(a) * t * 0.125], [Math.cos(a) * t, 0.8, Math.sin(a) * t], 0.018, 0.022, { part: 2, u: 0.97, rnd: R(), sides: 4, low: true }); }
    stamens(g, R, { n: 74, r0: 0.18, r1: 0.33, h: 0.12, bead: 0.02, y: 0.05 });
  },
  primrose(g, R) {
    for (let k = 0; k < 5; k++) g.sheet(8, 8, petal({ len: 0.95 + R() * 0.05, w: spoon(0.52, 0.15, 0.72), tip: v => round(0.26, v) - 0.17 * Math.exp(-v * v * 9), elev: u => mix(0.28, -0.06, u), cup: 0.05, pleat: 0.008, pleatN: 2, roll: 0.06, ruffle: 0.016, ph: R() * 6 }), { phi: (k / 5) * TAU + R() * 0.05, r0: 0.06, close: 1.2, rnd: R() });
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; g.bead([Math.cos(a) * 0.05, 0.01, Math.sin(a) * 0.05], [Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2], 0.03, 0.04, { u: 0.8, rnd: R(), sides: 5 }); }
    g.bead([0, 0, 0], [0, 1, 0], 0.03, 0.05, { part: 3, rnd: 0.9 });
    sepals(g, R, 5, 0.46, 0.2);
  },
  aster(g, R) {
    for (let l = 0; l < 2; l++) {
      const n = l ? 19 : 23;
      for (let k = 0; k < n; k++) g.sheet(5, 2, petal({ len: (l ? 0.7 : 0.78) * (0.9 + R() * 0.16), w: ray(0.082 + R() * 0.014), tip: v => round(0.07, v), elev: u => mix(0.24 + l * 0.14, -0.1 + l * 0.1 + R() * 0.02, u), cup: -0.3, sway: (R() - 0.5) * 0.16 }), { phi: ((k + l * 0.5 + (R() - 0.5) * 0.55) / n) * TAU, r0: 0.2, y0: l * 0.02, close: 1.2, rnd: R() });
    }
    disc(g, R, { n: 74, r: 0.215, dome: 0.07, y: 0.03, size: 0.021, h: 0.05, sides: 5 });
    sepals(g, R, 11, 0.36, 0.13);
  },
  dahlia(g, R) {
    const n = 92;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), e = mix(1.45, -0.06, Math.pow(t, 0.62)), L = mix(0.15, 0.96, Math.pow(t, 0.78));
      g.sheet(5, 4, petal({ len: L * (0.96 + R() * 0.08), w: lance(mix(0.42, 0.185, Math.pow(t, 0.5)), 0.66), elev: u => mix(e + 0.3, e - 0.22, u), cup: mix(1.1, 0.75, t) }), { phi: k * GOLD, r0: 0.02 + 0.06 * t, y0: 0.2 * (1 - t), close: (1.5 - e) * 0.78, rnd: R() });
    }
    sepals(g, R, 8, 0.4, 0.2, -0.05);
  },
  viola(g, R) {
    const q = (phi: number, len: number, W: number, part: number, e: number, y: number) =>
      g.sheet(8, 8, petal({ len, w: spoon(W, 0.18, 0.66), tip: v => round(0.3, v), elev: u => mix(e + 0.22, e - 0.12, u), cup: 0.06, ruffle: 0.016, ph: R() * 6 }), { phi, r0: 0.035, y0: y, close: 1.15, part, rnd: R() });
    q(Math.PI / 2 - 0.42, 1, 0.6, 0, 0.1, -0.03);
    q(Math.PI / 2 + 0.42, 0.98, 0.6, 0, 0.14, -0.015);
    q(-0.16, 0.9, 0.56, 4, 0.06, 0.01);
    q(Math.PI + 0.16, 0.9, 0.56, 4, 0.06, 0.015);
    q(-Math.PI / 2, 0.9, 0.74, 4, -0.02, 0.035);
    g.bead([0, 0.03, 0], [0, 1, -0.4], 0.05, 0.06, { u: 0.95, rnd: 0.6 });
    for (const s of [-1, 1]) g.bead([s * 0.07, 0.035, 0], [s, 0.6, 0], 0.034, 0.05, { part: 5, u: 0.5, rnd: 0.5 });
    sepals(g, R, 5, 0.4, 0.2);
  },
};

export interface MeadowSpecies {
  id: number;
  key: SpeciesKey;
  name: string;
  latin: string;
  R: number;
  pack: number;
  hue: string;
  turn: number;
  c: [string, string, string];
  k: [number, number, number, number];
  bl: [number, number, number, number];
  blc: string;
  alt?: [string, string, string];
  ce: string;
  cr: string;
  st: string;
  sf: string;
  geometry: THREE.BufferGeometry;
  uniforms: Record<string, { value: THREE.Color | THREE.Vector4 }>;
  petalColor: THREE.Color;
  material?: THREE.ShaderMaterial;
}

const RAW_SPECIES: Omit<MeadowSpecies, "id" | "geometry" | "uniforms" | "petalColor" | "material">[] = [
  { key: "forgetMeNot", name: "Forget-me-not", latin: "Myosotis sylvatica", R: 0.215, pack: 0.74, hue: "blue", turn: 0.25, c: ["#fff2a0", "#4a92ee", "#78b4fb"], k: [0.24, 0.5, 9, 0.17], bl: [0, 0.1, 0, 0.18], blc: "#ffffff", ce: "#6a4a10", cr: "#ffd23a", st: "#ffd23a", sf: "#ffe88a" },
  { key: "daisy", name: "Ox-eye daisy", latin: "Leucanthemum vulgare", R: 0.39, pack: 0.7, hue: "white", turn: 0.2, c: ["#dcc6ae", "#ebe5df", "#f4f0ec"], k: [0.3, 0.6, 5, 0.16], bl: [0, 0.1, 0, 0.2], blc: "#ffffff", ce: "#d98f12", cr: "#ffc51e", st: "#ffc51e", sf: "#ffe07a" },
  { key: "calendula", name: "Pot marigold", latin: "Calendula officinalis", R: 0.375, pack: 0.7, hue: "orange", turn: 0.18, c: ["#b83204", "#f27d0e", "#ffa02a"], k: [0.62, 0.66, 5, 0.2], bl: [0, 0.1, 0, 0.2], blc: "#b03008", ce: "#a52a0a", cr: "#e85d10", st: "#e85d10", sf: "#e85d10" },
  { key: "poppy", name: "Common poppy", latin: "Papaver rhoeas", R: 0.44, pack: 0.72, hue: "red", turn: 0.15, c: ["#9c0806", "#d6190c", "#ee3a20"], k: [0.42, 0.6, 16, 0.2], bl: [0.34, 0.1, 0.2, 0.5], blc: "#14060c", ce: "#3a4420", cr: "#3a4420", st: "#1b1522", sf: "#241a2c" },
  { key: "cornflower", name: "Cornflower", latin: "Centaurea cyanus", R: 0.37, pack: 0.74, hue: "blue", turn: 0.22, c: ["#5f6fe8", "#3e62ff", "#6c92ff"], k: [0.35, 0.7, 8, 0.16], bl: [0, 0.1, 0, 0.15], blc: "#ffffff", ce: "#5a2aa8", cr: "#7a3cc8", st: "#e6d8ff", sf: "#7436c4" },
  { key: "cosmos", name: "Garden cosmos", latin: "Cosmos bipinnatus", R: 0.42, pack: 0.74, hue: "pink", turn: 0.2, c: ["#c42a8a", "#ec7cc0", "#fba6d8"], k: [0.38, 0.45, 8, 0.24], bl: [0, 0.1, 0, 0.22], blc: "#ffffff", ce: "#c98a10", cr: "#ffc928", st: "#ffc928", sf: "#ffc928" },
  { key: "rudbeckia", name: "Black-eyed Susan", latin: "Rudbeckia hirta", R: 0.4, pack: 0.7, hue: "yellow", turn: 0.2, c: ["#a8400a", "#f5a80c", "#ffc62a"], k: [0.42, 0.55, 5, 0.18], bl: [0, 0.1, 0, 0.22], blc: "#7a2a06", ce: "#2c140c", cr: "#5a2c14", st: "#5a2c14", sf: "#5a2c14" },
  { key: "anemone", name: "Poppy anemone", latin: "Anemone coronaria", R: 0.41, pack: 0.74, hue: "violet", turn: 0.16, c: ["#f6f0ff", "#7a52f0", "#9a7cff"], k: [0.34, 0.6, 14, 0.18], bl: [0, 0.1, 0, 0.25], blc: "#ffffff", ce: "#14101e", cr: "#14101e", st: "#161227", sf: "#3c2f78" },
  { key: "primrose", name: "Primrose", latin: "Primula vulgaris", R: 0.31, pack: 0.74, hue: "lemon", turn: 0.24, c: ["#f6cf3c", "#f3e68e", "#f8f0bc"], k: [0.5, 0.6, 7, 0.14], bl: [0.33, 0.045, 0, 0.18], blc: "#f4ab00", ce: "#8a8a18", cr: "#e8b010", st: "#ffc814", sf: "#ffc814" },
  { key: "aster", name: "Michaelmas daisy", latin: "Aster amellus", R: 0.35, pack: 0.7, hue: "violet", turn: 0.26, c: ["#b79cf4", "#a98bff", "#cdb9ff"], k: [0.25, 0.6, 4, 0.12], bl: [0, 0.1, 0, 0.18], blc: "#ffffff", ce: "#d8a012", cr: "#ffbe1e", st: "#ffbe1e", sf: "#ffe07a" },
  { key: "dahlia", name: "Dahlia", latin: "Dahlia pinnata", R: 0.41, pack: 0.72, hue: "pink", turn: 0.14, c: ["#6e0634", "#cf1a66", "#ff5c9e"], k: [0.66, 0.62, 5, 0.16], bl: [0, 0.1, 0, 0.25], blc: "#ffffff", ce: "#7a0a3a", cr: "#b0145a", st: "#b0145a", sf: "#b0145a" },
  { key: "viola", name: "Heartsease", latin: "Viola tricolor", R: 0.33, pack: 0.76, hue: "duo", turn: 0.1, c: ["#7a3fd8", "#8d4df0", "#b184ff"], k: [0.3, 0.6, 9, 0.16], bl: [0.46, 0.1, 1, 0.25], blc: "#2a0c52", alt: ["#ffb90a", "#ffe14a", "#fff0a0"], ce: "#ffb000", cr: "#ffd23a", st: "#ffd23a", sf: "#ffd23a" },
];

const C = (h: string) => new THREE.Color(h);
let cachedSpecies: MeadowSpecies[] | null = null;

export function getMeadowSpecies(): MeadowSpecies[] {
  if (cachedSpecies) return cachedSpecies;
  cachedSpecies = RAW_SPECIES.map((raw, id) => {
    const g = new Geo();
    models[raw.key](g, rng(101 + id * 37));
    const geometry = g.build();
    const a = raw.alt || raw.c;
    const uniforms: Record<string, { value: THREE.Color | THREE.Vector4 }> = {
      uC0: { value: C(raw.c[0]) }, uC1: { value: C(raw.c[1]) }, uC2: { value: C(raw.c[2]) },
      uA0: { value: C(a[0]) }, uA1: { value: C(a[1]) }, uA2: { value: C(a[2]) },
      uK: { value: new THREE.Vector4(...raw.k) }, uBl: { value: new THREE.Vector4(...raw.bl) }, uBlC: { value: C(raw.blc) },
      uCe: { value: C(raw.ce) }, uCr: { value: C(raw.cr) }, uSt: { value: C(raw.st) }, uSf: { value: C(raw.sf) },
    };
    return { ...raw, id, geometry, uniforms, petalColor: C(raw.c[1]) };
  });
  return cachedSpecies;
}

/** Maps Aphrodite prompt ColorNames to matching botanical species indices. */
const COLOR_SPECIES_MAP: Record<ColorName, number[]> = {
  blue: [0, 4],       // Forget-me-not, Cornflower
  white: [1, 8],      // Ox-eye daisy, Primrose
  orange: [2, 6],     // Pot marigold, Black-eyed Susan
  red: [3, 10],       // Common poppy, Dahlia
  pink: [5, 10],      // Garden cosmos, Dahlia
  yellow: [6, 8, 2],  // Black-eyed Susan, Primrose, Pot marigold
  lavender: [7, 9, 11], // Poppy anemone, Michaelmas daisy, Heartsease
};

export function initialSpeciesForGlyphs(count: number, colors?: ColorName[]): number[] {
  const pool: number[] = [];
  if (colors && colors.length) {
    for (const c of colors) {
      for (const id of COLOR_SPECIES_MAP[c] || []) {
        if (!pool.includes(id)) pool.push(id);
      }
    }
  }
  // Iconic 2027-in-Flowers default sequence when no specific colors were requested: blue, white, blue, orange, pink, violet, gold, red...
  const defaultOrder = [0, 1, 0, 2, 5, 7, 6, 3, 4, 9, 10, 11];
  const src = pool.length ? pool : defaultOrder;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(src[i % src.length]);
  }
  return out;
}

// ---------------------------------------------------------------- Universal Glyph & Sentence Layout

export interface GlyphPoint {
  x: number;
  z: number;
  o: number;
  w: number;
}

export interface FlowerSpot {
  x: number;
  z: number;
  r: number;
  o: number;
  stray?: boolean;
}

export interface GlyphGroup {
  id: number;
  label: string;
  cx: number;
  cz: number;
  halfW: number;
  halfH: number;
  flowerScale: number;
  strokeWidth: number;
  points: GlyphPoint[];
}

export interface TextMeadowLayout {
  glyphs: GlyphGroup[];
  core: { x0: number; x1: number; z0: number; z1: number };
  area: { x0: number; x1: number; z0: number; z1: number };
  span: [number, number];
  isWide: boolean;
}

const spline = (pts: [number, number][], n = 64, closed = false): [number, number][] =>
  new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), closed, "centripetal")
    .getSpacedPoints(n)
    .map(p => [p.x, p.y]);

const seg = (x0: number, y0: number, x1: number, y1: number, n = 28): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([mix(x0, x1, t), mix(y0, y1, t)]);
  }
  return out;
};

const arc = (cx: number, cy: number, rx: number, ry: number, a0Deg: number, a1Deg: number, n = 44): [number, number][] => {
  const out: [number, number][] = [];
  const a0 = (a0Deg * Math.PI) / 180;
  const a1 = (a1Deg * Math.PI) / 180;
  for (let i = 0; i <= n; i++) {
    const a = mix(a0, a1, i / n);
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
};

const ICONIC_DIGITS: Record<string, () => [number, number][][]> = {
  "2": () => [
    spline([[-0.86, 0.42], [-0.66, 0.78], [-0.12, 0.97], [0.44, 0.89], [0.8, 0.54], [0.7, 0.1], [0.28, -0.26], [-0.28, -0.6], [-0.84, -0.9]], 110),
    spline([[-0.84, -0.93], [-0.2, -0.91], [0.35, -0.94], [0.92, -0.9]], 44),
  ],
  "0": () => [
    spline(Array.from({ length: 12 }, (_, i) => {
      const a = Math.PI * 0.5 + (i / 12) * TAU;
      return [Math.cos(a) * 0.86, Math.sin(a) * 0.96] as [number, number];
    }), 140, true),
  ],
  "7": () => [
    spline([[-0.88, 0.9], [-0.3, 0.93], [0.3, 0.9], [0.86, 0.92]], 46),
    spline([[0.84, 0.86], [0.56, 0.36], [0.2, -0.14], [-0.06, -0.56], [-0.22, -0.98]], 76),
  ],
};

interface VectorGlyphDef {
  /** Relative horizontal width factor (1.0 ≈ standard letter width). */
  adv: number;
  /** Centerline strokes in normalized coords: y ∈ [-1, +1] (bottom..top), x ∈ [-adv*0.86, +adv*0.86]. */
  strokes: () => [number, number][][];
}

/**
 * Hand-crafted single-stroke botanical vector alphabet (A–Z, 0–9, punctuation & heart).
 * Sculpted with wide, generous dark-emerald internal counters just like the iconic "2027" digits so
 * EVERY letter stays razor-crisp and unmistakable at any size (4-letter names, long sentences, mobile portrait).
 */
const VECTOR_GLYPHS: Record<string, VectorGlyphDef> = {
  A: {
    adv: 1.04,
    strokes: () => [
      seg(-0.88, -0.98, 0.0, 0.98, 36),
      seg(0.0, 0.98, 0.88, -0.98, 36),
      seg(-0.48, -0.24, 0.48, -0.24, 20),
    ],
  },
  B: {
    adv: 1.0,
    strokes: () => [
      seg(-0.76, 0.98, -0.76, -0.98, 36),
      spline([[-0.76, 0.98], [0.16, 0.98], [0.68, 0.78], [0.72, 0.46], [0.52, 0.16], [0.06, 0.06], [-0.76, 0.06]], 48),
      spline([[-0.76, 0.04], [0.22, 0.04], [0.78, -0.16], [0.84, -0.52], [0.64, -0.84], [0.18, -0.98], [-0.76, -0.98]], 52),
    ],
  },
  C: {
    adv: 1.0,
    strokes: () => [
      arc(0.08, 0.0, 0.86, 0.98, 46, 314, 68),
    ],
  },
  D: {
    adv: 1.02,
    strokes: () => [
      seg(-0.78, 0.98, -0.78, -0.98, 36),
      spline([[-0.78, 0.98], [0.06, 0.98], [0.68, 0.66], [0.86, 0.0], [0.68, -0.66], [0.06, -0.98], [-0.78, -0.98]], 64),
    ],
  },
  E: {
    adv: 0.94,
    strokes: () => [
      seg(-0.74, 0.98, -0.74, -0.98, 36),
      seg(-0.74, 0.98, 0.78, 0.98, 28),
      seg(-0.74, 0.02, 0.52, 0.02, 22),
      seg(-0.74, -0.98, 0.80, -0.98, 28),
    ],
  },
  F: {
    adv: 0.90,
    strokes: () => [
      seg(-0.72, 0.98, -0.72, -0.98, 36),
      seg(-0.72, 0.98, 0.78, 0.98, 28),
      seg(-0.72, 0.04, 0.50, 0.04, 22),
    ],
  },
  G: {
    adv: 1.04,
    strokes: () => [
      arc(0.04, 0.0, 0.88, 0.98, 46, 344, 72),
      seg(0.86, -0.16, 0.14, -0.16, 18),
      seg(0.86, -0.16, 0.86, -0.66, 16),
    ],
  },
  H: {
    adv: 1.0,
    strokes: () => [
      seg(-0.78, 0.98, -0.78, -0.98, 36),
      seg(0.78, 0.98, 0.78, -0.98, 36),
      seg(-0.78, 0.04, 0.78, 0.04, 28),
    ],
  },
  I: {
    adv: 0.56,
    strokes: () => [
      seg(-0.46, 0.98, 0.46, 0.98, 18),
      seg(0.0, 0.98, 0.0, -0.98, 36),
      seg(-0.46, -0.98, 0.46, -0.98, 18),
    ],
  },
  J: {
    adv: 0.88,
    strokes: () => [
      seg(-0.32, 0.98, 0.66, 0.98, 20),
      spline([[0.36, 0.98], [0.36, -0.32], [0.22, -0.80], [-0.20, -0.98], [-0.62, -0.78], [-0.74, -0.44]], 56),
    ],
  },
  K: {
    adv: 1.0,
    strokes: () => [
      seg(-0.76, 0.98, -0.76, -0.98, 36),
      seg(0.78, 0.98, -0.72, -0.06, 32),
      seg(-0.18, 0.28, 0.80, -0.98, 30),
    ],
  },
  L: {
    adv: 0.88,
    strokes: () => [
      seg(-0.72, 0.98, -0.72, -0.98, 36),
      seg(-0.72, -0.98, 0.76, -0.98, 28),
    ],
  },
  M: {
    adv: 1.28,
    strokes: () => [
      seg(-1.06, -0.98, -1.06, 0.98, 36),
      seg(-1.06, 0.96, 0.0, -0.32, 32),
      seg(0.0, -0.32, 1.06, 0.96, 32),
      seg(1.06, 0.98, 1.06, -0.98, 36),
    ],
  },
  N: {
    adv: 1.08,
    strokes: () => [
      seg(-0.86, -0.98, -0.86, 0.98, 36),
      seg(-0.84, 0.94, 0.84, -0.94, 42),
      seg(0.86, -0.98, 0.86, 0.98, 36),
    ],
  },
  "Ñ": {
    adv: 1.08,
    strokes: () => [
      seg(-0.86, -0.98, -0.86, 0.74, 32),
      seg(-0.84, 0.70, 0.84, -0.94, 38),
      seg(0.86, -0.98, 0.86, 0.74, 32),
      spline([[-0.56, 1.04], [-0.22, 1.20], [0.22, 1.00], [0.56, 1.16]], 24),
    ],
  },
  O: {
    adv: 1.04,
    strokes: () => ICONIC_DIGITS["0"](),
  },
  P: {
    adv: 0.96,
    strokes: () => [
      seg(-0.74, 0.98, -0.74, -0.98, 36),
      spline([[-0.74, 0.98], [0.20, 0.98], [0.76, 0.74], [0.78, 0.36], [0.56, 0.04], [0.10, -0.06], [-0.74, -0.06]], 50),
    ],
  },
  Q: {
    adv: 1.06,
    strokes: () => [
      ...ICONIC_DIGITS["0"](),
      seg(0.24, -0.44, 0.96, -1.04, 18),
    ],
  },
  R: {
    adv: 1.0,
    strokes: () => [
      seg(-0.76, 0.98, -0.76, -0.98, 36),
      spline([[-0.76, 0.98], [0.18, 0.98], [0.74, 0.74], [0.76, 0.36], [0.54, 0.04], [0.08, -0.06], [-0.76, -0.06]], 50),
      seg(0.10, -0.06, 0.80, -0.98, 28),
    ],
  },
  S: {
    adv: 0.98,
    strokes: () => [
      spline([
        [0.70, 0.66], [0.34, 0.96], [-0.26, 0.96], [-0.70, 0.68], [-0.68, 0.30],
        [-0.18, 0.06], [0.32, -0.08], [0.76, -0.34], [0.74, -0.74], [0.30, -0.98],
        [-0.32, -0.98], [-0.76, -0.66],
      ], 84),
    ],
  },
  T: {
    adv: 0.98,
    strokes: () => [
      seg(-0.86, 0.98, 0.86, 0.98, 30),
      seg(0.0, 0.98, 0.0, -0.98, 36),
    ],
  },
  U: {
    adv: 1.02,
    strokes: () => [
      spline([[-0.80, 0.98], [-0.80, -0.22], [-0.64, -0.76], [0.0, -0.98], [0.64, -0.76], [0.80, -0.22], [0.80, 0.98]], 72),
    ],
  },
  V: {
    adv: 1.04,
    strokes: () => [
      seg(-0.88, 0.98, 0.0, -0.98, 36),
      seg(0.0, -0.98, 0.88, 0.98, 36),
    ],
  },
  W: {
    adv: 1.34,
    strokes: () => [
      seg(-1.12, 0.98, -0.58, -0.98, 34),
      seg(-0.58, -0.98, 0.0, 0.28, 28),
      seg(0.0, 0.28, 0.58, -0.98, 28),
      seg(0.58, -0.98, 1.12, 0.98, 34),
    ],
  },
  X: {
    adv: 1.0,
    strokes: () => [
      seg(-0.82, 0.98, 0.82, -0.98, 38),
      seg(0.82, 0.98, -0.82, -0.98, 38),
    ],
  },
  Y: {
    adv: 1.0,
    strokes: () => [
      seg(-0.84, 0.98, 0.0, 0.04, 26),
      seg(0.84, 0.98, 0.0, 0.04, 26),
      seg(0.0, 0.04, 0.0, -0.98, 24),
    ],
  },
  Z: {
    adv: 0.96,
    strokes: () => [
      seg(-0.78, 0.98, 0.78, 0.98, 28),
      seg(0.78, 0.96, -0.78, -0.96, 40),
      seg(-0.78, -0.98, 0.78, -0.98, 28),
    ],
  },
  "0": { adv: 1.02, strokes: () => ICONIC_DIGITS["0"]() },
  "1": {
    adv: 0.72,
    strokes: () => [
      seg(-0.46, 0.54, 0.06, 0.98, 18),
      seg(0.06, 0.98, 0.06, -0.98, 36),
      seg(-0.46, -0.98, 0.56, -0.98, 20),
    ],
  },
  "2": { adv: 1.02, strokes: () => ICONIC_DIGITS["2"]() },
  "3": {
    adv: 0.96,
    strokes: () => [
      spline([[-0.66, 0.68], [-0.22, 0.98], [0.40, 0.94], [0.74, 0.62], [0.64, 0.24], [0.16, 0.06], [-0.14, 0.04]], 46),
      spline([[-0.14, 0.04], [0.30, 0.0], [0.78, -0.26], [0.78, -0.68], [0.38, -0.98], [-0.28, -0.98], [-0.72, -0.66]], 50),
    ],
  },
  "4": {
    adv: 1.02,
    strokes: () => [
      seg(0.36, 0.98, -0.82, -0.24, 30),
      seg(-0.82, -0.24, 0.84, -0.24, 28),
      seg(0.36, 0.98, 0.36, -0.98, 36),
    ],
  },
  "5": {
    adv: 0.96,
    strokes: () => [
      seg(0.70, 0.98, -0.66, 0.98, 24),
      seg(-0.66, 0.98, -0.72, 0.14, 20),
      spline([[-0.72, 0.14], [-0.16, 0.28], [0.44, 0.18], [0.78, -0.18], [0.76, -0.64], [0.34, -0.98], [-0.30, -0.98], [-0.74, -0.68]], 58),
    ],
  },
  "6": {
    adv: 1.0,
    strokes: () => [
      spline([[0.64, 0.72], [0.22, 0.98], [-0.42, 0.82], [-0.78, 0.24], [-0.82, -0.40], [-0.52, -0.88], [0.06, -0.98], [0.64, -0.78], [0.78, -0.32], [0.54, 0.08], [-0.04, 0.18], [-0.62, -0.02]], 82),
    ],
  },
  "7": { adv: 1.0, strokes: () => ICONIC_DIGITS["7"]() },
  "8": {
    adv: 1.0,
    strokes: () => [
      arc(0.0, 0.50, 0.64, 0.48, 0, 360, 48),
      arc(0.0, -0.48, 0.74, 0.50, 0, 360, 52),
    ],
  },
  "9": {
    adv: 1.0,
    strokes: () => [
      spline([[-0.64, -0.72], [-0.22, -0.98], [0.42, -0.82], [0.78, -0.24], [0.82, 0.40], [0.52, 0.88], [-0.06, 0.98], [-0.64, 0.78], [-0.78, 0.32], [-0.54, -0.08], [0.04, -0.18], [0.62, 0.02]], 82),
    ],
  },
  "&": {
    adv: 1.08,
    strokes: () => [
      spline([
        [0.84, -0.96], [-0.36, 0.22], [-0.56, 0.68], [-0.26, 0.98], [0.22, 0.96],
        [0.44, 0.66], [0.22, 0.30], [-0.54, -0.18], [-0.82, -0.58], [-0.52, -0.96],
        [0.14, -0.94], [0.78, -0.34],
      ], 86),
    ],
  },
  "♥": {
    adv: 1.12,
    strokes: () => [
      spline([
        [0.0, -0.96], [-0.66, -0.34], [-0.96, 0.26], [-0.76, 0.82], [-0.28, 0.96],
        [0.0, 0.58], [0.28, 0.96], [0.76, 0.82], [0.96, 0.26], [0.66, -0.34], [0.0, -0.96],
      ], 88),
    ],
  },
  "♡": { adv: 1.12, strokes: () => VECTOR_GLYPHS["♥"].strokes() },
  "!": {
    adv: 0.44,
    strokes: () => [
      seg(0.0, 0.98, 0.0, -0.34, 24),
      arc(0.0, -0.84, 0.14, 0.14, 0, 360, 14),
    ],
  },
  "?": {
    adv: 0.92,
    strokes: () => [
      spline([[-0.66, 0.58], [-0.34, 0.96], [0.28, 0.96], [0.68, 0.68], [0.64, 0.28], [0.20, -0.02], [0.0, -0.26], [0.0, -0.44]], 52),
      arc(0.0, -0.86, 0.14, 0.14, 0, 360, 14),
    ],
  },
  "-": { adv: 0.66, strokes: () => [seg(-0.52, 0.0, 0.52, 0.0, 16)] },
  "—": { adv: 0.82, strokes: () => [seg(-0.68, 0.0, 0.68, 0.0, 20)] },
  "+": {
    adv: 0.84,
    strokes: () => [
      seg(-0.64, 0.0, 0.64, 0.0, 20),
      seg(0.0, 0.64, 0.0, -0.64, 20),
    ],
  },
  "/": { adv: 0.72, strokes: () => [seg(-0.48, -0.98, 0.48, 0.98, 30)] },
  ".": { adv: 0.40, strokes: () => [arc(0.0, -0.84, 0.16, 0.16, 0, 360, 14)] },
  ",": { adv: 0.42, strokes: () => [spline([[0.06, -0.76], [0.02, -0.96], [-0.16, -1.16]], 12)] },
  "'": { adv: 0.36, strokes: () => [seg(0.0, 0.98, -0.06, 0.48, 12)] },
  "’": { adv: 0.36, strokes: () => [seg(0.0, 0.98, -0.06, 0.48, 12)] },
  ":": {
    adv: 0.42,
    strokes: () => [
      arc(0.0, 0.42, 0.14, 0.14, 0, 360, 14),
      arc(0.0, -0.52, 0.14, 0.14, 0, 360, 14),
    ],
  },
};

function normalizeVectorChar(ch: string): string {
  const up = ch.toUpperCase();
  if (VECTOR_GLYPHS[up]) return up;
  if (up === "❤" || up === "💕" || up === "💖" || up === "💗") return "♥";
  const stripped = up.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (VECTOR_GLYPHS[stripped]) return stripped;
  return up;
}

function iconicDigitPoints(ch: string, cx: number, cz: number, seed: number): GlyphPoint[] {
  const R = rng(seed);
  const out: GlyphPoint[] = [];
  const strokes = ICONIC_DIGITS[ch]();
  let total = 0;
  for (const s of strokes) total += s.length;
  let k = 0;
  const jx = R() * 9;
  for (const s of strokes) {
    for (const [x, y] of s) {
      out.push({
        x: cx + x * 1.98 + Math.sin(y * 3.1 + jx) * 0.04,
        z: cz - y * 3.05,
        o: k++ / Math.max(1, total),
        w: 1.08 * (ch === "7" ? 1.12 : 1) * (0.94 + 0.14 * Math.sin(k * 0.09 + jx)),
      });
    }
  }
  return out;
}

/** Wraps any name, phrase, or sentence cleanly into 1–3 balanced visual lines based on length and aspect ratio. */
function wrapTextLines(raw: string, wide: boolean): string[] {
  const clean = raw
    .replace(/<3/g, "♥")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .toUpperCase() || "2027";
  const words = clean.split(" ");
  if (clean.length <= (wide ? 9 : 6) || words.length === 1) {
    if (!wide && clean.length === 4 && /^\d{4}$/.test(clean)) {
      return [clean.slice(0, 2), clean.slice(2)];
    }
    return [clean];
  }
  const maxLines = clean.length > (wide ? 26 : 14) ? 3 : 2;
  if (maxLines === 2 && words.length >= 2) {
    let bestLeft = words[0];
    let bestRight = words.slice(1).join(" ");
    let bestScore = Math.max(bestLeft.length, bestRight.length) * 100 + Math.abs(bestLeft.length - bestRight.length);
    for (let i = 1; i < words.length; i++) {
      const left = words.slice(0, i).join(" ");
      const right = words.slice(i).join(" ");
      const score = Math.max(left.length, right.length) * 100 + Math.abs(left.length - right.length);
      if (score < bestScore) {
        bestScore = score;
        bestLeft = left;
        bestRight = right;
      }
    }
    return [bestLeft, bestRight];
  }
  const targetLen = Math.ceil(clean.length / maxLines);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    if (!cur) {
      cur = word;
    } else if (cur.length + 1 + word.length <= targetLen + 2 || lines.length >= maxLines - 1) {
      cur += " " + word;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Builds razor-crisp single-stroke botanical vector glyphs for ANY Latin name, date, or sentence.
 * Every letter uses sculpted centerline splines with generous dark-emerald grass channels inside & between letters!
 */
function buildVectorTextLayout(lines: string[], wide: boolean): TextMeadowLayout {
  const lineCount = lines.length;
  const totalChars = lines.reduce((s, l) => s + l.replace(/\s+/g, "").length, 0);

  const worldW = wide ? 26.8 : 12.8;
  const worldH = wide ? (lineCount >= 2 ? 13.0 : 11.2) : 17.6;
  const padX = wide ? 1.85 : 1.05;
  const padZ = wide ? 1.45 : 1.85;
  const usableW = worldW - padX * 2;
  const usableH = worldH - padZ * 2;

  const charNormW = (ch: string) => {
    const def = VECTOR_GLYPHS[normalizeVectorChar(ch)];
    return 1.72 * (def ? def.adv : 0.96);
  };
  const charGapNorm = 0.80;
  const wordGapNorm = 2.05;
  const lineGapNorm = 0.96;

  const measureLineNorm = (line: string) => {
    const chars = [...line];
    let w = 0;
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === " ") {
        w += wordGapNorm;
      } else {
        w += charNormW(chars[i]);
        if (i + 1 < chars.length && chars[i + 1] !== " ") w += charGapNorm;
      }
    }
    return w;
  };

  const maxLineNormW = Math.max(...lines.map(measureLineNorm), 3.6);
  const totalNormH = lineCount * 2.0 + (lineCount - 1) * lineGapNorm;

  const aspect = 1.48; // Matches iconic 2027 height/width proportion (3.05 / 1.98 = 1.54)
  const maxHalfH_v = usableH / totalNormH;
  const maxHalfH_h = (usableW / maxLineNormW) * aspect;
  const glyphHalfH = clamp(Math.min(maxHalfH_v, maxHalfH_h), 0.86, 2.95);
  const unitHalfW = glyphHalfH / aspect;

  // Balanced botanical stroke ribbon: lush like 2027 while keeping huge open dark-green counters inside E, N, B, O, A, M, S!
  const strokeWidth = clamp(glyphHalfH * 0.305, 0.28, 0.94);
  const flowerScale = clamp(strokeWidth / 0.86, 0.30, 1.0);

  const hasSpaces = lines.some(l => l.includes(" "));
  const perWord = hasSpaces || totalChars > 7;

  const totalWorldH = (lineCount * 2.0 + (lineCount - 1) * lineGapNorm) * glyphHalfH;
  const topZ = -totalWorldH * 0.5 + glyphHalfH;
  const rowStepZ = (2.0 + lineGapNorm) * glyphHalfH;

  const glyphs: GlyphGroup[] = [];
  let glyphId = 0;

  for (let li = 0; li < lineCount; li++) {
    const line = lines[li];
    const lineWorldW = measureLineNorm(line) * unitHalfW;
    let cursorX = -lineWorldW * 0.5;
    const centerZ = topZ + li * rowStepZ;
    const units = perWord ? line.split(" ") : [...line];

    for (let ui = 0; ui < units.length; ui++) {
      const unit = units[ui];
      if (!unit.trim()) {
        cursorX += wordGapNorm * unitHalfW;
        continue;
      }

      const unitChars = [...unit];
      const pts: GlyphPoint[] = [];
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      let charCursor = cursorX;

      for (let ci = 0; ci < unitChars.length; ci++) {
        const key = normalizeVectorChar(unitChars[ci]);
        const def = VECTOR_GLYPHS[key] || VECTOR_GLYPHS["O"];
        const cw = 1.72 * def.adv * unitHalfW;
        const chCenterX = charCursor + cw * 0.5;
        const strokes = def.strokes();
        const R = rng(31 + glyphId * 17 + ci * 13);
        const jx = R() * 9;
        let k = 0;

        for (const stroke of strokes) {
          for (const [nx, ny] of stroke) {
            const wx = chCenterX + nx * unitHalfW + Math.sin(ny * 3.1 + jx) * (strokeWidth * 0.025);
            const wz = centerZ - ny * glyphHalfH;
            minX = Math.min(minX, wx);
            maxX = Math.max(maxX, wx);
            minZ = Math.min(minZ, wz);
            maxZ = Math.max(maxZ, wz);
            pts.push({
              x: wx,
              z: wz,
              o: 0,
              w: strokeWidth * (0.96 + 0.08 * Math.sin(k++ * 0.14 + jx)),
            });
          }
        }
        charCursor += cw + (ci + 1 < unitChars.length ? charGapNorm * unitHalfW : 0);
      }

      if (pts.length) {
        const spanX = Math.max(0.01, maxX - minX);
        for (const p of pts) p.o = clamp((p.x - minX) / spanX);
        glyphs.push({
          id: glyphId++,
          label: unit,
          cx: (minX + maxX) * 0.5,
          cz: (minZ + maxZ) * 0.5,
          halfW: (maxX - minX) * 0.5 + strokeWidth * 0.85,
          halfH: (maxZ - minZ) * 0.5 + strokeWidth * 0.85,
          flowerScale,
          strokeWidth,
          points: pts,
        });
      }

      cursorX = charCursor + (perWord ? wordGapNorm * unitHalfW : charGapNorm * unitHalfW);
    }
  }

  const core = wide
    ? { x0: -(worldW * 0.5 + 1.8), x1: worldW * 0.5 + 1.8, z0: -(worldH * 0.5 + 1.8), z1: worldH * 0.5 + 1.8 }
    : { x0: -(worldW * 0.5 + 1.4), x1: worldW * 0.5 + 1.4, z0: -(worldH * 0.5 + 1.8), z1: worldH * 0.5 + 1.8 };
  const area = wide
    ? { x0: core.x0 - 6.0, x1: core.x1 + 6.0, z0: core.z0 - 6.5, z1: core.z1 + 4.5 }
    : { x0: core.x0 - 4.5, x1: core.x1 + 4.5, z0: core.z0 - 5.5, z1: core.z1 + 4.0 };
  const span: [number, number] = wide ? [worldW + 1.2, worldH + 1.0] : [worldW + 0.8, worldH + 1.2];

  return { glyphs, core, area, span, isWide: wide };
}

/**
 * Fallback thin-stroke canvas rasterizer ONLY for non-Latin scripts (Japanese, Korean, Chinese, Cyrillic, Arabic).
 */
function sampleCanvasGlyphs(lines: string[], wide: boolean): TextMeadowLayout {
  const lineCount = lines.length;
  const totalChars = lines.reduce((s, l) => s + l.replace(/\s+/g, "").length, 0);

  const worldW = wide ? 26.8 : 12.8;
  const worldH = wide ? (lineCount >= 2 ? 13.0 : 11.2) : 17.6;
  const padX = wide ? 1.85 : 1.05;
  const padZ = wide ? 1.45 : 1.85;
  const usableW = worldW - padX * 2;
  const usableH = worldH - padZ * 2;

  const canvas = document.createElement("canvas");
  const cw = 1200;
  const ch = Math.round((cw * usableH) / usableW);
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const fontFamily = '"Segoe UI", "Inter", system-ui, -apple-system, Arial, sans-serif';
  const maxLineChars = Math.max(...lines.map(l => l.length), 1);
  const letterGapRatio = 0.30;
  const wordGapRatio = 0.78;

  let fontSize = Math.min(
    Math.floor((ch * 0.76) / Math.max(1, lineCount * 1.48)),
    Math.floor((cw * 0.88) / Math.max(3.4, maxLineChars * (0.72 + letterGapRatio))),
  );
  fontSize = clamp(fontSize, 32, Math.floor(ch * (lineCount === 1 ? 0.52 : lineCount === 2 ? 0.32 : 0.22)));

  const measureSpacedLine = (c2d: CanvasRenderingContext2D, line: string, fs: number) => {
    const gap = fs * letterGapRatio;
    const spaceW = fs * wordGapRatio;
    let total = 0;
    const chars = [...line];
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === " ") total += spaceW;
      else {
        total += c2d.measureText(chars[i]).width;
        if (i + 1 < chars.length && chars[i + 1] !== " ") total += gap;
      }
    }
    return total;
  };

  const glyphs: GlyphGroup[] = [];
  if (ctx) {
    // Use lighter 500 weight so non-Latin characters keep wide internal counters!
    ctx.font = `500 ${fontSize}px ${fontFamily}`;
    const widest = Math.max(...lines.map(l => measureSpacedLine(ctx, l, fontSize)), 1);
    if (widest > cw * 0.90) {
      fontSize = Math.max(28, Math.floor((fontSize * (cw * 0.90)) / widest));
      ctx.font = `500 ${fontSize}px ${fontFamily}`;
    }

    const letterGap = fontSize * letterGapRatio;
    const wordGap = fontSize * wordGapRatio;
    const lineGap = fontSize * 1.56;
    const totalTextH = lineGap * (lineCount - 1) + fontSize;
    const startY = (ch - totalTextH) * 0.5 + fontSize * 0.80;

    const strokeWidth = clamp(((fontSize * 0.11) / cw) * usableW, 0.24, 0.72);
    const flowerScale = clamp(strokeWidth / 0.86, 0.24, 0.84);

    const hasSpaces = lines.some(l => l.includes(" "));
    const perWord = hasSpaces || totalChars > 7;
    let glyphId = 0;

    for (let li = 0; li < lineCount; li++) {
      const line = lines[li];
      const lineW = measureSpacedLine(ctx, line, fontSize);
      let cursorX = (cw - lineW) * 0.5;
      const baselineY = startY + li * lineGap;
      const units = perWord ? line.split(" ") : [...line];

      for (let ui = 0; ui < units.length; ui++) {
        const unit = units[ui];
        if (!unit.trim()) { cursorX += wordGap; continue; }
        const unitChars = [...unit];
        const unitW = measureSpacedLine(ctx, unit, fontSize);

        ctx.clearRect(0, 0, cw, ch);
        ctx.font = `500 ${fontSize}px ${fontFamily}`;
        ctx.fillStyle = "#ffffff";
        ctx.textBaseline = "alphabetic";
        let cxDraw = cursorX;
        for (let ci = 0; ci < unitChars.length; ci++) {
          ctx.fillText(unitChars[ci], cxDraw, baselineY);
          cxDraw += ctx.measureText(unitChars[ci]).width + (ci + 1 < unitChars.length ? letterGap : 0);
        }

        const padBox = 6;
        const bx0 = clamp(Math.floor(cursorX - padBox), 0, cw - 1);
        const bx1 = clamp(Math.ceil(cursorX + unitW + padBox), 0, cw - 1);
        const by0 = clamp(Math.floor(baselineY - fontSize * 1.02 - padBox), 0, ch - 1);
        const by1 = clamp(Math.ceil(baselineY + fontSize * 0.28 + padBox), 0, ch - 1);
        const bw = Math.max(1, bx1 - bx0 + 1);
        const bh = Math.max(1, by1 - by0 + 1);

        const img = ctx.getImageData(bx0, by0, bw, bh).data;
        const step = Math.max(2, Math.round(Math.min(cw, ch) / 220));
        const pts: GlyphPoint[] = [];
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
        for (let py = 0; py < bh; py += step) {
          for (let px = 0; px < bw; px += step) {
            if (img[(py * bw + px) * 4 + 3] < 185) continue;
            const wx = ((bx0 + px) / cw - 0.5) * usableW;
            const wz = ((by0 + py) / ch - 0.5) * usableH;
            minX = Math.min(minX, wx);
            maxX = Math.max(maxX, wx);
            minZ = Math.min(minZ, wz);
            maxZ = Math.max(maxZ, wz);
            pts.push({ x: wx, z: wz, o: 0, w: strokeWidth });
          }
        }
        if (pts.length) {
          const spanX = Math.max(0.01, maxX - minX);
          for (const p of pts) p.o = clamp((p.x - minX) / spanX);
          glyphs.push({
            id: glyphId++,
            label: unit,
            cx: (minX + maxX) * 0.5,
            cz: (minZ + maxZ) * 0.5,
            halfW: (maxX - minX) * 0.5 + 0.65,
            halfH: (maxZ - minZ) * 0.5 + 0.65,
            flowerScale,
            strokeWidth,
            points: pts,
          });
        }
        cursorX += unitW + (perWord ? wordGap : letterGap);
      }
    }
  }

  const core = wide
    ? { x0: -(worldW * 0.5 + 1.8), x1: worldW * 0.5 + 1.8, z0: -(worldH * 0.5 + 1.8), z1: worldH * 0.5 + 1.8 }
    : { x0: -(worldW * 0.5 + 1.4), x1: worldW * 0.5 + 1.4, z0: -(worldH * 0.5 + 1.8), z1: worldH * 0.5 + 1.8 };
  const area = wide
    ? { x0: core.x0 - 6.0, x1: core.x1 + 6.0, z0: core.z0 - 6.5, z1: core.z1 + 4.5 }
    : { x0: core.x0 - 4.5, x1: core.x1 + 4.5, z0: core.z0 - 5.5, z1: core.z1 + 4.0 };
  const span: [number, number] = wide ? [worldW + 1.2, worldH + 1.0] : [worldW + 0.8, worldH + 1.2];

  return { glyphs, core, area, span, isWide: wide };
}

/** Builds the complete meadow glyph layout for ANY text (iconic splines for "2027", crisp botanical vector splines for Latin names/sentences, thin canvas fallback for non-Latin scripts). */
export function buildTextMeadowLayout(text: string, wide: boolean): TextMeadowLayout {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean === "2027") {
    const at = wide
      ? [0, 1, 2, 3].map(i => [(i - 1.5) * 5.62, 0] as const)
      : [0, 1, 2, 3].map(i => [((i % 2) - 0.5) * 5.5, (i < 2 ? -1 : 1) * 3.85] as const);
    const glyphs: GlyphGroup[] = [..."2027"].map((ch, i) => ({
      id: i,
      label: ch,
      cx: at[i][0],
      cz: at[i][1],
      halfW: 3.1,
      halfH: 4.1,
      flowerScale: 1,
      strokeWidth: 1.08,
      points: iconicDigitPoints(ch, at[i][0], at[i][1], 11 + i * 5),
    }));
    return {
      glyphs,
      core: wide ? { x0: -13.4, x1: 13.4, z0: -7.6, z1: 7.4 } : { x0: -8.4, x1: 8.4, z0: -10.5, z1: 10.5 },
      area: wide ? { x0: -20, x1: 20, z0: -14.5, z1: 9.5 } : { x0: -13, x1: 13, z0: -17, z1: 12.5 },
      span: wide ? [26.8, 11.4] : [12.4, 17.4],
      isWide: wide,
    };
  }
  const lines = wrapTextLines(clean || "2027", wide);
  const allVectorSupported = lines.every(line =>
    [...line].every(ch => ch === " " || Boolean(VECTOR_GLYPHS[normalizeVectorChar(ch)])),
  );
  return allVectorSupported ? buildVectorTextLayout(lines, wide) : sampleCanvasGlyphs(lines, wide);
}

/**
 * Poisson-disc packs real 3D flowers cleanly along any glyph centerline.
 * For custom text:
 *  1) Species bloom radii are clamped to the glyph's exact stroke ribbon so large daisies/calendulas NEVER bleed across letter gaps!
 *  2) An ordered spine pass walks every stroke first to guarantee unbroken, razor-sharp corners and stems.
 *  3) Secondary ribbon-fill passes tuck smaller blooms cleanly inside the stroke boundary with zero spillover.
 */
export function scatterGlyphFlowers(glyph: GlyphGroup, s: MeadowSpecies, seed: number, iconic = false): FlowerSpot[] {
  const R = rng(seed);
  const out: FlowerSpot[] = [];
  const sw = glyph.strokeWidth || 0.72;
  const maxBloomR = sw * 0.50;
  // Preserve natural species size contrast (tiny forget-me-nots vs full daisies) while strictly capping inside the stroke ribbon!
  const speciesRatio = clamp(s.R / 0.44, 0.56, 1.0);
  const baseR = iconic ? s.R * glyph.flowerScale : maxBloomR * speciesRatio;

  const cell = Math.max(0.14, baseR * 1.45);
  const grid = new Map<number, FlowerSpot[]>();
  const key = (x: number, z: number) => (Math.floor(x / cell) + 1024) * 4096 + Math.floor(z / cell) + 1024;
  const fits = (x: number, z: number, r: number) => {
    const a = Math.floor(x / cell), b = Math.floor(z / cell);
    for (let i = a - 2; i <= a + 2; i++) {
      for (let j = b - 2; j <= b + 2; j++) {
        const c = grid.get((i + 1024) * 4096 + j + 1024);
        if (!c) continue;
        for (const q of c) {
          const d = (q.r + r) * s.pack;
          if ((q.x - x) ** 2 + (q.z - z) ** 2 < d * d) return false;
        }
      }
    }
    return true;
  };
  const add = (x: number, z: number, r: number, o: number, extra?: { stray?: boolean }) => {
    const f: FlowerSpot = { x, z, r, o, ...extra };
    out.push(f);
    const k = key(x, z);
    const bucket = grid.get(k);
    if (bucket) bucket.push(f);
    else grid.set(k, [f]);
  };

  const pts = glyph.points;
  if (!pts.length) return out;

  if (!iconic) {
    // Pass 0 (Guaranteed Ordered Skeleton Spine): walk every stroke spline in order so EVERY bar, curve & corner is 100% continuous!
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const r = baseR * mix(0.84, 1.0, R());
      const halfRib = Math.max(0.01, p.w * 0.5 - r * 0.88);
      const a = R() * TAU;
      const q = R() * halfRib * 0.55;
      const x = p.x + Math.cos(a) * q;
      const z = p.z + Math.sin(a) * q;
      if (fits(x, z, r)) add(x, z, r, p.o + (R() - 0.5) * 0.04);
    }

    // Passes 1–3: Lush organic ribbon fill tucked cleanly inside p.w (adds charming companion buds without crossing letter counters!)
    const budgetBoost = clamp(pts.length / 95, 1.0, 5.5);
    const ribbonPasses: [number, number, number][] = [
      [0.74, 0.94, Math.round(560 * budgetBoost)],
      [0.54, 0.72, Math.round(880 * budgetBoost)],
      [0.40, 0.54, Math.round(620 * budgetBoost)],
    ];
    for (const [lo, hi, tries] of ribbonPasses) {
      for (let t = 0; t < tries; t++) {
        const p = pts[(R() * pts.length) | 0];
        const a = R() * TAU;
        const r = baseR * mix(lo, hi, R());
        const halfRib = Math.max(0.015, p.w * 0.5 - r * 0.72);
        const q = Math.sqrt(R()) * halfRib;
        const x = p.x + Math.cos(a) * q;
        const z = p.z + Math.sin(a) * q;
        if (fits(x, z, r)) add(x, z, r, p.o + (R() - 0.5) * 0.04);
      }
    }
    return out;
  }

  // Iconic "2027" original botanical packing + organic stray blossoms
  const budgetBoost = clamp(Math.sqrt(pts.length / 95), 0.85, 2.8);
  const passes: [number, number, number][] = [
    [1.02, 1.18, Math.round(380 * budgetBoost)],
    [0.82, 0.99, Math.round(780 * budgetBoost)],
    [0.62, 0.78, Math.round(760 * budgetBoost)],
    [0.46, 0.58, Math.round((s.R > 0.3 ? 420 : 220) * budgetBoost)],
  ];

  for (const [lo, hi, tries] of passes) {
    for (let t = 0; t < tries; t++) {
      const p = pts[(R() * pts.length) | 0];
      const a = R() * TAU;
      const r = baseR * mix(lo, hi, R());
      const q = Math.sqrt(R()) * Math.max(0.05, p.w * 0.5 - r * 0.42);
      const x = p.x + Math.cos(a) * q;
      const z = p.z + Math.sin(a) * q;
      if (fits(x, z, r)) add(x, z, r, p.o + (R() - 0.5) * 0.05);
    }
  }

  for (let t = 0, n = 0; t < 48 && n < 6; t++) {
    const p = pts[(R() * pts.length) | 0];
    const a = R() * TAU;
    const r = baseR * mix(0.46, 0.68, R());
    const q = p.w * mix(0.76, 1.12, R());
    const x = p.x + Math.cos(a) * q;
    const z = p.z + Math.sin(a) * q;
    if (fits(x, z, r)) {
      add(x, z, r, p.o, { stray: true });
      n++;
    }
  }

  return out;
}
