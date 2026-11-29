// Procedural flora: petals, rose heads, leaves, ribbons and the canvas textures that dress them.
// Everything is generated at runtime, so there are no image assets to download.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Tone } from "@/lib/flower-spec";

export function random(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- Canvas textures ---------- */

export function paint(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function veins(g: CanvasRenderingContext2D, s: number, rnd: () => number, count: number, style: string, width: number) {
  g.strokeStyle = style;
  for (let k = 0; k < count; k++) {
    const spread = k / (count - 1);
    g.lineWidth = width * (0.5 + rnd());
    g.beginPath();
    g.moveTo(s * (0.5 + (rnd() - 0.5) * 0.08), s);
    g.quadraticCurveTo(s * (0.5 + (spread - 0.5) * 0.55), s * 0.55, s * (spread + (rnd() - 0.5) * 0.06), -4);
    g.stroke();
  }
}

/** Velvet petal: pale throat, saturated body, tinted edge, fine veins radiating from the base. */
export function petalTexture(tone: Tone) {
  const rnd = random(7);
  return paint(512, (g, s) => {
    const length = g.createLinearGradient(0, s, 0, 0);
    length.addColorStop(0, tone.base); length.addColorStop(0.3, tone.body);
    length.addColorStop(0.72, tone.body); length.addColorStop(1, tone.edge);
    g.fillStyle = length; g.fillRect(0, 0, s, s);
    const sides = g.createLinearGradient(0, 0, s, 0);
    sides.addColorStop(0, tone.edge + "99"); sides.addColorStop(0.2, tone.edge + "00");
    sides.addColorStop(0.8, tone.edge + "00"); sides.addColorStop(1, tone.edge + "99");
    g.fillStyle = sides; g.fillRect(0, 0, s, s);
    veins(g, s, rnd, 70, tone.vein + "26", 1.3);
    veins(g, s, rnd, 30, "#ffffff14", 0.8); // pale highlights between veins give the satin look
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() > 0.5 ? "#ffffff0d" : "#0000000b";
      g.fillRect(rnd() * s, rnd() * s, 1.4, 1.4);
    }
  });
}

/** Shared grayscale relief for petal veins. */
export function petalRelief() {
  const rnd = random(11);
  return paint(256, (g, s) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, s, s);
    veins(g, s, rnd, 46, "#b4b4b455", 1.2);
  }, false);
}

export function leafTexture() {
  const rnd = random(3);
  return paint(256, (g, s) => {
    const body = g.createLinearGradient(0, 0, s, 0);
    body.addColorStop(0, "#386328"); body.addColorStop(0.5, "#548a36"); body.addColorStop(1, "#386328");
    g.fillStyle = body; g.fillRect(0, 0, s, s);
    const lengthTone = g.createLinearGradient(0, s, 0, 0);
    lengthTone.addColorStop(0, "#1d381433"); lengthTone.addColorStop(0.55, "#7ab34400"); lengthTone.addColorStop(1, "#9ed15824");
    g.fillStyle = lengthTone; g.fillRect(0, 0, s, s);
    g.strokeStyle = "#a6cf6eaa"; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(s / 2, s); g.lineTo(s / 2, 0); g.stroke();
    g.strokeStyle = "#94bf5e5c"; g.lineWidth = 1.5;
    for (let y = s * 0.92; y > s * 0.06; y -= s * 0.085) {
      for (const dir of [-1, 1]) {
        g.beginPath(); g.moveTo(s / 2, y);
        g.quadraticCurveTo(s / 2 + dir * s * 0.22, y - s * 0.05, s / 2 + dir * s * 0.48, y - s * 0.16); g.stroke();
      }
    }
    for (let i = 0; i < 1800; i++) { g.fillStyle = rnd() > 0.5 ? "#ffffff0e" : "#00000010"; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
  });
}

/**
 * A living green stem's skin, for tubes whose texture runs lengthwise (u along the stem, v around it): fine ridges and
 * vascular lines running the stem's length in lighter and darker greens, a paler stripe where the light catches the
 * ridge, and faint elongated flecks, so a stem reads as plant, not plastic. Stretching it along a long stem only
 * stretches the lines, which run that way anyway.
 */
export function stemTexture() {
  const rnd = random(11);
  return paint(256, (g, s) => {
    const around = g.createLinearGradient(0, 0, 0, s);
    around.addColorStop(0, "#3d6b30"); around.addColorStop(0.3, "#5a8f42"); around.addColorStop(0.5, "#6a9e4c"); around.addColorStop(0.72, "#4c7f39"); around.addColorStop(1, "#3d6b30");
    g.fillStyle = around; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) {
      const y = rnd() * s, light = rnd() > 0.45;
      g.fillStyle = light ? `rgba(170, 210, 120, ${0.12 + rnd() * 0.2})` : `rgba(20, 50, 15, ${0.12 + rnd() * 0.22})`;
      g.fillRect(0, y, s, 0.6 + rnd() * 2.2);
    }
    for (let i = 0; i < 220; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(255, 255, 220, 0.07)" : "rgba(0, 30, 0, 0.09)";
      g.fillRect(rnd() * s, rnd() * s, 12 + rnd() * 60, 1 + rnd() * 1.5);
    }
  });
}
/** The stem's ridges as a bump map: the same lengthwise lines in grey. */
export function stemRelief() {
  const rnd = random(11);
  return paint(256, (g, s) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = rnd() > 0.45 ? `rgba(255, 255, 255, ${0.25 + rnd() * 0.3})` : `rgba(0, 0, 0, ${0.25 + rnd() * 0.3})`;
      g.fillRect(0, rnd() * s, s, 0.6 + rnd() * 2.2);
    }
  }, false);
}

/** Tissue paper: soft fibres and crinkle shading, tinted by the material color. */
export function paperTexture() {
  const rnd = random(5);
  return paint(512, (g, s) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const x = rnd() * s, y = rnd() * s, r = 40 + rnd() * 120;
      const blot = g.createRadialGradient(x, y, 0, x, y, r);
      blot.addColorStop(0, rnd() > 0.5 ? "#00000010" : "#ffffff00"); blot.addColorStop(1, "#ffffff00");
      g.fillStyle = blot; g.fillRect(0, 0, s, s);
    }
    g.lineWidth = 0.7;
    for (let i = 0; i < 2200; i++) {
      const x = rnd() * s, y = rnd() * s, a = rnd() * Math.PI, l = 3 + rnd() * 10;
      g.strokeStyle = rnd() > 0.5 ? "#0000000d" : "#ffffff22";
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
}

/** The fibres and soft blotches of real paper, painted over a print so it reads as printed paper, not plastic. */
function paperGrain(g: CanvasRenderingContext2D, s: number, rnd: () => number) {
  for (let i = 0; i < 30; i++) {
    const x = rnd() * s, y = rnd() * s, r = 40 + rnd() * 110;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, rnd() > 0.5 ? "#0000000b" : "#ffffff10"); blot.addColorStop(1, "#ffffff00");
    g.fillStyle = blot; g.fillRect(0, 0, s, s);
  }
  g.lineWidth = 0.7;
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * s, y = rnd() * s, a = rnd() * Math.PI, l = 3 + rnd() * 9;
    g.strokeStyle = rnd() > 0.5 ? "#0000000a" : "#ffffff1c";
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}

/** A color with an alpha, for painting translucent ink: "#c2185b" at 0.5 is "rgba(194,24,91,0.5)". */
function inkAlpha(hex: string, alpha: number) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
}
const shadeOf = (hex: string, by: number) => `#${new THREE.Color(hex).lerp(new THREE.Color(by < 0 ? "#120a0c" : "#ffffff"), Math.abs(by)).getHexString()}`;

export type Print = "gingham" | "plaid" | "polka" | "stripe";
/**
 * Printed wrapping paper, one seamless tile, as florists' papers are printed:
 *  - gingham: woven checks of `ink` on `ground` (white), the crossings full color, single bands half;
 *  - plaid: a tartan on an `ink` ground, darker crossing bands and thin `accent` (or white) lines;
 *  - polka: `accent` (or white) dots, staggered, on an `ink` paper;
 *  - stripe: `ink` stripes, with a fine `accent` pinstripe when given, on `ground`.
 * Painted with the paper's own grain on top, so it never looks like a flat sticker.
 */
export function printTexture(print: Print, ink: string, ground = "#fbfaf6", accent?: string) {
  const rnd = random(print.length * 7 + 3);
  const texture = paint(512, (g, s) => {
    if (print === "gingham") {
      const n = 8, cell = s / n;
      g.fillStyle = ground; g.fillRect(0, 0, s, s);
      g.fillStyle = inkAlpha(ink, 0.5);
      for (let i = 0; i < n; i += 2) { g.fillRect(i * cell, 0, cell, s); g.fillRect(0, i * cell, s, cell); }
      // The weave: fine threads across each band, so the checks read as cloth-printed paper.
      g.lineWidth = 1;
      for (let i = 0; i < s; i += 3) {
        g.strokeStyle = i % 6 ? "#ffffff14" : "#0000000c";
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
      }
    } else if (print === "plaid") {
      const n = 4, cell = s / n, dark = shadeOf(ink, -0.45), line = accent ?? "#fbf6ea";
      g.fillStyle = ink; g.fillRect(0, 0, s, s);
      g.fillStyle = inkAlpha(dark, 0.55);
      for (let i = 0; i < n; i++) { g.fillRect(i * cell + cell * 0.08, 0, cell * 0.42, s); g.fillRect(0, i * cell + cell * 0.08, s, cell * 0.42); }
      g.fillStyle = inkAlpha(shadeOf(ink, -0.7), 0.5);
      for (let i = 0; i < n; i++) { g.fillRect(i * cell + cell * 0.22, 0, cell * 0.12, s); g.fillRect(0, i * cell + cell * 0.22, s, cell * 0.12); }
      g.fillStyle = inkAlpha(line, 0.75);
      for (let i = 0; i < n; i++) { g.fillRect(i * cell + cell * 0.72, 0, cell * 0.035, s); g.fillRect(0, i * cell + cell * 0.72, s, cell * 0.035); }
      g.lineWidth = 1;
      for (let i = 0; i < s * 2; i += 4) { g.strokeStyle = "#ffffff0d"; g.beginPath(); g.moveTo(i, 0); g.lineTo(i - s, s); g.stroke(); }
    } else if (print === "polka") {
      const n = 6, cell = s / n, r = cell * 0.17, dot = accent ?? "#fffdf8";
      g.fillStyle = ink; g.fillRect(0, 0, s, s);
      g.fillStyle = dot;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + (j % 2) * 0.5 + 0.25) * cell, y = (j + 0.5) * cell;
        for (const dx of [-s, 0, s]) { g.beginPath(); g.arc(x + dx, y, r, 0, Math.PI * 2); g.fill(); }
      }
    } else {
      // Stripes run along the sheet (across u), as a striped florist's sleeve does.
      const n = 6, cell = s / n;
      g.fillStyle = ground; g.fillRect(0, 0, s, s);
      g.fillStyle = ink;
      for (let i = 0; i < n; i++) g.fillRect(i * cell, 0, cell * 0.46, s);
      if (accent) { g.fillStyle = accent; for (let i = 0; i < n; i++) g.fillRect(i * cell + cell * 0.66, 0, cell * 0.07, s); }
    }
    paperGrain(g, s, rnd);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Crumpled cellophane's creases, as a bump map: long straight folds criss-crossing, catching the light as it turns. */
export function crinkleTexture() {
  const rnd = random(41);
  const texture = paint(512, (g, s) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s, y = rnd() * s, a = rnd() * Math.PI, l = 60 + rnd() * 220, w = 1 + rnd() * 2.5;
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
      g.lineWidth = w;
      g.strokeStyle = rnd() > 0.5 ? "#ffffff38" : "#00000030";
      for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { g.beginPath(); g.moveTo(x - dx / 2 + ox, y - dy / 2 + oy); g.lineTo(x + dx / 2 + ox, y + dy / 2 + oy); g.stroke(); }
    }
  }, false);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * Twisted cord: diagonal plies running along it (u along it, v around it), light and dark, a few stray fibres. Painted
 * in greys, so the material's color dyes it: natural jute, or the color asked for ("red twine").
 */
export function twineTexture() {
  const rnd = random(23);
  const texture = paint(256, (g, s) => {
    g.fillStyle = "#ececec"; g.fillRect(0, 0, s, s);
    for (let i = -s; i < s * 2; i += 16) {
      g.lineWidth = 7; g.strokeStyle = "#00000030";
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s * 0.5, s); g.stroke();
      g.lineWidth = 2; g.strokeStyle = "#ffffff50";
      g.beginPath(); g.moveTo(i + 6, 0); g.lineTo(i + 6 + s * 0.5, s); g.stroke();
    }
    g.lineWidth = 0.8;
    for (let i = 0; i < 300; i++) {
      const x = rnd() * s, y = rnd() * s;
      g.strokeStyle = rnd() > 0.5 ? "#00000038" : "#ffffff40";
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2 + rnd() * 6, y + (rnd() - 0.5) * 4); g.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Pale stone with blue-grey veining for the pedestal. */
export function marbleTexture() {
  const rnd = random(19);
  return paint(1024, (g, s) => {
    g.fillStyle = "#f3f5f9"; g.fillRect(0, 0, s, s);
    for (let v = 0; v < 9; v++) {
      let x = rnd() * s, y = 0;
      g.strokeStyle = `rgba(110,130,165,${0.06 + rnd() * 0.12})`;
      g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath(); g.moveTo(x, y);
      while (y < s) { x += (rnd() - 0.45) * 26; y += 6 + rnd() * 10; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 6000; i++) { g.fillStyle = rnd() > 0.5 ? "#ffffff30" : "#5a6f9010"; g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5); }
  });
}

export function softDisc(inner: string, outer: string) {
  return paint(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, inner); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
}

/* ---------- Geometry ---------- */

type PetalShape = {
  width: number; length: number;
  cup: number;     // radius the petal wraps around; small = tightly wrapped bud petal
  curl: number;    // tip bends toward the center
  reflex: number;  // tip bends away from the center
  roll: number;    // upper edges roll outward, the classic rose silhouette
  seed: number; shade: number; ripple?: number;
  tip?: number;       // 0 = rounded rose petal, 1 = pointed lotus or lily petal
  baseWidth?: number; // how wide the petal stays at its base; strap-like rays sit near 0.6
  twist?: number;     // radians of twist along the length, as sunflower and daisy rays have
  frill?: number;     // notches the rounded top edge into soft scallops, as a peony's petals are
};

/** A petal grows up +y from its base, wraps toward -z (the flower's center) and faces +z. */
export function petalGeometry(o: PetalShape, su = 12, sv = 16) {
  const pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const ripple = o.ripple ?? 0.018;
  for (let j = 0; j <= sv; j++) {
    const v = j / sv, top = smooth(0.55, 1, v);
    for (let i = 0; i <= su; i++) {
      const u = i / su, s = u * 2 - 1, edge = Math.abs(s);
      const tip = o.tip ?? 0, base = o.baseWidth ?? 0.26;
      const half = o.width * 0.5 * (base + (1 - base) * Math.pow(Math.sin(v * Math.PI * 0.8), 0.85)) * (1 - 0.94 * tip * Math.pow(smooth(0.4, 1, v), 1.3));
      const x = s * half * (1 - 0.25 * o.roll * top * edge * edge);
      let y = o.length * v * (1 - 0.15 * s * s * top * (1 - tip)) - (1 - tip) * o.length * 0.04 * Math.exp(-((s / 0.2) ** 2)) * smooth(0.85, 1, v);
      if (o.frill) y -= o.frill * o.length * top * top * (0.5 + 0.5 * Math.sin(u * Math.PI * 5 + o.seed * 3));
      const theta = x / o.cup;
      let z = -o.cup * (1 - Math.cos(theta));
      z += -o.curl * o.length * v * v + o.reflex * o.length * top * top;
      z += o.roll * o.length * 0.35 * top * Math.pow(edge, 2.4);
      z += ripple * o.length * Math.sin(u * 9 + o.seed) * Math.sin(v * 6 + o.seed * 1.7) * v;
      let px = o.cup * Math.sin(theta);
      if (o.twist) { const a = o.twist * v, c = Math.cos(a), sn = Math.sin(a); const tx = px * c - z * sn; z = px * sn + z * c; px = tx; }
      pos.push(px, y, z);
      uv.push(u, v);
      const light = (0.6 + 0.4 * smooth(0, 0.6, v)) * o.shade;
      color.push(light, light, light);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A full rose head: petals laid on a golden-angle spiral, from a tight bud to open, reflexed outer petals.
 *  A peony uses the same spiral with many more, rounder, ruffled petals in a globe. */
/**
 * A rose (or peony) head facing +y. `maxTilt` caps how far the outer petals lean out (radians from upright): a rose seen
 * side-on on its own stem needs it, or its outer petals fold past flat and hang like a wilting rose.
 */
export function roseHeadGeometry(openness: number, seed: number, peony = false, maxTilt = Infinity) {
  const rnd = random(seed);
  const count = peony ? Math.round(38 + openness * 14) : Math.round(17 + openness * 13);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), size = 0.38 + 0.82 * Math.pow(t, 0.85);
    const petal = petalGeometry(peony ? {
      width: 0.5 * size, length: 0.44 * size, cup: 0.12 + 0.5 * t,
      curl: 0.32 * Math.pow(1 - t, 1.2), reflex: 0.18 * Math.pow(t, 2) * openness, roll: 0.08,
      seed: rnd() * 10, shade: 0.74 + 0.26 * t, ripple: 0.06,
    } : {
      width: 0.44 * size, length: 0.5 * size, cup: 0.085 + 0.46 * t,
      curl: 0.55 * Math.pow(1 - t, 1.4) * (1 - 0.35 * openness),
      reflex: 0.55 * Math.pow(t, 2.2) * openness,
      roll: 0.15 + 0.65 * t * openness,
      seed: rnd() * 10, shade: 0.72 + 0.28 * t,
    });
    const raw = peony ? (0.12 + 1.05 * Math.pow(t, 1.25)) * (0.7 + 0.35 * openness) : (0.05 + 1.35 * Math.pow(t, 1.6)) * (0.45 + 0.7 * openness);
    // Eased toward the cap rather than clipped, so the inner petals keep their spiral and only the outer ones gather in.
    const open = Number.isFinite(maxTilt) ? maxTilt * Math.tanh(raw / maxTilt) : raw;
    petal.rotateX(open + (rnd() - 0.5) * 0.08);
    petal.translate(0, -0.08 * t, 0.012 + 0.1 * t * (0.6 + 0.5 * openness));
    petal.rotateY(i * 2.39996 + (rnd() - 0.5) * 0.2);
    parts.push(petal);
  }
  const head = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  return head;
}

/**
 * A peony, not a rose or a carnation. A double peony is a ball: its petals lie on a sphere ring over ring like shingles,
 * broad spoon-cupped guard petals holding it from below and ever smaller, more crinkled ones lifting their edges as they
 * climb to the crown. `openness` (0–1) loosens the ball. `open` gives the single bloom instead: a deep bowl of broad
 * cupped petals, open at the top for the golden stamens heads.ts sets in it (at `PEONY_HEART` high).
 */
export function peonyHeadGeometry(openness: number, seed: number, open = false) {
  const rnd = random(seed), parts: THREE.BufferGeometry[] = [], o = openness;
  const jitter = (amount: number) => (rnd() - 0.5) * amount;
  const radius = open ? 0.42 : 0.37, middle = open ? 0.1 : 0.23;
  const basis = new THREE.Matrix4(), up = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
  // Rings from the bottom up: count, where their bases sit (radians from the crown), width, length, how far their tips
  // lift off the ball (radians), how crinkled they are (0–1).
  const rings: [number, number, number, number, number, number][] = open ? [
    [5, 2.7, 0.5, 0.36, 0.35, 0],
    [6, 2.4, 0.7, 0.5, 0.45, 0],
    [7, 2.05, 0.66, 0.48, 0.42, 0.15],
    [8, 1.72, 0.56, 0.42, 0.4, 0.35],
    [9, 1.4, 0.42, 0.32, 0.46, 0.7],
  ] : [
    [5, 2.8, 0.46, 0.34, 0.1, 0],
    [5, 2.5, 0.64, 0.52, 0.08 + 0.12 * o, 0],
    [6, 2.2, 0.58, 0.48, 0.1 + 0.12 * o, 0.15],
    [8, 1.85, 0.5, 0.44, 0.14 + 0.14 * o, 0.35],
    [9, 1.5, 0.42, 0.38, 0.2 + 0.16 * o, 0.55],
    [10, 1.15, 0.34, 0.32, 0.28 + 0.16 * o, 0.75],
    [11, 0.85, 0.27, 0.27, 0.32 + 0.16 * o, 0.9],
    [10, 0.58, 0.22, 0.22, 0.38 + 0.12 * o, 1],
    [7, 0.36, 0.18, 0.17, 0.36, 1],
    [4, 0.18, 0.15, 0.13, 0.3, 1],
  ];
  rings.forEach(([count, from, width, length, lift, crinkle], r) => {
    const ball = radius * (1 - 0.012 * r); // each ring a little inside the one below, so the lower ones overlap it
    for (let k = 0; k < count; k++) {
      const l = length * (0.9 + rnd() * 0.2);
      const petal = petalGeometry({
        width: width * (0.9 + rnd() * 0.2), length: l, cup: ball * (0.75 - 0.25 * crinkle), curl: (0.5 * l) / ball, reflex: 0, roll: 0.04 + 0.08 * crinkle,
        seed: rnd() * 10, shade: 0.98 - 0.12 * crinkle, tip: 0, baseWidth: 0.34 + 0.16 * crinkle, ripple: 0.03 + 0.09 * crinkle,
        twist: jitter(0.7 * crinkle), frill: 0.03 * crinkle,
      }, 16, 12);
      petal.rotateX(lift + jitter(0.12 + 0.18 * crinkle));
      // Stand it on the ball: its length up the meridian toward the crown, its back facing out.
      const polar = Math.max(0.12, from + jitter(0.1)), turn = ((k + (r % 2) * 0.5) / count) * Math.PI * 2 + r * 0.6 + jitter(0.25);
      out.set(Math.sin(polar) * Math.sin(turn), Math.cos(polar), Math.sin(polar) * Math.cos(turn));
      up.set(-Math.cos(polar) * Math.sin(turn), Math.sin(polar), -Math.cos(polar) * Math.cos(turn));
      side.crossVectors(up, out);
      basis.makeBasis(side, up, out).setPosition(out.x * ball, middle + out.y * ball, out.z * ball);
      petal.applyMatrix4(basis);
      parts.push(petal);
    }
  });
  const head = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  // A double peony sits a little wider than it is tall, its crown rounded rather than tall.
  return open ? head : head.scale(1, 0.86, 1);
}

/** How high in an open peony its stamens stand. */
export const PEONY_HEART = 0.38;

/** A single leaflet with a serrated edge, folded along its midrib. */
export function leafletGeometry(length: number, width: number, fold = 0.35, arch = 0.18) {
  const su = 8, sv = 14, pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  for (let j = 0; j <= sv; j++) {
    const v = j / sv, teeth = 0.08 * ((v * 11) % 1) * smooth(0.1, 0.3, v);
    const half = width * 0.5 * Math.pow(Math.sin(Math.PI * (0.04 + 0.96 * v)), 0.75) * (1 + teeth);
    for (let i = 0; i <= su; i++) {
      const u = i / su, x = (u * 2 - 1) * half;
      pos.push(x, length * v, fold * Math.abs(x) + arch * length * (Math.sin(Math.PI * v) * 0.35 - v * v * 0.5));
      uv.push(u, v); color.push(1, 1, 1);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A narrow leaf with rounded teeth on a short stalk, the kind daisies and chrysanthemums grow up their stems: each
 * tooth leans toward the tip, and the blade folds gently along a pale midrib.
 */
export function toothedLeafGeometry(length = 0.36, width = 0.16, teeth = 7, seed = 1) {
  const su = 10, sv = 48, pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const rnd = random(seed), wobble = rnd() * 6;
  for (let j = 0; j <= sv; j++) {
    // Rounded teeth, each leaning toward the tip, shallow near the stalk and the tip and fullest midway up.
    const v = j / sv, saw = (v * teeth + 0.3) % 1;
    const tooth = 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(saw, 0.7)), 1.4) * smooth(0.12, 0.3, v) * (1 - smooth(0.85, 1, v));
    const blade = 0.18 + 0.82 * smooth(0.02, 0.16, v); // a short stalk widening into the blade
    const half = width * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.96)), 0.8) * blade * (1 + tooth);
    for (let i = 0; i <= su; i++) {
      const u = i / su, s = u * 2 - 1, x = s * half;
      const arch = length * (0.16 * Math.sin(Math.PI * v) - 0.1 * v * v);
      pos.push(x, length * v, 0.22 * Math.abs(x) + arch + 0.006 * Math.sin(v * 14 + wobble) * Math.abs(s));
      uv.push(u, v);
      const vein = 1 - 0.9 * Math.exp(-((s / 0.12) ** 2)); // the midrib catches the light
      const light = 0.72 + 0.2 * (1 - vein) + 0.08 * smooth(0, 0.5, v);
      color.push(light * 0.97, light, light * 0.9);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A compound rose leaf: a terminal leaflet and two opposite pairs. */
export function roseLeafGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (scale: number, y: number, angle: number) => {
    const leaflet = leafletGeometry(0.34 * scale, 0.2 * scale);
    leaflet.rotateZ(angle); leaflet.translate(0, y, 0); parts.push(leaflet);
  };
  add(1.1, 0.42, 0);
  for (const side of [-1, 1]) { add(0.85, 0.3, side * 1.05); add(0.7, 0.12, side * 1.15); }
  const stalk = new THREE.CylinderGeometry(0.006, 0.008, 0.46, 5).toNonIndexed();
  stalk.translate(0, 0.23, 0);
  stalk.setAttribute("color", new THREE.Float32BufferAttribute(new Array(stalk.attributes.position.count * 3).fill(0.8), 3));
  const leaf = mergeGeometries([...parts.map(part => part.toNonIndexed()), stalk])!;
  parts.forEach(part => part.dispose()); stalk.dispose();
  return leaf;
}

/** A flat strip swept along a curve: ribbons, bows and tails. `up` sets which way the strip's width faces. */
export function ribbonGeometry(curve: THREE.Curve<THREE.Vector3>, width: number, up: THREE.Vector3, segments = 72, taper = false) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const side = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, p = curve.getPointAt(t), tangent = curve.getTangentAt(t);
    side.copy(up).addScaledVector(tangent, -up.dot(tangent)).normalize().multiplyScalar((width / 2) * (taper ? 1 - 0.25 * t : 1));
    pos.push(p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z);
    uv.push(t, 1, t, 0);
    if (i < segments) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
