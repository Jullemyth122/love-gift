// Modular 3D Interactive Gift Suite — all 12 tactile, physics-driven, audio-reactive bouquet interactions:
//  1. Pull-to-Untie Ribbon & Bloom       (untie)
//  2. Orbiting 3D Polaroid Ring          (polaroidRing)
//  3. Interactive Butterflies/Bees/Flies (perchedCritters)
//  4. 3D Wax-Sealed Envelope             (waxEnvelope)
//  5. Pluckable Petals with Secret Notes (pluckPetals)
//  6. Spinning Mini Vinyl / Music Box    (vinyl)
//  7. Tap-to-Unbox Mini Gift at Base     (miniGift)
//  8. Dangling Ribbon Charms             (ribbonCharm)
//  9. Blow-to-Wish Candle/Sparkler/Dand. (blowWish)
// 10. Interactive Micro-Weather Dome     (weatherDome)
// 11. Swipeable Glass Wind Chimes        (windChimes)
// 12. Water-to-Grow Reveal               (waterGrow)

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FlowerSpec, Interaction } from "@/lib/flower-spec";
import type { ShownPhoto } from "@/lib/collage";
import { paint, petalGeometry, random, softDisc } from "./flora";
import { heartShape } from "./gifts";
import {
  interactiveBeatPulse,
  playBlowWhoosh,
  playBoxPop,
  playBoxShake,
  playCharmTinkle,
  playPentatonicChime,
  playPetalPluck,
  playPolaroidFlip,
  playRibbonUntie,
  playWaterDrop,
  playWaxCrack,
  setVinylMusicPlaying,
  stopInteractiveAudio,
} from "./interactive-sound";

export type MicroWeatherMode = "blossoms" | "rain" | "snow" | "aurora" | "clear";

export type InteractiveHUDState = {
  /** Brief floating toast (e.g. secret petal note, "Make a wish ✨", keepsake reveal). */
  toast?: { id: number; text: string; accent?: string };
  /** Active micro-weather dome mode when `weatherDome` is enabled. */
  weatherMode?: MicroWeatherMode;
  /** Whether the blow-to-wish candle/sparkler/dandelion is currently lit/ready (shows optional mic blow pill). */
  wish?: { kind: "candle" | "sparkler" | "dandelion"; active: boolean; micListening: boolean };
  /** Water-to-grow live progress (0..1) and whether the user is currently watering. */
  water?: { progress: number; pouring: boolean };
  /** Wax-sealed envelope open state with short message preview. */
  envelope?: { open: boolean; lines: string[] };
  /** Spinning vinyl / music box play state. */
  vinyl?: { playing: boolean; style: "vinyl" | "musicbox" };
  /** Tap-to-unbox mini gift state. */
  miniGift?: { taps: number; opened: boolean; itemLabel: string };
  /** Pull-to-untie ribbon state. */
  untie?: { untied: boolean };
  /** Quick subtle hint showing what the user can tap/swipe in this scene. */
  hints: string[];
};

export type InteractiveSuiteOptions = {
  spec: FlowerSpec;
  arrangementGroup: THREE.Group;
  blooms: THREE.Object3D[];
  floorY: number;
  accentHex: string;
  ribbonHex: string;
  petalColors: string[];
  photos?: ShownPhoto[];
  onBurst: (kind: "petals" | "sparkles" | "hearts" | "confetti", origin: THREE.Vector3, count?: number) => void;
  onHUD: (state: InteractiveHUDState) => void;
};

export type InteractiveSuite = {
  /** Attached to `pivot` (turns and bobs with the bouquet). */
  pivotGroup: THREE.Group;
  /** Attached to `floorGroup` (stays grounded on the floor, turns with view). */
  floorGroup: THREE.Group;
  /** Live update every animation frame. */
  update(t: number, dt: number, camera: THREE.Camera, pointerRay: THREE.Raycaster | null, pointerMoving: boolean): void;
  /** Returns true if this interactive layer handled a tap at the given ray. */
  onTap(ray: THREE.Raycaster, hitEmptyBackground: boolean): boolean;
  /** Returns true if pointerdown grabbed an interactive drag/hold handle (ribbon pull, watering can hold). */
  onPointerDown(ray: THREE.Raycaster): boolean;
  /** Handles pointermove while dragging or hovering/swiping chimes, charms, and perched critters. */
  onPointerMove(ray: THREE.Raycaster, dx: number, dy: number): boolean;
  /** Ends active drag/hold (ribbon pull release or watering can release). */
  onPointerUp(): void;
  /** True when the cursor hovers over any interactive 3D prop. */
  isHovering(ray: THREE.Raycaster): boolean;
  /** Programmatic UI controls (e.g. weather pill click, mic-blow trigger, hold-to-water button). */
  setWeatherMode(mode: MicroWeatherMode): void;
  triggerBlowWish(): void;
  setWatering(pouring: boolean): void;
  toggleMicWish(): void;
  /** Instantaneous musical beat pulse [0..1] for bouquet sway. */
  beatPulse(): number;
  dispose(): void;
};

const SECRET_NOTES = [
  "Your laugh is my favorite sound ♡",
  "Still thinking about the day we met ✨",
  "You make ordinary days feel magical",
  "My favorite person in every room ♡",
  "Thank you for always being so kind",
  "Every little moment with you counts ✨",
  "You’re the best part of my day ♡",
  "I’d pick you in every lifetime",
  "Never change your smile ✨",
  "10/10 would fall for you again ♡",
];

const LOVES_ME_NOTES = [
  "Loves me ♡",
  "Loves me even more ♡",
  "Definitely loves me ✨",
  "Head over heels ♡",
  "Forever & always ♡",
];

const POLAROID_MEMORIES: { title: string; date: string; back: string; palette: [string, string, string] }[] = [
  { title: "Golden Evening", date: "Oct 14 · 6:42 PM", back: "The sky turned peach and I forgot to look away from you.", palette: ["#f7c6a3", "#d88ca6", "#5868a8"] },
  { title: "Coffee & Rain", date: "Nov 03 · 3:15 PM", back: "Two warm cups, fogged windows, and hours that felt like minutes.", palette: ["#c9dcf0", "#8da9c4", "#3d536b"] },
  { title: "Midnight Walk", date: "Dec 21 · 11:08 PM", back: "Cold air, bright stars, and your hand warm in mine.", palette: ["#253a6e", "#5278b8", "#f6d79c"] },
  { title: "Sunday Blooms", date: "Feb 12 · 10:20 AM", back: "Picked these because they reminded me of your laugh.", palette: ["#f9d4e2", "#e69db8", "#74a57f"] },
  { title: "By the Sea", date: "May 09 · 5:50 PM", back: "Waves, salt breeze, and the happiest memory on my camera roll.", palette: ["#a6d9f2", "#68b0d8", "#f4d7b2"] },
];

const ENVELOPE_LINES = [
  "My dearest,",
  "Every petal here holds a quiet wish for you —",
  "for warm mornings, gentle nights, and laughter",
  "that never runs out. Always yours. ♡",
];

function makeCanvasLabel(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function physical(p: THREE.MeshPhysicalMaterialParameters) {
  return new THREE.MeshPhysicalMaterial(p);
}

/** Finds the bouquet's ribbon bow group (tagged in arrangements.ts) or synthesizes a clean fallback anchor. */
function findRibbonAnchor(group: THREE.Group): { bow: THREE.Object3D | null; localPos: THREE.Vector3 } {
  let found: THREE.Object3D | null = null;
  group.traverse(o => {
    if (!found && o.userData?.ribbonBow) found = o;
  });
  if (found) {
    const pos = new THREE.Vector3();
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    (found as THREE.Object3D).getWorldPosition(pos).applyMatrix4(inv);
    return { bow: found, localPos: pos };
  }
  return { bow: null, localPos: new THREE.Vector3(0, -1.25, 0.24) };
}

/** Measures the arrangement's local bounding box to position floating companions cleanly without intersecting blooms. */
function measureArrangement(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const box = new THREE.Box3().setFromObject(group).applyMatrix4(inv);
  if (!Number.isFinite(box.min.x)) {
    return { min: new THREE.Vector3(-1, -2, -1), max: new THREE.Vector3(1, 0.8, 1), center: new THREE.Vector3(0, -0.5, 0), radius: 1.1 };
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(0.95, Math.min(2.1, Math.max(size.x, size.z) * 0.52));
  return { min: box.min, max: box.max, center, radius };
}

export function createInteractiveSuite(opts: InteractiveSuiteOptions): InteractiveSuite | null {
  const active = new Set<Interaction>(opts.spec.interactions ?? []);
  if (!active.size) return null;

  const rnd = random(opts.spec.seed + 4219);
  const pivotGroup = new THREE.Group();
  const floorGroup = new THREE.Group();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];
  const trackG = <G extends THREE.BufferGeometry>(g: G) => { ownedGeos.push(g); return g; };
  const trackM = <M extends THREE.Material>(m: M) => { ownedMats.push(m); return m; };
  const trackT = <T extends THREE.Texture>(t: T) => { ownedTexs.push(t); return t; };

  const bounds = measureArrangement(opts.arrangementGroup);
  // Measure the actual bloom crown center/top in arrangementGroup local space (much tighter & more accurate than full rotated bounds!)
  const bloomCrown = (() => {
    opts.arrangementGroup.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(opts.arrangementGroup.matrixWorld).invert();
    const tmp = new THREE.Vector3();
    let maxY = -Infinity, sumX = 0, sumY = 0, sumZ = 0, n = 0;
    for (const b of opts.blooms) {
      b.getWorldPosition(tmp).applyMatrix4(inv);
      maxY = Math.max(maxY, tmp.y);
      sumX += tmp.x; sumY += tmp.y; sumZ += tmp.z; n++;
    }
    if (n > 0 && Number.isFinite(maxY)) {
      return { x: sumX / n, y: sumY / n, z: sumZ / n, topY: maxY };
    }
    return { x: 0, y: bounds.center.y + 0.35, z: 0, topY: bounds.max.y - 0.3 };
  })();
  const ribbonInfo = findRibbonAnchor(opts.arrangementGroup);
  const accent = new THREE.Color(opts.accentHex);
  const ribbonCol = new THREE.Color(opts.ribbonHex);

  const goldMat = trackM(physical({ color: "#e8c46a", metalness: 0.92, roughness: 0.2, clearcoat: 0.45 }));
  const silverMat = trackM(physical({ color: "#dce4f2", metalness: 0.9, roughness: 0.16, clearcoat: 0.5 }));
  const sparkleTex = trackT(softDisc("rgba(255,250,235,1)", "rgba(255,250,235,0)"));

  let toastSeq = 0;
  let currentToast: InteractiveHUDState["toast"] | undefined;
  let toastClearTimer = 0;
  const hints: string[] = [];

  const showToast = (text: string, accentHex?: string) => {
    currentToast = { id: ++toastSeq, text, accent: accentHex };
    toastClearTimer = 3.8;
    emitHUD();
  };

  /* ============================================================================
   * 1. PULL-TO-UNTIE RIBBON & BLOOM (`untie`)
   * ============================================================================ */
  type UntieState = {
    hitMesh: THREE.Mesh;
    halo: THREE.Mesh;
    sheets: { mesh: THREE.Mesh; baseScale: THREE.Vector3 }[];
    blooms: { obj: THREE.Object3D; baseScale: number; basePos: THREE.Vector3 }[];
    loops: { obj: THREE.Object3D; side: number; baseRot: THREE.Euler; basePos: THREE.Vector3 }[];
    tails: { obj: THREE.Object3D; side: number; baseRot: THREE.Euler; basePos: THREE.Vector3 }[];
    knot: THREE.Object3D | null;
    knotBase: THREE.Vector3;
    target: number;
    value: number;
    dragging: boolean;
    dragAccum: number;
  };
  let untie: UntieState | null = null;
  if (active.has("untie")) {
    hints.push("Drag or tap ribbon bow to untie");
    const sheets: UntieState["sheets"] = [];
    const loops: UntieState["loops"] = [];
    const tails: UntieState["tails"] = [];
    let knot: THREE.Object3D | null = null;
    opts.arrangementGroup.traverse(o => {
      if ((o as THREE.Mesh).isMesh && o.userData?.wrapSheet) {
        sheets.push({ mesh: o as THREE.Mesh, baseScale: o.scale.clone() });
      }
      if (o.userData?.bowLoop) loops.push({ obj: o, side: o.userData.bowLoop as number, baseRot: o.rotation.clone(), basePos: o.position.clone() });
      if (o.userData?.bowTail) tails.push({ obj: o, side: o.userData.bowTail as number, baseRot: o.rotation.clone(), basePos: o.position.clone() });
      if (o.userData?.bowKnot) knot = o;
    });
    const blooms = opts.blooms.map(obj => ({
      obj,
      baseScale: (obj.userData.scale as number) || obj.scale.x || 1,
      basePos: obj.position.clone(),
    }));
    const hitMesh = new THREE.Mesh(
      trackG(new THREE.SphereGeometry(0.32, 12, 10)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.position.copy(ribbonInfo.localPos);
    hitMesh.userData.noAO = true;
    const halo = new THREE.Mesh(
      trackG(new THREE.RingGeometry(0.11, 0.155, 32)),
      trackM(new THREE.MeshBasicMaterial({ color: "#ffe9a8", transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })),
    );
    halo.position.copy(ribbonInfo.localPos).add(new THREE.Vector3(0, 0, 0.08));
    halo.userData.noAO = true;
    opts.arrangementGroup.add(hitMesh, halo);
    untie = {
      hitMesh, halo, sheets, blooms, loops, tails, knot,
      knotBase: knot ? (knot as THREE.Object3D).scale.clone() : new THREE.Vector3(1, 1, 1),
      target: 0, value: 0, dragging: false, dragAccum: 0,
    };
  }

  /* ============================================================================
   * 2. ORBITING 3D POLAROID RING (`polaroidRing`)
   * ============================================================================ */
  type PolaroidCard = {
    group: THREE.Group;
    cardMesh: THREE.Mesh;
    angleOffset: number;
    orbitRadius: number;
    orbitY: number;
    caption: string;
    date: string;
    flipTarget: number;
    flipNow: number;
    focusBlend: number;
  };
  const polaroids: PolaroidCard[] = [];
  let focusedPolaroid: PolaroidCard | null = null;
  let polaroidOrbitAngle = 0;

  if (active.has("polaroidRing")) {
    hints.push("Tap orbiting Polaroids to zoom & flip");
    const count = opts.photos?.length ? Math.min(5, Math.max(3, opts.photos.length)) : 4;
    const cardGeo = trackG(new RoundedBoxGeometry(0.46, 0.56, 0.012, 2, 0.004));
    const edgeMat = trackM(physical({ color: "#f6efe4", roughness: 0.7 }));
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    for (let i = 0; i < count; i++) {
      const mem = POLAROID_MEMORIES[i % POLAROID_MEMORIES.length];
      const userPhoto = opts.photos?.[i];
      const caption = userPhoto?.caption || mem.title;
      const date = mem.date;

      const frontTex = trackT(makeCanvasLabel(384, 464, (g, w, h) => {
        g.fillStyle = "#faf6ee";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgba(196,162,96,0.5)";
        g.lineWidth = 3;
        g.strokeRect(8, 8, w - 16, h - 16);
        // Photo square art (replaced if user photo loads)
        const px = 26, py = 28, pw = w - 52, ph = w - 52;
        const grad = g.createLinearGradient(px, py, px + pw, py + ph);
        grad.addColorStop(0, mem.palette[0]);
        grad.addColorStop(0.55, mem.palette[1]);
        grad.addColorStop(1, mem.palette[2]);
        g.fillStyle = grad;
        g.fillRect(px, py, pw, ph);
        // Dreamy bokeh circles & sun/moon silhouette inside procedural memory
        g.fillStyle = "rgba(255,250,240,0.45)";
        g.beginPath(); g.arc(px + pw * 0.7, py + ph * 0.3, 36, 0, Math.PI * 2); g.fill();
        for (let b = 0; b < 9; b++) {
          g.fillStyle = `rgba(255,255,255,${0.12 + (b % 3) * 0.08})`;
          g.beginPath(); g.arc(px + 40 + ((b * 73) % (pw - 80)), py + 40 + ((b * 91) % (ph - 80)), 10 + (b % 4) * 7, 0, Math.PI * 2); g.fill();
        }
        // Soft hills foreground
        g.fillStyle = "rgba(28,34,54,0.28)";
        g.beginPath();
        g.moveTo(px, py + ph);
        g.quadraticCurveTo(px + pw * 0.35, py + ph * 0.72, px + pw, py + ph * 0.84);
        g.lineTo(px + pw, py + ph);
        g.closePath();
        g.fill();
        // Handwritten title below photo
        g.fillStyle = "#3f3832";
        g.font = 'italic 24px Georgia, "Times New Roman", serif';
        g.textAlign = "center";
        g.fillText(caption.slice(0, 22), w / 2, h - 46);
      }));

      if (userPhoto?.url) {
        loader.load(userPhoto.url, imgTex => {
          const img = imgTex.image as HTMLImageElement | undefined;
          if (!img) return;
          const c = frontTex.image as HTMLCanvasElement;
          const g = c.getContext("2d")!;
          const px = 26, py = 28, pw = c.width - 52, ph = c.width - 52;
          const ar = img.width / Math.max(1, img.height);
          const sx = ar > 1 ? (img.width - img.height) / 2 : 0;
          const sy = ar < 1 ? (img.height - img.width) / 2 : 0;
          const sw = Math.min(img.width, img.height);
          g.drawImage(img, sx, sy, sw, sw, px, py, pw, ph);
          frontTex.needsUpdate = true;
          imgTex.dispose();
        }, undefined, () => {});
      }

      const backTex = trackT(makeCanvasLabel(384, 464, (g, w, h) => {
        g.fillStyle = "#f5efe4";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgba(196,162,96,0.55)";
        g.lineWidth = 3;
        g.strokeRect(14, 14, w - 28, h - 28);
        g.fillStyle = opts.accentHex;
        g.font = '600 18px Georgia, serif';
        g.textAlign = "center";
        g.fillText(date.toUpperCase(), w / 2, 74);
        // Divider heart
        g.fillText("—  ♡  —", w / 2, 108);
        // Wrapped handwritten note on the back
        g.fillStyle = "#3c342e";
        g.font = 'italic 24px Georgia, "Times New Roman", serif';
        const words = (userPhoto?.caption ? `${userPhoto.caption} — ${mem.back}` : mem.back).split(" ");
        let line = "", y = 178;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (g.measureText(test).width > w - 84 && line) {
            g.fillText(line, w / 2, y);
            line = word;
            y += 38;
          } else line = test;
        }
        if (line) g.fillText(line, w / 2, y);
        g.fillStyle = "rgba(130,115,100,0.65)";
        g.font = 'italic 18px Georgia, serif';
        g.fillText("Tap again to return", w / 2, h - 42);
      }));

      const frontMat = trackM(new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.55 }));
      const backMat = trackM(new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.65 }));
      // Box material order: +x, -x, +y, -y, +z (front), -z (back)
      const cardMesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat]);
      cardMesh.castShadow = true;
      const g = new THREE.Group();
      g.add(cardMesh);
      pivotGroup.add(g);
      polaroids.push({
        group: g,
        cardMesh,
        angleOffset: (i / count) * Math.PI * 2,
        orbitRadius: Math.max(1.55, bounds.radius + 0.58),
        orbitY: bounds.center.y + 0.42 + (i % 2 ? 0.16 : -0.08),
        caption,
        date,
        flipTarget: 0,
        flipNow: 0,
        focusBlend: 0,
      });
    }
  }

  /* ============================================================================
   * 3. INTERACTIVE PERCHED BUTTERFLIES, BEES & FIREFLIES (`perchedCritters`)
   * ============================================================================ */
  type PerchedCritter = {
    group: THREE.Group;
    leftWing: THREE.Object3D;
    rightWing: THREE.Object3D;
    home: THREE.Vector3;
    escapeOffset: THREE.Vector3;
    panic: number;
    orbitAngle: number;
    phase: number;
    kind: "butterfly" | "bee" | "firefly";
  };
  const perchedCritters: PerchedCritter[] = [];

  if (active.has("perchedCritters")) {
    const pKind = opts.spec.perchedKind ?? "butterfly";
    hints.push(pKind === "bee" ? "Move cursor near the bees to watch them flutter" : pKind === "firefly" ? "Move cursor near perched fireflies" : "Move cursor near perched butterflies");
    const count = Math.min(5, Math.max(3, opts.blooms.length ? Math.min(4, opts.blooms.length) : 4));
    const wingGeo = trackG(new THREE.CircleGeometry(0.055, 16).scale(1.3, 0.85, 1).translate(0.05, 0, 0));
    const beeWingGeo = trackG(new THREE.CircleGeometry(0.036, 12).scale(1.4, 0.65, 1).translate(0.036, 0, 0));
    const wingMat = pKind === "bee"
      ? trackM(physical({ color: "#eef8ff", roughness: 0.15, transparent: true, opacity: 0.65, side: THREE.DoubleSide }))
      : pKind === "firefly"
        ? trackM(new THREE.MeshBasicMaterial({ color: "#e9ff88", transparent: true, opacity: 0.72, side: THREE.DoubleSide }))
        : trackM(physical({ color: accent.clone().lerp(new THREE.Color("#ffffff"), 0.25), roughness: 0.4, sheen: 0.9, side: THREE.DoubleSide }));
    const beeYellow = trackM(physical({ color: "#f6c428", roughness: 0.72, sheen: 0.8 }));
    const beeDark = trackM(physical({ color: "#1d1712", roughness: 0.65 }));
    const fireGlowMat = trackM(new THREE.MeshBasicMaterial({ color: new THREE.Color("#d8ff64").multiplyScalar(2.4), toneMapped: false }));

    const tmpPos = new THREE.Vector3();
    opts.arrangementGroup.updateMatrixWorld(true);
    const invArr = new THREE.Matrix4().copy(opts.arrangementGroup.matrixWorld).invert();

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const leftW = new THREE.Group();
      const rightW = new THREE.Group();

      if (pKind === "bee") {
        // Adorable plump fuzzy striped honeybee
        const body = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.036, 14, 10).scale(0.85, 0.82, 1.35)), beeYellow);
        const stripe1 = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.031, 0.0085, 8, 18)), beeDark);
        stripe1.position.z = 0.008;
        const stripe2 = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.028, 0.008, 8, 18)), beeDark);
        stripe2.position.z = -0.015;
        const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.022, 10, 8)), beeDark);
        head.position.set(0, 0.004, 0.045);
        g.add(body, stripe1, stripe2, head);
        const lw = new THREE.Mesh(beeWingGeo, wingMat);
        const rw = new THREE.Mesh(beeWingGeo, wingMat);
        rw.scale.x = -1;
        leftW.position.set(0.014, 0.026, 0.005);
        rightW.position.set(-0.014, 0.026, 0.005);
        leftW.add(lw); rightW.add(rw);
        g.add(leftW, rightW);
      } else if (pKind === "firefly") {
        const body = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.014, 0.032, 6, 8).rotateX(Math.PI / 2)), beeDark);
        const lantern = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.024, 12, 10)), fireGlowMat);
        lantern.position.set(0, -0.004, -0.024);
        lantern.userData.noAO = true;
        const lw = new THREE.Mesh(beeWingGeo, wingMat);
        const rw = new THREE.Mesh(beeWingGeo, wingMat);
        rw.scale.x = -1;
        leftW.position.set(0.008, 0.014, 0);
        rightW.position.set(-0.008, 0.014, 0);
        leftW.add(lw); rightW.add(rw);
        g.add(body, lantern, leftW, rightW);
      } else {
        const body = new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.01, 0.06, 6, 8).rotateX(Math.PI / 2)), beeDark);
        const lw = new THREE.Mesh(wingGeo, wingMat);
        const rw = new THREE.Mesh(wingGeo, wingMat);
        rw.scale.x = -1;
        leftW.position.set(0.008, 0.006, 0);
        rightW.position.set(-0.008, 0.006, 0);
        leftW.add(lw); rightW.add(rw);
        g.add(body, leftW, rightW);
      }

      // Perch right on top of one of the bouquet's actual blooms!
      const home = new THREE.Vector3();
      if (opts.blooms.length) {
        const b = opts.blooms[(i * 2) % opts.blooms.length];
        b.getWorldPosition(tmpPos).applyMatrix4(invArr);
        home.copy(tmpPos).add(new THREE.Vector3((rnd() - 0.5) * 0.08, 0.14 + rnd() * 0.06, 0.05));
      } else {
        const a = (i / count) * Math.PI * 2;
        home.set(Math.cos(a) * 0.45, bounds.max.y - 0.12, Math.sin(a) * 0.38);
      }
      g.position.copy(home);
      opts.arrangementGroup.add(g);
      perchedCritters.push({
        group: g,
        leftWing: leftW,
        rightWing: rightW,
        home,
        escapeOffset: new THREE.Vector3((i % 2 ? 1 : -1) * (0.45 + rnd() * 0.35), 0.38 + rnd() * 0.25, 0.28 + rnd() * 0.2),
        panic: 0,
        orbitAngle: rnd() * Math.PI * 2,
        phase: rnd() * 10,
        kind: pKind,
      });
    }
  }

  /* ============================================================================
   * 4. 3D WAX-SEALED ENVELOPE (`waxEnvelope`)
   * ============================================================================ */
  type EnvelopeState = {
    root: THREE.Group;
    hitMesh: THREE.Mesh;
    flapPivot: THREE.Group;
    card: THREE.Mesh;
    sealLeft: THREE.Mesh;
    sealRight: THREE.Mesh;
    open: boolean;
    progress: number;
    crackAge: number;
    basePos: THREE.Vector3;
  };
  let envelope: EnvelopeState | null = null;

  if (active.has("waxEnvelope")) {
    hints.push("Tap wax-sealed envelope to crack seal");
    const root = new THREE.Group();
    const envPaper = trackM(physical({ color: "#faf2e4", roughness: 0.78, sheen: 0.45, sheenColor: new THREE.Color("#ffffff") }));
    const envInner = trackM(physical({ color: "#f2e5cf", roughness: 0.82, side: THREE.DoubleSide }));
    const body = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.62, 0.42, 0.026, 2, 0.005)), envPaper);
    body.castShadow = true;
    root.add(body);

    // Hinged triangular flap at top edge
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, 0.205, 0.014);
    const fShape = new THREE.Shape([new THREE.Vector2(-0.305, 0), new THREE.Vector2(0.305, 0), new THREE.Vector2(0, -0.235)]);
    const flapMesh = new THREE.Mesh(trackG(new THREE.ShapeGeometry(fShape)), envInner);
    flapPivot.add(flapMesh);
    root.add(flapPivot);

    // Inner gilded love-note card that slides upward out of the envelope
    const noteTex = trackT(makeCanvasLabel(384, 300, (g, w, h) => {
      g.fillStyle = "#fffdf8";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#d5b268";
      g.lineWidth = 4;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = "#463732";
      g.font = 'italic 22px Georgia, "Times New Roman", serif';
      g.textAlign = "center";
      ENVELOPE_LINES.forEach((ln, idx) => g.fillText(ln, w / 2, 74 + idx * 46));
    }));
    const card = new THREE.Mesh(
      trackG(new THREE.PlaneGeometry(0.54, 0.36)),
      trackM(new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.65, side: THREE.DoubleSide })),
    );
    card.position.set(0, -0.01, 0.011);
    root.add(card);

    // Sculpted crimson wax seal (two crackable halves)
    const waxMat = trackM(physical({ color: "#b11b31", roughness: 0.26, clearcoat: 0.72, clearcoatRoughness: 0.18 }));
    const sealL = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.068, 0.072, 0.022, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2)), waxMat);
    const sealR = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.068, 0.072, 0.022, 18, 1, false, Math.PI, Math.PI).rotateX(Math.PI / 2)), waxMat);
    sealL.position.set(0, -0.025, 0.024);
    sealR.position.set(0, -0.025, 0.024);
    root.add(sealL, sealR);

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.74, 0.56, 0.2)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.userData.noAO = true;
    root.add(hitMesh);

    const basePos = new THREE.Vector3(Math.max(1.38, bounds.radius + 0.36), bounds.center.y + 0.18, 0.32);
    root.position.copy(basePos);
    root.rotation.set(0.06, -0.32, -0.05);
    pivotGroup.add(root);
    envelope = { root, hitMesh, flapPivot, card, sealLeft: sealL, sealRight: sealR, open: false, progress: 0, crackAge: 0, basePos };
  }

  /* ============================================================================
   * 5. PLUCKABLE PETALS WITH SECRET NOTES (`pluckPetals`)
   * ============================================================================ */
  type PluckedPetal = {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    age: number;
    life: number;
    phase: number;
  };
  const pluckedPetals: PluckedPetal[] = [];
  let pluckStep = 0;
  const pluckGeo = active.has("pluckPetals")
    ? trackG(petalGeometry({ width: 0.24, length: 0.28, cup: 0.72, curl: 0.06, reflex: 0.04, roll: 0.08, seed: 11, shade: 1 }))
    : null;
  const lovesMeMode = active.has("pluckPetals") && /\b(?:loves\s+me|he\s+loves|she\s+loves)\b/i.test(opts.spec.flowers.map(f => f.name[0]).join(" "));
  if (active.has("pluckPetals")) {
    hints.push("Tap any flower to pluck a secret note petal");
  }

  const spawnPluckedPetal = (worldOrigin: THREE.Vector3) => {
    if (!pluckGeo) return;
    const hex = opts.petalColors[pluckStep % Math.max(1, opts.petalColors.length)] ?? opts.accentHex;
    const mat = trackM(physical({ color: hex, roughness: 0.45, sheen: 0.85, side: THREE.DoubleSide, transparent: true, opacity: 1 }));
    const mesh = new THREE.Mesh(pluckGeo, mat);
    mesh.scale.setScalar(0.55);
    const localOrigin = pivotGroup.worldToLocal(worldOrigin.clone());
    mesh.position.copy(localOrigin);
    mesh.rotation.set(rnd() * 3, rnd() * 6, rnd() * 3);
    mesh.userData.noAO = true;
    pivotGroup.add(mesh);
    pluckedPetals.push({
      mesh,
      vel: new THREE.Vector3((rnd() - 0.5) * 0.48, 0.36 + rnd() * 0.24, 0.26 + rnd() * 0.28),
      spin: new THREE.Vector3((rnd() - 0.5) * 4.2, (rnd() - 0.5) * 4.8, (rnd() - 0.5) * 3.8),
      age: 0,
      life: 4.2,
      phase: rnd() * 10,
    });
    playPetalPluck(pluckStep);
    const pool = lovesMeMode ? LOVES_ME_NOTES : SECRET_NOTES;
    const note = pool[pluckStep % pool.length];
    pluckStep++;
    showToast(`🌸 ${note}`, hex);
  };

  /* ============================================================================
   * 6. SPINNING MINI VINYL / MUSIC BOX (`vinyl`)
   * ============================================================================ */
  type VinylState = {
    root: THREE.Group;
    hitMesh: THREE.Mesh;
    platter: THREE.Group;
    armPivot: THREE.Group;
    notes: { mesh: THREE.Mesh; phase: number }[];
    playing: boolean;
    armBlend: number;
    style: "vinyl" | "musicbox";
    basePos: THREE.Vector3;
  };
  let vinyl: VinylState | null = null;

  if (active.has("vinyl")) {
    const vStyle = opts.spec.vinylStyle ?? "vinyl";
    hints.push(vStyle === "musicbox" ? "Tap the music box to play & sway" : "Tap the mini vinyl tonearm to play music");
    const root = new THREE.Group();
    const woodMat = trackM(physical({ color: "#6d4830", roughness: 0.55, clearcoat: 0.35 }));
    const vinylBlack = trackM(physical({ color: "#14161c", roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.14 }));
    const labelMat = trackM(physical({ color: accent, roughness: 0.55 }));

    const plinth = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.68, 0.11, 0.58, 3, 0.02)), woodMat);
    plinth.castShadow = true;
    root.add(plinth);

    const platter = new THREE.Group();
    const armPivot = new THREE.Group();

    if (vStyle === "vinyl") {
      const disc = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.24, 0.24, 0.014, 48)), vinylBlack);
      const groove1 = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.19, 0.002, 6, 48).rotateX(Math.PI / 2)), silverMat);
      groove1.position.y = 0.008;
      const groove2 = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.14, 0.002, 6, 48).rotateX(Math.PI / 2)), silverMat);
      groove2.position.y = 0.008;
      const centerLabel = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.082, 0.082, 0.017, 32)), labelMat);
      const spindle = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.009, 0.009, 0.036, 12)), goldMat);
      spindle.position.y = 0.012;
      platter.add(disc, groove1, groove2, centerLabel, spindle);
      platter.position.set(-0.05, 0.068, 0);
      root.add(platter);

      // Articulated brass tonearm
      armPivot.position.set(0.24, 0.095, -0.18);
      const basePost = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.032, 0.036, 0.04, 18)), goldMat);
      const armRod = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 10).rotateX(Math.PI / 2)), goldMat);
      armRod.position.set(0, 0.015, 0.16);
      const headShell = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.042, 0.022, 0.055, 2, 0.005)), goldMat);
      headShell.position.set(0, 0.01, 0.33);
      armPivot.add(basePost, armRod, headShell);
      armPivot.rotation.y = -0.15;
      root.add(armPivot);
    } else {
      // Brass Music Box with pinned cylinder + open lid + winding key
      const lid = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.66, 0.035, 0.54, 2, 0.01)), woodMat);
      lid.position.set(0, 0.28, -0.26);
      lid.rotation.x = -1.18;
      root.add(lid);
      const cyl = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.065, 0.065, 0.38, 24).rotateZ(Math.PI / 2)), goldMat);
      platter.add(cyl);
      for (let p = 0; p < 14; p++) {
        const pin = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.01, 6, 6)), silverMat);
        const ang = (p / 14) * Math.PI * 2;
        pin.position.set(-0.15 + (p / 14) * 0.3, Math.cos(ang) * 0.068, Math.sin(ang) * 0.068);
        platter.add(pin);
      }
      platter.position.set(-0.04, 0.12, -0.02);
      const comb = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.36, 0.018, 0.12, 2, 0.004)), silverMat);
      comb.position.set(-0.04, 0.075, 0.12);
      // Winding key
      armPivot.position.set(0.35, 0.02, 0);
      const keyStem = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 10).rotateZ(Math.PI / 2)), goldMat);
      const keyBow = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.042, 0.01, 8, 18)), goldMat);
      keyBow.position.x = 0.055;
      armPivot.add(keyStem, keyBow);
      root.add(platter, comb, armPivot);
    }

    // Floating golden musical-note particles while playing
    const noteTex = trackT(makeCanvasLabel(96, 96, (g, w, h) => {
      g.fillStyle = "#ffe38c";
      g.font = 'bold 68px Georgia, serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("♪", w / 2, h / 2);
    }));
    const noteMat = trackM(new THREE.MeshBasicMaterial({ map: noteTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    const notes = Array.from({ length: 4 }, (_, i) => {
      const m = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.14, 0.14)), noteMat.clone());
      ownedMats.push(m.material);
      m.userData.noAO = true;
      root.add(m);
      return { mesh: m, phase: i * 1.55 };
    });

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.84, 0.42, 0.72)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.position.y = 0.12;
    hitMesh.userData.noAO = true;
    root.add(hitMesh);

    const basePos = new THREE.Vector3(-Math.max(1.42, bounds.radius + 0.38), bounds.center.y - 0.15, 0.28);
    root.position.copy(basePos);
    root.rotation.set(0.36, 0.34, 0.04);
    pivotGroup.add(root);
    vinyl = { root, hitMesh, platter, armPivot, notes, playing: false, armBlend: 0, style: vStyle, basePos };
  }

  /* ============================================================================
   * 7. TAP-TO-UNBOX MINI GIFT AT THE BASE (`miniGift`)
   * ============================================================================ */
  type MiniGiftState = {
    root: THREE.Group;
    hitMesh: THREE.Mesh;
    lid: THREE.Group;
    keepsake: THREE.Group;
    taps: number;
    opened: boolean;
    openBlend: number;
    shakeTime: number;
    itemLabel: string;
  };
  let miniGift: MiniGiftState | null = null;

  if (active.has("miniGift")) {
    const itemKind = opts.spec.miniGiftItem ?? "ring";
    const labels = { ring: "Diamond Ring 💍", plushie: "Mini Teddy Plushie 🧸", ticket: "Movie Night Ticket 🎟️", coupon: "Date Night Coupon ♡" };
    hints.push("Tap the mini gift box 3 times to unbox");
    const root = new THREE.Group();
    const boxMat = trackM(physical({ color: accent.clone().lerp(new THREE.Color("#ffffff"), 0.22), roughness: 0.42, sheen: 0.7 }));
    const ribMat = trackM(physical({ color: ribbonCol, roughness: 0.3, sheen: 0.9, clearcoat: 0.35 }));

    const baseBox = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.42, 0.34, 0.42, 3, 0.025)), boxMat);
    baseBox.position.y = 0.17;
    baseBox.castShadow = true;
    const strap1 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.43, 0.345, 0.068)), ribMat);
    strap1.position.y = 0.17;
    const strap2 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.068, 0.345, 0.43)), ribMat);
    strap2.position.y = 0.17;
    root.add(baseBox, strap1, strap2);

    const lid = new THREE.Group();
    const lidTop = new THREE.Mesh(trackG(new RoundedBoxGeometry(0.46, 0.1, 0.46, 3, 0.02)), boxMat);
    const lidS1 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.47, 0.105, 0.068)), ribMat);
    const lidS2 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.068, 0.105, 0.47)), ribMat);
    const bowL = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.072, 0.022, 10, 22)), ribMat);
    bowL.position.set(-0.065, 0.085, 0); bowL.rotation.set(0.3, 0.4, 0.2);
    const bowR = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.072, 0.022, 10, 22)), ribMat);
    bowR.position.set(0.065, 0.085, 0); bowR.rotation.set(0.3, -0.4, -0.2);
    lid.add(lidTop, lidS1, lidS2, bowL, bowR);
    lid.position.y = 0.35;
    root.add(lid);

    // Sculpted 3D keepsake hidden inside until tap 3!
    const keepsake = new THREE.Group();
    if (itemKind === "ring") {
      const band = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.095, 0.018, 16, 40)), goldMat);
      const gem = new THREE.Mesh(
        trackG(new THREE.OctahedronGeometry(0.056, 0)),
        trackM(physical({ color: "#ffffff", roughness: 0.02, ior: 2.4, clearcoat: 1, iridescence: 1, flatShading: true })),
      );
      gem.position.y = 0.125;
      keepsake.add(band, gem);
    } else if (itemKind === "plushie") {
      const fur = trackM(physical({ color: "#d6a47c", roughness: 0.92, sheen: 0.95 }));
      const belly = trackM(physical({ color: "#f3dec8", roughness: 0.9 }));
      const eyeM = trackM(physical({ color: "#1c1512", roughness: 0.12, clearcoat: 1 }));
      const body = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.1, 16, 12).scale(1, 1.12, 0.92)), fur);
      const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.088, 16, 12)), fur);
      head.position.y = 0.155;
      const snout = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.036, 12, 10)), belly);
      snout.position.set(0, 0.145, 0.075);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.034, 10, 8)), fur);
        ear.position.set(s * 0.068, 0.225, 0);
        const eye = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.012, 8, 8)), eyeM);
        eye.position.set(s * 0.032, 0.17, 0.076);
        const arm = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.04, 10, 8)), fur);
        arm.position.set(s * 0.095, 0.03, 0.02);
        keepsake.add(ear, eye, arm);
      }
      keepsake.add(body, head, snout);
    } else {
      const isTicket = itemKind === "ticket";
      const cardTex = trackT(makeCanvasLabel(384, 220, (g, w, h) => {
        g.fillStyle = isTicket ? "#b22234" : "#fff7e8";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "#e8c46a";
        g.lineWidth = 8;
        g.strokeRect(12, 12, w - 24, h - 24);
        g.fillStyle = isTicket ? "#fff3d1" : "#5a3d2b";
        g.font = 'bold 28px Georgia, serif';
        g.textAlign = "center";
        g.fillText(isTicket ? "ADMIT TWO ★" : "DATE COUPON ♡", w / 2, 76);
        g.font = 'italic 22px Georgia, serif';
        g.fillText(isTicket ? "Cozy Movie Night" : "Good for one dinner & walk", w / 2, 132);
        g.font = '16px Georgia, serif';
        g.fillText("NO EXPIRATION · REDEEM ANYTIME", w / 2, 178);
      }));
      const plaque = new THREE.Mesh(
        trackG(new RoundedBoxGeometry(0.42, 0.24, 0.02, 2, 0.006)),
        trackM(new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.42 })),
      );
      keepsake.add(plaque);
    }
    keepsake.position.y = 0.18;
    keepsake.scale.setScalar(0.001);
    keepsake.visible = false;
    root.add(keepsake);

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.62, 0.65, 0.62)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.position.y = 0.26;
    hitMesh.userData.noAO = true;
    root.add(hitMesh);

    root.position.set(0.95, 0, 0.72);
    root.rotation.y = -0.32;
    floorGroup.add(root);
    miniGift = { root, hitMesh, lid, keepsake, taps: 0, opened: false, openBlend: 0, shakeTime: 0, itemLabel: labels[itemKind] };
  }

  /* ============================================================================
   * 8. DANGLING RIBBON CHARMS (`ribbonCharm`)
   * ============================================================================ */
  type CharmState = {
    pivot: THREE.Group;
    hitMesh: THREE.Mesh;
    angleZ: number;
    angleX: number;
    velZ: number;
    velX: number;
    spinY: number;
    lastSwipeAt: number;
  };
  let charm: CharmState | null = null;

  if (active.has("ribbonCharm")) {
    const cKind = opts.spec.charmKind ?? "locket";
    hints.push("Swipe or tap the dangling ribbon charm");
    const pivot = new THREE.Group();
    pivot.position.copy(ribbonInfo.localPos).add(new THREE.Vector3(0, -0.055, 0.075));

    const ring = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.022, 0.005, 8, 18)), goldMat);
    const chain = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 8)), goldMat);
    chain.position.y = -0.055;
    pivot.add(ring, chain);

    const pendant = new THREE.Group();
    pendant.position.y = -0.145;
    if (cKind === "locket") {
      const h = new THREE.Mesh(
        trackG(new THREE.ExtrudeGeometry(heartShape(0.088), { depth: 0.026, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 4, curveSegments: 24 }).translate(0, 0, -0.013)),
        goldMat,
      );
      const gem = new THREE.Mesh(
        trackG(new THREE.OctahedronGeometry(0.024, 0)),
        trackM(physical({ color: "#d61f47", roughness: 0.08, clearcoat: 1 })),
      );
      gem.position.z = 0.022;
      pendant.add(h, gem);
    } else if (cKind === "moon") {
      const crescent = new THREE.Shape();
      crescent.absarc(0, 0, 0.085, -Math.PI * 0.65, Math.PI * 0.65, false);
      crescent.absarc(0.038, 0, 0.068, Math.PI * 0.52, -Math.PI * 0.52, true);
      const moon = new THREE.Mesh(
        trackG(new THREE.ExtrudeGeometry(crescent, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 3 }).translate(0, 0, -0.009)),
        goldMat,
      );
      const star = new THREE.Mesh(trackG(new THREE.OctahedronGeometry(0.02, 0)), silverMat);
      star.position.set(0.03, 0.01, 0);
      pendant.add(moon, star);
    } else if (cKind === "cat") {
      const head = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.065, 16, 12).scale(1.08, 0.94, 0.5)), goldMat);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(trackG(new THREE.ConeGeometry(0.024, 0.048, 4)), goldMat);
        ear.position.set(s * 0.044, 0.062, 0); ear.rotation.z = -s * 0.22;
        pendant.add(ear);
      }
      pendant.add(head);
    } else {
      const initTex = trackT(makeCanvasLabel(128, 128, (g, w, h) => {
        g.fillStyle = "#e8c46a"; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#fff5d2"; g.lineWidth = 6;
        g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#5c4214"; g.font = 'italic bold 66px Georgia, serif'; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("A", w / 2, h / 2 + 4);
      }));
      const disc = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 28).rotateX(Math.PI / 2)),
        trackM(physical({ map: initTex, metalness: 0.72, roughness: 0.24 })),
      );
      pendant.add(disc);
    }
    pivot.add(pendant);

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.SphereGeometry(0.18, 10, 8)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.position.y = -0.14;
    hitMesh.userData.noAO = true;
    pivot.add(hitMesh);

    opts.arrangementGroup.add(pivot);
    charm = { pivot, hitMesh, angleZ: 0.08, angleX: 0, velZ: 0, velX: 0, spinY: 0, lastSwipeAt: 0 };
  }

  /* ============================================================================
   * 9. BLOW-TO-WISH CANDLE, SPARKLER, OR DANDELION (`blowWish`)
   * ============================================================================ */
  type WishState = {
    root: THREE.Group;
    hitMesh: THREE.Mesh;
    flame: THREE.Group;
    light: THREE.PointLight | null;
    smoke: { mesh: THREE.Mesh; age: number; active: boolean }[];
    sparks: THREE.Points | null;
    kind: "candle" | "sparkler" | "dandelion";
    active: boolean;
    micListening: boolean;
    micStream: MediaStream | null;
    micCtx: AudioContext | null;
    micAnalyser: AnalyserNode | null;
    micData: Uint8Array<ArrayBuffer> | null;
  };
  let wish: WishState | null = null;

  if (active.has("blowWish")) {
    const wKind = opts.spec.wishKind ?? "candle";
    hints.push(wKind === "sparkler" ? "Tap or blow to scatter the wish sparkler" : wKind === "dandelion" ? "Tap or blow to scatter wish seeds" : "Tap or blow into mic to blow out the wish candle");
    const root = new THREE.Group();
    const flame = new THREE.Group();
    let light: THREE.PointLight | null = null;
    let sparks: THREE.Points | null = null;

    if (wKind === "candle") {
      const stripeTex = trackT(makeCanvasLabel(128, 256, (g, w, h) => {
        g.fillStyle = "#fff5f7"; g.fillRect(0, 0, w, h);
        g.fillStyle = opts.accentHex;
        for (let y = -h; y < h * 2; y += 36) {
          g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 48); g.lineTo(w, y + 66); g.lineTo(0, y + 18); g.closePath(); g.fill();
        }
      }));
      const wax = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(0.038, 0.042, 0.56, 20)),
        trackM(physical({ map: stripeTex, roughness: 0.48, sheen: 0.3 })),
      );
      wax.position.y = 0.28;
      const wick = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6)), trackM(new THREE.MeshStandardMaterial({ color: "#1d1410" })));
      wick.position.y = 0.58;
      const outerFlame = new THREE.Mesh(
        trackG(new THREE.ConeGeometry(0.036, 0.13, 16).translate(0, 0.065, 0)),
        trackM(new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb648").multiplyScalar(2.4), transparent: true, opacity: 0.9, toneMapped: false })),
      );
      const innerFlame = new THREE.Mesh(
        trackG(new THREE.ConeGeometry(0.018, 0.072, 12).translate(0, 0.04, 0)),
        trackM(new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff7d8").multiplyScalar(4.2), toneMapped: false })),
      );
      outerFlame.userData.noAO = innerFlame.userData.noAO = true;
      flame.add(outerFlame, innerFlame);
      flame.position.y = 0.59;
      light = new THREE.PointLight("#ffc478", 1.8, 3.2, 2);
      light.position.y = 0.68;
      root.add(wax, wick, flame, light);
    } else if (wKind === "sparkler") {
      const stick = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.007, 0.007, 0.64, 8)), silverMat);
      stick.position.y = 0.32;
      const coat = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10)), trackM(new THREE.MeshStandardMaterial({ color: "#68666b", roughness: 0.85 })));
      coat.position.y = 0.5;
      const core = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(0.032, 12, 10)),
        trackM(new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff4b8").multiplyScalar(4.0), toneMapped: false })),
      );
      core.userData.noAO = true;
      flame.add(core);
      flame.position.y = 0.61;
      const spPos = new Float32Array(42 * 3);
      const spGeo = trackG(new THREE.BufferGeometry());
      spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
      sparks = new THREE.Points(spGeo, trackM(new THREE.PointsMaterial({ map: sparkleTex, color: "#ffe28a", size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      sparks.userData.noAO = true;
      flame.add(sparks);
      light = new THREE.PointLight("#ffe090", 2.0, 3.2, 2);
      light.position.y = 0.62;
      root.add(stick, coat, flame, light);
    } else {
      // Wish dandelion tucked in the bouquet
      const stemM = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.009, 0.013, 0.62, 8)), trackM(new THREE.MeshStandardMaterial({ color: "#638a45", roughness: 0.65 })));
      stemM.position.y = 0.31;
      const puff = new THREE.Mesh(
        trackG(new THREE.IcosahedronGeometry(0.145, 2)),
        trackM(physical({ color: "#ffffff", roughness: 0.9, sheen: 1, transparent: true, opacity: 0.88 })),
      );
      const puffHalo = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(0.17, 16, 12)),
        trackM(new THREE.MeshBasicMaterial({ color: "#fffdf6", transparent: true, opacity: 0.24, depthWrite: false })),
      );
      puffHalo.userData.noAO = true;
      flame.add(puff, puffHalo);
      flame.position.y = 0.62;
      root.add(stemM, flame);
    }

    // Rising translucent curl-smoke wisps when blown out
    const smoke = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(0.032, 10, 8)),
        trackM(new THREE.MeshBasicMaterial({ color: "#e5ecf7", transparent: true, opacity: 0, depthWrite: false })),
      );
      m.userData.noAO = true;
      m.position.y = 0.62;
      root.add(m);
      return { mesh: m, age: 99, active: false };
    });

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.SphereGeometry(0.32, 10, 8)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.position.y = 0.56;
    hitMesh.userData.noAO = true;
    root.add(hitMesh);

    // Nestle the candle/sparkler/wish dandelion directly inside the flower crown so the flame sits right above the blooms, never clipped off-screen!
    root.position.set(bloomCrown.x + 0.02, bloomCrown.topY - 0.16, bloomCrown.z + 0.08);
    opts.arrangementGroup.add(root);
    wish = { root, hitMesh, flame, light, smoke, sparks, kind: wKind, active: true, micListening: false, micStream: null, micCtx: null, micAnalyser: null, micData: null };
  }

  /* ============================================================================
   * 10. INTERACTIVE MICRO-WEATHER DOME (`weatherDome`)
   * ============================================================================ */
  type WeatherDomeState = {
    mode: MicroWeatherMode;
    blossomMeshes: { mesh: THREE.Mesh; x: number; y: number; z: number; fall: number; phase: number }[];
    rainLines: THREE.LineSegments;
    rainSeeds: Float32Array;
    ripples: { mesh: THREE.Mesh; age: number; maxAge: number }[];
    snowPoints: THREE.Points;
    snowSeeds: Float32Array;
    auroraRibbons: THREE.Mesh[];
  };
  let weatherDome: WeatherDomeState | null = null;

  if (active.has("weatherDome")) {
    hints.push("Tap background or weather pills to cycle blossoms, rain, snow & aurora");
    const initMode: MicroWeatherMode = opts.spec.weather.includes("rain")
      ? "rain"
      : opts.spec.weather.includes("snow")
        ? "snow"
        : opts.spec.effects.includes("aurora")
          ? "aurora"
          : "blossoms";

    // Blossoms
    const bGeo = trackG(petalGeometry({ width: 0.14, length: 0.18, cup: 0.55, curl: 0.06, reflex: 0.03, roll: 0.06, seed: 3, shade: 1 }));
    const bMat = trackM(physical({ color: "#f9b7ce", roughness: 0.5, sheen: 0.8, side: THREE.DoubleSide }));
    const blossomMeshes = Array.from({ length: 28 }, () => {
      const m = new THREE.Mesh(bGeo, bMat);
      m.scale.setScalar(0.55 + rnd() * 0.45);
      m.userData.noAO = true;
      pivotGroup.add(m);
      return { mesh: m, x: (rnd() - 0.5) * 4.4, y: -1.4 + rnd() * 3.8, z: (rnd() - 0.5) * 3.6, fall: 0.34 + rnd() * 0.22, phase: rnd() * 10 };
    });

    // Rain streaks + floor water ripples
    const rainCount = 90;
    const rainPos = new Float32Array(rainCount * 6);
    const rainSeeds = new Float32Array(rainCount * 4);
    for (let i = 0; i < rainCount; i++) {
      rainSeeds[i * 4] = (rnd() - 0.5) * 4.8;
      rainSeeds[i * 4 + 1] = -1.6 + rnd() * 4.2;
      rainSeeds[i * 4 + 2] = (rnd() - 0.5) * 3.8;
      rainSeeds[i * 4 + 3] = 2.6 + rnd() * 1.4;
    }
    const rainGeo = trackG(new THREE.BufferGeometry());
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rainLines = new THREE.LineSegments(rainGeo, trackM(new THREE.LineBasicMaterial({ color: "#c9e2ff", transparent: true, opacity: 0.55 })));
    rainLines.userData.noAO = true;
    pivotGroup.add(rainLines);

    const ripGeo = trackG(new THREE.RingGeometry(0.86, 1.0, 32).rotateX(-Math.PI / 2));
    const ripples = Array.from({ length: 10 }, (_, i) => {
      const m = new THREE.Mesh(ripGeo, trackM(new THREE.MeshBasicMaterial({ color: "#cde4ff", transparent: true, opacity: 0, depthWrite: false })));
      m.position.set((rnd() - 0.5) * 3.2, 0.015, (rnd() - 0.5) * 2.4);
      m.userData.noAO = true;
      floorGroup.add(m);
      return { mesh: m, age: i * 0.24, maxAge: 1.8 + rnd() * 0.6 };
    });

    // Snowflakes
    const snowCount = 110;
    const snowPos = new Float32Array(snowCount * 3);
    const snowSeeds = new Float32Array(snowCount * 4);
    for (let i = 0; i < snowCount; i++) {
      snowSeeds[i * 4] = (rnd() - 0.5) * 4.8;
      snowSeeds[i * 4 + 1] = -1.5 + rnd() * 4.0;
      snowSeeds[i * 4 + 2] = (rnd() - 0.5) * 3.8;
      snowSeeds[i * 4 + 3] = 0.28 + rnd() * 0.22;
    }
    const snowGeo = trackG(new THREE.BufferGeometry());
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    const snowPoints = new THREE.Points(snowGeo, trackM(new THREE.PointsMaterial({ map: sparkleTex, color: "#ffffff", size: 0.11, transparent: true, opacity: 0.9, depthWrite: false })));
    snowPoints.userData.noAO = true;
    pivotGroup.add(snowPoints);

    // Glowing Aurora Wisps (3 curved translucent ribbons arching gently behind the bouquet)
    const auroraColors = ["#45f5b8", "#74b9ff", "#b87cff"];
    const auroraRibbons = auroraColors.map((hex, i) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.1 + i * 0.25, bounds.center.y + 0.1 + i * 0.22, -1.1 - i * 0.22),
        new THREE.Vector3(-0.7, bounds.center.y + 0.95 + i * 0.18, -1.35 - i * 0.18),
        new THREE.Vector3(0.85, bounds.center.y + 0.68 + i * 0.22, -1.2 - i * 0.14),
        new THREE.Vector3(2.1 - i * 0.2, bounds.center.y + 1.15 + i * 0.15, -0.85),
      ]);
      const geo = trackG(new THREE.TubeGeometry(curve, 48, 0.085 - i * 0.012, 8, false));
      const mat = trackM(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }));
      const m = new THREE.Mesh(geo, mat);
      m.userData.noAO = true;
      pivotGroup.add(m);
      return m;
    });

    weatherDome = { mode: initMode, blossomMeshes, rainLines, rainSeeds, ripples, snowPoints, snowSeeds, auroraRibbons };
  }

  /* ============================================================================
   * 11. SWIPEABLE GLASS WIND CHIMES (`windChimes`)
   * ============================================================================ */
  type WindChime = {
    pivot: THREE.Group;
    crystal: THREE.Mesh;
    mat: THREE.MeshPhysicalMaterial;
    hitMesh: THREE.Mesh;
    index: number;
    angleZ: number;
    angleX: number;
    velZ: number;
    velX: number;
    flash: number;
    lastHitAt: number;
  };
  const windChimes: WindChime[] = [];

  if (active.has("windChimes")) {
    hints.push("Swipe across the crystal wind chimes to play music");
    const count = 5;
    const chimeColors = ["#e8f4ff", "#f8e4ff", "#dffbf5", "#fff2e0", "#e4e8ff"];
    const threadMat = trackM(new THREE.MeshBasicMaterial({ color: "#e8eef8", transparent: true, opacity: 0.55 }));

    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) - 0.5; // -0.5 .. 0.5
      const ang = u * 1.95;
      const r = Math.max(1.38, bounds.radius + 0.34);
      const pivot = new THREE.Group();
      // Frame the bouquet shoulders cleanly inside the viewport (never cut off above the top edge!)
      pivot.position.set(Math.sin(ang) * r, bloomCrown.topY + 0.58 - Math.abs(u) * 0.28, Math.cos(ang) * r * 0.42 - 0.12);

      const len = 0.22 + (i % 3) * 0.06;
      const thread = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.003, 0.003, len, 6)), threadMat);
      thread.position.y = -len / 2;
      pivot.add(thread);

      const mat = trackM(physical({
        color: chimeColors[i % chimeColors.length],
        roughness: 0.04,
        metalness: 0.05,
        ior: 1.52,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        iridescence: 0.9,
        iridescenceIOR: 1.4,
        transparent: true,
        opacity: 0.78,
        emissive: new THREE.Color(chimeColors[i % chimeColors.length]),
        emissiveIntensity: 0.1,
      }));
      const isHeart = i % 2 === 1;
      const cGeo = isHeart
        ? trackG(new THREE.ExtrudeGeometry(heartShape(0.095), { depth: 0.036, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, -0.018))
        : trackG(new THREE.OctahedronGeometry(0.11, 0).scale(0.62, 1.55, 0.62));
      const crystal = new THREE.Mesh(cGeo, mat);
      crystal.position.y = -len - 0.09;
      crystal.userData.noAO = true;
      pivot.add(crystal);

      const hitMesh = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(0.24, 8, 8)),
        trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
      );
      hitMesh.position.y = -len - 0.09;
      hitMesh.userData.noAO = true;
      pivot.add(hitMesh);

      pivotGroup.add(pivot);
      windChimes.push({ pivot, crystal, mat, hitMesh, index: i, angleZ: 0, angleX: 0, velZ: 0, velX: 0, flash: 0, lastHitAt: 0 });
    }
  }

  /* ============================================================================
   * 12. WATER-TO-GROW REVEAL (`waterGrow`)
   * ============================================================================ */
  type WaterGrowState = {
    can: THREE.Group;
    hitMesh: THREE.Mesh;
    drops: { mesh: THREE.Mesh; t: number; speed: number; spreadX: number; spreadZ: number }[];
    blooms: { obj: THREE.Object3D; baseScale: number }[];
    progress: number;
    pouring: boolean;
    tilt: number;
    completed: boolean;
    lastDropSfx: number;
    basePos: THREE.Vector3;
  };
  let waterGrow: WaterGrowState | null = null;

  if (active.has("waterGrow")) {
    hints.push("Hold the watering can to bloom the buds");
    const can = new THREE.Group();
    const enamelMat = trackM(physical({ color: "#98c8e8", roughness: 0.28, clearcoat: 0.72, clearcoatRoughness: 0.18 }));
    const body = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.145, 0.175, 0.28, 28)), enamelMat);
    const rim = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.145, 0.012, 10, 28).rotateX(Math.PI / 2)), goldMat);
    rim.position.y = 0.14;
    // Curved handle on right
    const handle = new THREE.Mesh(trackG(new THREE.TorusGeometry(0.115, 0.015, 10, 24, Math.PI * 1.15)), enamelMat);
    handle.position.set(0.16, 0.01, 0);
    handle.rotation.z = -Math.PI * 0.55;
    // Spout pointing left toward bouquet
    const spout = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.018, 0.036, 0.3, 14)), enamelMat);
    spout.position.set(-0.24, 0.06, 0);
    spout.rotation.z = 1.02;
    const roseHead = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.052, 0.022, 0.048, 16)), goldMat);
    roseHead.position.set(-0.37, 0.14, 0);
    roseHead.rotation.z = 1.02;
    can.add(body, rim, handle, spout, roseHead);

    const dropGeo = trackG(new THREE.SphereGeometry(0.018, 8, 6).scale(0.75, 1.45, 0.75));
    const dropMat = trackM(physical({ color: "#bce6ff", roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.85 }));
    const drops = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      m.userData.noAO = true;
      pivotGroup.add(m);
      return { mesh: m, t: i / 16, speed: 1.55 + rnd() * 0.45, spreadX: (rnd() - 0.5) * 0.18, spreadZ: (rnd() - 0.5) * 0.18 };
    });

    const hitMesh = new THREE.Mesh(
      trackG(new THREE.SphereGeometry(0.42, 10, 8)),
      trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
    );
    hitMesh.userData.noAO = true;
    can.add(hitMesh);

    const basePos = new THREE.Vector3(Math.max(1.26, bounds.radius + 0.18), bloomCrown.topY + 0.16, 0.28);
    can.scale.setScalar(1.22);
    can.position.copy(basePos);
    pivotGroup.add(can);

    const blooms = opts.blooms.map(obj => ({ obj, baseScale: (obj.userData.scale as number) || obj.scale.x || 1 }));
    // Start buds tightly closed until watered!
    blooms.forEach(b => b.obj.scale.setScalar(b.baseScale * 0.36));
    opts.arrangementGroup.scale.setScalar(0.8);

    waterGrow = { can, hitMesh, drops, blooms, progress: 0, pouring: false, tilt: 0, completed: false, lastDropSfx: 0, basePos };
  }

  /* ============================================================================
   * HUD Sync Helper
   * ============================================================================ */
  function emitHUD() {
    opts.onHUD({
      toast: currentToast,
      weatherMode: weatherDome?.mode,
      wish: wish ? { kind: wish.kind, active: wish.active, micListening: wish.micListening } : undefined,
      water: waterGrow ? { progress: waterGrow.progress, pouring: waterGrow.pouring } : undefined,
      envelope: envelope ? { open: envelope.open, lines: ENVELOPE_LINES } : undefined,
      vinyl: vinyl ? { playing: vinyl.playing, style: vinyl.style } : undefined,
      miniGift: miniGift ? { taps: miniGift.taps, opened: miniGift.opened, itemLabel: miniGift.itemLabel } : undefined,
      untie: untie ? { untied: untie.target > 0.5 } : undefined,
      hints,
    });
  }
  emitHUD();

  /* ============================================================================
   * Actions & Helpers
   * ============================================================================ */
  const toggleUntie = () => {
    if (!untie) return;
    const next = untie.target > 0.5 ? 0 : 1;
    untie.target = next;
    playRibbonUntie(next > 0.5);
    if (next > 0.5) {
      const origin = new THREE.Vector3();
      untie.hitMesh.getWorldPosition(origin);
      origin.y += 0.7;
      opts.onBurst("petals", origin, 22);
      showToast("🎀 Ribbon untied — blooms opening wider!");
    } else {
      showToast("🎀 Ribbon neatly re-tied");
    }
    emitHUD();
  };

  const triggerBlowWish = () => {
    if (!wish) return;
    if (wish.active) {
      wish.active = false;
      wish.flame.visible = false;
      if (wish.light) wish.light.intensity = 0;
      wish.smoke.forEach((s, i) => {
        s.active = true;
        s.age = -i * 0.14;
        s.mesh.position.set((rnd() - 0.5) * 0.02, 0.6, (rnd() - 0.5) * 0.02);
      });
      const origin = new THREE.Vector3();
      wish.flame.getWorldPosition(origin);
      opts.onBurst("sparkles", origin, 28);
      playBlowWhoosh();
      showToast("✨ Make a wish! (Tap again to relight)");
    } else {
      wish.active = true;
      wish.flame.visible = true;
      playPentatonicChime(4, 0.6);
      showToast(wish.kind === "dandelion" ? "🌼 Fresh wish dandelion ready!" : "🕯️ Relit & ready for another wish!");
    }
    emitHUD();
  };

  const stopMic = () => {
    if (!wish) return;
    wish.micListening = false;
    wish.micStream?.getTracks().forEach(tr => tr.stop());
    wish.micStream = null;
    wish.micCtx?.close().catch(() => {});
    wish.micCtx = null;
    wish.micAnalyser = null;
    wish.micData = null;
  };

  const toggleMicWish = () => {
    if (!wish) return;
    if (wish.micListening) {
      stopMic();
      emitHUD();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      triggerBlowWish();
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      if (!wish) { stream.getTracks().forEach(tr => tr.stop()); return; }
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ac = new Ctor();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      wish.micStream = stream;
      wish.micCtx = ac;
      wish.micAnalyser = analyser;
      wish.micData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      wish.micListening = true;
      showToast("🎤 Blow gently toward your mic!");
      emitHUD();
    }).catch(() => {
      triggerBlowWish();
    });
  };

  const setWeatherMode = (mode: MicroWeatherMode) => {
    if (!weatherDome) return;
    weatherDome.mode = mode;
    playPentatonicChime(mode === "blossoms" ? 2 : mode === "rain" ? 0 : mode === "snow" ? 4 : mode === "aurora" ? 5 : 1, 0.55);
    const label = { blossoms: "🌸 Falling cherry blossoms", rain: "🌧️ Gentle rain & floor ripples", snow: "❄️ Floating winter snow", aurora: "🌌 Glowing aurora wisps", clear: "☀️ Clear studio air" }[mode];
    showToast(label);
    emitHUD();
  };

  const setWatering = (pouring: boolean) => {
    if (!waterGrow) return;
    if (pouring && waterGrow.progress >= 0.99) {
      // Reset to buds to replay the water-to-grow reveal!
      waterGrow.progress = 0;
      waterGrow.completed = false;
    }
    waterGrow.pouring = pouring;
    emitHUD();
  };

  const allInteractiveMeshes = () => {
    const list: THREE.Object3D[] = [];
    if (untie) list.push(untie.hitMesh);
    for (const p of polaroids) list.push(p.cardMesh);
    if (envelope) list.push(envelope.hitMesh);
    if (vinyl) list.push(vinyl.hitMesh);
    if (miniGift) list.push(miniGift.hitMesh);
    if (charm) list.push(charm.hitMesh);
    if (wish) list.push(wish.hitMesh);
    for (const c of windChimes) list.push(c.hitMesh);
    if (waterGrow) list.push(waterGrow.hitMesh);
    return list;
  };

  const tmpVecA = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();

  return {
    pivotGroup,
    floorGroup,

    isHovering(ray) {
      const targets = allInteractiveMeshes();
      if (targets.length && ray.intersectObjects(targets, false).length > 0) return true;
      if (active.has("pluckPetals") && opts.blooms.length && ray.intersectObjects(opts.blooms, true).length > 0) return true;
      return false;
    },

    onPointerDown(ray) {
      if (waterGrow && ray.intersectObject(waterGrow.hitMesh, false).length > 0) {
        setWatering(true);
        return true;
      }
      if (untie && ray.intersectObject(untie.hitMesh, false).length > 0) {
        untie.dragging = true;
        untie.dragAccum = 0;
        return true;
      }
      return false;
    },

    onPointerMove(ray, dx, dy) {
      const now = performance.now();
      // 1. Pulling the ribbon bow
      if (untie?.dragging) {
        untie.dragAccum += Math.hypot(dx, dy);
        if (untie.dragAccum > 24) {
          untie.dragging = false;
          toggleUntie();
        }
        return true;
      }
      // 2. Swiping across crystal wind chimes plays musical pentatonic notes!
      if (windChimes.length) {
        const hits = ray.intersectObjects(windChimes.map(c => c.hitMesh), false);
        for (const h of hits) {
          const ch = windChimes.find(c => c.hitMesh === h.object);
          if (ch && now - ch.lastHitAt > 190) {
            ch.lastHitAt = now;
            const impulse = THREE.MathUtils.clamp((dx || 6) * 0.08, -2.4, 2.4);
            ch.velZ += impulse || (ch.index % 2 ? 1.8 : -1.8);
            ch.velX += THREE.MathUtils.clamp((dy || 2) * 0.04, -1.2, 1.2);
            ch.flash = 1;
            playPentatonicChime(ch.index, Math.min(1, Math.abs(impulse) * 0.6 + 0.4));
          }
        }
      }
      // 3. Swiping across dangling ribbon charm imparts spring pendulum swing + soft chime
      if (charm && now - charm.lastSwipeAt > 240 && ray.intersectObject(charm.hitMesh, false).length > 0) {
        charm.lastSwipeAt = now;
        charm.velZ += THREE.MathUtils.clamp((dx || 10) * 0.14, -4.2, 4.2);
        charm.velX += THREE.MathUtils.clamp((dy || 4) * 0.08, -2.4, 2.4);
        charm.spinY += 4.5;
        playCharmTinkle(0.95 + rnd() * 0.15);
      }
      return false;
    },

    onPointerUp() {
      if (untie?.dragging) {
        untie.dragging = false;
        if (untie.dragAccum <= 24) toggleUntie();
      }
      if (waterGrow?.pouring) {
        setWatering(false);
      }
    },

    onTap(ray, hitEmptyBackground) {
      // 1. Orbiting Polaroid Ring (click to focus -> click to flip -> click to return)
      if (polaroids.length) {
        const hits = ray.intersectObjects(polaroids.map(p => p.cardMesh), false);
        if (hits.length > 0) {
          const card = polaroids.find(p => p.cardMesh === hits[0].object)!;
          if (focusedPolaroid === card) {
            if (card.flipTarget < 1) {
              card.flipTarget = Math.PI;
              playPolaroidFlip();
              showToast(`📷 ${card.date} — flipped to read the back`);
            } else {
              card.flipTarget = 0;
              focusedPolaroid = null;
              playPolaroidFlip();
            }
          } else {
            if (focusedPolaroid) focusedPolaroid.flipTarget = 0;
            focusedPolaroid = card;
            card.flipTarget = 0;
            playPolaroidFlip();
            showToast(`📷 ${card.caption} — tap again to flip`);
          }
          return true;
        }
        if (focusedPolaroid && hitEmptyBackground) {
          focusedPolaroid.flipTarget = 0;
          focusedPolaroid = null;
          playPolaroidFlip();
          return true;
        }
      }

      // 2. Wax-Sealed Envelope
      if (envelope && ray.intersectObject(envelope.hitMesh, false).length > 0) {
        envelope.open = !envelope.open;
        if (envelope.open) {
          envelope.crackAge = 0;
          playWaxCrack();
          const origin = new THREE.Vector3();
          envelope.root.getWorldPosition(origin);
          opts.onBurst("sparkles", origin, 14);
          showToast("💌 Wax seal cracked open!");
        } else {
          playPolaroidFlip();
        }
        emitHUD();
        return true;
      }

      // 3. Spinning Mini Vinyl / Music Box
      if (vinyl && ray.intersectObject(vinyl.hitMesh, false).length > 0) {
        vinyl.playing = !vinyl.playing;
        setVinylMusicPlaying(vinyl.playing, vinyl.style);
        showToast(vinyl.playing
          ? (vinyl.style === "musicbox" ? "🎵 Music box playing — bouquet swaying to the beat" : "💿 Needle dropped — spinning to the beat")
          : "⏸️ Paused music");
        emitHUD();
        return true;
      }

      // 4. Tap-to-Unbox Mini Gift at Base (3 taps)
      if (miniGift && ray.intersectObject(miniGift.hitMesh, false).length > 0) {
        if (miniGift.opened) {
          // Reset for replay
          miniGift.opened = false;
          miniGift.taps = 0;
          miniGift.keepsake.visible = false;
          showToast("🎁 Mini gift wrapped back up — tap 3 times!");
          emitHUD();
          return true;
        }
        miniGift.taps++;
        miniGift.shakeTime = 0.42;
        const origin = new THREE.Vector3();
        miniGift.root.getWorldPosition(origin);
        origin.y += 0.35;
        if (miniGift.taps < 3) {
          playBoxShake(miniGift.taps);
          opts.onBurst("sparkles", origin, 8);
          showToast(`🎁 Tap ${3 - miniGift.taps} more time${miniGift.taps === 2 ? "" : "s"} to unbox!`);
        } else {
          miniGift.opened = true;
          miniGift.keepsake.visible = true;
          playBoxPop();
          opts.onBurst("confetti", origin, 24);
          showToast(`✨ Revealed: ${miniGift.itemLabel}`);
        }
        emitHUD();
        return true;
      }

      // 5. Blow-to-Wish Candle / Sparkler / Dandelion
      if (wish && ray.intersectObject(wish.hitMesh, false).length > 0) {
        triggerBlowWish();
        return true;
      }

      // 6. Wind Chimes tap
      if (windChimes.length) {
        const hits = ray.intersectObjects(windChimes.map(c => c.hitMesh), false);
        if (hits.length > 0) {
          const ch = windChimes.find(c => c.hitMesh === hits[0].object)!;
          ch.velZ += 2.6;
          ch.flash = 1;
          playPentatonicChime(ch.index, 0.9);
          return true;
        }
      }

      // 7. Ribbon Charm tap
      if (charm && ray.intersectObject(charm.hitMesh, false).length > 0) {
        charm.velZ += 3.6;
        charm.spinY += 6;
        playCharmTinkle(1.05);
        return true;
      }

      // 8. Ribbon Untie tap
      if (untie && ray.intersectObject(untie.hitMesh, false).length > 0) {
        toggleUntie();
        return true;
      }

      // 9. Pluckable Petals with Secret Notes (tap any flower bloom!)
      if (active.has("pluckPetals") && opts.blooms.length) {
        const hits = ray.intersectObjects(opts.blooms, true);
        if (hits.length > 0) {
          spawnPluckedPetal(hits[0].point);
          return true;
        }
      }

      // 10. Watering Can quick tap nudges progress +25% (for easy tap accessibility in addition to hold!)
      if (waterGrow && ray.intersectObject(waterGrow.hitMesh, false).length > 0) {
        if (waterGrow.progress >= 0.99) {
          waterGrow.progress = 0;
          waterGrow.completed = false;
        } else {
          waterGrow.progress = Math.min(1, waterGrow.progress + 0.28);
          playWaterDrop(waterGrow.progress);
        }
        emitHUD();
        return true;
      }

      // 11. Interactive Micro-Weather Dome: tapping empty background cycles modes!
      if (weatherDome && hitEmptyBackground) {
        const order: MicroWeatherMode[] = ["blossoms", "rain", "snow", "aurora", "clear"];
        const next = order[(order.indexOf(weatherDome.mode) + 1) % order.length];
        setWeatherMode(next);
        return true;
      }

      return false;
    },

    update(t, dt, camera, pointerRay, pointerMoving) {
      if (toastClearTimer > 0) {
        toastClearTimer -= dt;
        if (toastClearTimer <= 0 && currentToast) {
          currentToast = undefined;
          emitHUD();
        }
      }

      // 1. Pull-to-Untie animation
      if (untie) {
        untie.value += (untie.target - untie.value) * (1 - Math.exp(-dt * 5.2));
        const u = untie.value;
        untie.halo.visible = u < 0.15;
        untie.halo.scale.setScalar(0.92 + Math.sin(t * 3.4) * 0.14);
        (untie.halo.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 3.4) * 0.25;
        for (const s of untie.sheets) {
          s.mesh.scale.set(s.baseScale.x * (1 + u * 0.14), s.baseScale.y * (1 - u * 0.03), s.baseScale.z * (1 + u * 0.14));
        }
        for (const b of untie.blooms) {
          const factor = waterGrow ? (0.36 + 0.64 * waterGrow.progress) : 1;
          b.obj.scale.setScalar(b.baseScale * factor * (1 + u * 0.16));
          b.obj.position.set(b.basePos.x * (1 + u * 0.12), b.basePos.y + u * 0.04, b.basePos.z * (1 + u * 0.12));
        }
        for (const l of untie.loops) {
          l.obj.rotation.set(l.baseRot.x + u * 0.25, l.baseRot.y - l.side * u * 0.45, l.baseRot.z - l.side * u * 0.55);
          l.obj.position.set(l.basePos.x + l.side * u * 0.16, l.basePos.y - u * 0.08, l.basePos.z + u * 0.06);
        }
        for (const tl of untie.tails) {
          tl.obj.rotation.set(tl.baseRot.x + u * 0.18, tl.baseRot.y, tl.baseRot.z + tl.side * u * 0.32 + Math.sin(t * 2.2 + tl.side) * u * 0.06);
          tl.obj.position.set(tl.basePos.x + tl.side * u * 0.12, tl.basePos.y - u * 0.1, tl.basePos.z + u * 0.04);
        }
        if (untie.knot) {
          untie.knot.scale.copy(untie.knotBase).multiplyScalar(1 - u * 0.32);
        }
      }

      // 2. Orbiting 3D Polaroid Ring
      if (polaroids.length) {
        if (!focusedPolaroid) polaroidOrbitAngle += dt * 0.24;
        pivotGroup.updateMatrixWorld(true);
        const invPivot = tmpMat.copy(pivotGroup.matrixWorld).invert();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const focusWorld = camera.position.clone().addScaledVector(camDir, 2.35);
        const focusLocal = focusWorld.applyMatrix4(invPivot);

        for (const p of polaroids) {
          const isFocus = focusedPolaroid === p;
          p.focusBlend += ((isFocus ? 1 : 0) - p.focusBlend) * (1 - Math.exp(-dt * 7.5));
          p.flipNow += (p.flipTarget - p.flipNow) * (1 - Math.exp(-dt * 9.5));
          const a = polaroidOrbitAngle + p.angleOffset;
          const ox = Math.sin(a) * p.orbitRadius;
          const oy = p.orbitY + Math.sin(t * 1.1 + p.angleOffset) * 0.06;
          const oz = Math.cos(a) * p.orbitRadius * 0.78;
          p.group.position.set(
            THREE.MathUtils.lerp(ox, focusLocal.x, p.focusBlend),
            THREE.MathUtils.lerp(oy, focusLocal.y, p.focusBlend),
            THREE.MathUtils.lerp(oz, focusLocal.z, p.focusBlend),
          );
          p.group.scale.setScalar(THREE.MathUtils.lerp(1, 1.48, p.focusBlend));
          // Face camera smoothly, then apply flip rotation
          p.group.lookAt(camera.position);
          p.group.rotateY(p.flipNow);
          if (p.focusBlend < 0.05) p.group.rotateZ(Math.sin(t * 0.9 + p.angleOffset) * 0.06);
        }
      }

      // 3. Interactive Perched Butterflies / Bees / Fireflies (cursor proximity flee + gentle return)
      if (perchedCritters.length) {
        for (const c of perchedCritters) {
          if (pointerRay && pointerMoving) {
            c.group.getWorldPosition(tmpVecA);
            const dist = pointerRay.ray.distanceToPoint(tmpVecA);
            if (dist < 0.85) {
              c.panic = Math.min(1, c.panic + dt * 5.2);
            }
          }
          // Softly calm down and circle back to land when pointer stops or moves away
          c.panic = Math.max(0, c.panic - dt * (pointerMoving ? 0.32 : 0.75));
          const p = c.panic;
          c.orbitAngle += dt * (1.2 + p * 3.8);
          const archX = Math.cos(c.orbitAngle) * c.escapeOffset.x * p;
          const archY = (c.escapeOffset.y * p) + Math.sin(t * (3.5 + p * 8) + c.phase) * (0.015 + p * 0.08);
          const archZ = Math.sin(c.orbitAngle) * c.escapeOffset.z * p;
          c.group.position.set(c.home.x + archX, c.home.y + archY, c.home.z + archZ);
          c.group.rotation.y = p > 0.08 ? Math.atan2(-Math.sin(c.orbitAngle), Math.cos(c.orbitAngle)) : Math.sin(t * 0.6 + c.phase) * 0.4;
          const flapFreq = c.kind === "bee" ? (14 + p * 26) : (2.4 + p * 15);
          const flapAmp = c.kind === "bee" ? (0.35 + p * 0.55) : (0.28 + p * 0.85);
          const flap = Math.sin(t * flapFreq + c.phase) * flapAmp + (c.kind === "butterfly" ? 0.35 : 0.25);
          c.leftWing.rotation.z = flap;
          c.rightWing.rotation.z = -flap;
        }
      }

      // 4. 3D Wax-Sealed Envelope
      if (envelope) {
        const target = envelope.open ? 1 : 0;
        envelope.progress += (target - envelope.progress) * (1 - Math.exp(-dt * 6.5));
        const u = envelope.progress;
        envelope.root.position.set(
          envelope.basePos.x,
          envelope.basePos.y + Math.sin(t * 1.2) * 0.055,
          envelope.basePos.z + u * 0.18,
        );
        envelope.flapPivot.rotation.x = -u * 2.25;
        envelope.card.position.y = -0.01 + u * 0.36;
        envelope.card.position.z = 0.011 + u * 0.025;
        if (envelope.open) {
          envelope.crackAge += dt;
          const cr = Math.min(1, envelope.crackAge * 2.2);
          envelope.sealLeft.position.set(-cr * 0.14, -0.025 - cr * cr * 0.28, 0.024 + cr * 0.06);
          envelope.sealRight.position.set(cr * 0.14, -0.025 - cr * cr * 0.28, 0.024 + cr * 0.06);
          envelope.sealLeft.rotation.z = cr * 1.4;
          envelope.sealRight.rotation.z = -cr * 1.4;
          envelope.sealLeft.visible = envelope.sealRight.visible = cr < 0.98;
        } else {
          envelope.sealLeft.visible = envelope.sealRight.visible = true;
          envelope.sealLeft.position.set(0, -0.025, 0.024);
          envelope.sealRight.position.set(0, -0.025, 0.024);
          envelope.sealLeft.rotation.z = envelope.sealRight.rotation.z = 0;
        }
      }

      // 5. Pluckable Petals physics (gravity + wind sway + spin)
      for (let i = pluckedPetals.length - 1; i >= 0; i--) {
        const p = pluckedPetals[i];
        p.age += dt;
        p.vel.y -= 0.42 * dt; // gentle petal gravity
        p.vel.y = Math.max(p.vel.y, -0.45);
        p.mesh.position.x += (p.vel.x + Math.sin(p.age * 3.1 + p.phase) * 0.24) * dt;
        p.mesh.position.y += p.vel.y * dt;
        p.mesh.position.z += (p.vel.z + Math.cos(p.age * 2.4 + p.phase) * 0.18) * dt;
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        const fade = p.age > p.life - 1 ? Math.max(0, p.life - p.age) : 1;
        (p.mesh.material as THREE.MeshPhysicalMaterial).opacity = fade;
        if (p.age >= p.life) {
          p.mesh.removeFromParent();
          (p.mesh.material as THREE.Material).dispose();
          pluckedPetals.splice(i, 1);
        }
      }

      // 6. Spinning Mini Vinyl / Music Box + bouquet beat pulse
      if (vinyl) {
        vinyl.root.position.y = vinyl.basePos.y + Math.sin(t * 1.35 + 1.1) * 0.045;
        vinyl.armBlend += ((vinyl.playing ? 1 : 0) - vinyl.armBlend) * (1 - Math.exp(-dt * 7));
        if (vinyl.style === "vinyl") {
          vinyl.armPivot.rotation.y = THREE.MathUtils.lerp(-0.18, 0.34, vinyl.armBlend);
          if (vinyl.playing) vinyl.platter.rotation.y -= dt * 3.5;
        } else {
          if (vinyl.playing) {
            vinyl.platter.rotation.x += dt * 2.6;
            vinyl.armPivot.rotation.x += dt * 3.2;
          }
        }
        for (const n of vinyl.notes) {
          const mat = n.mesh.material as THREE.MeshBasicMaterial;
          if (!vinyl.playing) {
            mat.opacity *= Math.exp(-dt * 8);
            continue;
          }
          const k = ((t * 0.45 + n.phase) % 1);
          n.mesh.position.set(Math.sin(k * 5 + n.phase) * 0.22, 0.22 + k * 0.72, Math.cos(k * 4 + n.phase) * 0.14);
          n.mesh.lookAt(camera.position);
          mat.opacity = Math.sin(k * Math.PI) * 0.9;
        }
      }

      // 7. Tap-to-Unbox Mini Gift
      if (miniGift) {
        if (miniGift.shakeTime > 0) {
          miniGift.shakeTime = Math.max(0, miniGift.shakeTime - dt);
          const s = miniGift.shakeTime / 0.42;
          miniGift.root.rotation.z = Math.sin(s * Math.PI * 6) * 0.18 * s;
          miniGift.root.scale.set(1 + Math.sin(s * Math.PI * 4) * 0.08 * s, 1 - Math.sin(s * Math.PI * 4) * 0.08 * s, 1 + Math.sin(s * Math.PI * 4) * 0.08 * s);
        } else {
          miniGift.root.rotation.z = 0;
          miniGift.root.scale.setScalar(1);
        }
        miniGift.openBlend += ((miniGift.opened ? 1 : 0) - miniGift.openBlend) * (1 - Math.exp(-dt * 6.5));
        const o = miniGift.openBlend;
        miniGift.lid.position.set(o * 0.38, 0.35 - o * 0.29, -o * 0.18);
        miniGift.lid.rotation.set(o * 0.4, o * 0.7, -o * 1.15);
        if (miniGift.keepsake.visible) {
          miniGift.keepsake.scale.setScalar(Math.max(0.001, o));
          miniGift.keepsake.position.y = 0.2 + o * 0.36 + Math.sin(t * 2.4) * 0.03 * o;
          miniGift.keepsake.rotation.y += dt * 1.25;
        }
      }

      // 8. Dangling Ribbon Charm spring pendulum
      if (charm) {
        const k = 28, damp = 2.6;
        const breeze = Math.sin(t * 1.7) * 0.05;
        charm.velZ += (-k * (charm.angleZ - breeze) - damp * charm.velZ) * dt;
        charm.velX += (-k * charm.angleX - damp * charm.velX) * dt;
        charm.angleZ += charm.velZ * dt;
        charm.angleX += charm.velX * dt;
        charm.spinY *= Math.exp(-dt * 2.8);
        charm.pivot.rotation.set(charm.angleX, charm.pivot.rotation.y + charm.spinY * dt, charm.angleZ);
      }

      // 9. Blow-to-Wish Candle / Sparkler / Dandelion + optional mic RMS breath detection
      if (wish) {
        if (wish.active) {
          const w = Math.sin(t * 11) * 0.5 + Math.sin(t * 23) * 0.3;
          wish.flame.scale.set(1 + w * 0.08, 1 + w * 0.14, 1 + w * 0.08);
          wish.flame.rotation.z = w * 0.08;
          if (wish.light) wish.light.intensity = (wish.kind === "sparkler" ? 2.1 : 1.7) * (1 + w * 0.1);
          if (wish.sparks) {
            const pos = wish.sparks.geometry.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < pos.count; i++) {
              const phase = ((t * 2.4 + i * 0.19) % 1);
              const a1 = i * 2.39996, a2 = (i * 1.618) % Math.PI;
              const r = phase * 0.36;
              pos.setXYZ(i, Math.sin(a2) * Math.cos(a1) * r, Math.cos(a2) * r - phase * phase * 0.14, Math.sin(a2) * Math.sin(a1) * r);
            }
            pos.needsUpdate = true;
          }
          // Mic blow detection
          if (wish.micListening && wish.micAnalyser && wish.micData) {
            wish.micAnalyser.getByteTimeDomainData(wish.micData);
            let sum = 0;
            for (let i = 0; i < wish.micData.length; i++) {
              const v = (wish.micData[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / wish.micData.length);
            if (rms > 0.13) {
              stopMic();
              triggerBlowWish();
            }
          }
        }
        for (const s of wish.smoke) {
          if (!s.active) continue;
          s.age += dt;
          if (s.age < 0) continue;
          const u = s.age / 1.8;
          if (u >= 1) { s.active = false; (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0; continue; }
          s.mesh.position.y = 0.62 + u * 0.68;
          s.mesh.position.x = Math.sin(u * 6 + s.age) * 0.08 * u;
          s.mesh.scale.setScalar(1 + u * 2.2);
          (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI) * 0.45;
        }
      }

      // 10. Interactive Micro-Weather Dome
      if (weatherDome) {
        const m = weatherDome.mode;
        for (const b of weatherDome.blossomMeshes) {
          b.mesh.visible = m === "blossoms";
          if (!b.mesh.visible) continue;
          b.y -= b.fall * dt;
          if (b.y < -1.6) b.y = 2.4;
          b.mesh.position.set(b.x + Math.sin(t * 1.1 + b.phase) * 0.35, b.y, b.z + Math.cos(t * 0.9 + b.phase) * 0.24);
          b.mesh.rotation.set(t * 0.9 + b.phase, t * 1.2 + b.phase, Math.sin(t + b.phase) * 0.8);
        }
        weatherDome.rainLines.visible = m === "rain";
        if (m === "rain") {
          const pos = weatherDome.rainLines.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < weatherDome.rainSeeds.length / 4; i++) {
            let y = weatherDome.rainSeeds[i * 4 + 1] - weatherDome.rainSeeds[i * 4 + 3] * dt;
            if (y < -1.8) y = 2.5;
            weatherDome.rainSeeds[i * 4 + 1] = y;
            const x = weatherDome.rainSeeds[i * 4], z = weatherDome.rainSeeds[i * 4 + 2];
            pos.setXYZ(i * 2, x, y, z);
            pos.setXYZ(i * 2 + 1, x - 0.04, y - 0.24, z);
          }
          pos.needsUpdate = true;
        }
        for (const r of weatherDome.ripples) {
          r.mesh.visible = m === "rain";
          if (!r.mesh.visible) continue;
          r.age = (r.age + dt) % r.maxAge;
          const u = r.age / r.maxAge;
          r.mesh.scale.setScalar(0.06 + u * 0.38);
          (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.45;
        }
        weatherDome.snowPoints.visible = m === "snow";
        if (m === "snow") {
          const pos = weatherDome.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < weatherDome.snowSeeds.length / 4; i++) {
            let y = weatherDome.snowSeeds[i * 4 + 1] - weatherDome.snowSeeds[i * 4 + 3] * dt;
            if (y < -1.6) y = 2.4;
            weatherDome.snowSeeds[i * 4 + 1] = y;
            pos.setXYZ(i, weatherDome.snowSeeds[i * 4] + Math.sin(t * 0.8 + i) * 0.18, y, weatherDome.snowSeeds[i * 4 + 2] + Math.cos(t * 0.7 + i) * 0.14);
          }
          pos.needsUpdate = true;
        }
        weatherDome.auroraRibbons.forEach((rib, i) => {
          rib.visible = m === "aurora";
          if (!rib.visible) return;
          rib.position.y = Math.sin(t * 0.8 + i * 1.4) * 0.14;
          rib.rotation.z = Math.sin(t * 0.45 + i) * 0.08;
          (rib.material as THREE.MeshBasicMaterial).opacity = 0.24 + Math.sin(t * 1.2 + i * 2) * 0.12;
        });
      }

      // 11. Swipeable Glass Wind Chimes pendulum & iridescent flash
      for (const ch of windChimes) {
        const k = 18, damp = 1.65;
        const gentleWind = Math.sin(t * 1.15 + ch.index * 0.9) * 0.05;
        ch.velZ += (-k * (ch.angleZ - gentleWind) - damp * ch.velZ) * dt;
        ch.velX += (-k * ch.angleX - damp * ch.velX) * dt;
        ch.angleZ += ch.velZ * dt;
        ch.angleX += ch.velX * dt;
        ch.pivot.rotation.set(ch.angleX, 0, ch.angleZ);
        ch.crystal.rotation.y += dt * (0.4 + Math.abs(ch.velZ) * 1.6);
        ch.flash *= Math.exp(-dt * 4.5);
        ch.mat.emissiveIntensity = 0.1 + ch.flash * 1.4;
      }

      // 12. Water-to-Grow Reveal (live stem & bud blooming!)
      if (waterGrow) {
        const wasDone = waterGrow.completed;
        if (waterGrow.pouring && waterGrow.progress < 1) {
          waterGrow.progress = Math.min(1, waterGrow.progress + dt * 0.38);
          if (t - waterGrow.lastDropSfx > 0.16) {
            waterGrow.lastDropSfx = t;
            playWaterDrop(waterGrow.progress);
          }
          emitHUD();
        }
        waterGrow.tilt += ((waterGrow.pouring ? 0.68 : 0) - waterGrow.tilt) * (1 - Math.exp(-dt * 9));
        waterGrow.can.position.set(
          waterGrow.basePos.x - waterGrow.tilt * 0.24,
          waterGrow.basePos.y + Math.sin(t * 1.4) * 0.045 - waterGrow.tilt * 0.1,
          waterGrow.basePos.z,
        );
        waterGrow.can.rotation.z = waterGrow.tilt;

        // Animated sparkling water droplets pouring from spout to bouquet crown
        const spoutOrigin = tmpVecB.set(-0.37, 0.12, 0).applyQuaternion(tmpQuat.setFromEuler(waterGrow.can.rotation)).add(waterGrow.can.position);
        for (const d of waterGrow.drops) {
          d.mesh.visible = waterGrow.tilt > 0.2;
          if (!d.mesh.visible) continue;
          d.t = (d.t + dt * d.speed) % 1;
          const u = d.t;
          d.mesh.position.set(
            spoutOrigin.x - u * 0.62 + d.spreadX * u,
            spoutOrigin.y - u * u * 1.05,
            spoutOrigin.z + d.spreadZ * u,
          );
        }

        // Smooth real-time growth of bouquet wrap, stems & buds!
        const g = THREE.MathUtils.smoothstep(waterGrow.progress, 0, 1);
        opts.arrangementGroup.scale.setScalar(0.8 + g * 0.2);
        if (!untie) {
          for (const b of waterGrow.blooms) {
            b.obj.scale.setScalar(b.baseScale * (0.36 + g * 0.64));
          }
        }
        if (waterGrow.progress >= 0.99 && !wasDone) {
          waterGrow.completed = true;
          waterGrow.pouring = false;
          const origin = new THREE.Vector3();
          opts.arrangementGroup.getWorldPosition(origin);
          origin.y += 0.65;
          opts.onBurst("petals", origin, 20);
          playBoxPop();
          showToast("🌷 Fully bloomed! (Hold watering can to grow again)");
          emitHUD();
        }
      }
    },

    setWeatherMode,
    triggerBlowWish,
    setWatering,
    toggleMicWish,
    beatPulse: () => (vinyl?.playing ? interactiveBeatPulse() : 0),

    dispose() {
      stopMic();
      stopInteractiveAudio();
      if (untie) {
        untie.hitMesh.removeFromParent();
        untie.halo.removeFromParent();
      }
      if (charm) charm.pivot.removeFromParent();
      if (wish) wish.root.removeFromParent();
      for (const c of perchedCritters) c.group.removeFromParent();
      for (const p of pluckedPetals) { p.mesh.removeFromParent(); (p.mesh.material as THREE.Material).dispose(); }
      pivotGroup.removeFromParent();
      floorGroup.removeFromParent();
      ownedGeos.forEach(g => g.dispose());
      ownedMats.forEach(m => m.dispose());
      ownedTexs.forEach(t => t.dispose());
    },
  };
}
