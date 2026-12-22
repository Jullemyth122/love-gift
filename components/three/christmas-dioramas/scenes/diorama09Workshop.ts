// 09 | Santa's Workshop: Authentic A-frame cutaway timber barn interior with exposed rafters & knee braces,
// animated roller gift conveyor belt feeding from a warm stone toy-hearth, hanging tool pegboard, toy-filled shelves,
// central craft workbench & stool, warm pendant glow, and a slowly rotating exterior wooden waterwheel in a rocky icy millstream.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createGiftBox,
  createRisingSmoke,
  createStringLights,
  type GiftColorKey,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

export function buildDiorama09Workshop(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama09Workshop";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "stream" }));

  // Hardwood workshop plank floor with recessed timber seam grooves (spanning x ∈ [-4.4, +2.35], z ∈ [-3.9, +3.3])
  const plankFloor = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.18, 7.3), m.plankWood);
  plankFloor.position.set(-1.02, 0.09, -0.3);
  plankFloor.receiveShadow = true;
  plankFloor.castShadow = true;
  root.add(plankFloor);
  for (let i = -3; i <= 3; i++) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.015, 0.045), m.darkLog);
    seam.position.set(-1.02, 0.185, -0.3 + i * 0.96);
    root.add(seam);
  }

  // Cutaway timber barn walls: back wall + full left wall + partial right support wall (carrying the waterwheel axle!)
  const wallH = 3.25;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.9, wallH, 0.34), m.warmTimber);
  backWall.position.set(-1.02, 0.18 + wallH * 0.5, -3.85);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  root.add(backWall);

  // Back gable triangle filling under the pitched A-frame roof
  const gShape = new THREE.Shape();
  gShape.moveTo(-3.45, 0);
  gShape.lineTo(3.45, 0);
  gShape.lineTo(0, 1.72);
  gShape.closePath();
  const backGable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gShape, { depth: 0.34, bevelEnabled: false }).translate(-1.02, 0.18 + wallH, -4.02),
    m.warmTimber,
  );
  backGable.castShadow = true;
  root.add(backGable);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, wallH, 7.3), m.warmTimber);
  leftWall.position.set(-4.38, 0.18 + wallH * 0.5, -0.3);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  root.add(leftWall);

  // Right rear timber wall (keeps front-right open so you see the shelves, workbench, AND waterwheel!)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.34, wallH, 4.4), m.warmTimber);
  rightWall.position.set(2.34, 0.18 + wallH * 0.5, -1.75);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  root.add(rightWall);

  // Heavy dark-timber corner posts, horizontal tie-beams & diagonal knee braces (signature handcrafted barn framing!)
  const postCoords: [number, number][] = [
    [-4.38, -3.85], [2.34, -3.85], [-4.38, 3.22], [2.34, 0.42], [-4.38, -0.3],
  ];
  for (const [bx, bz] of postCoords) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, wallH + 0.25, 0.38), m.darkLog);
    post.position.set(bx, 0.18 + wallH * 0.5, bz);
    post.castShadow = true;
    root.add(post);
  }
  // Diagonal barn timber braces on front open arch & left wall
  for (const [bx, bz, rz] of [[-3.9, 3.15, -0.72], [1.86, 0.42, 0.72]] as [number, number, number][]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.24), m.darkLog);
    brace.position.set(bx, 3.05, bz);
    brace.rotation.z = rz;
    root.add(brace);
  }
  // Horizontal wall paneling trim strips
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 0.08), m.darkLog);
  backTrim.position.set(-1.02, 1.15, -3.66);
  root.add(backTrim);
  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 7.1), m.darkLog);
  leftTrim.position.set(-4.18, 1.15, -0.3);
  root.add(leftTrim);

  // Full pitched A-frame cutaway barn roof spanning cleanly over the ENTIRE barn depth (left-to-right)!
  const slopeAngle = Math.atan2(1.72, 3.45);
  const slopeLen = Math.hypot(3.45, 1.72) + 0.58;
  const roofDepth = 7.75; // covers all the way to front post so NO bare wall sticks out past the roof!
  const roofCenterZ = -0.32;
  for (const side of [-1, 1]) {
    const timberSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, roofDepth), m.darkLog);
    timberSlope.position.set(-1.02 + side * 1.92, 4.24, roofCenterZ);
    timberSlope.rotation.z = -side * slopeAngle;
    timberSlope.castShadow = true;
    root.add(timberSlope);

    const snowSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.12, 0.28, roofDepth + 0.14), m.snow);
    snowSlope.position.set(-1.02 + side * 1.93, 4.46, roofCenterZ);
    snowSlope.rotation.z = -side * slopeAngle;
    snowSlope.castShadow = true;
    root.add(snowSlope);
  }
  // Snowy ridge beam & exposed front cutaway gable rafters!
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, roofDepth + 0.2, 6).rotateX(Math.PI / 2), m.snow);
  ridge.position.set(-1.02, 5.28, roofCenterZ);
  root.add(ridge);

  // Festive warm string lights draped cleanly along the front cutaway rafters
  root.add(createStringLights(new THREE.Vector3(-4.35, 3.42, 3.58), new THREE.Vector3(-1.02, 5.02, 3.58), 6, 0.08));
  root.add(createStringLights(new THREE.Vector3(-1.02, 5.02, 3.58), new THREE.Vector3(2.35, 3.42, 3.58), 6, 0.08));

  // Stone chimney rising through the rear-right roof slope + gentle rising chimney smoke
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.45, 0.88), m.stone);
  chim.position.set(1.18, 4.92, -2.85);
  chim.castShadow = true;
  root.add(chim);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.18, 1.04), m.stoneDark);
  chimCap.position.set(1.18, 5.68, -2.85);
  root.add(chimCap);
  const smoke = createRisingSmoke([1.18, 5.88, -2.85], 0.85, 5, 0.42);
  root.add(smoke.object);

  // Hanging Pegboard Tool Rack & Festive Stockings along the interior left wall above the conveyor!
  const pegboard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 4.4), m.plankWood);
  pegboard.position.set(-4.16, 2.38, -0.35);
  root.add(pegboard);
  const toolMats = [m.festiveRed, m.festiveGreen, m.gold, m.festiveRed, m.gold, m.festiveGreen];
  for (let i = 0; i < 6; i++) {
    const tz = -2.1 + i * 0.72;
    const item = new THREE.Mesh(
      i % 2 === 0 ? new THREE.BoxGeometry(0.12, 0.44, 0.22) : new THREE.CylinderGeometry(0.06, 0.08, 0.48, 5),
      toolMats[i],
    );
    item.position.set(-4.06, 2.32, tz);
    root.add(item);
  }

  // Stone Toy-Chute / Warm Workshop Hearth in the back-left corner feeding the conveyor belt!
  const chute = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.15, 1.25), m.stone);
  chute.position.set(-3.15, 1.25, -3.15);
  chute.castShadow = true;
  root.add(chute);
  const chuteOpening = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.22), m.amberGlow);
  chuteOpening.position.set(-3.15, 1.38, -2.48);
  root.add(chuteOpening);

  // Detailed Animated Roller Conveyor Belt running along the left wall!
  const convX = -3.18;
  for (const lz of [-2.0, -0.2, 1.8]) {
    for (const lx of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.12), m.darkLog);
      leg.position.set(convX + lx, 0.56, lz);
      root.add(leg);
    }
  }
  for (const side of [-0.54, 0.54]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 4.85), m.darkIron);
    rail.position.set(convX + side, 0.98, 0.05);
    rail.castShadow = true;
    root.add(rail);
  }
  const beltBed = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 4.78), m.stoneDark);
  beltBed.position.set(convX, 0.96, 0.05);
  root.add(beltBed);
  for (let r = 0; r < 11; r++) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.96, 6).rotateZ(Math.PI / 2), m.stone);
    roller.position.set(convX, 1.03, -2.1 + r * 0.43);
    root.add(roller);
  }

  // 4 wrapped gift boxes gliding smoothly along the conveyor belt (`update(t)`)
  const beltGifts: THREE.Group[] = [];
  const beltCols: [GiftColorKey, "gold" | "red" | "white"][] = [
    ["red", "gold"], ["green", "white"], ["yellow", "red"], ["blue", "gold"],
  ];
  for (let i = 0; i < 4; i++) {
    const [col, rib] = beltCols[i];
    const g = createGiftBox(col, rib, 0.54, 0.50, 0.54);
    g.position.set(convX, 1.09, -2.0 + i * 1.32);
    root.add(g);
    beltGifts.push(g);
  }

  // Packed Toy-Maker's Wooden Shelving Cabinet against the back-right wall
  const shelf = new THREE.Group();
  shelf.position.set(0.42, 0.18, -3.32);
  root.add(shelf);
  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.55, 0.08), m.darkLog);
  shelfBack.position.set(0, 1.28, -0.32);
  shelf.add(shelfBack);
  for (const sx of [-1.28, 1.28]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 0.68), m.darkLog);
    side.position.set(sx, 1.28, 0);
    shelf.add(side);
  }
  const toyCols = [m.festiveRed, m.festiveGreen, m.yellowGift, m.blueGift, m.purpleGift, m.gold];
  for (let row = 0; row < 4; row++) {
    const sy = 0.42 + row * 0.62;
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.1, 0.66), m.plankWood);
    board.position.set(0, sy, 0);
    shelf.add(board);
    for (let k = 0; k < 4; k++) {
      const toy = new THREE.Mesh(
        k % 3 === 0 ? new THREE.BoxGeometry(0.32, 0.34, 0.32)
          : k % 3 === 1 ? new THREE.ConeGeometry(0.17, 0.38, 6)
          : new THREE.CylinderGeometry(0.15, 0.15, 0.32, 6),
        toyCols[(row * 4 + k) % toyCols.length],
      );
      toy.position.set(-0.86 + k * 0.56, sy + 0.24, 0.04);
      shelf.add(toy);
    }
  }

  // Central Wooden Toy-Making Workbench + Stool + Mini Toys + Floor Gifts
  const bench = new THREE.Group();
  bench.position.set(-0.48, 0.18, 1.15);
  root.add(bench);
  const bTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.22), m.plankWood);
  bTop.position.y = 0.88;
  bTop.castShadow = true;
  bench.add(bTop);
  for (const [lx, lz] of [[-0.95, -0.46], [0.95, -0.46], [-0.95, 0.46], [0.95, 0.46]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.14), m.darkLog);
    leg.position.set(lx, 0.43, lz);
    bench.add(leg);
  }
  // Mini painted red toy train & teddy bear on workbench!
  const miniTrain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.22), m.festiveRed);
  miniTrain.position.set(-0.55, 1.07, 0.14);
  bench.add(miniTrain);
  const miniStack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.16, 5), m.gold);
  miniStack.position.set(-0.68, 1.24, 0.14);
  bench.add(miniStack);
  const miniBox = createGiftBox("green", "gold", 0.34, 0.32, 0.34);
  miniBox.position.set(0.08, 0.95, -0.18);
  bench.add(miniBox);
  const miniBear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), m.furTan);
  miniBear.position.set(0.62, 1.10, 0.12);
  bench.add(miniBear);

  // Wooden craft stool in front of the workbench
  const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 7), m.plankWood);
  stoolTop.position.set(-0.48, 0.72, 2.22);
  root.add(stoolTop);
  const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.54, 6), m.darkLog);
  stoolLeg.position.set(-0.48, 0.44, 2.22);
  root.add(stoolLeg);

  // Stacked wrapped presents on the floor cleanly away from conveyor & stool
  const floorGift1 = createGiftBox("red", "gold", 0.62, 0.56, 0.62);
  floorGift1.position.set(-1.95, 0.18, 2.38);
  floorGift1.rotation.y = 0.28;
  root.add(floorGift1);
  const floorGift2 = createGiftBox("yellow", "red", 0.48, 0.44, 0.48);
  floorGift2.position.set(1.18, 0.18, 2.25);
  floorGift2.rotation.y = -0.35;
  root.add(floorGift2);

  // Warm hanging overhead brass workshop pendant lamp
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 4), m.darkIron);
  cord.position.set(-0.75, 4.18, -0.35);
  root.add(cord);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 8), m.gold);
  shade.position.set(-0.75, 3.44, -0.35);
  root.add(shade);
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), m.amberGlow);
  bulb.position.set(-0.75, 3.28, -0.35);
  root.add(bulb);

  const shopLight = new THREE.PointLight("#ffba5c", 2.9, 10.5, 1.5);
  shopLight.position.set(-0.75, 3.0, -0.2);
  root.add(shopLight);

  // Slowly rotating exterior spoked wooden waterwheel dipped into the curved icy millstream!
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(2.98, 1.28, 0.65);
  root.add(wheelGroup);

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.5, 7).rotateZ(Math.PI / 2), m.darkLog);
  axle.position.set(-0.34, 0, 0);
  wheelGroup.add(axle);

  for (const rimX of [-0.28, 0.28]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.11, 5, 12).rotateY(Math.PI / 2), m.warmTimber);
    rim.position.x = rimX;
    rim.castShadow = true;
    wheelGroup.add(rim);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.38, 0.12), m.darkLog);
    spoke.rotation.x = a;
    wheelGroup.add(spoke);
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.38), m.plankWood);
    paddle.position.set(0, Math.cos(a) * 1.22, Math.sin(a) * 1.22);
    paddle.rotation.x = a;
    paddle.castShadow = true;
    wheelGroup.add(paddle);
  }

  // Framing snow-dusted pine trees cleanly outside the barn & rocky millstream
  addLowPolyPineTrees(root, [
    { x: -5.05, z: -4.65, scale: 1.08 },
    { x: -1.45, z: -5.15, scale: 0.98 },
    { x: 2.55, z: -4.95, scale: 1.04 },
    { x: 5.55, z: -2.45, scale: 0.94 },
  ]);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      smoke.update(t);
      wheelGroup.rotation.x = -t * 0.55;
      // Smooth continuous conveyor loop for the 4 wrapped gifts
      for (let i = 0; i < beltGifts.length; i++) {
        const phase = (t * 0.22 + i / beltGifts.length) % 1;
        beltGifts[i].position.z = -2.0 + phase * 4.25;
      }
      shopLight.intensity = 2.85 + Math.sin(t * 2.2) * 0.14;
    },
  };
}
