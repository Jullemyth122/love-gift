// Flower boxes: blooms packed tight in a luxury box, the way florists sell them. A round hat box with a printed line,
// a satin band and a bow, its lid leaning behind; or a heart-shaped box with a bow at its point and a heart lid standing
// behind. The box is tilted toward the viewer so the dome of flowers on top reads, and floats like the bouquet.
// Built standing on y = 0, facing +z, centered on x = 0.
import * as THREE from "three";
import type { FlowerSpec, Tone } from "@/lib/flower-spec";
import { flower, picker, satinBow, type Arrangement, type Kit } from "./arrangements";
import { canvasTexture, wordsFor } from "./photo-bouquet";
import { baseOf, ballsOf, body, dropOf, headShape, settle, type Body } from "./packing";
import { sprigs } from "./filler";
import { headScale } from "./heads";
import { random } from "./flora";

/** The heart's outline (the same curve as the little 3D hearts), about 1.1 wide and 1.05 tall before sizing. */
function heartShape(size: number) {
  const shape = new THREE.Shape();
  const p = (x: number, y: number) => [x * size, y * size] as const;
  shape.moveTo(...p(0, -0.5));
  shape.bezierCurveTo(...p(-0.15, -0.32), ...p(-0.55, -0.12), ...p(-0.5, 0.18));
  shape.bezierCurveTo(...p(-0.46, 0.46), ...p(-0.12, 0.55), ...p(0, 0.28));
  shape.bezierCurveTo(...p(0.12, 0.55), ...p(0.46, 0.46), ...p(0.5, 0.18));
  shape.bezierCurveTo(...p(0.55, -0.12), ...p(0.15, -0.32), ...p(0, -0.5));
  return shape;
}

function inside(point: THREE.Vector2, polygon: THREE.Vector2[]) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
/** How far a point is from the outline (for keeping heads inside the rim). */
function edgeDistance(point: THREE.Vector2, polygon: THREE.Vector2[]) {
  let best = Infinity;
  const ab = new THREE.Vector2(), ap = new THREE.Vector2();
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    ab.subVectors(b, a); ap.subVectors(point, a);
    const t = THREE.MathUtils.clamp(ap.dot(ab) / Math.max(1e-9, ab.lengthSq()), 0, 1);
    best = Math.min(best, ap.sub(ab.multiplyScalar(t)).length());
  }
  return best;
}

/**
 * Packs `spec.count` flowers into a box's opening (`outline`, in its top plane: x right, y toward the back), resting
 * on a bed at height `BED`: starting large and shrinking until all fit, then settled like real heads, pressing
 * against each other and the walls into a gentle dome, none passing through another. Stems go down into the bed, and
 * baby's breath fills the gaps. Used by the flower boxes and the Christmas gift boxes.
 */
/**
 * `filler`: how many sprigs of baby's breath; `lean`: which way (and how far) every head tips, toward a viewer; `dome`:
 * how much higher the middle heads rise than those at the rim. Returns the room each head settled in, too, so more
 * can be tucked in round them.
 */
export function packFlowers(group: THREE.Group, spec: FlowerSpec, kit: Kit, outline: THREE.Vector2[], BED: number, rnd: () => number, pick: ReturnType<typeof picker>, filler = 70, lean?: THREE.Vector3, dome = 0.05) {
  const blooms: THREE.Object3D[] = [];
  let accent: Tone | undefined;
  // A gentle dome of flowers on top.
  const n = spec.count;
  let area = 0;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) area += outline[j].x * outline[i].y - outline[i].x * outline[j].y;
  area = Math.abs(area) / 2;
  // Each head's size, so `n` of them fill the top (hexagonal packing): starting large and shrinking, the first size
  // where all `n` fit is the biggest. They start there, a touch bigger still, and settle like real heads: pressing
  // against each other and the box's walls, the crowded ones lifted a little into a natural dome. None pass through.
  let r = Math.sqrt((0.9 * area) / (n * Math.PI)) * 1.6;
  let spots: THREE.Vector2[] = [];
  for (let tries = 0; tries < 60; tries++, r *= 0.97) {
    const step = r * 2, rowStep = step * Math.sqrt(3) / 2;
    const found: THREE.Vector2[] = [];
    for (let row = -12; row <= 12; row++) for (let col = -12; col <= 12; col++) {
      const p = new THREE.Vector2(col * step + (row % 2 ? step / 2 : 0), row * rowStep);
      if (inside(p, outline) && edgeDistance(p, outline) > r) found.push(p);
    }
    if (found.length >= n) { spots = found.sort((a, b) => a.length() - b.length()).slice(0, n); break; }
  }
  const reach = Math.max(...outline.map(v => v.length()));
  // Bigger than their spots: they press together edge to edge (one layer, flush at the rim, like a florist's box).
  const size = r * 1.2;
  // The bed they're set into, just inside the rim: every head rests on it, its stem going in.
  group.userData.bed = BED;
  const bed = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline)), new THREE.MeshStandardMaterial({ color: "#1d2a16", roughness: 1 }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = BED;
  group.add(bed);
  // Every kind in its natural proportion to a rose: a rose spreads `size` sideways, a tulip stays slim.
  const roseReach = headShape(flower(kit, "rose", pick(0).tone, 1), "rose::1").reach;
  const bodies: Body[] = spots.map((p, i) => {
    const { kind, tone, form } = pick(i);
    accent ??= tone;
    const d = p.length() / reach, variant = kind === "rose" ? (rnd() < 0.75 ? 1 : 0) : 0, key = `${kind}:${form ?? ""}:${variant}`;
    const head = flower(kit, kind, tone, variant, form);
    group.add(head); blooms.push(head);
    const scale = (size / roseReach) * (headScale[kind] / headScale.rose) * (0.92 + rnd() * 0.16);
    const shape = headShape(head, key), wall = shape.reach * scale;
    // How far its lowest petal hangs below its center as it's actually turned (measured once it's made, below).
    let lift = (shape.center.y - shape.low.y) * scale;
    /** Inside the walls (with room for its petals), resting on the bed: one flush layer, never lifted onto its stem. */
    const keep = (q: THREE.Vector3) => {
      const flat = new THREE.Vector2(q.x, -q.z);
      if (!inside(flat, outline) || edgeDistance(flat, outline) < wall) {
        let lo = 0, hi = 1;
        for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2, f = flat.clone().multiplyScalar(mid); if (inside(f, outline) && edgeDistance(f, outline) >= wall) lo = mid; else hi = mid; }
        flat.multiplyScalar(lo); q.x = flat.x; q.z = -flat.y;
      }
      q.y = THREE.MathUtils.clamp(q.y, BED + lift + 0.005, BED + lift + 0.05 + dome * (1 - (Math.hypot(q.x, q.z) / reach) ** 2));
    };
    const rest = new THREE.Vector3(p.x, BED + lift + 0.01 + dome * (1 - d * d), -p.y);
    const start = rest.clone().add(new THREE.Vector3((rnd() - 0.5) * r * 0.5, rnd() * 0.1, (rnd() - 0.5) * r * 0.5));
    const dir = new THREE.Vector3(p.x * 0.25 + (rnd() - 0.5) * 0.25, 1, -p.y * 0.25 + (rnd() - 0.5) * 0.25);
    if (lean) dir.add(lean);
    // Its stem goes straight down into the bed; the bit above the bed shows (and collides).
    const into = (b: Body) => new THREE.Vector3(b.at.x, BED - 0.25, b.at.z);
    const shows = (b: Body) => { const base = baseOf(b); return (base.y - BED) / Math.max(1e-6, base.y - into(b).y); };
    const b = body(head, key, scale, dir, rnd() * Math.PI * 2, start, rest, keep, { into, radius: 0.016, shows });
    lift = dropOf(b) + 0.004;
    b.rest.y = BED + lift + 0.01 + dome * (1 - d * d);
    keep(b.at);
    return b;
  });
  settle(bodies);
  for (const b of bodies) {
    const from = baseOf(b), to = b.stem!.into(b), length = from.distanceTo(to);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, length, 7, 1).translate(0, -length / 2, 0), kit.stem);
    stem.position.copy(from);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    stem.userData.stemOf = { head: b.head, from: from.clone(), to: to.clone() };
    group.add(stem);
  }
  // Baby's breath sprigs set into the bed between the heads, as florists fill a box.
  const bases: THREE.Vector3[] = [];
  for (let tries = 0; tries < 400 && bases.length < filler; tries++) {
    const flat = new THREE.Vector2((rnd() * 2 - 1) * reach, (rnd() * 2 - 1) * reach);
    if (inside(flat, outline) && edgeDistance(flat, outline) > 0.06) bases.push(new THREE.Vector3(flat.x, BED, -flat.y));
  }
  // (Kept inside the walls: the walls count as blocked, sampled round the rim.)
  const walls = outline.map(v => ({ c: new THREE.Vector3(v.x, BED + 0.15, -v.y), r: 0.05 }));
  group.add(sprigs(kit, rnd, bases, [...bodies.flatMap(ballsOf), ...walls], [0.08, 0.2], 0.25));

  return { blooms, accent: accent!, reach, rooms: bodies.flatMap(ballsOf) };
}

export function flowerBox(spec: FlowerSpec, kit: Kit, shape: "round" | "heart"): Arrangement {
  const group = new THREE.Group(), box = new THREE.Group(), rnd = random(spec.seed), pick = picker(spec);
  group.add(box);
  const words = wordsFor[spec.mood] ?? wordsFor.passion;
  const H = shape === "round" ? 0.95 : 0.7;
  // The box's own color: as asked, or black for a passionate red, else a soft blush card.
  const paperHex = spec.wrap?.hex ?? (spec.mood === "passion" ? "#1f1d22" : "#f2dfe1");
  const dark = new THREE.Color(paperHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
  const trim = dark ? "#d9b46a" : "#b98a4a";
  const coated = new THREE.MeshPhysicalMaterial({ color: paperHex, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
  const goldTrim = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.3, metalness: 0.8 });
  const satin = spec.ribbon ? kit.satinOf(spec.ribbon.hex, spec.ribbon.metallic) : kit.satinOf(dark ? "#e9dcc4" : "#b4203a", false);

  // The outline the flowers pack into, in the box's top plane (x right, y toward the back).
  let outline: THREE.Vector2[];
  if (shape === "round") {
    const R = 0.95;
    outline = Array.from({ length: 64 }, (_, k) => new THREE.Vector2(Math.cos((k / 64) * Math.PI * 2) * R, Math.sin((k / 64) * Math.PI * 2) * R));
    // A printed line round the front of the box: the middle of the texture wraps to the front.
    const label = canvasTexture(2048, 512, g => {
      g.fillStyle = paperHex; g.fillRect(0, 0, 2048, 512);
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = trim; g.font = 'italic 400 120px Georgia, "Times New Roman", serif';
      g.fillText(`${words.line} ${words.big.toLowerCase()}`, 1024, 300, 900);
      g.fillRect(0, 36, 2048, 10); g.fillRect(0, 466, 2048, 10);
    });
    const side = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, H, 80, 1, true, Math.PI, Math.PI * 2),
      new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide }));
    side.position.y = H / 2; side.castShadow = true; side.receiveShadow = true;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(R + 0.05, 64), coated);
    bottom.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.022, 10, 96), goldTrim);
    rim.rotation.x = Math.PI / 2; rim.position.y = H;
    box.add(side, bottom, rim);
    // A satin band round the box, the bow at the front.
    const band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.062, R + 0.062, 0.13, 80, 1, true), satin);
    band.position.y = H * 0.42; box.add(band);
    const bow = satinBow(kit, satin);
    bow.position.set(0, H * 0.42, R + 0.1); bow.scale.setScalar(1.3); box.add(bow);
    // The lid, leaning against the back.
    const lid = new THREE.Group();
    const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.09, R + 0.09, 0.2, 80), coated);
    const lidRim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.09, 0.02, 8, 96), goldTrim);
    lidRim.rotation.x = Math.PI / 2; lidRim.position.y = -0.1;
    lid.add(lidTop, lidRim);
    lid.rotation.x = -(Math.PI / 2 - 0.32);
    lid.position.set(0.18, (R + 0.09) * Math.cos(0.32), -R - 0.22 - (R + 0.09) * Math.sin(0.32));
    lid.traverse(o => { o.castShadow = true; });
    box.add(lid);
  } else {
    const size = 2.0;
    const heart = heartShape(size);
    // The shape's y runs toward the back once the box stands up.
    outline = heart.getPoints(48).map(v => new THREE.Vector2(v.x, v.y));
    const walls = new THREE.ExtrudeGeometry(heart, { depth: H, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24 });
    walls.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(walls, coated);
    body.castShadow = true; body.receiveShadow = true;
    box.add(body);
    const rimLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline.map(v => new THREE.Vector3(v.x, H + 0.02, -v.y)), true), 160, 0.02, 6, true), goldTrim);
    box.add(rimLine);
    // A bow at the point of the heart.
    const tip = outline.reduce((a, b) => (b.y < a.y ? b : a));
    const bow = satinBow(kit, satin);
    bow.position.set(0, H * 0.55, -tip.y + 0.1); bow.scale.setScalar(1.3); box.add(bow);
    // The lid, a heart standing behind, leaning back.
    const lidGeometry = new THREE.ExtrudeGeometry(heartShape(size * 1.04), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24 });
    const lid = new THREE.Mesh(lidGeometry, coated);
    lid.rotation.x = -0.3;
    lid.position.set(0, size * 0.52, -size * 0.55);
    lid.castShadow = true;
    box.add(lid);
  }

  // The bed: the round box is open, so it lies just inside the rim; the heart box is solid, so on its top under the gold rim.
  const { blooms, accent, reach } = packFlowers(group, spec, kit, outline, shape === "round" ? H - 0.04 : H + 0.025, rnd, pick);

  // Tilted toward the viewer, so the top of flowers shows.
  group.rotation.x = 0.42;
  // Its lowest point once tilted, so the world stands it right on (or just above) the floor.
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  const top = bounds.max.y;
  return {
    group, base: bounds.min.y, floats: true, pedestal: true,
    view: { above: 0.35 + (top - bounds.min.y) * 0.45, distance: 8.6, elevation: 1.2, radius: reach + 0.45 },
    blooms, accent, spots: [], top: new THREE.Vector3(0, top, 0),
  };
}
