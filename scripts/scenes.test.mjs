// Every way of describing a gift should grow a scene that makes sense: whatever flowers, colors, numbers, places,
// skies, weather, creatures, robots and wrapping are combined, in whatever order. These tests build thousands of
// combinations and measure them, in words (the prompt reader) and in 3D (the arrangements, with real geometry).
import "./support/three-in-node.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

const { flowerSpec, describeSpec, colorFor, castPlaces, standAside } = await import("@/lib/flower-spec");
const { readConcepts } = await import("@/lib/lexicon");
const { buildArrangement, createKit, disposeArrangement } = await import("@/components/three/arrangements");

/** Lists what went wrong, a few examples each, so a failure says exactly which combination to look at. */
function report(problems) {
  return [...problems].map(([kind, items]) => `${kind} (${items.length}):\n${items.slice(0, 4).map(i => `  - ${i}`).join("\n")}`).join("\n");
}

/* ---------- In 3D ---------- */

const FLOWERS = [["rose", "roses"], ["camellia", "camellias"], ["gardenia", "gardenias"], ["lisianthus", "lisianthus"], ["peony", "peonies"],
  ["carnation", "carnations"], ["ranunculus", "ranunculus"], ["dahlia", "dahlias"], ["hydrangea", "hydrangeas"], ["chrysanthemum", "chrysanthemums"],
  ["marigold", "marigolds"], ["tulip", "tulips"], ["poppy", "poppies"], ["crocus", "crocuses"], ["freesia", "freesias"], ["lotus", "lotuses"],
  ["magnolia", "magnolias"], ["sunflower", "sunflowers"], ["daisy", "daisies"], ["wildflowers", "wildflowers"], ["gerbera", "gerberas"],
  ["chamomile", "chamomiles"], ["cosmos", "cosmos"], ["zinnia", "zinnias"], ["aster", "asters"], ["jasmine", "jasmines"], ["cherry blossom", "cherry blossoms"],
  ["forget-me-not", "forget-me-nots"], ["lily", "lilies"], ["orchid", "orchids"], ["iris", "irises"], ["hibiscus", "hibiscus"], ["daffodil", "daffodils"],
  ["amaryllis", "amaryllises"],
  // spikes, clusters, bracts, cups and the Philippine flowers
  ["hyacinth", "hyacinths"], ["snapdragon", "snapdragons"], ["delphinium", "delphiniums"], ["gladiolus", "gladioli"], ["lilac", "lilacs"],
  ["baby's breath", "baby's breath"], ["mimosa", "mimosas"], ["santan", "santan"], ["protea", "proteas"], ["anemone", "anemones"],
  ["waling-waling", "waling-waling"], ["sampaguita", "sampaguita"], ["gumamela", "gumamela"], ["plumeria", "plumerias"],
  ["alstroemeria", "alstroemerias"], ["sweet pea", "sweet peas"], ["bird of paradise", "birds of paradise"], ["black-eyed susan", "black-eyed susans"],
  ["dandelion", "dandelions"]];
const PLACES = ["in a bouquet", "in a glass vase", "on a pond", "beneath a waterfall", "in a meadow", "", "on one branching stem"];
const COUNTS = ["", "a single", "three", "a dozen", "twenty"];

function scenePrompts() {
  const prompts = new Set();
  for (const [one, many] of FLOWERS) for (const place of PLACES) for (const count of COUNTS) prompts.add(`${count} ${count === "a single" ? one : many} ${place}`.trim());
  FLOWERS.forEach(([, a], i) => {
    const [, b] = FLOWERS[(i * 7 + 3) % FLOWERS.length], [, c] = FLOWERS[(i * 11 + 5) % FLOWERS.length];
    for (const place of PLACES) {
      prompts.add(`${a} and ${b} ${place}`.trim());
      prompts.add(`${a}, ${b} and ${c} ${place}`.trim());
      prompts.add(`twenty ${a} and ${b} ${place}`.trim());
      if (place) {
        prompts.add(`${a} ${place} with WALL-E and EVE`);
        prompts.add(`twenty ${a} ${place} with WALL-E and EVE dancing and two frogs`);
        // the snowman stands where they do: alone, beside one of them, or at the end of the row.
        if (i % 3 === 0) prompts.add(`${a} ${place} with a snowman waving`);
        if (i % 3 === 1) prompts.add(`twenty ${a} ${place} with EVE and a snowman dancing and a frog`);
        if (i % 3 === 2) prompts.add(`${a} ${place} with WALL-E, EVE and a snowman`);
      }
    }
  });
  // Every way a bouquet can be dressed: printed papers and films, slim or laid on its side, filled with greenery or
  // eucalyptus, tied with twine or a long ribbon, each flower in two of them, a few, the usual number and many.
  const dresses = ["in pink gingham", "in navy and gold stripes", "in blue polka dot paper", "in frosted paper", "in clear cellophane", "in red plaid",
    "as a slim bouquet", "laid on its side", "lying down in kraft paper", "with eucalyptus", "with just greenery", "tied with twine", "with a long ivory ribbon"];
  FLOWERS.forEach(([, many], i) => {
    const one = dresses[i % dresses.length], two = dresses[(i * 5 + 3) % dresses.length];
    for (const count of ["three", "", "twenty"]) prompts.add(`${count} ${many} ${one} ${two}`.trim());
  });
  return [...prompts];
}

test("every arrangement leaves each bloom, frog and robot its own room", () => {
  const kit = createKit(), problems = new Map(), box = new THREE.Box3(), size = new THREE.Vector3(), center = new THREE.Vector3();
  const flag = (kind, what) => { if (!problems.has(kind)) problems.set(kind, []); problems.get(kind).push(what); };
  const prompts = scenePrompts();
  for (const prompt of prompts) {
    const spec = flowerSpec(prompt);
    let a;
    try { a = buildArrangement(spec, kit, false); } catch (e) { flag("fails to build", `"${prompt}": ${e.message}`); continue; }
    a.group.updateMatrixWorld(true);
    const heads = [];
    a.group.traverse(o => {
      if (!o.userData.kind) return;
      box.setFromObject(o); box.getSize(size); box.getCenter(center);
      if (![center.x, center.y, center.z].every(Number.isFinite)) { flag("a bloom with no position", `"${prompt}"`); return; }
      heads.push({ c: center.clone(), r: Math.max(size.x, size.z) / 2, o });
    });
    // Every flower that grows on a stem is joined to it: running straight down from its base, along the way the head
    // faces, there is stem (or its green receptacle), not just some other stem passing nearby. A flower's own sepals
    // don't count. Floating flowers (on a pond, in a waterfall's pool) have no stem, so are left out.
    if (["bouquet", "vase", "meadow", "single", "spray"].includes(spec.setting)) {
      // Stem surfaces as triangles, filed by where they are, so "is there stem here" measures the real surface, not
      // just its corner points (a long single stem has a ring of points only every 0.08 or so).
      const cell = 0.08, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
      a.group.traverse(o => {
        if (!o.isMesh || (o.material !== kit.stem && o.material !== kit.green && o.material !== kit.part("bark"))) return; // a branch's bark is its stem
        for (let up = o; up; up = up.parent) if (up.userData.kind) return; // part of a flower head
        const flat = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, pos = flat.attributes.position;
        for (let i = 0; i + 2 < pos.count; i += 3) {
          const t = new THREE.Triangle(...[0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(o.matrixWorld)));
          const m = t.getMidpoint(new THREE.Vector3()), k = key(m.x, m.y, m.z);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(t);
        }
        if (flat !== o.geometry) flat.dispose();
      });
      const closest = new THREE.Vector3();
      const near = (p, within) => {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          for (const t of grid.get(key(p.x + dx * cell, p.y + dy * cell, p.z + dz * cell)) ?? []) if (t.closestPointToPoint(p, closest).distanceTo(p) < within) return true;
        }
        return false;
      };
      const base = new THREE.Vector3(), axis = new THREE.Vector3(), quat = new THREE.Quaternion();
      for (const { o } of heads) {
        o.getWorldPosition(base); o.getWorldQuaternion(quat);
        axis.set(0, 1, 0).applyQuaternion(quat);
        if (![0.02, 0.05, 0.08].every(d => near(base.clone().addScaledVector(axis, -d), 0.035))) { flag("a flower not joined to its stem", `"${prompt}" (${spec.setting}, ${o.userData.kind})`); break; }
      }
    }
    // Petals of neighbours may brush (a tight bouquet sits near 0.37); below 0.3 one bloom is buried in another.
    for (let i = 0; i < heads.length; i++) for (let j = i + 1; j < heads.length; j++) {
      const ratio = heads[i].c.distanceTo(heads[j].c) / (heads[i].r + heads[j].r);
      if (ratio < 0.3) { flag("blooms buried in each other", `"${prompt}" (${spec.setting}, ${ratio.toFixed(2)})`); i = heads.length; break; }
    }
    if (heads.some(h => h.c.y < a.base + 0.02)) flag("a bloom under its own ground or water", `"${prompt}"`);
    if (heads.some(h => Math.hypot(h.c.x, h.c.z * 0.4) - h.r * 0.5 > a.view.radius * 1.12)) flag("a bloom outside the camera's frame", `"${prompt}"`);
    // Where WALL-E, EVE and the snowman stand (castPlaces: one in the middle of their stage, two left and right, three in a row).
    const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species);
    const aside = standAside(spec) ?? { x: 0, z: 0 };
    const standing = robots.length && a.stage ? castPlaces(robots).map(p => ({ x: a.stage.x + p.x + aside.x, z: a.stage.z + p.z + aside.z, y: a.stage.y })) : [];
    for (const [who, at, room, tall] of [...a.spots.map(s => ["a frog", s, 0.12, 0.25]), ...standing.map(r => ["a robot", r, 0.3, 0.9])]) {
      if (heads.some(h => Math.hypot(h.c.x - at.x, h.c.z - at.z) < h.r * 0.75 + room && h.c.y - h.r < at.y + tall)) flag(`${who} standing in a flower`, `"${prompt}" (${spec.setting})`);
    }
    a.spots.forEach((s, i) => {
      if (a.spots.some((o, j) => j > i && Math.hypot(o.x - s.x, o.z - s.z) < 0.22)) flag("two frogs in one spot", `"${prompt}"`);
      if (standing.some(r => Math.hypot(r.x - s.x, r.z - s.z) < 0.5)) flag("a frog where a robot stands", `"${prompt}"`);
    });
    if (a.spots.length < 2 && !a.floats) flag("no room for two frogs", `"${prompt}" (${spec.setting})`);
    disposeArrangement(a.group, kit);
  }
  kit.dispose();
  assert.ok(prompts.length > 2000, `${prompts.length} combinations`);
  assert.equal(problems.size, 0, `\n${report(problems)}`);
});

test("a laid-down or florist-shaped bouquet's wrapping paper lies sheet on sheet, never through itself, and gathers inside its ribbon", () => {
  // Rays straight out from the stems, all the way round and up the paper: each meets the sheets in the order they were
  // laid, innermost first. Two sheets passing through each other would swap that order somewhere along their overlap.
  const kit = createKit(), problems = new Map(), ray = new THREE.Raycaster();
  const flag = (kind, what) => { if (!problems.has(kind)) problems.set(kind, []); problems.get(kind).push(what); };
  // (A bouquet laid down, and the florist shapes: the round and slim bouquets keep their own petal-shaped sheets.)
  const prompts = ["red roses laid on its side", "three pink tulips lying down", "twenty sunflowers in yellow gingham laid on its side",
    "white roses in frosted paper lying down", "pink lilies laid on its side", "a dozen roses lying down in kraft paper", "red roses in clear cellophane laid on its side",
    "blue hydrangeas in light blue paper, korean style", "twenty red roses korean style", "three pink tulips in a korean style wrap", "white roses in frosted paper, korean style",
    "orange gerberas in polka dot paper, diamond fold", "white tulips in cream paper, diamond fold", "three peonies diamond fold",
    "red roses in red gingham, a paper cone", "three roses in a paper cone", "twelve lilies in a paper cone",
    "sunflowers in yellow gingham, gathered paper", "five peonies in gathered paper", "twenty roses in crumpled paper"];
  for (const prompt of prompts) {
    const a = buildArrangement(flowerSpec(prompt), kit);
    const sheets = [];
    a.group.traverse(o => { if (o.userData.wrapSheet) sheets.push(new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })).copy(o, false)); });
    // (Measured in the paper's own space, the bouquet as it's built, before it's tipped toward the viewer or laid down.)
    sheets.forEach(m => { m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1); m.userData.wrapOrder = a.group.getObjectByProperty("geometry", m.geometry).userData.wrapOrder; m.updateMatrixWorld(true); });
    assert.ok(sheets.length >= 8, `${prompt}: ${sheets.length} sheets`);
    for (let h = -1.22; h < 0.8; h += 0.06) for (let k = 0; k < 96; k++) {
      const t = (k / 96) * Math.PI * 2;
      ray.set(new THREE.Vector3(0, h, 0), new THREE.Vector3(Math.sin(t), 0, Math.cos(t)));
      const order = ray.intersectObjects(sheets, false).map(x => x.object.userData.wrapOrder);
      // (A sheet can be met twice where its top turns out; only its first meeting counts.)
      const first = order.filter((o, i) => order.indexOf(o) === i);
      if (first.some((o, i) => i > 0 && o < first[i - 1])) { flag("paper sheets passing through each other", `"${prompt}" at height ${h.toFixed(2)}, ${(t * 180 / Math.PI).toFixed(0)}°: ${first.join(",")}`); break; }
    }
    // Under the ribbon's band, every sheet is gathered inside it.
    const p = new THREE.Vector3();
    for (const m of sheets) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        const along = (p.y - (-1.3 + 0.01 - 0.05)) / 0.1;
        if (along < 0 || along > 1) continue;
        if (Math.hypot(p.x, p.z) > 0.118 + (0.15 - 0.118) * along - 0.002) { flag("paper poking through the ribbon", `"${prompt}"`); break; }
      }
    }
    disposeArrangement(a.group, kit);
  }
  kit.dispose();
  assert.equal(problems.size, 0, `
${report(problems)}`);
});

/* ---------- In words ---------- */

test("thousands of mixed prompts each read sensibly, whatever the words and their order", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const flowers = [["rose", "roses"], ["peony", "peonies"], ["tulip", "tulips"], ["lotus", "lotuses"], ["sunflower", "sunflowers"], ["daisy", "daisies"],
    ["lily", "lilies"], ["orchid", "orchids"], ["hydrangea", "hydrangeas"], ["carnation", "carnations"], ["dahlia", "dahlias"], ["cherry blossom", "cherry blossoms"],
    ["forget-me-not", "forget-me-nots"], ["sampaguita", "sampaguita"], ["gumamela", "gumamela"], ["daffodil", "daffodils"], ["gerbera", "gerberas"], ["iris", "irises"],
    ["chrysanthemum", "chrysanthemums"], ["poppy", "poppies"], ["magnolia", "magnolias"], ["camellia", "camellias"], ["wildflowers", "wildflowers"]];
  const colors = { red: "red", crimson: "red", pink: "pink", blush: "pink", white: "white", ivory: "white", lavender: "lavender", purple: "lavender", violet: "lavender",
    blue: "blue", "ocean blue": "blue", navy: "blue", yellow: "yellow", golden: "yellow", orange: "orange", peach: "orange", coral: "orange" };
  const groups = [
    ["", "", "in a bouquet", "in a glass vase", "on a pond", "beneath a waterfall", "in a meadow", "on one branching stem", "on a single stem", "in a mason jar"],
    ["", "", "at sunset", "at dawn", "by moonlight", "under the stars", "at golden hour"],
    ["", "", "in the rain", "in falling snow", "in the mist", "under soft clouds"],
    ["", "", "with fireflies", "with floating hearts", "with falling petals", "with sparkles", "with confetti"],
    ["", "", "", "with a red butterfly", "with three butterflies", "with koi fish", "with a frog", "with two frogs", "with a hummingbird", "with lovebirds", "with a bluebird"],
    ["", "", "", "", "with WALL-E", "with EVE", "with WALL-E and EVE", "with WALL-E and EVE dancing", "with EVE flying", "with shy WALL-E"],
    ["", "", "", "with pink wrapping", "with black wrapping and a gold ribbon", "with kraft paper", "with a navy satin ribbon", "in baby blue wrapping",
      "in pink gingham", "in polka dot paper", "in frosted paper", "in clear cellophane", "in navy and white stripes", "tied with twine", "with a long gold ribbon",
      "laid on its side", "as a slim bouquet", "with eucalyptus", "with just greenery", "korean style", "with a diamond fold", "in a paper cone",
      "in gathered paper", "with the paper to the bottom", "against a pink wall", "on a pastel backdrop"],
    ["", "", "", "with a box of chocolates", "with a teddy bear", "with pink macarons", "with candles", "with a love letter", "with champagne", "with heart balloons",
      "on a wooden table", "by the window", "on a picnic blanket", "at the beach", "on the bed", "with morning dew", "in watercolor", "as an oil painting", "in gouache", "impressionist", "with painterly brushstrokes"],
    ["", "", "", "— I love you", "— I'm sorry", "for my girlfriend", "happy monthsary", "just because"],
  ];
  const ranges = { bouquet: [3, 21], vase: [1, 12], pond: [1, 9], single: [1, 1], spray: [2, 6], waterfall: [1, 9], meadow: [3, 24], moonpond: [1, 1], photobouquet: [3, 21] };
  const problems = new Map();
  const flag = (kind, what) => { if (!problems.has(kind)) problems.set(kind, []); problems.get(kind).push(what); };

  for (let i = 0; i < 6000; i++) {
    const chosen = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(flowers)).filter((f, k, all) => all.findIndex(x => x[0] === f[0]) === k);
    const colored = chosen.map(f => ({ f, color: rnd() < 0.6 ? pick(Object.keys(colors)) : "" }));
    const count = pick(["", "", "a single", "two", "three", "a dozen", "two dozen", "five", "a few", "20"]);
    const phrases = colored.map(({ f, color }, k) => `${k === 0 ? pick(["", "", "deep ", "soft ", "pale ", "bright "]) : ""}${color ? color + " " : ""}${count === "a single" && k === 0 ? f[0] : f[1]}`);
    const lead = `${count ? count + " " : ""}${phrases.length > 1 ? phrases.slice(0, -1).join(", ") + " and " + phrases.at(-1) : phrases[0]}`;
    const rest = groups.map(pick).filter(Boolean);
    if (rnd() < 0.3) rest.sort(() => rnd() - 0.5); // any order after the flowers
    const prompt = [lead, ...rest].join(" ");

    let spec, scene;
    try { spec = flowerSpec(prompt, pick(["Just because", "I love you", "I’m sorry", "Good night"])); scene = describeSpec(spec); }
    catch (e) { flag("fails to read", `"${prompt}": ${e.message}`); continue; }
    const text = [scene.title, scene.scene, ...scene.tags].join(" | ");
    if (/undefined|NaN|null|&\s+&|,\s*,/.test(text) || !scene.title.trim()) flag("broken words in the title or tags", `"${prompt}" → ${text}`);
    if (!spec.bare) for (const m of readConcepts(prompt)) {
      if (m.concept.group === "flower" && !spec.flowers.some(f => f.name[0] === m.concept.name[0])) flag("a flower named but not grown", `"${prompt}"`);
    }
    for (const { f, color } of colored) {
      if (!color || spec.colorful || spec.bare) continue;
      const entry = spec.flowers.find(x => x.name[0] === f[0] || x.name[1] === f[1]);
      if (entry && ![0, 1, 2, 3].some(k => colorFor(spec, entry.kind, k, entry) === colors[color])) flag("a flower lost its own color", `"${prompt}" (${f[0]} should be ${colors[color]})`);
    }
    const [lo, hi] = ranges[spec.setting];
    if (!(spec.count >= lo && spec.count <= hi)) flag("a count out of range", `"${prompt}" (${spec.setting} × ${spec.count})`);
    if ((spec.wrap || spec.ribbon) && !/wrap|paper|ribbon|kraft|bow|gingham|stripes|twine/.test(prompt)) flag("wrapping nobody asked for", `"${prompt}"`);
    if ((spec.pattern || spec.wrapShape || spec.filler || spec.tie || spec.sleeve) && !/gingham|polka|frosted|cellophane|stripes|twine|long|side|slim|eucalyptus|greenery|kraft|korean|diamond|cone|gathered|bottom|table|window|picnic|beach|bed/.test(prompt)) flag("a dress nobody asked for", `"${prompt}"`);
    if (spec.gifts?.length && !/chocolates|teddy|macarons|candles|letter|champagne|balloons/.test(prompt)) flag("a gift nobody asked for", `"${prompt}"`);
    if (spec.surface && !["bouquet", "vase"].includes(spec.setting)) flag("a place for something that can't be set down", `"${prompt}" (${spec.setting})`);
    // The studio wall only comes with a florist style or when asked for, only for a hand-tied bouquet, and only by day in clear weather.
    if (spec.studio && (spec.setting !== "bouquet" || spec.sky !== "day" || spec.weather.length || spec.surface || !(spec.pattern || spec.wrapShape || spec.sleeve || /wall|backdrop/.test(prompt)))) flag("a studio wall where it doesn't belong", `"${prompt}"`);
    if (!spec.studio && !spec.surface && spec.setting === "bouquet" && !spec.bare && spec.sky === "day" && !spec.weather.length && /wall|backdrop/.test(prompt)) flag("a studio wall asked for but missing", `"${prompt}"`);
    const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species);
    if (/WALL-E/.test(prompt) !== robots.includes("WALL-E") || /EVE/.test(prompt) !== robots.includes("EVE")) flag("robots not as named", `"${prompt}"`);
    if (spec.creatures.some(c => c.count < 1 || c.count > 6)) flag("a creature count out of range", `"${prompt}"`);
    if (spec.creatures.some(c => c.kind === "koi") && !["pond", "waterfall"].includes(spec.setting)) flag("koi promised with no water", `"${prompt}"`);
  }
  assert.equal(problems.size, 0, `\n${report(problems)}`);
});

test("small flowers grow in clusters, and every stem is as stout as its own flower", async () => {
  const { flowerHead, stemWeight } = await import("@/components/three/heads");
  // A cherry blossom, jasmine or forget-me-not grows as a flowering branch: blossoms (each with its own dark heart) and
  // buds all along a twig and its side twigs, never one lone flower: a tree's branch in bark, a shrub's on green stems.
  const branch = flowerHead("daisy", 0, 7, "twig"), herb = flowerHead("daisy", 0, 7, "blossom");
  assert.ok(branch.some(p => p.part === "bark") && herb.some(p => p.part === "stem"), "a cherry branch in bark, jasmine on green stems");
  // Every blossom has one dark heart, a 72-sided disc of 216 vertices once merged.
  const blossomsOn = head => head.find(p => p.part === "anther").geometry.attributes.position.count / 216;
  assert.ok(blossomsOn(branch) >= 10, `${blossomsOn(branch)} blossoms on a cherry branch`);
  const twigs = branch.find(p => p.part === "bark").geometry; twigs.computeBoundingBox();
  assert.ok(twigs.boundingBox.max.y > 0.4, "blossoms grow along a real twig, not in a ball at one point");
  // Light enough for phones: a whole flowering branch stays under 45,000 vertices.
  const vertices = branch.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  assert.ok(vertices < 45000, `${vertices} vertices in one branch`);
  for (const prompt of ["cherry blossoms", "plum blossoms", "waxflowers", "bougainvillea", "azaleas", "plumeria"]) assert.equal(flowerSpec(prompt).flowers[0].form, "twig", prompt);
  for (const prompt of ["sampaguita", "forget-me-nots", "jasmine", "violets", "statice"]) assert.equal(flowerSpec(prompt).flowers[0].form, "blossom", prompt);
  for (const prompt of ["roses", "clematis", "sunflowers", "lilies"]) assert.ok(!["blossom", "twig"].includes(flowerSpec(prompt).flowers[0].form), `${prompt} is a big flower`);
  // Delicate flowers stand on slender stems, heavy ones on stout stems.
  const weight = prompt => { const f = flowerSpec(prompt).flowers[0]; return stemWeight(f.kind, f.form); };
  assert.ok(weight("cherry blossoms") < weight("roses") && weight("orchids") < weight("roses") && weight("roses") < weight("sunflowers"));
  const girthOf = prompt => {
    const kit = createKit(), a = buildArrangement(flowerSpec(prompt), kit, false);
    let widest = 0;
    // Stems taper, so measure each one's thickest real ring (its first or last), not a setting.
    a.group.traverse(o => {
      if (!o.isMesh || o.geometry.type !== "TubeGeometry") return;
      const { radialSegments: sides, tubularSegments: rings } = o.geometry.parameters, pos = o.geometry.attributes.position;
      for (const ring of [0, rings]) {
        const at = k => new THREE.Vector3().fromBufferAttribute(pos, ring * (sides + 1) + k);
        const centre = new THREE.Vector3();
        for (let k = 0; k < sides; k++) centre.add(at(k));
        centre.divideScalar(sides);
        widest = Math.max(widest, at(0).distanceTo(centre));
      }
    });
    kit.dispose();
    return widest;
  };
  assert.ok(girthOf("a single cherry blossom") < girthOf("a single rose") * 0.7, "a lone blossom on a rose's stem");
  assert.ok(girthOf("a single rose") < girthOf("a single sunflower"));
});

/* ---------- The surprise box ---------- */

test("the gift box stands closed, opens flat, folds away, and every burst lands and ends", async () => {
  const { giftBox, burstSpray, OPENING, LANDING } = await import("@/components/three/opening");
  const box = giftBox(1.4, { paper: "#f4d3dc", ribbon: "#c9a24a", metallicRibbon: true });
  const bounds = new THREE.Box3(), size = new THREE.Vector3();
  // Only what can be seen: the lid, flown off and shrunk to nothing, is hidden.
  const measure = () => {
    box.object.updateMatrixWorld(true); bounds.makeEmpty();
    box.object.traverseVisible(o => { if (o.isMesh) bounds.expandByObject(o); });
    bounds.getSize(size); return bounds;
  };

  box.pose(null, LANDING + 0.01); // landed, between wiggles
  measure();
  assert.ok(Math.abs(bounds.min.y) < 0.02, `the closed box stands on the floor (bottom at ${bounds.min.y.toFixed(3)})`);
  assert.ok(size.y > box.height && size.y < box.height * 1.6, `closed, it's a box with a lid and bow (${size.y.toFixed(2)} tall)`);

  box.pose(1.2, 5); // open: the lid is gone, the sides lie flat
  measure();
  assert.ok(size.y < box.height * 0.2, `opened, the sides lie flat (${size.y.toFixed(2)} tall)`);
  assert.ok(size.x > box.width * 2, `opened, the sides fall outward (${size.x.toFixed(2)} across)`);

  box.pose(OPENING.end, 6);
  assert.ok(box.object.scale.x < 0.01, "after the opening the box has folded away");
  box.dispose();

  for (const kind of ["petals", "confetti", "hearts", "bubbles", "sparkles"]) {
    const spray = burstSpray(kind, { colors: ["#f4a6b8"], origin: new THREE.Vector3(0, 1, 0), floor: 0, scale: 1, spread: "up", count: 40, seed: 7 });
    let alive = true, t = 0;
    while (alive && t < 12) { alive = spray.update(1 / 30); t += 1 / 30; }
    assert.ok(!alive, `${kind}: the burst ends (still going after ${t.toFixed(1)}s)`);
    assert.ok(t > 1, `${kind}: the burst lasts long enough to see (${t.toFixed(1)}s)`);
    spray.dispose();
  }
});

test("the box moves smoothly: no frame jumps, tapping mid-wiggle doesn't jerk, a held burst waits for the lid", async () => {
  const { giftBox, burstSpray, OPENING, LANDING } = await import("@/components/three/opening");
  const box = giftBox(1.4, { paper: "#f4d3dc", ribbon: "#c9a24a" });
  const body = box.object.children[0];
  const hinges = [];
  box.object.traverse(o => { if (o.isGroup && o.position.z > 0.5) hinges.push(o); });
  const state = () => [box.object.position.y / box.height, body.scale.x, body.scale.y, body.rotation.z, box.object.scale.x, ...hinges.map(h => h.rotation.x)];
  const frame = 1 / 60, openAt = LANDING + 2.6; // opened partway through a wiggle
  let prev = null, worst = 0, at = 0;
  for (let t = 0; t < openAt + OPENING.end + 0.2; t += frame) {
    box.pose(t < openAt ? null : t - openAt, t);
    const now = state();
    if (prev) { const jump = Math.max(...now.map((v, i) => Math.abs(v - prev[i]))); if (jump > worst) { worst = jump; at = t; } }
    prev = now;
  }
  assert.ok(worst < 0.2, `something jumps ${worst.toFixed(3)} in one frame at ${at.toFixed(2)}s`);
  box.dispose();

  const spray = burstSpray("confetti", { colors: [], origin: new THREE.Vector3(0, 1, 0), floor: 0, scale: 1, spread: "up", count: 20, seed: 3, held: true });
  const first = () => { spray.object.updateMatrixWorld(); const m = new THREE.Matrix4(); spray.object.getMatrixAt(0, m); return new THREE.Vector3().setFromMatrixPosition(m); };
  for (let k = 0; k < 30; k++) assert.equal(spray.update(frame), true, "a held burst stays alive while it waits");
  const waiting = first();
  assert.ok(Math.abs(waiting.y - 1) < 0.1, "a held burst hasn't moved");
  spray.launch(new THREE.Vector3(2, 1.5, 0));
  for (let k = 0; k < 30; k++) spray.update(frame);
  assert.ok(first().x > 1.3, "once let go it flies from where the box is now");
  spray.dispose();
});

test("every scene has a real height to frame, even WALL-E and EVE on their own", async () => {
  const { reachOf } = await import("@/components/three/scenery");
  const kit = createKit();
  for (const prompt of ["Wall-E :) giving Eve a red rose", "EVE flying", "WALL-E and EVE dancing", "pink roses in a glass vase", "a bouquet of tulips"]) {
    const arrangement = buildArrangement(flowerSpec(prompt), kit, false);
    const reach = reachOf(arrangement.group, -2.35, arrangement.view.above);
    assert.ok(Number.isFinite(reach) && reach > 0, `"${prompt}" has no height to frame (${reach})`);
    disposeArrangement(arrangement.group, kit);
  }
  assert.equal(reachOf(new THREE.Group(), -2.35, 0.6), 0.6, "an empty stage falls back to its view");
});

test("the gift box always stands clear of WALL-E, EVE and frogs, and the gift still grows from inside it", async () => {
  const { fitBox } = await import("@/components/three/opening");
  const overlaps = (place, o) => Math.hypot(Math.max(Math.abs(o.x) - place.width / 2, 0), Math.max(Math.abs(o.z - place.z) - place.width / 2, 0)) < o.r;
  const floors = {
    "nothing on the floor": [],
    "WALL-E and EVE in front": [{ x: -0.57, z: 0.85, r: 0.32 }, { x: 0.13, z: 0.85, r: 0.32 }],
    "WALL-E alone": [{ x: -0.1, z: 0.85, r: 0.34 }],
    "two frogs either side": [{ x: -0.85, z: 0.55, r: 0.2 }, { x: 0.85, z: 0.55, r: 0.2 }],
    "robots and frogs": [{ x: -0.57, z: 0.85, r: 0.32 }, { x: 0.13, z: 0.85, r: 0.32 }, { x: -0.85, z: 0.55, r: 0.2 }, { x: 0.85, z: 0.55, r: 0.2 }],
    // (gift-world centers the row and gives each of them a 0.34 disc)
    "the snowman alone": [{ x: 0, z: 0.85, r: 0.34 }],
    "EVE and the snowman": castPlaces(["EVE", "Snowman"]).map(p => ({ x: p.x + 0.085, z: p.z + 0.98, r: 0.34 })),
    "WALL-E, EVE and the snowman": castPlaces(["WALL-E", "EVE", "Snowman"]).map(p => ({ x: p.x - 0.33, z: p.z + 0.98, r: 0.34 })),
  };
  for (const desired of [1.1, 1.5, 1.9]) for (const [what, around] of Object.entries(floors)) {
    const place = fitBox(desired, around);
    assert.ok(place.width >= 0.9 && place.width <= desired + 1e-9, `${what}: width ${place.width}`);
    assert.ok(Math.abs(place.z) < place.width / 2, `${what}: the gift grows outside the box (z ${place.z}, width ${place.width})`);
    for (const o of around) assert.ok(!overlaps(place, o), `${what}: the box (width ${place.width.toFixed(2)} at z ${place.z}) cuts through something at ${o.x}, ${o.z}`);
    if (!around.length) assert.deepEqual(place, { z: 0, width: desired });
  }
});

test("surprise words mix with every other kind of word, in any order, and each keeps its own meaning", () => {
  let seed = 777;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const flowers = [["rose", "roses"], ["peony", "peonies"], ["gardenia", "gardenias"], ["tulip", "tulips"], ["lily", "lilies"], ["cherry blossom", "cherry blossoms"], ["sunflower", "sunflowers"], ["daisy", "daisies"], ["orchid", "orchids"], ["lotus", "lotuses"], ["sampaguita", "sampaguita"]];
  const colors = { red: "red", pink: "pink", white: "white", lavender: "lavender", blue: "blue", yellow: "yellow", orange: "orange" };
  const boxes = ["", "", "Unboxing", "A surprise gift box of", "Unboxing the surprise of", "A pop-up box of", "A present of"];
  const bursts = [["", null, null], ["with explosions of {c} flower", "petals", true], ["with an explosion of {c} petals", "petals", true], ["with a burst of {c} confetti", "confetti", true],
    ["with a shower of {c} hearts", "hearts", true], ["with {c} bubbles", "bubbles", true], ["with a burst of sparkles", "sparkles", false], ["with confetti", "confetti", false]];
  const rest = [
    ["", "", "in a glass vase", "on a pond", "in a meadow", "beneath a waterfall"],
    ["", "", "at sunset", "by moonlight", "at dawn"],
    ["", "", "with WALL-E and EVE", "with EVE", "with WALL-E dancing"],
    ["", "", "with two frogs", "with a butterfly", "with lovebirds", "with koi fish"],
    ["", "", "with floating hearts", "with fireflies", "in the rain"],
    ["", "", "in black wrapping with a gold ribbon"],
  ];
  const problems = new Map();
  const flag = (kind, what) => { if (!problems.has(kind)) problems.set(kind, []); problems.get(kind).push(what); };
  for (let i = 0; i < 4000; i++) {
    const box = pick(boxes);
    const named = [pick(flowers), pick(flowers)].filter((f, k, all) => all.findIndex(x => x[0] === f[0]) === k);
    const own = named.map(f => ({ f, color: rnd() < 0.6 ? pick(Object.keys(colors)) : "" }));
    const lead = own.map(({ f, color }) => `${color ? color + " " : ""}${f[1]}`).join(" and ");
    const [burstText, burstKind, colored] = pick(bursts);
    let burstColor = colored && rnd() < 0.7 ? pick(Object.keys(colors)) : "";
    const said = burstText.replace("{c} ", burstColor ? burstColor + " " : "");
    const tail = rest.map(pick).filter(Boolean);
    if (rnd() < 0.3) tail.sort(() => rnd() - 0.5);
    const prompt = [box, lead, said, ...tail].filter(Boolean).join(" ");

    const spec = flowerSpec(prompt), scene = describeSpec(spec);
    const text = [scene.title, scene.scene, ...scene.tags].join(" | ");
    if (/undefined|NaN|null|&\s+&|,\s*,/.test(text)) flag("broken words", `"${prompt}" → ${text}`);
    if (Boolean(box) !== Boolean(spec.unbox)) flag("a box asked for and not given, or the other way round", `"${prompt}"`);
    if (spec.unbox && spec.bare) flag("a box with no flowers in it", `"${prompt}"`);
    if (burstKind && !spec.bursts?.includes(burstKind)) flag("a burst asked for and missing", `"${prompt}" (${burstKind}) → ${JSON.stringify(spec.bursts)}`);
    if (!burstKind && !box && spec.bursts) flag("a burst nobody asked for", `"${prompt}"`);
    if (burstColor && !spec.burstTints?.some(t => t.burst === burstKind && t.name === burstColor)) flag("a burst lost its color", `"${prompt}" (${burstKind} should be ${burstColor}) → ${JSON.stringify(spec.burstTints)}`);
    if (burstColor && !own.some(o => o.color === burstColor) && spec.colors.includes(colors[burstColor])) flag("a burst's color went to the flowers", `"${prompt}"`);
    if (!spec.bare) for (const { f, color } of own) {
      const entry = spec.flowers.find(x => x.name[0] === f[0] || x.name[1] === f[1]);
      if (!entry) { flag("a flower named but not grown", `"${prompt}" (${f[0]})`); continue; }
      if (color && !spec.colorful && ![0, 1, 2, 3].some(k => colorFor(spec, entry.kind, k, entry) === colors[color])) flag("a flower lost its own color", `"${prompt}" (${f[0]} should be ${color})`);
    }
    const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species);
    if (/WALL-E/.test(prompt) !== robots.includes("WALL-E") || /EVE/.test(prompt) !== robots.includes("EVE")) flag("robots not as named", `"${prompt}"`);
  }
  assert.equal(problems.size, 0, `\n${report(problems)}`);
});

test("every Christmas gift builds on its plate of snow, its flowers and its light apart and clear of the present", async () => {
  const { presents } = await import("@/lib/lexicon");
  const kit = createKit(), problems = new Map(), flag = (kind, what) => { if (!problems.has(kind)) problems.set(kind, []); problems.get(kind).push(what); };
  const names = { snowflake: "snowflake gift", tartan: "tartan tower", candystripe: "candy stripe hat box", starry: "starry night gift", kraft: "kraft and pine gift",
    knit: "nordic knit gift", santa: "santa suit gift", snowman: "snowman gift", reindeer: "reindeer gift", ornament: "ornament hexagon", gingerbread: "gingerbread house", sack: "santa's sack" };
  for (const design of presents) for (const extra of ["", " with red roses", " with nine sunflowers and lilies", " with one white tulip", " with WALL-E and EVE and seven roses"]) {
    const prompt = names[design] + extra, spec = flowerSpec(prompt);
    if (spec.present !== design) { flag("wrong design", `"${prompt}": ${spec.present}`); continue; }
    let a;
    try { a = buildArrangement(spec, kit, false); } catch (e) { flag("fails to build", `"${prompt}": ${e.message}`); continue; }
    // A box is measured open: its lid off and resting on its side, its flowers risen.
    a.bloom?.settle();
    const [present, lamp, ...heads] = a.blooms;
    if (heads.length !== spec.count) flag("flower count", `"${prompt}": ${heads.length} for ${spec.count}`);
    // A box holds its flowers inside (the crafted-styles test checks they're packed apart, each on the bed); here only
    // the flowers lying in the snow round the other designs are checked against the present.
    const boxed = Boolean(a.bloom);
    // Measured on the real petals: every few vertices of each head, in the arrangement's space.
    a.group.updateMatrixWorld(true);
    const pointsOf = (object, every = 5) => {
      const out = [];
      object.traverse(o => {
        if (!o.isMesh) return;
        // (A box's bouquet stands in its middle: the crafted-styles test checks it; here only the box itself counts.)
        for (let up = o; up && up !== object; up = up.parent) if (up.userData.content) return;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i += every) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      });
      return out;
    };
    const petals = boxed ? [] : heads.map(h => pointsOf(h));
    const bounds = petals.map(ps => new THREE.Box3().setFromPoints(ps));
    for (let i = 0; i < petals.length; i++) for (let j = i + 1; j < petals.length; j++) {
      if (!bounds[i].intersectsBox(bounds[j])) continue;
      let near = Infinity;
      for (const p of petals[i]) for (const q of petals[j]) near = Math.min(near, p.distanceToSquared(q));
      if (Math.sqrt(near) < 0.004) flag("flowers touch", `"${prompt}": ${i} and ${j}`);
    }
    // No petal touching the present, and every flower on the plate.
    const solid = pointsOf(present, 2), solidBounds = new THREE.Box3().setFromPoints(solid);
    petals.forEach((ps, i) => {
      if (bounds[i].intersectsBox(solidBounds)) {
        let near = Infinity;
        for (const p of ps) for (const q of solid) near = Math.min(near, p.distanceToSquared(q));
        if (Math.sqrt(near) < 0.004) flag("flower touches the present", `"${prompt}": ${i}`);
      }
      if (ps.some(p => Math.hypot(p.x, p.z) > (a.group.userData.plate ?? a.view.radius))) flag("flower off the plate", `"${prompt}": ${i}`);
    });
    // Nothing sits inside the present's body (its first part: the box, the drum, the house, the sack), checked in its
    // own turned space: a broad flat face has too few vertices for the distances above to catch something pushed into it.
    // (Inside means a ray from the point crosses the body's surface an odd number of times; the box test first skips
    // points nowhere near it.)
    // (An open box marks its walls and floor as its body; any other gift's body is its first part.)
    const marked = [];
    present.traverse(o => { if (o.isMesh && o.userData.body) marked.push(o); });
    const ray = new THREE.Raycaster(), out = new THREE.Vector3(1, 0.13, 0.07).normalize();
    const buried = points => (marked.length ? marked : [present.children[0]]).some(body => {
      const materials = Array.isArray(body.material) ? body.material : [body.material], sides = materials.map(m => m.side);
      const near = new THREE.Box3().setFromObject(body);
      for (const m of materials) m.side = THREE.DoubleSide;
      try {
        return points.some(p => {
          if (!near.containsPoint(p)) return false;
          ray.set(p, out);
          return ray.intersectObject(body, false).length % 2 === 1;
        });
      } finally { materials.forEach((m, k) => { m.side = sides[k]; }); }
    });
    petals.forEach((ps, i) => { if (buried(ps)) flag("flower inside the present", `"${prompt}": ${i}`); });
    // The little lamp, candles or lantern beside it touch nothing either.
    const lampPoints = pointsOf(lamp, 2);
    if (buried(lampPoints)) flag("light inside the present", `"${prompt}"`);
    if (lampPoints.length) {
      const lampBounds = new THREE.Box3().setFromPoints(lampPoints);
      const near = (points, bounds) => {
        if (!bounds.intersectsBox(lampBounds)) return Infinity;
        let d = Infinity;
        for (const p of points) for (const q of lampPoints) d = Math.min(d, p.distanceToSquared(q));
        return Math.sqrt(d);
      };
      if (near(solid, solidBounds) < 0.004) flag("light touches the present", `"${prompt}"`);
      petals.forEach((ps, i) => { if (near(ps, bounds[i]) < 0.004) flag("light touches a flower", `"${prompt}": ${i}`); });
      if (lampPoints.some(p => Math.hypot(p.x, p.z) > (a.group.userData.plate ?? a.view.radius))) flag("light off the plate", `"${prompt}"`);
    }
    disposeArrangement(a.group, kit);
  }
  assert.equal(problems.size, 0, report(problems));
});

test("what the snowman hugs is the gift's own bouquet made small, and his stage frames him and whoever stands with him", async () => {
  const { carriedBouquet } = await import("@/components/three/arrangements");
  const kit = createKit(), box = new THREE.Box3(), size = new THREE.Vector3();
  for (const prompt of ["A snowman with a bouquet of red roses", "A snowman holding three sunflowers", "A snowman hugging fifteen pink peonies and white lilies wrapped in black paper with a gold ribbon",
    "A snowman with a bouquet of baby's breath", "Surprise box with a snowman holding a bouquet of gladioli"]) {
    const spec = flowerSpec(prompt);
    assert.equal(spec.carry, "bunch", prompt);
    const bunch = carriedBouquet(spec, kit);
    bunch.object.updateMatrixWorld(true);
    box.setFromObject(bunch.object).getSize(size);
    // It stands on its foot at the origin, as tall as it says, and no wider than his arms go round.
    assert.ok(Math.abs(box.min.y) < 0.01 && Math.abs(size.y - bunch.height) < 0.01, `"${prompt}": stands ${box.min.y.toFixed(3)} to ${box.max.y.toFixed(3)}, height ${bunch.height.toFixed(3)}`);
    // His hands hold the gathered stems just under the ribbon: it is low on the bouquet, above its foot.
    assert.ok(bunch.tie > 0.02 && bunch.tie < bunch.height * 0.45, `"${prompt}": ribbon at ${bunch.tie.toFixed(3)} of ${bunch.height.toFixed(3)}`);
    assert.ok(bunch.height > 0.15 && bunch.height <= 0.36 + 1e-9, `"${prompt}": ${bunch.height.toFixed(2)} tall`);
    assert.ok(Math.max(size.x, size.z) <= 0.41, `"${prompt}": ${Math.max(size.x, size.z).toFixed(2)} wide`);
    assert.ok(Math.abs((box.min.x + box.max.x) / 2) < 0.01 && Math.abs((box.min.z + box.max.z) / 2) < 0.01, `"${prompt}": off its middle`);
    let meshes = 0;
    bunch.object.traverse(o => { if (o.isMesh) meshes++; });
    assert.ok(meshes > 5, `"${prompt}": nothing to hold`);
    // Alone with it he is the whole scene: no arrangement is grown around him.
    const stage = buildArrangement(spec, kit, false);
    assert.equal(stage.blooms.length, 0, prompt); assert.ok(stage.stage, prompt);
    disposeArrangement(bunch.object, kit); disposeArrangement(stage.group, kit);
  }
  // The more of them there are, the wider the stage is framed; all three stand in a row that is centered.
  const view = prompt => buildArrangement(flowerSpec(prompt), kit, false);
  const [one, two, three] = [view("Snowman"), view("a snowman and EVE"), view("WALL-E, EVE and a snowman")];
  assert.ok(one.view.radius < two.view.radius && two.view.radius < three.view.radius);
  const row = castPlaces(["WALL-E", "EVE", "Snowman"]).map(p => p.x + three.stage.x);
  assert.ok(Math.abs(Math.min(...row) + Math.max(...row)) < 1e-9, "the row of three is centered");
  for (const p of castPlaces(["WALL-E", "EVE", "Snowman"])) assert.ok(Math.abs(p.x + three.stage.x) + p.r <= three.view.radius, "everyone is inside the frame");
  // Nobody stands in anybody else's place.
  for (const cast of [["Snowman"], ["WALL-E", "Snowman"], ["EVE", "Snowman"], ["WALL-E", "EVE"], ["WALL-E", "EVE", "Snowman"]]) {
    const places = castPlaces(cast);
    assert.deepEqual(places.map(p => p.who), ["WALL-E", "EVE", "Snowman"].filter(r => cast.includes(r)));
    places.forEach((a, i) => places.forEach((b, j) => { if (j > i) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.7, `${a.who} and ${b.who} too close`); }));
  }
  // His leaps (a jump, a sneeze that sends his head up, falling apart) get more headroom than standing still.
  assert.ok(view("a snowman sneezing").view.distance > one.view.distance && view("a snowman jumping").view.above > one.view.above);
  kit.dispose();
});

test("the pop-up book opens round what stands in it: the room's walls clear of it, its floor flat on the floor", async () => {
  const { popupBook } = await import("@/components/three/popup");
  const kit = createKit(), box = new THREE.Box3();
  for (const [reach, top, seed, toon] of [[1.2, 2.4, 1, false], [2.6, 1.6, 2, false], [1.7, 3.1, 5, false], [1.2, 2.4, 1, true], [1.7, 3.1, 4, true], [2.4, 1.2, 3, "pond"], [3.5, 1.4, 6, "meadow"], [2.2, 2.5, 7, "waterfall"]]) {
    const around = [{ x: 0, z: 0, r: reach }, { x: 0.6, z: 1.1, r: 0.4 }];
    const roomReach = Math.max(...around.map(a => (Math.abs(a.x) + Math.abs(a.z)) / Math.SQRT2 + a.r));
    const book = popupBook({ reach: roomReach, top, around, seed, night: seed === 2, ...(typeof toon === "string" ? { nature: toon, sky: seed === 6 ? "sunset" : "day" } : { toon }) });
    for (const [open, idle] of [[null, 0], [null, 99], [0.2, 99], [0.9, 99], [1.6, 99], [99, 99]]) {
      book.pose(open, idle);
      book.object.updateMatrixWorld(true);
      box.setFromObject(book.object);
      assert.ok(!box.isEmpty() && Number.isFinite(box.min.x + box.max.x + box.min.y + box.max.y), `pose ${open}: has a size`);
    }
    // Open: nothing under the floor, the walls tall enough for the flowers, and every disc inside the floor's diamond.
    assert.ok(box.min.y > -0.12, `floor at ${box.min.y}`);
    assert.ok(book.frame.top >= top, "walls as tall as the flowers");
    const D = book.frame.front;
    for (const a of around) assert.ok(Math.abs(a.x) + Math.abs(a.z) + a.r * Math.SQRT2 <= D + 1e-6, `(${a.x}, ${a.z}) r ${a.r} inside the room`);
    assert.ok(book.frame.minX < -D * 0.99 && book.frame.maxX > D * 0.99 && book.frame.back < -D);
    disposeArrangement(book.object, kit);
  }
  kit.dispose();
});

test("every gift builds, stands on the floor within its own footprint (balloons float), and every place builds", async () => {
  const { giftPiece } = await import("@/components/three/gifts");
  const { surroundings } = await import("@/components/three/surroundings");
  const kit = createKit(), box = new THREE.Box3(), problems = [];
  for (const kind of ["chocolates", "strawberries", "macarons", "teddy", "candles", "letter", "ring", "champagne", "balloons", "cake", "perfume", "cranes", "paperheart", "boat", "luckystars"]) {
    for (const color of [undefined, "#e88aa8"]) {
      const piece = giftPiece(kind, color, { seed: 3, night: false, rise: 1.4, hearts: true, birthday: true });
      piece.update(0); piece.update(1.5);
      piece.object.updateMatrixWorld(true);
      box.setFromObject(piece.object);
      if (box.isEmpty() || !Number.isFinite(box.min.y)) { problems.push(`${kind}: empty`); continue; }
      if (!piece.floats && (box.min.y < -0.015 || box.min.y > 0.02)) problems.push(`${kind}: not on the floor (${box.min.y.toFixed(3)})`);
      const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
      if (!piece.floats && reach > piece.radius * 1.45) problems.push(`${kind}: reaches ${reach.toFixed(2)}, past its footprint ${piece.radius}`);
      disposeArrangement(piece.object, kit);
    }
  }
  for (const surface of ["table", "marble", "bed", "window", "picnic", "beach", "bench"]) {
    const place = surroundings(surface, { sky: { top: "#8fb0e6", horizon: "#eaf1fb" }, night: false, kit });
    box.setFromObject(place.object);
    if (box.isEmpty()) problems.push(`${surface}: empty`);
    if (place.indoor && !place.wall) problems.push(`${surface}: indoors with no wall color`);
    disposeArrangement(place.object, kit);
  }
  kit.dispose();
  assert.deepEqual(problems, []);
});
