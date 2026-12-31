// Real Rapier3D physics + tactile pull-to-untie satin ribbon + flying wrapping paper for all wrapped bouquets.
// Performance-first architecture (ZERO material clones, ZERO transparent shader recompiles on untie!):
//   1. The bow knot stays anchored on the bouquet waist while a pre-allocated live 3D silk ribbon strip
//      stretches directly from the knot to your exact 3D mouse cursor.
//   2. Pulling outward visibly shrinks the grabbed loop through the knot into the lengthening silk tail.
//      Releasing halfway recoils elastically back into a tied bow; pulling all the way (or tapping) unties it!
//   3. Once untied, the silk ribbon whips free, the wrapping paper catches an upward breeze and flies away,
//      and every flower drops onto the studio floor under fast Rapier3D rigid-body physics.
//   4. Tapping any fallen flower hops it with real Rapier3D impulses; "Re-tie bouquet" glides everything back.
import * as THREE from "three";
import type * as RapierNS from "@dimforge/rapier3d-compat";

export type BouquetPhysicsState = "tied" | "pulling" | "untied" | "retying";

export type BouquetPhysicsController = {
  readonly state: BouquetPhysicsState;
  /** True while the user is actively pulling the ribbon or waving a held flower (pauses camera orbit). */
  readonly grabbing: boolean;
  /** True while a single plucked flower is presented in front of the viewer. */
  readonly holdingFlower: boolean;
  /** True whenever any flower in the bouquet (held or returned) has plucked/missing petals. */
  readonly hasPluckedPetals: boolean;
  /** World-space distance from the camera to the currently held flower (for smooth cinematic DoF focus rack). */
  readonly heldFlowerFocusDist: number | null;
  /** 0 when tied (floating bob active), smoothly transitions to 1 when untied (grounded on floor). */
  readonly groundedBlend: number;
  /** Checks whether client pointer coordinates are over the ribbon bow, held flower, tied flower, or fallen flower. */
  hover(clientX: number, clientY: number): "grab" | "pointer" | null;
  /** Attempts to grab the ribbon bow or the currently held single flower. Returns true if claimed. */
  pointerDown(clientX: number, clientY: number): boolean;
  /** Updates live ribbon pull or waves the held single flower with smooth wind-swoosh audio. */
  pointerMove(clientX: number, clientY: number): boolean;
  /** Finishes a ribbon pull or held-flower drag. */
  pointerUp(clientX: number, clientY: number, cancelled?: boolean): boolean;
  /** Handles a quick click/tap while tied: plucks a flower to your front, or returns a held flower to the bouquet. */
  tapTiedFlower(clientX: number, clientY: number): boolean;
  /** Hops a fallen flower on the studio floor with a playful Rapier3D impulse. */
  tapFallen(clientX: number, clientY: number): boolean;
  /** Smoothly returns the currently held single flower back into its exact bouquet slot (preserving plucked petals!). */
  returnFlower(): void;
  /** Restores all plucked/missing petals across the held flower and bouquet back to full bloom. */
  restorePetals(): void;
  /** Triggers the smooth pull-through untie animation programmatically. */
  untie(): void;
  /** Smoothly flies all fallen flowers, wrapping sheets, and the ribbon bow back into a tied bouquet. */
  retie(): void;
  /** Advances ribbon untie kinematics, held-flower motion, Rapier3D physics, flying wrappers, and re-tie animation. */
  update(dt: number, elapsed: number): void;
  /** Frees Rapier3D WASM memory and pre-allocated live ribbon geometry cleanly. */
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

/* ---------- Real Studio Acoustic Foley (Paper, Silk Ribbon, Wind Swoosh & Botanical Brush — ZERO synthetic beeps!) ---------- */
type FoleyKey = "ribbonSlide" | "paperUnwrap" | "flowerRustle" | "stemLand" | "windSwoosh";
const FOLEY_URLS: Record<FoleyKey, string> = {
  ribbonSlide: "/audio/ribbon-slide.wav",
  paperUnwrap: "/audio/paper-unwrap.wav",
  flowerRustle: "/audio/flower-rustle.wav",
  stemLand: "/audio/stem-land.wav",
  windSwoosh: "/audio/wind-swoosh.wav",
};

let sharedAudioCtx: AudioContext | null = null;
const foleyBuffers: Partial<Record<FoleyKey, AudioBuffer>> = {};
let foleyPreloadStarted = false;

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

export function preloadFoleyBuffers() {
  if (typeof window === "undefined" || foleyPreloadStarted || typeof fetch === "undefined") return;
  foleyPreloadStarted = true;
  const ctx = getAudio();
  if (!ctx) return;
  (Object.keys(FOLEY_URLS) as FoleyKey[]).forEach(key => {
    fetch(FOLEY_URLS[key])
      .then(res => (res.ok ? res.arrayBuffer() : null))
      .then(arr => (arr ? ctx.decodeAudioData(arr) : null))
      .then(buf => { if (buf) foleyBuffers[key] = buf; })
      .catch(() => {});
  });
}

function playFoleyClip(
  key: FoleyKey,
  opts: { volume: number; rate?: number; delay?: number; lowpass?: number; offset?: number; duration?: number },
) {
  const ctx = getAudio();
  if (!ctx) return;
  const buf = foleyBuffers[key];
  if (!buf) return;
  const startAt = ctx.currentTime + (opts.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;

  let out: AudioNode = src;
  if (opts.lowpass) {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = opts.lowpass;
    lp.Q.value = 0.6;
    out.connect(lp);
    out = lp;
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(opts.volume, startAt);
  out.connect(gain).connect(ctx.destination);
  if (opts.duration !== undefined) {
    src.start(startAt, opts.offset ?? 0, opts.duration);
  } else {
    src.start(startAt, opts.offset ?? 0);
  }
}

/** Gentle real silk-on-paper glide as the user pulls the ribbon tail through the knot. */
function playTugSound(tension: number) {
  playFoleyClip("ribbonSlide", {
    volume: 0.24 + Math.min(0.14, tension * 0.14),
    rate: 0.92 + Math.random() * 0.14 + tension * 0.08,
    lowpass: 2400 + tension * 700,
  });
}

/** Smooth ribbon release followed by crisp florist tissue wrapping sheets billowing open into the air. */
function playUntieSound() {
  // 1. Soft ribbon slip free from the knot
  playFoleyClip("ribbonSlide", {
    volume: 0.34,
    rate: 1.04 + Math.random() * 0.08,
    lowpass: 2900,
  });
  // 2. Primary crisp florist wrapping paper unfurl
  playFoleyClip("paperUnwrap", {
    volume: 0.44,
    rate: 0.96 + Math.random() * 0.08,
    delay: 0.045,
  });
  // 3. Soft secondary tissue sheet catching the breeze slightly after
  playFoleyClip("paperUnwrap", {
    volume: 0.22,
    rate: 1.12 + Math.random() * 0.08,
    delay: 0.15,
    lowpass: 4200,
  });
}

let lastThudAt = 0;
/** Subtle, organic muffled botanical/stem brush as fallen flowers settle onto the surface. */
function playSoftLandSound(speed: number) {
  const nowMs = performance.now();
  if (nowMs - lastThudAt < 85) return;
  lastThudAt = nowMs;
  const vol = Math.min(0.24, Math.max(0.08, speed * 0.045));
  playFoleyClip("stemLand", {
    volume: vol,
    rate: 0.86 + Math.random() * 0.26,
    lowpass: 1350 + Math.random() * 450,
  });
}

/** Delicate real petal & leaf brush rustle when tapping a flower to shed falling petals (exported for all scenes!). */
export function playPetalFallSound() {
  preloadFoleyBuffers();
  playFoleyClip("flowerRustle", {
    volume: 0.26 + Math.random() * 0.06,
    rate: 0.94 + Math.random() * 0.22,
    lowpass: 3500 + Math.random() * 900,
  });
}

function playHopSound() {
  playPetalFallSound();
}

/** Soft wrapping-paper gather & silk cinch when re-tying the bouquet. */
function playRetieSound() {
  playFoleyClip("paperUnwrap", {
    volume: 0.3,
    rate: 0.88,
    lowpass: 3200,
  });
  playFoleyClip("ribbonSlide", {
    volume: 0.32,
    rate: 0.98,
    delay: 0.34,
    lowpass: 2600,
  });
}

/** Gentle botanical slip when plucking a single flower out of the bouquet or tucking it back in. */
function playPluckSound(puttingBack = false) {
  playFoleyClip("flowerRustle", {
    volume: puttingBack ? 0.24 : 0.3,
    rate: puttingBack ? 0.9 : 1.06 + Math.random() * 0.08,
    lowpass: puttingBack ? 2800 : 3800,
  });
  playFoleyClip("ribbonSlide", {
    volume: 0.14,
    rate: puttingBack ? 0.86 : 1.02,
    delay: 0.03,
    lowpass: 2200,
  });
}

let lastSwooshAt = 0;
/** Cute, light real airy breeze swoosh triggered when waving a held single flower briskly through the air. */
function playWindSwoosh(intensity: number) {
  const nowMs = performance.now();
  if (nowMs - lastSwooshAt < 220) return;
  lastSwooshAt = nowMs;
  const k = Math.max(0, Math.min(1, intensity));
  playFoleyClip("windSwoosh", {
    volume: 0.24 + k * 0.24,
    rate: 0.94 + k * 0.24 + (Math.random() - 0.5) * 0.06,
    lowpass: 2600 + k * 1500,
  });
}

/* ---------- Math & Easing ---------- */
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

function easeOutCubic(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

function easeInOutCubic(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function easeOutBack(t: number) {
  const u = Math.max(0, Math.min(1, t));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

/* ---------- Pre-allocated Live 3D Silk Ribbon Strip (ZERO per-frame allocation, ZERO shader compile!) ---------- */
const RIBBON_SEGS = 24;

function createLiveRibbonMesh(material: THREE.Material, width: number) {
  const vertCount = (RIBBON_SEGS + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= RIBBON_SEGS; i++) {
    const v = i / RIBBON_SEGS;
    uvs[i * 4 + 0] = 0; uvs[i * 4 + 1] = v;
    uvs[i * 4 + 2] = 1; uvs[i * 4 + 3] = v;
    normals[i * 6 + 2] = 1;
    normals[i * 6 + 5] = 1;
    if (i < RIBBON_SEGS) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const normVec = new THREE.Vector3();
  const fwd = new THREE.Vector3(0, 0, 1);

  /** Updates the 3D silk ribbon strip in-place from `start` to `end` (zero allocations!). */
  const setCurve = (
    start: THREE.Vector3,
    ctrl1: THREE.Vector3,
    ctrl2: THREE.Vector3,
    end: THREE.Vector3,
    waveAmp = 0,
    wavePhase = 0,
  ) => {
    p0.copy(start); p1.copy(ctrl1); p2.copy(ctrl2); p3.copy(end);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const normAttr = geo.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i <= RIBBON_SEGS; i++) {
      const t = i / RIBBON_SEGS;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      // Cubic Bezier evaluation
      cur.set(
        omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x,
        omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y,
        omt2 * omt * p0.z + 3 * omt2 * t * p1.z + 3 * omt * t2 * p2.z + t2 * t * p3.z,
      );
      if (waveAmp > 0.0001) {
        const env = Math.sin(t * Math.PI);
        const w = Math.sin(t * 9.0 - wavePhase) * waveAmp * env;
        cur.y += w * 0.8;
        cur.z += Math.cos(t * 7.0 - wavePhase) * waveAmp * env * 0.55;
      }

      // Cubic Bezier derivative for smooth ribbon tangent
      tangent.set(
        3 * omt2 * (p1.x - p0.x) + 6 * omt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x),
        3 * omt2 * (p1.y - p0.y) + 6 * omt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y),
        3 * omt2 * (p1.z - p0.z) + 6 * omt * t * (p2.z - p1.z) + 3 * t2 * (p3.z - p2.z),
      );
      if (tangent.lengthSq() < 1e-6) {
        tangent.copy(cur).sub(prev);
        if (tangent.lengthSq() < 1e-6) tangent.set(1, -0.5, 0);
      }
      tangent.normalize();
      prev.copy(cur);

      // Compute ribbon width vector perpendicular to tangent and facing forward (+z) with subtle graceful silk twist
      const twist = Math.sin(t * Math.PI * 1.15) * 0.35;
      fwd.set(Math.sin(twist) * 0.35, Math.sin(twist) * 0.25, Math.cos(twist)).normalize();
      sideVec.crossVectors(tangent, fwd);
      if (sideVec.lengthSq() < 1e-4) sideVec.set(0, 1, 0);
      sideVec.normalize();
      normVec.crossVectors(sideVec, tangent).normalize();

      // Pinch slightly right at the knot (t ~ 0) and flare cleanly into full satin ribbon width
      const pinch = 0.42 + 0.58 * Math.min(1, t * 4.5);
      // Swallowtail notch feel at tip (t -> 1 tapers gracefully)
      const tip = t > 0.92 ? 1 - (t - 0.92) * 2.2 : 1;
      const halfW = width * 0.5 * pinch * Math.max(0.35, tip);

      const idx0 = i * 2;
      posAttr.setXYZ(idx0, cur.x - sideVec.x * halfW, cur.y - sideVec.y * halfW, cur.z - sideVec.z * halfW);
      posAttr.setXYZ(idx0 + 1, cur.x + sideVec.x * halfW, cur.y + sideVec.y * halfW, cur.z + sideVec.z * halfW);
      normAttr.setXYZ(idx0, normVec.x, normVec.y, normVec.z);
      normAttr.setXYZ(idx0 + 1, normVec.x, normVec.y, normVec.z);
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
  };

  return { mesh, geo, setCurve };
}

type StemRec = {
  unit: THREE.Group;
  parent: THREE.Object3D;
  headObj: THREE.Object3D | null;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  headLocal: THREE.Vector3;
  footLocal: THREE.Vector3;
  stemPoints: THREE.Vector3[];
  stemGirth: number;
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
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  fromScale: THREE.Vector3;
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
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  invParentInPivot: THREE.Matrix4;
  angle: number;
  body: RapierNS.RigidBody | null;
};

type FillerRec = {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  fromPos: THREE.Vector3;
  fromScale: THREE.Vector3;
};

type BowPartRec = {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  kind: "loop" | "tail" | "knot";
  side: number;
};

export function createBouquetPhysics(opts: {
  root: THREE.Object3D;
  pivot: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  floor: number;
  onBurst: (originWorld: THREE.Vector3, count: number, scale: number, mode?: "around" | "fall") => void;
  onStateChange?: (state: BouquetPhysicsState) => void;
  onHeldChange?: (holding: boolean) => void;
  onPluckedPetalsChange?: (hasPlucked: boolean) => void;
}): BouquetPhysicsController | null {
  const { root, pivot, camera, canvas, floor, onBurst, onStateChange, onHeldChange, onPluckedPetalsChange } = opts;

  const stems: StemRec[] = [];
  const sheets: SheetRec[] = [];
  const leaves: LeafRec[] = [];
  const fillers: FillerRec[] = [];
  let bowGroup: THREE.Object3D | null = null;
  let bandMesh: THREE.Mesh | null = null;

  root.traverse(o => {
    if (o.userData?.bouquetStem && o instanceof THREE.Group && o.parent) {
      const rawPts = o.userData.stemPoints as THREE.Vector3[] | undefined;
      stems.push({
        unit: o,
        parent: o.parent,
        headObj: (o.userData.headObj as THREE.Object3D | undefined) ?? o.children[0] ?? null,
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        headLocal: (o.userData.headLocal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, 0.85, 0),
        footLocal: (o.userData.footLocal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, -1.0, 0),
        stemPoints: rawPts ? rawPts.map(p => p.clone()) : [],
        stemGirth: (o.userData.stemGirth as number | undefined) ?? 0.02,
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
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        fromScale: o.scale.clone(),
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
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromQuat: o.quaternion.clone(),
        invParentInPivot: new THREE.Matrix4(),
        angle: (o.userData.leafAngle as number | undefined) ?? 0,
        body: null,
      });
    } else if (o.userData?.bouquetFiller) {
      fillers.push({
        obj: o,
        basePos: o.position.clone(),
        baseQuat: o.quaternion.clone(),
        baseScale: o.scale.clone(),
        fromPos: o.position.clone(),
        fromScale: o.scale.clone(),
      });
    } else if (o.userData?.ribbonBow && !bowGroup) {
      bowGroup = o;
    } else if (o.userData?.ribbonBand && o instanceof THREE.Mesh && !bandMesh) {
      bandMesh = o;
    }
  });

  if (!stems.length || !bowGroup || !sheets.length) return null;

  // Measure the front wrapping-paper lip height in root space so plucked/returned stems rise cleanly OVER the wrapper
  // and tuck straight down into the open bouquet mouth (NEVER slicing through the front tissue paper!).
  let wrapFrontLipY = 0.78;
  for (const sh of sheets) {
    if (sh.sleeve) continue;
    const bb = sh.mesh.geometry.boundingBox;
    if (!bb) continue;
    if (sh.centroid.z >= -0.15) {
      wrapFrontLipY = Math.max(wrapFrontLipY, sh.basePos.y + bb.max.y);
    }
  }

  // Pre-warm Rapier3D WASM & real studio paper/silk foley buffers silently in the background!
  preloadRapier()?.catch(() => {});
  preloadFoleyBuffers();

  const bow = bowGroup as THREE.Object3D;
  const isTwine = Boolean(bow.userData?.twineTie);
  const bowBasePos = bow.position.clone();
  const bowBaseQuat = bow.quaternion.clone();
  const bowBaseScale = bow.scale.clone();
  const bowFromPos = bowBasePos.clone();
  const bowFromQuat = bowBaseQuat.clone();
  const bowFromScale = bowBaseScale.clone();
  const bowParts: BowPartRec[] = [];
  let ribbonMat: THREE.Material | null = null;

  bow.traverse(child => {
    if (!ribbonMat && child instanceof THREE.Mesh && !Array.isArray(child.material)) {
      ribbonMat = child.material;
    }
    if (typeof child.userData?.bowLoop === "number") {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "loop", side: child.userData.bowLoop });
    } else if (typeof child.userData?.bowTail === "number") {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "tail", side: child.userData.bowTail });
    } else if (child.userData?.bowKnot) {
      bowParts.push({ obj: child, basePos: child.position.clone(), baseRot: child.rotation.clone(), baseScale: child.scale.clone(), kind: "knot", side: 0 });
    }
  });

  // Pre-allocate the live 3D silk ribbon strip using the EXACT existing satin/twine material (zero shader compiles!)
  const liveRibbon = ribbonMat ? createLiveRibbonMesh(ribbonMat, isTwine ? 0.024 : 0.088) : null;
  if (liveRibbon) {
    bow.add(liveRibbon.mesh);
  }

  const bandBasePos = bandMesh ? (bandMesh as THREE.Mesh).position.clone() : new THREE.Vector3();
  const bandBaseScale = bandMesh ? (bandMesh as THREE.Mesh).scale.clone() : new THREE.Vector3(1, 1, 1);

  // Interaction & animation state
  let state: BouquetPhysicsState = "tied";
  let subState: "idle" | "drag" | "recoil" | "auto_pull" | "released" = "idle";
  let groundedBlend = 0;
  let hoveredSide: -1 | 0 | 1 = 0;
  let grabSide: -1 | 1 = 1;
  let downClient = { x: 0, y: 0 };
  let maxDragPx = 0;
  let pullProgress = 0; // 0 = tied bow, 1 = loop slipped completely through knot -> untied!
  let playedTug = false;
  let recoilStartProgress = 0;
  let recoilElapsed = 0;
  let autoPullElapsed = 0;
  const AUTO_PULL_DUR = 0.34;
  let untieElapsed = 0;
  let retieElapsed = 0;
  const RETIE_DUR = 0.88;
  let disposed = false;

  // Single-flower pluck, hold-and-wave, real 3D petal-by-petal plucking, and return state
  type ReturningStem = {
    stem: StemRec;
    fromWorldPos: THREE.Vector3;
    fromWorldQuat: THREE.Quaternion;
    fromScale: number;
    elapsed: number;
  };
  type DetachedPetal = {
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    quat: THREE.Quaternion;
    spinAxis: THREE.Vector3;
    spinRate: number;
    phase: number;
    age: number;
    landed: boolean;
    baseScale: THREE.Vector3;
  };
  type SplitPetalRig = {
    origMesh: THREE.Mesh;
    container: THREE.Group;
    attached: THREE.Mesh[];
    totalCount: number;
  };
  let heldStem: StemRec | null = null;
  let heldPhase: "none" | "plucking" | "held" = "none";
  let heldElapsed = 0;
  // Persistent per-stem petal rigs: returning a flower with cut/plucked petals keeps those exact petals missing in the bouquet!
  const petalRigs = new Map<StemRec, SplitPetalRig>();
  let heldPetalRig: SplitPetalRig | null = null;
  let lastNotifiedPlucked = false;
  const detachedPetals: DetachedPetal[] = [];
  const fallingPetalsGroup = new THREE.Group();
  pivot.add(fallingPetalsGroup);

  const PLUCK_DUR = 0.78;
  const RETURN_DUR = 0.82;
  const arcP1 = new THREE.Vector3();
  const arcP2 = new THREE.Vector3();
  const arcAxis = new THREE.Vector3();

  /** Evaluates a smooth cubic Bezier trajectory that lifts the stem cleanly ABOVE the bouquet's front wrapper lip
   *  and slides straight along the flower's own stem axis into/out of the open bouquet mouth (ZERO wrapper clipping!). */
  const evalCubicBezier = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    t: number,
    out: THREE.Vector3,
  ) => {
    const omt = 1 - t;
    const omt2 = omt * omt;
    const t2 = t * t;
    out.set(
      omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x,
      omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y,
      omt2 * omt * p0.z + 3 * omt2 * t * p1.z + 3 * omt * t2 * p2.z + t2 * t * p3.z,
    );
  };

  /** Computes exact clearance distance along a flower's resting bouquet stem axis so its bottom tip (at held scale)
   *  clears cleanly ABOVE the front wrapper lip while keeping the entire bloom visible inside the viewport! */
  const clearanceAlongSlot = (stem: StemRec, slotPosWorld: THREE.Vector3, slotQuatWorld: THREE.Quaternion, activeScale: number, axisOut: THREE.Vector3) => {
    axisOut.copy(stem.headLocal).sub(stem.footLocal).normalize().applyQuaternion(slotQuatWorld);
    const scaledFootDrop = Math.abs(tmpV3.copy(stem.footLocal).applyQuaternion(slotQuatWorld).y) * activeScale;
    const rimWorldY = pivot.position.y + wrapFrontLipY;
    const targetComY = rimWorldY + scaledFootDrop + 0.18;
    const neededRise = targetComY - slotPosWorld.y;
    return Math.max(1.45, Math.min(2.25, neededRise / Math.max(0.55, axisOut.y)));
  };
  let holdDist = 3.5;
  let holdScale = 1;
  let heldBaseWorldScale = 1;
  let draggingHeld = false;
  let heldDragStartClient = { x: 0, y: 0 };
  let heldMaxDragPx = 0;
  const heldFromWorldPos = new THREE.Vector3();
  const heldFromWorldQuat = new THREE.Quaternion();
  const heldAlignUpright = new THREE.Quaternion();
  let heldHeadY = 1.1;
  let heldTopY = 1.5;
  let heldBotY = -1.5;
  const heldWorldPos = new THREE.Vector3();
  const heldWorldQuat = new THREE.Quaternion();
  const heldOffsetCam = new THREE.Vector2(0, 0); // local right/up offset on the front inspection plane
  const heldTargetOffsetCam = new THREE.Vector2(0, 0);
  const heldDragGrabDelta = new THREE.Vector2(0, 0);
  const heldVelCam = new THREE.Vector2(0, 0);
  let heldBank = 0;
  let heldBankVel = 0;
  let heldPitch = 0.28;
  let heldPitchVel = 0;
  let heldIdleMix = 1;
  let heldTapSpin = 0;
  let heldScale = 1;
  let lastPetalShedAt = 0;
  const returningStems: ReturningStem[] = [];

  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camFwd = new THREE.Vector3();
  const camBasisQ = new THREE.Quaternion();
  const heldPlane = new THREE.Plane();
  const heldPlaneOrigin = new THREE.Vector3();
  const invParentMat = new THREE.Matrix4();
  const heldEuler = new THREE.Euler();

  /** Splits a flower head's merged petal BufferGeometry into individual real 3D petal meshes (zero material clones!). */
  const splitFlowerPetals = (stem: StemRec): SplitPetalRig | null => {
    if (!stem.headObj) return null;
    let origMesh: THREE.Mesh | null = null;
    stem.headObj.traverse(c => {
      if (!origMesh && c instanceof THREE.Mesh && c.userData?.headPart === "petal") origMesh = c;
    });
    if (!origMesh) return null;
    const mesh = origMesh as THREE.Mesh;
    const geom = mesh.geometry as THREE.BufferGeometry;
    const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count < 6) return null;

    const indexAttr = geom.index;
    const vCount = posAttr.count;
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(vCount / 3);
    if (triCount < 4) return null;

    // `heads.ts` calls `unify()` which flattens each petal `.toNonIndexed()` before `mergeGeometries()`.
    // Weld coincident vertices by quantized 3D position first so triangles belonging to the SAME real 3D petal
    // unite into 1 exact connected component while distinct petals stay cleanly separate!
    const weldIds = new Int32Array(vCount);
    const posMap = new Map<string, number>();
    let uniqueCount = 0;
    for (let i = 0; i < vCount; i++) {
      const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
      let wid = posMap.get(key);
      if (wid === undefined) {
        wid = uniqueCount++;
        posMap.set(key, wid);
      }
      weldIds[i] = wid;
    }

    // Fast iterative Union-Find over welded vertex IDs -> each disjoint component is 1 exact real 3D petal!
    const parent = new Int32Array(uniqueCount);
    for (let i = 0; i < uniqueCount; i++) parent[i] = i;
    const find = (x: number) => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) { const nx = parent[x]; parent[x] = r; x = nx; }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    for (let t = 0; t < triCount; t++) {
      const a = weldIds[indexAttr ? indexAttr.getX(t * 3) : t * 3];
      const b = weldIds[indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1];
      const c = weldIds[indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2];
      unite(a, b);
      unite(b, c);
    }

    let groups = new Map<number, number[]>();
    for (let t = 0; t < triCount; t++) {
      const a = weldIds[indexAttr ? indexAttr.getX(t * 3) : t * 3];
      const rootId = find(a);
      let list = groups.get(rootId);
      if (!list) { list = []; groups.set(rootId, list); }
      list.push(t);
    }

    // Fallback for any species whose petals share a single center vertex: split cleanly into 6 radial petal wedges!
    if (groups.size < 2) {
      groups = new Map<number, number[]>();
      const wedges = 6;
      for (let t = 0; t < triCount; t++) {
        const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
        const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
        const mx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
        const mz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;
        const ang = (Math.atan2(mz, mx) + Math.PI * 2) % (Math.PI * 2);
        const w = Math.floor((ang / (Math.PI * 2)) * wedges) % wedges;
        let list = groups.get(w);
        if (!list) { list = []; groups.set(w, list); }
        list.push(t);
      }
      if (groups.size < 2) return null;
    }

    const normAttr = geom.attributes.normal as THREE.BufferAttribute | undefined;
    const uvAttr = geom.attributes.uv as THREE.BufferAttribute | undefined;
    const colAttr = geom.attributes.color as THREE.BufferAttribute | undefined;

    const container = new THREE.Group();
    container.position.copy(mesh.position);
    container.quaternion.copy(mesh.quaternion);
    container.scale.copy(mesh.scale);

    const attached: THREE.Mesh[] = [];
    const allGeos: THREE.BufferGeometry[] = [];

    for (const tris of groups.values()) {
      if (tris.length < 3) continue;
      const remap = new Map<number, number>();
      const oldVerts: number[] = [];
      const newIdx: number[] = [];
      for (const t of tris) {
        for (let k = 0; k < 3; k++) {
          const ov = indexAttr ? indexAttr.getX(t * 3 + k) : t * 3 + k;
          let nv = remap.get(ov);
          if (nv === undefined) {
            nv = oldVerts.length;
            remap.set(ov, nv);
            oldVerts.push(ov);
          }
          newIdx.push(nv);
        }
      }
      const n = oldVerts.length;
      // Compute petal centroid so each plucked petal spins & flutters naturally around its own middle!
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < n; i++) {
        const ov = oldVerts[i];
        cx += posAttr.getX(ov); cy += posAttr.getY(ov); cz += posAttr.getZ(ov);
      }
      cx /= n; cy /= n; cz /= n;

      const pArr = new Float32Array(n * 3);
      const nArr = normAttr ? new Float32Array(n * 3) : null;
      const uArr = uvAttr ? new Float32Array(n * 2) : null;
      const cArr = colAttr ? new Float32Array(n * colAttr.itemSize) : null;

      for (let i = 0; i < n; i++) {
        const ov = oldVerts[i];
        pArr[i * 3] = posAttr.getX(ov) - cx;
        pArr[i * 3 + 1] = posAttr.getY(ov) - cy;
        pArr[i * 3 + 2] = posAttr.getZ(ov) - cz;
        if (nArr && normAttr) {
          nArr[i * 3] = normAttr.getX(ov);
          nArr[i * 3 + 1] = normAttr.getY(ov);
          nArr[i * 3 + 2] = normAttr.getZ(ov);
        }
        if (uArr && uvAttr) {
          uArr[i * 2] = uvAttr.getX(ov);
          uArr[i * 2 + 1] = uvAttr.getY(ov);
        }
        if (cArr && colAttr) {
          for (let j = 0; j < colAttr.itemSize; j++) {
            cArr[i * colAttr.itemSize + j] = colAttr.array[ov * colAttr.itemSize + j] as number;
          }
        }
      }

      const pg = new THREE.BufferGeometry();
      pg.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
      if (nArr) pg.setAttribute("normal", new THREE.BufferAttribute(nArr, 3));
      if (uArr) pg.setAttribute("uv", new THREE.BufferAttribute(uArr, 2));
      if (cArr && colAttr) pg.setAttribute("color", new THREE.BufferAttribute(cArr, colAttr.itemSize));
      pg.setIndex(newIdx);
      pg.computeBoundingSphere();

      const petalMat = Array.isArray(mesh.material)
        ? mesh.material[attached.length % mesh.material.length]
        : mesh.material;
      const pm = new THREE.Mesh(pg, petalMat);
      pm.position.set(cx, cy, cz);
      pm.castShadow = mesh.castShadow;
      pm.receiveShadow = mesh.receiveShadow;
      pm.userData.realPetal = true;
      container.add(pm);
      attached.push(pm);
      allGeos.push(pg);
    }

    if (!attached.length) return null;
    mesh.parent?.add(container);
    mesh.visible = false;
    return { origMesh: mesh, container, attached, totalCount: attached.length };
  };

  const hasAnyPluckedPetals = () => {
    for (const rig of petalRigs.values()) {
      if (rig.attached.length < rig.totalCount) return true;
    }
    return false;
  };

  const syncPluckedState = () => {
    const next = hasAnyPluckedPetals();
    if (next !== lastNotifiedPlucked) {
      lastNotifiedPlucked = next;
      onPluckedPetalsChange?.(next);
    }
  };

  /** Restores ONE stem back to its original intact merged petal mesh and frees its split geometries. */
  const restoreSingleRig = (stem: StemRec) => {
    const rig = petalRigs.get(stem);
    if (!rig) return;
    rig.origMesh.visible = true;
    rig.container.removeFromParent();
    const detachedMeshes = new Set(detachedPetals.map(d => d.mesh));
    for (const pm of rig.attached) {
      if (!detachedMeshes.has(pm)) pm.geometry.dispose();
    }
    petalRigs.delete(stem);
    if (heldPetalRig === rig) heldPetalRig = null;
  };

  const clearDetachedPetals = () => {
    for (const d of detachedPetals) {
      d.mesh.removeFromParent();
      d.mesh.geometry.dispose();
    }
    detachedPetals.length = 0;
  };

  /** Restores ALL plucked/cut petals across every flower in the bouquet (and on the held flower if any!). */
  const restoreAllPetals = (silent = false) => {
    clearDetachedPetals();
    const stemsToRestore = Array.from(petalRigs.keys());
    for (const s of stemsToRestore) {
      restoreSingleRig(s);
    }
    petalRigs.clear();
    heldPetalRig = null;
    // If a flower is still held right in front of the viewer, re-split its newly restored petals so it stays pluckable!
    if (heldStem && !disposed) {
      const fresh = splitFlowerPetals(heldStem);
      if (fresh) {
        petalRigs.set(heldStem, fresh);
        heldPetalRig = fresh;
      }
      heldTapSpin += 0.28;
    }
    syncPluckedState();
    if (!silent) playPluckSound(false);
  };

  /** Detaches ONE exact real 3D petal mesh off the held flower so it gently flutters & falls down! */
  const detachOneRealPetal = (clientX?: number, clientY?: number): boolean => {
    if (!heldPetalRig || !heldPetalRig.attached.length || !heldStem) return false;
    let targetMesh: THREE.Mesh | null = null;

    if (clientX !== undefined && clientY !== undefined) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width && rect.height) {
        ndc.set(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        camera.updateMatrixWorld();
        heldPetalRig.container.updateMatrixWorld(true);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(heldPetalRig.attached, false);
        if (hits.length > 0 && hits[0].object instanceof THREE.Mesh) {
          targetMesh = hits[0].object;
        }
      }
    }

    // Fallback: pick the outermost remaining petal (largest horizontal distance from flower center -> peels outside-in!)
    if (!targetMesh) {
      let bestR = -1;
      for (const pm of heldPetalRig.attached) {
        const r = Math.hypot(pm.position.x, pm.position.z);
        if (r > bestR) { bestR = r; targetMesh = pm; }
      }
    }
    if (!targetMesh) return false;

    const idx = heldPetalRig.attached.indexOf(targetMesh);
    if (idx >= 0) heldPetalRig.attached.splice(idx, 1);

    // Preserve exact world transform into `fallingPetalsGroup` (pivot space) so there is ZERO visual pop!
    targetMesh.updateMatrixWorld(true);
    pivot.updateMatrixWorld(true);
    invPivot.copy(pivot.matrixWorld).invert();
    tmpM.multiplyMatrices(invPivot, targetMesh.matrixWorld);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    tmpM.decompose(pos, quat, scl);

    targetMesh.removeFromParent();
    targetMesh.position.copy(pos);
    targetMesh.quaternion.copy(quat);
    targetMesh.scale.copy(scl);
    targetMesh.userData.noAO = true;
    fallingPetalsGroup.add(targetMesh);

    // Gentle outward slip away from the flower head + soft slow downward flutter (ZERO upward explosion!)
    const outDir = tmpV.copy(targetMesh.position);
    tmpV2.copy(heldStem.headLocal).applyMatrix4(heldStem.unit.matrixWorld).applyMatrix4(invPivot);
    outDir.sub(tmpV2);
    outDir.y = 0;
    if (outDir.lengthSq() < 0.0004) outDir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    outDir.normalize();

    detachedPetals.push({
      mesh: targetMesh,
      pos,
      vel: new THREE.Vector3(outDir.x * 0.52, -0.14, outDir.z * 0.52),
      quat,
      spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      spinRate: 1.35 + Math.random() * 1.15,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      landed: false,
      baseScale: scl.clone(),
    });

    // Subtle delicate stem bounce + real botanical petal-pluck rustle sound!
    heldTapSpin += (Math.random() > 0.5 ? 1 : -1) * 0.14;
    playPetalFallSound();
    syncPluckedState();
    return true;
  };

  const notifyHeld = (next: boolean) => {
    onHeldChange?.(next);
  };

  /** Computes the camera's live world basis vectors & responsive mobile/desktop close-up hero framing for the held flower! */
  const updateCamFrame = () => {
    camera.updateMatrixWorld();
    camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    camFwd.setFromMatrixColumn(camera.matrixWorld, 2).negate().normalize();
    camBasisQ.setFromRotationMatrix(camera.matrixWorld);

    pivot.getWorldPosition(tmpV);
    const camToBouquet = Math.max(4.5, camera.position.distanceTo(tmpV));
    const aspect = camera.aspect || 1;
    const isPortrait = aspect < 0.72;
    const isNarrow = aspect < 1.05;
    // Bring the plucked flower prominently forward right in front of the screen (well in front of the bouquet!).
    holdDist = isPortrait
      ? THREE.MathUtils.clamp(camToBouquet * 0.56, 3.55, 4.75)
      : isNarrow
        ? THREE.MathUtils.clamp(camToBouquet * 0.50, 3.1, 4.3)
        : THREE.MathUtils.clamp(camToBouquet * 0.44, 2.75, 3.85);

    const halfH = holdDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const halfW = halfH * aspect;
    const bloomR = Math.max(0.18, heldStem ? heldStem.bloomRadius : 0.26);
    const bloomWorldDiam = bloomR * 2 * heldBaseWorldScale;
    // Keep the flower at its TRUE 100% original world size (never shrinking smaller than in the bouquet on desktop!).
    // Only cap on narrow portrait phones if an unusually wide bloom would clip the screen edges.
    const widthCap = (halfW * 1.32) / Math.max(0.24, bloomWorldDiam);
    const heightCap = (halfH * 0.78) / Math.max(0.24, bloomWorldDiam);
    const minMult = isPortrait ? 0.88 : 1.0;
    const mult = Math.max(minMult, Math.min(1.0, widthCap, heightCap));
    holdScale = heldBaseWorldScale * mult;

    // Anchor the lush bloom head right in the upper-center sweet spot (clear of top icons/bar),
    // letting the stem extend naturally downward like holding a real flower in your hand.
    const safeTop = (isPortrait ? 0.54 : 0.60) * halfH;
    const desiredHeadY = (isPortrait ? 0.14 : 0.15) * halfH;
    const bloomTopAboveHead = Math.max(0.14, heldTopY - heldHeadY) * holdScale;
    const clampedHeadY = Math.min(desiredHeadY, safeTop - bloomTopAboveHead);
    const verticalShift = clampedHeadY - heldHeadY * holdScale;

    heldPlaneOrigin.copy(camera.position)
      .addScaledVector(camFwd, holdDist)
      .addScaledVector(camUp, verticalShift);
    heldPlane.setFromNormalAndCoplanarPoint(camFwd.clone().negate(), heldPlaneOrigin);
  };

  /** Projects a screen coordinate onto the held-flower front plane, clamped cleanly inside the live viewport! */
  const pointerToHeldCamOffset = (clientX: number, clientY: number, out: THREE.Vector2): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    updateCamFrame();
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(heldPlane, hitWorld)) return false;
    tmpV.copy(hitWorld).sub(heldPlaneOrigin);
    const halfH = holdDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const halfW = halfH * (camera.aspect || 1);
    out.set(
      THREE.MathUtils.clamp(tmpV.dot(camRight), -halfW * 0.78, halfW * 0.78),
      THREE.MathUtils.clamp(tmpV.dot(camUp), -halfH * 0.56, halfH * 0.40),
    );
    return true;
  };

  /** Picks the frontmost tied flower in the bouquet under (clientX, clientY). */
  const pickTiedStem = (clientX: number, clientY: number): StemRec | null => {
    if (state !== "tied" || subState !== "idle") return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: StemRec | null = null;
    let bestScore = Infinity;
    for (const s of stems) {
      if (s === heldStem) continue;
      if (returningStems.some(r => r.stem === s)) continue;
      tmpV.copy(s.headLocal).applyMatrix4(s.unit.matrixWorld);
      const pt = projectPoint(tmpV, rect);
      if (pt.z < -1 || pt.z > 1) continue;
      const d = Math.hypot(px - pt.x, py - pt.y);
      const reach = 38;
      if (d < reach) {
        // Favor the closest to cursor, breaking ties toward the frontmost bloom (smaller z)
        const score = d + pt.z * 14;
        if (score < bestScore) {
          bestScore = score;
          best = s;
        }
      }
    }
    return best;
  };

  /** Checks if client coordinates are over the currently held single flower (head or stem). */
  const isOverHeldFlower = (clientX: number, clientY: number): boolean => {
    if (!heldStem || heldPhase === "none") return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    // Check exact real petal mesh raycast first so tapping any petal hits reliably!
    if (heldPetalRig && heldPetalRig.attached.length) {
      ndc.set((px / rect.width) * 2 - 1, -(py / rect.height) * 2 + 1);
      camera.updateMatrixWorld();
      heldPetalRig.container.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.intersectObjects(heldPetalRig.attached, false).length > 0) return true;
    }
    // Check bloom head, stem center, and lower stem so grabbing anywhere on the held flower feels effortless!
    tmpV.copy(heldStem.headLocal).applyMatrix4(heldStem.unit.matrixWorld);
    const pHead = projectPoint(tmpV, rect);
    if (Math.hypot(px - pHead.x, py - pHead.y) < 84) return true;
    heldStem.unit.getWorldPosition(tmpV);
    const pMid = projectPoint(tmpV, rect);
    if (Math.hypot(px - pMid.x, py - pMid.y) < 74) return true;
    tmpV.copy(heldStem.footLocal).lerp(heldStem.headLocal, 0.3).applyMatrix4(heldStem.unit.matrixWorld);
    const pLow = projectPoint(tmpV, rect);
    return Math.hypot(px - pLow.x, py - pLow.y) < 56;
  };

  /** Smoothly sends the currently held flower back into its exact bouquet slot (keeping any plucked/cut petals!). */
  const sendHeldBack = (silent = false) => {
    if (!heldStem) return;
    // If NO petals were plucked from this stem, collapse back to its single merged mesh;
    // if petals WERE plucked, preserve the exact missing petals right in the bouquet!
    const rig = petalRigs.get(heldStem);
    if (rig && rig.attached.length >= rig.totalCount) {
      restoreSingleRig(heldStem);
    }
    heldPetalRig = null;
    const returning = heldStem;
    returning.unit.updateMatrixWorld(true);
    const curPos = new THREE.Vector3();
    const curQuat = new THREE.Quaternion();
    const curScl = new THREE.Vector3();
    returning.unit.matrixWorld.decompose(curPos, curQuat, curScl);
    returningStems.push({
      stem: returning,
      fromWorldPos: curPos,
      fromWorldQuat: curQuat,
      fromScale: heldScale,
      elapsed: 0,
    });
    heldStem = null;
    heldPhase = "none";
    draggingHeld = false;
    heldOffsetCam.set(0, 0);
    heldTargetOffsetCam.set(0, 0);
    heldVelCam.set(0, 0);
    heldScale = 1;
    notifyHeld(false);
    syncPluckedState();
    if (!silent) playPluckSound(true);
  };

  /** Plucks a single flower smoothly out of the tied bouquet to float right in front of the viewer! */
  const pluckStem = (s: StemRec) => {
    if (heldStem && heldStem !== s) sendHeldBack(true);
    // Cancel any in-flight return for this exact stem
    const retIdx = returningStems.findIndex(r => r.stem === s);
    if (retIdx >= 0) returningStems.splice(retIdx, 1);

    s.unit.updateMatrixWorld(true);
    s.unit.matrixWorld.decompose(heldFromWorldPos, heldFromWorldQuat, tmpScale);
    heldBaseWorldScale = Math.max(0.25, (tmpScale.x + tmpScale.y + tmpScale.z) / 3);
    heldWorldPos.copy(heldFromWorldPos);
    heldWorldQuat.copy(heldFromWorldQuat);

    // Align this flower's exact stem axis straight upright AND turn its natural bloom-head face toward the viewer
    // (+Z in camera space) so roses, peonies, lilies, and tulips plucked from ANY side of the dome never show their underside!
    const stemAxis = tmpV.copy(s.headLocal).sub(s.footLocal).normalize();
    heldAlignUpright.setFromUnitVectors(stemAxis, UP);
    if (s.headObj) {
      tmpV2.set(0, 1, 0).applyQuaternion(s.headObj.quaternion).applyQuaternion(heldAlignUpright);
      const horizLen = Math.hypot(tmpV2.x, tmpV2.z);
      if (horizLen > 0.04) {
        const yawToFront = -Math.atan2(tmpV2.x, tmpV2.z);
        tmpQ.setFromAxisAngle(UP, yawToFront);
        heldAlignUpright.premultiply(tmpQ);
      }
    }
    // Measure this exact stem's upright bloom center, top-of-bloom, and bottom-of-stem extents!
    heldHeadY = tmpV.copy(s.headLocal).applyQuaternion(heldAlignUpright).y;
    heldTopY = heldHeadY + s.bloomRadius * 1.15;
    heldBotY = tmpV.copy(s.footLocal).applyQuaternion(heldAlignUpright).y;

    heldStem = s;
    heldPhase = "plucking";
    heldElapsed = 0;
    draggingHeld = false;
    heldOffsetCam.set(0, 0);
    heldTargetOffsetCam.set(0, 0);
    heldVelCam.set(0, 0);
    heldBank = 0;
    heldBankVel = 0;
    heldPitch = 0.28;
    heldPitchVel = 0;
    heldIdleMix = 1;
    heldTapSpin = 0;
    heldScale = heldBaseWorldScale;
    // Reuse existing split petal rig if this flower already had petals plucked, otherwise split it cleanly!
    let rig = petalRigs.get(s) ?? null;
    if (!rig) {
      rig = splitFlowerPetals(s);
      if (rig) petalRigs.set(s, rig);
    }
    heldPetalRig = rig;
    getAudio();
    preloadFoleyBuffers();
    playPluckSound(false);
    notifyHeld(true);
    syncPluckedState();
  };

  // Live ribbon target & current tip positions (in `bow` local coordinates — knot is at (0,0,0)!)
  const pullTargetLocal = new THREE.Vector3(0.16, -0.38, 0.05);
  const pullCurrentLocal = new THREE.Vector3(0.16, -0.38, 0.05);
  const recoilFromLocal = new THREE.Vector3();
  // Flying loose ribbon end after untying
  const freeKnotPos = new THREE.Vector3();
  const freeTipPos = new THREE.Vector3();
  const freeKnotVel = new THREE.Vector3();
  const freeTipVel = new THREE.Vector3();
  const bowVel = new THREE.Vector3();
  const bowRotVel = new THREE.Vector3();
  const bowEuler = new THREE.Euler();

  // Rapier3D physics world state
  let world: RapierNS.World | null = null;
  let rapierAccumulator = 0;
  let interFlowerCollisionEnabled = false;
  let pendingRapierSpawn = false;
  let rapierSpawned = false;

  // Reusable scratch math objects (ZERO per-frame GC allocations!)
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const camDir = new THREE.Vector3();
  const knotWorld = new THREE.Vector3();
  const hitWorld = new THREE.Vector3();
  const hitLocal = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpV3 = new THREE.Vector3();
  const tmpC1 = new THREE.Vector3();
  const tmpC2 = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpQ2 = new THREE.Quaternion();
  const tmpM = new THREE.Matrix4();
  const tmpM2 = new THREE.Matrix4();
  const invPivot = new THREE.Matrix4();
  const tmpScale = new THREE.Vector3();

  // Collision group bitmasks:
  // Floor & arena walls: membership 0x0001, filter 0xFFFF
  // Flowers opening (0..0.26s): membership 0x0002, filter 0x0001 (floor only — zero overlap explosion)
  // Flowers full (>0.26s): membership 0x0002, filter 0x0003 (floor + all other flowers)
  const GROUPS_FLOOR = (0x0001 << 16) | 0xffff;
  const GROUPS_FLOWER_OPEN = (0x0002 << 16) | 0x0001;
  const GROUPS_FLOWER_FULL = (0x0002 << 16) | 0x0003;

  const setState = (next: BouquetPhysicsState) => {
    if (state === next) return;
    state = next;
    onStateChange?.(next);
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
    for (const l of leaves) {
      l.body = null;
    }
    rapierSpawned = false;
  };

  const projectPoint = (worldPos: THREE.Vector3, rect: DOMRect) => {
    tmpV2.copy(worldPos).project(camera);
    return {
      x: ((tmpV2.x + 1) / 2) * rect.width,
      y: ((1 - tmpV2.y) / 2) * rect.height,
      z: tmpV2.z,
    };
  };

  /** Projects client pointer (x, y) onto the camera-facing plane through the bow knot, returning `bow`-local coords! */
  const pointerToBowLocal = (clientX: number, clientY: number, out: THREE.Vector3): boolean => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    bow.getWorldPosition(knotWorld);
    camera.getWorldDirection(camDir).negate();
    dragPlane.setFromNormalAndCoplanarPoint(camDir, knotWorld);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(dragPlane, hitWorld)) return false;
    out.copy(hitWorld);
    bow.worldToLocal(out);
    // Keep ribbon gently in front of the wrapping paper (never clipping behind the cone!)
    if (out.z < 0.03) out.z = 0.03;
    // Soft physical length cap so the silk ribbon stays taut & connected to the knot
    const maxLen = 1.65;
    const len = out.length();
    if (len > maxLen) out.multiplyScalar(maxLen / len);
    return true;
  };

  /** Checks whether client coordinates are over the ribbon bow (and which side: -1 left, +1 right). */
  const hitBowSide = (clientX: number, clientY: number): -1 | 0 | 1 => {
    if (state !== "tied" || subState === "auto_pull") return 0;
    if (!bow.visible) return 0;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return 0;
    bow.getWorldPosition(knotWorld);
    const center = projectPoint(knotWorld, rect);
    if (center.z < -1 || center.z > 1) return 0;
    // Include bow loops & tails area (slightly taller downward where the tails hang!)
    tmpV3.copy(knotWorld).x += 0.34;
    const edge = projectPoint(tmpV3, rect);
    const rx = Math.max(44, Math.min(76, Math.hypot(edge.x - center.x, edge.y - center.y) * 1.25));
    const ry = rx * 1.15;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const dx = px - center.x;
    const dy = py - (center.y + ry * 0.14);
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) return 0;
    return dx < 0 ? -1 : 1;
  };

  const pickFallenStem = (clientX: number, clientY: number): StemRec | null => {
    if (state !== "untied" || !world) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: StemRec | null = null;
    let bestDist = Infinity;
    for (const s of stems) {
      if (!s.body) continue;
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

  /** Applies exact real-bow untying deformation for `progress` (0 = tied, 1 = pulled loop all the way through!). */
  const poseUntyingBow = (progress: number, tipLocal: THREE.Vector3, side: -1 | 1, elapsed: number) => {
    const p = Math.max(0, Math.min(1, progress));
    // 1. Knot stays ANCHORED right on the bouquet waist (tiny cinch squeeze as silk slides through!)
    bow.position.copy(bowBasePos);
    bow.quaternion.copy(bowBaseQuat);
    bow.scale.copy(bowBaseScale);

    for (const part of bowParts) {
      if (part.kind === "loop" && part.side === side) {
        // The pulled loop SHRINKS right into the center knot as the silk slips through it!
        const remain = Math.max(0.02, 1 - easeInOutCubic(p));
        part.obj.visible = remain > 0.04;
        part.obj.scale.set(
          part.baseScale.x * remain,
          part.baseScale.y * (0.35 + 0.65 * remain),
          part.baseScale.z * (0.5 + 0.5 * remain),
        );
        // Pull the shrinking loop slightly toward the knot center
        part.obj.position.set(
          part.basePos.x * remain,
          part.basePos.y * remain,
          part.basePos.z,
        );
        part.obj.rotation.set(
          part.baseRot.x,
          part.baseRot.y,
          part.baseRot.z - side * p * 0.25,
        );
      } else if (part.kind === "tail" && part.side === side) {
        // Hide the static tail on the grabbed side — replaced seamlessly by the live 3D silk ribbon!
        part.obj.visible = false;
      } else if (part.kind === "loop" && part.side === -side) {
        // Opposite loop cinches gently inward toward the knot as slack pulls through
        part.obj.visible = true;
        part.obj.scale.set(
          part.baseScale.x * (1 - p * 0.14),
          part.baseScale.y * (1 + p * 0.08),
          part.baseScale.z,
        );
        part.obj.rotation.set(
          part.baseRot.x,
          part.baseRot.y,
          part.baseRot.z - side * p * 0.22,
        );
      } else if (part.kind === "tail" && part.side === -side) {
        part.obj.visible = true;
        part.obj.rotation.set(
          part.baseRot.x,
          part.baseRot.y,
          part.baseRot.z + side * p * 0.18 + Math.sin(elapsed * 8) * 0.02 * p,
        );
      } else if (part.kind === "knot") {
        part.obj.visible = true;
        const cinch = 1 - p * 0.22;
        part.obj.scale.set(
          part.baseScale.x * (1 + p * 0.06),
          part.baseScale.y * cinch,
          part.baseScale.z * cinch,
        );
      }
    }

    // 2. Update the live 3D satin ribbon strip directly from the knot (0, 0, 0.015) straight to `tipLocal` (your mouse!)
    if (liveRibbon) {
      liveRibbon.mesh.visible = true;
      tmpV.set(0, -0.005, 0.015);
      // Natural silk exit tangent out of the knot toward the pulled direction, with gentle catenary sag when slack
      const dist = tipLocal.length();
      const taut = Math.min(1, dist / 1.05);
      const sag = (1 - taut * 0.85) * 0.14;
      tmpC1.set(
        tipLocal.x * 0.28 + side * 0.05 * (1 - taut),
        tipLocal.y * 0.22 - sag * 0.9,
        0.045 + tipLocal.z * 0.22,
      );
      tmpC2.set(
        tipLocal.x * 0.68,
        tipLocal.y * 0.68 - sag * 0.55,
        0.03 + tipLocal.z * 0.72,
      );
      liveRibbon.setCurve(tmpV, tmpC1, tmpC2, tipLocal, 0.006 * (1 - taut * 0.6), elapsed * 7);
    }
  };

  const resetBowParts = () => {
    bow.position.copy(bowBasePos);
    bow.quaternion.copy(bowBaseQuat);
    bow.scale.copy(bowBaseScale);
    bow.visible = true;
    for (const p of bowParts) {
      p.obj.visible = true;
      p.obj.position.copy(p.basePos);
      p.obj.rotation.copy(p.baseRot);
      p.obj.scale.copy(p.baseScale);
    }
    if (liveRibbon) liveRibbon.mesh.visible = false;
  };

  /** Measures the exact 3D vertex bounding box of a flower head in `stemUnit` local space (fast, zero clipping!). */
  const measureHeadBox = (unit: THREE.Group, headObj: THREE.Object3D | null): THREE.Box3 => {
    const box = new THREE.Box3();
    if (!headObj) return box;
    unit.updateMatrixWorld(true);
    const invUnit = tmpM.copy(unit.matrixWorld).invert();
    const meshToUnit = new THREE.Matrix4();
    const v = new THREE.Vector3();
    headObj.traverse(c => {
      if (!(c instanceof THREE.Mesh) || !c.geometry?.attributes?.position) return;
      const pos = c.geometry.attributes.position as THREE.BufferAttribute;
      const stride = Math.max(1, Math.floor(pos.count / 24));
      meshToUnit.multiplyMatrices(invUnit, c.matrixWorld);
      for (let i = 0; i < pos.count; i += stride) {
        v.fromBufferAttribute(pos, i).applyMatrix4(meshToUnit);
        box.expandByPoint(v);
      }
    });
    return box;
  };

  const spawnRapierBodies = (R: typeof RapierNS) => {
    if (disposed || state !== "untied" || rapierSpawned) return;
    freeRapierWorld();
    rapierSpawned = true;

    // Crisp natural gravity so flowers settle swiftly and decisively onto the surface
    world = new R.World({ x: 0, y: -11.4, z: 0 });
    rapierAccumulator = 0;
    interFlowerCollisionEnabled = false;

    // 1. Exact studio floor plane at y = floor - 0.001 (flush with both pedestal top y=floor and floor y=floor-0.002!)
    const floorBody = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, floor - 0.251, 0));
    world.createCollider(
      R.ColliderDesc.cuboid(16, 0.25, 16)
        .setFriction(0.64)
        .setRestitution(0.14)
        .setCollisionGroups(GROUPS_FLOOR),
      floorBody,
    );

    // 2. Wide outer safety boundary (r = 4.2) so NO flower ever hits or leans vertically against an invisible wall!
    const WALL_R = 4.2;
    const walls: [number, number, number, number][] = [
      [WALL_R, 0, 0.2, WALL_R + 0.5],
      [-WALL_R, 0, 0.2, WALL_R + 0.5],
      [0, WALL_R, WALL_R + 0.5, 0.2],
      [0, -WALL_R, WALL_R + 0.5, 0.2],
    ];
    for (const [wx, wz, hx, hz] of walls) {
      const wb = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(wx, floor + 1.8, wz));
      world.createCollider(
        R.ColliderDesc.cuboid(hx, 2.0, hz).setFriction(0.25).setRestitution(0.15).setCollisionGroups(GROUPS_FLOOR),
        wb,
      );
    }

    // 3. Fast, exact analytical compound Rapier3D rigid bodies per flower:
    //    - 3 curved capsule segments tracing the exact 3D S-bend centerline of the stem!
    //    - 1 exact vertex-measured sphere collider matching the real outer petal radius (never clips, never stands upside-down!)
    pivot.updateMatrixWorld(true);
    invPivot.copy(pivot.matrixWorld).invert();

    for (let idx = 0; idx < stems.length; idx++) {
      const s = stems[idx];
      s.parent.updateMatrixWorld(true);
      tmpM.multiplyMatrices(invPivot, s.parent.matrixWorld);
      s.invParentInPivot.copy(tmpM).invert();

      tmpM2.multiplyMatrices(invPivot, s.unit.matrixWorld);
      tmpM2.decompose(tmpV, tmpQ, tmpScale);

      const rbDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(tmpV.x, tmpV.y, tmpV.z)
        .setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w })
        .setLinearDamping(0.36)
        .setAngularDamping(0.42);
      const body = world.createRigidBody(rbDesc);
      const cols: RapierNS.Collider[] = [];

      // 3a. 3-segment curved stem colliders matching the real curved stalk geometry!
      const stemRad = Math.max(0.018, s.stemGirth * 1.15);
      const segPts: THREE.Vector3[] = [];
      if (s.stemPoints.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(s.stemPoints);
        const SEGS = 3;
        for (let k = 0; k <= SEGS; k++) segPts.push(curve.getPoint(k / SEGS));
      } else {
        segPts.push(s.headLocal.clone(), s.footLocal.clone());
      }
      for (let k = 0; k < segPts.length - 1; k++) {
        const a = segPts[k], b = segPts[k + 1];
        const segVec = tmpV2.copy(b).sub(a);
        const segLen = segVec.length();
        if (segLen < 0.03) continue;
        const segDir = segVec.divideScalar(segLen);
        const halfH = Math.max(0.008, segLen * 0.5 - stemRad * 0.5);
        const mid = tmpV3.copy(a).add(b).multiplyScalar(0.5);
        const q = tmpQ2.setFromUnitVectors(UP, segDir);
        cols.push(
          world.createCollider(
            R.ColliderDesc.capsule(halfH, stemRad)
              .setTranslation(mid.x, mid.y, mid.z)
              .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
              .setDensity(0.75)
              .setFriction(0.24)
              .setRestitution(0.12)
              .setCollisionGroups(GROUPS_FLOWER_OPEN),
            body,
          ),
        );
      }

      // 3b. Exact vertex-measured bloom sphere collider: matches outer petal rim (zero floor clipping!)
      //     AND being smoothly spherical guarantees NO flower ever balances upside-down like a candlestick!
      const headBox = measureHeadBox(s.unit, s.headObj);
      let headCtr = s.headLocal.clone();
      let headRad = Math.max(0.14, s.bloomRadius);
      if (!headBox.isEmpty()) {
        const size = headBox.getSize(tmpV2);
        headBox.getCenter(headCtr);
        // Use the real lateral petal radius (0.46 of max width/height) so outer petals touch the surface cleanly!
        headRad = Math.max(0.11, Math.max(size.x, size.y, size.z) * 0.45);
      }
      cols.push(
        world.createCollider(
          R.ColliderDesc.ball(headRad)
            .setTranslation(headCtr.x, headCtr.y, headCtr.z)
            .setDensity(1.9)
            .setFriction(0.45)
            .setRestitution(0.16)
            .setCollisionGroups(GROUPS_FLOWER_OPEN),
          body,
        ),
      );

      s.body = body;
      s.colliders = cols;
      s.wasAirborne = true;

      // Natural outward cascade: outer-tier blooms glide wider; center flower tips smoothly forward-sideways (no 180° flagpole flip!)
      const radialLen = Math.hypot(s.radialDir.x, s.radialDir.z);
      const ang = radialLen > 0.06
        ? Math.atan2(s.radialDir.z, s.radialDir.x)
        : 0.45 + (idx % 3) * 1.1;
      const jitter = ((idx * 17) % 11) / 11;
      const outSpeed = radialLen < 0.08
        ? 0.48 + jitter * 0.2
        : 0.24 + Math.min(1.0, radialLen * 1.15) * 0.85 + jitter * 0.22;
      const upSpeed = 0.2 + (1 - Math.min(1, radialLen)) * 0.25 + jitter * 0.14;
      body.setLinvel(
        {
          x: Math.cos(ang) * outSpeed,
          y: upSpeed,
          z: Math.sin(ang) * outSpeed * 0.84 + 0.05,
        },
        true,
      );
      const tipSpeed = radialLen < 0.08 ? 0.65 : 1.05 + jitter * 0.95;
      body.setAngvel(
        {
          x: Math.sin(ang) * tipSpeed,
          y: (jitter - 0.5) * 0.85,
          z: -Math.cos(ang) * tipSpeed,
        },
        true,
      );
    }

    // 4. Real Rapier3D dynamic rigid bodies for EVERY collar leaf so leaves rest 100% flush on the surface!
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i];
      l.parent.updateMatrixWorld(true);
      tmpM.multiplyMatrices(invPivot, l.parent.matrixWorld);
      l.invParentInPivot.copy(tmpM).invert();

      tmpM2.multiplyMatrices(invPivot, l.mesh.matrixWorld);
      tmpM2.decompose(tmpV, tmpQ, tmpScale);

      const leafBody = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(tmpV.x, tmpV.y, tmpV.z)
          .setRotation({ x: tmpQ.x, y: tmpQ.y, z: tmpQ.z, w: tmpQ.w })
          .setLinearDamping(1.35)
          .setAngularDamping(1.55),
      );

      // Compute exact scaled bounding box of this leaf geometry for flush floor contact!
      l.mesh.geometry.computeBoundingBox();
      const bb = l.mesh.geometry.boundingBox;
      let hx = 0.06, hy = 0.14, hz = 0.008;
      let cx = 0, cy = 0.14, cz = 0;
      if (bb) {
        bb.getSize(tmpV2).multiply(l.baseScale);
        bb.getCenter(tmpV3).multiply(l.baseScale);
        hx = Math.max(0.015, tmpV2.x * 0.48);
        hy = Math.max(0.02, tmpV2.y * 0.48);
        hz = Math.max(0.006, tmpV2.z * 0.48);
        cx = tmpV3.x; cy = tmpV3.y; cz = tmpV3.z;
      }
      // Leaves collide with the floor (0x0001) so they never get wedged mid-air under a stem
      world.createCollider(
        R.ColliderDesc.cuboid(hx, hy, hz)
          .setTranslation(cx, cy, cz)
          .setDensity(0.35)
          .setFriction(0.68)
          .setRestitution(0.08)
          .setCollisionGroups(GROUPS_FLOWER_OPEN),
        leafBody,
      );

      const j = ((i * 19) % 11) / 11;
      leafBody.setLinvel(
        {
          x: Math.sin(l.angle) * (1.25 + j * 0.8),
          y: 0.45 + j * 0.45,
          z: Math.cos(l.angle) * (1.25 + j * 0.8),
        },
        true,
      );
      leafBody.setAngvel({ x: (j - 0.5) * 4.5, y: (j - 0.5) * 3.0, z: (j - 0.5) * 4.5 }, true);
      l.body = leafBody;
    }
  };

  /** Final release once the ribbon loop has pulled all the way through the knot! */
  const releaseBouquet = () => {
    if (state === "untied" || state === "retying") return;
    if (heldStem) {
      const rig = petalRigs.get(heldStem);
      if (rig && rig.attached.length >= rig.totalCount) restoreSingleRig(heldStem);
    }
    heldPetalRig = null;
    clearDetachedPetals();
    // If a single flower was being held or returning, release it cleanly into Rapier3D physics with the rest!
    if (heldStem) {
      heldStem.unit.scale.copy(heldStem.baseScale);
      heldStem = null;
      heldPhase = "none";
      draggingHeld = false;
      notifyHeld(false);
    }
    for (const r of returningStems) r.stem.unit.scale.copy(r.stem.baseScale);
    returningStems.length = 0;
    subState = "released";
    setState("untied");
    untieElapsed = 0;
    hoveredSide = 0;
    playedTug = false;
    playUntieSound();

    // Launch the untied live silk ribbon outward along the exact direction the user pulled it!
    freeKnotPos.set(0, -0.01, 0.02);
    freeTipPos.copy(pullCurrentLocal);
    const pullDir = tmpV.copy(pullCurrentLocal);
    if (pullDir.lengthSq() < 0.01) pullDir.set(grabSide, -0.25, 0.2);
    pullDir.normalize();
    freeKnotVel.set(pullDir.x * 2.1 + grabSide * 0.5, 1.35 + pullDir.y * 0.6, 0.9);
    freeTipVel.set(pullDir.x * 2.8 + grabSide * 0.7, 1.65 + pullDir.y * 0.8, 0.75);

    // Remaining opposite loop & knot slip loose and glide away with the ribbon
    bowVel.set(grabSide * 1.15, 0.95, 0.85);
    bowRotVel.set(1.8, grabSide * 2.8, -grabSide * 2.4);
    bowEuler.set(0, 0, 0);

    // Wrapping paper sheets billow open & fly upward/outward on a dreamy breeze (ZERO material cloning!)
    for (let i = 0; i < sheets.length; i++) {
      const s = sheets[i];
      s.disp.set(0, 0, 0);
      s.rotEuler.set(0, 0, 0);
      const jitter = ((i * 23) % 13) / 13;
      const outX = Math.sin(s.angle);
      const outZ = Math.cos(s.angle);
      s.delay = s.sleeve ? 0.08 : s.inner ? 0.05 + jitter * 0.07 : jitter * 0.04;
      if (s.sleeve) {
        s.vel.set(grabSide * 1.1, 1.45, -0.5);
        s.rotVel.set(1.1, 1.7, -0.9);
      } else {
        const radSpeed = s.inner ? 1.65 + jitter * 0.7 : 2.15 + jitter * 0.85;
        s.vel.set(
          outX * radSpeed + grabSide * 0.75 + (jitter - 0.5) * 0.5,
          1.55 + jitter * 1.15 + (s.inner ? 0.3 : 0),
          outZ * radSpeed * 0.7 - 0.25,
        );
        s.rotVel.set(
          outZ * 1.45 + (jitter - 0.5) * 1.0,
          (jitter - 0.5) * 2.0,
          -outX * 1.5 + (jitter - 0.5) * 0.9,
        );
      }
    }

    // Celebratory petal puff from the crown (lightweight count = 22 for zero frame spike)
    tmpV.set(0, 0.15, 0).applyMatrix4(root.matrixWorld);
    onBurst(tmpV.clone(), 22, 0.72);

    // Spawn Rapier3D bodies right away (or as soon as WASM finishes)
    if (rapierReady) {
      pendingRapierSpawn = false;
      spawnRapierBodies(rapierReady);
    } else {
      pendingRapierSpawn = true;
      preloadRapier()?.then(R => {
        if (pendingRapierSpawn && state === "untied" && !disposed) {
          pendingRapierSpawn = false;
          spawnRapierBodies(R);
        }
      }).catch(() => {});
    }
  };

  /** Starts a crisp 0.34s visible pull-through-the-knot animation (for 1-click/tap or programmatic untie). */
  const startAutoPull = () => {
    if (state === "untied" || state === "retying" || subState === "auto_pull") return;
    subState = "auto_pull";
    setState("pulling");
    autoPullElapsed = 0;
    pullProgress = 0;
    pullCurrentLocal.set(grabSide * 0.16, -0.34, 0.05);
    playTugSound(0.45);
  };

  const triggerRetie = () => {
    if (state !== "untied") return;
    pendingRapierSpawn = false;
    freeRapierWorld();
    subState = "idle";
    setState("retying");
    retieElapsed = 0;
    playRetieSound();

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
      sh.mesh.visible = true;
    }
    for (const f of fillers) {
      f.fromPos.copy(f.obj.position);
      f.fromScale.copy(f.obj.scale);
      f.obj.visible = true;
    }
    if (bandMesh) (bandMesh as THREE.Mesh).visible = true;
    resetBowParts();
    bowFromPos.set(bowBasePos.x + grabSide * 0.35, bowBasePos.y + 0.25, bowBasePos.z + 0.45);
    bowFromQuat.copy(bowBaseQuat);
    bowFromScale.setScalar(0.01);
    bow.position.copy(bowFromPos);
    bow.scale.copy(bowFromScale);
  };

  return {
    get state() { return state; },
    get grabbing() { return (state === "pulling" && subState === "drag") || draggingHeld; },
    get holdingFlower() { return heldStem !== null; },
    get hasPluckedPetals() { return hasAnyPluckedPetals(); },
    get heldFlowerFocusDist() {
      if (!heldStem || heldPhase === "none") return null;
      tmpV.copy(heldStem.headLocal).applyMatrix4(heldStem.unit.matrixWorld);
      return camera.position.distanceTo(tmpV);
    },
    get groundedBlend() { return groundedBlend; },

    hover(clientX: number, clientY: number) {
      if (state === "tied" && subState === "idle") {
        // When a single flower is held in front of the camera, hovering it takes top priority over the bow behind it!
        if (heldStem && isOverHeldFlower(clientX, clientY)) {
          hoveredSide = 0;
          return "grab";
        }
        const side = hitBowSide(clientX, clientY);
        hoveredSide = side;
        if (side !== 0) return "grab";
        if (pickTiedStem(clientX, clientY)) return "pointer";
        return null;
      }
      hoveredSide = 0;
      if (state === "untied") {
        return pickFallenStem(clientX, clientY) ? "pointer" : null;
      }
      return null;
    },

    pointerDown(clientX: number, clientY: number) {
      if (state !== "tied" || subState === "auto_pull") return false;
      // 1. If a single flower is held right in front of the viewer, grabbing it ALWAYS wins over the bow behind it!
      if (heldStem && isOverHeldFlower(clientX, clientY)) {
        if (heldPhase === "plucking") {
          updateCamFrame();
          tmpV.copy(heldWorldPos).sub(heldPlaneOrigin);
          heldOffsetCam.set(tmpV.dot(camRight), tmpV.dot(camUp));
          heldTargetOffsetCam.copy(heldOffsetCam);
          heldVelCam.set(0, 0);
          heldPhase = "held";
        }
        draggingHeld = true;
        heldDragStartClient = { x: clientX, y: clientY };
        heldMaxDragPx = 0;
        getAudio();
        preloadFoleyBuffers();
        if (pointerToHeldCamOffset(clientX, clientY, heldDragGrabDelta)) {
          heldDragGrabDelta.sub(heldOffsetCam);
        } else {
          heldDragGrabDelta.set(0, 0);
        }
        return true;
      }
      // 2. Ribbon bow pull-to-untie
      const side = hitBowSide(clientX, clientY);
      if (side !== 0) {
        grabSide = side;
        subState = "drag";
        setState("pulling");
        downClient = { x: clientX, y: clientY };
        maxDragPx = 0;
        pullProgress = 0;
        playedTug = false;
        getAudio();
        preloadFoleyBuffers();

        pullCurrentLocal.set(grabSide * 0.16, -0.34, 0.05);
        if (pointerToBowLocal(clientX, clientY, hitLocal)) {
          pullTargetLocal.copy(hitLocal);
        } else {
          pullTargetLocal.copy(pullCurrentLocal);
        }
        return true;
      }
      return false;
    },

    pointerMove(clientX: number, clientY: number) {
      if (draggingHeld && heldStem) {
        const dragPx = Math.hypot(clientX - heldDragStartClient.x, clientY - heldDragStartClient.y);
        if (dragPx > heldMaxDragPx) heldMaxDragPx = dragPx;
        const nextOff = new THREE.Vector2();
        if (pointerToHeldCamOffset(clientX, clientY, nextOff)) {
          const halfH = holdDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
          const halfW = halfH * (camera.aspect || 1);
          heldTargetOffsetCam.set(
            THREE.MathUtils.clamp(nextOff.x - heldDragGrabDelta.x, -halfW * 0.78, halfW * 0.78),
            THREE.MathUtils.clamp(nextOff.y - heldDragGrabDelta.y, -halfH * 0.34, halfH * 0.58),
          );
        }
        return true;
      }
      if (state !== "pulling" || subState !== "drag") return false;
      const dragPx = Math.hypot(clientX - downClient.x, clientY - downClient.y);
      if (dragPx > maxDragPx) maxDragPx = dragPx;

      if (pointerToBowLocal(clientX, clientY, hitLocal)) {
        // If user grabbed right near the knot center, let their pull direction pick which loop unravels!
        if (pullProgress < 0.15 && Math.abs(hitLocal.x) > 0.14) {
          grabSide = hitLocal.x < 0 ? -1 : 1;
        }
        pullTargetLocal.copy(hitLocal);
        // Progress tracks real physical distance pulled away from the knot!
        const distFromKnot = hitLocal.length();
        pullProgress = Math.max(0, Math.min(1, (distFromKnot - 0.24) / 0.86));
      } else {
        pullProgress = Math.max(0, Math.min(1, dragPx / 120));
      }

      if (pullProgress > 0.28 && !playedTug) {
        playedTug = true;
        playTugSound(pullProgress);
      }

      // The instant the loop slips all the way through the knot (pullProgress >= 1), it unties right in your hand!
      if (pullProgress >= 0.98) {
        pullCurrentLocal.copy(pullTargetLocal);
        releaseBouquet();
      }
      return true;
    },

    pointerUp(clientX: number, clientY: number, cancelled = false) {
      if (draggingHeld) {
        draggingHeld = false;
        const dragPx = Math.hypot(clientX - heldDragStartClient.x, clientY - heldDragStartClient.y);
        if (!cancelled && Math.max(dragPx, heldMaxDragPx) < 12 && heldStem) {
          // Tapping the held flower plucks ONE real 3D petal straight off the bloom so it gently flutters down!
          if (!detachOneRealPetal(clientX, clientY)) {
            // All real petals already plucked -> gentle tactile wiggle & soft brush
            heldTapSpin += 0.3;
            playPetalFallSound();
          }
        } else {
          // Glide gently back to the balanced center presentation pose so it's easy to keep playing with or return
          heldTargetOffsetCam.set(0, 0);
        }
        return true;
      }
      if (state !== "pulling" || subState !== "drag") return false;
      if (cancelled) {
        recoilStartProgress = pullProgress;
        recoilFromLocal.copy(pullCurrentLocal);
        recoilElapsed = 0;
        subState = "recoil";
        setState("tied");
        return true;
      }
      const dragPx = Math.hypot(clientX - downClient.x, clientY - downClient.y);
      if (Math.max(dragPx, maxDragPx) < 14) {
        // Quick click/tap on the ribbon bow plays the full smooth pull-through-the-knot untie!
        startAutoPull();
      } else if (pullProgress >= 0.62) {
        // Pulled most of the way through -> finish slipping the ribbon free!
        pullCurrentLocal.copy(pullTargetLocal);
        releaseBouquet();
      } else {
        // Playful partial tug -> elastic recoil neatly back into a tied bow!
        recoilStartProgress = pullProgress;
        recoilFromLocal.copy(pullCurrentLocal);
        recoilElapsed = 0;
        subState = "recoil";
        setState("tied");
      }
      return true;
    },

    tapTiedFlower(clientX: number, clientY: number) {
      if (state !== "tied" || subState !== "idle") return false;
      // Clicking another flower in the bouquet smoothly plucks it out to your front!
      const picked = pickTiedStem(clientX, clientY);
      if (picked) {
        pluckStem(picked);
        return true;
      }
      // Clicking empty space / bouquet while holding a flower smoothly places it back into its exact bouquet slot!
      if (heldStem && !isOverHeldFlower(clientX, clientY)) {
        sendHeldBack(false);
        return true;
      }
      return false;
    },

    returnFlower() {
      sendHeldBack(false);
    },

    restorePetals() {
      restoreAllPetals(false);
    },

    tapFallen(clientX: number, clientY: number) {
      if (state !== "untied" || !world) return false;
      const hit = pickFallenStem(clientX, clientY);
      if (!hit || !hit.body) return false;
      const rx = (Math.random() - 0.5) * 1.05;
      const rz = (Math.random() - 0.5) * 1.05;
      hit.body.applyImpulse({ x: rx, y: 2.3 + Math.random() * 0.6, z: rz }, true);
      hit.body.applyTorqueImpulse(
        {
          x: (Math.random() - 0.5) * 0.4,
          y: (Math.random() - 0.5) * 0.3,
          z: (Math.random() - 0.5) * 0.4,
        },
        true,
      );
      playHopSound();
      tmpV.copy(hit.headLocal).applyMatrix4(hit.unit.matrixWorld);
      onBurst(tmpV.clone(), 7, 0.45, "fall");
      return true;
    },

    untie() {
      startAutoPull();
    },

    retie() {
      triggerRetie();
    },

    update(dt: number, elapsed: number) {
      if (disposed) return;

      const targetGround = state === "untied" ? 1 : 0;
      groundedBlend += (targetGround - groundedBlend) * (1 - Math.exp(-dt * 7));

      // 0. Step any plucked real 3D petals fluttering gently downward onto the studio floor!
      if (detachedPetals.length) {
        const petalFloor = floor + 0.015;
        const drag = Math.exp(-dt * 1.9);
        for (let i = detachedPetals.length - 1; i >= 0; i--) {
          const dp = detachedPetals[i];
          dp.age += dt;
          if (!dp.landed) {
            dp.vel.y = Math.max(-0.82, dp.vel.y - 0.78 * dt);
            dp.vel.multiplyScalar(drag);
            // Airy rocking flutter like a real tulip/rose petal floating gently down through a calm room!
            const swayX = Math.sin(dp.age * 3.6 + dp.phase) * 0.42;
            const swayZ = Math.cos(dp.age * 2.9 + dp.phase) * 0.24;
            dp.pos.x += (dp.vel.x + swayX) * dt;
            dp.pos.y += dp.vel.y * dt;
            dp.pos.z += (dp.vel.z + swayZ) * dt;
            dp.quat.multiply(tmpQ.setFromAxisAngle(dp.spinAxis, dp.spinRate * dt));
            if (dp.pos.y <= petalFloor) {
              dp.pos.y = petalFloor;
              dp.landed = true;
            }
            dp.mesh.position.copy(dp.pos);
            dp.mesh.quaternion.copy(dp.quat);
          } else {
            // Settle softly flat on the floor
            tmpQ.setFromEuler(new THREE.Euler(-Math.PI * 0.5, dp.phase, 0));
            dp.quat.slerp(tmpQ, 1 - Math.exp(-dt * 6));
            dp.mesh.quaternion.copy(dp.quat);
          }
          // After resting on the floor for a moment, gently shrink & clear so memory stays spotless
          if (dp.age > 5.5) {
            const fade = Math.max(0, 1 - (dp.age - 5.5) / 0.8);
            dp.mesh.scale.copy(dp.baseScale).multiplyScalar(Math.max(0.001, fade));
            if (fade <= 0.01) {
              dp.mesh.removeFromParent();
              dp.mesh.geometry.dispose();
              detachedPetals.splice(i, 1);
            }
          }
        }
      }

      // 1. Tied idle, held single-flower motion, returning flowers, & playful elastic bow recoil
      if (state === "tied") {
        // 1a. Smoothly animate any returning flower(s): rise clear ABOVE the front wrapper lip, align above the
        //     bouquet mouth, and glide straight DOWN along its stem axis into its exact slot (ZERO wrapper clipping!).
        if (returningStems.length) {
          for (let i = returningStems.length - 1; i >= 0; i--) {
            const r = returningStems[i];
            r.elapsed += dt;
            const u = Math.min(1, r.elapsed / RETURN_DUR);
            const e = easeInOutCubic(u);
            r.stem.parent.updateMatrixWorld(true);
            invParentMat.copy(r.stem.parent.matrixWorld).invert();
            // Compute live target slot world position, rotation, and TRUE resting world scale (zero pop on return!).
            tmpV2.copy(r.stem.basePos).applyMatrix4(r.stem.parent.matrixWorld);
            r.stem.parent.getWorldQuaternion(tmpQ2).multiply(r.stem.baseQuat);
            r.stem.parent.getWorldScale(tmpScale);
            const restWorldScale = ((tmpScale.x * r.stem.baseScale.x) + (tmpScale.y * r.stem.baseScale.y) + (tmpScale.z * r.stem.baseScale.z)) / 3;

            const clearDist = clearanceAlongSlot(r.stem, tmpV2, tmpQ2, r.fromScale, arcAxis);
            // P2 sits directly along the stem's resting bouquet axis cleanly above the open bouquet collar
            arcP2.copy(tmpV2).addScaledVector(arcAxis, clearDist * 1.12);
            // P1 lifts cleanly UP in front of the wrapper (never cutting inward before clearing the rim!)
            arcP1.copy(r.fromWorldPos);
            arcP1.y = Math.max(r.fromWorldPos.y + 1.05, arcP2.y + 0.12);
            evalCubicBezier(r.fromWorldPos, arcP1, arcP2, tmpV2, e, tmpV);

            // Finish aligning the stem angle BEFORE descending straight into the bouquet mouth!
            const rotE = easeInOutCubic(Math.min(1, u / 0.62));
            tmpQ.slerpQuaternions(r.fromWorldQuat, tmpQ2, rotE);
            const sclE = easeInOutCubic(Math.max(0, (u - 0.52) / 0.48));
            const scl = THREE.MathUtils.lerp(r.fromScale, restWorldScale, sclE);

            if (u >= 1) {
              r.stem.unit.position.copy(r.stem.basePos);
              r.stem.unit.quaternion.copy(r.stem.baseQuat);
              r.stem.unit.scale.copy(r.stem.baseScale);
              returningStems.splice(i, 1);
            } else {
              tmpM.compose(tmpV, tmpQ, tmpScale.setScalar(scl));
              tmpM2.multiplyMatrices(invParentMat, tmpM);
              tmpM2.decompose(r.stem.unit.position, r.stem.unit.quaternion, r.stem.unit.scale);
            }
          }
        }

        // 1b. Animate the currently held single flower floating & waving right in front of the viewer!
        if (heldStem && heldPhase !== "none") {
          updateCamFrame();
          const safeDt = Math.min(0.05, Math.max(0.001, dt));

          // Substepped 2nd-order critically damped physics spring for position & aerodynamic banking:
          // guarantees silky C¹-continuous velocity and ZERO mouse-polling jitter or flicker at any FPS!
          const posOmega = draggingHeld ? 16.5 : 7.8;
          const rotOmega = 10.5;
          const idleTarget = draggingHeld ? 0 : 1;
          heldIdleMix += (idleTarget - heldIdleMix) * (1 - Math.exp(-safeDt * 6.5));
          heldTapSpin *= Math.exp(-safeDt * 5.0);

          const idleSway = Math.sin(elapsed * 1.25) * 0.045 * heldIdleMix;
          const bob = Math.sin(elapsed * 1.95) * 0.026 * heldIdleMix;

          for (let left = safeDt; left > 1e-5; ) {
            const h = Math.min(left, 1 / 120);
            // Position spring (heldOffsetCam follows heldTargetOffsetCam with zero overshoot/jitter)
            const ax = posOmega * posOmega * (heldTargetOffsetCam.x - heldOffsetCam.x) - 2 * posOmega * heldVelCam.x;
            const ay = posOmega * posOmega * (heldTargetOffsetCam.y - heldOffsetCam.y) - 2 * posOmega * heldVelCam.y;
            heldVelCam.x += ax * h;
            heldVelCam.y += ay * h;
            heldOffsetCam.x += heldVelCam.x * h;
            heldOffsetCam.y += heldVelCam.y * h;

            // Smooth aerodynamic bank & pitch spring driven by the continuous spring velocity
            const targetBank = THREE.MathUtils.clamp(-heldVelCam.x * 0.11 + idleSway, -0.44, 0.44);
            const targetPitch = THREE.MathUtils.clamp(0.28 + heldVelCam.y * 0.065, -0.08, 0.56);
            const ab = rotOmega * rotOmega * (targetBank - heldBank) - 2 * rotOmega * heldBankVel;
            const ap = rotOmega * rotOmega * (targetPitch - heldPitch) - 2 * rotOmega * heldPitchVel;
            heldBankVel += ab * h;
            heldPitchVel += ap * h;
            heldBank += heldBankVel * h;
            heldPitch += heldPitchVel * h;

            left -= h;
          }

          if (draggingHeld) {
            const speed = Math.hypot(heldVelCam.x, heldVelCam.y);
            if (speed > 2.35) {
              const intensity = Math.min(1, (speed - 2.35) / 6.5);
              playWindSwoosh(intensity);
              // When waving very briskly, occasionally shake loose 1 real petal off the bloom!
              const nowMs = performance.now();
              if (speed > 5.4 && nowMs - lastPetalShedAt > 650 && heldPetalRig && heldPetalRig.attached.length > 2) {
                lastPetalShedAt = nowMs;
                detachOneRealPetal();
              }
            }
          }

          // Hero front-of-camera target world position & graceful upright orientation
          tmpV2.copy(heldPlaneOrigin)
            .addScaledVector(camRight, heldOffsetCam.x)
            .addScaledVector(camUp, heldOffsetCam.y + bob);

          const yawY = Math.sin(elapsed * 0.7) * 0.12 * heldIdleMix + heldOffsetCam.x * 0.18 + heldTapSpin;
          heldEuler.set(heldPitch, yawY, heldBank, "YXZ");
          tmpQ2.copy(camBasisQ).multiply(tmpQ.setFromEuler(heldEuler)).multiply(heldAlignUpright);

          if (heldPhase === "plucking") {
            heldElapsed += safeDt;
            const u = Math.min(1, heldElapsed / PLUCK_DUR);
            const e = easeInOutCubic(u);
            // Pull straight UP along the stem's resting bouquet axis out the open top, clear over the front wrapper lip
            // while staying 100% visible in frame, and glide forward down into your hand (ZERO wrapper clipping!).
            const clearDist = clearanceAlongSlot(heldStem, heldFromWorldPos, heldFromWorldQuat, holdScale, arcAxis);
            arcP1.copy(heldFromWorldPos).addScaledVector(arcAxis, clearDist * 1.12);
            arcP2.copy(tmpV2);
            arcP2.y = Math.max(tmpV2.y + 1.05, arcP1.y + 0.12);
            evalCubicBezier(heldFromWorldPos, arcP1, arcP2, tmpV2, e, heldWorldPos);

            // Keep stem aligned with the bouquet mouth as it lifts out, then turn gracefully to face the viewer!
            const rotE = easeInOutCubic(Math.max(0, (u - 0.24) / 0.76));
            heldWorldQuat.slerpQuaternions(heldFromWorldQuat, tmpQ2, rotE);
            // Smoothly hold true original size (no shrinking!) as it glides cleanly into the foreground!
            const sclE = easeInOutCubic(Math.min(1, u / 0.48));
            heldScale = THREE.MathUtils.lerp(heldBaseWorldScale, holdScale, sclE);
            if (u >= 1) heldPhase = "held";
          } else {
            heldWorldPos.copy(tmpV2);
            heldWorldQuat.copy(tmpQ2);
            heldScale += (holdScale - heldScale) * (1 - Math.exp(-safeDt * 12));
          }

          heldStem.parent.updateMatrixWorld(true);
          invParentMat.copy(heldStem.parent.matrixWorld).invert();
          tmpM.compose(heldWorldPos, heldWorldQuat, tmpScale.setScalar(heldScale));
          tmpM2.multiplyMatrices(invParentMat, tmpM);
          tmpM2.decompose(heldStem.unit.position, heldStem.unit.quaternion, heldStem.unit.scale);
          heldStem.unit.updateMatrixWorld(true);
        }

        if (subState === "recoil") {
          recoilElapsed += dt;
          const u = Math.min(1, recoilElapsed / 0.24);
          const p = recoilStartProgress * (1 - easeOutCubic(u));
          tmpV2.set(grabSide * 0.16, -0.34, 0.05);
          pullCurrentLocal.lerpVectors(recoilFromLocal, tmpV2, easeOutCubic(u));
          poseUntyingBow(p, pullCurrentLocal, grabSide, elapsed);
          if (u >= 1) {
            subState = "idle";
            resetBowParts();
          }
          return;
        }

        // Cute gentle hover flutter ONLY on the hovered side's loop & tail!
        for (const p of bowParts) {
          const active = hoveredSide !== 0 && p.side === hoveredSide ? 1 : 0;
          if (p.kind === "loop") {
            const wiggle = active * Math.sin(elapsed * 9.5 + p.side) * 0.08;
            p.obj.rotation.z += (p.baseRot.z + wiggle - p.obj.rotation.z) * (1 - Math.exp(-dt * 14));
          } else if (p.kind === "tail") {
            const sway = active * Math.sin(elapsed * 8.5 + p.side) * 0.11;
            p.obj.rotation.z += (p.baseRot.z + sway - p.obj.rotation.z) * (1 - Math.exp(-dt * 14));
          }
        }
        return;
      }

      // 2. Actively pulling the silk ribbon (live mouse drag OR smooth 1-tap auto-pull!)
      if (state === "pulling") {
        if (subState === "drag") {
          // Crisp follow right to the mouse cursor's 3D world position (zero lag, zero floaty detach!)
          pullCurrentLocal.lerp(pullTargetLocal, 1 - Math.exp(-dt * 32));
          poseUntyingBow(pullProgress, pullCurrentLocal, grabSide, elapsed);
        } else if (subState === "auto_pull") {
          autoPullElapsed += dt;
          const u = Math.min(1, autoPullElapsed / AUTO_PULL_DUR);
          const e = easeInOutCubic(u);
          pullProgress = e;
          pullCurrentLocal.set(
            grabSide * (0.16 + e * 1.05),
            -0.34 + e * 0.22 - Math.sin(u * Math.PI) * 0.08,
            0.05 + e * 0.18,
          );
          poseUntyingBow(pullProgress, pullCurrentLocal, grabSide, elapsed);
          if (u >= 1) {
            releaseBouquet();
          }
        }
        return;
      }

      // 3. Untied: Rapier3D falling flowers + whipping silk ribbon + flying wrapping paper (ZERO shader compiles!)
      if (state === "untied") {
        untieElapsed += dt;

        // 3a. Step Rapier3D physics at fixed 60Hz (lightweight, exact curved stems + petal hulls + leaves)
        if (world) {
          if (!interFlowerCollisionEnabled && untieElapsed >= 0.18) {
            interFlowerCollisionEnabled = true;
            for (const s of stems) {
              for (const c of s.colliders) c.setCollisionGroups(GROUPS_FLOWER_FULL);
            }
          }

          rapierAccumulator = Math.min(0.05, rapierAccumulator + dt);
          const STEP = 1 / 60;
          while (rapierAccumulator >= STEP) {
            world.timestep = STEP;
            world.step();
            rapierAccumulator -= STEP;
          }

          for (const s of stems) {
            if (!s.body) continue;
            const t = s.body.translation();
            const r = s.body.rotation();
            const lv = s.body.linvel();
            if (s.wasAirborne && t.y < floor + 0.55 && Math.abs(lv.y) < 1.2 && untieElapsed > 0.2) {
              s.wasAirborne = false;
              playSoftLandSound(Math.hypot(lv.x, lv.y, lv.z) + 1.1);
            }
            tmpV.set(t.x, t.y, t.z);
            tmpQ.set(r.x, r.y, r.z, r.w);
            // Slender cut flowers cannot balance vertically upright/upside-down on a single stem tip or petal rim:
            // apply gentle natural gravity topple if a stem wedges near-vertical after landing!
            if (untieElapsed > 0.55 && untieElapsed < 3.2) {
              tmpV2.copy(s.headLocal).sub(s.footLocal).normalize().applyQuaternion(tmpQ);
              if (Math.abs(tmpV2.y) > 0.62) {
                const dirX = Math.abs(tmpV2.x) + Math.abs(tmpV2.z) > 0.08 ? tmpV2.x : Math.cos(s.index * 1.7);
                const dirZ = Math.abs(tmpV2.x) + Math.abs(tmpV2.z) > 0.08 ? tmpV2.z : Math.sin(s.index * 1.7);
                const sign = tmpV2.y >= 0 ? 1 : -1;
                s.body.applyTorqueImpulse({ x: sign * dirZ * 0.025, y: 0, z: -sign * dirX * 0.025 }, true);
              }
            }
            tmpM.compose(tmpV, tmpQ, ONE);
            tmpM2.multiplyMatrices(s.invParentInPivot, tmpM);
            tmpM2.decompose(s.unit.position, s.unit.quaternion, tmpScale);
          }

          for (const l of leaves) {
            if (!l.body) continue;
            const t = l.body.translation();
            const r = l.body.rotation();
            tmpV.set(t.x, t.y, t.z);
            tmpQ.set(r.x, r.y, r.z, r.w);
            tmpM.compose(tmpV, tmpQ, ONE);
            tmpM2.multiplyMatrices(l.invParentInPivot, tmpM);
            tmpM2.decompose(l.mesh.position, l.mesh.quaternion, tmpScale);
            l.mesh.scale.copy(l.baseScale);
          }
        }

        // 3b. Waist ribbon band uncurls & shrinks away cleanly (ZERO material clone!)
        if (bandMesh) {
          const bm = bandMesh as THREE.Mesh;
          if (untieElapsed < 0.24) {
            const u = untieElapsed / 0.24;
            const open = 1 + easeOutCubic(u) * 0.48;
            const shrink = Math.max(0.001, 1 - u * u);
            bm.scale.set(bandBaseScale.x * open, bandBaseScale.y * shrink, bandBaseScale.z * open);
            bm.position.y = bandBasePos.y - u * 0.12;
          } else {
            bm.visible = false;
          }
        }

        // 3c. Untied live silk ribbon & opposite loose loop whip & flutter away on the breeze!
        if (untieElapsed < 1.35) {
          const drag = Math.exp(-dt * 1.6);
          freeKnotVel.x = freeKnotVel.x * drag + grabSide * 0.7 * dt;
          freeKnotVel.y = freeKnotVel.y * drag + (0.85 + Math.sin(untieElapsed * 7) * 0.45) * dt;
          freeTipVel.x = freeTipVel.x * drag + grabSide * 0.9 * dt;
          freeTipVel.y = freeTipVel.y * drag + (1.1 + Math.cos(untieElapsed * 6.5) * 0.55) * dt;
          freeKnotPos.addScaledVector(freeKnotVel, dt);
          freeTipPos.addScaledVector(freeTipVel, dt);

          // Shrink smoothly once well clear in the sky (ZERO transparent shader compile!)
          const vanish = untieElapsed < 0.85 ? 1 : Math.max(0.001, 1 - (untieElapsed - 0.85) / 0.48);
          if (liveRibbon) {
            liveRibbon.mesh.visible = vanish > 0.02;
            tmpC1.lerpVectors(freeKnotPos, freeTipPos, 0.34);
            tmpC1.y += Math.sin(untieElapsed * 10) * 0.12;
            tmpC2.lerpVectors(freeKnotPos, freeTipPos, 0.68);
            tmpC2.y -= Math.cos(untieElapsed * 9) * 0.12;
            liveRibbon.setCurve(freeKnotPos, tmpC1, tmpC2, freeTipPos, 0.065, elapsed * 12);
          }

          // Opposite loose loop & knot flutter off gently and tuck away
          bow.position.addScaledVector(bowVel, dt);
          bowVel.multiplyScalar(drag);
          bowVel.y += 0.55 * dt;
          bowEuler.x += bowRotVel.x * dt;
          bowEuler.y += bowRotVel.y * dt;
          bowEuler.z += bowRotVel.z * dt;
          bow.quaternion.copy(bowBaseQuat).multiply(tmpQ.setFromEuler(bowEuler));
          bow.scale.copy(bowBaseScale).multiplyScalar(vanish);
        } else {
          bow.visible = false;
          if (liveRibbon) liveRibbon.mesh.visible = false;
        }

        // 3d. Wrapping paper sheets billow open & fly upward/outward on the breeze (ZERO material clones!)
        for (const sh of sheets) {
          const localT = untieElapsed - sh.delay;
          if (localT <= 0) continue;
          if (localT > 2.2) {
            sh.mesh.visible = false;
            continue;
          }
          const drag = Math.exp(-dt * 1.0);
          const flutter = Math.sin(localT * sh.flutterFreq + sh.flutterPhase);
          const crossFlutter = Math.cos(localT * (sh.flutterFreq * 0.78) + sh.flutterPhase);
          sh.vel.x = sh.vel.x * drag + (grabSide * 1.15 + flutter * 0.55) * dt;
          sh.vel.y = sh.vel.y * drag + (1.65 + crossFlutter * 0.65) * dt;
          sh.vel.z = sh.vel.z * drag + (-0.35 + flutter * 0.35) * dt;
          sh.disp.addScaledVector(sh.vel, dt);

          sh.rotEuler.x += (sh.rotVel.x + flutter * 0.8) * dt;
          sh.rotEuler.y += (sh.rotVel.y + crossFlutter * 0.6) * dt;
          sh.rotEuler.z += (sh.rotVel.z + flutter * 0.65) * dt;
          tmpQ.setFromEuler(sh.rotEuler);

          // Scale gently down only once high & well clear of the viewport (zero alpha shader compile!)
          const scaleFactor = localT < 1.35 ? 1 : Math.max(0.001, 1 - (localT - 1.35) / 0.8);
          tmpV.copy(sh.centroid).multiplyScalar(scaleFactor).applyQuaternion(tmpQ);
          sh.mesh.position.copy(sh.basePos).add(sh.centroid).add(sh.disp).sub(tmpV);
          sh.mesh.quaternion.copy(sh.baseQuat).multiply(tmpQ);
          sh.mesh.scale.copy(sh.baseScale).multiplyScalar(scaleFactor);
          sh.mesh.visible = scaleFactor > 0.02;
        }

        // 3e. Filler relaxes downward and tucks away cleanly via scale (ZERO material clone!)
        for (const f of fillers) {
          if (untieElapsed < 0.42) {
            const u = untieElapsed / 0.42;
            const e = easeOutCubic(u);
            f.obj.position.y = f.basePos.y - e * 0.48;
            f.obj.scale.copy(f.baseScale).multiplyScalar(Math.max(0.001, 1 - u * u));
          } else {
            f.obj.visible = false;
          }
        }
        return;
      }

      // 4. Re-tying: smooth magnetic flight back into the exact tied bouquet!
      if (state === "retying") {
        retieElapsed += dt;
        const u = Math.min(1, retieElapsed / RETIE_DUR);
        const e = easeOutCubic(u);
        const spring = u < 1 ? easeOutBack(Math.min(1, u * 1.04)) : 1;

        for (const s of stems) {
          const stagger = Math.min(0.16, (s.index % 6) * 0.022);
          const su = Math.max(0, Math.min(1, (retieElapsed - stagger) / (RETIE_DUR - stagger)));
          const se = easeOutCubic(su);
          s.unit.position.lerpVectors(s.fromPos, s.basePos, se);
          s.unit.position.y += Math.sin(su * Math.PI) * 0.26;
          s.unit.quaternion.slerpQuaternions(s.fromQuat, s.baseQuat, se);
        }

        for (const l of leaves) {
          l.mesh.position.lerpVectors(l.fromPos, l.basePos, e);
          l.mesh.quaternion.slerpQuaternions(l.fromQuat, l.baseQuat, e);
        }

        const fillU = Math.max(0, Math.min(1, (u - 0.22) / 0.65));
        for (const f of fillers) {
          f.obj.visible = fillU > 0.02;
          f.obj.position.lerpVectors(f.fromPos, f.basePos, easeOutCubic(fillU));
          f.obj.scale.copy(f.baseScale).multiplyScalar(Math.max(0.001, easeOutCubic(fillU)));
        }

        const wrapU = Math.max(0, Math.min(1, (u - 0.14) / 0.74));
        const wrapE = easeOutCubic(wrapU);
        for (const sh of sheets) {
          tmpV.set(
            sh.basePos.x + Math.sin(sh.angle) * 1.4,
            sh.basePos.y + 0.9,
            sh.basePos.z + Math.cos(sh.angle) * 1.2,
          );
          sh.mesh.position.lerpVectors(tmpV, sh.basePos, wrapE);
          sh.mesh.quaternion.slerpQuaternions(sh.fromQuat, sh.baseQuat, wrapE);
          sh.mesh.scale.copy(sh.baseScale).multiplyScalar(0.25 + 0.75 * wrapE);
          sh.mesh.visible = true;
        }

        const bowU = Math.max(0, Math.min(1, (u - 0.44) / 0.56));
        const bowE = easeOutCubic(bowU);
        if (bandMesh) {
          const bm = bandMesh as THREE.Mesh;
          bm.visible = bowU > 0.05;
          bm.position.set(bandBasePos.x, THREE.MathUtils.lerp(bandBasePos.y - 0.12, bandBasePos.y, bowE), bandBasePos.z);
          bm.scale.set(
            THREE.MathUtils.lerp(bandBaseScale.x * 1.32, bandBaseScale.x, bowE),
            THREE.MathUtils.lerp(bandBaseScale.y * 0.2, bandBaseScale.y, bowE),
            THREE.MathUtils.lerp(bandBaseScale.z * 1.32, bandBaseScale.z, bowE),
          );
        }
        bow.visible = bowU > 0.05;
        bow.position.lerpVectors(bowFromPos, bowBasePos, bowE);
        bow.quaternion.slerpQuaternions(bowFromQuat, bowBaseQuat, bowE);
        bow.scale.copy(bowBaseScale).multiplyScalar(Math.max(0.001, Math.min(1.06, spring * bowE)));

        if (u >= 1) {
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
            sh.mesh.visible = true;
          }
          for (const f of fillers) {
            f.obj.position.copy(f.basePos);
            f.obj.quaternion.copy(f.baseQuat);
            f.obj.scale.copy(f.baseScale);
            f.obj.visible = true;
          }
          if (bandMesh) {
            (bandMesh as THREE.Mesh).position.copy(bandBasePos);
            (bandMesh as THREE.Mesh).scale.copy(bandBaseScale);
            (bandMesh as THREE.Mesh).visible = true;
          }
          resetBowParts();
          subState = "idle";
          setState("tied");
        }
      }
    },

    dispose() {
      disposed = true;
      pendingRapierSpawn = false;
      restoreAllPetals(true);
      fallingPetalsGroup.removeFromParent();
      freeRapierWorld();
      if (liveRibbon) {
        liveRibbon.mesh.removeFromParent();
        liveRibbon.geo.dispose();
      }
    },
  };
}
