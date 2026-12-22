// 05 | Winter Steam Train: Snowy wooden tracks, classic red-and-black steam locomotive with snowplow &
// billowing smoke puffs, flatbed car carrying oversized gifts, wooden water/watchtower, firewood & pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createFirewoodPile,
  createGiftBox,
  createRisingSmoke,
  createSnowDrift,
  createWarmLanternPost,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama05Train(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama05Train";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  // Diagonal snowy railway line across the diorama
  const track = new THREE.Group();
  track.rotation.y = -Math.PI * 0.14;
  track.position.set(-0.2, 0, 0.35);
  root.add(track);

  // Wooden railway ties + twin dark iron rails
  const tieGeo = new THREE.BoxGeometry(0.24, 0.1, 1.85);
  for (let i = -9; i <= 9; i++) {
    const tie = new THREE.Mesh(tieGeo, m.darkLog);
    tie.position.set(i * 0.46, 0.05, 0);
    tie.receiveShadow = true;
    track.add(tie);
  }
  for (const rz of [-0.62, 0.62]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.12, 0.1), m.darkIron);
    rail.position.set(0, 0.14, rz);
    rail.castShadow = true;
    track.add(rail);
  }

  // Classic red-and-black Steam Locomotive (facing -X toward front-left!)
  const loco = new THREE.Group();
  loco.position.set(-1.35, 0.2, 0);
  track.add(loco);

  // Chassis + 6 red-spoked iron wheels
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 1.38), m.darkIron);
  chassis.position.set(0, 0.38, 0);
  chassis.castShadow = true;
  loco.add(chassis);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 8);
  wheelGeo.rotateX(Math.PI / 2);
  for (const wx of [-1.05, -0.2, 0.72]) {
    for (const wz of [-0.68, 0.68]) {
      const w = new THREE.Mesh(wheelGeo, m.festiveRed);
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      loco.add(w);
      wheels.push(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.17, 6).rotateX(Math.PI / 2), m.gold);
      hub.position.set(wx, 0.32, wz);
      loco.add(hub);
    }
  }

  // Boiler barrel + brass bands + cowcatcher snowplow + headlamp
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.05, 9), m.darkIron);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(-0.42, 1.04, 0);
  boiler.castShadow = true;
  loco.add(boiler);

  for (const bx of [-1.1, -0.35, 0.3]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.585, 0.585, 0.08, 9).rotateZ(Math.PI / 2), m.gold);
    band.position.set(bx, 1.04, 0);
    loco.add(band);
  }

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.38, 7), m.gold);
  dome.position.set(-0.25, 1.66, 0);
  loco.add(dome);

  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.72, 7), m.darkIron);
  stack.position.set(-1.12, 1.82, 0);
  stack.castShadow = true;
  loco.add(stack);
  const stackRim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.12, 7), m.festiveRed);
  stackRim.position.set(-1.12, 2.18, 0);
  loco.add(stackRim);

  // Red cowcatcher snowplow
  const plow = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.68, 4), m.festiveRed);
  plow.rotation.set(0, Math.PI / 4, Math.PI / 2);
  plow.position.set(-1.82, 0.42, 0);
  plow.castShadow = true;
  loco.add(plow);

  // Glowing golden headlamp
  const lampRing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 7).rotateZ(Math.PI / 2), m.gold);
  lampRing.position.set(-1.46, 1.12, 0);
  loco.add(lampRing);
  const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 7).rotateZ(Math.PI / 2), m.amberGlow);
  lampLens.position.set(-1.5, 1.12, 0);
  loco.add(lampLens);

  // Red locomotive cab with warm glowing side windows & snowy roof
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.56, 1.44), m.festiveRed);
  cab.position.set(1.06, 1.24, 0);
  cab.castShadow = true;
  loco.add(cab);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 1.5), m.amberGlow);
  cabWin.position.set(1.06, 1.48, 0);
  loco.add(cabWin);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.66), m.darkIron);
  cabRoof.position.set(1.06, 2.08, 0);
  loco.add(cabRoof);
  const cabSnow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 1.58), m.snow);
  cabSnow.position.set(1.06, 2.22, 0);
  loco.add(cabSnow);

  // Live billowing low-poly smoke trailing backward from the locomotive smokestack
  const smoke = createRisingSmoke([-1.12, 2.38, 0], 1.15, 6, 1.35);
  loco.add(smoke.object);

  // Coupling bar + Flatbed cargo car packed with oversized colorful gift boxes
  const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.18), m.darkIron);
  coupler.position.set(0.42, 0.56, 0);
  track.add(coupler);

  const flat = new THREE.Group();
  flat.position.set(1.75, 0.2, 0);
  track.add(flat);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 1.42), m.darkLog);
  bed.position.set(0, 0.42, 0);
  bed.castShadow = true;
  flat.add(bed);
  const bedTrim = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.12, 1.48), m.darkIron);
  bedTrim.position.set(0, 0.34, 0);
  flat.add(bedTrim);

  for (const wx of [-0.72, 0.72]) {
    for (const wz of [-0.66, 0.66]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.13, 8).rotateX(Math.PI / 2), m.darkIron);
      w.position.set(wx, 0.26, wz);
      flat.add(w);
      wheels.push(w);
    }
  }

  const g1 = createGiftBox("teal", "red", 0.96, 1.04, 0.98);
  g1.position.set(-0.56, 0.54, 0.04);
  flat.add(g1);
  const g2 = createGiftBox("yellow", "red", 0.84, 0.88, 0.88);
  g2.position.set(0.52, 0.54, -0.06);
  g2.rotation.y = 0.16;
  flat.add(g2);
  const g3 = createGiftBox("purple", "gold", 0.54, 0.54, 0.54);
  g3.position.set(0.48, 1.42, -0.04);
  g3.rotation.y = -0.25;
  flat.add(g3);

  // Wooden watch/water tower on the rear-right flank
  const tower = new THREE.Group();
  tower.position.set(3.2, 0, -2.15);
  root.add(tower);
  for (const [lx, lz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.16), m.darkLog);
    leg.position.set(lx, 1.18, lz);
    leg.castShadow = true;
    tower.add(leg);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 1.56), m.warmTimber);
  deck.position.y = 2.35;
  deck.castShadow = true;
  tower.add(deck);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.05, 1.26), m.plankWood);
  tank.position.y = 2.95;
  tank.castShadow = true;
  tower.add(tank);
  const towerWin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 1.32), m.amberGlow);
  towerWin.position.y = 3.02;
  tower.add(towerWin);
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.86, 4), m.darkLog);
  towerRoof.position.y = 3.88;
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.castShadow = true;
  tower.add(towerRoof);
  const towerSnow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.65, 4), m.snow);
  towerSnow.position.y = 4.02;
  towerSnow.rotation.y = Math.PI / 4;
  tower.add(towerSnow);

  // Foreground firewood pile, properly grouped wooden station bench, glowing station lantern & track-clear pines!
  const wood = createFirewoodPile(0.92);
  wood.position.set(2.35, 0, 2.65);
  wood.rotation.y = 0.4;
  root.add(wood);

  const benchGroup = new THREE.Group();
  benchGroup.position.set(-0.25, 0, 2.95);
  benchGroup.rotation.y = -0.25;
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.4), m.plankWood);
  benchSeat.position.y = 0.36;
  benchSeat.castShadow = true;
  benchGroup.add(benchSeat);
  for (const bx of [-0.46, 0.46]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.34), m.darkLog);
    leg.position.set(bx, 0.18, 0);
    benchGroup.add(leg);
  }
  root.add(benchGroup);

  const stationLamp = createWarmLanternPost(2.15);
  stationLamp.position.set(-2.35, 0, 2.65);
  root.add(stationLamp);

  const drift = createSnowDrift(1.4, 0.3, 0.9);
  drift.position.set(-2.9, 0, -2.8);
  root.add(drift);

  // All pines strictly clear of the railway track corridor and leaving the locomotive front 100% unobstructed!
  addLowPolyPineTrees(root, [
    { x: -4.15, z: -2.95, scale: 1.08 },
    { x: -2.15, z: -3.95, scale: 0.94 },
    { x: 0.65, z: -3.95, scale: 0.98 },
    { x: 4.35, z: -3.35, scale: 0.96 },
    { x: 4.55, z: 1.85, scale: 0.86 },
  ]);

  const headLight = new THREE.PointLight("#ffbe5c", 2.2, 8.5, 1.6);
  headLight.position.set(-3.1, 1.35, 1.1);
  root.add(headLight);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      smoke.update(t);
      // Subtle idle steam chug pulse on the locomotive & slow wheel rock
      loco.position.y = 0.2 + Math.abs(Math.sin(t * 5.2)) * 0.02;
      for (const w of wheels) w.rotation.z = Math.sin(t * 0.8) * 0.08;
    },
  };
}
