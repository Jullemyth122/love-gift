// The snowman, built and played in Node: nothing he holds ever goes into his snowballs or his head, whatever he's doing
// or feeling, for stems and bouquets of every kind; and he never shakes: every frame is worked out from that moment
// alone (the same moment always looks the same, whatever came before), and what he holds moves smoothly from one frame
// to the next, never jumping.
import "./support/three-in-node.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const THREE = await import("three");
const { snowmanCast } = await import("@/components/three/snowman");
const { createKit, heldFlower, carriedBouquet } = await import("@/components/three/arrangements");
const { flowerSpec } = await import("@/lib/flower-spec");
const { snowmanMoves, feelings } = await import("@/lib/lexicon");

const kit = createKit();
const ACTIONS = ["spin", "dance", "wave", "jump", ...snowmanMoves];

/** Points over what he holds (world space), a few hundred at most. */
function pointsOf(thing) {
  thing.updateMatrixWorld(true);
  const out = [], v = new THREE.Vector3();
  thing.traverseVisible(o => {
    const position = o.isMesh ? o.geometry.attributes.position : null;
    if (!position) return;
    const step = Math.max(1, Math.floor(position.count / 60));
    for (let i = 0; i < position.count; i += step) out.push(v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).clone());
  });
  return out;
}
/** How far the deepest of `points` is inside any of his snowballs (0 when none is), in scene units. */
function deepest(cast, points) {
  let worst = 0;
  for (const ball of cast.object.userData.solids) {
    ball.updateMatrixWorld(true);
    const toBall = ball.matrixWorld.clone().invert(), scale = ball.getWorldScale(new THREE.Vector3()), r = ball.userData.radius * 0.97;
    for (const p of points) {
      const q = p.clone().applyMatrix4(toBall), d = r - q.length();
      if (d > 0) worst = Math.max(worst, d * Math.min(scale.x, scale.y, scale.z));
    }
  }
  return worst;
}
/** A snowman holding what `prompt` gives him, doing `moves`. */
function cast(prompt, moves) {
  const spec = flowerSpec(prompt);
  const bunch = spec.carry === "bunch" ? carriedBouquet(spec, kit) : null;
  return snowmanCast({ flower: bunch ? null : heldFlower(spec, kit), bunch, moves }, undefined, true);
}
/** Every few frames of a cast's first `seconds`, from its first moment. */
function play(c, seconds, each) {
  for (let t = 0; t <= seconds; t += 0.12) { c.update(t); each(t); }
}

const HELD = ["A snowman holding a red rose", "A snowman holding a sunflower", "A snowman holding a white lily", "A snowman holding a pink tulip",
  "A snowman holding a daisy", "A snowman with a bouquet of red roses", "A snowman with a bouquet of sunflowers", "A snowman holding seven pink tulips"];

test("nothing he holds goes into his snowballs or his head, in any move or feeling", () => {
  const problems = [];
  for (const prompt of HELD) {
    for (const moves of [[], ...ACTIONS.map(m => [m]), ...feelings.map(f => [f])]) {
      const c = cast(prompt, moves);
      let worst = 0, when = 0;
      play(c, 12, t => { const d = deepest(c, pointsOf(c.object.userData.held)); if (d > worst) { worst = d; when = t; } });
      // (A petal may graze him, as a flower held close does; never more.)
      if (worst > 0.008) problems.push(`"${prompt}" ${moves.join(" ") || "(his own routine)"}: ${worst.toFixed(3)} deep at ${when.toFixed(2)}s`);
    }
  }
  assert.equal(problems.length, 0, `\n${problems.slice(0, 12).join("\n")}`);
});

test("he never shakes: each moment is worked out from itself alone, and what he holds moves smoothly", () => {
  for (const [prompt, moves] of [["A snowman with a bouquet of red roses", []], ["A snowman holding a sunflower", ["sniff", "give", "jump"]], ["A snowman holding a red rose", ["love"]]]) {
    const c = cast(prompt, moves), held = c.object.userData.held, at = new THREE.Vector3(), before = new THREE.Vector3();
    // The same moment looks the same whatever was shown before it.
    c.update(0); c.update(6.3); held.getWorldPosition(at); const first = at.clone();
    c.update(9.1); c.update(2.2); c.update(6.3); held.getWorldPosition(at);
    assert.ok(at.distanceTo(first) < 1e-9, `"${prompt}": the same moment moved by ${at.distanceTo(first)}`);
    // Frame to frame it never jumps: looked at four times as often, every step is about a quarter as big (a jump or a
    // shake would stay as big however finely it's looked at), and it never moves faster than a lively leap.
    const steps = dt => {
      let worst = 0, when = 0;
      c.update(0); held.getWorldPosition(before);
      for (let t = dt; t < 16; t += dt) {
        c.update(t); held.getWorldPosition(at);
        const step = at.distanceTo(before);
        if (step > worst) { worst = step; when = t; }
        before.copy(at);
      }
      return { worst, when };
    };
    const coarse = steps(1 / 60), fine = steps(1 / 240);
    assert.ok(fine.worst < coarse.worst * 0.4, `"${prompt}" ${moves.join(" ")}: a jump of ${fine.worst.toFixed(4)} at ${fine.when.toFixed(3)}s`);
    assert.ok(coarse.worst * 60 < 2.5, `"${prompt}" ${moves.join(" ")}: moving ${(coarse.worst * 60).toFixed(2)} a second at ${coarse.when.toFixed(2)}s`);
  }
});

test("his own shape: three snowballs stacked, standing on the ground, about 0.9 tall with his hat", () => {
  const c = snowmanCast({}, undefined, false);
  c.object.updateMatrixWorld(true);
  // (Himself: not the drift of snow he stands in, which sinks below the ground.)
  const box = new THREE.Box3().setFromObject(c.object.children.find(o => o.children.length && !o.isMesh));
  assert.ok(box.min.y > -0.01 && box.min.y < 0.02, `stands on the ground (${box.min.y.toFixed(3)})`);
  assert.ok(box.max.y > 0.84 && box.max.y < 0.95, `${box.max.y.toFixed(3)} tall`);
  const [base, chest, head] = c.object.userData.solids.map(b => b.getWorldPosition(new THREE.Vector3()));
  assert.ok(base.y < chest.y && chest.y < head.y, "stacked bottom to top");
});
