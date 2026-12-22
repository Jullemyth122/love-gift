// Handcrafted AAA Procedural Pop-Up Papercraft Assets for Aphrodite.
// Every hero subject (Santa, Reindeer, Sleigh, Cottages, Campfire, Trees, Flowers, Props)
// is constructed as a multi-card 3D folded/slotted cardstock model with pixel-mask appliqué
// shadows, sunlit cut-paper lips, fibrous cotton paper normal maps, and folded glue tabs.
import * as THREE from "three";
import type { FlowerForm, FlowerKind, FlowerSpec, Present } from "@/lib/flower-spec";
import { picker } from "../arrangements";
import {
  addGlueTabs,
  boxFold,
  createPaperMaterial,
  fanCard,
  foldedBoxTube,
  foldedGiftBox,
  getKirigamiSnowflakeTexture,
  getPaperStock,
  makeCard,
  mixHex,
  paperShape,
  prng,
  rgbaHex,
  shadePaper,
  type PaperPainter,
  type Pt2,
} from "./paperKit";

export type PapercraftSceneId =
  | "papercraftSantaSleigh"
  | "papercraftSantaFlowers"
  | "papercraftSnowVillage"
  | "papercraftFlowerTree"
  | "papercraftFloralBouquet"
  | "papercraftCozyHome";

export interface PaperBloomStyle {
  kind: FlowerKind;
  form?: FlowerForm;
  color: string;
  center: string;
}

export interface PaperPalette {
  accentTone: ReturnType<ReturnType<typeof picker>>["tone"];
  night: boolean;
  sunset: boolean;
  winter: boolean;
  flowerKind: string;
  bloomStyles: PaperBloomStyle[];
  wrapColor: string;
  ribbonColor: string;
  presentDesign?: Present;
  hasDandelion: boolean;
  hasHeartStems: boolean;
  singleBloom: boolean;
  groundLight: string;
  groundDark: string;
  pathColor: string;
  pineDark: string;
  pineMid: string;
  pineLight: string;
  grassDark: string;
  grassMid: string;
  grassLight: string;
  snow: string;
  flowerLead: string;
  flowerAlt: string;
  flowerGold: string;
  crimson: string;
  wood: string;
  cream: string;
  ink: string;
  shadowLeak: string;
  glow: string;
}

export function buildPaperPalette(spec: FlowerSpec, variant: PapercraftSceneId): PaperPalette {
  const night = spec.sky === "night";
  const sunset = spec.sky === "sunset" || spec.sky === "dawn";
  const winter = variant !== "papercraftFloralBouquet" || spec.weather.includes("snow");

  const pick = picker(spec);
  const firstPick = pick(0);
  const accentTone = firstPick.tone;
  const flowerKind = firstPick.kind ?? "rose";
  const hasNamedFlower = spec.count > 0 && spec.flowers.length > 0;
  const rawLead = hasNamedFlower ? accentTone.body : (winter ? "#d6353a" : "#e56a8e");
  const rawAlt =
    hasNamedFlower && (spec.flowers.length > 1 || spec.colors.length > 1 || spec.colorful)
      ? pick(1).tone.body
      : (winter ? "#f5e3be" : "#f2c249");

  // Gently paper-mute bright digital hexes toward warm gouache/cardstock inks
  const flowerLead = mixHex(rawLead, "#d8443c", hasNamedFlower ? 0.08 : 0.20);
  const flowerAlt = mixHex(rawAlt, "#f5e6cc", hasNamedFlower ? 0.10 : 0.18);

  // Build up to 4 distinct handcrafted botanical bloom styles matching ALL flowers & colors in the prompt!
  const bloomStyles: PaperBloomStyle[] = [];
  const styleCount = spec.colorful ? 4 : Math.max(2, Math.min(4, Math.max(spec.flowers.length, spec.colors.length)));
  for (let i = 0; i < styleCount; i++) {
    const p = pick(i);
    const col = hasNamedFlower
      ? mixHex(p.tone.body, i === 0 ? "#d8443c" : "#f5e6cc", 0.08)
      : (i % 2 === 0 ? flowerLead : flowerAlt);
    const center =
      p.kind === "sunflower"
        ? "#5c361a"
        : p.form === "poppy"
          ? "#2c2420"
          : p.form === "dandelion"
            ? "#fff8dc"
            : "#eab944";
    bloomStyles.push({ kind: p.kind, form: p.form, color: col, center });
  }

  const wrapColor = spec.wrap?.hex ? mixHex(spec.wrap.hex, "#f4e8d2", 0.12) : (winter ? "#c6282e" : flowerLead);
  const ribbonColor = spec.ribbon?.hex ? mixHex(spec.ribbon.hex, "#f6ecd8", 0.10) : "#eab944";
  const hasDandelion = spec.flowers.some((f) => f.form === "dandelion");
  const hasHeartStems = Boolean(spec.heartStems);
  const singleBloom = spec.count === 1 && !hasHeartStems;
  const presentDesign = spec.present;

  if (winter) {
    return {
      accentTone,
      night,
      sunset,
      winter: true,
      flowerKind,
      bloomStyles,
      wrapColor,
      ribbonColor,
      presentDesign,
      hasDandelion,
      hasHeartStems,
      singleBloom,
      groundLight: night ? "#7489b4" : sunset ? "#e6cfc5" : "#dce6f2",
      groundDark: night ? "#4e628c" : sunset ? "#c8ada3" : "#bac9dc",
      pathColor: night ? "#a2958c" : "#dac6ab",
      pineDark: "#1c4334",
      pineMid: "#2b6248",
      pineLight: "#458060",
      grassDark: "#244d3b",
      grassMid: "#396e52",
      grassLight: "#6a9978",
      snow: night ? "#dce6f6" : "#f7f3ea",
      flowerLead,
      flowerAlt,
      flowerGold: "#eab944",
      crimson: "#c6282e",
      wood: "#7c4b2b",
      cream: "#f6ecd8",
      ink: "#301f13",
      shadowLeak: night ? "#3b4c78" : sunset ? "#866074" : "#788eb6",
      glow: "#ffcf62",
    };
  }
  return {
    accentTone,
    night,
    sunset,
    winter: false,
    flowerKind,
    bloomStyles,
    wrapColor,
    ribbonColor,
    presentDesign,
    hasDandelion,
    hasHeartStems,
    singleBloom,
    groundLight: night ? "#4d6458" : sunset ? "#c8b982" : "#b8ca86",
    groundDark: night ? "#354a42" : sunset ? "#a69560" : "#93aa65",
    pathColor: night ? "#8d7b68" : "#dfc9a2",
    pineDark: "#2c5734",
    pineMid: "#477942",
    pineLight: "#6f9d54",
    grassDark: "#2f5d32",
    grassMid: "#4d8242",
    grassLight: "#7ead58",
    snow: "#f6efe0",
    flowerLead,
    flowerAlt,
    flowerGold: "#eab842",
    crimson: "#cc3a3e",
    wood: "#885633",
    cream: "#f8efdc",
    ink: "#332014",
    shadowLeak: night ? "#32445c" : sunset ? "#8e5f48" : "#876e42",
    glow: "#ffd36e",
  };
}

// ---------------------------------------------------------------------------
// Shared Paper Drawing Primitives (layered appliqué flowers, holly, windows)
// ---------------------------------------------------------------------------
export function paintPaperBlossom(
  P: PaperPainter,
  cx: number,
  cy: number,
  rad: number,
  petalColor: string,
  centerColor: string,
  petals = 6,
  rot = 0,
  botanical?: { kind?: FlowerKind; form?: FlowerForm },
) {
  const kind = botanical?.kind;
  const form = botanical?.form;

  // 1. Dandelion puffball clock: airy radial cut-paper seed spokes!
  if (form === "dandelion") {
    const fluff = mixHex(petalColor, "#ffffff", 0.55);
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(fluff, -0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.72, shadow: 0.7, lip: 1.05 });
    P.ink((ctx) => {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(0.012, rad * 0.065);
      for (let i = 0; i < 14; i++) {
        const a = rot + (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * rad * 0.88, cy + Math.sin(a) * rad * 0.88);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rad * 0.90, cy + Math.sin(a) * rad * 0.90, rad * 0.075, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    P.layer((ctx) => {
      ctx.fillStyle = "#e6d2a2";
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.65, shadow: 0.5 });
    return;
  }

  // 2. Sculpted 3-lobe cupped Tulip chalice!
  if (kind === "tulip" && !form) {
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, -0.16);
      ctx.beginPath();
      ctx.ellipse(cx - rad * 0.30, cy + rad * 0.05, rad * 0.36, rad * 0.66, -0.22, 0, Math.PI * 2);
      ctx.ellipse(cx + rad * 0.30, cy + rad * 0.05, rad * 0.36, rad * 0.66, 0.22, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.85, shadow: 0.9, lip: 1.05 });
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, 0.14);
      ctx.beginPath();
      ctx.ellipse(cx, cy + rad * 0.10, rad * 0.42, rad * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.80, shadow: 0.82, lip: 1.1 });
    return;
  }

  // 3. Lavender / Lilac / Heather / Wisteria upright floral spike!
  if (form === "spike" || form === "wisteria") {
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const ty = cy - rad * 0.55 + (t / (tiers - 1)) * rad * 1.25;
      const tr = rad * (0.42 - t * 0.055);
      P.layer((ctx) => {
        ctx.fillStyle = t % 2 === 0 ? shadePaper(petalColor, -0.10) : shadePaper(petalColor, 0.14);
        ctx.beginPath();
        ctx.ellipse(cx - tr * 0.52, ty, tr * 0.58, tr * 0.44, -0.3, 0, Math.PI * 2);
        ctx.ellipse(cx + tr * 0.52, ty, tr * 0.58, tr * 0.44, 0.3, 0, Math.PI * 2);
        ctx.ellipse(cx, ty + tr * 0.22, tr * 0.46, tr * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.72, shadow: 0.75, lip: 1.0 });
    }
    return;
  }

  // 4. Hydrangea / Baby's Breath dense dome of tiny 4-petal florets!
  if (form === "hydrangea" || form === "gypsophila") {
    const subOffsets: [number, number][] = [
      [0, 0], [-0.45, -0.18], [0.45, -0.18], [-0.36, 0.36], [0.36, 0.36], [0, -0.46], [0, 0.46],
    ];
    subOffsets.forEach(([ox, oy], idx) => {
      const fx = cx + ox * rad;
      const fy = cy + oy * rad;
      const fr = rad * 0.32;
      P.layer((ctx) => {
        ctx.fillStyle = idx % 2 === 0 ? shadePaper(petalColor, 0.12) : shadePaper(petalColor, -0.12);
        for (let i = 0; i < 4; i++) {
          const a = rot + idx * 0.4 + (i / 4) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * fr * 0.48, fy + Math.sin(a) * fr * 0.48, fr * 0.46, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.7, shadow: 0.72, lip: 1.0 });
    });
    return;
  }

  // 5. Sunflower / Daisy / Dahlia radiating pointed petals + rich seeded disk!
  if (kind === "sunflower" || (kind === "daisy" && !form) || form === "dahlia") {
    const rayCount = kind === "sunflower" || form === "dahlia" ? 12 : 10;
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, -0.12);
      for (let i = 0; i < rayCount; i++) {
        const a = rot + (i / rayCount) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * rad * 0.62, cy + Math.sin(a) * rad * 0.62);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 0.46, rad * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }, { depth: 0.85, shadow: 0.9, lip: 1.05 });
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, 0.14);
      for (let i = 0; i < rayCount; i++) {
        const a = rot + ((i + 0.5) / rayCount) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * rad * 0.52, cy + Math.sin(a) * rad * 0.52);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 0.36, rad * 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }, { depth: 0.75, shadow: 0.75, lip: 1.05 });
    P.layer((ctx) => {
      ctx.fillStyle = kind === "sunflower" ? "#543218" : centerColor;
      ctx.beginPath();
      ctx.arc(cx, cy, rad * (kind === "sunflower" ? 0.38 : 0.28), 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.75, shadow: 0.8, lip: 0.95 });
    return;
  }

  // 6. Star-trumpet Lily / Iris / Daffodil / Orchid / Hibiscus (Gumamela) / Lotus!
  if (kind === "lily" || kind === "lotus" || form === "orchid" || form === "phalaenopsis" || form === "hibiscus" || form === "iris" || form === "daffodil") {
    const n = form === "hibiscus" || form === "orchid" || form === "phalaenopsis" ? 5 : 6;
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, -0.14);
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * rad * 0.54, cy + Math.sin(a) * rad * 0.54);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(-rad * 0.38, 0);
        ctx.quadraticCurveTo(0, -rad * 0.36, rad * 0.52, 0);
        ctx.quadraticCurveTo(0, rad * 0.36, -rad * 0.38, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }, { depth: 0.85, shadow: 0.9, lip: 1.08 });
    P.layer((ctx) => {
      ctx.fillStyle = form === "daffodil" ? "#f2b824" : shadePaper(petalColor, 0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, rad * (form === "daffodil" ? 0.34 : 0.24), 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.75, shadow: 0.75, lip: 1.0 });
    P.ink((ctx) => {
      ctx.strokeStyle = centerColor;
      ctx.lineWidth = Math.max(0.012, rad * 0.06);
      for (let i = 0; i < 3; i++) {
        const a = rot + (i / 3) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * rad * 0.42, cy + Math.sin(a) * rad * 0.42);
        ctx.stroke();
      }
    });
    return;
  }

  // 7. Rose / Peony / Carnation / Sakura / Poppy / General layered rosette!
  const n = form === "blossom" || form === "twig" ? 5 : form === "poppy" ? 4 : petals;
  // Outer darker scalloped petal ring
  P.layer((ctx) => {
    ctx.fillStyle = shadePaper(petalColor, -0.14);
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * rad * 0.54, cy + Math.sin(a) * rad * 0.54);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.54, rad * (n <= 5 ? 0.44 : 0.36), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { depth: 0.85, shadow: 0.9, lip: 1.0 });

  // Inner bright cupped petal ring rotated half a step (extra ruffled spiral for roses & peonies!)
  P.layer((ctx) => {
    ctx.fillStyle = shadePaper(petalColor, 0.16);
    for (let i = 0; i < n; i++) {
      const a = rot + ((i + 0.5) / n) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * rad * 0.32, cy + Math.sin(a) * rad * 0.32);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 0.35, rad * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { depth: 0.72, shadow: 0.75, lip: 1.05 });

  // Spiral rose/peony heart OR golden seeded stamen heart
  if (kind === "rose" || kind === "peony" || form === "carnation") {
    P.layer((ctx) => {
      ctx.fillStyle = shadePaper(petalColor, -0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.65, shadow: 0.65, lip: 0.95 });
    P.ink((ctx) => {
      ctx.strokeStyle = shadePaper(petalColor, 0.26);
      ctx.lineWidth = Math.max(0.012, rad * 0.065);
      ctx.beginPath();
      for (let t = 0; t < 16; t++) {
        const a = rot + t * 0.52;
        const sr = rad * (0.04 + t * 0.013);
        const px = cx + Math.cos(a) * sr;
        const py = cy + Math.sin(a) * sr;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
  } else {
    P.layer((ctx) => {
      ctx.fillStyle = centerColor;
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }, { depth: 0.65, shadow: 0.65, lip: 0.9 });

    P.ink((ctx) => {
      ctx.fillStyle = shadePaper(centerColor, -0.35);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rot;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rad * 0.13, cy + Math.sin(a) * rad * 0.13, rad * 0.036, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
}

function paintHollySprig(P: PaperPainter, cx: number, cy: number, s: number, pal: PaperPalette) {
  P.layer((ctx) => {
    ctx.fillStyle = pal.pineMid;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + dir * s * 0.55, cy);
      ctx.rotate(dir * 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.62, s * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { depth: 0.6, shadow: 0.7 });
  P.layer((ctx) => {
    ctx.fillStyle = pal.crimson;
    for (const [bx, by] of [[-0.14, 0.06], [0.14, 0.06], [0, -0.10]] as const) {
      ctx.beginPath();
      ctx.arc(cx + bx * s, cy + by * s, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { depth: 0.55, shadow: 0.65 });
}

// ---------------------------------------------------------------------------
// 1. TRUE 3D MULTI-CARD FOLDED PAPER SANTA (12 cardstock pieces!)
// ---------------------------------------------------------------------------
export interface Santa3DOptions {
  seated?: boolean;
  holdingBouquet?: boolean;
  scale?: number;
}

export function makePaperSanta3D(
  pal: PaperPalette,
  seed = 10,
  opts: Santa3DOptions = {},
): { group: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group();
  const scale = opts.scale ?? 1.0;
  const seated = opts.seated ?? false;
  const holdingBouquet = opts.holdingBouquet ?? false;
  const coatRed = pal.crimson;
  const coatDark = shadePaper(coatRed, -0.22);
  const furWhite = pal.cream;
  const skin = "#f6ccb0";
  const rosy = "#e88a7d";
  const beltDark = "#332116";
  const gold = pal.flowerGold;

  const legY = seated ? 0.0 : 0.24;

  // A. Boots (if standing, two separate 3D folded cardstock boots angled slightly outward)
  if (!seated) {
    const bootPts: Pt2[] = [
      [-0.13, 0], [0.17, 0], [0.18, 0.10], [0.11, 0.14], [0.09, 0.28], [-0.11, 0.28],
    ];
    for (const side of [-1, 1] as const) {
      const boot = makeCard(bootPts, {
        thickness: 0.095,
        seed: seed + side * 3,
        back: "mirror",
        baseColorHint: beltDark,
        paint(P) {
          P.fill(beltDark);
          P.layer((ctx) => {
            ctx.fillStyle = shadePaper(beltDark, -0.28);
            ctx.fillRect(-0.14, 0, 0.34, 0.055);
          }, { shadow: 0.5, lip: 0.5 });
          P.layer((ctx) => {
            ctx.fillStyle = furWhite;
            ctx.fillRect(-0.12, 0.22, 0.23, 0.07);
          }, { shadow: 0.7, depth: 0.7 });
        },
      });
      boot.position.set(side * 0.19, 0, 0.03);
      boot.rotation.y = side * 0.22;
      g.add(boot);
    }
  }

  // B. Clean Layered Parallel 3D Paper-Doll Coat Torso (rear silhouette card + sculpted front coat — ZERO cross-slice!)
  const coatPts: Pt2[] = [
    [-0.50, 0], [0.50, 0], [0.46, 0.38], [0.38, 0.72],
    [0.24, 0.90], [-0.24, 0.90], [-0.38, 0.72], [-0.46, 0.38],
  ];
  const coatGroup = new THREE.Group();
  const coatBack = makeCard(coatPts, {
    thickness: 0.048,
    seed: seed + 2,
    back: "mirror",
    baseColorHint: coatDark,
    paint(P) {
      P.gradient(shadePaper(coatDark, -0.14), coatDark, true);
      P.layer((ctx) => {
        ctx.fillStyle = shadePaper(furWhite, -0.08);
        ctx.fillRect(-0.52, 0, 1.04, 0.13);
      }, { depth: 0.75, shadow: 0.75 });
      P.layer((ctx) => {
        ctx.fillStyle = beltDark;
        ctx.fillRect(-0.46, 0.34, 0.92, 0.13);
      }, { depth: 0.75, shadow: 0.75 });
    },
  });
  coatBack.position.z = -0.056;
  const coatFront = makeCard(coatPts, {
    thickness: 0.058,
    seed: seed + 1,
    back: "mirror",
    baseColorHint: coatRed,
    paint(P) {
      P.gradient(coatDark, coatRed, true);
      // Center plush cream fur vertical placket
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        ctx.beginPath();
        ctx.roundRect(-0.10, 0.08, 0.20, 0.80, 0.05);
        ctx.fill();
      }, { depth: 0.95, shadow: 0.95, lip: 1.1 });

      // Scalloped plush fur hem along bottom of coat
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        ctx.beginPath();
        ctx.moveTo(-0.52, 0);
        for (let i = -5; i <= 5; i++) {
          ctx.arc(i * 0.095, 0.11, 0.068, 0, Math.PI * 2);
        }
        ctx.lineTo(0.52, 0);
        ctx.closePath();
        ctx.fill();
      }, { depth: 1.0, shadow: 1.0, lip: 1.15 });

      // Wide leather belt
      P.layer((ctx) => {
        ctx.fillStyle = beltDark;
        ctx.fillRect(-0.46, 0.34, 0.92, 0.13);
      }, { depth: 0.9, shadow: 1.0, lip: 0.8 });

      // Gleaming golden cut-paper belt buckle with cutout inner square
      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.roundRect(-0.11, 0.31, 0.22, 0.19, 0.03);
        ctx.fill();
        ctx.fillStyle = beltDark;
        ctx.beginPath();
        ctx.roundRect(-0.06, 0.355, 0.12, 0.10, 0.015);
        ctx.fill();
      }, { depth: 0.95, shadow: 0.9, lip: 1.2 });

      // Two tiny brass coat buttons + holly pin on chest
      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.arc(0, 0.62, 0.036, 0, Math.PI * 2);
        ctx.arc(0, 0.76, 0.036, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.6, shadow: 0.6 });
      paintHollySprig(P, 0.21, 0.68, 0.11, pal);
    },
  });
  coatGroup.add(coatBack, coatFront);
  coatGroup.position.y = legY;
  g.add(coatGroup);
  if (!seated) addGlueTabs(g, 0.34, 0.095);

  // Separate plush scalloped shoulder capelet card sitting cleanly in front of coat shoulders!
  const capePts: Pt2[] = [
    [-0.44, 0.0], [-0.28, -0.05], [0, -0.08], [0.28, -0.05], [0.44, 0.0],
    [0.34, 0.24], [0, 0.28], [-0.34, 0.24],
  ];
  const cape = makeCard(capePts, {
    thickness: 0.038,
    seed: seed + 4,
    back: "mirror",
    folds: [],
    baseColorHint: coatRed,
    paint(P) {
      P.fill(shadePaper(coatRed, 0.05));
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        for (let i = -4; i <= 4; i++) {
          ctx.beginPath();
          ctx.arc(i * 0.10, -0.01 - (1 - Math.abs(i) / 4.5) * 0.04, 0.065, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.85, shadow: 0.9, lip: 1.1 });
    },
  });
  cape.position.set(0, legY + 0.68, 0.062);
  cape.rotation.x = -0.08;
  g.add(cape);

  // C. Separate 3D Santa Head Group (face card + depth-stepped curly beard + separate 3D tilted Santa Hat!)
  const headG = new THREE.Group();
  headG.position.set(0, legY + 0.90, 0.04);
  g.add(headG);

  // Round warm head card (cross-laminated with soft rear hair/hood card so back looks finished!)
  const headPts: Pt2[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    headPts.push([Math.cos(a) * 0.27, 0.24 + Math.sin(a) * 0.25]);
  }
  const headCard = makeCard(headPts, {
    thickness: 0.075,
    seed: seed + 7,
    back: "kraft",
    folds: [],
    baseColorHint: skin,
    paint(P) {
      P.fill(skin);
      // Warm rosy apple cheeks
      P.layer((ctx) => {
        ctx.fillStyle = rgbaHex(rosy, 0.58);
        ctx.beginPath();
        ctx.ellipse(-0.13, 0.20, 0.062, 0.045, 0, 0, Math.PI * 2);
        ctx.ellipse(0.13, 0.20, 0.062, 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { shadow: 0.2, lip: 0.3, shade: 0.2 });

      // Bushy snow-white cut-paper eyebrows
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        ctx.beginPath();
        ctx.ellipse(-0.095, 0.34, 0.065, 0.028, 0.16, 0, Math.PI * 2);
        ctx.ellipse(0.095, 0.34, 0.065, 0.028, -0.16, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.7, shadow: 0.7, lip: 1.0 });

      // Twinkling ink eyes + cute golden round spectacles
      P.ink((ctx) => {
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.arc(-0.088, 0.27, 0.026, 0, Math.PI * 2);
        ctx.arc(0.088, 0.27, 0.026, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-0.096, 0.278, 0.009, 0, Math.PI * 2);
        ctx.arc(0.080, 0.278, 0.009, 0, Math.PI * 2);
        ctx.fill();

        // Brass wire-rim glasses
        ctx.strokeStyle = gold;
        ctx.lineWidth = 0.016;
        ctx.beginPath();
        ctx.arc(-0.088, 0.268, 0.056, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0.088, 0.268, 0.056, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-0.032, 0.272);
        ctx.lineTo(0.032, 0.272);
        ctx.stroke();
      });

      // Plump cherry nose appliqué
      P.layer((ctx) => {
        ctx.fillStyle = "#de685d";
        ctx.beginPath();
        ctx.ellipse(0, 0.215, 0.048, 0.038, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.75, shadow: 0.85, lip: 1.15 });
    },
  });
  headG.add(headCard);

  // Back-of-head fluffy white hair card (so back of Santa's head looks crafted from 360°!)
  const backHair = makeCard(headPts, {
    thickness: 0.045,
    seed: seed + 8,
    back: "mirror",
    folds: [],
    baseColorHint: furWhite,
    paint(P) {
      P.fill(furWhite);
      P.layer((ctx) => {
        ctx.fillStyle = shadePaper(furWhite, -0.06);
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(i * 0.09, 0.14, 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.65, shadow: 0.6 });
    },
  });
  backHair.position.z = -0.055;
  headG.add(backHair);

  // Separate 3D Layered Scalloped Cloud Beard & Curly Mustache Card sitting FORWARD in Z!
  const beardPts: Pt2[] = [
    [-0.29, 0.18], [-0.26, 0.02], [-0.19, -0.14], [-0.08, -0.24],
    [0, -0.27], [0.08, -0.24], [0.19, -0.14], [0.26, 0.02], [0.29, 0.18],
    [0.18, 0.12], [0, 0.14], [-0.18, 0.12],
  ];
  const beard = makeCard(beardPts, {
    thickness: 0.048,
    seed: seed + 9,
    back: "mirror",
    folds: [],
    baseColorHint: furWhite,
    paint(P) {
      P.gradient(shadePaper(furWhite, -0.06), furWhite, true);
      // Lower scalloped beard curls
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        for (const [bx, by, br] of [
          [-0.14, -0.04, 0.10], [0.14, -0.04, 0.10], [0, -0.12, 0.11],
          [-0.08, -0.15, 0.085], [0.08, -0.15, 0.085],
        ] as const) {
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.85, shadow: 0.85, lip: 1.1 });

      // Jolly smiling mouth peeking under mustache
      P.ink((ctx) => {
        ctx.fillStyle = "#b54242";
        ctx.beginPath();
        ctx.arc(0, 0.08, 0.042, Math.PI, Math.PI * 2);
        ctx.fill();
      });

      // Sweeping twin curly paper mustache wings!
      P.layer((ctx) => {
        ctx.fillStyle = "#fffaf0";
        for (const dir of [-1, 1]) {
          ctx.save();
          ctx.translate(dir * 0.11, 0.115);
          ctx.rotate(-dir * 0.20);
          ctx.beginPath();
          ctx.ellipse(0, 0, 0.125, 0.052, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }, { depth: 0.9, shadow: 0.95, lip: 1.2 });
    },
  });
  beard.position.set(0, 0.04, 0.075);
  beard.rotation.x = -0.08;
  headG.add(beard);

  // Clean Layered 3D Jaunty Santa Hat (sculpted double-laminated hat card + raised plush fur brim — ZERO cross-slice!)
  const hatPts: Pt2[] = [
    [-0.31, 0.0], [0.31, 0.0], [0.33, 0.12], [0.24, 0.16],
    [0.14, 0.42], [-0.04, 0.56], [-0.24, 0.46], [-0.39, 0.25], [-0.28, 0.14],
  ];
  const hat = makeCard(hatPts, {
    thickness: 0.072,
    seed: seed + 12,
    back: "mirror",
    folds: [],
    baseColorHint: coatRed,
    paint(P) {
      P.gradient(coatDark, coatRed, true);
      // Plush scalloped white fur hatband
      P.layer((ctx) => {
        ctx.fillStyle = furWhite;
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(i * 0.095, 0.065, 0.072, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.95, shadow: 0.95, lip: 1.15 });
      // Holly accent tucked into hatband
      paintHollySprig(P, 0.17, 0.14, 0.095, pal);
      // Fluffy pom-pom at drooping tip
      P.layer((ctx) => {
        ctx.fillStyle = "#fffaf0";
        ctx.beginPath();
        ctx.arc(-0.33, 0.24, 0.085, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.9, shadow: 0.9, lip: 1.2 });
    },
  });
  hat.position.set(0, 0.36, 0.015);
  hat.rotation.z = -0.08;
  headG.add(hat);

  // D. Separate Hinged 3D Arms with Plush Fur Cuffs & Warm Mittens
  const armPts: Pt2[] = [
    [-0.08, -0.08], [0.46, -0.07], [0.54, 0.0], [0.46, 0.09], [-0.08, 0.11],
  ];
  const makeArm = (side: 1 | -1) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.32, legY + 0.72, 0.08);
    const card = makeCard(armPts, {
      thickness: 0.044,
      seed: seed + (side > 0 ? 18 : 20),
      back: "mirror",
      folds: [],
      baseColorHint: coatRed,
      paint(P) {
        P.fill(coatRed);
        P.layer((ctx) => {
          ctx.fillStyle = furWhite;
          ctx.beginPath();
          ctx.roundRect(0.30, -0.085, 0.095, 0.19, 0.04);
          ctx.fill();
        }, { depth: 0.8, shadow: 0.85, lip: 1.1 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.pineDark;
          ctx.beginPath();
          ctx.ellipse(0.46, 0.01, 0.085, 0.072, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.75, shadow: 0.8, lip: 0.95 });
      },
    });
    if (side < 0) card.scale.x = -1;
    piv.add(card);
    return piv;
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);

  if (seated) {
    // Holding the golden sleigh reins forward!
    armL.rotation.set(0.18, 0.82, -0.22);
    armR.rotation.set(0.18, -0.82, 0.22);
  } else if (holdingBouquet) {
    // Left arm cradling a lush layered cut-paper flower bouquet at hip/waist level so Santa's entire face & beard stay crystal-clear!
    armL.rotation.set(0.12, 0.52, -0.58);
    armR.rotation.set(0.05, -0.22, 0.58);
    const bouquet = makePaperFlowerCluster(pal, 0.48, seed + 44, true);
    bouquet.position.set(-0.36, legY + 0.28, 0.26);
    bouquet.rotation.set(0.18, 0.22, 0.28);
    g.add(bouquet);
  } else {
    armL.rotation.set(0.08, 0.32, -0.52);
    armR.rotation.set(0.08, -0.30, 0.42);
  }
  g.add(armL, armR);

  // E. If standing, sling a plump thick cardstock toy & flower sack cleanly behind his shoulder (ZERO cross-slice!)
  if (!seated) {
    const sackPts: Pt2[] = [
      [-0.30, 0], [0.30, 0], [0.34, 0.34], [0.22, 0.68], [0.10, 0.78],
      [0.16, 0.90], [-0.16, 0.90], [-0.10, 0.78], [-0.22, 0.68], [-0.34, 0.34],
    ];
    const sack = makeCard(sackPts, {
      thickness: 0.082,
      seed: seed + 25,
      back: "mirror",
      folds: [],
      baseColorHint: "#b88a58",
      paint(P) {
        P.gradient("#8e6238", "#c29460", true);
        P.layer((ctx) => {
          ctx.fillStyle = coatRed;
          ctx.fillRect(-0.14, 0.72, 0.28, 0.075);
        }, { depth: 0.75, shadow: 0.8 });
        paintPaperBlossom(P, -0.06, 0.84, 0.12, pal.flowerLead, pal.flowerGold, 6, 0.2);
        paintPaperBlossom(P, 0.11, 0.80, 0.10, pal.flowerAlt, pal.flowerGold, 5, 0.8);
      },
    });
    sack.position.set(0.24, legY + 0.08, -0.16);
    sack.rotation.set(-0.08, 0.18, -0.10);
    g.add(sack);
  }

  g.scale.setScalar(scale);

  const animate = (t: number) => {
    headG.rotation.z = Math.sin(t * 2.1 + seed) * 0.055;
    headG.rotation.y = Math.sin(t * 1.15 + seed) * 0.08;
    if (seated) {
      armL.rotation.z = -0.22 + Math.sin(t * 3.2) * 0.07;
      armR.rotation.z = 0.22 - Math.sin(t * 3.2) * 0.07;
    } else if (holdingBouquet) {
      armR.rotation.z = 0.58 + Math.sin(t * 3.6 + seed) * 0.16;
    } else {
      armR.rotation.z = 0.42 + Math.sin(t * 2.8 + seed) * 0.12;
    }
  };

  return { group: g, animate };
}

// ---------------------------------------------------------------------------
// 2. STORYBOOK 3D LAYERED PAPER REINDEER (graceful curved deer silhouette,
//    expressive doe eyes, creamy muzzle, curved legs, 3D splayed antlers!)
//    Local +X is FORWARD (facing right in side profile), Y is UP, Z is flank thickness.
// ---------------------------------------------------------------------------
export function makePaperReindeer3D(
  pal: PaperPalette,
  seed = 30,
  isLead = false,
): { group: THREE.Group; animateStride: (t: number, phase: number, standing?: boolean) => void } {
  const g = new THREE.Group();
  const coat = isLead ? "#a86b3e" : "#965d34";
  const coatDark = shadePaper(coat, -0.22);
  const coatWarm = shadePaper(coat, 0.14);
  const belly = "#f4e1c1";
  const antlerCol = "#dec49a";
  const collarRed = pal.crimson;
  const gold = pal.flowerGold;

  // A. Smooth Graceful Storybook Deer Silhouette (curved rump, slender waist, proud arched neck, cute snout & tucked ear)
  const bodyPts: Pt2[] = [
    [-0.58, 0.42], [-0.52, 0.31], [-0.34, 0.27], [-0.04, 0.28], [0.22, 0.29],
    [0.42, 0.36], [0.50, 0.48], [0.54, 0.68], [0.60, 0.80],
    // Rounded fawn snout & chin
    [0.74, 0.80], [0.86, 0.82], [0.90, 0.88], [0.85, 0.94], [0.68, 0.96],
    // Crown of head & sweet tucked deer ear
    [0.56, 1.00], [0.46, 1.07], [0.42, 1.00], [0.45, 0.92],
    // Graceful curved back of neck -> dip along back -> plump rump -> fluffy tail
    [0.37, 0.72], [0.26, 0.60], [-0.14, 0.59], [-0.42, 0.62],
    [-0.58, 0.64], [-0.69, 0.71], [-0.66, 0.56],
  ];
  const body = makeCard(bodyPts, {
    thickness: 0.105,
    seed,
    back: "mirror",
    folds: [],
    baseColorHint: coat,
    glowColor: "#ff3a48",
    glowIntensity: isLead ? 2.4 : 0,
    paint(P) {
      P.gradient(coatDark, coatWarm, true);
      // Soft creamy belly, fluffy white chest ruff & cute white tail underside!
      P.layer((ctx) => {
        ctx.fillStyle = belly;
        ctx.beginPath();
        ctx.ellipse(-0.06, 0.33, 0.36, 0.085, 0.03, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0.45, 0.52, 0.10, 0.17, 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-0.63, 0.62, 0.075, 0.045, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.75, shadow: 0.7, lip: 1.05 });

      // Delicate dappled cream fawn spots along the warm haunch
      P.layer((ctx) => {
        ctx.fillStyle = rgbaHex(belly, 0.80);
        for (const [sx, sy, sr] of [
          [-0.36, 0.53, 0.034], [-0.24, 0.50, 0.040], [-0.12, 0.53, 0.030],
          [-0.29, 0.44, 0.026], [-0.16, 0.43, 0.028],
        ] as const) {
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }, { depth: 0.45, shadow: 0.4 });

      // Plush crimson velvet ribbon collar + gleaming golden sleigh bell & holly sprig!
      P.layer((ctx) => {
        ctx.strokeStyle = collarRed;
        ctx.lineWidth = 0.085;
        ctx.beginPath();
        ctx.moveTo(0.35, 0.68);
        ctx.quadraticCurveTo(0.46, 0.58, 0.56, 0.56);
        ctx.stroke();
      }, { depth: 0.9, shadow: 0.9, lip: 1.05 });

      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.arc(0.51, 0.54, 0.055, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = shadePaper(gold, -0.35);
        ctx.beginPath();
        ctx.arc(0.51, 0.52, 0.016, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.85, shadow: 0.85, lip: 1.2 });

      // Sweet creamy muzzle, warm rosy cheek, inner pink ear & bright glossy doe eye!
      P.layer((ctx) => {
        ctx.fillStyle = belly;
        ctx.beginPath();
        ctx.ellipse(0.76, 0.85, 0.11, 0.055, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(232,138,125,0.45)";
        ctx.beginPath();
        ctx.ellipse(0.65, 0.84, 0.045, 0.032, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e6b4a6";
        ctx.beginPath();
        ctx.ellipse(0.46, 0.99, 0.022, 0.045, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.5, shadow: 0.45 });

      P.ink((ctx) => {
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.ellipse(0.66, 0.90, 0.034, 0.038, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0.672, 0.914, 0.013, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0.652, 0.892, 0.006, 0, Math.PI * 2);
        ctx.fill();
        // Gentle happy deer smile
        ctx.strokeStyle = rgbaHex(pal.ink, 0.65);
        ctx.lineWidth = 0.014;
        ctx.beginPath();
        ctx.arc(0.79, 0.84, 0.045, 0.2, 1.35);
        ctx.stroke();
      });

      // Glowing ruby Rudolph nose (or cute glossy dark velvet nose)
      if (isLead) {
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.arc(0.88, 0.88, 0.052, 0, Math.PI * 2);
          ctx.fill();
        }, "#ff424e");
      } else {
        P.layer((ctx) => {
          ctx.fillStyle = pal.ink;
          ctx.beginPath();
          ctx.ellipse(0.87, 0.88, 0.040, 0.032, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.7, shadow: 0.7 });
      }
    },
  });
  g.add(body);

  // B. Plush Rounded Side Saddle Blanket Relief Cards (adds soft sculptural 3D depth on ±Z!)
  const flankPts: Pt2[] = [
    [-0.38, 0.34], [0.22, 0.34], [0.28, 0.48], [0.16, 0.58], [-0.32, 0.58], [-0.42, 0.46],
  ];
  for (const side of [-1, 1] as const) {
    const flank = makeCard(flankPts, {
      thickness: 0.036,
      seed: seed + 5 + side,
      back: "mirror",
      folds: [],
      baseColorHint: collarRed,
      paint(P) {
        P.fill(collarRed);
        P.layer((ctx) => {
          ctx.fillStyle = gold;
          ctx.fillRect(-0.36, 0.36, 0.58, 0.036);
        }, { depth: 0.65, shadow: 0.6 });
        paintHollySprig(P, -0.06, 0.48, 0.085, pal);
      },
    });
    flank.position.z = side * 0.064;
    g.add(flank);
  }

  // C. Sweeping Graceful 3D Splayed Antlers (curved organic tines angled outward at ±24°!)
  const antlerPts: Pt2[] = [
    [-0.035, 0], [0.035, 0], [0.10, 0.14], [0.24, 0.20], [0.22, 0.26],
    [0.08, 0.22], [0.15, 0.42], [0.08, 0.46], [0.01, 0.31],
    [-0.07, 0.50], [-0.14, 0.46], [-0.07, 0.27], [-0.20, 0.34], [-0.22, 0.28], [-0.05, 0.16],
  ];
  for (const side of [-1, 1] as const) {
    const ant = makeCard(antlerPts, {
      thickness: 0.028,
      seed: seed + 12 + side,
      back: "mirror",
      folds: [],
      baseColorHint: antlerCol,
      paint(P) {
        P.gradient(shadePaper(antlerCol, -0.16), shadePaper(antlerCol, 0.14), true);
      },
    });
    ant.position.set(0.56, 0.97, side * 0.048);
    ant.rotation.set(side * 0.42, side * 0.20, -0.12);
    g.add(ant);
  }

  // D. Graceful Tapered Articulated Legs with Delicate Hooves (front curved gracefully, back haunch angled naturally!)
  const makeLeg = (x: number, y: number, z: number, lSeed: number, backLeg: boolean) => {
    const legPts: Pt2[] = backLeg
      ? [[-0.085, 0.02], [0.065, 0.02], [0.025, -0.22], [-0.045, -0.34], [-0.005, -0.52], [-0.075, -0.52], [-0.105, -0.32], [-0.070, -0.18]]
      : [[-0.065, 0.02], [0.065, 0.02], [0.045, -0.22], [0.052, -0.52], [-0.025, -0.52], [-0.042, -0.22]];
    const piv = new THREE.Group();
    piv.position.set(x, y, z);
    const card = makeCard(legPts, {
      thickness: 0.034,
      seed: lSeed,
      back: "mirror",
      folds: [],
      baseColorHint: coat,
      paint(P) {
        P.gradient(coatDark, coat, true);
        P.layer((ctx) => {
          ctx.fillStyle = pal.ink;
          ctx.fillRect(P.box.x0, -0.53, P.box.w, 0.075);
        }, { depth: 0.6, shadow: 0.65 });
      },
    });
    piv.add(card);
    g.add(piv);
    return piv;
  };

  const legFL = makeLeg(0.28, 0.34, 0.074, seed + 21, false);
  const legFR = makeLeg(0.28, 0.34, -0.074, seed + 22, false);
  const legBL = makeLeg(-0.36, 0.34, 0.074, seed + 23, true);
  const legBR = makeLeg(-0.36, 0.34, -0.074, seed + 24, true);

  const animateStride = (t: number, phase: number, standing = false) => {
    if (standing) {
      // Calm natural standing stance with tiny breathing sway (never looks awkwardly splayed on the ground!)
      const b = Math.sin(t * 1.4 + phase) * 0.04;
      legFL.rotation.z = 0.06 + b;
      legFR.rotation.z = -0.04 - b;
      legBL.rotation.z = -0.05;
      legBR.rotation.z = 0.04;
      return;
    }
    const a = t * 4.2 + phase;
    legFL.rotation.z = 0.38 + Math.sin(a) * 0.40;
    legFR.rotation.z = 0.38 + Math.sin(a + 0.65) * 0.40;
    legBL.rotation.z = -0.32 - Math.sin(a + 0.35) * 0.38;
    legBR.rotation.z = -0.32 - Math.sin(a + 1.0) * 0.38;
  };
  animateStride(0, seed, false);

  return { group: g, animateStride };
}

// ---------------------------------------------------------------------------
// 3. ORNATE 3D BOX-FOLDED BAROQUE SANTA SLEIGH (+ 3D GIFTS & FLOWERS!)
//    Local +X is FORWARD (facing right), Y is UP, Z is sleigh width.
// ---------------------------------------------------------------------------
export function makePaperSleigh3D(pal: PaperPalette, seed = 50): THREE.Group {
  const g = new THREE.Group();
  const halfW = 0.56;
  const red = pal.crimson;
  const redDeep = shadePaper(red, -0.25);
  const gold = pal.flowerGold;
  const cream = pal.cream;

  // A. Left & Right Ornate Baroque Sleigh Side Panels
  const sidePts: Pt2[] = [
    [-1.12, 0.24], [0.96, 0.24], [1.14, 0.44], [1.26, 0.78], [1.12, 0.90],
    [0.92, 0.78], [0.76, 0.62], [0.22, 0.56], [-0.14, 0.62], [-0.46, 0.84],
    [-0.78, 1.06], [-1.06, 1.08], [-1.22, 0.92], [-1.18, 0.54],
  ];
  for (const side of [-1, 1] as const) {
    const panel = makeCard(sidePts, {
      thickness: 0.048,
      seed: seed + side * 3,
      back: "mirror",
      folds: [],
      baseColorHint: red,
      paint(P) {
        P.gradient(redDeep, red, true);
        // Sculpted golden cut-paper scrolled border trim
        P.layer((ctx) => {
          ctx.strokeStyle = gold;
          ctx.lineWidth = 0.075;
          ctx.beginPath();
          ctx.moveTo(-1.02, 0.32);
          ctx.lineTo(0.88, 0.32);
          ctx.quadraticCurveTo(1.12, 0.50, 1.14, 0.78);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-1.06, 0.94);
          ctx.quadraticCurveTo(-0.56, 0.74, -0.10, 0.54);
          ctx.quadraticCurveTo(0.45, 0.46, 0.96, 0.66);
          ctx.stroke();
        }, { depth: 0.9, shadow: 0.95, lip: 1.2 });

        // Golden decorative filigree swirl medallions + cut-paper flower & holly garland!
        P.layer((ctx) => {
          ctx.strokeStyle = cream;
          ctx.lineWidth = 0.032;
          ctx.beginPath();
          ctx.arc(-0.78, 0.72, 0.16, 0.4, Math.PI * 1.9);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0.86, 0.56, 0.12, 0.2, Math.PI * 1.85);
          ctx.stroke();
        }, { depth: 0.7, shadow: 0.7 });

        paintHollySprig(P, -0.44, 0.48, 0.18, pal);
        paintPaperBlossom(P, -0.10, 0.44, 0.15, pal.flowerLead, gold, 6, 0.2);
        paintPaperBlossom(P, 0.24, 0.43, 0.13, pal.flowerAlt, gold, 5, 0.7);
        paintHollySprig(P, 0.56, 0.46, 0.16, pal);
      },
    });
    panel.position.z = side * halfW;
    g.add(panel);

    // B. Curved Golden-Iron Cut-Paper Runners + Support Struts!
    const runnerPts: Pt2[] = [
      [-1.28, 0.02], [1.06, 0.02], [1.34, 0.14], [1.46, 0.36], [1.38, 0.48],
      [1.24, 0.44], [1.28, 0.32], [1.18, 0.16], [0.98, 0.10],
      [0.64, 0.10], [0.64, 0.28], [0.54, 0.28], [0.54, 0.10],
      [-0.04, 0.10], [-0.04, 0.28], [-0.14, 0.28], [-0.14, 0.10],
      [-0.78, 0.10], [-0.78, 0.28], [-0.88, 0.28], [-0.88, 0.10],
      [-1.28, 0.10],
    ];
    const runner = makeCard(runnerPts, {
      thickness: 0.042,
      seed: seed + 10 + side,
      back: "mirror",
      folds: [],
      baseColorHint: gold,
      paint(P) {
        P.gradient(shadePaper(gold, -0.22), shadePaper(gold, 0.16), true);
      },
    });
    runner.position.z = side * (halfW - 0.03);
    g.add(runner);
  }

  // C. Folded Floor Deck, Front Curved Dashboard, Seat Bench & High Scalloped Backrest
  const floor = makeCard(paperShape.rect(2.05, halfW * 2), {
    thickness: 0.044,
    seed: seed + 14,
    back: "mirror",
    folds: [],
    baseColorHint: pal.wood,
    paint(P) {
      P.fill(pal.wood);
      P.ink((ctx) => {
        ctx.strokeStyle = rgbaHex(pal.ink, 0.28);
        ctx.lineWidth = 0.022;
        for (let x = -0.95; x <= 0.95; x += 0.18) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, halfW * 2);
          ctx.stroke();
        }
      });
    },
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-0.08, 0.28, halfW);
  g.add(floor);

  const dash = makeCard(paperShape.rect(halfW * 2 + 0.04, 0.62), {
    thickness: 0.044,
    seed: seed + 16,
    back: "mirror",
    folds: [],
    baseColorHint: red,
    paint(P) {
      P.gradient(redDeep, red, true);
      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.fillRect(-halfW, 0.52, halfW * 2, 0.08);
      }, { depth: 0.8, shadow: 0.8 });
      paintHollySprig(P, 0, 0.34, 0.18, pal);
    },
  });
  dash.rotation.set(0, Math.PI / 2, 0);
  dash.rotation.z = -0.28;
  dash.position.set(0.98, 0.28, 0);
  g.add(dash);

  const backRest = makeCard(paperShape.rect(halfW * 2 + 0.04, 0.80), {
    thickness: 0.046,
    seed: seed + 18,
    back: "mirror",
    folds: [],
    baseColorHint: red,
    paint(P) {
      P.gradient(redDeep, red, true);
      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.fillRect(-halfW, 0.68, halfW * 2, 0.08);
      }, { depth: 0.8, shadow: 0.8 });
      paintPaperBlossom(P, 0, 0.42, 0.22, pal.flowerLead, gold, 6, 0.1);
    },
  });
  backRest.rotation.y = -Math.PI / 2;
  backRest.rotation.z = 0.18;
  backRest.position.set(-1.12, 0.28, 0);
  g.add(backRest);

  // Plush crimson seat bench
  const seat = makeCard(paperShape.rect(0.48, halfW * 1.92), {
    thickness: 0.075,
    seed: seed + 20,
    back: "mirror",
    folds: [],
    baseColorHint: "#7a242c",
    paint(P) {
      P.fill("#7a242c");
      P.layer((ctx) => {
        ctx.fillStyle = gold;
        ctx.fillRect(-0.24, 0.02, 0.48, 0.05);
        ctx.fillRect(-0.24, halfW * 1.92 - 0.07, 0.48, 0.05);
      }, { depth: 0.6, shadow: 0.5 });
    },
  });
  seat.rotation.x = -Math.PI / 2;
  seat.position.set(0.18, 0.50, halfW * 0.96);
  g.add(seat);

  // D. Real 3D Folded Paper Gift Boxes + Overflowing Cut-Paper Flowers piled in the rear cargo bay!
  const giftSpecs: [number, number, number, number, number, number, string, string, number][] = [
    [-0.58, 0.30, 0.20, 0.36, 0.34, 0.34, pal.pineMid, gold, 0.22],
    [-0.62, 0.30, -0.22, 0.34, 0.42, 0.32, "#355d96", cream, -0.18],
    [-0.28, 0.30, -0.24, 0.30, 0.30, 0.28, gold, red, 0.35],
    [-0.54, 0.64, -0.02, 0.32, 0.28, 0.30, pal.flowerLead, cream, 0.12],
    [-0.86, 0.30, 0.04, 0.30, 0.48, 0.36, pal.flowerAlt, red, -0.08],
  ];
  giftSpecs.forEach(([gx, gy, gz, gw, gh, gd, bc, rc, ry], idx) => {
    const box = foldedGiftBox(gw, gh, gd, bc, rc, seed + 30 + idx * 7);
    box.position.set(gx, gy, gz);
    box.rotation.y = ry;
    g.add(box);
  });

  // Lush blooming paper flowers spilling over the back of Santa's sleigh!
  const cargoFlowers = makePaperFlowerCluster(pal, 0.85, seed + 88, true);
  cargoFlowers.position.set(-0.76, 0.62, 0.0);
  cargoFlowers.rotation.set(0, Math.PI / 2, 0.18);
  g.add(cargoFlowers);

  return g;
}

// ---------------------------------------------------------------------------
// 4. COMPLETE FLYING SANTA SLEIGH + 4-REINDEER TEAM + GOLDEN PAPER REINS
// ---------------------------------------------------------------------------
export function makePaperFlyingRig(
  pal: PaperPalette,
  seed = 100,
): { group: THREE.Group; update: (t: number) => void } {
  const rig = new THREE.Group();

  // Sleigh + 3D Santa seated facing +X (reindeer lead ahead on +X!)
  const sleighG = new THREE.Group();
  const sleigh = makePaperSleigh3D(pal, seed + 1);
  sleighG.add(sleigh);

  const santa = makePaperSanta3D(pal, seed + 20, { seated: true, scale: 0.86 });
  santa.group.position.set(0.16, 0.56, 0);
  santa.group.rotation.y = Math.PI / 2; // Santa faces +X toward his reindeer!
  sleighG.add(santa.group);

  sleighG.position.set(-1.35, 0, 0);
  rig.add(sleighG);

  // 4-Reindeer Team (two staggered pairs ahead on +X, lead pair has glowing-nose Rudolph!)
  const deerEntries: {
    group: THREE.Group;
    animateStride: (t: number, phase: number) => void;
    baseY: number;
    phase: number;
  }[] = [];

  const deerLayout: [number, number, number, boolean, number][] = [
    [0.72, 0.18, 0.42, false, 0.0],
    [0.78, 0.14, -0.42, false, 1.3],
    [2.38, 0.34, 0.38, true, 0.6],   // Lead Rudolph!
    [2.32, 0.30, -0.38, false, 1.9],
  ];

  deerLayout.forEach(([dx, dy, dz, isLead, ph], idx) => {
    const deer = makePaperReindeer3D(pal, seed + 40 + idx * 17, isLead);
    deer.group.position.set(dx, dy, dz);
    deer.group.scale.setScalar(0.92);
    rig.add(deer.group);
    deerEntries.push({ group: deer.group, animateStride: deer.animateStride, baseY: dy, phase: ph });
  });

  // Curved golden paper reins linking Santa's hands to both pairs of reindeer!
  const stock = getPaperStock();
  const reinMat = createPaperMaterial({
    color: pal.flowerGold,
    map: stock.map,
    normalMap: stock.normalMap,
    normalScale: 0.3,
    emissive: pal.flowerGold,
    emissiveIntensity: 0.25,
  });
  for (const side of [-1, 1] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0.96, side * 0.24),
      new THREE.Vector3(-0.15, 0.72, side * 0.36),
      new THREE.Vector3(1.05, 0.78, side * 0.40),
      new THREE.Vector3(2.75, 0.88, side * 0.38),
    ]);
    const reinGeo = new THREE.TubeGeometry(curve, 24, 0.022, 6, false);
    const rein = new THREE.Mesh(reinGeo, reinMat);
    rein.castShadow = true;
    rig.add(rein);
  }

  // Sparkling trailing cut-paper stars behind the sleigh!
  const starPts: Pt2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? 0.16 : 0.072;
    starPts.push([Math.cos(a) * rad, Math.sin(a) * rad + 0.16]);
  }
  const trailStars: { mesh: THREE.Object3D; ox: number; oy: number; oz: number; ph: number }[] = [];
  const r = prng(seed + 77);
  for (let i = 0; i < 9; i++) {
    const star = makeCard(starPts, {
      thickness: 0.025,
      seed: seed + 120 + i,
      back: "mirror",
      folds: [],
      noShadow: true,
      baseColorHint: pal.flowerGold,
      glowColor: "#ffe28a",
      glowIntensity: 2.0,
      paint(P) {
        P.glowPane((ctx) => {
          ctx.fillRect(P.box.x0 - 0.1, P.box.y0 - 0.1, P.box.w + 0.2, P.box.h + 0.2);
        }, i % 3 === 0 ? pal.flowerLead : pal.flowerGold);
      },
    });
    const ox = -2.6 - i * 0.42 - r() * 0.15;
    const oy = 0.25 + (r() - 0.5) * 0.65;
    const oz = (r() - 0.5) * 0.75;
    star.position.set(ox, oy, oz);
    star.scale.setScalar(0.55 + r() * 0.55);
    rig.add(star);
    trailStars.push({ mesh: star, ox, oy, oz, ph: r() * Math.PI * 2 });
  }

  const update = (t: number) => {
    santa.animate(t);
    sleighG.position.y = Math.sin(t * 1.9) * 0.09;
    sleighG.rotation.z = Math.sin(t * 1.9 - 0.5) * 0.055;
    for (const d of deerEntries) {
      d.animateStride(t, d.phase);
      d.group.position.y = d.baseY + Math.sin(t * 2.1 + d.phase) * 0.14;
      d.group.rotation.z = Math.cos(t * 2.1 + d.phase) * 0.085;
    }
    for (const st of trailStars) {
      st.mesh.position.y = st.oy + Math.sin(t * 2.8 + st.ph) * 0.16;
      st.mesh.rotation.y = t * 1.6 + st.ph;
      st.mesh.rotation.z = Math.sin(t * 2.2 + st.ph) * 0.3;
    }
  };

  return { group: rig, update };
}

// ---------------------------------------------------------------------------
// 5. AAA CUT-PAPER CAMPFIRE / HEARTH (stepped layered flames + logs + stones!)
// ---------------------------------------------------------------------------
export function makePaperCampfire3D(
  pal: PaperPalette,
  seed = 200,
): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  const r = prng(seed);

  // A. River-Stone Fire Ring (8 layered cut-paper cobble cards tilted gently around perimeter)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + r() * 0.18;
    const stonePts = paperShape.mound(r, 0.34 + r() * 0.08, 0.18 + r() * 0.06, 4, 0.12, 20);
    const stone = makeCard(stonePts, {
      thickness: 0.075,
      seed: seed + i * 3,
      back: "mirror",
      baseColorHint: "#7e8592",
      paint(P) {
        P.gradient("#5a606c", "#9da4b2", true);
        if (pal.winter) {
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            ctx.beginPath();
            ctx.ellipse(0, P.box.y1 * 0.85, P.box.w * 0.38, P.box.h * 0.24, 0, 0, Math.PI * 2);
            ctx.fill();
          }, { depth: 0.6, shadow: 0.65 });
        }
      },
    });
    stone.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
    stone.rotation.y = -a + Math.PI / 2;
    g.add(stone);
  }

  // B. Crossed Folded-Paper Firewood Logs with charred glowing amber ends
  const logPts: Pt2[] = [[-0.44, 0], [0.44, 0], [0.42, 0.18], [-0.42, 0.18]];
  for (let i = 0; i < 4; i++) {
    const log = makeCard(logPts, {
      thickness: 0.095,
      seed: seed + 30 + i * 5,
      back: "mirror",
      baseColorHint: pal.wood,
      glowColor: "#ff7e28",
      glowIntensity: 1.4,
      paint(P) {
        P.gradient(shadePaper(pal.wood, -0.35), pal.wood, true);
        P.ink((ctx) => {
          ctx.strokeStyle = rgbaHex(pal.ink, 0.4);
          ctx.lineWidth = 0.018;
          for (let y = 0.04; y < 0.16; y += 0.045) {
            ctx.beginPath();
            ctx.moveTo(-0.38, y);
            ctx.lineTo(0.38, y);
            ctx.stroke();
          }
        });
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.ellipse(0, 0.09, 0.14, 0.06, 0, 0, Math.PI * 2);
          ctx.fill();
        }, "#ff8a34");
      },
    });
    log.position.set(0, 0.02 + (i % 2) * 0.04, 0);
    log.rotation.y = (i / 4) * Math.PI + 0.25;
    log.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.16;
    g.add(log);
  }

  // C. 4 Stepped Parallel Depth-Layered Cut-Paper Flame Tongues (ZERO 90° cross-slice — crisp layered pop-up theater flames!)
  const flameSpecs: { w: number; h: number; tilt: number; color: string; glow: string | null; glowInt: number; y: number; rotY: number; z: number }[] = [
    { w: 0.74, h: 1.02, tilt: 0.06, color: "#d6351c", glow: null, glowInt: 0, y: 0.10, rotY: -0.16, z: -0.09 },
    { w: 0.62, h: 0.86, tilt: -0.06, color: "#ef6c1e", glow: "#ff8628", glowInt: 0.52, y: 0.10, rotY: 0.14, z: -0.02 },
    { w: 0.46, h: 0.68, tilt: 0.04, color: "#f6a828", glow: "#ffc440", glowInt: 0.92, y: 0.12, rotY: -0.08, z: 0.05 },
    { w: 0.30, h: 0.48, tilt: -0.02, color: "#fff0b2", glow: "#ffe994", glowInt: 1.38, y: 0.14, rotY: 0.06, z: 0.11 },
  ];

  const flames: { mesh: THREE.Object3D; idx: number }[] = [];
  flameSpecs.forEach((f, idx) => {
    const pts = paperShape.flameTongue(f.w, f.h, f.tilt);
    const card = makeCard(pts, {
      thickness: 0.028,
      seed: seed + 60 + idx * 7,
      back: "mirror",
      noShadow: true,
      baseColorHint: f.color,
      ...(f.glow ? { glowColor: f.glow, glowIntensity: f.glowInt } : {}),
      paint(P) {
        if (f.glow) {
          P.glowPane((ctx) => {
            ctx.fillRect(P.box.x0 - 0.1, P.box.y0 - 0.1, P.box.w + 0.2, P.box.h + 0.2);
          }, f.color);
        } else {
          P.gradient("#b82414", f.color, true);
        }
        if (idx < 2) {
          P.layer((ctx) => {
            ctx.fillStyle = idx === 0 ? "#ef7420" : "#ffc638";
            ctx.beginPath();
            ctx.ellipse(0, f.h * 0.34, f.w * 0.24, f.h * 0.28, 0, 0, Math.PI * 2);
            ctx.fill();
          }, { depth: 0.7, shadow: 0.55, lip: 0.95 });
        }
      },
    });
    card.position.set(0, f.y, f.z);
    card.rotation.y = f.rotY;
    g.add(card);
    flames.push({ mesh: card, idx });
  });

  // D. Rising Cut-Paper Diamond Ember Sparks!
  const emberPts: Pt2[] = [[0, 0], [0.055, 0.075], [0, 0.15], [-0.055, 0.075]];
  const embers: { mesh: THREE.Mesh; phase: number; rad: number; ang: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const em = makeCard(emberPts, {
      thickness: 0.018,
      seed: seed + 90 + i,
      back: "mirror",
      folds: [],
      noShadow: true,
      baseColorHint: "#ffbe44",
      glowColor: "#ffd866",
      glowIntensity: 2.4,
      paint(P) {
        P.glowPane((ctx) => {
          ctx.fillRect(P.box.x0 - 0.05, P.box.y0 - 0.05, P.box.w + 0.1, P.box.h + 0.1);
        }, i % 2 === 0 ? "#ffd866" : "#ff8e38");
      },
    });
    g.add(em);
    embers.push({ mesh: em, phase: i / 6, rad: 0.14 + r() * 0.24, ang: r() * Math.PI * 2 });
  }

  // Warm flickering local glow light for the hearth (balanced so snow stays rich & never blows out!)
  const fireLight = new THREE.PointLight("#ff9a3e", pal.night ? 1.85 : 1.15, 6.2, 2.0);
  fireLight.position.set(0, 0.58, 0);
  g.add(fireLight);

  const update = (t: number) => {
    for (const f of flames) {
      const ph = f.idx * 1.37;
      f.mesh.scale.y = 0.92 + Math.sin(t * 7.5 + ph) * 0.08 + Math.sin(t * 13.1 + ph) * 0.04;
      f.mesh.scale.x = 0.96 + Math.cos(t * 6.4 + ph) * 0.05;
      f.mesh.rotation.z = Math.sin(t * 5.2 + ph) * 0.065;
    }
    for (const em of embers) {
      const u = (t * 0.42 + em.phase) % 1;
      const a = em.ang + u * 2.2;
      em.mesh.position.set(Math.cos(a) * em.rad * (0.5 + u * 0.8), 0.35 + u * 1.15, Math.sin(a) * em.rad * (0.5 + u * 0.8));
      em.mesh.rotation.y = t * 2.5 + em.ang;
      const sc = Math.sin(u * Math.PI) * 0.95;
      em.mesh.scale.setScalar(Math.max(0.01, sc));
    }
    fireLight.intensity = (pal.night ? 1.85 : 1.15) + Math.sin(t * 9.3) * 0.22 + Math.sin(t * 15.7) * 0.14;
  };

  return { group: g, update };
}

// ---------------------------------------------------------------------------
// 6. AAA CUT-PAPER GRASS & HOLLY TUFTS (chunky botanical blades + glue tabs!)
// ---------------------------------------------------------------------------
export function makePaperGrassTuft(pal: PaperPalette, seed = 300, scale = 1.0): THREE.Group {
  const r = prng(seed);
  const w = (0.78 + r() * 0.32) * scale;
  const h = (0.36 + r() * 0.18) * scale;
  const blades = 5 + Math.floor(r() * 2);
  const pts = paperShape.grassTuft(r, w, h, blades);

  return fanCard(pts, {
    thickness: 0.030,
    seed,
    rearScale: 1.08,
    rearShift: 0.16,
    dz: -0.10 * scale,
    glueTabs: true,
    baseColorHint: pal.grassMid,
    paint(P) {
      P.gradient(pal.grassDark, pal.grassMid, true);
      // Individual layered sunlit botanical blades
      P.layer((ctx) => {
        ctx.fillStyle = pal.grassLight;
        for (let i = 0; i < blades; i++) {
          const u = i / Math.max(1, blades - 1);
          const bx = (0.34 - u * 0.68) * w;
          const bh = h * (0.62 + 0.32 * Math.sin(u * Math.PI));
          ctx.beginPath();
          ctx.moveTo(bx - w * 0.05, 0);
          ctx.quadraticCurveTo(bx + (0.5 - u) * w * 0.14, bh * 0.55, bx + (0.5 - u) * w * 0.20, bh * 0.92);
          ctx.quadraticCurveTo(bx + w * 0.03, bh * 0.50, bx + w * 0.06, 0);
          ctx.closePath();
          ctx.fill();
        }
      }, { depth: 0.72, shadow: 0.75, lip: 1.05 });

      // In winter: delicate frost tips + tiny crimson holly berries; in spring: tiny wildflower dots!
      if (pal.winter) {
        P.layer((ctx) => {
          ctx.fillStyle = pal.snow;
          for (let i = 0; i < 3; i++) {
            const x = (i - 1) * w * 0.26;
            ctx.beginPath();
            ctx.ellipse(x, h * 0.74, w * 0.09, h * 0.10, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }, { depth: 0.55, shadow: 0.5 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.crimson;
          ctx.beginPath();
          ctx.arc(-w * 0.06, h * 0.28, w * 0.045, 0, Math.PI * 2);
          ctx.arc(w * 0.05, h * 0.32, w * 0.042, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.5, shadow: 0.6 });
      } else {
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerAlt;
          ctx.beginPath();
          ctx.arc(-w * 0.14, h * 0.58, w * 0.055, 0, Math.PI * 2);
          ctx.arc(w * 0.16, h * 0.52, w * 0.05, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.55, shadow: 0.55 });
      }
    },
  });
}

// ---------------------------------------------------------------------------
// 7. AAA LAYERED BOTANICAL CUT-PAPER FLOWER CLUSTER (honors user's flower colors!)
// ---------------------------------------------------------------------------
export function makePaperFlowerCluster(
  pal: PaperPalette,
  scale = 1.0,
  seed = 400,
  hero = false,
): THREE.Group {
  const r = prng(seed);
  const w = (hero ? 1.18 : 0.76) * scale;
  const h = (hero ? 1.24 : 0.82) * scale;

  // Organic scalloped multi-blossom botanical cutout (true splayed leaves + sculpted 3-flower scalloped crown — NEVER a green egg!)
  const pts: Pt2[] = [
    [-w * 0.16, 0], [w * 0.16, 0],
    [w * 0.22, h * 0.18], [w * 0.48, h * 0.28], [w * 0.36, h * 0.44],
    [w * 0.54, h * 0.58], [w * 0.44, h * 0.76], [w * 0.26, h * 0.78],
    [w * 0.24, h * 0.94], [0, h], [-w * 0.24, h * 0.94],
    [-w * 0.26, h * 0.78], [-w * 0.44, h * 0.76], [-w * 0.54, h * 0.58],
    [-w * 0.36, h * 0.44], [-w * 0.48, h * 0.28], [-w * 0.22, h * 0.18],
  ];

  const paintBouquet = (P: PaperPainter) => {
    P.gradient(pal.grassDark, pal.grassMid, true);
    // Layered serrated cut-paper leaves fanning outward along the lower wings
    P.layer((ctx) => {
      ctx.fillStyle = pal.grassLight;
      for (const [ang, lx, ly, rx, ry] of [
        [-0.65, -w * 0.30, h * 0.30, w * 0.22, h * 0.10],
        [0.65, w * 0.30, h * 0.30, w * 0.22, h * 0.10],
        [-0.30, -w * 0.16, h * 0.44, w * 0.16, h * 0.09],
        [0.30, w * 0.16, h * 0.44, w * 0.16, h * 0.09],
      ] as const) {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }, { depth: 0.75, shadow: 0.85, lip: 1.0 });

    // Delicate botanical ink stems
    P.ink((ctx) => {
      ctx.strokeStyle = rgbaHex(pal.pineDark, 0.7);
      ctx.lineWidth = 0.028 * scale;
      for (const [tx, ty] of [[-w * 0.26, h * 0.62], [0, h * 0.78], [w * 0.26, h * 0.62]] as const) {
        ctx.beginPath();
        ctx.moveTo(0, 0.02);
        ctx.quadraticCurveTo(tx * 0.4, ty * 0.5, tx, ty);
        ctx.stroke();
      }
    });

    // Large, lush overlapping appliqué blossoms honoring EVERY named flower kind & color in the prompt!
    const styles = pal.bloomStyles;
    const b0 = styles[0];
    const b1 = styles[1 % styles.length];
    const b2 = styles[2 % styles.length];
    const b3 = styles[3 % styles.length];

    paintPaperBlossom(P, -w * 0.28, h * 0.60, w * 0.26, b1.color, b1.center, 6, r() * 2, b1);
    paintPaperBlossom(P, w * 0.28, h * 0.60, w * 0.26, b2.color, b2.center, 6, r() * 2, b2);
    paintPaperBlossom(P, 0, h * 0.76, w * 0.30, b0.color, b0.center, 6, r() * 2, b0);
    if (hero) {
      paintPaperBlossom(P, -w * 0.14, h * 0.38, w * 0.19, b3.color, b3.center, 6, 0.4, b3);
      paintPaperBlossom(P, w * 0.14, h * 0.38, w * 0.19, b1.color, b1.center, 6, 1.1, b1);
    }
  };

  // Parallel layered pop-up bouquet relief (front & offset rear card — ZERO perpendicular cross-slice through the flowers!)
  return fanCard(pts, {
    thickness: hero ? 0.038 : 0.032,
    seed,
    rearScale: 1.06,
    rearShift: 0.14,
    dz: hero ? -0.12 * scale : -0.09 * scale,
    glueTabs: true,
    baseColorHint: pal.flowerLead,
    paint: paintBouquet,
  });
}

// ---------------------------------------------------------------------------
// 8. TRUE 3D ORIGAMI FOLDED CHRISTMAS TREES & LAYERED POP-UP BLOSSOM TREES
//    (ZERO intersecting "+" cross-cards anywhere!)
// ---------------------------------------------------------------------------
function paintOrigamiBoughTexture(
  pal: PaperPalette,
  tierIndex: number,
  tiers: number,
  isHero: boolean,
  seed: number,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture | null } {
  const stock = getPaperStock();
  const W = 512, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = prng(seed + tierIndex * 37);

  let glowCanvas: HTMLCanvasElement | null = null;
  let gg: CanvasRenderingContext2D | null = null;
  if (isHero) {
    glowCanvas = document.createElement("canvas");
    glowCanvas.width = W;
    glowCanvas.height = H;
    gg = glowCanvas.getContext("2d")!;
    gg.fillStyle = "#000000";
    gg.fillRect(0, 0, W, H);
  }

  // Deep matte pine cardstock gradient (darker near bottom fold, brighter toward top peak)
  const colBot = tierIndex % 2 === 0 ? pal.pineDark : shadePaper(pal.pineDark, -0.1);
  const colTop = tierIndex % 2 === 0 ? pal.pineMid : pal.pineLight;
  const gr = g.createLinearGradient(0, H, 0, 0);
  gr.addColorStop(0, colBot);
  gr.addColorStop(1, colTop);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);

  // Subtle folded origami vertical facet crease lines (6 facets around the cone!)
  for (let f = 0; f < 6; f++) {
    const fx = (f / 6) * W;
    g.strokeStyle = "rgba(38,20,8,0.22)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(fx, 0);
    g.lineTo(fx, H);
    g.stroke();
    g.strokeStyle = "rgba(255,248,230,0.24)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(fx + 2, 0);
    g.lineTo(fx + 2, H);
    g.stroke();
  }

  // Crisp hand-painted botanical pine needle strokes across each facet
  g.strokeStyle = rgbaHex(pal.pineLight, 0.50);
  g.lineWidth = 2.4;
  g.lineCap = "round";
  for (let i = 0; i < 42; i++) {
    const x = r() * W;
    const y = 30 + r() * (H - 70);
    g.beginPath();
    g.moveTo(x, y + 26);
    g.lineTo(x + (r() - 0.5) * 14, y);
    g.stroke();
  }

  // Scalloped snow-draped paper fringe along the bottom rim of every bough tier!
  if (pal.winter) {
    g.save();
    g.shadowColor = "rgba(42,24,10,0.42)";
    g.shadowBlur = 8;
    g.shadowOffsetY = -4;
    g.fillStyle = pal.snow;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 32) {
      const dip = 44 + Math.sin((x / W) * Math.PI * 12) * 14;
      g.quadraticCurveTo(x + 16, H - dip - 16, x + 32, H - dip);
    }
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    g.restore();

    // Warm dark-umber cut-paper lower rim edge
    g.strokeStyle = "rgba(48,28,14,0.82)";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, H - 3);
    g.lineTo(W, H - 3);
    g.stroke();
  }

  // Hero Decorated Christmas Tree: swooping golden paper garland, glowing fairy bulbs & cut-paper flowers!
  if (isHero && tierIndex < tiers - 1) {
    // Golden ribbon swag looping around all 6 faces
    g.save();
    g.shadowColor = "rgba(42,24,10,0.45)";
    g.shadowBlur = 5;
    g.shadowOffsetY = 3;
    g.strokeStyle = pal.flowerGold;
    g.lineWidth = 10;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = H * 0.56 + Math.sin((x / W) * Math.PI * 12) * 24;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.restore();

    // 6 alternating glowing holiday bulbs & layered cut-paper blossoms matching user's flower palette!
    for (let k = 0; k < 6; k++) {
      const cx = ((k + 0.5) / 6) * W;
      const cy = H * 0.54;
      // Glowing warm fairy bulb
      const bx = (k / 6) * W + 22;
      const by = H * 0.62;
      g.fillStyle = "#ffe68a";
      g.beginPath();
      g.arc(bx, by, 10, 0, Math.PI * 2);
      g.fill();
      if (gg) {
        gg.fillStyle = "#ffffff";
        gg.beginPath();
        gg.arc(bx, by, 10, 0, Math.PI * 2);
        gg.fill();
      }
      // Classic glossy festive Christmas bauble ornament (crimson, gold, cobalt, emerald — field flowers grow in the field!)
      const baubleCols = [pal.crimson, pal.flowerGold, "#365f9c", "#d94e6a", pal.flowerGold, pal.crimson];
      const bCol = baubleCols[(k + tierIndex) % baubleCols.length];
      g.save();
      g.shadowColor = "rgba(42,24,10,0.45)";
      g.shadowBlur = 6;
      g.shadowOffsetY = 3;
      // Tiny golden ornament cap
      g.fillStyle = pal.flowerGold;
      g.fillRect(cx - 5, cy - 20, 10, 6);
      // Round festive bauble
      g.fillStyle = bCol;
      g.beginPath();
      g.arc(cx, cy, 16, 0, Math.PI * 2);
      g.fill();
      // Subtle sunlit paper specular crescent
      g.fillStyle = "rgba(255,250,235,0.42)";
      g.beginPath();
      g.ellipse(cx - 5, cy - 5, 5, 3, -0.5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  // Multiply tactile fibrous cardstock grain across the whole folded cone sheet
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.42;
  const pat = g.createPattern(stock.sheet, "repeat");
  if (pat) {
    g.fillStyle = pat;
    g.fillRect(0, 0, W, H);
  }
  g.restore();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  let emissiveMap: THREE.CanvasTexture | null = null;
  if (glowCanvas) {
    emissiveMap = new THREE.CanvasTexture(glowCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
  }
  return { map, emissiveMap };
}

export function makePaperTree3D(
  pal: PaperPalette,
  kind: "pine" | "decoratedPine" | "blossom",
  h = 2.4,
  seed = 500,
): THREE.Group {
  const r = prng(seed);
  if (kind === "blossom") {
    // Clean Parallel Layered Pop-Up Blossom Tree (rear canopy + front blooming canopy — ZERO perpendicular cross-slice!)
    const w = h * 0.72;
    const pts = paperShape.blossomTree(r, w, h, w * 0.14, 11);
    return fanCard(pts, {
      thickness: 0.044,
      seed,
      rearScale: 1.06,
      rearShift: 0.10,
      dz: -0.15,
      glueTabs: true,
      baseColorHint: pal.winter ? pal.pineMid : pal.grassMid,
      paint(P) {
        const cx = (P.box.x0 + P.box.x1) * 0.5;
        const bw = P.box.w;
        const bh = P.box.h;
        // Fill entire canopy silhouette with rich foliage green first (ZERO brown wood halo on scaled rear card!)
        P.gradient(pal.winter ? pal.pineDark : pal.grassDark, pal.winter ? pal.pineMid : pal.grassMid, true);
        // Warm woody trunk ONLY along lower trunk region
        P.layer((ctx) => {
          ctx.fillStyle = pal.wood;
          ctx.fillRect(cx - bw * 0.14, P.box.y0, bw * 0.28, bh * 0.34);
        }, { depth: 0.65, shadow: 0.6, lip: 0.8 });
        P.ink((ctx) => {
          ctx.strokeStyle = rgbaHex(pal.ink, 0.35);
          ctx.lineWidth = 0.024;
          ctx.beginPath();
          ctx.moveTo(cx, P.box.y0);
          ctx.lineTo(cx, bh * 0.34);
          ctx.stroke();
        });

        // Secondary sunlit foliage clouds
        P.layer((ctx) => {
          ctx.fillStyle = pal.winter ? pal.pineLight : pal.grassLight;
          for (const [ox, oy, cr] of [
            [-bw * 0.22, bh * 0.68, bw * 0.22], [bw * 0.20, bh * 0.66, bw * 0.21], [0, bh * 0.78, bw * 0.24],
          ] as const) {
            ctx.beginPath();
            ctx.arc(cx + ox, oy, cr, 0, Math.PI * 2);
            ctx.fill();
          }
        }, { depth: 0.85, shadow: 0.8, lip: 1.05 });

        // Only actual flowering trees (cherry blossom/sakura/wisteria/twig) bloom in tree canopies —
        // field flowers (sunflowers, roses, tulips, daisies, lavender, etc.) bloom lushly in the ground fields!
        const isFloweringTree = pal.bloomStyles.some(
          (b) => b.form === "blossom" || b.form === "twig" || b.form === "wisteria",
        );
        if (isFloweringTree) {
          const bloomCoords: [number, number, number][] = [
            [-0.28, 0.56, 0.10], [0.28, 0.58, 0.10],
            [-0.14, 0.74, 0.11], [0.15, 0.74, 0.11],
            [0.0, 0.87, 0.11], [-0.32, 0.72, 0.09],
            [0.31, 0.72, 0.09], [0.0, 0.62, 0.105],
            [-0.16, 0.48, 0.09], [0.17, 0.48, 0.09],
            [-0.08, 0.82, 0.085], [0.10, 0.83, 0.085],
          ];
          const treeBlooms = pal.bloomStyles.filter(
            (b) => b.form === "blossom" || b.form === "twig" || b.form === "wisteria",
          );
          bloomCoords.forEach(([ux, uy, ur], bi) => {
            const bs = treeBlooms[bi % treeBlooms.length];
            paintPaperBlossom(P, cx + ux * bw, uy * bh, ur * bw, bs.color, bs.center, 5, r() * 3, bs);
          });
        } else if (pal.winter) {
          // Natural snowy evergreen/winter tree canopy with scalloped snow pillows & tiny holly berries!
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            for (const [ox, oy, rx, ry] of [
              [-bw * 0.22, bh * 0.78, bw * 0.17, bh * 0.08],
              [bw * 0.20, bh * 0.76, bw * 0.16, bh * 0.075],
              [0, bh * 0.89, bw * 0.20, bh * 0.085],
            ] as const) {
              ctx.beginPath();
              ctx.ellipse(cx + ox, oy, rx, ry, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }, { depth: 0.75, shadow: 0.6, lip: 1.15 });
          P.layer((ctx) => {
            ctx.fillStyle = pal.crimson;
            for (const [bx, by] of [[-0.18, 0.56], [0.16, 0.60], [-0.04, 0.68], [0.22, 0.49], [-0.24, 0.65]] as const) {
              ctx.beginPath();
              ctx.arc(cx + bx * bw, by * bh, bw * 0.028, 0, Math.PI * 2);
              ctx.fill();
            }
          }, { depth: 0.55, shadow: 0.55 });
        } else {
          // Natural sunlit green meadow tree canopy with warm layered foliage tufts!
          P.layer((ctx) => {
            ctx.fillStyle = shadePaper(pal.grassLight, 0.14);
            for (const [ox, oy, cr] of [
              [-bw * 0.16, bh * 0.74, bw * 0.14], [bw * 0.18, bh * 0.72, bw * 0.13], [0, bh * 0.84, bw * 0.15],
            ] as const) {
              ctx.beginPath();
              ctx.arc(cx + ox, oy, cr, 0, Math.PI * 2);
              ctx.fill();
            }
          }, { depth: 0.7, shadow: 0.65, lip: 1.05 });
        }
      },
    });
  }

  // TRUE 3D FOLDED ORIGAMI CHRISTMAS TREE (6-sided faceted folded cardstock bough tiers stacked on a 3D folded trunk — ZERO "+" cross-slice!)
  const isHero = kind === "decoratedPine";
  const stock = getPaperStock();
  const tree = new THREE.Group();
  const tiers = isHero ? 5 : 4;
  const trunkH = h * 0.17;
  const trunkW = h * 0.095;
  const maxR = h * (isHero ? 0.30 : 0.25);

  // Sturdy 4-sided folded paper trunk
  const trunk = foldedBoxTube(trunkW, trunkH + 0.12, trunkW, {
    seed: seed + 1,
    baseColorHint: pal.wood,
    paint(P) {
      P.gradient(shadePaper(pal.wood, -0.22), pal.wood, true);
    },
  });
  tree.add(trunk);

  // Stacked 6-sided folded origami cardstock bough cones (crisp folded paper facets from all 360°!)
  const span = h - trunkH;
  for (let i = 0; i < tiers; i++) {
    const u0 = i / tiers;
    const isTop = i === tiers - 1;
    const botR = maxR * (1 - u0 * 0.68);
    const topR = isTop ? 0.015 : botR * 0.30;
    const tierH = (span / tiers) * 1.48;
    const yBase = trunkH + u0 * span * 0.82;

    const { map, emissiveMap } = paintOrigamiBoughTexture(pal, i, tiers, isHero, seed + 20);
    const coneGeo = new THREE.CylinderGeometry(topR, botR, tierH, 6, 1, false);
    coneGeo.computeVertexNormals();
    const coneMat = createPaperMaterial({
      map,
      normalMap: stock.normalMap,
      normalScale: 0.45,
      emissive: emissiveMap ? "#ffd876" : null,
      emissiveMap,
      emissiveIntensity: isHero ? 1.85 : 0,
    });
    // Flat-shaded origami cardstock creases!
    coneMat.flatShading = true;
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = yBase + tierH * 0.5;
    cone.rotation.y = (i * Math.PI) / 6; // stagger origami pleats each tier!
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  }

  // Hero Christmas tree gets a radiant layered 3D golden paper star topper (parallel front/rear stars, ZERO cross-slice!)
  if (isHero) {
    const starPts: Pt2[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 0.28 : 0.12;
      starPts.push([Math.cos(a) * rad, Math.sin(a) * rad + 0.24]);
    }
    const topper = makeCard(starPts, {
      thickness: 0.055,
      seed: seed + 99,
      back: "mirror",
      folds: [],
      baseColorHint: pal.flowerGold,
      glowColor: "#ffe27a",
      glowIntensity: 2.1,
      paint(P) {
        P.glowPane((ctx) => {
          ctx.fillRect(P.box.x0 - 0.1, P.box.y0 - 0.1, P.box.w + 0.2, P.box.h + 0.2);
        }, pal.flowerGold);
      },
    });
    topper.position.set(0, h - 0.06, 0);
    tree.add(topper);
  }

  return tree;
}

// ---------------------------------------------------------------------------
// 9. AAA FOLDED-PAPER CHRISTMAS COTTAGE / BAKERY / GLASS CONSERVATORY
// ---------------------------------------------------------------------------
export function makePaperCottage3D(
  pal: PaperPalette,
  w: number,
  d: number,
  wallH: number,
  roofH: number,
  style: "alpine" | "bakery" | "conservatory",
  seed = 600,
): { group: THREE.Group; updateSmoke: (t: number) => void } {
  const wallBase =
    style === "conservatory"
      ? "#f0e7d4"
      : style === "bakery"
        ? "#d99272"
        : "#be724a";
  const roofBase =
    style === "conservatory"
      ? "#c8dce8"
      : pal.winter
        ? pal.snow
        : "#a84438";
  const shutterCol = style === "bakery" ? pal.crimson : pal.pineMid;

  const drawWindow = (P: PaperPainter, cx: number, cy: number, ww: number, wh: number, withShutters = true) => {
    if (withShutters) {
      P.layer((ctx) => {
        ctx.fillStyle = shutterCol;
        ctx.fillRect(cx - ww * 0.5 - ww * 0.36, cy - wh * 0.5, ww * 0.32, wh);
        ctx.fillRect(cx + ww * 0.5 + ww * 0.04, cy - wh * 0.5, ww * 0.32, wh);
      }, { depth: 0.75, shadow: 0.85, lip: 1.0 });
    }
    // Recessed cream window frame
    P.layer((ctx) => {
      ctx.fillStyle = pal.cream;
      ctx.fillRect(cx - ww * 0.5 - 0.04, cy - wh * 0.5 - 0.04, ww + 0.08, wh + 0.08);
    }, { depth: 0.8, shadow: 0.9, lip: 1.05 });
    // Warm glowing candlelit interior panes!
    P.glowPane((ctx) => {
      ctx.fillRect(cx - ww * 0.5, cy - wh * 0.5, ww, wh);
    }, pal.glow);
    // Crisp window muntin bars
    P.ink((ctx) => {
      ctx.strokeStyle = pal.wood;
      ctx.lineWidth = 0.028;
      ctx.beginPath();
      ctx.moveTo(cx, cy - wh * 0.5);
      ctx.lineTo(cx, cy + wh * 0.5);
      ctx.moveTo(cx - ww * 0.5, cy);
      ctx.lineTo(cx + ww * 0.5, cy);
      ctx.stroke();
    });
    // Lush floral window box underneath!
    P.layer((ctx) => {
      ctx.fillStyle = pal.wood;
      ctx.fillRect(cx - ww * 0.56, cy - wh * 0.5 - 0.13, ww * 1.12, 0.10);
    }, { depth: 0.75, shadow: 0.85, lip: 0.95 });
    paintPaperBlossom(P, cx - ww * 0.26, cy - wh * 0.5 - 0.03, 0.075, pal.flowerLead, pal.flowerGold, 5, 0.2);
    paintPaperBlossom(P, cx + ww * 0.24, cy - wh * 0.5 - 0.03, 0.075, pal.flowerAlt, pal.flowerGold, 5, 0.9);
  };

  const paintSiding = (P: PaperPainter) => {
    const { box } = P;
    P.gradient(shadePaper(wallBase, -0.14), wallBase, true);
    // Stone foundation plinth at base
    P.layer((ctx) => {
      ctx.fillStyle = "#8a8e98";
      ctx.fillRect(box.x0, box.y0, box.w, 0.22);
    }, { depth: 0.8, shadow: 0.85, lip: 1.0 });
    P.ink((ctx) => {
      ctx.strokeStyle = rgbaHex(pal.ink, 0.24);
      ctx.lineWidth = 0.018;
      for (let x = box.x0 + 0.16; x < box.x1; x += 0.22) {
        ctx.beginPath();
        ctx.moveTo(x, box.y0);
        ctx.lineTo(x, box.y0 + 0.22);
        ctx.stroke();
      }
      // Horizontal timber clapboard lines
      for (let y = box.y0 + 0.26; y < box.y1; y += 0.15) {
        ctx.beginPath();
        ctx.moveTo(box.x0, y);
        ctx.lineTo(box.x1, y);
        ctx.stroke();
      }
    });
    // Corner cream trim boards
    P.layer((ctx) => {
      ctx.fillStyle = pal.cream;
      ctx.fillRect(box.x0, box.y0, 0.10, box.h);
      ctx.fillRect(box.x1 - 0.10, box.y0, 0.10, box.h);
    }, { depth: 0.75, shadow: 0.75, lip: 1.0 });
  };

  const cottage = boxFold({
    w,
    d,
    wallH,
    roofH,
    overhang: 0.20,
    thickness: 0.048,
    seed,
    baseColorHint: wallBase,
    roofColorHint: roofBase,
    glowColor: pal.glow,
    glowIntensity: style === "conservatory" ? (pal.night ? 1.25 : 0.85) : (pal.night ? 1.55 : 1.05),
    paints: {
      front(P) {
        paintSiding(P);
        if (style === "conservatory") {
          // Victorian glowing glass conservatory arches!
          for (const ux of [-0.30, 0, 0.30]) {
            const cx = ux * w;
            P.layer((ctx) => {
              ctx.fillStyle = pal.cream;
              ctx.beginPath();
              ctx.roundRect(cx - w * 0.13, 0.24, w * 0.26, wallH - 0.38, [0.02, 0.02, 0.18, 0.18]);
              ctx.fill();
            }, { depth: 0.85, shadow: 0.85, lip: 1.1 });
            P.glowPane((ctx) => {
              ctx.beginPath();
              ctx.roundRect(cx - w * 0.105, 0.28, w * 0.21, wallH - 0.46, [0.01, 0.01, 0.15, 0.15]);
              ctx.fill();
            }, "#fff0ba");
            paintPaperBlossom(P, cx, 0.44, 0.11, ux === 0 ? pal.flowerLead : pal.flowerAlt, pal.flowerGold, 6, ux * 3);
          }
          return;
        }

        // Front arched wooden door (scaled realistically to wallH so Santa fits comfortably through the doorway!)
        const dw = Math.min(0.72, w * 0.21);
        const dh = Math.min(1.26, wallH * 0.56);
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-dw * 0.5 - 0.05, 0, dw + 0.10, dh + 0.06);
        }, { depth: 0.85, shadow: 0.9, lip: 1.05 });
        P.layer((ctx) => {
          ctx.fillStyle = style === "bakery" ? pal.crimson : pal.wood;
          ctx.fillRect(-dw * 0.5, 0, dw, dh);
        }, { depth: 0.8, shadow: 0.85, lip: 0.95 });
        // Wreath on front door
        P.layer((ctx) => {
          ctx.strokeStyle = pal.pineMid;
          ctx.lineWidth = 0.085;
          ctx.beginPath();
          ctx.arc(0, dh * 0.66, dw * 0.24, 0, Math.PI * 2);
          ctx.stroke();
        }, { depth: 0.75, shadow: 0.8 });
        paintPaperBlossom(P, 0, dh * 0.66 + dw * 0.20, 0.075, pal.bloomStyles[0].color, pal.bloomStyles[0].center, 5, 0, pal.bloomStyles[0]);
        // Brass door knob
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          ctx.beginPath();
          ctx.arc(dw * 0.32, dh * 0.44, 0.04, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.5, shadow: 0.5 });

        // Flanking glowing windows with shutters & floral boxes
        const winOff = Math.max(dw * 0.5 + 0.54, w * 0.31);
        drawWindow(P, -winOff, wallH * 0.54, 0.46, 0.52, true);
        drawWindow(P, winOff, wallH * 0.54, 0.46, 0.52, true);

        // If bakery: scalloped candy-striped cloth awning across the facade!
        if (style === "bakery") {
          const awY = wallH - 0.24;
          P.layer((ctx) => {
            const stripes = 8;
            const sw = (w - 0.24) / stripes;
            for (let i = 0; i < stripes; i++) {
              ctx.fillStyle = i % 2 === 0 ? pal.crimson : pal.cream;
              ctx.beginPath();
              ctx.roundRect(-w * 0.5 + 0.12 + i * sw, awY, sw + 0.005, 0.24, [0.08, 0.08, 0, 0]);
              ctx.fill();
            }
          }, { depth: 0.95, shadow: 1.0, lip: 1.15 });
        }

        // Festive evergreen & flower garland draped under the eaves!
        P.layer((ctx) => {
          ctx.strokeStyle = pal.pineDark;
          ctx.lineWidth = 0.08;
          ctx.beginPath();
          ctx.moveTo(-w * 0.46, wallH - 0.06);
          ctx.quadraticCurveTo(0, wallH - 0.22, w * 0.46, wallH - 0.06);
          ctx.stroke();
        }, { depth: 0.85, shadow: 0.9 });
        for (const gx of [-0.30, 0, 0.30]) {
          paintPaperBlossom(P, gx * w, wallH - 0.12 - (gx === 0 ? 0.06 : 0), 0.085, pal.flowerLead, pal.flowerGold, 5, gx * 4);
        }
      },
      gable(P) {
        paintSiding(P);
        const cx = (P.box.x0 + P.box.x1) * 0.5;
        // Main side window
        drawWindow(P, cx, wallH * 0.54, 0.42, 0.46, true);
        // Cozy circular glowing attic window if gable triangle is present
        if (P.box.h > wallH + 0.35) {
          const ay = wallH + roofH * 0.44;
          P.layer((ctx) => {
            ctx.fillStyle = pal.cream;
            ctx.beginPath();
            ctx.arc(cx, ay, 0.20, 0, Math.PI * 2);
            ctx.fill();
          }, { depth: 0.8, shadow: 0.85, lip: 1.1 });
          P.glowPane((ctx) => {
            ctx.beginPath();
            ctx.arc(cx, ay, 0.15, 0, Math.PI * 2);
            ctx.fill();
          }, pal.glow);
          P.ink((ctx) => {
            ctx.strokeStyle = pal.wood;
            ctx.lineWidth = 0.024;
            ctx.beginPath();
            ctx.moveTo(cx - 0.15, ay);
            ctx.lineTo(cx + 0.15, ay);
            ctx.moveTo(cx, ay - 0.15);
            ctx.lineTo(cx, ay + 0.15);
            ctx.stroke();
          });
        }
      },
      roof(P) {
        const { box } = P;
        if (style === "conservatory") {
          // Crisp frosted Victorian conservatory glass roof (NO blown-out bloom slab — real glass mullions + snow trim!)
          P.gradient("#a8cadf", "#dcebf5", true);
          P.ink((ctx) => {
            ctx.strokeStyle = "rgba(255,255,255,0.48)";
            ctx.lineWidth = 0.04;
            for (let x = box.x0 + 0.1; x < box.x1; x += 0.55) {
              ctx.beginPath();
              ctx.moveTo(x, box.y0 + 0.18);
              ctx.lineTo(x + 0.36, box.y1 - 0.18);
              ctx.stroke();
            }
          });
          P.layer((ctx) => {
            ctx.strokeStyle = pal.cream;
            ctx.lineWidth = 0.075;
            for (let x = box.x0 + 0.20; x <= box.x1; x += 0.46) {
              ctx.beginPath();
              ctx.moveTo(x, box.y0);
              ctx.lineTo(x, box.y1);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(box.x0, box.y0 + box.h * 0.5);
            ctx.lineTo(box.x1, box.y0 + box.h * 0.5);
            ctx.stroke();
          }, { depth: 0.75, shadow: 0.75, lip: 1.05 });
          if (pal.winter) {
            P.layer((ctx) => {
              ctx.fillStyle = pal.snow;
              ctx.fillRect(box.x0 - 0.04, box.y1 - 0.24, box.w + 0.08, 0.28);
            }, { depth: 0.8, shadow: 0.7, lip: 1.15 });
          }
          return;
        }
        // Layered scalloped roof shingles!
        P.fill(pal.winter ? "#a2433a" : "#9c3e36");
        const rows = 5;
        const rh = box.h / rows;
        for (let row = 0; row < rows; row++) {
          const y = box.y0 + row * rh;
          P.layer((ctx) => {
            ctx.fillStyle = row % 2 === 0 ? "#b24b40" : "#9c3c34";
            ctx.beginPath();
            ctx.moveTo(box.x0, y + rh);
            ctx.lineTo(box.x1, y + rh);
            ctx.lineTo(box.x1, y);
            for (let x = box.x1; x >= box.x0; x -= 0.26) {
              ctx.arc(x - 0.13, y + 0.04, 0.14, 0, Math.PI, true);
            }
            ctx.closePath();
            ctx.fill();
          }, { depth: 0.75, shadow: 0.85, lip: 1.0 });
        }
        // Thick fluffy scalloped snow blanket & glistening icicles in winter!
        if (pal.winter) {
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            ctx.beginPath();
            ctx.moveTo(box.x0 - 0.04, box.y1 + 0.04);
            ctx.lineTo(box.x1 + 0.04, box.y1 + 0.04);
            ctx.lineTo(box.x1 + 0.04, box.y0 + 0.16);
            for (let x = box.x1; x >= box.x0; x -= 0.34) {
              ctx.quadraticCurveTo(x - 0.17, box.y0 - 0.02, x - 0.34, box.y0 + 0.14);
            }
            ctx.closePath();
            ctx.fill();
          }, { depth: 1.0, shadow: 0.95, lip: 1.25 });
        }
      },
    },
  });

  // True 3D 4-Sided Folded Brick Chimney + Rising Curling Cut-Paper Smoke Puffs (ZERO cross-slice!)
  const smokePuffs: { mesh: THREE.Object3D; phase: number; ox: number }[] = [];
  const ridge = cottage.userData.ridge as THREE.Group | undefined;
  if (ridge && style !== "conservatory") {
    const chim = foldedBoxTube(0.36, 0.66, 0.36, {
      seed: seed + 40,
      baseColorHint: "#9e5442",
      paint(P) {
        const { box } = P;
        P.fill("#9e5442");
        P.ink((ctx) => {
          ctx.strokeStyle = rgbaHex(pal.cream, 0.55);
          ctx.lineWidth = 0.018;
          for (let y = box.y0 + 0.08; y < box.y1; y += 0.11) {
            ctx.beginPath();
            ctx.moveTo(box.x0, y);
            ctx.lineTo(box.x1, y);
            ctx.stroke();
          }
        });
      },
      lidPaint(P) {
        P.fill(pal.winter ? pal.snow : "#7a4032");
      },
    });
    chim.position.set(w * 0.26, -0.18, -0.08);
    ridge.add(chim);

    const puffR = prng(seed + 55);
    for (let i = 0; i < 4; i++) {
      const puffPts = paperShape.mound(puffR, 0.34, 0.24, 5, 0.16, 22);
      const puff = makeCard(puffPts, {
        thickness: 0.024,
        seed: seed + 60 + i,
        back: "mirror",
        folds: [],
        noShadow: true,
        baseColorHint: "#eef2f8",
        paint(P) {
          P.fill(pal.night ? "#b8c4dc" : "#f4f2ec");
        },
      });
      ridge.add(puff);
      smokePuffs.push({ mesh: puff, phase: i / 4, ox: w * 0.26 });
    }
  }

  const updateSmoke = (t: number) => {
    for (const p of smokePuffs) {
      const u = (t * 0.24 + p.phase) % 1;
      p.mesh.position.set(p.ox + Math.sin(u * Math.PI * 2 + p.phase * 4) * 0.18 + u * 0.35, 0.55 + u * 1.15, -0.08);
      const sc = Math.sin(u * Math.PI) * (0.65 + u * 0.65);
      p.mesh.scale.setScalar(Math.max(0.01, sc));
    }
  };

  return { group: cottage, updateSmoke };
}

// ---------------------------------------------------------------------------
// 10. STORYTELLING MICRO-VIGNETTE PROPS (Lantern, Fence, Sled, Firewood, Snowman, Arch, Signpost)
// ---------------------------------------------------------------------------
export function makePaperStoryProp(
  pal: PaperPalette,
  kind: "lantern" | "fence" | "sled" | "firewood" | "snowman" | "signpost" | "arch",
  seed = 700,
): THREE.Group {
  if (kind === "lantern") {
    // Tall slender handcrafted Victorian streetlamp (2.85u tall = ~3/4 of a 3.9u cottage!)
    // Ornate tapered base pedestal, slender wrought-iron pole, cross-bar, warm glowing lantern head & finial!
    const pts: Pt2[] = [
      [-0.16, 0], [0.16, 0], [0.12, 0.14], [0.085, 0.34], [0.052, 0.42],
      [0.044, 2.02], [0.16, 2.04], [0.16, 2.09], [0.046, 2.11],
      [0.15, 2.22], [0.21, 2.56], [0.28, 2.60], [0.07, 2.74], [0, 2.86],
      [-0.07, 2.74], [-0.28, 2.60], [-0.21, 2.56], [-0.15, 2.22],
      [-0.046, 2.11], [-0.16, 2.09], [-0.16, 2.04], [-0.044, 2.02],
      [-0.052, 0.42], [-0.085, 0.34], [-0.12, 0.14],
    ];
    const lamp = new THREE.Group();
    const card = makeCard(pts, {
      thickness: 0.048,
      seed,
      back: "mirror",
      baseColorHint: "#2f2e34",
      glowColor: pal.glow,
      glowIntensity: pal.night ? 2.25 : 1.45,
      paint(P) {
        P.gradient("#26252b", "#3d3c44", true);
        // Subtle cast-iron highlight ridge down the slender post
        P.ink((ctx) => {
          ctx.strokeStyle = "rgba(255,248,230,0.16)";
          ctx.lineWidth = 0.018;
          ctx.beginPath();
          ctx.moveTo(-0.015, 0.18);
          ctx.lineTo(-0.015, 2.16);
          ctx.stroke();
        });
        // Glowing warm beveled lantern glass panes!
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.moveTo(-0.12, 2.24);
          ctx.lineTo(0.12, 2.24);
          ctx.lineTo(0.165, 2.54);
          ctx.lineTo(-0.165, 2.54);
          ctx.closePath();
          ctx.fill();
        }, "#ffea9a");
        // Crisp iron mullion frame inside glass
        P.ink((ctx) => {
          ctx.strokeStyle = "#26252b";
          ctx.lineWidth = 0.026;
          ctx.beginPath();
          ctx.moveTo(0, 2.24);
          ctx.lineTo(0, 2.54);
          ctx.moveTo(-0.14, 2.39);
          ctx.lineTo(0.14, 2.39);
          ctx.stroke();
        });
        // Festive holly & crimson ribbon wreath tied below the lantern head + snow cap!
        paintHollySprig(P, 0, 2.06, 0.16, pal);
        if (pal.winter) {
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            ctx.beginPath();
            ctx.moveTo(-0.25, 2.61);
            ctx.quadraticCurveTo(0, 2.86, 0.25, 2.61);
            ctx.closePath();
            ctx.fill();
          }, { depth: 0.7, shadow: 0.6, lip: 1.15 });
        }
      },
    });
    lamp.add(card);
    addGlueTabs(lamp, 0.24, 0.048);
    if (pal.night) {
      const pl = new THREE.PointLight("#ffcf6e", 1.15, 5.4, 2.0);
      pl.position.set(0, 2.38, 0);
      lamp.add(pl);
    }
    return lamp;
  }

  if (kind === "fence") {
    // Scalloped cut-paper picket fence with snow caps & crimson ribbon bow
    const pts: Pt2[] = [
      [-0.86, 0], [0.86, 0], [0.86, 0.42], [0.74, 0.56], [0.62, 0.42],
      [0.44, 0.42], [0.32, 0.56], [0.20, 0.42], [0.08, 0.42], [0, 0.56],
      [-0.08, 0.42], [-0.20, 0.42], [-0.32, 0.56], [-0.44, 0.42],
      [-0.62, 0.42], [-0.74, 0.56], [-0.86, 0.42],
    ];
    const g = new THREE.Group();
    const card = makeCard(pts, {
      thickness: 0.036,
      seed,
      back: "mirror",
      baseColorHint: pal.cream,
      paint(P) {
        P.fill(pal.cream);
        P.layer((ctx) => {
          ctx.fillStyle = shadePaper(pal.cream, -0.08);
          ctx.fillRect(-0.86, 0.14, 1.72, 0.08);
          ctx.fillRect(-0.86, 0.34, 1.72, 0.08);
        }, { depth: 0.7, shadow: 0.75 });
        paintHollySprig(P, 0, 0.36, 0.12, pal);
      },
    });
    g.add(card);
    addGlueTabs(g, 0.36, 0.036);
    return g;
  }

  if (kind === "sled") {
    // Handcrafted wooden cut-paper snow sled with mini gift box riding on top!
    const g = new THREE.Group();
    const pts: Pt2[] = [
      [-0.46, 0], [0.46, 0], [0.60, 0.12], [0.54, 0.24], [0.44, 0.16],
      [0.44, 0.26], [-0.44, 0.26], [-0.44, 0.14],
    ];
    for (const side of [-1, 1] as const) {
      const rCard = makeCard(pts, {
        thickness: 0.032,
        seed: seed + side,
        back: "mirror",
        baseColorHint: pal.wood,
        paint(P) {
          P.fill(pal.wood);
          P.layer((ctx) => {
            ctx.fillStyle = pal.crimson;
            ctx.fillRect(-0.44, 0.18, 0.88, 0.08);
          }, { depth: 0.65, shadow: 0.7 });
        },
      });
      rCard.position.z = side * 0.18;
      g.add(rCard);
    }
    const deck = makeCard(paperShape.rect(0.84, 0.40), {
      thickness: 0.032,
      seed: seed + 5,
      back: "mirror",
      folds: [],
      baseColorHint: pal.wood,
      paint(P) {
        P.fill(shadePaper(pal.wood, 0.12));
      },
    });
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(0, 0.25, 0.20);
    g.add(deck);
    const miniGift = foldedGiftBox(0.26, 0.24, 0.24, pal.flowerLead, pal.flowerGold, seed + 8);
    miniGift.position.set(-0.08, 0.27, 0);
    miniGift.rotation.y = 0.22;
    g.add(miniGift);
    return g;
  }

  if (kind === "firewood") {
    // Clean parallel 2-layer stacked cut-paper log pile (ZERO cross-slice!)
    const pts: Pt2[] = [[-0.42, 0], [0.42, 0], [0.36, 0.26], [0.22, 0.44], [-0.22, 0.44], [-0.36, 0.26]];
    return fanCard(pts, {
      thickness: 0.044,
      seed,
      rearScale: 1.04,
      rearShift: 0.10,
      dz: -0.10,
      glueTabs: true,
      baseColorHint: pal.wood,
      paint(P) {
        P.fill(shadePaper(pal.wood, -0.22));
        for (const [lx, ly] of [
          [-0.24, 0.10], [0, 0.10], [0.24, 0.10],
          [-0.14, 0.26], [0.14, 0.26], [0, 0.39],
        ] as const) {
          P.layer((ctx) => {
            ctx.fillStyle = "#e0c294";
            ctx.beginPath();
            ctx.arc(lx, ly, 0.10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = pal.wood;
            ctx.lineWidth = 0.028;
            ctx.stroke();
          }, { depth: 0.75, shadow: 0.85, lip: 1.0 });
        }
        if (pal.winter) {
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            ctx.beginPath();
            ctx.ellipse(0, 0.46, 0.24, 0.07, 0, 0, Math.PI * 2);
            ctx.fill();
          }, { depth: 0.7, shadow: 0.6, lip: 1.1 });
        }
      },
    });
  }

  if (kind === "snowman") {
    // Charming, plump, smoothly-rounded multi-layer 3D paper-doll snowman!
    // Build smooth 3-tiered curved snowball silhouette (zero blocky hexagonal corners!)
    const rightSide: Pt2[] = [[0.24, 0]];
    // Bottom plump snowball (center y=0.28, rx=0.40, ry=0.28)
    for (let i = 0; i <= 10; i++) {
      const a = -0.55 + (i / 10) * 1.95;
      rightSide.push([Math.cos(a) * 0.40, 0.28 + Math.sin(a) * 0.28]);
    }
    // Middle cozy snowball (center y=0.66, rx=0.31, ry=0.23)
    for (let i = 0; i <= 8; i++) {
      const a = -0.75 + (i / 8) * 1.85;
      rightSide.push([Math.cos(a) * 0.31, 0.66 + Math.sin(a) * 0.23]);
    }
    // Round joyful head (center y=1.00, rx=0.24, ry=0.21)
    for (let i = 0; i <= 8; i++) {
      const a = -0.65 + (i / 8) * 1.75;
      rightSide.push([Math.cos(a) * 0.24, 1.00 + Math.sin(a) * 0.21]);
    }
    // Classic jaunty top hat brim + crown
    rightSide.push([0.33, 1.15], [0.33, 1.23], [0.21, 1.24], [0.23, 1.54]);

    const pts: Pt2[] = [...rightSide];
    for (let i = rightSide.length - 1; i >= 0; i--) {
      pts.push([-rightSide[i][0], rightSide[i][1]]);
    }

    const g = new THREE.Group();
    const card = makeCard(pts, {
      thickness: 0.085,
      seed,
      back: "mirror",
      baseColorHint: pal.snow,
      paint(P) {
        P.gradient("#dce5f2", "#ffffff", true);
        // Soft snowball shading dimples separating bottom / belly / head spheres!
        P.layer((ctx) => {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.ellipse(0, 0.30, 0.36, 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.85, shadow: 0.75, lip: 1.15 });
        P.layer((ctx) => {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.ellipse(0, 0.67, 0.28, 0.20, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.85, shadow: 0.8, lip: 1.15 });
        P.layer((ctx) => {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.ellipse(0, 1.00, 0.22, 0.19, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.85, shadow: 0.8, lip: 1.15 });

        // Cozy crimson & cream striped knit scarf with fringed dangling tail!
        P.layer((ctx) => {
          ctx.fillStyle = pal.crimson;
          ctx.beginPath();
          ctx.roundRect(-0.24, 0.78, 0.48, 0.12, 0.05);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(0.08, 0.50, 0.12, 0.32, 0.04);
          ctx.fill();
        }, { depth: 0.95, shadow: 0.95, lip: 1.15 });
        P.ink((ctx) => {
          ctx.strokeStyle = pal.cream;
          ctx.lineWidth = 0.025;
          for (const sy of [0.58, 0.68]) {
            ctx.beginPath();
            ctx.moveTo(0.09, sy);
            ctx.lineTo(0.19, sy);
            ctx.stroke();
          }
        });

        // Bold classic top hat with red holly ribbon band!
        P.layer((ctx) => {
          ctx.fillStyle = "#2b2a34";
          ctx.beginPath();
          ctx.roundRect(-0.33, 1.15, 0.66, 0.09, 0.03);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-0.20, 1.23);
          ctx.lineTo(0.20, 1.23);
          ctx.lineTo(0.23, 1.54);
          ctx.lineTo(-0.23, 1.54);
          ctx.closePath();
          ctx.fill();
        }, { depth: 0.9, shadow: 0.95, lip: 1.0 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.crimson;
          ctx.fillRect(-0.205, 1.23, 0.41, 0.08);
        }, { depth: 0.75, shadow: 0.7 });
        paintHollySprig(P, 0.09, 1.28, 0.095, pal);

        // Rosy blush cheeks, twinkling big coal eyes, happy dotted smile & flower belly button!
        P.layer((ctx) => {
          ctx.fillStyle = "rgba(236,134,126,0.52)";
          ctx.beginPath();
          ctx.ellipse(-0.12, 0.97, 0.045, 0.032, 0, 0, Math.PI * 2);
          ctx.ellipse(0.12, 0.97, 0.045, 0.032, 0, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.3, shadow: 0.2, lip: 0.2 });

        P.ink((ctx) => {
          ctx.fillStyle = pal.ink;
          ctx.beginPath();
          ctx.arc(-0.08, 1.04, 0.032, 0, Math.PI * 2);
          ctx.arc(0.08, 1.04, 0.032, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(-0.088, 1.052, 0.011, 0, Math.PI * 2);
          ctx.arc(0.072, 1.052, 0.011, 0, Math.PI * 2);
          ctx.fill();
          // Joyful coal-dot smile!
          ctx.fillStyle = pal.ink;
          for (let k = -2; k <= 2; k++) {
            const sx = k * 0.038;
            const sy = 0.92 + Math.abs(k) * Math.abs(k) * 0.008;
            ctx.beginPath();
            ctx.arc(sx, sy, 0.014, 0, Math.PI * 2);
            ctx.fill();
          }
          // Coal buttons
          ctx.beginPath();
          ctx.arc(0, 0.56, 0.034, 0, Math.PI * 2);
          ctx.arc(0, 0.36, 0.036, 0, Math.PI * 2);
          ctx.fill();
        });
        paintPaperBlossom(P, -0.02, 0.69, 0.085, pal.flowerLead, pal.flowerGold, 5, 0.2);
      },
    });

    // Separate raised 3D orange carrot nose card popping forward in Z + cute waving twig arms!
    const nosePts: Pt2[] = [[-0.03, -0.035], [0.22, -0.005], [-0.03, 0.035]];
    const nose = makeCard(nosePts, {
      thickness: 0.028,
      seed: seed + 19,
      back: "mirror",
      folds: [],
      baseColorHint: "#ef7e24",
      paint(P) {
        P.gradient("#d66014", "#f89836", false);
      },
    });
    nose.position.set(0.01, 0.99, 0.062);
    nose.rotation.y = -0.35;

    const twigPts: Pt2[] = [[0, -0.022], [0.34, 0.14], [0.38, 0.22], [0.34, 0.24], [0.28, 0.16], [0.36, 0.08], [0.33, 0.05], [0, 0.022]];
    for (const side of [-1, 1] as const) {
      const arm = makeCard(twigPts, {
        thickness: 0.026,
        seed: seed + 25 + side,
        back: "mirror",
        folds: [],
        baseColorHint: pal.wood,
        paint(P) {
          P.fill(pal.wood);
        },
      });
      arm.position.set(side * 0.26, 0.68, 0.01);
      if (side < 0) arm.rotation.y = Math.PI;
      g.add(arm);
    }

    g.add(card, nose);
    addGlueTabs(g, 0.28, 0.085);
    return g;
  }

  if (kind === "signpost") {
    const pts: Pt2[] = [
      [-0.10, 0], [0.10, 0], [0.06, 0.82], [0.56, 0.86], [0.68, 1.00], [0.54, 1.14],
      [0.06, 1.14], [0.06, 1.48], [-0.06, 1.48], [-0.06, 1.24],
      [-0.54, 1.24], [-0.66, 1.10], [-0.52, 0.96], [-0.06, 0.96], [-0.06, 0.14],
    ];
    const g = new THREE.Group();
    const card = makeCard(pts, {
      thickness: 0.042,
      seed,
      back: "mirror",
      baseColorHint: pal.crimson,
      paint(P) {
        // Candy-cane striped wooden post
        P.fill(pal.cream);
        P.ink((ctx) => {
          ctx.fillStyle = pal.crimson;
          for (let y = 0.04; y < 1.5; y += 0.16) {
            ctx.fillRect(-0.10, y, 0.20, 0.075);
          }
        });
        // Wooden directional arrow boards
        P.layer((ctx) => {
          ctx.fillStyle = pal.wood;
          ctx.beginPath();
          ctx.moveTo(-0.04, 0.85);
          ctx.lineTo(0.55, 0.88);
          ctx.lineTo(0.66, 1.00);
          ctx.lineTo(0.53, 1.12);
          ctx.lineTo(-0.04, 1.12);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0.04, 0.97);
          ctx.lineTo(-0.51, 0.97);
          ctx.lineTo(-0.64, 1.10);
          ctx.lineTo(-0.53, 1.23);
          ctx.lineTo(0.04, 1.23);
          ctx.closePath();
          ctx.fill();
        }, { depth: 0.85, shadow: 0.9, lip: 1.0 });
        paintHollySprig(P, 0, 1.40, 0.11, pal);
      },
    });
    g.add(card);
    addGlueTabs(g, 0.24, 0.042);
    return g;
  }

  // "arch" — Cut-paper floral archway with real ExtrudeGeometry cutout opening!
  const aw = 2.45;
  const ah = 2.45;
  const archPts = paperShape.arch(aw, ah);
  const archHole = paperShape.archHole(aw, ah, 0.46);
  const g = new THREE.Group();
  const card = makeCard(archPts, {
    thickness: 0.056,
    seed,
    back: "mirror",
    holes: [archHole],
    baseColorHint: pal.pineMid,
    glowColor: pal.glow,
    glowIntensity: 1.9,
    paint(P) {
      P.gradient(pal.pineDark, pal.pineMid, true);
      // Leafy evergreen & floral garland wrapping the entire arch ring!
      const archR = aw * 0.5 - 0.22;
      const archY = ah - aw * 0.5;
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI;
        const fx = Math.cos(a) * archR;
        const fy = archY + Math.sin(a) * archR;
        const bs = pal.bloomStyles[i % pal.bloomStyles.length];
        paintPaperBlossom(
          P,
          fx,
          fy,
          0.17,
          bs.color,
          bs.center,
          6,
          i * 0.7,
          bs,
        );
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.arc(fx * 0.86, fy - 0.04, 0.042, 0, Math.PI * 2);
          ctx.fill();
        }, "#ffe58c");
      }
      for (const side of [-1, 1]) {
        paintPaperBlossom(P, side * (aw * 0.5 - 0.23), 0.52, 0.15, pal.flowerLead, pal.flowerGold, 5, side);
        paintPaperBlossom(P, side * (aw * 0.5 - 0.23), 0.96, 0.15, pal.flowerAlt, pal.flowerGold, 5, -side);
      }
    },
  });
  g.add(card);
  addGlueTabs(g, 0.44, 0.056);
  return g;
}

// ---------------------------------------------------------------------------
// 11. WIDE 48×48 CONTINUOUS PRINTED FIBROUS CARDSTOCK GROUND PAGE
// ---------------------------------------------------------------------------
export function makePaperGroundPage(
  pal: PaperPalette,
  variant: PapercraftSceneId,
  seed = 900,
): THREE.Mesh {
  const stock = getPaperStock();
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  const r = prng(seed);

  // Soft radial paper wash across the 48×48 world page
  const bg = g.createRadialGradient(S * 0.5, S * 0.48, S * 0.06, S * 0.5, S * 0.5, S * 0.56);
  bg.addColorStop(0, pal.groundLight);
  bg.addColorStop(0.7, mixHex(pal.groundLight, pal.groundDark, 0.55));
  bg.addColorStop(1, pal.groundDark);
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);

  // Sculpted organic contour patches (snowdrifts or sunlit meadow glades)
  for (let i = 0; i < 16; i++) {
    const cx = S * (0.14 + r() * 0.72);
    const cy = S * (0.14 + r() * 0.72);
    const rx = S * (0.08 + r() * 0.14);
    const ry = rx * (0.55 + r() * 0.35);
    g.fillStyle = i % 2 === 0 ? rgbaHex(pal.snow, pal.winter ? 0.30 : 0.12) : rgbaHex(pal.groundDark, 0.20);
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // Winding handcrafted paper lane / garden walkway with warm stone stepping tiles
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = rgbaHex(pal.ink, 0.22);
  g.lineWidth = 68;
  g.beginPath();
  g.moveTo(S * 0.50, S * 0.94);
  g.bezierCurveTo(S * 0.42, S * 0.72, S * 0.58, S * 0.54, S * 0.50, S * 0.36);
  g.bezierCurveTo(S * 0.44, S * 0.22, S * 0.54, S * 0.14, S * 0.50, S * 0.04);
  g.stroke();

  g.strokeStyle = pal.pathColor;
  g.lineWidth = 58;
  g.stroke();

  // Central village plaza / floral circle
  g.fillStyle = mixHex(pal.pathColor, pal.snow, 0.28);
  g.beginPath();
  g.ellipse(S * 0.50, S * 0.50, S * 0.12, S * 0.10, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = rgbaHex(pal.ink, 0.22);
  g.lineWidth = 3;
  g.stroke();

  // Stepping cobbles along the path
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const px = S * (0.50 + Math.sin(t * Math.PI * 2.4) * 0.045);
    const py = S * (0.10 + t * 0.80);
    g.fillStyle = rgbaHex(shadePaper(pal.pathColor, (r() - 0.5) * 0.25), 0.78);
    g.beginPath();
    g.ellipse(px + (r() - 0.5) * 18, py, 12 + r() * 8, 7 + r() * 5, r() * 0.5, 0, Math.PI * 2);
    g.fill();
  }

  // Printed icy pond on the left glade in winter scenes (looks like blue gouache paper inlay!)
  if (pal.winter && (variant === "papercraftSnowVillage" || variant === "papercraftSantaSleigh")) {
    g.save();
    g.fillStyle = pal.night ? "#5c7ca8" : "#9dc0dc";
    g.beginPath();
    g.ellipse(S * 0.30, S * 0.56, S * 0.095, S * 0.062, -0.25, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = rgbaHex(pal.snow, 0.85);
    g.lineWidth = 7;
    g.stroke();
    // Crisp skating-ice sheen strokes
    g.strokeStyle = "rgba(255,255,255,0.45)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(S * 0.25, S * 0.54);
    g.lineTo(S * 0.33, S * 0.52);
    g.moveTo(S * 0.27, S * 0.58);
    g.lineTo(S * 0.35, S * 0.56);
    g.stroke();
    g.restore();
  }

  // Pressed ink speckles, tiny botanical wildflower dots & delicate pop-up book fold crease!
  for (let i = 0; i < 160; i++) {
    const fx = r() * S;
    const fy = r() * S;
    g.fillStyle =
      i % 3 === 0
        ? rgbaHex(pal.flowerLead, 0.38)
        : i % 3 === 1
          ? rgbaHex(pal.flowerAlt, 0.42)
          : rgbaHex(pal.pineMid, 0.28);
    g.beginPath();
    g.arc(fx, fy, 2.2 + r() * 3.5, 0, Math.PI * 2);
    g.fill();
  }

  // Subtle horizontal book center-fold crease line (signature pop-up book detail!)
  const crease = g.createLinearGradient(0, S * 0.492, 0, S * 0.508);
  crease.addColorStop(0, "rgba(42,24,10,0)");
  crease.addColorStop(0.5, "rgba(42,24,10,0.16)");
  crease.addColorStop(1, "rgba(42,24,10,0)");
  g.fillStyle = crease;
  g.fillRect(0, S * 0.492, S, S * 0.016);

  // Multiply tactile paper fiber sheet across entire 1024×1024 printed page
  g.save();
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 0.42;
  const pat = g.createPattern(stock.sheet, "repeat");
  if (pat) {
    g.fillStyle = pat;
    g.fillRect(0, 0, S, S);
  }
  g.restore();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const nrm = stock.normalMap.clone();
  nrm.needsUpdate = true;
  nrm.repeat.set(16, 16);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(52, 64),
    createPaperMaterial({ map, normalMap: nrm, normalScale: 0.48 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.005;
  ground.receiveShadow = true;
  return ground;
}

// ---------------------------------------------------------------------------
// 12. 3D SPINNING KIRIGAMI CUT-PAPER SNOWFLAKES + FLUTTERING PAPER PETALS
// ---------------------------------------------------------------------------
export function makeKirigamiAtmosphere(
  pal: PaperPalette,
  count = 90,
  area = 18,
  height = 9.5,
  seed = 999,
): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  const r = prng(seed);
  const stock = getPaperStock();
  const snowTex = getKirigamiSnowflakeTexture();

  const flakeGeo = new THREE.PlaneGeometry(0.28, 0.28);
  const flakeMat = createPaperMaterial({
    color: "#ffffff",
    map: snowTex,
    side: THREE.DoubleSide,
    alphaTest: 0.35,
    emissive: pal.night ? "#d8e6ff" : "#fffbf0",
    emissiveIntensity: pal.night ? 0.35 : 0.14,
  });

  const petalPts: Pt2[] = [
    [0, 0], [0.09, 0.06], [0.10, 0.17], [0, 0.23], [-0.10, 0.17], [-0.09, 0.06],
  ];
  const petalShape = new THREE.Shape(petalPts.map(([x, y]) => new THREE.Vector2(x, y)));
  const petalGeo = new THREE.ShapeGeometry(petalShape);
  const petalMatLead = createPaperMaterial({
    color: pal.flowerLead,
    map: stock.map,
    side: THREE.DoubleSide,
  });
  const petalMatAlt = createPaperMaterial({
    color: pal.flowerAlt,
    map: stock.map,
    side: THREE.DoubleSide,
  });

  const particles: {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    speed: number;
    sway: number;
    ph: number;
    spinX: number;
    spinY: number;
    spinZ: number;
  }[] = [];

  for (let i = 0; i < count; i++) {
    const isPetal = pal.hasDandelion ? i % 3 === 0 : !pal.winter ? i % 5 !== 0 : i % 4 === 0;
    const mesh = new THREE.Mesh(
      isPetal ? petalGeo : flakeGeo,
      isPetal
        ? pal.hasDandelion
          ? flakeMat
          : (i % 2 === 0 ? petalMatLead : petalMatAlt)
        : flakeMat,
    );
    const sc = isPetal ? 0.65 + r() * 0.55 : 0.72 + r() * 0.78;
    mesh.scale.setScalar(sc);
    const x = (r() - 0.5) * area;
    const y = 0.6 + r() * height;
    const z = (r() - 0.5) * area;
    mesh.position.set(x, y, z);
    g.add(mesh);
    particles.push({
      mesh,
      x,
      y,
      z,
      speed: 0.35 + r() * 0.42,
      sway: 0.25 + r() * 0.45,
      ph: r() * Math.PI * 2,
      spinX: (r() - 0.5) * 1.4,
      spinY: (r() - 0.5) * 2.2,
      spinZ: (r() - 0.5) * 1.2,
    });
  }

  const update = (t: number) => {
    for (const p of particles) {
      const cy = height - ((p.y + t * p.speed) % height) + 0.35;
      p.mesh.position.set(
        p.x + Math.sin(t * 0.9 + p.ph) * p.sway,
        cy,
        p.z + Math.cos(t * 0.75 + p.ph) * p.sway * 0.75,
      );
      p.mesh.rotation.set(t * p.spinX + p.ph, t * p.spinY + p.ph, t * p.spinZ);
    }
  };

  return { group: g, update };
}

// ---------------------------------------------------------------------------
// 13. LAYERED CURVED HORIZON PAPER HILLS / SNOWDRIFTS (4-step depth planes!)
// ---------------------------------------------------------------------------
export function makePaperHorizonHills(pal: PaperPalette, seed = 820): THREE.Group {
  const g = new THREE.Group();
  const r = prng(seed);
  const hillConfigs: { x: number; z: number; w: number; h: number; yaw: number; tint: number }[] = [
    // Far sweeping backdrop mountains (stepped in Z so they read like pop-up theater flats!)
    { x: -7.5, z: -12.8, w: 11.5, h: 3.4, yaw: 0.16, tint: -0.26 },
    { x: 0.4, z: -13.6, w: 13.0, h: 4.0, yaw: 0.0, tint: -0.32 },
    { x: 8.2, z: -12.4, w: 11.2, h: 3.2, yaw: -0.18, tint: -0.24 },
    // Mid-far hills wrapping the left & right flanks
    { x: -11.2, z: -6.8, w: 9.2, h: 2.3, yaw: 0.58, tint: -0.18 },
    { x: 11.4, z: -6.4, w: 9.4, h: 2.4, yaw: -0.56, tint: -0.18 },
    { x: -4.6, z: -9.8, w: 8.6, h: 2.0, yaw: 0.12, tint: -0.12 },
    { x: 4.8, z: -9.6, w: 8.8, h: 2.1, yaw: -0.14, tint: -0.14 },
    // Soft low rolling snowdrifts/meadow berms framing the village perimeter
    { x: -10.5, z: 1.5, w: 7.4, h: 1.35, yaw: 1.25, tint: -0.06 },
    { x: 10.6, z: 1.8, w: 7.2, h: 1.30, yaw: -1.25, tint: -0.06 },
  ];

  hillConfigs.forEach((hc, idx) => {
    const pts = paperShape.hill(hc.w, hc.h, (idx % 3 - 1) * 0.18, 36);
    const col = pal.winter
      ? mixHex(pal.groundLight, pal.groundDark, Math.min(1, 0.35 - hc.tint))
      : shadePaper(pal.groundLight, hc.tint);
    const card = makeCard(pts, {
      thickness: 0.052,
      seed: seed + idx * 7,
      back: "mirror",
      baseColorHint: col,
      paint(P) {
        P.gradient(shadePaper(col, -0.16), col, true);
        if (pal.winter) {
          P.layer((ctx) => {
            ctx.fillStyle = pal.snow;
            ctx.beginPath();
            ctx.ellipse(0, hc.h * 0.86, hc.w * 0.28, hc.h * 0.24, 0, 0, Math.PI * 2);
            ctx.fill();
          }, { depth: 0.8, shadow: 0.6, lip: 1.1 });
        } else {
          // Distant meadow flower dabs
          P.layer((ctx) => {
            ctx.fillStyle = rgbaHex(pal.flowerAlt, 0.65);
            for (let k = 0; k < 8; k++) {
              ctx.beginPath();
              ctx.arc((r() - 0.5) * hc.w * 0.62, 0.22 + r() * hc.h * 0.45, 0.08 + r() * 0.06, 0, Math.PI * 2);
              ctx.fill();
            }
          }, { depth: 0.5, shadow: 0.4 });
        }
      },
    });
    card.position.set(hc.x, 0, hc.z);
    card.rotation.y = hc.yaw;
    g.add(card);
  });

  return g;
}

// ---------------------------------------------------------------------------
// 14. PATTERNED FOLDED-PAPER HERO CHRISTMAS GIFT BOX OVERFLOWING WITH FLOWERS
//     (Activated whenever a papercraft prompt names a Christmas gift/present!)
// ---------------------------------------------------------------------------
export function makePaperHeroGiftBox3D(pal: PaperPalette, seed = 940): THREE.Group {
  const g = new THREE.Group();
  const design = pal.presentDesign ?? "snowflake";
  const baseCol =
    design === "starry"
      ? "#233a6b"
      : design === "kraft" || design === "gingerbread" || design === "reindeer" || design === "sack"
        ? "#a67549"
        : design === "tartan"
          ? "#1f5a40"
          : design === "snowman"
            ? pal.snow
            : pal.wrapColor;
  const accentCol =
    design === "starry" || design === "ornament"
      ? pal.flowerGold
      : design === "candystripe" || design === "knit" || design === "gingerbread"
        ? pal.cream
        : pal.ribbonColor;

  const w = 0.42, h = 0.34, d = 0.40;
  const body = foldedBoxTube(w, h, d, {
    seed,
    baseColorHint: baseCol,
    paint(P) {
      const { box } = P;
      P.gradient(shadePaper(baseCol, -0.14), baseCol, true);
      if (design === "candystripe") {
        P.layer((ctx) => {
          ctx.fillStyle = pal.crimson;
          for (let x = box.x0 - 0.2; x < box.x1 + 0.2; x += 0.14) {
            ctx.beginPath();
            ctx.moveTo(x, box.y0);
            ctx.lineTo(x + 0.06, box.y0);
            ctx.lineTo(x + 0.18, box.y1);
            ctx.lineTo(x + 0.12, box.y1);
            ctx.closePath();
            ctx.fill();
          }
        }, { depth: 0.65, shadow: 0.5 });
      } else if (design === "tartan") {
        P.layer((ctx) => {
          ctx.fillStyle = rgbaHex(pal.crimson, 0.72);
          ctx.fillRect(box.x0, box.y0 + box.h * 0.28, box.w, 0.07);
          ctx.fillRect(box.x0 + box.w * 0.28, box.y0, 0.07, box.h);
          ctx.fillStyle = pal.flowerGold;
          ctx.fillRect(box.x0, box.y0 + box.h * 0.65, box.w, 0.025);
          ctx.fillRect(box.x0 + box.w * 0.65, box.y0, 0.025, box.h);
        }, { depth: 0.6, shadow: 0.5 });
      } else if (design === "starry") {
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          for (const [sx, sy] of [[-0.14, 0.14], [0.14, 0.30], [-0.12, 0.32], [0.15, 0.12]] as const) {
            ctx.beginPath();
            ctx.arc(sx, sy, 0.035, 0, Math.PI * 2);
            ctx.fill();
          }
        }, { depth: 0.65, shadow: 0.5 });
      }
      // Classic folded satin ribbon vertical + horizontal band!
      P.layer((ctx) => {
        ctx.fillStyle = accentCol;
        ctx.fillRect(-0.045, box.y0, 0.09, box.h);
        ctx.fillRect(box.x0, box.y0 + box.h * 0.44, box.w, 0.075);
      }, { depth: 0.85, shadow: 0.8, lip: 1.1 });
    },
    lidPaint(P) {
      P.fill(shadePaper(baseCol, -0.25));
    },
  });
  g.add(body);

  // Tilted open gift box lid resting playfully beside the box
  const lid = foldedGiftBox(w + 0.04, 0.08, d + 0.04, baseCol, accentCol, seed + 11);
  lid.position.set(0.28, 0.0, 0.12);
  lid.rotation.set(0.18, -0.45, -0.28);
  g.add(lid);

  // Overflowing cut-paper floral bouquet bursting up out of the open box!
  const bloomTop = makePaperFlowerCluster(pal, 0.32, seed + 22, true);
  bloomTop.position.set(0, h - 0.03, 0);
  g.add(bloomTop);

  return g;
}

// ---------------------------------------------------------------------------
// 15. HANDCRAFTED CUT-PAPER TWIN-STEM FLORAL HEART (for "two flowers bending into a heart")
// ---------------------------------------------------------------------------
export function makePaperHeartStems3D(pal: PaperPalette, seed = 960): THREE.Group {
  const g = new THREE.Group();
  const pts: Pt2[] = [
    [-0.12, 0], [0.12, 0], [0.22, 0.28], [0.46, 0.52], [0.48, 0.78],
    [0.32, 0.96], [0.12, 0.94], [0, 0.80], [-0.12, 0.94], [-0.32, 0.96],
    [-0.48, 0.78], [-0.46, 0.52], [-0.22, 0.28],
  ];
  const card = fanCard(pts, {
    thickness: 0.036,
    seed,
    rearScale: 1.05,
    rearShift: 0.08,
    dz: -0.09,
    glueTabs: true,
    baseColorHint: pal.grassMid,
    paint(P) {
      P.fill(rgbaHex(pal.snow, 0.0));
      // Twin arching leafy botanical stems forming a clear heart silhouette!
      P.layer((ctx) => {
        ctx.strokeStyle = pal.grassDark;
        ctx.lineWidth = 0.065;
        ctx.lineCap = "round";
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, 0.02);
          ctx.bezierCurveTo(dir * 0.46, 0.34, dir * 0.54, 0.88, dir * 0.14, 0.84);
          ctx.stroke();
        }
      }, { depth: 0.8, shadow: 0.85, lip: 1.0 });
      // Twin hero flowers leaning together at the heart crest!
      const b0 = pal.bloomStyles[0];
      const b1 = pal.bloomStyles[1 % pal.bloomStyles.length];
      paintPaperBlossom(P, -0.17, 0.78, 0.22, b0.color, b0.center, 6, 0.2, b0);
      paintPaperBlossom(P, 0.17, 0.78, 0.22, b1.color, b1.center, 6, -0.2, b1);
    },
  });
  g.add(card);
  return g;
}
