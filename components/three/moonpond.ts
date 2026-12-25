// The moonlit pond: one flower asleep as a glowing bud on dark mirror water, a heartbeat of light inside it. It opens
// petal by petal, outer ones first, and fireflies spiral up out of its heart. When the gift has photos, a little
// flower grows on the water for each one, and as each opens its photo rises out of it on a thread of light.
// Any flower can do this: every kind has its own petal shape (pointed lotus blades, rounded rose petals, daisy rays…)
// shaped on the graphics card, so the opening is one smooth motion with nothing rebuilt per frame.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { colorFor, mix, toneFor, type ColorName, type FlowerKind, type FlowerSpec, type Shade } from "@/lib/flower-spec";
import type { ShownPhoto } from "@/lib/collage";
import { hazeOf, moonpondSky } from "./environment";
import { random } from "./flora";
import type { Arrangement } from "./arrangements";
import type { CollageScene } from "./collage";

/* ---------- Scale and timing ---------- */
/** The pond is laid out in its own units; one of them is this much of the scene's. */
const S = 0.5;
/**
 * How far the camera looks down on the pond (radians, about 25°, as in the original lotus scene): high enough to see into the open flower's cup and the
 * water shine around it, still low enough that the photos and little flowers stand up in the picture.
 */
const PITCH = 0.43;
const OPEN_SECONDS = 8;
const CLOSE_SECONDS = 4;
/** When the k-th little flower starts to open, after the main one does. */
const delayOf = (k: number) => 1.6 + Math.min(k, 7) * 0.7 + Math.max(0, k - 7) * 0.22;
const TIMELINE = OPEN_SECONDS + delayOf(23);

const FLIES = 64;          // every glowing point
const HEROES = 8;          // of which these are modelled insects whose light falls on the petals
const PERCHED = HEROES - 1; // one of them rests on a lily pad
const AMBIENT_END = 26;    // flies 8…25 drift about from the start; the rest are born in the flower's heart
const HERO_SIZE = 0.085;
const POLLEN = 46;
const PAD_Y = 0.02;
const CARD_FILL = 0.84;    // share of each photo's plane that is photograph; the rest is a soft halo
const MOON_DIR = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

const smooth = (x: number) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const v3 = (v: THREE.Vector3) => `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`;

/* ---------- Every flower's shape ---------- */
/**
 * Petals are curved, cupped blades hinged at the heart. Each pair is [innermost, outermost]; the bud values hold every
 * petal closed, the open ones are where the flower settles. spacing: 0 golden angle (no two petals line up), 1 evenly
 * round like rays, 2 two whorls of three (tulips, lilies). point: 1 a pointed tip, 0 a rounded one.
 */
type Shape = {
  petals: number; mini: number; spacing: 0 | 1 | 2 | 3;
  len: [number, number]; wid: [number, number]; rad: [number, number]; height: [number, number];
  tiltBud: [number, number]; tiltOpen: [number, number]; bendBud: [number, number]; bendOpen: [number, number];
  cupBud: number; cupOpen: [number, number]; tipCurl: number; point: number; ruffle: number; stagger: number;
  /** Maximum angular half-span (radians) when wrapping each petal around the flower's circular axis. */
  maxArc: number;
  /** Subtle radial cupping pull at the lateral petal edges (0..0.12) — keeps petals concave without crossing r=0. */
  wrapPull: number;
  /** Deep velvety throat shading (0 luminous glow, 0.54 rose spiral fold depth, 1.0 deep hibiscus velvet eye). */
  throat?: number;
  /** 3D radiating silk pleats & soft rounded scalloped fan rim (1.0 for gumamela/hibiscus, 0 for smooth petals). */
  pleat?: number;
  /** How narrow the petals are while closed (1 as open): broad rose petals wrap into a smooth teardrop bud this way. */
  widBud?: number;
  /** What sits in the middle: a lotus seed pod, a daisy's disc, stamens, a hibiscus stamen column, an anemone eye, or nothing. */
  center: "pod" | "disc" | "stamens" | "column" | "anemone" | "none"; stamens: number;
  /** How far the head nods toward the viewer (flat faces like daisies), how high it stands, how big, and where its light sits. */
  nod: number; stand: number; size: number; heart: number;
};
/** Authentic gumamela / hibiscus: 5 distinct, broad, silk-pleated scalloped fan petals with deep rounded clefts, velvety burgundy throat, graceful curved scarlet-gold staminal column, feathery golden anther brush, 5 crimson stigma pads & serrated dark-green leaves! */
const hibiscusShape: Shape = {
  petals: 5, mini: 5, spacing: 3,
  len: [1.32, 1.38], wid: [0.54, 0.58], rad: [0.036, 0.048], height: [0.014, 0],
  tiltBud: [0.24, 0.30], tiltOpen: [1.04, 1.14],
  bendBud: [0.46, 0.56], bendOpen: [-0.24, -0.32],
  cupBud: 0.40, cupOpen: [0.20, 0.16],
  tipCurl: 0.06, point: 0, ruffle: 0.036, stagger: 0.24, widBud: 0.44,
  maxArc: 0.72, wrapPull: 0.03, throat: 1.0, pleat: 1.0,
  center: "column", stamens: 58, nod: 0.54, stand: 0.72, size: 1.04, heart: 0.24,
};
/** Authentic anemone / poppy: 6 silky broad overlapping petals in 2 whorls of 3 opening wide around a velvety dark indigo-black button dome & dark-tipped stamen halo! */
const poppyShape: Shape = {
  petals: 6, mini: 6, spacing: 2,
  len: [1.12, 1.20], wid: [0.64, 0.68], rad: [0.072, 0.104], height: [0.016, 0],
  tiltBud: [0.30, 0.40], tiltOpen: [1.04, 1.20],
  bendBud: [0.54, 0.72], bendOpen: [0.22, 0.12],
  cupBud: 0.44, cupOpen: [0.28, 0.20],
  tipCurl: 0.04, point: 0, ruffle: 0.042, stagger: 0.32, widBud: 0.54,
  maxArc: 0.74, wrapPull: 0.04, throat: 0.38,
  center: "anemone", stamens: 38, nod: 0.36, stand: 0.60, size: 1.08, heart: 0.26,
};
const shapeFor = (kind: FlowerKind, form?: string): Shape =>
  form === "hibiscus" ? hibiscusShape : form === "poppy" ? poppyShape : shapes[kind];
const shapes: Record<FlowerKind, Shape> = {
  // Every petal wraps coaxially in polar-cylindrical coordinates around the flower center (ZERO flat octagonal chords, ZERO inside-out folding) and plugs tightly into the solid receptacle cup.
  lotus:     { petals: 34, mini: 22, spacing: 0, len: [0.76, 1.44], wid: [0.34, 0.30], rad: [0.060, 0.155], height: [0.06, 0], tiltBud: [0.42, 0.62], tiltOpen: [0.32, 1.42], bendBud: [0.78, 1.16], bendOpen: [0.56, 0.24], cupBud: 0.42, cupOpen: [0.34, 0.20], tipCurl: 0.08, point: 1,    ruffle: 0,     stagger: 0.46, maxArc: 0.55, wrapPull: 0.06, throat: 0.0,  center: "pod",     stamens: 90, nod: 0,    stand: 0.42, size: 1,    heart: 0.28 },
  rose:      { petals: 44, mini: 26, spacing: 0, len: [0.58, 1.22], wid: [0.64, 0.64], rad: [0.036, 0.148], height: [0.13, 0], tiltBud: [0.38, 0.58], tiltOpen: [0.24, 1.26], bendBud: [0.68, 1.06], bendOpen: [0.40, 0.20], cupBud: 0.48, cupOpen: [0.44, 0.24], tipCurl: 0.26, point: 0,    ruffle: 0.024, stagger: 0.52, widBud: 0.50, maxArc: 1.32, wrapPull: 0.05, throat: 0.54, center: "none",    stamens: 0,  nod: 0.34, stand: 0.50, size: 1.14, heart: 0.34 },
  peony:     { petals: 52, mini: 28, spacing: 0, len: [0.58, 1.22], wid: [0.58, 0.56], rad: [0.042, 0.155], height: [0.11, 0], tiltBud: [0.38, 0.58], tiltOpen: [0.34, 1.32], bendBud: [0.68, 1.06], bendOpen: [0.46, 0.22], cupBud: 0.46, cupOpen: [0.42, 0.24], tipCurl: 0.12, point: 0,    ruffle: 0.044, stagger: 0.48, widBud: 0.52, maxArc: 1.05, wrapPull: 0.05, throat: 0.30, center: "stamens", stamens: 50, nod: 0.24, stand: 0.50, size: 1.10, heart: 0.30 },
  tulip:     { petals: 6,  mini: 6,  spacing: 2, len: [1.12, 1.22], wid: [0.52, 0.58], rad: [0.034, 0.062], height: [0.02, 0], tiltBud: [0.34, 0.46], tiltOpen: [0.36, 0.62], bendBud: [0.60, 0.84], bendOpen: [0.46, 0.34], cupBud: 0.48, cupOpen: [0.44, 0.36], tipCurl: 0.04, point: 0.35, ruffle: 0,     stagger: 0.38, widBud: 0.65, maxArc: 0.78, wrapPull: 0.06, throat: 0.18, center: "stamens", stamens: 6,  nod: 0.14, stand: 0.60, size: 1.15, heart: 0.52 },
  lily:      { petals: 6,  mini: 6,  spacing: 2, len: [1.28, 1.38], wid: [0.40, 0.42], rad: [0.032, 0.054], height: [0.02, 0], tiltBud: [0.28, 0.40], tiltOpen: [0.80, 1.12], bendBud: [0.50, 0.70], bendOpen: [-0.44, -0.64], cupBud: 0.40, cupOpen: [0.24, 0.18], tipCurl: 0.06, point: 0.82, ruffle: 0.036, stagger: 0.42, widBud: 0.55, maxArc: 0.60, wrapPull: 0.04, throat: 0.12, center: "stamens", stamens: 12, nod: 0.28, stand: 0.60, size: 0.98, heart: 0.26 },
  daisy:     { petals: 28, mini: 20, spacing: 1, len: [1.02, 1.08], wid: [0.16, 0.16], rad: [0.25, 0.29],   height: [0.03, 0.01], tiltBud: [0.34, 0.44], tiltOpen: [1.38, 1.50], bendBud: [0.62, 0.82], bendOpen: [0.12, 0.10], cupBud: 0.24, cupOpen: [0.14, 0.14], tipCurl: 0,    point: 0,    ruffle: 0,     stagger: 0.32, maxArc: 0.32, wrapPull: 0.03, throat: 0.0,  center: "disc",    stamens: 0,  nod: 0.55, stand: 0.70, size: 1.10, heart: 0.15 },
  sunflower: { petals: 36, mini: 24, spacing: 1, len: [0.85, 0.90], wid: [0.24, 0.24], rad: [0.47, 0.52],   height: [0.03, 0.01], tiltBud: [0.36, 0.46], tiltOpen: [1.36, 1.50], bendBud: [0.66, 0.86], bendOpen: [0.14, 0.12], cupBud: 0.28, cupOpen: [0.16, 0.16], tipCurl: 0,    point: 0.6,  ruffle: 0,     stagger: 0.32, maxArc: 0.34, wrapPull: 0.03, throat: 0.0,  center: "disc",    stamens: 0,  nod: 0.60, stand: 0.80, size: 1.10, heart: 0.15 },
};
/** How far a fully open flower of this shape reaches from its middle, in its own units. */
const reachOf = (s: Shape) => s.rad[1] + s.len[1] * Math.min(1, Math.sin(Math.min(s.tiltOpen[1], Math.PI / 2)) + 0.1);

/* ---------- Colors at night ---------- */
/** claw: the warm cream deep in the flower; body; tip: the luminous petal tips; blush: the paler inner petals. */
type Palette = { claw: string; body: string; tip: string; blush: string };
const night: Record<ColorName, Palette> = {
  red: { claw: "#6e0619", body: "#9e0a20", tip: "#ef2342", blush: "#d61e3e" },
  pink: { claw: "#ffd6b0", body: "#b0305a", tip: "#ff8fb5", blush: "#ffc2d4" },
  white: { claw: "#f8f0df", body: "#cfc9d8", tip: "#fffaf6", blush: "#ffffff" },
  lavender: { claw: "#ffe2c4", body: "#6b3e9e", tip: "#c99cff", blush: "#ead8ff" },
  blue: { claw: "#f4e6c0", body: "#22449a", tip: "#79a4ff", blush: "#c9dcff" },
  yellow: { claw: "#ffb85a", body: "#c4840a", tip: "#ffd84a", blush: "#fff2ae" },
  orange: { claw: "#ffcf9e", body: "#bf4318", tip: "#ff9a52", blush: "#ffd2ab" },
};
/** variant 0 as named, 1 softer, 2 deeper: little flowers in one color still differ, as the lotus pond's do. */
function paletteFor(color: ColorName, shade: Shade, kind: FlowerKind, variant = 0): Palette {
  let p = kind === "sunflower" && color === "yellow" ? { claw: "#a8560a", body: "#d98a0a", tip: "#ffcf2e", blush: "#ffe680" } : { ...night[color] };
  const soften = (k: number) => { p = { ...p, body: mix(p.body, "#ffffff", k), tip: mix(p.tip, "#ffffff", k * 0.6), blush: mix(p.blush, "#ffffff", k) }; };
  const deepen = (k: number) => { p = { ...p, body: mix(p.body, "#2a0418", k), tip: mix(p.tip, "#c0186a", k * 0.4) }; };
  if (shade === "soft") soften(0.3);
  if (shade === "deep") deepen(0.3);
  if (variant === 1) soften(0.32);
  if (variant === 2) deepen(0.28);
  return p;
}

/* ---------- Shared shader pieces ---------- */
const COMMON = /* glsl */`
#define PI 3.14159265
const vec3 MOON_DIR = ${v3(MOON_DIR)};
const vec3 MOON_COL = vec3(0.72, 0.8, 1.0);
const vec3 HEART_COL = vec3(1.0, 0.62, 0.28);
const vec3 FLY_COL = vec3(0.74, 1.0, 0.28);
float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
`;
/** Light from the modelled fireflies falling on a surface (world space; uFlyScale turns world distances into pond ones). */
const FLY_LIGHT = /* glsl */`
uniform vec4 uFlies[${HEROES}];
uniform float uFlyScale;
vec3 fireflyLight(vec3 P, vec3 N) {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < ${HEROES}; k++) {
    vec4 fly = uFlies[k];
    vec3 d = fly.xyz - P;
    float d2 = max(dot(d, d) * uFlyScale, 1e-4);
    float facing = abs(dot(N, normalize(d))) * 0.6 + 0.4;
    sum += FLY_COL * fly.w * facing / (d2 * 9.0 + 1.0);
  }
  return sum * 1.5;
}
`;
const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

type U<T> = { value: T };
/** What the whole pond shares with every flower: the clock, and where the fireflies are. */
type Shared = { time: U<number>; flies: U<THREE.Vector4[]>; fliesWorld: U<THREE.Vector4[]>; flyScale: U<number>; heartWorld: U<THREE.Vector3>; heart: U<number> };

/* ---------- Petals ---------- */
const PETAL_VERTEX = /* glsl */`
${COMMON}
uniform float uBloom, uTime, uCount, uSpacing, uCupBud, uTipCurl, uPoint, uRuffle, uStagger, uWidBud, uMaxArc, uWrapPull, uPleat;
uniform vec2 uLen, uWid, uRad, uHeight, uTiltBud, uTiltOpen, uBendBud, uBendOpen, uCupOpen;
varying vec3 vNormalL, vNormalW, vLocal, vWorld;
varying vec2 vPetal;
varying float vLayer, vSeed;
float gLen, gWid, gRadius, gHeight, gTilt, gBendBud, gBendOpen, gCup, gCurl, gPhi, gSeed, gOpen;
// C-infinity smooth hyperbolic saturation (replaces hard min() clamp so petals NEVER develop flat angular corner kinks!)
float smoothCap(float x, float m) {
  float t = x / max(m, 0.05);
  float e = exp(-2.0 * min(t, 12.0));
  return m * (1.0 - e) / (1.0 + e);
}
// (u from -1 to 1 across, v from 0 to 1 along) → flower space via TRUE POLAR-CYLINDRICAL ARC WRAPPING!
// Wrapping lateral petal width around (gPhi + dPhi) makes rose & peony petals silky concentric circular spirals
// (ZERO octagonal chords / flat boxes), gives hibiscus 5 distinct ruffled fan lobes with deep clefts,
// and makes inside-out folding on tulips & anemones mathematically impossible.
vec3 surface(float pu, float pv) {
  // Single analytic C-infinity obovate botanical silhouette: slender attached claw at pv=0, lush rounded waist at pv=0.58, silky semicircular crown with ZERO corner bevels or piecewise seams!
  float pointed = pow(max(sin(pow(max(pv, 1e-4), 0.76) * PI), 1e-5), 0.78);
  float obovate = pow(max(sin(pow(max(pv, 1e-4), 1.24) * PI), 1e-5), 0.62);
  float rounded = max(obovate, 0.08 * (1.0 - smoothstep(0.0, 0.14, pv)));
  float outline = mix(rounded, pointed, uPoint);
  float roundMask = 1.0 - uPoint;
  // Soft rounded botanical scallops along the outer fan margin for pleated petals (gumamela / hibiscus).
  float scallop = uPleat * (0.044 * cos(pu * 10.5 + gSeed * 2.5) + 0.020 * cos(pu * 18.0 - gSeed * 3.0))
    * smoothstep(0.55, 1.0, pv) * (1.0 - pu * pu * 0.62) * gOpen;
  float pvEff = clamp(pv * (1.0 - 0.12 * pu * pu * smoothstep(0.35, 1.0, pv) * roundMask) + scallop, 0.0, 1.05);
  // Two-stage botanical turgor wave: base releases first while the tip unfurls smoothly behind it.
  float wave = smoothstep(0.0, 1.0, clamp(gOpen * 1.38 - pvEff * 0.38, 0.0, 1.0));
  float bendRaw = mix(gBendBud, gBendOpen, wave);
  float bend = abs(bendRaw) < 0.002 ? 0.002 : bendRaw;
  float a = pvEff * bend;
  float baseTaper = smoothstep(0.05, 0.34, pv);
  float crownSoft = 1.0 - 0.38 * smoothstep(0.65, 1.0, pv) * roundMask;
  float y = sin(a) / bend * gLen;
  float pv3 = pvEff * pvEff * pvEff;
  // Velvety central rose/hibiscus recurved lip scroll (peaks at pu=0, tapers gracefully toward lateral margins).
  float lipScroll = pv3 * gCurl * gLen * (1.0 - 0.55 * pu * pu);
  // 3D radiating silk pleats & delicate wavy outer edge (feeds directly into surface normals so light catches every velvet pleat!)
  float pleat3d = uPleat * (0.028 * sin(pu * 15.0 + gSeed * 3.0) + 0.014 * cos(pu * 26.0 - gSeed * 2.0))
    * smoothstep(0.18, 0.86, pv) * (1.0 - 0.32 * pu * pu) * gLen * gOpen;
  float ruffleWave = uRuffle * (sin(pu * 6.8 + gSeed * 9.0) * 0.65 + sin(pu * 12.5 - gSeed * 4.0) * 0.35)
    * pvEff * pvEff * (0.35 + 0.65 * abs(pu)) * gLen * gOpen;
  float inward = (1.0 - cos(a)) / bend * gLen - lipScroll + ruffleWave + pleat3d;
  // Subtle helical pinwheel imbrication for small whorls (hibiscus, anemone, tulip, lily) so neighboring edges glide smoothly over each other.
  float whorlMask = step(1.5, uSpacing);
  float twist = whorlMask * pu * (0.036 * (1.0 - gOpen * 0.50) + 0.022) * gLen * outline * baseTaper;
  float z0 = -inward + twist;
  float y1 = y * cos(gTilt) - z0 * sin(gTilt) + gHeight;
  float rMid = y * sin(gTilt) + z0 * cos(gTilt) + gRadius;
  // Polar-cylindrical arc wrap with C-infinity smoothCap so every petal edge is silky round with zero angular kinks!
  float rSafe = max(rMid, 0.05);
  float halfW = gWid * outline;
  float rawArc = halfW / (rSafe * 0.84 + 0.16);
  float arcSpan = smoothCap(rawArc, uMaxArc);
  float dPhi = pu * arcSpan;
  float cupPull = uWrapPull * gCup * pu * pu * baseTaper * crownSoft;
  float rPt = max(rMid * (1.0 - cupPull), 0.02);
  y1 += (ruffleWave * 0.42 + pleat3d * 0.68) * sin(gTilt);
  float theta = gPhi + dPhi;
  return vec3(rPt * sin(theta), y1, rPt * cos(theta));
}
void main() {
  float idx = float(gl_InstanceID);
  float layer, phi;
  if (uSpacing < 0.5) { layer = idx / max(uCount - 1.0, 1.0); phi = idx * 2.39996323; }
  else if (uSpacing < 1.5) { layer = mod(idx, 2.0) * 0.6 + hash1(idx + 3.0) * 0.25; phi = (idx + mod(idx, 2.0) * 0.5) / uCount * 6.2831853; }
  else if (uSpacing < 2.5) { float w = step(2.5, idx); layer = w; phi = mod(idx, 3.0) * 2.0943951 + w * 1.0471976; }
  else { layer = idx / max(uCount - 1.0, 1.0); phi = (idx / max(uCount, 1.0)) * 6.2831853; }
  float r1 = hash1(idx + 17.0), r2 = hash1(idx + 101.0);
  // Strict outer-first cascade: outer whorls peel open and clear airspace BEFORE inner whorls begin unfurling!
  float delay = (1.0 - layer) * uStagger;
  float open = smoothstep(delay, delay + max(0.08, 1.0 - uStagger), uBloom);
  // Natural elastic base hinge with gentle organic breath settle (no robotic linear hinge)
  float hinge = smoothstep(0.0, 0.84, open);
  float elastic = sin(open * PI) * 0.032 * (1.0 - open * 0.4);
  gLen = mix(uLen.x, uLen.y, pow(max(layer, 1e-4), 0.75)) * (r1 * 0.06 + 0.97);
  gWid = gLen * mix(uWid.x, uWid.y, layer) * mix(uWidBud, 1.0, smoothstep(0.0, 0.7, open));
  gRadius = mix(uRad.x, uRad.y, layer);
  gHeight = mix(uHeight.x, uHeight.y, layer);
  float sway = sin(uTime * 0.58 + phi) * 0.015 * open;
  float tiltStart = mix(uTiltBud.x, uTiltBud.y, layer);
  float tiltEnd = mix(uTiltOpen.x, uTiltOpen.y, pow(max(layer, 1e-4), 0.85)) + (r2 - 0.5) * 0.05;
  gTilt = mix(tiltStart, tiltEnd, hinge) + elastic + sway;
  gBendBud = mix(uBendBud.x, uBendBud.y, layer);
  gBendOpen = mix(uBendOpen.x, uBendOpen.y, layer);
  gCup = mix(uCupBud, mix(uCupOpen.x, uCupOpen.y, layer), smoothstep(0.15, 0.95, open));
  gCurl = smoothstep(0.35, 1.0, open) * (0.25 + 0.75 * layer) * uTipCurl;
  gOpen = open;
  gPhi = phi; gSeed = r1;
  float pu = uv.x * 2.0 - 1.0, pv = uv.y;
  vec3 local = surface(pu, pv);
  // Smooth analytical central-difference normal on the exact same polar-cylindrical surface.
  float e = 0.012, nu = clamp(pu, -0.96, 0.96), nv = clamp(pv, 0.04, 0.96);
  vec3 du = surface(nu + e, nv) - surface(nu - e, nv);
  vec3 dv = surface(nu, nv + e) - surface(nu, nv - e);
  vec3 rawN = cross(dv, du);
  vec3 n = length(rawN) > 1e-6 ? normalize(rawN) : vec3(0.0, 1.0, 0.0);
  vNormalL = n;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vLocal = local; vPetal = vec2(pu, pv); vLayer = layer; vSeed = r1;
  vec4 world = modelMatrix * vec4(local, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const PETAL_FRAGMENT = /* glsl */`
${COMMON}
${FLY_LIGHT}
uniform vec3 uClaw, uBody, uTip, uBlush;
uniform float uHeart, uPulse, uHeartY, uGain, uThroat, uPleat;
varying vec3 vNormalL, vNormalW, vLocal, vWorld;
varying vec2 vPetal;
varying float vLayer, vSeed;
void main() {
  // Clamped: at a silhouette, anti-aliased pixels are shaded past the petal's edge, and at a pointed tip that can
  // overshoot into white-hot flashes the glow pass would smear.
  float fu = clamp(vPetal.x, -1.0, 1.0), fv = clamp(vPetal.y, 0.0, 1.0);
  vec3 nL = normalize(vNormalL);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  // Pigment: claw → rich velvet body → luminous outer margin, with subtle inner-whorl variation.
  vec3 pigment = mix(uClaw, uBody, smoothstep(0.0, 0.28, fv));
  pigment = mix(pigment, uTip, smoothstep(0.32, 0.94, fv) * (0.88 + uPleat * 0.10));
  pigment = mix(pigment, uBlush, (1.0 - vLayer) * 0.22 * (1.0 - uThroat * 0.65));
  // Deep velvety burgundy-wine throat eye (iconic dark velvety heart in red gumamela & rich spiral fold depth in roses!)
  float throatMask = (1.0 - smoothstep(0.04, 0.36, fv)) * uThroat;
  pigment = mix(pigment, pigment * vec3(0.16, 0.03, 0.06), throatMask * (0.78 + uPleat * 0.16));
  // True radiating botanical veins fanning smoothly from the claw to the scalloped edge (NO artificial parallel stripes!)
  float fanAng = atan(fu * 0.94, fv + 0.15);
  float fineVein = 1.0 - smoothstep(0.0, 0.32, abs(sin(fanAng * 36.0 + vSeed * 4.5)));
  float pleatVein = 1.0 - smoothstep(0.0, 0.24, abs(sin(fanAng * 14.0 + vSeed * 2.0)));
  float mainVein = 1.0 - smoothstep(0.0, 0.12, abs(sin(fanAng * 7.5)));
  float veinMask = smoothstep(0.08, 0.26, fv) * (1.0 - smoothstep(0.86, 1.0, fv));
  pigment *= 1.0 - (fineVein * 0.14 + pleatVein * uPleat * 0.18) * veinMask;
  // Crisp delicate vascular ribs fanning out from the velvet throat (signature hibiscus & anemone botanical texture!)
  pigment += mix(pigment, vec3(1.0, 0.88, 0.84), 0.42) * mainVein * veinMask * (0.05 + uPleat * 0.14);
  // Delicate silky translucent edge highlight
  float fu2 = fu * fu;
  pigment = mix(pigment, pigment * 1.22 + 0.015, fu2 * fu2 * smoothstep(0.18, 0.9, fv));
  // Moonlight on the face we see + subtle subsurface translucency + velvet fold ambient occlusion between rose layers.
  float seen = dot(N, V) >= 0.0 ? 1.0 : -1.0;
  float foldAO = mix(1.0, mix(0.42, 1.0, smoothstep(0.0, 0.50, fv)) * mix(0.68, 1.0, vLayer), min(uThroat, 0.72));
  float depth = mix(0.32, 1.0, smoothstep(0.0, 0.50, fv)) * mix(0.58, 1.0, vLayer) * foldAO;
  float moonSide = dot(N * seen, MOON_DIR);
  vec3 moon = MOON_COL * (max(moonSide, 0.0) * 0.92 + max(-moonSide, 0.0) * 0.34 + 0.22) * depth * (0.58 + uPleat * 0.22);
  // Subtle silky specular highlight catching the 3D pleated ridges on gumamela & curved rose lips!
  vec3 H = normalize(MOON_DIR + V);
  float spec = pow(max(dot(N * seen, H), 0.0), 18.0) * (0.10 + uPleat * 0.24) * depth;
  // Warm light inside the flower: strongly held back in the deep dark burgundy throat of hibiscus so it stays velvety rich crimson, never washed-out orange!
  vec3 toHeart = vec3(0.0, uHeartY, 0.0) - vLocal;
  float dHeart = length(toHeart);
  float towards = dot(nL, toHeart / max(dHeart, 1e-4));
  float innerFace = smoothstep(-0.12, 0.12, dot(N, V));
  float direct = max(towards, 0.0) * 0.75 + 0.25;
  vec3 through = vec3(1.0, 0.34, 0.3) * (abs(towards) * 0.4 + 0.16);
  float heartTone = mix(1.0, 0.22, uThroat) * (1.0 - throatMask * 0.75);
  vec3 heart = HEART_COL * uHeart * heartTone * mix(through, vec3(direct), innerFace) / (dHeart * dHeart * 1.55 + 1.0);
  // Paper-lantern heartbeat glow while the bud is asleep.
  float band = fv - 0.42;
  vec3 lantern = vec3(1.0, 0.5, 0.3) * uPulse * exp(band * band * -6.0) * 0.65;
  float grazing = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
  // Velvety sheen along curved rose/hibiscus rims (micro-fiber grazing light)
  vec3 rimTint = mix(MOON_COL, uTip * 1.15 + vec3(0.18, 0.08, 0.12), 0.68);
  vec3 rim = rimTint * grazing * grazing * grazing * depth * 0.65 + mix(MOON_COL, uTip, 0.45) * spec;
  // Pale petals (white, yellow) take the same light far brighter than crimson ones: theirs is held back to match.
  vec3 light = vec3(0.04, 0.05, 0.08) + moon + (heart + lantern) * uGain + fireflyLight(vWorld, N);
  gl_FragColor = vec4(clamp(pigment * light + rim, 0.0, 3.6), 1.0);
  ${OUT}
}`;

/** A vertex shader for meshes lit in world space: passes the world position, normal and local position along. */
const LIT_VERTEX = /* glsl */`
varying vec3 vWorld, vNormalW, vLocal;
varying vec2 vUv;
void main() {
  vec4 local = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vLocal = position; vUv = uv;
  vec4 world = modelMatrix * local;
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

type Bloom = { bloom: U<number>; heart: U<number>; pulse: U<number> };
const bloomUniforms = (): Bloom => ({ bloom: { value: 0 }, heart: { value: 0.06 }, pulse: { value: 0.3 } });

/** How light a palette's petals are (linear luminance of body and tip), for evening out the light inside them. */
const lightness = (p: Palette) => {
  const l = (hex: string) => { const c = new THREE.Color(hex); return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; };
  return (l(p.body) + l(p.tip)) / 2;
};

function petalMaterial(shape: Shape, palette: Palette, u: Bloom, shared: Shared, count: number) {
  const vec2 = (p: [number, number]) => ({ value: new THREE.Vector2(...p) });
  return new THREE.ShaderMaterial({
    vertexShader: PETAL_VERTEX, fragmentShader: PETAL_FRAGMENT, side: THREE.DoubleSide,
    uniforms: {
      uBloom: u.bloom, uHeart: u.heart, uPulse: u.pulse, uTime: shared.time, uFlies: shared.fliesWorld, uFlyScale: shared.flyScale,
      uCount: { value: count }, uSpacing: { value: shape.spacing },
      uLen: vec2(shape.len), uWid: vec2(shape.wid), uRad: vec2(shape.rad), uHeight: vec2(shape.height),
      uTiltBud: vec2(shape.tiltBud), uTiltOpen: vec2(shape.tiltOpen), uBendBud: vec2(shape.bendBud), uBendOpen: vec2(shape.bendOpen),
      uCupBud: { value: shape.cupBud }, uCupOpen: vec2(shape.cupOpen), uTipCurl: { value: shape.tipCurl }, uPoint: { value: shape.point },
      uRuffle: { value: shape.ruffle }, uStagger: { value: shape.stagger }, uWidBud: { value: shape.widBud ?? 1 }, uHeartY: { value: shape.heart },
      uMaxArc: { value: shape.maxArc }, uWrapPull: { value: shape.wrapPull }, uThroat: { value: shape.throat ?? 0 }, uPleat: { value: shape.pleat ?? 0 },
      uGain: { value: THREE.MathUtils.clamp(0.2 / Math.max(lightness(palette), 1e-3), 0.3, 1) },
      uClaw: { value: new THREE.Color(palette.claw) }, uBody: { value: new THREE.Color(palette.body) },
      uTip: { value: new THREE.Color(palette.tip) }, uBlush: { value: new THREE.Color(palette.blush) },
    },
  });
}

/** The lotus seed pod: green-gold with its seed cells, lit by the flower's own light. */
function podMaterial(u: Bloom) {
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart },
    fragmentShader: /* glsl */`
      uniform float uHeart;
      varying vec3 vWorld, vNormalW, vLocal;
      void main() {
        float top = smoothstep(0.5, 0.9, normalize(vNormalW).y);
        vec2 cell = fract(vLocal.xz * 16.0) - 0.5;
        float seed = 1.0 - smoothstep(0.16, 0.3, length(cell));
        vec3 body = mix(vec3(0.16, 0.19, 0.012), vec3(0.82, 0.53, 0.06), top);
        gl_FragColor = vec4(body * (1.0 - seed * top * 0.6) * (uHeart * 0.5 + 0.12), 1.0);
        ${OUT}
      }`,
  });
}

/** A daisy's golden disc, or a sunflower's dark seed head with its spiral of florets. */
function discMaterial(u: Bloom, sunflower: boolean) {
  const [inner, outer] = sunflower ? ["vec3(0.04, 0.018, 0.006)", "vec3(0.16, 0.07, 0.012)"] : ["vec3(0.6, 0.3, 0.012)", "vec3(0.95, 0.62, 0.05)"];
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart, uBloom: u.bloom },
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uHeart, uBloom;
      varying vec3 vWorld, vNormalW, vLocal;
      void main() {
        vec2 p = vLocal.xz;
        float r = length(p) / ${sunflower ? "0.5" : "0.28"};
        float a = atan(p.y, p.x + 1e-5);
        float florets = smoothstep(0.35, 0.0, abs(sin(a * 13.0 + r * 34.0)) * abs(sin(a * 8.0 - r * 21.0)));
        vec3 body = mix(${inner}, ${outer}, smoothstep(0.2, 1.0, r)) * (1.0 + florets * 0.6);
        float lit = max(dot(normalize(vNormalW), MOON_DIR), 0.0) * 0.35 + 0.12 + uHeart * 0.45;
        gl_FragColor = vec4(body * lit * smoothstep(0.0, 0.4, uBloom + 0.2), 1.0);
        ${OUT}
      }`,
  });
}

/** Stamens glowing gold toward their tips, or dark velvety indigo-black for anemones/poppies. */
function stamenMaterial(u: Bloom, dark: boolean, indigo = false) {
  const [base, tip] = indigo
    ? ["vec3(0.05, 0.06, 0.14)", "vec3(0.12, 0.15, 0.28)"]
    : dark
      ? ["vec3(0.3, 0.12, 0.02)", "vec3(0.55, 0.2, 0.04)"]
      : ["vec3(0.58, 0.25, 0.012)", "vec3(1.0, 0.82, 0.35)"];
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart },
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uHeart;
      varying vec2 vUv;
      varying vec3 vWorld, vNormalW;
      void main() {
        float t = clamp(vUv.y, 0.0, 1.0);
        vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.2);
        vec3 col = mix(${base}, ${tip}, t * t) * (uHeart * mix(${indigo ? "0.22, 0.55" : "0.35, 1.25"}, t) + ${indigo ? "0.28" : "0.05"});
        ${indigo ? "col += MOON_COL * rim * 0.22;" : ""}
        gl_FragColor = vec4(col, 1.0);
        ${OUT}
      }`,
  });
}

/** Velvety dark midnight-indigo button dome at the center of an anemone / poppy. */
function anemoneDomeMaterial(u: Bloom) {
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart },
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uHeart;
      varying vec3 vWorld, vNormalW, vLocal;
      void main() {
        vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.4);
        float dimple = 0.85 + 0.15 * sin(atan(vLocal.z, vLocal.x + 1e-5) * 14.0) * sin(length(vLocal.xz) * 42.0);
        vec3 base = vec3(0.035, 0.045, 0.105) * dimple;
        vec3 lit = base * (max(dot(N, MOON_DIR), 0.0) * 0.75 + 0.35 + uHeart * 0.14) + MOON_COL * rim * 0.18;
        gl_FragColor = vec4(lit, 1.0);
        ${OUT}
      }`,
  });
}

/** A soft bloom of light sitting in the cup; petals in front of it hide it naturally. */
function heartGlowMaterial(u: Bloom, size: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uHeart: u.heart, uPulse: u.pulse, uSize: { value: size } },
    vertexShader: /* glsl */`
      uniform float uSize;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        gl_Position = projectionMatrix * (centre + vec4(position.xy * uSize, 0.0, 0.0));
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uHeart, uPulse;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        gl_FragColor = vec4(HEART_COL * exp(-r * r * 7.0) * (uHeart * 0.2 + uPulse * 0.04), 1.0);
      }`,
  });
}

/** Stem and calyx: dark green in moonlight, warmed a touch by the flower above. */
function stalkMaterial(u: Bloom) {
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart },
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform float uHeart;
      varying vec3 vWorld, vNormalW;
      void main() {
        vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.5);
        vec3 lit = MOON_COL * (max(dot(N, MOON_DIR), 0.0) * 0.5 + 0.12) + HEART_COL * uHeart * 0.08;
        gl_FragColor = vec4(vec3(0.028, 0.1, 0.022) * lit + MOON_COL * rim * 0.06, 1.0);
        ${OUT}
      }`,
  });
}

type Geometries = { stamen: THREE.BufferGeometry; glow: THREE.PlaneGeometry; disc: THREE.BufferGeometry };

/** One flower: its petals, heart, stem and the light inside it. */
function makeFlower(kind: FlowerKind, palette: Palette, shared: Shared, geometries: Geometries, o: { x: number; z: number; scale: number; yaw: number; mini: boolean; detail: number; form?: string }) {
  const shape = shapeFor(kind, o.form), u = bloomUniforms();
  const count = o.mini ? shape.mini : shape.petals;
  const grid: [number, number] = o.mini ? [14, 18] : o.detail ? [24, 34] : [20, 28];
  // Outer group: where it stands, nodding toward the viewer. Inner: its own turn and size.
  const outer = new THREE.Group(), inner = new THREE.Group();
  outer.position.set(o.x, shape.stand * o.scale, o.z);
  outer.rotation.x = shape.nod;
  inner.rotation.y = o.yaw; inner.scale.setScalar(o.scale);
  outer.add(inner);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  const petalGeometry = keep(new THREE.PlaneGeometry(1, 1, grid[0], grid[1]).translate(0, 0.5, 0)); // uv.y runs base → tip
  const petals = new THREE.InstancedMesh(petalGeometry, keep(petalMaterial(shape, palette, u, shared, count)), count);
  petals.frustumCulled = false;
  inner.add(petals);
  const stalk = keep(stalkMaterial(u));
  const stem = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.036, 0.044, shape.stand + 0.4, 12, 1)), stalk);
  stem.position.y = (-shape.stand - 0.4) / 2;
  // Solid sculpted botanical receptacle + fitted green calyx cup seamlessly joining the stem to EVERY petal base (zero hollow gap from any angle!)
  const cupR = Math.max(0.095, shape.rad[1] * (shape.center === "disc" ? 1.08 : 1.55));
  const cupPts = [
    new THREE.Vector2(0.0, -0.15),
    new THREE.Vector2(0.036, -0.15),
    new THREE.Vector2(0.052, -0.09),
    new THREE.Vector2(cupR * 0.82, -0.03),
    new THREE.Vector2(cupR, 0.025),
    new THREE.Vector2(cupR * 0.72, 0.042),
    new THREE.Vector2(0.0, 0.046),
  ];
  const calyx = new THREE.Mesh(keep(new THREE.LatheGeometry(cupPts, 24)), stalk);
  inner.add(stem, calyx);
  // Five snug animated green calyx sepals clasping the closed bud and peeling gently open as the flower blooms!
  const sepals: THREE.Mesh[] = [];
  if (shape.center !== "disc") {
    const sepalShape = new THREE.Shape();
    sepalShape.moveTo(0, 0);
    sepalShape.quadraticCurveTo(0.052, 0.08, 0.030, 0.19);
    sepalShape.quadraticCurveTo(0.01, 0.25, 0, 0.28);
    sepalShape.quadraticCurveTo(-0.01, 0.25, -0.030, 0.19);
    sepalShape.quadraticCurveTo(-0.052, 0.08, 0, 0);
    const sepalGeo = keep(new THREE.ShapeGeometry(sepalShape, 6));
    const sepalMat = stalk.clone();
    sepalMat.side = THREE.DoubleSide;
    keep(sepalMat);
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + 0.31;
      const sepal = new THREE.Mesh(sepalGeo, sepalMat);
      sepal.position.set(Math.sin(ang) * (cupR * 0.68), -0.01, Math.cos(ang) * (cupR * 0.68));
      sepal.rotation.order = "YXZ";
      sepal.rotation.y = ang;
      sepal.rotation.x = 0.24;
      inner.add(sepal);
      sepals.push(sepal);
    }
  }
  // Iconic gumamela (hibiscus) botanical anatomy:
  // 1) Deep dark burgundy velvet inner throat funnel (hides green calyx completely inside the blossom eye)
  // 2) Graceful, long, gently curved scarlet-to-coral-gold staminal column (CatmullRomCurve3 TubeGeometry)
  // 3) 58 airy feathery radiating filaments tipped with crisp oval saffron-gold pollen grains
  // 4) 5 delicate diverging crimson style branches crowned with velvety dark-ruby stigma pads
  // 5) Pair of sculpted glossy serrated dark-green gumamela leaves below the calyx on the stem
  let columnGroup: THREE.Group | null = null;
  if (shape.center === "column") {
    // Deep velvet throat collar inside the petal claws so ZERO green calyx leaks into the crimson eye
    const throatPts = [
      new THREE.Vector2(0.0, 0.03),
      new THREE.Vector2(0.085, 0.045),
      new THREE.Vector2(0.145, 0.095),
      new THREE.Vector2(0.115, 0.098),
      new THREE.Vector2(0.032, 0.052),
      new THREE.Vector2(0.0, 0.052),
    ];
    const throatMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.claw).multiplyScalar(0.32) }));
    const throatCup = new THREE.Mesh(keep(new THREE.LatheGeometry(throatPts, 20)), throatMat);
    inner.add(throatCup);

    columnGroup = new THREE.Group();
    const tubeMat = keep(new THREE.ShaderMaterial({
      vertexShader: LIT_VERTEX,
      uniforms: {
        uHeart: u.heart,
        uBase: { value: new THREE.Color(palette.claw).multiplyScalar(0.55) },
        uMid: { value: new THREE.Color(palette.tip).lerp(new THREE.Color("#ff7b6b"), 0.25) },
        uTop: { value: new THREE.Color("#ffd98a").lerp(new THREE.Color(palette.tip), 0.32) },
      },
      fragmentShader: /* glsl */`
        ${COMMON}
        uniform float uHeart;
        uniform vec3 uBase, uMid, uTop;
        varying vec2 vUv;
        varying vec3 vWorld, vNormalW;
        void main() {
          vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
          float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.2);
          float t = clamp(vUv.x, 0.0, 1.0);
          vec3 col = mix(uBase, uMid, smoothstep(0.0, 0.45, t));
          col = mix(col, uTop, smoothstep(0.45, 0.92, t));
          float lit = max(dot(N, MOON_DIR), 0.0) * 0.65 + 0.42 + uHeart * 0.14;
          gl_FragColor = vec4(col * lit + vec3(1.0, 0.72, 0.66) * rim * 0.24, 1.0);
          ${OUT}
        }`,
    }));
    // Graceful gently curving staminal column (rising from the dark velvet throat and arching elegantly upward)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(0.015, 0.42, 0.045),
      new THREE.Vector3(0.032, 0.88, 0.125),
      new THREE.Vector3(0.042, 1.32, 0.235),
    ]);
    const tubeGeo = keep(new THREE.TubeGeometry(curve, 22, 0.024, 10, false));
    // Taper column smoothly from lush throat base (1.45x) to slender delicate neck (0.62x)
    const tPos = tubeGeo.attributes.position;
    const tUv = tubeGeo.attributes.uv;
    const cPt = new THREE.Vector3();
    for (let i = 0; i < tPos.count; i++) {
      const along = THREE.MathUtils.clamp(tUv.getX(i), 0, 1);
      curve.getPointAt(along, cPt);
      const scaleR = THREE.MathUtils.lerp(1.42, 0.62, Math.pow(along, 0.75));
      tPos.setXYZ(
        i,
        cPt.x + (tPos.getX(i) - cPt.x) * scaleR,
        cPt.y + (tPos.getY(i) - cPt.y) * scaleR,
        cPt.z + (tPos.getZ(i) - cPt.z) * scaleR,
      );
    }
    tPos.needsUpdate = true;
    tubeGeo.computeVertexNormals();
    columnGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    // Airy feathery brush of golden pollen anthers on delicate spreading filaments along the upper 38% of the curved shaft
    const antherCount = o.mini ? 22 : shape.stamens;
    const antherMat = keep(new THREE.ShaderMaterial({
      vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart },
      fragmentShader: /* glsl */`
        ${COMMON}
        uniform float uHeart;
        varying vec3 vWorld, vNormalW;
        void main() {
          vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
          float lit = max(dot(N, MOON_DIR), 0.0) * 0.55 + 0.58 + uHeart * 0.10;
          float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.0);
          vec3 gold = vec3(1.0, 0.76, 0.06) * lit + vec3(1.0, 0.94, 0.45) * rim * 0.35;
          gl_FragColor = vec4(gold, 1.0);
          ${OUT}
        }`,
    }));
    const filMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color("#f5c26b") }));
    const antherGeo = keep(new THREE.SphereGeometry(0.0135, 7, 5));
    const filGeo = keep(new THREE.CylinderGeometry(0.0022, 0.0032, 1, 4, 1).translate(0, 0.5, 0));
    const anthers = new THREE.InstancedMesh(antherGeo, antherMat, antherCount);
    const fils = new THREE.InstancedMesh(filGeo, filMat, antherCount);
    const aObj = new THREE.Object3D();
    const upY = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const sideA = new THREE.Vector3();
    const sideB = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const qDir = new THREE.Quaternion();
    const rndA = random(41 + count);
    for (let i = 0; i < antherCount; i++) {
      const frac = i / Math.max(1, antherCount - 1);
      const tAlong = 0.55 + frac * 0.36;
      const ang = i * 2.39996323 + rndA() * 0.25;
      curve.getPointAt(tAlong, cPt);
      curve.getTangentAt(tAlong, tangent).normalize();
      sideA.set(1, 0, 0);
      if (Math.abs(tangent.dot(sideA)) > 0.9) sideA.set(0, 0, 1);
      sideB.crossVectors(tangent, sideA).normalize();
      sideA.crossVectors(sideB, tangent).normalize();
      const radialLen = (0.072 + Math.sin(frac * Math.PI) * 0.068) * (0.82 + rndA() * 0.36);
      dir.copy(sideA).multiplyScalar(Math.cos(ang)).addScaledVector(sideB, Math.sin(ang)).addScaledVector(tangent, 0.48 + rndA() * 0.25).normalize();
      // Delicate spreading filament starting from column wall
      aObj.position.copy(cPt).addScaledVector(dir, 0.014);
      qDir.setFromUnitVectors(upY, dir);
      aObj.quaternion.copy(qDir);
      aObj.scale.set(1, radialLen, 1);
      aObj.updateMatrix();
      fils.setMatrixAt(i, aObj.matrix);
      // Crisp oval saffron-gold pollen grain perched right at the filament tip
      aObj.position.copy(cPt).addScaledVector(dir, 0.014 + radialLen);
      aObj.quaternion.copy(qDir);
      aObj.scale.set(1.32, 0.85, 0.92);
      aObj.updateMatrix();
      anthers.setMatrixAt(i, aObj.matrix);
    }
    anthers.instanceMatrix.needsUpdate = true;
    fils.instanceMatrix.needsUpdate = true;
    columnGroup.add(fils, anthers);

    // 5 graceful diverging scarlet style arms crowned with plush velvety dark-crimson stigma pads!
    const tipPt = curve.getPointAt(0.985);
    const tipTan = curve.getTangentAt(0.985).normalize();
    sideA.set(1, 0, 0);
    sideB.crossVectors(tipTan, sideA).normalize();
    sideA.crossVectors(sideB, tipTan).normalize();
    const padMat = keep(new THREE.ShaderMaterial({
      vertexShader: LIT_VERTEX, uniforms: { uHeart: u.heart, uCol: { value: new THREE.Color(palette.body).lerp(new THREE.Color("#7d0514"), 0.55) } },
      fragmentShader: /* glsl */`
        ${COMMON}
        uniform float uHeart;
        uniform vec3 uCol;
        varying vec3 vWorld, vNormalW;
        void main() {
          vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vWorld);
          float rim = pow(clamp(1.0 - abs(dot(N, V)), 1e-4, 1.0), 2.0);
          float lit = max(dot(N, MOON_DIR), 0.0) * 0.65 + 0.45 + uHeart * 0.12;
          gl_FragColor = vec4(uCol * lit + vec3(1.0, 0.35, 0.45) * rim * 0.32, 1.0);
          ${OUT}
        }`,
    }));
    const padGeo = keep(new THREE.SphereGeometry(0.025, 10, 8));
    const branchGeo = keep(new THREE.CylinderGeometry(0.005, 0.0085, 0.11, 6, 1).translate(0, 0.055, 0));
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + 0.3;
      dir.copy(sideA).multiplyScalar(Math.cos(ang) * 0.58).addScaledVector(sideB, Math.sin(ang) * 0.58).addScaledVector(tipTan, 1.0).normalize();
      const branch = new THREE.Mesh(branchGeo, tubeMat);
      branch.position.copy(tipPt);
      branch.quaternion.setFromUnitVectors(upY, dir);
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.copy(tipPt).addScaledVector(dir, 0.118);
      pad.quaternion.setFromUnitVectors(upY, dir);
      pad.scale.set(1.12, 0.78, 1.12);
      columnGroup.add(branch, pad);
    }
    columnGroup.scale.set(0.45, 0.28, 0.45);
    inner.add(columnGroup);

    // Pair of sculpted dark-green serrated botanical gumamela leaves below the calyx on the stem
    if (!o.mini) {
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0);
      leafShape.bezierCurveTo(0.14, 0.08, 0.22, 0.26, 0.17, 0.44);
      leafShape.lineTo(0.19, 0.48);
      leafShape.lineTo(0.14, 0.55);
      leafShape.lineTo(0.15, 0.60);
      leafShape.quadraticCurveTo(0.08, 0.74, 0, 0.84);
      leafShape.quadraticCurveTo(-0.08, 0.74, -0.15, 0.60);
      leafShape.lineTo(-0.14, 0.55);
      leafShape.lineTo(-0.19, 0.48);
      leafShape.lineTo(-0.17, 0.44);
      leafShape.bezierCurveTo(-0.22, 0.26, -0.14, 0.08, 0, 0);
      const leafGeo = keep(new THREE.ShapeGeometry(leafShape, 8));
      // Subtle 3D botanical midrib V-fold & graceful arch along each leaf
      const lp = leafGeo.attributes.position;
      for (let i = 0; i < lp.count; i++) {
        const lx = lp.getX(i), ly = lp.getY(i);
        const lz = -ly * ly * 0.22 + Math.abs(lx) * 0.14;
        lp.setZ(i, lz);
      }
      lp.needsUpdate = true;
      leafGeo.computeVertexNormals();
      const leafMat = stalk.clone();
      leafMat.side = THREE.DoubleSide;
      keep(leafMat);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(side * 0.04, -0.22 - (side > 0 ? 0.06 : 0), -0.02);
        leaf.rotation.order = "YXZ";
        leaf.rotation.y = side * 1.15;
        leaf.rotation.x = 1.12;
        leaf.rotation.z = side * 0.24;
        leaf.scale.setScalar(0.86);
        inner.add(leaf);
      }
    }
  }
  // Authentic anemone / poppy eye: sculpted velvety midnight-indigo button dome + dense halo of dark-tipped stamens (tucked cleanly inside closed bud until petals part!).
  let anemoneGroup: THREE.Group | null = null;
  if (shape.center === "anemone") {
    anemoneGroup = new THREE.Group();
    const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(0.165, 22, 14)), keep(anemoneDomeMaterial(u)));
    dome.scale.set(1, 0.74, 1);
    dome.position.y = 0.095;
    anemoneGroup.add(dome);
    const ringCount = o.mini ? 18 : shape.stamens;
    const ringStamens = new THREE.InstancedMesh(geometries.stamen, keep(stamenMaterial(u, true, true)), ringCount);
    ringStamens.frustumCulled = false;
    const t = new THREE.Object3D(), rnd = random(11 + count);
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + rnd() * 0.08;
      const rad = 0.145 + (i % 2) * 0.036 + rnd() * 0.015;
      t.position.set(Math.cos(ang) * rad, 0.06, Math.sin(ang) * rad);
      t.rotation.set(0, 0, 0);
      t.rotateY(-ang);
      t.rotateZ(-(0.48 + (i % 2) * 0.24 + rnd() * 0.14));
      t.scale.set(1.15, 1.35 + rnd() * 0.35, 1.15);
      t.updateMatrix();
      ringStamens.setMatrixAt(i, t.matrix);
    }
    ringStamens.instanceMatrix.needsUpdate = true;
    anemoneGroup.add(ringStamens);
    anemoneGroup.scale.set(0.28, 0.28, 0.28);
    inner.add(anemoneGroup);
  }
  if (shape.center === "pod") {
    const pod = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.19, 0.1, 0.2, 28, 1)), keep(podMaterial(u)));
    pod.position.y = 0.11; inner.add(pod);
  }
  if (shape.center === "disc") {
    const disc = new THREE.Mesh(geometries.disc, keep(discMaterial(u, kind === "sunflower")));
    const r = kind === "sunflower" ? 0.5 : 0.28;
    disc.scale.set(r, r * 0.45, r); disc.position.y = 0.06; inner.add(disc);
  }
  const stamenCount = shape.center === "pod" ? (o.mini ? 44 : shape.stamens) : shape.center === "stamens" ? (o.mini ? Math.ceil(shape.stamens / 2) : shape.stamens) : 0;
  if (stamenCount) {
    const stamens = new THREE.InstancedMesh(geometries.stamen, keep(stamenMaterial(u, kind === "tulip" || kind === "lily")), stamenCount);
    stamens.frustumCulled = false;
    const t = new THREE.Object3D(), rnd = random(3 + count);
    const long = kind === "lily" || kind === "tulip";
    for (let i = 0; i < stamenCount; i++) {
      const ang = long ? (i / stamenCount) * Math.PI * 2 : i * 2.39996323, rad = long ? 0.04 : 0.17 + rnd() * 0.07;
      t.position.set(Math.cos(ang) * rad, long ? 0.05 : 0.2, Math.sin(ang) * rad);
      t.rotation.set(0, 0, 0); t.rotateY(-ang); t.rotateZ(-(long ? 0.25 + rnd() * 0.15 : 0.35 + rnd() * 0.5));
      t.scale.set(1, long ? 3.2 : 0.8 + rnd() * 0.5, 1);
      t.updateMatrix(); stamens.setMatrixAt(i, t.matrix);
    }
    stamens.instanceMatrix.needsUpdate = true;
    inner.add(stamens);
  }
  const glowScale = shape.center === "column" ? 0.32 : 1.5;
  const glow = new THREE.Mesh(geometries.glow, keep(heartGlowMaterial(u, glowScale * o.scale * S)));
  glow.position.y = shape.center === "column" ? 1.15 : 0.5; glow.frustumCulled = false; inner.add(glow);
  outer.traverse(x => { x.userData.noAO = true; });
  /** Where its light sits, in the pond's own space. */
  const heart = new THREE.Vector3(o.x, (shape.stand + shape.heart) * o.scale, o.z);
  return {
    object: outer, u, heart, shape, scale: o.scale,
    /** Sets how open it is (0 bud, 1 fully open) and its heartbeat. */
    pose(value: number, t: number, beatPhase: number) {
      const beat = (t / 1.3 + beatPhase) % 1;
      const thump = Math.exp(-(((beat - 0.1) / 0.055) ** 2)) + 0.6 * Math.exp(-(((beat - 0.32) / 0.07) ** 2));
      u.bloom.value = value;
      u.heart.value = 0.06 + 2.4 * smooth((value - 0.2) / 0.8);
      u.pulse.value = (0.3 + 0.7 * thump) * (1 - 0.9 * smooth(value * 1.4));
      // Calyx sepals clasp the closed bud tightly (0.24 rad), then peel gracefully down as the flower opens!
      if (sepals.length) {
        const sepOpen = smooth(value / 0.52);
        const sepAngle = 0.24 + sepOpen * 0.96;
        for (const s of sepals) s.rotation.x = sepAngle;
      }
      // Gumamela central stamen column rises gracefully out of the deep burgundy throat as the 5 petals unfurl!
      if (columnGroup) {
        const colGrow = smooth((value - 0.14) / 0.72);
        columnGroup.scale.set(0.45 + colGrow * 0.55, 0.28 + colGrow * 0.72, 0.45 + colGrow * 0.55);
      }
      // Anemone / poppy velvet eye & dark stamen ring stay tucked cleanly inside the closed bud until petals open!
      if (anemoneGroup) {
        const eyeGrow = smooth((value - 0.14) / 0.56);
        anemoneGroup.scale.setScalar(0.28 + eyeGrow * 0.72);
      }
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}

/* ---------- Fireflies ---------- */
// Positions and brightness are worked out on the CPU (64 points is nothing) and shared through uniforms, so the glow
// sprites, the modelled insects and the light they cast on the petals always agree.
type Fly = { home: THREE.Vector3; amp: THREE.Vector3; freq: THREE.Vector3; phase: THREE.Vector3; period: number; offset: number; bornAt: number; rise: number };

function buildFlies(perch: THREE.Vector3): Fly[] {
  const rnd = random(7), range = (a: number, b: number) => a + (b - a) * rnd();
  return Array.from({ length: FLIES }, (_, i) => {
    const hero = i < HEROES, ambient = i < AMBIENT_END;
    // Out to the sides and behind; never hanging right in front of the flower, between it and the viewer.
    let ang = range(0, Math.PI * 2);
    if (Math.sin(ang) > 0.55 && !hero) ang += Math.PI * 0.6;
    const rad = hero ? range(2.3, 3.4) : ambient ? range(3.4, 9.0) : range(2.2, 8.5);
    const home = new THREE.Vector3(Math.cos(ang) * rad, hero ? range(0.9, 2.4) : range(0.4, 3.8), Math.sin(ang) * rad);
    if (i === PERCHED) home.copy(perch);
    const reach = hero ? 0.45 : 0.9;
    return {
      home, amp: new THREE.Vector3(range(0.3, 1) * reach, range(0.2, 0.6) * reach, range(0.3, 1) * reach),
      freq: new THREE.Vector3(range(0.16, 0.42), range(0.2, 0.5), range(0.16, 0.42)),
      phase: new THREE.Vector3(range(0, 6.28), range(0, 6.28), range(0, 6.28)),
      period: range(3.4, 7.5), offset: rnd(), bornAt: ambient ? -1 : range(0.8, 5.5), rise: range(3.0, 5.5),
    };
  });
}

/** Where a fly is at time t, and how brightly it glows. sinceOpen < 0: the flower hasn't opened yet. */
function flyAt(fly: Fly, i: number, t: number, sinceOpen: number, heart: THREE.Vector3, out: THREE.Vector4) {
  const { home, amp, freq, phase } = fly;
  let x = home.x, y = home.y, z = home.z;
  if (i !== PERCHED) {
    x += amp.x * Math.sin(freq.x * t + phase.x) + 0.05 * Math.sin(freq.z * 3.3 * t + phase.y);
    y += amp.y * Math.sin(freq.y * t + phase.y) + 0.04 * Math.sin(freq.x * 4.1 * t + phase.z);
    z += amp.z * Math.sin(freq.z * t + phase.z) + 0.05 * Math.sin(freq.y * 2.9 * t + phase.x);
    y = Math.max(y, 0.12);
  }
  // The glow swells and fades like a slow breath: with this many lights, sharp flashes read as flicker.
  const c = (t / fly.period + fly.offset) % 1;
  const swell = c < 0.55 ? Math.sin((c / 0.55) * Math.PI) ** 2 : 0;
  let glow = 0.14 + 0.86 * swell;
  if (fly.bornAt >= 0) {
    // Born inside the flower: spiralling up out of its heart as it opens.
    const k = sinceOpen < 0 ? 0 : smooth((sinceOpen - fly.bornAt) / fly.rise);
    const swirl = phase.x + k * 7, ring = Math.sin(k * Math.PI) * 0.8;
    x = heart.x + (x - heart.x) * k + Math.cos(swirl) * ring;
    y = heart.y + (y - heart.y) * k + Math.sin(k * Math.PI) * 0.6;
    z = heart.z + (z - heart.z) * k + Math.sin(swirl) * ring;
    glow = (glow * smooth(k * 1.5 - 0.5) + 0.9 * Math.sin(Math.min(k * 1.4, 1) * Math.PI)) * smooth(k * 8);
  }
  return out.set(x, y, z, glow);
}

function flyGlowMaterial(shared: Shared, focus: U<number>) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uFlies: shared.flies, uFocus: focus, uScale: { value: S } },
    vertexShader: /* glsl */`
      uniform vec4 uFlies[${FLIES}];
      uniform float uFocus, uScale;
      varying vec2 vUv;
      varying float vGlow, vBlur;
      void main() {
        vec4 fly = uFlies[gl_InstanceID];
        vec4 centre = modelViewMatrix * vec4(fly.xyz, 1.0);
        // Out-of-focus flies swell into soft discs, the way a lens would draw them.
        float dist = length(centre.xyz) / uScale;
        float blur = clamp((abs(dist - uFocus) - 2.2) / uFocus * 1.5, 0.0, 1.0);
        vUv = uv; vGlow = fly.w; vBlur = blur;
        gl_Position = projectionMatrix * (centre + vec4(position.xy * mix(0.36, 0.52, blur) * uScale, 0.0, 0.0));
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec2 vUv;
      varying float vGlow, vBlur;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        // The core is a few pixels wide on purpose: a pin-point shimmers as it moves.
        float core = exp(-r * r * 150.0) * 3.2;
        float halo = 0.012 / (r * r + 0.012) * (1.0 - smoothstep(0.35, 1.0, r));
        vec3 sharp = vec3(1.0, 1.0, 0.72) * core + FLY_COL * halo * 0.9;
        vec3 soft = FLY_COL * (1.0 - smoothstep(0.22, 0.5, r)) * 0.26;
        gl_FragColor = vec4(mix(sharp, soft, smoothstep(0.12, 0.6, vBlur)) * vGlow, 1.0);
      }`,
  });
}

/** A small low-poly firefly: head, shield, lantern abdomen, feelers and two wings. aPart = (glows, isWing, wingSide). */
function fireflyGeometry() {
  const tag = (g: THREE.BufferGeometry, glow: number, wing: number, side: number) => {
    const n = g.getAttribute("position").count, data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) data.set([glow, wing, side], i * 3);
    g.setAttribute("aPart", new THREE.BufferAttribute(data, 3));
    return g;
  };
  const abdomen = tag(new THREE.SphereGeometry(0.2, 7, 5).scale(1, 0.85, 1.9), 1, 0, 0);
  const thorax = tag(new THREE.SphereGeometry(0.17, 6, 4).scale(1.05, 0.85, 1.2).translate(0, 0.02, 0.52), 0, 0, 0);
  const head = tag(new THREE.SphereGeometry(0.11, 6, 4).translate(0, -0.02, 0.76), 0, 0, 0);
  const feeler = (side: number) => tag(new THREE.CylinderGeometry(0.008, 0.012, 0.42, 3).translate(0, 0.21, 0).rotateX(1.05).rotateY(side * 0.45).translate(side * 0.04, 0.02, 0.82), 0, 0, 0);
  const wing = (side: number) => tag(new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2).scale(0.15, 1, 0.56).translate(side * 0.05, 0.16, 0.42 - 0.56), 0, 1, side);
  const parts = [abdomen, thorax, head, feeler(1), feeler(-1), wing(1), wing(-1)];
  const merged = mergeGeometries(parts.map(g => g.toNonIndexed()))!;
  parts.forEach(g => g.dispose());
  return merged.scale(HERO_SIZE, HERO_SIZE, HERO_SIZE);
}

function fireflyBodyMaterial(shared: Shared, headings: U<THREE.Vector4[]>) {
  const h = (n: number) => f(n * HERO_SIZE);
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFlies: shared.flies, uHeadings: headings, uTime: shared.time },
    vertexShader: /* glsl */`
      attribute vec3 aPart;
      uniform vec4 uFlies[${FLIES}];
      uniform vec4 uHeadings[${HEROES}];
      uniform float uTime;
      varying vec3 vN;
      varying float vLamp, vWing, vGlow;
      void main() {
        float idx = float(gl_InstanceID);
        float isWing = aPart.y, side = aPart.z;
        float flying = 1.0 - step(${f(PERCHED - 0.5)}, idx);
        // Wings spread out from the hinge on the shield, then beat.
        vec3 hinge = vec3(0.0, ${h(0.16)}, ${h(0.42)});
        vec3 rel = position - hinge;
        float spread = -side * mix(0.1, 1.15, flying);
        float beat = side * (sin(uTime * 14.0 + idx * 2.1) * 0.3 + 0.4) * flying;
        float sx = rel.x * cos(spread) + rel.z * sin(spread);
        float sz = rel.z * cos(spread) - rel.x * sin(spread);
        vec3 wingPos = hinge + vec3(sx * cos(beat) - rel.y * sin(beat), sx * sin(beat) + rel.y * cos(beat), sz);
        vec3 model = mix(position, wingPos, isWing);
        // Carried to its place, nose along its heading.
        vec4 state = uFlies[gl_InstanceID];
        vec3 fwd = normalize(uHeadings[gl_InstanceID].xyz);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
        vec3 up = cross(fwd, right);
        vec3 p = state.xyz + right * model.x + up * model.y + fwd * model.z;
        vN = normalize(mat3(modelMatrix) * (right * normal.x + up * normal.y + fwd * normal.z));
        vLamp = aPart.x; vWing = isWing; vGlow = state.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec3 vN;
      varying float vLamp, vWing, vGlow;
      void main() {
        vec3 lamp = FLY_COL * (vGlow * 3.2 + 0.3);
        vec3 shell = vec3(0.03, 0.028, 0.036) + MOON_COL * max(dot(normalize(vN), MOON_DIR), 0.0) * 0.1 + FLY_COL * vGlow * 0.07;
        vec3 membrane = vec3(0.3, 0.38, 0.5) * 0.14 + FLY_COL * vGlow * 0.05;
        gl_FragColor = vec4(mix(mix(shell, lamp, vLamp), membrane, vWing), 1.0);
        ${OUT}
      }`,
  });
}

/** Gold dust drifting up out of the open flower. Pure shader motion, no CPU work. */
function pollenMaterial(shared: Shared, heart: THREE.Vector3, scale: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.time, uHeart: shared.heart, uScale: { value: S } },
    vertexShader: /* glsl */`
      ${COMMON}
      uniform float uTime, uScale;
      varying vec2 vUv;
      varying float vFade, vShimmer;
      void main() {
        float idx = float(gl_InstanceID);
        float a = hash1(idx + 3.0), b = hash1(idx + 57.0), c = hash1(idx + 211.0);
        float life = fract(uTime * mix(0.035, 0.07, a) + b);
        float ang = b * 6.283 + life * 2.5 + uTime * 0.05;
        float rad = mix(0.15, 1.1, c) * (life * 0.9 + 0.25) * ${f(scale)};
        vec3 centre = ${v3(heart)} + vec3(cos(ang) * rad, life * ${f(1.7 * scale)} + sin(uTime * 0.7 + idx) * 0.05, sin(ang) * rad);
        vFade = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.55, 1.0, life));
        vShimmer = sin(uTime * 1.2 + idx * 12.9) * 0.2 + 0.8;
        vUv = uv;
        vec4 cv = modelViewMatrix * vec4(centre, 1.0);
        gl_Position = projectionMatrix * (cv + vec4(position.xy * mix(0.05, 0.085, c) * uScale, 0.0, 0.0));
      }`,
    fragmentShader: /* glsl */`
      uniform float uHeart;
      varying vec2 vUv;
      varying float vFade, vShimmer;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * exp(-r * r * 10.0) * vFade * vShimmer * uHeart * 0.8, 1.0);
      }`,
  });
}

/* ---------- Lily pads ---------- */
function padMaterial(shared: Shared) {
  return new THREE.ShaderMaterial({
    vertexShader: LIT_VERTEX,
    uniforms: { uFlies: shared.fliesWorld, uFlyScale: shared.flyScale, uHeartWorld: shared.heartWorld, uHeart: shared.heart },
    // Pads lie almost on the water: this keeps the two from fighting over the same pixels.
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${FLY_LIGHT}
      uniform vec3 uHeartWorld;
      uniform float uHeart;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vec2 q = (vUv - 0.5) * 2.0;
        float r = length(q);
        float ang = atan(q.y, q.x + 1e-5);
        // A softly scalloped rim, and the wedge every lily pad has.
        if (r > sin(ang * 9.0) * 0.025 + 0.96 || abs(ang) < smoothstep(0.04, 0.5, r) * 0.2) discard;
        vec3 V = normalize(cameraPosition - vWorld);
        float vein = pow(max(abs(cos(ang * 8.0)), 1e-4), 40.0) * smoothstep(0.1, 0.5, r);
        vec3 leaf = mix(vec3(0.003, 0.018, 0.009), vec3(0.008, 0.056, 0.023), r * 0.6 + vein * 0.5);
        float sheen = pow(clamp(dot(normalize(MOON_DIR + V), vec3(0.0, 1.0, 0.0)), 1e-4, 1.0), 90.0);
        vec3 toHeart = uHeartWorld - vWorld;
        vec3 heart = HEART_COL * uHeart * 0.7 / (dot(toHeart, toHeart) * uFlyScale * 0.5 + 1.0);
        vec3 light = vec3(0.02, 0.03, 0.05) + MOON_COL * MOON_DIR.y * 0.2 + heart + fireflyLight(vWorld, vec3(0.0, 1.0, 0.0));
        gl_FragColor = vec4(leaf * light + MOON_COL * sheen * 0.5, 1.0);
        ${OUT}
      }`,
  });
}

/* ---------- Water: a real planar reflection, gently disturbed ---------- */
const WaterShader = {
  name: "MoonPondWater",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, haze: { value: new THREE.Color() } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocal;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vLocal = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec3 haze;
    varying vec4 vUv;
    varying vec2 vLocal;
    void main() {
      vec2 p = vLocal;
      float r = length(p);
      vec2 away = p / max(r, 0.001);
      // Slow rings leaving the flower's stem, plus a restless surface.
      float rings = sin(r * 7.0 - time) * (0.012 / (r * 0.5 + 1.0));
      vec2 drift = vec2(sin(p.x * 2.3 + time * 0.35 + sin(p.y * 1.7)), cos(p.y * 2.1 - time * 0.3 + sin(p.x * 1.3))) * 0.004;
      vec2 ripple = vec2(sin(p.y * 11.0 + time * 0.9 + p.x * 3.0), sin(p.x * 13.0 - time * 0.7 + p.y * 4.0)) * 0.0014;
      vec2 uv = clamp(vUv.xy / max(vUv.w, 1e-4) + away * rings + drift + ripple, 0.004, 0.996);
      // Water softens what it reflects: read the mirror a little out of focus.
      vec3 reflection = texture2D(tDiffuse, uv).rgb * 0.28;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0471976;
        reflection += texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * 0.0034).rgb * 0.12;
      }
      vec3 col = reflection * vec3(0.66, 0.72, 0.82) * 0.55 + vec3(0.0022, 0.0042, 0.009);
      // Dissolving into the night, with no horizon line.
      col = mix(col, haze, smoothstep(9.0, 24.0, r));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/* ---------- Where the little flowers grow ---------- */
/**
 * One spot per photo, in the order they fill: beside the flower first, then behind it, then further out. Each is
 * [x, z, size] in the pond's units; the main flower stands at the middle and the viewer looks from +z.
 */
const SLOTS: [number, number, number][] = [
  [-4.3, -0.4, 0.46], [4.4, -0.7, 0.44], [-2.9, -3.9, 0.4], [3.1, -3.7, 0.42], [-5.9, -2.6, 0.38], [6.0, -2.9, 0.4],
  [-1.3, -6.0, 0.36], [1.6, -6.3, 0.38], [-5.7, 1.5, 0.44], [5.8, 1.2, 0.42], [-4.4, -6.3, 0.36], [4.6, -6.6, 0.36],
  [-7.7, -0.3, 0.38], [7.8, -0.6, 0.38], [0.2, -8.6, 0.34], [-3.0, -8.7, 0.34], [3.3, -9.0, 0.34], [-7.5, -4.9, 0.36],
  [7.7, -5.2, 0.36], [-6.5, -8.2, 0.32], [6.7, -8.4, 0.32], [-9.2, -2.8, 0.34], [9.3, -3.1, 0.34], [-1.6, -10.6, 0.32],
];
const CARD_HEIGHT = 0.66;
const cardY = (scale: number) => 1.72 * scale + 0.72;

function cardMaterial(photo: THREE.Texture | null, c: { appear: U<number>; open: U<number>; aspect: U<number>; has: U<number>; waterY: U<number> }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPhoto: { value: photo }, uAppear: c.appear, uOpen: c.open, uAspect: c.aspect, uHas: c.has, uWaterY: c.waterY },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uPhoto;
      uniform float uAppear, uOpen, uAspect, uHas, uWaterY;
      varying vec2 vUv;
      void main() {
        // Not in the water's mirror: photographs hang in the air, they don't float on it.
        if (cameraPosition.y < uWaterY) discard;
        // Worked in units of the plane's height, so the corners stay round at any proportion.
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec2 halfSize = vec2(uAspect, 1.0) * ${f(0.5 * CARD_FILL)};
        float corner = 0.016, mount = 0.011;
        vec2 q = abs(p) - halfSize + corner;
        float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
        float aa = max(fwidth(sd), 1e-4);
        float paperMask = 1.0 - smoothstep(-aa, aa, sd);
        float photoMask = 1.0 - smoothstep(-aa, aa, sd + mount);
        vec2 st = clamp(p / (halfSize - mount) * 0.5 + 0.5, 0.0, 1.0);
        vec3 picture = uHas > 0.5 ? texture2D(uPhoto, st).rgb : vec3(0.42, 0.2, 0.26);
        // At rest a touch dimmer, softly falling off toward its edges; looked at, simply the photograph.
        float resting = 1.0 - uOpen;
        float falloff = 1.0 - smoothstep(0.35, 1.25, length(p / halfSize)) * 0.3 * resting;
        vec3 print = picture * falloff * mix(0.7, 0.8, uOpen);
        vec3 paper = vec3(0.94, 0.89, 0.81) * mix(0.56, 0.72, uOpen);
        // A breath of warm light around the print, so it lifts off the night without a hard ring.
        float edge = 1.0 - smoothstep(0.02, ${f((1 - CARD_FILL) * 0.5)}, max(sd, 0.0));
        float halo = exp(-max(sd, 0.0) * 34.0) * edge;
        vec3 col = mix(vec3(1.0, 0.76, 0.58) * 0.75, mix(paper, print, photoMask), paperMask);
        gl_FragColor = vec4(col, max(paperMask, halo * mix(0.2, 0.32, uOpen)) * uAppear);
      }`,
  });
}

function threadMaterial(opacity: U<number>, waterY: U<number>) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uOpacity: opacity, uWaterY: waterY },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity, uWaterY;
      varying vec2 vUv;
      void main() {
        if (cameraPosition.y < uWaterY) discard;
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.6) * uOpacity * mix(0.32, 0.05, vUv.y), 1.0);
      }`,
  });
}

/* ---------- The pond ---------- */
export function moonPond(spec: FlowerSpec, dense: boolean): Arrangement {
  const group = new THREE.Group();
  const root = new THREE.Group(); // the pond's own units
  root.scale.setScalar(S);
  group.add(root);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  const shared: Shared = {
    time: { value: 0 },
    flies: { value: Array.from({ length: FLIES }, () => new THREE.Vector4(0, -10, 0, 0)) },
    fliesWorld: { value: Array.from({ length: HEROES }, () => new THREE.Vector4(0, -10, 0, 0)) },
    flyScale: { value: 1 / (S * S) },
    heartWorld: { value: new THREE.Vector3() },
    heart: { value: 0.06 },
  };
  const geometries: Geometries = {
    stamen: keep(new THREE.ConeGeometry(0.007, 0.22, 5, 1).translate(0, 0.11, 0)),
    glow: keep(new THREE.PlaneGeometry(1, 1)),
    disc: keep(new THREE.SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
  };

  /* The main flower, in the middle */
  const entry = spec.flowers[0];
  const kind = entry?.kind ?? "lotus";
  const color = colorFor(spec, kind, 0, entry);
  const shape = shapeFor(kind, entry?.form);
  const heroScale = 1.5 * shape.size;
  const hero = makeFlower(kind, paletteFor(color, spec.shade, kind), shared, geometries, { x: 0, z: 0, scale: heroScale, yaw: 0, mini: false, detail: dense ? 1 : 0, form: entry?.form });
  root.add(hero.object);
  const heroHeart = hero.heart;

  /* Water */
  const water = new Reflector(keep(new THREE.CircleGeometry(26, 72)), {
    textureWidth: coarse ? 384 : dense ? 768 : 512, textureHeight: coarse ? 384 : dense ? 768 : 512,
    clipBias: 0.003, multisample: 0, shader: WaterShader,
  });
  water.rotation.x = -Math.PI / 2;
  const waterUniforms = (water.material as THREE.ShaderMaterial).uniforms;
  waterUniforms.haze.value.copy(hazeOf(moonpondSky));
  root.add(water);

  /* Lily pads, clear of the flowers (and of the places the first little flowers will grow) */
  const reach = reachOf(shape) * heroScale;
  const rnd = random(21);
  const pads: { x: number; z: number; size: number; turn: number }[] = [{ x: Math.max(3.05, reach + 0.9), z: 1.1, size: 0.62, turn: 0.6 }];
  const clear = (x: number, z: number, size: number) => Math.hypot(x, z) > reach + 0.25 + size * 0.5
    && SLOTS.slice(0, 8).every(([sx, sz, s]) => Math.hypot(sx - x, sz - z) > 1.75 * s + size * 0.5);
  for (let guard = 0; pads.length < 14 && guard < 800; guard++) {
    const ang = rnd() * Math.PI * 2, rad = 3 + rnd() * 5.5;
    const pad = { x: Math.cos(ang) * rad, z: Math.sin(ang) * rad, size: 0.36 + rnd() * 0.5, turn: rnd() * 6.28 };
    if (pads.every(p => Math.hypot(p.x - pad.x, p.z - pad.z) > (p.size + pad.size) * 1.02) && clear(pad.x, pad.z, pad.size)) pads.push(pad);
  }
  const padMesh = new THREE.InstancedMesh(keep(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)), keep(padMaterial(shared)), pads.length);
  const place = new THREE.Object3D();
  pads.forEach((pad, i) => {
    place.position.set(pad.x, PAD_Y, pad.z); place.rotation.set(0, pad.turn, 0); place.scale.setScalar(pad.size); place.updateMatrix();
    padMesh.setMatrixAt(i, place.matrix);
  });
  padMesh.frustumCulled = false;
  root.add(padMesh);

  /* Fireflies and pollen */
  const perch = new THREE.Vector3(pads[0].x - 0.12, PAD_Y + 0.036, pads[0].z + 0.1);
  const flies = buildFlies(perch);
  const headings = { value: Array.from({ length: HEROES }, () => new THREE.Vector4(0, 0, 1, 0)) };
  const focus = { value: 8 };
  const flyBodies = new THREE.InstancedMesh(keep(fireflyGeometry()), keep(fireflyBodyMaterial(shared, headings)), HEROES);
  const flyGlow = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(flyGlowMaterial(shared, focus)), FLIES);
  const pollen = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(pollenMaterial(shared, heroHeart, heroScale)), POLLEN);
  for (const m of [flyBodies, flyGlow, pollen]) { m.frustumCulled = false; root.add(m); }
  flyGlow.renderOrder = 5; pollen.renderOrder = 4;
  root.traverse(x => { x.userData.noAO = true; });

  /* The opening: one clock for the whole pond. The main flower leads; the little ones follow. */
  const state = { clock: 0, running: false, folding: false, reopenAt: -1, speed: 1, openedAt: -1, last: -1, born: performance.now() / 1000 };
  const nowSeconds = () => performance.now() / 1000;
  const begin = () => { state.running = true; state.folding = false; state.openedAt = nowSeconds(); };

  /** The little flowers and their photos, when the gift has photos (set up by memories()). */
  let little: { update(t: number, clock: number, dt: number, camera?: THREE.Camera): void } | null = null;
  const tmp = { ahead: new THREE.Vector4(), dir: new THREE.Vector3(), world: new THREE.Vector3(), scale: new THREE.Vector3(), turn: new THREE.Quaternion() };

  const step = (camera?: THREE.Camera) => {
    const now = nowSeconds(), t = now - state.born;
    const dt = state.last < 0 ? 0 : Math.min(now - state.last, 0.1);
    state.last = now;
    if (state.reopenAt > 0 && now >= state.reopenAt) { state.reopenAt = -1; begin(); }
    if (state.folding) {
      state.clock = Math.max(state.clock - (dt * TIMELINE) / CLOSE_SECONDS, 0);
      if (state.clock <= 0) { state.folding = false; state.running = false; state.openedAt = -1; state.reopenAt = now + 0.9; }
    } else if (state.running) state.clock = Math.min(state.clock + dt * state.speed, TIMELINE);
    shared.time.value = t;
    waterUniforms.time.value = t;

    const k = Math.min(Math.max(state.clock / OPEN_SECONDS, 0), 1);
    hero.pose(0.5 - 0.5 * Math.cos(Math.PI * k), t, 0);
    shared.heart.value = hero.u.heart.value;

    // World placement, for the light the fireflies and the flower cast across everything.
    root.updateWorldMatrix(true, false);
    root.matrixWorld.decompose(tmp.world, tmp.turn, tmp.scale);
    const s = tmp.scale.x;
    shared.flyScale.value = 1 / Math.max(1e-6, s * s);
    shared.heartWorld.value.copy(heroHeart).applyMatrix4(root.matrixWorld);
    if (camera) focus.value = camera.position.distanceTo(shared.heartWorld.value) / Math.max(1e-6, s);

    const sinceOpen = state.openedAt < 0 ? -1 : (now - state.openedAt) * state.speed;
    const all = shared.flies.value;
    for (let i = 0; i < FLIES; i++) flyAt(flies[i], i, t, sinceOpen, heroHeart, all[i]);
    // Insects face the way they fly; the turn is eased, so they never snap round.
    for (let i = 0; i < HEROES; i++) {
      const here = all[i], heading = headings.value[i];
      shared.fliesWorld.value[i].set(here.x, here.y, here.z, 1).applyMatrix4(root.matrixWorld).setW(here.w);
      if (i === PERCHED) { heading.set(0.8, 0, -0.6, 0); continue; }
      flyAt(flies[i], i, t + 0.08, sinceOpen, heroHeart, tmp.ahead);
      tmp.dir.set(tmp.ahead.x - here.x, tmp.ahead.y - here.y, tmp.ahead.z - here.z);
      if (tmp.dir.lengthSq() < 1e-10) continue;
      tmp.dir.normalize(); tmp.dir.y = THREE.MathUtils.clamp(tmp.dir.y, -0.5, 0.5);
      heading.x += (tmp.dir.x - heading.x) * 0.12; heading.y += (tmp.dir.y - heading.y) * 0.12; heading.z += (tmp.dir.z - heading.z) * 0.12;
    }
    little?.update(t, state.clock, dt, camera);
  };

  /* Framing: the flower and the pond around it; photos widen it (memories() reports their reach). */
  const R = (reach + 0.35) * S;
  const top = (shape.stand + Math.max(shape.len[0] * 1.2, 0.9) + 0.45) * heroScale * S;
  const tone = toneFor(color, spec.shade, kind);

  /**
   * The little flowers, one for each photo, each holding its photo over it on a thread of light. They grow in the
   * kinds and colors the prompt names (taking turns), in softer and deeper shades so no two neighbours match.
   */
  const memories = (photos: ShownPhoto[], narrow = false): CollageScene => {
    const object = new THREE.Group();
    root.add(object);
    const own: { dispose(): void }[] = [];
    const mine = <T extends { dispose(): void }>(x: T) => { own.push(x); return x; };
    let alive = true;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const waterY = { value: 0 };
    const cardGeometry = mine(new THREE.PlaneGeometry(1, 1));
    const threadGeometry = mine(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5, 1, true).translate(0, 0.5, 0));
    let hovered: number | null = null;
    const used = photos.slice(0, SLOTS.length);
    // On a tall, narrow screen the little flowers gather in close and further back, so they rise above the main flower
    // in the picture instead of stretching it wide (and small).
    const spots = SLOTS.slice(0, used.length).map(([x0, z0, scale]) => {
      if (!narrow) return [x0, z0, scale] as const;
      const x = x0 * 0.45;
      let z = z0 * 1.25 - 1.2;
      while (Math.hypot(x, z) < reach + 1.9 * scale) z -= 0.3;
      return [x, z, scale] as const;
    });
    const cards = used.map((photo, i) => {
      const [x, z, scale] = spots[i];
      const named = spec.flowers[(i + 1) % spec.flowers.length] ?? entry;
      const k = named?.kind ?? kind;
      const c = colorFor(spec, k, i + 1, named);
      const flower = makeFlower(k, paletteFor(c, spec.shade, k, spec.flowers.length > 1 ? i % 2 : [1, 0, 2][i % 3]), shared, geometries, { x, z, scale, yaw: Math.atan2(z, x) * 0.7 + i, mini: true, detail: 0, form: named?.form });
      mine(flower);
      object.add(flower.object);
      const u = { appear: { value: 0 }, open: { value: 0 }, aspect: { value: THREE.MathUtils.clamp(photo.ratio || 1, 0.5, 2) }, has: { value: 0 }, waterY };
      const material = mine(cardMaterial(null, u));
      const mesh = new THREE.Mesh(cardGeometry, material);
      mesh.visible = false; mesh.frustumCulled = false; mesh.userData.photo = i; mesh.userData.noAO = true;
      const opacity = { value: 0 };
      const thread = new THREE.Mesh(threadGeometry, mine(threadMaterial(opacity, waterY)));
      thread.visible = false; thread.userData.noAO = true;
      object.add(thread, mesh);
      // The photo, or its backup address if the first fails; a soft blush card if neither loads.
      const load = (url: string, fallback?: string) => {
        const failed = () => { if (alive && fallback) load(fallback); };
        try {
          loader.load(url, texture => {
            if (!alive) { texture.dispose(); return; }
            mine(texture);
            texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
            const image = texture.image as { width: number; height: number };
            u.aspect.value = THREE.MathUtils.clamp(image.width / Math.max(1, image.height), 0.5, 2);
            material.uniforms.uPhoto.value = texture; u.has.value = 1;
          }, undefined, failed);
        } catch { failed(); }
      };
      load(photo.url, photo.backup);
      // Behind the main flower on a narrow screen, the photos float higher, clear above it.
      const restY = cardY(scale) + (narrow ? 1.35 + (i % 2) * 0.35 : 0);
      return { flower, mesh, thread, opacity, u, amount: 0, x, z, scale, restY, delay: delayOf(i), phase: i * 0.37 };
    });
    // Their reach, for framing: out to each little flower, and up to each photo (a far one shows higher on screen).
    const frame = {
      minX: Math.min(-R, ...cards.map(c => (c.x - reachOf(c.flower.shape) * c.scale) * S)),
      maxX: Math.max(R, ...cards.map(c => (c.x + reachOf(c.flower.shape) * c.scale) * S)),
      top: Math.max(top, ...cards.map(c => (c.restY + CARD_HEIGHT * 0.7 + Math.max(0, -c.z) * Math.tan(PITCH) * 1.2) * S)),
      front: Math.max(R * 0.6, ...cards.map(c => (c.z + 1) * S)),
    };
    const q = new THREE.Quaternion(), parent = new THREE.Quaternion(), sway = new THREE.Quaternion(), euler = new THREE.Euler();
    let shown = true;
    little = {
      update(t, clock, dt, camera) {
        object.updateWorldMatrix(true, false);
        object.getWorldQuaternion(parent).invert();
        waterY.value = object.matrixWorld.elements[13];
        cards.forEach((c, i) => {
          const kk = Math.min(Math.max((clock - c.delay) / OPEN_SECONDS, 0), 1);
          const value = 0.5 - 0.5 * Math.cos(Math.PI * kk);
          c.flower.pose(value, t, c.phase);
          const appear = shown ? smooth((value - 0.7) / 0.3) : 0;
          const wanted = hovered === i && appear > 0.6 ? 1 : 0;
          c.amount += (wanted - c.amount) * (1 - Math.exp(-dt * (wanted ? 5 : 4)));
          const look = smooth(c.amount);
          // Released from the flower's heart as it opens, then floating over it; looked at, it lifts and grows.
          const heartY = c.flower.heart.y, restY = c.restY;
          const bob = Math.sin(t * 0.6 + i * 1.7) * 0.06;
          const y = heartY + (restY - heartY) * appear + bob + look * 0.25;
          const height = CARD_HEIGHT * (0.55 + 0.45 * appear) * (1 + look * 0.55);
          c.mesh.position.set(c.x, y, c.z);
          c.mesh.scale.set((height * c.u.aspect.value) / CARD_FILL, height / CARD_FILL, 1);
          // Facing the viewer, but never rigidly: a slow turn and tilt, as if hung in still air. It unfurls with a
          // quarter-turn as it first appears, and straightens when looked at.
          const loose = 1 - look;
          euler.set(Math.sin(t * 0.37 + i * 1.1) * 0.07 * loose, Math.sin(t * 0.5 + i * 2.1) * 0.24 * loose + (1 - appear) * 1.2, Math.sin(t * 0.43 + i * 1.3) * 0.045 * loose);
          if (camera) c.mesh.quaternion.copy(parent).multiply(q.copy(camera.quaternion)).multiply(sway.setFromEuler(euler));
          c.mesh.visible = appear > 0.01;
          c.mesh.renderOrder = look > 0.02 ? 30 : 10;
          c.u.appear.value = appear; c.u.open.value = look;
          const bottom = y - height * 0.5;
          c.thread.position.set(c.x, heartY, c.z);
          c.thread.scale.set(1, Math.max(bottom - heartY, 0.001), 1);
          c.thread.visible = c.mesh.visible;
          c.opacity.value = appear * (1 - look);
        });
      },
    };
    const ray = new THREE.Raycaster();
    return {
      object, width: frame.maxX - frame.minX, height: frame.top, frame,
      update(t, _time, camera) {
        shown = t >= 0;
        if (!motionless) return;
        // Without motion (and nothing to animate it) everything is laid out once, fully open.
        little?.update(nowSeconds() - state.born, state.clock, 1, camera);
      },
      pick(r) {
        ray.ray.copy(r.ray); ray.camera = r.camera;
        const hit = ray.intersectObjects(cards.filter(c => c.mesh.visible && c.u.appear.value > 0.6).map(c => c.mesh), false)[0];
        return hit ? (hit.object.userData.photo as number) : null;
      },
      hover(index) { hovered = index; },
      dispose() {
        alive = false;
        little = null;
        object.removeFromParent();
        for (const d of own) d.dispose();
      },
    };
  };
  let motionless = false;

  return {
    group, base: 0, floats: false, pedestal: false,
    view: { above: top * 0.4, distance: 6.4, elevation: 1.1, radius: R },
    frame: { top, minX: -R, maxX: R, front: R * 0.6 },
    // Above the water, looking a little down into the open flower, with the pond shining around it.
    pitch: PITCH,
    noAO: true,
    glow: { strength: 0.6, radius: 0.55, threshold: 0.82 },
    blooms: [], accent: tone,
    water: { y: 0, radius: 6, x: 0, z: 0 },
    spots: pads.slice(1).map(p => new THREE.Vector3(p.x * S, PAD_Y * S + 0.005, p.z * S)),
    top: new THREE.Vector3(0, top, 0),
    animate(_t, camera) { step(camera); },
    bloom: {
      open(fast) { if (state.running || state.folding) return; state.speed = fast ? 1.5 : 1; begin(); },
      waiting: () => !state.running && !state.folding && state.reopenAt < 0,
      replay() { if (state.running) state.folding = true; },
      settle() { motionless = true; state.clock = TIMELINE; state.running = true; state.openedAt = nowSeconds() - 60; step(); },
    },
    memories,
  };
}
