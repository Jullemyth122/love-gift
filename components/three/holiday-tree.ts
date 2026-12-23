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

// ─────────────────────────────────────────────────────────────────────────────
// Cached Blender 5.1 Architectural Village Kit + Procedural PBR Surface Maps
// ─────────────────────────────────────────────────────────────────────────────
const VILLAGE_KIT_URL = "/models/christmas/village-kit.glb?v=1";

interface VillageTemplates {
  chalet: THREE.Object3D;
  manor: THREE.Object3D;
  bakery: THREE.Object3D;
  lamp: THREE.Object3D;
  spruce: THREE.Object3D;
}

interface VillagePbrTextures {
  stuccoBump: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  windowGlowTex: THREE.CanvasTexture;
  haloTex: THREE.CanvasTexture;
  spillTex: THREE.CanvasTexture;
}

let cachedPbr: VillagePbrTextures | null = null;
let cachedVillageKit: Promise<VillageTemplates> | null = null;

function getVillagePbrTextures(): VillagePbrTextures {
  if (cachedPbr) return cachedPbr;

  const makeNoiseBump = (seed: number, mode: "stucco" | "wood" | "stone" | "snow") => {
    const rnd = random(seed);
    const tex = paint(256, (g, s) => {
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      if (mode === "stucco") {
        for (let i = 0; i < 3600; i++) {
          const v = Math.floor(104 + rnd() * 48);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 5, 2 + rnd() * 4);
        }
      } else if (mode === "wood") {
        for (let y = 0; y < s; y += 2) {
          const v = Math.floor(110 + Math.sin(y * 0.22) * 18 + (rnd() - 0.5) * 28);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(0, y, s, 2);
        }
        for (let k = 0; k < 24; k++) {
          const y = rnd() * s;
          g.fillStyle = "rgba(45,45,45,0.45)";
          g.fillRect(0, y, s, 1.5);
        }
      } else if (mode === "stone") {
        const rows = 8;
        const rh = s / rows;
        for (let r = 0; r < rows; r++) {
          const cols = 4 + (r % 2);
          const cw = s / cols;
          const off = (r % 2) * (cw * 0.45);
          for (let c = -1; c <= cols; c++) {
            const shade = Math.floor(132 + rnd() * 68);
            g.fillStyle = `rgb(${shade},${shade},${shade})`;
            g.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
          }
        }
      } else {
        for (let i = 0; i < 2400; i++) {
          const v = Math.floor(116 + rnd() * 44);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.beginPath();
          g.arc(rnd() * s, rnd() * s, 1 + rnd() * 3.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(mode === "stucco" ? 3 : 2, mode === "stucco" ? 3 : 2);
    tex.userData.cached = true;
    return tex;
  };

  // Rich multi-tone cozy lit Christmas room interior window glow (warm amber center + soft curtain vignette)
  const windowGlowTex = paint(128, (g, s) => {
    const grd = g.createRadialGradient(s * 0.5, s * 0.54, s * 0.06, s * 0.5, s * 0.5, s * 0.72);
    grd.addColorStop(0, "#fff5cc");
    grd.addColorStop(0.45, "#ffd278");
    grd.addColorStop(0.82, "#e5963e");
    grd.addColorStop(1, "#a6541e");
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    // Subtle soft warm interior curtain silhouettes at upper corners
    g.fillStyle = "rgba(128, 42, 22, 0.24)";
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(s * 0.34, 0); g.quadraticCurveTo(s * 0.14, s * 0.42, 0, s * 0.82); g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(s, 0); g.lineTo(s * 0.66, 0); g.quadraticCurveTo(s * 0.86, s * 0.42, s, s * 0.82); g.closePath();
    g.fill();
  });
  windowGlowTex.colorSpace = THREE.SRGBColorSpace;
  windowGlowTex.userData.cached = true;

  // Soft additive volumetric lantern light halo
  const haloTex = paint(128, (g, s) => {
    const grd = g.createRadialGradient(s * 0.5, s * 0.5, 0, s * 0.5, s * 0.5, s * 0.5);
    grd.addColorStop(0, "rgba(255, 240, 190, 0.95)");
    grd.addColorStop(0.24, "rgba(255, 204, 118, 0.52)");
    grd.addColorStop(0.62, "rgba(255, 166, 72, 0.14)");
    grd.addColorStop(1, "rgba(255, 140, 40, 0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
  haloTex.colorSpace = THREE.SRGBColorSpace;
  haloTex.userData.cached = true;

  // Warm snow light spill pool beneath Victorian streetlamps
  const spillTex = paint(128, (g, s) => {
    const grd = g.createRadialGradient(s * 0.5, s * 0.5, 0, s * 0.5, s * 0.5, s * 0.5);
    grd.addColorStop(0, "rgba(255, 210, 130, 0.48)");
    grd.addColorStop(0.45, "rgba(255, 186, 98, 0.18)");
    grd.addColorStop(1, "rgba(255, 160, 70, 0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
  spillTex.colorSpace = THREE.SRGBColorSpace;
  spillTex.userData.cached = true;

  cachedPbr = {
    stuccoBump: makeNoiseBump(401, "stucco"),
    woodBump: makeNoiseBump(402, "wood"),
    stoneBump: makeNoiseBump(403, "stone"),
    snowBump: makeNoiseBump(404, "snow"),
    windowGlowTex,
    haloTex,
    spillTex,
  };
  return cachedPbr;
}

function loadVillageKit(): Promise<VillageTemplates> {
  if (cachedVillageKit) return cachedVillageKit;
  cachedVillageKit = (async () => {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const gltf = await new GLTFLoader().loadAsync(VILLAGE_KIT_URL);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const pbr = getVillagePbrTextures();

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.userData.cached = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let isGlow = false;
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        const name = m.name || "";
        m.userData.cached = true;
        if (name.includes("icicle")) {
          const ice = new THREE.MeshPhysicalMaterial({
            color: "#d4f0ff",
            roughness: 0.08,
            metalness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            ior: 1.31,
            transparent: true,
            opacity: 0.82,
            vertexColors: m.vertexColors,
          });
          ice.name = name;
          ice.userData.cached = true;
          if (Array.isArray(obj.material)) obj.material[i] = ice;
          else obj.material = ice;
          continue;
        }
        if (name.includes("window_warm_glow")) {
          isGlow = true;
          m.map = pbr.windowGlowTex;
          m.emissiveMap = pbr.windowGlowTex;
          m.emissive = new THREE.Color("#ffbe62");
          m.emissiveIntensity = 1.45;
          m.roughness = 0.18;
          m.vertexColors = false;
        } else if (name.includes("lantern_warm_glow") || name.includes("eaves_fairy_glow")) {
          isGlow = true;
          m.emissive = new THREE.Color("#ffd478");
          m.emissiveIntensity = 2.15;
          m.toneMapped = false;
          m.vertexColors = false;
        } else if (name.includes("wall_plaster")) {
          m.bumpMap = pbr.stuccoBump;
          m.bumpScale = 0.028;
          m.roughness = 0.88;
        } else if (name.includes("timber") || name.includes("door_oak") || name.includes("shutter")) {
          m.bumpMap = pbr.woodBump;
          m.bumpScale = 0.022;
          m.roughness = 0.76;
        } else if (name.includes("stone")) {
          m.bumpMap = pbr.stoneBump;
          m.bumpScale = 0.042;
          m.roughness = 0.90;
        } else if (name.includes("snow_drift")) {
          m.bumpMap = pbr.snowBump;
          m.bumpScale = 0.018;
          m.roughness = 0.68;
          m.metalness = 0.02;
        } else if (name.includes("roof_")) {
          m.bumpMap = pbr.stoneBump;
          m.bumpScale = 0.025;
          m.roughness = 0.76;
        }
        m.needsUpdate = true;
      }
      obj.castShadow = !isGlow;
      obj.receiveShadow = !isGlow;
      if (isGlow) obj.userData.noAO = true;
    });

    const pickNode = (name: string) => {
      const found = root.getObjectByName(name);
      if (!found) throw new Error(`Missing ${name} in ${VILLAGE_KIT_URL}`);
      return found;
    };
    return {
      chalet: pickNode("House_Chalet"),
      manor: pickNode("House_GableManor"),
      bakery: pickNode("House_TowerBakery"),
      lamp: pickNode("Village_Lamp"),
      spruce: pickNode("Village_Spruce"),
    };
  })();
  return cachedVillageKit;
}

/**
 * Builds a realistic snowy Alpine Mountain Range + distant evergreen foothill forest silhouette (2 draw calls total!)
 * encircling the far horizon behind the Christmas village so every angle has authentic winter depth & aerial perspective.
 */
function buildAlpineMountainBackdrop(night: boolean, sunset: boolean, seed: number) {
  const backdrop = new THREE.Group();
  const rnd = random(seed ^ 0x51a9);

  // 1. Ridged-multifractal 3D Snowy Alpine Mountain Ring (1 single BufferGeometry draw call!)
  const radialSegs = 96;
  const ringSegs = 14;
  const rInner = 17.5;
  const rOuter = 44.0;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const hash2 = (x: number, y: number) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + seed * 19.3) * 43758.5453;
    return h - Math.floor(h);
  };
  const vnoise = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const ridged = (x: number, y: number) => {
    let sum = 0, amp = 0.55, freq = 1.0, norm = 0;
    for (let o = 0; o < 4; o++) {
      const n = 1.0 - Math.abs(vnoise(x * freq, y * freq) * 2.0 - 1.0);
      sum += n * n * amp;
      norm += amp;
      freq *= 2.08;
      amp *= 0.48;
    }
    return sum / norm;
  };

  const rockCol = new THREE.Color(night ? "#152136" : sunset ? "#5c4a5e" : "#5a687c");
  const snowCol = new THREE.Color(night ? "#5c7ca8" : sunset ? "#ffd6be" : "#eef6ff");
  const mistCol = new THREE.Color(night ? "#13223b" : sunset ? "#f2b8a2" : "#cfe0f4");
  const tmpCol = new THREE.Color();

  for (let ir = 0; ir <= ringSegs; ir++) {
    const v = ir / ringSegs;
    const r = THREE.MathUtils.lerp(rInner, rOuter, v);
    // Smooth bell envelope rising from valley floor (v=0) to tall alpine peaks (v=0.68) and softening at far edge
    const env = Math.sin(v * Math.PI) ** 0.78;
    for (let ia = 0; ia <= radialSegs; ia++) {
      const u = ia / radialSegs;
      const ang = u * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      // Gently carve a scenic U-shaped alpine pass behind the village (-Z, ang ≈ -PI/2) so aurora/sunsets shine through!
      const backAlign = Math.max(0, -Math.sin(ang));
      const centralPass = 1.0 - 0.34 * Math.exp(-Math.pow(Math.cos(ang) * 3.4, 2)) * backAlign;
      const ridge = ridged(x * 0.085 + 3.1, z * 0.085 - 2.4);
      const peakH = (1.6 + ridge * 9.8) * env * centralPass;
      const y = peakH - 0.25;
      positions.push(x, y, z);

      // Natural elevation snowline + aerial perspective atmospheric mist blending
      const snowMix = THREE.MathUtils.smoothstep(peakH, 1.4, 5.2);
      tmpCol.copy(rockCol).lerp(snowCol, 0.38 + snowMix * 0.60);
      // Aerial perspective fades distant bases gently into alpine sky mist
      const hazeMix = THREE.MathUtils.smoothstep(v, 0.0, 0.28) * 0.28 + (1.0 - THREE.MathUtils.smoothstep(peakH, 0.0, 3.8)) * 0.45;
      tmpCol.lerp(mistCol, THREE.MathUtils.clamp(hazeMix, 0, 0.72));
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }
  const stride = radialSegs + 1;
  for (let ir = 0; ir < ringSegs; ir++) {
    for (let ia = 0; ia < radialSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const mtnGeo = new THREE.BufferGeometry();
  mtnGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  mtnGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  mtnGeo.setIndex(indices);
  mtnGeo.computeVertexNormals();
  const mtnMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: false,
  });
  const mtnMesh = new THREE.Mesh(mtnGeo, mtnMat);
  mtnMesh.receiveShadow = false;
  mtnMesh.castShadow = false;
  mtnMesh.userData.noAO = true;
  backdrop.add(mtnMesh);

  // 2. Distant Snow-Dusted Alpine Conifer Foothill Forest Ring (1 InstancedMesh draw call for 110 trees!)
  const treeCount = 110;
  const coniferPos: number[] = [];
  const coniferCol: number[] = [];
  const pushConiferTier = (y0: number, h: number, r: number, darkHex: string, snowHex: string) => {
    const segs = 6;
    const cDark = new THREE.Color(darkHex);
    const cSnow = new THREE.Color(snowHex);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      coniferPos.push(
        Math.cos(a0) * r, y0, Math.sin(a0) * r,
        Math.cos(a1) * r, y0, Math.sin(a1) * r,
        0, y0 + h, 0,
      );
      coniferCol.push(cDark.r, cDark.g, cDark.b, cDark.r, cDark.g, cDark.b, cSnow.r, cSnow.g, cSnow.b);
    }
  };
  const pineDark = night ? "#12292d" : sunset ? "#263b38" : "#1d4530";
  const pineSnow = night ? "#7494be" : sunset ? "#f5ccb8" : "#e9f4ff";
  pushConiferTier(0.25, 1.35, 0.72, pineDark, pineSnow);
  pushConiferTier(1.05, 1.25, 0.54, pineDark, pineSnow);
  pushConiferTier(1.85, 1.05, 0.35, pineDark, pineSnow);

  const coniferGeo = new THREE.BufferGeometry();
  coniferGeo.setAttribute("position", new THREE.Float32BufferAttribute(coniferPos, 3));
  coniferGeo.setAttribute("color", new THREE.Float32BufferAttribute(coniferCol, 3));
  coniferGeo.computeVertexNormals();
  const coniferMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  const forest = new THREE.InstancedMesh(coniferGeo, coniferMat, treeCount);
  forest.userData.noAO = true;
  const dum = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    // Cluster densely along the back valley rim & foothills behind the village cottages
    const a = -Math.PI + (i / treeCount) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
    const dist = 11.2 + rnd() * 11.5;
    const sc = 0.85 + rnd() * 1.15;
    dum.position.set(Math.cos(a) * dist, -0.08, Math.sin(a) * dist);
    dum.rotation.set(0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.05);
    dum.scale.set(sc * (0.85 + rnd() * 0.25), sc, sc * (0.85 + rnd() * 0.25));
    dum.updateMatrix();
    forest.setMatrixAt(i, dum.matrix);
  }
  forest.instanceMatrix.needsUpdate = true;
  backdrop.add(forest);

  return backdrop;
}

/**
 * Builds the Upgraded Blender 5.1 Architectural Christmas Houses Village:
 *  - 6 sculpted BVH-AO-baked half-timbered European cottages (Chalet, Gable Manor, Tower Bakery) with distinct plaster tints,
 *    PBR stucco/wood/stone bump maps, warm lit curtained windows, hanging crystal icicles & chimney smoke puffs
 *  - 4 ornate Victorian cast-iron streetlamps with volumetric glow halos & warm snow light spill pools
 *  - Overhead glowing holiday festoon string lights strung gracefully across the cobblestone plaza
 *  - 10 sculpted snow-draped alpine spruces + realistic PBR snowy granite cobblestone plaza + sparkling micro snow crystals
 *  - Towering snow-capped Alpine Mountain Range & distant conifer valley horizon!
 */
function buildChristmasHousesVillage(night: boolean, sunset: boolean, seed: number) {
  const village = new THREE.Group();
  const rnd = random(seed ^ 0x71c9);
  const pbr = getVillagePbrTextures();

  // 1. Realistic PBR Snowy European Fan-Cobblestone Plaza (Albedo + Bump + Icy Roughness Map!)
  const plazaAlbedo = paint(512, (g, s) => {
    g.fillStyle = night ? "#7a95ba" : sunset ? "#e8cfc5" : "#e8f1fa";
    g.fillRect(0, 0, s, s);
    const r2 = random(seed + 19);
    // Concentric European town-square granite cobblestones dusted with snow!
    for (let ring = 1; ring <= 14; ring++) {
      const rr = (ring / 14.5) * (s * 0.44);
      const count = Math.round(ring * 10);
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + (ring % 2) * 0.14;
        const cx = s * 0.5 + Math.cos(a) * rr;
        const cy = s * 0.5 + Math.sin(a) * rr;
        const snowCovered = r2() < 0.34;
        const stoneTint = snowCovered
          ? (night ? "rgba(210, 226, 248, 0.72)" : "rgba(252, 254, 255, 0.82)")
          : (night ? `rgba(${98 + Math.floor(r2() * 32)}, ${112 + Math.floor(r2() * 30)}, ${138 + Math.floor(r2() * 28)}, 0.52)`
            : sunset ? `rgba(${168 + Math.floor(r2() * 34)}, ${148 + Math.floor(r2() * 30)}, ${142 + Math.floor(r2() * 26)}, 0.48)`
            : `rgba(${145 + Math.floor(r2() * 38)}, ${156 + Math.floor(r2() * 35)}, ${172 + Math.floor(r2() * 32)}, 0.46)`);
        g.fillStyle = stoneTint;
        g.save();
        g.translate(cx, cy);
        g.rotate(a);
        g.beginPath();
        g.roundRect(-6.5, -4.5, 13, 9, 3);
        g.fill();
        g.restore();
      }
    }
    // Soft powdery snow feathering along the plaza perimeter so it blends seamlessly into the snowfield!
    const edge = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.25, s * 0.5, s * 0.5, s * 0.5);
    edge.addColorStop(0, "rgba(255,255,255,0)");
    edge.addColorStop(0.76, night ? "rgba(155,180,214,0.42)" : "rgba(244,249,255,0.48)");
    edge.addColorStop(1, night ? "rgba(155,180,214,0.96)" : "rgba(244,249,255,0.98)");
    g.fillStyle = edge;
    g.fillRect(0, 0, s, s);
  });
  plazaAlbedo.colorSpace = THREE.SRGBColorSpace;
  const plazaMat = new THREE.MeshStandardMaterial({
    map: plazaAlbedo,
    bumpMap: pbr.stoneBump,
    bumpScale: 0.025,
    roughness: 0.72,
    metalness: 0.04,
    transparent: true,
    opacity: 0.96,
  });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(4.4, 48).rotateX(-Math.PI * 0.5), plazaMat);
  plaza.position.y = 0.014;
  plaza.receiveShadow = true;
  village.add(plaza);

  // 2. Towering Snowy Alpine Mountain Range & Distant Evergreen Valley Backdrop!
  village.add(buildAlpineMountainBackdrop(night, sunset, seed));

  // 3. Glittering Foreground Snow Crystals (160 subtle micro-sparkles catching tree & lantern light!)
  const sparkCount = 160;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkBaseColors = new Float32Array(sparkCount * 3);
  const sparkPhases = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 1.15 + Math.sqrt(rnd()) * 5.2;
    sparkPos[i * 3] = Math.cos(a) * dist;
    sparkPos[i * 3 + 1] = 0.035 + rnd() * 0.04;
    sparkPos[i * 3 + 2] = Math.sin(a) * dist - 0.8;
    const warm = rnd() < 0.35;
    sparkBaseColors[i * 3] = warm ? 1.0 : 0.86;
    sparkBaseColors[i * 3 + 1] = warm ? 0.93 : 0.95;
    sparkBaseColors[i * 3 + 2] = warm ? 0.78 : 1.0;
    sparkPhases[i] = rnd() * Math.PI * 2;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(sparkBaseColors), 3));
  const sparkMat = new THREE.PointsMaterial({
    map: pbr.haloTex,
    size: 0.075,
    vertexColors: true,
    transparent: true,
    opacity: night ? 0.82 : 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const snowSparkles = new THREE.Points(sparkGeo, sparkMat);
  snowSparkles.userData.noAO = true;
  village.add(snowSparkles);

  // 4. Overhead Glowing Christmas Festoon String Lights Draped Between the Victorian Streetlamps!
  const lampPositions: [number, number][] = [[-3.18, -0.42], [3.18, -0.42], [-2.35, -3.55], [2.40, -3.50]];
  const festoonLinks: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-3.18, 2.08, -0.42), new THREE.Vector3(-2.35, 2.08, -3.55)],
    [new THREE.Vector3(3.18, 2.08, -0.42), new THREE.Vector3(2.40, 2.08, -3.50)],
    [new THREE.Vector3(-2.35, 2.08, -3.55), new THREE.Vector3(2.40, 2.08, -3.50)],
  ];
  const wireMat = new THREE.MeshBasicMaterial({ color: "#1c2028" });
  const festoonBulbs: { pos: THREE.Vector3; phase: number; color: THREE.Color }[] = [];
  const festoonHexes = ["#fff0bc", "#ffd170", "#ffe69e"];
  for (let li = 0; li < festoonLinks.length; li++) {
    const [p0, p1] = festoonLinks[li];
    const sag = li === 2 ? 0.56 : 0.34;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const p = new THREE.Vector3().lerpVectors(p0, p1, f);
      p.y -= Math.sin(f * Math.PI) * sag;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.008, 4, false), wireMat);
    village.add(wire);
    const bCount = li === 2 ? 14 : 10;
    for (let b = 1; b < bCount; b++) {
      const p = curve.getPoint(b / bCount);
      p.y -= 0.032;
      festoonBulbs.push({
        pos: p,
        phase: rnd() * Math.PI * 2,
        color: new THREE.Color(festoonHexes[b % festoonHexes.length]).multiplyScalar(night ? 1.75 : 1.35),
      });
    }
  }
  const festoonGeo = new THREE.SphereGeometry(0.024, 6, 5);
  const festoonMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
  const festoonMesh = new THREE.InstancedMesh(festoonGeo, festoonMat, festoonBulbs.length);
  festoonMesh.userData.noAO = true;
  const fDum = new THREE.Object3D();
  festoonBulbs.forEach((b, i) => {
    fDum.position.copy(b.pos);
    fDum.scale.setScalar(1);
    fDum.updateMatrix();
    festoonMesh.setMatrixAt(i, fDum.matrix);
    festoonMesh.setColorAt(i, b.color);
  });
  festoonMesh.instanceMatrix.needsUpdate = true;
  if (festoonMesh.instanceColor) festoonMesh.instanceColor.needsUpdate = true;
  village.add(festoonMesh);

  // 5. Volumetric Warm Streetlamp Halos & Snow Light-Spill Decals (Zero extra shadow-map cost!)
  const haloMat = new THREE.SpriteMaterial({
    map: pbr.haloTex,
    color: "#ffd07a",
    transparent: true,
    opacity: night ? 0.78 : sunset ? 0.56 : 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spillMat = new THREE.MeshBasicMaterial({
    map: pbr.spillTex,
    transparent: true,
    opacity: night ? 0.85 : sunset ? 0.55 : 0.25,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spillGeo = new THREE.CircleGeometry(1.45, 20).rotateX(-Math.PI * 0.5);
  for (const [lx, lz] of lampPositions) {
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, 2.24, lz);
    halo.scale.setScalar(night ? 1.15 : 0.78);
    halo.userData.noAO = true;
    const spill = new THREE.Mesh(spillGeo, spillMat);
    spill.position.set(lx, 0.022, lz);
    spill.userData.noAO = true;
    village.add(halo, spill);
  }

  // 6. Chimney Smoke Puffs (positioned right above the 6 Blender houses' fieldstone chimneys!)
  const houseLayout: {
    kind: "chalet" | "manor" | "bakery";
    x: number;
    z: number;
    yaw: number;
    scale: number;
    wallHex: string;
    chimLocal: [number, number, number];
  }[] = [
    { kind: "bakery", x: -5.65, z: -1.35, yaw: 0.78, scale: 1.00, wallHex: "#f5e3c6", chimLocal: [-0.66, 4.18, -0.18] },
    { kind: "manor",  x: -4.45, z: -4.35, yaw: 0.48, scale: 1.02, wallHex: "#ecc6b4", chimLocal: [-0.75, 5.06, -0.22] },
    { kind: "chalet", x: -2.95, z: -7.20, yaw: 0.22, scale: 0.96, wallHex: "#d8e4dc", chimLocal: [0.76,  4.56, -0.16] },
    { kind: "chalet", x:  3.00, z: -7.10, yaw: -0.24, scale: 0.98, wallHex: "#f2d8a8", chimLocal: [0.76, 4.56, -0.16] },
    { kind: "manor",  x:  4.50, z: -4.25, yaw: -0.50, scale: 1.03, wallHex: "#dce5f0", chimLocal: [-0.75, 5.06, -0.22] },
    { kind: "bakery", x:  5.70, z: -1.30, yaw: -0.78, scale: 0.98, wallHex: "#ebd0ba", chimLocal: [-0.66, 4.18, -0.18] },
  ];

  const smokePuffs: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number }[] = [];
  const smokeMat = new THREE.MeshBasicMaterial({ color: night ? "#a8c0dc" : "#f2f6fb", transparent: true, opacity: night ? 0.28 : 0.38, depthWrite: false });
  const smokeGeo = new THREE.SphereGeometry(0.15, 8, 6);
  for (let hi = 0; hi < houseLayout.length; hi++) {
    const hs = houseLayout[hi];
    const worldChim = new THREE.Vector3(hs.chimLocal[0] * hs.scale, hs.chimLocal[1] * hs.scale, hs.chimLocal[2] * hs.scale)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), hs.yaw)
      .add(new THREE.Vector3(hs.x, 0, hs.z));
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.userData.noAO = true;
      village.add(puff);
      smokePuffs.push({ mesh: puff, baseX: worldChim.x, baseY: worldChim.y, baseZ: worldChim.z, phase: hi * 1.4 + k * 2.1, speed: 0.42 + rnd() * 0.14 });
    }
  }

  // 7. Mount Sculpted Blender 5.1 Architectural Houses, Victorian Lamps & Snow-Draped Spruces asynchronously from cached GLB!
  const glbMount = new THREE.Group();
  village.add(glbMount);
  let disposed = false;

  loadVillageKit().then((kitModels) => {
    if (disposed || !glbMount.parent) return;

    // Clone the 6 distinct European storybook houses with bespoke plaster tints!
    for (const hs of houseLayout) {
      const src = kitModels[hs.kind];
      const clone = src.clone(true);
      clone.position.set(hs.x, 0, hs.z);
      clone.rotation.y = hs.yaw;
      clone.scale.setScalar(hs.scale);

      // Tint ONLY wall_plaster per house (cheap shallow material clone) & tune window warmth for day/sunset/night!
      const wallTint = new THREE.Color(hs.wallHex);
      clone.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const nextMats = mats.map((m) => {
          if (!(m instanceof THREE.MeshStandardMaterial)) return m;
          const mn = m.name || "";
          if (mn.includes("wall_plaster")) {
            const c = m.clone();
            c.color.copy(wallTint);
            c.userData.cached = false;
            return c;
          }
          if (mn.includes("window_warm_glow")) {
            const c = m.clone();
            c.emissiveIntensity = night ? 2.05 : sunset ? 1.65 : 1.15;
            c.userData.cached = false;
            return c;
          }
          return m;
        });
        child.material = Array.isArray(child.material) ? nextMats : nextMats[0];
      });
      glbMount.add(clone);
    }

    // Mount the 4 ornate sculpted Victorian Cast-Iron Streetlamps!
    for (let i = 0; i < lampPositions.length; i++) {
      const [lx, lz] = lampPositions[i];
      const lamp = kitModels.lamp.clone(true);
      lamp.position.set(lx, 0, lz);
      lamp.rotation.y = i % 2 === 0 ? 0.35 : -0.35;
      glbMount.add(lamp);
    }

    // Mount 10 sculpted snow-draped Alpine Spruces framing the cottages & central alpine valley!
    const spruceSpots: [number, number, number, number][] = [
      [-5.15, -2.95, 0.96, 0.4], [-3.65, -5.85, 0.94, 1.2], [-1.55, -8.35, 0.88, 2.1],
      [ 1.55, -8.45, 0.92, 0.8], [ 3.70, -5.75, 0.98, 2.7], [ 5.20, -2.85, 0.96, 1.9],
      [-6.85,  0.35, 1.02, 0.5], [ 6.95,  0.40, 1.04, 2.3],
      [-4.95, -7.85, 1.08, 1.1], [ 5.05, -7.75, 1.10, 0.3],
    ];
    for (const [px, pz, ps, pyaw] of spruceSpots) {
      const sp = kitModels.spruce.clone(true);
      sp.position.set(px, 0, pz);
      sp.rotation.y = pyaw;
      sp.scale.setScalar(ps);
      glbMount.add(sp);
    }
  }).catch(() => {});

  // 8. Warm Golden Village Courtyard Bounce Lights (Max 2 lightweight PointLights, zero shadow-map cost!)
  const plazaGlow = new THREE.PointLight("#ffc36e", night ? 2.8 : sunset ? 1.8 : 0.75, 15, 1.55);
  plazaGlow.position.set(0, 2.35, -1.6);
  village.add(plazaGlow);
  if (night || sunset) {
    const lampWarmth = new THREE.PointLight("#ffad52", night ? 1.85 : 1.15, 12, 1.65);
    lampWarmth.position.set(0, 1.85, -4.2);
    village.add(lampWarmth);
  }

  const liveFestoon = new THREE.Color();
  const sparkColAttr = sparkGeo.getAttribute("color") as THREE.BufferAttribute;

  return {
    group: village,
    update(t: number) {
      for (const s of smokePuffs) {
        const cyc = ((t * s.speed + s.phase) % 3.2) / 3.2;
        s.mesh.position.set(
          s.baseX + Math.sin(t * 0.8 + s.phase) * 0.14 * cyc + cyc * 0.28,
          s.baseY + cyc * 1.55,
          s.baseZ + Math.cos(t * 0.6 + s.phase) * 0.10 * cyc,
        );
        const sc = (0.45 + cyc * 1.38) * Math.sin(cyc * Math.PI);
        s.mesh.scale.setScalar(Math.max(0.001, sc));
      }
      // Subtle twinkling on overhead festoon string lights
      for (let i = 0; i < festoonBulbs.length; i++) {
        const b = festoonBulbs[i];
        const pulse = 0.78 + 0.26 * Math.sin(t * 2.1 + b.phase);
        liveFestoon.copy(b.color).multiplyScalar(pulse);
        festoonMesh.setColorAt(i, liveFestoon);
      }
      if (festoonMesh.instanceColor) festoonMesh.instanceColor.needsUpdate = true;

      // Gentle crystalline snow-sparkle glint across the plaza
      for (let i = 0; i < sparkCount; i++) {
        const gl = Math.pow(0.5 + 0.5 * Math.sin(t * 2.6 + sparkPhases[i]), 3.0);
        sparkColAttr.setXYZ(
          i,
          sparkBaseColors[i * 3] * gl,
          sparkBaseColors[i * 3 + 1] * gl,
          sparkBaseColors[i * 3 + 2] * gl,
        );
      }
      sparkColAttr.needsUpdate = true;
    },
    dispose() {
      disposed = true;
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
