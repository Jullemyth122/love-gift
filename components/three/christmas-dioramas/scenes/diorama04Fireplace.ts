// 04 | Holiday Fireplace: Isometric interior room cutaway (2 timber/plaster walls + wood plank floor),
// stone hearth with flickering fire, hanging stockings & wreath, cozy armchair, decorated indoor tree & snowy window.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  createDecoratedTree,
  createFlickeringFire,
  createGiftBox,
  createWreath,
  type GiftColorKey,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama04Fireplace(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama04Fireplace";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "indoor" }));

  // Isometric corner cutaway walls (back-left wall along X at z=-4.55, back-right wall along Z at x=4.55?
  // Positioned at z = -4.55 and x = -4.55 so rotating diorama ~32° or viewing from front shows BOTH cozy walls!)
  const wallH = 4.4;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(9.5, wallH, 0.36), m.plaster);
  backWall.position.set(0, wallH * 0.5, -4.55);
  backWall.receiveShadow = true;
  backWall.castShadow = true;
  root.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallH, 9.5), m.plaster);
  leftWall.position.set(-4.55, wallH * 0.5, 0);
  leftWall.receiveShadow = true;
  leftWall.castShadow = true;
  root.add(leftWall);

  // Warm timber wainscoting (strictly on the interior face so zero coplanar z-fighting), crown trim & corner beams
  for (const [w, h, d, x, y, z] of [
    [9.4, 1.05, 0.09, 0, 0.52, -4.34],
    [0.09, 1.05, 9.4, -4.34, 0.52, 0],
    [9.68, 0.24, 0.46, 0, wallH + 0.08, -4.55],
    [0.46, 0.24, 9.68, -4.55, wallH + 0.08, 0],
    [0.44, wallH + 0.2, 0.44, -4.55, wallH * 0.5, -4.55],
    [0.44, wallH + 0.2, 0.44, 4.65, wallH * 0.5, -4.55],
    [0.44, wallH + 0.2, 0.44, -4.55, wallH * 0.5, 4.65],
  ] as [number, number, number, number, number, number][]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.warmTimber);
    beam.position.set(x, y, z);
    beam.castShadow = true;
    beam.receiveShadow = true;
    root.add(beam);
  }

  // Cozy patterned rug on the hardwood floor
  const rug = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, 3.3), m.rugRed);
  rug.position.set(0.3, 0.025, 1.35);
  rug.receiveShadow = true;
  root.add(rug);

  // Stone hearth & chimney breast positioned cleanly left of center so the corner tree has wide breathing room!
  const fx0 = -0.58;
  const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 1.55), m.stoneDark);
  hearthBase.position.set(fx0, 0.12, -3.65);
  hearthBase.receiveShadow = true;
  root.add(hearthBase);

  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.18, 0.72), m.darkIron);
  firebox.position.set(fx0, 0.82, -4.02);
  root.add(firebox);

  for (const sx of [fx0 - 1.02, fx0 + 1.02]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 1.1), m.stone);
    pillar.position.set(sx, 1.04, -3.85);
    pillar.castShadow = true;
    root.add(pillar);
  }
  const breast = new THREE.Mesh(new THREE.BoxGeometry(2.62, 2.35, 0.96), m.stone);
  breast.position.set(fx0, 3.12, -3.95);
  breast.castShadow = true;
  root.add(breast);

  const mantel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.22, 1.24), m.darkLog);
  mantel.position.set(fx0, 2.02, -3.76);
  mantel.castShadow = true;
  root.add(mantel);

  // Holiday wreath above the mantel + glowing mantel candles + 4 hanging Christmas stockings
  const wreath = createWreath(0.56);
  wreath.position.set(fx0, 3.15, -3.44);
  root.add(wreath);

  for (const cx of [fx0 - 1.18, fx0 + 1.18]) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.34, 6), m.frosting);
    candle.position.set(cx, 2.3, -3.55);
    root.add(candle);
    const wick = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), m.amberGlow);
    wick.position.set(cx, 2.52, -3.55);
    root.add(wick);
  }

  for (let i = 0; i < 4; i++) {
    const sx = fx0 - 0.84 + i * 0.56;
    const sock = new THREE.Group();
    sock.position.set(sx, 1.88, -3.14);
    const mat = i % 2 === 0 ? m.festiveRed : m.festiveGreen;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.16), m.frosting);
    cuff.position.y = -0.07;
    sock.add(cuff);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.14), mat);
    leg.position.y = -0.32;
    sock.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.14), mat);
    foot.position.set(0.08, -0.46, 0);
    sock.add(foot);
    root.add(sock);
  }

  // Crackling firewood logs + flickering hearth fire + warm PointLight
  for (const lz of [-0.14, 0.12]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.92, 6), m.darkLog);
    log.rotation.z = Math.PI / 2;
    log.position.set(fx0, 0.34, -3.78 + lz);
    root.add(log);
  }
  const fire = createFlickeringFire([fx0, 0.38, -3.72], 1.05, true);
  root.add(fire.object);

  // Snowy paned window on the left wall with festive red curtains
  const winGroup = new THREE.Group();
  winGroup.position.set(-4.35, 2.45, -0.65);
  winGroup.rotation.y = Math.PI / 2;
  const skyPane = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.85, 0.12), m.ice);
  winGroup.add(skyPane);
  for (const [fw, fh, fx, fy] of [
    [1.92, 0.14, 0, 0.95], [1.92, 0.14, 0, -0.95], [0.14, 1.9, -0.92, 0], [0.14, 1.9, 0.92, 0],
    [0.08, 1.85, 0, 0], [1.75, 0.08, 0, 0],
  ]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.18), m.darkLog);
    f.position.set(fx, fy, 0.04);
    winGroup.add(f);
  }
  for (const side of [-1, 1]) {
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.25, 0.18), m.festiveRed);
    curtain.position.set(side * 1.05, -0.05, 0.14);
    winGroup.add(curtain);
  }
  const sillSnow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.2), m.snow);
  sillSnow.position.set(0, -0.82, 0.02);
  winGroup.add(sillSnow);
  root.add(winGroup);

  // Framed holiday pictures cleanly visible on the walls (zero overlap with chimney or tree!)
  for (const [px, py, pz, ry] of [[-3.15, 2.95, -4.34, 0], [1.48, 3.05, -4.34, 0], [-4.34, 2.85, 2.15, Math.PI / 2]]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.1, 0.1), m.gold);
    frame.position.set(px, py, pz);
    frame.rotation.y = ry;
    root.add(frame);
    const art = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.9, 0.12), m.pineMid);
    art.position.set(px, py, pz);
    art.rotation.y = ry;
    root.add(art);
  }

  // Cozy leather/timber armchair facing the warm fire + low coffee table with cocoa mugs on the rug
  const chair = new THREE.Group();
  chair.position.set(-2.65, 0, 1.05);
  chair.rotation.y = 0.65;
  const cBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.56, 1.45), m.leather);
  cBase.position.y = 0.36;
  cBase.castShadow = true;
  chair.add(cBase);
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 0.34), m.leather);
  cBack.position.set(0, 1.08, -0.58);
  cBack.rotation.x = -0.1;
  cBack.castShadow = true;
  chair.add(cBack);
  for (const side of [-0.72, 0.72]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 1.42), m.leather);
    arm.position.set(side, 0.62, 0);
    arm.castShadow = true;
    chair.add(arm);
  }
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 1.08), m.festiveRed);
  cushion.position.set(0, 0.72, 0.08);
  chair.add(cushion);
  root.add(chair);

  // Low wooden coffee table with steaming cocoa mugs & holiday cookie plate
  const table = new THREE.Group();
  table.position.set(0.35, 0.05, 1.35);
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 1.05), m.warmTimber);
  tTop.position.y = 0.52;
  tTop.castShadow = true;
  table.add(tTop);
  for (const [tx, tz] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.5, 0.11), m.darkLog);
    leg.position.set(tx, 0.25, tz);
    table.add(leg);
  }
  const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.22, 6), m.festiveRed);
  mug1.position.set(-0.38, 0.68, 0.12);
  table.add(mug1);
  const mug2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.22, 6), m.frosting);
  mug2.position.set(-0.08, 0.68, -0.14);
  table.add(mug2);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.05, 8), m.frosting);
  plate.position.set(0.38, 0.6, 0.05);
  table.add(plate);
  root.add(table);

  // Decorated indoor Christmas tree + well-spaced gifts in the right corner (clear of fireplace mantel!)
  const tree = createDecoratedTree(0.84);
  tree.object.position.set(3.15, 0, -2.55);
  root.add(tree.object);

  const indoorGifts: [number, number, GiftColorKey, "gold" | "red" | "white", number][] = [
    [2.05, -1.35, "red", "gold", 0.56],
    [2.95, -1.05, "blue", "white", 0.52],
    [3.82, -1.65, "green", "red", 0.54],
    [2.25, -2.25, "yellow", "red", 0.42],
  ];
  for (const [gx, gz, col, rib, s] of indoorGifts) {
    const g = createGiftBox(col, rib, s, s * 0.92, s);
    g.position.set(gx, 0, gz);
    g.rotation.y = gx * 0.6;
    root.add(g);
  }

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      fire.update(t);
      tree.update(t);
    },
  };
}
