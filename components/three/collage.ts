// The sender's photos as an artisanal 3D keepsake with the flowers: bespoke fine-art prints on florist picks with
// satin bows, a celestial brass-filigree gallery halo, a curved botanical brass arch strung with warm fairy lights,
// a gold-filigree floral heart wreath, or a French linen & brass memory easel with patterned washi tape.
// Each print wears scene-matched paper, subtle gold hairline framing, a keepsake postcard back, and develops smoothly
// into full color as it arrives. Everything stands on y = 0, centered on x = 0 and facing +z.
import * as THREE from "three";
import type { CollageLayout, ShownPhoto } from "@/lib/collage";
import { easeOutBack, smoother } from "./opening";
import { paint, random, softDisc } from "./flora";
import type { GroundProbe } from "./surface";

export type CollageTheme = {
  /** Primary flower / accent color hex (harmonizes ribbons, wax seals, mini blooms, and watercolor washes). */
  accent?: string;
  /** Secondary ribbon color hex. */
  ribbon?: string;
  /** Art style of the active scene, so cards belong to Mesh Toon, Watercolor, or Realistic worlds. */
  style?: "realistic" | "toon" | "watercolor" | "painted";
  /** True for night / moonlit scenes (warms the metallic highlights and paper luminescence). */
  night?: boolean;
};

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

const CARD_W = 0.62, CARD_H = 0.74, WINDOW = 0.52, THICK = 0.01;
/**
 * How far each flat layer sits in front of the card's paper: the photo, its caption, and tape/seals over it. Clear of
 * each other on any screen, and the paper (and linen board) are also drawn a touch further back (polygon offset), so
 * a layer lying on them always wins and never flickers through, even where depth is less precise.
 */
export const LAYER = { photo: 0.003, caption: 0.0045, tape: 0.0095 };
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
  loaded: boolean;
  hit: THREE.Mesh[];
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: number;
  delay: number;
  hoverAmt: number;
  extra?: THREE.Object3D[];
};

/** Layouts built around the flowers (centered on them) rather than standing beside them. */
export const aroundFlowers = (layout: string) => layout === "halo" || layout === "tucked" || layout === "carousel" || layout === "lanterns";
/** The flowers' outline, in world units from the floor and their upright axis, for the layouts built around them. */
export type FlowerOutline = { top: number; left: number; right: number; front: number; wide?: boolean };
/** One photo's place, chosen by an arrangement that holds the photos itself (the photo bouquet): its center, tilt, size. */
export type PhotoSlot = {
  x: number; y: number; z: number; tilt: number; scale: number;
  /** A florist pick under it this long (world units), down into the flowers. */
  stick?: number;
  /** Optional inward angle (radians in card space) so outer picks converge cleanly toward the bouquet stems. */
  stickAngle?: number;
  /** Leaning back (radians, about its own width) and turned (about the upright), for a print resting against paper. */
  lean?: number; turn?: number;
};

/** Soft hex tint helper for Canvas2D fills. */
function hexWithAlpha(hex: string, alpha: number) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
}

/**
 * Creates a bespoke fine-art cotton paper texture for the card face, adapted to the scene's style (Realistic archival
 * stationery with champagne-gold foil rules, Mesh Toon storybook inked card, or Watercolor wash border).
 */
function makeCardPaperTexture(theme: Required<CollageTheme>, variant: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 918;
  const g = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const r = random(101 + variant * 17);

  // Base archival cotton rag paper
  const baseGrad = g.createLinearGradient(0, 0, w, h);
  if (theme.style === "toon") {
    baseGrad.addColorStop(0, "#fffbf5");
    baseGrad.addColorStop(1, "#f7efe7");
  } else if (theme.night) {
    baseGrad.addColorStop(0, "#f8f4ec");
    baseGrad.addColorStop(1, "#ece5d8");
  } else {
    baseGrad.addColorStop(0, "#faf6ef");
    baseGrad.addColorStop(1, "#eee7db");
  }
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, w, h);

  // Subtle fine cotton fiber grain
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = r() > 0.5 ? "rgba(182,164,142,0.08)" : "rgba(255,255,255,0.16)";
    g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 1.4);
  }

  // Watercolor wash aura around card edges
  if (theme.style === "watercolor" || theme.style === "painted") {
    const wash = g.createRadialGradient(w * 0.5, h * 0.44, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
    wash.addColorStop(0, "rgba(255,255,255,0)");
    wash.addColorStop(0.75, hexWithAlpha(theme.accent, 0.08));
    wash.addColorStop(1, hexWithAlpha(theme.accent, 0.22));
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
  }

  // Photo window metrics in texture pixels (matches CARD_W/CARD_H & WINDOW placement)
  const padX = Math.round(((CARD_W - WINDOW) / 2 / CARD_W) * w);
  const padTop = Math.round((0.04 / CARD_H) * h);
  const winW = w - padX * 2;
  const winH = Math.round((WINDOW / CARD_H) * h);

  // Subtle museum-mat recessed inner bevel around photo opening
  g.fillStyle = "rgba(85, 72, 60, 0.14)";
  g.fillRect(padX - 5, padTop - 5, winW + 10, winH + 10);
  g.fillStyle = "#f4eee4";
  g.fillRect(padX - 2, padTop - 2, winW + 4, winH + 4);

  if (theme.style === "toon") {
    // Hand-inked storybook outline & playful corner sparkle
    g.strokeStyle = "#3a2d40";
    g.lineWidth = 7;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = hexWithAlpha(theme.accent, 0.55);
    g.lineWidth = 2.5;
    g.strokeRect(20, 20, w - 40, h - 40);
    // Cute tiny 4-point sparkle in bottom corners
    const star = (cx: number, cy: number, rad: number) => {
      g.fillStyle = hexWithAlpha(theme.accent, 0.85);
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const rr = k % 2 === 0 ? rad : rad * 0.36;
        const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
    };
    star(46, h - 44, 10);
    star(w - 46, h - 44, 7);
  } else {
    // Delicate champagne-gold embossed outer hairline + corner filigree brackets
    g.strokeStyle = "rgba(198, 166, 102, 0.52)";
    g.lineWidth = 2.2;
    g.strokeRect(14, 14, w - 28, h - 28);

    // Corner L-brackets framing the photo mat
    const br = 22;
    g.strokeStyle = "rgba(196, 162, 96, 0.78)";
    g.lineWidth = 3;
    const bx0 = padX - 11, by0 = padTop - 11, bx1 = padX + winW + 11, by1 = padTop + winH + 11;
    for (const [cx, cy, sx, sy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]]) {
      g.beginPath();
      g.moveTo(cx + sx * br, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + sy * br);
      g.stroke();
    }

    // Subtle botanical / editorial stamp along bottom margin
    g.fillStyle = hexWithAlpha(theme.accent, 0.45);
    g.beginPath();
    g.arc(38, h - 40, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(140, 122, 98, 0.55)";
    g.font = '500 18px Georgia, "Times New Roman", serif';
    g.textAlign = "right";
    g.textBaseline = "middle";
    g.fillText(`No. ${String(variant + 1).padStart(2, "0")}`, w - 28, h - 38);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Keepsake postcard back texture (visible when orbiting behind the bouquet or collage). */
function makeCardBackTexture(theme: Required<CollageTheme>) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 460;
  const g = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;

  g.fillStyle = "#f4efe6";
  g.fillRect(0, 0, w, h);

  // Outer stationery frame
  g.strokeStyle = "rgba(196, 162, 96, 0.55)";
  g.lineWidth = 2;
  g.strokeRect(18, 18, w - 36, h - 36);
  g.strokeStyle = "rgba(196, 162, 96, 0.25)";
  g.strokeRect(25, 25, w - 50, h - 50);

  // Subtle postcard writing lines
  g.strokeStyle = "rgba(155, 138, 118, 0.28)";
  g.lineWidth = 1.5;
  for (let k = 0; k < 4; k++) {
    const y = h * 0.58 + k * 28;
    g.beginPath(); g.moveTo(58, y); g.lineTo(w - 58, y); g.stroke();
  }

  // Wax seal medallion in scene accent color at upper center
  const cx = w / 2, cy = h * 0.34;
  g.fillStyle = hexWithAlpha(theme.accent, 0.85);
  g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "rgba(255, 248, 240, 0.65)";
  g.lineWidth = 2.5;
  g.beginPath(); g.arc(cx, cy, 25, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "rgba(255, 250, 245, 0.92)";
  g.font = 'italic 26px Georgia, "Times New Roman", serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("♥", cx, cy + 2);

  // Tiny brand whisper at bottom
  g.fillStyle = "rgba(130, 114, 96, 0.6)";
  g.font = 'italic 20px Georgia, "Times New Roman", serif';
  g.fillText("aphrodite.", cx, h - 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Artisanal patterned washi tape texture (gingham, gold dots, blush stripes, botanical lace) with soft torn ends. */
function makeWashiTapeTexture(styleIdx: number, accentHex: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const g = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);

  // Torn paper silhouette clip
  g.save();
  g.beginPath();
  g.moveTo(10, 4);
  g.lineTo(w - 10, 4);
  for (let y = 8; y < h - 4; y += 8) g.lineTo(w - 5 - ((y * 7) % 9), y);
  g.lineTo(w - 10, h - 4);
  g.lineTo(10, h - 4);
  for (let y = h - 8; y > 4; y -= 8) g.lineTo(5 + ((y * 5) % 9), y);
  g.closePath();
  g.clip();

  const palettes = ["#f6d6df", "#dde8f6", "#f4e6c3", "#d8e9d6", "#e7daf4"];
  const base = styleIdx === 0 ? hexWithAlpha(accentHex, 0.55) : palettes[styleIdx % palettes.length];
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  if (styleIdx % 4 === 0) {
    // Soft gingham check
    g.fillStyle = "rgba(255,255,255,0.42)";
    for (let x = 0; x < w; x += 24) g.fillRect(x, 0, 12, h);
    for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 12);
  } else if (styleIdx % 4 === 1) {
    // Champagne gold foil polka dots
    g.fillStyle = "rgba(216, 178, 98, 0.72)";
    for (let x = 18; x < w - 12; x += 28) {
      g.beginPath(); g.arc(x, 22, 4.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 14, 50, 4.5, 0, Math.PI * 2); g.fill();
    }
  } else if (styleIdx % 4 === 2) {
    // Diagonal editorial stripes
    g.strokeStyle = "rgba(255,255,255,0.52)";
    g.lineWidth = 6;
    for (let x = -h; x < w + h; x += 22) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke();
    }
  } else {
    // Delicate botanical dots + center gold thread
    g.strokeStyle = "rgba(204, 168, 96, 0.65)";
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.65)";
    for (let x = 22; x < w - 16; x += 32) {
      g.beginPath(); g.arc(x, h / 2, 4, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Tiny round wax seal sticker texture for corners of romantic keepsake cards. */
function makeWaxSealTexture(accentHex: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  const grad = g.createRadialGradient(54, 48, 8, 64, 64, 54);
  const base = new THREE.Color(accentHex);
  const light = base.clone().lerp(new THREE.Color("#ffffff"), 0.28);
  const dark = base.clone().multiplyScalar(0.72);
  grad.addColorStop(0, `#${light.getHexString()}`);
  grad.addColorStop(0.65, `#${base.getHexString()}`);
  grad.addColorStop(1, `#${dark.getHexString()}`);
  g.fillStyle = grad;
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "rgba(255, 248, 240, 0.55)";
  g.lineWidth = 4;
  g.beginPath(); g.arc(64, 64, 38, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "rgba(255, 248, 240, 0.85)";
  g.font = 'italic 36px Georgia, serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("♥", 64, 67);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Woven French oatmeal linen backing texture with subtle botanical sprigs & vintage stationery touches. */
function makeLinenBoardTexture(accentHex: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const r = random(43);

  g.fillStyle = "#ece3d5";
  g.fillRect(0, 0, w, h);

  // Crisp woven linen crosshatch warp & weft
  for (let y = 0; y < h; y += 4) {
    g.fillStyle = y % 8 === 0 ? "rgba(176, 156, 130, 0.14)" : "rgba(255, 252, 246, 0.16)";
    g.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 4) {
    g.fillStyle = x % 8 === 0 ? "rgba(168, 148, 122, 0.12)" : "rgba(255, 252, 246, 0.12)";
    g.fillRect(x, 0, 2, h);
  }
  for (let k = 0; k < 1800; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(155, 132, 106, 0.10)" : "rgba(255, 255, 255, 0.14)";
    g.fillRect(r() * w, r() * h, 1 + r() * 4, 1);
  }

  // Delicate stitched golden-thread inner border
  g.strokeStyle = "rgba(188, 156, 102, 0.55)";
  g.lineWidth = 2;
  g.setLineDash([7, 6]);
  g.strokeRect(20, 20, w - 40, h - 40);
  g.setLineDash([]);

  // Subtle corner pressed botanical sprigs & vintage postmark rings
  const drawSprig = (cx: number, cy: number, flipX: number, flipY: number) => {
    g.save();
    g.translate(cx, cy);
    g.scale(flipX, flipY);
    g.strokeStyle = "rgba(106, 130, 102, 0.42)";
    g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(28, 18, 56, 54); g.stroke();
    g.fillStyle = "rgba(116, 142, 108, 0.34)";
    for (const [lx, ly, ang] of [[18, 14, -0.5], [30, 26, 0.9], [42, 38, -0.3], [50, 48, 0.8]]) {
      g.save(); g.translate(lx, ly); g.rotate(ang);
      g.beginPath(); g.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // Tiny accent blossom dot
    g.fillStyle = hexWithAlpha(accentHex, 0.45);
    g.beginPath(); g.arc(24, 24, 5, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  drawSprig(26, 26, 1, 1);
  drawSprig(w - 26, 26, -1, 1);
  drawSprig(26, h - 26, 1, -1);
  drawSprig(w - 26, h - 26, -1, -1);

  // Subtle vintage airmail circular postmark on top-right
  g.strokeStyle = "rgba(150, 130, 110, 0.22)";
  g.lineWidth = 1.6;
  g.beginPath(); g.arc(w - 78, 72, 26, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(w - 78, 72, 20, 0, Math.PI * 2); g.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Tiny sculpted 3D satin bow (two delicate loops + two soft trailing tails + center knot). */
function makeRibbonBow(
  keep: <T extends { dispose(): void }>(x: T) => T,
  material: THREE.Material,
  scale = 1,
) {
  const bow = new THREE.Group();
  const loopGeo = keep(new THREE.TorusGeometry(0.032 * scale, 0.0085 * scale, 8, 18));
  const left = new THREE.Mesh(loopGeo, material);
  left.position.set(-0.028 * scale, 0.006 * scale, 0);
  left.scale.set(1.2, 0.72, 0.55);
  left.rotation.z = 0.25;
  const right = new THREE.Mesh(loopGeo, material);
  right.position.set(0.028 * scale, 0.006 * scale, 0);
  right.scale.set(1.2, 0.72, 0.55);
  right.rotation.z = -0.25;
  const knot = new THREE.Mesh(keep(new THREE.SphereGeometry(0.015 * scale, 10, 8)), material);
  knot.scale.set(1.1, 0.9, 0.7);
  const tailGeo = keep(new THREE.BoxGeometry(0.016 * scale, 0.068 * scale, 0.004 * scale));
  const tailL = new THREE.Mesh(tailGeo, material);
  tailL.position.set(-0.022 * scale, -0.036 * scale, -0.002 * scale);
  tailL.rotation.z = -0.28;
  const tailR = new THREE.Mesh(tailGeo, material);
  tailR.position.set(0.022 * scale, -0.036 * scale, -0.002 * scale);
  tailR.rotation.z = 0.28;
  bow.add(left, right, knot, tailL, tailR);
  bow.traverse(m => { m.userData.noAO = true; });
  return bow;
}

/** One bough hang point for dangling Polaroid photos right from a towering 3D oak/sakura tree. */
export type TreeHangAnchor = { x: number; y: number; z: number; drop: number; yaw: number };

/**
 * `ground`: what stands in the scene and where its ground is (see surface.ts), so each tucked photo's stake is planted
 * in the ground clear of everything. Without it, stakes go straight down to the floor.
 */
export function createCollage(
  photos: ShownPhoto[],
  layout: CollageLayout,
  o: { seed?: number; narrow?: boolean; around?: FlowerOutline; slots?: PhotoSlot[]; treeAnchors?: TreeHangAnchor[]; ground?: GroundProbe; theme?: CollageTheme } = {},
): CollageScene {
  // Gifts made with the retired carousel show the halo in its place.
  if ((layout as string) === "carousel") layout = "halo";
  const rnd = random(o.seed ?? 7);
  const object = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  let alive = true;

  const theme: Required<CollageTheme> = {
    accent: o.theme?.accent ?? "#e07b97",
    ribbon: o.theme?.ribbon ?? o.theme?.accent ?? "#d87390",
    style: o.theme?.style ?? "realistic",
    night: Boolean(o.theme?.night),
  };

  /* ---------- Artisanal Keepsake Print Cards ---------- */
  const frameGeometry = keep(new THREE.BoxGeometry(CARD_W, CARD_H, THICK));
  const windowGeometry = keep(new THREE.PlaneGeometry(WINDOW, WINDOW));
  const backGeometry = keep(new THREE.PlaneGeometry(CARD_W * 0.96, CARD_H * 0.96));
  const captionGeometry = keep(new THREE.PlaneGeometry(WINDOW, 0.115));

  // Pre-bake 4 subtly numbered fine-art card paper textures so each card feels individually editioned.
  const paperMats = Array.from({ length: Math.min(4, Math.max(1, photos.length)) }, (_, v) => {
    const tex = keep(makeCardPaperTexture(theme, v));
    return keep(new THREE.MeshStandardMaterial({
      map: tex,
      color: "#ffffff",
      roughness: theme.style === "toon" ? 0.95 : 0.84,
      metalness: 0.04,
      envMapIntensity: 0.55,
      ...behind,
    }));
  });
  const backTexture = keep(makeCardBackTexture(theme));
  const backMaterial = keep(new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.88,
    envMapIntensity: 0.45,
  }));

  // A photo that can't be found (deleted from the sender's Drive) shows a soft card with a heart instead.
  const missing = keep(paint(256, (g, s) => {
    g.fillStyle = "#f6dfe6"; g.fillRect(0, 0, s, s);
    g.fillStyle = "#e9a7b9"; g.font = `${s * 0.34}px serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("♥", s / 2, s * 0.46);
    g.fillStyle = "#b9788b"; g.font = `${s * 0.075}px sans-serif`; g.fillText("photo unavailable", s / 2, s * 0.78);
  }));
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  let playTexture: THREE.Texture | null = null;
  const playBadge = () => (playTexture ??= keep(paint(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2); g.fillStyle = "rgba(14, 22, 44, 0.55)"; g.fill();
    g.lineWidth = s * 0.035; g.strokeStyle = "rgba(255, 255, 255, 0.92)"; g.stroke();
    g.beginPath(); g.moveTo(s * 0.41, s * 0.3); g.lineTo(s * 0.72, s * 0.5); g.lineTo(s * 0.41, s * 0.7); g.closePath();
    g.fillStyle = "#ffffff"; g.fill();
  })));
  const badgeGeometry = keep(new THREE.PlaneGeometry(WINDOW * 0.34, WINDOW * 0.34));

  const developStart = new THREE.Color("#f4e2e6");
  const fullWhite = new THREE.Color("#ffffff");

  /** Writes a caption in a hand-written style, shrinking it to fit, and again once the handwriting font has loaded. */
  const captionTexture = (text: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 108;
    const draw = () => {
      const g = canvas.getContext("2d")!;
      g.clearRect(0, 0, canvas.width, canvas.height);
      let size = 60;
      do { g.font = `500 ${size}px Caveat, "Segoe Print", "Bradley Hand", cursive`; size -= 3; } while (g.measureText(text).width > 472 && size > 24);
      g.fillStyle = "#3c3248"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
    };
    draw();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    document.fonts?.load?.('500 40px "Caveat"').then(() => { if (!alive) return; draw(); texture.needsUpdate = true; }).catch(() => {});
    return texture;
  };

  /** One keepsake print card: hung from its top edge, or held at its center. */
  const card = (photo: ShownPhoto, index: number, anchor: "top" | "center"): Card => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = anchor === "top" ? -CARD_H / 2 - 0.02 : 0;
    group.add(body);
    const frame = new THREE.Mesh(frameGeometry, paperMats[index % paperMats.length]);
    const material = keep(new THREE.MeshBasicMaterial({ color: "#ebd3da", toneMapped: false }));
    const picture = new THREE.Mesh(windowGeometry, material);
    picture.position.set(0, CARD_H / 2 - 0.04 - WINDOW / 2, THICK / 2 + LAYER.photo);
    // Keepsake postcard back when orbiting behind the bouquet
    const back = new THREE.Mesh(backGeometry, backMaterial);
    back.rotation.y = Math.PI;
    back.position.set(0, 0, -THICK / 2 - LAYER.photo);
    back.userData.noAO = true;
    body.add(frame, picture, back);

    const record: Card = {
      group, photo: material, loaded: false, hit: [],
      pos: new THREE.Vector3(), rot: new THREE.Euler(), scale: 1, delay: 0, hoverAmt: 0,
    };

    const show = (texture: THREE.Texture, ratio: number) => {
      if (ratio > 1) { texture.repeat.set(1 / ratio, 1); texture.offset.set((1 - 1 / ratio) / 2, 0); }
      else { texture.repeat.set(1, ratio); texture.offset.set(0, (1 - ratio) / 2); }
      material.map = texture;
      material.color.set("#ffffff");
      material.needsUpdate = true;
      record.loaded = true;
    };
    const load = (url: string, fallback?: string) => {
      const failed = () => { if (!alive) return; if (fallback) load(fallback); else show(keep(missing.clone()), 1); };
      try {
        loader.load(url, texture => {
          if (!alive) { texture.dispose(); return; }
          keep(texture);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 16;
          texture.generateMipmaps = true;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.needsUpdate = true;
          const image = texture.image as { width: number; height: number };
          show(texture, image.width / Math.max(1, image.height));
        }, undefined, failed);
      } catch { failed(); }
    };
    load(photo.url, photo.backup);
    if (photo.caption) {
      const text = keep(captionTexture(photo.caption));
      const label = new THREE.Mesh(captionGeometry, keep(new THREE.MeshBasicMaterial({ map: text, transparent: true, depthWrite: false })));
      label.position.set(0, -CARD_H / 2 + 0.088, THICK / 2 + LAYER.caption);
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
    record.hit = hits;
    object.add(group);
    return record;
  };

  /* ---------- Shared Boutique Materials ---------- */
  const walnut = keep(new THREE.MeshStandardMaterial({ color: "#5e412c", roughness: 0.68, envMapIntensity: 0.55 }));
  const brass = keep(new THREE.MeshStandardMaterial({ color: "#dfb973", roughness: 0.28, metalness: 0.78, envMapIntensity: 0.9 }));
  const pearl = keep(new THREE.MeshStandardMaterial({ color: "#fff8f0", roughness: 0.22, metalness: 0.12, envMapIntensity: 0.8 }));
  const ribbonMat = keep(new THREE.MeshStandardMaterial({ color: theme.ribbon, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.5 }));
  const sageLeaf = keep(new THREE.MeshStandardMaterial({ color: "#688966", roughness: 0.72, envMapIntensity: 0.45 }));
  const miniBloom = keep(new THREE.MeshStandardMaterial({ color: theme.accent, roughness: 0.48, envMapIntensity: 0.5 }));
  const shade = keep(softDisc("rgba(18,34,64,0.36)", "rgba(18,34,64,0)"));

  /** A soft shadow on the floor under something standing there. */
  const shadow = (w: number, d: number, x = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d)), keep(new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.012, z); mesh.userData.noAO = true;
    (mesh.material as THREE.Material).polygonOffset = true; (mesh.material as THREE.Material).polygonOffsetFactor = -2; (mesh.material as THREE.Material).polygonOffsetUnits = -2;
    object.add(mesh);
  };

  /** A refined tapered wooden dowel from a to b. */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const length = a.distanceTo(b);
    const mesh = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r * 1.12, length, 10)), walnut);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return mesh;
  };

  /** Soft floating golden-blush micro-sparkles (pure visual magic, zero solid collision). */
  const addSparkles = (points: THREE.Vector3[], size = 0.2, tint = "#ffe2a6") => {
    const pos = new Float32Array(points.length * 3);
    const col = new Float32Array(points.length * 3);
    const base = new THREE.Color(tint);
    points.forEach((p, k) => { pos.set([p.x, p.y, p.z], k * 3); col.set([base.r, base.g, base.b], k * 3); });
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const sprite = keep(softDisc("rgba(255,232,175,1)", "rgba(255,232,175,0)"));
    const pts = new THREE.Points(geo, keep(new THREE.PointsMaterial({
      map: sprite, size, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending,
    })));
    pts.userData.noAO = true;
    pts.frustumCulled = false;
    object.add(pts);
    const phases = points.map(() => rnd() * 6.28);
    return (t: number, time: number) => {
      const reveal = smoother(clamp01((t - 0.25) / 0.8));
      points.forEach((p, k) => {
        const tw = reveal * (0.45 + 0.55 * Math.sin(time * 2.1 + phases[k]));
        col.set([base.r * tw, base.g * tw, base.b * tw], k * 3);
        pos[k * 3 + 1] = p.y + Math.sin(time * 0.9 + phases[k]) * 0.03;
      });
      geo.attributes.color.needsUpdate = true;
      geo.attributes.position.needsUpdate = true;
    };
  };

  const n = photos.length;
  let cards: Card[] = [];
  let width = 2, height = 2;
  let move: (c: Card, i: number, a: number, time: number) => void = () => {};
  let animate: (t: number, time: number) => void = () => {};
  let hover: ((index: number | null) => void) | undefined;
  let frame: CollageScene["frame"];

  if (o.slots) {
    // Places chosen by the arrangement (e.g., photo bouquet): prints on slender brass picks with satin ribbon knots.
    const slots = o.slots;
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    let minX = Infinity, maxX = -Infinity, top = 0, front = -Infinity;
    for (let i = 0; i < n; i++) {
      const slot = slots[Math.min(i, slots.length - 1)];
      const c = card(photos[i], i, "center");
      c.pos.set(slot.x, slot.y, slot.z); c.rot.set(slot.lean ?? 0, slot.turn ?? 0, slot.tilt, "YXZ"); c.scale = slot.scale; c.delay = 0.15 + i * 0.08;
      if (slot.stick) {
        const length = slot.stick / slot.scale + 0.05, r = 0.0075 / slot.scale;
        const pickPivot = new THREE.Group();
        pickPivot.position.set(0, -CARD_H / 2 + 0.05, -THICK / 2 - 0.007);
        pickPivot.rotation.z = slot.stickAngle ?? 0;
        const pick = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r * 0.85, length, 8)), brass);
        pick.position.set(0, -length / 2, 0);
        pick.castShadow = true;
        pickPivot.add(pick);
        c.group.add(pickPivot);
      }
      const r = Math.hypot(CARD_W, CARD_H) * slot.scale / 2;
      minX = Math.min(minX, slot.x - r); maxX = Math.max(maxX, slot.x + r); top = Math.max(top, slot.y + r);
      front = Math.max(front, slot.z + 0.25);
      cards.push(c);
    }
    width = maxX - minX; height = top;
    if (Number.isFinite(minX)) frame = { top, minX, maxX, front };
    move = (c, i, arrived, time) => {
      const e = smoother(arrived);
      c.hoverAmt += ((hovered === i ? 1 : 0) - c.hoverAmt) * 0.18;
      const lift = c.hoverAmt;
      c.group.position.copy(c.pos);
      c.group.position.y -= (1 - e) * 0.5 - lift * 0.05;
      c.group.position.z += lift * 0.12;
      c.group.rotation.set(c.rot.x, c.rot.y, c.rot.z + Math.sin(time * 0.7 + i * 1.1) * 0.012 * arrived, "YXZ");
      const v = arrived <= 0 ? 0.0001 : c.scale * (0.85 + 0.15 * e) * (1 + lift * 0.07);
      c.group.scale.set(v, v, 1);
    };
  } else if (o.treeAnchors && o.treeAnchors.length) {
    // Hanging memory Polaroids tied with dark twine & wooden clothespins right onto the Hero Oak's real lower boughs!
    // Batched cords & clothespins (2 draw calls total!) + smooth wind pendulum sway + tap-to-open photo lightbox.
    const anchors = o.treeAnchors;
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    const sc = n <= 4 ? 0.94 : n <= 8 ? 0.82 : 0.70;

    const cordGeo = keep(new THREE.CylinderGeometry(0.005, 0.005, 1, 5));
    const cordMat = keep(new THREE.MeshStandardMaterial({ color: "#3d2e20", roughness: 0.92 }));
    const cordMesh = new THREE.InstancedMesh(cordGeo, cordMat, n);
    cordMesh.frustumCulled = false;
    cordMesh.userData.noAO = true;
    object.add(cordMesh);

    const pegGeo = keep(new THREE.BoxGeometry(0.032, 0.095, 0.032));
    const pegMesh = new THREE.InstancedMesh(pegGeo, walnut, n);
    pegMesh.frustumCulled = false;
    pegMesh.userData.noAO = true;
    object.add(pegMesh);

    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
    let minX = Infinity, maxX = -Infinity, top = 0, front = -Infinity;
    const phases: number[] = [];

    for (let i = 0; i < n; i++) {
      const anc = anchors[Math.min(i, anchors.length - 1)];
      const c = card(photos[i], i, "top");
      c.pos.set(anc.x, anc.y - anc.drop, anc.z);
      c.rot.set(0, anc.yaw, (rnd() - 0.5) * 0.06, "YXZ");
      c.scale = sc;
      c.delay = 0.16 + i * 0.075;
      phases.push(rnd() * Math.PI * 2);
      const halfW = (CARD_W * sc) / 2;
      minX = Math.min(minX, anc.x - halfW);
      maxX = Math.max(maxX, anc.x + halfW);
      top = Math.max(top, anc.y + 0.15);
      front = Math.max(front, anc.z + 0.3);
      cards.push(c);
    }
    width = maxX - minX;
    height = top;
    if (Number.isFinite(minX)) frame = { top, minX, maxX, front };

    move = (c, i, arrived, time) => {
      const e = smoother(arrived);
      const anc = anchors[Math.min(i, anchors.length - 1)];
      c.hoverAmt += ((hovered === i ? 1 : 0) - c.hoverAmt) * 0.18;
      const lift = c.hoverAmt;
      const ph = phases[i];
      const swZ = Math.sin(time * 1.15 + ph) * 0.055 * arrived;
      const swX = Math.cos(time * 0.88 + ph * 1.2) * 0.032 * arrived;
      const curDrop = anc.drop * (0.35 + 0.65 * e);
      const bx = anc.x + Math.sin(swZ) * curDrop;
      const by = anc.y - Math.cos(swZ) * curDrop;
      const bz = anc.z + Math.sin(swX) * curDrop;

      p4.set((anc.x + bx) * 0.5, (anc.y + by) * 0.5, (anc.z + bz) * 0.5);
      q4.setFromEuler(e4.set(swX, 0, -swZ));
      s4.set(1, Math.max(0.001, curDrop * (arrived > 0 ? 1 : 0.001)), 1);
      cordMesh.setMatrixAt(i, m4.compose(p4, q4, s4));

      p4.set(bx, by + 0.015, bz + lift * 0.14);
      q4.setFromEuler(e4.set(swX, anc.yaw, c.rot.z + swZ, "YXZ"));
      s4.setScalar(arrived <= 0 ? 0.0001 : sc * (0.4 + 0.6 * easeOutBack(arrived)));
      pegMesh.setMatrixAt(i, m4.compose(p4, q4, s4));

      c.group.position.set(bx, by, bz + lift * 0.16);
      c.group.rotation.set(swX * 0.7, anc.yaw, c.rot.z + swZ * 1.15, "YXZ");
      const v = arrived <= 0 ? 0.0001 : c.scale * (0.35 + 0.65 * easeOutBack(arrived)) * (1 + lift * 0.12);
      c.group.scale.set(v, v, 1);

      if (i === n - 1) {
        cordMesh.instanceMatrix.needsUpdate = true;
        pegMesh.instanceMatrix.needsUpdate = true;
      }
    };
  } else if (layout === "lanterns") {
    // Phase 3: New Year Memories Photo Lanterns — warm glowing 3D gilded rice-paper wish lanterns cradling each
    // keepsake photo, drifting gracefully in a wide luminous semicircle around & behind the flowers!
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    const a = o.around ?? { top: 2.2, left: -1.1, right: 1.1, front: 0.7 };
    const half = Math.max(-a.left, a.right, 0.95);
    const top = Math.max(a.top, 1.85);
    const sc = o.narrow
      ? (n <= 2 ? 0.82 : n <= 4 ? 0.72 : n <= 8 ? 0.62 : 0.54)
      : (n <= 2 ? 0.94 : n <= 4 ? 0.84 : n <= 8 ? 0.74 : 0.64);

    // Translucent warm amber rice-paper lantern housing + golden flame + silk tassel shared geometries
    const lanternW = CARD_W * 1.24, lanternH = CARD_H * 1.22, lanternD = 0.28;
    const hoodGeo = keep(new THREE.BoxGeometry(lanternW, lanternH, lanternD));
    const hoodMat = keep(new THREE.MeshStandardMaterial({
      color: "#ffb95a",
      emissive: new THREE.Color("#ff8a24"),
      emissiveIntensity: theme.night ? 1.18 : 0.65,
      roughness: 0.68,
      metalness: 0.04,
      transparent: true,
      opacity: 0.9,
    }));
    const capGeo = keep(new THREE.BoxGeometry(lanternW * 1.08, 0.055, lanternD * 1.08));
    const flameGeo = keep(new THREE.SphereGeometry(0.08, 12, 10));
    const flameMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.52, 0.95), toneMapped: false }));
    const tasselCordGeo = keep(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6));
    const tasselKnotGeo = keep(new THREE.SphereGeometry(0.026, 10, 8));
    const tasselFringeGeo = keep(new THREE.ConeGeometry(0.036, 0.14, 10));
    const tasselMat = keep(new THREE.MeshStandardMaterial({ color: "#e8b44c", emissive: "#5c3808", emissiveIntensity: 0.25, roughness: 0.45, metalness: 0.45 }));

    const arcRadius = Math.max(half + CARD_W * sc * 0.95, o.narrow ? 1.45 : 1.95);
    const tierCount = n <= 5 ? 1 : 2;
    let minX = -half, maxX = half, maxTop = top, maxFront = a.front;

    for (let i = 0; i < n; i++) {
      const tier = tierCount === 1 ? 0 : (i % 2);
      const inTier = tierCount === 1 ? n : Math.ceil((n - tier) / 2);
      const idxInTier = tierCount === 1 ? i : Math.floor(i / 2);
      const u = inTier === 1 ? 0 : (idxInTier / (inTier - 1)) * 2 - 1; // -1..+1 across semicircle

      // Wide balanced crescent arching cleanly ABOVE & around the flowers (outer lanterns flank left/right, inner lanterns float high above the bouquet crown!)
      const angle = u * (o.narrow ? 1.06 : 1.18);
      const rNow = arcRadius + tier * (CARD_W * sc * 0.55);
      const lx = Math.sin(angle) * rNow;
      const lz = -Math.cos(angle) * rNow * 0.42 - 0.16 - tier * 0.34;
      const centerLift = Math.pow(Math.max(0, Math.cos(angle * 0.95)), 1.3);
      const ly = top * (0.52 + 0.62 * centerLift) + tier * (CARD_H * sc * 1.05) + 0.28;

      const c = card(photos[i], i, "center");
      c.pos.set(lx, ly, lz);
      c.rot.set(0, -angle * 0.38, (rnd() - 0.5) * 0.05);
      c.scale = sc;
      c.delay = 0.16 + i * 0.09;

      // Wrap the keepsake photo cleanly inside its warm glowing 3D Wish Lantern body (card sits flush on the front face!)
      const body = new THREE.Mesh(hoodGeo, hoodMat);
      body.position.set(0, 0, -lanternD * 0.5 - THICK * 0.55);
      body.userData.noAO = true;
      const topCap = new THREE.Mesh(capGeo, walnut);
      topCap.position.set(0, lanternH * 0.5 + 0.02, -lanternD * 0.5);
      const topTrim = new THREE.Mesh(keep(new THREE.BoxGeometry(lanternW * 1.02, 0.02, lanternD * 1.04)), brass);
      topTrim.position.set(0, lanternH * 0.5 - 0.015, -lanternD * 0.5);
      const botCap = new THREE.Mesh(capGeo, walnut);
      botCap.position.set(0, -lanternH * 0.5 - 0.02, -lanternD * 0.5);
      const botTrim = new THREE.Mesh(keep(new THREE.BoxGeometry(lanternW * 1.02, 0.02, lanternD * 1.04)), brass);
      botTrim.position.set(0, -lanternH * 0.5 + 0.015, -lanternD * 0.5);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(0, -lanternH * 0.34, -lanternD * 0.45);
      flame.userData.noAO = true;
      // Golden silk wish tassel hanging softly below the lantern
      const tassel = new THREE.Group();
      tassel.position.set(0, -lanternH * 0.5 - 0.05, -lanternD * 0.45);
      const cord = new THREE.Mesh(tasselCordGeo, tasselMat);
      cord.position.y = -0.12;
      const knot = new THREE.Mesh(tasselKnotGeo, brass);
      knot.position.y = -0.22;
      const fringe = new THREE.Mesh(tasselFringeGeo, tasselMat);
      fringe.position.y = -0.31;
      tassel.add(cord, knot, fringe);

      c.group.add(body, topCap, topTrim, botCap, botTrim, flame, tassel);
      c.extra = [tassel];
      cards.push(c);

      const hw = lanternW * sc * 0.62, hh = lanternH * sc * 0.68;
      minX = Math.min(minX, lx - hw);
      maxX = Math.max(maxX, lx + hw);
      maxTop = Math.max(maxTop, ly + hh);
      maxFront = Math.max(maxFront, lz + 0.35);
    }
    width = maxX - minX;
    height = maxTop;
    frame = { top: maxTop, minX, maxX, front: maxFront };
    move = (c, i, arrived, time) => {
      const e = smoother(arrived);
      c.hoverAmt += ((hovered === i ? 1 : 0) - c.hoverAmt) * 0.16;
      const lift = c.hoverAmt;
      const bob = Math.sin(time * 0.95 + i * 1.45) * 0.085;
      const sway = Math.cos(time * 0.65 + i * 1.1) * 0.055;
      c.group.position.set(
        c.pos.x + sway * arrived,
        c.pos.y - (1 - e) * 0.95 + bob * arrived + lift * 0.08,
        c.pos.z + lift * 0.18,
      );
      c.group.rotation.set(
        Math.sin(time * 0.7 + i) * 0.03 * arrived,
        c.rot.y + Math.sin(time * 0.55 + i * 1.7) * 0.05 * arrived,
        c.rot.z + Math.cos(time * 0.8 + i) * 0.03 * arrived,
      );
      if (c.extra?.[0]) {
        c.extra[0].rotation.z = Math.sin(time * 1.4 + i * 1.3) * 0.09;
      }
      const v = arrived <= 0 ? 0.0001 : c.scale * (0.45 + 0.55 * easeOutBack(e)) * (1 + lift * 0.08);
      c.group.scale.set(v, v, v);
    };
  } else if (layout === "lights") {
    // Curved Botanical Brass Arch with warm glowing fairy lights, eucalyptus leaf sprigs & brushed-brass gallery clips.
    // Adaptive columns & card scale based on photo count so zero prints ever collide or feel cramped.
    const perRow = n <= 3 ? n : n <= 6 ? 3 : n <= 8 ? 4 : Math.min(5, Math.ceil(n / 3));
    const cs = n === 1 ? 1.38 : n === 2 ? 1.18 : n === 3 ? 1.04 : n <= 6 ? 0.92 : n <= 10 ? 0.80 : 0.70;
    const rows = Math.ceil(n / perRow), slot = CARD_W * cs * 1.24, rowH = CARD_H * cs * 1.28;
    const span = Math.max(1.35, perRow * slot + 0.44);
    const archH = rows * rowH + 0.56;
    width = span + 0.34;
    height = archH + 0.2;
    const sag = 0.13;
    const wire = keep(new THREE.MeshStandardMaterial({ color: "#8c7248", roughness: 0.42, metalness: 0.65 }));
    const bulbAt: THREE.Vector3[] = [];
    const clipBodyGeo = keep(new THREE.CylinderGeometry(0.018, 0.018, 0.055, 10));
    const clipRingGeo = keep(new THREE.TorusGeometry(0.022, 0.005, 8, 16));

    // Catenary brass fairy-light wires & prints hanging from brushed-brass clips + petite ribbon knots
    for (let r = 0; r < rows; r++) {
      const y0 = rows * rowH + 0.24 - r * rowH;
      const along = (x: number) => y0 - sag * (1 - Math.pow((2 * x) / span, 2));
      const points = Array.from({ length: 33 }, (_, k) => { const x = -span / 2 + (span * k) / 32; return new THREE.Vector3(x, along(x), -0.02); });
      object.add(new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 64, 0.006, 6)), wire));
      const inRow = Math.min(perRow, n - r * perRow);
      const pegs = Array.from({ length: inRow }, (_, k) => (k - (inRow - 1) / 2) * slot);
      for (let x = -span / 2 + 0.15; x < span / 2 - 0.11; x += 0.20) {
        if (pegs.every(px => Math.abs(px - x) > 0.075 * cs)) bulbAt.push(new THREE.Vector3(x, along(x) - 0.006, -0.055));
      }
      for (let k = 0; k < inRow; k++) {
        const i = r * perRow + k, x = (k - (inRow - 1) / 2) * slot;
        const c = card(photos[i], i, "top");
        c.pos.set(x, along(x) - 0.01, 0.048 * cs + 0.006 * (k % 2));
        c.rot.set(0, 0, (rnd() - 0.5) * 0.11);
        c.scale = cs;
        c.delay = i * 0.08;
        // Sleek brushed-brass gallery binder clip + tiny ribbon knot
        const clip = new THREE.Mesh(clipBodyGeo, brass);
        clip.rotation.z = Math.PI / 2;
        clip.position.set(0, -0.018, -0.015);
        const ring = new THREE.Mesh(clipRingGeo, brass);
        ring.position.set(0, 0.006, -0.018);
        const knot = makeRibbonBow(keep, ribbonMat, 0.58);
        knot.position.set(0, -0.018, 0.012);
        c.group.add(clip, ring, knot);
        cards.push(c);
      }
    }

    // Sweeping Curved Brushed-Brass Botanical Arch framing the entire display (cleanly behind at z = -0.14)
    const archHalf = span / 2 + 0.09;
    const shoulderY = rows * rowH + 0.24;
    const archPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) archPts.push(new THREE.Vector3(-archHalf, (k / 10) * shoulderY, -0.14));
    for (let k = 1; k < 24; k++) {
      const ang = Math.PI - (k / 24) * Math.PI;
      archPts.push(new THREE.Vector3(Math.cos(ang) * archHalf, shoulderY + Math.sin(ang) * 0.44, -0.14));
    }
    for (let k = 10; k >= 0; k--) archPts.push(new THREE.Vector3(archHalf, (k / 10) * shoulderY, -0.14));
    const archCurve = new THREE.CatmullRomCurve3(archPts);
    object.add(new THREE.Mesh(keep(new THREE.TubeGeometry(archCurve, 96, 0.022, 10)), brass));

    // Sleek brass base plinth feet under each leg
    const footGeo = keep(new THREE.CylinderGeometry(0.08, 0.095, 0.028, 16));
    for (const sx of [-archHalf, archHalf]) {
      const foot = new THREE.Mesh(footGeo, brass);
      foot.position.set(sx, 0.014, -0.14);
      object.add(foot);
    }

    // Botanical eucalyptus leaf sprigs entwined along the curved top & sides of the brass arch (InstancedMesh)
    const leafGeo = keep(new THREE.SphereGeometry(0.042, 8, 6));
    leafGeo.scale(1.45, 0.65, 0.22);
    const leafCount = 34;
    const leaves = new THREE.InstancedMesh(leafGeo, sageLeaf, leafCount);
    const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), ls = new THREE.Vector3(), lp = new THREE.Vector3();
    for (let k = 0; k < leafCount; k++) {
      const u = 0.08 + (k / (leafCount - 1)) * 0.84;
      const pt = archCurve.getPoint(u);
      const tan = archCurve.getTangent(u);
      const side = k % 2 === 0 ? 1 : -1;
      lp.copy(pt).add(new THREE.Vector3(tan.y * side * 0.042, -tan.x * side * 0.042, 0.012));
      lq.setFromEuler(new THREE.Euler(0.25 * side, 0.35 * side, Math.atan2(tan.y, tan.x) + side * 0.65));
      const sc = 0.85 + rnd() * 0.45;
      ls.set(sc, sc, sc);
      lm.compose(lp, lq, ls);
      leaves.setMatrixAt(k, lm);
    }
    leaves.userData.noAO = true;
    object.add(leaves);

    // Extra glowing fairy bulbs woven along the crown of the brass arch
    for (let k = 0; k < 11; k++) {
      const u = 0.28 + (k / 10) * 0.44;
      const pt = archCurve.getPoint(u);
      bulbAt.push(new THREE.Vector3(pt.x, pt.y - 0.03, -0.11));
    }

    shadow(span * 1.18, 0.95);
    const bulbs = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.024, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })), bulbAt.length);
    const glowPositions = new Float32Array(bulbAt.length * 3), glowColors = new Float32Array(bulbAt.length * 3);
    const glowGeometry = keep(new THREE.BufferGeometry());
    glowGeometry.setAttribute("position", new THREE.BufferAttribute(glowPositions, 3));
    glowGeometry.setAttribute("color", new THREE.BufferAttribute(glowColors, 3));
    const glowSprite = keep(softDisc("rgba(255,220,150,1)", "rgba(255,220,150,0)"));
    const glow = new THREE.Points(glowGeometry, keep(new THREE.PointsMaterial({ map: glowSprite, size: 0.32, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending })));
    const m = new THREE.Matrix4(), warm = new THREE.Color("#ffd98a"), dim = new THREE.Color("#7d6a50"), tint = new THREE.Color();
    bulbAt.forEach((p, k) => { m.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(k, m); glowPositions.set([p.x, p.y, p.z + 0.015], k * 3); });
    bulbs.userData.noAO = glow.userData.noAO = true;
    glow.frustumCulled = false;
    object.add(bulbs, glow);
    const phases = bulbAt.map(() => rnd() * 6);
    animate = (t, time) => {
      bulbAt.forEach((p, k) => {
        const on = smoother((t - 0.12 - (k / bulbAt.length) * 0.85) / 0.35);
        const twinkle = 0.78 + 0.22 * Math.sin(time * 2.1 + phases[k]);
        tint.copy(dim).lerp(warm, on);
        bulbs.setColorAt(k, tint.clone().multiplyScalar(0.7 + 0.65 * on));
        glowColors.set([on * twinkle, on * twinkle * 0.88, on * twinkle * 0.64], k * 3);
      });
      if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
      glowGeometry.attributes.color.needsUpdate = true;
    };
    move = (c, i, a, time) => {
      c.group.position.copy(c.pos).add(new THREE.Vector3(0, (1 - smoother(a)) * 0.5, 0));
      c.group.rotation.set(c.rot.x, Math.sin(time * 0.6 + i) * 0.05 * a, c.rot.z + Math.sin(time * 0.9 + i * 1.7) * 0.04 * a + (1 - a) * 0.35);
      const v = Math.max(0.0001, c.scale * easeOutBack(a));
      c.group.scale.set(v, v, 1);
    };
  } else if (layout === "heart") {
    // Champagne-Gold Filigree Floral Heart Wreath with sculpted miniature rosebuds, satin crown bow & wax-seal keepsakes.
    // Adaptive scale & generous non-overlapping spacing for every photo count (1..24) so faces are never covered!
    const scale =
      n === 1 ? 1.44
      : n === 2 ? 1.12
      : n === 3 ? 1.00
      : n === 4 ? 0.94
      : n <= 6 ? 0.86
      : n <= 9 ? 0.76
      : n <= 14 ? 0.66
      : 0.56;
    const cardDiag = Math.hypot(CARD_W, CARD_H) * scale;
    const spacing = cardDiag * (n <= 6 ? 1.0 : 1.04);
    const samples = Array.from({ length: 401 }, (_, k) => heartPoint((k / 400) * Math.PI * 2));
    const lengths = [0];
    for (let k = 1; k < samples.length; k++) lengths.push(lengths[k - 1] + samples[k].distanceTo(samples[k - 1]));
    const perimeter = lengths.at(-1)!;
    const size =
      n === 1 ? 0.92 * scale
      : n === 2 ? 1.18 * scale
      : n === 3 ? 1.26 * scale
      : Math.max(0.76 + 0.44 * scale, (n * spacing) / perimeter);
    const at = (d: number) => {
      const wrapped = ((d % perimeter) + perimeter) % perimeter;
      const k = Math.max(1, lengths.findIndex(l => l >= wrapped));
      const f = (wrapped - lengths[k - 1]) / Math.max(1e-6, lengths[k] - lengths[k - 1]);
      return samples[k - 1].clone().lerp(samples[k], f);
    };
    const lift = 0.18 + CARD_H * scale / 2 + 1.0625 * size;
    width = 2 * size + CARD_W * scale + 0.28;
    height = lift + 0.86 * size + CARD_H * scale / 2 + 0.16;
    const center = new THREE.Vector3(0, lift - 0.12 * size, -0.16);

    const waxTex = keep(makeWaxSealTexture(theme.accent));
    const waxMat = keep(new THREE.MeshBasicMaterial({ map: waxTex, transparent: true, depthWrite: false }));
    const waxGeo = keep(new THREE.PlaneGeometry(0.095, 0.095));

    for (let i = 0; i < n; i++) {
      const c = card(photos[i], i, "center");
      if (n === 1) {
        c.pos.set(0, lift - 0.06 * size, 0.02);
        c.rot.set(0, 0, 0);
      } else if (n === 2) {
        const side = i === 0 ? -1 : 1;
        c.pos.set(side * (CARD_W * scale * 0.58), lift + 0.04 * size, 0.02 + i * 0.01);
        c.rot.set(0, 0, -side * 0.06);
      } else if (n === 3) {
        const pts3: [number, number, number][] = [
          [-CARD_W * scale * 0.62, lift + 0.26 * size, 0.07],
          [CARD_W * scale * 0.62, lift + 0.26 * size, -0.07],
          [0, lift - 0.44 * size, 0],
        ];
        const [px, py, tilt] = pts3[i];
        c.pos.set(px, py, 0.02 + (i % 2) * 0.012);
        c.rot.set(0, 0, tilt);
      } else {
        // Symmetric sampling around the heart outline starting at the upper-right lobe so left & right mirror cleanly!
        const p = at(((i + 0.5) / n) * perimeter);
        c.pos.set(p.x * size, lift + p.y * size, 0.02 + (i % 2) * 0.018);
        c.rot.set(0, 0, THREE.MathUtils.clamp(-p.x * 0.09, -0.09, 0.09));
      }
      c.scale = scale;
      c.delay = 0.22 + i * 0.065;
      // Petite wax seal accent on alternating top corners
      const seal = new THREE.Mesh(waxGeo, waxMat);
      seal.position.set(i % 2 === 0 ? -CARD_W * 0.36 : CARD_W * 0.36, CARD_H * 0.42, THICK / 2 + LAYER.tape);
      seal.userData.noAO = true;
      c.group.add(seal);
      cards.push(c);
    }
    // Guarantee zero 3D intersection even for odd photo counts near the heart cleft.
    const reachOf = Math.hypot(CARD_W, CARD_H) * scale * 1.06;
    cards.forEach((c, i) => {
      const taken = new Set(
        cards
          .slice(0, i)
          .filter(o => Math.hypot(o.pos.x - c.pos.x, o.pos.y - c.pos.y) < reachOf)
          .map(o => Math.round((o.pos.z - 0.02) / 0.025)),
      );
      let layer = 0;
      while (taken.has(layer)) layer++;
      c.pos.z = 0.02 + layer * 0.025;
    });

    // Double-strand champagne-gold filigree heart wreath clearly visible right behind the cards (z = -0.09)
    const wreath = new THREE.Group();
    wreath.position.set(0, lift, -0.09);
    object.add(wreath);
    const makeHeartLoop = (mul: number, zOff: number, radius: number) => {
      const pts = Array.from({ length: 84 }, (_, k) => {
        const pt = heartPoint((k / 84) * Math.PI * 2);
        return new THREE.Vector3(pt.x * size * mul, pt.y * size * mul, zOff);
      });
      return new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, radius, 8, true)), brass);
    };
    wreath.add(makeHeartLoop(1.08, 0, 0.022), makeHeartLoop(0.94, -0.02, 0.013));

    // Miniature sculpted rosebuds, gold pearls & eucalyptus leaves tucked around the filigree wreath (InstancedMesh)
    const budCount = 18;
    const budGeo = keep(new THREE.DodecahedronGeometry(0.052, 1));
    const leafGeo = keep(new THREE.SphereGeometry(0.045, 8, 6));
    leafGeo.scale(1.5, 0.6, 0.25);
    const pearlGeo = keep(new THREE.SphereGeometry(0.022, 8, 8));
    const buds = new THREE.InstancedMesh(budGeo, miniBloom, budCount);
    const wLeaves = new THREE.InstancedMesh(leafGeo, sageLeaf, budCount * 2);
    const pearls = new THREE.InstancedMesh(pearlGeo, pearl, budCount);
    const wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), ws = new THREE.Vector3(), wp = new THREE.Vector3();
    for (let k = 0; k < budCount; k++) {
      const p = at((k / budCount) * perimeter);
      const bx = p.x * size * 1.09, by = p.y * size * 1.09;
      wp.set(bx, by, 0.015);
      wq.setFromEuler(new THREE.Euler(rnd(), rnd(), rnd()));
      const bs = 0.8 + rnd() * 0.45;
      ws.set(bs, bs, bs * 0.75);
      wm.compose(wp, wq, ws);
      buds.setMatrixAt(k, wm);

      // Pair of flanking sage leaves
      for (let side = 0; side < 2; side++) {
        const ang = Math.atan2(by, bx) + (side === 0 ? 0.55 : -0.55);
        wp.set(bx + Math.cos(ang) * 0.055, by + Math.sin(ang) * 0.055, -0.008);
        wq.setFromEuler(new THREE.Euler(0, 0, ang));
        ws.set(1, 1, 1);
        wm.compose(wp, wq, ws);
        wLeaves.setMatrixAt(k * 2 + side, wm);
      }

      // Gold/ivory pearl accents along inner filigree strand
      const p2 = at(((k + 0.5) / budCount) * perimeter);
      wp.set(p2.x * size * 0.92, p2.y * size * 0.92, 0.0);
      wq.identity(); ws.set(1, 1, 1);
      wm.compose(wp, wq, ws);
      pearls.setMatrixAt(k, wm);
    }
    buds.userData.noAO = wLeaves.userData.noAO = pearls.userData.noAO = true;
    wreath.add(buds, wLeaves, pearls);

    // Sculpted satin bow crowning the top dip of the filigree wreath (safely aligned with the wreath)
    const crownBow = makeRibbonBow(keep, ribbonMat, 2.0);
    crownBow.position.set(0, lift + 0.36 * size, -0.06);
    object.add(crownBow);

    // Warm floating micro-sparkles orbiting the wreath
    const spPts = Array.from({ length: 18 }, (_, k) => {
      const p = at(((k + 0.25) / 18) * perimeter);
      const rad = 1.15 + rnd() * 0.22;
      return new THREE.Vector3(p.x * size * rad, lift + p.y * size * rad, -0.18 + (rnd() - 0.5) * 0.14);
    });
    const tickSparkles = addSparkles(spPts, 0.22, "#ffe6b8");

    shadow(size * 1.5, 0.78);
    animate = (t, time) => {
      const a = easeOutBack(clamp01(t / 0.65));
      const pulse = 1 + 0.018 * Math.sin(time * 1.8);
      wreath.scale.setScalar(Math.max(0.0001, a * pulse));
      crownBow.scale.setScalar(Math.max(0.0001, easeOutBack(clamp01((t - 0.25) / 0.5))));
      tickSparkles(t, time);
    };
    move = (c, i, a, time) => {
      const s = smoother(a);
      c.group.position.lerpVectors(center, c.pos, s).setY(THREE.MathUtils.lerp(center.y, c.pos.y, s) + Math.sin(time * 1.0 + i * 0.7) * 0.016 * a);
      c.group.rotation.set(0, (1 - s) * Math.PI * 0.75, c.rot.z * s);
      const v = a <= 0 ? 0.0001 : c.scale * (0.28 + 0.72 * easeOutBack(a));
      c.group.scale.set(v, v, 1);
    };
  } else if (layout === "halo" || layout === "tucked") {
    // Around the flowers:
    //  · halo: floating gallery prints framed by a luminous spun-gold filigree crescent arch & twinkling starlight.
    //  · tucked: bespoke florist picks on slim brass stems with ornate scalloped clasps, pearl beads & satin ribbon bows.
    const a = o.around ?? { top: 2.2, left: -1.1, right: 1.1, front: 0.6 };
    const wide = Boolean(a.wide);
    const half = wide ? Math.min(Math.max(-a.left, a.right, 0.55), 1.15) : Math.max(-a.left, a.right, 0.55);
    const top = Math.max(a.top, 0.8);
    let reach = { minX: Infinity, maxX: -Infinity, top: 0, front: a.front };
    const mark = (c: Card, w: number, h: number) => {
      const r = Math.hypot(w, h) / 2;
      reach = {
        minX: Math.min(reach.minX, c.pos.x - r),
        maxX: Math.max(reach.maxX, c.pos.x + r),
        top: Math.max(reach.top, c.pos.y + r),
        front: Math.max(reach.front, c.pos.z + 0.35),
      };
    };
    let hovered: number | null = null;
    hover = (index: number | null) => { hovered = index; };
    const size = (c: Card, v: number) => c.group.scale.set(v, v, 1);

    if (layout === "halo") {
      // Grounded Botanical Brass Moon-Gate Arch: twin sweeping champagne-gold concentric hoops anchored on sculpted
      // brass plinth bases on the floor, entwined with sage eucalyptus garlands & miniature rosebuds, with every
      // keepsake print suspended gracefully from slender gold chains, eyelets & satin ribbon bows!
      const cy = wide ? Math.min(top * 0.50, 1.12) : Math.max(top * (o.narrow ? 0.58 : 0.55), 1.02);
      const from = o.narrow ? 0.38 : wide ? 0.14 : -0.14, to = Math.PI - from;
      const frontZ = wide ? Math.min(Math.max(a.front * 0.42 + 0.36, 0.54), 1.24) : -0.18;
      const arch = (rx: number, ry: number) => {
        const pts = Array.from({ length: 161 }, (_, k) => { const t = from + ((to - from) * k) / 160; return new THREE.Vector2(Math.cos(t) * rx, Math.sin(t) * ry); });
        const lengths = [0];
        for (let k = 1; k < pts.length; k++) lengths.push(lengths[k - 1] + pts[k].distanceTo(pts[k - 1]));
        return { pts, lengths, length: lengths.at(-1)!, rx, ry };
      };
      const maxCardScale = wide
        ? THREE.MathUtils.clamp(top * 0.36, 0.48, 0.64)
        : THREE.MathUtils.clamp(top * 0.42, 0.56, 0.78);
      const singleArchWanted = n <= 6;
      let s = o.narrow ? Math.min(0.68, maxCardScale) : maxCardScale;
      let rings: ReturnType<typeof arch>[] = [], counts: number[] = [];
      for (; ; s -= 0.03) {
        const cw = CARD_W * s, ch = CARD_H * s;
        rings = [wide
          ? arch(Math.max(half * 0.90, 1.02) + cw * 0.50, Math.min(Math.max(top - cy, 0.58), 0.98) + ch * 0.24)
          : o.narrow
            ? arch(half * 0.78 + cw * 0.50 + 0.10, Math.max(top - cy, 0.56) + ch * 0.58)
            : arch(half + cw * 0.52 + 0.16, Math.max(top - cy, 0.58) + ch * 0.32)];
        for (let k = 1; k < 4; k++) rings.push(arch(rings[0].rx + k * ch * 1.32, rings[0].ry + k * ch * 1.32));
        const caps = rings.map(r => Math.max(1, Math.floor(r.length / (Math.max(cw, ch) * 1.16 + 0.06))));
        if (singleArchWanted) {
          if (caps[0] >= n || s <= 0.32) { counts = [n]; break; }
          continue;
        }
        counts = []; let left = n;
        for (const cap of caps) { const take = Math.min(cap, left); if (take) counts.push(take); left -= take; }
        if (!left || s <= 0.3) { if (left) counts[counts.length - 1] += left; break; }
      }
      const cw = CARD_W * s, ch = CARD_H * s;
      const heart = new THREE.Vector3(0, cy, wide ? frontZ - 0.14 : -0.18);

      // Grounded Twin-Ring Botanical Moon-Gate Arch safely behind all hanging prints (zero OBB collision!)
      const deepestZ = wide ? frontZ - 0.22 : frontZ - (Math.max(1, counts.length) - 1) * 0.14 - 0.22;
      const outerRing = rings[Math.min(counts.length - 1, rings.length - 1)];
      const gateRx = outerRing.rx + cw * 0.54;
      const gateRy = outerRing.ry + ch * 0.72;
      const innerRx = gateRx * 0.92;
      const innerRy = gateRy * 0.92;
      const innerCrownY = (x: number) => {
        const u = Math.min(0.96, Math.abs(x) / Math.max(0.2, innerRx));
        return cy + innerRy * Math.sqrt(Math.max(0.02, 1 - u * u));
      };

      const eyeletGeo = keep(new THREE.TorusGeometry(0.028, 0.006, 8, 16));
      const chainGeo = keep(new THREE.CylinderGeometry(0.004, 0.004, 1, 6));
      const hookGeo = keep(new THREE.SphereGeometry(0.015, 8, 8));

      let i = 0;
      counts.forEach((count, ring) => {
        const r = rings[ring];
        for (let k = 0; k < count; k++, i++) {
          // For 2 photos, place them symmetrically on the graceful left & right moon-gate shoulders framing the flowers!
          const frac = count === 2 ? (k === 0 ? 0.24 : 0.76) : (k + 0.5) / count;
          const d = frac * r.length;
          const at = Math.max(1, r.lengths.findIndex(l => l >= d));
          const f = (d - r.lengths[at - 1]) / Math.max(1e-6, r.lengths[at] - r.lengths[at - 1]);
          const p = r.pts[at - 1].clone().lerp(r.pts[at], f);
          let angle = Math.atan2(p.y / r.ry, p.x / r.rx);
          if (angle < -Math.PI / 2) angle += Math.PI * 2;
          const c = card(photos[i], i, "center");
          const py = Math.max(ch * 0.55 + 0.08, cy + p.y);
          const pz = wide ? frontZ + ring * 0.12 - (k % 2) * 0.025 : frontZ - ring * 0.14 - (k % 2) * 0.03;
          c.pos.set(p.x, py, pz);
          c.rot.set(0, 0, (angle - Math.PI / 2) * (wide ? 0.07 : 0.09));
          c.scale = s; c.delay = 0.15 + i * 0.06;

          // Brushed-brass top eyelet + petite satin ribbon bow + slender gold chain terminating cleanly on the inner brass hoop!
          const eyelet = new THREE.Mesh(eyeletGeo, brass);
          eyelet.position.set(0, CARD_H / 2 + 0.016, -0.002);
          eyelet.userData.noAO = true;
          const bow = makeRibbonBow(keep, ribbonMat, 0.72);
          bow.position.set(0, CARD_H / 2 - 0.004, THICK / 2 + 0.008);
          c.group.add(eyelet, bow);

          const topWorldY = py + (CARD_H * s) / 2;
          const hoopY = innerCrownY(p.x);
          const cordWorld = THREE.MathUtils.clamp(hoopY - topWorldY - 0.014, 0.035, 0.85);
          const cordLocal = cordWorld / Math.max(0.25, s);
          const chain = new THREE.Mesh(chainGeo, brass);
          chain.scale.set(1, cordLocal, 1);
          chain.position.set(0, CARD_H / 2 + 0.018 + cordLocal / 2, -0.008);
          chain.userData.noAO = true;
          const hook = new THREE.Mesh(hookGeo, pearl);
          hook.position.set(0, CARD_H / 2 + 0.018 + cordLocal, -0.008);
          hook.userData.noAO = true;
          c.group.add(chain, hook);

          mark(c, cw, ch);
          cards.push(c);
        }
      });

      // Build the grounded Moon-Gate Arch sweeping all the way down to floor plinths at y = 0 on both sides!
      const makeGateCurve = (rx: number, ry: number, z: number) => {
        const pts: THREE.Vector3[] = [];
        // Left vertical/gently flared leg from floor plinth up to shoulder
        for (let k = 0; k <= 8; k++) {
          const u = k / 8;
          const flare = Math.sin(u * Math.PI * 0.5);
          pts.push(new THREE.Vector3(-rx * (0.94 + 0.06 * flare), 0.03 + u * (cy - 0.03), z));
        }
        // Upper sweeping elliptical moon-gate arch from left shoulder -> crown -> right shoulder
        for (let k = 1; k < 36; k++) {
          const ang = Math.PI - (k / 36) * Math.PI;
          pts.push(new THREE.Vector3(Math.cos(ang) * rx, cy + Math.sin(ang) * ry, z));
        }
        // Right leg descending gracefully to floor plinth at y = 0
        for (let k = 8; k >= 0; k--) {
          const u = k / 8;
          const flare = Math.sin(u * Math.PI * 0.5);
          pts.push(new THREE.Vector3(rx * (0.94 + 0.06 * flare), 0.03 + u * (cy - 0.03), z));
        }
        return new THREE.CatmullRomCurve3(pts);
      };

      const gateGroup = new THREE.Group();
      const outerGateCurve = makeGateCurve(gateRx, gateRy, deepestZ);
      const innerGateCurve = makeGateCurve(gateRx * 0.92, gateRy * 0.92, deepestZ - 0.02);
      const outerTube = new THREE.Mesh(keep(new THREE.TubeGeometry(outerGateCurve, 120, 0.024, 10)), brass);
      const innerTube = new THREE.Mesh(keep(new THREE.TubeGeometry(innerGateCurve, 110, 0.012, 8)), brass);
      outerTube.userData.noAO = innerTube.userData.noAO = true;
      gateGroup.add(outerTube, innerTube);

      // Sculpted tiered brass & marble plinth bases anchoring both legs solidly on the ground (y = 0)
      const baseFootGeo = keep(new THREE.CylinderGeometry(0.11, 0.13, 0.036, 18));
      const baseCollarGeo = keep(new THREE.CylinderGeometry(0.068, 0.088, 0.042, 16));
      for (const sx of [-1, 1]) {
        const bx = sx * gateRx * 0.94;
        const baseFoot = new THREE.Mesh(baseFootGeo, brass);
        baseFoot.position.set(bx, 0.018, deepestZ);
        const baseCollar = new THREE.Mesh(baseCollarGeo, pearl);
        baseCollar.position.set(bx, 0.055, deepestZ);
        baseFoot.userData.noAO = baseCollar.userData.noAO = true;
        gateGroup.add(baseFoot, baseCollar);
      }

      // Lush sculpted eucalyptus leaf garlands & miniature rosebuds entwined along the moon-gate arch (InstancedMesh)
      const gLeafGeo = keep(new THREE.SphereGeometry(0.052, 8, 6));
      gLeafGeo.scale(1.55, 0.62, 0.22);
      const gBudGeo = keep(new THREE.DodecahedronGeometry(0.046, 1));
      const gPearlGeo = keep(new THREE.SphereGeometry(0.020, 8, 8));
      const leafCount = 44;
      const budCount = 16;
      const pearlCount = 22;
      const gLeaves = new THREE.InstancedMesh(gLeafGeo, sageLeaf, leafCount);
      const gBuds = new THREE.InstancedMesh(gBudGeo, miniBloom, budCount);
      const gPearls = new THREE.InstancedMesh(gPearlGeo, pearl, pearlCount);
      const gm = new THREE.Matrix4(), gq = new THREE.Quaternion(), gs = new THREE.Vector3(), gp = new THREE.Vector3();
      for (let k = 0; k < leafCount; k++) {
        const u = 0.06 + (k / (leafCount - 1)) * 0.88;
        const pt = outerGateCurve.getPoint(u);
        const tan = outerGateCurve.getTangent(u);
        const side = k % 2 === 0 ? 1 : -1;
        gp.copy(pt).add(new THREE.Vector3(tan.y * side * 0.046, -tan.x * side * 0.046, 0.012));
        gq.setFromEuler(new THREE.Euler(0.22 * side, 0.3 * side, Math.atan2(tan.y, tan.x) + side * 0.62));
        const sc = 0.85 + rnd() * 0.42;
        gs.set(sc, sc, sc);
        gm.compose(gp, gq, gs);
        gLeaves.setMatrixAt(k, gm);
      }
      for (let k = 0; k < budCount; k++) {
        const u = 0.14 + (k / (budCount - 1)) * 0.72;
        const pt = outerGateCurve.getPoint(u);
        gp.copy(pt).add(new THREE.Vector3((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.04, 0.022));
        gq.setFromEuler(new THREE.Euler(rnd(), rnd(), rnd()));
        const bs = 0.82 + rnd() * 0.45;
        gs.set(bs, bs, bs * 0.78);
        gm.compose(gp, gq, gs);
        gBuds.setMatrixAt(k, gm);
      }
      for (let k = 0; k < pearlCount; k++) {
        const u = 0.12 + (k / (pearlCount - 1)) * 0.76;
        const pt = innerGateCurve.getPoint(u);
        gm.makeTranslation(pt.x, pt.y, pt.z + 0.008);
        gPearls.setMatrixAt(k, gm);
      }
      gLeaves.userData.noAO = gBuds.userData.noAO = gPearls.userData.noAO = true;
      gateGroup.add(gLeaves, gBuds, gPearls);
      object.add(gateGroup);

      // Crown satin ribbon bow crowning the apex of the moon-gate
      const apexBow = makeRibbonBow(keep, ribbonMat, 1.9);
      apexBow.position.set(0, cy + gateRy, deepestZ + 0.028);
      gateGroup.add(apexBow);

      // Warm floating starlight sparkles drifting softly around the botanical moon-gate
      const spPts = Array.from({ length: 24 }, (_, k) => {
        const u = 0.12 + ((k + 0.5) / 24) * 0.76;
        const pt = outerGateCurve.getPoint(u);
        return new THREE.Vector3(pt.x * (0.94 + rnd() * 0.14), pt.y + (rnd() - 0.5) * 0.18, deepestZ + 0.09);
      });
      const tickSparkles = addSparkles(spPts, 0.24, theme.night ? "#ffe8b0" : "#ffdca8");
      animate = (t, time) => {
        const aHalo = smoother(clamp01(t / 0.7));
        gateGroup.visible = aHalo > 0.01;
        gateGroup.scale.set(1, Math.max(0.001, aHalo), 1);
        tickSparkles(t, time);
      };

      // Update bounding reach to include the full grounded moon-gate arch
      reach = {
        minX: Math.min(reach.minX, -gateRx - 0.14),
        maxX: Math.max(reach.maxX, gateRx + 0.14),
        top: Math.max(reach.top, cy + gateRy + 0.12),
        front: reach.front,
      };

      move = (c, i, arrived, time) => {
        const e = smoother(arrived);
        c.hoverAmt += ((hovered === i ? 1 : 0) - c.hoverAmt) * 0.18;
        const lift = c.hoverAmt;
        c.group.position.lerpVectors(heart, c.pos, e);
        c.group.position.y += Math.sin(time * 0.85 + i * 0.8) * 0.016 * arrived + lift * 0.04;
        c.group.position.z += lift * 0.16;
        c.group.rotation.set(0, (1 - e) * Math.PI * 0.45, c.rot.z * e + Math.sin(time * 0.7 + i * 1.5) * 0.024 * arrived);
        size(c, arrived <= 0 ? 0.0001 : c.scale * (0.3 + 0.7 * easeOutBack(arrived)) * (1 + lift * 0.11));
      };
    } else {
      // Tucked keepsake picks: upright slim brass stakes in the ground, crowned with ornate brass ring clasps,
      // lustrous pearl beads, and petite satin ribbon bows tied right beneath each print.
      const most = o.narrow ? 4 : 7;
      const perRow = n <= most ? n : Math.ceil(n / Math.ceil(n / most)), rows = Math.ceil(n / perRow);
      const baseS = rows === 1 ? (n <= 2 ? 0.88 : n <= 4 ? 0.78 : 0.68) : rows === 2 ? (o.narrow ? 0.66 : 0.58) : o.narrow ? 0.54 : 0.5;
      // Scale prints proportionally to the flowers' own height so blooms stay the star instead of being hidden by giant cards!
      const flowerScaleCap = wide
        ? THREE.MathUtils.clamp(top * 0.34, 0.44, 0.6)
        : THREE.MathUtils.clamp(top * 0.42, 0.52, 0.84);
      const s = Math.min(baseS, flowerScaleCap);
      const cw = CARD_W * s, ch = CARD_H * s;
      const stickGeometry = keep(new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0));
      const stakes: THREE.Mesh[] = [];
      const claspRingGeo = keep(new THREE.TorusGeometry(0.055, 0.011, 8, 20));
      const pearlBeadGeo = keep(new THREE.SphereGeometry(0.026, 10, 8));
      const STAKE = 0.011, zAxis = new THREE.Vector3(0, 0, 1);
      const from = new THREE.Vector3(0, -CARD_H / 2 + 0.01, -THICK);
      const spacing = cw * (wide ? 1.18 : 1.22);
      const frontZ = wide ? Math.min(Math.max(a.front * 0.36 + 0.36, 0.52), 1.18) : -0.04;
      const baseY = wide ? Math.min(top * 0.32, 0.68) + ch * 0.46 : top + ch * 0.24;
      const spots = Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / perRow), k = i % perRow, inRow = Math.min(perRow, n - row * perRow);
        const u = inRow === 1 ? 0 : (k - (inRow - 1) / 2) / ((inRow - 1) / 2);
        return {
          pos: new THREE.Vector3(
            (k - (inRow - 1) / 2) * spacing,
            baseY + row * ch * (wide ? 1.12 : 1.24) - u * u * ch * 0.09,
            frontZ - row * (wide ? 0.18 : 0.26) - Math.abs(u) * (wide ? 0.08 : 0.1) - (u > 0 ? 0.03 : 0),
          ),
          tilt: -u * 0.08,
        };
      });
      const clipOf = (spot: (typeof spots)[number], back: number) =>
        new THREE.Vector3(from.x * s, from.y * s, from.z).applyAxisAngle(zAxis, spot.tilt).add(spot.pos).add(new THREE.Vector3(0, back * 0.3, -back));
      const groundAt = (spot: (typeof spots)[number], back: number) => {
        const probe = o.ground;
        const clip = clipOf(spot, back);
        if (!probe) return 0;
        const y = spot.pos.y + back * 0.3, z = spot.pos.z - back;
        for (const dx of [-cw / 2, 0, cw / 2]) if (!probe.clear(spot.pos.x + dx * Math.cos(spot.tilt), z, y - ch / 2 - 0.03, y + ch / 2)) return null;
        return probe.ground(clip.setZ(clip.z - THICK / 2 - 0.016), STAKE + 0.03);
      };
      const STEP = 0.08, FURTHEST = 4;
      let back = 0;
      if (!wide) {
        while (back < FURTHEST && spots.some(spot => groundAt(spot, back) === null)) back += STEP;
      }
      for (let i = 0; i < n; i++) {
        const spot = spots[i];
        let mine = wide ? 0 : Math.min(back, FURTHEST), feet = wide ? 0 : groundAt(spot, mine);
        if (!wide) {
          while (feet === null && mine < FURTHEST * 1.5) { mine += STEP; feet = groundAt(spot, mine); }
        }
        const c = card(photos[i], i, "center");
        c.pos.copy(spot.pos).add(new THREE.Vector3(0, mine * 0.3, -mine));
        c.rot.set(0, 0, spot.tilt);
        c.scale = s; c.delay = 0.2 + i * 0.09;
        const clip = clipOf(spot, mine);
        const foot = (feet ?? 0) - 0.04;
        const stake = new THREE.Mesh(stickGeometry, brass);
        stake.position.set(clip.x, foot, clip.z - THICK / 2 - 0.016);
        stake.userData = { noAO: true, length: clip.y - foot };
        stake.scale.set(STAKE, 0.0001, STAKE);
        stake.castShadow = true;
        object.add(stake);
        stakes[i] = stake;

        // Ornate champagne-brass floral ring clasp + pearl accent + petite satin bow under the card
        const clasp = new THREE.Mesh(claspRingGeo, brass);
        clasp.position.set(0, -CARD_H / 2 - 0.012, -0.004);
        clasp.scale.set(1.2, 0.85, 0.7);
        clasp.userData.noAO = true;
        const bead = new THREE.Mesh(pearlBeadGeo, pearl);
        bead.position.set(0, -CARD_H / 2 + 0.012, 0.01);
        bead.userData.noAO = true;
        const bow = makeRibbonBow(keep, ribbonMat, 0.95);
        bow.position.set(0, -CARD_H / 2 - 0.045, 0.008);
        c.group.add(clasp, bead, bow);

        mark(c, cw, ch);
        cards.push(c);
      }
      move = (c, i, arrived, time) => {
        const e = smoother(arrived);
        c.hoverAmt += ((hovered === i ? 1 : 0) - c.hoverAmt) * 0.18;
        const lift = c.hoverAmt;
        const stake = stakes[i];
        stake.scale.y = Math.max(0.0001, (stake.userData.length as number) * e);
        stake.visible = arrived > 0;
        c.group.position.copy(c.pos);
        c.group.position.z += lift * 0.08;
        c.group.rotation.set(0, 0, c.rot.z + Math.sin(time * 0.8 + i * 1.3) * 0.008 * arrived);
        size(c, arrived <= 0 ? 0.0001 : c.scale * (0.55 + 0.45 * easeOutBack(e)) * (1 + lift * 0.07));
      };
    }
    width = reach.maxX - reach.minX; height = reach.top;
    frame = { top: Math.max(top, reach.top), minX: Math.min(-half, reach.minX), maxX: Math.max(half, reach.maxX), front: Math.max(a.front, reach.front) };
  } else {
    // Boutique French Linen & Brushed-Brass Memory Easel with patterned artisanal washi tape & botanical stationery backing.
    // Adaptive columns & clean non-overlapping grid spacing scaled to photo count.
    const cols = o.narrow ? (n <= 2 ? n : n <= 6 ? 2 : 3) : n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : Math.ceil(Math.sqrt(n * 1.35));
    const rows = Math.ceil(n / cols);
    const sc = n === 1 ? 1.34 : n === 2 ? 1.12 : n <= 4 ? 1.00 : n <= 6 ? 0.90 : n <= 9 ? 0.80 : 0.70;
    const cellW = CARD_W * sc * 1.24, cellH = CARD_H * sc * 1.24;
    const boardW = cols * cellW + 0.38, boardH = rows * cellH + 0.34, ledge = 0.34, lean = -0.10;
    width = boardW + 0.2; height = ledge + boardH * Math.cos(lean) + 0.14;
    const board = new THREE.Group();
    board.position.set(0, ledge + (boardH / 2) * Math.cos(lean), -0.05 - (boardH / 2) * Math.sin(-lean));
    board.rotation.x = lean;
    object.add(board);

    const linenTex = keep(makeLinenBoardTexture(theme.accent));
    const face = new THREE.Mesh(
      keep(new THREE.BoxGeometry(boardW, boardH, 0.036)),
      keep(new THREE.MeshStandardMaterial({ map: linenTex, color: "#ffffff", roughness: 0.92, envMapIntensity: 0.48, ...behind })),
    );
    // Double-layered champagne-brass inner trim + warm walnut gallery frame
    const brassTrim = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.045, boardH + 0.045, 0.032)), brass);
    brassTrim.position.z = -0.008;
    const walnutRim = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.12, boardH + 0.12, 0.028)), walnut);
    walnutRim.position.z = -0.018;
    board.add(face, brassTrim, walnutRim);

    // Refined walnut & brass gallery easel behind the board
    const shelf = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.14, 0.042, 0.12)), walnut);
    shelf.position.set(0, ledge - 0.02, 0.015);
    const shelfTrim = new THREE.Mesh(keep(new THREE.BoxGeometry(boardW + 0.15, 0.012, 0.126)), brass);
    shelfTrim.position.set(0, ledge + 0.002, 0.015);
    object.add(shelf, shelfTrim);
    board.updateMatrix();
    const onBoard = (x: number, y: number) => new THREE.Vector3(x, y, -0.065).applyMatrix4(board.matrix);
    const toFloor = (top: THREE.Vector3, mid: THREE.Vector3) => top.clone().add(mid.clone().sub(top).multiplyScalar(top.y / (top.y - mid.y)));
    for (const x of [-boardW * 0.34, boardW * 0.34]) {
      const top = onBoard(x, boardH * 0.42), mid = onBoard(x, -boardH / 2);
      object.add(rod(toFloor(top, mid), top, 0.021));
    }
    const peak = onBoard(0, boardH * 0.38);
    object.add(rod(new THREE.Vector3(0, 0, peak.z - Math.max(0.55, height * 0.28)), peak, 0.019));

    // Patterned artisanal washi tapes (gingham, gold dots, stripes, botanical)
    const tapeGeometry = keep(new THREE.PlaneGeometry(0.28, 0.078));
    const tapeMats = Array.from({ length: 4 }, (_, k) =>
      keep(new THREE.MeshBasicMaterial({ map: keep(makeWashiTapeTexture(k, theme.accent)), transparent: true, opacity: 0.92, depthWrite: false })),
    );
    const waxTex = keep(makeWaxSealTexture(theme.accent));
    const waxMat = keep(new THREE.MeshBasicMaterial({ map: waxTex, transparent: true, depthWrite: false }));
    const waxGeo = keep(new THREE.PlaneGeometry(0.095, 0.095));

    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols), col = i % cols, inRow = Math.min(cols, n - row * cols);
      const c = card(photos[i], i, "center");
      object.remove(c.group); board.add(c.group);
      c.pos.set((col - (inRow - 1) / 2) * cellW + (rnd() - 0.5) * 0.03, ((rows - 1) / 2 - row) * cellH + (rnd() - 0.5) * 0.025, 0.03 + ((row + col) % 2) * 0.015);
      c.rot.set(0, 0, (rnd() - 0.5) * 0.11);
      c.scale = sc; c.delay = 0.18 + i * 0.065;
      const tape = new THREE.Mesh(tapeGeometry, tapeMats[i % tapeMats.length]);
      tape.position.set((rnd() - 0.5) * 0.1, CARD_H / 2 - 0.01, THICK / 2 + LAYER.tape);
      tape.rotation.z = (rnd() - 0.5) * 0.52;
      tape.userData.noAO = true; tape.visible = false;
      const extras: THREE.Object3D[] = [tape];
      c.group.add(tape);
      // Every third print also gets a tiny wax seal on a bottom corner
      if (i % 3 === 1) {
        const seal = new THREE.Mesh(waxGeo, waxMat);
        seal.position.set(CARD_W * 0.36, -CARD_H * 0.38, THICK / 2 + LAYER.tape);
        seal.userData.noAO = true; seal.visible = false;
        c.group.add(seal); extras.push(seal);
      }
      c.extra = extras;
      cards.push(c);
    }

    shadow(boardW * 1.18, 1.15, 0, -0.1);
    move = (c, i, a, time) => {
      c.group.position.copy(c.pos).setZ(c.pos.z + (1 - smoother(a)) * 0.34);
      c.group.rotation.set(0, 0, c.rot.z + (1 - smoother(a)) * 0.45 + Math.sin(time * 0.5 + i) * 0.004);
      const v = Math.max(0.0001, c.scale * (a <= 0 ? 0 : 1 + (1 - smoother(a)) * 0.25));
      c.group.scale.set(v, v, 1);
      for (const x of c.extra ?? []) x.visible = a > 0.84;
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
      cards.forEach((c, i) => {
        const a = clamp01((t - c.delay) / 0.75);
        move(c, i, a, time);
        // Gentle Polaroid "develop" reveal from soft blush tint to crisp full color as the print settles in
        if (c.loaded) {
          const dev = smoother(clamp01((t - c.delay - 0.15) / 0.9));
          c.photo.color.copy(developStart).lerp(fullWhite, dev);
        }
      });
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
