// Folded paper gifts: origami cranes, folded hearts, a paper boat, and a glass jar filled with rolled lucky stars.
// Each is built facet by facet the way the paper is really folded (flat faces meeting at crisp creases), in matte
// paper with a faint fiber, plain or printed like washi. In floor space: y = 0 is the floor, facing +z (the viewer).
import * as THREE from "three";
import { paint, random } from "./flora";
import { ribbonBow, satinRibbon } from "./plush";

export type FoldedPiece = { object: THREE.Group; radius: number; update(t: number): void };

/** Origami paper's usual colors, when none is said. */
const PAPERS = ["#f4a3b6", "#e23a52", "#f6cf62", "#97c4ee", "#c4aef0", "#fbf7f0", "#9fd6b8"];

type V = [number, number, number];

/** Flat facets (each a triangle of three points) as one folded sheet: crisp creases, its print laid flat across it. */
function facets(tris: V[][], printScale = 3) {
  const pos: number[] = [], uv: number[] = [];
  for (const t of tris) for (const [x, y, z] of t) { pos.push(x, y, z); uv.push((x + z * 0.6) * printScale, y * printScale); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Matte origami paper: a fine fiber, or a washi print (little blossoms, or dots) on it. */
function paperOf(color: string, seed: number, print: "plain" | "blossom" | "dots" = "plain") {
  const base = new THREE.Color(color), light = base.clone().lerp(new THREE.Color("#ffffff"), 0.55).getStyle();
  const rnd = random(seed);
  const map = paint(256, (g, s) => {
    g.fillStyle = base.getStyle(); g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.08})`; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 6, 1); }
    if (print === "blossom") {
      for (let i = 0; i < 14; i++) {
        const x = rnd() * s, y = rnd() * s, r = 7 + rnd() * 5;
        g.fillStyle = light;
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = "#f7d36a"; g.beginPath(); g.arc(x, y, r * 0.22, 0, Math.PI * 2); g.fill();
      }
    } else if (print === "dots") {
      g.fillStyle = light;
      for (let y = 8, r = 0; y < s; y += 22, r++) for (let x = (r % 2) * 11 + 6; x < s; x += 22) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, flatShading: true, side: THREE.DoubleSide });
}

const shaded = (mesh: THREE.Mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

/* ---------- The crane ---------- */

/**
 * An orizuru, folded from one square: a diamond body with its two halves puffed out a little, the neck and the tail
 * rising from it as thin pointed flaps, the head folded down at the neck's tip, and two broad wings creased down
 * their middles, lifted. Facing +x, about 0.84 across the wings.
 */
function craneGeometry() {
  const tris: V[][] = [];
  const Bt: V = [0, 0, 0], Fr: V = [0.16, 0.12, 0], Bk: V = [-0.16, 0.12, 0], Tp: V = [0, 0.17, 0];
  for (const s of [-1, 1]) {
    const Sp: V = [0, 0.1, 0.07 * s];
    tris.push([Bt, Fr, Sp], [Fr, Tp, Sp], [Tp, Bk, Sp], [Bk, Bt, Sp]);
    // Neck and head.
    const N1: V = [0.06, 0.05, 0.022 * s], Nt: V = [0.34, 0.43, 0], Hd: V = [0.42, 0.385, 0], Hb: V = [0.325, 0.39, 0.013 * s];
    tris.push([N1, Fr, Nt], [Nt, Hd, Hb]);
    // Tail.
    const T1: V = [-0.06, 0.05, 0.022 * s], Tt: V = [-0.37, 0.43, 0];
    tris.push([T1, Bk, Tt]);
    // A wing: its front and back halves meeting along a valley crease from the root to the tip.
    const Wf: V = [0.11, 0.155, 0], Wb: V = [-0.11, 0.155, 0], Wm: V = [0, 0.135, 0.05 * s], W: V = [-0.05, 0.29, 0.42 * s];
    tris.push([Wf, W, Wm], [Wm, W, Wb]);
  }
  return facets(tris);
}

function cranes(color: string | undefined, rnd: () => number, seed: number): FoldedPiece {
  const group = new THREE.Group();
  const geometry = craneGeometry();
  const places: { x: number; z: number; s: number; turn: number }[] = [
    { x: 0.02, z: 0, s: 0.78, turn: -0.5 },
    { x: -0.3, z: 0.2, s: 0.52, turn: 0.4 },
    { x: 0.3, z: 0.22, s: 0.48, turn: -1.1 },
  ];
  const prints = ["blossom", "plain", "dots"] as const;
  places.forEach((p, i) => {
    const tint = color ? new THREE.Color(color).offsetHSL(0, 0, (i - 1) * 0.06).getStyle() : PAPERS[(seed + i * 2) % PAPERS.length];
    const crane = shaded(new THREE.Mesh(geometry, paperOf(tint, seed + i, prints[(seed + i) % 3])));
    crane.scale.setScalar(p.s);
    crane.position.set(p.x, 0, p.z);
    crane.rotation.y = p.turn + (rnd() - 0.5) * 0.3;
    group.add(crane);
  });
  return { object: group, radius: 0.42, update() {} };
}

/* ---------- The folded heart ---------- */

/**
 * The classic folded heart: straight-edged, its two tops cut square by folded corners, a crease down its middle and
 * each half puffed a little where the flaps lie. About 0.36 across, standing in the xy plane, front toward +z.
 */
function heartGeometry() {
  const tris: V[][] = [];
  for (const s of [-1, 1]) {
    const ring: V[] = [
      [0, 0.26, -0.018], [0.14 * s, 0.4, 0], [0.38 * s, 0.4, 0], [0.52 * s, 0.26, 0], [0.52 * s, 0.02, 0], [0, -0.5, 0], [0, -0.1, -0.035],
    ];
    const pad: V = [0.27 * s, 0.13, 0.05];
    const flap: V = [0.27 * s, 0.13, -0.035]; // the back, slightly hollow
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      tris.push(s > 0 ? [pad, a, b] : [pad, b, a]);
      tris.push(s > 0 ? [flap, b, a] : [flap, a, b]);
    }
  }
  const g = facets(tris, 2.2);
  g.scale(0.36, 0.36, 0.36);
  return g;
}

function paperHearts(color: string | undefined, seed: number): FoldedPiece {
  const group = new THREE.Group();
  const geometry = heartGeometry();
  const tints = color ? [color, new THREE.Color(color).offsetHSL(0, -0.1, 0.12).getStyle(), new THREE.Color(color).offsetHSL(0, 0, -0.08).getStyle()]
    : [["#e23a52", "#f4a3b6", "#f7c6d2"], ["#f4a3b6", "#e23a52", "#fbe1e8"], ["#d9304a", "#f6cf62", "#f4a3b6"]][seed % 3];
  // Two leaning together like a little tent, their tops touching; a third lying flat in front.
  [[-1, 0.5], [1, -0.5]].forEach(([side, turn], i) => {
    const heart = shaded(new THREE.Mesh(geometry, paperOf(tints[i], seed + i, i ? "plain" : "dots")));
    heart.rotation.set(0, turn, side * -0.28);
    heart.position.set(side * 0.105, 0.172, -0.02);
    group.add(heart);
  });
  const lying = shaded(new THREE.Mesh(geometry, paperOf(tints[2], seed + 7)));
  lying.rotation.set(-Math.PI / 2 + 0.06, 0, 0.5);
  lying.position.set(0.16, 0.022, 0.24);
  lying.scale.setScalar(0.7);
  group.add(lying);
  // Each resting on the floor at its lowest point.
  const bounds = new THREE.Box3();
  for (const heart of group.children) { heart.updateMatrixWorld(true); bounds.setFromObject(heart); heart.position.y -= bounds.min.y - 0.002; }
  return { object: group, radius: 0.32, update() {} };
}

/* ---------- The paper boat ---------- */

/**
 * The paper boat every child folds: a hull with sloped sides rising to two pointed ends, the sail a tall triangle
 * standing out of the middle, opened a little at its foot. Bow toward +x, about 0.56 long.
 */
function boatGeometry() {
  const tris: V[][] = [];
  const bow: V = [0.28, 0.13, 0], stern: V = [-0.28, 0.13, 0];
  const keelF: V = [0.13, 0, 0], keelB: V = [-0.13, 0, 0];
  for (const s of [-1, 1]) {
    const rimF: V = [0.14, 0.11, 0.085 * s], rimB: V = [-0.14, 0.11, 0.085 * s];
    // The hull's side, a trapezoid between the keel and the rim, and the two pointed ends.
    tris.push([keelB, keelF, rimF], [keelB, rimF, rimB], [keelF, bow, rimF], [keelB, rimB, stern]);
    // The inside of the hull, folded down from the rim to the sail's foot.
    const foot: V = [0, 0.1, 0.022 * s];
    tris.push([rimB, rimF, foot], [rimF, bow, foot], [stern, rimB, foot]);
    // The sail: a tall triangle, opened a little at the foot.
    const sF: V = [0.15, 0.11, 0.022 * s], sB: V = [-0.15, 0.11, 0.022 * s], top: V = [0, 0.4, 0];
    tris.push([sB, sF, top]);
  }
  return facets(tris, 2.6);
}

function paperBoat(color: string | undefined, seed: number): FoldedPiece {
  const group = new THREE.Group();
  const geometry = boatGeometry();
  const main = shaded(new THREE.Mesh(geometry, paperOf(color ?? ["#97c4ee", "#fbf7f0", "#f4a3b6"][seed % 3], seed, "dots")));
  main.rotation.y = -0.45;
  main.scale.setScalar(1.3);
  group.add(main);
  const small = shaded(new THREE.Mesh(geometry, paperOf(color ? new THREE.Color(color).offsetHSL(0, -0.05, 0.12).getStyle() : ["#f6cf62", "#97c4ee", "#c4aef0"][seed % 3], seed + 3)));
  small.scale.setScalar(0.75);
  small.position.set(0.36, 0, 0.24);
  small.rotation.y = 0.7;
  group.add(small);
  return { object: group, radius: 0.4, update() {} };
}

/* ---------- The jar of lucky stars ---------- */

/** A rolled lucky star: a puffy five-pointed star, its faces pinched in from every edge, about 0.06 across. */
function starGeometry() {
  const tris: V[][] = [], rim: V[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.55 : 1;
    rim.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  const front: V = [0, 0, 0.42], back: V = [0, 0, -0.42];
  for (let i = 0; i < 10; i++) { const a = rim[i], b = rim[(i + 1) % 10]; tris.push([front, a, b], [back, b, a]); }
  const g = facets(tris);
  g.scale(0.03, 0.03, 0.03);
  return g;
}

function luckyStars(color: string | undefined, seed: number, rnd: () => number): FoldedPiece {
  const group = new THREE.Group();
  // The jar: clear glass with a rounded shoulder, a cork stopper, a satin bow at the neck.
  const profile = [[0, 0], [0.15, 0], [0.17, 0.012], [0.175, 0.04], [0.175, 0.3], [0.165, 0.34], [0.13, 0.375], [0.115, 0.39], [0.115, 0.42], [0.125, 0.428], [0.118, 0.436]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.MeshPhysicalMaterial({ color: "#f3f8ff", roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 2.4, side: THREE.DoubleSide });
  glass.userData.inkGlass = true; // (a drawn jar still has its outline)
  const jar = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), glass);
  jar.renderOrder = 3;
  group.add(jar);
  const cork = shaded(new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.1, 0.075, 28), new THREE.MeshStandardMaterial({ color: "#c49a6c", roughness: 0.95 })));
  cork.position.y = 0.455;
  group.add(cork);
  const bow = ribbonBow(satinRibbon(color ?? "#e8728c"), 0.03, { loop: 0.06, tail: 0.07 });
  bow.position.set(0, 0.395, 0.12);
  group.add(bow);
  // The stars inside, packed loosely to two thirds full, and a few spilled out on the floor in front.
  const tints = color
    ? [0, 1, 2, 3].map(i => new THREE.Color(color).offsetHSL((i - 1.5) * 0.03, -0.05, (i - 1.5) * 0.07))
    : ["#f4a3b6", "#f6cf62", "#97c4ee", "#c4aef0", "#9fd6b8", "#fbf7f0", "#f7b58a"].map(c => new THREE.Color(c));
  const inside: THREE.Vector3[] = [];
  const tries = 900, want = 120;
  for (let i = 0; i < tries && inside.length < want; i++) {
    const r = Math.sqrt(rnd()) * 0.145, a = rnd() * Math.PI * 2, y = 0.03 + rnd() * 0.24;
    const p = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (inside.every(q => q.distanceTo(p) > 0.045)) inside.push(p);
  }
  const spilled = [new THREE.Vector3(0.2, 0.014, 0.16), new THREE.Vector3(0.27, 0.014, 0.05), new THREE.Vector3(0.13, 0.014, 0.25), new THREE.Vector3(-0.21, 0.014, 0.18)];
  const all = [...inside, ...spilled];
  const material = new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true });
  const stars = new THREE.InstancedMesh(starGeometry(), material, all.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  all.forEach((p, i) => {
    const lying = i >= inside.length;
    e.set(lying ? -Math.PI / 2 + 0.2 : rnd() * 6, lying ? 0 : rnd() * 6, rnd() * 6);
    stars.setMatrixAt(i, m.compose(p, q.setFromEuler(e), one));
    stars.setColorAt(i, tints[Math.floor(rnd() * tints.length)]);
  });
  stars.castShadow = true;
  group.add(stars);
  void seed;
  return { object: group, radius: 0.24, update() {} };
}

export function foldedPiece(kind: "cranes" | "paperheart" | "boat" | "luckystars", color: string | undefined, seed: number): FoldedPiece {
  const rnd = random(seed * 13 + 5);
  switch (kind) {
    case "cranes": return cranes(color, rnd, seed);
    case "paperheart": return paperHearts(color, seed);
    case "boat": return paperBoat(color, seed);
    case "luckystars": return luckyStars(color, seed, rnd);
  }
}
