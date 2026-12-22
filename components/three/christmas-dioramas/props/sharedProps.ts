// Reusable performance-optimized Low-Poly Christmas Props (instanced pines, fences, gift boxes,
// warm lantern posts, snowdrifts, rising chimney smoke, flickering fires, reindeer, wreaths & decorated trees).
// All props share the centralized `christmasMaterials.ts` registry and allocate zero objects inside `update(t)`.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";

export interface PineSpec {
  x: number;
  z: number;
  y?: number;
  scale?: number;
  rotY?: number;
}

/**
 * Adds any number of tiered snow-dusted low-poly pine trees using InstancedMesh
 * (only 7 draw calls total per scene regardless of tree count!).
 */
export function addLowPolyPineTrees(parent: THREE.Object3D, trees: PineSpec[]) {
  if (!trees.length) return;
  const m = getChristmasDioramaMaterials();
  const count = trees.length;

  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.72, 6);
  const tier1Geo = new THREE.ConeGeometry(1.08, 1.32, 7);
  const tier2Geo = new THREE.ConeGeometry(0.84, 1.18, 7);
  const tier3Geo = new THREE.ConeGeometry(0.56, 0.96, 7);
  const snow1Geo = new THREE.ConeGeometry(0.88, 0.56, 7);
  const snow2Geo = new THREE.ConeGeometry(0.66, 0.52, 7);
  const snow3Geo = new THREE.ConeGeometry(0.46, 0.62, 7);

  const trunks = new THREE.InstancedMesh(trunkGeo, m.darkLog, count);
  const t1 = new THREE.InstancedMesh(tier1Geo, m.pineDark, count);
  const t2 = new THREE.InstancedMesh(tier2Geo, m.pineMid, count);
  const t3 = new THREE.InstancedMesh(tier3Geo, m.pineDark, count);
  const s1 = new THREE.InstancedMesh(snow1Geo, m.snow, count);
  const s2 = new THREE.InstancedMesh(snow2Geo, m.snow, count);
  const s3 = new THREE.InstancedMesh(snow3Geo, m.snow, count);

  for (const im of [trunks, t1, t2, t3, s1, s2, s3]) {
    im.castShadow = true;
    im.receiveShadow = true;
    parent.add(im);
  }

  const dummy = new THREE.Object3D();
  trees.forEach((tr, i) => {
    const sc = tr.scale ?? 1;
    const y0 = tr.y ?? 0;
    const ry = tr.rotY ?? i * 1.17;
    const set = (im: THREE.InstancedMesh, dy: number, rotOff = 0) => {
      dummy.position.set(tr.x, y0 + dy * sc, tr.z);
      dummy.rotation.set(0, ry + rotOff, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    };
    set(trunks, 0.36);
    set(t1, 1.20, 0);
    set(s1, 1.62, 0.25);
    set(t2, 2.02, 0.45);
    set(s2, 2.38, 0.7);
    set(t3, 2.74, 0.9);
    set(s3, 2.98, 1.1);
  });

  for (const im of [trunks, t1, t2, t3, s1, s2, s3]) im.instanceMatrix.needsUpdate = true;
}

/** Chunky low-poly wooden fence segment along local X axis (`-length/2` to `+length/2`, base at y = 0). */
export function createWoodenFence(length = 2.4, posts = 3) {
  const m = getChristmasDioramaMaterials();
  const group = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.16, 0.74, 0.16);
  const capGeo = new THREE.BoxGeometry(0.19, 0.08, 0.19);
  for (let i = 0; i < posts; i++) {
    const x = posts === 1 ? 0 : -length * 0.5 + (i / (posts - 1)) * length;
    const post = new THREE.Mesh(postGeo, m.warmTimber);
    post.position.set(x, 0.37, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);

    const cap = new THREE.Mesh(capGeo, m.snow);
    cap.position.set(x, 0.76, 0);
    group.add(cap);
  }
  for (const ry of [0.24, 0.54]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length + 0.12, 0.1, 0.07), m.plankWood);
    rail.position.set(0, ry, 0.03);
    rail.castShadow = true;
    group.add(rail);
  }
  return group;
}

export type GiftColorKey = "red" | "green" | "blue" | "teal" | "yellow" | "purple";

/** Wrapped low-poly gift box with ribbon cross & sculpted bow (`y = 0` at bottom). */
export function createGiftBox(color: GiftColorKey = "red", ribbon: "gold" | "red" | "white" = "gold", sx = 0.58, sy = 0.54, sz = 0.58) {
  const m = getChristmasDioramaMaterials();
  const boxMats: Record<GiftColorKey, THREE.Material> = {
    red: m.festiveRed,
    green: m.festiveGreen,
    blue: m.blueGift,
    teal: m.tealGift,
    yellow: m.yellowGift,
    purple: m.purpleGift,
  };
  const ribMat = ribbon === "gold" ? m.gold : ribbon === "red" ? m.festiveRed : m.frosting;
  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy * 0.84, sz), boxMats[color]);
  body.position.y = sy * 0.42;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.07, sy * 0.2, sz * 1.07), boxMats[color]);
  lid.position.y = sy * 0.9;
  lid.castShadow = true;
  g.add(lid);

  const bandX = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.09, sy * 1.02, Math.min(sx, sz) * 0.18), ribMat);
  bandX.position.y = sy * 0.51;
  g.add(bandX);

  const bandZ = new THREE.Mesh(new THREE.BoxGeometry(Math.min(sx, sz) * 0.18, sy * 1.02, sz * 1.09), ribMat);
  bandZ.position.y = sy * 0.51;
  g.add(bandZ);

  const bowR = Math.min(sx, sz) * 0.22;
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(bowR, bowR * 0.32, 5, 8), ribMat);
    loop.position.set(side * bowR * 0.85, sy + bowR * 0.45, 0);
    loop.rotation.set(0.25, side * 0.4, side * 0.35);
    g.add(loop);
  }
  return g;
}

/** Stylized Victorian dark-iron lamp post with emissive warm amber glass lantern (`y = 0` at base). */
export function createWarmLanternPost(height = 2.35) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.32, 6), m.darkIron);
  base.position.y = 0.16;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, height - 0.55, 6), m.darkIron);
  pole.position.y = 0.32 + (height - 0.55) * 0.5;
  pole.castShadow = true;
  g.add(pole);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.14, 6), m.darkIron);
  collar.position.y = height - 0.32;
  g.add(collar);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 6), m.amberGlow);
  glass.position.y = height - 0.1;
  g.add(glass);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 6), m.darkIron);
  roof.position.y = height + 0.16;
  g.add(roof);

  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 6), m.snow);
  snowCap.position.y = height + 0.22;
  g.add(snowCap);

  return g;
}

/** Small glowing corner snow lantern (like Scene 03 Santa's Sleigh). */
export function createGroundLantern(scale = 1) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 6), m.darkIron);
  foot.position.y = 0.06;
  g.add(foot);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.36, 6), m.amberGlow);
  core.position.y = 0.28;
  g.add(core);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 6), m.darkIron);
  cap.position.y = 0.56;
  g.add(cap);
  const snow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.11, 6), m.snow);
  snow.position.y = 0.62;
  g.add(snow);
  g.scale.setScalar(scale);
  return g;
}

/** Rounded low-poly snowdrift mound (`y = 0` at base). */
export function createSnowDrift(rx = 1.2, ry = 0.42, rz = 0.9) {
  const m = getChristmasDioramaMaterials();
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m.snow);
  mesh.scale.set(rx, ry, rz);
  mesh.position.y = ry * 0.28;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Animated low-poly rising chimney/locomotive smoke puffs (zero per-frame allocations). */
export function createRisingSmoke(origin: [number, number, number], scale = 1, count = 5, driftX = 0.45) {
  const m = getChristmasDioramaMaterials();
  const group = new THREE.Group();
  group.position.set(...origin);
  const puffs: THREE.Mesh[] = [];
  const geo = new THREE.IcosahedronGeometry(0.26 * scale, 1);
  for (let i = 0; i < count; i++) {
    const puff = new THREE.Mesh(geo, m.smoke);
    puff.castShadow = false;
    group.add(puff);
    puffs.push(puff);
  }
  return {
    object: group,
    update(t: number) {
      for (let i = 0; i < count; i++) {
        const phase = (t * 0.36 + i / count) % 1;
        const p = puffs[i];
        p.position.set(
          driftX * phase * scale + Math.sin(t * 1.4 + i * 2.1) * 0.12 * scale,
          phase * 1.95 * scale,
          Math.cos(t * 1.1 + i * 1.7) * 0.1 * scale,
        );
        const s = Math.sin(phase * Math.PI) * (0.45 + phase * 1.15);
        p.scale.setScalar(Math.max(0.001, s));
        p.rotation.y = t * 0.4 + i;
      }
    },
  };
}

/** Flickering low-poly campfire / fireplace flame with warm dancing cones + optional PointLight. */
export function createFlickeringFire(origin: [number, number, number], scale = 1, withLight = true) {
  const m = getChristmasDioramaMaterials();
  const group = new THREE.Group();
  group.position.set(...origin);

  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 0.92 * scale, 6), m.fireGlow);
  outer.position.y = 0.44 * scale;
  group.add(outer);

  const left = new THREE.Mesh(new THREE.ConeGeometry(0.26 * scale, 0.65 * scale, 5), m.fireGlow);
  left.position.set(-0.18 * scale, 0.34 * scale, 0.08 * scale);
  left.rotation.z = 0.24;
  group.add(left);

  const right = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.58 * scale, 5), m.fireGlow);
  right.position.set(0.18 * scale, 0.3 * scale, -0.06 * scale);
  right.rotation.z = -0.22;
  group.add(right);

  const core = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 0.56 * scale, 5), m.fireCoreGlow);
  core.position.y = 0.28 * scale;
  group.add(core);

  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight("#ff9b42", 2.8 * scale, 7.5 * scale, 1.6);
    light.position.y = 0.65 * scale;
    group.add(light);
  }

  return {
    object: group,
    update(t: number) {
      const f1 = Math.sin(t * 11.3) * 0.1 + Math.cos(t * 17.7) * 0.06;
      const f2 = Math.sin(t * 13.1 + 1.4) * 0.12;
      outer.scale.set(1 + f2 * 0.4, 1 + f1, 1 - f2 * 0.3);
      left.scale.set(1, 0.92 + f2, 1);
      right.scale.set(1, 0.95 - f1 * 0.8, 1);
      core.scale.set(1, 1 + f1 * 1.2, 1);
      if (light) light.intensity = (2.6 + f1 * 2.2) * scale;
    },
  };
}

/** Twinkling low-poly golden sparkle trail (e.g. behind Santa's Sleigh). */
export function createSparkleTrail(points: [number, number, number][]) {
  const m = getChristmasDioramaMaterials();
  const group = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(0.11, 0);
  const stars: THREE.Mesh[] = [];
  for (const [x, y, z] of points) {
    const s = new THREE.Mesh(geo, m.starGlow);
    s.position.set(x, y, z);
    group.add(s);
    stars.push(s);
  }
  return {
    object: group,
    update(t: number) {
      for (let i = 0; i < stars.length; i++) {
        const pulse = 0.45 + 0.65 * Math.abs(Math.sin(t * 2.8 + i * 0.9));
        stars[i].scale.setScalar(pulse);
        stars[i].rotation.y = t * 1.6 + i;
      }
    },
  };
}

/** Graceful sculpted low-poly stag reindeer with tapered body, arched neck, chiseled head, branching antlers & articulated legs (`y = 0` at hooves). */
export function createReindeer(withHarness = false, scale = 1) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  // Sculpted tapered torso (broad chest, slender waist, rounded hindquarters — no boxy cube!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.96, 7).rotateX(Math.PI / 2), m.furTan);
  torso.scale.set(0.95, 1.08, 1.0);
  torso.position.set(0, 0.84, 0);
  torso.castShadow = true;
  g.add(torso);

  const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 1), m.furTan);
  chest.scale.set(0.88, 1.02, 0.95);
  chest.position.set(0, 0.86, 0.42);
  chest.castShadow = true;
  g.add(chest);

  const rump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), m.furTan);
  rump.scale.set(0.86, 0.98, 0.95);
  rump.position.set(0, 0.84, -0.42);
  rump.castShadow = true;
  g.add(rump);

  // Cream underbelly & fluffy chest ruff
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.78, 6).rotateX(Math.PI / 2), m.furCream);
  belly.position.set(0, 0.68, 0.02);
  g.add(belly);

  const ruff = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.34, 6), m.furCream);
  ruff.rotation.x = Math.PI * 0.72;
  ruff.position.set(0, 0.94, 0.56);
  g.add(ruff);

  // Graceful arched tapered neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.19, 0.58, 6), m.furTan);
  neck.position.set(0, 1.18, 0.52);
  neck.rotation.x = 0.34;
  neck.castShadow = true;
  g.add(neck);

  // Chiseled angular stag head + tapered muzzle + dark eyes + pointed ears
  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), m.furTan);
  cranium.scale.set(0.85, 0.88, 1.12);
  cranium.position.set(0, 1.46, 0.68);
  cranium.castShadow = true;
  g.add(cranium);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.30, 6).rotateX(Math.PI / 2 + 0.12), m.furCream);
  muzzle.position.set(0, 1.41, 0.90);
  g.add(muzzle);

  const nose = new THREE.Mesh(new THREE.IcosahedronGeometry(0.058, 0), withHarness ? m.festiveRed : m.darkIron);
  nose.position.set(0, 1.41, 1.05);
  g.add(nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), m.darkIron);
    eye.position.set(side * 0.12, 1.49, 0.78);
    g.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 4), m.furTan);
    ear.position.set(side * 0.17, 1.58, 0.58);
    ear.rotation.set(-0.22, 0, side * -0.95);
    g.add(ear);
  }

  // Fluffy upturned cream tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 5), m.furCream);
  tail.position.set(0, 0.95, -0.64);
  tail.rotation.x = -0.95;
  g.add(tail);

  // 4 articulated slender low-poly legs (angled upper thigh/shoulder + slender lower shin + dark cloven hooves)
  const legSpecs: [number, number, number][] = [
    [-0.15, 0.36, 0.08], [0.15, 0.36, -0.04],
    [-0.15, -0.38, -0.10], [0.15, -0.38, 0.06],
  ];
  for (const [lx, lz, stride] of legSpecs) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.052, 0.38, 5), m.furTan);
    upper.position.set(lx, 0.54, lz + stride * 0.35);
    upper.rotation.x = stride;
    upper.castShadow = true;
    g.add(upper);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.36, 5), m.furTan);
    lower.position.set(lx, 0.23, lz - stride * 0.15);
    lower.rotation.x = -stride * 0.55;
    lower.castShadow = true;
    g.add(lower);

    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.08, 5), m.darkIron);
    hoof.position.set(lx, 0.04, lz - stride * 0.22);
    g.add(hoof);
  }

  // Sculpted multi-tined branching stag antlers (swept main beam + brow tine + upper fork!)
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.58, 5), m.antler);
    beam.position.set(side * 0.18, 1.80, 0.62);
    beam.rotation.set(-0.34, 0, side * -0.48);
    g.add(beam);

    const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.26, 5), m.antler);
    brow.position.set(side * 0.16, 1.76, 0.76);
    brow.rotation.set(0.65, 0, side * -0.22);
    g.add(brow);

    const fork1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.024, 0.30, 5), m.antler);
    fork1.position.set(side * 0.31, 1.98, 0.66);
    fork1.rotation.set(0.28, 0, side * -0.18);
    g.add(fork1);

    const fork2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.26, 5), m.antler);
    fork2.position.set(side * 0.34, 2.02, 0.50);
    fork2.rotation.set(-0.42, 0, side * -0.62);
    g.add(fork2);
  }

  if (withHarness) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 5, 10), m.festiveRed);
    strap.position.set(0, 0.85, 0.18);
    g.add(strap);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.042, 5, 10), m.festiveRed);
    collar.position.set(0, 1.04, 0.48);
    collar.rotation.x = Math.PI * 0.4;
    g.add(collar);
    const bell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 0), m.gold);
    bell.position.set(0, 0.92, 0.67);
    g.add(bell);
  }

  g.scale.setScalar(scale);
  return g;
}

/** Grand decorated low-poly Christmas tree with ornaments, pulsing star topper & gift base (`y = 0` at base). */
export function createDecoratedTree(scale = 1) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.85, 7), m.darkLog);
  trunk.position.y = 0.42;
  trunk.castShadow = true;
  g.add(trunk);

  const tiers: [number, number, number, number][] = [
    [1.62, 1.48, 1.38, 0],
    [1.28, 1.32, 2.28, 0.4],
    [0.94, 1.16, 3.06, 0.8],
    [0.60, 0.94, 3.74, 1.2],
  ];
  const baubleMats = [m.festiveRed, m.gold, m.blueGift, m.amberGlow];
  const baubleGeo = new THREE.IcosahedronGeometry(0.12, 0);

  tiers.forEach(([rad, h, y, rot], idx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 8), idx % 2 === 0 ? m.pineDark : m.pineMid);
    cone.position.y = y;
    cone.rotation.y = rot;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);

    // Snow cap accents on tier ridges
    const snow = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.72, h * 0.35, 8), m.snow);
    snow.position.y = y + h * 0.28;
    snow.rotation.y = rot + 0.2;
    g.add(snow);

    // Baubles & warm fairy lights ringing each tier
    const count = 8 - idx;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + idx * 0.55;
      const b = new THREE.Mesh(baubleGeo, baubleMats[(k + idx) % baubleMats.length]);
      b.position.set(Math.cos(a) * rad * 0.84, y - h * 0.22 + (k % 2) * 0.18, Math.sin(a) * rad * 0.84);
      g.add(b);
    }
  });

  // Glowing 5-pointed low-poly golden star topper
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.42 : 0.19;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
  starGeo.center();
  const star = new THREE.Mesh(starGeo, m.starGlow);
  star.position.y = 4.44;
  g.add(star);

  g.scale.setScalar(scale);
  return {
    object: g,
    update(t: number) {
      const pulse = 1 + Math.sin(t * 2.6) * 0.08;
      star.scale.setScalar(pulse);
      star.rotation.y = Math.sin(t * 0.7) * 0.22;
    },
  };
}

/** Festive low-poly holiday wreath with berries and bow (lies in local XY plane, facing +Z). */
export function createWreath(radius = 0.42) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.3, 6, 12), m.festiveGreen);
  ring.castShadow = true;
  g.add(ring);
  const berryGeo = new THREE.IcosahedronGeometry(radius * 0.14, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const berry = new THREE.Mesh(berryGeo, i % 2 === 0 ? m.festiveRed : m.gold);
    berry.position.set(Math.cos(a) * radius, Math.sin(a) * radius, radius * 0.25);
    g.add(berry);
  }
  const bow = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.7, radius * 0.3, radius * 0.22), m.festiveRed);
  bow.position.set(0, -radius * 0.92, radius * 0.22);
  g.add(bow);
  return g;
}

/** Stacked firewood logs (`y = 0` at base). */
export function createFirewoodPile(scale = 1) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  const logGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.76, 6);
  logGeo.rotateZ(Math.PI / 2);
  const coords: [number, number][] = [
    [0.11, -0.22], [0.11, 0], [0.11, 0.22],
    [0.28, -0.11], [0.28, 0.11],
    [0.44, 0],
  ];
  for (const [y, z] of coords) {
    const log = new THREE.Mesh(logGeo, m.darkLog);
    log.position.set(0, y, z);
    log.castShadow = true;
    g.add(log);
  }
  const snow = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.26), m.snow);
  snow.position.set(0, 0.54, 0);
  g.add(snow);
  g.scale.setScalar(scale);
  return g;
}

/** Glowing multipane low-poly cottage window (centered in XY, facing +Z). */
export function createWindowPane(w = 0.82, h = 0.88, snowySill = true) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), m.amberGlow);
  g.add(glass);
  // Frame + muntin crossbars
  const t = 0.08;
  for (const [fw, fh, fx, fy] of [
    [w + t * 2, t, 0, h * 0.5 + t * 0.4],
    [w + t * 2, t, 0, -h * 0.5 - t * 0.4],
    [t, h + t, -w * 0.5 - t * 0.4, 0],
    [t, h + t, w * 0.5 + t * 0.4, 0],
    [t * 0.7, h, 0, 0],
    [w, t * 0.7, 0, 0],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.14), m.darkLog);
    bar.position.set(fx, fy, 0.03);
    g.add(bar);
  }
  if (snowySill) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.1, 0.24), m.snow);
    sill.position.set(0, -h * 0.5 - 0.09, 0.08);
    g.add(sill);
  }
  return g;
}

/** Hanging warm string lights along a sagging catenary curve between two 3D points. */
export function createStringLights(start: THREE.Vector3, end: THREE.Vector3, bulbs = 6, sag = 0.35) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  const mid = start.clone().lerp(end, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.022, 4, false), m.darkIron);
  g.add(wire);
  const bulbGeo = new THREE.IcosahedronGeometry(0.08, 0);
  for (let i = 1; i <= bulbs; i++) {
    const p = curve.getPointAt(i / (bulbs + 1));
    const bulb = new THREE.Mesh(bulbGeo, m.amberGlow);
    bulb.position.copy(p);
    bulb.position.y -= 0.06;
    g.add(bulb);
  }
  return g;
}
