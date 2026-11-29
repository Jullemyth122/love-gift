// The sender's photos as a little 3D keepsake with the flowers: polaroids tucked into the flowers on florist picks, a
// halo of polaroids floating around them, or beside them: hanging from fairy lights, a heart of photos, or a scrapbook
// board on an easel. Each photo is a polaroid card whose picture loads
// on its own (a soft blush card until then), cropped to fill its square window, with its caption written underneath.
// Everything stands on y = 0, centered on x = 0 and facing +z; the world sizes and places it.
import * as THREE from "three";
import type { CollageLayout, ShownPhoto } from "@/lib/collage";
import { easeOutBack, heartGeometry, smoother } from "./opening";
import { paint, random, softDisc } from "./flora";
import type { GroundProbe } from "./surface";

export type CollageScene = {
  object: THREE.Group;
  /** Its size, before the world scales it. */
  width: number;
  height: number;
  /**
   * Lays everything out `t` seconds after the photos started arriving (below 0: not yet, every card hidden); `time`
   * is the scene's clock, for the gentle swaying that never stops.
   */
  update(t: number, time: number, camera?: THREE.Camera): void;
  /** The photo a ray hits first, if any. */
  pick(ray: THREE.Raycaster): number | null;
  /** The photo the mouse is over (or none), for photos that answer to it. */
  hover?(index: number | null): void;
  /**
   * Photos that live inside the arrangement (the moonlit pond's) rather than beside it: how far they reach, in world
   * units from the floor, so the camera frames them with the flowers.
   */
  frame?: { top: number; minX: number; maxX: number; front: number };
  dispose(): void;
};

const CARD_W = 0.62, CARD_H = 0.74, WINDOW = 0.54, THICK = 0.01;
/**
 * How far each flat layer sits in front of the card's paper: the photo, its caption, and tape over it. Clear of each
 * other on any screen, and the paper (and the cork board) are also drawn a touch further back than they are (polygon
 * offset), so a layer lying on them always wins and never flickers through, even where depth is less precise.
 */
export const LAYER = { photo: 0.003, caption: 0.004, tape: 0.009 };
const behind = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 } as const;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** A heart outline, x in [-1, 1], from its own curve (16 sin³t, 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t) / 16. */
const heartPoint = (t: number) => new THREE.Vector2(
  Math.pow(Math.sin(t), 3),
  (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16,
);

type Card = {
  group: THREE.Group;
  photo: THREE.MeshBasicMaterial;
  hit: THREE.Mesh[];
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: number;
  delay: number;
  extra?: THREE.Object3D[];
};

/**
 * `narrow`: for a tall, narrow screen (a phone held upright), the photos stack taller instead of wider, so they and the
 * flowers beside them stay large.
 */
/** Layouts built around the flowers (centered on them) rather than standing beside them. */
export const aroundFlowers = (layout: string) => layout === "halo" || layout === "tucked" || layout === "carousel";
/** The flowers' outline, in world units from the floor and their upright axis, for the layouts built around them. */
export type FlowerOutline = { top: number; left: number; right: number; front: number };
/** One photo's place, chosen by an arrangement that holds the photos itself (the photo bouquet): its center, tilt, size. */
export type PhotoSlot = { x: number; y: number; z: number; tilt: number; scale: number; /** A florist pick under it this long (world units), down into the flowers. */ stick?: number;
  /** Leaning back (radians, about its own width) and turned (about the upright), for a print resting against paper. */ lean?: number; turn?: number };

/**
 * `ground`: what stands in the scene and where its ground is (see surface.ts), so each tucked photo's stake is planted
 * in the ground clear of everything. Without it, stakes go straight down to the floor.
 */
export function createCollage(photos: ShownPhoto[], layout: CollageLayout, o: { seed?: number; narrow?: boolean; around?: FlowerOutline; slots?: PhotoSlot[]; ground?: GroundProbe } = {}): CollageScene {
  // Gifts made with the retired carousel show the halo in its place.
  if ((layout as string) === "carousel") layout = "halo";
  const rnd = random(o.seed ?? 7);
  const object = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  let alive = true;

  /* ---------- The polaroid cards ---------- */
  const frameGeometry = keep(new THREE.BoxGeometry(CARD_W, CARD_H, THICK));
  const windowGeometry = keep(new THREE.PlaneGeometry(WINDOW, WINDOW));
  const captionGeometry = keep(new THREE.PlaneGeometry(WINDOW, 0.115));
  // Matte photo paper, a touch warm, that takes the scene's light softly instead of glaring white.
  const paper = keep(new THREE.MeshStandardMaterial({ color: "#e9e4da", roughness: 0.92, envMapIntensity: 0.5, ...behind }));
  // A photo that can't be found (deleted from the sender's Drive) shows a soft card with a heart instead.
  const missing = keep(paint(256, (g, s) => {
    g.fillStyle = "#f6dfe6"; g.fillRect(0, 0, s, s);
    g.fillStyle = "#e9a7b9"; g.font = `${s * 0.34}px serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("♥", s / 2, s * 0.46);
    g.fillStyle = "#b9788b"; g.font = `${s * 0.075}px sans-serif`; g.fillText("photo unavailable", s / 2, s * 0.78);
  }));
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  // A video clip's print wears a play button over its first frame: tap it and the clip plays.
  let playTexture: THREE.Texture | null = null;
  const playBadge = () => (playTexture ??= keep(paint(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2); g.fillStyle = "rgba(14, 22, 44, 0.55)"; g.fill();
    g.lineWidth = s * 0.035; g.strokeStyle = "rgba(255, 255, 255, 0.92)"; g.stroke();
    g.beginPath(); g.moveTo(s * 0.41, s * 0.3); g.lineTo(s * 0.72, s * 0.5); g.lineTo(s * 0.41, s * 0.7); g.closePath();
    g.fillStyle = "#ffffff"; g.fill();
  })));
  const badgeGeometry = keep(new THREE.PlaneGeometry(WINDOW * 0.34, WINDOW * 0.34));

  /** Writes a caption in a hand-written style, shrinking it to fit, and again once the handwriting font has loaded. */
  const captionTexture = (text: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 108;
    const draw = () => {
      const g = canvas.getContext("2d")!;
      g.clearRect(0, 0, canvas.width, canvas.height);
      let size = 64;
      do { g.font = `500 ${size}px Caveat, "Segoe Print", "Bradley Hand", cursive`; size -= 3; } while (g.measureText(text).width > 488 && size > 24);
      g.fillStyle = "#3b3552"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
    };
    draw();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    document.fonts?.load?.('500 40px "Caveat"').then(() => { if (!alive) return; draw(); texture.needsUpdate = true; }).catch(() => {});
    return texture;
  };

  /** One polaroid: hung from its top edge, or held at its center. */
  const card = (photo: ShownPhoto, index: number, anchor: "top" | "center"): Card => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = anchor === "top" ? -CARD_H / 2 - 0.02 : 0;
    group.add(body);
    const frame = new THREE.Mesh(frameGeometry, paper);
    // The picture: blush until it loads, then shown exactly as it is: no scene light, glare or tone change on it.
    const material = keep(new THREE.MeshBasicMaterial({ color: "#e8cfd6", toneMapped: false }));
    const picture = new THREE.Mesh(windowGeometry, material);
    picture.position.set(0, CARD_H / 2 - 0.04 - WINDOW / 2, THICK / 2 + LAYER.photo);
    body.add(frame, picture);
    const show = (texture: THREE.Texture, ratio: number) => {
      // Cropped to fill the square window, like a print trimmed to its frame.
      if (ratio > 1) { texture.repeat.set(1 / ratio, 1); texture.offset.set((1 - 1 / ratio) / 2, 0); }
      else { texture.repeat.set(1, ratio); texture.offset.set(0, (1 - ratio) / 2); }
      material.map = texture;
      material.color.set("#ffffff"); material.needsUpdate = true;
    };
    // The photo, or its backup address if the first one fails, or a soft "unavailable" card.
    const load = (url: string, fallback?: string) => {
    const failed = () => { if (!alive) return; if (fallback) load(fallback); else show(keep(missing.clone()), 1); };
    try { loader.load(url, texture => {
      if (!alive) { texture.dispose(); return; }
      keep(texture);
      texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
      const image = texture.image as { width: number; height: number };
      show(texture, image.width / Math.max(1, image.height));
    }, undefined, failed); } catch { failed(); }
    };
    load(photo.url, photo.backup);
    if (photo.caption) {
      const text = keep(captionTexture(photo.caption));
      const label = new THREE.Mesh(captionGeometry, keep(new THREE.MeshBasicMaterial({ map: text, transparent: true, depthWrite: false })));
      label.position.set(0, -CARD_H / 2 + 0.08, THICK / 2 + LAYER.caption);
      body.add(label);
    }
    const hits = [frame, picture];
    if (photo.video) {
      const badge = new THREE.Mesh(badgeGeometry, keep(new THREE.MeshBasicMaterial({ map: playBadge(), transparent: true, depthWrite: false, toneMapped: false })));
      badge.position.set(0, picture.position.y, THICK / 2 + LAYER.caption);
      body.add(badge);
      hits.push(badge);
    }
    for (const mesh of hits) { mesh.userData.photo = index; mesh.userData.noAO = true; }
    object.add(group);
    return { group, photo: material, hit: hits, pos: new THREE.Vector3(), rot: new THREE.Euler(), scale: 1, delay: 0 };
  };

  const wood = keep(new THREE.MeshStandardMaterial({ color: "#6e5038", roughness: 0.78, envMapIntensity: 0.5 }));
  const gold = keep(new THREE.MeshStandardMaterial({ color: "#d8b366", roughness: 0.32, metalness: 0.6 }));
  const shade = keep(softDisc("rgba(18,34,64,0.42)", "rgba(18,34,64,0)"));
  /** A soft shadow on the floor under something standing there. */
  const shadow = (w: number, d: number, x = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), keep(new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.012, z); mesh.userData.noAO = true;
    (mesh.material as THREE.Material).polygonOffset = true; (mesh.material as THREE.Material).polygonOffsetFactor = -2; (mesh.material as THREE.Material).polygonOffsetUnits = -2;
    object.add(mesh);
  };

  /** A wooden rod from a to b. */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const length = a.distanceTo(b);
    const mesh = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r * 1.15, length, 8)), wood);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return mesh;
  };

  const n = photos.length;
  let cards: Card[] = [];
  let width = 2, height = 2;
  /** Per-layout motion on top of each card's place: `a` is how far it has arrived (0 → 1). */
  let move: (c: Card, i: number, a: number, time: number) => void = () => {};
  let animate: (t: number, time: number) => void = () => {};
  let hover: ((index: number | null) => void) | undefined;
  let frame: CollageScene["frame"];

  if (o.slots) {
    // Places chosen by the arrangement: each print slides up into its place, then sways a touch; it lifts when pointed at.
    const slots = o.slots;
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    let minX = Infinity, maxX = -Infinity, top = 0;
    for (let i = 0; i < n; i++) {
      const slot = slots[Math.min(i, slots.length - 1)];
      const c = card(photos[i], i, "center");
      c.pos.set(slot.x, slot.y, slot.z); c.rot.set(slot.lean ?? 0, slot.turn ?? 0, slot.tilt, "YXZ"); c.scale = slot.scale; c.delay = 0.15 + i * 0.08;
      if (slot.stick) {
        // (The card is scaled on its face only, so the pick is drawn at its size divided by the card's.)
        const length = slot.stick / slot.scale + 0.06, r = 0.009 / slot.scale;
        const pick = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, length, 8)), gold);
        pick.position.set(0, -CARD_H / 2 - length / 2 + 0.06, -THICK / 2 - 0.006);
        pick.castShadow = true;
        c.group.add(pick);
      }
      const r = Math.hypot(CARD_W, CARD_H) * slot.scale / 2;
      minX = Math.min(minX, slot.x - r); maxX = Math.max(maxX, slot.x + r); top = Math.max(top, slot.y + r);
      cards.push(c);
    }
    width = maxX - minX; height = top;
    move = (c, i, arrived, time) => {
      const e = smoother(arrived), lift = hovered === i ? 1 : 0;
      c.group.position.copy(c.pos);
      c.group.position.y -= (1 - e) * 0.5 - lift * 0.04;
      c.group.position.z += lift * 0.1;
      c.group.rotation.set(c.rot.x, c.rot.y, c.rot.z + Math.sin(time * 0.7 + i * 1.1) * 0.012 * arrived, "YXZ");
      // Only the face scales: the card keeps its depth, so its photo never flickers through the paper.
      const v = arrived <= 0 ? 0.0001 : c.scale * (0.85 + 0.15 * e) * (1 + lift * 0.06);
      c.group.scale.set(v, v, 1);
    };
  } else if (layout === "lights") {
    // Polaroids pegged along strings of warm bulbs, strung between two wooden posts.
    // Two photos to a string for up to four (2 + 2), then four to a string (4 + 4, 4 + 4 + 4, 4 × 4…), on every screen
    // shape, so the preview looks the same at every step. (One long low string had to shrink to fit the width, leaving
    // small prints hanging far below the flowers' height.)
    const perRow = Math.min(n, n <= 4 ? 2 : 4);
    // Few photos hang as bigger prints, the string and posts sized to them.
    const cs = n <= 3 ? 1.5 : n <= 6 ? 1.25 : 1;
    const rows = Math.ceil(n / perRow), slot = 0.78 * cs, rowH = 1.04 * cs;
    const span = perRow * slot + 0.5;
    width = span + 0.1; height = rows * rowH + 0.45;
    const sag = 0.13;
    const wire = keep(new THREE.MeshStandardMaterial({ color: "#3d3a33", roughness: 0.6 }));
    const bulbAt: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++) {
      const y0 = height - 0.25 - r * rowH;
      const along = (x: number) => y0 - sag * (1 - Math.pow((2 * x) / span, 2));
      const points = Array.from({ length: 33 }, (_, k) => { const x = -span / 2 + (span * k) / 32; return new THREE.Vector3(x, along(x), 0); });
      object.add(new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.007, 6)), wire));
      const inRow = Math.min(perRow, n - r * perRow);
      const pegs = Array.from({ length: inRow }, (_, k) => (k - (inRow - 1) / 2) * slot);
      // Bulbs sit on the wire, never where a peg holds a photo.
      // Bulbs hang just behind the wire, the photos just in front of it: the string never passes through a photo.
      for (let x = -span / 2 + 0.14; x < span / 2 - 0.1; x += 0.21) if (pegs.every(px => Math.abs(px - x) > 0.07 * cs)) bulbAt.push(new THREE.Vector3(x, along(x) + 0.004, -0.035));
      for (let k = 0; k < inRow; k++) {
        const i = r * perRow + k, x = (k - (inRow - 1) / 2) * slot;
        const c = card(photos[i], i, "top");
        c.pos.set(x, along(x) - 0.01, 0.045 * cs + 0.006 * (k % 2)); c.rot.set(0, 0, (rnd() - 0.5) * 0.12); c.scale = cs; c.delay = i * 0.08;
        // A little wooden peg gripping the string and the photo's top edge.
        const peg = new THREE.Mesh(keep(new THREE.BoxGeometry(0.034, 0.095, 0.05)), wood);
        peg.position.set(0, -0.02, -0.022);
        c.group.add(peg);
        cards.push(c);
      }
    }
    for (const x of [-span / 2, span / 2]) {
      const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.026, 0.034, height - 0.15, 10)), wood);
      post.position.set(x, (height - 0.15) / 2, 0);
      const cap = new THREE.Mesh(keep(new THREE.SphereGeometry(0.045, 12, 8)), gold);
      cap.position.set(x, height - 0.15, 0);
      object.add(post, cap);
    }
    shadow(span * 1.1, 0.9);
    // The bulbs: bright little glass beads, each with a soft glow, lighting up along the string as the photos arrive.
    const bulbs = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.026, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })), bulbAt.length);
    const glowPositions = new Float32Array(bulbAt.length * 3), glowColors = new Float32Array(bulbAt.length * 3);
    const glowGeometry = keep(new THREE.BufferGeometry());
    glowGeometry.setAttribute("position", new THREE.BufferAttribute(glowPositions, 3));
    glowGeometry.setAttribute("color", new THREE.BufferAttribute(glowColors, 3));
    const glowSprite = keep(softDisc("rgba(255,214,140,1)", "rgba(255,214,140,0)"));
    const glow = new THREE.Points(glowGeometry, keep(new THREE.PointsMaterial({ map: glowSprite, size: 0.32, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending })));
    const m = new THREE.Matrix4(), warm = new THREE.Color("#ffd27a"), dim = new THREE.Color("#7a6a55"), tint = new THREE.Color();
    bulbAt.forEach((p, k) => { m.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(k, m); glowPositions.set([p.x, p.y, p.z + 0.01], k * 3); });
    bulbs.userData.noAO = glow.userData.noAO = true;
    glow.frustumCulled = false;
    object.add(bulbs, glow);
    const phases = bulbAt.map(() => rnd() * 6);
    animate = (t, time) => {
      bulbAt.forEach((p, k) => {
        const on = smoother((t - 0.15 - (k / bulbAt.length) * 0.9) / 0.35);
        const twinkle = 0.78 + 0.22 * Math.sin(time * 2.2 + phases[k]);
        tint.copy(dim).lerp(warm, on);
        bulbs.setColorAt(k, tint.clone().multiplyScalar(0.7 + 0.6 * on));
        glowColors.set([on * twinkle, on * twinkle * 0.86, on * twinkle * 0.62], k * 3);
      });
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
      glowGeometry.attributes.color.needsUpdate = true;
    };
    move = (c, i, a, time) => {
      // Dropped onto the string from just above, then swaying gently from its peg.
      c.group.position.copy(c.pos).add(new THREE.Vector3(0, (1 - smoother(a)) * 0.5, 0));
      c.group.rotation.set(c.rot.x, Math.sin(time * 0.6 + i) * 0.05 * a, c.rot.z + Math.sin(time * 0.9 + i * 1.7) * 0.045 * a + (1 - a) * 0.4);
      c.group.scale.setScalar(Math.max(0.0001, c.scale * easeOutBack(a)));
    };
  } else if (layout === "heart") {
    // The photos fly out from a glowing heart and settle along a heart's outline, with little hearts between them.
    // The photos are the heart: big prints packed close enough to overlap (each on its own layer), so even a few fill
    // it instead of floating apart around an empty middle.
    const scale = n <= 3 ? 1.6 : n <= 6 ? 1.35 : n <= 10 ? 1.1 : n <= 16 ? 0.95 : 0.82, spacing = CARD_W * scale * 0.78;
    const samples = Array.from({ length: 401 }, (_, k) => heartPoint((k / 400) * Math.PI * 2));
    const lengths = [0];
    for (let k = 1; k < samples.length; k++) lengths.push(lengths[k - 1] + samples[k].distanceTo(samples[k - 1]));
    const perimeter = lengths.at(-1)!;
    const size = Math.max(0.45 + 0.4 * scale, (n * spacing) / perimeter); // half the heart's width
    const at = (d: number) => {
      const k = Math.max(1, lengths.findIndex(l => l >= d));
      const f = (d - lengths[k - 1]) / Math.max(1e-6, lengths[k] - lengths[k - 1]);
      return samples[k - 1].clone().lerp(samples[k], f);
    };
    const lift = 0.15 + CARD_H * scale / 2 + 1.0625 * size; // the tip's card clears the floor
    width = 2 * size + CARD_W * scale + 0.1; height = lift + 0.75 * size + CARD_H * scale / 2 + 0.05;
    // The big heart sits well behind the photos, so even swaying it never touches one.
    const center = new THREE.Vector3(0, lift - 0.15 * size, -0.28);
    for (let i = 0; i < n; i++) {
      const p = at(((i + 0.5) / n) * perimeter);
      const c = card(photos[i], i, "center");
      c.pos.set(p.x * size, lift + p.y * size, 0); c.rot.set(0, 0, (rnd() - 0.5) * 0.26); c.scale = scale; c.delay = 0.25 + i * 0.07;
      cards.push(c);
    }
    // Photos that overlap (where the outline turns tight, at the dip and the tip) each take a different layer, more than
    // a card's thickness apart, so one lies over the other instead of cutting through it.
    const reachOf = Math.hypot(CARD_W, CARD_H) * scale;
    cards.forEach((c, i) => {
      const taken = new Set(cards.slice(0, i).filter(o => Math.hypot(o.pos.x - c.pos.x, o.pos.y - c.pos.y) < reachOf).map(o => Math.round(o.pos.z / 0.014)));
      let layer = 0; while (taken.has(layer)) layer++;
      c.pos.z = layer * 0.014;
    });
    const heartShape = keep(heartGeometry());
    const big = new THREE.Mesh(heartShape, keep(new THREE.MeshPhysicalMaterial({ color: "#ff8fab", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: "#ff4f7f", emissiveIntensity: 0.25 })));
    const bigSize = Math.min(size * 2.6, 3.6);
    big.position.copy(center); object.add(big);
    const little: { mesh: THREE.Mesh; base: THREE.Vector3; phase: number; at: number }[] = [];
    const tiny = keep(new THREE.MeshStandardMaterial({ color: "#f05a7e", roughness: 0.4 }));
    for (let k = 0; k < Math.max(8, n); k++) {
      const p = at(((k + 0.0) / Math.max(8, n)) * perimeter);
      const out = p.clone().multiplyScalar(1 + 0.1 + rnd() * 0.08);
      const mesh = new THREE.Mesh(heartShape, tiny);
      const base = new THREE.Vector3(out.x * size, lift + out.y * size, -0.1); // well behind the photos, even turning
      mesh.position.copy(base); mesh.scale.setScalar(0.0001); object.add(mesh);
      little.push({ mesh, base, phase: rnd() * 6, at: 0.6 + k * 0.04 });
    }
    shadow(size * 1.4, 0.7);
    animate = (t, time) => {
      const a = easeOutBack(clamp01(t / 0.6));
      big.scale.setScalar(Math.max(0.0001, bigSize * a * (1 + 0.04 * Math.sin(time * 2.4))));
      big.rotation.y = Math.sin(time * 0.7) * 0.35;
      for (const h of little) {
        const s = easeOutBack(clamp01((t - h.at) / 0.4));
        h.mesh.scale.setScalar(Math.max(0.0001, 0.55 * s));
        h.mesh.position.copy(h.base).setY(h.base.y + Math.sin(time * 1.3 + h.phase) * 0.025);
        h.mesh.rotation.y = Math.sin(time + h.phase) * 0.3;
      }
    };
    move = (c, i, a, time) => {
      const s = smoother(a);
      c.group.position.lerpVectors(center, c.pos, s).setY(THREE.MathUtils.lerp(center.y, c.pos.y, s) + Math.sin(time * 1.1 + i * 0.7) * 0.018 * a);
      c.group.rotation.set(0, (1 - s) * Math.PI, c.rot.z * s);
      c.group.scale.setScalar(a <= 0 ? 0.0001 : c.scale * (0.25 + 0.75 * easeOutBack(a)));
    };
  } else if (layout === "halo" || layout === "tucked") {
    // Photos that belong to the flowers instead of standing beside them: the flowers stay in the middle of the picture.
    //  · halo: polaroids float in a soft arch behind and around the flowers, facing the viewer, bobbing gently. They
    //    burst out from the flowers' heart when they arrive.
    //  · tucked: polaroids on slim gold florist picks, rising out of the flowers in a fan like the cards a florist tucks
    //    into a bouquet; more photos rise in rows behind. They slide up out of the flowers when they arrive.
    // Built in world units around the flowers' own outline (`around`), floor at y = 0, flowers' axis at x = 0.
    const a = o.around ?? { top: 2.2, left: -1.1, right: 1.1, front: 0.6 };
    const half = Math.max(-a.left, a.right, 0.55), top = Math.max(a.top, 0.8);
    const gold2 = keep(new THREE.MeshStandardMaterial({ color: "#d9b46a", roughness: 0.3, metalness: 0.75 }));
    let reach = { minX: Infinity, maxX: -Infinity, top: 0 };
    const mark = (c: Card, w: number, h: number) => {
      const r = Math.hypot(w, h) / 2;
      reach = { minX: Math.min(reach.minX, c.pos.x - r), maxX: Math.max(reach.maxX, c.pos.x + r), top: Math.max(reach.top, c.pos.y + r) };
    };
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    // Smaller prints keep their full thickness and layer spacing (only their face shrinks), so the photo and caption
    // always sit clearly in front of the paper and never flicker through it.
    const size = (c: Card, v: number) => c.group.scale.set(v, v, 1);

    if (layout === "halo") {
      // The arch: centered on the flowers' upper middle, from just below level at the sides up over the top. On a tall,
      // narrow screen it rises higher and draws in, so the photos gather above the flowers instead of far to the sides.
      const cy = top * (o.narrow ? 0.6 : 0.56);
      const from = o.narrow ? 0.5 : -0.32, to = Math.PI - from;
      const arch = (rx: number, ry: number) => {
        const pts = Array.from({ length: 161 }, (_, k) => { const t = from + ((to - from) * k) / 160; return new THREE.Vector2(Math.cos(t) * rx, Math.sin(t) * ry); });
        const lengths = [0];
        for (let k = 1; k < pts.length; k++) lengths.push(lengths[k - 1] + pts[k].distanceTo(pts[k - 1]));
        return { pts, lengths, length: lengths.at(-1)!, rx, ry };
      };
      // The biggest prints that fit: one arch if they all fit, else more, each wider and further behind the last.
      let s = o.narrow ? 0.78 : 0.9, rings: ReturnType<typeof arch>[] = [], counts: number[] = [];
      for (; ; s -= 0.04) {
        const cw = CARD_W * s, ch = CARD_H * s;
        rings = [o.narrow
          ? arch(half * 0.72 + cw * 0.5 + 0.1, Math.max(top - cy, 0.55) + ch * 0.75)
          : arch(half + cw * 0.5 + 0.14, Math.max(top - cy, 0.55) + ch * 0.34)];
        // Outer arches stand far enough out that even on the arch's diagonals no print covers one on the arch inside.
        for (let k = 1; k < 4; k++) rings.push(arch(rings[0].rx + k * ch * 1.5, rings[0].ry + k * ch * 1.5));
        // Room along the arch for each print and its lean, so neighbours never touch.
        // (Where the arch runs upward a print's height is what must clear, so the larger side counts.)
        const caps = rings.map(r => Math.floor(r.length / (Math.max(cw, ch) * 1.3 + 0.08)));
        counts = []; let left = n;
        for (const cap of caps) { const take = Math.min(cap, left); if (take) counts.push(take); left -= take; }
        // Smaller prints and more arches before any would be squeezed in.
        if (!left || s <= 0.3) { if (left) counts[counts.length - 1] += left; break; }
      }
      const cw = CARD_W * s, ch = CARD_H * s;
      const heart = new THREE.Vector3(0, cy, -0.3);
      let i = 0;
      counts.forEach((count, ring) => {
        const r = rings[ring];
        for (let k = 0; k < count; k++, i++) {
          const d = ((k + 0.5) / count) * r.length;
          const at = Math.max(1, r.lengths.findIndex(l => l >= d));
          const f = (d - r.lengths[at - 1]) / Math.max(1e-6, r.lengths[at] - r.lengths[at - 1]);
          const p = r.pts[at - 1].clone().lerp(r.pts[at], f);
          // The arch's angle, kept continuous past the left end (below level there, atan2 would wrap to negative).
          let angle = Math.atan2(p.y / r.ry, p.x / r.rx);
          if (angle < -Math.PI / 2) angle += Math.PI * 2;
          const c = card(photos[i], i, "center");
          // Leaning along the arch, as if fanned out from the flowers, and a little behind them (the outer arch further).
          // (Neighbours alternate a hair in depth, so even crowded prints lie over each other rather than through.)
          c.pos.set(p.x, cy + p.y, -0.42 - ring * 0.18 - (k % 2) * 0.04);
          c.rot.set(0, 0, (angle - Math.PI / 2) * 0.24 + (rnd() - 0.5) * 0.08);
          c.scale = s; c.delay = 0.15 + i * 0.06;
          mark(c, cw, ch);
          cards.push(c);
        }
      });
      move = (c, i, arrived, time) => {
        const e = smoother(arrived), lift = hovered === i ? 1 : 0;
        c.group.position.lerpVectors(heart, c.pos, e);
        c.group.position.y += Math.sin(time * 0.9 + i * 0.8) * 0.03 * arrived + lift * 0.04;
        c.group.position.z += lift * 0.14;
        c.group.rotation.set(0, (1 - e) * Math.PI * 0.6, c.rot.z * e + Math.sin(time * 0.6 + i * 1.7) * 0.025 * arrived);
        size(c, arrived <= 0 ? 0.0001 : c.scale * (0.3 + 0.7 * easeOutBack(arrived)) * (1 + lift * 0.1));
      };
    } else {
      // The picks: up to 7 in the front fan (4 on a tall, narrow screen), the rest in rows rising behind it, smaller.
      const most = o.narrow ? 4 : 7;
      const perRow = n <= most ? n : Math.ceil(n / Math.ceil(n / most)), rows = Math.ceil(n / perRow);
      const s = rows === 1 ? (n <= 2 ? 0.92 : n <= 4 ? 0.82 : 0.72) : rows === 2 ? (o.narrow ? 0.7 : 0.62) : o.narrow ? 0.58 : 0.54;
      const cw = CARD_W * s, ch = CARD_H * s;
      const stickGeometry = keep(new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0));
      const stakes: THREE.Mesh[] = [];
      const clipGeometry = keep(new THREE.BoxGeometry(0.16, 0.06, 0.035));
      // Each photo stands on an upright stake planted in the ground (the floor, a lawn, grass or snow), never pushed
      // into the flowers or a character. The fan starts just above the flowers; if a stake or a photo would touch
      // anything (a flower, the paper, a vase, WALL-E), the whole fan steps back (and a little up) until all are clear.
      const STAKE = 0.012, zAxis = new THREE.Vector3(0, 0, 1);
      const from = new THREE.Vector3(0, -CARD_H / 2 + 0.01, -THICK);
      const spacing = cw * 1.22; // a clear gap between neighbours, even leaning: no print covers another
      const spots = Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / perRow), k = i % perRow, inRow = Math.min(perRow, n - row * perRow);
        const u = inRow === 1 ? 0 : (k - (inRow - 1) / 2) / ((inRow - 1) / 2);
        return {
          pos: new THREE.Vector3((k - (inRow - 1) / 2) * spacing,
            // Each row behind stands a full print higher, so no row covers another.
            top + ch * 0.24 + row * ch * 1.24 - u * u * ch * 0.1,
            // The middle one in front, each one further out a little further back (a fanned hand of cards), so
            // overlapping neighbours lie one over the other instead of cutting through.
            -0.04 - row * 0.26 - Math.abs(u) * 0.1 - (u > 0 ? 0.035 : 0)),
          tilt: -u * 0.08,
        };
      });
      /** Where a photo's clip sits, at its place stepped `back` (and up). */
      const clipOf = (spot: (typeof spots)[number], back: number) =>
        new THREE.Vector3(from.x * s, from.y * s, from.z).applyAxisAngle(zAxis, spot.tilt).add(spot.pos).add(new THREE.Vector3(0, back * 0.3, -back));
      /** Where its stake meets the ground, stepped back that far, or null if the stake or the photo would touch anything. */
      const groundAt = (spot: (typeof spots)[number], back: number) => {
        const probe = o.ground;
        const clip = clipOf(spot, back);
        if (!probe) return 0;
        const y = spot.pos.y + back * 0.3, z = spot.pos.z - back;
        // The photo itself: room down its left edge, middle and right edge.
        for (const dx of [-cw / 2, 0, cw / 2]) if (!probe.clear(spot.pos.x + dx * Math.cos(spot.tilt), z, y - ch / 2 - 0.03, y + ch / 2)) return null;
        return probe.ground(clip.setZ(clip.z - THICK / 2 - 0.016), STAKE + 0.03);
      };
      // The least step back that clears every photo (most scenes: none), then any photo still touching steps back alone.
      const STEP = 0.08, FURTHEST = 4;
      let back = 0;
      while (back < FURTHEST && spots.some(spot => groundAt(spot, back) === null)) back += STEP;
      for (let i = 0; i < n; i++) {
        const spot = spots[i];
        let mine = Math.min(back, FURTHEST), feet = groundAt(spot, mine);
        while (feet === null && mine < FURTHEST * 1.5) { mine += STEP; feet = groundAt(spot, mine); }
        const c = card(photos[i], i, "center");
        c.pos.copy(spot.pos).add(new THREE.Vector3(0, mine * 0.3, -mine));
        c.rot.set(0, 0, spot.tilt);
        c.scale = s; c.delay = 0.2 + i * 0.09;
        // The stake: straight down from the clip behind the photo into the ground, a touch below its surface.
        const clip = clipOf(spot, mine);
        const foot = (feet ?? 0) - 0.04;
        const stake = new THREE.Mesh(stickGeometry, gold2);
        stake.position.set(clip.x, foot, clip.z - THICK / 2 - 0.016);
        stake.userData = { noAO: true, length: clip.y - foot };
        stake.scale.set(STAKE, 0.0001, STAKE);
        stake.castShadow = true;
        object.add(stake);
        stakes[i] = stake;
        const clipMesh = new THREE.Mesh(clipGeometry, gold2);
        clipMesh.position.set(0, -CARD_H / 2 + 0.01, 0);
        clipMesh.userData.noAO = true;
        c.group.add(clipMesh);
        mark(c, cw, ch);
        cards.push(c);
      }
      move = (c, i, arrived, time) => {
        const e = smoother(arrived), lift = hovered === i ? 1 : 0;
        // The stake grows up out of the ground as the photo opens on top of it; the stake never moves once planted,
        // so the photo only breathes a touch on its clip.
        const stake = stakes[i];
        stake.scale.y = Math.max(0.0001, (stake.userData.length as number) * e);
        stake.visible = arrived > 0;
        c.group.position.copy(c.pos);
        c.group.rotation.set(0, 0, c.rot.z + Math.sin(time * 0.8 + i * 1.3) * 0.008 * arrived);
        size(c, arrived <= 0 ? 0.0001 : c.scale * (0.55 + 0.45 * easeOutBack(e)) * (1 + lift * 0.06));
      };
    }
    width = reach.maxX - reach.minX; height = reach.top;
    frame = { top: Math.max(top, reach.top), minX: Math.min(-half, reach.minX), maxX: Math.max(half, reach.maxX), front: a.front };
  } else {
    // A cork scrapbook board on an easel, the photos taped on at angles, with a few doodled hearts.
    const cols = o.narrow ? Math.max(Math.min(n, 2), Math.ceil(n / 4)) : n <= 2 ? n : n <= 4 ? 2 : Math.ceil(Math.sqrt(n * 1.35)), rows = Math.ceil(n / cols);
    // Few photos are taped up as bigger prints, the board sized to them.
    const sc = n <= 4 ? 1.3 : n <= 9 ? 1.08 : 0.9;
    const cellW = 0.8 * sc, cellH = 0.955 * sc;
    const boardW = cols * cellW + 0.36, boardH = rows * cellH + 0.3, ledge = 0.34, lean = -0.12;
    width = boardW + 0.16; height = ledge + boardH * Math.cos(lean) + 0.1;
    const board = new THREE.Group();
    board.position.set(0, ledge + (boardH / 2) * Math.cos(lean), -0.05 - (boardH / 2) * Math.sin(-lean));
    board.rotation.x = lean;
    object.add(board);
    const cork = keep(paint(256, (g, s) => {
      const r = random(31);
      g.fillStyle = "#c9a477"; g.fillRect(0, 0, s, s);
      for (let k = 0; k < 2600; k++) { g.fillStyle = r() > 0.5 ? "#a9814f55" : "#e6c99a55"; g.beginPath(); g.arc(r() * s, r() * s, 0.6 + r() * 1.8, 0, Math.PI * 2); g.fill(); }
    }));
    cork.wrapS = cork.wrapT = THREE.RepeatWrapping; cork.repeat.set(boardW / 1.2, boardH / 1.2);
    const face = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW, boardH, 0.04)), keep(new THREE.MeshStandardMaterial({ map: cork, color: "#d9c4a3", roughness: 0.95, envMapIntensity: 0.45, ...behind })));
    const rim = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.09, boardH + 0.09, 0.03)), wood);
    rim.position.z = -0.012;
    board.add(face, rim);
    // The easel: a ledge the board rests on, and three legs, all behind the board so none crosses a photo.
    const shelf = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.12, 0.045, 0.12)), wood);
    shelf.position.set(0, ledge - 0.02, 0.02);
    object.add(shelf);
    board.updateMatrix();
    const onBoard = (x: number, y: number) => new THREE.Vector3(x, y, -0.06).applyMatrix4(board.matrix);
    const toFloor = (top: THREE.Vector3, mid: THREE.Vector3) => top.clone().add(mid.clone().sub(top).multiplyScalar(top.y / (top.y - mid.y)));
    for (const x of [-boardW * 0.34, boardW * 0.34]) {
      const top = onBoard(x, boardH * 0.42), mid = onBoard(x, -boardH / 2);
      object.add(rod(toFloor(top, mid), top, 0.022));
    }
    const peak = onBoard(0, boardH * 0.38);
    object.add(rod(new THREE.Vector3(0, 0, peak.z - Math.max(0.55, height * 0.28)), peak, 0.02));
    const tapeGeometry = keep(new THREE.PlaneGeometry(0.25, 0.07));
    const tapeColors = ["#f7c6d4", "#bfe0f2", "#fbe7a1", "#cfe9c9", "#e4d1f5"].map(color => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.85, depthWrite: false })));
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols), col = i % cols, inRow = Math.min(cols, n - row * cols);
      const c = card(photos[i], i, "center");
      object.remove(c.group); board.add(c.group);
      // Two layers in a checkerboard, more than a card's thickness apart: side-by-side neighbours that overlap at an
      // edge lie one on top of the other instead of cutting through.
      c.pos.set((col - (inRow - 1) / 2) * cellW + (rnd() - 0.5) * 0.08, ((rows - 1) / 2 - row) * cellH + (rnd() - 0.5) * 0.06, 0.03 + ((row + col) % 2) * 0.02);
      c.rot.set(0, 0, (rnd() - 0.5) * 0.3); c.scale = sc; c.delay = 0.2 + i * 0.07;
      const tape = new THREE.Mesh(tapeGeometry, tapeColors[i % tapeColors.length]);
      tape.position.set((rnd() - 0.5) * 0.12, CARD_H / 2 - 0.01, THICK / 2 + LAYER.tape); tape.rotation.z = (rnd() - 0.5) * 0.6;
      tape.userData.noAO = true; tape.visible = false;
      c.group.add(tape); c.extra = [tape];
      cards.push(c);
    }
    const heartShape = keep(heartGeometry());
    const doodle = keep(new THREE.MeshStandardMaterial({ color: "#e0496b", roughness: 0.5 }));
    for (const [x, y] of [[-0.5, 0.5], [0.5, -0.5], [0.48, 0.48], [-0.48, -0.47]]) {
      const h = new THREE.Mesh(heartShape, doodle);
      h.position.set(x * (boardW - 0.12), y * (boardH - 0.1), 0.03); h.scale.set(0.42, 0.42, 0.15); h.rotation.z = (rnd() - 0.5) * 0.6;
      board.add(h);
    }
    shadow(boardW * 1.15, 1.1, 0, -0.1);
    move = (c, i, a, time) => {
      // Slapped onto the board: a little big at first, settling flat, then the tape goes on.
      c.group.position.copy(c.pos).setZ(c.pos.z + (1 - smoother(a)) * 0.35);
      c.group.rotation.set(0, 0, c.rot.z + (1 - smoother(a)) * 0.5 + Math.sin(time * 0.5 + i) * 0.004);
      c.group.scale.setScalar(Math.max(0.0001, c.scale * (a <= 0 ? 0 : 1 + (1 - smoother(a)) * 0.3)));
      for (const x of c.extra ?? []) x.visible = a > 0.85;
    };
  }

  // Nothing here casts shadows: the photos sit beside or behind the flowers, and would only darken them.
  object.traverse(x => { if ((x as THREE.Mesh).isMesh) { x.castShadow = false; x.receiveShadow = false; } });
  const hits = cards.flatMap(c => c.hit);
  const ray = new THREE.Raycaster();

  return {
    object, width, height, hover, frame,
    update(t, time) {
      animate(t, time);
      cards.forEach((c, i) => move(c, i, clamp01((t - c.delay) / 0.75), time));
    },
    pick(r) {
      ray.ray.copy(r.ray); ray.camera = r.camera;
      const hit = ray.intersectObjects(hits, false)[0];
      return hit ? (hit.object.userData.photo as number) : null;
    },
    dispose() {
      alive = false;
      for (const d of disposables) d.dispose();
      cards = [];
    },
  };
}
