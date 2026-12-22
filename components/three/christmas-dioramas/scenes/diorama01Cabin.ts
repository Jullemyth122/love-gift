// 01 | Cozy Snowy Cabin: Stacked log cabin with thick snow-covered pitched roof, stone chimney with gentle
// rising smoke, glowing multipane windows, timber door, stacked firewood pile, wooden fence & snow-dusted pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createFirewoodPile,
  createRisingSmoke,
  createSnowDrift,
  createStringLights,
  createWarmLanternPost,
  createWindowPane,
  createWoodenFence,
  createWreath,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama01Cabin(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama01Cabin";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  const cabin = new THREE.Group();
  cabin.position.set(0.05, 0, -0.45);
  cabin.rotation.y = Math.PI * 0.14;
  root.add(cabin);

  // Stone foundation plinth
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, 3.4), m.stone);
  foundation.position.y = 0.18;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  cabin.add(foundation);

  // Stacked horizontal log walls (authentic cabin silhouette with protruding notched log corners!)
  const wallCore = new THREE.Mesh(new THREE.BoxGeometry(3.88, 2.05, 3.08), m.warmTimber);
  wallCore.position.y = 1.38;
  wallCore.castShadow = true;
  wallCore.receiveShadow = true;
  cabin.add(wallCore);

  const logXGeo = new THREE.CylinderGeometry(0.155, 0.155, 4.46, 6);
  logXGeo.rotateZ(Math.PI / 2);
  const logZGeo = new THREE.CylinderGeometry(0.155, 0.155, 3.66, 6);
  logZGeo.rotateX(Math.PI / 2);
  for (let row = 0; row < 7; row++) {
    const ly = 0.48 + row * 0.29;
    for (const sz of [-1.52, 1.52]) {
      const l = new THREE.Mesh(logXGeo, row % 2 === 0 ? m.warmTimber : m.darkLog);
      l.position.set(0, ly, sz);
      l.castShadow = true;
      cabin.add(l);
    }
    for (const sx of [-1.92, 1.92]) {
      const l = new THREE.Mesh(logZGeo, row % 2 === 0 ? m.darkLog : m.warmTimber);
      l.position.set(sx, ly + 0.12, 0);
      l.castShadow = true;
      cabin.add(l);
    }
  }

  // Gable end triangles + thick snow-capped pitched roof
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.05, 0);
  gableShape.lineTo(2.05, 0);
  gableShape.lineTo(0, 1.65);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 3.12, bevelEnabled: false });
  gableGeo.translate(0, 2.4, -1.56);
  const gable = new THREE.Mesh(gableGeo, m.warmTimber);
  gable.castShadow = true;
  cabin.add(gable);

  // Dual pitched timber roof slopes + thick sculpted pillowy snow blanket on top
  const slopeAngle = Math.atan2(1.65, 2.05);
  const slopeLen = Math.hypot(2.05, 1.65) + 0.56;
  for (const side of [-1, 1]) {
    const timberRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, 4.08), m.darkLog);
    timberRoof.position.set(side * 1.15, 3.16, 0);
    timberRoof.rotation.z = -side * slopeAngle;
    timberRoof.castShadow = true;
    timberRoof.receiveShadow = true;
    cabin.add(timberRoof);

    const snowRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.12, 0.34, 4.18), m.snow);
    snowRoof.position.set(side * 1.16, 3.38, 0);
    snowRoof.rotation.z = -side * slopeAngle;
    snowRoof.castShadow = true;
    snowRoof.receiveShadow = true;
    cabin.add(snowRoof);
  }
  const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.22, 6), m.snow);
  ridgeSnow.rotation.x = Math.PI / 2;
  ridgeSnow.position.set(0, 4.16, 0);
  cabin.add(ridgeSnow);

  // Timber front door + wreath + porch step
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.48, 0.18), m.darkLog);
  door.position.set(0, 1.08, 1.62);
  cabin.add(door);
  const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), m.gold);
  knob.position.set(0.26, 1.04, 1.74);
  cabin.add(knob);
  const wreath = createWreath(0.28);
  wreath.position.set(0, 1.38, 1.74);
  cabin.add(wreath);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.56), m.stone);
  step.position.set(0, 0.12, 1.88);
  step.receiveShadow = true;
  cabin.add(step);

  // Warm holiday string lights along the front gable eaves
  cabin.add(createStringLights(new THREE.Vector3(-2.15, 2.38, 1.98), new THREE.Vector3(0, 3.96, 1.98), 5, 0.08));
  cabin.add(createStringLights(new THREE.Vector3(0, 3.96, 1.98), new THREE.Vector3(2.15, 2.38, 1.98), 5, 0.08));

  // Glowing multipane windows on front & both side walls
  for (const wx of [-1.18, 1.18]) {
    const win = createWindowPane(0.76, 0.78);
    win.position.set(wx, 1.42, 1.64);
    cabin.add(win);
  }
  for (const side of [-1, 1]) {
    for (const wz of [-0.66, 0.66]) {
      const win = createWindowPane(0.72, 0.76);
      win.position.set(side * 2.04, 1.42, wz);
      win.rotation.y = side * (Math.PI / 2);
      cabin.add(win);
    }
  }

  // Stone chimney rising through the roof + snowy rim + live rising smoke
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.8, 0.76), m.stone);
  chimney.position.set(-0.98, 3.82, -0.58);
  chimney.castShadow = true;
  cabin.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.92), m.stoneDark);
  chimneyCap.position.set(-0.98, 4.74, -0.58);
  cabin.add(chimneyCap);
  const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.84), m.snow);
  chimneySnow.position.set(-0.98, 4.86, -0.58);
  cabin.add(chimneySnow);

  const smoke = createRisingSmoke([-0.98, 5.02, -0.58], 0.95, 5, 0.45);
  cabin.add(smoke.object);

  // Warm cabin window bounce light (single non-shadow PointLight)
  const warmLight = new THREE.PointLight("#ffaa44", 2.2, 8.5, 1.6);
  warmLight.position.set(0.2, 1.6, 2.35);
  cabin.add(warmLight);

  // Stepping stone path leading from the cabin door + warm porch lantern post (cleanly spaced, zero overlap!)
  for (const [sx, sz, r] of [[0.45, 2.25, 0.36], [0.95, 3.05, 0.34], [1.55, 3.8, 0.38]] as [number, number, number][]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.1, 6), m.cobblestone);
    st.position.set(sx, 0.03, sz);
    st.receiveShadow = true;
    root.add(st);
  }

  const porchLamp = createWarmLanternPost(2.1);
  porchLamp.position.set(2.25, 0, 2.45);
  root.add(porchLamp);

  // Stacked firewood pile cleanly spaced on the right + rustic wooden fences on front-left
  const firewood = createFirewoodPile(1.15);
  firewood.position.set(3.55, 0, 1.35);
  firewood.rotation.y = -0.35;
  root.add(firewood);

  const fence1 = createWoodenFence(2.3, 3);
  fence1.position.set(-2.45, 0, 3.15);
  fence1.rotation.y = 0.24;
  root.add(fence1);
  const fence2 = createWoodenFence(1.65, 2);
  fence2.position.set(-3.8, 0, 2.05);
  fence2.rotation.y = Math.PI * 0.48;
  root.add(fence2);

  // Snowdrifts & instanced snow-dusted pine trees cleanly spaced well outside the cabin eaves & fences
  const d1 = createSnowDrift(1.3, 0.32, 0.9);
  d1.position.set(-3.1, 0, -2.7);
  root.add(d1);
  const d2 = createSnowDrift(1.1, 0.28, 0.8);
  d2.position.set(3.4, 0, -2.1);
  root.add(d2);

  addLowPolyPineTrees(root, [
    { x: -4.35, z: -2.55, scale: 1.12 },
    { x: -4.55, z: -0.25, scale: 0.92 },
    { x: -2.4, z: -4.1, scale: 0.98 },
    { x: 3.1, z: -3.55, scale: 1.15 },
    { x: 4.45, z: -1.25, scale: 0.94 },
  ]);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      smoke.update(t);
      warmLight.intensity = 2.1 + Math.sin(t * 2.4) * 0.16;
    },
  };
}
