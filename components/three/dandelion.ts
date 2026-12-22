// Botanically accurate 3D dandelion seedhead (Taraxacum officinale blowball) built feather by feather,
// its runcinate "lion's tooth" basal foliage, dense field puffballs, wind-detaching seed streams, and floating parachutes.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Sky, Tone } from "@/lib/flower-spec";
import { leafletGeometry, paint, random, softDisc } from "./flora";
import type { FlowerHead } from "./heads";

const UP = new THREE.Vector3(0, 1, 0);
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Brings geometries to one shared non-indexed attribute layout so they merge into a single draw call. */
function mergeParts(geometries: THREE.BufferGeometry[]) {
  const ready = geometries.map(geometry => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const count = flat.attributes.position.count;
    if (!flat.attributes.uv) flat.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(count * 2).fill(0.5), 2));
    if (!flat.attributes.color) flat.setAttribute("color", new THREE.Float32BufferAttribute(new Array(count * 3).fill(1), 3));
    if (!flat.attributes.normal) flat.computeVertexNormals();
    return flat;
  });
  const merged = mergeGeometries(ready)!;
  geometries.forEach(g => g.dispose());
  ready.forEach(g => g.dispose());
  return merged;
}

/** Paints uniform RGB vertex colors on a geometry (for multi-shaded merged meshes). */
function tintGeo(g: THREE.BufferGeometry, hex: string, shade = 1) {
  const c = new THREE.Color(hex).multiplyScalar(shade);
  const count = g.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

/**
 * High-resolution procedural feather-parachute texture for a single dandelion pappus umbrella:
 * crisp snowy-white central pappus ring, 60 fine needle-like capillary bristles, and delicate lateral feather barbules
 * that create a crisp sunlit fuzzy halo without looking foggy or blotchy.
 */
export function pappusFeatherTexture() {
  const rnd = random(409);
  const tex = paint(512, (g, s) => {
    g.clearRect(0, 0, s, s);
    const cx = s / 2, cy = s / 2, maxR = s * 0.49;

    // Delicate airy backlit veil at the center of the umbrella (bright, crisp, never muddy).
    const haze = g.createRadialGradient(cx, cy, 0, cx, cy, maxR * 0.78);
    haze.addColorStop(0, "rgba(255,255,253,0.78)");
    haze.addColorStop(0.16, "rgba(255,255,252,0.32)");
    haze.addColorStop(0.46, "rgba(255,255,252,0.11)");
    haze.addColorStop(0.82, "rgba(255,255,255,0.03)");
    haze.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = haze;
    g.beginPath();
    g.arc(cx, cy, maxR * 0.82, 0, Math.PI * 2);
    g.fill();

    // 60 crisp silky capillary rays radiating to fine bright tips, each carrying microscopic feather barbules.
    const rays = 60;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.045;
      const len = maxR * (0.78 + rnd() * 0.21);
      const ca = Math.cos(a), sa = Math.sin(a);
      const px = -sa, py = ca;
      const curve = (rnd() - 0.5) * 10;
      const mx = cx + ca * len * 0.56 + px * curve;
      const my = cy + sa * len * 0.56 + py * curve;
      const ex = cx + ca * len + px * curve * 0.35;
      const ey = cy + sa * len + py * curve * 0.35;

      const grad = g.createLinearGradient(cx, cy, ex, ey);
      grad.addColorStop(0, "rgba(255,255,252,0.98)");
      grad.addColorStop(0.55, "rgba(255,255,253,0.84)");
      grad.addColorStop(0.88, "rgba(255,255,255,0.58)");
      grad.addColorStop(1, "rgba(255,255,255,0)");

      g.strokeStyle = grad;
      g.lineWidth = 1.45 + rnd() * 0.65;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx + ca * 3, cy + sa * 3);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();

      // Microscopic lateral feather barbules along each capillary bristle.
      const barbCount = 6;
      for (let b = 1; b <= barbCount; b++) {
        const t = 0.22 + (b / (barbCount + 1)) * 0.68;
        const bx = (1 - t) * (1 - t) * (cx + ca * 3) + 2 * (1 - t) * t * mx + t * t * ex;
        const by = (1 - t) * (1 - t) * (cy + sa * 3) + 2 * (1 - t) * t * my + t * t * ey;
        const bLen = (5.5 + rnd() * 5.5) * (1 - t * 0.32);
        for (const side of [-1, 1]) {
          const ba = a + side * (0.56 + rnd() * 0.22);
          g.strokeStyle = `rgba(255,255,253,${(0.38 * (1 - t * 0.4)).toFixed(3)})`;
          g.lineWidth = 0.68;
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(ba) * bLen, by + Math.sin(ba) * bLen);
          g.stroke();
        }
      }
    }

    // Bright central pappus knot where the filaments gather atop the beak.
    const knot = g.createRadialGradient(cx, cy, 0, cx, cy, s * 0.048);
    knot.addColorStop(0, "rgba(255,254,248,1)");
    knot.addColorStop(0.55, "rgba(255,254,248,0.88)");
    knot.addColorStop(1, "rgba(255,254,248,0)");
    g.fillStyle = knot;
    g.beginPath();
    g.arc(cx, cy, s * 0.048, 0, Math.PI * 2);
    g.fill();
  });
  tex.anisotropy = 4;
  return tex;
}

/**
 * A single sculpted 3D pappus umbrella cup (UVs mapped radially from center (0.5, 0.5) to rim)
 * sitting at the apex of a seed's rostrum, opening toward +y.
 */
function pappusUmbrellaCup(radius: number, depth: number, radialSegs = 8) {
  const pos: number[] = [], uv: number[] = [], color: number[] = [], idx: number[] = [];
  pos.push(0, 0, 0);
  uv.push(0.5, 0.5);
  color.push(1, 0.995, 0.97);

  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pos.push(ca * radius * 0.52, depth * 0.62, sa * radius * 0.52);
    uv.push(0.5 + ca * 0.25, 0.5 + sa * 0.25);
    color.push(1, 1, 1);
  }
  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    pos.push(ca * radius, depth, sa * radius);
    uv.push(0.5 + ca * 0.49, 0.5 + sa * 0.49);
    color.push(1, 1, 1);
  }

  for (let i = 0; i < radialSegs; i++) {
    const next = (i + 1) % radialSegs;
    const m0 = 1 + i, m1 = 1 + next;
    const o0 = 1 + radialSegs + i, o1 = 1 + radialSegs + next;
    idx.push(0, m1, m0);
    idx.push(m0, m1, o1, m0, o1, o0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds crisp 3D radiating capillary bristles for one seed's pappus parachute (pointing out from (0,0,0) toward +y).
 * Each bristle is a fine tapered needle-ribbon curving gracefully upward so the outer rim reads as hundreds of crisp snowy hairs.
 */
function pappusBristleCrown(count: number, radius: number, depth: number, width: number, rnd: () => number) {
  const pos: number[] = [], uv: number[] = [], color: number[] = [], idx: number[] = [];
  let vOff = 0;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
    const lenScale = 0.86 + rnd() * 0.3;
    const r = radius * lenScale;
    const h = depth * (0.9 + rnd() * 0.42);
    const ca = Math.cos(a), sa = Math.sin(a);
    const tx = -sa, tz = ca;
    const w0 = width, w1 = width * 0.52;

    const mx = ca * r * 0.52, my = h * 0.58, mz = sa * r * 0.52;
    const ex = ca * r, ey = h, ez = sa * r;

    pos.push(
      tx * w0, 0, tz * w0,
      -tx * w0, 0, -tz * w0,
      mx + tx * w1, my, mz + tz * w1,
      mx - tx * w1, my, mz - tz * w1,
      ex, ey, ez,
    );
    uv.push(0.5, 0, 0.5, 0, 0.5, 0.55, 0.5, 0.55, 0.5, 1);
    color.push(
      0.97, 0.96, 0.92,
      0.97, 0.96, 0.92,
      1, 1, 0.99,
      1, 1, 0.99,
      1, 1, 1,
    );
    idx.push(
      vOff + 0, vOff + 2, vOff + 1,
      vOff + 1, vOff + 2, vOff + 3,
      vOff + 2, vOff + 4, vOff + 3,
    );
    vOff += 5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A tiny tapered ribbed espresso-brown achene (cypsela) fruit pointing along +y from y=0 to y=length. */
function acheneSpindle(length: number, radius: number) {
  const pts = [
    new THREE.Vector2(0.0005, 0),
    new THREE.Vector2(radius * 0.68, length * 0.22),
    new THREE.Vector2(radius, length * 0.6),
    new THREE.Vector2(radius * 0.72, length * 0.86),
    new THREE.Vector2(radius * 0.22, length),
  ];
  const g = new THREE.LatheGeometry(pts, 5);
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  // Rich dark toasted espresso-mahogany base transitioning to warm golden-brown apex (like backlit macro photography).
  const baseC = new THREE.Color("#3b2615"), midC = new THREE.Color("#6e4b28"), tipC = new THREE.Color("#a88250"), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getY(i) / length, 0, 1);
    c.copy(t < 0.58 ? baseC.clone().lerp(midC, t / 0.58) : midC.clone().lerp(tipC, (t - 0.58) / 0.42));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a complete, botanically accurate macro 3D dandelion seedhead (blowball) facing +y,
 * with its stem-join base at y = 0 and spherical puffball centered at y = 0.07:
 *  - pitted convex dark espresso-olive receptacle cushion + slender collar
 *  - two whorls of downward-curling reflexed green involucral bracts
 *  - 136–150 individual seeds on a Fibonacci sphere, each built feather by feather:
 *    espresso-brown achene -> hair-thin cream rostrum -> 12 crisp 3D outer capillary bristles -> gossamer feathered umbrella.
 * Variants:
 *  - 0: Full, ultra-lush symmetrical backlit sphere (146 seeds) — iconic macro sunset blowball!
 *  - 1: Dramatic wind-swept half-blown head (~36% of upper-left side blown away exposing the pitted dome + lifting edge seeds)!
 *  - 2: Airy full natural sphere (136 seeds) for rich organic variation in dense meadows.
 */
/**
 * Photo-faithful 2-tier reflexed involucral bract crown right beneath a dandelion blowball:
 * long, slender, lance-shaped dark olive-green bracts flaring outward & curling gracefully downward
 * with subtle recurved russet-olive tips (matching macro Taraxacum officinale blowball anatomy).
 */
function buildDandelionBracts(rnd: () => number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  // Plump tapered peduncle collar where the hollow scape meets the receptacle
  const collar = new THREE.CylinderGeometry(0.036, 0.016, 0.072, 12).translate(0, 0.022, 0);
  const cp = collar.attributes.position, cc = new Float32Array(cp.count * 3);
  const baseC = new THREE.Color("#496d28"), neckC = new THREE.Color("#2f4c1a"), tmp = new THREE.Color();
  for (let i = 0; i < cp.count; i++) {
    const t = THREE.MathUtils.smoothstep(cp.getY(i), -0.014, 0.058);
    tmp.copy(baseC).lerp(neckC, t);
    cc[i * 3] = tmp.r; cc[i * 3 + 1] = tmp.g; cc[i * 3 + 2] = tmp.b;
  }
  collar.setAttribute("color", new THREE.Float32BufferAttribute(cc, 3));
  parts.push(collar);

  // Sculpted curving involucral bract blade (narrow lance-shape with outward-curled graceful tip!)
  const makeBract = (len: number, w: number, curl: number) => {
    const su = 4, sv = 10, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const cRoot = new THREE.Color("#2a4a18"), cMid = new THREE.Color("#4a7428"), cTip = new THREE.Color("#735334");
    for (let j = 0; j <= sv; j++) {
      const v = j / sv;
      const halfW = w * 0.5 * (1 - 0.12 * v) * Math.pow(Math.max(0.001, 1 - Math.pow(v, 1.85)), 0.72);
      // Graceful downward droop transitioning into a delicate outward-hooked recurve at the tip
      const zCurve = -len * (0.20 * v * v + curl * Math.pow(Math.max(0, v - 0.45), 2.1));
      const y = v * len;
      for (let i = 0; i <= su; i++) {
        const u = i / su, s = u * 2 - 1;
        const x = s * halfW;
        const cup = 0.004 * (1 - s * s) * (1 - 0.5 * v);
        pos.push(x, y, zCurve + cup);
        uv.push(u, v);
        tmp.copy(cRoot).lerp(cMid, THREE.MathUtils.smoothstep(v, 0.05, 0.65)).lerp(cTip, THREE.MathUtils.smoothstep(v, 0.76, 1.0) * 0.62);
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
      const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };

  // Tier 1 (15 long spreading-reflexed outer bracts flaring visibly under the blowball) + Tier 2 (11 deeper reflexed inner bracts)
  for (const [count, len, w, tilt, yOff, phase, curl] of [
    [15, 0.215, 0.024, 2.26, 0.032, 0, 0.24],
    [11, 0.168, 0.020, 2.66, 0.020, 0.5, 0.16],
  ] as const) {
    for (let k = 0; k < count; k++) {
      const b = makeBract(len * (0.88 + rnd() * 0.24), w, curl + (rnd() - 0.5) * 0.08);
      b.rotateX(tilt + (rnd() - 0.5) * 0.22);
      b.translate(0, yOff, 0.026);
      b.rotateY(((k + phase) / count) * Math.PI * 2 + (rnd() - 0.5) * 0.10);
      parts.push(b);
    }
  }
  return parts;
}

/**
 * Multi-layered blooming golden-yellow dandelion flower head (`Taraxacum officinale` composite blossom)
 * with cupped green involucre bracts and ~110 fine radiating ligulate ray florets.
 */
export function yellowDandelionHead(seed = 211): { bracts: THREE.BufferGeometry; florets: THREE.BufferGeometry } {
  const rnd = random(seed);
  const bractParts: THREE.BufferGeometry[] = [];
  bractParts.push(tintGeo(new THREE.CylinderGeometry(0.038, 0.016, 0.075, 10).translate(0, 0.034, 0), "#3f6524", 0.96));
  // Upright inner involucre cup cradling the golden florets + flaring/reflexed outer bracts
  for (let k = 0; k < 12; k++) {
    const b = tintGeo(leafletGeometry(0.115, 0.022, 0.025, 0.35), "#3b6120", 0.92 + rnd() * 0.16);
    b.rotateX(0.45 + (rnd() - 0.5) * 0.12);
    b.translate(0, 0.036, 0.034);
    b.rotateY((k / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.06);
    bractParts.push(b);
  }
  for (let k = 0; k < 12; k++) {
    const b = tintGeo(leafletGeometry(0.125, 0.021, 0.055, 0.42), "#4c742b", 0.90 + rnd() * 0.16);
    b.rotateX(2.05 + (rnd() - 0.5) * 0.25);
    b.translate(0, 0.032, 0.030);
    b.rotateY(((k + 0.5) / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.08);
    bractParts.push(b);
  }

  const floretParts: THREE.BufferGeometry[] = [];
  const rings: [number, number, number, number, number, string][] = [
    [34, 0.165, 0.020, 1.46, 0.068, "#ffd426"], // outer flat-spreading golden strap rays
    [30, 0.145, 0.019, 1.18, 0.076, "#ffc414"], // mid-outer bright gold rays
    [26, 0.118, 0.018, 0.84, 0.082, "#ffb308"], // mid-inner cupped amber-gold rays
    [20, 0.085, 0.017, 0.42, 0.086, "#f59d00"], // upright warm golden center florets
  ];
  for (const [count, len, w, tilt, yBase, hex] of rings) {
    for (let k = 0; k < count; k++) {
      const f = tintGeo(leafletGeometry(len * (0.90 + rnd() * 0.20), w, 0.035, 0.45), hex, 0.92 + rnd() * 0.16);
      f.rotateX(tilt + (rnd() - 0.5) * 0.16);
      f.translate(0, yBase, 0.018 + (1.5 - tilt) * 0.008);
      f.rotateY((k / count) * Math.PI * 2 + rnd() * 0.18);
      floretParts.push(f);
    }
  }
  // Golden center button
  floretParts.push(tintGeo(new THREE.SphereGeometry(0.038, 10, 8).scale(1, 0.65, 1).translate(0, 0.095, 0), "#e89200", 1));

  return {
    bracts: mergeParts(bractParts),
    florets: mergeParts(floretParts),
  };
}

/**
 * Closed slender pointed teardrop dandelion flower bud with cupped overlapping sepal scales
 * and delicate recurved outer calyx bracts (zero blocky cylinders!).
 */
export function dandelionBudGeometry(seed = 317): { bracts: THREE.BufferGeometry; tip: THREE.BufferGeometry } {
  const rnd = random(seed);
  const bractParts: THREE.BufferGeometry[] = [];
  // Slender tapered teardrop calyx bulb (narrow at base & pointed tip, never a flat-topped cylinder!)
  const bulb = new THREE.SphereGeometry(0.030, 12, 10).scale(0.86, 1.85, 0.86).translate(0, 0.050, 0);
  bractParts.push(tintGeo(bulb, "#3a6120", 0.96));
  // Overlapping upright pointed inner sepal tips closing cleanly over the bud crown
  for (let k = 0; k < 8; k++) {
    const u = tintGeo(leafletGeometry(0.088, 0.020, 0.024, 0.42), "#355a1c", 0.90 + rnd() * 0.16);
    u.rotateX(0.14 + (rnd() - 0.5) * 0.06);
    u.translate(0, 0.018, 0.018);
    u.rotateY((k / 8) * Math.PI * 2);
    bractParts.push(u);
  }
  // Delicate slender reflexed outer bracts curling gently downward around the bud waist
  for (let k = 0; k < 9; k++) {
    const b = tintGeo(leafletGeometry(0.082, 0.014, 0.048, 0.42), "#4b7528", 0.90 + rnd() * 0.18);
    b.rotateX(2.15 + (rnd() - 0.5) * 0.25);
    b.translate(0, 0.022, 0.019);
    b.rotateY(((k + 0.5) / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.10);
    bractParts.push(b);
  }
  // Tiny peek of tightly furled golden-yellow floret tips at the pointed apex
  const tipParts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const p = tintGeo(leafletGeometry(0.028, 0.009, 0.008, 0.4), "#f4c218", 0.94 + rnd() * 0.12);
    p.rotateX(0.12 + rnd() * 0.08);
    p.translate(0, 0.092, 0.005);
    p.rotateY((k / 6) * Math.PI * 2);
    tipParts.push(p);
  }
  return { bracts: mergeParts(bractParts), tip: mergeParts(tipParts) };
}

export function dandelionHead(variant: number, seed: number): FlowerHead {
  const rnd = random(seed + variant * 53);
  const CENTER_Y = 0.07;
  const CORE_R = 0.048;

  // 1. Pitted convex dark-brown & sage receptacle dome (gives the unmistakable dark backlit core of real blowballs).
  const coreParts: THREE.BufferGeometry[] = [];
  const dome = new THREE.SphereGeometry(CORE_R, 20, 14).scale(1, 0.86, 1);
  const dp = dome.attributes.position, dc = new Float32Array(dp.count * 3);
  const lowC = new THREE.Color("#4e6334"), topC = new THREE.Color("#4a331d"), pitC = new THREE.Color("#b59f76"), tmpC = new THREE.Color();
  for (let i = 0; i < dp.count; i++) {
    const t = THREE.MathUtils.smoothstep(dp.getY(i), -CORE_R * 0.55, CORE_R * 0.45);
    const pitWave = 0.5 + 0.5 * Math.sin(dp.getX(i) * 165) * Math.cos(dp.getZ(i) * 165);
    tmpC.copy(lowC).lerp(topC, t).lerp(pitC, pitWave * 0.24 * t);
    dc[i * 3] = tmpC.r; dc[i * 3 + 1] = tmpC.g; dc[i * 3 + 2] = tmpC.b;
  }
  dome.setAttribute("color", new THREE.Float32BufferAttribute(dc, 3));
  dome.translate(0, CENTER_Y - 0.012, 0);
  coreParts.push(dome);

  // 2. Reflexed green involucral bracts curling gracefully downward & outward right under the blowball!
  const bractParts = buildDandelionBracts(rnd);

  // 3. Individual seeds distributed evenly on a golden-angle Fibonacci sphere (feather by feather).
  const acheneParts: THREE.BufferGeometry[] = [];
  const beakParts: THREE.BufferGeometry[] = [];
  const rayParts: THREE.BufferGeometry[] = [];
  const pappusParts: THREE.BufferGeometry[] = [];

  const totalSlots = variant === 1 ? 150 : variant === 2 ? 136 : 146;
  // Wind blowing toward upper-left (-x, +y, +z) so the left/upper-left side of variant 1 opens cleanly to the camera!
  const gustDir = new THREE.Vector3(-0.82, 0.44, 0.36).normalize();
  const dir = new THREE.Vector3(), q = new THREE.Quaternion(), spin = new THREE.Quaternion();
  const baseAchene = acheneSpindle(0.036, 0.0064);

  for (let i = 0; i < totalSlots; i++) {
    const frac = (i + 0.5) / totalSlots;
    const cosPhi = 1 - frac * 1.84; // 1.0 -> -0.84 (tight full puffball down to the reflexed bracts)
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const theta = i * GOLDEN_ANGLE;

    dir.set(sinPhi * Math.cos(theta), cosPhi, sinPhi * Math.sin(theta));
    dir.x += (rnd() - 0.5) * 0.042;
    dir.y += (rnd() - 0.5) * 0.036;
    dir.z += (rnd() - 0.5) * 0.042;
    dir.normalize();

    // Variant 1: dramatic half-blown wind-swept head (upper-left arc blown clean, rim seeds actively peeling off!).
    let lift = 0;
    let peelTilt = 0;
    if (variant === 1) {
      const downwind = dir.dot(gustDir);
      if (downwind > 0.42 && rnd() < 0.9) continue;
      if (downwind > 0.2 && downwind <= 0.42 && rnd() < 0.46) {
        lift = 0.022 + rnd() * 0.055;
        peelTilt = 0.25 + rnd() * 0.35;
      }
    }

    const stalkLen = 0.136 * (0.94 + rnd() * 0.12);
    const startR = CORE_R * 0.85 + lift;
    const acheneEndR = startR + 0.033;
    const apexR = acheneEndR + stalkLen;

    const seedDir = peelTilt > 0 ? dir.clone().lerp(gustDir, peelTilt).normalize() : dir;
    q.setFromUnitVectors(UP, seedDir).multiply(spin.setFromAxisAngle(UP, rnd() * Math.PI * 2));

    // A. Achene (cypsela) anchored on receptacle
    const ach = baseAchene.clone().applyQuaternion(q);
    ach.translate(dir.x * startR, CENTER_Y + dir.y * startR, dir.z * startR);
    acheneParts.push(ach);

    // B. Slender hair-like rostrum (beak)
    const beak = new THREE.CylinderGeometry(0.0011, 0.0018, stalkLen, 3, 1);
    beak.translate(0, stalkLen * 0.5, 0);
    tintGeo(beak, "#f5eee2", 0.94 + rnd() * 0.08);
    beak.applyQuaternion(q);
    beak.translate(dir.x * acheneEndR, CENTER_Y + dir.y * acheneEndR, dir.z * acheneEndR);
    beakParts.push(beak);

    // C. 12 crisp 3D needle-like capillary bristles per seed (~1,750 real 3D outer hairs per head!)
    const crownRadius = 0.054 * (0.92 + rnd() * 0.18);
    const crownDepth = 0.034 * (0.9 + rnd() * 0.28);
    const crown = pappusBristleCrown(12, crownRadius, crownDepth, 0.00175, rnd);
    crown.applyQuaternion(q);
    crown.translate(
      dir.x * acheneEndR + seedDir.x * stalkLen,
      CENTER_Y + dir.y * acheneEndR + seedDir.y * stalkLen,
      dir.z * acheneEndR + seedDir.z * stalkLen,
    );
    rayParts.push(crown);

    // D. Gossamer backlit feathered umbrella cup
    const cup = pappusUmbrellaCup(crownRadius * 1.12, crownDepth * 0.92, 8);
    cup.applyQuaternion(q);
    cup.translate(
      dir.x * acheneEndR + seedDir.x * stalkLen,
      CENTER_Y + dir.y * acheneEndR + seedDir.y * stalkLen,
      dir.z * acheneEndR + seedDir.z * stalkLen,
    );
    pappusParts.push(cup);
  }
  baseAchene.dispose();

  return [
    { part: "dandelionCore", geometry: mergeParts(coreParts) },
    { part: "green", geometry: mergeParts(bractParts) },
    { part: "achene", geometry: mergeParts(acheneParts) },
    { part: "beak", geometry: mergeParts(beakParts) },
    { part: "pappusRays", geometry: mergeParts(rayParts) },
    { part: "pappus", geometry: mergeParts(pappusParts) },
  ];
}

/**
 * A LIVE, physically coherent shedding 3D dandelion seedhead (`Taraxacum officinale`):
 * - Uses the exact same pitted receptacle dome + reflexed green bracts + backlit pappus materials as `dandelionHead`.
 * - Deterministic spatial peel order (most wind-exposed crest peels off FIRST in cohesive gust waves, visibly
 *   revealing the pitted dark-brown receptacle underneath while ~36% sheltered leeward seeds remain rooted).
 * - Analytical fluid-drag lift-off + shared traveling breeze-ribbon wave + upright pendulum-parachute attitude so
 *   every seed detaches cleanly from its exact socket, rides the same coherent wind stream far off-screen, and
 *   never teleports, pops, or scatters randomly into the grass!
 */
export function makeLiveSheddingDandelionHead(options: {
  coreMat: THREE.Material;
  greenMat: THREE.Material;
  raysMat: THREE.Material;
  pappusMat: THREE.Material;
  direction?: 1 | -1;
  seed?: number;
  sky?: Sky;
}) {
  const { coreMat, greenMat, raysMat, pappusMat, direction = -1, sky = "sunset" } = options;
  const rnd = random(options.seed ?? 613);
  const CENTER_Y = 0.07;
  const CORE_R = 0.048;

  const group = new THREE.Group();
  group.userData.isDandelion = true;

  // 1. Pitted convex dark-brown & sage receptacle dome (visibly revealed as the windward side peels away!)
  const dome = new THREE.SphereGeometry(CORE_R, 20, 14).scale(1, 0.86, 1);
  const dp = dome.attributes.position, dc = new Float32Array(dp.count * 3);
  const lowC = new THREE.Color("#4e6334"), topC = new THREE.Color("#4a331d"), pitC = new THREE.Color("#c2ab80"), tmpC = new THREE.Color();
  for (let i = 0; i < dp.count; i++) {
    const t = THREE.MathUtils.smoothstep(dp.getY(i), -CORE_R * 0.55, CORE_R * 0.45);
    const pitWave = 0.5 + 0.5 * Math.sin(dp.getX(i) * 165) * Math.cos(dp.getZ(i) * 165);
    tmpC.copy(lowC).lerp(topC, t).lerp(pitC, pitWave * 0.3 * t);
    dc[i * 3] = tmpC.r; dc[i * 3 + 1] = tmpC.g; dc[i * 3 + 2] = tmpC.b;
  }
  dome.setAttribute("color", new THREE.Float32BufferAttribute(dc, 3));
  dome.translate(0, CENTER_Y - 0.012, 0);
  const domeMesh = new THREE.Mesh(dome, coreMat);
  domeMesh.castShadow = true;
  group.add(domeMesh);

  // 2. Reflexed green involucral bracts curling gracefully downward & outward right under the blowball!
  const bractParts = buildDandelionBracts(rnd);
  const bractGeo = mergeParts(bractParts);
  const bractMesh = new THREE.Mesh(bractGeo, greenMat);
  bractMesh.castShadow = true;
  group.add(bractMesh);

  // 3. Single shared seed unit geometry (origin at achene base, extending radially along +y!)
  const stalkLen = 0.136;
  const ach = acheneSpindle(0.036, 0.0064);
  const beak = tintGeo(new THREE.CylinderGeometry(0.0011, 0.0018, stalkLen, 3, 1).translate(0, 0.033 + stalkLen * 0.5, 0), "#f5eee2", 0.96);
  const crown = pappusBristleCrown(12, 0.056, 0.035, 0.00185, random(731)).translate(0, 0.033 + stalkLen, 0);
  const seedFrameGeo = mergeParts([ach, beak, crown]);
  const seedCupGeo = pappusUmbrellaCup(0.064, 0.033, 8).translate(0, 0.033 + stalkLen, 0);

  const TOTAL = 152;
  const frames = new THREE.InstancedMesh(seedFrameGeo, raysMat, TOTAL);
  const cups = new THREE.InstancedMesh(seedCupGeo, pappusMat, TOTAL);
  frames.frustumCulled = cups.frustumCulled = false;
  frames.userData.noAO = cups.userData.noAO = true;
  frames.userData.quietInk = cups.userData.quietInk = true;
  frames.userData.noFrame = cups.userData.noFrame = true;
  cups.renderOrder = 2;
  group.add(frames, cups);

  // Delicate backlit golden/silver pollen spores drifting strictly along the SAME coherent wind ribbon.
  const night = sky === "night", sunset = sky === "sunset";
  const moteCount = 34;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = Array.from({ length: moteCount }, () => [rnd(), (rnd() - 0.5), (rnd() - 0.5), rnd() * Math.PI * 2, 0.55 + rnd() * 0.45]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteSprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const moteMat = new THREE.PointsMaterial({
    map: moteSprite,
    size: night ? 0.095 : sunset ? 0.08 : 0.065,
    transparent: true,
    opacity: night ? 0.72 : sunset ? 0.46 : 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(night ? "#cbb8ff" : sunset ? "#ffd99c" : "#fff9e6").multiplyScalar(night ? 1.55 : 1.15),
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  motes.userData.noFrame = true;
  group.add(motes);

  // Coherent 3D wind vector: sweeps diagonally upward & across into the golden-hour sunbeams (even as the stem bows into the gust!).
  const windDir = new THREE.Vector3(direction * 0.85, 0.44, 0.14).normalize();
  const baseQ = new THREE.Quaternion(), spinQ = new THREE.Quaternion();

  type LiveSeed = {
    dir: THREE.Vector3;
    peelDir: THREE.Vector3;
    basePos: THREE.Vector3;
    baseQuat: THREE.Quaternion;
    scale: number;
    exposure: number;
    sheds: boolean;
    rankFrac: number;
    tDetach: number;    // seconds within the 20s wind cycle when this seed separates from its socket
    speed: number;      // terminal breeze speed along windDir
    buoyancy: number;   // subtle individual thermal lift variation
    ribbonY: number;    // subtle vertical stream lane
    ribbonZ: number;    // subtle depth stream lane
    ph: number;
    spinRate: number;
  };

  const seeds: LiveSeed[] = [];
  for (let i = 0; i < TOTAL; i++) {
    const frac = (i + 0.5) / TOTAL;
    const cosPhi = 1 - frac * 1.84;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const theta = i * GOLDEN_ANGLE;
    const dir = new THREE.Vector3(
      sinPhi * Math.cos(theta) + (rnd() - 0.5) * 0.036,
      cosPhi + (rnd() - 0.5) * 0.03,
      sinPhi * Math.sin(theta) + (rnd() - 0.5) * 0.036,
    ).normalize();

    const startR = CORE_R * 0.85;
    const basePos = new THREE.Vector3(dir.x * startR, CENTER_Y + dir.y * startR, dir.z * startR);
    baseQ.setFromUnitVectors(UP, dir).multiply(spinQ.setFromAxisAngle(UP, rnd() * Math.PI * 2));

    // Physical wind-shear exposure on the sphere (upper & windward-facing crown catches the breeze first!).
    const exposure = dir.dot(windDir) + dir.y * 0.24 + (rnd() - 0.5) * 0.07;
    const peelDir = dir.clone().lerp(windDir, 0.55).normalize();

    seeds.push({
      dir,
      peelDir,
      basePos,
      baseQuat: baseQ.clone(),
      scale: 0.92 + rnd() * 0.14,
      exposure,
      sheds: false,
      rankFrac: 0,
      tDetach: 99,
      speed: 0.64 + rnd() * 0.22,
      buoyancy: 0.22 + rnd() * 0.42,
      ribbonY: (rnd() - 0.42) * 0.52,
      ribbonZ: (rnd() - 0.5) * 0.95,
      ph: rnd() * Math.PI * 2,
      spinRate: (rnd() > 0.5 ? 1 : -1) * (0.28 + rnd() * 0.44),
    });
  }

  // Deterministic spatial sort: most wind-exposed crest peels first, interleaved into 3 continuous overlapping
  // wind waves so fresh ribbons of seeds are ALWAYS peeling off the head with zero dead pauses and zero teleporting!
  const order = seeds.map((_, idx) => idx).sort((a, b) => seeds[b].exposure - seeds[a].exposure);
  const SHED_COUNT = Math.round(TOTAL * 0.64); // ~97 seeds continuously cycle; ~55 sheltered seeds keep a realistic windswept crescent
  const CYCLE_DUR = 10.5; // crisp, lively continuous loop (3 overlapping 3.5s breeze waves!)
  const WAVE_GAP = CYCLE_DUR / 3; // 3.5s between wave crests
  const FLY_DUR = 5.2; // sails completely off-screen (4.2..5.6 units) before fading & unfurling cleanly back on the dome!
  const PRE_WINDOW = 0.52;
  const REGROW_START = FLY_DUR + 0.35; // 5.55s: strictly AFTER seed is 100% off-screen!
  const REGROW_DUR = 1.45; // 5.55s -> 7.0s: silky radial unfurl right on its exact receptacle socket
  const DRAG_TAU = 0.72; // responsive aerodynamic lift-off curve

  for (let rank = 0; rank < SHED_COUNT; rank++) {
    const s = seeds[order[rank]];
    const wave = rank % 3;
    const posInWave = Math.floor(rank / 3) / Math.max(1, Math.ceil(SHED_COUNT / 3) - 1);
    s.sheds = true;
    s.rankFrac = posInWave;
    s.speed = 0.92 + rnd() * 0.26;
    // Spatial crest-to-flank peel order within each 3.5s wave (zero random popcorn, zero silent gaps!)
    const micro = (rnd() - 0.5) * 0.16;
    s.tDetach = ((wave * WAVE_GAP + posInWave * 2.65 + micro) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR;
  }

  // Smooth continuous breathing wind cadence synced to the 3.5s wave cycle (never stops or freezes!).
  const gustStrengthAt = (t: number) => 0.44 + 0.56 * (0.5 + 0.5 * Math.sin(t * ((Math.PI * 2) / WAVE_GAP) - 0.45));

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), flyQ = new THREE.Quaternion();
  const e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const detachPos = new THREE.Vector3();

  const update = (t: number) => {
    const cycleT = ((t + 2.1) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR;
    const gust = gustStrengthAt(t);

    for (let i = 0; i < TOTAL; i++) {
      const s = seeds[i];
      if (!s.sheds) {
        // Sheltered leeward seeds stay anchored on the receptacle, bowing & shivering naturally with each gust.
        const bend = gust * 0.085 + Math.sin(t * 2.4 + s.ph) * (0.015 + 0.025 * gust);
        e.set(Math.sin(t * 1.9 + s.ph) * 0.018 * gust, 0, direction * -bend);
        flyQ.setFromEuler(e);
        q.copy(s.baseQuat).premultiply(flyQ);
        sc.setScalar(s.scale);
        m.compose(s.basePos, q, sc);
        frames.setMatrixAt(i, m);
        cups.setMatrixAt(i, m);
        continue;
      }

      // Circular per-seed phase (0 = exact moment of separation; 10.5 wraps seamlessly back to 0!).
      const localAge = ((cycleT - s.tDetach) % CYCLE_DUR + CYCLE_DUR) % CYCLE_DUR;

      if (localAge < FLY_DUR) {
        // Detached: smooth zero-jump acceleration from its exact socket along the coherent wind ribbon!
        const age = localAge;
        const sDrag = age - DRAG_TAU * (1 - Math.exp(-age / DRAG_TAU));
        const along = sDrag * s.speed;
        const spreadRamp = THREE.MathUtils.smoothstep(age, 0, 1.75);

        // Shared spatial-temporal breeze waves so neighboring seeds undulate together like real wind currents!
        const wave1 = Math.sin(t * 1.05 - along * 1.02) * 0.24 * spreadRamp;
        const wave2 = Math.cos(t * 0.64 - along * 0.60 + 1.1) * 0.14 * spreadRamp;
        const microSway = Math.sin(t * 1.7 + s.ph) * 0.05 * spreadRamp;
        const thermalRise = sDrag * s.buoyancy * 0.28;

        detachPos.copy(s.basePos).addScaledVector(s.peelDir, 0.044);
        p.set(
          detachPos.x + windDir.x * along + microSway * 0.5,
          detachPos.y + windDir.y * along + thermalRise + s.ribbonY * spreadRamp + wave1 + wave2 * 0.6,
          detachPos.z + windDir.z * along + s.ribbonZ * spreadRamp + wave2 * 1.15 + microSway,
        );

        // Realistic pendulum-parachute orientation: heavy brown achene hangs below, silky pappus leans smoothly into the breeze.
        const orientT = THREE.MathUtils.smoothstep(age, 0, 0.85);
        const breezeRock = Math.cos(t * 1.05 - along * 1.02) * 0.14;
        const leanZ = direction * (-0.34 - 0.16 * gust - breezeRock);
        const pitchX = 0.11 + Math.sin(t * 0.9 - along * 0.7 + s.ph * 0.35) * 0.14;
        const yaw = s.ph + age * s.spinRate;
        e.set(pitchX, yaw, leanZ, "YXZ");
        flyQ.setFromEuler(e);
        q.copy(s.baseQuat).slerp(flyQ, orientT);

        // Full natural scale across the entire visible screen; fade cleanly ONLY far past the frame edge!
        const fadeOut = 1 - THREE.MathUtils.smoothstep(age, FLY_DUR - 1.25, FLY_DUR);
        sc.setScalar(Math.max(0.0001, s.scale * fadeOut));
      } else if (localAge < REGROW_START) {
        // Brief off-screen clear before unfurling silently back on the dome.
        p.copy(s.basePos);
        q.copy(s.baseQuat);
        sc.setScalar(0.0001);
      } else if (localAge < REGROW_START + REGROW_DUR) {
        // Smooth radial unfurl back on its exact receptacle socket while other waves keep flying!
        const grow = THREE.MathUtils.smoothstep(localAge, REGROW_START, REGROW_START + REGROW_DUR);
        p.copy(s.basePos);
        q.copy(s.baseQuat);
        sc.setScalar(Math.max(0.0001, s.scale * grow));
      } else {
        // Rooted on the dome, then trembling & pulling smoothly out of its socket right before detachment!
        const pre = THREE.MathUtils.smoothstep(localAge, CYCLE_DUR - PRE_WINDOW, CYCLE_DUR);
        const quiver = Math.sin(t * 15.5 + s.ph) * 0.055 * pre + Math.sin(t * 2.6 + s.ph) * 0.018 * gust;
        const peelLift = pre * pre * 0.044;
        p.copy(s.basePos).addScaledVector(s.peelDir, peelLift);
        e.set(quiver * 0.55, quiver * 0.35, direction * -(gust * 0.07 + pre * 0.34) + quiver);
        flyQ.setFromEuler(e);
        q.copy(s.baseQuat).premultiply(flyQ);
        sc.setScalar(s.scale);
      }

      m.compose(p, q, sc);
      frames.setMatrixAt(i, m);
      cups.setMatrixAt(i, m);
    }

    frames.instanceMatrix.needsUpdate = true;
    cups.instanceMatrix.needsUpdate = true;

    // Backlit dust/pollen spores flowing gently along the exact same wind vector (never cluttering the grass).
    for (let i = 0; i < moteCount; i++) {
      const [u0, laneY, laneZ, ph, sp] = moteSeeds[i];
      const k = (u0 + t * (0.055 * sp)) % 1;
      const along = 0.14 + k * 4.4;
      const ramp = THREE.MathUtils.smoothstep(k, 0, 0.35);
      const wave = Math.sin(t * 1.05 - along * 1.02) * 0.22 * ramp;
      motePos[i * 3] = windDir.x * along;
      motePos[i * 3 + 1] = CENTER_Y + windDir.y * along + laneY * 0.7 * ramp + wave + 0.08 * ramp;
      motePos[i * 3 + 2] = windDir.z * along + laneZ * 0.95 * ramp + Math.cos(t * 0.6 + ph) * 0.12 * ramp;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  update(0);

  return {
    object: group,
    update,
    gustAt: (t: number) => gustStrengthAt(t),
    dispose() {
      dome.dispose();
      bractGeo.dispose();
      seedFrameGeo.dispose();
      seedCupGeo.dispose();
      frames.dispose();
      cups.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      moteSprite.dispose();
    },
  };
}

/**
 * A realistic blown-away bare dandelion receptacle & reflexed green bracts (with 2–3 clinging seeds left behind),
 * scattered naturally in dense dandelion meadows just like real wild dandelion fields!
 */
export function dandelionBareStemGeometry(height = 0.52, seed = 19) {
  const rnd = random(seed);
  const parts: THREE.BufferGeometry[] = [];
  const stem = tintGeo(new THREE.CylinderGeometry(0.009, 0.013, height, 6, 1).translate(0, height / 2, 0), "#78963c", 0.95);
  parts.push(stem);
  const dome = tintGeo(new THREE.SphereGeometry(0.036, 12, 8).scale(1, 0.65, 1).translate(0, height + 0.015, 0), "#b5a078", 0.92);
  parts.push(dome);
  for (let k = 0; k < 10; k++) {
    const b = tintGeo(leafletGeometry(0.095, 0.022, 0.05, 0.4), "#4c722c", 0.9 + rnd() * 0.16);
    b.rotateX(2.68 + (rnd() - 0.5) * 0.2);
    b.translate(0, height, 0.02);
    b.rotateY((k / 10) * Math.PI * 2);
    parts.push(b);
  }
  return mergeParts(parts);
}

/**
 * Authentic runcinate ("lion's tooth" / dent-de-lion) dandelion basal leaf matching real botanical anatomy:
 * narrow pinkish-ivory petiole foot, 5 deeply cut backward-pointing triangular lobes per side cutting 70%
 * toward the raised pale cream-white central midrib, fine sinus denticles, and a broad spearhead terminal lobe!
 */
export function dandelionLeafGeometry(length = 0.64, width = 0.22) {
  const su = 14, sv = 56, pos: number[] = [], uv: number[] = [], color: number[] = [], idx: number[] = [];

  // Asymmetric runcinate half-width profile (deep backward-pointing triangular "lion teeth" + broad spade apex!)
  const lobeProfile = (v: number, side: number): number => {
    // Narrow fleshy petiole stalk at very bottom
    if (v < 0.08) return 0.10 + 0.04 * (v / 0.08);
    // Broad spearhead / spade terminal lobe (v = 0.78..1.0)
    if (v > 0.78) {
      const t = (v - 0.78) / 0.22;
      return Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.94 + 0.06), 0.78)), 0.72) * 0.78;
    }
    // 5 dramatic backward-pointing sawtooth lobes along v = 0.08..0.78 (slight natural left/right offset!)
    const u = (v - 0.08) / 0.70;
    const env = Math.sin(Math.PI * Math.pow(u, 0.76) * 0.88 + 0.14) * (0.45 + 0.55 * THREE.MathUtils.smoothstep(u, 0.0, 0.35));
    const shifted = u * 5.0 + (side < 0 ? 0.18 : 0.0);
    const cell = shifted - Math.floor(shifted);
    // Backward-pointing lion-tooth profile: sharp steep drop at base of each tooth (`cell ~ 0.16`), long sweeping back edge!
    let tooth: number;
    if (cell < 0.16) {
      // Steep underside notch cutting backward toward the stem
      tooth = Math.pow(cell / 0.16, 0.58);
    } else if (cell < 0.80) {
      // Sweeping triangular lobe tapering cleanly down into the deep sinus
      const k = (cell - 0.16) / 0.64;
      tooth = Math.pow(1 - k, 1.35);
    } else {
      // Tiny secondary denticle in the sinus valley (real dandelion detail!)
      const k = (cell - 0.80) / 0.20;
      tooth = 0.06 + 0.14 * Math.sin(k * Math.PI);
    }
    // Core wing stays slender (0.14) so the triangular teeth cut deeply (70%+) like real lion's-tooth leaves!
    return 0.12 + env * (0.10 + 0.88 * tooth);
  };

  for (let j = 0; j <= sv; j++) {
    const v = j / sv;
    const leftHalf = width * 0.5 * lobeProfile(v, -1);
    const rightHalf = width * 0.5 * lobeProfile(v, 1);

    for (let i = 0; i <= su; i++) {
      const u = i / su, s = u * 2 - 1, edge = Math.abs(s);
      const half = s < 0 ? leftHalf : rightHalf;
      const x = s * half;
      // Backward sweep on lobe tips (runcinate hook pointing gently toward the plant base!)
      const lobeTipPull = -0.022 * Math.max(0, half / (width * 0.5) - 0.32) * edge * edge;
      const y = v * length + lobeTipPull;
      // Graceful outward arch + subtle organic ruffle along jagged lobe margins + raised fleshy midrib keel!
      const midribKeel = Math.exp(-((edge / 0.13) ** 2)) * 0.011 * (1 - 0.65 * v);
      const ruffle = Math.sin(v * 26 + (s < 0 ? 0 : 1.4)) * 0.008 * edge * THREE.MathUtils.smoothstep(v, 0.12, 0.85);
      const arch = -length * (0.20 * v * v + 0.11 * v * v * v) + 0.022 * edge * edge - midribKeel + ruffle;
      pos.push(x, y, arch);
      uv.push(u, v);

      // Authentic dandelion leaf coloration: prominent pale creamy-ivory central midrib, blush-russet petiole foot, rich chlorophyll lamina!
      const midrib = Math.exp(-((edge / 0.14) ** 2)) * (1 - 0.35 * v);
      const footBlush = Math.exp(-((v / 0.11) ** 2)) * (0.55 + 0.45 * midrib);
      const shade = 0.82 + 0.18 * v;
      let r = THREE.MathUtils.lerp(0.30 * shade, 0.90, midrib * 0.86);
      let gCol = THREE.MathUtils.lerp(0.56 * shade, 0.93, midrib * 0.86);
      let b = THREE.MathUtils.lerp(0.20 * shade, 0.74, midrib * 0.86);
      // Warm pinkish-russet petiole foot tint (exact botanical detail from reference photo 3!)
      r = THREE.MathUtils.lerp(r, 0.66, footBlush * 0.45);
      gCol = THREE.MathUtils.lerp(gCol, 0.42, footBlush * 0.45);
      b = THREE.MathUtils.lerp(b, 0.38, footBlush * 0.45);
      color.push(r, gCol, b);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Lightweight instanced distant dandelion stem + dark core for open fields (`field.ts`),
 * paired 1:1 with `distantDandelionPuffGeometry` + feathered alpha material so thousands of field
 * dandelions stretch seamlessly to the horizon like a real photograph.
 */
export function distantDandelionStemGeometry() {
  const stemColor = new THREE.Color("#6b8f38");
  const bractColor = new THREE.Color("#456d2a");
  const coreColor = new THREE.Color("#4f3820");
  const parts: THREE.BufferGeometry[] = [];
  const paintSolid = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const count = g.attributes.position.count, arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.Float32BufferAttribute(arr, 3));
    g.deleteAttribute("uv");
    return g;
  };
  const H = 0.28;
  parts.push(paintSolid(new THREE.CylinderGeometry(0.0036, 0.0054, H, 4, 1).translate(0, H / 2, 0), stemColor));
  parts.push(paintSolid(new THREE.ConeGeometry(0.017, 0.026, 5).rotateX(Math.PI).translate(0, H - 0.004, 0), bractColor));
  parts.push(paintSolid(new THREE.OctahedronGeometry(0.015, 0).translate(0, H + 0.022, 0), coreColor));
  const merged = mergeParts(parts);
  merged.deleteAttribute("uv");
  return merged;
}

/**
 * Crossed UV-mapped feathery puff planes for distant instanced field dandelions.
 * Rendered with `createDistantDandelionPuffMaterial` using `pappusFeatherTexture`.
 */
export function distantDandelionPuffGeometry() {
  const H = 0.28;
  const size = 0.132;
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const p = new THREE.PlaneGeometry(size, size);
    if (k === 1) p.rotateY(Math.PI / 3);
    else if (k === 2) p.rotateY(-Math.PI / 3);
    p.translate(0, H + 0.024, 0);
    parts.push(p);
  }
  const cap = new THREE.PlaneGeometry(size * 0.94, size * 0.94);
  cap.rotateX(-Math.PI / 2);
  cap.translate(0, H + 0.028, 0);
  parts.push(cap);
  return mergeParts(parts);
}

/** Wind-swaying feathery material for distant field dandelions (matching `fieldGrass` sway phase). */
export function createDistantDandelionPuffMaterial(
  wind: { value: number },
  featherMap: THREE.Texture,
  tintHex: string,
  night: boolean,
  sunset: boolean,
) {
  const base = new THREE.Color(tintHex).lerp(new THREE.Color("#ffffff"), 0.45);
  const glow = night
    ? base.clone().lerp(new THREE.Color("#c9b8ff"), 0.44)
    : sunset
      ? base.clone().lerp(new THREE.Color("#ffe2be"), 0.36)
      : base.clone().lerp(new THREE.Color("#ffffff"), 0.35);
  const mat = new THREE.MeshStandardMaterial({
    color: base,
    map: featherMap,
    transparent: true,
    opacity: night ? 0.95 : 0.93,
    alphaTest: 0.045,
    depthWrite: false,
    roughness: 0.54,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: glow,
    emissiveIntensity: night ? 0.46 : sunset ? 0.3 : 0.24,
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float wBend = pow( clamp( position.y / 0.32, 1e-4, 1.0 ), 1.6 );
          float wPhase = instanceMatrix[3][0] * 0.85 + instanceMatrix[3][2] * 0.65;
          transformed.x += sin( uWind * 1.45 + wPhase ) * 0.038 * wBend;
          transformed.z += cos( uWind * 1.15 + wPhase * 1.2 ) * 0.024 * wBend;
        #endif`);
  };
  mat.customProgramCacheKey = () => "field-dandelion-puff";
  mat.userData.own = true;
  mat.userData.noAO = true;
  mat.userData.quietInk = true;
  return mat;
}

/**
 * Custom backlit luminous material for the dandelion's gossamer pappus feathers & 3D needle bristles.
 * Creates the iconic backlit snowy-white/golden rim corona when sunlight or moonlight passes through the sphere.
 */
export function createPappusMaterials(
  tone: Tone,
  featherMap: THREE.Texture,
  optics?: {
    biolum: { value: number };
    fluorescent: { value: number };
    fluorescentTint: { value: number };
    glowHue: { value: THREE.Color };
    time: { value: number };
  },
) {
  const body = new THREE.Color(tone.body);
  const luma = body.r * 0.299 + body.g * 0.587 + body.b * 0.114;
  const isNatural = luma > 0.84;
  const plumeColor = isNatural ? new THREE.Color("#f3ede1") : body.clone().lerp(new THREE.Color("#ffffff"), 0.24);
  const rimGlow = isNatural ? new THREE.Color("#fff5e2") : body.clone().lerp(new THREE.Color("#ffffff"), 0.42);
  const uBiolum = optics?.biolum ?? { value: 0 };
  const uFluorescent = optics?.fluorescent ?? { value: 0 };
  const uFluorescentTint = optics?.fluorescentTint ?? { value: 0 };
  const uGlowHue = optics?.glowHue ?? { value: new THREE.Color("#36ff8c") };
  const uOptTime = optics?.time ?? { value: 0 };

  const attachBacklight = (mat: THREE.MeshStandardMaterial, rimStrength: number, backStrength: number, key: string) => {
    mat.onBeforeCompile = shader => {
      shader.uniforms.uPappusRim = { value: rimGlow };
      shader.uniforms.uBiolum = uBiolum;
      shader.uniforms.uFluorescent = uFluorescent;
      shader.uniforms.uFluorescentTint = uFluorescentTint;
      shader.uniforms.uGlowHue = uGlowHue;
      shader.uniforms.uOptTime = uOptTime;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uPappusRim;\nuniform float uBiolum;\nuniform float uFluorescent;\nuniform float uFluorescentTint;\nuniform vec3 uGlowHue;\nuniform float uOptTime;")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          {
            float fresnel = pow( clamp( 1.0 - abs( dot( normalize( geometryNormal ), normalize( geometryViewDir ) ) ), 1e-4, 1.0 ), 1.45 );
            reflectedLight.indirectDiffuse += uPappusRim * fresnel * ${rimStrength.toFixed(3)};
            #if NUM_DIR_LIGHTS > 0
            vec3 toL = directionalLights[ 0 ].direction;
            float back = pow( clamp( dot( -geometryViewDir, toL ), 1e-4, 1.0 ), 1.9 );
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * ( 0.52 + 1.15 * back ) * ${backStrength.toFixed(3)};
            #endif
            if ( uBiolum > 0.01 ) {
              float breath = 0.94 + 0.06 * sin( uOptTime * 1.4 );
              float maxC = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
              float minC = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
              float sat = ( maxC - minC ) / max( maxC, 0.001 );
              float dLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
              vec3 selfNeon = sat < 0.10
                ? vec3( 0.96, 0.98, 1.0 )
                : clamp( mix( vec3( dLuma ), diffuseColor.rgb, 2.1 ) * 1.38, 0.0, 1.95 );
              float tintMix = clamp( uFluorescentTint, 0.0, 1.0 );
              vec3 glowCol = mix( selfNeon, uGlowHue, tintMix );
              reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, reflectedLight.directDiffuse * glowCol, mix( 0.35, 0.82, uFluorescentTint ) * uFluorescent * uBiolum );
              reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * glowCol, mix( 0.30, 0.75, uFluorescentTint ) * uFluorescent * uBiolum );
              totalEmissiveRadiance *= mix( 1.0, 0.15, uFluorescent * uBiolum );
              totalEmissiveRadiance += glowCol * ( 0.34 + 0.60 * fresnel ) * mix( 0.55, 0.96, uFluorescent ) * breath * uBiolum;
            }
          }`);
    };
    mat.customProgramCacheKey = () => key;
    return mat;
  };

  // Crisp 3D sculpted capillary needle-bristles (hold radiant snowy-white silhouette edge without blowing out in bright rooms!)
  const rays = attachBacklight(new THREE.MeshStandardMaterial({
    color: plumeColor,
    vertexColors: true,
    roughness: 0.56,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: rimGlow,
    emissiveIntensity: isNatural ? 0.09 : 0.08,
  }), 0.34, 0.44, `dandelion-rays:${isNatural ? "n" : tone.body}`);

  // Gossamer translucent feathered pappus umbrellas (depthWrite: false avoids all overlap artifacts!)
  const pappus = attachBacklight(new THREE.MeshStandardMaterial({
    color: plumeColor,
    map: featherMap,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    alphaTest: 0.03,
    depthWrite: false,
    roughness: 0.62,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: rimGlow,
    emissiveIntensity: isNatural ? 0.1 : 0.09,
  }), 0.40, 0.52, `dandelion-pappus:${isNatural ? "n" : tone.body}`);
  pappus.userData.noAO = true;
  pappus.userData.quietInk = true;

  return { rays, pappus };
}

/** Shared helper that builds one exquisite 3D flying seed parachute mesh pair (frame + feathery umbrella). */
function buildFlyingSeedParachute(sky: Sky, tint: string | undefined, featherMap: THREE.Texture) {
  const ach = acheneSpindle(0.052, 0.0082).translate(0, -0.105, 0);
  const beak = tintGeo(new THREE.CylinderGeometry(0.0015, 0.0023, 0.125, 3, 1).translate(0, -0.005, 0), "#f5eee0", 0.96);
  const crown = pappusBristleCrown(16, 0.095, 0.052, 0.0028, random(991)).translate(0, 0.055, 0);
  const frameGeo = mergeParts([ach, beak, crown]);
  const cupGeo = pappusUmbrellaCup(0.112, 0.056, 10).translate(0, 0.055, 0);

  const night = sky === "night", sunset = sky === "sunset", dawn = sky === "dawn";
  const baseTint = tint ? new THREE.Color(tint).lerp(new THREE.Color("#ffffff"), 0.52) : null;
  const plumeHex = baseTint
    ? `#${baseTint.getHexString()}`
    : night ? "#f0ebff" : sunset ? "#fff4e2" : dawn ? "#fff8f2" : "#ffffff";
  const glowHex = baseTint
    ? `#${baseTint.clone().lerp(new THREE.Color(night ? "#ccb8ff" : "#fff5dc"), 0.45).getHexString()}`
    : night ? "#cbb6ff" : sunset ? "#ffc888" : dawn ? "#ffe2c6" : "#fff6de";

  const frameMat = new THREE.MeshStandardMaterial({
    color: plumeHex,
    vertexColors: true,
    roughness: 0.4,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: night ? 0.68 : sunset ? 0.48 : dawn ? 0.44 : 0.34,
  });
  frameMat.userData.noAO = true;
  frameMat.userData.quietInk = true;

  const cupMat = new THREE.MeshStandardMaterial({
    color: plumeHex,
    map: featherMap,
    transparent: true,
    opacity: night ? 0.96 : dawn ? 0.95 : 0.93,
    alphaTest: 0.02,
    depthWrite: false,
    roughness: 0.46,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: night ? 0.84 : sunset ? 0.6 : dawn ? 0.54 : 0.4,
  });
  cupMat.userData.noAO = true;
  cupMat.userData.quietInk = true;

  return { frameGeo, cupGeo, frameMat, cupMat, glowHex, night, sunset };
}

/**
 * A sweeping ribbon stream of 3D dandelion seeds actively detaching directly from a single dandelion head
 * and billowing diagonally across the sky (inspired by wind-blown dandelion photography & nocturnal wish streams!).
 */
export function makeDandelionStream(options: {
  origin: THREE.Vector3;
  count: number;
  sky: Sky;
  tint?: string;
  featherMap: THREE.Texture;
  seed?: number;
  /** Direction the wind stream sweeps: -1 sweeps left-and-up (classic blown dandelion!), +1 sweeps right-and-up. */
  direction?: 1 | -1;
}) {
  const { origin, count, sky, featherMap, direction = -1 } = options;
  const rnd = random(options.seed ?? 947);
  const group = new THREE.Group();
  group.userData.noAO = true;
  group.userData.quietInk = true;

  const { frameGeo, cupGeo, frameMat, cupMat, glowHex, night, sunset } = buildFlyingSeedParachute(sky, options.tint, featherMap);
  const frames = new THREE.InstancedMesh(frameGeo, frameMat, count);
  const cups = new THREE.InstancedMesh(cupGeo, cupMat, count);
  frames.frustumCulled = cups.frustumCulled = false;
  frames.userData.noAO = cups.userData.noAO = true;
  frames.userData.quietInk = cups.userData.quietInk = true;
  frames.userData.noFrame = cups.userData.noFrame = true;
  cups.renderOrder = 2;
  group.add(frames, cups);

  // Companion luminous stardust / pollen spores trailing inside the exact same wind ribbon!
  const moteCount = Math.round(count * (night ? 1.15 : 0.55));
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = Array.from({ length: moteCount }, () => [rnd(), rnd() - 0.5, rnd() - 0.5, rnd(), rnd()]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteSprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const moteMat = new THREE.PointsMaterial({
    map: moteSprite,
    size: night ? 0.13 : sunset ? 0.1 : 0.08,
    transparent: true,
    opacity: night ? 0.85 : sunset ? 0.58 : 0.36,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(glowHex).multiplyScalar(night ? 1.85 : 1.25),
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  group.add(motes);

  type StreamSeed = {
    u0: number; speed: number; spreadY: number; spreadZ: number;
    buoyancy: number; ph: number; size: number; spinRate: number;
  };
  const seeds: StreamSeed[] = Array.from({ length: count }, (_, i) => ({
    // Cohesive clustered breeze waves peeling from the head and riding the same wind current together!
    u0: (i / count) + (rnd() - 0.5) * (0.45 / count),
    speed: 0.058 + rnd() * 0.022,
    spreadY: (rnd() - 0.4) * 0.78,
    spreadZ: (rnd() - 0.5) * 1.15,
    buoyancy: 0.35 + rnd() * 0.45,
    ph: rnd() * Math.PI * 2,
    size: 0.72 + rnd() * 0.32,
    spinRate: (rnd() > 0.5 ? 1 : -1) * (0.28 + rnd() * 0.44),
  }));

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), sc = new THREE.Vector3();

  const update = (t: number) => {
    for (let i = 0; i < count; i++) {
      const f = seeds[i];
      const k = ((f.u0 + t * f.speed) % 1 + 1) % 1;
      // Analytical drag curve: eases smoothly off the blowball and sweeps high across the frame!
      const drag = k - 0.14 * (1 - Math.exp(-k / 0.14));
      const along = drag * (night ? 4.4 : 4.8);
      const fan = THREE.MathUtils.smoothstep(k, 0, 0.38);

      // Shared traveling breeze wave so adjacent seeds flow together in a silky coherent ribbon.
      const wave1 = Math.sin(t * 0.92 - along * 1.05) * 0.22 * fan;
      const wave2 = Math.cos(t * 0.58 - along * 0.62 + 1.1) * 0.14 * fan;
      const x = origin.x + direction * (0.04 + along * 0.92);
      const y = origin.y + 0.03 + along * (night ? 0.48 : 0.34) * (0.75 + 0.45 * f.buoyancy) + f.spreadY * fan + wave1;
      const z = origin.z + 0.05 + along * 0.14 + f.spreadZ * fan + wave2;

      // Upright pendulum-parachute attitude leaning gently into the coherent breeze.
      const rock = Math.cos(t * 0.92 - along * 1.05) * 0.14;
      const gustTilt = direction * (-0.36 - rock);
      const pitch = 0.11 + Math.sin(t * 0.85 - along * 0.7 + f.ph * 0.35) * 0.14;
      const yaw = f.ph + t * f.spinRate;
      e.set(pitch, yaw, gustTilt, "YXZ");

      const life = THREE.MathUtils.smoothstep(k, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(k, 0.82, 1.0));
      p.set(x, y, z);
      sc.setScalar(Math.max(0.0001, f.size * life));
      m.compose(p, q.setFromEuler(e), sc);
      frames.setMatrixAt(i, m);
      cups.setMatrixAt(i, m);
    }
    frames.instanceMatrix.needsUpdate = true;
    cups.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < moteCount; i++) {
      const [u0, sy, sz, ph, sp] = moteSeeds[i];
      const k = (u0 + t * (0.042 + sp * 0.022)) % 1;
      const along = k * 4.2;
      const fan = THREE.MathUtils.smoothstep(k, 0, 0.35);
      const wave = Math.sin(t * 0.92 - along * 1.05) * 0.2 * fan;
      motePos[i * 3] = origin.x + direction * (0.04 + along * 0.92);
      motePos[i * 3 + 1] = origin.y + along * (night ? 0.48 : 0.34) + sy * fan * 0.7 + wave;
      motePos[i * 3 + 2] = origin.z + sz * fan * 0.85 + Math.cos(t * 0.6 + ph * 10) * 0.1 * fan;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  update(1.2);

  return {
    object: group,
    update,
    dispose() {
      group.removeFromParent();
      frameGeo.dispose();
      cupGeo.dispose();
      frameMat.dispose();
      cupMat.dispose();
      frames.dispose();
      cups.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      moteSprite.dispose();
    },
  };
}

/**
 * Floating 3D dandelion seeds / feathers drifting gracefully across the breeze — inspired by CreativeWeb Violet.
 * Every seed is a real sculpted 3D parachute (toasted achene + hair beak + 16-ray 3D bristle crown + gossamer feather umbrella),
 * all rendered in 2 lightweight InstancedMeshes plus an ethereal backlit spore shimmer veil!
 */
export function makeDandelionSeeds(options: {
  count: number;
  sky: Sky;
  tint?: string;
  spread: THREE.Vector3;
  centerY: number;
  minY?: number;
  featherMap: THREE.Texture;
  seed?: number;
}) {
  const { count, sky, spread, centerY, minY, featherMap } = options;
  const rnd = random(options.seed ?? 719);
  const group = new THREE.Group();
  group.userData.noAO = true;
  group.userData.quietInk = true;

  const { frameGeo, cupGeo, frameMat, cupMat, glowHex, night, sunset } = buildFlyingSeedParachute(sky, options.tint, featherMap);

  const frames = new THREE.InstancedMesh(frameGeo, frameMat, count);
  const cups = new THREE.InstancedMesh(cupGeo, cupMat, count);
  frames.frustumCulled = cups.frustumCulled = false;
  frames.userData.noAO = cups.userData.noAO = true;
  frames.userData.quietInk = cups.userData.quietInk = true;
  frames.userData.noFrame = cups.userData.noFrame = true;
  cups.renderOrder = 2;
  group.add(frames, cups);

  const moteCount = Math.round(count * 0.65);
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = Array.from({ length: moteCount }, () => [rnd(), rnd(), rnd(), rnd(), rnd()]);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteSprite = softDisc("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  const moteMat = new THREE.PointsMaterial({
    map: moteSprite,
    size: night ? 0.14 : sunset ? 0.12 : 0.09,
    transparent: true,
    opacity: night ? 0.75 : sunset ? 0.62 : 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(glowHex).multiplyScalar(night ? 1.6 : 1.25),
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.userData.noAO = true;
  group.add(motes);

  type SeedFlight = {
    u0: number; y0: number; z0: number; speed: number; lift: number;
    swayAmp: number; swayFreq: number; ph: number; size: number; spinRate: number;
  };
  const flights: SeedFlight[] = Array.from({ length: count }, (_, i) => {
    const foreground = i < Math.floor(count * 0.18);
    const z0 = foreground ? spread.z * (0.38 + rnd() * 0.34) : (rnd() - 0.5) * spread.z * 1.15;
    return {
      u0: rnd(),
      y0: (rnd() - 0.5) * spread.y * 0.85,
      z0,
      speed: 0.036 + rnd() * 0.034,
      lift: 0.25 + rnd() * 0.55,
      swayAmp: 0.14 + rnd() * 0.24,
      swayFreq: 0.45 + rnd() * 0.55,
      ph: rnd() * Math.PI * 2,
      size: (foreground ? 1.22 : 0.72) + rnd() * (foreground ? 0.42 : 0.56),
      spinRate: (rnd() > 0.5 ? 1 : -1) * (0.28 + rnd() * 0.52),
    };
  });

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), sc = new THREE.Vector3();

  const update = (t: number) => {
    for (let i = 0; i < count; i++) {
      const f = flights[i];
      const k = (f.u0 + t * f.speed) % 1;
      // Coherent right-to-left & gently rising golden-hour breeze matching dandelion streams (never fighting wind directions!)
      const x = (0.5 - k) * spread.x + Math.sin(t * 0.75 + f.ph) * 0.08;
      const wave = Math.sin(t * 0.92 + x * 0.95) * 0.18;
      const thermal = (k - 0.5) * spread.y * 0.45 * f.lift;
      const rawY = centerY + f.y0 * 0.72 + thermal + wave;
      const y = minY !== undefined ? Math.max(minY, rawY) : rawY;
      const z = f.z0 + Math.cos(t * 0.58 + x * 0.62 + 1.1) * 0.14;

      const gustTilt = 0.34 + Math.cos(t * 0.92 + x * 0.95) * 0.12;
      const pitch = 0.1 + Math.sin(t * 0.78 + f.ph) * 0.14;
      const yaw = f.ph + t * f.spinRate;
      e.set(pitch, yaw, gustTilt, "YXZ");

      const life = THREE.MathUtils.smoothstep(k, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(k, 0.86, 1.0));
      p.set(x, y, z);
      sc.setScalar(Math.max(0.0001, f.size * 0.84 * life));
      m.compose(p, q.setFromEuler(e), sc);
      frames.setMatrixAt(i, m);
      cups.setMatrixAt(i, m);
    }
    frames.instanceMatrix.needsUpdate = true;
    cups.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < moteCount; i++) {
      const [a, b, c, d, sp] = moteSeeds[i];
      const k = (a + t * (0.025 + sp * 0.024)) % 1;
      const mx = (0.5 - k) * spread.x * 1.05;
      const rawMy = centerY + (b - 0.5) * spread.y * 0.8 + (k - 0.5) * spread.y * 0.3 + Math.sin(t * 0.92 + mx * 0.95) * 0.16;
      const my = minY !== undefined ? Math.max(minY, rawMy) : rawMy;
      const mz = (c - 0.5) * spread.z * 1.05 + Math.cos(t * 0.55 + d * 10) * 0.1;
      motePos[i * 3] = mx; motePos[i * 3 + 1] = my; motePos[i * 3 + 2] = mz;
    }
    moteGeo.attributes.position.needsUpdate = true;
  };

  update(1.4);

  return {
    object: group,
    update,
    dispose() {
      group.removeFromParent();
      frameGeo.dispose();
      cupGeo.dispose();
      frameMat.dispose();
      cupMat.dispose();
      frames.dispose();
      cups.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      moteSprite.dispose();
    },
  };
}
