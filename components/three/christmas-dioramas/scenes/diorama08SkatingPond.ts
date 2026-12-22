// 08 | Ice Skating Pond: Recessed glossy sky-blue ice pond, small wooden dock, snowy hexagonal gazebo
// with warm string lights, two stylized low-poly skaters gently gliding on the ice, and surrounding pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createGroundLantern,
  createStringLights,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

function createSkater(coatMat: THREE.Material, scarfMat: THREE.Material) {
  const m = getChristmasDioramaMaterials();
  const g = new THREE.Group();

  // Skates + legs
  for (const lx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.44, 5), m.darkIron);
    leg.position.set(lx, 0.26, 0);
    leg.castShadow = true;
    g.add(leg);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.28), m.frosting);
    blade.position.set(lx, 0.03, 0.04);
    g.add(blade);
  }
  // Winter coat torso
  const coat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 6), coatMat);
  coat.position.y = 0.72;
  coat.castShadow = true;
  g.add(coat);
  // Scarf + head + knit beanie
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.055, 5, 8).rotateX(Math.PI / 2), scarfMat);
  scarf.position.y = 1.04;
  g.add(scarf);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), m.skin);
  head.position.y = 1.24;
  head.castShadow = true;
  g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.26, 6), scarfMat);
  hat.position.y = 1.44;
  g.add(hat);
  // Outstretched gliding arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.1), coatMat);
    arm.position.set(side * 0.28, 0.88, 0.06);
    arm.rotation.z = side * -0.32;
    g.add(arm);
  }
  return g;
}

export function buildDiorama08SkatingPond(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama08SkatingPond";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "pond" }));

  // Small wooden dock jutting out onto the left side of the frozen pond
  const dock = new THREE.Group();
  dock.position.set(-2.35, -0.02, -0.45);
  dock.rotation.y = 0.35;
  root.add(dock);

  for (let i = 0; i < 6; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 1.38), i % 2 === 0 ? m.plankWood : m.warmTimber);
    plank.position.set(-0.65 + i * 0.34, 0.16, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    dock.add(plank);
  }
  for (const [px, pz] of [[-0.6, -0.62], [-0.6, 0.62], [0.95, -0.62], [0.95, 0.62]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 6), m.darkLog);
    post.position.set(px, 0.22, pz);
    post.castShadow = true;
    dock.add(post);
  }
  const dockLantern = createGroundLantern(0.72);
  dockLantern.position.set(0.95, 0.58, 0.62);
  dock.add(dockLantern);

  // Wooden string-light posts curving around the back-left shore
  const lightPosts: THREE.Vector3[] = [
    new THREE.Vector3(-3.35, 1.85, 0.45),
    new THREE.Vector3(-2.45, 1.85, -1.75),
    new THREE.Vector3(-0.35, 1.85, -3.1),
    new THREE.Vector3(1.65, 1.85, -2.1),
  ];
  for (const p of lightPosts) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.95, 6), m.darkLog);
    pole.position.set(p.x, 0.96, p.z);
    pole.castShadow = true;
    root.add(pole);
  }
  for (let i = 0; i < lightPosts.length - 1; i++) {
    root.add(createStringLights(lightPosts[i], lightPosts[i + 1], 5, 0.28));
  }

  // Snowy hexagonal wooden gazebo perched on the right bank with glowing string lights
  const gazebo = new THREE.Group();
  gazebo.position.set(2.55, 0.08, -1.65);
  root.add(gazebo);

  const gBase = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.56, 0.28, 6), m.warmTimber);
  gBase.position.y = 0.14;
  gBase.receiveShadow = true;
  gazebo.add(gBase);

  const gazeboCornerPts: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const gx = Math.cos(a) * 1.32, gz = Math.sin(a) * 1.32;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.9, 5), m.darkLog);
    col.position.set(gx, 1.18, gz);
    col.castShadow = true;
    gazebo.add(col);
    gazeboCornerPts.push(new THREE.Vector3(gx, 2.02, gz));
  }
  for (let i = 0; i < 6; i++) {
    const p1 = gazeboCornerPts[i], p2 = gazeboCornerPts[(i + 1) % 6];
    // Lower wooden balustrade railings (leave front opening clear)
    if (i !== 1) {
      const mid = p1.clone().lerp(p2, 0.5);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.08), m.plankWood);
      rail.position.set(mid.x, 0.72, mid.z);
      rail.lookAt(p2.x, 0.72, p2.z);
      rail.rotateY(Math.PI / 2);
      gazebo.add(rail);
    }
    gazebo.add(createStringLights(p1, p2, 3, 0.12));
  }

  const gRoof = new THREE.Mesh(new THREE.ConeGeometry(1.78, 1.02, 6), m.darkLog);
  gRoof.position.y = 2.62;
  gRoof.castShadow = true;
  gazebo.add(gRoof);
  const gSnow = new THREE.Mesh(new THREE.ConeGeometry(1.72, 0.78, 6), m.snow);
  gSnow.position.y = 2.78;
  gSnow.castShadow = true;
  gazebo.add(gSnow);

  // Two stylized low-poly skaters gently gliding across the glossy ice!
  const skater1 = createSkater(m.festiveRed, m.coatBlue);
  const skater2 = createSkater(m.coatBlue, m.coatYellow);
  root.add(skater1, skater2);

  // Surrounding snow-dusted pine trees cleanly spaced well behind the shoreline, dock & gazebo
  addLowPolyPineTrees(root, [
    { x: -4.35, z: -3.05, scale: 1.05 },
    { x: -1.85, z: -4.15, scale: 0.96 },
    { x: 0.45, z: -4.35, scale: 0.88 },
    { x: 4.35, z: -3.25, scale: 1.02 },
    { x: 4.55, z: 0.75, scale: 0.84 },
    { x: -4.45, z: 2.25, scale: 0.82 },
  ]);

  // 1 warm gazebo light reflecting softly off the glossy ice pond
  const gazeboLight = new THREE.PointLight("#ffbe62", 2.1, 9.5, 1.5);
  gazeboLight.position.set(2.4, 2.0, -1.5);
  root.add(gazeboLight);

  const iceY = (props.showBase ?? true) ? -0.06 : 0.08;
  // Two strictly non-colliding graceful skating loops (left oval & right oval separated cleanly on the ice!)
  const poseSkaters = (t: number) => {
    const a1 = t * 0.52;
    const x1 = -1.05 + Math.cos(a1) * 0.88;
    const z1 = 1.48 + Math.sin(a1 * 2) * 0.62;
    const dx1 = -Math.sin(a1) * 0.88;
    const dz1 = Math.cos(a1 * 2) * 1.24;
    skater1.position.set(x1, iceY, z1);
    skater1.rotation.y = Math.atan2(dx1, dz1);
    skater1.rotation.z = Math.sin(a1 * 2) * 0.08;

    const a2 = t * 0.52 + Math.PI * 0.65;
    const x2 = 1.18 + Math.cos(a2) * 0.92;
    const z2 = 1.62 + Math.sin(a2) * 0.82;
    const dx2 = -Math.sin(a2) * 0.92;
    const dz2 = Math.cos(a2) * 0.82;
    skater2.position.set(x2, iceY, z2);
    skater2.rotation.y = Math.atan2(dx2, dz2);
    skater2.rotation.z = Math.cos(a2) * 0.08;
  };
  poseSkaters(0);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      poseSkaters(t);
    },
  };
}
