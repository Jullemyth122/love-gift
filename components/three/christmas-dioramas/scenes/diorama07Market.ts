// 07 | Christmas Market: Two wooden stalls with striped awnings (orange/white and red/white),
// hanging warm string lights, counters of baked goods/pretzels, barrels, crates, and A-frame chalkboard sign.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createGiftBox,
  createStringLights,
  createWarmLanternPost,
  createWreath,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

function createMarketStall(awningType: "orange" | "red") {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  // Counter base + wooden backdrop + 4 corner posts
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.04, 1.48), m.warmTimber);
  counter.position.set(0, 0.52, 0);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.12, 1.66), m.plankWood);
  counterTop.position.set(0, 1.08, 0.04);
  counterTop.castShadow = true;
  g.add(counterTop);

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.35, 0.16), m.darkLog);
  backBoard.position.set(0, 1.18, -0.72);
  backBoard.castShadow = true;
  g.add(backBoard);

  for (const [px, pz] of [[-1.52, 0.68], [1.52, 0.68], [-1.52, -0.68], [1.52, -0.68]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.48, 0.16), m.darkLog);
    post.position.set(px, 1.24, pz);
    post.castShadow = true;
    g.add(post);
  }

  // Festive evergreen garland under the counter top
  const garland = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.2, 0.18), m.festiveGreen);
  garland.position.set(0, 0.94, 0.78);
  g.add(garland);

  // Sloped striped awning roof + thick snow overhang
  const awningMat = awningType === "orange" ? m.awningOrange : m.awningRed;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.16, 2.25), awningMat);
  awning.position.set(0, 2.66, 0.14);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  g.add(awning);

  const snowCap = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.16, 1.28), m.snow);
  snowCap.position.set(0, 2.84, -0.28);
  snowCap.rotation.x = 0.24;
  g.add(snowCap);

  // Hanging warm festoon string lights along front eave
  g.add(createStringLights(new THREE.Vector3(-1.55, 2.36, 0.86), new THREE.Vector3(1.55, 2.36, 0.86), 6, 0.18));

  // Wreath on back shelf
  const wreath = createWreath(0.32);
  wreath.position.set(0, 1.85, -0.58);
  g.add(wreath);

  // Countertop baked goods, golden pretzels, cocoa mugs & wooden crates!
  for (let i = -2; i <= 2; i++) {
    if (awningType === "red") {
      // Golden low-poly pretzels on display
      const pretzel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 5, 8), m.bakeryGold);
      pretzel.position.set(i * 0.52, 1.28, 0.22);
      pretzel.rotation.x = -0.35;
      g.add(pretzel);
    } else {
      // Warm cocoa mugs & pastries
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.22, 6), i % 2 === 0 ? m.festiveRed : m.frosting);
      mug.position.set(i * 0.54, 1.25, 0.24);
      g.add(mug);
      const pastry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), m.bakeryGold);
      pastry.scale.set(1.2, 0.7, 1.0);
      pastry.position.set(i * 0.54, 1.2, -0.24);
      g.add(pastry);
    }
  }

  return g;
}

export function buildDiorama07Market(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama07Market";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  // Two angled wooden market stalls forming a spacious holiday courtyard (clear gap between rear eaves!)
  const leftStall = createMarketStall("orange");
  leftStall.position.set(-2.3, 0, -0.75);
  leftStall.rotation.y = Math.PI * 0.16;
  root.add(leftStall);

  const rightStall = createMarketStall("red");
  rightStall.position.set(2.3, 0, -0.75);
  rightStall.rotation.y = -Math.PI * 0.16;
  root.add(rightStall);

  // Warm overhead string lights bridging the two stalls
  root.add(createStringLights(new THREE.Vector3(-0.85, 2.42, 0.18), new THREE.Vector3(0.85, 2.42, 0.18), 5, 0.24));

  // Wooden barrels cleanly separated beside the stalls (zero overlap!)
  for (const [bx, bz] of [[-3.9, 1.35], [3.85, 1.25], [3.35, 2.15]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.68, 8), m.warmTimber);
    barrel.position.set(bx, 0.34, bz);
    barrel.castShadow = true;
    root.add(barrel);
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.08, 8), m.darkIron);
    hoop.position.set(bx, 0.5, bz);
    root.add(hoop);
  }

  // Gift crate on the right + warm courtyard lamp post on the front-left
  const gift = createGiftBox("red", "gold", 0.56, 0.48, 0.56);
  gift.position.set(2.35, 0, 2.15);
  gift.rotation.y = 0.35;
  root.add(gift);

  const marketLamp = createWarmLanternPost(2.25);
  marketLamp.position.set(-2.35, 0, 2.55);
  root.add(marketLamp);

  // Cute A-frame chalkboard menu sign standing in the snow plaza
  const sign = new THREE.Group();
  sign.position.set(0.35, 0, 2.45);
  sign.rotation.y = -0.25;
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.96, 0.08), m.warmTimber);
  frontBoard.position.set(0, 0.48, 0.14);
  frontBoard.rotation.x = -0.18;
  frontBoard.castShadow = true;
  sign.add(frontBoard);
  const slate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.1), m.chalkboard);
  slate.position.set(0, 0.52, 0.15);
  slate.rotation.x = -0.18;
  sign.add(slate);
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.96, 0.08), m.warmTimber);
  backBoard.position.set(0, 0.48, -0.14);
  backBoard.rotation.x = 0.18;
  sign.add(backBoard);
  root.add(sign);

  // Framing snow-dusted pines strictly clear of stalls & barrels
  addLowPolyPineTrees(root, [
    { x: 0, z: -3.75, scale: 1.08 },
    { x: -4.45, z: -2.75, scale: 0.96 },
    { x: 4.45, z: -2.75, scale: 0.98 },
    { x: 4.55, z: 0.25, scale: 0.82 },
  ]);

  // 2 warm market stall PointLights
  const l1 = new THREE.PointLight("#ffaa44", 1.9, 7.5, 1.6);
  l1.position.set(-1.7, 2.1, 0.35);
  root.add(l1);
  const l2 = new THREE.PointLight("#ffaa44", 1.9, 7.5, 1.6);
  l2.position.set(1.7, 2.1, 0.35);
  root.add(l2);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      l1.intensity = 1.85 + Math.sin(t * 2.1) * 0.12;
      l2.intensity = 1.85 + Math.cos(t * 2.3) * 0.12;
    },
  };
}
