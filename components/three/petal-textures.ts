// Procedural artistic petal texture & physical material engine for Aphrodite.
// Works GLOBALLY across every flower species (classic & mythic), single stems, wrapped bouquets, vases,
// meadows, Giant Oak flower planets, character-held blooms, wind-shedding petals, AND plucked individual petals!
//
// Finishes:
//   - "broken"     : Realistic torn/notched weathered petals with alpha-cutout ragged edges + dry curled brown margins (3 variants per bloom!)
//   - "flame"      : Blazing molten throat -> flickering fire tongues -> charred singed ember tips with glowing veins
//   - "autumn"     : Warm maple crimson, burnt sienna & golden ochre fall foliage gradient with reticulated dark veins & crisp freckles
//   - "kintsugi"   : Porcelain/velvet petals fractured with shimmering liquid 24k gold seam veins + embossed relief
//   - "frosted"    : Crystalline ice lace & fractal 60-degree dendritic hoarfrost ferns creeping inward from icy silver rims
//   - "galaxy"     : Deep cosmic nebula cloud swirls speckled with luminous stardust & twinkling 4-point star sparkles
//   - "marbled"    : Fluid-art Ebru painted pigment swirls blending the flower's tone with cream & metallic veins (3 variants per bloom!)
//   - "pressed"    : Vintage dried herbarium parchment patina with prominent lacy skeletal veins & matte botanical grain
//   - "randomized" : Seeded petal-by-petal & bloom-by-bloom mix of artistic procedural textures harmonized with the flower's palette (4 variants per bloom!)
import * as THREE from "three";
import { paint, random } from "./flora";
import type { PetalFinish, Tone } from "@/lib/flower-spec";

export type PetalFinishSpec = {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  alphaTest: number;
  roughness: number;
  metalness: number;
  sheen: number;
  sheenRoughness: number;
  emissive: THREE.Color;
  emissiveIntensity: number;
  bumpScale: number;
  clearcoat: number;
  clearcoatRoughness: number;
};

/** How many distinct per-petal texture variants each finish generates (cached per tone, zero per-frame work). */
export function finishVariantCount(finish: PetalFinish): number {
  if (finish === "randomized") return 4;
  if (finish === "broken" || finish === "marbled") return 3;
  return 1;
}

function drawBaseVeins(
  g: CanvasRenderingContext2D,
  s: number,
  rnd: () => number,
  count: number,
  style: string,
  width: number,
) {
  g.strokeStyle = style;
  for (let k = 0; k < count; k++) {
    const spread = k / Math.max(1, count - 1);
    g.lineWidth = width * (0.55 + rnd() * 0.9);
    g.beginPath();
    g.moveTo(s * (0.5 + (rnd() - 0.5) * 0.08), s);
    g.quadraticCurveTo(
      s * (0.5 + (spread - 0.5) * 0.55),
      s * 0.55,
      s * (spread + (rnd() - 0.5) * 0.06),
      -4,
    );
    g.stroke();
  }
}

function drawBasePetalFill(g: CanvasRenderingContext2D, s: number, tone: Tone, rnd: () => number) {
  const length = g.createLinearGradient(0, s, 0, 0);
  length.addColorStop(0, tone.base);
  length.addColorStop(0.28, tone.body);
  length.addColorStop(0.74, tone.body);
  length.addColorStop(1, tone.edge);
  g.fillStyle = length;
  g.fillRect(0, 0, s, s);

  const sides = g.createLinearGradient(0, 0, s, 0);
  sides.addColorStop(0, tone.edge + "99");
  sides.addColorStop(0.2, tone.edge + "00");
  sides.addColorStop(0.8, tone.edge + "00");
  sides.addColorStop(1, tone.edge + "99");
  g.fillStyle = sides;
  g.fillRect(0, 0, s, s);

  drawBaseVeins(g, s, rnd, 64, tone.vein + "28", 1.25);
  drawBaseVeins(g, s, rnd, 24, "#ffffff14", 0.75);
}

function hexToRgb(hex: string) {
  const c = new THREE.Color(hex);
  return { r: Math.round(c.r * 255), g: Math.round(c.g * 255), b: Math.round(c.b * 255) };
}

function rgba(hex: string, a: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

/** Smooth 1D value noise for organic torn silhouettes & flame tongues. */
function makeNoise1D(rnd: () => number, steps = 48) {
  const table = Array.from({ length: steps + 2 }, () => rnd());
  return (x: number) => {
    const f = Math.max(0, Math.min(steps - 0.001, x * steps));
    const i = Math.floor(f);
    const t = f - i;
    const u = t * t * (3 - 2 * t);
    return table[i] * (1 - u) + table[i + 1] * u;
  };
}

/**
 * Generates realistic jagged torn-edge alpha profile yCut(u) + split V-notches + frayed holes
 * so both the albedo alpha cutout AND the relief bumpMap align pixel-for-pixel!
 */
function buildBrokenMask(s: number, rnd: () => number, variant: number) {
  const n1 = makeNoise1D(rnd, 24);
  const n2 = makeNoise1D(rnd, 64);
  const n3 = makeNoise1D(rnd, 128);
  // 2–3 dramatic V-shaped natural vein splits tearing inward from the top rim (v=1 -> y=0 in canvas)
  const splitCount = 2 + (variant % 2);
  const splits = Array.from({ length: splitCount }, (_, i) => {
    const baseU = (i + 0.45 + (rnd() - 0.5) * 0.42) / splitCount;
    return {
      u: Math.max(0.14, Math.min(0.86, baseU)),
      depth: s * (0.2 + rnd() * 0.24),
      width: 0.032 + rnd() * 0.044,
      slant: (rnd() - 0.5) * 0.045,
    };
  });
  // Side edge tears along left/right margins (mid-upper petal)
  const sideNotch = {
    side: variant % 2 === 0 ? 0 : 1,
    vCenter: 0.46 + rnd() * 0.26,
    vSpan: 0.08 + rnd() * 0.07,
    depth: s * (0.09 + rnd() * 0.1),
  };
  // 1–2 tiny organic weathered pinholes near the upper third
  const holes = Array.from({ length: 1 + (variant % 2) }, () => ({
    x: s * (0.22 + rnd() * 0.56),
    y: s * (0.2 + rnd() * 0.26),
    rx: s * (0.018 + rnd() * 0.022),
    ry: s * (0.028 + rnd() * 0.038),
    ang: (rnd() - 0.5) * 0.7,
  }));

  const topCutY = new Float32Array(s + 1);
  for (let x = 0; x <= s; x++) {
    const u = x / s;
    // Jagged macro + fine micro paper-tear edge at the petal tip (y=0 is petal tip v=1)
    let cut =
      s * (0.045 + 0.095 * n1(u) + 0.045 * n2(u) + 0.02 * n3(u)) +
      s * 0.035 * Math.pow(Math.abs(u - 0.5) * 2, 1.8);
    for (const sp of splits) {
      const dist = Math.abs(u - sp.u) / sp.width;
      if (dist < 1) {
        // Sharp jagged V-tear following petal veins
        const jag = 0.82 + 0.36 * n3((u * 3.1 + 0.2) % 1);
        cut += sp.depth * Math.pow(1 - dist, 1.45) * jag;
      }
    }
    topCutY[x] = Math.min(s * 0.56, cut);
  }
  return { topCutY, splits, sideNotch, holes };
}

function drawBrokenPetal(tone: Tone, variant: number, seed: number): PetalFinishSpec {
  const rnd = random(seed + variant * 137 + 19);
  const mask = buildBrokenMask(512, rnd, variant);
  const body = new THREE.Color(tone.body);
  const pale = body.r * 0.3 + body.g * 0.59 + body.b * 0.11 > 0.84;

  const map = paint(512, (g, s) => {
    drawBasePetalFill(g, s, tone, rnd);

    // Subtle organic weathered bruising & delicate dry vein darkening near upper torn half
    const bruise = g.createLinearGradient(0, 0, 0, s * 0.62);
    bruise.addColorStop(0, "rgba(54, 28, 18, 0.34)");
    bruise.addColorStop(0.42, "rgba(82, 46, 26, 0.14)");
    bruise.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = bruise;
    g.fillRect(0, 0, s, s * 0.62);

    // Fine delicate tear-stress cracks radiating slightly below each V-split
    g.strokeStyle = "rgba(48, 22, 14, 0.42)";
    g.lineCap = "round";
    for (const sp of mask.splits) {
      const sx = sp.u * s;
      const sy = mask.topCutY[Math.round(sx)] ?? s * 0.22;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(sx, sy - 4);
      g.quadraticCurveTo(sx + sp.slant * s, sy + s * 0.09, sx + sp.slant * s * 1.4, sy + s * 0.18);
      g.stroke();
    }

    // Subtle velvety cellular micro-grain
    for (let i = 0; i < 6500; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(35,18,12,0.06)";
      g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5);
    }

    // Realistic dried parchment / curled sepia-umber border right along the torn silhouette!
    const strokeTearRim = (lw: number, col: string, yOff = 0) => {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.lineJoin = "round";
      g.beginPath();
      for (let x = 0; x <= s; x += 2) {
        const y = mask.topCutY[x] + yOff;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    };
    strokeTearRim(13, "rgba(74, 38, 22, 0.48)", 3);
    strokeTearRim(6.5, "rgba(128, 86, 52, 0.62)", 1.5);
    strokeTearRim(2.8, "rgba(38, 18, 11, 0.72)", 0.5);

    // Dry edge rim around weathered pinholes before punching alpha out
    for (const h of mask.holes) {
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.ang);
      g.strokeStyle = "rgba(72, 38, 20, 0.72)";
      g.lineWidth = 4.5;
      g.beginPath();
      g.ellipse(0, 0, h.rx + 1.5, h.ry + 1.5, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    // Carve TRUE jagged alpha-cutout tears using destination-out (crisp alphaTest: 0.45 in WebGL!)
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = "#000000";

    // Top jagged torn silhouette + V-notches
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x <= s; x += 2) g.lineTo(x, mask.topCutY[x]);
    g.lineTo(s, 0);
    g.closePath();
    g.fill();

    // Side margin tear notch
    const sn = mask.sideNotch;
    const cy = (1 - sn.vCenter) * s;
    const spanY = sn.vSpan * s;
    g.beginPath();
    if (sn.side === 0) {
      g.moveTo(0, cy - spanY);
      g.lineTo(sn.depth * 0.65, cy - spanY * 0.3);
      g.lineTo(sn.depth, cy + spanY * 0.05);
      g.lineTo(sn.depth * 0.5, cy + spanY * 0.45);
      g.lineTo(0, cy + spanY);
    } else {
      g.moveTo(s, cy - spanY);
      g.lineTo(s - sn.depth * 0.65, cy - spanY * 0.3);
      g.lineTo(s - sn.depth, cy + spanY * 0.05);
      g.lineTo(s - sn.depth * 0.5, cy + spanY * 0.45);
      g.lineTo(s, cy + spanY);
    }
    g.closePath();
    g.fill();

    // Organic weathered holes
    for (const h of mask.holes) {
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.ang);
      g.beginPath();
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const rj = 0.78 + 0.35 * Math.sin(k * 2.7 + variant);
        const px = Math.cos(a) * h.rx * rj;
        const py = Math.sin(a) * h.ry * rj;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + variant * 137 + 31);
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      drawBaseVeins(g, s, r2, 60, "#c8c8c866", 1.8);
      drawBaseVeins(g, s, r2, 34, "#48484844", 1.2);
      // Raised dry curled ridge along the torn border
      g.strokeStyle = "#e8e8e8b0";
      g.lineWidth = 6;
      g.beginPath();
      for (let x = 0; x <= s; x += 2) {
        const y = mask.topCutY[x] + 2.5;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0.45,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.78,
    sheenRoughness: 0.58,
    emissive: pale ? new THREE.Color("#f8ebd2") : body.clone().lerp(new THREE.Color("#ffffff"), 0.18),
    emissiveIntensity: pale ? 0.2 : 0.06,
    bumpScale: 0.85,
    clearcoat: 0,
    clearcoatRoughness: 0.5,
  };
}

function drawFlamePetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 223);
  const body = new THREE.Color(tone.body);
  // Detect cool hues (blue/lavender) so "blue flame petals" blaze in electric cobalt/cyan fire,
  // while warm/default tones blaze in molten gold -> tangerine -> scarlet -> charred obsidian tips!
  const hsl = { h: 0, s: 0, l: 0 };
  body.getHSL(hsl);
  const isBlueFlame = hsl.s > 0.28 && hsl.h > 0.48 && hsl.h < 0.72;
  const isVioletFlame = hsl.s > 0.25 && hsl.h >= 0.72 && hsl.h < 0.86;

  const coreCol = isBlueFlame ? "#f0fcff" : isVioletFlame ? "#fff0ff" : "#fff7c2";
  const mid1Col = isBlueFlame ? "#48d8ff" : isVioletFlame ? "#e078ff" : "#ffae1c";
  const mid2Col = isBlueFlame ? "#1f68ff" : isVioletFlame ? "#a824e8" : "#eb380c";
  const edgeCol = isBlueFlame ? "#0a1c5c" : isVioletFlame ? "#2e0844" : "#6c0b04";
  const charCol = "#1a0a06";

  const map = paint(512, (g, s) => {
    const grad = g.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0.0, coreCol);
    grad.addColorStop(0.2, mid1Col);
    grad.addColorStop(0.54, mid2Col);
    grad.addColorStop(0.84, edgeCol);
    grad.addColorStop(0.95, charCol);
    grad.addColorStop(1.0, "#0e0503");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);

    // Undulating liquid fire tongues licking upward from base to tip
    const nA = makeNoise1D(rnd, 20);
    const nB = makeNoise1D(rnd, 48);
    for (let layer = 0; layer < 3; layer++) {
      g.beginPath();
      g.moveTo(0, s);
      const reach = layer === 0 ? 0.86 : layer === 1 ? 0.64 : 0.42;
      for (let x = 0; x <= s; x += 4) {
        const u = x / s;
        const tongue =
          Math.sin(u * Math.PI * (5 + layer * 3) + layer * 1.4) * 0.08 +
          (nA((u + layer * 0.27) % 1) - 0.5) * 0.16 +
          (nB((u * 2 + layer * 0.19) % 1) - 0.5) * 0.07;
        const centerBoost = Math.sin(u * Math.PI) * 0.12;
        const y = s * (1 - Math.max(0.08, Math.min(0.94, reach + tongue + centerBoost)));
        g.lineTo(x, y);
      }
      g.lineTo(s, s);
      g.closePath();
      g.fillStyle =
        layer === 0
          ? rgba(mid2Col, 0.58)
          : layer === 1
            ? rgba(mid1Col, 0.62)
            : rgba(coreCol, 0.52);
      g.fill();
    }

    // Incandescent molten vein rivers pulsing from the throat
    drawBaseVeins(g, s, rnd, 44, rgba(coreCol, 0.44), 2.1);
    drawBaseVeins(g, s, rnd, 28, rgba(mid1Col, 0.4), 1.2);

    // Charred ember edge crackle & glowing floating micro-sparks near the singed tip
    for (let i = 0; i < 48; i++) {
      const sx = rnd() * s;
      const sy = rnd() * s * 0.34;
      const r = 1.2 + rnd() * 3.0;
      const sp = g.createRadialGradient(sx, sy, 0, sx, sy, r * 2.2);
      sp.addColorStop(0, coreCol);
      sp.addColorStop(0.45, rgba(mid1Col, 0.8));
      sp.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = sp;
      g.beginPath();
      g.arc(sx, sy, r * 2.2, 0, Math.PI * 2);
      g.fill();
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + 227);
      g.fillStyle = "#7c7c7c";
      g.fillRect(0, 0, s, s);
      drawBaseVeins(g, s, r2, 52, "#dedede75", 2.2);
      drawBaseVeins(g, s, r2, 32, "#38383850", 1.3);
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.46,
    metalness: 0.04,
    sheen: 1.0,
    sheenRoughness: 0.32,
    emissive: new THREE.Color(isBlueFlame ? "#2894ff" : isVioletFlame ? "#b442ff" : "#ff5a14"),
    emissiveIntensity: 0.44,
    bumpScale: 0.8,
    clearcoat: 0.12,
    clearcoatRoughness: 0.38,
  };
}

function drawAutumnPetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 311);
  // Harmonize rich autumn maple/ochre/sienna palette gently with the flower's chosen color
  const baseTone = new THREE.Color(tone.body);
  const gold = new THREE.Color("#e8a832").lerp(baseTone, 0.18);
  const rust = new THREE.Color("#c8521c").lerp(baseTone, 0.25);
  const crimson = new THREE.Color("#881f18").lerp(baseTone, 0.22);
  const umber = new THREE.Color("#4e2412");

  const map = paint(512, (g, s) => {
    const grad = g.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0.0, "#" + gold.getHexString());
    grad.addColorStop(0.32, "#" + rust.getHexString());
    grad.addColorStop(0.72, "#" + crimson.getHexString());
    grad.addColorStop(1.0, "#" + umber.getHexString());
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);

    // Mottled autumn foliage blotches (sunlit golden pockets & russet crimson blush)
    for (let i = 0; i < 48; i++) {
      const cx = rnd() * s;
      const cy = rnd() * s;
      const rad = 22 + rnd() * 68;
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      const pick = rnd();
      const c = pick < 0.38 ? "#f0be4a" : pick < 0.72 ? "#a82418" : "#5e2b14";
      rg.addColorStop(0, rgba(c, 0.26));
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fill();
    }

    // Crisp dried russet side & tip margins
    const sideBurn = g.createLinearGradient(0, 0, s, 0);
    sideBurn.addColorStop(0.0, "rgba(72, 32, 14, 0.65)");
    sideBurn.addColorStop(0.14, "rgba(72, 32, 14, 0)");
    sideBurn.addColorStop(0.86, "rgba(72, 32, 14, 0)");
    sideBurn.addColorStop(1.0, "rgba(72, 32, 14, 0.65)");
    g.fillStyle = sideBurn;
    g.fillRect(0, 0, s, s);

    // Prominent dark branching autumn leaf midrib + secondary & reticulated veins
    g.strokeStyle = "rgba(62, 24, 12, 0.56)";
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(s * 0.5, s);
    g.quadraticCurveTo(s * 0.51, s * 0.5, s * 0.5, 4);
    g.stroke();

    for (let y = s * 0.92; y > s * 0.08; y -= s * 0.09) {
      const t = 1 - y / s;
      const reach = s * (0.46 - 0.1 * t);
      for (const dir of [-1, 1]) {
        g.strokeStyle = "rgba(64, 24, 12, 0.44)";
        g.lineWidth = 2.0 - t * 0.8;
        g.beginPath();
        g.moveTo(s * 0.5, y);
        g.quadraticCurveTo(s * 0.5 + dir * reach * 0.55, y - s * 0.04, s * 0.5 + dir * reach, y - s * 0.15);
        g.stroke();
      }
    }
    drawBaseVeins(g, s, rnd, 46, "rgba(84, 34, 14, 0.24)", 1.0);
    drawBaseVeins(g, s, rnd, 22, "rgba(255, 214, 124, 0.18)", 0.8);

    // Crispy dark autumn leaf freckles & speckles
    for (let i = 0; i < 320; i++) {
      const fx = rnd() * s;
      const fy = rnd() * s * 0.88;
      const fr = 0.8 + rnd() * 2.2;
      g.fillStyle = rnd() > 0.35 ? "rgba(56, 22, 10, 0.42)" : "rgba(240, 190, 74, 0.32)";
      g.beginPath();
      g.arc(fx, fy, fr, 0, Math.PI * 2);
      g.fill();
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + 317);
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      // Prominent embossed autumn leaf veins
      g.strokeStyle = "#d8d8d8b0";
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(s * 0.5, s);
      g.lineTo(s * 0.5, 4);
      g.stroke();
      for (let y = s * 0.92; y > s * 0.08; y -= s * 0.09) {
        const reach = s * 0.44;
        for (const dir of [-1, 1]) {
          g.strokeStyle = "#c4c4c488";
          g.lineWidth = 2.0;
          g.beginPath();
          g.moveTo(s * 0.5, y);
          g.quadraticCurveTo(s * 0.5 + dir * reach * 0.55, y - s * 0.04, s * 0.5 + dir * reach, y - s * 0.15);
          g.stroke();
        }
      }
      for (let i = 0; i < 5500; i++) {
        g.fillStyle = r2() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
        g.fillRect(r2() * s, r2() * s, 2.0, 2.0);
      }
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.76,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.68,
    emissive: new THREE.Color("#7a2d0c"),
    emissiveIntensity: 0.08,
    bumpScale: 1.05,
    clearcoat: 0,
    clearcoatRoughness: 0.5,
  };
}

function drawKintsugiPetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 419);
  const body = new THREE.Color(tone.body);
  const pale = body.r * 0.3 + body.g * 0.59 + body.b * 0.11 > 0.84;

  // Build deterministic branching gold fracture paths shared between albedo & bumpMap
  type Crk = [number, number][];
  const cracks: Crk[] = [];
  const makeCrack = (x0: number, y0: number, ang0: number, steps: number, len: number, depth: number) => {
    const pts: Crk = [[x0, y0]];
    let x = x0;
    let y = y0;
    let ang = ang0;
    for (let i = 0; i < steps; i++) {
      ang += (rnd() - 0.5) * 0.72;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      pts.push([x, y]);
      if (depth < 2 && i > 1 && i < steps - 1 && rnd() < 0.34) {
        makeCrack(x, y, ang + (rnd() > 0.5 ? 0.68 : -0.68), Math.max(3, steps - i), len * 0.84, depth + 1);
      }
    }
    cracks.push(pts);
  };
  makeCrack(512 * 0.5, 512 * 0.96, -Math.PI * 0.5 + (rnd() - 0.5) * 0.3, 15, 34, 0);
  makeCrack(512 * 0.12, 512 * 0.66, -0.35, 12, 36, 0);
  makeCrack(512 * 0.88, 512 * 0.44, Math.PI + 0.38, 12, 35, 0);
  makeCrack(512 * 0.24, 512 * 0.18, 0.55, 10, 34, 0);
  makeCrack(512 * 0.78, 512 * 0.82, -2.35, 11, 34, 0);

  const strokeCracks = (g: CanvasRenderingContext2D, lw: number, style: string) => {
    g.strokeStyle = style;
    g.lineWidth = lw;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const pts of cracks) {
      g.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.stroke();
    }
  };

  const map = paint(512, (g, s) => {
    drawBasePetalFill(g, s, tone, rnd);
    // Porcelain glaze sheen wash
    const glaze = g.createLinearGradient(0, 0, s, s);
    glaze.addColorStop(0, "rgba(255,255,255,0.12)");
    glaze.addColorStop(0.5, "rgba(0,0,0,0)");
    glaze.addColorStop(1, "rgba(20,16,32,0.1)");
    g.fillStyle = glaze;
    g.fillRect(0, 0, s, s);

    // Multi-layered liquid 24k gold kintsugi lacquer inlay (bold museum-grade contrast!)
    strokeCracks(g, 15.0, "rgba(62, 36, 4, 0.62)");
    strokeCracks(g, 10.2, "#b87a10");
    strokeCracks(g, 6.2, "#ffd242");
    strokeCracks(g, 2.6, "#fff8cc");

    // Tiny gold dust splatters flanking the repaired seams
    for (const pts of cracks) {
      for (const [px, py] of pts) {
        if (rnd() < 0.45) {
          g.fillStyle = "rgba(255, 224, 118, 0.72)";
          g.beginPath();
          g.arc(px + (rnd() - 0.5) * 18, py + (rnd() - 0.5) * 18, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      g.fillStyle = "#7a7a7a";
      g.fillRect(0, 0, s, s);
      strokeCracks(g, 9.0, "#383838");
      strokeCracks(g, 4.8, "#f4f4f4");
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.36,
    metalness: 0.22,
    sheen: 0.85,
    sheenRoughness: 0.3,
    emissive: pale ? new THREE.Color("#ffefc2") : new THREE.Color("#d9a432"),
    emissiveIntensity: pale ? 0.2 : 0.14,
    bumpScale: 1.1,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  };
}

function drawFrostedPetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 521);
  const body = new THREE.Color(tone.body);

  const drawFrostBranch = (
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    ang: number,
    len: number,
    depth: number,
    col: string,
  ) => {
    if (depth <= 0 || len < 5) return;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    g.strokeStyle = col;
    g.lineWidth = Math.max(0.7, depth * 0.9);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    // 60-degree crystalline snow-fern side needles
    for (const frac of [0.42, 0.72]) {
      const bx = x + (x2 - x) * frac;
      const by = y + (y2 - y) * frac;
      drawFrostBranch(g, bx, by, ang + Math.PI / 3, len * 0.46, depth - 1, col);
      drawFrostBranch(g, bx, by, ang - Math.PI / 3, len * 0.46, depth - 1, col);
    }
  };

  const map = paint(512, (g, s) => {
    drawBasePetalFill(g, s, tone, rnd);

    // Icy silver-blue hoarfrost rime creeping inward from the tip & outer edges
    const rimTop = g.createLinearGradient(0, 0, 0, s * 0.58);
    rimTop.addColorStop(0.0, "rgba(232, 248, 255, 0.94)");
    rimTop.addColorStop(0.28, "rgba(196, 232, 252, 0.56)");
    rimTop.addColorStop(0.68, "rgba(176, 222, 250, 0.14)");
    rimTop.addColorStop(1.0, "rgba(176, 222, 250, 0)");
    g.fillStyle = rimTop;
    g.fillRect(0, 0, s, s * 0.58);

    const rimSides = g.createLinearGradient(0, 0, s, 0);
    rimSides.addColorStop(0.0, "rgba(228, 246, 255, 0.85)");
    rimSides.addColorStop(0.18, "rgba(208, 238, 255, 0)");
    rimSides.addColorStop(0.82, "rgba(208, 238, 255, 0)");
    rimSides.addColorStop(1.0, "rgba(228, 246, 255, 0.85)");
    g.fillStyle = rimSides;
    g.fillRect(0, 0, s, s);

    // Fractal frost-fern crystal lace sprouting inward from edges
    for (let k = 0; k < 14; k++) {
      const sx = (k / 13) * s;
      drawFrostBranch(g, sx, 4, Math.PI * 0.5 + (rnd() - 0.5) * 0.5, 42 + rnd() * 58, 3, "rgba(244, 252, 255, 0.72)");
    }
    for (let k = 0; k < 6; k++) {
      const sy = s * (0.12 + k * 0.14);
      drawFrostBranch(g, 2, sy, (rnd() - 0.5) * 0.4, 34 + rnd() * 38, 3, "rgba(236, 248, 255, 0.65)");
      drawFrostBranch(g, s - 2, sy, Math.PI + (rnd() - 0.5) * 0.4, 34 + rnd() * 38, 3, "rgba(236, 248, 255, 0.65)");
    }

    // Sparkling diamond frost crystal glints
    for (let i = 0; i < 160; i++) {
      const fx = rnd() * s;
      const fy = rnd() * s * 0.76;
      g.fillStyle = "rgba(255, 255, 255, 0.85)";
      g.fillRect(fx, fy, 1.8, 1.8);
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + 523);
      g.fillStyle = "#7c7c7c";
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 14; k++) {
        drawFrostBranch(g, (k / 13) * s, 4, Math.PI * 0.5, 50 + r2() * 52, 3, "rgba(245,245,245,0.85)");
      }
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = r2() > 0.5 ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)";
        g.fillRect(r2() * s, r2() * s, 2.2, 2.2);
      }
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.34,
    metalness: 0.08,
    sheen: 1.0,
    sheenRoughness: 0.25,
    emissive: body.clone().lerp(new THREE.Color("#bfe8ff"), 0.58),
    emissiveIntensity: 0.18,
    bumpScale: 0.92,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
  };
}

function drawGalaxyPetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 631);
  const accent = new THREE.Color(tone.body);
  const deepSky = new THREE.Color("#07051c").lerp(accent, 0.1);
  const nebulaA = new THREE.Color("#9624ff").lerp(accent, 0.25);
  const nebulaB = new THREE.Color("#14e4ff").lerp(accent, 0.16);

  const map = paint(512, (g, s) => {
    const bg = g.createLinearGradient(0, s, 0, 0);
    bg.addColorStop(0.0, "#" + nebulaA.clone().multiplyScalar(0.55).getHexString());
    bg.addColorStop(0.35, "#" + deepSky.getHexString());
    bg.addColorStop(1.0, "#040210");
    g.fillStyle = bg;
    g.fillRect(0, 0, s, s);

    // Bold sweeping cosmic nebula bands (high-contrast magenta, violet & electric cyan)
    for (let i = 0; i < 42; i++) {
      const cx = rnd() * s;
      const cy = rnd() * s;
      const r = 42 + rnd() * 115;
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      const col = i % 3 === 0 ? "#" + nebulaA.getHexString() : i % 3 === 1 ? "#" + nebulaB.getHexString() : "#ff42b8";
      rg.addColorStop(0, rgba(col, 0.44));
      rg.addColorStop(0.5, rgba(col, 0.14));
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }

    // Luminous milky-way stardust veins
    drawBaseVeins(g, s, rnd, 28, "rgba(210, 232, 255, 0.26)", 1.9);

    // Hundreds of crisp distant stars
    for (let i = 0; i < 460; i++) {
      const sx = rnd() * s;
      const sy = rnd() * s;
      const sr = 0.7 + rnd() * 1.9;
      g.fillStyle = rnd() > 0.22 ? "rgba(255,255,255,0.96)" : rnd() > 0.5 ? "rgba(148,236,255,0.96)" : "rgba(255,228,148,0.96)";
      g.beginPath();
      g.arc(sx, sy, sr, 0, Math.PI * 2);
      g.fill();
    }

    // 14 hero 4-point twinkling star glints
    for (let i = 0; i < 14; i++) {
      const sx = s * (0.1 + rnd() * 0.8);
      const sy = s * (0.08 + rnd() * 0.78);
      const arm = 10 + rnd() * 14;
      const glow = g.createRadialGradient(sx, sy, 0, sx, sy, arm);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(0.35, "rgba(186,232,255,0.58)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = glow;
      g.beginPath();
      g.arc(sx, sy, arm, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = "rgba(255,255,255,0.98)";
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(sx - arm, sy);
      g.lineTo(sx + arm, sy);
      g.moveTo(sx, sy - arm);
      g.lineTo(sx, sy + arm);
      g.stroke();
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + 641);
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      drawBaseVeins(g, s, r2, 42, "#bcbcbc52", 1.5);
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.42,
    metalness: 0.1,
    sheen: 1.0,
    sheenRoughness: 0.3,
    emissive: nebulaA.clone().lerp(nebulaB, 0.45),
    emissiveIntensity: 0.36,
    bumpScale: 0.55,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  };
}

function drawMarbledPetal(tone: Tone, variant: number, seed: number): PetalFinishSpec {
  const rnd = random(seed + variant * 191 + 733);
  const cBase = new THREE.Color(tone.base);
  const cBody = new THREE.Color(tone.body);
  const cEdge = new THREE.Color(tone.edge);
  const cCream = new THREE.Color("#fff7ec");
  const cGold = new THREE.Color("#e8c068");

  const phaseX = rnd() * 6.28;
  const phaseY = rnd() * 6.28;
  const freq1 = 3.2 + rnd() * 2.4;
  const freq2 = 5.4 + rnd() * 3.1;
  const warpAmt = 1.15 + rnd() * 0.7;

  // Render crisp 256x256 domain-warped fluid-art marbling directly to ImageData (fast & ultra-organic!), upscaled smoothly
  const map = paint(256, (g, s) => {
    const img = g.createImageData(s, s);
    const d = img.data;
    const tmp = new THREE.Color();
    for (let y = 0; y < s; y++) {
      const v = 1 - y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        // Domain-warped Ebru fluid marbling
        const wx = u + 0.18 * Math.sin(v * freq1 + phaseX) + 0.08 * Math.cos((u + v) * freq2);
        const wy = v + 0.18 * Math.cos(u * freq1 + phaseY) + 0.08 * Math.sin((u - v) * freq2);
        const swirl =
          Math.sin((wx * 3.4 + wy * 2.6) * Math.PI + warpAmt * Math.sin(wy * 5.2 + phaseX)) * 0.5 + 0.5;
        const ribbon = Math.pow(Math.abs(Math.sin((wx * 5.5 - wy * 3.1) * Math.PI + phaseY)), 7);
        const goldVein = Math.pow(Math.abs(Math.cos((wx * 6.2 + wy * 4.4) * Math.PI + phaseX)), 22);

        tmp.copy(cBase).lerp(cBody, THREE.MathUtils.smoothstep(v, 0, 0.45));
        tmp.lerp(cEdge, swirl * 0.72);
        tmp.lerp(cCream, ribbon * 0.72);
        tmp.lerp(cGold, goldVein * 0.85);

        const idx = (y * s + x) * 4;
        d[idx] = Math.min(255, Math.round(tmp.r * 255));
        d[idx + 1] = Math.min(255, Math.round(tmp.g * 255));
        d[idx + 2] = Math.min(255, Math.round(tmp.b * 255));
        d[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });

  const bumpMap = paint(
    256,
    (g, s) => {
      const r2 = random(seed + variant * 191 + 739);
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      drawBaseVeins(g, s, r2, 46, "#c6c6c660", 1.3);
    },
    false,
  );

  const pale = cBody.r * 0.3 + cBody.g * 0.59 + cBody.b * 0.11 > 0.84;
  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.48,
    metalness: 0.06,
    sheen: 0.95,
    sheenRoughness: 0.38,
    emissive: pale ? new THREE.Color("#fff3dc") : cBody.clone().lerp(new THREE.Color("#ffffff"), 0.25),
    emissiveIntensity: pale ? 0.22 : 0.09,
    bumpScale: 0.65,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
  };
}

function drawPressedPetal(tone: Tone, seed: number): PetalFinishSpec {
  const rnd = random(seed + 827);
  const parchment = new THREE.Color("#e8dcc4");
  const sepia = new THREE.Color("#7a5c40");
  const base = new THREE.Color(tone.base).lerp(parchment, 0.56);
  const body = new THREE.Color(tone.body).lerp(parchment, 0.46);
  const edge = new THREE.Color(tone.edge).lerp(sepia, 0.55);

  const map = paint(512, (g, s) => {
    const grad = g.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0.0, "#" + base.getHexString());
    grad.addColorStop(0.45, "#" + body.getHexString());
    grad.addColorStop(1.0, "#" + edge.getHexString());
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);

    // Antique dried parchment mottling
    for (let i = 0; i < 42; i++) {
      const cx = rnd() * s;
      const cy = rnd() * s;
      const r = 18 + rnd() * 58;
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, rnd() > 0.5 ? "rgba(248, 238, 214, 0.22)" : "rgba(110, 78, 48, 0.16)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }

    // Prominent vintage skeletal herbarium veins
    drawBaseVeins(g, s, rnd, 78, "rgba(88, 60, 38, 0.42)", 1.35);
    drawBaseVeins(g, s, rnd, 38, "rgba(245, 234, 210, 0.26)", 0.85);

    // Pressed paper fiber grain
    for (let i = 0; i < 7500; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(255,248,232,0.07)" : "rgba(74,52,32,0.08)";
      g.fillRect(rnd() * s, rnd() * s, 1.8, 1.2);
    }
  });

  const bumpMap = paint(
    512,
    (g, s) => {
      const r2 = random(seed + 829);
      g.fillStyle = "#808080";
      g.fillRect(0, 0, s, s);
      drawBaseVeins(g, s, r2, 74, "#dcdcdc82", 1.7);
      drawBaseVeins(g, s, r2, 36, "#46464652", 1.1);
    },
    false,
  );

  return {
    map,
    bumpMap,
    alphaTest: 0,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.3,
    sheenRoughness: 0.78,
    emissive: new THREE.Color("#eadcc0"),
    emissiveIntensity: 0.08,
    bumpScale: 1.0,
    clearcoat: 0,
    clearcoatRoughness: 0.6,
  };
}

/**
 * Creates a procedural artistic petal texture + relief bumpMap + PBR material parameters for any finish & variant.
 * When `finish === "randomized"`, each variant slot (0..3) deterministically produces a different artistic texture
 * harmonized around the flower's chosen color — applied petal-by-petal across single blooms & bouquets!
 */
export function createPetalFinishTextures(
  tone: Tone,
  finish: PetalFinish,
  variant = 0,
  seed = 17,
): PetalFinishSpec {
  if (finish === "randomized") {
    // 4 harmonized artistic petal personalities per bloom (deterministic by seed + variant):
    const pool: Exclude<PetalFinish, "randomized">[] = [
      "marbled",
      "kintsugi",
      "autumn",
      "frosted",
      "flame",
      "galaxy",
      "pressed",
      "broken",
    ];
    const start = Math.abs(Math.floor(seed)) % pool.length;
    const picked = pool[(start + variant * 2) % pool.length];
    return createPetalFinishTextures(tone, picked, variant, seed + variant * 53);
  }
  switch (finish) {
    case "broken":
      return drawBrokenPetal(tone, variant, seed);
    case "flame":
      return drawFlamePetal(tone, seed);
    case "autumn":
      return drawAutumnPetal(tone, seed);
    case "kintsugi":
      return drawKintsugiPetal(tone, seed);
    case "frosted":
      return drawFrostedPetal(tone, seed);
    case "galaxy":
      return drawGalaxyPetal(tone, seed);
    case "marbled":
      return drawMarbledPetal(tone, variant, seed);
    case "pressed":
      return drawPressedPetal(tone, seed);
  }
}
