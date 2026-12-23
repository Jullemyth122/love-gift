// Hyper-Realistic Botanical 3D Holiday Tree Designer ("Pineprint"-inspired) + Storybook Christmas Houses World.
// Built with 100% procedural instanced conifer needle sprigs (1 draw call for ~1,650 layered evergreen boughs),
// 340 twinkling micro fairy lights (1 instanced draw call), sculpted 3D faceted golden star topper,
// 8 charming sculpted 3D designer ornaments (gadrooned porcelain baubles, tiny vintage camera, chubby snowman,
// toadstool mushroom, frosted cupcake, mochi snow bunny, mini gingerbread house, candy cane & golden bell),
// living prompt-colored flowers, wrapped Christmas presents, and a combinable snowy Christmas Houses Village!
import * as THREE from "three";
import { colorFor, mix, toneFor, type FlowerSpec, type HolidayTreeSpecies, type HolidayTreeWorld } from "@/lib/flower-spec";
import { paint, random } from "./flora";
import { gardenFlower, picker, type Arrangement, type Kit } from "./arrangements";

interface TreePalette {
  innerDark: THREE.Color;
  midNeedle: THREE.Color;
  tipLight: THREE.Color;
  frostMix: number;
  frostColor: THREE.Color;
  bark: string;
}

const TREE_PALETTES: Record<HolidayTreeSpecies, TreePalette> = {
  classicFir: {
    innerDark: new THREE.Color("#102b17"),
    midNeedle: new THREE.Color("#23552a"),
    tipLight: new THREE.Color("#497e3f"),
    frostMix: 0,
    frostColor: new THREE.Color("#eef6ff"),
    bark: "#4a3222",
  },
  frostedPine: {
    innerDark: new THREE.Color("#143322"),
    midNeedle: new THREE.Color("#255a3b"),
    tipLight: new THREE.Color("#639c7d"),
    frostMix: 0.44,
    frostColor: new THREE.Color("#f4f9ff"),
    bark: "#553e2e",
  },
  blueSpruce: {
    innerDark: new THREE.Color("#12313b"),
    midNeedle: new THREE.Color("#2b606e"),
    tipLight: new THREE.Color("#79aebd"),
    frostMix: 0.14,
    frostColor: new THREE.Color("#e4f3fa"),
    bark: "#4b382d",
  },
};

/**
 * Builds a single lush 3D evergreen pine-needle bough sprig with 18 feathered 3D needle leaflets radiating along
 * a tapered shoot (both left/right chevron sweep AND upward 3D cross-vanes so boughs look plush from every angle).
 */
function createNeedleBoughGeometry(pal: TreePalette): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();

  const pushTri = (
    ax: number, ay: number, az: number, ca: THREE.Color,
    bx: number, by: number, bz: number, cb: THREE.Color,
    cx: number, cy: number, cz: number, cc: THREE.Color,
  ) => {
    const base = pos.length / 3;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    idx.push(base, base + 1, base + 2);
  };

  const cBase = new THREE.Color();
  const cMid = new THREE.Color();
  const cTip = new THREE.Color();

  // 7 pairs of side-swept needles + 4 upward-angled 3D volume needle crests along +Z (0 -> 0.34)
  const pairs = 7;
  for (let i = 0; i < pairs; i++) {
    const u = i / (pairs - 1);
    const z0 = u * 0.25;
    const len = (0.125 - u * 0.045) * (0.85 + Math.sin(u * Math.PI) * 0.3);
    const width = 0.028 * (1 - u * 0.25);
    const sweepZ = len * 0.68;
    const spreadX = len * 0.78;
    const liftY = (0.018 + (i % 2) * 0.022) * (1 - u * 0.35);

    cBase.copy(pal.innerDark).lerp(pal.midNeedle, u * 0.55);
    cMid.copy(pal.midNeedle).lerp(pal.tipLight, 0.35 + u * 0.4);
    cTip.copy(pal.tipLight);
    if (pal.frostMix > 0.01) {
      cMid.lerp(pal.frostColor, pal.frostMix * (0.22 + u * 0.32));
      cTip.lerp(pal.frostColor, pal.frostMix * (0.58 + u * 0.36));
    }

    for (const s of [-1, 1] as const) {
      // Feathered diamond needle cluster (2 tris)
      const tipX = s * spreadX;
      const tipY = liftY + (s > 0 ? 0.008 : -0.004);
      const tipZ = z0 + sweepZ;
      const m1X = s * spreadX * 0.48;
      const m1Y = liftY * 0.75 + 0.012;
      const m1Z = z0 + sweepZ * 0.36 + width;
      const m2X = s * spreadX * 0.44;
      const m2Y = liftY * 0.45 - 0.010;
      const m2Z = z0 + sweepZ * 0.36 - width;

      pushTri(0, 0, z0, cBase, m1X, m1Y, m1Z, cMid, tipX, tipY, tipZ, cTip);
      pushTri(0, 0, z0, cBase, tipX, tipY, tipZ, cTip, m2X, m2Y, m2Z, cMid);
    }

    // Upper 3D volume needle crest on alternate nodes so boughs have real plush thickness
    if (i % 2 === 0 || i === pairs - 1) {
      const crestH = 0.068 * (1 - u * 0.28);
      const crestZ = z0 + 0.088;
      const tiltX = (i % 4 === 0 ? 1 : -1) * 0.028;
      c.copy(cTip);
      if (pal.frostMix > 0.01) c.lerp(pal.frostColor, pal.frostMix * 0.45);
      pushTri(-0.022, 0.004, z0, cBase, 0.022, 0.004, z0 + 0.024, cMid, tiltX, crestH, crestZ, c);
    }
  }

  // Pointed terminal leading shoot tip
  cTip.copy(pal.tipLight);
  if (pal.frostMix > 0.01) cTip.lerp(pal.frostColor, pal.frostMix * 0.85);
  pushTri(-0.026, 0.008, 0.23, pal.midNeedle, 0.026, 0.008, 0.23, pal.midNeedle, 0, 0.024, 0.365, cTip);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Smoothly ribbed "Gadrooned" ceramic porcelain bauble geometry (matches Pineprint's signature bauble). */
function createGadroonedBaubleGeometry(radius = 0.068) {
  const g = new THREE.SphereGeometry(radius, 24, 16);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rHoriz = Math.hypot(x, z);
    const phi = Math.atan2(z, x);
    const latMask = Math.max(0, 1 - (y / radius) ** 2);
    // 10 crisp melon-ribbed porcelain flutes + subtle teardrop ornament taper
    const rib = 1 + 0.095 * Math.cos(phi * 10) * latMask;
    const taper = 1 + (y < 0 ? 0.06 * (-y / radius) : -0.04 * (y / radius));
    if (rHoriz > 1e-4) {
      pos.setX(i, x * rib * taper);
      pos.setZ(i, z * rib * taper);
    }
    pos.setY(i, y * 1.07);
  }
  g.computeVertexNormals();
  return g;
}

/** 3D beveled 5-pointed crystalline golden star topper (faceted front & back ridges). */
function createFacetedStarGeometry(outerR = 0.165, innerR = 0.070, depth = 0.046) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI * 0.5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos: number[] = [];
  const idx: number[] = [];
  // Center front (0) and center back (1)
  pos.push(0, 0, depth, 0, 0, -depth);
  for (const [x, y] of pts) pos.push(x, y, 0);
  for (let i = 0; i < 10; i++) {
    const a = 2 + i;
    const b = 2 + ((i + 1) % 10);
    idx.push(0, a, b);
    idx.push(1, b, a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Miniature brass crown cap + gold wire hanging ring shared across all sculpted ornaments. */
function addOrnamentCap(parent: THREE.Group, topY: number, brassMat: THREE.Material) {
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.020, 0.018, 10), brassMat);
  cap.position.y = topY + 0.008;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0032, 6, 12), brassMat);
  ring.position.y = topY + 0.026;
  parent.add(cap, ring);
}

type OrnamentKind = "bauble" | "camera" | "snowman" | "mushroom" | "gingerbread" | "cupcake" | "bunny" | "candycane" | "bell";

interface SharedOrnamentAssets {
  gadroonedGeo: THREE.BufferGeometry;
  brassMat: THREE.MeshStandardMaterial;
  whitePorcelain: THREE.MeshPhysicalMaterial;
  redPorcelain: THREE.MeshPhysicalMaterial;
  pinkPorcelain: THREE.MeshPhysicalMaterial;
  goldPorcelain: THREE.MeshPhysicalMaterial;
  cobaltPorcelain: THREE.MeshPhysicalMaterial;
  emeraldPorcelain: THREE.MeshPhysicalMaterial;
  darkCharcoal: THREE.MeshStandardMaterial;
  silverMetal: THREE.MeshStandardMaterial;
  gingerMat: THREE.MeshStandardMaterial;
  carrotMat: THREE.MeshStandardMaterial;
  glowWinMat: THREE.MeshBasicMaterial;
  candyStripeTex: THREE.CanvasTexture;
}

function makeSharedOrnamentAssets(): SharedOrnamentAssets {
  const candyStripeTex = paint(128, (g, s) => {
    g.fillStyle = "#fff9f5";
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#d92032";
    for (let y = -s; y < s * 2; y += 26) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y + 36);
      g.lineTo(s, y + 48);
      g.lineTo(0, y + 12);
      g.closePath();
      g.fill();
    }
  });
  candyStripeTex.wrapS = candyStripeTex.wrapT = THREE.RepeatWrapping;
  candyStripeTex.colorSpace = THREE.SRGBColorSpace;

  return {
    gadroonedGeo: createGadroonedBaubleGeometry(0.064),
    brassMat: new THREE.MeshStandardMaterial({ color: "#e5be67", metalness: 0.85, roughness: 0.24 }),
    whitePorcelain: new THREE.MeshPhysicalMaterial({ color: "#fbf9f6", roughness: 0.20, clearcoat: 0.85, clearcoatRoughness: 0.14 }),
    redPorcelain: new THREE.MeshPhysicalMaterial({ color: "#c9203a", roughness: 0.16, metalness: 0.12, clearcoat: 0.92, clearcoatRoughness: 0.10 }),
    pinkPorcelain: new THREE.MeshPhysicalMaterial({ color: "#eb7898", roughness: 0.18, clearcoat: 0.90, clearcoatRoughness: 0.12 }),
    goldPorcelain: new THREE.MeshPhysicalMaterial({ color: "#e6b446", roughness: 0.18, metalness: 0.55, clearcoat: 0.85 }),
    cobaltPorcelain: new THREE.MeshPhysicalMaterial({ color: "#2d60b8", roughness: 0.18, metalness: 0.15, clearcoat: 0.90 }),
    emeraldPorcelain: new THREE.MeshPhysicalMaterial({ color: "#1d7a4c", roughness: 0.18, metalness: 0.12, clearcoat: 0.88 }),
    darkCharcoal: new THREE.MeshStandardMaterial({ color: "#22262e", roughness: 0.45, metalness: 0.15 }),
    silverMetal: new THREE.MeshStandardMaterial({ color: "#dfe5ee", roughness: 0.22, metalness: 0.82 }),
    gingerMat: new THREE.MeshStandardMaterial({ color: "#b86b35", roughness: 0.65 }),
    carrotMat: new THREE.MeshStandardMaterial({ color: "#f06e1e", roughness: 0.45 }),
    glowWinMat: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe59e").multiplyScalar(1.35) }),
    candyStripeTex,
  };
}

/** Sculpts one of the charming Pineprint-inspired 3D holiday ornaments anchored cleanly at its top hanging ring. */
function buildSculptedOrnament(kind: OrnamentKind, assets: SharedOrnamentAssets, variantIdx: number, accentHex?: string): THREE.Group {
  const pivot = new THREE.Group();
  const body = new THREE.Group();
  pivot.add(body);

  if (kind === "bauble") {
    const mats = [assets.redPorcelain, assets.goldPorcelain, assets.pinkPorcelain, assets.cobaltPorcelain, assets.emeraldPorcelain, assets.whitePorcelain];
    let mat: THREE.Material = mats[variantIdx % mats.length];
    if (accentHex && variantIdx % 3 === 0) {
      mat = new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.16, metalness: 0.14, clearcoat: 0.92, clearcoatRoughness: 0.10 });
    }
    const sphere = new THREE.Mesh(assets.gadroonedGeo, mat);
    sphere.position.y = -0.088;
    // Delicate gold equator band on gadrooned berry baubles
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0045, 6, 20), assets.brassMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = -0.088;
    body.add(sphere, band);
    addOrnamentCap(body, -0.022, assets.brassMat);
  } else if (kind === "camera") {
    // Tiny vintage retro camera (silver top deck, charcoal leatherette body, protruding lens barrel, red shutter)
    const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.072, 0.052), assets.darkCharcoal);
    camBody.position.y = -0.074;
    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.120, 0.020, 0.054), assets.silverMetal);
    topPlate.position.y = -0.032;
    const prism = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.044), assets.silverMetal);
    prism.position.set(0, -0.018, 0);
    const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), assets.redPorcelain);
    shutter.position.set(0.038, -0.019, 0.004);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.029, 0.034, 14).rotateX(Math.PI * 0.5), assets.silverMetal);
    barrel.position.set(0.004, -0.074, 0.036);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.008, 12).rotateX(Math.PI * 0.5),
      new THREE.MeshPhysicalMaterial({ color: "#1a3b68", roughness: 0.06, metalness: 0.3, clearcoat: 1 }),
    );
    glass.position.set(0.004, -0.074, 0.051);
    const flash = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.012, 0.008), assets.whitePorcelain);
    flash.position.set(-0.038, -0.032, 0.028);
    body.add(camBody, topPlate, prism, shutter, barrel, glass, flash);
    addOrnamentCap(body, -0.008, assets.brassMat);
  } else if (kind === "snowman") {
    // Chubby mini snowman with carrot nose, coal eyes, scarlet scarf & tiny top hat
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), assets.whitePorcelain);
    belly.position.y = -0.124;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), assets.whitePorcelain);
    head.position.y = -0.060;
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0085, 6, 14), assets.redPorcelain);
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.y = -0.086;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.006, 10), assets.darkCharcoal);
    brim.position.y = -0.028;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.022, 0.028, 10), assets.darkCharcoal);
    hat.position.y = -0.013;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.024, 7).rotateX(Math.PI * 0.5), assets.carrotMat);
    nose.position.set(0, -0.058, 0.042);
    for (const sx of [-0.012, 0.012]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), assets.darkCharcoal);
      eye.position.set(sx, -0.050, 0.031);
      body.add(eye);
    }
    body.add(belly, head, scarf, brim, hat, nose);
    addOrnamentCap(body, 0.002, assets.brassMat);
  } else if (kind === "mushroom") {
    // Classic red-capped spotted toadstool mushroom
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 0.074, 12), assets.whitePorcelain);
    stem.position.y = -0.112;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), assets.redPorcelain);
    cap.position.y = -0.082;
    const gill = new THREE.Mesh(new THREE.CircleGeometry(0.055, 14).rotateX(Math.PI * 0.5), assets.whitePorcelain);
    gill.position.y = -0.082;
    body.add(stem, cap, gill);
    for (let s = 0; s < 7; s++) {
      const a = (s / 7) * Math.PI * 2;
      const elev = 0.42 + (s % 2) * 0.35;
      const r = 0.056;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 6, 6), assets.whitePorcelain);
      dot.position.set(Math.cos(a) * Math.cos(elev) * r, -0.082 + Math.sin(elev) * r, Math.sin(a) * Math.cos(elev) * r);
      body.add(dot);
    }
    addOrnamentCap(body, -0.024, assets.brassMat);
  } else if (kind === "gingerbread") {
    // Mini cozy gingerbread cottage ornament with frosted icing roof & glowing window
    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.072, 0.074), assets.gingerMat);
    walls.position.y = -0.104;
    const roofGeo = new THREE.ConeGeometry(0.072, 0.064, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roof = new THREE.Mesh(roofGeo, assets.whitePorcelain);
    roof.position.y = -0.038;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.008), assets.redPorcelain);
    door.position.set(0, -0.122, 0.038);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.008), assets.glowWinMat);
    win.position.set(0, -0.084, 0.038);
    body.add(walls, roof, door, win);
    addOrnamentCap(body, -0.008, assets.brassMat);
  } else if (kind === "cupcake") {
    // Frosted holiday cupcake with pleated liner, swirled strawberry cream & cherry
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.030, 0.050, 14), assets.goldPorcelain);
    cup.position.y = -0.116;
    const frost1 = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), assets.pinkPorcelain);
    frost1.scale.set(1, 0.72, 1);
    frost1.position.y = -0.080;
    const frost2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), assets.whitePorcelain);
    frost2.position.y = -0.052;
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), assets.redPorcelain);
    cherry.position.y = -0.024;
    body.add(cup, frost1, frost2, cherry);
    addOrnamentCap(body, -0.014, assets.brassMat);
  } else if (kind === "bunny") {
    // Mochi snow bunny with tall pink-lined ears
    const bBody = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), assets.whitePorcelain);
    bBody.scale.set(1.06, 0.94, 0.96);
    bBody.position.y = -0.110;
    const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), assets.whitePorcelain);
    bHead.position.y = -0.058;
    for (const sx of [-0.014, 0.014]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.026, 4, 8), assets.whitePorcelain);
      ear.position.set(sx, -0.018, 0);
      ear.rotation.z = sx * -5;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.018, 4, 6), assets.pinkPorcelain);
      inner.position.set(sx, -0.018, 0.005);
      inner.rotation.z = sx * -5;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), assets.darkCharcoal);
      eye.position.set(sx * 0.9, -0.054, 0.031);
      body.add(ear, inner, eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), assets.pinkPorcelain);
    nose.position.set(0, -0.062, 0.034);
    body.add(bBody, bHead, nose);
    addOrnamentCap(body, -0.014, assets.brassMat);
  } else if (kind === "candycane") {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.155, 0),
      new THREE.Vector3(0, -0.062, 0),
      new THREE.Vector3(0.006, -0.028, 0),
      new THREE.Vector3(0.030, -0.020, 0),
      new THREE.Vector3(0.044, -0.042, 0),
    ]);
    const mat = new THREE.MeshPhysicalMaterial({ map: assets.candyStripeTex, roughness: 0.22, clearcoat: 0.78 });
    const cane = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.012, 8, false), mat);
    body.add(cane);
    addOrnamentCap(body, -0.014, assets.brassMat);
  } else {
    // Spun brass holiday bell
    const bell = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.008, 0.0),
      new THREE.Vector2(0.022, -0.012),
      new THREE.Vector2(0.030, -0.052),
      new THREE.Vector2(0.048, -0.088),
      new THREE.Vector2(0.052, -0.096),
      new THREE.Vector2(0.044, -0.098),
    ], 16), assets.goldPorcelain);
    bell.position.y = -0.024;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), assets.brassMat);
    clapper.position.y = -0.122;
    body.add(bell, clapper);
    addOrnamentCap(body, -0.024, assets.brassMat);
  }

  return pivot;
}

/** Builds a crisp fluted white ceramic planter pot (matches Pineprint studio tree base). */
function buildFlutedCeramicPot(radiusTop = 0.34, radiusBot = 0.25, height = 0.36) {
  const potGroup = new THREE.Group();
  const potGeo = new THREE.CylinderGeometry(radiusTop, radiusBot, height, 32, 4);
  const pos = potGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const phi = Math.atan2(z, x);
    if (Math.abs(y) < height * 0.48) {
      const flute = 1 + 0.028 * Math.cos(phi * 20);
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
    }
  }
  potGeo.computeVertexNormals();
  const potMat = new THREE.MeshPhysicalMaterial({ color: "#f5f4f0", roughness: 0.24, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const pot = new THREE.Mesh(potGeo, potMat);
  pot.position.y = height * 0.5;
  pot.castShadow = true;
  pot.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusTop, 0.022, 8, 28).rotateX(Math.PI * 0.5), potMat);
  rim.position.y = height;
  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(radiusTop - 0.012, 20).rotateX(-Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: "#2d2118", roughness: 0.95 }),
  );
  soil.position.y = height - 0.015;
  potGroup.add(pot, rim, soil);
  return potGroup;
}

/** Builds a wrapped holiday present box with crisp satin ribbon bands and twin bow loops. */
function buildWrappedGift(w: number, h: number, d: number, boxHex: string, ribHex: string) {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: boxHex, roughness: 0.58 });
  const ribMat = new THREE.MeshStandardMaterial({ color: ribHex, roughness: 0.28, metalness: 0.25 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  box.position.y = h * 0.5;
  box.castShadow = true;
  box.receiveShadow = true;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.018, h * 0.22, d + 0.018), boxMat);
  lid.position.y = h - h * 0.10;
  lid.castShadow = true;
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, h + 0.012, 0.036), ribMat);
  r1.position.y = h * 0.5 + 0.004;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.036, h + 0.012, d + 0.024), ribMat);
  r2.position.y = h * 0.5 + 0.004;
  g.add(box, lid, r1, r2);
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.013, 6, 14), ribMat);
    loop.position.set(sx * 0.038, h + 0.032, 0);
    loop.rotation.set(0.18, sx * 0.35, sx * -0.25);
    loop.scale.set(1.15, 0.72, 0.8);
    g.add(loop);
  }
  return g;
}

/**
 * Procedurally generates a storybook European Christmas Houses Village semicircle curving warmly behind
 * the hero Botanical Holiday Tree (snow-laden pitched roofs, glowing mullioned windows, festive wreaths,
 * stone chimneys with gentle drifting smoke, glowing Victorian streetlamps, wooden fences & pine grove).
 */
function buildChristmasHousesVillage(night: boolean, sunset: boolean, seed: number) {
  const village = new THREE.Group();
  const rnd = random(seed ^ 0x71c9);

  // Subtle snowy cobblestone courtyard disc right beneath the hero tree
  const plazaTex = paint(512, (g, s) => {
    g.fillStyle = night ? "#8ea8cc" : sunset ? "#edd8cf" : "#edf4fb";
    g.fillRect(0, 0, s, s);
    const r2 = random(seed + 19);
    for (let i = 0; i < 420; i++) {
      const a = r2() * Math.PI * 2;
      const dist = Math.sqrt(r2()) * (s * 0.44);
      const x = s * 0.5 + Math.cos(a) * dist;
      const y = s * 0.5 + Math.sin(a) * dist;
      const rw = 8 + r2() * 14, rh = 6 + r2() * 11;
      g.fillStyle = r2() > 0.45 ? "rgba(182, 198, 218, 0.36)" : "rgba(255, 255, 255, 0.52)";
      g.beginPath();
      g.ellipse(x, y, rw * 0.5, rh * 0.5, a, 0, Math.PI * 2);
      g.fill();
    }
    const edge = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.28, s * 0.5, s * 0.5, s * 0.5);
    edge.addColorStop(0, "rgba(255,255,255,0)");
    edge.addColorStop(1, night ? "rgba(165,190,224,0.85)" : "rgba(244,249,255,0.92)");
    g.fillStyle = edge;
    g.fillRect(0, 0, s, s);
  });
  plazaTex.colorSpace = THREE.SRGBColorSpace;
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.88, transparent: true, opacity: 0.94 });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(3.85, 40).rotateX(-Math.PI * 0.5), plazaMat);
  plaza.position.y = 0.012;
  plaza.receiveShadow = true;
  village.add(plaza);

  const snowMat = new THREE.MeshStandardMaterial({ color: night ? "#d4e3f6" : "#f7fbff", roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: "#5e3a22", roughness: 0.84 });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: "#3d2a2e", roughness: 0.78 });
  const redRoofMat = new THREE.MeshStandardMaterial({ color: "#8f2c2a", roughness: 0.74 });
  const slateRoofMat = new THREE.MeshStandardMaterial({ color: "#34465c", roughness: 0.76 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: "#8c867e", roughness: 0.90 });
  const pineMat = new THREE.MeshStandardMaterial({ color: "#21502c", roughness: 0.82 });
  const redBowMat = new THREE.MeshStandardMaterial({ color: "#c92232", roughness: 0.45 });
  const ironMat = new THREE.MeshStandardMaterial({ color: "#222730", roughness: 0.35, metalness: 0.72 });
  const winGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(night ? "#ffcb6b" : sunset ? "#ffd884" : "#ffe6a6").multiplyScalar(night ? 1.55 : 1.15),
  });

  const houseWallColors = ["#f3e5cf", "#e8c4b0", "#d4e0e8", "#f0d9b8", "#e5c5b8"];
  const roofMats = [redRoofMat, slateRoofMat, darkRoofMat, redRoofMat, slateRoofMat];
  const smokePuffs: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number }[] = [];

  // 6 Storybook Half-Timbered Christmas Houses framing a scenic open central alpine vista behind the tree
  // so winter skies, dancing auroras, and flying Santa sleighs shine cleanly right above the village square!
  const houseSpecs: { x: number; z: number; yaw: number; w: number; h: number; d: number; wallIdx: number; roofIdx: number }[] = [
    { x: -5.45, z: -1.35, yaw: 0.76, w: 2.05, h: 1.85, d: 1.80, wallIdx: 0, roofIdx: 0 },
    { x: -4.25, z: -4.15, yaw: 0.46, w: 2.25, h: 2.20, d: 1.90, wallIdx: 1, roofIdx: 1 },
    { x: -2.65, z: -6.75, yaw: 0.22, w: 2.05, h: 1.85, d: 1.75, wallIdx: 2, roofIdx: 2 },
    { x: 2.75, z: -6.65, yaw: -0.24, w: 2.10, h: 1.90, d: 1.80, wallIdx: 3, roofIdx: 0 },
    { x: 4.30, z: -4.05, yaw: -0.48, w: 2.25, h: 2.25, d: 1.90, wallIdx: 4, roofIdx: 1 },
    { x: 5.50, z: -1.30, yaw: -0.76, w: 2.00, h: 1.80, d: 1.75, wallIdx: 0, roofIdx: 2 },
  ];

  const smokeMat = new THREE.MeshBasicMaterial({ color: "#eef4fb", transparent: true, opacity: night ? 0.30 : 0.42, depthWrite: false });
  const smokeGeo = new THREE.SphereGeometry(0.14, 8, 6);

  for (let hi = 0; hi < houseSpecs.length; hi++) {
    const hs = houseSpecs[hi];
    const house = new THREE.Group();
    house.position.set(hs.x, 0, hs.z);
    house.rotation.y = hs.yaw;

    const wallMat = new THREE.MeshStandardMaterial({ color: houseWallColors[hs.wallIdx], roughness: 0.85 });
    // Stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(hs.w + 0.14, 0.24, hs.d + 0.14), stoneMat);
    plinth.position.y = 0.12;
    plinth.receiveShadow = true;
    house.add(plinth);

    // Main timber-framed house body
    const walls = new THREE.Mesh(new THREE.BoxGeometry(hs.w, hs.h, hs.d), wallMat);
    walls.position.y = 0.24 + hs.h * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    house.add(walls);

    // Corner half-timber beams & mid-story horizontal trim
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, hs.h + 0.02, 0.10), woodMat);
        post.position.set(sx * hs.w * 0.5, 0.24 + hs.h * 0.5, sz * hs.d * 0.5);
        house.add(post);
      }
    }
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(hs.w + 0.08, 0.09, hs.d + 0.08), woodMat);
    midBeam.position.y = 0.24 + hs.h * 0.52;
    house.add(midBeam);

    // Steep storybook gable roof + thick snowdrift cap!
    const roofH = hs.w * 0.58;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-hs.w * 0.52, 0);
    gableShape.lineTo(hs.w * 0.52, 0);
    gableShape.lineTo(0, roofH);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: hs.d, bevelEnabled: false });
    gableGeo.translate(0, 0, -hs.d * 0.5);
    const gable = new THREE.Mesh(gableGeo, wallMat);
    gable.position.y = 0.24 + hs.h;
    gable.castShadow = true;
    house.add(gable);

    // Two pitched roof slabs + plush snow blanket slabs
    const slopeLen = Math.hypot(hs.w * 0.58, roofH + 0.08);
    const slopeAng = Math.atan2(roofH, hs.w * 0.52);
    for (const sx of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.12, hs.d + 0.34), roofMats[hs.roofIdx]);
      slab.position.set(sx * hs.w * 0.275, 0.24 + hs.h + roofH * 0.50, 0);
      slab.rotation.z = -sx * slopeAng;
      slab.castShadow = true;
      house.add(slab);

      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.13, hs.d + 0.38), snowMat);
      snowCap.position.set(sx * hs.w * 0.275, 0.24 + hs.h + roofH * 0.50 + 0.10, 0);
      snowCap.rotation.z = -sx * slopeAng;
      snowCap.receiveShadow = true;
      house.add(snowCap);
    }

    // Front wooden door with arched awning, snow ledge & evergreen holiday wreath!
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.86, 0.06), woodMat);
    door.position.set(0, 0.24 + 0.43, hs.d * 0.5 + 0.02);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 6, 12), pineMat);
    wreath.position.set(0, 0.24 + 0.62, hs.d * 0.5 + 0.07);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.04), redBowMat);
    bow.position.set(0, 0.24 + 0.76, hs.d * 0.5 + 0.09);
    house.add(door, wreath, bow);

    // Warm glowing mullioned windows (ground floor left/right + upper attic gable window!)
    const addWindow = (wx: number, wy: number, ww: number, wh: number) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), winGlowMat);
      pane.position.set(wx, wy, hs.d * 0.5 + 0.025);
      pane.userData.noAO = true;
      const frameT = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.10, 0.055, 0.07), woodMat);
      frameT.position.set(wx, wy + wh * 0.5, hs.d * 0.5 + 0.03);
      const frameB = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.14, 0.075, 0.10), snowMat);
      frameB.position.set(wx, wy - wh * 0.5 - 0.01, hs.d * 0.5 + 0.05);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.032, wh, 0.05), woodMat);
      barV.position.set(wx, wy, hs.d * 0.5 + 0.035);
      const barH = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.032, 0.05), woodMat);
      barH.position.set(wx, wy, hs.d * 0.5 + 0.035);
      house.add(pane, frameT, frameB, barV, barH);
    };
    addWindow(-hs.w * 0.30, 0.24 + hs.h * 0.28, 0.40, 0.46);
    addWindow(hs.w * 0.30, 0.24 + hs.h * 0.28, 0.40, 0.46);
    addWindow(-hs.w * 0.24, 0.24 + hs.h * 0.76, 0.38, 0.42);
    addWindow(hs.w * 0.24, 0.24 + hs.h * 0.76, 0.38, 0.42);
    addWindow(0, 0.24 + hs.h + roofH * 0.36, 0.34, 0.36);

    // Stone chimney + gentle animated chimney smoke wisps!
    const chimX = (hi % 2 === 0 ? 1 : -1) * hs.w * 0.28;
    const chimTopY = 0.24 + hs.h + roofH * 0.85 + 0.34;
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.92, 0.34), stoneMat);
    chim.position.set(chimX, chimTopY - 0.46, -0.18);
    const chimRim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.42), snowMat);
    chimRim.position.set(chimX, chimTopY + 0.02, -0.18);
    house.add(chim, chimRim);

    const worldChim = new THREE.Vector3(chimX, chimTopY + 0.14, -0.18).applyAxisAngle(new THREE.Vector3(0, 1, 0), hs.yaw).add(house.position);
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.userData.noAO = true;
      village.add(puff);
      smokePuffs.push({ mesh: puff, baseX: worldChim.x, baseY: worldChim.y, baseZ: worldChim.z, phase: hi * 1.3 + k * 2.1, speed: 0.42 + rnd() * 0.14 });
    }

    village.add(house);
  }

  // 4 Warm Victorian Snow-Capped Streetlamps flanking the courtyard path
  const lampPositions: [number, number][] = [[-3.15, -0.45], [3.15, -0.45], [-2.25, -3.45], [2.30, -3.40]];
  for (const [lx, lz] of lampPositions) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.32, 8), ironMat);
    base.position.y = 0.16;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 1.85, 8), ironMat);
    pole.position.y = 1.05;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.085, 0.26, 6), winGlowMat);
    lantern.position.y = 2.08;
    lantern.userData.noAO = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), snowMat);
    cap.position.y = 2.26;
    lamp.add(base, pole, lantern, cap);
    village.add(lamp);
  }

  // Cozy snow-dusted background pines framing the open alpine vista & spaces between houses
  const pineSpots: [number, number, number][] = [
    [-4.95, -2.85, 0.96], [-3.45, -5.55, 0.92], [-1.35, -7.85, 0.86],
    [1.35, -7.95, 0.88], [3.55, -5.45, 0.94], [5.05, -2.75, 0.95],
  ];
  for (const [px, pz, ps] of pineSpots) {
    const p = new THREE.Group();
    p.position.set(px, 0, pz);
    p.scale.setScalar(ps);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 6), woodMat);
    tr.position.y = 0.27;
    p.add(tr);
    for (let tier = 0; tier < 4; tier++) {
      const r = 0.72 - tier * 0.15;
      const h = 0.78 - tier * 0.08;
      const y = 0.72 + tier * 0.44;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), pineMat);
      cone.position.y = y;
      cone.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.42, 7), snowMat);
      cap.position.y = y + h * 0.30;
      p.add(cone, cap);
    }
    village.add(p);
  }

  // Soft warm courtyard fill light on night/sunset scenes so the village houses & snow glow magically
  if (night || sunset) {
    const villageLight = new THREE.PointLight("#ffbe6b", night ? 2.4 : 1.4, 14, 1.6);
    villageLight.position.set(0, 2.2, -1.2);
    village.add(villageLight);
  }

  return {
    group: village,
    update(t: number) {
      for (const s of smokePuffs) {
        const cyc = ((t * s.speed + s.phase) % 3.2) / 3.2;
        s.mesh.position.set(
          s.baseX + Math.sin(t * 0.8 + s.phase) * 0.14 * cyc + cyc * 0.26,
          s.baseY + cyc * 1.45,
          s.baseZ + Math.cos(t * 0.6 + s.phase) * 0.10 * cyc,
        );
        const sc = (0.45 + cyc * 1.35) * Math.sin(cyc * Math.PI);
        s.mesh.scale.setScalar(Math.max(0.001, sc));
      }
    },
  };
}

/**
 * Builds the complete Pineprint-inspired Botanical 3D Holiday Tree + Sculpted Ornaments + Fairy Lights +
 * Wrapped Presents + Named Prompt Flowers + optional Storybook Christmas Houses Village!
 */
export function buildHolidayTreeArrangement(spec: FlowerSpec, kit: Kit): Arrangement {
  const cfg = spec.holidayTree ?? { species: "classicFir" as HolidayTreeSpecies, shape: "classic" as const, world: "village" as HolidayTreeWorld, lights: "warm" as const };
  const species = cfg.species;
  const world = cfg.world;
  const isStudio = world === "studio";
  const isIndoorHouse = world === "house";
  const isVillage = world === "village";
  const night = spec.sky === "night";
  const sunset = spec.sky === "sunset" || spec.sky === "dawn";

  const pal = TREE_PALETTES[species];
  const rnd = random(spec.seed ^ 0x4b12f);
  const pick = picker(spec);
  const accent = pick(0).tone;
  const group = new THREE.Group();

  // Optional Storybook Christmas Houses Village surrounding the tree!
  const village = isVillage && !spec.popup ? buildChristmasHousesVillage(night, sunset, spec.seed) : null;
  if (village) group.add(village.group);

  // Tree root
  const treeGroup = new THREE.Group();
  const shapeScaleX = cfg.shape === "slim" ? 0.80 : cfg.shape === "full" ? 1.15 : 1.0;
  const treeHeight = 2.66;
  const baseStart = 0.50;
  group.add(treeGroup);

  // 1. Crisp fluted white ceramic tree planter pot (Pineprint signature!) + woody trunk
  const pot = buildFlutedCeramicPot(0.34, 0.25, 0.42);
  treeGroup.add(pot);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.105, treeHeight - 0.12, 10),
    new THREE.MeshStandardMaterial({ color: pal.bark, roughness: 0.92 }),
  );
  trunk.position.y = (treeHeight - 0.12) * 0.5 + 0.16;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  // 2. Dense Botanical Instanced Pine-Needle Boughs (1 single draw call for ~1,580 sculpted layered sprigs!)
  const boughGeo = createNeedleBoughGeometry(pal);
  const boughMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: species === "frostedPine" ? 0.72 : 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // Collect organic outer branch tip anchors so sculpted ornaments & fairy lights rest accurately on REAL boughs!
  interface BranchTip { pos: THREE.Vector3; yaw: number; tierFrac: number }
  const branchTips: BranchTip[] = [];
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  const tiers = 25;
  const goldenAngle = 2.3999632297;
  for (let ti = 0; ti < tiers; ti++) {
    const f = ti / (tiers - 1); // 0 = bottom skirt -> 1 = top spire
    const yTier = baseStart + f * (treeHeight - baseStart - 0.08);
    // Natural Fraser Fir silhouette: plush skirt -> gently concave organic taper to crisp spire
    const maxR = (0.98 * Math.pow(1 - f, 0.88) + 0.08 * Math.sin(f * Math.PI)) * shapeScaleX;
    // Outer ring + rich inner core ring so zero hollow gaps ever appear between branches!
    const rings = f > 0.86 ? 1 : 2;
    for (let ring = 0; ring < rings; ring++) {
      const innerFactor = ring === 0 ? 1.0 : 0.54;
      const count = Math.max(5, Math.round((28 - f * 20) * (ring === 0 ? 1.0 : 0.72) * (cfg.shape === "full" ? 1.12 : 1.0)));
      for (let bi = 0; bi < count; bi++) {
        const ang = (bi / count) * Math.PI * 2 + ti * goldenAngle + ring * 0.45 + (rnd() - 0.5) * 0.24;
        const rJitter = 0.84 + rnd() * 0.28;
        const r = Math.max(0.03, maxR * innerFactor * rJitter);
        const yOff = (rnd() - 0.5) * 0.075;
        const boughLenScale = (0.62 + (1 - f) * 0.78) * (ring === 0 ? 1.0 : 0.78) * (0.85 + rnd() * 0.30);

        // Place sprig starting partway out from trunk and radiating outward along `ang`
        const startR = Math.max(0.015, r - 0.26 * boughLenScale);
        dummy.position.set(Math.cos(ang) * startR, yTier + yOff, Math.sin(ang) * startR);
        // Aim +Z outward along `ang`, with organic lower-bough droop & upper-bough upward sweep!
        const droop = THREE.MathUtils.lerp(0.24, -0.52, Math.pow(f, 0.85)) + (rnd() - 0.5) * 0.22;
        dummy.rotation.order = "YXZ";
        dummy.rotation.set(droop, Math.atan2(Math.cos(ang), Math.sin(ang)), (rnd() - 0.5) * 0.42);
        dummy.scale.set(boughLenScale * (0.88 + rnd() * 0.24), boughLenScale * 0.92, boughLenScale);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());

        // Subtle botanical shading variation: deeper inner foliage, brighter sun-kissed outer sprigs!
        const lum = (ring === 1 ? 0.76 : 0.94) + (rnd() - 0.5) * 0.20 + f * 0.08;
        tmpCol.setRGB(lum, lum * (0.98 + rnd() * 0.04), lum * (0.97 + rnd() * 0.05));
        colors.push(tmpCol.clone());

        // Save crisp outer branch tips for hanging sculpted ornaments & fairy light clusters
        if (ring === 0 && f >= 0.08 && f <= 0.86) {
          const tipR = startR + Math.cos(droop) * 0.31 * boughLenScale;
          const tipY = yTier + yOff - Math.sin(droop) * 0.24 * boughLenScale;
          branchTips.push({
            pos: new THREE.Vector3(Math.cos(ang) * tipR, tipY, Math.sin(ang) * tipR),
            yaw: Math.atan2(Math.cos(ang), Math.sin(ang)),
            tierFrac: f,
          });
        }
      }
    }
  }

  // Crown spire tuft right under the star topper
  for (let s = 0; s < 10; s++) {
    const a = (s / 10) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.025, treeHeight - 0.20, Math.sin(a) * 0.025);
    dummy.rotation.order = "YXZ";
    dummy.rotation.set(-0.95, a, 0);
    dummy.scale.setScalar(0.55);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    colors.push(new THREE.Color(1.04, 1.05, 1.02));
  }

  const boughMesh = new THREE.InstancedMesh(boughGeo, boughMat, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    boughMesh.setMatrixAt(i, matrices[i]);
    boughMesh.setColorAt(i, colors[i]);
  }
  boughMesh.instanceMatrix.needsUpdate = true;
  if (boughMesh.instanceColor) boughMesh.instanceColor.needsUpdate = true;
  boughMesh.castShadow = true;
  boughMesh.receiveShadow = true;
  treeGroup.add(boughMesh);

  // 3. Sculpted 3D Faceted Golden Star Topper
  const starGeo = createFacetedStarGeometry(0.17, 0.072, 0.048);
  const starMat = new THREE.MeshStandardMaterial({
    color: "#f6cf65",
    emissive: "#ffb838",
    emissiveIntensity: night ? 0.85 : 0.42,
    metalness: 0.72,
    roughness: 0.22,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.set(0, treeHeight + 0.14, 0);
  const starStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.024, 0.16, 8), new THREE.MeshStandardMaterial({ color: "#e5be67", metalness: 0.8, roughness: 0.25 }));
  starStem.position.set(0, treeHeight - 0.01, 0);
  treeGroup.add(starMesh, starStem);

  // 4. Twinkling Warm Micro Fairy Lights (1 InstancedMesh Draw Call for 340 Glowing Bulbs!)
  const bulbCount = 340;
  const bulbGeo = new THREE.SphereGeometry(0.0155, 7, 6);
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  bulbMesh.userData.noAO = true;
  const bulbBaseData: { pos: THREE.Vector3; baseColor: THREE.Color; phase: number; speed: number; baseScale: number }[] = [];

  const warmPalette = ["#fff3c4", "#ffd97d", "#ffca62", "#fff8e0"];
  const multiPalette = ["#ff5a6e", "#ffd452", "#47e695", "#5cb8ff", "#ff84d8"];
  const icePalette = ["#dff4ff", "#98d8ff", "#ffffff", "#b8e4ff"];
  const activeLightHexes = cfg.lights === "multi" ? multiPalette : cfg.lights === "ice" ? icePalette : warmPalette;

  for (let i = 0; i < bulbCount; i++) {
    // 3 organic intertwining spiral garlands + scattered deep interior sparkle bulbs
    const f = 0.04 + (i / bulbCount) * 0.91;
    const strand = i % 3;
    const turns = 11.5;
    const ang = f * Math.PI * 2 * turns + (strand * Math.PI * 2) / 3 + (rnd() - 0.5) * 0.22;
    const treeR = (0.98 * Math.pow(1 - f, 0.88) + 0.08 * Math.sin(f * Math.PI)) * shapeScaleX;
    // Nest 70% near outer branch tips, 30% tucked deeper inside the boughs for cozy layered glow!
    const depthMul = i % 4 === 0 ? (0.64 + rnd() * 0.18) : (0.86 + rnd() * 0.15);
    const r = Math.max(0.04, treeR * depthMul);
    const y = baseStart + f * (treeHeight - baseStart - 0.10) + (rnd() - 0.5) * 0.06;

    const pos = new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r);
    const baseColor = new THREE.Color(activeLightHexes[i % activeLightHexes.length]).multiplyScalar(night ? 1.55 : isStudio ? 1.25 : 1.38);
    const baseScale = 0.78 + rnd() * 0.44;
    bulbBaseData.push({ pos, baseColor, phase: rnd() * Math.PI * 2, speed: 1.6 + rnd() * 2.2, baseScale });

    dummy.position.copy(pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(baseScale);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
    bulbMesh.setColorAt(i, baseColor);
  }
  bulbMesh.instanceMatrix.needsUpdate = true;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  treeGroup.add(bulbMesh);

  // Warm subtle tree point light so ornaments & surrounding snow/wood floor catch golden holiday radiance
  const treeGlow = new THREE.PointLight("#ffcf78", night ? 2.1 : isIndoorHouse ? 1.15 : 0.75, 7.5, 1.8);
  treeGlow.position.set(0, 1.38, 0.42);
  treeGroup.add(treeGlow);

  // 5. Sculpted 3D Designer Ornaments Hanging on Real Outer Branch Tips (26 balanced charms around 360°!)
  const ornamentAssets = makeSharedOrnamentAssets();
  const promptColorName = spec.flowers.length ? colorFor(spec, spec.flowers[0].kind, 0, spec.flowers[0]) : undefined;
  const promptAccentHex = promptColorName && promptColorName !== "white" ? toneFor(promptColorName, spec.shade, spec.flowers[0]?.kind ?? "rose").body : undefined;

  const curatedKinds: OrnamentKind[] = [
    "bauble", "camera", "snowman", "mushroom", "bauble", "cupcake",
    "bunny", "gingerbread", "bauble", "bell", "candycane", "bauble",
    "camera", "mushroom", "bauble", "snowman", "cupcake", "bunny",
    "bauble", "gingerbread", "bell", "candycane", "bauble", "mushroom",
    "bauble", "bell",
  ];

  const swayingOrnaments: { pivot: THREE.Group; baseYaw: number; phase: number; speed: number }[] = [];
  const chosenTips: BranchTip[] = [];
  // Pick evenly spaced 3D branch tips across height bands so ornaments look artfully decorated (never clumped!)
  const ornamentTotal = curatedKinds.length;
  for (let oi = 0; oi < ornamentTotal; oi++) {
    const targetF = 0.12 + (oi / (ornamentTotal - 1)) * 0.72;
    const targetAng = oi * goldenAngle + 0.35; // Guarantees iconic camera/snowman/bauble face the front viewer too!
    let best: BranchTip | null = null;
    let bestScore = Infinity;
    for (const tip of branchTips) {
      const dF = Math.abs(tip.tierFrac - targetF) * 2.4;
      const tipAng = Math.atan2(tip.pos.z, tip.pos.x);
      let dA = Math.abs(((tipAng - targetAng + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      // Avoid placing two ornaments right on top of each other
      let tooClose = false;
      for (const prev of chosenTips) {
        if (prev.pos.distanceToSquared(tip.pos) < 0.048) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const score = dF + dA * 0.45;
      if (score < bestScore) { bestScore = score; best = tip; }
    }
    if (!best) continue;
    chosenTips.push(best);

    const kind = curatedKinds[oi];
    const orn = buildSculptedOrnament(kind, ornamentAssets, oi, promptAccentHex);
    const scaleOrn = (kind === "bauble" ? 1.18 : 1.16) * (1.06 - best.tierFrac * 0.22);
    orn.scale.setScalar(scaleOrn);
    // Hang slightly outward from the branch tip so the sculpted charm peeks cleanly out of the needles!
    const outDir = new THREE.Vector3(best.pos.x, 0, best.pos.z).normalize();
    orn.position.copy(best.pos).addScaledVector(outDir, 0.035);
    const faceYaw = Math.atan2(outDir.x, outDir.z);
    orn.rotation.y = faceYaw;
    treeGroup.add(orn);
    swayingOrnaments.push({ pivot: orn, baseYaw: faceYaw, phase: rnd() * Math.PI * 2, speed: 1.1 + rnd() * 0.65 });
  }

  // 6. Wrapped Holiday Presents Clustered Around the Tree Base (in Village & Living Room modes!)
  const blooms: THREE.Object3D[] = [treeGroup];
  if (!isStudio) {
    const presentSpecs: [number, number, number, number, number, number, string, string][] = [
      [-0.58, 0.44, 0.28, 0.34, 0.28, 0.32, "#c62434", "#f0c85c"],
      [0.54, 0.46, -0.35, 0.38, 0.24, 0.32, "#1c6e42", "#e83444"],
      [-0.24, 0.68, 0.14, 0.26, 0.22, 0.26, "#214b88", "#f4d378"],
      [0.22, 0.66, -0.18, 0.30, 0.19, 0.28, "#e6b850", "#b82032"],
      [-0.82, 0.04, 0.55, 0.32, 0.26, 0.28, "#f2ece2", "#c82636"],
      [0.80, 0.06, -0.52, 0.30, 0.32, 0.30, "#a82436", "#f4d884"],
    ];
    for (const [gx, gz, rotY, gw, gh, gd, bHex, rHex] of presentSpecs) {
      const box = buildWrappedGift(gw, gh, gd, bHex, rHex);
      box.position.set(gx, 0, gz);
      box.rotation.y = rotY;
      group.add(box);
      blooms.push(box);
    }
  }

  // 7. Living Named Flowers Nestled Around the Tree Base (when the prompt names any flowers, e.g. "red roses", "pink peonies"!)
  const hasNamedFlowers = spec.count > 0 && spec.flowers.length > 0;
  const robots = spec.creatures.some(c => c.kind === "robot");
  if (hasNamedFlowers) {
    const fCount = Math.min(spec.count, isStudio ? 6 : 10);
    const ringR = isStudio ? 0.54 : 1.08;
    for (let i = 0; i < fCount; i++) {
      const { kind, tone, form } = pick(i);
      const variant = kind === "rose" ? (rnd() < 0.72 ? 1 : 0) : 0;
      const h = (isStudio ? 0.24 : 0.30) + rnd() * 0.11;
      const lean = (rnd() - 0.5) * 0.05;
      const plant = gardenFlower(kit, kind, tone, variant, form, h, lean);
      const a = -1.15 + (fCount === 1 ? 1.15 : (i / (fCount - 1)) * 2.30);
      const rJit = ringR + (rnd() - 0.5) * 0.18;
      plant.group.position.set(Math.sin(a) * rJit, 0, Math.cos(a) * rJit);
      plant.group.rotation.y = a * 0.5 + (rnd() - 0.5) * 0.6;
      group.add(plant.group);
      blooms.push(plant.group);
    }
  }

  const height = treeHeight + 0.34;
  const liveCol = new THREE.Color();

  return {
    group,
    base: 0,
    floats: false,
    pedestal: false,
    ...(isStudio ? { studio: "#f6f7fa" } : {}),
    view: isStudio
      ? {
          above: height * 0.48,
          distance: robots ? 7.4 : 6.1,
          elevation: 0.45,
          radius: robots ? 2.1 : 1.55,
        }
      : isIndoorHouse
        ? {
            above: height * 0.48,
            distance: robots ? 6.8 : 5.75,
            elevation: 0.46,
            radius: robots ? 2.2 : 1.75,
          }
        : {
            above: height * 0.48,
            distance: robots ? 8.6 : 7.4,
            elevation: 0.62,
            radius: robots ? 2.8 : 2.35,
          },
    frame: {
      top: height + 0.18,
      minX: isVillage ? -2.9 : -1.55,
      maxX: isVillage ? 2.9 : 1.55,
      front: isVillage ? 2.35 : 1.45,
    },
    pitch: isStudio ? 0.12 : 0.16,
    blooms,
    spots: [],
    accent,
    top: new THREE.Vector3(0, height, 0),
    animate(t: number) {
      // Gentle breathing twinkle across the 340 fairy light bulbs (zero allocations per frame!)
      for (let i = 0; i < bulbBaseData.length; i++) {
        const b = bulbBaseData[i];
        const pulse = 0.72 + 0.34 * Math.sin(t * b.speed + b.phase);
        liveCol.copy(b.baseColor).multiplyScalar(pulse);
        bulbMesh.setColorAt(i, liveCol);
      }
      if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;

      // Subtle living sway on every sculpted hanging ornament
      for (const o of swayingOrnaments) {
        o.pivot.rotation.z = Math.sin(t * o.speed + o.phase) * 0.042;
        o.pivot.rotation.y = o.baseYaw + Math.sin(t * o.speed * 0.65 + o.phase) * 0.06;
      }

      // Gentle breathing star topper & warm tree glow
      starMat.emissiveIntensity = (night ? 0.84 : 0.42) + Math.sin(t * 2.2) * 0.16;
      treeGlow.intensity = (night ? 2.1 : isIndoorHouse ? 1.15 : 0.75) + Math.sin(t * 2.6) * 0.12;

      // Animate storybook village chimney smoke puffs
      village?.update(t);
    },
    glow: {
      strength: night ? 0.36 : isStudio ? 0.18 : 0.24,
      radius: 0.38,
      threshold: night ? 0.92 : 1.05,
    },
  };
}
