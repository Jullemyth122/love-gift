// The cone cup: a spray of rolled paper cones printed with little hearts, each holding a flower, rising out of a paper
// cup printed with a few words for the occasion and tied with satin, the flowers clustered at the front and a glitter
// word and a glitter heart on picks beside them. Photos added fill rows of polaroids in front of the cones.
// Built standing on its own base (y = -2.1), facing +z, centered on x = 0.
import * as THREE from "three";
import { Font } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
// three stopped shipping its example fonts in r187, so the same file (MgOpen-licensed, see fonts/LICENSE) is kept here.
import fontData from "./fonts/helvetiker_bold.typeface.json";
import type { FlowerKind, FlowerSpec, Tone } from "@/lib/flower-spec";
import type { ShownPhoto } from "@/lib/collage";
import { flower, picker, satinBow, type Arrangement, type Kit } from "./arrangements";
import { createCollage, type CollageScene, type PhotoSlot } from "./collage";
import { baseOf, ballsOf, body, coneBalls, headShape, settle, type Body, type Fixed } from "./packing";
import { sprigs, tissueCap } from "./filler";
import { headScale } from "./heads";
import { paint, random } from "./flora";
import { canvasTexture, wordsFor } from "./photo-bouquet";

const BASE = -2.15, MOUTH = -0.9, SLEEVE = { bottom: 0.56, top: 0.84 };
const CARD_W = 0.62, CARD_H = 0.74;
/** How far the bouquet floats above the floor (the world lifts floating arrangements by this much). */
const FLOAT = 0.35;

/**
 * Where each photo stands: rows of three (four or five for many), the short row at the bottom. Rows and neighbours keep
 * a clear gap, so no print ever covers another. `bottom` is the lowest the bottom row's lower edge may reach.
 */
function photoSlots(n: number, bottom = MOUTH + 0.6): { slots: PhotoSlot[]; top: number; half: number; lowHalf: number; lowY: number; h: number } {
  const perRow = n <= 10 ? 3 : n <= 16 ? 4 : 5;
  const s = perRow === 3 ? 1.0 : perRow === 4 ? 0.84 : 0.72;
  const w = CARD_W * s, h = CARD_H * s, gap = 0.06;
  const rows: number[] = [];
  for (let left = n; left > 0; left -= perRow) rows.push(Math.min(perRow, left));
  const dy = h + gap, low = bottom + h / 2;
  const slots: PhotoSlot[] = [];
  rows.forEach((inRow, r) => {
    const y = low + (rows.length - 1 - r) * dy;
    for (let k = 0; k < inRow; k++) slots.push({ x: (k - (inRow - 1) / 2) * (w + gap), y, z: -0.3 + r * 0.03, tilt: 0, scale: s });
  });
  const lowRow = rows.at(-1) ?? 0;
  return { slots, top: low + (rows.length - 1) * dy + h / 2, half: (perRow * (w + gap)) / 2, lowHalf: (lowRow * (w + gap)) / 2, lowY: low, h };
}

function heartPath(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.beginPath();
  g.moveTo(x, y + size * 0.35);
  g.bezierCurveTo(x - size * 0.6, y - size * 0.05, x - size * 0.45, y - size * 0.55, x, y - size * 0.25);
  g.bezierCurveTo(x + size * 0.45, y - size * 0.55, x + size * 0.6, y - size * 0.05, x, y + size * 0.35);
  g.closePath();
}

export function coneCup(spec: FlowerSpec, kit: Kit): Arrangement {
  const group = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec);
  const words = wordsFor[spec.mood] ?? wordsFor.passion;
  // Everything made here is freed with the arrangement (disposeArrangement frees what its meshes use).
  const own = <T,>(x: T) => x;
  let accent: Tone | undefined;
  const firstTone = pick(0).tone;
  const print = firstTone.body;
  const paperHex = spec.wrap?.hex ?? "#fbf7f1";
  const darkPaper = new THREE.Color(paperHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;

  /* ---------- The sleeve: printed paper, tied with satin ---------- */
  const label = canvasTexture(2048, 640, g => {
    g.fillStyle = paperHex; g.fillRect(0, 0, 2048, 640);
    // A soft paper grain.
    for (let k = 0; k < 2200; k++) { g.fillStyle = rnd() > 0.5 ? "rgba(0,0,0,0.025)" : "rgba(255,255,255,0.05)"; g.fillRect(rnd() * 2048, rnd() * 640, 2, 2); }
    // The words face the viewer: the middle of the texture wraps round to the front of the sleeve.
    const cx = 1024, ink = darkPaper ? "#fdf6ea" : "#8c1730";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = ink; g.font = 'italic 400 118px Georgia, "Times New Roman", serif';
    g.fillText(words.line, cx, 205);
    g.fillStyle = darkPaper ? "#f2cf7a" : "#b8862b"; g.font = '700 132px "Helvetica Neue", Arial, sans-serif';
    g.fillText(words.big, cx, 345, 560);
    g.fillStyle = words.glitter; heartPath(g, cx, 455, 58); g.fill();
    // Little hearts scattered round the rest of the sleeve.
    g.fillStyle = darkPaper ? "rgba(255,255,255,0.5)" : print;
    for (let k = 0; k < 26; k++) {
      const x = ((k * 179) % 2048), y = 60 + ((k * 97) % 520);
      if (Math.abs(x - cx) < 360) continue;
      g.globalAlpha = 0.55; heartPath(g, x, y, 26); g.fill(); g.globalAlpha = 1;
    }
  });
  own(label);
  const sleeveGeometry = own(new THREE.CylinderGeometry(SLEEVE.top, SLEEVE.bottom, MOUTH - BASE, 72, 1, true, Math.PI, Math.PI * 2));
  const sleeveMaterial = own(new THREE.MeshStandardMaterial({ map: label, roughness: 0.82, side: THREE.DoubleSide }));
  const sleeve = new THREE.Mesh(sleeveGeometry, sleeveMaterial);
  sleeve.position.y = (MOUTH + BASE) / 2; sleeve.castShadow = true; sleeve.receiveShadow = true;
  group.add(sleeve);
  const floorDisc = new THREE.Mesh(own(new THREE.CircleGeometry(SLEEVE.bottom, 48)), sleeveMaterial);
  floorDisc.rotation.x = Math.PI / 2; floorDisc.position.y = BASE; group.add(floorDisc);
  // A rolled rim at the top of the sleeve.
  const rim = new THREE.Mesh(own(new THREE.TorusGeometry(SLEEVE.top, 0.022, 10, 80)), sleeveMaterial);
  rim.rotation.x = Math.PI / 2; rim.position.y = MOUTH; group.add(rim);

  const satin = spec.ribbon ? own(kit.satinOf(spec.ribbon.hex, spec.ribbon.metallic)) : own(kit.satinOf(darkPaper ? "#d9b46a" : "#efe4d0", darkPaper));
  const bandY = BASE + 0.32, at = (bandY - BASE) / (MOUTH - BASE), bandR = SLEEVE.bottom + (SLEEVE.top - SLEEVE.bottom) * at;
  const band = new THREE.Mesh(own(new THREE.CylinderGeometry(bandR + 0.012, bandR + 0.006, 0.11, 72, 1, true)), satin);
  band.position.y = bandY; group.add(band);
  const bow = satinBow(kit, satin);
  bow.position.set(0, bandY, bandR + 0.04); bow.scale.setScalar(1.25);
  group.add(bow);

  /* ---------- The cones: rolled paper printed with hearts, fanned behind the photos ---------- */
  const heartsPrint = own(paint(512, (g, s) => {
    g.fillStyle = "#fdfbf7"; g.fillRect(0, 0, s, s);
    g.strokeStyle = print; g.lineWidth = 7;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      const x = (col + 0.5 + (row % 2) * 0.5) * (s / 3), y = (row + 0.5) * (s / 4);
      heartPath(g, x % s, y, 52); g.stroke();
    }
  }));
  heartsPrint.wrapS = heartsPrint.wrapT = THREE.RepeatWrapping; heartsPrint.repeat.set(2, 3);
  const coneMaterial = own(new THREE.MeshStandardMaterial({ map: heartsPrint, roughness: 0.88, side: THREE.DoubleSide }));
  const cones = new THREE.Group(), coneFlowers = new THREE.Group();
  group.add(cones, coneFlowers);
  /** Each flower's own look: kind, color and, for roses, a mix of open and fuller heads. */
  const look = (i: number, tight = false) => {
    const { kind, tone, form } = pick(i);
    // (The fuller, closed rose for the cones: the open one's long outer petals read as ribbons up close.)
    const variant = kind === "rose" && !tight ? (rnd() < 0.5 ? 0 : 1) : 0;
    return { kind, tone, form, variant, key: `${kind}:${form ?? ""}:${variant}` };
  };
  // Every kind in its natural proportion to a rose (as in the hand-tied bouquet): a rose spreads `reach` sideways,
  // a tulip stays a slim tulip, a daisy a small daisy.
  const reference = flower(kit, "rose", firstTone, 1);
  const roseReach = headShape(reference, "rose::1").reach;
  const scaleFor = (kind: FlowerKind, reach: number) => (reach / roseReach) * (headScale[kind] / headScale.rose) * (0.92 + rnd() * 0.16);
  /** How far a head reaches below its center (so it rests on the filling, not in it). */
  const below = (head: THREE.Object3D, key: string, scale: number) => { const s = headShape(head, key); return (s.center.y - s.low.y) * scale; };

  /* ---------- The tissue filling the sleeve's mouth: everything is set into it ---------- */
  const FILL = MOUTH - 0.03;
  const tissue = kit.paperOf(new THREE.Color(firstTone.edge).lerp(new THREE.Color("#ffffff"), 0.72).getStyle());
  group.add(tissueCap(SLEEVE.top - 0.012, FILL, tissue, rnd));

  /* ---------- The flowers at the front: big, side by side across the sleeve's mouth, each on its stem ---------- */
  const n = spec.count;
  const reachFront = Math.min(0.34, Math.sqrt((0.62 * 0.78 * 0.78) / n));
  const blooms: THREE.Object3D[] = [];
  const frontBodies: Body[] = [];
  for (let i = 0; i < n; i++) {
    const { kind, tone, form, variant, key } = look(i);
    accent ??= tone;
    const head = flower(kit, kind, tone, variant, form);
    const scale = scaleFor(kind, reachFront);
    const lift = below(head, key, scale);
    // On the front of the mouth (the cones stand at the back), never sinking into the filling or stacking up.
    const keep = (p: THREE.Vector3) => {
      p.y = THREE.MathUtils.clamp(p.y, FILL + lift + 0.05, FILL + lift + 0.2);
      p.z = Math.max(p.z, 0.02);
      const r = Math.hypot(p.x, p.z), most = SLEEVE.top - 0.12;
      if (r > most) { p.x *= most / r; p.z *= most / r; }
    };
    const x = (rnd() * 2 - 1) * 0.55, z = 0.1 + rnd() * 0.5;
    const start = new THREE.Vector3(x, FILL + lift + 0.1, z);
    const rest = new THREE.Vector3(x * 0.6, FILL + lift + 0.05, 0.32);
    const dir = new THREE.Vector3(x * 0.4 + (rnd() - 0.5) * 0.2, 1, 0.5 + (rnd() - 0.5) * 0.2);
    // Its stem runs down into the filling, toward the middle of the sleeve.
    const into = (b: Body) => new THREE.Vector3(b.at.x * 0.6, FILL - 0.3, b.at.z * 0.6);
    // The part above the filling shows (and collides); below it, it's hidden in the tissue.
    const shows = (b: Body) => { const base = baseOf(b); return (base.y - FILL) / Math.max(1e-6, base.y - into(b).y); };
    frontBodies.push(body(head, key, scale, dir, rnd() * Math.PI * 2, start, rest, keep, { into, radius: 0.016, shows }));
    group.add(head); blooms.push(head);
  }
  settle(frontBodies);
  let frontBalls = frontBodies.flatMap(ballsOf);
  const frontTop = Math.max(...frontBalls.map(b => b.c.y + b.r));
  const frontStems = new THREE.Group();
  group.add(frontStems);
  /** A stem from a flower's base into wherever it goes, drawn as a gently tapering tube. */
  const stemFor = (b: Body) => {
    const from = baseOf(b), to = b.stem!.into(b), length = from.distanceTo(to);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, length, 7, 1).translate(0, -length / 2, 0), kit.stem);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    mesh.castShadow = true;
    mesh.userData.stemOf = { head: b.head, from: from.clone(), to: to.clone() };
    return mesh;
  };
  for (const b of frontBodies) frontStems.add(stemFor(b));

  /* ---------- The cones, each holding a big flower on its stem ---------- */
  const MR = 0.25;
  let coneTop = 0, fanHalf = 1;
  const coneParts = new THREE.Group();
  group.add(coneParts);
  type Cone = { base: THREE.Vector3; dir: THREE.Vector3; length: number };
  /** The fan's cones for this many and this wide a spread, each long enough that its mouth clears `above`. */
  const fan = (count: number, spread: number, above: number): Cone[] => Array.from({ length: count }, (_, i) => {
    const u = count === 1 ? 0 : (i / (count - 1)) * 2 - 1, a = u * spread;
    const base = new THREE.Vector3(u * 0.5, MOUTH - 0.12, -0.5 - (i % 2) * 0.12);
    const dir = new THREE.Vector3(Math.sin(a), Math.cos(a), -0.17).normalize();
    // Every other cone stands taller, so neighbouring flowers sit at different heights in their cones' mouths,
    // side by side and one above the other, instead of crowding each other out.
    return { base, dir, length: Math.max(1.2, (above - base.y) / dir.y) + (i % 2 ? 0.34 : 0) };
  });
  /** No two cones' paper touches anywhere above the sleeve. */
  const clear = (fanned: Cone[]) => {
    const p = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i + 1 < fanned.length; i++) for (let j = i + 1; j < Math.min(fanned.length, i + 3); j++) {
      const a = fanned[i], b = fanned[j];
      for (let s = 0; s <= 16; s++) for (let t = 0; t <= 16; t++) {
        p.copy(a.base).addScaledVector(a.dir, (a.length * s) / 16); o.copy(b.base).addScaledVector(b.dir, (b.length * t) / 16);
        if (p.y < MOUTH + 0.02 || o.y < MOUTH + 0.02) continue;
        const ra = 0.05 + (MR - 0.05) * (s / 16), rb = 0.05 + (MR - 0.05) * (t / 16);
        if (p.distanceTo(o) < ra + rb + 0.01) return false;
      }
    }
    return true;
  };
  const buildCones = (above: number) => {
    for (const c of [...cones.children]) { (c as THREE.Mesh).geometry.dispose(); cones.remove(c); }
    coneFlowers.clear(); // (their shapes and colors are the kit's, shared)
    for (const c of [...coneParts.children]) { c.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); coneParts.remove(c); }
    // A tall, narrow fan of cones standing clear of each other: the narrowest spread that holds seven or more, else
    // as many as fit (a wide, flat fan shrinks everything on a phone).
    let fanned: Cone[] = fan(5, 1.1, above);
    search: for (const least of [7, 5]) for (let spread = 0.4; spread <= 0.9; spread += 0.05) for (let count = 9; count >= least; count--) {
      const tried = fan(count, spread, above);
      if (clear(tried)) { fanned = tried; break search; }
    }
    // The front flowers settle once more against these cones' paper, all the way down to the tissue: they may move
    // aside or forward, never up (the photos and toppers are placed above them).
    const lowPaper = fanned.flatMap(c => coneBalls(c.base, c.dir, c.length, 0.05, MR, undefined, 0)).filter(b => b.c.y > FILL - 0.05);
    for (const b of frontBodies) {
      const ceiling = b.at.y, held = b.keep;
      b.keep = p => { held(p); p.y = Math.min(p.y, ceiling); };
      b.rest.copy(b.at);
    }
    settle(frontBodies, lowPaper, 60);
    frontBalls = frontBodies.flatMap(ballsOf);
    for (const c of [...frontStems.children]) { (c as THREE.Mesh).geometry.dispose(); frontStems.remove(c); }
    for (const b of frontBodies) frontStems.add(stemFor(b));
    const bodies: Body[] = [], paper: Fixed[] = [];
    fanned.forEach((c, i) => {
      const geometry = new THREE.CylinderGeometry(MR, 0.05, c.length, 28, 1, true).translate(0, c.length / 2, 0);
      const mesh = new THREE.Mesh(geometry, coneMaterial);
      mesh.position.copy(c.base);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.dir);
      mesh.rotateY(rnd() * Math.PI * 2);
      mesh.castShadow = true;
      mesh.userData.cone = { base: c.base.clone(), dir: c.dir.clone(), length: c.length, r0: 0.05, r1: MR };
      cones.add(mesh);
      const tip = c.base.clone().addScaledVector(c.dir, c.length);
      // A big flower resting in the open mouth on its stem, which runs down into the cone. Neighbours too big to sit
      // side by side settle at different heights, one rising a little out of its cone, rims nestled.
      const { kind, tone, form, variant, key } = look(spec.count + i, true);
      const head = flower(kit, kind, tone, variant, form);
      const scale = scaleFor(kind, 0.42);
      const lift = below(head, key, scale);
      const lean = c.dir.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.12, 0, 0.3));
      const rest = tip.clone().addScaledVector(c.dir, lift * 0.85);
      const keep = (p: THREE.Vector3) => {
        // Seated on the mouth, its whole bloom showing above the rim: it may settle a hair, never rise up on a bare stem.
        const rel = p.clone().sub(tip), t = THREE.MathUtils.clamp(rel.dot(c.dir), lift * 0.8, lift * 0.8 + 0.06);
        const side = rel.addScaledVector(c.dir, -rel.dot(c.dir));
        if (side.length() > 0.04) side.setLength(0.04);
        p.copy(tip).addScaledVector(c.dir, t).add(side);
      };
      // The stem runs down the cone's middle; only the part above the cone's mouth shows (and collides).
      const into = (b: Body) => tip.clone().addScaledVector(c.dir, -0.5).add(new THREE.Vector3().subVectors(b.at, tip).projectOnPlane(c.dir).multiplyScalar(0.3));
      const shows = (b: Body) => { const base = baseOf(b), down = into(b); return base.clone().sub(tip).dot(c.dir) / Math.max(1e-6, base.clone().sub(down).dot(c.dir)); };
      bodies.push(body(head, key, scale, lean, rnd() * Math.PI * 2, rest.clone().addScaledVector(c.dir, rnd() * 0.12), rest, keep, { into, radius: 0.016, shows }));
      paper.push(...coneBalls(c.base, c.dir, c.length, 0.05, MR, head));
      coneFlowers.add(head);
    });
    // The front flowers (and their stems) are fixed by now: the cones' flowers settle against them too.
    settle(bodies, [...paper, ...frontBalls]);
    for (const b of bodies) coneParts.add(stemFor(b));
    coneTop = -Infinity; fanHalf = 0;
    for (const b of bodies.flatMap(ballsOf)) { coneTop = Math.max(coneTop, b.c.y + b.r); fanHalf = Math.max(fanHalf, Math.abs(b.c.x) + b.r); }
    for (const c of fanned) fanHalf = Math.max(fanHalf, Math.abs(c.base.x + c.dir.x * c.length) + MR);
    // Baby's breath sprigs rising out of the filling, between the flowers, the cones and their stems.
    const blocked = [...frontBalls, ...bodies.flatMap(ballsOf), ...fanned.flatMap(c => coneBalls(c.base, c.dir, c.length, 0.05, MR, undefined, 0))];
    const bases = Array.from({ length: 45 }, () => {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (SLEEVE.top - 0.08);
      return new THREE.Vector3(Math.cos(a) * r, FILL + 0.01, Math.sin(a) * r);
    });
    coneParts.add(sprigs(kit, rnd, bases, blocked, [0.1, 0.24]));
  };

  /* ---------- Glitter toppers on picks: real 3D glitter letters on the left, a glitter heart on the right ---------- */
  const glitterColor = new THREE.Color(words.glitter);
  const glitter = paint(512, (g, s) => {
    g.fillStyle = words.glitter; g.fillRect(0, 0, s, s);
    for (let k = 0; k < 14000; k++) {
      const light = rnd();
      g.fillStyle = light > 0.7 ? "rgba(255,245,245,0.75)" : light < 0.3 ? "rgba(40,0,10,0.3)" : "rgba(255,150,165,0.35)";
      const d = 1 + rnd() * 2;
      g.fillRect(rnd() * s, rnd() * s, d, d);
    }
  });
  glitter.wrapS = glitter.wrapT = THREE.RepeatWrapping;
  const glitterMaterial = new THREE.MeshPhysicalMaterial({
    map: glitter, roughness: 0.3, metalness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: glitterColor, emissiveIntensity: 0.06,
  });
  /** Glitter laid on as seen from the front, so faces, bevels and sides all sparkle evenly (never stretched into stripes). */
  const frontUV = (geometry: THREE.BufferGeometry, density: number) => {
    const position = geometry.getAttribute("position"), uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      uv[i * 2] = (position.getX(i) + position.getZ(i) * 0.6) * density;
      uv[i * 2 + 1] = (position.getY(i) + position.getZ(i) * 0.4) * density;
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  };
  /** Centers a shape on its middle and sizes it to `width`; returns its height and depth at that size. */
  const fitTo = (geometry: THREE.BufferGeometry, width: number) => {
    geometry.computeBoundingBox();
    geometry.center();
    const box = geometry.boundingBox!, size = box.getSize(new THREE.Vector3()), k = width / size.x;
    geometry.scale(k, k, k);
    return { height: size.y * k, depth: size.z * k };
  };
  // The word: solid letters with rounded edges, cut from a bold sans (as glitter cardstock toppers are).
  const font = new Font(fontData as unknown as ConstructorParameters<typeof Font>[0]);
  const wordGeometry = new TextGeometry(words.word, { font, size: 0.2, depth: 0.045, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.007, bevelSegments: 4 });
  const wordWidth = Math.min(0.8, 0.22 + words.word.length * 0.13);
  const wordSize = fitTo(wordGeometry, wordWidth), wordHeight = wordSize.height;
  frontUV(wordGeometry, 3.2);
  const word = new THREE.Mesh(wordGeometry, glitterMaterial);
  word.rotation.z = 0.1; word.castShadow = true;
  group.add(word);
  // The heart: smooth and full, its edges softly rounded.
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.5);
  heartShape.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.5, 0.18);
  heartShape.bezierCurveTo(-0.46, 0.46, -0.12, 0.55, 0, 0.28);
  heartShape.bezierCurveTo(0.12, 0.55, 0.46, 0.46, 0.5, 0.18);
  heartShape.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
  const heartGeometry = new THREE.ExtrudeGeometry(heartShape, { depth: 0.12, curveSegments: 48, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 8 });
  const heartWidth = 0.5;
  const heartSize = fitTo(heartGeometry, heartWidth);
  frontUV(heartGeometry, 3.2);
  heartGeometry.computeVertexNormals();
  const heart = new THREE.Mesh(heartGeometry, glitterMaterial);
  heart.rotation.z = -0.15; heart.castShadow = true;
  group.add(heart);
  const pickMaterial = new THREE.MeshStandardMaterial({ color: "#d9b46a", roughness: 0.3, metalness: 0.75 });
  const sticks = [0, 1].map(() => { const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 12), pickMaterial); stick.castShadow = true; group.add(stick); return stick; });
  /**
   * Stands the toppers beside the lowest row of photos (or above the flowers), never over a photo or a flower. Each
   * pick is glued to the back of its topper, from its middle, and runs down into the tissue.
   */
  const placeToppers = (halfRow: number, y: number) => {
    word.position.set(-(halfRow + wordWidth / 2 + 0.06), y, 0.05);
    heart.position.set(halfRow + heartWidth / 2 + 0.06, y, 0.05);
    ([[word, wordSize], [heart, heartSize]] as const).forEach(([topper, size], i) => {
      const from = new THREE.Vector3(topper.position.x, topper.position.y, topper.position.z - size.depth / 2 - 0.012);
      const to = new THREE.Vector3(topper.position.x * 0.55, FILL - 0.25, -0.2);
      const stick = sticks[i];
      stick.position.copy(from).add(to).multiplyScalar(0.5);
      stick.scale.set(1, from.distanceTo(to), 1);
      stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
      stick.userData.pick = { from: from.clone(), to: to.clone(), topper };
    });
  };

  // Without photos: the toppers stand just above the flowers, and the cones rise clear of them all.
  const restingY = frontTop + Math.max(wordHeight, heartWidth) / 2 + 0.08;
  const restingAbove = restingY + Math.max(wordHeight, heartWidth) / 2 + 0.4;
  placeToppers(0.45, restingY);
  buildCones(restingAbove);

  /* ---------- The sender's photos, in the rows ---------- */
  const lift = -BASE + FLOAT;
  const memories = (photos: ShownPhoto[]): CollageScene => {
    // Above the flowers, below the flowers in the cones' mouths, with gaps between every print.
    const layout = photoSlots(photos.length, frontTop + 0.08);
    const collage = createCollage(photos, "tucked", { slots: layout.slots, seed: photos.length });
    group.add(collage.object);
    placeToppers(layout.lowHalf, layout.lowY);
    buildCones(layout.top + 0.45);
    return {
      ...collage,
      frame: { top: coneTop + lift, minX: -fanHalf, maxX: fanHalf, front: 0.7 },
      dispose() {
        collage.object.removeFromParent(); collage.dispose();
        placeToppers(0.45, restingY);
        buildCones(restingAbove);
      },
    };
  };

  const height = coneTop - BASE;
  return {
    group, base: BASE, floats: true, pedestal: true,
    view: { above: FLOAT + height * 0.5, distance: 11.5, elevation: 1.1, radius: Math.max(1.6, fanHalf + 0.1) },
    frame: { top: coneTop + lift, minX: -fanHalf, maxX: fanHalf, front: 0.7 },
    blooms: [...blooms, ...coneFlowers.children], accent: accent!, spots: [], top: new THREE.Vector3(0, coneTop, 0),
    memories,
  };
}
