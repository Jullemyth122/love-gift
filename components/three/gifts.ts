// Gifts given with the flowers: a heart box of chocolates, chocolate-dipped strawberries, macarons, a teddy bear,
// candles, a love letter, a ring box, champagne for two, balloons, a cake, perfume (and folded paper: see origami.ts). Each is built here from simple
// shapes and real materials (satin, velvet, gold foil, glass, plush, wax), stands on the floor in front of the flowers,
// and comes alive where it should: candle flames flicker and light their surroundings, balloons bob on their strings.
// In floor space: y = 0 is the floor, facing +z (the viewer).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { paint, random } from "./flora";
import { NOISE_GLSL } from "./arrangements";
import type { GiftProp } from "@/lib/lexicon";
import { teddyBear, ribbonBow, ribbonBand, satinRibbon } from "./plush";
import { foldedPiece } from "./origami";

export type GiftPiece = { object: THREE.Group; radius: number; update(t: number): void; floats?: boolean };

/* ---------- Materials ---------- */

const physical = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);
const satin = (color: string) => physical({ color, roughness: 0.38, sheen: 0.8, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35), sheenRoughness: 0.35, clearcoat: 0.2, clearcoatRoughness: 0.4 });
const velvet = (color: string) => physical({ color, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45), sheenRoughness: 0.55 });
const gold = (rough = 0.22) => physical({ color: "#e2bd62", metalness: 1, roughness: rough, clearcoat: 0.3 });
const chocolate = (color = "#3a2015") => physical({ color, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.28 });
const porcelain = () => physical({ color: "#fbf8f2", roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.1 });
const glass = (color = "#eef5ff", opacity = 0.22) => physical({ color, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity, depthWrite: false, envMapIntensity: 2.6, side: THREE.DoubleSide });

/**
 * Plush: soft, matte and fuzzy at the edges (a strong sheen), its pile drawn in the shader as a fine bump fixed to the
 * toy, so it reads as fur up close without a single hair of geometry.
 */
function plush(color: string) {
  const material = physical({ color, roughness: 1, sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.5), sheenRoughness: 0.7 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPile;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPile = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vPile;\n${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb *= 0.86 + 0.24 * fbm3( vPile * 40.0 );`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float h = fbm3( vPile * 120.0 );
          vec3 dpx = dFdx( -vViewPosition ), dpy = dFdy( -vViewPosition );
          vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx );
          float det = dot( dpx, r1 );
          normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) * 0.006 );
        }`);
  };
  material.customProgramCacheKey = () => "plush";
  return material;
}

/* ---------- Shapes ---------- */

/** A heart, point down, about 2 wide, in the xy plane. */
export function heartShape(s = 1) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.95 * s);
  h.bezierCurveTo(-0.2 * s, -0.7 * s, -1.0 * s, -0.3 * s, -1.0 * s, 0.25 * s);
  h.bezierCurveTo(-1.0 * s, 0.78 * s, -0.42 * s, 1.0 * s, 0, 0.58 * s);
  h.bezierCurveTo(0.42 * s, 1.0 * s, 1.0 * s, 0.78 * s, 1.0 * s, 0.25 * s);
  h.bezierCurveTo(1.0 * s, -0.3 * s, 0.2 * s, -0.7 * s, 0, -0.95 * s);
  return h;
}

/** A heart lying flat, as thick as `depth`, with soft rounded edges; its point toward the viewer. */
function flatHeart(size: number, depth: number, bevel = 0.18) {
  const g = new THREE.ExtrudeGeometry(heartShape(size), { depth, bevelEnabled: true, bevelThickness: depth * bevel, bevelSize: size * 0.05, bevelSegments: 4, curveSegments: 28 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, depth * bevel, 0); // (its rounded edge rests on the floor, not through it)
  return g;
}

const lathe = (points: [number, number][], segments = 40) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);

const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
};

const still = (object: THREE.Group, radius: number): GiftPiece => ({ object, radius, update() {} });

/* ---------- The gifts ---------- */

/**
 * Fine chocolates, each its own design, the way a chocolatier's box has them:
 *  0. a dark truffle, hand-rolled (a little lumpy) and dusted in cocoa;
 *  1. a dark dome drizzled in a zigzag of white chocolate;
 *  2. a glossy ruby heart, domed;
 *  3. a square dark ganache, crisp edged, with fine gold lines and a fleck of gold leaf;
 *  4. a milk chocolate kiss, piped in a swirl;
 *  5. a milk praline crowned with a whole hazelnut;
 *  6. a ball wrapped in crumpled gold foil;
 *  7. a white chocolate dome drizzled in pink.
 * Each sits in a ruffled paper cup (brown, or gold foil). `make(kind)` builds one, about 0.11 across, on y = 0.
 */
function bonbons(rnd: () => number) {
  const dark = chocolate("#2b150b"), milk = chocolate("#6e4023"), whiteChoc = physical({ color: "#f2e6d2", roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const cocoa = physical({ color: "#ffffff", vertexColors: true, roughness: 1, sheen: 0.5, sheenColor: new THREE.Color("#8a5a3c"), sheenRoughness: 0.9 });
  const ruby = physical({ color: "#b0163d", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
  const pink = physical({ color: "#f07aa0", roughness: 0.3, clearcoat: 0.5 });
  const nut = physical({ color: "#b07a44", roughness: 0.5, clearcoat: 0.3 });
  const foil = physical({ color: "#e8c46a", metalness: 1, roughness: 0.22, flatShading: true }), leaf = gold(0.18);
  const paper = physical({ color: "#3e2216", roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color("#8a5a3c"), side: THREE.DoubleSide });
  const goldPaper = physical({ color: "#dcb661", metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
  const reshape = (g: THREE.BufferGeometry, k: (x: number, y: number, z: number, i: number) => [number, number, number]) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const [a, b, c] = k(p.getX(i), p.getY(i), p.getZ(i), i); p.setXYZ(i, p.getX(i) * a, p.getY(i) * b, p.getZ(i) * c); }
    g.computeVertexNormals();
    return g;
  };
  // The cup: pleated paper, its ruffles growing toward a rim that flares out, and a flat bottom.
  const cupGeo = reshape(new THREE.CylinderGeometry(0.055, 0.041, 0.036, 96, 4, true).translate(0, 0.018, 0), (x, y, z) => {
    const up = y / 0.036, k = 1 + (0.035 + 0.05 * up) * Math.cos(Math.atan2(z, x) * 24) + 0.06 * up * up;
    return [k, 1, k];
  });
  const cupBottom = new THREE.CircleGeometry(0.041, 32).rotateX(-Math.PI / 2).translate(0, 0.001, 0);
  // The shapes.
  const truffle = reshape(new THREE.IcosahedronGeometry(0.039, 4), (x, y, z) => { const k = 1 + 0.05 * Math.sin(x * 90 + 1) * Math.sin(y * 80 + 2) * Math.sin(z * 85); return [k, k * 0.93, k]; });
  { // (cocoa dust: specks of lighter and darker powder)
    const n = truffle.attributes.position.count, c = new Float32Array(n * 3), dust = new THREE.Color("#5a321e"), dusk = new THREE.Color("#3a1e10"), t = new THREE.Color();
    for (let i = 0; i < n; i++) { t.copy(dust).lerp(dusk, rnd()).multiplyScalar(0.85 + rnd() * 0.3); c.set([t.r, t.g, t.b], i * 3); }
    truffle.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  const dome = lathe([[0, 0], [0.04, 0], [0.042, 0.006], [0.04, 0.02], [0.033, 0.033], [0.02, 0.041], [0, 0.044]], 40);
  const heartGeo = new THREE.ExtrudeGeometry(heartShape(0.04), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.01, bevelSegments: 8, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, 0.016, 0);
  const square = new RoundedBoxGeometry(0.074, 0.034, 0.074, 4, 0.006).translate(0, 0.017, 0);
  const line = new THREE.BoxGeometry(0.068, 0.0012, 0.0024);
  const flake = new THREE.PlaneGeometry(0.026, 0.02, 4, 4).rotateX(-Math.PI / 2);
  { const p = flake.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, (rnd() - 0.5) * 0.0025); flake.computeVertexNormals(); }
  // (The kiss: a thick piped coil winding up to a point.)
  const kiss = (() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 3.2, r = 0.034 * (1 - t) ** 0.9 + 0.002; pts.push(new THREE.Vector3(Math.cos(a) * r, 0.008 + t * 0.052, Math.sin(a) * r)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.0105, 10);
  })();
  const kissBase = lathe([[0, 0], [0.04, 0], [0.041, 0.006], [0.036, 0.012], [0, 0.012]], 40);
  const hazelnut = lathe([[0, 0], [0.012, 0.002], [0.017, 0.009], [0.016, 0.018], [0.011, 0.025], [0.004, 0.03], [0, 0.031]], 20);
  const crumpled = reshape(new THREE.IcosahedronGeometry(0.044, 3), () => { const k = 1 + (rnd() - 0.5) * 0.09; return [k, k, k]; });
  const zigzag = (r: number, h: number, turns: number) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 30; k++) {
      const x = -r * 0.85 + (k / 30) * r * 1.7, z = Math.sin(k * turns) * r * 0.62;
      const rr = Math.min(1, Math.hypot(x, z) / r);
      pts.push(new THREE.Vector3(x, h * Math.sqrt(Math.max(0, 1 - rr * rr)) + 0.003, z));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.0042, 6);
  };
  const KINDS = 8;
  const make = (kind: number) => {
    const b = new THREE.Group(), lift = 0.004, k = kind % KINDS;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = lift) => { const o = mesh(g, m, false); o.position.y = y; b.add(o); return o; };
    add(cupGeo, k === 6 || k === 3 ? goldPaper : paper, 0); add(cupBottom, k === 6 || k === 3 ? goldPaper : paper, 0);
    switch (k) {
      case 0: add(truffle, cocoa, lift + 0.034); break;
      case 1: add(dome, dark); add(zigzag(0.038, 0.044, 1.35), whiteChoc).rotation.y = rnd() * 6; break;
      case 2: add(heartGeo, ruby).rotation.y = Math.PI; break;
      case 3: {
        add(square, dark);
        for (const off of [-0.016, 0, 0.016]) { const l = add(line, leaf, lift + 0.0345); l.position.x = off * 0.7; l.position.z = off; l.rotation.y = 0.785; l.scale.x = 1 - Math.abs(off) * 18; }
        add(flake, leaf, lift + 0.036).rotation.y = rnd() * 3;
        break;
      }
      case 4: add(kissBase, milk); add(kiss, milk); break;
      case 5: add(dome, milk); { const n = add(hazelnut, nut, lift + 0.04); n.rotation.set(0.25, rnd() * 3, 0.15); } break;
      case 6: add(crumpled, foil, lift + 0.036); break;
      case 7: add(dome, whiteChoc); add(zigzag(0.038, 0.044, 1.7), pink).rotation.y = rnd() * 6; break;
    }
    b.rotation.y = rnd() * 0.6 - 0.3;
    return b;
  };
  return { make, KINDS };
}

/**
 * A heart box of chocolates, open: eight kinds of fine chocolates in their paper cups on a dark tray, the box edged in a
 * gold trim; the lid standing behind with a satin ribbon round it tied in a bow; a few chocolates loose in front.
 */
function chocolates(color: string, rnd: () => number): GiftPiece {
  const group = new THREE.Group(), box = satin(color), tray = physical({ color: "#2a140c", roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color("#7a4a2a"), clearcoat: 0.3 });
  const trim = gold(0.25);
  // (The open box tips toward the viewer, its back resting on the lid, so the chocolates show and not just their tops.)
  const open = new THREE.Group(), TIP = 0.3;
  open.rotation.x = TIP; open.position.set(0, 0.4 * Math.sin(TIP) + 0.012, 0.06);
  // A real open box: a floor, and walls round it (a heart with a heart-shaped hole), the tray inside.
  const WALL = 0.085, ring = heartShape(0.4);
  ring.holes.push(new THREE.Path(heartShape(0.37).getPoints(64).reverse()));
  const walls = new THREE.ExtrudeGeometry(ring, { depth: WALL, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2).translate(0, 0.006, 0);
  open.add(mesh(walls, box), mesh(flatHeart(0.39, 0.02, 0.1), box));
  const inner = mesh(flatHeart(0.366, 0.004, 0.1), tray); inner.position.y = 0.024; open.add(inner);
  // A gold trim round the top of the walls.
  const edge = heartShape(0.4).getSpacedPoints(180).slice(0, -1);
  open.add(mesh(ribbonBand(edge.map(p => new THREE.Vector3(p.x * 1.03, WALL - 0.01, -p.y * 1.03)), edge.map(() => new THREE.Vector3(0, 1, 0)), () => 0.02, { closed: true, cup: 0.25 }), trim, false));
  // The chocolates: in rows filling the heart, each kind in turn so neighbours never match.
  const outline = heartShape(0.34).getPoints(64);
  const inside = (x: number, y: number) => {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const a = outline[i], b = outline[j];
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };
  const HALF = 0.055, fits = (x: number, y: number) => inside(x, y) && inside(x + HALF, y) && inside(x - HALF, y) && inside(x, y + HALF) && inside(x, y - HALF);
  const { make, KINDS } = bonbons(rnd);
  const STEP = 0.118;
  let n = 0;
  for (let y = -0.27, row = 0; y < 0.34; y += STEP * 0.9, row++) for (let x = -0.38; x < 0.39; x += STEP) {
    const sx = x + (row % 2 ? STEP / 2 : 0);
    if (!fits(sx, y)) continue;
    const b = make(n++ % KINDS);
    b.position.set(sx, 0.03, -y);
    open.add(b);
  }
  group.add(open);
  // The lid, standing behind, the box's back resting on it: a satin ribbon round it and a bow where it crosses.
  const lid = new THREE.Group();
  lid.add(mesh(flatHeart(0.41, 0.05), box));
  const ribbonColor = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? "#c2263f" : "#f3e7d3";
  const tie = satinRibbon(ribbonColor);
  const lidTop = 0.05 * 1.36 + 0.003; // (the lid's top face)
  const across = (pts: THREE.Vector3[]) => pts.map(() => new THREE.Vector3(0, 0, 1));
  const strapX = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(-0.36 + (i / 23) * 0.72, lidTop, 0.02));
  const strapZ = Array.from({ length: 24 }, (_, i) => new THREE.Vector3(0, lidTop, -0.2 + (i / 23) * 0.55));
  lid.add(mesh(ribbonBand(strapX, across(strapX), () => 0.05, { cup: 0.05 }), tie, false));
  lid.add(mesh(ribbonBand(strapZ, strapZ.map(() => new THREE.Vector3(1, 0, 0)), () => 0.05, { cup: 0.05 }), tie, false));
  const bow = ribbonBow(tie, 0.05, { loop: 0.12, tail: 0.13, droop: 0.2 });
  bow.rotation.x = -Math.PI / 2; bow.position.set(0, lidTop + 0.012, 0.02);
  lid.add(bow);
  lid.rotation.x = 1.3; lid.position.set(0.02, 0.41, -0.47);
  group.add(lid);
  // A few loose in front, as if just taken out.
  ([[6, -0.27, 0.52], [2, -0.03, 0.62], [4, 0.24, 0.56], [0, 0.44, 0.33]] as const).forEach(([k, x, z]) => { const b = make(k); b.position.set(x, 0, z); b.rotation.y += x * 0.8; group.add(b); });
  group.scale.setScalar(1.15);
  return still(new THREE.Group().add(group), 0.66);
}

/** Chocolate-dipped strawberries on a little porcelain plate, drizzled in white chocolate. */
function strawberries(_color: string, rnd: () => number): GiftPiece {
  const group = new THREE.Group();
  group.add(mesh(lathe([[0, 0.004], [0.2, 0.004], [0.25, 0.014], [0.27, 0.03], [0.265, 0.034], [0.22, 0.02], [0, 0.018]], 48), porcelain()));
  const seeds = paint(128, (g, s) => {
    g.fillStyle = "#c8182a"; g.fillRect(0, 0, s, s);
    const r = random(5);
    for (let i = 0; i < 160; i++) { g.fillStyle = "#f2d36b"; g.beginPath(); g.ellipse(r() * s, r() * s, 1.6, 2.4, 0, 0, Math.PI * 2); g.fill(); }
  });
  const berry = physical({ color: "#ffffff", map: seeds, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const body = lathe([[0, 0], [0.018, 0.008], [0.03, 0.025], [0.042, 0.05], [0.048, 0.075], [0.046, 0.1], [0.036, 0.118], [0.015, 0.126], [0, 0.128]], 28);
  const dip = lathe([[0, -0.003], [0.021, 0.006], [0.034, 0.024], [0.045, 0.048], [0.047, 0.056], [0.045, 0.058]], 28);
  const dark = chocolate(), white = physical({ color: "#f4ebdb", roughness: 0.4, clearcoat: 0.3 }), leaf = physical({ color: "#3f7a2c", roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    b.add(mesh(body, berry), mesh(dip, dark));
    // A zigzag of white chocolate across the dipped half.
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 14; k++) { const a = k * 0.9; pts.push(new THREE.Vector3(Math.cos(a) * 0.05, 0.018 + k * 0.0035, Math.sin(a) * 0.05)); }
    b.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0035, 5), white, false));
    for (let k = 0; k < 6; k++) {
      const l = mesh(new THREE.ConeGeometry(0.014, 0.05, 4), leaf, false);
      l.position.set(Math.cos(k) * 0.02, 0.128, Math.sin(k) * 0.02); l.rotation.set(Math.sin(k) * 1.2, 0, -Math.cos(k) * 1.2); b.add(l);
    }
    // Lying on their sides round the plate, tips inward.
    const a = (i / 5) * Math.PI * 2 + 0.3;
    b.scale.setScalar(1.3);
    b.rotation.set(0, -a, Math.PI / 2 - 0.15); b.position.set(Math.cos(a) * 0.12, 0.078, Math.sin(a) * 0.12);
    b.rotateY(rnd() * 0.6);
    group.add(b);
  }
  return still(group, 0.29);
}

/** French macarons in soft pastels, a little tower of them and a few leaning beside it. */
function macarons(color: string | undefined, rnd: () => number): GiftPiece {
  const group = new THREE.Group();
  const shellGeo = lathe([[0, 0.022], [0.03, 0.021], [0.045, 0.016], [0.05, 0.008], [0.051, 0.002], [0.049, 0], [0, 0]], 32);
  const footGeo = new THREE.TorusGeometry(0.047, 0.006, 6, 32).rotateX(Math.PI / 2);
  const fillGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.014, 28);
  const tints = color ? [color, new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.3).getStyle()] : ["#f4b6c8", "#bfe3cf", "#d9c6f0", "#f7e3a1", "#f6c9a8"];
  const cream = physical({ color: "#fbf3e6", roughness: 0.55 });
  const make = (tint: string) => {
    const m = new THREE.Group(), shell = physical({ color: tint, roughness: 0.62, sheen: 0.5, sheenColor: new THREE.Color("#ffffff") });
    const top = mesh(shellGeo, shell); top.position.y = 0.024;
    const bottom = mesh(shellGeo, shell); bottom.rotation.x = Math.PI; bottom.position.y = 0.017;
    const f1 = mesh(footGeo, shell); f1.position.y = 0.026; f1.scale.set(1, 0.7, 1);
    const f2 = mesh(footGeo, shell); f2.position.y = 0.016; f2.scale.set(1, 0.7, 1);
    const fill = mesh(fillGeo, cream); fill.position.y = 0.0205;
    m.add(top, bottom, f1, f2, fill);
    return m;
  };
  group.add(mesh(lathe([[0, 0.004], [0.2, 0.004], [0.24, 0.014], [0.25, 0.026], [0.21, 0.016], [0, 0.014]], 48), porcelain()));
  for (let i = 0; i < 4; i++) { const m = make(tints[i % tints.length]); m.position.set(-0.04, 0.016 + i * 0.047, -0.02); m.rotation.y = rnd() * 6; group.add(m); }
  for (let i = 0; i < 4; i++) {
    const m = make(tints[(i + 2) % tints.length]), a = 0.9 + i * 1.1;
    m.position.set(Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15); m.rotation.set(0, -a, 1.25); m.rotateZ(0); group.add(m);
  }
  return still(group, 0.26);
}

/** A big sitting teddy bear (plush.ts): realistic plush in one of several colors and poses, a satin bow at its neck. */
function teddy(color: string | undefined, seed: number): GiftPiece {
  const bear = teddyBear(color, seed);
  bear.scale.setScalar(1.45); // (a proper armful; inside its own group, since the scene sets the outer one's scale)
  return still(new THREE.Group().add(bear), 0.45);
}

/**
 * Pillar candles, lit: each flame a soft teardrop with a white-hot core that bends and flickers, and a warm light that
 * flickers with it, glowing on the flowers and the floor (strongest at night, when the candles are the light).
 */
function candles(color: string, rnd: () => number, night: boolean): GiftPiece {
  const group = new THREE.Group(), wax = physical({ color, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color("#fff4e0"), emissive: new THREE.Color("#ffb46a"), emissiveIntensity: 0.0 });
  const flameGeo = lathe([[0, 0], [0.012, 0.012], [0.016, 0.03], [0.012, 0.05], [0.005, 0.068], [0, 0.078]], 16);
  const coreGeo = lathe([[0, 0], [0.006, 0.01], [0.007, 0.022], [0, 0.036]], 12);
  const flameMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb347").multiplyScalar(3), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const coreMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff6d8").multiplyScalar(5), toneMapped: false });
  const flames: THREE.Group[] = [];
  const sizes: [number, number, number, number][] = [[-0.07, 0.03, 0.27, 0.062], [0.07, -0.02, 0.19, 0.058], [0.0, 0.1, 0.12, 0.054]];
  for (const [x, z, h, r] of sizes) {
    const body = mesh(lathe([[0, 0], [r, 0], [r, h - 0.01], [r * 0.92, h], [r * 0.5, h - 0.008], [0, h - 0.01]], 36), wax);
    body.position.set(x, 0, z); group.add(body);
    const wick = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.025, 6), physical({ color: "#1a120c", roughness: 0.9 }), false);
    wick.position.set(x, h + 0.002, z); group.add(wick);
    const flame = new THREE.Group();
    const outer = new THREE.Mesh(flameGeo, flameMaterial), core = new THREE.Mesh(coreGeo, coreMaterial);
    outer.userData.noAO = core.userData.noAO = true;
    flame.add(outer, core); flame.position.set(x, h + 0.012, z); group.add(flame); flames.push(flame);
  }
  const light = new THREE.PointLight("#ffb46a", night ? 2.6 : 0.9, night ? 3.4 : 1.6, 2);
  light.position.set(0, 0.36, 0.05); group.add(light);
  const seed = rnd() * 10;
  return {
    object: group, radius: 0.2,
    update(t) {
      flames.forEach((f, i) => {
        const w = Math.sin(t * 9 + i * 2 + seed) * 0.5 + Math.sin(t * 23 + i * 5) * 0.3;
        f.scale.set(1 + w * 0.06, 1 + w * 0.12, 1 + w * 0.06); f.rotation.z = w * 0.06;
      });
      light.intensity = (night ? 2.6 : 0.9) * (1 + Math.sin(t * 13 + seed) * 0.06 + Math.sin(t * 31) * 0.04);
    },
  };
}

/** A love letter: a cream envelope lying on the floor, sealed with a red wax heart, a sprig of lavender under the seal. */
function letter(color: string): GiftPiece {
  const group = new THREE.Group();
  const paper = physical({ color: "#f6eddc", roughness: 0.85, sheen: 0.4, sheenColor: new THREE.Color("#ffffff") });
  const env = mesh(new RoundedBoxGeometry(0.44, 0.008, 0.3, 2, 0.003), paper);
  env.position.y = 0.004; group.add(env);
  // The flap: a triangle folded down over it, a hair above.
  const flapShape = new THREE.Shape([new THREE.Vector2(-0.22, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(0, -0.17)]);
  const flap = mesh(new THREE.ShapeGeometry(flapShape).rotateX(-Math.PI / 2), physical({ color: "#efe3cd", roughness: 0.85, side: THREE.DoubleSide }), false);
  flap.position.set(0, 0.0095, -0.15); group.add(flap);
  const sprig = new THREE.Group(), lav = physical({ color: "#8d76c8", roughness: 0.7 }), stalk = physical({ color: "#6f8a55", roughness: 0.7 });
  sprig.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 5).rotateZ(Math.PI / 2), stalk, false));
  for (let i = 0; i < 9; i++) { const b = mesh(new THREE.SphereGeometry(0.009, 8, 6), lav, false); b.position.set(-0.1 + i * 0.009, 0.004, (i % 2 ? 0.004 : -0.004)); sprig.add(b); }
  sprig.position.set(0.02, 0.014, 0.03); sprig.rotation.y = 0.5; group.add(sprig);
  // The seal: a puddle of wax with a soft wavy rim, a heart pressed into it.
  const waxMat = physical({ color, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const rim: [number, number][] = [[0, 0.016], [0.035, 0.016], [0.046, 0.012], [0.052, 0.005], [0.054, 0]];
  const seal = mesh(lathe(rim, 36), waxMat);
  const p = seal.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.06 * Math.sin(a * 7) * Math.min(1, Math.hypot(x, z) / 0.04); p.setX(i, x * k); p.setZ(i, z * k); }
  seal.geometry.computeVertexNormals();
  seal.position.set(0, 0.009, 0.0); group.add(seal);
  const heart = mesh(flatHeart(0.018, 0.004), waxMat, false); heart.position.set(0, 0.025, 0.002); group.add(heart);
  group.rotation.y = 0.35;
  return still(group, 0.27);
}

/** An open ring box: soft velvet, a satin cushion, and a gold ring with a diamond that catches the light. */
function ringBox(color: string): GiftPiece {
  const group = new THREE.Group(), cloth = velvet(color);
  const base = mesh(new RoundedBoxGeometry(0.17, 0.09, 0.15, 3, 0.02), cloth); base.position.y = 0.045; group.add(base);
  const cushion = mesh(new RoundedBoxGeometry(0.14, 0.03, 0.12, 3, 0.012), physical({ color: "#f8f1ea", roughness: 0.4, sheen: 0.8, sheenColor: new THREE.Color("#ffffff") }));
  cushion.position.y = 0.088; group.add(cushion);
  // The lid, open on its hinge at the back, its satin lining toward the viewer.
  const lid = new THREE.Group();
  const top = mesh(new RoundedBoxGeometry(0.17, 0.05, 0.15, 3, 0.02), cloth); top.position.set(0, 0.025, 0.075); lid.add(top);
  const lining = mesh(new THREE.PlaneGeometry(0.14, 0.12), physical({ color: "#fbf6ef", roughness: 0.35, sheen: 1, sheenColor: new THREE.Color("#ffffff"), side: THREE.DoubleSide }), false);
  lining.rotation.x = Math.PI / 2; lining.position.set(0, -0.001, 0.075); lid.add(lining);
  lid.position.set(0, 0.09, -0.075); lid.rotation.x = -1.95; group.add(lid);
  const ring = new THREE.Group();
  ring.add(mesh(new THREE.TorusGeometry(0.034, 0.0065, 16, 48), gold(0.14)));
  const prongs = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.012, 6), gold(0.14)); prongs.position.y = 0.042; ring.add(prongs);
  const diamond = physical({ color: "#ffffff", roughness: 0, metalness: 0, ior: 2.4, envMapIntensity: 6, clearcoat: 1, iridescence: 1, iridescenceIOR: 2.2, flatShading: true, specularIntensity: 1 });
  const crown = mesh(new THREE.CylinderGeometry(0.011, 0.019, 0.01, 8), diamond); crown.position.y = 0.058;
  const pavilion = mesh(new THREE.ConeGeometry(0.019, 0.02, 8), diamond); pavilion.rotation.x = Math.PI; pavilion.position.y = 0.043;
  ring.add(crown, pavilion);
  ring.position.set(0, 0.105, 0.01); group.add(ring);
  return still(group, 0.13);
}

/** Champagne for two: a bottle in gold foil with its label, and two flutes poured, their bubbles rising. */
function champagne(rnd: () => number): GiftPiece {
  const group = new THREE.Group();
  const bottleGlass = physical({ color: "#0f2a1b", roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.8 });
  const bottle = mesh(lathe([[0, 0], [0.075, 0], [0.078, 0.01], [0.078, 0.34], [0.07, 0.4], [0.04, 0.47], [0.026, 0.52], [0.024, 0.6], [0.028, 0.61], [0, 0.61]], 40), bottleGlass);
  const foil = mesh(lathe([[0.03, 0.47], [0.029, 0.52], [0.027, 0.6], [0.03, 0.618], [0, 0.622]], 32), gold(0.32));
  const label = paint(256, (g, s) => {
    g.fillStyle = "#f6ecd6"; g.fillRect(0, 0, s, s);
    g.strokeStyle = "#b99343"; g.lineWidth = 6; g.strokeRect(10, 40, s - 20, s - 80);
    g.fillStyle = "#7a5a1e"; g.font = "italic 64px Georgia, serif"; g.textAlign = "center"; g.fillText("Amour", s / 2, s / 2 + 10);
    g.font = "22px Georgia, serif"; g.fillText("BRUT · ROSÉ", s / 2, s / 2 + 50);
  });
  const band = mesh(new THREE.CylinderGeometry(0.0795, 0.0795, 0.13, 40, 1, true, -0.9, 1.8), physical({ map: label, roughness: 0.6, side: THREE.DoubleSide }), false);
  band.position.y = 0.2;
  const b = new THREE.Group(); b.add(bottle, foil, band); b.position.set(-0.12, 0, -0.05); b.rotation.y = 0.25;
  group.add(b);
  const flute = lathe([[0, 0], [0.045, 0], [0.046, 0.004], [0.006, 0.008], [0.004, 0.13], [0.012, 0.14], [0.026, 0.19], [0.03, 0.26], [0.03, 0.33], [0.0285, 0.33], [0.0285, 0.26], [0.0245, 0.19], [0.011, 0.145], [0, 0.145]], 36);
  const wine = lathe([[0, 0.146], [0.011, 0.147], [0.024, 0.192], [0.0275, 0.25], [0.0275, 0.27], [0, 0.27]], 28);
  const glassMat = glass("#f4f8ff", 0.34), wineMat = physical({ color: "#f3cf6e", roughness: 0.05, transparent: true, opacity: 0.88, depthWrite: false, emissive: new THREE.Color("#e0a93a"), emissiveIntensity: 0.25 });
  const bubbles: THREE.Points[] = [];
  for (const [x, z, a] of [[0.07, 0.08, -0.12], [0.16, 0.0, 0.1]] as const) {
    const f = new THREE.Group();
    const w = new THREE.Mesh(wine, wineMat); w.renderOrder = 3; w.userData.noAO = true;
    const g = new THREE.Mesh(flute, glassMat); g.renderOrder = 4; g.userData.noAO = true;
    const pts = new Float32Array(30 * 3);
    for (let i = 0; i < 30; i++) { pts[i * 3] = (rnd() - 0.5) * 0.03; pts[i * 3 + 1] = 0.15 + rnd() * 0.11; pts[i * 3 + 2] = (rnd() - 0.5) * 0.03; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#fffbe8", size: 0.006, transparent: true, opacity: 0.8, depthWrite: false }));
    p.material.userData.own = true; p.userData.noAO = true;
    f.add(w, g, p); f.position.set(x, 0, z); f.rotation.z = a; group.add(f); bubbles.push(p);
  }
  return {
    object: group, radius: 0.3,
    update(t) {
      for (const p of bubbles) {
        const a = p.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) { let y = a.getY(i) + 0.0011; if (y > 0.265) y = 0.15; a.setY(i, y); }
        a.needsUpdate = true;
      }
      void t;
    },
  };
}

/** Balloons on strings, tied to a little weight on the floor: puffy foil hearts, or round latex ones, bobbing gently. */
function balloons(color: string | undefined, hearts: boolean, rise: number): GiftPiece {
  const group = new THREE.Group();
  const tints = color ? [color, color, new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35).getStyle()] : hearts ? ["#d8203f", "#f05a7e", "#e9c46a"] : ["#f28fb0", "#ffffff", "#f6c2d4"];
  const heartGeo = new THREE.ExtrudeGeometry(heartShape(0.16), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 8, curveSegments: 32 }).translate(0, 0, -0.03);
  const roundGeo = new THREE.SphereGeometry(0.17, 36, 26).scale(1, 1.18, 1);
  const stringMat = new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.7 });
  const weight = mesh(new THREE.ExtrudeGeometry(heartShape(0.045), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }), gold(0.25));
  weight.position.set(0, 0.06, 0); group.add(weight);
  const tops = [new THREE.Vector3(-0.22, rise, -0.12), new THREE.Vector3(0.18, rise + 0.32, -0.2), new THREE.Vector3(0.02, rise + 0.62, -0.05)];
  const items: { b: THREE.Object3D; s: THREE.Mesh; top: THREE.Vector3; phase: number }[] = [];
  tops.forEach((top, i) => {
    const material = hearts ? physical({ color: tints[i], metalness: 0.85, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 })
      : physical({ color: tints[i], roughness: 0.25, clearcoat: 0.8, sheen: 0.3, transmission: 0, transparent: false });
    const b = mesh(hearts ? heartGeo : roundGeo, material);
    b.position.copy(top);
    group.add(b);
    const s = new THREE.Mesh(new THREE.BufferGeometry(), stringMat); group.add(s);
    items.push({ b, s, top, phase: i * 1.9 });
  });
  const knot = new THREE.Vector3();
  const update = (t: number) => {
    for (const it of items) {
      it.b.position.set(it.top.x + Math.sin(t * 0.7 + it.phase) * 0.05, it.top.y + Math.sin(t * 1.1 + it.phase) * 0.04, it.top.z + Math.cos(t * 0.6 + it.phase) * 0.04);
      it.b.rotation.set(Math.sin(t * 0.5 + it.phase) * 0.12, Math.sin(t * 0.4 + it.phase) * 0.35, Math.sin(t * 0.8 + it.phase) * 0.08);
      knot.copy(it.b.position).add(new THREE.Vector3(0, hearts ? -0.2 : -0.21, 0).applyEuler(it.b.rotation));
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(knot.x * 0.4 + 0.03, knot.y * 0.45, knot.z * 0.4), knot);
      it.s.geometry.dispose();
      it.s.geometry = new THREE.TubeGeometry(curve, 24, 0.0025, 4);
    }
  };
  update(0);
  return { object: group, radius: 0.12, update, floats: true };
}

/** A little cake on a porcelain stand: smooth frosting with drips, strawberries on top (and a candle for a birthday). */
function cake(color: string, birthday: boolean): GiftPiece {
  const group = new THREE.Group();
  group.add(mesh(lathe([[0, 0], [0.09, 0], [0.1, 0.01], [0.04, 0.03], [0.03, 0.1], [0.05, 0.12], [0.27, 0.13], [0.28, 0.145], [0.26, 0.15], [0, 0.148]], 48), porcelain()));
  const frosting = physical({ color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: new THREE.Color("#ffffff") });
  const body = mesh(lathe([[0, 0.15], [0.21, 0.15], [0.215, 0.16], [0.215, 0.31], [0.205, 0.322], [0, 0.324]], 56), frosting);
  group.add(body);
  const drip = physical({ color: new THREE.Color(color).multiplyScalar(0.82).getStyle(), roughness: 0.25, clearcoat: 0.7 });
  const rim = mesh(new THREE.TorusGeometry(0.205, 0.016, 10, 64).rotateX(Math.PI / 2), drip); rim.position.y = 0.316; group.add(rim);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, len = 0.03 + ((i * 37) % 5) * 0.012;
    const d = mesh(new THREE.CapsuleGeometry(0.011, len, 4, 8), drip); d.position.set(Math.cos(a) * 0.216, 0.312 - len / 2, Math.sin(a) * 0.216); group.add(d);
  }
  const berry = physical({ color: "#c8182a", roughness: 0.32, clearcoat: 0.6 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4, s = mesh(new THREE.SphereGeometry(0.034, 16, 12), berry);
    s.scale.set(1, 1.2, 1); s.position.set(Math.cos(a) * 0.12, 0.35, Math.sin(a) * 0.12); group.add(s);
  }
  if (birthday) {
    const stick = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 10), physical({ color: "#f5a3bd", roughness: 0.5 })); stick.position.set(0, 0.375, 0); group.add(stick);
    const flame = new THREE.Mesh(lathe([[0, 0], [0.01, 0.01], [0.012, 0.024], [0, 0.05]], 12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc46b").multiplyScalar(3), toneMapped: false }));
    flame.position.set(0, 0.43, 0); flame.userData.noAO = true; group.add(flame);
  }
  return still(group, 0.29);
}

/** A perfume bottle: faceted glass, rose-tinted scent inside, a gold cap. */
function perfume(color: string): GiftPiece {
  const group = new THREE.Group();
  const scent = mesh(new RoundedBoxGeometry(0.115, 0.12, 0.05, 3, 0.012), physical({ color, roughness: 0.1, transparent: true, opacity: 0.85, depthWrite: false, emissive: new THREE.Color(color), emissiveIntensity: 0.08 }), false);
  scent.position.y = 0.075; scent.renderOrder = 3; scent.userData.noAO = true;
  const bottle = mesh(new RoundedBoxGeometry(0.14, 0.17, 0.07, 3, 0.02), glass("#ffffff", 0.3), true);
  bottle.position.y = 0.085; bottle.renderOrder = 4; bottle.userData.noAO = true;
  const neck = mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.02, 16), gold(0.2)); neck.position.y = 0.18;
  const cap = mesh(new RoundedBoxGeometry(0.07, 0.06, 0.05, 3, 0.012), gold(0.18)); cap.position.y = 0.215;
  group.add(scent, bottle, neck, cap);
  group.rotation.y = -0.4;
  return still(group, 0.1);
}

/** Builds one gift. `color`: what the prompt said for it, if anything. `rise`: how high balloons float. */
export function giftPiece(kind: GiftProp, color: string | undefined, o: { seed: number; night: boolean; rise: number; hearts: boolean; birthday: boolean }): GiftPiece {
  const rnd = random(o.seed);
  switch (kind) {
    case "chocolates": return chocolates(color ?? "#b3122a", rnd);
    case "strawberries": return strawberries(color ?? "#c8182a", rnd);
    case "macarons": return macarons(color, rnd);
    case "teddy": return teddy(color, o.seed);
    case "candles": return candles(color ?? "#f4ead8", rnd, o.night);
    case "letter": return letter(color ?? "#a3162b");
    case "ring": return ringBox(color ?? "#7a1028");
    case "champagne": return champagne(rnd);
    case "balloons": return balloons(color, o.hearts, o.rise);
    case "cake": return cake(color ?? "#fbe3ea", o.birthday);
    case "perfume": return perfume(color ?? "#f3a6c0");
    case "cranes": case "paperheart": case "boat": case "luckystars": return foldedPiece(kind, color, o.seed);
  }
}
