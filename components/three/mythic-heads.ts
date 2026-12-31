// 8 original invented 3D sculptural flower species for Aphrodite.
// Every bloom is built from individual UV-mapped 3D petals merged with exact `petalRanges` metadata so:
//   1. Global procedural petal finishes (broken/torn, flame, autumn, kintsugi, frosted, galaxy, marbled, pressed,
//      randomized) map seamlessly onto every single petal — including petal-by-petal multi-texture slots!
//   2. Real 3D petal-by-petal plucking (`bouquet-physics.ts`) and live wind-shedding (`heads.ts`) split every
//      petal cleanly with zero extra work.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { petalGeometry, random } from "./flora";
import type { FlowerHead } from "./heads";

export type MythicFlowerForm =
  | "solaris"
  | "celestia"
  | "phoenix"
  | "froststar"
  | "velvetbell"
  | "aurorabloom"
  | "prismrose"
  | "nebulalotus";

export const MYTHIC_FORM_SCALE: Record<MythicFlowerForm, number> = {
  solaris: 1.12,
  celestia: 1.08,
  phoenix: 1.18,
  froststar: 1.1,
  velvetbell: 1.05,
  aurorabloom: 1.12,
  prismrose: 1.04,
  nebulalotus: 1.16,
};

export const MYTHIC_STEM_WEIGHT: Record<MythicFlowerForm, number> = {
  solaris: 0.9,
  celestia: 0.72,
  phoenix: 0.78,
  froststar: 0.68,
  velvetbell: 0.56,
  aurorabloom: 0.65,
  prismrose: 0.85,
  nebulalotus: 0.94,
};

export function isMythicForm(form?: string): form is MythicFlowerForm {
  return !!form && form in MYTHIC_FORM_SCALE;
}

const UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ring = (count: number, make: (k: number) => THREE.BufferGeometry) =>
  Array.from({ length: count }, (_, k) => make(k));

function laid(geometry: THREE.BufferGeometry, open: number, out: number, angle: number) {
  return geometry.rotateX(open).translate(0, 0, out).rotateY(angle);
}

/** Merges individual petals into one BufferGeometry while recording exact per-petal slice ranges for multi-material/petal-by-petal textures. */
function unifyPetals(geometries: THREE.BufferGeometry[]) {
  const ranges: { start: number; count: number }[] = [];
  let cursor = 0;
  const ready = geometries.map(geometry => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const count = flat.attributes.position.count;
    if (!flat.attributes.uv) flat.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(count * 2).fill(0.5), 2));
    if (!flat.attributes.color) flat.setAttribute("color", new THREE.Float32BufferAttribute(new Array(count * 3).fill(1), 3));
    if (!flat.attributes.normal) flat.computeVertexNormals();
    ranges.push({ start: cursor, count });
    cursor += count;
    return flat;
  });
  const merged = mergeGeometries(ready)!;
  merged.userData.petalRanges = ranges;
  geometries.forEach(g => g.dispose());
  ready.forEach(g => g.dispose());
  return merged;
}

function unifyParts(geometries: THREE.BufferGeometry[]) {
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

function mythicSepals(count: number, length: number, radius: number) {
  return unifyParts(
    ring(count, k => {
      const s = petalGeometry(
        { width: 0.085, length, cup: 0.16, curl: 0, reflex: 0.32, roll: 0, seed: k * 7, shade: 0.9, tip: 1, baseWidth: 0.55 },
        6,
        8,
      );
      s.rotateX(1.78);
      s.translate(0, -0.02, radius);
      s.rotateY((k / count) * Math.PI * 2);
      return s;
    }),
  );
}

/** Sculptural curved crescent-moon / sickle petal with crisp UV mapping (u: width, v: base-to-tip). */
function crescentPetal(opts: {
  length: number;
  width: number;
  curve: number;
  cup: number;
  twist: number;
  shade: number;
  su?: number;
  sv?: number;
}) {
  const su = opts.su ?? 10;
  const sv = opts.sv ?? 18;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= sv; j++) {
    const v = j / sv;
    // Asymmetric tapering blade: fuller on outer arc, razor-fine crescent horn tip
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.96)), 0.72) * (1 - 0.18 * v * v);
    const half = opts.width * 0.5 * env;
    // Graceful sideways crescent sweep along X as petal rises along Y
    const sweepX = opts.curve * Math.pow(v, 1.55) * opts.length;
    const archZ = opts.cup * opts.length * (0.28 * Math.sin(Math.PI * v) - 0.45 * v * v);
    const tw = opts.twist * v;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    for (let i = 0; i <= su; i++) {
      const u = i / su;
      const s = u * 2 - 1;
      const lx = s * half;
      const lz = Math.abs(s) * opts.cup * 0.22 * (1 - 0.35 * v);
      const rx = lx * ct - lz * st;
      const rz = lx * st + lz * ct;
      pos.push(rx + sweepX, v * opts.length, rz + archZ);
      uv.push(u, v);
      const l = (0.64 + 0.36 * Math.min(1, v * 1.45)) * opts.shade;
      col.push(l, l, l);
    }
  }
  for (let j = 0; j < sv; j++) {
    for (let i = 0; i < su; i++) {
      const a = j * (su + 1) + i;
      const b = a + 1;
      const c = a + su + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Faceted diamond-crystal / origami-pleated petal with crisp geometric ridge lines and smooth UVs. */
function facetedPetal(opts: {
  width: number;
  length: number;
  ridge: number;
  bend: number;
  tipFold: number;
  shade: number;
  diamond?: boolean;
}) {
  // Low-segment (su=2 or 4, sv=4) flat-faceted geometry so every crease catches crisp sculptural light!
  const su = 4;
  const sv = 5;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= sv; j++) {
    const v = j / sv;
    const widthCurve = opts.diamond
      ? (v < 0.38 ? 0.16 + (v / 0.38) * 0.84 : Math.max(0.02, 1 - ((v - 0.38) / 0.62) * 0.98))
      : (v < 0.55 ? 0.28 + (v / 0.55) * 0.72 : Math.max(0.08, 1 - ((v - 0.55) / 0.45) * 0.78));
    const half = opts.width * 0.5 * widthCurve;
    const y = v * opts.length;
    const zBase = opts.bend * opts.length * (v * v * 0.55) - opts.tipFold * Math.max(0, v - 0.62) * opts.length;
    for (let i = 0; i <= su; i++) {
      const u = i / su;
      const s = u * 2 - 1;
      const x = s * half;
      // Crisp central crease ridge (s=0 raised forward, sides beveled cleanly back)
      const crease = (1 - Math.abs(s)) * opts.ridge * Math.sin(Math.PI * v);
      pos.push(x, y, zBase + crease);
      uv.push(u, v);
      const l = (0.68 + 0.32 * v - Math.abs(s) * 0.08) * opts.shade;
      col.push(l, l, l);
    }
  }
  for (let j = 0; j < sv; j++) {
    for (let i = 0; i < su; i++) {
      const a = j * (su + 1) + i;
      const b = a + 1;
      const c = a + su + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  // Non-indexed before computeVertexNormals gives crisp faceted architectural fold planes!
  const faceted = g.toNonIndexed();
  g.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

/** Graceful arching filament ring with glowing bead tips. */
function crownFilaments(
  count: number,
  radius: number,
  height: number,
  flare: number,
  thick: number,
  seed: number,
  yOffset = 0.02,
) {
  const rnd = random(seed);
  const stalks: THREE.BufferGeometry[] = [];
  const tips: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
    const h = height * (0.82 + rnd() * 0.34);
    const f = flare * (0.84 + rnd() * 0.32);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const curve = new THREE.QuadraticBezierCurve3(
      V(sa * radius, yOffset, ca * radius),
      V(sa * (radius + f * 0.45), yOffset + h * 0.62, ca * (radius + f * 0.45)),
      V(sa * (radius + f), yOffset + h, ca * (radius + f)),
    );
    stalks.push(new THREE.TubeGeometry(curve, 8, thick, 4, false));
    tips.push(
      new THREE.OctahedronGeometry(thick * 2.5, 0)
        .scale(1, 1.35, 1)
        .translate(sa * (radius + f), yOffset + h + thick * 1.1, ca * (radius + f)),
    );
  }
  return {
    stamens: unifyParts(stalks),
    anthers: unifyParts(tips),
  };
}

export function mythicFlowerHead(form: MythicFlowerForm, variant: number, seed: number): FlowerHead {
  const rnd = random(seed + 409);

  switch (form) {
    /* 1. SOLARIS BLOOM — Sculptural solar-flare flame-crown lotus with swirling S-twisted tongues */
    case "solaris": {
      const petals: THREE.BufferGeometry[] = [];
      // Inner rising chalice of 7 flame-licked spiral tongues
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.15;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.21,
                length: 0.44,
                cup: 0.14,
                curl: 0.12,
                reflex: 0.18,
                roll: 0.08,
                seed: rnd() * 12,
                shade: 0.84,
                tip: 0.94,
                baseWidth: 0.34,
                ripple: 0.036,
                twist: 0.42,
                frill: 0.014,
              },
              10,
              16,
            ),
            0.34 + 0.08 * variant,
            0.055,
            a,
          ),
        );
      }
      // Mid crown of 9 broad flaring solar flames
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + 0.45;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.25,
                length: 0.56,
                cup: 0.18,
                curl: 0.02,
                reflex: 0.36,
                roll: 0.12,
                seed: rnd() * 12,
                shade: 0.94,
                tip: 0.96,
                baseWidth: 0.28,
                ripple: 0.045,
                twist: -0.36,
                frill: 0.018,
              },
              10,
              16,
            ),
            0.78 + 0.1 * variant,
            0.075,
            a,
          ),
        );
      }
      // Outer blazing halo of 11 dramatic swept ray-petals
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.19,
                length: 0.62,
                cup: 0.22,
                curl: -0.04,
                reflex: 0.48,
                roll: 0.14,
                seed: rnd() * 12,
                shade: 1.0,
                tip: 0.98,
                baseWidth: 0.24,
                ripple: 0.05,
                twist: 0.32 * (k % 2 === 0 ? 1 : -1),
              },
              10,
              16,
            ),
            1.18 + 0.06 * variant,
            0.095,
            a,
          ),
        );
      }
      const core = new THREE.SphereGeometry(0.082, 20, 12).scale(1, 0.72, 1).translate(0, 0.05, 0);
      const crown = crownFilaments(22, 0.055, 0.24, 0.13, 0.0055, seed + 17, 0.05);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: unifyParts([core, crown.stamens]) },
        { part: "anther", geometry: crown.anthers },
        { part: "green", geometry: mythicSepals(6, 0.22, 0.06) },
      ];
    }

    /* 2. CELESTIA / MOONCREST — Spiraling curved crescent-moon sickle petals cradling starlight stamens */
    case "celestia": {
      const petals: THREE.BufferGeometry[] = [];
      // Inner crescent whorl: 5 upright curving moon horns
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        petals.push(
          laid(
            crescentPetal({
              length: 0.48,
              width: 0.26,
              curve: 0.34,
              cup: 0.28,
              twist: 0.24,
              shade: 0.86,
            }),
            0.48 + 0.08 * variant,
            0.045,
            a,
          ),
        );
      }
      // Outer sweeping crescent pinwheel: 7 long graceful moon blades curving in unison
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.35;
        petals.push(
          laid(
            crescentPetal({
              length: 0.62,
              width: 0.28,
              curve: 0.44,
              cup: 0.22,
              twist: 0.32,
              shade: 1.0,
            }),
            1.02 + 0.08 * variant,
            0.068,
            a,
          ),
        );
      }
      // Center translucent crescent spire + starlight pearl filaments
      const spire = new THREE.OctahedronGeometry(0.055, 1).scale(0.85, 1.45, 0.85).translate(0, 0.12, 0);
      const crown = crownFilaments(14, 0.032, 0.34, 0.16, 0.0048, seed + 31, 0.03);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: crown.stamens },
        { part: "anther", geometry: unifyParts([spire, crown.anthers]) },
        { part: "green", geometry: mythicSepals(5, 0.18, 0.045) },
      ];
    }

    /* 3. PHOENIX PLUME — Dramatic swept-back feathered crest plumes + recurved wing petals */
    case "phoenix": {
      const petals: THREE.BufferGeometry[] = [];
      // 3 soaring upper tail-crest plumes rising high like phoenix feathers
      for (let k = 0; k < 3; k++) {
        const spread = (k - 1) * 0.48;
        const p = petalGeometry(
          {
            width: 0.18,
            length: k === 1 ? 0.82 : 0.72,
            cup: 0.24,
            curl: 0.04,
            reflex: 0.62,
            roll: 0.22,
            seed: rnd() * 14,
            shade: k === 1 ? 1.0 : 0.92,
            tip: 0.98,
            baseWidth: 0.22,
            ripple: 0.075,
            twist: spread * 0.35,
            frill: 0.032,
          },
          10,
          18,
        );
        p.rotateX(0.32 + Math.abs(spread) * 0.24);
        p.translate(0, 0.02, 0.025);
        p.rotateY(spread);
        petals.push(p);
      }
      // 5 wide swept-out wing petals fanning around the front & sides
      for (let k = 0; k < 5; k++) {
        const a = Math.PI * 0.32 + (k / 4) * Math.PI * 1.36;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.24,
                length: 0.54 + (k === 2 ? 0.08 : 0),
                cup: 0.22,
                curl: -0.04,
                reflex: 0.58,
                roll: 0.18,
                seed: rnd() * 14,
                shade: 0.96,
                tip: 0.92,
                baseWidth: 0.2,
                ripple: 0.068,
                twist: (k - 2) * 0.16,
                frill: 0.026,
              },
              10,
              16,
            ),
            1.08 + 0.08 * variant,
            0.035,
            a,
          ),
        );
      }
      // 4 inner curling crest feathers hugging the heart
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.14,
                length: 0.34,
                cup: 0.12,
                curl: 0.16,
                reflex: 0.22,
                roll: 0.1,
                seed: rnd() * 14,
                shade: 0.82,
                tip: 0.95,
                baseWidth: 0.28,
                ripple: 0.04,
              },
              8,
              12,
            ),
            0.52,
            0.028,
            a,
          ),
        );
      }
      const crown = crownFilaments(10, 0.024, 0.46, 0.22, 0.0052, seed + 53, 0.02);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: crown.stamens },
        { part: "anther", geometry: crown.anthers },
        { part: "green", geometry: mythicSepals(4, 0.18, 0.035) },
      ];
    }

    /* 4. FROSTSTAR — Geometric 6-pointed faceted diamond crystal starbloom */
    case "froststar": {
      const petals: THREE.BufferGeometry[] = [];
      // Outer 6 primary crystal star rays
      for (let k = 0; k < 6; k++) {
        petals.push(
          laid(
            facetedPetal({
              width: 0.25,
              length: 0.62,
              ridge: 0.068,
              bend: 0.06,
              tipFold: 0.08,
              shade: 1.0,
              diamond: true,
            }),
            1.28,
            0.055,
            (k / 6) * Math.PI * 2,
          ),
        );
      }
      // Mid 6 staggered faceted shards rising between outer rays
      for (let k = 0; k < 6; k++) {
        petals.push(
          laid(
            facetedPetal({
              width: 0.22,
              length: 0.48,
              ridge: 0.062,
              bend: 0.04,
              tipFold: 0.04,
              shade: 0.92,
              diamond: true,
            }),
            0.84,
            0.045,
            ((k + 0.5) / 6) * Math.PI * 2,
          ),
        );
      }
      // Inner 6 upright crystal crown prisms
      for (let k = 0; k < 6; k++) {
        petals.push(
          laid(
            facetedPetal({
              width: 0.15,
              length: 0.3,
              ridge: 0.05,
              bend: -0.02,
              tipFold: 0.02,
              shade: 0.84,
              diamond: true,
            }),
            0.34,
            0.032,
            (k / 6) * Math.PI * 2,
          ),
        );
      }
      const gem = new THREE.OctahedronGeometry(0.085, 0).scale(1, 1.32, 1).translate(0, 0.09, 0);
      const crown = crownFilaments(12, 0.042, 0.2, 0.09, 0.0042, seed + 71, 0.04);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: crown.stamens },
        { part: "anther", geometry: unifyParts([gem, crown.anthers]) },
        { part: "green", geometry: mythicSepals(6, 0.16, 0.045) },
      ];
    }

    /* 5. VELVETBELL / LANTERN BELL — Cluster of 4 hanging fairy-lantern chalice bells with glowing clappers */
    case "velvetbell": {
      const petals: THREE.BufferGeometry[] = [];
      const clappers: THREE.BufferGeometry[] = [];
      const stems: THREE.BufferGeometry[] = [];
      const caps: THREE.BufferGeometry[] = [];

      const arch = new THREE.CatmullRomCurve3([
        V(0, 0, 0),
        V(0.04, 0.2, 0.03),
        V(0.12, 0.36, 0.08),
        V(0.24, 0.42, 0.12),
      ]);
      stems.push(new THREE.TubeGeometry(arch, 18, 0.011, 6, false));

      const bellNodes = [
        { t: 0.36, ox: -0.14, oz: 0.09, scale: 1.0, yaw: 0.4 },
        { t: 0.62, ox: 0.09, oz: -0.14, scale: 0.94, yaw: 1.9 },
        { t: 0.84, ox: -0.05, oz: -0.11, scale: 0.88, yaw: 3.4 },
        { t: 1.0, ox: 0.06, oz: 0.08, scale: 0.82, yaw: 5.0 },
      ];

      for (const b of bellNodes) {
        const anchor = arch.getPointAt(b.t);
        const hang = V(anchor.x + b.ox, anchor.y - 0.05, anchor.z + b.oz);
        const pedicel = new THREE.QuadraticBezierCurve3(
          anchor,
          V((anchor.x + hang.x) * 0.5, anchor.y + 0.06, (anchor.z + hang.z) * 0.5),
          hang,
        );
        stems.push(new THREE.TubeGeometry(pedicel, 8, 0.006, 5, false));

        // Calyx cap at top of hanging bell
        caps.push(new THREE.ConeGeometry(0.055 * b.scale, 0.065 * b.scale, 6).translate(hang.x, hang.y - 0.01, hang.z));

        // 5 deep-cupped hanging bell petals pointing downward, flaring into scalloped lantern skirts!
        const qDown = new THREE.Quaternion().setFromUnitVectors(UP, V(0, -1, 0));
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + b.yaw;
          const p = petalGeometry(
            {
              width: 0.21 * b.scale,
              length: 0.29 * b.scale,
              cup: 0.14 * b.scale,
              curl: 0.08,
              reflex: 0.34,
              roll: 0.06,
              seed: rnd() * 14,
              shade: 0.9 + (k % 2) * 0.08,
              tip: 0.26,
              baseWidth: 0.42,
              ripple: 0.025,
              frill: 0.016,
            },
            10,
            12,
          );
          p.rotateX(0.36);
          p.translate(0, 0, 0.032 * b.scale);
          p.rotateY(a);
          p.applyQuaternion(qDown);
          p.translate(hang.x, hang.y - 0.02, hang.z);
          petals.push(p);
        }

        // Luminous golden pearl clapper dangling inside the lantern bell
        clappers.push(
          new THREE.CylinderGeometry(0.005, 0.005, 0.24 * b.scale, 5).translate(hang.x, hang.y - 0.14 * b.scale, hang.z),
        );
        clappers.push(
          new THREE.SphereGeometry(0.036 * b.scale, 10, 8).translate(hang.x, hang.y - 0.26 * b.scale, hang.z),
        );
      }

      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "anther", geometry: unifyParts(clappers) },
        { part: "green", geometry: unifyParts([...stems, ...caps]) },
      ];
    }

    /* 6. AURORA BLOOM / RIBBON ORCHID — Flowing helical twisted silk-ribbon petals unfurling in a spiral */
    case "aurorabloom": {
      const petals: THREE.BufferGeometry[] = [];
      // 8 outer flowing twisted silk ribbons
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.16,
                length: 0.68,
                cup: 0.16,
                curl: -0.05,
                reflex: 0.64,
                roll: 0.24,
                seed: rnd() * 20,
                shade: k % 2 ? 0.92 : 1.0,
                tip: 0.78,
                baseWidth: 0.22,
                ripple: 0.088,
                twist: 0.85 * (k % 2 === 0 ? 1 : -1),
                frill: 0.044,
              },
              10,
              20,
            ),
            1.02 + (k % 2) * 0.16,
            0.042,
            a,
          ),
        );
      }
      // 6 inner undulating ribbons rising vertically like dancing aurora curtains
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.38;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.14,
                length: 0.46,
                cup: 0.14,
                curl: 0.1,
                reflex: 0.24,
                roll: 0.16,
                seed: rnd() * 20,
                shade: 0.84,
                tip: 0.72,
                baseWidth: 0.26,
                ripple: 0.072,
                twist: 0.72,
                frill: 0.036,
              },
              10,
              16,
            ),
            0.42 + 0.08 * variant,
            0.03,
            a,
          ),
        );
      }
      const spire = new THREE.CylinderGeometry(0.008, 0.016, 0.34, 8).translate(0, 0.17, 0);
      const crown = crownFilaments(12, 0.028, 0.34, 0.18, 0.0045, seed + 89, 0.03);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: unifyParts([spire, crown.stamens]) },
        { part: "anther", geometry: crown.anthers },
        { part: "green", geometry: mythicSepals(5, 0.2, 0.04) },
      ];
    }

    /* 7. PRISM ROSE — Architectural faceted crystal-fold rose in a crisp golden-angle spiral */
    case "prismrose": {
      const petals: THREE.BufferGeometry[] = [];
      const count = 24 + variant * 2;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const size = 0.4 + 0.78 * Math.pow(t, 0.86);
        const p = facetedPetal({
          width: 0.44 * size,
          length: 0.48 * size,
          ridge: 0.064 * size,
          bend: 0.16 * t,
          tipFold: 0.22 * Math.pow(t, 1.5),
          shade: 0.76 + 0.24 * t,
          diamond: false,
        });
        const open = (0.1 + 1.18 * Math.pow(t, 1.45)) * (0.68 + 0.22 * variant);
        p.rotateX(Math.min(1.12, open) + (rnd() - 0.5) * 0.05);
        p.translate(0, -0.05 * t, 0.02 + 0.11 * t);
        p.rotateY(i * 2.39996 + (rnd() - 0.5) * 0.08);
        petals.push(p);
      }
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "green", geometry: mythicSepals(5, 0.2, 0.04) },
      ];
    }

    /* 8. NEBULA CROWN / STARBURST LOTUS — Lush cosmic ruffled saucer + supernova filament halo */
    case "nebulalotus": {
      const petals: THREE.BufferGeometry[] = [];
      // Outer wide ruffled nebula saucer collar (10 broad scalloped petals)
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.36,
                length: 0.54,
                cup: 0.16,
                curl: 0.02,
                reflex: 0.26,
                roll: 0.12,
                seed: rnd() * 18,
                shade: k % 2 ? 0.94 : 1.0,
                tip: 0.24,
                baseWidth: 0.26,
                ripple: 0.068,
                frill: 0.042,
              },
              14,
              16,
            ),
            1.14 + (k % 2) * 0.08,
            0.075,
            a,
          ),
        );
      }
      // Mid deep cupped cosmic chalice (8 petals)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.28;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.3,
                length: 0.44,
                cup: 0.14,
                curl: 0.14,
                reflex: 0.1,
                roll: 0.08,
                seed: rnd() * 18,
                shade: 0.88,
                tip: 0.35,
                baseWidth: 0.3,
                ripple: 0.052,
                frill: 0.03,
              },
              12,
              14,
            ),
            0.66 + 0.08 * variant,
            0.056,
            a,
          ),
        );
      }
      // Inner curled nebula heart (6 upright petals framing the supernova core)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.55;
        petals.push(
          laid(
            petalGeometry(
              {
                width: 0.22,
                length: 0.32,
                cup: 0.12,
                curl: 0.22,
                reflex: 0,
                roll: 0.04,
                seed: rnd() * 18,
                shade: 0.78,
                tip: 0.42,
                baseWidth: 0.34,
                ripple: 0.038,
              },
              10,
              12,
            ),
            0.28,
            0.038,
            a,
          ),
        );
      }
      const orb = new THREE.SphereGeometry(0.064, 16, 12).scale(1, 0.85, 1).translate(0, 0.08, 0);
      const crown = crownFilaments(28, 0.05, 0.28, 0.24, 0.0044, seed + 109, 0.06);
      return [
        { part: "petal", geometry: unifyPetals(petals) },
        { part: "stamen", geometry: crown.stamens },
        { part: "anther", geometry: unifyParts([orb, crown.anthers]) },
        { part: "green", geometry: mythicSepals(6, 0.2, 0.055) },
      ];
    }
  }
}
