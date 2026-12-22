// 03 | Santa's Sleigh: Ornate red-and-gold sleigh packed with colorful gifts, two low-poly reindeer with
// antlers harnessed in front, glowing corner snow lanterns, and an animated golden sparkle trail.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createGiftBox,
  createGroundLantern,
  createReindeer,
  createSnowDrift,
  createSparkleTrail,
  type GiftColorKey,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama03Sleigh(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama03Sleigh";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  const rig = new THREE.Group();
  rig.rotation.y = -Math.PI * 0.14;
  root.add(rig);

  // Ornate low-poly red-and-gold Santa Sleigh (rear half, facing +X)
  const sleigh = new THREE.Group();
  sleigh.position.set(-1.55, 0, -0.1);
  rig.add(sleigh);

  // Twin curved gold runners
  for (const rz of [-0.72, 0.72]) {
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.26, rz),
      new THREE.Vector3(-0.9, 0.1, rz),
      new THREE.Vector3(0.95, 0.1, rz),
      new THREE.Vector3(1.52, 0.44, rz),
      new THREE.Vector3(1.36, 0.84, rz),
    ]);
    const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 14, 0.065, 6, false), m.gold);
    runner.castShadow = true;
    sleigh.add(runner);

    for (const sx of [-0.75, 0.65]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.48, 5), m.gold);
      strut.position.set(sx, 0.34, rz);
      sleigh.add(strut);
    }
  }

  // Sculpted curved ornate red sleigh side panels (swept swan-neck prow, scooped waist, high curled backrest!)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.22, 1.56), m.festiveRed);
  floor.position.set(0, 0.58, 0);
  floor.castShadow = true;
  sleigh.add(floor);

  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.12, 0.52);
  sideShape.lineTo(1.12, 0.52);
  sideShape.quadraticCurveTo(1.38, 0.82, 1.32, 1.48);
  sideShape.quadraticCurveTo(1.06, 1.54, 0.86, 1.24);
  sideShape.quadraticCurveTo(0.15, 0.96, -0.58, 1.28);
  sideShape.quadraticCurveTo(-1.18, 1.66, -1.42, 1.88);
  sideShape.quadraticCurveTo(-1.52, 1.32, -1.12, 0.52);
  const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  sideGeo.translate(0, 0, -0.06);

  const rimCurvePts = [
    new THREE.Vector3(-1.42, 1.88, 0),
    new THREE.Vector3(-0.78, 1.36, 0),
    new THREE.Vector3(0.12, 1.08, 0),
    new THREE.Vector3(0.88, 1.26, 0),
    new THREE.Vector3(1.32, 1.48, 0),
  ];

  for (const sz of [-0.78, 0.78]) {
    const side = new THREE.Mesh(sideGeo, m.festiveRed);
    side.position.set(0, 0, sz);
    side.castShadow = true;
    sleigh.add(side);

    const railCurve = new THREE.CatmullRomCurve3(rimCurvePts.map(p => new THREE.Vector3(p.x, p.y, sz)));
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 16, 0.055, 6, false), m.gold);
    sleigh.add(rail);
  }

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.32, 1.66), m.festiveRed);
  back.position.set(-1.24, 1.24, 0);
  back.rotation.z = 0.24;
  back.castShadow = true;
  sleigh.add(back);
  const backTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.72, 6).rotateX(Math.PI / 2), m.gold);
  backTrim.position.set(-1.42, 1.88, 0);
  sleigh.add(backTrim);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.94, 1.64), m.festiveRed);
  dash.position.set(1.18, 1.02, 0);
  dash.rotation.z = -0.22;
  dash.castShadow = true;
  sleigh.add(dash);
  const dashTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.7, 6).rotateX(Math.PI / 2), m.gold);
  dashTrim.position.set(1.32, 1.48, 0);
  sleigh.add(dashTrim);
  // Warm golden bow headlamp on the front of Santa's sleigh
  const bowLamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), m.amberGlow);
  bowLamp.position.set(1.40, 1.30, 0);
  sleigh.add(bowLamp);

  // Colorful gifts overflowing from the sleigh cargo bay
  const cargo: [number, number, number, GiftColorKey, "gold" | "red" | "white", number, number, number, number][] = [
    [-0.55, 0.74, -0.26, "green", "gold", 0.72, 0.72, 0.66, 0.12],
    [-0.48, 0.74, 0.34, "blue", "white", 0.64, 0.84, 0.6, -0.18],
    [0.24, 0.74, -0.22, "yellow", "red", 0.66, 0.66, 0.62, 0.25],
    [0.28, 0.74, 0.32, "red", "gold", 0.56, 0.58, 0.56, -0.1],
    [-0.18, 1.42, 0.04, "purple", "gold", 0.62, 0.56, 0.62, 0.32],
    [-0.72, 1.44, -0.02, "teal", "red", 0.48, 0.44, 0.48, -0.24],
  ];
  for (const [gx, gy, gz, col, rib, sx, sy, sz, ry] of cargo) {
    const box = createGiftBox(col, rib, sx, sy, sz);
    box.position.set(gx, gy, gz);
    box.rotation.y = ry;
    sleigh.add(box);
  }

  // Two stylized low-poly reindeer harnessed in front (facing +X with generous runner & antler clearance!)
  const deer1 = createReindeer(true, 1.15);
  deer1.position.set(1.9, 0, -0.88);
  deer1.rotation.y = Math.PI / 2;
  rig.add(deer1);

  const deer2 = createReindeer(true, 1.15);
  deer2.position.set(2.25, 0, 0.88);
  deer2.rotation.y = Math.PI / 2;
  rig.add(deer2);

  // Gold reins connecting sleigh dashboard to both reindeer harnesses
  for (const [dz, dx] of [[-0.88, 1.9], [0.88, 2.25]]) {
    const reinCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.35, 1.38, dz * 0.56),
      new THREE.Vector3(0.75, 0.94, dz * 0.84),
      new THREE.Vector3(dx, 1.02, dz),
    );
    const rein = new THREE.Mesh(new THREE.TubeGeometry(reinCurve, 10, 0.025, 4, false), m.gold);
    rig.add(rein);
  }

  // Subtle animated golden sparkle trail behind the sleigh runners
  const sparkles = createSparkleTrail([
    [-3.15, 0.75, -0.6], [-3.5, 1.15, 0.1], [-3.85, 0.95, 0.65],
    [-3.0, 1.42, -0.35], [-3.65, 1.55, -0.15], [-4.1, 1.25, 0.25],
    [-3.3, 0.45, 0.45],
  ]);
  rig.add(sparkles.object);

  // Glowing corner snow lanterns, soft snowdrifts & rear northern pine clearing backdrop
  for (const [lx, lz] of [[-3.75, 2.45], [0.45, 3.55], [3.85, 1.75], [-3.4, -2.85]]) {
    const lantern = createGroundLantern(1.08);
    lantern.position.set(lx, 0, lz);
    root.add(lantern);
  }
  const sd1 = createSnowDrift(1.5, 0.28, 1.0);
  sd1.position.set(-2.9, 0, -2.5);
  root.add(sd1);
  const sd2 = createSnowDrift(1.3, 0.24, 0.9);
  sd2.position.set(2.6, 0, -2.7);
  root.add(sd2);

  addLowPolyPineTrees(root, [
    { x: -4.35, z: -3.25, scale: 1.08 },
    { x: -2.05, z: -4.15, scale: 0.96 },
    { x: 2.55, z: -4.05, scale: 1.04 },
    { x: 4.35, z: -2.65, scale: 0.92 },
  ]);

  // Warm lantern glow PointLight
  const glow = new THREE.PointLight("#ffaa44", 2.0, 9.5, 1.6);
  glow.position.set(0.2, 1.8, 1.8);
  root.add(glow);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      sparkles.update(t);
      // Gentle prancing bob on the two reindeer
      deer1.position.y = Math.max(0, Math.sin(t * 2.4)) * 0.07;
      deer2.position.y = Math.max(0, Math.sin(t * 2.4 + 1.2)) * 0.07;
      sleigh.position.y = Math.sin(t * 2.4 + 0.5) * 0.025;
    },
  };
}
