// Reusable beveled isometric earth-and-snow DioramaBase (10×10 logical footprint, centered at [0, 0, 0],
// top surface at y = 0). Supports `showBase?: boolean` so any diorama can stand alone on its floating
// chunky miniature island or blend seamlessly onto a larger terrain.
import * as THREE from "three";
import { getChristmasDioramaMaterials } from "../christmasMaterials";

export type DioramaBaseVariant = "snow" | "cobblestone" | "pond" | "indoor" | "stream";

export interface DioramaBaseOptions {
  showBase?: boolean;
  variant?: DioramaBaseVariant;
}

/** Builds a chamfered 2D square Shape centered at (0,0) with beveled corners for chunky low-poly slabs. */
function chamferedSquareShape(size: number, bevel: number) {
  const h = size * 0.5;
  const b = Math.min(bevel, h * 0.4);
  const s = new THREE.Shape();
  s.moveTo(-h + b, -h);
  s.lineTo(h - b, -h);
  s.lineTo(h, -h + b);
  s.lineTo(h, h - b);
  s.lineTo(h - b, h);
  s.lineTo(-h + b, h);
  s.lineTo(-h, h - b);
  s.lineTo(-h, -h + b);
  s.closePath();
  return s;
}

/** Extruded beveled square slab lying horizontally (`y` from `0` up to `height`). */
function beveledSlabGeo(size: number, height: number, cornerBevel = 0.65, edgeBevel = 0.14) {
  const shape = chamferedSquareShape(size - edgeBevel * 2, cornerBevel);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height - edgeBevel * 2),
    bevelEnabled: true,
    bevelThickness: edgeBevel,
    bevelSize: edgeBevel,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, edgeBevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Creates the chunky 10×10 isometric earth-and-snow miniature base (top walkable surface at y = 0). */
export function createDioramaBase(opts: DioramaBaseOptions = {}) {
  const { showBase = true, variant = "snow" } = opts;
  const group = new THREE.Group();
  group.name = "dioramaBase";
  const m = getChristmasDioramaMaterials();

  // Seamless terrain-grounded mode (`showBase: false`): no floating dirt cube!
  // Keeps only the flush architectural ground surface (cobblestone plaza, recessed ice pond, millstream,
  // or indoor timber deck) blending cleanly right into Aphrodite's snowy moonlit landscape!
  if (!showBase) {
    if (variant === "indoor") {
      // Top surface flush at y = 0 so rug, fireplace hearth, armchair, coffee table & tree sit right on the floorboards!
      const deck = new THREE.Mesh(beveledSlabGeo(10.0, 0.22, 0.35, 0.06), m.plankWood);
      deck.position.y = -0.22;
      deck.receiveShadow = true;
      deck.castShadow = true;
      group.add(deck);
      for (let i = -4; i <= 4; i++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.014, 0.045), m.darkLog);
        seam.position.set(0, 0.005, i * 1.02);
        seam.receiveShadow = true;
        group.add(seam);
      }
      return group;
    }
    if (variant === "cobblestone") {
      const plaza = new THREE.Mesh(beveledSlabGeo(8.2, 0.12, 1.05, 0.04), m.cobblestone);
      plaza.position.y = -0.04;
      plaza.receiveShadow = true;
      group.add(plaza);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.09, 14), m.stone);
      ring.position.y = 0.05;
      ring.receiveShadow = true;
      group.add(ring);
      return group;
    }
    if (variant === "pond") {
      // Natural frozen pond embedded flush into the snowy clearing with soft snow-frosted shoreline (no harsh dark polygon rim!)
      const rimSnow = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.95, 0.14, 20), m.snow);
      rimSnow.scale.set(1.06, 1, 0.94);
      rimSnow.position.set(0, -0.02, 0.55);
      rimSnow.receiveShadow = true;
      group.add(rimSnow);

      const iceMesh = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.45, 0.08, 20), m.ice);
      iceMesh.scale.set(1.05, 1, 0.92);
      iceMesh.position.set(0, 0.035, 0.55);
      iceMesh.receiveShadow = true;
      group.add(iceMesh);

      // Soft organic snow shore mounds around the back/sides so pond melts naturally into the snowy valley
      const banks: [number, number, number, number, number][] = [
        [-3.45, -3.15, 2.5, 0.34, 2.1],
        [2.75, -2.55, 2.7, 0.36, 2.3],
        [0.0, -3.85, 3.6, 0.32, 1.5],
        [-4.25, -0.35, 1.6, 0.28, 2.4],
        [4.35, -0.25, 1.6, 0.28, 2.2],
      ];
      for (const [x, z, rx, ry, rz] of banks) {
        const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), m.snow);
        mound.scale.set(rx, ry, rz);
        mound.position.set(x, ry * 0.22, z);
        mound.receiveShadow = true;
        group.add(mound);
      }
      return group;
    }
    if (variant === "stream") {
      // Natural curved stone-and-snow bordered icy millstream flowing gently beneath Santa's Workshop waterwheel!
      const streamShape = new THREE.Shape();
      streamShape.moveTo(2.45, -4.1);
      streamShape.quadraticCurveTo(2.35, 0.2, 2.55, 4.2);
      streamShape.quadraticCurveTo(3.55, 4.55, 4.55, 4.05);
      streamShape.quadraticCurveTo(4.85, 0.4, 4.45, -4.05);
      streamShape.quadraticCurveTo(3.45, -4.45, 2.45, -4.1);
      const streamGeo = new THREE.ExtrudeGeometry(streamShape, { depth: 0.06, bevelEnabled: false });
      streamGeo.rotateX(-Math.PI / 2);
      const stream = new THREE.Mesh(streamGeo, m.ice);
      stream.position.y = 0.025;
      stream.receiveShadow = true;
      group.add(stream);

      // Faceted snowy boulders & organic snow banks lining the curving creek edges (zero sharp plastic box!)
      const rockGeo = new THREE.IcosahedronGeometry(0.38, 0);
      const rocks: [number, number, number, number][] = [
        [4.65, 3.25, 1.15, 0.62], [4.75, 1.65, 0.95, 0.58], [4.62, -0.55, 1.1, 0.65],
        [4.48, -2.65, 0.9, 0.52], [2.52, 3.65, 0.85, 0.52], [3.55, 4.28, 0.95, 0.48],
      ];
      rocks.forEach(([rx, rz, sx, sy], idx) => {
        const rock = new THREE.Mesh(rockGeo, idx % 2 === 0 ? m.stone : m.stoneDark);
        rock.scale.set(sx, sy, sx * 0.88);
        rock.position.set(rx, sy * 0.28, rz);
        rock.rotation.y = idx * 1.1;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
        // Tiny snow cap dusting each boulder
        const cap = new THREE.Mesh(rockGeo, m.snow);
        cap.scale.set(sx * 0.72, sy * 0.36, sx * 0.65);
        cap.position.set(rx, sy * 0.55, rz);
        group.add(cap);
      });
      return group;
    }
    // `variant === "snow"` grounded directly on the continuous rolling snow terrain!
    return group;
  }

  if (variant === "indoor") {
    // Warm beveled timber floor plinth (10×10, top at y = 0) for cutaway room dioramas
    const sub = new THREE.Mesh(beveledSlabGeo(9.6, 0.72, 0.4, 0.12), m.earthDark);
    sub.position.y = -0.92;
    sub.receiveShadow = true;
    sub.castShadow = true;
    group.add(sub);

    const floor = new THREE.Mesh(beveledSlabGeo(10.0, 0.34, 0.35, 0.08), m.plankWood);
    floor.position.y = -0.34;
    floor.receiveShadow = true;
    floor.castShadow = true;
    group.add(floor);

    // Subtle timber floorboard seam lines
    for (let i = -4; i <= 4; i++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.014, 0.045), m.darkLog);
      seam.position.set(0, 0.005, i * 1.02);
      seam.receiveShadow = true;
      group.add(seam);
    }
    return group;
  }

  // Chunky beveled earth underside plinth (tapered look via stacked lower + upper earth tiers)
  const earthLower = new THREE.Mesh(beveledSlabGeo(9.1, 0.62, 0.75, 0.14), m.earthDark);
  earthLower.position.y = -1.22;
  earthLower.castShadow = true;
  earthLower.receiveShadow = true;
  group.add(earthLower);

  const earthUpper = new THREE.Mesh(beveledSlabGeo(9.8, 0.52, 0.72, 0.14), m.earth);
  earthUpper.position.y = -0.74;
  earthUpper.castShadow = true;
  earthUpper.receiveShadow = true;
  group.add(earthUpper);

  if (variant === "pond") {
    // Recessed glossy ice pond surrounded by banked snow rim!
    const pondFloor = new THREE.Mesh(beveledSlabGeo(9.85, 0.24, 0.7, 0.1), m.stoneDark);
    pondFloor.position.y = -0.34;
    pondFloor.receiveShadow = true;
    group.add(pondFloor);

    // Translucent glossy sky-blue ice sheet recessed at y = -0.08
    const iceShape = chamferedSquareShape(9.5, 0.65);
    const iceGeo = new THREE.ExtrudeGeometry(iceShape, { depth: 0.14, bevelEnabled: false });
    iceGeo.rotateX(-Math.PI / 2);
    const iceMesh = new THREE.Mesh(iceGeo, m.ice);
    iceMesh.position.y = -0.22;
    iceMesh.receiveShadow = true;
    group.add(iceMesh);

    // Banked snow shore wrapping the back-left, back-right, and rear corners (leaving front/center glossy ice open!)
    const shoreBanks: [number, number, number, number, number, number][] = [
      [-3.5, 0.04, -3.2, 3.6, 0.34, 4.2],
      [3.2, 0.04, -3.4, 4.2, 0.36, 3.8],
      [0.0, 0.02, -4.1, 7.6, 0.3, 2.3],
      [-4.1, 0.0, -0.4, 2.2, 0.26, 4.8],
      [4.2, 0.02, -0.6, 2.0, 0.28, 4.4],
      [-3.9, -0.02, 2.8, 2.2, 0.22, 2.6],
      [3.9, -0.02, 2.8, 2.2, 0.22, 2.6],
    ];
    for (const [x, y, z, sx, sy, sz] of shoreBanks) {
      const bank = new THREE.Mesh(beveledSlabGeo(1, sy, 0.24, 0.06), m.snow);
      bank.scale.set(sx, 1, sz);
      bank.position.set(x, y - sy * 0.55, z);
      bank.receiveShadow = true;
      bank.castShadow = true;
      group.add(bank);
    }
    return group;
  }

  // Thick pillowy snow cap (`10.1×10.1`, top surface flush at y = 0)
  const snowCap = new THREE.Mesh(beveledSlabGeo(10.15, 0.38, 0.78, 0.13), m.snow);
  snowCap.position.y = -0.38;
  snowCap.receiveShadow = true;
  snowCap.castShadow = true;
  group.add(snowCap);

  // Subtle decorative overhanging snow lip chunks around the rim for handcrafted low-poly charm
  const lipPositions: [number, number, number, number][] = [
    [-3.2, 5.05, 1.3, 0.38], [1.8, 5.05, 1.5, 0.34], [4.95, 2.2, 0.4, 1.4],
    [-4.95, -1.6, 0.4, 1.5], [-1.4, -5.05, 1.6, 0.38], [3.1, -5.05, 1.2, 0.36],
  ];
  for (const [x, z, sx, sz] of lipPositions) {
    const lip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), m.snow);
    lip.scale.set(sx, 0.42, sz);
    lip.position.set(x, -0.18, z);
    lip.receiveShadow = true;
    group.add(lip);
  }

  if (variant === "cobblestone") {
    // Festive plaza cobblestone pavement tiles + central circular medallion
    const plaza = new THREE.Mesh(beveledSlabGeo(7.6, 0.14, 0.65, 0.04), m.cobblestone);
    plaza.position.y = -0.06;
    plaza.receiveShadow = true;
    group.add(plaza);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.7, 0.1, 12), m.stone);
    ring.position.y = 0.04;
    ring.receiveShadow = true;
    group.add(ring);

    const stoneGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.07, 6);
    const stoneCoords: [number, number][] = [
      [-3.0, -3.0], [-1.8, -3.1], [1.8, -3.1], [3.0, -3.0],
      [-3.1, -1.6], [3.1, -1.6], [-3.1, 1.6], [3.1, 1.6],
      [-3.0, 3.0], [-1.6, 3.1], [0, 3.1], [1.6, 3.1], [3.0, 3.0],
    ];
    for (const [sx, sz] of stoneCoords) {
      const tile = new THREE.Mesh(stoneGeo, (sx + sz) % 2 === 0 ? m.stone : m.cobblestone);
      tile.position.set(sx, 0.04, sz);
      tile.receiveShadow = true;
      group.add(tile);
    }
  } else if (variant === "stream") {
    // Recessed icy millstream channel on the right flank for the rotating waterwheel
    const stream = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 4.6), m.waterStream);
    stream.position.set(3.55, -0.02, 1.45);
    stream.receiveShadow = true;
    group.add(stream);
  }

  return group;
}
