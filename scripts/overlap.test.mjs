// Nothing in the crafted styles overlaps: no two flowers touch, no two cones touch, no photo covers another (seen
// from the front), and the glitter toppers never sit over a photo. Checked for many flower and photo counts.
import "./support/three-in-node.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const THREE = await import("three");
const { buildArrangement, createKit } = await import("@/components/three/arrangements");
const { flowerSpec } = await import("@/lib/flower-spec");
const { createCollage } = await import("@/components/three/collage");

const photos = n => Array.from({ length: n }, (_, i) => ({ url: `x${i}.jpg`, full: `x${i}.jpg`, ratio: 1, caption: i % 2 ? "Us" : "" }));

/**
 * Every flower head in the arrangement with its room: the cluster of spheres it settled as. Checked against the
 * head's real geometry (every vertex lies inside one of them), so rooms that don't overlap mean flowers that don't touch.
 */
function heads(group, problems, label) {
  group.updateMatrixWorld(true);
  const found = [];
  const v = new THREE.Vector3();
  group.traverse(o => {
    if (!o.userData.kind || !o.userData.room) return;
    let shown = true;
    for (let p = o; p; p = p.parent) if (!p.visible) shown = false;
    if (!shown) return;
    // The spheres are in the head's parent's space (a box is tilted toward the viewer): measured in the same space here.
    const toWorld = o.parent.matrixWorld;
    const balls = o.userData.room.balls.map(b => ({ c: b.c.clone().applyMatrix4(toWorld), r: b.r }));
    let worst = 0;
    o.traverse(m => {
      const position = m.isMesh ? m.geometry.getAttribute("position") : null;
      if (!position) return;
      for (let i = 0; i < position.count; i += 3) {
        v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
        worst = Math.max(worst, Math.min(...balls.map(b => v.distanceTo(b.c) - b.r)));
      }
    });
    if (worst > 0.004) problems.push(`${label}: a ${o.userData.kind} pokes ${worst.toFixed(3)} out of its room`);
    const center = balls.reduce((a, b) => a.add(b.c), new THREE.Vector3()).divideScalar(balls.length);
    found.push({ balls, center, kind: o.userData.kind });
  });
  return found;
}

/** In a box, every flower (and its stem's visible part) rests on the bed or above it, never inside the box's top. */
function onTheBed(group, problems, label) {
  const bed = group.userData.bed;
  if (bed === undefined) return;
  group.traverse(o => {
    if (!o.userData.kind || !o.userData.room) return;
    // (Its stem goes into the bed, as it should: only the flower itself must stay above it.)
    const low = Math.min(...o.userData.room.balls.filter(b => !b.stem).map(b => b.c.y - b.r));
    if (low < bed - 0.006) problems.push(`${label}: a ${o.userData.kind} sinks ${(bed - low).toFixed(3)} into the box`);
  });
}

function flowersApart(list, problems, label) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    let deepest = 0;
    for (const a of list[i].balls) for (const b of list[j].balls) deepest = Math.max(deepest, a.r + b.r - a.c.distanceTo(b.c));
    if (deepest > 0.002) problems.push(`${label}: two flowers overlap (${deepest.toFixed(3)})`);
  }
}

/** No flower passes through a cone's paper (other than resting in its own cone's mouth). */
function flowersClearOfCones(group, list, problems, label) {
  const cones = [];
  group.traverse(o => { if (o.userData.cone) cones.push(o.userData.cone); });
  const p = new THREE.Vector3();
  for (const f of list) {
    const own = cones.reduce((best, c) => {
      const d = c.base.clone().addScaledVector(c.dir, c.length).distanceTo(f.center);
      return d < best.d ? { c, d } : best;
    }, { c: null, d: Infinity }).c;
    for (const c of cones) {
      if (c === own) continue;
      for (let t = 0; t <= 1.0001; t += 0.02) {
        p.copy(c.base).addScaledVector(c.dir, c.length * t);
        if (p.y < -0.9) continue; // inside the sleeve, under the tissue
        const r = c.r0 + (c.r1 - c.r0) * t;
        for (const b of f.balls) if (b.c.distanceTo(p) < b.r + r - 0.004) { problems.push(`${label}: a ${f.kind} passes through a cone`); return; }
      }
    }
  }
}

/** Every flower stands on a stem that goes into the filling (or down its cone): nothing floats. */
function stemsHoldFlowers(group, list, problems, label) {
  const stems = [];
  group.traverse(o => { if (o.userData.stemOf) stems.push(o.userData.stemOf); });
  const heads = [];
  group.traverse(o => { if (o.userData.kind && o.userData.room) heads.push(o); });
  for (const head of heads) {
    const stem = stems.find(s => s.head === head);
    if (!stem) { problems.push(`${label}: a ${head.userData.kind} has no stem`); continue; }
    // The stem starts at the flower (its base is within the flower's room) and ends below where it shows.
    const balls = head.userData.room.balls;
    if (!balls.some(b => b.c.distanceTo(stem.from) <= b.r + 0.03)) problems.push(`${label}: a ${head.userData.kind}'s stem doesn't reach it`);
    if (stem.to.y > stem.from.y - 0.05) problems.push(`${label}: a ${head.userData.kind}'s stem doesn't go down into anything`);
  }
}

/** The baby's breath never passes through a flower or a stem. */
function sprigsClear(group, list, problems, label) {
  group.traverse(o => {
    // (Stored in the sprigs' own space: a box is tilted toward the viewer, so they're measured in the same space here.)
    for (const s of o.userData.sprigBalls ?? []) {
      const c = s.c.clone().applyMatrix4(o.matrixWorld);
      for (const f of list) for (const b of f.balls)
        if (c.distanceTo(b.c) < s.r + b.r - 0.002) { problems.push(`${label}: baby's breath passes through a ${f.kind}`); return; }
    }
  });
}

/** Every topper is held: its pick starts right at the topper (glued to its back) and goes down into the tissue. */
function picksHold(group, problems, label) {
  group.updateMatrixWorld(true);
  group.traverse(o => {
    const pick = o.userData.pick;
    if (!pick) return;
    const box = new THREE.Box3().setFromObject(pick.topper);
    if (box.distanceToPoint(pick.from) > 0.02) problems.push(`${label}: a topper's pick doesn't touch it`);
    if (pick.to.y > -0.9) problems.push(`${label}: a topper's pick doesn't go into the bouquet`);
  });
}

/**
 * The photo bouquet's folded paper cones are real paper: no cone's paper (every vertex of its mesh) passes into
 * another cone, either way round.
 */
function papersApart(group, problems, label) {
  const fans = [];
  group.traverse(o => { if (o.userData.cones) fans.push(o.userData.cones); });
  const v = new THREE.Vector3();
  for (const cones of fans) for (let i = 0; i < cones.length; i++) for (let j = 0; j < cones.length; j++) {
    if (i === j) continue;
    const a = cones[i], b = cones[j], p = a.shape.geometry.getAttribute("position");
    for (let k = 0; k < p.count; k += 2) {
      v.fromBufferAttribute(p, k).applyMatrix4(a.turn).add(a.at).sub(b.at).applyMatrix4(b.back);
      if (b.shape.contains(v)) { problems.push(`${label}: paper cones ${i + 1} and ${j + 1} pass through each other`); break; }
    }
  }
}

function conesApart(group, problems, label) {
  const cones = [];
  group.traverse(o => { if (o.userData.cone) cones.push(o.userData.cone); });
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < cones.length; i++) for (let j = i + 1; j < cones.length; j++) {
    const a = cones[i], b = cones[j];
    let worst = Infinity;
    for (let s = 0; s <= 24; s++) for (let t = 0; t <= 24; t++) {
      p.copy(a.base).addScaledVector(a.dir, (a.length * s) / 24); q.copy(b.base).addScaledVector(b.dir, (b.length * t) / 24);
      if (p.y < -0.88 || q.y < -0.88) continue; // inside the sleeve, out of sight
      const ra = a.r0 + (a.r1 - a.r0) * (s / 24), rb = b.r0 + (b.r1 - b.r0) * (t / 24);
      worst = Math.min(worst, p.distanceTo(q) - ra - rb);
    }
    if (worst < 0) problems.push(`${label}: cones ${i + 1} and ${j + 1} overlap`);
  }
}

/** Each photo's outline as seen from the front (its four corners on the picture plane). */
function photoOutlines(object) {
  object.updateMatrixWorld(true);
  const out = [];
  object.traverse(o => {
    if (!o.isMesh || o.userData.photo === undefined || o.geometry.type !== "BoxGeometry") return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    out.push([[b.min.x, b.min.y], [b.max.x, b.min.y], [b.max.x, b.max.y], [b.min.x, b.max.y]].map(([x, y]) => {
      const w = new THREE.Vector3(x, y, 0).applyMatrix4(o.matrixWorld);
      return [w.x, w.y];
    }));
  });
  return out;
}
/** Whether two convex outlines overlap by more than a hair (separating axis test). */
function overlap2d(a, b) {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length], nx = y1 - y2, ny = x2 - x1;
    const pa = a.map(([x, y]) => x * nx + y * ny), pb = b.map(([x, y]) => x * nx + y * ny);
    const len = Math.hypot(nx, ny);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) < 0.002 * len) return false;
  }
  return true;
}
function photosApart(outlines, problems, label) {
  for (let i = 0; i < outlines.length; i++) for (let j = i + 1; j < outlines.length; j++)
    if (overlap2d(outlines[i], outlines[j])) problems.push(`${label}: photos ${i + 1} and ${j + 1} overlap`);
}

test("crafted styles: no flower, cone, photo or topper overlaps another", () => {
  const problems = [];
  const kit = createKit();
  const styles = [
    ["photo bouquet", "A photo bouquet with red roses", [1, 2, 3, 5, 7, 9]],
    ["cone bouquet", "A paper cone bouquet of pink tulips and peonies", [1, 4, 6, 9, 15]],
    ["cone cup", "A cup of paper cones with pink roses", [1, 4, 9]],
    ["hat box", "Red roses in a black hat box", [7, 12, 19, 28, 37]],
    ["heart box", "A heart box of pink and red roses", [9, 16, 24, 32, 40]],
    ["sunflower box", "Sunflowers and daisies in a flower box", [7, 19]],
    // The Christmas gift boxes, each opening a different shape (square, tall, round, wide, six-sided).
    ["snowflake gift", "A snowflake christmas gift of red roses", [2, 5, 9, 16]],
    ["tartan tower", "A tartan tower of pink peonies and tulips", [2, 5, 9]],
    ["candy stripe hat box", "A candy stripe hat box of white roses and carnations", [3, 7, 14]],
    ["starry night gift", "A starry night gift of sunflowers and daisies", [4, 11, 20]],
    ["kraft gift", "A kraft and pine christmas gift of red tulips and lilies", [5, 10]],
    ["knit gift", "A nordic knit gift of pink roses", [9, 18]],
    ["ornament gift", "An ornament hexagon of lavender roses and hydrangeas", [3, 9, 15]],
  ];
  for (const [name, prompt, counts] of styles) for (const count of counts) {
    const spec = { ...flowerSpec(prompt), count };
    const a = buildArrangement(spec, kit, false);
    a.bloom?.settle(); // a Christmas box is checked open, its flowers risen out of it
    const label = `${name} with ${count}`;
    const found = heads(a.group, problems, label);
    flowersApart(found, problems, label);
    stemsHoldFlowers(a.group, found, problems, label);
    sprigsClear(a.group, found, problems, label);
    onTheBed(a.group, problems, label);
    picksHold(a.group, problems, label);
    flowersClearOfCones(a.group, found, problems, label);
    conesApart(a.group, problems, label);
    papersApart(a.group, problems, label);
    if (!a.memories) continue;
    for (const n of [1, 3, 6, 10, 13, 24]) {
      const collage = a.memories(photos(n), false);
      collage.update(99, 0);
      const withPhotos = `${label} and ${n} photos`;
      const settled = heads(a.group, problems, withPhotos);
      flowersApart(settled, problems, withPhotos);
      stemsHoldFlowers(a.group, settled, problems, withPhotos);
      sprigsClear(a.group, settled, problems, withPhotos);
      flowersClearOfCones(a.group, settled, problems, withPhotos);
      conesApart(a.group, problems, withPhotos);
      papersApart(a.group, problems, withPhotos);
      const outlines = photoOutlines(collage.object);
      assert.equal(outlines.length, n, `${withPhotos}: every photo is there`);
      photosApart(outlines, problems, withPhotos);
      // The toppers stand beside the photos, never over one.
      a.group.updateMatrixWorld(true);
      a.group.traverse(o => {
        if (!o.isMesh || !(o.geometry.type === "PlaneGeometry" && o.material.alphaTest) && o.geometry.type !== "ExtrudeGeometry") return;
        const box = new THREE.Box3().setFromObject(o);
        const outline = [[box.min.x, box.min.y], [box.max.x, box.min.y], [box.max.x, box.max.y], [box.min.x, box.max.y]];
        outlines.forEach((p, i) => { if (overlap2d(outline, p)) problems.push(`${withPhotos}: a topper covers photo ${i + 1}`); });
      });
      collage.dispose();
    }
  }
  assert.deepEqual(problems.slice(0, 20), []);
});

test("photo layouts with the flowers: no photo covers another, seen from the front", () => {
  const problems = [];
  const around = { top: 2.4, left: -1.1, right: 1.1, front: 0.6 };
  for (const layout of ["tucked", "halo"]) for (const narrow of [false, true]) for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 16, 20, 24]) {
    const collage = createCollage(photos(n), layout, { seed: n, narrow, around });
    collage.update(99, 0); // fully arrived, before any sway
    photosApart(photoOutlines(collage.object), problems, `${layout}${narrow ? " (narrow)" : ""} with ${n}`);
    collage.dispose();
  }
  assert.deepEqual(problems.slice(0, 20), []);
});
