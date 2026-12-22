/**
 * Trees for the robots' painted field, grown the way Tidewater grows its broadleaf trees (github.com/dgreenheck/tidewater,
 * MIT, © DRG Software Solutions): written fresh here for three.js, the technique not the code.
 *  · A trunk flaring into roots at its foot, forking into curved limbs (tapered tubes along a bent curve, their rings
 *    kept from twisting), each limb ending in a lobe: one leafy mass of the crown.
 *  · Each lobe is a handful of clumps at the twig tips, each clump a few crossing "leaf cards": small quads printed
 *    with whorls of leaves, with gaps between them so sky and branches show through.
 *  · Every card is lit as part of a volume, not a flat quad: its normal is bent outward from its clump and from the
 *    whole crown, and leaves deep inside (in the clump and in the crown) are darker. So the crown shades like a soft,
 *    lumpy cloud of leaves, bright where the light falls and deep where it doesn't.
 *  · Light shines through the leaves from behind, and branches and leaves sway in the wind (in the shader).
 */
import * as THREE from "three";
import { paint, random } from "./flora";

const UP = new THREE.Vector3(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;

/** A crown's lobes: [x, y, z, radius] for a tree one unit tall. */
type Lobe = readonly [number, number, number, number];

export type TreeKind = "leafy" | "blossom";

/** The shape of each kind, a unit tall: where the trunk forks, the crown's middle and reach, and its lobes. */
const SHAPES: Record<TreeKind, { fork: [number, number, number]; crown: [number, number, number]; reach: [number, number, number]; lobes: Lobe[] }> = {
  // A round broadleaf crown, deep and irregular, from a third of the way up to the top.
  leafy: {
    fork: [0.01, 0.3, -0.004], crown: [0, 0.64, 0], reach: [0.42, 0.3, 0.42],
    lobes: [[0.03, 0.8, -0.02, 0.23], [-0.17, 0.68, 0.13, 0.2], [0.24, 0.64, 0.1, 0.19], [0.13, 0.57, -0.24, 0.2], [-0.26, 0.54, -0.14, 0.18], [0.03, 0.49, 0.27, 0.17], [-0.09, 0.9, -0.13, 0.15], [0.3, 0.45, -0.07, 0.15]],
  },
  // A cherry in blossom: lower and spreading, a wide parasol of flowers.
  blossom: {
    fork: [0, 0.28, 0], crown: [0, 0.6, 0], reach: [0.5, 0.24, 0.5],
    lobes: [[0, 0.76, 0, 0.21], [-0.31, 0.66, 0.1, 0.19], [0.33, 0.62, 0.05, 0.19], [0.12, 0.6, -0.29, 0.18], [-0.19, 0.58, -0.26, 0.17], [0.05, 0.55, 0.31, 0.17], [-0.44, 0.51, -0.05, 0.14], [0.45, 0.5, -0.13, 0.13]],
  },
};

/**
 * The leaf cards' print: a 2 × 1 atlas. Left, leaves: whorls of six to eight leaves at each twig tip, scattered over the
 * card with some cells left empty, in two offset layers. Right, blossom: clusters of five-petaled flowers among a few
 * leaves. Grey (the card's own color is in its vertices), the alpha its coverage.
 */
let atlas: THREE.Texture | null = null;
function leafAtlas() {
  if (atlas) return atlas;
  const rnd = random(77);
  atlas = paint(1024, (g, s) => {
    g.clearRect(0, 0, s, s);
    const half = s / 2;
    const leaf = (x: number, y: number, angle: number, length: number, width: number, shade: number) => {
      g.save(); g.translate(x, y); g.rotate(angle);
      const grey = Math.round(170 + shade * 85);
      g.fillStyle = `rgb(${grey},${grey},${grey})`;
      g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(length * 0.25, -width, length * 0.75, -width * 0.9, length, 0);
      g.bezierCurveTo(length * 0.75, width * 0.9, length * 0.25, width, 0, 0);
      g.fill();
      // (a pale midrib)
      g.strokeStyle = `rgba(255,255,255,0.25)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(length * 0.12, 0); g.lineTo(length * 0.85, 0); g.stroke();
      g.restore();
    };
    const flower = (x: number, y: number, r: number, shade: number) => {
      const grey = Math.round(200 + shade * 55);
      g.fillStyle = `rgb(${grey},${grey},${grey})`;
      const turn = rnd() * Math.PI;
      for (let k = 0; k < 5; k++) {
        const a = turn + (k / 5) * Math.PI * 2;
        g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.4, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = "rgb(150,150,150)"; g.beginPath(); g.arc(x, y, r * 0.22, 0, Math.PI * 2); g.fill();
    };
    // Each tile in two layers of whorls on a jittered grid, some cells empty: clumps with holes, no regular pattern.
    for (const [tile, grid] of [[0, 4], [1, 4]] as const) {
      for (const layer of [0, 0.5]) {
        for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) {
          if (rnd() < 0.1) continue;
          const cell = s / grid;
          const cx = tile * half + ((i + layer + 0.5 + (rnd() - 0.5) * 0.35) * cell) / 2, cy = (j + layer + 0.5 + (rnd() - 0.5) * 0.35) * cell;
          if (cx < tile * half + 30 || cx > tile * half + half - 30 || cy < 30 || cy > s - 30) continue;
          const size = (0.62 + rnd() * 0.43) * cell * 0.24;
          if (tile === 0 || rnd() < 0.25) {
            const n = 6 + Math.floor(rnd() * 3), turn = rnd() * Math.PI * 2;
            for (let k = 0; k < n; k++) {
              const a = turn + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
              leaf(cx, cy, a, size * (0.55 + rnd() * 0.5) * 2, size * 0.32, rnd());
            }
          } else {
            for (let k = 0; k < 6; k++) flower(cx + (rnd() - 0.5) * size * 1.6, cy + (rnd() - 0.5) * size * 1.6, size * (0.35 + rnd() * 0.15), rnd());
          }
        }
      }
    }
  });
  atlas.anisotropy = 4;
  atlas.userData.shared = true;
  return atlas;
}

/** Collects the pieces of a tree: bark (tubes) and leaves (cards), each a plain list of vertices and triangles. */
class Parts {
  position: number[] = []; normal: number[] = []; color: number[] = []; uv: number[] = []; flex: number[] = []; index: number[] = [];
  get count() { return this.position.length / 3; }
  vertex(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, u: number, v: number, flex: number) {
    this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.color.push(c.r, c.g, c.b); this.uv.push(u, v); this.flex.push(flex);
    return this.count - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.index.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("flex", new THREE.Float32BufferAttribute(this.flex, 1));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * A tree, `height` tall: { bark, leaves } geometries. `detail` 1 for a tree near the viewer, less for groves far off
 * (fewer clumps and rings). Colors: the bark's, and the leaves' deep (inside the crown) and lit (outside) colors.
 */
export function growTree(kind: TreeKind, o: { height: number; seed: number; detail?: number; bark: THREE.Color; deep: THREE.Color; lit: THREE.Color; accent?: THREE.Color }) {
  const rnd = random(o.seed), H = o.height, detail = o.detail ?? 1, shape = SHAPES[kind];
  const bark = new Parts(), leaves = new Parts();
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x * H, y * H, z * H);
  const crownC = at(...shape.crown), crownR = at(...shape.reach);
  // How much a point sways: nothing at the trunk, most at the crown's rim.
  const flexAt = (p: THREE.Vector3) => Math.min(1, Math.hypot(p.x, p.z) / (0.4 * H)) * smooth(p.y / H, 0.25, 0.55);
  const barkColor = (p: THREE.Vector3, c: THREE.Color) => c.copy(o.bark).multiplyScalar(0.8 + 0.25 * smooth(p.y / H, 0, 0.5) + (rnd() - 0.5) * 0.06);
  const lobes = shape.lobes.map(([x, y, z, r]) => [x * (0.9 + rnd() * 0.2), y * (0.95 + rnd() * 0.1), z * (0.9 + rnd() * 0.2), r * (0.9 + rnd() * 0.2)] as const);

  // A tube along a curve p(t), its radius r(t, angle, point), its rings kept from twisting as the curve bends.
  const tube = (pt: (t: number) => THREE.Vector3, radius: (t: number, a: number, c: THREE.Vector3) => number, radial: number, rows: number) => {
    const start = bark.count, c = new THREE.Color();
    const X = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const f = j / rows, p = pt(f), T = pt(Math.min(1, f + 0.01)).sub(pt(Math.max(0, f - 0.01))).normalize();
      if (j === 0) X.crossVectors(T, Math.abs(T.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
      else X.addScaledVector(T, -X.dot(T)).normalize();
      const Z = new THREE.Vector3().crossVectors(X, T).normalize();
      for (let i = 0; i <= radial; i++) {
        const a = (i / radial) * Math.PI * 2, n = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a));
        const v = p.clone().addScaledVector(n, radius(f, a, p));
        bark.vertex(v, n, barkColor(v, c), i / radial, f, flexAt(v));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < radial; i++) {
      const a = start + j * (radial + 1) + i, b = a + radial + 1;
      bark.quad(a, b, b + 1, a + 1);
    }
  };
  const bezier = (p0: THREE.Vector3, ctrl: THREE.Vector3, p1: THREE.Vector3) => (t: number) =>
    p0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(ctrl, 2 * (1 - t) * t).addScaledVector(p1, t * t);
  const line = (p0: THREE.Vector3, p1: THREE.Vector3) => (t: number) => p0.clone().lerp(p1, t);

  // The trunk, flaring into roots at its foot.
  const fork = at(...shape.fork);
  tube(line(at(0, -0.04, 0), fork), (f, a, p) => {
    const r = (0.03 - 0.009 * f) * H, y = Math.max(p.y / H, 0);
    const fin = Math.pow(Math.max(0, Math.cos(4 * a + 0.4)), 4) * Math.exp(-y / 0.06);
    return r * (1 + 0.9 * fin + 0.3 * Math.exp(-y / 0.04));
  }, detail < 1 ? 6 : 10, detail < 1 ? 4 : 7);

  // The limbs: from the fork, rising steeply and spreading (a vase-shaped crown), each with its own kink, to the foot
  // of a lobe. The outer lobes branch off part way along the nearest limb.
  const mids: THREE.Vector3[] = [];
  lobes.forEach((L, i) => {
    const lc = at(L[0], L[1], L[2]), R = L[3] * H;
    const end = lc.clone().addScaledVector(lc.clone().sub(crownC).setY(0).normalize(), -R * 0.2).setY(lc.y - R * 0.25);
    const bow = (a: THREE.Vector3, e: THREE.Vector3, k: number) => {
      const d = e.clone().sub(a), flat = new THREE.Vector3(d.x, 0, d.z);
      return a.clone().lerp(e, 0.5).addScaledVector(flat, -0.28 * k).add(new THREE.Vector3(0, d.length() * 0.16 * k, 0))
        .add(new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5).multiplyScalar(d.length() * 0.12));
    };
    if (i < 5) {
      const start = fork.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.016, (-0.016 - rnd() * 0.024), (rnd() - 0.5) * 0.016).multiplyScalar(H));
      const ctrl = bow(start, end, 1);
      tube(bezier(start, ctrl, end), f => (0.0145 + (0.004 - 0.0145) * Math.pow(f, 0.8)) * H, detail < 1 ? 4 : 6, detail < 1 ? 3 : 5);
      mids.push(start.clone().multiplyScalar(0.25).addScaledVector(ctrl, 0.5).addScaledVector(end, 0.25));
    } else {
      const from = mids.reduce((best, m) => (m.distanceTo(lc) < best.distanceTo(lc) ? m : best), mids[0]);
      tube(bezier(from, bow(from, end, 0.6), end), f => (0.007 + (0.0025 - 0.007) * f) * H, 4, 3);
    }
  });

  // The leaves: clumps of crossing cards round each lobe's twig tips, outermost first.
  type Card = { center: THREE.Vector3; size: number; normal: THREE.Vector3; yaw: number; clump: THREE.Vector3; clumpR: number; tile: number; tint: number };
  const cards: Card[] = [];
  const clumpR = 0.066 * H;
  lobes.forEach((L, i) => {
    const lc = at(L[0], L[1], L[2]), R = L[3] * H;
    const clumps = Math.max(4, Math.round(14 * (L[3] / 0.2) * detail));
    for (let k = 0; k < clumps; k++) {
      let x, y, z;
      do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; } while (x * x + y * y + z * z > 1 || y < -0.55);
      const l = Math.hypot(x, y, z) || 1, reach = 0.3 + 0.7 * Math.sqrt(rnd());
      const c = new THREE.Vector3(x / l, (y / l) * 0.72, z / l).multiplyScalar(reach * R * 0.85).add(lc);
      const rc = clumpR * (0.65 + rnd() * 0.7), out = c.clone().sub(lc).normalize();
      // (A twig to each clump on the two biggest lobes, from part way along toward it.)
      if (i < 2 && detail >= 1) {
        const base = new THREE.Vector3(lc.x, lc.y - R * 0.3, lc.z), from = base.clone().lerp(c, 0.4 + rnd() * 0.25);
        tube(line(from, from.clone().lerp(c, 0.7)), f => (0.0028 - 0.0017 * f) * H, 3, 1);
      }
      // Blossom: most cards flowers, a few leaves among them.
      const tile = kind === "blossom" ? (rnd() < 0.82 ? 1 : 0) : 0;
      for (let j = 0; j < 4; j++) {
        const dir = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().addScaledVector(out, 0.9).addScaledVector(UP, 0.55).normalize();
        const center = c.clone().addScaledVector(dir, rc * (0.1 + 0.3 * rnd())).add(new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5).multiplyScalar(rc * 0.5));
        cards.push({ center, size: 0.15 * H * (rc / clumpR) * (0.8 + rnd() * 0.4) * (detail < 1 ? 1.25 : 1), normal: dir, yaw: rnd() * Math.PI * 2, clump: c, clumpR: rc, tile, tint: rnd() });
      }
    }
  });
  cards.sort((a, b) => b.center.distanceToSquared(crownC) - a.center.distanceToSquared(crownC));
  const color = new THREE.Color(), lift = new THREE.Color();
  for (const card of cards) {
    const n = card.normal, X = new THREE.Vector3().crossVectors(Math.abs(n.y) < 0.95 ? UP : new THREE.Vector3(1, 0, 0), n).normalize();
    const Y = new THREE.Vector3().crossVectors(n, X).normalize(), cy = Math.cos(card.yaw), sy = Math.sin(card.yaw);
    const Xr = X.clone().multiplyScalar(cy).addScaledVector(Y, sy), Yr = Y.clone().multiplyScalar(cy).addScaledVector(X, -sy);
    const ids: number[] = [];
    for (const [x, y, u, v] of [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]] as const) {
      const p = card.center.clone().addScaledVector(Xr, x * card.size).addScaledVector(Yr, y * card.size);
      const dl = p.clone().sub(card.clump).divideScalar(card.clumpR), dc = p.clone().sub(crownC).divide(crownR);
      // Lit as a volume: the normal bent outward from the clump and from the crown, deep leaves darker.
      const nn = dl.clone().normalize().multiplyScalar(0.5).addScaledVector(dc.clone().normalize(), 0.4).addScaledVector(n, 0.2).normalize();
      const out = Math.min(1, 0.5 * Math.min(1, dl.length()) + 0.4 * Math.min(1, dc.length()) + 0.25 * Math.max(0, dc.y));
      const exposure = 0.2 + 0.8 * out * out;
      if (card.tile === 1 && o.accent) color.copy(o.accent).lerp(lift.copy(o.accent).lerp(new THREE.Color("#ffffff"), 0.55), exposure);
      else color.copy(o.deep).lerp(o.lit, exposure);
      color.multiplyScalar(0.9 + card.tint * 0.2);
      // (u in the atlas: the left half leaves, the right half blossom)
      ids.push(leaves.vertex(p, nn, color, card.tile * 0.5 + u * 0.5, v, flexAt(p)));
    }
    leaves.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  return { bark: bark.build(), leaves: leaves.build() };
}

/**
 * The trees' materials, shared by every tree in the field: bark, and leaf cards (cut out from the atlas, lit from both
 * sides as one volume, light shining through from behind, swaying in `wind`).
 */
export function treeMaterials(wind: { value: number }) {
  const sway = (shader: THREE.WebGLProgramParametersWithUniforms, leaves: boolean) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;\nattribute float flex;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          vec3 root = vec3( 0.0 );
          #ifdef USE_INSTANCING
            root = instanceMatrix[3].xyz;
          #endif
          float phase = root.x * 0.37 + root.z * 0.23;
          // Branches bend with the gusts; leaves flutter on top.
          float gust = sin( uWind * 1.1 + phase ) * 0.7 + sin( uWind * 2.3 + phase * 1.7 ) * 0.3;
          transformed.x += gust * flex * 0.035;
          transformed.z += cos( uWind * 0.9 + phase ) * flex * 0.02;
          ${leaves ? "transformed += normal * sin( uWind * 6.0 + position.x * 9.0 + position.y * 7.0 ) * flex * 0.012;" : ""}
        }`);
  };
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  bark.onBeforeCompile = shader => sway(shader, false);
  bark.customProgramCacheKey = () => "tree-bark";
  const leaves = new THREE.MeshStandardMaterial({ map: leafAtlas(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  leaves.onBeforeCompile = shader => {
    sway(shader, true);
    shader.fragmentShader = shader.fragmentShader
      // (Both sides of a card take the volume's normal: a crown is lit as one mass, not card by card.)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize( vNormal );\nnonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // Light through the leaves: bright where the sun is behind them.
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * pow( clamp( dot( -geometryViewDir, directionalLights[ 0 ].direction ), 1e-4, 1.0 ), 3.0 ) * 0.45;
        #endif`);
  };
  leaves.customProgramCacheKey = () => "tree-leaves";
  return { bark, leaves };
}
