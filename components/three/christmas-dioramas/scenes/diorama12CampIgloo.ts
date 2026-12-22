// 12 | Winter Camp & Igloo: Authentic tiered snow-block igloo dome (real individual staggered snow bricks +
// radiating arched tunnel voussoir blocks + deep warm glowing hearth interior), stone-ringed crackling campfire
// with glowing ember bed, snow-capped woodpile, rustic log bench, sculpted stag reindeer, and snowy pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createFirewoodPile,
  createFlickeringFire,
  createGroundLantern,
  createReindeer,
  createSnowDrift,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

/** Builds a handcrafted low-poly igloo out of real staggered tiered snow-block courses + arched tunnel voussoirs! */
function createSnowBlockIgloo() {
  const m = getChristmasDioramaMaterials();
  const igloo = new THREE.Group();
  const R = 2.08;

  // Recessed cool-blue mortar inner dome so every staggered block seam shows crisp realistic snow-ice shadow lines!
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(R - 0.08, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    m.snowShadow,
  );
  igloo.add(innerCore);

  // 5 concentric courses of individual staggered snow blocks (skipping front tunnel doorway cutout!)
  const courses: { phi: number; count: number; bh: number; bd: number }[] = [
    { phi: 0.13, count: 16, bh: 0.44, bd: 0.28 },
    { phi: 0.36, count: 15, bh: 0.42, bd: 0.27 },
    { phi: 0.60, count: 13, bh: 0.40, bd: 0.26 },
    { phi: 0.85, count: 10, bh: 0.38, bd: 0.25 },
    { phi: 1.12, count: 7, bh: 0.36, bd: 0.24 },
  ];

  courses.forEach((course, rowIdx) => {
    const ringR = Math.cos(course.phi) * R;
    const y = Math.sin(course.phi) * R;
    const arcLen = (2 * Math.PI * ringR) / course.count;
    const blockW = arcLen * 0.89; // crisp recessed mortar gap between neighboring blocks!
    const blockGeo = new THREE.BoxGeometry(blockW, course.bh, course.bd);
    const stagger = (rowIdx % 2) * (Math.PI / course.count);

    for (let i = 0; i < course.count; i++) {
      const theta = (i / course.count) * Math.PI * 2 + stagger;
      const bx = Math.sin(theta) * ringR;
      const bz = Math.cos(theta) * ringR;

      // Leave clean arched cutout at the front (+Z) for the protruding vaulted entrance tunnel
      if (bz > 1.35 && Math.abs(bx) < 0.72 && y < 1.15) continue;

      const block = new THREE.Mesh(blockGeo, (i + rowIdx) % 3 === 0 ? m.frosting : m.snow);
      block.position.set(bx, y, bz);
      // Orient each snow block cleanly tangent to the dome curvature!
      block.lookAt(0, y + Math.tan(course.phi) * ringR * 0.65, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      igloo.add(block);
    }
  });

  // Carved faceted circular keystone snow cap crowning the top of the dome
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.24, 8), m.snow);
  crown.position.y = R - 0.04;
  crown.castShadow = true;
  crown.receiveShadow = true;
  igloo.add(crown);

  // Authentic Arched Snow-Block Entrance Tunnel (protruding along +Z from z = 1.55 to z = 2.68!)
  const tunnelDepth = 1.12;
  const tunnelZ = 2.08;
  const archR = 0.78;

  // Lower vertical side-wall brick pairs of the tunnel
  for (const side of [-1, 1]) {
    for (let r = 0; r < 2; r++) {
      const sideBrick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, tunnelDepth * 0.94), m.snow);
      sideBrick.position.set(side * (archR - 0.04), 0.13 + r * 0.26, tunnelZ);
      sideBrick.castShadow = true;
      sideBrick.receiveShadow = true;
      igloo.add(sideBrick);
    }
  }
  // 7 radiating arch voussoir snow blocks forming the thick vaulted tunnel roof!
  const archCount = 7;
  for (let i = 0; i < archCount; i++) {
    const a = (i / (archCount - 1)) * Math.PI; // 0 (right) -> PI (left)
    const ax = Math.cos(a) * archR;
    const ay = 0.52 + Math.sin(a) * archR;
    const voussoir = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, tunnelDepth), i % 2 === 0 ? m.snow : m.frosting);
    voussoir.position.set(ax, ay, tunnelZ);
    voussoir.rotation.z = a - Math.PI / 2;
    voussoir.castShadow = true;
    voussoir.receiveShadow = true;
    igloo.add(voussoir);
  }
  // Second recessed inner shadow arch ring framing the doorway depth
  const archShadow = new THREE.Mesh(
    new THREE.TorusGeometry(archR - 0.12, 0.07, 5, 10, Math.PI),
    m.snowShadow,
  );
  archShadow.position.set(0, 0.52, tunnelZ + tunnelDepth * 0.45);
  igloo.add(archShadow);

  // Deep recessed warm glowing interior hearth chamber inside the igloo tunnel (crisp snow bricks stay unwashed!)
  const glowArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.32, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
    m.amberGlow,
  );
  glowArch.position.set(0, 0.52, 1.56);
  igloo.add(glowArch);
  const glowLower = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.52, 0.32), m.amberGlow);
  glowLower.position.set(0, 0.26, 1.56);
  igloo.add(glowLower);

  // Subtle warm amber hearth glow peeking out through the vaulted igloo entrance
  const iglooLight = new THREE.PointLight("#ffaa44", 0.65, 4.2, 1.9);
  iglooLight.position.set(0, 0.56, 2.25);
  igloo.add(iglooLight);

  return igloo;
}

export function buildDiorama12CampIgloo(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama12CampIgloo";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  // 1. Handcrafted Staggered Snow-Block Igloo (rear-center-right, angled gracefully toward the camp)
  const igloo = createSnowBlockIgloo();
  igloo.position.set(0.85, 0, -0.95);
  igloo.rotation.y = -Math.PI * 0.16;
  root.add(igloo);

  // 2. Crackling Stone-Ringed Campfire in front-left clearing (well separated from the igloo arch!)
  const campPos: [number, number, number] = [-1.85, 0, 1.65];
  const stoneGeo = new THREE.IcosahedronGeometry(0.24, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const st = new THREE.Mesh(stoneGeo, i % 2 === 0 ? m.stone : m.stoneDark);
    st.scale.set(1.18, 0.72, 1.0);
    st.position.set(campPos[0] + Math.cos(a) * 0.80, 0.14, campPos[2] + Math.sin(a) * 0.80);
    st.rotation.y = a;
    st.castShadow = true;
    root.add(st);
  }
  // Glowing ember bed under crossed charred logs
  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.12, 8), m.fireGlow);
  embers.position.set(campPos[0], 0.06, campPos[2]);
  root.add(embers);
  for (const ry of [0.25, 1.3, 2.35]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.18, 6).rotateZ(Math.PI / 2), m.darkLog);
    log.position.set(campPos[0], 0.19, campPos[2]);
    log.rotation.y = ry;
    root.add(log);
  }
  const fire = createFlickeringFire([campPos[0], 0.22, campPos[2]], 1.12, true);
  root.add(fire.object);

  // Stacked firewood pile, rustic log seating & warm camp snow lantern cleanly spaced around the fire
  const firewood = createFirewoodPile(1.12);
  firewood.position.set(-3.45, 0, 0.55);
  firewood.rotation.y = 0.55;
  root.add(firewood);

  const logSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.52, 7).rotateZ(Math.PI / 2), m.warmTimber);
  logSeat.position.set(0.28, 0.2, 3.05);
  logSeat.rotation.y = -0.32;
  logSeat.castShadow = true;
  root.add(logSeat);

  const campLantern = createGroundLantern(0.92);
  campLantern.position.set(1.65, 0, 3.15);
  root.add(campLantern);

  // 3. Sculpted graceful low-poly stag Reindeer standing proudly on the right watching camp!
  const deer = createReindeer(false, 1.18);
  deer.position.set(3.25, 0, 1.85);
  deer.rotation.y = -Math.PI * 0.62;
  root.add(deer);

  // Soft snowdrifts & snow-dusted pine trees framing the winter camp
  const d1 = createSnowDrift(1.35, 0.34, 1.0);
  d1.position.set(-3.15, 0, -2.35);
  root.add(d1);

  addLowPolyPineTrees(root, [
    { x: -4.25, z: -2.05, scale: 1.14 },
    { x: -2.35, z: -3.85, scale: 0.98 },
    { x: -4.45, z: 0.45, scale: 0.88 },
    { x: 4.15, z: -2.75, scale: 1.04 },
  ]);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      fire.update(t);
      deer.rotation.z = Math.sin(t * 1.4) * 0.015;
    },
  };
}
