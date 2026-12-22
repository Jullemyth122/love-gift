// 06 | Gingerbread Cottage: Frosted icing roof trim and scalloped walls, candy-cane pillars, colorful
// gumdrop garden pathway, glowing warm windows & arched door, smoking chimney, and snowy pines.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";
import { createDioramaBase } from "../props/dioramaBase";
import {
  addLowPolyPineTrees,
  createRisingSmoke,
  createWarmLanternPost,
  createWindowPane,
} from "../props/sharedProps";
import { applyDioramaTransform, type DioramaInstance, type DioramaProps } from "../types";

function createCandyCane(height = 1.15, scale = 1) {
  const m = getChristmasDioramaMaterials();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, height * 0.72, 0),
    new THREE.Vector3(0.14, height * 0.98, 0),
    new THREE.Vector3(0.36, height * 0.84, 0),
  ]);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.085, 6, false), m.candyStripe);
  mesh.castShadow = true;
  mesh.scale.setScalar(scale);
  return mesh;
}

export function buildDiorama06Gingerbread(props: DioramaProps = {}): DioramaInstance {
  const m = getChristmasDioramaMaterials();
  const root = new THREE.Group();
  root.name = "diorama06Gingerbread";
  root.add(createDioramaBase({ showBase: props.showBase ?? true, variant: "snow" }));

  const cottage = new THREE.Group();
  cottage.position.set(0.1, 0, -0.45);
  cottage.rotation.y = Math.PI * 0.14;
  root.add(cottage);

  // Baked gingerbread cookie walls + thick white icing corner seams
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.85, 2.25, 3.25), m.gingerbread);
  body.position.y = 1.12;
  body.castShadow = true;
  body.receiveShadow = true;
  cottage.add(body);

  // Frosted white icing foundation skirt + corner candy-cane pillars
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.24, 3.46), m.frosting);
  skirt.position.y = 0.12;
  cottage.add(skirt);

  const pillarGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.28, 7);
  for (const [px, pz] of [[-1.94, 1.64], [1.94, 1.64], [-1.94, -1.64], [1.94, -1.64]]) {
    const p = new THREE.Mesh(pillarGeo, m.candyStripe);
    p.position.set(px, 1.14, pz);
    p.castShadow = true;
    cottage.add(p);
  }

  // Gable triangle + pitched gingerbread roof + thick scalloped white frosting eaves & lattice icing!
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.0, 0);
  gableShape.lineTo(2.0, 0);
  gableShape.lineTo(0, 1.85);
  gableShape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gableShape, { depth: 3.26, bevelEnabled: false }).translate(0, 2.24, -1.63),
    m.gingerbread,
  );
  gable.castShadow = true;
  cottage.add(gable);

  const slopeAngle = Math.atan2(1.85, 2.0);
  const slopeLen = Math.hypot(2.0, 1.85) + 0.56;
  const gumMats = [m.festiveRed, m.mintGumdrop, m.pinkGumdrop, m.yellowGift, m.orangeGumdrop];
  for (const side of [-1, 1]) {
    // Rich baked gingerbread roof slope with iconic crisp white diagonal diamond-lattice icing piping!
    const slopeGroup = new THREE.Group();
    slopeGroup.position.set(side * 1.12, 3.10, 0);
    slopeGroup.rotation.z = -side * slopeAngle;
    cottage.add(slopeGroup);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.28, 4.08), m.gingerbreadDark);
    roof.castShadow = true;
    roof.receiveShadow = true;
    slopeGroup.add(roof);

    // Crisp white icing diamond-lattice piping criss-crossing across the chocolate-gingerbread roof!
    for (let k = -3; k <= 3; k++) {
      for (const tilt of [-Math.PI / 4, Math.PI / 4]) {
        const pipe = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.09, 0.10), m.frosting);
        pipe.position.set(0, 0.16, k * 0.54);
        pipe.rotation.y = tilt;
        slopeGroup.add(pipe);
      }
    }
    // Thick white frosted icing roof border trims along front, back & eave edges!
    const eaveFrost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 4.22), m.frosting);
    eaveFrost.position.set(side * (slopeLen * 0.5 - 0.08), 0.12, 0);
    slopeGroup.add(eaveFrost);
    for (const fz of [-2.02, 2.02]) {
      const gableFrost = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.20, 0.18), m.frosting);
      gableFrost.position.set(0, 0.14, fz);
      slopeGroup.add(gableFrost);
    }

    // Scalloped icing drips along eaves + colorful gumdrop buttons along the frosted roof border!
    for (let k = 0; k < 7; k++) {
      const gz = -1.65 + k * 0.55;
      const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.20, 0), m.frosting);
      drop.position.set(side * 2.28, 2.16, gz);
      cottage.add(drop);

      const gum = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), gumMats[k % gumMats.length]);
      gum.position.set(side * 1.92, 2.56, gz);
      cottage.add(gum);
    }
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 4.26, 6).rotateX(Math.PI / 2), m.frosting);
  ridge.position.set(0, 4.26, 0);
  cottage.add(ridge);

  // Scalloped front gable icing arch + peppermint candy medallion
  const mintDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 8).rotateX(Math.PI / 2), m.candyStripe);
  mintDisc.position.set(0, 3.12, 1.7);
  cottage.add(mintDisc);

  // Warm frosted gingerbread doorway with recessed glowing upper window pane & brass knob (crisp, never washed out!)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.52, 0.2), m.frosting);
  doorFrame.position.set(0, 0.84, 1.62);
  cottage.add(doorFrame);
  const doorWood = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.32, 0.24), m.gingerbreadDark);
  doorWood.position.set(0, 0.78, 1.64);
  cottage.add(doorWood);
  const doorPane = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.28), m.amberGlow);
  doorPane.position.set(0, 1.08, 1.65);
  cottage.add(doorPane);
  const doorKnob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), m.gold);
  doorKnob.position.set(0.28, 0.68, 1.78);
  cottage.add(doorKnob);

  for (const wx of [-1.18, 1.18]) {
    const win = createWindowPane(0.72, 0.72, false);
    win.position.set(wx, 1.24, 1.66);
    cottage.add(win);
    const icingSill = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.22), m.frosting);
    icingSill.position.set(wx, 0.8, 1.7);
    cottage.add(icingSill);
  }
  for (const side of [-1, 1]) {
    const win = createWindowPane(0.84, 0.78, false);
    win.position.set(side * 1.96, 1.28, 0);
    win.rotation.y = side * (Math.PI / 2);
    cottage.add(win);
  }

  // Gingerbread chimney with frosted snow top + sweet rising smoke
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.7, 0.74), m.gingerbreadDark);
  chim.position.set(-0.98, 3.76, -0.78);
  chim.castShadow = true;
  cottage.add(chim);
  const chimFrost = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.9), m.frosting);
  chimFrost.position.set(-0.98, 4.66, -0.78);
  cottage.add(chimFrost);
  const smoke = createRisingSmoke([-0.98, 4.86, -0.78], 0.85, 5, 0.42);
  cottage.add(smoke.object);

  const glow = new THREE.PointLight("#ffaa44", 2.2, 8.5, 1.6);
  glow.position.set(0, 1.5, 2.45);
  cottage.add(glow);

  // Colorful gumdrop garden & cobblestone stepping-stone pathway (strictly non-overlapping spacing >= 0.85!)
  const gumdropPalette = [m.festiveRed, m.mintGumdrop, m.yellowGift, m.orangeGumdrop, m.pinkGumdrop, m.purpleGift];
  const gumGeo = new THREE.ConeGeometry(0.30, 0.44, 7);
  const gumCoords: [number, number][] = [
    [-2.75, 2.35], [-1.55, 3.25], [-0.45, 3.55], [1.95, 3.45], [2.95, 2.65], [3.35, 1.55],
    [-3.35, 1.25], [2.05, 1.55],
  ];
  gumCoords.forEach(([gx, gz], idx) => {
    const gum = new THREE.Mesh(gumGeo, gumdropPalette[idx % gumdropPalette.length]);
    gum.position.set(gx, 0.22, gz);
    gum.castShadow = true;
    root.add(gum);
  });

  // Standing yard candy canes flanking the garden path cleanly away from gumdrops & stones
  for (const [cx, cz, ry] of [[-3.15, 2.15, 0.5], [-1.35, 2.25, -0.4], [2.45, 2.15, -0.7], [3.45, 2.05, 2.4]]) {
    const cc = createCandyCane(1.12, 1.0);
    cc.position.set(cx, 0, cz);
    cc.rotation.y = ry;
    root.add(cc);
  }

  for (const [sx, sz] of [[0.2, 2.15], [0.55, 2.9], [0.95, 3.65]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.09, 6), m.cobblestone);
    st.position.set(sx, 0.03, sz);
    root.add(st);
  }

  const candyLamp = createWarmLanternPost(2.05);
  candyLamp.position.set(-2.15, 0, 3.15);
  root.add(candyLamp);

  // Snow-dusted framing pines well outside the frosted eaves
  addLowPolyPineTrees(root, [
    { x: -4.25, z: -2.35, scale: 1.06 },
    { x: -4.4, z: -0.2, scale: 0.88 },
    { x: 3.65, z: -2.85, scale: 1.1 },
    { x: 4.35, z: -0.65, scale: 0.92 },
  ]);

  applyDioramaTransform(root, props);
  return {
    object: root,
    update(t) {
      smoke.update(t);
      glow.intensity = 2.15 + Math.sin(t * 2.2) * 0.14;
    },
  };
}
