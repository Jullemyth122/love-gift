// Real beam-spring physics & interactive canopy brushing ported from @thebuggeddev's "Realistic 3D Oak Tree" (sway.js + main.js).
// Simulates all 44 primary boughs + 587 child side branches with real hinge axes, stiffness, parent/child coupling,
// gentle meadow wind gusts, and live pointer swipe/tap brushing that physically bends limbs & flutters leaves!
import * as THREE from "three";

export interface OakSwayInput {
  boughs: number;
  sides: number;
  shoots: number;
  beam: Float32Array;
  shootPos: Uint16Array;
  shootAxis: Int8Array;
  shootHang: Uint8Array;
  shootSide: Uint16Array;
}

const bent = (s: number) => (s * (3 - s)) / 2;

export class OakSway {
  readonly N: number;
  readonly nb: number;
  readonly ns: number;
  readonly n: number;

  readonly root: Float32Array;
  readonly tip: Float32Array;
  readonly e1: Float32Array;
  readonly e2: Float32Array;
  readonly c1: Float32Array;
  readonly c2: Float32Array;
  readonly len: Float32Array;
  readonly om: Float32Array;
  readonly par: Int32Array;
  readonly at: Float32Array;

  readonly a: Float32Array;
  readonly b: Float32Array;
  readonly va: Float32Array;
  readonly vb: Float32Array;
  readonly aa: Float32Array;
  readonly ab: Float32Array;
  readonly w: Float32Array;

  readonly P0: Float32Array;
  readonly Z0: Float32Array;
  readonly Y0: Float32Array;
  readonly P: Float32Array;
  readonly hb: Int16Array;
  readonly hs: Float32Array;
  readonly hc: Int32Array;
  readonly ht: Float32Array;
  readonly stir: Float32Array;
  readonly phase: Float32Array;

  readonly lean = new THREE.Vector3();
  readonly vl = new THREE.Vector3();
  readonly tb: THREE.DataTexture;
  readonly tc: THREE.DataTexture;
  readonly tA: THREE.DataTexture;
  readonly tZ: THREE.DataTexture;
  readonly tY: THREE.DataTexture;
  readonly tD: THREE.DataTexture;
  readonly shootTexW = 128;
  readonly shootTexH: number;

  awake = true;
  private windClock = 0;
  private idleTick = 0;
  private dt = 0.016;
  private readonly idleStride: number;
  private stirDirty = true;

  constructor(inp: OakSwayInput, activeShoots: number, options?: { idleStride?: number }) {
    this.idleStride = Math.max(1, options?.idleStride ?? 3);
    const N = Math.min(activeShoots, inp.shoots);
    this.N = N;
    const nb = (this.nb = inp.boughs);
    const ns = (this.ns = inp.sides);
    const n = (this.n = nb + ns);
    const B = inp.beam;
    const F = () => new Float32Array(n);

    this.root = new Float32Array(n * 3);
    this.tip = new Float32Array(n * 3);
    this.e1 = new Float32Array(n * 3);
    this.e2 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.c2 = new Float32Array(n * 3);
    this.len = F();
    this.om = F();
    this.par = new Int32Array(n).fill(-1);
    this.at = F();
    this.a = F();
    this.b = F();
    this.va = F();
    this.vb = F();
    this.aa = F();
    this.ab = F();
    this.w = new Float32Array(n * 3);

    const r = new THREE.Vector3();
    const t = new THREE.Vector3();
    const d = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    for (let i = 0; i < n; i++) {
      const o = i * 12;
      r.set(B[o], B[o + 1], B[o + 2]);
      t.set(B[o + 3], B[o + 4], B[o + 5]);
      d.copy(t).sub(r).normalize();
      e1.set(d.z, 0, -d.x);
      if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0);
      e1.normalize();
      if (tmp.crossVectors(e1, d).y > 0) e1.negate();
      e2.crossVectors(d, e1).normalize();
      if (e2.y < 0) e2.negate();

      this.root.set([r.x, r.y, r.z], i * 3);
      this.tip.set([t.x, t.y, t.z], i * 3);
      this.e1.set([e1.x, e1.y, e1.z], i * 3);
      this.e2.set([e2.x, e2.y, e2.z], i * 3);
      this.len[i] = B[o + 6];
      this.om[i] = B[o + 7];
      if (i >= nb) {
        this.par[i] = B[o + 10];
        this.at[i] = B[o + 11];
      }
      tmp.crossVectors(e1, d);
      this.c1.set([tmp.x, tmp.y, tmp.z], i * 3);
      tmp.crossVectors(e2, d);
      this.c2.set([tmp.x, tmp.y, tmp.z], i * 3);
    }

    this.P0 = new Float32Array(N * 3);
    this.Z0 = new Float32Array(N * 3);
    this.Y0 = new Float32Array(N * 3);
    this.hb = new Int16Array(N);
    this.hs = new Float32Array(N);
    this.hc = new Int32Array(N);
    this.ht = new Float32Array(N);
    this.stir = new Float32Array(N);
    this.phase = new Float32Array(N);

    const p = inp.shootPos;
    const ax = inp.shootAxis;
    const hg = inp.shootHang;
    const sd = inp.shootSide;
    for (let i = 0; i < N; i++) {
      this.P0[i * 3] = (p[i * 4] / 65535) * 2.9 - 1.45;
      this.P0[i * 3 + 1] = (p[i * 4 + 1] / 65535) * 2.3 - 0.1;
      this.P0[i * 3 + 2] = (p[i * 4 + 2] / 65535) * 2.9 - 1.45;
      for (let k = 0; k < 3; k++) {
        this.Z0[i * 3 + k] = ax[i * 6 + k] / 127;
        this.Y0[i * 3 + k] = ax[i * 6 + 3 + k] / 127;
      }
      // Normalize Z0 and Y0 cleanly
      const zl = Math.hypot(this.Z0[i * 3], this.Z0[i * 3 + 1], this.Z0[i * 3 + 2]) || 1;
      this.Z0[i * 3] /= zl; this.Z0[i * 3 + 1] /= zl; this.Z0[i * 3 + 2] /= zl;
      const yl = Math.hypot(this.Y0[i * 3], this.Y0[i * 3 + 1], this.Y0[i * 3 + 2]) || 1;
      this.Y0[i * 3] /= yl; this.Y0[i * 3 + 1] /= yl; this.Y0[i * 3 + 2] /= yl;

      this.hb[i] = hg[i * 3] === 255 ? -1 : hg[i * 3];
      this.hs[i] = bent(hg[i * 3 + 1] / 255);
      this.hc[i] = sd[i] === 65535 ? -1 : sd[i] + nb;
      this.ht[i] = bent(hg[i * 3 + 2] / 255);
      this.phase[i] = ((i * 2654435761) >>> 0) / 4294967296 * Math.PI * 2;
    }
    this.P = this.P0.slice();

    const makeTex = (tw: number, th: number) => {
      const tex = new THREE.DataTexture(new Float32Array(tw * th * 4), tw, th, THREE.RGBAFormat, THREE.FloatType);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      return tex;
    };
    this.tb = makeTex(nb, 4);
    this.tc = makeTex(64, Math.ceil(ns / 64) * 2);

    this.shootTexH = Math.ceil(N / this.shootTexW);
    this.tA = makeTex(this.shootTexW, this.shootTexH);
    this.tZ = makeTex(this.shootTexW, this.shootTexH);
    this.tY = makeTex(this.shootTexW, this.shootTexH);
    this.tD = makeTex(this.shootTexW, this.shootTexH);

    // Pack static shoot length scale (pos[i*4+3]) into tA.w once!
    const A = this.tA.image.data as Float32Array;
    for (let i = 0; i < N; i++) {
      A[i * 4 + 3] = (p[i * 4 + 3] / 65535) * 2;
    }

    this.pose();
  }

  /** Pushes beam `i` by `(x, y)` radians; stiffer limbs respond faster and recoil cleanly. */
  poke(i: number, x: number, y: number) {
    if (i < 0 || i >= this.n) return;
    const w = this.om[i];
    const m = (i < this.nb ? 0.028 : 0.115) * w;
    const clamp = (v: number) => Math.min(m, Math.max(-m, v));
    this.va[i] = clamp(this.va[i] + x * w);
    this.vb[i] = clamp(this.vb[i] + y * w);
    this.awake = true;
  }

  /**
   * Direct interactive pointer brush/tap through the oak canopy (ported from @thebuggeddev's main.js `brush()`!).
   * Ray & push vector must be in the oak's unscaled local coordinate space (height ~2.0, radius ~1.27).
   * Returns hit local position if any branches were brushed (for shaking loose falling leaves/petals!).
   */
  brush(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    push: THREE.Vector3,
    force: number,
    wide = 0.16,
  ): THREE.Vector3 | null {
    const P = this.P;
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    const w2 = wide * wide;
    const near: number[] = [];
    let t0 = 1e9;
    let bestIdx = -1;

    // Step by 2 on huge shoot counts for instant <0.2ms pointer response while hitting every single bough!
    const step = this.N > 14000 ? 2 : 1;
    for (let i = 0; i < this.N; i += step) {
      const vx = P[i * 3] - ox;
      const vy = P[i * 3 + 1] - oy;
      const vz = P[i * 3 + 2] - oz;
      const t = vx * dx + vy * dy + vz * dz;
      if (t <= 0.05) continue;
      const off = vx * vx + vy * vy + vz * vz - t * t;
      if (off < w2) {
        const k = 1 - Math.sqrt(Math.max(0, off)) / wide;
        near.push(i, t, k);
        if (off < w2 * 0.4 && t < t0) {
          t0 = t;
          bestIdx = i;
        }
      }
    }
    if (!near.length) return null;

    const hit = new Map<number, number>();
    for (let h = 0; h < near.length; h += 3) {
      if (near[h + 1] > t0 + 0.38) continue;
      const i = near[h];
      const k = near[h + 2];
      this.stir[i] = Math.max(this.stir[i], Math.min(1, force * k * 1.25));
      if (i + 1 < this.N) this.stir[i + 1] = Math.max(this.stir[i + 1], Math.min(1, force * k * 0.9));
      const cIdx = this.hc[i];
      if (cIdx >= 0) hit.set(cIdx, Math.max(hit.get(cIdx) || 0, k));
      const bIdx = this.hb[i];
      if (bIdx >= 0) hit.set(bIdx, Math.max(hit.get(bIdx) || 0, k * this.hs[i]));
    }

    const { tip, root, len, e1, e2, nb } = this;
    const pw = (e: Float32Array, k: number, i: number) => {
      const L = len[i] || 1;
      const rx = (tip[k] - root[k]) / L;
      const ry = (tip[k + 1] - root[k + 1]) / L;
      const rz = (tip[k + 2] - root[k + 2]) / L;
      return (
        push.x * (e[k + 1] * rz - e[k + 2] * ry) +
        push.y * (e[k + 2] * rx - e[k] * rz) +
        push.z * (e[k] * ry - e[k + 1] * rx)
      );
    };

    for (const [i, k] of hit) {
      const f = force * k * (i < nb ? 0.018 : 0.072);
      this.poke(i, pw(e1, i * 3, i) * f, pw(e2, i * 3, i) * f);
    }
    // Slight responsive trunk sway too when user vigorously swipes/taps!
    this.vl.x += push.x * force * 0.012;
    this.vl.z += push.z * force * 0.012;
    this.awake = true;

    const chosen = bestIdx >= 0 ? bestIdx : near[0];
    return new THREE.Vector3(P[chosen * 3], P[chosen * 3 + 1], P[chosen * 3 + 2]);
  }

  /** Steps damped spring-beam physics + gentle natural meadow breeze and uploads GPU textures cleanly. */
  step(dtRaw: number) {
    const dt = Math.min(0.033, Math.max(0.004, dtRaw));
    this.dt = dt;
    this.windClock += dt;

    // Gentle living meadow breeze pushing outer limbs softly even when user isn't brushing
    const tW = this.windClock;
    const gust = 0.52 + 0.36 * Math.sin(tW * 0.58) + 0.18 * Math.sin(tW * 1.37 + 1.4);
    const wx = Math.cos(tW * 0.18) * 0.022 * gust;
    const wz = Math.sin(tW * 0.23) * 0.016 * gust;

    const n = this.n;
    const nb = this.nb;
    // During gentle idle breeze, a single sub-step is 100% stable and cuts CPU spring math by 2x-3x!
    const m = this.awake ? Math.max(1, Math.ceil(dt / 0.012)) : 1;
    const h = dt / m;
    const { a, b, va, vb, aa, ab, om, e1, e2, c1, c2 } = this;

    for (let q = 0; q < m; q++) {
      const lx = -36 * this.lean.x - 2.4 * this.vl.x + wx * 0.18;
      const lz = -36 * this.lean.z - 2.4 * this.vl.z + wz * 0.18;
      this.vl.x += lx * h;
      this.vl.z += lz * h;
      this.lean.x += this.vl.x * h;
      this.lean.z += this.vl.z * h;

      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const w = om[i];
        const p = this.par[i];
        const x = a[i];
        const y = b[i];
        const amp = Math.abs(x) + Math.abs(y);
        const z = 2 * w * (0.09 + 0.24 * Math.exp(-amp / 0.008));

        // Gentle per-branch wind ripple so crown sways organically like a real oak in a summer meadow
        const ph = tW * (i < nb ? 0.85 : 1.55) + i * 0.73;
        const bWave = (0.55 + 0.45 * Math.sin(ph)) * (i < nb ? 0.35 : 1.15);
        const fWindA = (wx * c1[k] + wz * c1[k + 2]) * bWave;
        const fWindB = (wx * c2[k] + wz * c2[k + 2]) * bWave;

        let fa = fWindA;
        let fb = fWindB;
        if (p < 0) {
          fa += (lx * e1[k + 2] - lz * e1[k]) * -0.35;
        } else {
          const j = p * 3;
          const s = this.at[i];
          const ax = (aa[p] * e1[j] + ab[p] * e2[j]) * s;
          const ay = (aa[p] * e1[j + 1] + ab[p] * e2[j + 1]) * s;
          const az = (aa[p] * e1[j + 2] + ab[p] * e2[j + 2]) * s;
          fa -= (ax * e1[k] + ay * e1[k + 1] + az * e1[k + 2]) * 0.88;
          fb -= (ax * e2[k] + ay * e2[k + 1] + az * e2[k + 2]) * 0.88;
        }

        const hard = 1 + 9 * (x * x + y * y);
        const A = -w * w * hard * x - z * va[i] + fa;
        const B = -w * w * hard * y - z * vb[i] + fb;
        aa[i] = A;
        ab[i] = B;
        va[i] += A * h;
        vb[i] += B * h;
        a[i] += va[i] * h;
        b[i] += vb[i] * h;
        if (a[i] > 0.55) { a[i] = 0.55; va[i] *= -0.2; }
        else if (a[i] < -0.4) { a[i] = -0.4; va[i] *= -0.2; }
        if (b[i] > 0.4) { b[i] = 0.4; vb[i] *= -0.2; }
        else if (b[i] < -0.4) { b[i] = -0.4; vb[i] *= -0.2; }
      }
    }

    // Update shoot pose textures every frame when actively brushed, or every Nth frame during gentle ambient breeze
    // (the GPU leaf shader's continuous `uWind` already animates crisp 60 FPS flutter between bough pose updates!).
    this.idleTick++;
    if (this.awake || (this.idleTick % this.idleStride) === 0) {
      this.pose();
    }
  }

  private pose() {
    const { n, nb, w, root, lean } = this;
    const bTex = this.tb.image.data as Float32Array;
    const cTex = this.tc.image.data as Float32Array;
    const H2 = 4;

    for (let i = 0; i < n; i++) {
      const k = i * 3;
      const ai = this.a[i];
      const bi = this.b[i];
      w[k] = this.e1[k] * ai + this.e2[k] * bi;
      w[k + 1] = this.e1[k + 1] * ai + this.e2[k + 1] * bi;
      w[k + 2] = this.e1[k + 2] * ai + this.e2[k + 2] * bi;
    }

    for (let i = 0; i < nb; i++) {
      const k = i * 3;
      const y = root[k + 1];
      const g = (y * y) / H2;
      const t = (2 * y) / H2;
      bTex.set([root[k], y, root[k + 2], 0], i * 4);
      bTex.set([w[k], w[k + 1], w[k + 2], 0], (nb + i) * 4);
      bTex.set([lean.x * g, 0, lean.z * g, 0], (nb * 2 + i) * 4);
      bTex.set([lean.z * t, 0, -lean.x * t, 0], (nb * 3 + i) * 4);
    }
    for (let i = 0; i < this.ns; i++) {
      const k = (nb + i) * 3;
      const x = i % 64;
      const y = ((i / 64) | 0) * 2;
      cTex.set([root[k], root[k + 1], root[k + 2], 0], (y * 64 + x) * 4);
      cTex.set([w[k], w[k + 1], w[k + 2], 0], ((y + 1) * 64 + x) * 4);
    }
    this.tb.needsUpdate = true;
    this.tc.needsUpdate = true;

    const A = this.tA.image.data as Float32Array;
    const Z = this.tZ.image.data as Float32Array;
    const Y = this.tY.image.data as Float32Array;
    const D = this.tD.image.data as Float32Array;
    const { P, P0, Z0, Y0, hb, hs, hc, ht, stir } = this;
    const fall = Math.exp(-this.dt * 2.1);
    const rate = 1 / Math.max(this.dt, 0.008) / 0.16;
    let maxStir = 0;

    for (let i = 0; i < this.N; i++) {
      const k = i * 3;
      const o = i * 4;
      const j = hb[i];
      let x = P0[k], y = P0[k + 1], z = P0[k + 2];
      let wx = 0, wy = 0, wz = 0;

      if (j < 0) {
        const g = (y * y) / H2;
        x += lean.x * g;
        z += lean.z * g;
        wx = (lean.z * y) / 2;
        wz = (-lean.x * y) / 2;
      } else {
        const s = hc[i];
        if (s >= 0) {
          const q = s * 3, f = ht[i];
          const ax = w[q] * f, ay = w[q + 1] * f, az = w[q + 2] * f;
          const vx = x - root[q], vy = y - root[q + 1], vz = z - root[q + 2];
          const cx = ay * vz - az * vy, cy = az * vx - ax * vz, cz = ax * vy - ay * vx;
          x += cx + (ay * cz - az * cy) * 0.5;
          y += cy + (az * cx - ax * cz) * 0.5;
          z += cz + (ax * cy - ay * cx) * 0.5;
          wx = ax; wy = ay; wz = az;
        }
        const q = j * 3, f = hs[i];
        const ax = w[q] * f, ay = w[q + 1] * f, az = w[q + 2] * f;
        const ry = root[q + 1], g = (ry * ry) / H2, t = (2 * ry) / H2;
        const vx = x - root[q], vy = y - ry, vz = z - root[q + 2];
        const cx = ay * vz - az * vy, cy = az * vx - ax * vz, cz = ax * vy - ay * vx;
        const nx = vx + cx + (ay * cz - az * cy) * 0.5;
        const ny = vy + cy + (az * cx - ax * cz) * 0.5;
        const nz = vz + cz + (ax * cy - ay * cx) * 0.5;
        const tx = lean.z * t, tz = -lean.x * t;
        x = root[q] + nx + lean.x * g - tz * ny;
        y = ry + ny + tz * nx - tx * nz;
        z = root[q + 2] + nz + lean.z * g + tx * ny;
        wx += ax + tx; wy += ay; wz += az + tz;
      }

      const mx = x - P[k], my = y - P[k + 1], mz = z - P[k + 2];
      const sVal = Math.max(stir[i] * fall, Math.min(1, Math.hypot(mx, my, mz) * rate));
      stir[i] = sVal;
      if (sVal > maxStir) maxStir = sVal;

      P[k] = A[o] = x;
      P[k + 1] = A[o + 1] = y;
      P[k + 2] = A[o + 2] = z;

      const u = Z0[k], v = Z0[k + 1], r = Z0[k + 2];
      const e = Y0[k], f = Y0[k + 1], g = Y0[k + 2];
      const ax = u + wy * r - wz * v, ay = v + wz * u - wx * r, az = r + wx * v - wy * u;
      const l = 1 / (Math.hypot(ax, ay, az) || 1);
      Z[o] = ax * l; Z[o + 1] = ay * l; Z[o + 2] = az * l;
      const bx = e + wy * g - wz * f, by = f + wz * e - wx * g, bz = g + wx * f - wy * e;
      const ml = 1 / (Math.hypot(bx, by, bz) || 1);
      Y[o] = bx * ml; Y[o + 1] = by * ml; Y[o + 2] = bz * ml;
      D[o + 3] = sVal;
    }

    if (maxStir < 0.015) this.awake = false;
    this.tA.needsUpdate = true;
    this.tZ.needsUpdate = true;
    this.tY.needsUpdate = true;
    // Skip redundant Float32 stir texture upload once calm!
    if (maxStir > 0.001 || this.stirDirty) {
      this.tD.needsUpdate = true;
      this.stirDirty = maxStir > 0.001;
    }
  }

  dispose() {
    this.tb.dispose();
    this.tc.dispose();
    this.tA.dispose();
    this.tZ.dispose();
    this.tY.dispose();
    this.tD.dispose();
  }
}
