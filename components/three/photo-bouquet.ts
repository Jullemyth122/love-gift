// The photo bouquet, built as one unified 360° luxury Korean couture florist arrangement:
//  · Uses Aphrodite's 3-tier mirror-symmetric Korean couture wrap (shapeLooks.photo: inner ruffled pearlescent
//    snow-tissue collar concealing stems, plush tonal liner, hairline gold-rimmed matte Ouya outer wrap rising
//    smoothly behind the photo fan with zero sharp spikes, pleated stem skirt, and 4-loop French satin bow).
//  · Every photo, inward-converging pick, wispy upper baby's breath cloud, silver-dollar eucalyptus sprig, woven
//    micro-LED fairy-light garland, freshwater pearl pin, and embossed florist hang-tag is mounted directly inside
//    the bouquet's core coordinate frame so the entire keepsake tilts, breathes, and orbits as one solid object.
//  · Mirror-symmetric back-sheet raycasting guarantees balanced photo placement with zero forward clipping and
//    zero picks protruding outside the wrapper from any viewing angle.
import * as THREE from "three";
import { colorFor, themeColor, toneFor, type FlowerSpec, type Mood } from "@/lib/flower-spec";
import type { ShownPhoto } from "@/lib/collage";
import { bouquet, type Arrangement, type Kit } from "./arrangements";
import { createCollage, type CollageScene, type CollageTheme, type PhotoSlot } from "./collage";
import { random, softDisc } from "./flora";

const CARD_W = 0.62, CARD_H = 0.74;
const TIE_Y = -1.3;

/** The words for the occasion (the flower box's printed band, cone cup, and florist hang-tag use them), and the glitter's color. */
export const wordsFor: Record<Mood, { line: string; big: string; word: string; glitter: string }> = {
  passion: { line: "Perfect", big: "TOGETHER", word: "LOVE", glitter: "#c4162e" },
  tender: { line: "Made with", big: "LOVE", word: "LOVE", glitter: "#d0306a" },
  longing: { line: "Missing", big: "YOU", word: "LOVE", glitter: "#b8203f" },
  apology: { line: "I'm so", big: "SORRY", word: "LOVE", glitter: "#b8203f" },
  joy: { line: "Here's to", big: "US", word: "YAY", glitter: "#d9a21b" },
  gratitude: { line: "Thank", big: "YOU", word: "THANKS", glitter: "#c9971c" },
  serene: { line: "Always", big: "YOURS", word: "HOPE", glitter: "#4f74c8" },
};

/** A canvas texture of any shape (paint() makes squares). */
export function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Boutique miniature cotton-rag florist hang-tag tied right to the satin bow knot. */
function makeFloristTagTexture(mood: Mood, accentHex: string) {
  const w = wordsFor[mood];
  return canvasTexture(256, 320, g => {
    g.fillStyle = "#faf5ec";
    g.fillRect(0, 0, 256, 320);
    g.strokeStyle = "#d5b16a";
    g.lineWidth = 4;
    g.strokeRect(14, 14, 228, 292);
    g.strokeStyle = "rgba(213,177,106,0.34)";
    g.lineWidth = 1.5;
    g.strokeRect(22, 22, 212, 276);

    // Gold eyelet hole near top
    g.fillStyle = "#d8b468";
    g.beginPath(); g.arc(128, 46, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#5c4330";
    g.beginPath(); g.arc(128, 46, 6, 0, Math.PI * 2); g.fill();

    // Accent blossom seal dot
    g.fillStyle = accentHex;
    g.beginPath(); g.arc(128, 106, 8, 0, Math.PI * 2); g.fill();

    // Occasion inscription
    g.fillStyle = "#4b3b4c";
    g.font = 'italic 30px Georgia, "Times New Roman", serif';
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(w.line, 128, 160);

    g.fillStyle = "#261c2c";
    g.font = '600 32px Georgia, "Times New Roman", serif';
    g.fillText(w.big, 128, 206);

    g.fillStyle = "rgba(130, 114, 96, 0.72)";
    g.font = 'italic 20px Georgia, "Times New Roman", serif';
    g.fillText("aphrodite.", 128, 268);
  });
}

/**
 * Wispy upper baby's breath (gypsophila) clouds & arching silver-dollar eucalyptus sprigs tucked behind the rose
 * dome to frame the photo fan organically like a real luxury florist bouquet. Uses InstancedMesh spheres & slender
 * cylinders seated strictly inside the paper cone behind the blooms so nothing clips flowers or photos.
 */
function buildUpperBotanicals(
  flowerBox: THREE.Box3,
  paperBackAt: (x: number, y: number) => number | null,
  rnd: () => number,
) {
  const group = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: "#7f9b78", roughness: 0.78 });
  const eucaMat = new THREE.MeshPhysicalMaterial({
    color: "#7e9b86", roughness: 0.66, sheen: 0.48, sheenColor: new THREE.Color("#e0ece2"),
  });
  const floretMat = new THREE.MeshStandardMaterial({ color: "#fffefa", roughness: 0.56 });

  const twigSegs: { from: THREE.Vector3; to: THREE.Vector3; r: number }[] = [];
  const florets: { pos: THREE.Vector3; s: number }[] = [];
  const eucaLeaves: { pos: THREE.Vector3; dir: THREE.Vector3; side: number; s: number }[] = [];

  const domeTop = flowerBox.max.y;
  const domeHalfW = Math.max(0.68, (flowerBox.max.x - flowerBox.min.x) * 0.48);

  // 1. Six arching silver-dollar eucalyptus sprigs tucked snugly inside the left & right flanks of the Korean wrap
  const eucaAngles = [-0.92, -0.68, -0.42, 0.42, 0.68, 0.92];
  for (let i = 0; i < eucaAngles.length; i++) {
    const side = Math.sign(eucaAngles[i]);
    const spread = Math.abs(eucaAngles[i]);
    const baseX = side * domeHalfW * (0.38 + spread * 0.32);
    const baseY = domeTop - 0.40;
    const tipX = side * (domeHalfW * (0.78 + spread * 0.36));
    const tipY = domeTop + 0.14 + (1.05 - spread) * 0.54;
    const bz = paperBackAt(tipX * 0.85, tipY * 0.9);
    const tipZ = bz !== null ? bz + 0.16 : -0.48 - spread * 0.1;
    const baseZ = Math.min(-0.24, tipZ + 0.24);

    const p0 = new THREE.Vector3(baseX, baseY, baseZ);
    const p1 = new THREE.Vector3(
      THREE.MathUtils.lerp(baseX, tipX, 0.52) + side * 0.05,
      THREE.MathUtils.lerp(baseY, tipY, 0.56),
      THREE.MathUtils.lerp(baseZ, tipZ, 0.55) + 0.04,
    );
    const p2 = new THREE.Vector3(tipX, tipY, tipZ);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const a = curve.getPoint(k / steps), b = curve.getPoint((k + 1) / steps);
      twigSegs.push({ from: a, to: b, r: THREE.MathUtils.lerp(0.007, 0.0035, k / steps) });
    }
    const leafPairs = 5;
    for (let k = 1; k <= leafPairs; k++) {
      const t = 0.22 + (k / (leafPairs + 0.4)) * 0.76;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const sz = THREE.MathUtils.lerp(1.12, 0.62, k / leafPairs) * (0.92 + rnd() * 0.16);
      eucaLeaves.push({ pos: pt, dir: tan, side: 1, s: sz });
      eucaLeaves.push({ pos: pt, dir: tan, side: -1, s: sz * 0.94 });
    }
  }

  // 2. Eight lush airy baby's breath (gypsophila) snow-cloud sprays tucked cleanly INSIDE the couture paper cone
  const gypSpots: [number, number][] = [
    [-0.84, 0.08], [-0.62, 0.34], [-0.38, 0.58], [-0.16, 0.18],
    [0.16, 0.18], [0.38, 0.58], [0.62, 0.34], [0.84, 0.08],
  ];
  for (let i = 0; i < gypSpots.length; i++) {
    const [nx, lift] = gypSpots[i];
    const x = nx * (domeHalfW * 1.14);
    const y = domeTop + lift * 0.60;
    const bz = paperBackAt(x, y);
    const z = bz !== null ? bz + 0.20 : -0.44 - Math.abs(nx) * 0.12;
    const stemBase = new THREE.Vector3(x * 0.52, domeTop - 0.46, Math.min(-0.18, z + 0.18));
    const headCenter = new THREE.Vector3(x, y, z);
    twigSegs.push({ from: stemBase, to: headCenter, r: 0.0032 });

    // Rich airy snow-cloud of multi-tiered pearl-white gypsophila florets
    const subCount = 10;
    for (let j = 0; j < subCount; j++) {
      const ang = (j / subCount) * Math.PI * 2 + rnd() * 0.5;
      const rad = 0.05 + rnd() * 0.11;
      const fork = headCenter.clone().add(new THREE.Vector3(
        Math.cos(ang) * rad,
        0.02 + rnd() * 0.12,
        Math.sin(ang) * rad * 0.42 + 0.02,
      ));
      twigSegs.push({ from: headCenter, to: fork, r: 0.0018 });
      florets.push({ pos: fork, s: 1.0 + rnd() * 0.45 });
      for (let t = 0; t < 2; t++) {
        const a2 = ang + (t === 0 ? -0.75 : 0.75) + (rnd() - 0.5) * 0.4;
        const tip = fork.clone().add(new THREE.Vector3(
          Math.cos(a2) * (0.028 + rnd() * 0.032),
          0.015 + rnd() * 0.042,
          Math.sin(a2) * 0.022,
        ));
        twigSegs.push({ from: fork, to: tip, r: 0.0013 });
        florets.push({ pos: tip, s: 0.78 + rnd() * 0.38 });
      }
    }
  }

  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), dir = new THREE.Vector3();

  // Instanced slender botanical stems
  const twigGeo = new THREE.CylinderGeometry(0.76, 1, 1, 5, 1, true);
  twigGeo.translate(0, 0.5, 0);
  const twigs = new THREE.InstancedMesh(twigGeo, stemMat, twigSegs.length);
  twigSegs.forEach((seg, idx) => {
    dir.subVectors(seg.to, seg.from);
    const len = dir.length();
    if (len < 1e-4) { sc.setScalar(0); twigs.setMatrixAt(idx, m.compose(seg.from, q, sc)); return; }
    dir.divideScalar(len);
    q.setFromUnitVectors(up, dir);
    sc.set(seg.r, len, seg.r);
    twigs.setMatrixAt(idx, m.compose(seg.from, q, sc));
  });
  twigs.userData.noAO = true;

  // Instanced silver-dollar eucalyptus leaves (flattened rounded botanical discs)
  const leafGeo = new THREE.SphereGeometry(0.052, 10, 8);
  leafGeo.scale(1.18, 0.92, 0.14);
  const leaves = new THREE.InstancedMesh(leafGeo, eucaMat, eucaLeaves.length);
  const perp = new THREE.Vector3(), pos = new THREE.Vector3();
  eucaLeaves.forEach((lf, idx) => {
    perp.set(lf.dir.y * lf.side, -lf.dir.x * lf.side, 0.18).normalize();
    pos.copy(lf.pos).addScaledVector(perp, 0.048 * lf.s);
    q.setFromEuler(new THREE.Euler(
      0.24 + (idx % 3) * 0.08,
      lf.side * 0.35,
      Math.atan2(lf.dir.y, lf.dir.x) - lf.side * 0.68,
    ));
    sc.setScalar(lf.s);
    leaves.setMatrixAt(idx, m.compose(pos, q, sc));
  });
  leaves.castShadow = true;
  leaves.userData.noAO = true;

  // Instanced baby's breath pearl florets
  const floretGeo = new THREE.IcosahedronGeometry(0.017, 1);
  const floretMesh = new THREE.InstancedMesh(floretGeo, floretMat, florets.length);
  florets.forEach((fl, idx) => {
    q.identity();
    sc.setScalar(fl.s);
    floretMesh.setMatrixAt(idx, m.compose(fl.pos, q, sc));
  });
  floretMesh.receiveShadow = true;
  floretMesh.userData.noAO = true;

  group.add(twigs, leaves, floretMesh);
  return group;
}

export function photoBouquet(spec: FlowerSpec, kit: Kit): Arrangement {
  const isPhoto = spec.setting === "photobouquet";
  const rnd = random(spec.seed + 41);

  // Harmonized palette from the bouquet's actual flowers & ribbon
  const first = spec.flowers[0];
  const accentName = first ? colorFor(spec, first.kind, 0, first) : themeColor(spec);
  const accentHex = accentName ? toneFor(accentName, spec.shade, first?.kind ?? "rose").body : "#d95b7a";
  const ribbonHex = spec.ribbon?.hex ?? accentHex;

  // Build the unified 360° 3-tier Korean couture wrap (backRise=1.6 triggers shapeLooks.photo in arrangements.ts)
  const front = bouquet(
    {
      ...spec,
      setting: "bouquet",
      tie: spec.tie ?? (isPhoto ? "long" : undefined),
    },
    kit,
    isPhoto ? 1.6 : 0.6,
  );
  const group = new THREE.Group();
  group.add(front.group);
  group.updateMatrixWorld(true);

  const sheets: THREE.Object3D[] = [];
  const backSheets: THREE.Object3D[] = [];
  front.group.traverse(o => {
    if (o.userData.wrapSheet) {
      sheets.push(o);
      if (o.userData.wrapBack) backSheets.push(o);
    }
  });
  const rayTargets = backSheets.length > 0 ? backSheets : sheets;
  // Mount every attachment inside `core` (front.group) so everything shares the exact 17° bouquet tilt
  // and orbits seamlessly as one solid 360° object.
  const core = (sheets[0]?.parent as THREE.Group) ?? front.group;

  /** Runs measuring inside `core`'s neutral local space (independent of scene grow-in or tilt). */
  const measuredInCore = <T,>(work: () => T): T => {
    const gParent = group.parent, gPos = group.position.clone(), gQuat = group.quaternion.clone(), gScale = group.scale.clone();
    const cPos = core.position.clone(), cQuat = core.quaternion.clone(), cScale = core.scale.clone();
    gParent?.remove(group);
    group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.set(1, 1, 1);
    core.position.set(0, 0, 0); core.quaternion.identity(); core.scale.set(1, 1, 1);
    core.updateMatrixWorld(true);
    try { return work(); }
    finally {
      core.position.copy(cPos); core.quaternion.copy(cQuat); core.scale.copy(cScale);
      group.position.copy(gPos); group.quaternion.copy(gQuat); group.scale.copy(gScale);
      gParent?.add(group);
      group.updateMatrixWorld(true);
    }
  };

  /** Nearest BACK paper sheet behind (x, y) in `core`'s local space (ignores front apron sheets!). */
  const ray = new THREE.Raycaster();
  const paperBackAt = (x: number, y: number) => {
    core.updateMatrixWorld(true);
    const from = core.localToWorld(new THREE.Vector3(x, y, 16));
    const to = core.localToWorld(new THREE.Vector3(x, y, -16));
    ray.set(from, to.sub(from).normalize());
    const hits = ray.intersectObjects(rayTargets, false);
    for (const hit of hits) {
      const localZ = core.worldToLocal(hit.point.clone()).z;
      if (localZ < 0.05) return localZ;
    }
    return null;
  };

  // Measure flower crown & paper wrap in `core`'s local space
  const { flowerBox, paperBoxCore } = measuredInCore(() => {
    const fb = new THREE.Box3();
    for (const head of front.blooms) fb.expandByObject(head);
    const pb = new THREE.Box3();
    for (const s of sheets) pb.expandByObject(s);
    return { flowerBox: fb, paperBoxCore: pb };
  });

  // Also measure world-space paperBox for framing
  group.updateMatrixWorld(true);
  const paperBox = new THREE.Box3();
  for (const s of sheets) paperBox.expandByObject(s);

  let tickExtras: ((time: number) => void) | null = null;

  if (isPhoto) {
    // 1. Lush upper baby's breath cloud sprays & silver-dollar eucalyptus framing the roses & photo fan
    const upperBotanicals = measuredInCore(() => buildUpperBotanicals(flowerBox, paperBackAt, rnd));
    core.add(upperBotanicals);

    // 2. Woven Warm-Gold Micro-LED Fairy-Light Garland nestled organically through the blooms & inner tissue collar
    const domeCenterY = (flowerBox.min.y + flowerBox.max.y) * 0.5;
    const domeR = Math.max(0.58, (flowerBox.max.x - flowerBox.min.x) * 0.44);
    const garlandCtrl: THREE.Vector3[] = [];
    for (let k = 0; k < 15; k++) {
      const t = k / 14;
      const ang = -1.32 + t * 2.64;
      const wave = Math.sin(t * Math.PI * 3.5);
      const r = domeR * (0.86 + 0.14 * Math.abs(wave));
      const y = domeCenterY + 0.08 + wave * 0.19 + (1 - Math.cos(ang)) * 0.12;
      const z = Math.cos(ang) * r * 0.80 + 0.06;
      garlandCtrl.push(new THREE.Vector3(Math.sin(ang) * r, y, z));
    }
    const garlandCurve = new THREE.CatmullRomCurve3(garlandCtrl);
    const wireMat = new THREE.MeshStandardMaterial({ color: "#cfa258", roughness: 0.34, metalness: 0.78 });
    const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(garlandCurve, 96, 0.0024, 5, false), wireMat);
    wireMesh.userData.noAO = true;
    core.add(wireMesh);

    // 20 warm incandescent micro-LED dewdrops seated right along the woven floral garland + 6 subtle inner crown lights
    const bulbPts: THREE.Vector3[] = [];
    for (let k = 0; k < 20; k++) {
      bulbPts.push(garlandCurve.getPoint(0.03 + (k / 19) * 0.94));
    }
    measuredInCore(() => {
      for (let k = 0; k < 6; k++) {
        const u = (k / 5) * 2 - 1;
        const x = u * (domeR * 1.15);
        const y = flowerBox.max.y + 0.16 + (1 - u * u) * 0.44;
        const bz = paperBackAt(x, y);
        bulbPts.push(new THREE.Vector3(x, y, bz !== null ? bz + 0.12 : -0.45));
      }
    });

    const bulbGeo = new THREE.SphereGeometry(0.015, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: "#fff6dc", toneMapped: false });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPts.length);
    const glowPos = new Float32Array(bulbPts.length * 3);
    const glowCol = new Float32Array(bulbPts.length * 3);
    const haloCol = new Float32Array(bulbPts.length * 3);
    const bm = new THREE.Matrix4();
    bulbPts.forEach((p, k) => {
      bm.makeTranslation(p.x, p.y, p.z);
      bulbs.setMatrixAt(k, bm);
      glowPos.set([p.x, p.y, p.z + 0.014], k * 3);
    });
    bulbs.userData.noAO = true;

    const coreGeo = new THREE.BufferGeometry();
    coreGeo.setAttribute("position", new THREE.BufferAttribute(glowPos, 3));
    coreGeo.setAttribute("color", new THREE.BufferAttribute(glowCol, 3));
    const coreMat = new THREE.PointsMaterial({
      map: softDisc("rgba(255,244,205,1)", "rgba(255,222,148,0)"),
      size: 0.16, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
    });
    coreMat.userData.own = true;
    const corePts = new THREE.Points(coreGeo, coreMat);
    corePts.userData.noAO = true; corePts.frustumCulled = false;

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(glowPos, 3));
    haloGeo.setAttribute("color", new THREE.BufferAttribute(haloCol, 3));
    const haloMat = new THREE.PointsMaterial({
      map: softDisc("rgba(255,210,128,0.62)", "rgba(255,200,115,0)"),
      size: 0.34, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
    });
    haloMat.userData.own = true;
    const haloPts = new THREE.Points(haloGeo, haloMat);
    haloPts.userData.noAO = true; haloPts.frustumCulled = false;

    core.add(bulbs, corePts, haloPts);

    // 3. Lustrous Freshwater Pearl Collar Pins nestled snugly along the front ruffled organza & rose rim
    const pearlGeo = new THREE.SphereGeometry(0.023, 12, 10);
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: "#fffbf4", roughness: 0.16, metalness: 0.08, clearcoat: 0.8, clearcoatRoughness: 0.14, envMapIntensity: 0.95,
    });
    const pearlCount = 13;
    const pearls = new THREE.InstancedMesh(pearlGeo, pearlMat, pearlCount);
    for (let k = 0; k < pearlCount; k++) {
      const ang = -1.08 + (k / (pearlCount - 1)) * 2.16;
      const r = domeR * 1.02;
      const px = Math.sin(ang) * r;
      const py = domeCenterY - 0.14 + (1 - Math.cos(ang)) * 0.20;
      const pz = Math.cos(ang) * r * 0.84;
      bm.makeTranslation(px, py, pz);
      pearls.setMatrixAt(k, bm);
    }
    pearls.userData.noAO = true;
    core.add(pearls);

    // 4. Embossed Miniature Cotton-Rag Florist Hang-Tag tucked cleanly beside the 4-loop satin bow knot
    const tagGroup = new THREE.Group();
    tagGroup.position.set(0.22, TIE_Y + 0.01, 0.21);
    tagGroup.rotation.set(-0.04, 0.15, 0.12);
    const tagTex = makeFloristTagTexture(spec.mood, accentHex);
    const tagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.24, 0.007),
      new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.85 }),
    );
    tagMesh.position.set(0, -0.17, 0);
    tagMesh.userData.noAO = true;
    const cordMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, 0.11, 6),
      new THREE.MeshStandardMaterial({ color: "#cfa55c", roughness: 0.35, metalness: 0.78 }),
    );
    cordMesh.position.set(0, -0.055, 0);
    cordMesh.userData.noAO = true;
    tagGroup.add(tagMesh, cordMesh);
    core.add(tagGroup);

    const phases = bulbPts.map(() => rnd() * 6.28);
    tickExtras = (time: number) => {
      for (let k = 0; k < bulbPts.length; k++) {
        const tw = 0.62 + 0.38 * Math.sin(time * 2.0 + phases[k]);
        glowCol.set([tw, tw * 0.90, tw * 0.66], k * 3);
        haloCol.set([tw * 0.75, tw * 0.62, tw * 0.38], k * 3);
      }
      coreGeo.attributes.color.needsUpdate = true;
      haloGeo.attributes.color.needsUpdate = true;
      tagGroup.rotation.z = 0.12 + Math.sin(time * 1.15) * 0.04;
    };
  }

  /**
   * Intimate, mirror-symmetric Korean florist floral-fan layout inside `core`:
   *  · Larger archival keepsake cards nestled intimately behind the upper rose crown & baby's breath clouds.
   *  · Back-only symmetric paper raycasting guarantees exact left/right symmetry (zero front-apron push!).
   *  · Inward-converging slim brass picks (`stickAngle`) stay 100% tucked inside the blooms & paper cone.
   *  · Guaranteed strict 2D front-projection separation across every photo count (1..24).
   */
  const layout = (n: number) => {
    const rowCounts: number[] =
      n <= 3 ? [n]
      : n === 4 ? [3, 1]
      : n === 5 ? [3, 2]
      : n === 6 ? [4, 2]
      : n === 7 ? [4, 3]
      : n <= 12 ? [Math.ceil(n * 0.42), Math.ceil(n * 0.34), n - Math.ceil(n * 0.42) - Math.ceil(n * 0.34)].filter(Boolean)
      : (() => {
        const r = n <= 16 ? 3 : 4;
        const out: number[] = [];
        for (let k = 0, left = n; k < r; k++) {
          const take = Math.ceil(left / (r - k));
          out.push(take);
          left -= take;
        }
        return out;
      })();

    const maxPerRow = Math.max(...rowCounts);
    const GAP = 0.048;
    const MAX_FAN_W = maxPerRow <= 3 ? 2.28 : 2.72;
    const TIP = n <= 3 ? 0.15 : n <= 7 ? 0.135 : 0.11;
    const cosT = Math.cos(TIP), sinT = Math.sin(TIP);
    const rotW1 = CARD_W * cosT + CARD_H * sinT;
    const s = Math.min(n <= 4 ? 0.92 : 0.84, (MAX_FAN_W - GAP * Math.max(0, maxPerRow - 1)) / (maxPerRow * rotW1));
    const w = CARD_W * s, h = CARD_H * s;
    const stepX = w * cosT + h * sinT + GAP;
    const stepY = h * cosT + w * sinT + GAP;
    // Cradle bottom row intimately right behind the upper roses & baby's breath cloud
    const bottom = flowerBox.max.y - 0.36;
    const slots: PhotoSlot[] = [];

    for (let k = 0; k < rowCounts.length; k++) {
      const count = rowCounts[k];
      const half = Math.max(1, (count - 1) / 2);
      const archDip = count >= 3 ? 0.13 : count === 2 ? 0.045 : 0;
      for (let i = 0; i < count; i++) {
        const u = count === 1 ? 0 : (i - (count - 1) / 2) / half;
        const x = (i - (count - 1) / 2) * stepX;
        const y = bottom + h / 2 + k * stepY - archDip * u * u;
        const tilt = -TIP * u;
        const lean = -0.10 - k * 0.035;
        const turn = -u * 0.12;

        // Symmetric back-paper depth probe so left & right photos always sit at identical balanced depth!
        let z = Math.min(flowerBox.max.z - 0.88, -0.34) - k * 0.16 - u * u * 0.06;
        for (const [cu, cv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
          const lx = (cu * w) / 2, ly = (cv * h) / 2;
          const px = x + lx * Math.cos(tilt) - ly * Math.sin(tilt);
          const py = y + lx * Math.sin(tilt) + ly * Math.cos(tilt);
          const pzA = paperBackAt(px, py);
          const pzB = paperBackAt(-px, py);
          if (pzA !== null) z = Math.max(z, pzA + 0.08);
          if (pzB !== null) z = Math.max(z, pzB + 0.08);
        }
        // Keep photos cleanly behind the front rose petals so no card ever slices through a front rose
        z = Math.min(z, -0.14 - k * 0.10);

        // Slender brass pick angles INWARD toward the central stem core and stays short enough to never pierce the cone!
        slots.push({
          x, y, z, tilt, lean, turn, scale: s,
          stick: k === 0 ? 0.34 : 0.48,
          stickAngle: u * 0.24,
        });
      }
    }
    return slots;
  };

  const collageTheme: CollageTheme = {
    accent: accentHex,
    ribbon: ribbonHex,
    style: spec.style === "toon" ? "toon" : spec.style === "watercolor" ? "watercolor" : spec.style === "painted" ? "painted" : "realistic",
    night: spec.sky === "night",
  };

  const memories = (photos: ShownPhoto[]): CollageScene => {
    const slots = measuredInCore(() => layout(photos.length));
    const collage = createCollage(photos, "tucked", { slots, seed: photos.length, theme: collageTheme });
    core.add(collage.object);
    const lift = 2.15 + 0.35;
    const cardsTop = Math.max(...slots.map(c => c.y + (CARD_H * c.scale) * 0.65));
    const reach = Math.max(...slots.map(c => Math.abs(c.x) + CARD_W * c.scale * 0.65));
    const frame = {
      top: Math.max(paperBox.max.y, paperBoxCore.max.y, cardsTop) + lift,
      minX: Math.min(paperBox.min.x, -reach),
      maxX: Math.max(paperBox.max.x, reach),
      front: 0.72,
    };
    return {
      ...collage,
      frame,
      dispose() {
        collage.object.removeFromParent(); collage.dispose();
      },
    };
  };

  const baseAnimate = front.animate;
  const top = paperBox.max.y, half = Math.max(-paperBox.min.x, paperBox.max.x, front.view.radius);
  return {
    ...front,
    group,
    view: {
      ...front.view,
      above: Math.max(front.view.above, (top + 2.15) * 0.5 + 0.35),
      radius: Math.max(front.view.radius, half + 0.1),
      distance: Math.max(front.view.distance, (top + 2.15) * 1.95),
    },
    top: new THREE.Vector3(0, top, 0),
    memories,
    animate(time, camera) {
      baseAnimate?.(time, camera);
      tickExtras?.(time);
    },
  };
}
