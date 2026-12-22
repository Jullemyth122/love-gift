// 10 | Windmill & Bakery: Stone-and-timber windmill with slowly rotating slatted sails, attached snowy
// bakery cottage with glowing storefront windows & awning, smoking chimney, warm lantern & wooden fences.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createRisingSmoke,
  createWarmLanternPost,
  createWindowPane,
  createWoodenFence,
  createWreath,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama10WindmillBakery(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama10WindmillBakery";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  const complex = new THREE.Group();
  complex.position.set(-0.2, 0, -0.45);
  complex.rotation.y = Math.PI * 0.14;
  root.add(complex);

  // 1. Stone-and-timber Windmill Tower (left side, spaced cleanly so rotating sails NEVER touch the bakery roof!)
  const mill = new THREE.Group();
  mill.position.set(-1.75, 0, -0.25);
  complex.add(mill);

  const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.34, 1.45, 8), m.stone);
  stoneBase.position.y = 0.72;
  stoneBase.castShadow = true;
  stoneBase.receiveShadow = true;
  mill.add(stoneBase);

  const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.12, 2.05, 8), m.plaster);
  upperTower.position.y = 2.45;
  upperTower.castShadow = true;
  mill.add(upperTower);

  // Timber ring beams + wooden arched door + small glowing upper window
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.18, 8), m.darkLog);
  band.position.y = 1.46;
  mill.add(band);

  const millDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 0.24), m.darkLog);
  millDoor.position.set(0, 0.58, 1.16);
  mill.add(millDoor);

  const millWin = createWindowPane(0.52, 0.56, true);
  millWin.position.set(0, 2.25, 0.96);
  mill.add(millWin);

  // Conical snowy timber cap roof
  const capRoof = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.18, 8), m.darkLog);
  capRoof.position.y = 4.05;
  capRoof.castShadow = true;
  mill.add(capRoof);
  const capSnow = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.88, 8), m.snow);
  capSnow.position.y = 4.22;
  mill.add(capSnow);

  // Rotating 4-blade wooden windmill sails mounted cleanly high on the front face (zero roof/ground/lamp collision!)
  const hub = new THREE.Group();
  hub.position.set(0, 3.65, 1.12);
  mill.add(hub);

  const hubCore = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 6).rotateX(Math.PI / 2), m.darkLog);
  hub.add(hubCore);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.88, 0.11), m.darkLog);
    spar.position.y = 0.94;
    spar.castShadow = true;
    arm.add(spar);

    // Slatted wooden sail frame + cream canvas sail panel
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.38, 0.05), m.plankWood);
    sail.position.set(0.25, 1.14, 0.04);
    sail.rotation.y = 0.18;
    sail.castShadow = true;
    arm.add(sail);
    for (let r = 0; r < 4; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.06, 0.09), m.darkLog);
      rung.position.set(0.25, 0.58 + r * 0.36, 0.04);
      arm.add(rung);
    }
    hub.add(arm);
  }

  // 2. Attached Cozy Snowy Bakery Cottage (right side)
  const bakery = new THREE.Group();
  bakery.position.set(1.45, 0, 0.25);
  complex.add(bakery);

  const bBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.95, 2.45), m.plaster);
  bBody.position.y = 0.98;
  bBody.castShadow = true;
  bBody.receiveShadow = true;
  bakery.add(bBody);

  // Timber corner trim + stone base skirt
  const bSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.34, 2.58), m.stone);
  bSkirt.position.y = 0.17;
  bakery.add(bSkirt);
  for (const [bx, bz] of [[-1.48, 1.2], [1.48, 1.2], [-1.48, -1.2], [1.48, -1.2]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.96, 0.18), m.darkLog);
    post.position.set(bx, 0.98, bz);
    bakery.add(post);
  }

  // Gable & snowy pitched roof
  const gShape = new THREE.Shape();
  gShape.moveTo(-1.55, 0);
  gShape.lineTo(1.55, 0);
  gShape.lineTo(0, 1.35);
  gShape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gShape, { depth: 2.46, bevelEnabled: false }).translate(0, 1.94, -1.23),
    m.plaster,
  );
  bakery.add(gable);

  const sAng = Math.atan2(1.35, 1.55);
  const sLen = Math.hypot(1.55, 1.35) + 0.46;
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(sLen, 0.2, 3.05), m.darkLog);
    r.position.set(side * 0.88, 2.58, 0);
    r.rotation.z = -side * sAng;
    r.castShadow = true;
    bakery.add(r);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(sLen + 0.08, 0.26, 3.15), m.snow);
    sn.position.set(side * 0.89, 2.78, 0);
    sn.rotation.z = -side * sAng;
    sn.castShadow = true;
    bakery.add(sn);
  }

  // Bakery storefront glowing window + red/white striped awning + wooden door
  const shopWin = createWindowPane(1.12, 0.82, true);
  shopWin.position.set(-0.35, 1.02, 1.26);
  bakery.add(shopWin);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.68), m.awningRed);
  awning.position.set(-0.35, 1.62, 1.5);
  awning.rotation.x = 0.35;
  awning.castShadow = true;
  bakery.add(awning);

  const bDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.28, 0.18), m.warmTimber);
  bDoor.position.set(0.84, 0.72, 1.24);
  bakery.add(bDoor);
  const bWreath = createWreath(0.22);
  bWreath.position.set(0.84, 1.02, 1.36);
  bakery.add(bWreath);

  const sideWin = createWindowPane(0.76, 0.74, true);
  sideWin.position.set(1.54, 1.05, 0);
  sideWin.rotation.y = Math.PI / 2;
  bakery.add(sideWin);

  // Smoking bakery chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.62), m.stone);
  chim.position.set(0.55, 3.25, -0.58);
  chim.castShadow = true;
  bakery.add(chim);
  const smoke = createRisingSmoke([0.55, 4.12, -0.58], 0.85, 5, 0.45);
  bakery.add(smoke.object);

  // Warm bakery storefront PointLight + lantern post + perimeter wooden fences + pines
  const bakeryLight = new THREE.PointLight("#ffaa44", 2.2, 8.5, 1.6);
  bakeryLight.position.set(0.9, 1.55, 2.05);
  complex.add(bakeryLight);

  const post = createWarmLanternPost(2.05);
  post.position.set(-3.35, 0, 2.35);
  root.add(post);

  const f1 = createWoodenFence(2.5, 3);
  f1.position.set(-1.15, 0, 3.55);
  f1.rotation.y = 0.12;
  root.add(f1);
  const f2 = createWoodenFence(2.0, 3);
  f2.position.set(2.45, 0, 3.25);
  f2.rotation.y = -0.22;
  root.add(f2);

  addLowPolyPineTrees(root, [
    { x: -4.45, z: -2.55, scale: 1.08 },
    { x: -4.55, z: -0.25, scale: 0.92 },
    { x: 4.15, z: -2.65, scale: 1.05 },
    { x: 4.45, z: -0.35, scale: 0.88 },
  ]);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      hub.rotation.z = -t * 0.52;
      smoke.update(t);
    },
  };
}
