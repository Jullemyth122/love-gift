// 11 | Nutcracker Guard: Festive red-and-white striped guardhouse topped with a snowy roof & holiday wreath,
// flanked by two tall painted low-poly nutcracker soldiers, cobblestone path, gift boxes, and snowy pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createGiftBox,
  createWarmLanternPost,
  createWreath,
  type GiftColorKey,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

/** Stylized tall low-poly painted wooden Nutcracker soldier standing at attention (`y = 0` at plinth). */
function createNutcrackerSoldier(scale = 1) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  // Pedestal base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.86), m.darkLog);
  plinth.position.y = 0.12;
  plinth.castShadow = true;
  g.add(plinth);
  const plinthTrim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.9), m.gold);
  plinthTrim.position.y = 0.24;
  g.add(plinthTrim);

  // Tall black boots & blue trousers
  for (const lx of [-0.18, 0.18]) {
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.56, 6), m.darkIron);
    boot.position.set(lx, 0.52, 0);
    boot.castShadow = true;
    g.add(boot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.44, 6), m.coatBlue);
    leg.position.set(lx, 0.98, 0);
    g.add(leg);
  }

  // Crimson soldier tunic + gold belt + buttons + shoulder epaulets
  const tunic = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.46), m.festiveRed);
  tunic.position.y = 1.62;
  tunic.castShadow = true;
  g.add(tunic);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.5), m.darkIron);
  belt.position.y = 1.32;
  g.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.54), m.gold);
  buckle.position.y = 1.32;
  g.add(buckle);

  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.5), m.gold);
    btn.position.y = 1.56 + i * 0.18;
    g.add(btn);
  }

  // Arms + gold shoulder epaulets
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), m.gold);
    ep.position.set(side * 0.42, 2.04, 0);
    g.add(ep);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 6), m.festiveRed);
    arm.position.set(side * 0.46, 1.62, 0);
    arm.castShadow = true;
    g.add(arm);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.12, 6), m.gold);
    cuff.position.set(side * 0.46, 1.24, 0);
    g.add(cuff);
    const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), m.skin);
    hand.position.set(side * 0.46, 1.14, 0);
    g.add(hand);
  }

  // Painted head + crisp white nutcracker beard/mustache + rosy cheeks + tall black shako hat!
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 8), m.skin);
  head.position.y = 2.34;
  head.castShadow = true;
  g.add(head);

  const beard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.16), m.frosting);
  beard.position.set(0, 2.14, 0.24);
  g.add(beard);
  const stache = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.12), m.frosting);
  stache.position.set(0, 2.27, 0.28);
  g.add(stache);

  for (const ex of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), m.darkIron);
    eye.position.set(ex, 2.42, 0.26);
    g.add(eye);
  }

  const shako = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.72, 8), m.darkIron);
  shako.position.y = 2.94;
  shako.castShadow = true;
  g.add(shako);
  const shakoBand = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 8), m.gold);
  shakoBand.position.y = 2.66;
  g.add(shakoBand);
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m.gold);
  emblem.position.set(0, 2.96, 0.34);
  g.add(emblem);

  // Tall golden royal halberd spear held cleanly in right hand
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 3.15, 5), m.gold);
  staff.position.set(-0.56, 1.72, 0.12);
  g.add(staff);
  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.38, 4), m.gold);
  spearTip.position.set(-0.56, 3.42, 0.12);
  g.add(spearTip);

  g.scale.setScalar(scale);
  return g;
}

export function buildDiorama11Nutcracker(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama11Nutcracker";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  // Festive red-and-white striped Sentry Guardhouse centered in the rear
  const box = new THREE.Group();
  box.position.set(0, 0, -1.15);
  root.add(box);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.55, 2.15), m.awningRed);
  walls.position.y = 1.28;
  walls.castShadow = true;
  walls.receiveShadow = true;
  box.add(walls);

  // Warm backlit arched sentry doorway with frosting arch trim & cozy hanging lantern
  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.04, 0.24), m.frosting);
  archFrame.position.set(0, 1.02, 1.02);
  box.add(archFrame);
  const doorway = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.82, 0.26), m.darkLog);
  doorway.position.set(0, 0.92, 1.03);
  box.add(doorway);
  const doorwayWarm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.56, 0.28), m.amberGlow);
  doorwayWarm.position.set(0, 0.86, 1.04);
  box.add(doorwayWarm);
  // Crisp mullion bars over the warm sentry booth glass
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.32), m.frosting);
  barV.position.set(0, 0.86, 1.05);
  box.add(barV);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.32), m.frosting);
  barH.position.set(0, 1.05, 1.05);
  box.add(barH);

  // Gable + thick snow-capped pitched guardhouse roof + festive holiday wreath
  const gShape = new THREE.Shape();
  gShape.moveTo(-1.25, 0);
  gShape.lineTo(1.25, 0);
  gShape.lineTo(0, 1.18);
  gShape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gShape, { depth: 2.2, bevelEnabled: false }).translate(0, 2.54, -1.1),
    m.festiveRed,
  );
  box.add(gable);

  const sAng = Math.atan2(1.18, 1.25);
  const sLen = Math.hypot(1.25, 1.18) + 0.42;
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(sLen, 0.2, 2.65), m.festiveGreen);
    r.position.set(side * 0.72, 3.08, 0);
    r.rotation.z = -side * sAng;
    r.castShadow = true;
    box.add(r);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(sLen + 0.08, 0.28, 2.75), m.snow);
    sn.position.set(side * 0.73, 3.28, 0);
    sn.rotation.z = -side * sAng;
    sn.castShadow = true;
    box.add(sn);
  }
  const wreath = createWreath(0.46);
  wreath.position.set(0, 2.86, 1.22);
  box.add(wreath);

  // Two tall painted low-poly Nutcracker Soldiers standing proudly on guard (cleanly spaced from arch & pines!)
  const guardL = createNutcrackerSoldier(1.06);
  guardL.position.set(-1.88, 0, 0.68);
  guardL.rotation.y = 0.14;
  root.add(guardL);

  const guardR = createNutcrackerSoldier(1.06);
  guardR.position.set(1.88, 0, 0.68);
  guardR.rotation.y = -0.14;
  root.add(guardR);

  // Cobblestone walkway stones leading from the guardhouse arch
  for (const [sx, sz, r] of [[-0.45, 0.85, 0.36], [0.42, 1.05, 0.34], [0, 1.85, 0.4], [-0.35, 2.65, 0.38], [0.45, 2.85, 0.36]] as [number, number, number][]) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.1, 6), m.cobblestone);
    stone.position.set(sx, 0.04, sz);
    stone.receiveShadow = true;
    root.add(stone);
  }

  // Scattered festive gift boxes strictly clear of soldier plinths & each other
  const gifts: [number, number, GiftColorKey, "gold" | "red" | "white", number, number][] = [
    [-2.95, 2.05, "yellow", "red", 0.60, 0.25],
    [1.15, 2.95, "red", "gold", 0.64, -0.2],
    [2.32, 2.38, "blue", "white", 0.56, 0.35],
    [3.12, 1.45, "green", "red", 0.56, -0.4],
  ];
  for (const [gx, gz, col, rib, s, ry] of gifts) {
    const gift = createGiftBox(col, rib, s, s * 0.92, s);
    gift.position.set(gx, 0, gz);
    gift.rotation.y = ry;
    root.add(gift);
  }

  // Twin warm glowing royal sentry lamp posts flanking the front walkway
  for (const lx of [-2.45, 2.55]) {
    const lamp = createWarmLanternPost(2.15);
    lamp.position.set(lx, 0, 3.25);
    root.add(lamp);
  }

  // Framing snow-dusted pine trees cleanly behind the soldiers
  addLowPolyPineTrees(root, [
    { x: -4.15, z: -1.95, scale: 1.08 },
    { x: -4.25, z: 0.45, scale: 0.9 },
    { x: 4.15, z: -1.95, scale: 1.08 },
    { x: 4.25, z: 0.45, scale: 0.9 },
  ]);

  const warmGlow = new THREE.PointLight("#ffba5c", 2.0, 8.5, 1.6);
  warmGlow.position.set(0, 2.0, 1.4);
  root.add(warmGlow);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      // Subtle crisp sentinel breathing / salute sway
      guardL.rotation.z = Math.sin(t * 1.5) * 0.015;
      guardR.rotation.z = Math.sin(t * 1.5 + Math.PI) * 0.015;
    },
  };
}
