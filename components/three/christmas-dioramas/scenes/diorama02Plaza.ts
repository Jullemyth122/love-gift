// 02 | Festive Village Plaza: Cobblestone square, giant decorated Christmas tree with glowing star topper
// and gift piles, wooden park benches, 4 warm lamp posts, and perimeter wooden fences.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createDecoratedTree,
  createGiftBox,
  createStringLights,
  createWarmLanternPost,
  createWoodenFence,
  type GiftColorKey,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

function createParkBench() {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.44), m.darkIron);
    leg.position.set(sx, 0.28, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.48), m.plankWood);
  seat.position.set(0, 0.54, 0.04);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.09), m.warmTimber);
  back.position.set(0, 0.86, -0.2);
  back.rotation.x = -0.18;
  back.castShadow = true;
  g.add(back);
  const snow = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.14), m.snow);
  snow.position.set(0, 1.09, -0.24);
  g.add(snow);
  return g;
}

export function buildDiorama02Plaza(props: DioramaProps = {}): DioramaInstance {
  const root = new THREE.Group();
  root.name = "diorama02Plaza";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "cobblestone" }));

  // Giant decorated Christmas tree standing proudly at plaza center
  const heroTree = createDecoratedTree(1.24);
  heroTree.object.position.set(0, 0.08, -0.15);
  root.add(heroTree.object);

  // Abundant pile of colorful wrapped gift boxes ringing the tree base (zero box-to-box overlap!)
  const gifts: [number, number, GiftColorKey, "gold" | "red" | "white", number, number, number, number][] = [
    [-1.42, 0.85, "red", "gold", 0.68, 0.60, 0.68, 0.25],
    [-0.52, 1.48, "blue", "white", 0.60, 0.50, 0.60, -0.2],
    [0.52, 1.48, "green", "red", 0.68, 0.62, 0.64, 0.35],
    [1.45, 0.82, "yellow", "red", 0.58, 0.54, 0.58, -0.4],
    [-1.52, -0.35, "purple", "gold", 0.58, 0.54, 0.58, 0.5],
    [1.48, -0.38, "teal", "white", 0.60, 0.50, 0.60, -0.15],
    [0.02, 1.98, "red", "white", 0.44, 0.40, 0.44, 0.55],
  ];
  for (const [gx, gz, col, rib, sx, sy, sz, ry] of gifts) {
    const box = createGiftBox(col, rib, sx, sy, sz);
    box.position.set(gx, 0.06, gz);
    box.rotation.y = ry;
    root.add(box);
  }

  // 4 Victorian glowing lamp posts framing the cobblestone square + warm festoon string lights draped overhead!
  const lamps: [number, number][] = [[-3.15, -2.95], [3.15, -2.95], [3.15, 2.25], [-3.15, 2.25]];
  for (const [lx, lz] of lamps) {
    const post = createWarmLanternPost(2.45);
    post.position.set(lx, 0.05, lz);
    root.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const [x1, z1] = lamps[i], [x2, z2] = lamps[i + 1];
    root.add(createStringLights(new THREE.Vector3(x1, 2.38, z1), new THREE.Vector3(x2, 2.38, z2), 7, 0.32));
  }

  // 3 cozy wooden park benches facing the tree (generous spacing from lamp posts & fences!)
  const b1 = createParkBench();
  b1.position.set(-3.35, 0.05, -0.35);
  b1.rotation.y = Math.PI * 0.48;
  root.add(b1);

  const b2 = createParkBench();
  b2.position.set(3.35, 0.05, -0.35);
  b2.rotation.y = -Math.PI * 0.48;
  root.add(b2);

  const b3 = createParkBench();
  b3.position.set(0, 0.05, -3.45);
  root.add(b3);

  // Perimeter wooden fences lining the front-left, front-right & side edges cleanly clear of benches/lamps
  for (const [fx, fz, ry, len] of [
    [-2.55, 4.15, 0.03, 2.4],
    [2.55, 4.15, -0.03, 2.4],
    [-4.25, 2.75, Math.PI / 2, 2.1],
    [4.25, 2.75, Math.PI / 2, 2.1],
  ] as [number, number, number, number][]) {
    const fence = createWoodenFence(len, 3);
    fence.position.set(fx, 0, fz);
    fence.rotation.y = ry;
    root.add(fence);
  }

  // Corner pine accents cleanly outside the square
  addLowPolyPineTrees(root, [
    { x: -4.45, z: -4.05, scale: 0.96 },
    { x: 4.45, z: -4.05, scale: 0.98 },
  ]);

  // 2 warm PointLights (tree glow + plaza lanterns)
  const treeLight = new THREE.PointLight("#ffbe5e", 2.4, 10, 1.5);
  treeLight.position.set(0, 3.4, 0.4);
  root.add(treeLight);
  const plazaFill = new THREE.PointLight("#ffaa44", 1.5, 9, 1.6);
  plazaFill.position.set(0, 2.1, 2.4);
  root.add(plazaFill);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      heroTree.update(t);
      treeLight.intensity = 2.35 + Math.sin(t * 2.6) * 0.22;
    },
  };
}
