// Re-invented 6-variation 3D painterly botanical bloom engine modeled directly on Van Gogh's 1888 Sunflowers
// (and generalized to EVERY flower species & color in Aphrodite!).
// Every single vase contains 6 unmistakably distinct botanical variations of that ONE flower species —
// with crisp sculpted brushstroke petals, dramatic value/hue contrast, and open breathing space showing stems & leaves!
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colorFor, mix, toneFor, type ColorName, type FlowerKind, type FlowerSpec } from "@/lib/flower-spec";
import { paint, random } from "./flora";

export type VanGoghVariant =
  | "pompon"           // 1. Shaggy burnt-ochre/deep double pompon with tiny lime button center (top-center, vase-front, far-right)
  | "classicDarkHeart" // 2. Crisp dark-umber round center + wide radiant bright petals (upper-left, mid-left, mid-center)
  | "giantGreenHeart"  // 3. Huge sweeping long bright petals + pale lime-green center (hero lower-right!)
  | "paleFresh"        // 4. Luminous pale cream-lemon / pastel young bloom + soft green center (mid-right highlight!)
  | "drooping"         // 5. Sculpted emerald-green calyx dome on TOP + long drooping waterfall petals (upper-right!)
  | "seedBud";         // 6. Deep viridian-teal spiky bud / half-opened rosebud accent (lower-left!)

type ImpastoPalette = {
  /** Deep burnt/velvet pigment for shaggy double pompons (clearly darker & richer than radiant blooms!). */
  deep: string;
  /** Warm chrome-ochre / rich mid-tone. */
  mid: string;
  /** Vivid sunlit bright pigment for classic & giant open blooms. */
  bright: string;
  /** Very pale luminous highlight pigment for paleFresh young blooms. */
  pale: string;
  /** Dark chocolate-umber textured round center (classicDarkHeart). */
  discDark: string;
  /** Warm rust-gold outer ring of dark center. */
  discRing: string;
  /** Bright pale lime/chartreuse center for giantGreenHeart & paleFresh. */
  greenCenter: string;
  /** Deep viridian-teal for lower-left seedBud & deep foliage. */
  viridian: string;
  /** Vibrant olive-emerald leaf & calyx green. */
  leafBright: string;
};

function impastoPaletteFor(color: ColorName, kind: FlowerKind): ImpastoPalette {
  if (kind === "sunflower" && color === "yellow") {
    return {
      deep: "#9c4d0e",        // rich burnt sienna / Arles rust-ochre (pompons!)
      mid: "#d48818",         // warm chrome-ochre
      bright: "#fcd632",      // radiant sunlit cadmium yellow (classic & giant!)
      pale: "#f7f38e",        // ultra-light pale cream-lemon (paleFresh!)
      discDark: "#45200b",    // crisp rich dark chocolate-umber center!
      discRing: "#9e5312",    // burnt-orange center halo
      greenCenter: "#9bc44d", // fresh pale lime-green heart!
      viridian: "#185a44",    // deep teal-emerald bud & shadow leaves!
      leafBright: "#6ba83e",  // vibrant sunlit emerald-olive leaf!
    };
  }
  const base = toneFor(color, "true", kind);
  switch (color) {
    case "red":
      return {
        deep: "#660d18", mid: "#b81d2c", bright: "#f03e48", pale: "#fbb4ae",
        discDark: "#38070e", discRing: "#c97422", greenCenter: "#e88882",
        viridian: "#195a42", leafBright: "#629c3e",
      };
    case "pink":
      return {
        deep: "#94284e", mid: "#de5e88", bright: "#fba2be", pale: "#fff0f3",
        discDark: "#5e1834", discRing: "#e5a34a", greenCenter: "#f7c8d6",
        viridian: "#1f6148", leafBright: "#6ea64a",
      };
    case "blue":
      return {
        deep: "#1e4296", mid: "#3f7ee8", bright: "#84c2ff", pale: "#e4f4ff",
        discDark: "#12265c", discRing: "#f0c244", greenCenter: "#a8d2ff",
        viridian: "#1a6054", leafBright: "#5aa86c",
      };
    case "lavender":
      return {
        deep: "#4a277e", mid: "#8458c6", bright: "#c09af4", pale: "#f2e8ff",
        discDark: "#2e1654", discRing: "#e4b23c", greenCenter: "#d2baf4",
        viridian: "#1f5e4a", leafBright: "#689e50",
      };
    case "orange":
      return {
        deep: "#8f2e08", mid: "#de6418", bright: "#ffa638", pale: "#fee89c",
        discDark: "#4a1b06", discRing: "#d88820", greenCenter: "#a8c24c",
        viridian: "#1b5c40", leafBright: "#6ca23e",
      };
    case "white":
      return {
        deep: "#9aa8a4", mid: "#d6dfda", bright: "#f7f8f2", pale: "#ffffff",
        discDark: "#54663c", discRing: "#e6be42", greenCenter: "#a6ca5e",
        viridian: "#1b5e4a", leafBright: "#6ba650",
      };
    default:
      return {
        deep: mix(base.base, "#542808", 0.38), mid: base.body, bright: base.edge, pale: mix(base.edge, "#fffbe0", 0.62),
        discDark: "#4a220c", discRing: "#c47c18", greenCenter: "#98c04e",
        viridian: "#185a44", leafBright: "#6ba83e",
      };
  }
}

let sharedStrokeMap: THREE.CanvasTexture | null = null;
let sharedStrokeBump: THREE.CanvasTexture | null = null;
let sharedImpastoMat: THREE.MeshStandardMaterial | null = null;

/** Thick matte hog-bristle oil-paint material with longitudinal bristle ridges & Impressionist cool shadow lift! */
export function getVanGoghImpastoMaterial(): THREE.MeshStandardMaterial {
  if (sharedImpastoMat) return sharedImpastoMat;
  sharedStrokeMap = paint(256, (g, s) => {
    const rnd = random(1888);
    g.fillStyle = "#f0eee8";
    g.fillRect(0, 0, s, s);
    // Bold longitudinal hog-bristle paint ribs along every petal blade!
    for (let i = 0; i < 160; i++) {
      const x = rnd() * s;
      const w = 2.0 + rnd() * 5.8;
      g.fillStyle = rnd() > 0.44 ? "rgba(255,254,248,0.44)" : "rgba(85,62,36,0.24)";
      g.fillRect(x, 0, w, s);
    }
    for (let i = 0; i < 110; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,250,0.32)" : "rgba(68,46,24,0.20)";
      g.fillRect(x, y, 2.5 + rnd() * 8, 16 + rnd() * 44);
    }
  });
  sharedStrokeMap.wrapS = sharedStrokeMap.wrapT = THREE.RepeatWrapping;
  sharedStrokeMap.userData.shared = true;

  sharedStrokeBump = paint(256, (g, s) => {
    const rnd = random(1889);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 200; i++) {
      const v = rnd() > 0.5 ? 195 + Math.floor(rnd() * 55) : 35 + Math.floor(rnd() * 55);
      g.fillStyle = `rgba(${v},${v},${v},0.55)`;
      g.fillRect(rnd() * s, 0, 2.0 + rnd() * 5.0, s);
    }
  });
  sharedStrokeBump.wrapS = sharedStrokeBump.wrapT = THREE.RepeatWrapping;
  sharedStrokeBump.userData.shared = true;

  sharedImpastoMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: sharedStrokeMap,
    bumpMap: sharedStrokeBump,
    bumpScale: 2.6,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  sharedImpastoMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      {
        // Matte Impressionist color harmony: warm golden sunlit lift + subtle cool violet-umber shadow fill!
        float lumaL = dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) );
        float shd = 1.0 - smoothstep( 0.08, 0.46, lumaL );
        reflectedLight.directDiffuse *= vec3( 1.05, 1.01, 0.94 );
        reflectedLight.indirectDiffuse = mix(
          reflectedLight.indirectDiffuse,
          reflectedLight.indirectDiffuse * vec3( 0.94, 0.91, 1.05 ) + diffuseColor.rgb * vec3( 0.18, 0.14, 0.22 ),
          shd * 0.36
        );
      }`,
    );
  };
  sharedImpastoMat.customProgramCacheKey = () => "vangogh-impasto-petal-v2";
  sharedImpastoMat.userData.shared = true;
  return sharedImpastoMat;
}

/** One sculpted painterly oil-brushstroke petal blade (+Y along length, +Z cup/arch) with rich gradient vertex colors. */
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
    const profile = Math.pow(Math.sin(Math.min(1, v * 0.96 + 0.04) * Math.PI), opts.tipPoint);
    const halfW = opts.width * 0.5 * (0.20 + 0.80 * profile);
    const yBase = v * opts.length;
    const bend = opts.arch * v * v * opts.length;
    const twistA = opts.twist * v;
    const cosT = Math.cos(twistA), sinT = Math.sin(twistA);

    if (v < 0.42) tmp.copy(opts.baseCol).lerp(opts.midCol, v / 0.42);
    else tmp.copy(opts.midCol).lerp(opts.tipCol, (v - 0.42) / 0.58);

    for (let ix = 0; ix <= segW; ix++) {
      const u = ix / segW;
      const s = u * 2 - 1;
      const x0 = s * halfW;
      const cupZ = opts.cup * (1 - s * s) * Math.sin(v * Math.PI) * opts.width * 0.45;
      const rip = Math.sin(v * Math.PI * 2.4 + s * 2.1) * opts.ripple * opts.width * v;
      const z0 = bend + cupZ + rip;
      const x = x0 * cosT - z0 * sinT;
      const z = x0 * sinT + z0 * cosT;
      // Crisp dark painterly outline bevel along petal edges so overlapping petals separate clearly!
      const edgeShade = 0.84 + 0.16 * (1 - s * s);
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

/** Vertex-colored bumpy textured dome for dark-umber seed discs, pale lime-green centers, and green calyx cups. */
function texturedDomeGeo(radius: number, height: number, darkHex: string, lightHex: string, seed: number, bumpAmt = 0.18): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const rnd = random(seed);
  const cA = new THREE.Color(darkHex), cB = new THREE.Color(lightHex), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z) / Math.max(radius, 1e-4);
    const ang = Math.atan2(z, x);
    const bump = (Math.sin(r * 26 + ang * 7 + seed) * 0.5 + Math.cos(r * 19 - ang * 11) * 0.5) * bumpAmt;
    const ny = (y / radius) * height * (1 + bump);
    pos.setXYZ(i, x * (1 + bump * 0.22), ny, z * (1 + bump * 0.22));
    const speck = 0.22 + 0.58 * r * r + 0.24 * Math.sin(r * 20 + ang * 9) + (rnd() - 0.5) * 0.14;
    tmp.copy(cA).lerp(cB, THREE.MathUtils.clamp(speck, 0, 1));
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

function placePetal(geo: THREE.BufferGeometry, r: number, y: number, az: number, tilt: number, roll = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, az, roll, "YXZ"));
  const p = new THREE.Vector3(Math.sin(az) * r, y, Math.cos(az) * r);
  m.compose(p, q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  return geo;
}

function jitterColor(hex: string, rnd: () => number, lumAmt = 0.10, hueAmt = 0.022): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(
    (hsl.h + (rnd() - 0.5) * hueAmt + 1) % 1,
    THREE.MathUtils.clamp(hsl.s + (rnd() - 0.5) * 0.12, 0.06, 1),
    THREE.MathUtils.clamp(hsl.l + (rnd() - 0.5) * lumAmt, 0.05, 0.97),
  );
  return c;
}

/**
 * Builds ONE unmistakably distinct 3D painterly botanical variation of `kind` & `color`:
 *  1. `pompon`: Shaggy deep burnt-ochre / velvet double pompon with tiny soft lime-green eye!
 *  2. `classicDarkHeart`: Crisp dark chocolate-umber round center + wide radiant bright petals (or deep-cupped classic rose)!
 *  3. `giantGreenHeart`: Extra-large sweeping long petals + bright pale lime-green center (hero lower-right)!
 *  4. `paleFresh`: Ultra-light pale cream-lemon / pastel delicate bloom + pale green heart (mid-right highlight)!
 *  5. `drooping`: Sculpted emerald-green domed calyx cup on TOP + long straight drooping waterfall petals (upper-right)!
 *  6. `seedBud`: Deep viridian-teal spiky seed-bud / tight clasped rosebud (lower-left)!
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

  const addCalyxRing = (count: number, rad: number, y: number, len: number, tilt: number, darkGreen = false) => {
    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
      const g = paintPetalGeo({
        length: len * (0.85 + rnd() * 0.35),
        width: len * 0.30,
        cup: 0.45,
        arch: 0.32 + rnd() * 0.22,
        twist: (rnd() - 0.5) * 0.3,
        tipPoint: 0.55,
        ripple: 0.08,
        baseCol: jitterColor(pal.viridian, rnd, 0.08),
        midCol: jitterColor(darkGreen ? pal.viridian : pal.leafBright, rnd, 0.10),
        tipCol: jitterColor(darkGreen ? mix(pal.viridian, pal.leafBright, 0.32) : pal.leafBright, rnd, 0.10),
        segW: 2, segL: 4,
      });
      parts.push(placePetal(g, rad, y, az, tilt + (rnd() - 0.5) * 0.16));
    }
  };

  if (variant === "pompon") {
    // 1. SHAGGY DEEP BURNT-OCHRE / VELVET DOUBLE POMPON with tiny pale-green button heart!
    const rings = isWideCup ? 5 : 6;
    for (let ring = 0; ring < rings; ring++) {
      const t = ring / (rings - 1);
      const count = Math.round((isWideCup ? 7 : 10) + ring * (isWideCup ? 3.5 : 5));
      const r = 0.045 + t * 0.14;
      const y = 0.095 * (1 - t * 0.72);
      const baseTilt = 0.28 + t * 1.12;
      for (let i = 0; i < count; i++) {
        const az = (i / count) * Math.PI * 2 + ring * 0.73 + (rnd() - 0.5) * 0.22;
        const len = (isWideCup ? 0.15 + t * 0.14 : 0.12 + t * 0.18) * (0.84 + rnd() * 0.32);
        const wid = (isWideCup ? 0.12 + t * 0.07 : 0.056 + t * 0.032) * (0.85 + rnd() * 0.28);
        const g = paintPetalGeo({
          length: len,
          width: wid,
          cup: isWideCup ? 0.90 : 0.52,
          arch: (isWideCup ? -0.28 + t * 0.52 : -0.16 + t * 0.48) + (rnd() - 0.5) * 0.2,
          twist: (rnd() - 0.5) * 0.52,
          tipPoint: isWideCup ? 0.40 : 0.72,
          ripple: 0.14,
          baseCol: jitterColor(pal.deep, rnd, 0.10),
          midCol: jitterColor(t < 0.55 ? mix(pal.deep, pal.mid, 0.62) : pal.mid, rnd, 0.12),
          tipCol: jitterColor(t < 0.35 ? pal.mid : mix(pal.mid, pal.bright, 0.55), rnd, 0.12),
          segW: isWideCup ? 3 : 2, segL: 5,
        });
        parts.push(placePetal(g, r, y, az, baseTilt + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.18));
      }
    }
    // Signature tiny soft lime-olive button eye nestled inside the shaggy burnt-ochre pompon (just like Van Gogh 1888!)
    const eye = texturedDomeGeo(0.068, 0.095, pal.viridian, pal.greenCenter, seed + 5, 0.20);
    eye.translate(0, 0.04, 0);
    parts.push(eye);
    addCalyxRing(10, 0.11, -0.02, 0.22, 1.82, false);
  } else if (variant === "classicDarkHeart") {
    // 2. CLASSIC RADIANT BLOOM WITH CRISP DARK CHOCOLATE-UMBER ROUND CENTER & WIDE BRIGHT PETALS!
    const discR = isWideCup ? 0.05 : 0.138;
    if (isWideCup) {
      // High-centered lush spiral rose/peony heart (tight folded velvet center cone + 3 spiraling whorls — ZERO hollow ring!)
      const centerBud = texturedDomeGeo(0.055, 0.095, pal.deep, pal.mid, seed + 13, 0.16);
      centerBud.translate(0, 0.03, 0);
      parts.push(centerBud);
      for (let w = 0; w < 3; w++) {
        const wn = 4 + w * 3;
        for (let i = 0; i < wn; i++) {
          const az = (i / wn) * Math.PI * 2 + w * 0.92 + (rnd() - 0.5) * 0.18;
          const g = paintPetalGeo({
            length: (0.14 + w * 0.068) * (0.90 + rnd() * 0.20),
            width: 0.13 + w * 0.048,
            cup: 1.12 - w * 0.14,
            arch: -0.44 + w * 0.28,
            twist: (rnd() - 0.5) * 0.32,
            tipPoint: 0.36,
            ripple: 0.14,
            baseCol: jitterColor(pal.deep, rnd, 0.08),
            midCol: jitterColor(w === 0 ? mix(pal.deep, pal.mid, 0.55) : pal.mid, rnd, 0.10),
            tipCol: jitterColor(w === 0 ? pal.mid : pal.bright, rnd, 0.10),
            segW: 3, segL: 5,
          });
          parts.push(placePetal(g, 0.010 + w * 0.030, 0.07 - w * 0.018, az, 0.16 + w * 0.28));
        }
      }
    } else {
      // Bold, unmistakable dark chocolate-umber textured center ringed with warm rust-ochre!
      parts.push(texturedDomeGeo(discR, 0.09, pal.discDark, pal.discRing, seed + 11, 0.24));
    }
    // Crisp, distinct, clearly separated bright cadmium-yellow petals (NOT overloaded into a fuzzy blob!)
    const outerN = isStar ? 8 : isWideCup ? 14 : 20;
    for (let i = 0; i < outerN; i++) {
      const az = (i / outerN) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
      const len = (isStar ? 0.38 : isWideCup ? 0.27 : 0.34) * (0.84 + rnd() * 0.34);
      const wid = (isStar ? 0.13 : isWideCup ? 0.21 : 0.095) * (0.88 + rnd() * 0.24);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.80 : 0.32,
        arch: (isWideCup ? 0.24 : 0.18) + (rnd() - 0.5) * 0.24,
        twist: (rnd() - 0.5) * 0.44,
        tipPoint: isWideCup ? 0.38 : 0.72,
        ripple: 0.10,
        baseCol: jitterColor(pal.mid, rnd, 0.08),
        midCol: jitterColor(pal.bright, rnd, 0.10),
        tipCol: jitterColor(mix(pal.bright, pal.pale, 0.48), rnd, 0.08),
        segW: 3, segL: 6,
      });
      parts.push(placePetal(g, isWideCup ? 0.075 : discR * 0.88, 0.0, az, (isWideCup ? 0.98 : 1.32) + (rnd() - 0.5) * 0.18));
    }
    addCalyxRing(9, isWideCup ? 0.08 : discR * 0.82, -0.02, 0.20, 1.85, false);
  } else if (variant === "giantGreenHeart") {
    // 3. HERO GIANT SWEEPING BRIGHT-YELLOW SUNFLOWER WITH BIG PALE LIME-GREEN HEART (lower-right showstopper!)
    const discR = isWideCup ? 0.05 : 0.145;
    if (isWideCup) {
      // Warm golden stamen crown nestled in the center of a dramatic fully-blown hero rose/peony!
      const stamenCrown = texturedDomeGeo(0.065, 0.075, pal.discRing, "#ffe680", seed + 17, 0.22);
      stamenCrown.translate(0, 0.025, 0);
      parts.push(stamenCrown);
      for (let w = 0; w < 3; w++) {
        const wn = 6 + w * 3;
        for (let i = 0; i < wn; i++) {
          const az = (i / wn) * Math.PI * 2 + w * 0.75;
          const g = paintPetalGeo({
            length: 0.16 + w * 0.08,
            width: 0.15 + w * 0.05,
            cup: 0.95 - w * 0.14,
            arch: -0.22 + w * 0.26,
            twist: (rnd() - 0.5) * 0.32,
            tipPoint: 0.38,
            ripple: 0.14,
            baseCol: jitterColor(pal.mid, rnd, 0.08),
            midCol: jitterColor(pal.bright, rnd, 0.10),
            tipCol: jitterColor(pal.pale, rnd, 0.08),
            segW: 3, segL: 5,
          });
          parts.push(placePetal(g, 0.02 + w * 0.04, 0.05 - w * 0.015, az, 0.28 + w * 0.32));
        }
      }
    } else {
      // Big sculptural pale lime-green textured heart!
      parts.push(texturedDomeGeo(discR, 0.085, pal.leafBright, mix(pal.greenCenter, "#eef5b8", 0.42), seed + 19, 0.22));
    }
    // 18 DRAMATIC EXTRA-LONG SWEEPING BRIGHT PETALS flaring boldly outward!
    const petalN = isStar ? 9 : isWideCup ? 15 : 19;
    for (let i = 0; i < petalN; i++) {
      const az = (i / petalN) * Math.PI * 2 + (rnd() - 0.5) * 0.15;
      const len = (isWideCup ? 0.33 : 0.48) * (0.80 + rnd() * 0.42);
      const wid = (isWideCup ? 0.23 : 0.105) * (0.85 + rnd() * 0.28);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.72 : 0.34,
        arch: 0.26 + (rnd() - 0.5) * 0.28,
        twist: (rnd() - 0.5) * 0.48,
        tipPoint: isWideCup ? 0.40 : 0.78,
        ripple: 0.12,
        baseCol: jitterColor(mix(pal.greenCenter, pal.bright, 0.65), rnd, 0.08),
        midCol: jitterColor(pal.bright, rnd, 0.09),
        tipCol: jitterColor(mix(pal.bright, pal.pale, 0.55), rnd, 0.08),
        segW: 3, segL: 6,
      });
      parts.push(placePetal(g, isWideCup ? 0.09 : discR * 0.88, 0.0, az, (isWideCup ? 1.06 : 1.36) + (rnd() - 0.5) * 0.20));
    }
    addCalyxRing(10, isWideCup ? 0.09 : discR * 0.82, -0.02, 0.24, 1.82, false);
  } else if (variant === "paleFresh") {
    // 4. LUMINOUS ULTRA-PALE CREAM-LEMON / PASTEL YOUNG BLOOM + PALE GREEN HEART (mid-right!)
    const discR = isWideCup ? 0.04 : 0.112;
    if (isWideCup) {
      for (let w = 0; w < 2; w++) {
        const wn = 6 + w * 3;
        for (let i = 0; i < wn; i++) {
          const az = (i / wn) * Math.PI * 2 + w * 0.8;
          const g = paintPetalGeo({
            length: 0.14 + w * 0.06,
            width: 0.13 + w * 0.04,
            cup: 0.96,
            arch: -0.25 + w * 0.2,
            twist: (rnd() - 0.5) * 0.28,
            tipPoint: 0.40,
            ripple: 0.10,
            baseCol: jitterColor(pal.bright, rnd, 0.06),
            midCol: jitterColor(pal.pale, rnd, 0.06),
            tipCol: jitterColor("#ffffff", rnd, 0.04),
            segW: 3, segL: 5,
          });
          parts.push(placePetal(g, 0.02 + w * 0.032, 0.05 - w * 0.015, az, 0.30 + w * 0.3));
        }
      }
    } else {
      parts.push(texturedDomeGeo(discR, 0.075, pal.leafBright, mix(pal.greenCenter, "#f2f8c6", 0.5), seed + 31, 0.2));
    }
    const petalN = isStar ? 8 : isWideCup ? 12 : 18;
    for (let i = 0; i < petalN; i++) {
      const az = (i / petalN) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const len = (isWideCup ? 0.26 : 0.35) * (0.78 + rnd() * 0.40);
      const wid = (isWideCup ? 0.16 : 0.074) * (0.85 + rnd() * 0.25);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.72 : 0.28,
        arch: 0.16 + (rnd() - 0.5) * 0.24,
        twist: (rnd() - 0.5) * 0.45,
        tipPoint: isWideCup ? 0.42 : 0.80,
        ripple: 0.10,
        baseCol: jitterColor(mix(pal.greenCenter, pal.pale, 0.65), rnd, 0.06),
        midCol: jitterColor(pal.pale, rnd, 0.07),
        tipCol: jitterColor(mix(pal.pale, "#ffffff", 0.42), rnd, 0.06),
        segW: 3, segL: 5,
      });
      parts.push(placePetal(g, isWideCup ? 0.07 : discR * 0.86, 0.01, az, (isWideCup ? 0.90 : 1.26) + (rnd() - 0.5) * 0.22));
    }
    addCalyxRing(8, isWideCup ? 0.07 : discR * 0.82, -0.02, 0.18, 1.85, false);
  } else if (variant === "drooping") {
    // 5. WILTING / DROOPING WATERFALL BLOOM — bold emerald calyx dome (sunflowers) or sleek tapered sepal cup (roses/peonies)!
    const calyxR = isWideCup ? 0.088 : 0.175;
    const calyxH = isWideCup ? 0.115 : 0.14;
    const calyxDome = texturedDomeGeo(calyxR, calyxH, pal.viridian, pal.leafBright, seed + 21, 0.20);
    calyxDome.translate(0, 0.03, 0);
    parts.push(calyxDome);
    addCalyxRing(isWideCup ? 7 : 12, calyxR * 0.72, 0.04, isWideCup ? 0.19 : 0.24, isWideCup ? 1.48 : 1.18, false);
    const dropN = isWideCup ? 16 : 22;
    for (let i = 0; i < dropN; i++) {
      const az = (i / dropN) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const len = (isWideCup ? 0.34 : 0.46) * (0.82 + rnd() * 0.36);
      const wid = (isWideCup ? 0.17 : 0.088) * (0.85 + rnd() * 0.28);
      const g = paintPetalGeo({
        length: len,
        width: wid,
        cup: isWideCup ? 0.68 : 0.42,
        arch: (isWideCup ? 0.18 : 0.28) + rnd() * 0.20,
        twist: (rnd() - 0.5) * 0.42,
        tipPoint: isWideCup ? 0.44 : 0.72,
        ripple: 0.10,
        baseCol: jitterColor(pal.mid, rnd, 0.09),
        midCol: jitterColor(pal.bright, rnd, 0.10),
        tipCol: jitterColor(mix(pal.bright, pal.pale, 0.35), rnd, 0.09),
        segW: 3, segL: 6,
      });
      parts.push(placePetal(g, isWideCup ? 0.075 : 0.135, 0.01, az, (isWideCup ? 2.38 : 2.48) + (rnd() - 0.5) * 0.24));
    }
  } else {
    // 6. DEEP VIRIDIAN-TEAL SPIKY SEED-BUD (sunflowers/daisies) OR CLASPED HALF-OPENED FLOWER BUD (roses/peonies/tulips/lilies)!
    if (isWideCup || isStar) {
      for (let i = 0; i < 8; i++) {
        const az = (i / 8) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
        const g = paintPetalGeo({
          length: 0.25 + rnd() * 0.05,
          width: 0.15 + rnd() * 0.03,
          cup: 1.08,
          arch: -0.46,
          twist: (rnd() - 0.5) * 0.25,
          tipPoint: 0.40,
          ripple: 0.08,
          baseCol: jitterColor(pal.deep, rnd, 0.08),
          midCol: jitterColor(pal.mid, rnd, 0.10),
          tipCol: jitterColor(pal.bright, rnd, 0.08),
          segW: 3, segL: 5,
        });
        parts.push(placePetal(g, 0.04, 0.02, az, 0.32 + (rnd() - 0.5) * 0.12));
      }
      addCalyxRing(7, 0.058, -0.01, 0.26, 0.68, true);
    } else {
      parts.push(texturedDomeGeo(0.115, 0.11, "#123b30", pal.viridian, seed + 41, 0.25));
      addCalyxRing(12, 0.08, 0.02, 0.24, 0.85, true);
      addCalyxRing(13, 0.095, 0.00, 0.28, 1.38, true);
      for (let i = 0; i < 7; i++) {
        const az = (i / 7) * Math.PI * 2 + (rnd() - 0.5) * 0.28;
        const g = paintPetalGeo({
          length: 0.10 + rnd() * 0.05,
          width: 0.046,
          cup: 0.65,
          arch: -0.25,
          twist: (rnd() - 0.5) * 0.35,
          tipPoint: 0.65,
          ripple: 0.08,
          baseCol: jitterColor(pal.viridian, rnd, 0.08),
          midCol: jitterColor(pal.leafBright, rnd, 0.10),
          tipCol: jitterColor(pal.mid, rnd, 0.10),
          segW: 2, segL: 4,
        });
        parts.push(placePetal(g, 0.05, 0.06, az, 0.42 + (rnd() - 0.5) * 0.22));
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
  const dark = rnd() < 0.42;
  const g = paintPetalGeo({
    length,
    width,
    cup: 0.52,
    arch: 0.38 + rnd() * 0.20,
    twist: (rnd() - 0.5) * 0.38,
    tipPoint: 0.60,
    ripple: 0.10,
    baseCol: jitterColor(pal.viridian, rnd, 0.08),
    midCol: jitterColor(dark ? mix(pal.viridian, pal.leafBright, 0.38) : pal.leafBright, rnd, 0.10),
    tipCol: jitterColor(dark ? pal.leafBright : mix(pal.leafBright, pal.pale, 0.24), rnd, 0.10),
    segW: 3, segL: 6,
  });
  const mesh = new THREE.Mesh(g, getVanGoghImpastoMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Iconic 1888 Van Gogh *Sunflowers* 14-bloom spatial choreography — SPACED with open breathing room and
 * visible arching green stems so EVERY SINGLE ONE of the 6 distinct botanical variations shines unmistakably!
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
  // 1. TOP CROWN: Two big rich burnt-ochre shaggy double pompons (top-center!)
  { x: 0.32, y: 2.94, z: -0.06, dir: [0.16, 0.42, 0.89], variant: "pompon", scale: 1.08 },
  { x: -0.26, y: 2.74, z: -0.08, dir: [-0.20, 0.38, 0.90], variant: "pompon", scale: 1.02 },
  // 2. UPPER-LEFT & MID-LEFT: Crisp dark-hearted bright cadmium-yellow radiant sunflowers!
  { x: -0.94, y: 2.38, z: 0.12, dir: [-0.46, 0.18, 0.87], variant: "classicDarkHeart", scale: 1.04 },
  { x: -0.88, y: 1.72, z: 0.16, dir: [-0.52, -0.08, 0.85], variant: "classicDarkHeart", scale: 0.96 },
  // 3. MID-CENTER: Two bright dark-hearted open sunflowers nestled cleanly below the top pompons!
  { x: 0.30, y: 2.24, z: 0.22, dir: [0.22, 0.18, 0.96], variant: "classicDarkHeart", scale: 0.94 },
  { x: -0.28, y: 1.98, z: 0.26, dir: [-0.14, 0.14, 0.98], variant: "classicDarkHeart", scale: 0.88 },
  // 4. UPPER-RIGHT: Unmistakable DROOPING WATERFALL SUNFLOWER (green dome on top, golden petals draping down!)
  { x: 0.82, y: 2.52, z: 0.08, dir: [0.14, 0.97, 0.18], variant: "drooping", scale: 1.12 },
  // 5. FAR UPPER-RIGHT (on its own long visible diagonal dark-green stem reaching toward the Sun orb!): Shaggy ochre pompon!
  { x: 1.44, y: 2.40, z: -0.04, dir: [0.46, 0.26, 0.85], variant: "pompon", scale: 0.94 },
  // 6. MID-RIGHT: Ultra-luminous PALE CREAM-LEMON & green-hearted highlight sunflower!
  { x: 1.10, y: 1.84, z: 0.16, dir: [0.46, 0.12, 0.88], variant: "paleFresh", scale: 0.96 },
  // 7. HERO LOWER-RIGHT: GIANT wide-sweeping bright yellow sunflower with big pale lime-green heart!
  { x: 0.92, y: 1.16, z: 0.28, dir: [0.54, -0.18, 0.82], variant: "giantGreenHeart", scale: 1.18 },
  // 8. CENTER-FRONT ABOVE VASE RIM: Stacked pair of shaggy golden-amber pompons kissing the vase shoulder!
  { x: 0.14, y: 1.62, z: 0.34, dir: [0.06, 0.14, 0.99], variant: "pompon", scale: 1.02 },
  { x: 0.04, y: 1.24, z: 0.36, dir: [0.04, 0.02, 0.99], variant: "pompon", scale: 0.88 },
  // 9. LOWER-LEFT: Deep viridian-teal spiky seed-bud anchoring the lower-left!
  { x: -0.84, y: 1.18, z: 0.22, dir: [-0.50, -0.12, 0.86], variant: "seedBud", scale: 0.88 },
  // 10. REAR 3D FULLNESS BLOOMS (for orbiting 360° around the vase!)
  { x: -0.14, y: 2.38, z: -0.46, dir: [-0.16, 0.38, -0.91], variant: "classicDarkHeart", scale: 1.02 },
  { x: 0.46, y: 1.92, z: -0.44, dir: [0.40, 0.18, -0.90], variant: "pompon", scale: 0.98 },
];

export function vanGoghSlotFlower(spec: FlowerSpec, i: number): { kind: FlowerKind; color: ColorName } {
  const entry = spec.flowers[i % spec.flowers.length];
  const kind = entry?.kind ?? spec.kinds[i % spec.kinds.length] ?? "sunflower";
  const color = colorFor(spec, kind, i, entry);
  return { kind, color };
}
