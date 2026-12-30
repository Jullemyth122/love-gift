// Re-invented 3D painterly botanical flower variations for Van Gogh impasto arrangements.
// Instead of cloning one identical symmetric bloom, builds 5 genuinely distinct 3D botanical variations
// of the SAME flower species (shaggy double pompon, wild sweeping radiant bloom, drooping calyx-top
// waterfall bloom, luminous pale-hearted young bloom, and deep viridian spiky calyx/seed bud) with
// rich per-petal impasto color variation, sculpted organic curvature, and dense 1888 museum choreography.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colorFor, mix, toneFor, type ColorName, type FlowerKind, type FlowerSpec } from "@/lib/flower-spec";
import { paint, random } from "./flora";

export type VanGoghVariant = "pompon" | "radiant" | "drooping" | "paleFresh" | "seedBud";

type ImpastoPalette = {
  /** Deep rich burnt/shadowed variation (used for shaggy double pompon inner & master blooms). */
  deep: string;
  /** Warm mid-rich ochre/saturated pigment. */
  mid: string;
  /** Vibrant sunlit cadmium/bright bloom color. */
  bright: string;
  /** Luminous pale highlight variation (for paleFresh bloom & sunlit petal tips). */
  pale: string;
  /** Textured central disc / stamen dark tone. */
  discDark: string;
  /** Textured central disc / stamen highlight tone. */
  discLight: string;
  /** Soft chartreuse/olive fresh center tone for paleFresh blooms. */
  freshCenter: string;
  /** Deep viridian / emerald calyx & foliage tone. */
  viridian: string;
  /** Bright olive-emerald leaf highlight. */
  leafBright: string;
};

/** Harmonized multi-value Van Gogh oil-paint palette for any requested flower color (5+ rich tones per hue!). */
function impastoPaletteFor(color: ColorName, kind: FlowerKind): ImpastoPalette {
  if (kind === "sunflower" && color === "yellow") {
    return {
      deep: "#9c5212",      // rich burnt sienna / Arles umber-ochre
      mid: "#dc911c",       // vibrant golden chrome-ochre
      bright: "#ffd42e",    // radiant sunlit cadmium yellow
      pale: "#f9f17a",      // luminous pale lemon-chartreuse
      discDark: "#5e3210",  // warm burnt-umber seed heart
      discLight: "#c47c18", // toasted golden-ochre seed florets
      freshCenter: "#96b546",
      viridian: "#1f6148",
      leafBright: "#72ad40",
    };
  }
  const base = toneFor(color, "true", kind);
  switch (color) {
    case "red":
      return {
        deep: "#7a1220", mid: "#c82434", bright: "#ec444e", pale: "#f8a6a0",
        discDark: "#4a0c16", discLight: "#e09a34", freshCenter: "#d86b68",
        viridian: "#1e5d42", leafBright: "#669c40",
      };
    case "pink":
      return {
        deep: "#b23b62", mid: "#e67498", bright: "#f9acc4", pale: "#fde8ec",
        discDark: "#7a2644", discLight: "#ebb55c", freshCenter: "#f4b8c8",
        viridian: "#24644c", leafBright: "#72a84e",
      };
    case "blue":
      return {
        deep: "#224696", mid: "#3e78d4", bright: "#74adf5", pale: "#d2e8ff",
        discDark: "#183068", discLight: "#ecc048", freshCenter: "#9ac2f4",
        viridian: "#1d5b4e", leafBright: "#5aa062",
      };
    case "lavender":
      return {
        deep: "#5a3492", mid: "#8f64cc", bright: "#c29ef0", pale: "#ece0fa",
        discDark: "#3c2266", discLight: "#eab848", freshCenter: "#cbb4ec",
        viridian: "#24614d", leafBright: "#6da052",
      };
    case "orange":
      return {
        deep: "#a43d0e", mid: "#e47020", bright: "#ffa43b", pale: "#fde08e",
        discDark: "#5e250a", discLight: "#e09c2c", freshCenter: "#a4b846",
        viridian: "#216042", leafBright: "#70a23e",
      };
    case "white":
      return {
        deep: "#aeb8b4", mid: "#dee5e0", bright: "#f7f8f2", pale: "#ffffff",
        discDark: "#647548", discLight: "#ecc54a", freshCenter: "#b0ca66",
        viridian: "#21624e", leafBright: "#6ea852",
      };
    default:
      return {
        deep: mix(base.base, "#5a2e08", 0.35), mid: base.body, bright: base.edge, pale: mix(base.edge, "#fff8d6", 0.55),
        discDark: "#5a3212", discLight: "#c88622", freshCenter: "#8ca644",
        viridian: "#1f5e46", leafBright: "#6a9e3e",
      };
  }
}

let sharedStrokeMap: THREE.CanvasTexture | null = null;
let sharedStrokeBump: THREE.CanvasTexture | null = null;
let sharedImpastoMat: THREE.MeshStandardMaterial | null = null;

/** Shared thick hog-bristle oil-paint stroke albedo + high-relief bump material (vertex-colored per petal!). */
export function getVanGoghImpastoMaterial(): THREE.MeshStandardMaterial {
  if (sharedImpastoMat) return sharedImpastoMat;
  sharedStrokeMap = paint(256, (g, s) => {
    const rnd = random(1888);
    g.fillStyle = "#eceae4";
    g.fillRect(0, 0, s, s);
    // Longitudinal bristle ridges along each petal (V axis = length of petal!)
    for (let i = 0; i < 180; i++) {
      const x = rnd() * s;
      const w = 1.6 + rnd() * 5.2;
      const bright = rnd() > 0.45;
      g.fillStyle = bright ? "rgba(255,253,246,0.38)" : "rgba(92,72,46,0.22)";
      g.fillRect(x, 0, w, s);
    }
    // Thick dab accents
    for (let i = 0; i < 140; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,250,0.26)" : "rgba(70,50,28,0.18)";
      g.fillRect(x, y, 2 + rnd() * 7, 14 + rnd() * 38);
    }
  });
  sharedStrokeMap.wrapS = sharedStrokeMap.wrapT = THREE.RepeatWrapping;
  sharedStrokeMap.userData.shared = true;

  sharedStrokeBump = paint(256, (g, s) => {
    const rnd = random(1889);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      const v = rnd() > 0.5 ? 185 + Math.floor(rnd() * 55) : 45 + Math.floor(rnd() * 55);
      g.fillStyle = `rgba(${v},${v},${v},0.48)`;
      g.fillRect(rnd() * s, 0, 1.5 + rnd() * 4.5, s);
    }
  });
  sharedStrokeBump.wrapS = sharedStrokeBump.wrapT = THREE.RepeatWrapping;
  sharedStrokeBump.userData.shared = true;

  sharedImpastoMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: sharedStrokeMap,
    bumpMap: sharedStrokeBump,
    bumpScale: 2.2,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  sharedImpastoMat.userData.shared = true;
  return sharedImpastoMat;
}

/**
 * Builds one thick sculptural painterly petal blade in local space (+Y = along length, +Z = cup/curl normal),
 * with smooth vertex colors grading from baseCol -> midCol -> tipCol and organic hand-painted twist/curl!
 */
function paintPetalGeo(opts: {
  length: number;
  width: number;
  cup: number;
  arch: number;
  twist: number;
  tipPoint: number;
  ripple: number;
  baseCol: THREE.Color;
  midCol: THREE.Color;
  tipCol: THREE.Color;
  segW?: number;
  segL?: number;
}): THREE.BufferGeometry {
  const segW = opts.segW ?? 3;
  const segL = opts.segL ?? 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmp = new THREE.Color();

  for (let iy = 0; iy <= segL; iy++) {
    const v = iy / segL;
    // Organic painterly silhouette: tapered base, swelling mid-blade, sculpted pointed or scalloped tip
    const profile = Math.pow(Math.sin(Math.min(1, v * 0.96 + 0.04) * Math.PI), opts.tipPoint);
    const halfW = opts.width * 0.5 * (0.22 + 0.78 * profile);
    const yBase = v * opts.length;
    // Arch backward or forward along petal length
    const bend = opts.arch * v * v * opts.length;
    const twistA = opts.twist * v;
    const cosT = Math.cos(twistA), sinT = Math.sin(twistA);

    if (v < 0.45) tmp.copy(opts.baseCol).lerp(opts.midCol, v / 0.45);
    else tmp.copy(opts.midCol).lerp(opts.tipCol, (v - 0.45) / 0.55);

    for (let ix = 0; ix <= segW; ix++) {
      const u = ix / segW;
      const s = u * 2 - 1; // -1..1 across petal width
      const x0 = s * halfW;
      const cupZ = opts.cup * (1 - s * s) * Math.sin(v * Math.PI) * opts.width * 0.45;
      const rip = Math.sin(v * Math.PI * 2.5 + s * 2.2) * opts.ripple * opts.width * v;
      const z0 = bend + cupZ + rip;
      // Apply twist around +Y
      const x = x0 * cosT - z0 * sinT;
      const z = x0 * sinT + z0 * cosT;
      // Slight edge darkening for painterly contrast
      const edgeShade = 0.92 + 0.08 * (1 - s * s);
      positions.push(x, yBase, z);
      uvs.push(u, v);
      colors.push(tmp.r * edgeShade, tmp.g * edgeShade, tmp.b * edgeShade);
    }
  }
  const stride = segW + 1;
  for (let iy = 0; iy < segL; iy++) {
    for (let ix = 0; ix < segW; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertex-colored bumpy textured dome for sunflower/daisy seeded discs, green calyx cups, or peony cores. */
function texturedDomeGeo(radius: number, height: number, darkHex: string, lightHex: string, seed: number, bumpAmt = 0.16): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const rnd = random(seed);
  const cA = new THREE.Color(darkHex), cB = new THREE.Color(lightHex), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z) / Math.max(radius, 1e-4);
    const ang = Math.atan2(z, x);
    // Phyllotaxis floret bumps on the disc!
    const bump = (Math.sin(r * 26 + ang * 7 + seed) * 0.5 + Math.cos(r * 19 - ang * 11) * 0.5) * bumpAmt;
    const ny = (y / radius) * height * (1 + bump);
    const nx = x * (1 + bump * 0.25);
    const nz = z * (1 + bump * 0.25);
    pos.setXYZ(i, nx, ny, nz);
    // Painterly speckled mottling: deeper center, warmer/brighter floret ridges & outer halo
    const speck = 0.35 + 0.45 * r + 0.25 * Math.sin(r * 22 + ang * 9) + (rnd() - 0.5) * 0.16;
    tmp.copy(cA).lerp(cB, THREE.MathUtils.clamp(speck, 0, 1));
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Transforms a petal geometry to sit on a flower head at radius `r`, azimuth `az`, tilt `tilt` from +Y, and roll `roll`. */
function placePetal(geo: THREE.BufferGeometry, r: number, y: number, az: number, tilt: number, roll = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, az, roll, "YXZ"));
  const p = new THREE.Vector3(Math.sin(az) * r, y, Math.cos(az) * r);
  m.compose(p, q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  return geo;
}

/** Shifts a color slightly in HSL so adjacent brushstrokes/petals vibrate like real oil paint! */
function jitterColor(hex: string, rnd: () => number, lumAmt = 0.12, hueAmt = 0.025): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(
    (hsl.h + (rnd() - 0.5) * hueAmt + 1) % 1,
    THREE.MathUtils.clamp(hsl.s + (rnd() - 0.5) * 0.14, 0.05, 1),
    THREE.MathUtils.clamp(hsl.l + (rnd() - 0.5) * lumAmt, 0.06, 0.96),
  );
  return c;
}

/**
 * Builds ONE complete 3D painterly Van Gogh flower head in the requested botanical variation (`pompon`, `radiant`,
 * `drooping`, `paleFresh`, or `seedBud`), tailored to `kind` and `color`!
 * All petals, textured receptacle, and spiky green calyx bracts are merged into ONE fast vertex-colored mesh!
 */
export function buildVanGoghBloom(
  kind: FlowerKind,
  color: ColorName,
  variant: VanGoghVariant,
  seed: number,
): THREE.Group {
  const rnd = random(seed);
  const pal = impastoPaletteFor(color, kind);
  const mat = getVanGoghImpastoMaterial();
  const parts: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();

  const isWideCup = kind === "rose" || kind === "peony" || kind === "lotus" || kind === "tulip";
  const isStar = kind === "lily";

  // Helper to add a ring of spiky emerald/olive calyx sepals under the bloom
  const addCalyxRing = (count: number, rad: number, y: number, len: number, tilt: number, darkGreen = false) => {
    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
      const g = paintPetalGeo({
        length: len * (0.85 + rnd() * 0.35),
        width: len * 0.28,
        cup: 0.45,
        arch: 0.35 + rnd() * 0.25,
        twist: (rnd() - 0.5) * 0.35,
        tipPoint: 0.55,
        ripple: 0.08,
        baseCol: jitterColor(pal.viridian, rnd, 0.08),
        midCol: jitterColor(darkGreen ? pal.viridian : pal.leafBright, rnd, 0.1),
        tipCol: jitterColor(darkGreen ? mix(pal.viridian, pal.leafBright, 0.35) : pal.leafBright, rnd, 0.12),
        segW: 2, segL: 4,
      });
      parts.push(placePetal(g, rad, y, az, tilt + (rnd() - 0.5) * 0.18));
    }
  };

  if (variant === "pompon") {
    // 1. SHAGGY DOUBLE "TEDDY BEAR" POMPON — iconic Van Gogh 1888 thick fluffy golden-ochre/amber burst (ZERO flat black center!)
    const rings = isWideCup ? 6 : 7;
    for (let ring = 0; ring < rings; ring++) {
      const t = ring / (rings - 1); // 0 = tight center crown, 1 = wide shaggy outer skirt
      const count = Math.round((isWideCup ? 7 : 10) + ring * (isWideCup ? 4 : 5.5));
      const r = 0.015 + t * 0.16;
      const y = 0.12 * (1 - t * 0.78);
      const baseTilt = 0.18 + t * 1.18;
      for (let i = 0; i < count; i++) {
        const az = (i / count) * Math.PI * 2 + ring * 0.71 + (rnd() - 0.5) * 0.24;
        const len = (isWideCup ? 0.16 + t * 0.16 : 0.13 + t * 0.20) * (0.82 + rnd() * 0.36);
        const wid = (isWideCup ? 0.12 + t * 0.08 : 0.052 + t * 0.036) * (0.85 + rnd() * 0.3);
        const cBase = jitterColor(t < 0.45 ? pal.deep : mix(pal.deep, pal.mid, 0.6), rnd, 0.14);
        const cMid = jitterColor(t < 0.35 ? pal.mid : mix(pal.mid, pal.bright, t * 0.72), rnd, 0.16);
        const cTip = jitterColor(t < 0.25 ? pal.mid : mix(pal.mid, pal.bright, 0.55 + t * 0.4), rnd, 0.16);
        const g = paintPetalGeo({
          length: len,
          width: wid,
          cup: isWideCup ? 0.85 : 0.48,
          arch: (isWideCup ? -0.25 + t * 0.55 : -0.18 + t * 0.52) + (rnd() - 0.5) * 0.25,
          twist: (rnd() - 0.5) * 0.65,
          tipPoint: isWideCup ? 0.42 : 0.75,
          ripple: 0.16,
          baseCol: cBase, midCol: cMid, tipCol: cTip,
          segW: isWideCup ? 3 : 2, segL: 5,
        });
        parts.push(placePetal(g, r, y, az, baseTilt + (rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.2));
      }
    }
    // Hidden dense textured crown cushion so ZERO daylight gaps ever peek through the shaggy pompon
    parts.push(texturedDomeGeo(0.16, 0.14, pal.deep, pal.mid, seed + 3, 0.22));
    addCalyxRing(10, 0.12, -0.02, 0.22, 1.85, false);
  } else if (variant === "radiant") {
    // 2. WILD SWEEPING LONG-PETAL RADIANT BLOOM — species-authentic center (spiraling cupped rose/peony heart vs textured sunflower disc!)
    const discR = isWideCup ? 0.04 : 0.135;
    if (isWideCup) {
      // Spiraling cupped inner rose / peony heart (ZERO sunflower disc on roses or peonies!)
      for (let w = 0; w < 3; w++) {
        const wn = 5 + w * 3;
        for (let i = 0; i < wn; i++) {
          const az = (i / wn) * Math.PI * 2 + w * 0.9 + (rnd() - 0.5) * 0.2;
          const g = paintPetalGeo({
            length: (0.12 + w * 0.065) * (0.88 + rnd() * 0.24),
            width: (0.11 + w * 0.045) * (0.88 + rnd() * 0.24),
            cup: 1.05 - w * 0.12,
            arch: -0.35 + w * 0.22,
            twist: (rnd() - 0.5) * 0.35,
            tipPoint: 0.38,
            ripple: 0.14,
            baseCol: jitterColor(pal.deep, rnd, 0.10),
            midCol: jitterColor(w === 0 ? pal.deep : pal.mid, rnd, 0.12),
            tipCol: jitterColor(w === 0 ? pal.mid : pal.bright, rnd, 0.12),
            segW: 3, segL: 5,
          });
          parts.push(placePetal(g, 0.015 + w * 0.032, 0.06 - w * 0.015, az, 0.24 + w * 0.26 + (rnd() - 0.5) * 0.12));
        }
      }
    } else {
      parts.push(texturedDomeGeo(discR, 0.085, pal.discDark, pal.discLight, seed + 11, 0.24));
      // Inner tousled ring of shorter warm golden-ochre petals framing the textured seed center
      const innerN = 20;
      for (let i = 0; i < innerN; i++) {
        const az = (i / innerN) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
        const g = paintPetalGeo({
          length: 0.19 * (0.78 + rnd() * 0.42),
          width: 0.068 * (0.85 + rnd() * 0.3),
          cup: 0.42,
          arch: 0.24 + (rnd() - 0.5) * 0.22,
          twist: (rnd() - 0.5) * 0.55,
          tipPoint: 0.72,
          ripple: 0.14,
          baseCol: jitterColor(pal.mid, rnd, 0.12),
          midCol: jitterColor(pal.bright, rnd, 0.14),
          tipCol: jitterColor(mix(pal.bright, pal.pale, 0.35), rnd, 0.12),
          segW: 3, segL: 5,
        });
        parts.push(placePetal(g, discR * 0.82, 0.015, az, 0.98 + (rnd() - 0.5) * 0.24));
      }
    }

    // Main sweeping wild ray/outer petals — intentionally irregular lengths & playful twist!
    const outerN = isStar ? 10 : isWideCup ? 16 : 30;
    for (let i = 0; i < outerN; i++) {
      const az = (i / outerN) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      // Big sweeping wild petals (long & luminous like the lower-right & left sunflowers in Van Gogh 1888!)
      const len = (isStar ? 0.42 : isWideCup ? 0.29 : 0.39) * (0.76 + rnd() * 0.48);
      const wid = (isStar ? 0.14 : isWideCup ? 0.22 : 0.092) * (0.82 + rnd() * 0.35);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.82 : 0.36,
        arch: (isWideCup ? 0.28 : 0.20) + (rnd() - 0.5) * 0.34,
        twist: (rnd() - 0.5) * 0.72,
        tipPoint: isWideCup ? 0.40 : 0.78,
        ripple: 0.16,
        baseCol: jitterColor(pal.mid, rnd, 0.12),
        midCol: jitterColor(pal.bright, rnd, 0.14),
        tipCol: jitterColor(mix(pal.bright, pal.pale, 0.55), rnd, 0.12),
        segW: 3, segL: 6,
      });
      parts.push(placePetal(g, isWideCup ? 0.075 : discR * 0.88, 0.0, az, (isWideCup ? 1.02 : 1.34) + (rnd() - 0.5) * 0.26));
    }
    addCalyxRing(10, isWideCup ? 0.08 : discR * 0.85, -0.02, 0.20, 1.85, false);
  } else if (variant === "drooping") {
    // 3. WILTING / DROOPING WATERFALL BLOOM — sculptural viridian green calyx cup on TOP with long petals draping down!
    const calyxDome = texturedDomeGeo(0.16, 0.13, pal.viridian, pal.leafBright, seed + 21, 0.18);
    calyxDome.translate(0, 0.02, 0);
    parts.push(calyxDome);
    // Star-shaped spiky emerald sepals flaring out from the top dome
    addCalyxRing(14, 0.11, 0.04, 0.24, 1.25, true);
    // Long drooping golden/tinted petals cascading straight down like a waterfall!
    const dropN = isWideCup ? 22 : 30;
    for (let i = 0; i < dropN; i++) {
      const az = (i / dropN) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const len = (isWideCup ? 0.34 : 0.42) * (0.78 + rnd() * 0.42);
      const wid = (isWideCup ? 0.15 : 0.082) * (0.85 + rnd() * 0.32);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: 0.42,
        arch: 0.36 + rnd() * 0.24, // curves softly inward/downward
        twist: (rnd() - 0.5) * 0.55,
        tipPoint: 0.72,
        ripple: 0.14,
        baseCol: jitterColor(pal.mid, rnd, 0.12),
        midCol: jitterColor(pal.bright, rnd, 0.14),
        tipCol: jitterColor(mix(pal.bright, pal.pale, 0.35), rnd, 0.12),
        segW: 3, segL: 6,
      });
      // Tilt ~2.35–2.75 rad points the petals strongly downward beneath the green dome!
      parts.push(placePetal(g, 0.13, 0.01, az, 2.38 + (rnd() - 0.5) * 0.32));
    }
  } else if (variant === "paleFresh") {
    // 4. LUMINOUS PALE-LEMON & CHARTREUSE-HEARTED YOUNG BLOOM (mid-right highlight flower of Van Gogh 1888!)
    const discR = isWideCup ? 0.04 : 0.11;
    if (isWideCup) {
      for (let w = 0; w < 2; w++) {
        const wn = 6 + w * 3;
        for (let i = 0; i < wn; i++) {
          const az = (i / wn) * Math.PI * 2 + w * 0.8 + (rnd() - 0.5) * 0.2;
          const g = paintPetalGeo({
            length: (0.14 + w * 0.06) * (0.88 + rnd() * 0.22),
            width: 0.13 + w * 0.04,
            cup: 0.96,
            arch: -0.25 + w * 0.2,
            twist: (rnd() - 0.5) * 0.3,
            tipPoint: 0.40,
            ripple: 0.12,
            baseCol: jitterColor(pal.mid, rnd, 0.08),
            midCol: jitterColor(pal.pale, rnd, 0.08),
            tipCol: jitterColor(mix(pal.pale, "#ffffff", 0.4), rnd, 0.06),
            segW: 3, segL: 5,
          });
          parts.push(placePetal(g, 0.02 + w * 0.035, 0.05 - w * 0.015, az, 0.32 + w * 0.3));
        }
      }
    } else {
      parts.push(texturedDomeGeo(discR, 0.075, pal.viridian, pal.freshCenter, seed + 31, 0.2));
    }
    const petalN = isStar ? 10 : isWideCup ? 14 : 26;
    for (let i = 0; i < petalN; i++) {
      const az = (i / petalN) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const len = (isWideCup ? 0.26 : 0.35) * (0.75 + rnd() * 0.45);
      const wid = (isWideCup ? 0.17 : 0.078) * (0.85 + rnd() * 0.28);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.72 : 0.32,
        arch: 0.18 + (rnd() - 0.5) * 0.28,
        twist: (rnd() - 0.5) * 0.6,
        tipPoint: isWideCup ? 0.44 : 0.78,
        ripple: 0.12,
        baseCol: jitterColor(isWideCup ? pal.bright : mix(pal.freshCenter, pal.pale, 0.55), rnd, 0.08),
        midCol: jitterColor(pal.pale, rnd, 0.09),
        tipCol: jitterColor(mix(pal.pale, "#ffffff", 0.38), rnd, 0.08),
        segW: 3, segL: 5,
      });
      parts.push(placePetal(g, isWideCup ? 0.07 : discR * 0.85, 0.01, az, (isWideCup ? 0.92 : 1.24) + (rnd() - 0.5) * 0.26));
    }
    addCalyxRing(8, isWideCup ? 0.07 : discR * 0.82, -0.02, 0.18, 1.85, false);
  } else {
    // 5. SPECIES-AUTHENTIC PAINTERLY BUD / SPENT SEED-HEAD:
    //    - Sunflowers/Daisies: tucked deep viridian-teal ruffled seed-head bud (lower-left accent of Van Gogh 1888!)
    //    - Roses/Peonies/Tulips/Lilies: lush tight half-opened flower bud clasped in 6 curling emerald sepals!
    if (isWideCup || isStar) {
      for (let i = 0; i < 8; i++) {
        const az = (i / 8) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
        const g = paintPetalGeo({
          length: 0.24 + rnd() * 0.06,
          width: 0.14 + rnd() * 0.03,
          cup: 1.08,
          arch: -0.45,
          twist: (rnd() - 0.5) * 0.3,
          tipPoint: 0.42,
          ripple: 0.10,
          baseCol: jitterColor(pal.deep, rnd, 0.10),
          midCol: jitterColor(pal.mid, rnd, 0.12),
          tipCol: jitterColor(pal.bright, rnd, 0.10),
          segW: 3, segL: 5,
        });
        parts.push(placePetal(g, 0.04, 0.02, az, 0.34 + (rnd() - 0.5) * 0.14));
      }
      addCalyxRing(6, 0.055, -0.01, 0.24, 0.65, true);
    } else {
      parts.push(texturedDomeGeo(0.11, 0.10, "#153d32", pal.viridian, seed + 41, 0.25));
      addCalyxRing(12, 0.08, 0.02, 0.21, 0.85, true);
      addCalyxRing(14, 0.095, 0.00, 0.24, 1.38, true);
      for (let i = 0; i < 9; i++) {
        const az = (i / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
        const g = paintPetalGeo({
          length: 0.10 + rnd() * 0.06,
          width: 0.046,
          cup: 0.65,
          arch: -0.25,
          twist: (rnd() - 0.5) * 0.4,
          tipPoint: 0.65,
          ripple: 0.1,
          baseCol: jitterColor(pal.deep, rnd, 0.1),
          midCol: jitterColor(pal.mid, rnd, 0.12),
          tipCol: jitterColor(pal.bright, rnd, 0.12),
          segW: 2, segL: 4,
        });
        parts.push(placePetal(g, 0.05, 0.06, az, 0.42 + (rnd() - 0.5) * 0.25));
      }
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return root;
}

/** Bold expressive sculpted impasto leaf in varied olive, viridian, and yellow-green tones. */
export function buildVanGoghLeaf(color: ColorName, kind: FlowerKind, seed: number, length = 0.68, width = 0.22): THREE.Mesh {
  const rnd = random(seed);
  const pal = impastoPaletteFor(color, kind);
  const dark = rnd() < 0.38;
  const g = paintPetalGeo({
    length,
    width,
    cup: 0.55,
    arch: 0.42 + rnd() * 0.22,
    twist: (rnd() - 0.5) * 0.45,
    tipPoint: 0.62,
    ripple: 0.12,
    baseCol: jitterColor(pal.viridian, rnd, 0.08),
    midCol: jitterColor(dark ? mix(pal.viridian, pal.leafBright, 0.35) : pal.leafBright, rnd, 0.12),
    tipCol: jitterColor(dark ? pal.leafBright : mix(pal.leafBright, pal.pale, 0.22), rnd, 0.12),
    segW: 3, segL: 6,
  });
  const mesh = new THREE.Mesh(g, getVanGoghImpastoMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Curated 14-bloom 3D museum choreography modeled directly on Van Gogh's 1888 Arles Sunflowers!
 * Each slot specifies exact 3D placement relative to vase center (`y = 0` at floor, vase rim at `y ≈ 1.06`),
 * botanical variation, orientation (facing direction), and painterly scale — with real 3D depth so orbiting
 * 360° reveals a lush full bouquet from every angle!
 */
export type VanGoghSlot = {
  x: number;
  y: number;
  z: number;
  dir: [number, number, number];
  variant: VanGoghVariant;
  scale: number;
};

export const VAN_GOGH_1888_SLOTS: readonly VanGoghSlot[] = [
  // 1. Towering crown pair of rich shaggy dark-ochre double pompons (top-center of the 1888 painting!)
  { x: 0.28, y: 2.74, z: -0.06, dir: [0.18, 0.52, 0.83], variant: "pompon", scale: 1.06 },
  { x: -0.26, y: 2.62, z: -0.08, dir: [-0.22, 0.46, 0.86], variant: "pompon", scale: 1.02 },
  // 2. Hero center-front shaggy pompon resting just ABOVE the golden-ochre upper shoulder (leaving both two-tone vase halves & cotton bow clearly visible!)
  { x: 0.04, y: 1.68, z: 0.36, dir: [0.06, 0.18, 0.98], variant: "pompon", scale: 1.04 },
  { x: -0.04, y: 1.38, z: 0.34, dir: [0.04, 0.02, 0.99], variant: "pompon", scale: 0.88 },
  // 3. HUGE sweeping radiant sunflower arcing boldly out to the lower-right!
  { x: 0.78, y: 1.38, z: 0.24, dir: [0.62, -0.14, 0.77], variant: "radiant", scale: 1.26 },
  // 4. Radiant sunlit sunflowers bursting outward on upper-left and mid-left!
  { x: -0.78, y: 2.26, z: 0.10, dir: [-0.56, 0.22, 0.80], variant: "radiant", scale: 1.08 },
  { x: -0.82, y: 1.76, z: 0.18, dir: [-0.62, -0.06, 0.78], variant: "radiant", scale: 1.02 },
  // 5. Central bright open sunlit blooms nestled below the top crown
  { x: 0.28, y: 2.20, z: 0.26, dir: [0.18, 0.24, 0.95], variant: "radiant", scale: 0.96 },
  { x: -0.24, y: 2.02, z: 0.28, dir: [-0.16, 0.16, 0.97], variant: "radiant", scale: 0.92 },
  // 6. Iconic drooping waterfall bloom on upper-right (green calyx dome on top, golden petals draping down!)
  { x: 0.70, y: 2.42, z: 0.06, dir: [0.18, 0.96, 0.22], variant: "drooping", scale: 1.08 },
  // 7. Far upper-right shaggy ochre pompon reaching gracefully toward the impasto Sun orb!
  { x: 1.12, y: 2.30, z: -0.06, dir: [0.52, 0.34, 0.78], variant: "pompon", scale: 0.94 },
  // 8. Luminous pale-lemon & chartreuse-hearted highlight bloom nestled mid-right!
  { x: 0.82, y: 1.88, z: 0.18, dir: [0.54, 0.14, 0.83], variant: "paleFresh", scale: 0.98 },
  // 9. Tucked lower-left painterly bud / viridian seed-head accent (subtle proportion, never overshadowing the vase!)
  { x: -0.68, y: 1.34, z: 0.22, dir: [-0.54, -0.10, 0.83], variant: "seedBud", scale: 0.72 },
  // 10. Rear 3D fullness blooms (visible when orbiting sideways/behind so the vase is genuinely 3D!)
  { x: -0.14, y: 2.34, z: -0.44, dir: [-0.16, 0.40, -0.90], variant: "radiant", scale: 1.02 },
  { x: 0.42, y: 1.94, z: -0.42, dir: [0.40, 0.22, -0.89], variant: "pompon", scale: 0.98 },
];

/** Picks color & kind for slot `i` honoring multi-flower & multi-color user prompts. */
export function vanGoghSlotFlower(spec: FlowerSpec, i: number): { kind: FlowerKind; color: ColorName } {
  const entry = spec.flowers[i % spec.flowers.length];
  const kind = entry?.kind ?? spec.kinds[i % spec.kinds.length] ?? "sunflower";
  const color = colorFor(spec, kind, i, entry);
  return { kind, color };
}
