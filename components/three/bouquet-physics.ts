// Real Rapier3D physics + airy flying wrapping paper + pull-to-untie ribbon bow for all wrapped bouquets.
// Zero visual alterations while tied — the moment the user pulls or taps the ribbon bow:
//   1. The satin bow & waist band untie and flutter away on a gentle breeze.
//   2. Every tissue & outer wrapping paper sheet unfurls, catches the breeze, and flies away smoothly.
//   3. Every individual flower (bloom + stem) drops under real Rapier3D rigid-body physics, colliding with
//      neighboring flowers and the studio floor to scatter into an adorable natural pile.
//   4. Tapping any fallen flower hops & tumbles it with real Rapier3D impulses and a puff of petals.
//   5. Clicking "Re-tie bouquet" magnetically swoops every flower, wrapper sheet, and the bow back together!
import * as THREE from "three";
import type * as RapierNS from "@dimforge/rapier3d-compat";

export type BouquetPhysicsState = "tied" | "pulling" | "untied" | "retying";

export type BouquetPhysicsController = {
  readonly state: BouquetPhysicsState;
  /** True while the user is actively dragging the ribbon bow (pauses camera orbit). */
  readonly grabbing: boolean;
  /** 0 when tied (floating bob active), smoothly transitions to 1 when untied (grounded on floor). */
  readonly groundedBlend: number;
  /** Checks whether client pointer coordinates are over the ribbon bow (tied) or a fallen flower (untied). */
  hover(clientX: number, clientY: number): "grab" | "pointer" | null;
  /** Attempts to start a bow-pull interaction. Returns true if the event was claimed by the ribbon bow. */
  pointerDown(clientX: number, clientY: number): boolean;
  /** Updates bow-pull tension while dragging. Returns true if actively grabbing the bow. */
  pointerMove(clientX: number, clientY: number): boolean;
  /** Finishes a bow-pull or bow-tap. Returns true if the bow handled the pointer release. */
  pointerUp(clientX: number, clientY: number, cancelled?: boolean): boolean;
  /** Handles a quick tap on a fallen flower while untied (hops & collides with neighbors). */
  tapFallen(clientX: number, clientY: number): boolean;
  /** Programmatically triggers untie (e.g. keyboard or tests). */
  untie(): void;
  /** Smoothly flies all fallen flowers, wrapping sheets, and the ribbon bow back into a tied bouquet. */
  retie(): void;
  /** Advances Rapier3D physics, flying wrappers, untying ribbon, and re-tie spring animations. */
  update(dt: number, elapsed: number): void;
  /** Frees Rapier3D WASM memory and restores original materials cleanly. */
  dispose(): void;
};

/* ---------- Lazy Rapier3D WASM Loader (Browser Singleton, Pre-warmed) ---------- */
let rapierReady: typeof RapierNS | null = null;
let rapierPromise: Promise<typeof RapierNS> | null = null;

export function preloadRapier(): Promise<typeof RapierNS> | null {
  if (typeof window === "undefined") return null;
  if (rapierReady) return Promise.resolve(rapierReady);
  if (!rapierPromise) {
    rapierPromise = import("@dimforge/rapier3d-compat").then(async mod => {
      const R = ((mod as unknown as { default?: typeof RapierNS }).default ?? mod) as typeof RapierNS;
      await R.init();
      rapierReady = R;
      return R;
    });
  }
  return rapierPromise;
}

/* ---------- Cute Procedural Web Audio Foley (Zero External Assets) ---------- */
let sharedAudioCtx: AudioContext | null = null;

function getAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try { sharedAudioCtx = new Ctx(); } catch { return null; }
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTugSound(tension: number) {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(340 + tension * 220, now);
  osc.frequency.exponentialRampToValueAtTime(520 + tension * 260, now + 0.045);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.035, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

function playUntieSound() {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 1. Airy silk + paper rustle whoosh (bandpass-filtered noise)
  const dur = 0.58;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.08 * white) / 1.08;
    data[i] = last * 2.4;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(700, now);
  filter.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
  filter.frequency.exponentialRampToValueAtTime(950, now + dur);
  filter.Q.value = 1.4;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, now);
  nGain.gain.linearRampToValueAtTime(0.09, now + 0.07);
  nGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  noise.connect(filter).connect(nGain).connect(ctx.destination);
  noise.start(now);

  // 2. Soft pastel music-box sparkle arpeggio (C6 - E6 - G6 - B6 - D7)
  const notes = [1046.5, 1318.5, 1568.0, 1975.5, 2349.3];
  notes.forEach((freq, idx) => {
    const t0 = now + idx * 0.048;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.032 - idx * 0.003, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.38);
  });
}

let lastThudAt = 0;
function playSoftLandSound(speed: number) {
  const ctx = getAudio();
  if (!ctx) return;
  const nowMs = performance.now();
  if (nowMs - lastThudAt < 55) return;
  lastThudAt = nowMs;
  const now = ctx.currentTime;
  const vol = Math.min(0.045, Math.max(0.008, speed * 0.009));
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(165 + Math.random() * 65, now);
  osc.frequency.exponentialRampToValueAtTime(68, now + 0.075);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(vol, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.09);
}

const HOP_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
let hopNoteIdx = 0;
function playHopSound() {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const freq = HOP_SCALE[hopNoteIdx++ % HOP_SCALE.length];
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq * 0.92, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.09);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.042, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

function playRetieSound() {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((freq, idx) => {
    const t0 = now + idx * 0.065;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.028, t0 + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.36);
  });
}

/* ---------- Math & Easing Helpers ---------- */
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

function easeOutCubic(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

function easeOutBack(t: number) {
  const u = Math.max(0, Math.min(1, t));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

type StemRec = {
  unit: THREE.Group;
  parent: THREE.Object3D;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  headLocal: THREE.Vector3;
  footLocal: THREE.Vector3;
  bloomRadius: number;
  radialDir: THREE.Vector3;
  index: number;
  body: RapierNS.RigidBody | null;
  colliders: RapierNS.Collider[];
  invParentInPivot: THREE.Matrix4;
  wasAirborne: boolean;
};

type SheetRec = {
  mesh: THREE.Mesh;
  origMat: THREE.Material | THREE.Material[];
  clonedMats: THREE.Material[];
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  fromScale: THREE.Vector3;
  fromOpacity: number;
  centroid: THREE.Vector3;
  angle: number;
  inner: boolean;
  sleeve: boolean;
  delay: number;
  vel: THREE.Vector3;
  disp: THREE.Vector3;
  rotEuler: THREE.Euler;
  rotVel: THREE.Vector3;
  flutterPhase: number;
  flutterFreq: number;
};

type LeafRec = {
  mesh: THREE.Mesh;
  parent: THREE.Object3D;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  pivotPos: THREE.Vector3;
  invParentInPivot: THREE.Matrix4;
  angle: number;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  landed: boolean;
  flutterPhase: number;
};

type FillerRec = {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromScale: THREE.Vector3;
  meshes: { mesh: THREE.Mesh; origMat: THREE.Material | THREE.Material[]; clones: THREE.Material[] }[];
};

type BowPartRec = {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  kind: "loop" | "tail" | "knot";
  side: number;
};

type ClonedEntry = {
  mesh: THREE.Mesh;
  origMat: THREE.Material | THREE.Material[];
  clones: THREE.Material[];
};

export function createBouquetPhysics(opts: {
  root: THREE.Object3D;
  pivot: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  floor: number;
  onBurst: (originWorld: THREE.Vector3, count: number, scale: number) => void;
  onStateChange?: (state: BouquetPhysicsState) => void;
}): BouquetPhysicsController | null {
  const { root, pivot, camera, canvas, floor, onBurst, onStateChange } = opts;

  // Discover tagged bouquet parts (stems, wrap sheets, leaves, filler, ribbon bow & band)
  const stems: StemRec[] = [];
  const sheets: SheetRec[] = [];
  const leaves: LeafRec[] = [];
  const fillers: FillerRec[] = [];
  let bowGroup: THREE.Object3D | null = null;
  let bandMesh: THREE.Mesh | null = null;

  root.traverse(o => {
    if (o.userData?.bouquetStem && o instanceof THREE.Group && o.parent) {
      stems.push({
        unit: o,
        parent: o.parent,
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        headLocal: (o.userData.headLocal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, 0.85, 0),
        footLocal: (o.userData.footLocal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, -1.0, 0),
        bloomRadius: (o.userData.bloomRadius as number | undefined) ?? 0.18,
        radialDir: (o.userData.radialDir as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(1, 0, 0),
        index: (o.userData.stemIndex as number | undefined) ?? stems.length,
        body: null,
        colliders: [],
        invParentInPivot: new THREE.Matrix4(),
        wasAirborne: true,
      });
    } else if (o.userData?.wrapSheet && o instanceof THREE.Mesh) {
      o.geometry.computeBoundingBox();
      const centroid = new THREE.Vector3();
      o.geometry.boundingBox?.getCenter(centroid);
      const angle = typeof o.userData.wrapAngle === "number"
        ? o.userData.wrapAngle
        : Math.atan2(centroid.x, centroid.z);
      sheets.push({
        mesh: o,
        origMat: o.material,
        clonedMats: [],
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        fromScale: o.scale.clone(),
        fromOpacity: 0,
        centroid,
        angle,
        inner: Boolean(o.userData.wrapInner),
        sleeve: Boolean(o.userData.wrapSleeve),
        delay: 0,
        vel: new THREE.Vector3(),
        disp: new THREE.Vector3(),
        rotEuler: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        flutterPhase: (sheets.length * 1.73) % (Math.PI * 2),
        flutterFreq: 3.4 + (sheets.length % 5) * 0.45,
      });
    } else if (o.userData?.bouquetLeaf && o instanceof THREE.Mesh && o.parent) {
      leaves.push({
        mesh: o,
        parent: o.parent,
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        pivotPos: new THREE.Vector3(),
        invParentInPivot: new THREE.Matrix4(),
        angle: (o.userData.leafAngle as number | undefined) ?? 0,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        landed: false,
        flutterPhase: leaves.length * 1.37,
      });
    } else if (o.userData?.bouquetFiller) {
      const meshes: FillerRec["meshes"] = [];
      o.traverse(child => {
        if (child instanceof THREE.Mesh) {
          meshes.push({ mesh: child, origMat: child.material, clones: [] });
        }
      });
      fillers.push({
        obj: o,
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromScale: o.scale.clone(),
        meshes,
      });
    } else if (o.userData?.ribbonBow && !bowGroup) {
      bowGroup = o;
    } else if (o.userData?.ribbonBand && o instanceof THREE.Mesh && !bandMesh) {
      bandMesh = o;
    }
  });

  // Require stems + ribbon bow + wrap sheets so this only activates on genuine wrapped bouquets.
  if (!stems.length || !bowGroup || !sheets.length) return null;

  // Pre-warm Rapier3D WASM silently in the background so untying is instant!
  preloadRapier()?.catch(() => {});

  const bow = bowGroup as THREE.Object3D;
  const bowBasePos = bow.position.clone();
  const bowBaseQuat = bow.quaternion.clone();
  const bowBaseScale = bow.scale.clone();
  const bowFromPos = bowBasePos.clone();
  const bowFromQuat = bowBaseQuat.clone();
  const bowFromScale = bowBaseScale.clone();
  const bowParts: BowPartRec[] = [];
  const bowMeshes: ClonedEntry[] = [];
  bow.traverse(child => {
    if (child instanceof THREE.Mesh) {
      bowMeshes.push({ mesh: child, origMat: child.material, clones: [] });
    }
    if (typeof child.userData?.bowLoop === "number") {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "loop", side: child.userData.bowLoop });
    } else if (typeof child.userData?.bowTail === "number") {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "tail", side: child.userData.bowTail });
    } else if (child.userData?.bowKnot) {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "knot", side: 0 });
    }
  });

  const bandBasePos = bandMesh ? (bandMesh as THREE.Mesh).position.clone() : new THREE.Vector3();
  const bandBaseScale = bandMesh ? (bandMesh as THREE.Mesh).scale.clone() : new THREE.Vector3(1, 1, 1);
  const bandClone: ClonedEntry | null = bandMesh ? { mesh: bandMesh, origMat: (bandMesh as THREE.Mesh).material, clones: [] } : null;

  // State
  let state: BouquetPhysicsState = "tied";
  let groundedBlend = 0;
  let hoveredBow = false;
  let pullStart = { x: 0, y: 0 };
  let pullOffset = { x: 0, y: 0 };
  let pullTension = 0;
  let playedTug = false;
  let untieElapsed = 0;
  let retieElapsed = 0;
  const RETIE_DUR = 0.92;
  let bowVel = new THREE.Vector3();
  let bowRotVel = new THREE.Vector3();
  let bowEuler = new THREE.Euler();
  let disposed = false;

  // Rapier3D physics world state
  let world: RapierNS.World | null = null;
  let rapierAccumulator = 0;
  let interFlowerCollisionEnabled = false;
  let pendingUntie = false;

  // Scratch objects (zero GC allocations per frame)
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpV3 = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpQ2 = new THREE.Quaternion();
  const tmpM = new THREE.Matrix4();
  const tmpM2 = new THREE.Matrix4();
  const invPivot = new THREE.Matrix4();
  const tmpScale = new THREE.Vector3();

  // Collision group bitmasks:
  // Floor & walls: membership 0x0001, filter 0xFFFF
  // Flowers phase 1 (0..0.16s, graceful bloom opening): membership 0x0002, filter 0x0001 (floor only — zero overlap explosion!)
  // Flowers phase 2 (>0.16s, full tumbling & stacking): membership 0x0002, filter 0x0003 (floor + all other flowers!)
  const GROUPS_FLOOR = (0x0001 << 16) | 0xffff;
  const GROUPS_FLOWER_OPEN = (0x0002 << 16) | 0x0001;
  const GROUPS_FLOWER_FULL = (0x0002 << 16) | 0x0003;

  const setState = (next: BouquetPhysicsState) => {
    if (state === next) return;
    state = next;
    onStateChange?.(next);
  };

  /** Clones a mesh's material(s) so opacity can animate smoothly without mutating shared Kit materials. */
  const cloneForFade = (entry: ClonedEntry) => {
    if (entry.clones.length) return;
    const list = Array.isArray(entry.origMat) ? entry.origMat : [entry.origMat];
    entry.clones = list.map(m => {
      const c = m.clone();
      c.transparent = true;
      return c;
    });
    entry.mesh.material = Array.isArray(entry.origMat) ? entry.clones : entry.clones[0];
  };

  const setEntryOpacity = (entry: ClonedEntry, opacity: number) => {
    const clamped = Math.max(0, Math.min(1, opacity));
    for (const m of entry.clones) {
      m.opacity = clamped;
      m.depthWrite = clamped > 0.96;
    }
    entry.mesh.visible = clamped > 0.015;
  };

  const restoreEntry = (entry: ClonedEntry) => {
    if (entry.clones.length) {
      entry.mesh.material = entry.origMat;
      for (const c of entry.clones) c.dispose();
      entry.clones = [];
    }
    entry.mesh.visible = true;
  };

  const restoreAllMaterials = () => {
    for (const s of sheets) {
      if (s.clonedMats.length) {
        s.mesh.material = s.origMat;
        for (const c of s.clonedMats) c.dispose();
        s.clonedMats = [];
      }
      s.mesh.visible = true;
    }
    for (const b of bowMeshes) restoreEntry(b);
    if (bandClone) restoreEntry(bandClone);
    for (const f of fillers) {
      for (const m of f.meshes) restoreEntry(m);
      f.obj.visible = true;
    }
  };

  const freeRapierWorld = () => {
    if (world) {
      try { world.free(); } catch { /* already freed */ }
      world = null;
    }
    for (const s of stems) {
      s.body = null;
      s.colliders = [];
    }
  };

  const projectPoint = (worldPos: THREE.Vector3, rect: DOMRect) => {
    tmpV2.copy(worldPos).project(camera);
    return {
      x: ((tmpV2.x + 1) / 2) * rect.width,
      y: ((1 - tmpV2.y) / 2) * rect.height,
      z: tmpV2.z,
    };
  };

  const isOverBow = (clientX: number, clientY: number): boolean => {
    if (state !== "tied" && state !== "pulling") return false;
    if (!bow.visible) return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    camera.updateMatrixWorld();
    bow.updateMatrixWorld(true);
    bow.getWorldPosition(tmpV);
    const center = projectPoint(tmpV, rect);
    if (center.z < -1 || center.z > 1) return false;
    // Measure bow visual half-radius on screen (snug around the ribbon bow so flowers above still tap cleanly!)
    tmpV3.copy(tmpV).x += 0.34;
    const edge = projectPoint(tmpV3, rect);
    const r = Math.max(36, Math.min(64, Math.hypot(edge.x - center.x, edge.y - center.y) * 1.12));
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return Math.hypot(px - center.x, py - center.y) <= r;
  };

  const pickFallenStem = (clientX: number, clientY: number): StemRec | null => {
    if (state !== "untied" || !world) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false ? null : null;
    camera.updateMatrixWorld();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: StemRec | null = null;
    let bestDist = Infinity;
    for (const s of stems) {
      if (!s.body) continue;
      // Check bloom head AND stem center so tapping anywhere on a fallen flower hops it!
      tmpV.copy(s.headLocal).applyMatrix4(s.unit.matrixWorld);
      const headPt = projectPoint(tmpV, rect);
      const dHead = Math.hypot(px - headPt.x, py - headPt.y);
      s.unit.getWorldPosition(tmpV);
      const midPt = projectPoint(tmpV, rect);
      const dMid = Math.hypot(px - midPt.x, py - midPt.y);
      const d = Math.min(dHead, dMid);
      if (d < 46 && d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  };

  const spawnRapierBodies = (R: typeof RapierNS) => {
    if (disposed || state !== "untied") return;
    freeRapierWorld();

    world = new R.World({ x: 0, y: -9.81, z: 0 });
    rapierAccumulator = 0;
    interFlowerCollisionEnabled = false;

    // 1. Studio floor plane right at y = floor (top face at y = floor)
    const floorBody = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, floor - 0.25, 0));
    const floorCol = R.ColliderDesc.cuboid(14, 0.25, 14)
      .setFriction(0.76)
      .setRestitution(0.24)
      .setCollisionGroups(GROUPS_FLOOR);
    world.createCollider(floorCol, floorBody);

    // 2. Soft invisible outer arena ring (r = 2.15) so fallen flowers form a cozy, photogenic centerpiece pile!
    const WALL_N = 10;
    const WALL_R = 2.15;
    for (let i = 0; i < WALL_N; i++) {
      const a = (i / WALL_N) * Math.PI * 2;
      const wx = Math.cos(a) * WALL_R;
      const wz = Math.sin(a) * WALL_R;
      const q = tmpQ.setFromAxisAngle(UP, -a);
      const wb = world.createRigidBody(
        R.RigidBodyDesc.fixed()
          .setTranslation(wx, floor + 2.0, wz)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      );
      const wc = R.ColliderDesc.cuboid(0.2, 2.2, 1.3)
        .setFriction(0.35)
        .setRestitution(0.25)
        .setCollisionGroups(GROUPS_FLOOR);
      world.createCollider(wc, wb);
    }

    // 3. Spawn one compound dynamic rigid body per flower (stem capsule + bloom sphere!)
    pivot.updateMatrixWorld(true);
    invPivot.copy(pivot.matrixWorld).invert();

    for (let idx = 0; idx < stems.length; idx++) {
      const s = stems[idx];
      s.parent.updateMatrixWorld(true);
      // Store inverse of parent's transform in pivot space (constant once untied!)
      tmpM.multiplyMatrices(invPivot, s.parent.matrixWorld);
      s.invParentInPivot.copy(tmpM).invert();

      // Current transform of this flower in pivot space
      tmpM2.multiplyMatrices(invPivot, s.unit.matrixWorld);
      tmpM2.decompose(tmpV, tmpQ, tmpScale);

      const rbDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(tmpV.x, tmpV.y, tmpV.z)
        .setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w })
        .setLinearDamping(0.42)
        .setAngularDamping(0.55)
        .setCcdEnabled(true);
      const body = world.createRigidBody(rbDesc);

      // Compute exact stem capsule along footLocal -> neck
      const stemVec = tmpV2.copy(s.headLocal).sub(s.footLocal);
      const stemLen = Math.max(0.35, stemVec.length());
      const stemDir = stemVec.clone().normalize();
      const capRad = 0.025;
      const capHalfH = Math.max(0.1, stemLen * 0.44 - capRad);
      const capCenter = tmpV3.copy(s.footLocal).lerp(s.headLocal, 0.46);
      const capQ = tmpQ2.setFromUnitVectors(UP, stemDir);

      const stemCol = R.ColliderDesc.capsule(capHalfH, capRad)
        .setTranslation(capCenter.x, capCenter.y, capCenter.z)
        .setRotation({ x: capQ.x, y: capQ.y, z: capQ.z, w: capQ.w })
        .setDensity(0.75)
        .setFriction(0.36)
        .setRestitution(0.18)
        .setCollisionGroups(GROUPS_FLOWER_OPEN);

      // Bloom cushion sphere at the flower head (weighted slightly heavier so every bloom lays down gently!)
      const bloomRad = Math.max(0.095, s.bloomRadius * 0.68);
      const bloomCenter = tmpV3.copy(s.headLocal).addScaledVector(stemDir, bloomRad * 0.32);
      const bloomCol = R.ColliderDesc.ball(bloomRad)
        .setTranslation(bloomCenter.x, bloomCenter.y, bloomCenter.z)
        .setDensity(2.2)
        .setFriction(0.48)
        .setRestitution(0.22)
        .setCollisionGroups(GROUPS_FLOWER_OPEN);

      const c1 = world.createCollider(stemCol, body);
      const c2 = world.createCollider(bloomCol, body);
      s.body = body;
      s.colliders = [c1, c2];
      s.wasAirborne = true;

      // Graceful outward umbrella bloom-open velocity so flowers cascade into a lush, cozy pile on the studio floor!
      const radialLen = Math.hypot(s.radialDir.x, s.radialDir.z);
      const ang = radialLen > 0.04
        ? Math.atan2(s.radialDir.z, s.radialDir.x)
        : (idx / Math.max(1, stems.length)) * Math.PI * 2;
      const jitter = ((idx * 17) % 11) / 11;
      const outSpeed = 0.28 + Math.min(1.0, radialLen * 1.05) * 0.52 + jitter * 0.22;
      const upSpeed = 0.38 + (1 - Math.min(1, radialLen)) * 0.42 + jitter * 0.26;
      body.setLinvel(
        {
          x: Math.cos(ang) * outSpeed,
          y: upSpeed,
          z: Math.sin(ang) * outSpeed * 0.85 + 0.08,
        },
        true,
      );
      // Gentle outward tip torque so each flower cascades smoothly head-outward into a natural florist flat-lay!
      const tipSpeed = 1.0 + jitter * 1.15;
      body.setAngvel(
        {
          x: Math.sin(ang) * tipSpeed,
          y: (jitter - 0.5) * 1.2,
          z: -Math.cos(ang) * tipSpeed,
        },
        true,
      );
    }
  };

  const triggerUntie = () => {
    if (state === "untied" || state === "retying") return;
    setState("untied");
    untieElapsed = 0;
    pullTension = 0;
    hoveredBow = false;
    playedTug = false;
    playUntieSound();

    // Clone materials for smooth fade-out on wrap sheets, ribbon bow, waist band, and filler
    for (let i = 0; i < sheets.length; i++) {
      const s = sheets[i];
      if (!s.clonedMats.length) {
        const list = Array.isArray(s.origMat) ? s.origMat : [s.origMat];
        s.clonedMats = list.map(m => {
          const c = m.clone();
          c.transparent = true;
          return c;
        });
        s.mesh.material = Array.isArray(s.origMat) ? s.clonedMats : s.clonedMats[0];
      }
      s.disp.set(0, 0, 0);
      s.rotEuler.set(0, 0, 0);
      const jitter = ((i * 23) % 13) / 13;
      const outX = Math.sin(s.angle);
      const outZ = Math.cos(s.angle);
      // Outer wrap sheets peel & fly slightly earlier; inner tissue follows in a dreamy floating wave!
      s.delay = s.sleeve ? 0.08 : s.inner ? 0.05 + jitter * 0.08 : jitter * 0.05;
      if (s.sleeve) {
        s.vel.set(0.95, 1.35, -0.55);
        s.rotVel.set(1.1, 1.8, -0.9);
      } else {
        // Outward bloom-open + dreamy upward-right breeze so sheets visibly billow & fly up across the sky!
        const radSpeed = s.inner ? 1.55 + jitter * 0.75 : 2.1 + jitter * 0.95;
        s.vel.set(
          outX * radSpeed + 0.85 + jitter * 0.65,
          1.45 + jitter * 1.15 + (s.inner ? 0.35 : 0),
          outZ * radSpeed * 0.72 - 0.25,
        );
        s.rotVel.set(
          (outZ * 1.45) + (jitter - 0.5) * 1.1,
          (jitter - 0.5) * 2.2,
          (-outX * 1.55) + (jitter - 0.5) * 1.0,
        );
      }
    }

    for (const b of bowMeshes) cloneForFade(b);
    if (bandClone) cloneForFade(bandClone);
    for (const f of fillers) {
      for (const m of f.meshes) cloneForFade(m);
    }

    // Ribbon bow springs forward-right in a joyous untie flutter
    bowVel.set(1.35 + pullOffset.x * 0.012, 1.25 - pullOffset.y * 0.008, 1.15);
    bowRotVel.set(2.4, 3.6, -2.9);
    bowEuler.set(0, 0, 0);

    // Collar leaves catch a brief puff of air and flutter softly down onto the studio floor in pivot space
    pivot.updateMatrixWorld(true);
    invPivot.copy(pivot.matrixWorld).invert();
    leaves.forEach((l, i) => {
      const j = ((i * 19) % 11) / 11;
      l.parent.updateMatrixWorld(true);
      tmpM.multiplyMatrices(invPivot, l.parent.matrixWorld);
      l.invParentInPivot.copy(tmpM).invert();
      tmpM2.multiplyMatrices(invPivot, l.mesh.matrixWorld);
      l.pivotPos.setFromMatrixPosition(tmpM2);
      l.landed = false;
      l.vel.set(Math.sin(l.angle) * (1.25 + j * 0.85), 0.72 + j * 0.65, Math.cos(l.angle) * (1.25 + j * 0.85));
      l.spin.set((j - 0.5) * 3.8, (j - 0.5) * 2.8, (j - 0.5) * 3.8);
    });

    // Celebratory petal burst from the crown of the bouquet!
    root.updateMatrixWorld(true);
    tmpV.set(0, 0.15, 0).applyMatrix4(root.matrixWorld);
    onBurst(tmpV.clone(), 34, 0.78);

    // Spawn Rapier3D physics immediately if preloaded, else the instant WASM finishes initializing
    if (rapierReady) {
      pendingUntie = false;
      spawnRapierBodies(rapierReady);
    } else {
      pendingUntie = true;
      preloadRapier()?.then(R => {
        if (pendingUntie && state === "untied" && !disposed) {
          pendingUntie = false;
          spawnRapierBodies(R);
        }
      }).catch(() => {});
    }
  };

  const triggerRetie = () => {
    if (state !== "untied") return;
    pendingUntie = false;
    freeRapierWorld();
    setState("retying");
    retieElapsed = 0;
    playRetieSound();

    // Snapshot every stem's current settled local transform for smooth magnetic flight back
    for (const s of stems) {
      s.fromPos.copy(s.unit.position);
      s.fromQuat.copy(s.unit.quaternion);
    }
    for (const l of leaves) {
      l.fromPos.copy(l.mesh.position);
      l.fromQuat.copy(l.mesh.quaternion);
    }
    for (const sh of sheets) {
      sh.fromPos.copy(sh.mesh.position);
      sh.fromQuat.copy(sh.mesh.quaternion);
      sh.fromScale.copy(sh.mesh.scale);
      sh.fromOpacity = sh.clonedMats[0]?.opacity ?? 0;
      sh.mesh.visible = true;
    }
    for (const f of fillers) {
      f.fromPos.copy(f.obj.position);
      f.fromScale.copy(f.obj.scale);
      f.obj.visible = true;
      for (const m of f.meshes) m.mesh.visible = true;
    }
    bowFromPos.copy(bow.position);
    bowFromQuat.copy(bow.quaternion);
    bowFromScale.copy(bow.scale);
    for (const b of bowMeshes) b.mesh.visible = true;
    if (bandClone) bandClone.mesh.visible = true;
  };

  const resetBowParts = () => {
    for (const p of bowParts) {
      p.obj.position.copy(p.basePos);
      p.obj.rotation.copy(p.baseRot);
      p.obj.scale.copy(p.baseScale);
    }
  };

  return {
    get state() { return state; },
    get grabbing() { return state === "pulling"; },
    get groundedBlend() { return groundedBlend; },

    hover(clientX: number, clientY: number) {
      if (state === "tied") {
        const hit = isOverBow(clientX, clientY);
        hoveredBow = hit;
        return hit ? "grab" : null;
      }
      hoveredBow = false;
      if (state === "untied") {
        return pickFallenStem(clientX, clientY) ? "pointer" : null;
      }
      return null;
    },

    pointerDown(clientX: number, clientY: number) {
      if (state !== "tied") return false;
      if (!isOverBow(clientX, clientY)) return false;
      setState("pulling");
      pullStart = { x: clientX, y: clientY };
      pullOffset = { x: 0, y: 0 };
      pullTension = 0;
      playedTug = false;
      getAudio(); // unlock audio on user gesture
      return true;
    },

    pointerMove(clientX: number, clientY: number) {
      if (state !== "pulling") return false;
      pullOffset.x = clientX - pullStart.x;
      pullOffset.y = clientY - pullStart.y;
      const dist = Math.hypot(pullOffset.x, pullOffset.y);
      pullTension = Math.min(1, dist / 64);
      if (pullTension > 0.32 && !playedTug) {
        playedTug = true;
        playTugSound(pullTension);
      }
      // Pulling far enough snaps the ribbon bow untied right in your hand!
      if (dist >= 64) {
        triggerUntie();
      }
      return true;
    },

    pointerUp(clientX: number, clientY: number, cancelled = false) {
      if (state !== "pulling") return false;
      if (cancelled) {
        pullTension = 0;
        bow.position.copy(bowBasePos);
        bow.quaternion.copy(bowBaseQuat);
        bow.scale.copy(bowBaseScale);
        resetBowParts();
        setState("tied");
        return true;
      }
      const dist = Math.hypot(clientX - pullStart.x, clientY - pullStart.y);
      // Both an effortless tap on the bow AND a pull release untie the ribbon cleanly!
      if (dist >= 16 || dist < 16) {
        triggerUntie();
      }
      return true;
    },

    tapFallen(clientX: number, clientY: number) {
      if (state !== "untied" || !world) return false;
      const hit = pickFallenStem(clientX, clientY);
      if (!hit || !hit.body) return false;
      // Apply a playful upward + sideways hop impulse & spin so the flower bounces and knocks neighbors!
      const rx = (Math.random() - 0.5) * 1.1;
      const rz = (Math.random() - 0.5) * 1.1;
      hit.body.applyImpulse({ x: rx, y: 2.35 + Math.random() * 0.65, z: rz }, true);
      hit.body.applyTorqueImpulse(
        {
          x: (Math.random() - 0.5) * 0.45,
          y: (Math.random() - 0.5) * 0.35,
          z: (Math.random() - 0.5) * 0.45,
        },
        true,
      );
      playHopSound();
      tmpV.copy(hit.headLocal).applyMatrix4(hit.unit.matrixWorld);
      onBurst(tmpV.clone(), 12, 0.38);
      return true;
    },

    untie() {
      triggerUntie();
    },

    retie() {
      triggerRetie();
    },

    update(dt: number, elapsed: number) {
      if (disposed) return;

      // Smoothly transition floating bob blend (0 = tied floating, 1 = untied resting on floor)
      const targetGround = state === "untied" ? 1 : 0;
      groundedBlend += (targetGround - groundedBlend) * (1 - Math.exp(-dt * 7));

      if (state === "tied") {
        // Subtle cute hover flutter on the ribbon bow loops (ZERO visual change when not hovering!)
        const targetAmp = hoveredBow ? 1 : 0;
        for (const p of bowParts) {
          if (p.kind === "loop") {
            const wiggle = targetAmp * Math.sin(elapsed * 9.5 + p.side * 0.8) * 0.085;
            const targetZ = p.baseRot.z + wiggle;
            const targetS = 1 + targetAmp * 0.055;
            p.obj.rotation.z += (targetZ - p.obj.rotation.z) * (1 - Math.exp(-dt * 14));
            p.obj.scale.x += (p.baseScale.x * targetS - p.obj.scale.x) * (1 - Math.exp(-dt * 14));
            p.obj.scale.y += (p.baseScale.y * targetS - p.obj.scale.y) * (1 - Math.exp(-dt * 14));
          } else if (p.kind === "tail") {
            const sway = targetAmp * Math.sin(elapsed * 7.5 + p.side) * 0.06;
            p.obj.rotation.z += (p.baseRot.z + sway - p.obj.rotation.z) * (1 - Math.exp(-dt * 14));
          }
        }
        bow.position.lerp(bowBasePos, 1 - Math.exp(-dt * 14));
        bow.scale.lerp(bowBaseScale, 1 - Math.exp(-dt * 14));
        return;
      }

      if (state === "pulling") {
        // Elastic pull deformation toward the user's pointer before snapping untied!
        const dx = Math.max(-0.18, Math.min(0.18, pullOffset.x * 0.0024));
        const dy = Math.max(-0.14, Math.min(0.14, -pullOffset.y * 0.0022));
        bow.position.set(
          bowBasePos.x + dx,
          bowBasePos.y + dy,
          bowBasePos.z + pullTension * 0.12,
        );
        for (const p of bowParts) {
          if (p.kind === "loop") {
            p.obj.scale.set(
              p.baseScale.x * (1 + pullTension * 0.34),
              p.baseScale.y * (1 - pullTension * 0.14),
              p.baseScale.z,
            );
            p.obj.rotation.z = p.baseRot.z - p.side * pullTension * 0.22;
          } else if (p.kind === "tail") {
            p.obj.rotation.z = p.baseRot.z + p.side * pullTension * 0.28;
          }
        }
        return;
      }

      if (state === "untied") {
        untieElapsed += dt;

        // 1. Step Rapier3D physics at a fixed 60 Hz timestep for rock-solid determinism!
        if (world) {
          // Turn on flower-to-flower collisions after 0.28s once stems have cleared the tight tie-waist!
          if (!interFlowerCollisionEnabled && untieElapsed >= 0.28) {
            interFlowerCollisionEnabled = true;
            for (const s of stems) {
              for (const c of s.colliders) c.setCollisionGroups(GROUPS_FLOWER_FULL);
            }
          }

          rapierAccumulator = Math.min(0.08, rapierAccumulator + dt);
          const STEP = 1 / 60;
          while (rapierAccumulator >= STEP) {
            world.timestep = STEP;
            world.step();
            rapierAccumulator -= STEP;
          }

          // Sync each Rapier3D dynamic body back into its stemUnit's local space!
          for (const s of stems) {
            if (!s.body) continue;
            const t = s.body.translation();
            const r = s.body.rotation();
            const lv = s.body.linvel();
            // Soft landing foley when a stem touches down on the floor
            if (s.wasAirborne && t.y < floor + 0.55 && Math.abs(lv.y) < 1.2 && untieElapsed > 0.22) {
              s.wasAirborne = false;
              playSoftLandSound(Math.hypot(lv.x, lv.y, lv.z) + 1.2);
            }
            tmpV.set(t.x, t.y, t.z);
            tmpQ.set(r.x, r.y, r.z, r.w);
            tmpM.compose(tmpV, tmpQ, ONE);
            tmpM2.multiplyMatrices(s.invParentInPivot, tmpM);
            tmpM2.decompose(s.unit.position, s.unit.quaternion, tmpScale);
          }
        }

        // 2. Animate waist ribbon band loosening & fading out quickly
        if (bandMesh && bandClone) {
          const u = Math.min(1, untieElapsed / 0.24);
          const e = easeOutCubic(u);
          (bandMesh as THREE.Mesh).scale.set(
            bandBaseScale.x * (1 + e * 0.5),
            bandBaseScale.y * (1 - e * 0.3),
            bandBaseScale.z * (1 + e * 0.5),
          );
          (bandMesh as THREE.Mesh).position.y = bandBasePos.y - e * 0.14;
          setEntryOpacity(bandClone, 1 - u * u);
        }

        // 3. Animate ribbon bow unraveling & fluttering away on the breeze
        if (untieElapsed < 1.65) {
          const drag = Math.exp(-dt * 1.45);
          bowVel.x = bowVel.x * drag + 0.55 * dt;
          bowVel.y = bowVel.y * drag + (0.65 + Math.sin(untieElapsed * 5.2) * 0.45) * dt;
          bowVel.z = bowVel.z * drag;
          bow.position.addScaledVector(bowVel, dt);
          bowEuler.x += bowRotVel.x * dt;
          bowEuler.y += bowRotVel.y * dt;
          bowEuler.z += bowRotVel.z * dt;
          bow.quaternion.copy(bowBaseQuat).multiply(tmpQ.setFromEuler(bowEuler));
          // Loops relax wide open as the bow comes untied
          const openAmt = Math.min(1, untieElapsed / 0.35);
          for (const p of bowParts) {
            if (p.kind === "loop") {
              p.obj.rotation.z = p.baseRot.z - p.side * openAmt * 0.55;
              p.obj.scale.x = p.baseScale.x * (1 + openAmt * 0.35);
            } else if (p.kind === "tail") {
              p.obj.rotation.z = p.baseRot.z + p.side * (0.45 * openAmt + Math.sin(untieElapsed * 9 + p.side) * 0.25);
            }
          }
          const bowFade = untieElapsed < 0.72 ? 1 : 1 - Math.min(1, (untieElapsed - 0.72) / 0.75);
          for (const b of bowMeshes) setEntryOpacity(b, bowFade);
        } else {
          for (const b of bowMeshes) setEntryOpacity(b, 0);
        }

        // 4. Animate EVERY wrapping paper sheet billowing outward & flying gracefully away in the breeze!
        for (const sh of sheets) {
          const localT = untieElapsed - sh.delay;
          if (localT <= 0) continue;
          if (localT > 2.55) {
            sh.mesh.visible = false;
            continue;
          }
          // Gentle aerodynamic breeze + paper flutter
          const drag = Math.exp(-dt * 1.05);
          const flutter = Math.sin(localT * sh.flutterFreq + sh.flutterPhase);
          const crossFlutter = Math.cos(localT * (sh.flutterFreq * 0.78) + sh.flutterPhase);
          sh.vel.x = sh.vel.x * drag + (1.15 + flutter * 0.55) * dt;
          sh.vel.y = sh.vel.y * drag + (1.45 + crossFlutter * 0.65) * dt;
          sh.vel.z = sh.vel.z * drag + (-0.35 + flutter * 0.35) * dt;
          sh.disp.addScaledVector(sh.vel, dt);

          sh.rotEuler.x += (sh.rotVel.x + flutter * 0.85) * dt;
          sh.rotEuler.y += (sh.rotVel.y + crossFlutter * 0.65) * dt;
          sh.rotEuler.z += (sh.rotVel.z + flutter * 0.7) * dt;
          tmpQ.setFromEuler(sh.rotEuler);

          // Rotate cleanly around the sheet's own centroid (zero geometry mutation!)
          tmpV.copy(sh.centroid).applyQuaternion(tmpQ);
          sh.mesh.position.copy(sh.basePos).add(sh.centroid).add(sh.disp).sub(tmpV);
          sh.mesh.quaternion.copy(sh.baseQuat).multiply(tmpQ);

          // Fade smoothly only after flying high & clear of the falling flowers!
          const fadeStart = 1.15;
          const fadeDur = 1.25;
          const alpha = localT < fadeStart ? 1 : Math.max(0, 1 - (localT - fadeStart) / fadeDur);
          for (const c of sh.clonedMats) {
            c.opacity = alpha;
            c.depthWrite = alpha > 0.96;
          }
          sh.mesh.visible = alpha > 0.015;
        }

        // 5. Collar leaves flutter softly out and settle flush onto the studio floor (y = floor + 0.025 in pivot space)
        for (const l of leaves) {
          if (l.landed) continue;
          const flutter = Math.sin(untieElapsed * 6.5 + l.flutterPhase);
          l.vel.x = l.vel.x * Math.exp(-dt * 1.55) + flutter * 0.3 * dt;
          l.vel.z = l.vel.z * Math.exp(-dt * 1.55) + Math.cos(untieElapsed * 5.2 + l.flutterPhase) * 0.28 * dt;
          l.vel.y = Math.max(-2.6, l.vel.y - 4.4 * dt);
          l.pivotPos.addScaledVector(l.vel, dt);
          if (l.pivotPos.y <= floor + 0.032) {
            l.pivotPos.y = floor + 0.032;
            l.landed = true;
            // Align leaf cleanly flat along the horizontal studio floor (YXZ: yaw around Y first, then lay flat +90°!)
            tmpQ.setFromEuler(new THREE.Euler(Math.PI * 0.5, l.angle, 0, "YXZ"));
            tmpM.compose(l.pivotPos, tmpQ, ONE);
            tmpM2.multiplyMatrices(l.invParentInPivot, tmpM);
            tmpM2.decompose(l.mesh.position, l.mesh.quaternion, tmpScale);
          } else {
            l.mesh.position.copy(l.pivotPos).applyMatrix4(l.invParentInPivot);
            l.mesh.rotation.x += l.spin.x * dt;
            l.mesh.rotation.y += l.spin.y * dt;
            l.mesh.rotation.z += l.spin.z * dt;
          }
        }

        // 6. Baby's breath / inner filler relaxes gently downward and dissolves softly into the petal burst
        for (const f of fillers) {
          const u = Math.min(1, untieElapsed / 0.62);
          const e = easeOutCubic(u);
          f.obj.position.y = f.basePos.y - e * 0.55;
          f.obj.scale.setScalar(1 + e * 0.16);
          const alpha = Math.max(0, 1 - u * u);
          for (const m of f.meshes) setEntryOpacity(m, alpha);
          if (alpha <= 0.015) f.obj.visible = false;
        }
        return;
      }

      if (state === "retying") {
        retieElapsed += dt;
        const u = Math.min(1, retieElapsed / RETIE_DUR);
        const e = easeOutCubic(u);
        const spring = u < 1 ? easeOutBack(Math.min(1, u * 1.04)) : 1;

        // 1. Every fallen flower magnetically swoops back into its exact tied bouquet pose!
        for (const s of stems) {
          const stagger = Math.min(0.18, (s.index % 6) * 0.025);
          const su = Math.max(0, Math.min(1, (retieElapsed - stagger) / (RETIE_DUR - stagger)));
          const se = easeOutCubic(su);
          s.unit.position.lerpVectors(s.fromPos, s.basePos, se);
          // Graceful upward arc as each flower gathers back into the crown
          s.unit.position.y += Math.sin(su * Math.PI) * 0.28;
          s.unit.quaternion.slerpQuaternions(s.fromQuat, s.baseQuat, se);
        }

        // 2. Collar leaves glide back into the collar
        for (const l of leaves) {
          l.mesh.position.lerpVectors(l.fromPos, l.basePos, e);
          l.mesh.quaternion.slerpQuaternions(l.fromQuat, l.baseQuat, e);
        }

        // 3. Filler reappears softly inside the crown
        const fillU = Math.max(0, Math.min(1, (u - 0.18) / 0.65));
        for (const f of fillers) {
          f.obj.position.lerpVectors(f.fromPos, f.basePos, easeOutCubic(fillU));
          f.obj.scale.lerpVectors(f.fromScale, f.baseScale, easeOutCubic(fillU));
          for (const m of f.meshes) setEntryOpacity(m, fillU);
        }

        // 4. Wrapping sheets glide gracefully back around the stems and wrap snugly!
        const wrapU = Math.max(0, Math.min(1, (u - 0.14) / 0.74));
        const wrapE = easeOutCubic(wrapU);
        for (const sh of sheets) {
          // Bring them in from a tidy nearby halo rather than far off-screen so the wrap-back looks crisp & lush
          const nearX = sh.basePos.x + Math.sin(sh.angle) * 1.45;
          const nearY = sh.basePos.y + 0.95;
          const nearZ = sh.basePos.z + Math.cos(sh.angle) * 1.25;
          tmpV.set(nearX, nearY, nearZ);
          sh.mesh.position.lerpVectors(tmpV, sh.basePos, wrapE);
          sh.mesh.quaternion.slerpQuaternions(sh.fromQuat, sh.baseQuat, wrapE);
          sh.mesh.scale.lerpVectors(sh.fromScale, sh.baseScale, wrapE);
          const alpha = Math.min(1, Math.max(sh.fromOpacity, wrapU * 1.35));
          for (const c of sh.clonedMats) {
            c.opacity = alpha;
            c.depthWrite = alpha > 0.96;
          }
          sh.mesh.visible = true;
        }

        // 5. Ribbon band & satin bow cinch neatly back onto the waist with a crisp spring pop!
        const bowU = Math.max(0, Math.min(1, (u - 0.42) / 0.58));
        const bowE = easeOutCubic(bowU);
        if (bandMesh && bandClone) {
          (bandMesh as THREE.Mesh).position.lerpVectors(
            tmpV.set(bandBasePos.x, bandBasePos.y - 0.15, bandBasePos.z),
            bandBasePos,
            bowE,
          );
          (bandMesh as THREE.Mesh).scale.set(
            THREE.MathUtils.lerp(bandBaseScale.x * 1.3, bandBaseScale.x, bowE),
            THREE.MathUtils.lerp(bandBaseScale.y * 0.8, bandBaseScale.y, bowE),
            THREE.MathUtils.lerp(bandBaseScale.z * 1.3, bandBaseScale.z, bowE),
          );
          setEntryOpacity(bandClone, bowU);
        }
        tmpV.set(bowBasePos.x + 0.45, bowBasePos.y + 0.35, bowBasePos.z + 0.6);
        bow.position.lerpVectors(tmpV, bowBasePos, bowE);
        bow.quaternion.slerpQuaternions(bowFromQuat, bowBaseQuat, bowE);
        bow.scale.copy(bowBaseScale).multiplyScalar(0.75 + 0.25 * Math.min(1.06, spring));
        for (const p of bowParts) {
          p.obj.rotation.z = THREE.MathUtils.lerp(p.obj.rotation.z, p.baseRot.z, bowE);
          p.obj.scale.lerp(p.baseScale, bowE);
        }
        for (const b of bowMeshes) setEntryOpacity(b, bowU);

        if (u >= 1) {
          // Restore exact original transforms & shared materials (zero drift!)
          for (const s of stems) {
            s.unit.position.copy(s.basePos);
            s.unit.quaternion.copy(s.baseQuat);
          }
          for (const l of leaves) {
            l.mesh.position.copy(l.basePos);
            l.mesh.quaternion.copy(l.baseQuat);
          }
          for (const sh of sheets) {
            sh.mesh.position.copy(sh.basePos);
            sh.mesh.quaternion.copy(sh.baseQuat);
            sh.mesh.scale.copy(sh.baseScale);
          }
          for (const f of fillers) {
            f.obj.position.copy(f.basePos);
            f.obj.quaternion.copy(f.baseQuat);
            f.obj.scale.copy(f.baseScale);
          }
          if (bandMesh) {
            (bandMesh as THREE.Mesh).position.copy(bandBasePos);
            (bandMesh as THREE.Mesh).scale.copy(bandBaseScale);
          }
          bow.position.copy(bowBasePos);
          bow.quaternion.copy(bowBaseQuat);
          bow.scale.copy(bowBaseScale);
          resetBowParts();
          restoreAllMaterials();
          setState("tied");
        }
      }
    },

    dispose() {
      disposed = true;
      pendingUntie = false;
      freeRapierWorld();
      restoreAllMaterials();
    },
  };
}
