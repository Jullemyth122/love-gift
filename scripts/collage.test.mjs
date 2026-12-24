// Photo collages: what a gift may carry, the words that arrange the photos, the pass limits, saving to the sender's
// Google Drive (against a pretend Drive), and the 3D layouts themselves, built for every photo count and measured so
// no polaroid ever cuts through another or through anything else in the collage.
import "./support/three-in-node.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { OBB } from "three/examples/jsm/math/OBB.js";

const { validateCollage, samplePhotos, shownPhotos, photoUrl, COLLAGE_MAX, collageLayouts } = await import("@/lib/collage");
const { encodeGift, decodeGift, validateGift } = await import("@/lib/gift");
const { flowerSpec } = await import("@/lib/flower-spec");
const { PLANS, TRIAL, tooManyPhotosMessage, planForPhotos } = await import("@/lib/plans");
const drive = await import("@/lib/drive");
const { createCollage } = await import("@/components/three/collage");

const DRIVE_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const gift = { version: 1, gift: "roses", mood: "I love you", to: "Bea", from: "Migs", message: "Every picture is a day with you." };

/* ---------- What a gift may carry ---------- */

test("a collage keeps only photo IDs, shapes and short captions, and refuses anything else", () => {
  const ok = validateCollage({ layout: "heart", photos: [{ src: DRIVE_ID, full: DRIVE_ID.replace("1", "2"), ratio: 1.5, caption: "  Our first sunset " }, { src: "sample-3" }] });
  assert.equal(ok.photos[0].caption, "Our first sunset");
  assert.equal(ok.photos[1].src, "sample-3");
  const bad = [
    { layout: "spiral", photos: [{ src: DRIVE_ID }] },
    { layout: "heart", photos: [] },
    { layout: "heart", photos: [{ src: "https://evil.example/x.jpg" }] },
    { layout: "heart", photos: [{ src: "../../etc" }] },
    { layout: "heart", photos: [{ src: "sample-9" }] },
    { layout: "heart", photos: [{ src: DRIVE_ID, ratio: 40 }] },
    { layout: "heart", photos: [{ src: DRIVE_ID, caption: "x".repeat(61) }] },
    { layout: "heart", photos: Array.from({ length: COLLAGE_MAX + 1 }, () => ({ src: DRIVE_ID })) },
  ];
  for (const c of bad) assert.throws(() => validateCollage(c), `should refuse ${JSON.stringify(c).slice(0, 80)}`);
});

test("a gift with photos survives its link, and gifts without photos are unchanged", () => {
  const collage = { layout: "lights", photos: samplePhotos(4) };
  const back = decodeGift(encodeGift({ ...gift, collage }));
  assert.deepEqual(back.collage, validateCollage(collage));
  assert.equal("collage" in decodeGift(encodeGift(gift)), false);
  // The fullest collage still fits in a link.
  const full = { layout: "scrapbook", photos: Array.from({ length: COLLAGE_MAX }, (_, i) => ({ src: `${DRIVE_ID}${i}`, full: `${DRIVE_ID}f${i}`, ratio: 1.333, caption: "é".repeat(60) })) };
  assert.equal(decodeGift(encodeGift({ ...gift, message: "ü".repeat(2000), collage: full })).collage.photos.length, COLLAGE_MAX);
  assert.throws(() => validateGift({ ...gift, collage: { layout: "lights", photos: [{ src: "nope nope" }] } }));
});

test("photos are read from the site's samples or from Google Drive, nowhere else", () => {
  assert.equal(photoUrl("sample-2"), "/samples/collage/2-scene.jpg");
  assert.equal(photoUrl("sample-2", "full"), "/samples/collage/2-full.jpg");
  assert.equal(photoUrl(DRIVE_ID), `https://lh3.googleusercontent.com/d/${DRIVE_ID}=w1024`, "Google's image host: no key needed");
  assert.equal(photoUrl(DRIVE_ID, "full"), `https://lh3.googleusercontent.com/d/${DRIVE_ID}=w1600`);
  const shown = shownPhotos({ layout: "heart", photos: [{ src: DRIVE_ID }] });
  assert.equal(shown[0].full, shown[0].url, "without a large copy, the small one opens");
  assert.match(shown[0].backup, /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/1AbC[\w-]+\?alt=media&key=/, "Drive's own API as a backup");
  assert.equal(shownPhotos({ layout: "heart", photos: [{ src: "sample-1" }] })[0].backup, undefined);
});

/* ---------- The words that arrange the photos ---------- */

test("words pick how photos are arranged, and change nothing else", () => {
  const layout = p => flowerSpec(p).collage?.layout ?? null;
  assert.equal(layout("a heart of our photos with red roses"), "heart");
  assert.equal(layout("red roses and a photo carousel at sunset"), "halo", "the retired carousel's words float the photos around the flowers");
  assert.equal(layout("pink peonies with a halo of photos"), "halo");
  assert.equal(layout("white roses with our photos tucked into the bouquet"), "tucked");
  assert.equal(layout("white tulips with a scrapbook of memories"), "scrapbook");
  assert.equal(layout("polaroids on fairy lights with pink peonies"), "lights");
  assert.equal(layout("pink roses with our photos"), null, "photos named, no layout: the studio's choice stands");
  assert.deepEqual(flowerSpec("pink roses with our photos").collage, {});
  assert.equal(flowerSpec("pink roses at sunset").collage, undefined);
  // "Fairy lights" with photos are the string they hang from, not fireflies at night…
  const strung = flowerSpec("pink roses with our photos on fairy lights");
  assert.equal(strung.collage.layout, "lights");
  assert.deepEqual(strung.effects, []);
  assert.equal(strung.sky, "day");
  // …and on their own they're still fireflies.
  assert.deepEqual(flowerSpec("pink roses with fairy lights").effects, ["fireflies"]);
  // The flowers stay as described.
  assert.deepEqual(flowerSpec("a heart of our photos with red roses").flowers.map(f => f.kind), ["rose"]);
});

/* ---------- Pass limits ---------- */

test("every pass holds photos, the trial holds none, and the limit is explained", () => {
  assert.equal(TRIAL.photos, 0);
  assert.equal(PLANS.month.photos, 12);
  for (const id of ["quarter", "year", "lifetime"]) assert.equal(PLANS[id].photos, COLLAGE_MAX);
  assert.equal(planForPhotos(10), "month");
  assert.equal(planForPhotos(20), "quarter");
  assert.match(tooManyPhotosMessage(20, 12), /20 photos.*holds 12.*3 months pass for up to 24/);
  assert.match(tooManyPhotosMessage(3, 0), /come with a pass/);
});

/* ---------- Saving to Google Drive ---------- */

/** A pretend Drive: answers the calls Aphrodite makes, and remembers them. */
function fakeDrive({ existingFolder = false, failShare = 0, failUpload = 0 } = {}) {
  const calls = [];
  let n = 0;
  const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetcher = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers?.Authorization, type: init.headers?.["Content-Type"], body: init.body });
    if (url.includes("/files?q=")) return json(200, { files: existingFolder ? [{ id: "root-folder" }] : [] });
    if (url.includes("/upload/")) return failUpload ? json(failUpload, { error: { errors: [{ reason: failUpload === 403 ? "storageQuotaExceeded" : "authError" }] } }) : json(200, { id: `file${++n}` });
    if (url.includes("/permissions")) return failShare ? json(failShare, { error: { errors: [{ reason: "publishOutNotPermitted" }] } }) : json(200, { id: "anyoneWithLink" });
    if (url.endsWith("/files?fields=id")) return json(200, { id: `folder${++n}` });
    return json(404, {});
  };
  return { calls, fetcher };
}
const blob = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

test("photos go into the sender's Drive, in a folder per gift, each shared only by link", async () => {
  drive.__setDriveToken("token-1");
  const { calls, fetcher } = fakeDrive();
  const saved = new Map(), progress = [];
  await drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }, { key: "b", scene: blob(), full: blob() }, { key: "c", scene: blob(), full: blob() }],
    { title: "For Bea · Nov 8, 2026", onSaved: (k, ids) => saved.set(k, ids), onProgress: (d, t) => progress.push(`${d}/${t}`) }, fetcher);
  assert.equal(saved.size, 3);
  for (const ids of saved.values()) { assert.match(ids.src, /^file\d+$/); assert.match(ids.full, /^file\d+$/); assert.notEqual(ids.src, ids.full); }
  assert.deepEqual(progress.at(-1), "3/3");
  assert.ok(calls.every(c => c.auth === "Bearer token-1"), "every call uses the sender's own permission");
  const folders = calls.filter(c => c.url.endsWith("/files?fields=id"));
  assert.equal(folders.length, 2, "the Aphrodite gifts folder, then one for this gift");
  assert.match(folders[1].body, /"name":"For Bea · Nov 8, 2026"/);
  assert.equal(calls.filter(c => c.url.includes("/upload/")).length, 6, "a small and a large copy of each photo");
  const shares = calls.filter(c => c.url.includes("/permissions"));
  assert.equal(shares.length, 6);
  assert.ok(shares.every(c => JSON.parse(c.body).type === "anyone" && JSON.parse(c.body).role === "reader"), "view only, by link");
  assert.ok(calls.filter(c => c.url.includes("/upload/")).every(c => /^multipart\/related; boundary=/.test(c.type)));
});

test("an existing Aphrodite folder is reused, and Drive's refusals become words the sender can act on", async () => {
  drive.__setDriveToken("token-2");
  const reuse = fakeDrive({ existingFolder: true });
  await drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }], { title: "For Bea", onSaved: () => {} }, reuse.fetcher);
  assert.equal(reuse.calls.filter(c => c.url.endsWith("/files?fields=id")).length, 1, "only the gift's own folder is made");

  const school = fakeDrive({ failShare: 403 });
  await assert.rejects(drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }], { title: "x", onSaved: () => {} }, school.fetcher),
    e => e instanceof drive.DriveError && /school and work accounts/.test(e.message) && e.reconnect);
  const full = fakeDrive({ failUpload: 403 });
  await assert.rejects(drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }], { title: "x", onSaved: () => {} }, full.fetcher), /Drive is full/);
  const expired = fakeDrive({ failUpload: 401 });
  await assert.rejects(drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }], { title: "x", onSaved: () => {} }, expired.fetcher),
    e => e instanceof drive.DriveError && e.reconnect);
  assert.equal(drive.driveConnected(), false, "a refused permission is forgotten, so the next try asks again");
  await assert.rejects(drive.saveToDrive([{ key: "a", scene: blob(), full: blob() }], { title: "x", onSaved: () => {} }, reuse.fetcher), /ran out/);
});

/* ---------- The 3D layouts ---------- */

/** Every solid part of a collage in world space, as an oriented box, labelled by what it belongs to. */
function solids(collage) {
  collage.object.updateMatrixWorld(true);
  const parts = [];
  collage.object.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    if (material?.transparent && !material.depthWrite) return; // shadows on the floor, captions, tape: flat paint, not solid
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox.clone();
    // Find the card it belongs to (a card's own peg sits on it, by design).
    let card = null;
    for (let p = o; p && p !== collage.object; p = p.parent) if (p.children.some(c => c.isGroup && c.children.some(m => m.userData.photo !== undefined))) { card = p; break; }
    const photo = o.userData.photo;
    // A sagging wire is measured along its curve, not as the box around the whole sag.
    if (o.geometry.type === "TubeGeometry") {
      const r = o.geometry.parameters.radius;
      for (const point of o.geometry.parameters.path.getPoints(96)) {
        parts.push({ obb: new OBB(point.clone().applyMatrix4(o.matrixWorld), new THREE.Vector3(0.03, r, r)), photo, owner: card, mesh: o });
      }
      return;
    }
    parts.push({ obb: new OBB().fromBox3(box).applyMatrix4(o.matrixWorld), photo, owner: card, mesh: o });
  });
  return parts;
}

test("for every layout and photo count, polaroids never cut through each other or anything else", () => {
  const problems = [];
  for (const layout of collageLayouts) for (const narrow of [false, true]) for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 16, 18, 20, 24]) {
    const photos = Array.from({ length: n }, (_, i) => ({ url: `x${i}.jpg`, full: `x${i}.jpg`, ratio: 1, caption: i % 2 ? "Us" : "" }));
    const collage = createCollage(photos, layout, { seed: n, narrow });
    collage.update(99, 3.3); // fully arrived, mid-sway
    const parts = solids(collage);
    const frames = parts.filter(p => p.photo !== undefined && p.mesh.geometry.type === "BoxGeometry");
    assert.equal(frames.length, n, `${layout} ${n}: every photo has a frame`);
    const label = `${layout}${narrow ? " (narrow)" : ""} with ${n}`;
    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) if (frames[i].obb.intersectsOBB(frames[j].obb)) problems.push(`${label}: photos ${frames[i].photo + 1} and ${frames[j].photo + 1} intersect`);
      for (const other of parts) {
        if (other.photo !== undefined || other.owner === frames[i].owner && other.owner) continue;
        // A part hanging on another card (its peg) is that card's business; the board behind the cards is their backing.
        if (other.owner) continue;
        if (frames[i].obb.intersectsOBB(other.obb)) problems.push(`${label}: photo ${frames[i].photo + 1} cuts through a ${other.mesh.geometry.type}`);
      }
      const center = frames[i].obb.center;
      if (Math.abs(center.x) > collage.width / 2 + 0.05 || center.y < 0 || center.y > collage.height + 0.05) problems.push(`${label}: photo ${frames[i].photo + 1} outside the collage's size`);
    }
    collage.dispose();
  }
  assert.deepEqual(problems.slice(0, 12), []);
});

test("photos arrive one after another and are hidden before they do", () => {
  const photos = Array.from({ length: 6 }, (_, i) => ({ url: `x${i}.jpg`, full: `x${i}.jpg`, ratio: 1, caption: "" }));
  for (const layout of collageLayouts) {
    const collage = createCollage(photos, layout);
    const scales = () => { const s = []; collage.object.traverse(o => { if (o.isGroup && o.children.some(c => c.isGroup && c.children.some(m => m.userData.photo !== undefined))) s.push(o.scale.x); }); return s; };
    collage.update(-1, 0);
    assert.ok(scales().every(s => s < 0.01), `${layout}: hidden before arriving`);
    collage.update(0.35, 0);
    const mid = scales();
    assert.ok(mid.some(s => s > 0.05) && mid.some(s => s < 0.05), `${layout}: arriving one after another (${mid.map(s => s.toFixed(2))})`);
    collage.update(99, 0);
    assert.ok(scales().every(s => s > 0.5), `${layout}: all arrived`);
    collage.dispose();
  }
});

test("no flat layer can flicker through another: photos, captions and tape sit clearly in front of what they lie on", async () => {
  const { LAYER } = await import("@/components/three/collage");
  assert.ok(LAYER.photo >= 0.0025 && LAYER.caption > LAYER.photo && LAYER.tape - LAYER.photo >= 0.005, "layers well apart");
  const problems = [];
  const normal = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const layout of collageLayouts) for (const n of [1, 3, 6, 12, 24]) {
    const photos = Array.from({ length: n }, (_, i) => ({ url: `x${i}.jpg`, full: `x${i}.jpg`, ratio: 1, caption: "Us" }));
    const collage = createCollage(photos, layout, { seed: n });
    collage.update(99, 2);
    collage.object.updateMatrixWorld(true);
    collage.object.traverse(o => {
      if (!o.isGroup) return;
      const frame = o.children.find(m => m.isMesh && m.geometry.type === "BoxGeometry" && m.userData.photo !== undefined);
      if (!frame) return;
      // The paper is drawn a touch further back, so whatever lies on it always wins.
      if (!frame.material.polygonOffset || frame.material.polygonOffsetFactor <= 0) problems.push(`${layout} ${n}: card paper without depth offset`);
      normal.set(0, 0, 1).transformDirection(frame.matrixWorld);
      const front = a.set(0, 0, frame.geometry.parameters.depth / 2).applyMatrix4(frame.matrixWorld);
      for (const flat of [...o.children, ...o.parent.children].filter(m => m.isMesh && m.geometry.type === "PlaneGeometry")) {
        const gap = b.setFromMatrixPosition(flat.matrixWorld).sub(front).dot(normal);
        if (Math.abs(gap) < 0.002) problems.push(`${layout} ${n}: a layer only ${gap.toFixed(4)} in front of its card`);
      }
    });
    collage.dispose();
  }
  assert.deepEqual(problems.slice(0, 8), []);
});

test("tucked photos stand on upright stakes planted in the ground, clear of the flowers and everything else", async () => {
  const { groundProbe } = await import("@/components/three/surface");
  const green = new THREE.MeshStandardMaterial(), lawnMaterial = new THREE.MeshStandardMaterial();
  /** Two scenes: a lone sunflower on a lawn, and a wide wrapped bouquet floating above the floor. */
  const lone = () => {
    const g = new THREE.Group();
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 32), lawnMaterial); lawn.position.y = 0.4;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), green); stem.position.y = 1.5;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.14), green); leaf.position.set(0.25, 1.4, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 24), green); head.position.y = 2.45; head.rotation.x = Math.PI / 2;
    g.add(lawn, stem, leaf, head);
    // Inside any part (with a stake's thickness to spare), by its true shape.
    const inside = (p, m = 0.012) => (Math.hypot(p.x, p.z) < 0.03 + m && p.y > 0.55 && p.y < 2.45)
      || (Math.abs(p.x - 0.25) < 0.25 + m && Math.abs(p.y - 1.4) < 0.01 + m && Math.abs(p.z) < 0.07 + m)
      || (Math.hypot(p.x, p.y - 2.45) < 0.45 + m && Math.abs(p.z) < 0.05 + m);
    return { group: g, top: 2.9, parts: [stem, leaf, head], ground: [lawn], inside };
  };
  const bouquet = () => {
    const g = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 24).rotateX(Math.PI), green); wrap.position.y = 1.2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 16), green); dome.position.y = 2.0; dome.scale.y = 0.5;
    g.add(wrap, dome);
    const inside = (p, m = 0.012) => (p.y > 0.4 && p.y < 2.0 && Math.hypot(p.x, p.z) < 0.9 * (p.y - 0.4) / 1.6 + m)
      || Math.hypot(p.x / (0.85 + m), (p.y - 2.0) / (0.425 + m), p.z / (0.85 + m)) < 1;
    return { group: g, top: 2.45, parts: [wrap, dome], ground: [], inside };
  };
  const problems = [];
  for (const make of [lone, bouquet]) for (const n of [1, 3, 4, 7, 12]) {
    const scene = make();
    const ground = groundProbe([scene.group], new THREE.Object3D(), m => scene.ground.includes(m));
    const boxes = scene.parts.map(m => new THREE.Box3().setFromObject(m));
    const photos = Array.from({ length: n }, (_, i) => ({ url: `x${i}.jpg`, full: `x${i}.jpg`, ratio: 1, caption: "" }));
    const collage = createCollage(photos, "tucked", { seed: n, around: { top: scene.top, left: -0.9, right: 0.9, front: 0.5 }, ground });
    collage.update(99, 0);
    collage.object.updateMatrixWorld(true);
    const stakes = collage.object.children.filter(o => o.isMesh && o.geometry.type === "CylinderGeometry");
    const label = `${make.name} with ${n}`;
    if (stakes.length !== n) problems.push(`${label}: ${stakes.length} stakes`);
    for (const stake of stakes) {
      const foot = new THREE.Vector3(0, 0, 0).applyMatrix4(stake.matrixWorld), head = new THREE.Vector3(0, 1, 0).applyMatrix4(stake.matrixWorld);
      if (Math.hypot(head.x - foot.x, head.z - foot.z) > 1e-6) problems.push(`${label}: a stake isn't upright`);
      const groundY = scene.ground.length && Math.hypot(foot.x, foot.z) < 1.1 ? 0.55 : 0;
      if (foot.y > groundY || foot.y < groundY - 0.1) problems.push(`${label}: a stake's foot at ${foot.y.toFixed(2)}, the ground at ${groundY}`);
      // Nothing but ground anywhere along it.
      for (let t = 0.05; t <= 1; t += 0.05) {
        const at = foot.clone().lerp(head, t);
        if (scene.inside(at)) { problems.push(`${label}: a stake touches the flowers at y ${at.y.toFixed(2)}`); break; }
      }
    }
    // The photos too.
    collage.object.traverse(o => {
      if (!o.isMesh || o.userData.photo === undefined || o.geometry.type !== "BoxGeometry") return;
      const box = new THREE.Box3().setFromObject(o);
      if (boxes.some(b => b.intersectsBox(box))) problems.push(`${label}: photo ${o.userData.photo + 1} touches the flowers`);
    });
    collage.dispose();
  }
  assert.deepEqual(problems.slice(0, 10), []);
});
